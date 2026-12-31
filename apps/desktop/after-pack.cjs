const fs = require('node:fs');
const path = require('node:path');

/**
 * electron-builder afterPack hook:
 * Directly copies the pre-unpacked official DSH runtime (including its node_modules/)
 * into win-unpacked/resources/runtime right before NSIS packages the .exe.
 * This completely bypasses electron-builder's hardcoded node_modules exclusion AND
 * guarantees ZERO first-launch extraction delay on Windows!
 */
exports.default = async function afterPack(context) {
  const srcRuntime = path.join(__dirname, 'resources', 'runtime');
  const dstRuntime = path.join(context.appOutDir, 'resources', 'runtime');

  if (!fs.existsSync(srcRuntime)) {
    throw new Error(`[afterPack] Missing staged runtime directory: ${srcRuntime}`);
  }

  console.log(`[afterPack] Copying pre-unpacked DSH runtime into ${dstRuntime}...`);
  fs.rmSync(dstRuntime, { recursive: true, force: true });
  fs.cpSync(srcRuntime, dstRuntime, { recursive: true });

  const verifyBin = path.join(dstRuntime, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
  if (!fs.existsSync(verifyBin)) {
    throw new Error(`[afterPack] Verification failed: missing ${verifyBin}`);
  }
  console.log(`[afterPack] VERIFIED pre-unpacked DSH runtime ready at ${verifyBin}`);
};
