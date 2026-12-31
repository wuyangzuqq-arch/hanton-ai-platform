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
  getMediaState: () => ipcRenderer.invoke('media:get-state'),
  setMediaSelection: (patch: { imageModel?: string; videoModel?: string }) =>
    ipcRenderer.invoke('media:set-selection', patch),
  onMediaStateUpdated: (
    cb: (state: {
      imageModel: string;
      videoModel: string;
      imageModels: Array<{ id: string; displayName?: string }>;
      videoModels: Array<{ id: string; displayName?: string }>;
    }) => void,
  ) => {
    const handler = (
      _e: Electron.IpcRendererEvent,
      state: {
        imageModel: string;
        videoModel: string;
        imageModels: Array<{ id: string; displayName?: string }>;
        videoModels: Array<{ id: string; displayName?: string }>;
      },
    ) => cb(state);
    ipcRenderer.on('hanton:media-state', handler);
    return () => ipcRenderer.removeListener('hanton:media-state', handler);
  },
  onSkillLabelsUpdated: (cb: (labels: Record<string, string>) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, labels: Record<string, string>) => cb(labels);
    ipcRenderer.on('hanton:skill-labels', handler);
    return () => ipcRenderer.removeListener('hanton:skill-labels', handler);
  },
});
