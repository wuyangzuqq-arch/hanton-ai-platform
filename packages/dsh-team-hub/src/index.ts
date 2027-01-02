import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import yaml from 'js-yaml';
import type {
  AllowedModelSpec,
  BootstrapAssetItem,
  CliManifest,
  ClientBootstrapResponse,
  McpLocalManifest,
  SkillManifest,
} from '@hanton/shared-types';
import { MEDIA_MCP_SERVER_CJS, MEDIA_STUDIO_SKILL_MD } from './media-mcp-script.js';

export interface SyncOptions {
  hubUrl: string;
  accessToken: string;
  dshHome?: string;
  profileName?: string;
  platform?: string;
  nodeExecutable?: string;
  /** Unverified executable assets uploaded by other users require explicit approval before local install */
  approvedUnverifiedSlugs?: string[];
}

export interface MediaSelectionState {
  imageModel: string;
  videoModel: string;
  imageModels: AllowedModelSpec[];
  videoModels: AllowedModelSpec[];
}

export function readMediaSelection(dshHome?: string): MediaSelectionState {
  const home = resolveHantonHome(dshHome);
  const file = path.join(home, 'media-selection.json');
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<MediaSelectionState>;
      return {
        imageModel: parsed.imageModel || '',
        videoModel: parsed.videoModel || '',
        imageModels: Array.isArray(parsed.imageModels) ? parsed.imageModels : [],
        videoModels: Array.isArray(parsed.videoModels) ? parsed.videoModels : [],
      };
    } catch {
      // ignore corrupted file
    }
  }
  return { imageModel: '', videoModel: '', imageModels: [], videoModels: [] };
}

function writeFileIfChanged(
  filePath: string,
  content: string,
  options?: { mode?: number },
): boolean {
  try {
    if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === content) {
      return false;
    }
  } catch {
    // rewrite on read failure
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, options ? { encoding: 'utf8', mode: options.mode } : 'utf8');
  return true;
}

export function writeMediaSelection(patch: Partial<MediaSelectionState>, dshHome?: string): MediaSelectionState {
  const home = resolveHantonHome(dshHome);
  fs.mkdirSync(home, { recursive: true });
  const cur = readMediaSelection(home);
  const next: MediaSelectionState = {
    imageModel: patch.imageModel !== undefined ? patch.imageModel : cur.imageModel,
    videoModel: patch.videoModel !== undefined ? patch.videoModel : cur.videoModel,
    imageModels: patch.imageModels !== undefined ? patch.imageModels : cur.imageModels,
    videoModels: patch.videoModels !== undefined ? patch.videoModels : cur.videoModels,
  };
  writeFileIfChanged(path.join(home, 'media-selection.json'), JSON.stringify(next, null, 2));
  return next;
}

export function writeRuntimeSessionFile(hubUrl: string, accessToken: string, dshHome?: string): void {
  const home = resolveHantonHome(dshHome);
  fs.mkdirSync(home, { recursive: true });
  const file = path.join(home, 'runtime-session.json');
  const cleanHub = hubUrl.replace(/\/+$/, '');
  try {
    if (fs.existsSync(file)) {
      const prev = JSON.parse(fs.readFileSync(file, 'utf8')) as { hubUrl?: string; accessToken?: string };
      if (prev.hubUrl === cleanHub && prev.accessToken === accessToken) return;
    }
  } catch {
    // rewrite
  }
  fs.writeFileSync(
    file,
    JSON.stringify({ hubUrl: cleanHub, accessToken, updatedAt: new Date().toISOString() }, null, 2),
    { encoding: 'utf8', mode: 0o600 },
  );
}

export interface SyncReport {
  syncedAt: string;
  skillsCount: number;
  remoteMcpCount: number;
  localMcpCount: number;
  cliInstalledCount: number;
  skillsChanged: boolean;
  patchChanged: boolean;
  pendingApprovalAssets: Array<{ id: string; slug: string; name: string; type: string; ownerName: string }>;
  bootstrap: ClientBootstrapResponse;
}

interface SyncStateDisk {
  hashes: Record<string, string>;
  managedSkills: string[];
  managedCliFiles: string[];
}

