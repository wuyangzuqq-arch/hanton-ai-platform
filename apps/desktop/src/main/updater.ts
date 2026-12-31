import { autoUpdater } from 'electron-updater';
import type { DshRuntimeManager } from './runtime-manager';

export function setupShellAutoUpdater(
  runtimeManager: DshRuntimeManager,
  onStatus: (status: string) => void,
): { checkNow: () => void; installNow: () => Promise<void> } {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => onStatus('checking'));
  autoUpdater.on('update-available', (info) => onStatus(`available:${info.version}`));
  autoUpdater.on('update-not-available', () => onStatus('up-to-date'));
  autoUpdater.on('update-downloaded', (info) => onStatus(`ready:${info.version}`));
  autoUpdater.on('error', () => onStatus('idle'));

  return {
    checkNow: () => {
      void autoUpdater.checkForUpdates().catch(() => {});
    },
    installNow: async () => {
      // Terminate all child processes first so Windows NSIS updater never hits Error 32 lock
      await runtimeManager.stopAll();
      autoUpdater.quitAndInstall(false, true);
    },
  };
}
