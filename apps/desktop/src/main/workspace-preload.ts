import { contextBridge, ipcRenderer } from 'electron';

/**
 * Minimal, Zero-Secret bridge exposed inside the DSH WebContentsView so the native
 * Liquid Glass 「插件中心」 panel can display cloud + local skills, import local skills,
 * and submit Skills/MCPs with title & description to the Cloud Admin review queue.
 */
contextBridge.exposeInMainWorld('hantonBridge', {
  getPluginCenterData: () => ipcRenderer.invoke('plugin-center:data'),
  importLocalSkill: (mode: 'file' | 'folder') => ipcRenderer.invoke('plugin-center:import-skill', mode),
  submitLocalSkill: (payload: {
    dirPath: string;
    slug: string;
    name: string;
    description: string;
    version?: string;
  }) => ipcRenderer.invoke('plugin-center:submit-skill', payload),
  submitMcp: (payload: {
    type: 'mcp_remote' | 'mcp_local';
    slug: string;
    name: string;
    description: string;
    version?: string;
    upstreamUrl?: string;
    authToken?: string;
    command?: string;
    args?: string;
  }) => ipcRenderer.invoke('plugin-center:submit-mcp', payload),
  openAdminPortal: () => ipcRenderer.invoke('shell:open-admin'),
  logout: () => ipcRenderer.invoke('auth:logout'),
  onSkillLabelsUpdated: (cb: (labels: Record<string, string>) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, labels: Record<string, string>) => cb(labels);
    ipcRenderer.on('hanton:skill-labels', handler);
    return () => ipcRenderer.removeListener('hanton:skill-labels', handler);
  },
});