function sha256(buf: Buffer | string): string {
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

function loadSyncState(cacheMetaPath: string): SyncStateDisk {
  if (!fs.existsSync(cacheMetaPath)) {
    return { hashes: {}, managedSkills: [], managedCliFiles: [] };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(cacheMetaPath, 'utf8')) as Partial<SyncStateDisk> & Record<string, unknown>;
    if (raw.hashes && typeof raw.hashes === 'object') {
      return {
        hashes: raw.hashes,
        managedSkills: Array.isArray(raw.managedSkills) ? raw.managedSkills : [],
        managedCliFiles: Array.isArray(raw.managedCliFiles) ? raw.managedCliFiles : [],
      };
    }
    // Migrate legacy flat hash map
    const legacyHashes: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string') legacyHashes[k] = v;
    }
    return { hashes: legacyHashes, managedSkills: [], managedCliFiles: [] };
  } catch {
    return { hashes: {}, managedSkills: [], managedCliFiles: [] };
  }
}

/**
 * Sanitizes any slug to strictly match DSH's SKILL_NAME regex: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
 */
function toValidDshSkillName(slug: string): string {
  const clean = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'hanton-skill';
}

/**
 * Ensures SKILL.md always has valid YAML frontmatter (`name` + `description`)
 * strictly matching DSH's SKILL_NAME rule so @deepseek-ai/dsh-skill-filesystem always discovers it.
 */
