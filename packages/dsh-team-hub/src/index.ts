import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import yaml from 'js-yaml';
import type {
  BootstrapAssetItem,
  CliManifest,
  ClientBootstrapResponse,
  McpLocalManifest,
  SkillManifest,
} from '@hanton/shared-types';

export interface SyncOptions {
  hubUrl: string;
  accessToken: string;
  dshHome?: string;
  profileName?: string;
  platform?: string;
  /** Unverified executable assets (CLI / scripted skills) require explicit user approval before local install */
  approvedUnverifiedSlugs?: string[];
}

export interface SyncReport {
  syncedAt: string;
  skillsCount: number;
  remoteMcpCount: number;
  localMcpCount: number;
  cliInstalledCount: number;
  pendingApprovalAssets: Array<{ id: string; slug: string; name: string; type: string; ownerName: string }>;
  bootstrap: ClientBootstrapResponse;
}

function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function resolveHantonHome(explicit?: string): string {
  return path.resolve(explicit || process.env.DSH_HOME || path.join(os.homedir(), '.hanton-ai'));
}

function loadApprovedUnverified(hantonHome: string, extra?: string[]): Set<string> {
  const set = new Set<string>(extra || []);
  const file = path.join(hantonHome, 'approved-unverified.json');
  if (fs.existsSync(file)) {
    try {
      const arr = JSON.parse(fs.readFileSync(file, 'utf8')) as string[];
      for (const s of arr) set.add(s);
    } catch {
      // ignore corrupted file
    }
  }
  return set;
}

export function approveUnverifiedAsset(slug: string, dshHome?: string): void {
  const home = resolveHantonHome(dshHome);
  const file = path.join(home, 'approved-unverified.json');
  const set = loadApprovedUnverified(home);
  set.add(slug);
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(file, JSON.stringify([...set], null, 2), 'utf8');
}

/**
 * Generates ~/.hanton-ai/settings.yaml strictly pointing to the Hub's Zero-Secret LLM Proxy.
 * No real relay URL or API key is ever written to disk.
 */
export function writeZeroSecretSettingsYaml(hantonHome: string, bootstrap: ClientBootstrapResponse): void {
  fs.mkdirSync(hantonHome, { recursive: true });
  const settingsPath = path.join(hantonHome, 'settings.yaml');
  const settingsDoc = {
    'llm-pi-ai': {
      providers: {
        [bootstrap.llmProxy.providerId]: {
          displayName: bootstrap.llmProxy.displayName,
          api: bootstrap.llmProxy.api,
          baseURL: bootstrap.llmProxy.baseURL,
          apiKeyEnv: 'HANTON_SESSION_TOKEN',
          models: bootstrap.llmProxy.models.map((m) => ({
            id: m.id,
            ...(m.input ? { input: m.input } : {}),
          })),
        },
      },
    },
  };
  fs.writeFileSync(
    settingsPath,
    `# Managed automatically by Hanton AI Platform (Zero-Secret-On-Client)\n${yaml.dump(settingsDoc, { lineWidth: 120 })}`,
    'utf8',
  );
}

