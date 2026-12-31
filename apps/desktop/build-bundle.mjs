import { build } from 'esbuild';

/**
 * Bundles Electron main & preload into self-contained CJS files (inlining workspace packages
 * like @hanton/dsh-branding, @hanton/dsh-team-hub, and js-yaml) so Windows app.asar has zero
 * symlink or ESM-interop issues.
 */
await build({
  entryPoints: ['src/main/index.ts', 'src/main/preload.ts', 'src/main/workspace-preload.ts'],
  outdir: 'dist/main',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron', 'electron-updater'],
  sourcemap: true,
});

console.log('[desktop] Bundled dist/main/index.js and dist/main/preload.js cleanly.');
