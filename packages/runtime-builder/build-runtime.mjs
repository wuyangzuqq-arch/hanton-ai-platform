import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * External-Assembly Runtime Builder:
 * Installs the pinned official @deepseek-ai/dsh package + injects @hanton/dsh-branding and @hanton/dsh-team-hub
 * into a self-contained incremental runtime archive (`runtime-<platform>-v<ver>.tar.gz` + `.sha256`).
 * Zero edits to upstream DeepSeek Harness source code!
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

const DSH_UPSTREAM_VERSION = process.env.DSH_UPSTREAM_VERSION || '0.4.0-rc.2';
const RUNTIME_VERSION = (process.env.HANTON_RUNTIME_VERSION || `1.0.0-dsh.${DSH_UPSTREAM_VERSION}`).replace(/^v/i, '');
const PLATFORM = process.env.TARGET_PLATFORM || (process.platform === 'win32' ? 'win32-x64' : `${process.platform}-${process.arch}`);

const outDir = path.join(rootDir, 'release', 'runtimes');
const stageDir = path.join(outDir, `stage-${PLATFORM}-${RUNTIME_VERSION}`);

fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

const stagePkg = {
  name: 'hanton-dsh-runtime',
  version: RUNTIME_VERSION,
  private: true,
  dependencies: {
    '@deepseek-ai/dsh': DSH_UPSTREAM_VERSION,
  },
};

fs.writeFileSync(path.join(stageDir, 'package.json'), JSON.stringify(stagePkg, null, 2));

console.log(`[runtime-builder] Installing official @deepseek-ai/dsh@${DSH_UPSTREAM_VERSION} for ${PLATFORM}...`);
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
execFileSync(npmCmd, ['install', '--omit=dev', '--no-audit', '--no-fund'], {
  cwd: stageDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

// Safely prune non-runtime dev files (*.map, *.d.ts, test suites, docs, examples, wrong-platform prebuilds,
// and empty directories) to dramatically shrink installer size and accelerate Windows NSIS install!
let prunedCount = 0;
const isWinTarget = PLATFORM.startsWith('win32');
function pruneDevBloat(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  const normDir = dir.replace(/\\/g, '/').toLowerCase();
  const inSkills = normDir.includes('/skills');

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const lower = entry.name.toLowerCase();
    if (entry.isDirectory()) {
      if (
        (!inSkills &&
          (lower === '__tests__' ||
            lower === 'tests' ||
            lower === 'test' ||
            lower === 'docs' ||
            lower === 'doc' ||
            lower === 'example' ||
            lower === 'examples' ||
            lower === 'benchmark' ||
            lower === 'benchmarks' ||
            lower === 'coverage' ||
            lower === '.github' ||
            lower === '.vscode')) ||
        (isWinTarget &&
          (lower.includes('darwin') ||
            lower.includes('linux-') ||
            lower === 'win32-ia32' ||
            lower === 'win32-arm64' ||
            lower === 'android-arm' ||
            lower === 'android-arm64'))
      ) {
        fs.rmSync(full, { recursive: true, force: true });
        prunedCount++;
        continue;
      }
      pruneDevBloat(full);
      // Remove directories left completely empty after pruning
      try {
        if (fs.readdirSync(full).length === 0) {
          fs.rmdirSync(full);
          prunedCount++;
        }
      } catch {}
    } else {
      if (
        lower.endsWith('.map') ||
        lower.endsWith('.d.ts') ||
        lower.endsWith('.d.mts') ||
        lower.endsWith('.d.cts') ||
        lower.endsWith('.tsbuildinfo') ||
        lower.endsWith('.flow') ||
        lower.endsWith('.coffee') ||
        lower === '.npmignore' ||
        lower === '.eslintrc' ||
        lower === '.eslintrc.json' ||
        lower === '.prettierrc' ||
        lower === '.editorconfig' ||
        lower === 'tsconfig.json' ||
        (!inSkills && /^(readme|changelog|history|contributing|authors|security)(\..+)?\.md$/i.test(entry.name))
      ) {
        fs.rmSync(full, { force: true });
        prunedCount++;
      }
    }
  }
}
pruneDevBloat(path.join(stageDir, 'node_modules'));
console.log(`[runtime-builder] Pruned ${prunedCount} non-runtime dev/doc/map/d.ts/prebuild items for fast Windows installation.`);

// Copy pre-built Hanton plugins alongside official DSH installation
const pluginsDir = path.join(stageDir, 'hanton-plugins');
fs.mkdirSync(pluginsDir, { recursive: true });
for (const pkgName of ['dsh-branding', 'dsh-team-hub', 'shared-types']) {
  const src = path.join(rootDir, 'packages', pkgName);
  const dst = path.join(pluginsDir, pkgName);
  fs.cpSync(path.join(src, 'dist'), path.join(dst, 'dist'), { recursive: true });
  fs.copyFileSync(path.join(src, 'package.json'), path.join(dst, 'package.json'));
}

const manifest = {
  runtimeVersion: RUNTIME_VERSION,
  dshUpstreamVersion: DSH_UPSTREAM_VERSION,
  platform: PLATFORM,
  builtAt: new Date().toISOString(),
  entryBin: 'node_modules/@deepseek-ai/dsh/lib/bin.js',
};
fs.writeFileSync(path.join(stageDir, 'runtime-manifest.json'), JSON.stringify(manifest, null, 2));

const tarballName = `runtime-${PLATFORM}-v${RUNTIME_VERSION}.tar.gz`;
const tarballPath = path.join(outDir, tarballName);
console.log(`[runtime-builder] Archiving ${tarballName}...`);
execFileSync('tar', ['-czf', tarballPath, '-C', stageDir, '.'], { stdio: 'inherit' });

const hash = crypto.createHash('sha256').update(fs.readFileSync(tarballPath)).digest('hex');
fs.writeFileSync(`${tarballPath}.sha256`, `${hash}  ${tarballName}\n`);
fs.writeFileSync(
  path.join(outDir, `runtime-${PLATFORM}-latest.json`),
  JSON.stringify({ ...manifest, tarballName, sha256: hash, sizeBytes: fs.statSync(tarballPath).size }, null, 2),
);

console.log(`[runtime-builder] Done! ${tarballPath}`);
console.log(`[runtime-builder] SHA-256: ${hash}`);