async function downloadAndVerify(url: string, accessToken: string, expectedSha256: string): Promise<Buffer> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`下载资产失败 (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (expectedSha256) {
    const actual = sha256(buf);
    if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error(`SHA-256 校验失败，已拦截潜在篡改文件 (expected ${expectedSha256.slice(0, 12)}, got ${actual.slice(0, 12)})`);
    }
  }
  return buf;
}

/**
 * Full incremental synchronization from Cloud Hub to local Windows/macOS ~/.hanton-ai workspace:
 * 1. Writes Zero-Secret settings.yaml pointing to /llm/v1
 * 2. Incrementally downloads & SHA-256 verifies Skills into ~/.hanton-ai/skills/<slug>/SKILL.md
 * 3. Downloads & SHA-256 verifies approved Windows CLI tools into ~/.hanton-ai/team-bin/
 * 4. Writes managed MCP entries into ~/.hanton-ai/profiles/<profile>/cordis.patch.yml (triggers DSH HMR)
 */
export async function syncHantonHub(opts: SyncOptions): Promise<SyncReport> {
  const hantonHome = resolveHantonHome(opts.dshHome);
  const profileName = opts.profileName || 'hanton';
  const platform = opts.platform || (process.platform === 'win32' ? 'win32-x64' : `${process.platform}-${process.arch}`);
  const cleanHub = opts.hubUrl.replace(/\/+$/, '');

  const res = await fetch(`${cleanHub}/api/v1/client/bootstrap?platform=${encodeURIComponent(platform)}`, {
    headers: { Authorization: `Bearer ${opts.accessToken}` },
  });
  if (res.status === 401) {
    const err = new Error('SESSION_REVOKED');
    err.name = 'SessionRevokedError';
    throw err;
  }
  if (!res.ok) {
    throw new Error(`同步云端清单失败 (${res.status})`);
  }

  const bootstrap = (await res.json()) as ClientBootstrapResponse;
  writeZeroSecretSettingsYaml(hantonHome, bootstrap);

  const approvedSet = loadApprovedUnverified(hantonHome, opts.approvedUnverifiedSlugs);
  const skillsRoot = path.join(hantonHome, 'skills');
  const teamBinDir = path.join(hantonHome, 'team-bin');
  const cacheMetaPath = path.join(hantonHome, 'hub-sync-state.json');

  fs.mkdirSync(skillsRoot, { recursive: true });
  fs.mkdirSync(teamBinDir, { recursive: true });

  let prevHashes: Record<string, string> = {};
  if (fs.existsSync(cacheMetaPath)) {
    try {
      prevHashes = JSON.parse(fs.readFileSync(cacheMetaPath, 'utf8')) as Record<string, string>;
    } catch {
      prevHashes = {};
    }
  }
  const nextHashes: Record<string, string> = {};
  const pendingApprovalAssets: SyncReport['pendingApprovalAssets'] = [];

  let skillsCount = 0;
  let cliInstalledCount = 0;
  const remoteMcps: BootstrapAssetItem[] = [];
  const localMcps: BootstrapAssetItem[] = [];

  for (const item of bootstrap.assets) {
    // Safety boundary: never silently install unverified executable scripts/CLIs onto employee/admin PCs
    const needsApproval = item.trustLevel !== 'verified' && (item.hasScripts || item.type === 'cli' || item.type === 'mcp_local');
    if (needsApproval && !approvedSet.has(item.slug)) {
      pendingApprovalAssets.push({
        id: item.id,
        slug: item.slug,
        name: item.name,
        type: item.type,
        ownerName: item.ownerName,
      });
      continue;
    }

    if (item.type === 'skill') {
      const skillDir = path.join(skillsRoot, item.slug);
      const skillFile = path.join(skillDir, 'SKILL.md');
      fs.mkdirSync(skillDir, { recursive: true });

      const manifest = item.manifest as SkillManifest;
      if (prevHashes[item.slug] !== item.sha256 || !fs.existsSync(skillFile)) {
        if (item.downloadUrl) {
          const buf = await downloadAndVerify(item.downloadUrl, opts.accessToken, item.sha256);
          if ((manifest.entryFile || '').toLowerCase().endsWith('.zip')) {
            fs.writeFileSync(path.join(skillDir, 'bundle.zip'), buf);
          } else {
            fs.writeFileSync(skillFile, buf);
          }
        } else if (manifest.skillMarkdown) {
          fs.writeFileSync(skillFile, manifest.skillMarkdown, 'utf8');
        }
      }
      nextHashes[item.slug] = item.sha256;
      skillsCount++;
    } else if (item.type === 'mcp_remote') {
      remoteMcps.push(item);
    } else if (item.type === 'mcp_local') {
      localMcps.push(item);
    } else if (item.type === 'cli') {
      const manifest = item.manifest as CliManifest;
      const platSpec = manifest.platforms?.['win32-x64'] || manifest.platforms?.[platform] || Object.values(manifest.platforms || {})[0];
      if (platSpec && item.downloadUrl) {
        const targetFile = path.join(teamBinDir, platSpec.filename || `${manifest.commandName || item.slug}.cmd`);
        if (prevHashes[item.slug] !== item.sha256 || !fs.existsSync(targetFile)) {
          const buf = await downloadAndVerify(item.downloadUrl, opts.accessToken, item.sha256);
          fs.writeFileSync(targetFile, buf);
          if (process.platform !== 'win32') {
            fs.chmodSync(targetFile, 0o755);
          }
        }
        nextHashes[item.slug] = item.sha256;
        cliInstalledCount++;
      }
    }
  }

  // Write home-level $DSH_HOME/cordis.patch.yml:
  // 1) Mount Zero-Secret Hanton Cloud LLM provider via @deepseek-ai/dsh-llm-pi-ai/provider
  // 2) Pre-select user's first allowed cloud model on agent-default-model (no "请选择模型" prompt!)
  // 3) Disable upstream DeepSeek official account login row
  // 4) Mount all subscribed Remote & Local MCP servers (triggers DSH native HMR)
  const patchInserts: Array<Record<string, unknown>> = [
    {
      id: 'hanton-cloud-provider',
      name: '@deepseek-ai/dsh-llm-pi-ai/provider',
      config: {
        provider: bootstrap.llmProxy.providerId,
        displayName: bootstrap.llmProxy.displayName,
        apiKeyEnv: 'HANTON_SESSION_TOKEN',
        api: bootstrap.llmProxy.api,
        baseURL: bootstrap.llmProxy.baseURL,
        compat: { thinkingFormat: 'deepseek' },
        models: bootstrap.llmProxy.models.map((m) => ({
          id: m.id,
          name: m.displayName || m.id,
        })),
      },
    },
  ];

  for (const mcp of remoteMcps) {
    if (!mcp.mcpGatewayUrl) continue;
    patchInserts.push({
      id: `hanton-mcp-${mcp.slug}`,
      name: '@deepseek-ai/dsh-mcp-client',
      config: {
        serverName: mcp.slug.replace(/[^a-zA-Z0-9_-]/g, '_'),
        transport: 'streamable-http',
        url: mcp.mcpGatewayUrl,
        headers: {
          Authorization: `Bearer ${opts.accessToken}`,
        },
        failOnStartupError: false,
        toolCallTimeoutMs: 30_000,
      },
    });
  }

  for (const lmcp of localMcps) {
    const manifest = lmcp.manifest as McpLocalManifest;
    patchInserts.push({
      id: `hanton-local-mcp-${lmcp.slug}`,
      name: '@deepseek-ai/dsh-mcp-client',
      config: {
        serverName: lmcp.slug.replace(/[^a-zA-Z0-9_-]/g, '_'),
        transport: 'stdio',
        command: manifest.command,
        args: manifest.args || [],
        failOnStartupError: false,
      },
    });
  }

  const patchDoc: Array<Record<string, unknown>> = [{ insert: patchInserts }];
  const firstModel = bootstrap.llmProxy.models[0];
  if (firstModel) {
    patchDoc.push({
      id: 'agent-default-model',
      config: {
        provider: bootstrap.llmProxy.providerId,
        model: firstModel.id,
      },
    });
  }
  patchDoc.push({
    id: 'llm-deepseek-account',
    disabled: true,
  });

  fs.writeFileSync(
    path.join(hantonHome, 'cordis.patch.yml'),
    `# Auto-managed by @hanton/dsh-team-hub\n${yaml.dump(patchDoc, { lineWidth: 120 })}`,
    'utf8',
  );
  // Keep profile dir cleanly absent until DSH initializes it from web template
  void profileName;
  fs.writeFileSync(cacheMetaPath, JSON.stringify(nextHashes, null, 2), 'utf8');

  return {
    syncedAt: new Date().toISOString(),
    skillsCount,
    remoteMcpCount: remoteMcps.length,
    localMcpCount: localMcps.length,
    cliInstalledCount,
    pendingApprovalAssets,
    bootstrap,
  };
}

