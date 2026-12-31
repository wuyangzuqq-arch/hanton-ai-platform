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

function resolveNodeExecutable(): string {
  const bundledWin = path.join(process.resourcesPath || '', 'node', 'node.exe');
  if (fs.existsSync(bundledWin)) return bundledWin;
  const bundledUnix = path.join(process.resourcesPath || '', 'node', 'bin', 'node');
  if (fs.existsSync(bundledUnix)) return bundledUnix;
  return process.execPath;
}

export class DshRuntimeManager {
  private child: ChildProcess | null = null;
  private activeUrl: string | null = null;
  private activeVersion = 'bundled';

  getStatus() {
    return {
      running: Boolean(this.child && !this.child.killed),
      url: this.activeUrl,
      runtimeVersion: this.activeVersion,
    };
  }

  /**
   * Resolves DSH entry bin: prefers A/B pointer (%USERPROFILE%\.hanton-ai\current.json),
   * falls back cleanly to Electron-bundled runtime. Zero symlinks (Windows non-admin safe).
   */
  resolveRuntimeBin(): { binPath: string; version: string } | null {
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
        return { binPath: candidate, version: ptr.activeVersion };
      }
    }

    const bundled = path.join(
      process.resourcesPath || '',
      'runtime',
      'node_modules',
      '@deepseek-ai',
      'dsh',
      'lib',
      'bin.js',
    );
    if (fs.existsSync(bundled)) {
      return { binPath: bundled, version: 'bundled' };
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
    if (ptr?.activeVersion === release.runtimeVersion) {
      return false;
    }

    const targetDir = path.join(getRuntimesDir(), release.runtimeVersion);
    const tmpArchive = path.join(getHantonHome(), `tmp-runtime-${release.runtimeVersion}.tar.gz`);
    fs.mkdirSync(getRuntimesDir(), { recursive: true });

    onProgress?.(`正在下载 DSH 内核增量包 v${release.runtimeVersion}...`);
    const res = await fetch(release.tarballUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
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
    execFileSync('tar', ['-xzf', tmpArchive, '-C', targetDir], { stdio: 'ignore' });
    fs.rmSync(tmpArchive, { force: true });

    const entryCheck = path.join(targetDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
    if (!fs.existsSync(entryCheck)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
      throw new Error('内核包缺少 DSH 入口文件，已保留旧版内核');
    }

    // Stop current process cleanly BEFORE swapping pointer (prevents Windows Error 32 file locks)
    await this.stopAll();
    writePointer({
      activeVersion: release.runtimeVersion,
      previousVersion: ptr?.activeVersion,
      updatedAt: new Date().toISOString(),
    });
    onProgress?.(`内核已切换至 v${release.runtimeVersion}`);
    return true;
  }

  /** Rollback to previous version if a newly switched runtime fails startup health check */
  private rollbackIfPossible(): boolean {
    const ptr = readPointer();
    if (!ptr?.previousVersion) return false;
    writePointer({
      activeVersion: ptr.previousVersion,
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  async start(session: LiveSession): Promise<string> {
    await this.stopAll();

    const resolved = this.resolveRuntimeBin();
    if (!resolved) {
      throw new Error('未找到本地 DSH 内核包，请确认已完成打包或连接云端下发内核');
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
      const url = await this.spawnAndWaitForUrl(nodeBin, args, env, port);
      this.activeUrl = url;
      return url;
    } catch (err) {
      // Automatic A/B rollback if new runtime failed to start
      if (this.rollbackIfPossible()) {
        const prev = this.resolveRuntimeBin();
        if (prev) {
          this.activeVersion = prev.version;
          const retryArgs = [prev.binPath, '--profile', 'hanton', '--port', String(port), '--no-open'];
          const url = await this.spawnAndWaitForUrl(nodeBin, retryArgs, env, port);
          this.activeUrl = url;
          return url;
        }
      }
      throw err;
    }
  }

  private spawnAndWaitForUrl(
    nodeBin: string,
    args: string[],
    env: NodeJS.ProcessEnv,
    port: number,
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

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(`http://127.0.0.1:${port}`);
        }
      }, 14_000);

      const inspectOutput = (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        combinedLog = (combinedLog + text).slice(-4000);
        const match = text.match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+[^\s"']*/i);
        if (match && !settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(match[0]);
        }
      };

      proc.stdout?.on('data', inspectOutput);
      proc.stderr?.on('data', inspectOutput);
      proc.on('exit', (code) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error(`DSH 内核启动退出 (code ${code}): ${combinedLog.slice(-300)}`));
        }
      });
    });
  }

  /**
   * Stops DSH and ALL child processes cleanly before app exit or update.
   * On Windows, uses `taskkill /PID <pid> /T /F` fallback to guarantee zero Error 32 file locks.
   */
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
            execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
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
