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

// Safely prune non-runtime dev files (*.map, *.d.ts, package-root test/docs/examples, wrong-platform prebuilds,
// and empty directories) WITHOUT EVER touching runtime code folders (dist/, lib/, src/, build/, yaml/dist/doc, etc.).
let prunedCount = 0;
const isWinTarget = PLATFORM.startsWith('win32');
const PKG_ROOT_DEV_DIRS = new Set([
  '__tests__',
  'tests',
  'test',
  'docs',
  'example',
  'examples',
  'benchmark',
  'benchmarks',
  'coverage',
  '.github',
  '.vscode',
]);
const NON_WIN_PREBUILD_DIRS = new Set([
  'darwin-arm64',
  'darwin-x64',
  'linux-x64',
  'linux-arm64',
  'linux-arm',
  'win32-ia32',
  'win32-arm64',
  'android-arm',
  'android-arm64',
]);

function pruneDevBloat(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  const normDir = dir.replace(/\\/g, '/').toLowerCase();
  const inSkills = normDir.includes('/skills');
  const isPkgRoot = entries.some((e) => !e.isDirectory() && e.name === 'package.json');
  const isPrebuildParent = normDir.endsWith('/prebuilds') || normDir.endsWith('/native/bin');
  // DSH plugin manager renders each @deepseek-ai bundle's docs/DETAIL*.md, preview*.svg and README*.md as the
  // plugin detail page, so keep them (only the core @deepseek-ai/dsh/docs is unreferenced at runtime).
  const isDshBundle = /\/@deepseek-ai\/[^/]+$/.test(normDir) && !normDir.endsWith('/@deepseek-ai/dsh');

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const lower = entry.name.toLowerCase();
    if (entry.isDirectory()) {
      if (
        (!inSkills && isPkgRoot && PKG_ROOT_DEV_DIRS.has(lower) && !(isDshBundle && lower === 'docs')) ||
        (isWinTarget && isPrebuildParent && NON_WIN_PREBUILD_DIRS.has(lower))
      ) {
        fs.rmSync(full, { recursive: true, force: true });
        prunedCount++;
        continue;
      }
      pruneDevBloat(full);
      // Remove directories left completely empty after pruning (never remove package root or code dirs)
      try {
        if (!isPkgRoot && fs.readdirSync(full).length === 0) {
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
        (!inSkills && isPkgRoot && !normDir.includes('/@deepseek-ai/') && /^(readme|changelog|history|contributing|authors|security)(\..+)?\.md$/i.test(entry.name))
      ) {
        fs.rmSync(full, { force: true });
        prunedCount++;
      }
    }
  }
}
pruneDevBloat(path.join(stageDir, 'node_modules'));
console.log(`[runtime-builder] Safely pruned ${prunedCount} non-runtime dev/doc/map/d.ts/prebuild items.`);

// Mandatory post-prune runtime boot smoke test: verify official DSH loads yaml, cordis, and full config cleanly!
const dshEntry = path.join(stageDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
const smokeHome = path.join(outDir, `.smoke-home-${Date.now()}`);
fs.mkdirSync(smokeHome, { recursive: true });
try {
  execFileSync(process.execPath, [dshEntry, '--profile', 'web', '--dump-config'], {
    cwd: stageDir,
    env: { ...process.env, DSH_HOME: smokeHome },
    stdio: 'pipe',
    timeout: 60_000,
  });
  console.log('[runtime-builder] Post-prune DSH --dump-config boot verification PASSED!');
} finally {
  fs.rmSync(smokeHome, { recursive: true, force: true });
}

// Gate 2: every plugin detail document declared in @deepseek-ai/*/locale/*.json ("detail": "docs/DETAIL.md") must survive pruning
const dshScopeDir = path.join(stageDir, 'node_modules', '@deepseek-ai');
const missingDetails = [];
for (const pkg of fs.readdirSync(dshScopeDir)) {
  const localeDir = path.join(dshScopeDir, pkg, 'locale');
  if (!fs.existsSync(localeDir)) continue;
  for (const lf of fs.readdirSync(localeDir).filter((f) => f.endsWith('.json'))) {
    const text = fs.readFileSync(path.join(localeDir, lf), 'utf8');
    for (const m of text.matchAll(/"detail"\s*:\s*"([^"]+)"/g)) {
      if (!fs.existsSync(path.join(dshScopeDir, pkg, m[1]))) missingDetails.push(`@deepseek-ai/${pkg}/${m[1]}`);
    }
  }
}
if (missingDetails.length > 0) {
  throw new Error(`[runtime-builder] Pruning removed ${missingDetails.length} plugin detail docs: ${missingDetails.slice(0, 5).join(', ')}`);
}
console.log('[runtime-builder] Plugin detail documents verification PASSED!');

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
