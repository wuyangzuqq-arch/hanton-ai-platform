import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import crypto from 'node:crypto';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import type { RuntimeReleaseRecord } from '@hanton/shared-types';
import { getHantonHome, type LiveSession } from './auth';

interface CurrentPointer {
  activeVersion: string;
  previousVersion?: string;
  updatedAt: string;
}

function getPointerPath(): string {
  return path.join(getHantonHome(), 'current.json');
}

function getRuntimesDir(): string {
  return path.join(getHantonHome(), 'runtimes');
}

function readPointer(): CurrentPointer | null {
  const p = getPointerPath();
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8')) as CurrentPointer;
  } catch {
    return null;
  }
}

function writePointer(ptr: CurrentPointer): void {
  fs.mkdirSync(getHantonHome(), { recursive: true });
  fs.writeFileSync(getPointerPath(), JSON.stringify(ptr, null, 2), 'utf8');
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to allocate loopback port'));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

export function resolveNodeExecutable(): string {
  const bundledWin = path.join(process.resourcesPath || '', 'node', 'node.exe');
  if (fs.existsSync(bundledWin)) return bundledWin;
  const bundledUnix = path.join(process.resourcesPath || '', 'node', 'bin', 'node');
  if (fs.existsSync(bundledUnix)) return bundledUnix;
  return process.execPath;
}

function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

function readBundledRuntimeVersion(): string {
  const manifestPath = path.join(process.resourcesPath || '', 'runtime', 'runtime-manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { runtimeVersion?: string };
      if (m.runtimeVersion) return m.runtimeVersion;
    } catch {
      // ignore
    }
  }
  return '1.0.5';
}

export class DshRuntimeManager {
  private child: ChildProcess | null = null;
  private activeUrl: string | null = null;
  private activeVersion = 'bundled';
  private lastError: string | null = null;

  getStatus() {
    return {
      running: Boolean(this.child && !this.child.killed),
      url: this.activeUrl,
      runtimeVersion: this.activeVersion,
      lastError: this.lastError,
    };
  }