function ensureSkillFrontmatter(markdown: string, slug: string, name: string, description: string): string {
  const safeName = toValidDshSkillName(slug);
  const safeDesc = (description || name || slug).replace(/[\r\n]+/g, ' ').replace(/"/g, '\\"');
  const trimmed = markdown.trimStart();
  if (trimmed.startsWith('---')) {
    const endIdx = trimmed.indexOf('\n---', 3);
    if (endIdx !== -1) {
      let fm = trimmed.slice(3, endIdx);
      const nameMatch = fm.match(/^\s*name\s*:\s*(.+)$/m);
      if (!nameMatch) {
        fm = `${fm.trimEnd()}\nname: ${safeName}\n`;
      } else {
        const curName = nameMatch[1].trim().replace(/^["']|["']$/g, '');
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(curName)) {
          fm = fm.replace(/^\s*name\s*:\s*.+$/m, `name: ${safeName}`);
        }
      }
      if (!/^\s*description\s*:/m.test(fm)) {
        fm = `${fm.trimEnd()}\ndescription: "${safeDesc}"\n`;
      }
      return `---\n${fm.trim()}\n---${trimmed.slice(endIdx + 4)}`;
    }
  }
  return `---\nname: ${safeName}\ndescription: "${safeDesc}"\n---\n\n${markdown}`;
}

/**
 * Extracts a .zip skill bundle directly into skillDir and hoists single-folder wrappers
 * so SKILL.md always sits directly at $DSH_HOME/skills/<slug>/SKILL.md.
 */
function extractSkillZip(zipBuf: Buffer, skillDir: string, item: BootstrapAssetItem): void {
  const tmpDir = `${skillDir}.__tmp_${Date.now()}`;
  const zipPath = path.join(tmpDir, 'bundle.zip');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.writeFileSync(zipPath, zipBuf);

  try {
    execFileSync('tar', ['-xf', zipPath, '-C', tmpDir], { stdio: 'ignore', windowsHide: true });
  } finally {
    fs.rmSync(zipPath, { force: true });
  }

  // If archive contained a single top-level directory (e.g. my-skill/SKILL.md), hoist it
  const entries = fs.readdirSync(tmpDir).filter((e) => e !== '__MACOSX' && !e.startsWith('.DS_Store'));
  let sourceRoot = tmpDir;
  if (entries.length === 1) {
    const onlyPath = path.join(tmpDir, entries[0]);
    if (fs.statSync(onlyPath).isDirectory()) {
      sourceRoot = onlyPath;
    }
  }

  fs.rmSync(skillDir, { recursive: true, force: true });
  fs.mkdirSync(skillDir, { recursive: true });
  fs.cpSync(sourceRoot, skillDir, { recursive: true });
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // Normalize SKILL.md casing/frontmatter if present
  const directSkillMd = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(directSkillMd)) {
    const fallbackMd = fs.readdirSync(skillDir).find((f) => f.toLowerCase() === 'skill.md' || f.toLowerCase().endsWith('.md'));
    if (fallbackMd) {
      const content = fs.readFileSync(path.join(skillDir, fallbackMd), 'utf8');
      fs.writeFileSync(directSkillMd, ensureSkillFrontmatter(content, item.slug, item.name, item.description), 'utf8');
    }
  } else {
    const content = fs.readFileSync(directSkillMd, 'utf8');
    fs.writeFileSync(directSkillMd, ensureSkillFrontmatter(content, item.slug, item.name, item.description), 'utf8');
  }
}

/**
 * Generates a unique DSH-compliant MCP serverName matching /^[A-Za-z0-9_-]{1,32}$/.
 */
function makeMcpServerName(slug: string, used: Set<string>): string {
  const base = slug.replace(/[^A-Za-z0-9_-]/g, '_').replace(/^_+/, '') || 'hanton_mcp';
  let candidate = base.slice(0, 32);
  let i = 2;
  while (used.has(candidate)) {
    const suffix = `_${i++}`;
    candidate = `${base.slice(0, 32 - suffix.length)}${suffix}`;
  }
  used.add(candidate);
  return candidate;
}

/**
 * Generates ~/.hanton-ai/settings.yaml strictly pointing to the Hub's Zero-Secret LLM Proxy.
 * No real relay URL or API key is ever written to disk.
 */
export function writeZeroSecretSettingsYaml(hantonHome: string, bootstrap: ClientBootstrapResponse): void {
  fs.mkdirSync(hantonHome, { recursive: true });
  const settingsPath = path.join(hantonHome, 'settings.yaml');
  // Preserve existing models on transient upstream empty-model hiccup
  if (bootstrap.llmProxy.models.length === 0 && fs.existsSync(settingsPath)) return;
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
  writeFileIfChanged(
    settingsPath,
    `# Managed automatically by Hanton AI Platform (Zero-Secret-On-Client)\n${yaml.dump(settingsDoc, { lineWidth: 120 })}`,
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
 * Full incremental synchronization & auto-installation from Cloud Hub to local ~/.hanton-ai:
 * 1. Writes Zero-Secret settings.yaml pointing to /llm/v1
 * 2. Auto-installs & unpacks Skills into $DSH_HOME/skills/<slug>/SKILL.md (live Chokidar discovery by DSH!)
 * 3. Auto-installs Windows CLIs into $DSH_HOME/team-bin/ (injected into DSH child PATH)
 * 4. Patches native @deepseek-ai/dsh-mcp-manager (id: mcp-manager) in $DSH_HOME/cordis.patch.yml
 *    so Remote & Local MCP servers auto-connect & expose all tools immediately inside DSH!
 * 5. Automatically prunes removed/unsubscribed Hub-managed skills & CLIs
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
  writeRuntimeSessionFile(cleanHub, opts.accessToken, hantonHome);

  // Persist live media models & reconcile user's selected image/video slots
  const liveImageModels = bootstrap.mediaProxy?.imageModels || [];
  const liveVideoModels = bootstrap.mediaProxy?.videoModels || [];
  const prevMedia = readMediaSelection(hantonHome);
  const nextImageModel = liveImageModels.some((m) => m.id === prevMedia.imageModel)
    ? prevMedia.imageModel
    : liveImageModels[0]?.id || '';
  const nextVideoModel = liveVideoModels.some((m) => m.id === prevMedia.videoModel)
    ? prevMedia.videoModel
    : liveVideoModels[0]?.id || '';
  writeMediaSelection(
    {
      imageModel: nextImageModel,
      videoModel: nextVideoModel,
      imageModels: liveImageModels,
      videoModels: liveVideoModels,
    },
    hantonHome,
  );

  // Install built-in Zero-Secret Media MCP Server + companion Skill (only write when content actually changes!)
  const mediaMcpDir = path.join(hantonHome, 'media-mcp');
  const mediaMcpScriptPath = path.join(mediaMcpDir, 'server.cjs');
  writeFileIfChanged(mediaMcpScriptPath, MEDIA_MCP_SERVER_CJS);

  const mediaSkillDir = path.join(hantonHome, 'skills', 'hanton-media-studio');
  writeFileIfChanged(path.join(mediaSkillDir, 'SKILL.md'), MEDIA_STUDIO_SKILL_MD);

  const approvedSet = loadApprovedUnverified(hantonHome, opts.approvedUnverifiedSlugs);
  const skillsRoot = path.join(hantonHome, 'skills');
  const teamBinDir = path.join(hantonHome, 'team-bin');
  const cacheMetaPath = path.join(hantonHome, 'hub-sync-state.json');

  fs.mkdirSync(skillsRoot, { recursive: true });
  fs.mkdirSync(teamBinDir, { recursive: true });

  const prevState = loadSyncState(cacheMetaPath);
  const nextHashes: Record<string, string> = {};
  const nextManagedSkills: string[] = [];
  const nextManagedCliFiles: string[] = [];
  const pendingApprovalAssets: SyncReport['pendingApprovalAssets'] = [];

  let skillsCount = 0;
  let cliInstalledCount = 0;
  let skillsChanged = false;
  const remoteMcps: BootstrapAssetItem[] = [];
  const localMcps: BootstrapAssetItem[] = [];

  for (const item of bootstrap.assets) {
    // Admin-verified assets AND the employee's own uploaded assets auto-install with zero friction.
    // Only unverified executable assets authored by *someone else* ask for local confirmation.
    const isOwnAsset = Boolean(item.ownerId && item.ownerId === bootstrap.user.id);
    const needsApproval =
      item.trustLevel !== 'verified' &&
      !isOwnAsset &&
      (item.hasScripts || item.type === 'cli' || item.type === 'mcp_local');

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
      const manifest = item.manifest as SkillManifest;

      if (prevState.hashes[item.slug] !== item.sha256 || !fs.existsSync(skillFile)) {
        skillsChanged = true;
        if (item.downloadUrl) {
          const buf = await downloadAndVerify(item.downloadUrl, opts.accessToken, item.sha256);
          if ((manifest.entryFile || '').toLowerCase().endsWith('.zip')) {
            extractSkillZip(buf, skillDir, item);
          } else {
            fs.mkdirSync(skillDir, { recursive: true });
            const text = ensureSkillFrontmatter(buf.toString('utf8'), item.slug, item.name, item.description);
            fs.writeFileSync(skillFile, text, 'utf8');
          }
        } else if (manifest.skillMarkdown) {
          fs.mkdirSync(skillDir, { recursive: true });
          const text = ensureSkillFrontmatter(manifest.skillMarkdown, item.slug, item.name, item.description);
          fs.writeFileSync(skillFile, text, 'utf8');
        }
      }
      nextHashes[item.slug] = item.sha256;
      nextManagedSkills.push(item.slug);
      skillsCount++;
    } else if (item.type === 'mcp_remote') {
      remoteMcps.push(item);
    } else if (item.type === 'mcp_local') {
      localMcps.push(item);
    } else if (item.type === 'cli') {
      const manifest = item.manifest as CliManifest;
      const platSpec = manifest.platforms?.['win32-x64'] || manifest.platforms?.[platform] || Object.values(manifest.platforms || {})[0];
      if (platSpec && item.downloadUrl) {
        const filename = platSpec.filename || `${manifest.commandName || item.slug}.cmd`;
        const targetFile = path.join(teamBinDir, filename);
        if (prevState.hashes[item.slug] !== item.sha256 || !fs.existsSync(targetFile)) {
          skillsChanged = true;
          const buf = await downloadAndVerify(item.downloadUrl, opts.accessToken, item.sha256);
          fs.writeFileSync(targetFile, buf);
          if (process.platform !== 'win32') {
            fs.chmodSync(targetFile, 0o755);
          }
        }
        nextHashes[item.slug] = item.sha256;
        nextManagedCliFiles.push(filename);
        cliInstalledCount++;
      }
    }
  }

  // Prune previously Hub-managed skills/CLIs that were unsubscribed or delisted (preserves user-created local skills)
  const activeSkillSet = new Set(nextManagedSkills);
  for (const oldSlug of prevState.managedSkills) {
    if (!activeSkillSet.has(oldSlug)) {
      skillsChanged = true;
      fs.rmSync(path.join(skillsRoot, oldSlug), { recursive: true, force: true });
    }
  }
  const activeCliSet = new Set(nextManagedCliFiles);
  for (const oldCli of prevState.managedCliFiles) {
    if (!activeCliSet.has(oldCli)) {
      skillsChanged = true;
      fs.rmSync(path.join(teamBinDir, oldCli), { force: true });
    }
  }

  // Build home-level $DSH_HOME/cordis.patch.yml:
  // 1) Mount Zero-Secret Hanton Cloud LLM provider via @deepseek-ai/dsh-llm-pi-ai/provider
  // 2) Mount global `hanton-skills-provider` (@deepseek-ai/dsh-skill-filesystem) so EVERY cloud Skill
  //    AND locally installed Skill (~/.hanton-ai/skills, ~/.dsh/skills, ~/.agents/skills, ~/.claude/skills)
  //    is immediately discoverable in `/` even on brand-new cold sessions with live Chokidar watching!
  // 3) Patch native `mcp-manager` (@deepseek-ai/dsh-mcp-manager) with all active Remote & Local MCP servers
  // 4) Pre-select user's first allowed cloud model on `agent-default-model` (eliminates "请选择模型")
  // 5) Disable upstream `llm-deepseek-account`
  const userHome = os.homedir();
  const customSkillDirs = [...new Set([
    skillsRoot,
    path.join(userHome, '.dsh', 'skills'),
    path.join(userHome, '.agents', 'skills'),
    path.join(userHome, '.claude', 'skills'),
  ])];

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
    {
      id: 'hanton-skills-provider',
      name: '@deepseek-ai/dsh-skill-filesystem',
      config: {
        providerName: 'hanton-skills',
        includeDefaultRoots: false,
        customSkillDirs,
        watch: true,
      },
    },
  ];

  const usedMcpNames = new Set<string>(['hanton_media']);
  const mcpServers: Record<string, Record<string, unknown>> = {
    hanton_media: {
      transport: 'stdio',
      command: opts.nodeExecutable || 'node',
      args: [mediaMcpScriptPath],
      env: {
        HANTON_HOME: hantonHome,
        HANTON_HUB_URL: cleanHub,
      },
      enabled: true,
      toolCallTimeoutMs: 300_000,
      toolLoading: 'eager',
    },
  };

  for (const mcp of remoteMcps) {
    if (!mcp.mcpGatewayUrl) continue;
    const serverName = makeMcpServerName(mcp.slug, usedMcpNames);
    mcpServers[serverName] = {
      transport: 'streamable-http',
      url: mcp.mcpGatewayUrl,
      headers: {
        Authorization: `Bearer ${opts.accessToken}`,
      },
      enabled: true,
      toolCallTimeoutMs: 30_000,
      toolLoading: 'eager',
    };
  }

  for (const lmcp of localMcps) {
    const manifest = lmcp.manifest as McpLocalManifest;
    if (!manifest.command) continue;
    const serverName = makeMcpServerName(lmcp.slug, usedMcpNames);
    mcpServers[serverName] = {
      transport: 'stdio',
      command: manifest.command,
      args: Array.isArray(manifest.args) ? manifest.args : [],
      enabled: true,
      toolCallTimeoutMs: 30_000,
      toolLoading: 'eager',
    };
  }

  const patchDoc: Array<Record<string, unknown>> = [{ insert: patchInserts }];

  patchDoc.push({
    id: 'mcp-manager',
    config: {
      servers: mcpServers,
    },
  });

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

  const patchPath = path.join(hantonHome, 'cordis.patch.yml');
  const prevPatchYaml = fs.existsSync(patchPath) ? fs.readFileSync(patchPath, 'utf8') : '';
  // Guard against transient empty chat-model list wiping a healthy existing cordis.patch.yml
  if (bootstrap.llmProxy.models.length === 0 && prevPatchYaml.includes('hanton-cloud-provider')) {
    const nextState: SyncStateDisk = {
      hashes: nextHashes,
      managedSkills: nextManagedSkills,
      managedCliFiles: nextManagedCliFiles,
    };
    writeFileIfChanged(cacheMetaPath, JSON.stringify(nextState, null, 2));
    return {
      syncedAt: new Date().toISOString(),
      skillsCount,
      remoteMcpCount: remoteMcps.length,
      localMcpCount: localMcps.length,
      cliInstalledCount,
      skillsChanged,
      patchChanged: false,
      pendingApprovalAssets,
      bootstrap,
    };
  }
  const nextPatchYaml = `# Auto-managed by @hanton/dsh-team-hub\n${yaml.dump(patchDoc, { lineWidth: 120 })}`;
  // Compare structurally ignoring pure Bearer access-token rotations so token refresh never forces a workspace reload
  const stripBearer = (s: string) => s.replace(/Authorization:\s*Bearer\s+[^\r\n]+/g, 'Authorization: Bearer <TOKEN>');
  const structuralChanged = sha256(stripBearer(prevPatchYaml)) !== sha256(stripBearer(nextPatchYaml));
  if (prevPatchYaml !== nextPatchYaml) {
    fs.writeFileSync(patchPath, nextPatchYaml, 'utf8');
  }
  const patchChanged = structuralChanged;

  void profileName;
  const nextState: SyncStateDisk = {
    hashes: nextHashes,
    managedSkills: nextManagedSkills,
    managedCliFiles: nextManagedCliFiles,
  };
  writeFileIfChanged(cacheMetaPath, JSON.stringify(nextState, null, 2));

  return {
    syncedAt: new Date().toISOString(),
    skillsCount,
    remoteMcpCount: remoteMcps.length,
    localMcpCount: localMcps.length,
    cliInstalledCount,
    skillsChanged,
    patchChanged,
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
          `Synced Hanton Cloud Hub: ${rep.skillsCount} skills, ${rep.remoteMcpCount + rep.localMcpCount} MCPs, ${rep.cliInstalledCount} CLIs`,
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
