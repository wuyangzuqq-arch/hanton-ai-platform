import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('hantonDesktop', {
  getDefaults: () => ipcRenderer.invoke('auth:defaults'),
  restoreSession: () => ipcRenderer.invoke('auth:restore'),
  login: (payload: { hubUrl: string; username: string; password: string }) =>
    ipcRenderer.invoke('auth:login', payload),
  logout: () => ipcRenderer.invoke('auth:logout'),
  switchTab: (tab: 'workspace' | 'market') => ipcRenderer.invoke('ui:switch-tab', tab),
  retryWorkspace: () => ipcRenderer.invoke('workspace:retry'),
  syncNow: () => ipcRenderer.invoke('hub:sync-now'),
  approveAsset: (slug: string) => ipcRenderer.invoke('hub:approve-asset', slug),
  openAdminPortal: () => ipcRenderer.invoke('shell:open-admin'),
  installShellUpdate: () => ipcRenderer.invoke('updater:install'),
  onStatusEvent: (cb: (event: { kind: string; payload: unknown }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { kind: string; payload: unknown }) => cb(data);
    ipcRenderer.on('hanton:event', handler);
    return () => ipcRenderer.removeListener('hanton:event', handler);
  },
});