  /**
   * Unpacks the single bundled runtime.tar.gz (immune to electron-builder's node_modules exclusion!)
   * into %USERPROFILE%\.hanton-ai\runtimes\<version> on first launch.
   */
  ensureBundledRuntimeExtracted(onProgress?: (msg: string) => void): void {
    const bundleDir = path.join(process.resourcesPath || '', 'runtime-bundle');
    const tarballPath = path.join(bundleDir, 'runtime.tar.gz');
    const manifestPath = path.join(bundleDir, 'runtime-manifest.json');
    if (!fs.existsSync(tarballPath)) return;

    let bundledVersion = 'bundled-local';
    if (fs.existsSync(manifestPath)) {
      try {
        const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as { runtimeVersion?: string };
        if (m.runtimeVersion) bundledVersion = m.runtimeVersion;
      } catch {
        // ignore
      }
    }

    const targetDir = path.join(getRuntimesDir(), bundledVersion);
    const entryBin = path.join(targetDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');

    if (!fs.existsSync(entryBin)) {
      onProgress?.(`首次启动正在解压本地 AI 工作台内核 v${bundledVersion}（仅首次需要约 10 秒）...`);
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.mkdirSync(targetDir, { recursive: true });
      execFileSync('tar', ['-xzf', tarballPath, '-C', targetDir], { stdio: 'ignore', windowsHide: true });
    }

    // Point current.json here if no valid runtime is currently active
    const ptr = readPointer();
    const curBin = ptr?.activeVersion
      ? path.join(getRuntimesDir(), ptr.activeVersion, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
      : '';
    if (!curBin || !fs.existsSync(curBin)) {
      writePointer({
        activeVersion: bundledVersion,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  /**
   * Resolves DSH entry bin:
   * - Prefers the pre-unpacked bundled resources/runtime whenever its version >= current.json
   *   (zero first-launch extraction AND instant upgrade when installing a newer .exe!)
   * - Uses A/B pointer (%USERPROFILE%\.hanton-ai\current.json) when a newer cloud incremental
   *   hot-update tarball has been applied. Zero symlinks (Windows non-admin safe).
   */
  resolveRuntimeBin(): { binPath: string; version: string } | null {
    const bundled = path.join(
      process.resourcesPath || '',
      'runtime',
      'node_modules',
      '@deepseek-ai',
      'dsh',
      'lib',
      'bin.js',
    );
    const hasBundled = fs.existsSync(bundled);
    const bundledVersion = hasBundled ? readBundledRuntimeVersion() : '';

    const ptr = readPointer();
    if (ptr?.activeVersion) {
      const candidate = path.join(
        getRuntimesDir(),
        ptr.activeVersion,
        'node_modules',
        '@deepseek-ai',
        'dsh',
        'lib',
        'bin.js',
      );
      if (fs.existsSync(candidate)) {
        if (!hasBundled || compareVersions(ptr.activeVersion, bundledVersion) > 0) {
          return { binPath: candidate, version: ptr.activeVersion };
        }
      }
    }

    if (hasBundled) {
      return { binPath: bundled, version: bundledVersion };
    }

    return null;
  }

  /**
   * Downloads, SHA-256 verifies, extracts into a fresh versioned directory, and atomically switches current.json.
   */
  async applyIncrementalRuntimeUpdate(
    release: RuntimeReleaseRecord,
    accessToken: string,
    onProgress?: (msg: string) => void,
  ): Promise<boolean> {
    const ptr = readPointer();
    const existingBin = ptr?.activeVersion
      ? path.join(getRuntimesDir(), ptr.activeVersion, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
      : '';
    if (ptr?.activeVersion === release.runtimeVersion && fs.existsSync(existingBin)) {
      return false;
    }

    const targetDir = path.join(getRuntimesDir(), release.runtimeVersion);
    const tmpArchive = path.join(getHantonHome(), `tmp-runtime-${release.runtimeVersion}.tar.gz`);
    fs.mkdirSync(getRuntimesDir(), { recursive: true });

    onProgress?.(`正在从云端下载 DSH 内核包 v${release.runtimeVersion}...`);
    const headers: Record<string, string> = {};
    // Only send Hub Authorization header to Hub origin, not external GitHub S3 redirects
    if (!release.tarballUrl.includes('github.com') && !release.tarballUrl.includes('githubusercontent.com')) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const res = await fetch(release.tarballUrl, { headers });
    if (!res.ok) throw new Error(`下载内核包失败 (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());

    const digest = crypto.createHash('sha256').update(buf).digest('hex');
    if (digest.toLowerCase() !== release.sha256.toLowerCase()) {
      throw new Error('内核包 SHA-256 校验失败，已中止更新');
    }

    fs.writeFileSync(tmpArchive, buf);
    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.mkdirSync(targetDir, { recursive: true });

    onProgress?.(`正在解压并校验内核 v${release.runtimeVersion}...`);
    execFileSync('tar', ['-xzf', tmpArchive, '-C', targetDir], { stdio: 'ignore', windowsHide: true });
    fs.rmSync(tmpArchive, { force: true });

    const entryCheck = path.join(targetDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
    if (!fs.existsSync(entryCheck)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
      throw new Error('内核包缺少 DSH 入口文件，已保留旧版内核');
    }

    await this.stopAll();
    writePointer({
      activeVersion: release.runtimeVersion,
      previousVersion: ptr?.activeVersion,
      updatedAt: new Date().toISOString(),
    });
    onProgress?.(`内核已切换至 v${release.runtimeVersion}`);
    return true;
  }

  private rollbackIfPossible(): boolean {
    const ptr = readPointer();
    if (!ptr?.previousVersion) return false;
    writePointer({
      activeVersion: ptr.previousVersion,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  async start(session: LiveSession, onProgress?: (msg: string) => void): Promise<string> {
    await this.stopAll();
    this.lastError = null;

    this.ensureBundledRuntimeExtracted(onProgress);

    const resolved = this.resolveRuntimeBin();
    if (!resolved) {
      const msg = '未找到本地 AI 工作台内核，请联系管理员在云端发布内核包或重新安装新版客户端';
      this.lastError = msg;
      throw new Error(msg);
    }

    this.activeVersion = resolved.version;
    const port = await findFreePort();
    const hantonHome = getHantonHome();
    const teamBinDir = path.join(hantonHome, 'team-bin');
    const profileDir = path.join(hantonHome, 'profiles', 'hanton');
    fs.mkdirSync(teamBinDir, { recursive: true });

    const profilePkg = path.join(profileDir, 'package.json');
    const args = [resolved.binPath, '--profile', 'hanton'];
    if (!fs.existsSync(profilePkg)) {
      args.push('--from-default-profile', 'web');
    }
    args.push('--port', String(port), '--no-open');

    const nodeBin = resolveNodeExecutable();
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DSH_HOME: hantonHome,
      HANTON_HUB_URL: session.hubUrl,
      HANTON_SESSION_TOKEN: session.accessToken,
      PATH: `${teamBinDir}${path.delimiter}${process.env.PATH || ''}`,
    };
    if (nodeBin === process.execPath) {
      env.ELECTRON_RUN_AS_NODE = '1';
    }

    try {
      onProgress?.(`正在启动 AI 对话工作台内核 (v${resolved.version})...`);
      const url = await this.spawnAndWaitForUrl(nodeBin, args, env);
      this.activeUrl = url;
      return url;
    } catch (err) {
      if (this.rollbackIfPossible()) {
        const prev = this.resolveRuntimeBin();
        if (prev) {
          this.activeVersion = prev.version;
          const retryArgs = [prev.binPath, '--profile', 'hanton', '--port', String(port), '--no-open'];
          const url = await this.spawnAndWaitForUrl(nodeBin, retryArgs, env);
          this.activeUrl = url;
          return url;
        }
      }
      this.lastError = (err as Error).message;
      throw err;
    }
  }

  private spawnAndWaitForUrl(
    nodeBin: string,
    args: string[],
    env: NodeJS.ProcessEnv,
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const proc = spawn(nodeBin, args, {
        env,
        cwd: os.homedir(),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      this.child = proc;

      let settled = false;
      let combinedLog = '';

      // Generous 45s timeout for Windows Defender first-run scan of node.exe + DSH modules
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(`AI 工作台内核启动超时（45秒）：${combinedLog.slice(-300) || '无日志输出'}`));
        }
      }, 45_000);

      const inspectOutput = (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        combinedLog = (combinedLog + text).slice(-6000);
        // Match DSH printed URL including ?token=... so WebContentsView authenticates automatically
        const match = text.match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+\/[^\s"']*/i);
        if (match && !settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(match[0]);
        }
      };

      proc.stdout?.on('data', inspectOutput);
      proc.stderr?.on('data', inspectOutput);
      proc.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error(`无法启动内核进程 (${nodeBin}): ${err.message}`));
        }
      });
      proc.on('exit', (code) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error(`AI 工作台内核异常退出 (code ${code}): ${combinedLog.slice(-400)}`));
        }
      });
    });
  }

  async stopAll(): Promise<void> {
    const proc = this.child;
    this.child = null;
    this.activeUrl = null;
    if (!proc || proc.killed || !proc.pid) return;

    const pid = proc.pid;
    try {
      proc.kill('SIGTERM');
    } catch {
      // ignore
    }

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        if (process.platform === 'win32') {
          try {
            execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
          } catch {
            // process already gone
          }
        } else {
          try {
            proc.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
        resolve();
      }, 2500);

      proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}