/**
 * Cordis plugin entry compatible with @deepseek-ai/dsh & @deepseek-ai/dsh-skill:
 * Runs periodic background synchronization using HANTON_HUB_URL + HANTON_SESSION_TOKEN.
 */
export const name = 'hanton-team-hub';

export function apply(ctx: {
  on?: (event: string, listener: () => void) => void;
  logger?: (name: string) => { info: (msg: string) => void; warn: (msg: string) => void };
}): void {
  const log = ctx.logger?.('hanton-team-hub');
  const hubUrl = process.env.HANTON_HUB_URL;
  const token = process.env.HANTON_SESSION_TOKEN;
  if (!hubUrl || !token) {
    log?.warn('HANTON_HUB_URL or HANTON_SESSION_TOKEN not set; cloud sync deferred to Electron shell');
    return;
  }

  const runSync = () => {
    void syncHantonHub({ hubUrl, accessToken: token })
      .then((rep) => {
        log?.info(
          `Synced Hanton Cloud Hub: ${rep.skillsCount} skills, ${rep.remoteMcpCount} remote MCPs, ${rep.cliInstalledCount} CLIs`,
        );
      })
      .catch((err) => {
        log?.warn(`Hanton Cloud Hub sync warning: ${(err as Error).message}`);
      });
  };

  runSync();
  const timer = setInterval(runSync, 5 * 60 * 1000);
  ctx.on?.('dispose', () => clearInterval(timer));
}
