import path from 'node:path';
import { app, BrowserWindow, ipcMain, WebContentsView } from 'electron';
import { BRANDING_OVERLAY_CSS, BRANDING_OVERLAY_JS } from '@hanton/dsh-branding';
import { approveUnverifiedAsset, syncHantonHub } from '@hanton/dsh-team-hub';
import {
  clearStoredAuth,
  getDefaultHubUrl,
  getHantonHome,
  loadStoredAuth,
  loginWithPassword,
  refreshLiveSession,
  requestWebTicket,
  type LiveSession,
} from './auth';
import { DshRuntimeManager } from './runtime-manager';
import { setupShellAutoUpdater } from './updater';

const TOP_BAR_HEIGHT = 58;

let mainWindow: BrowserWindow | null = null;
let workspaceView: WebContentsView | null = null;
let marketView: WebContentsView | null = null;
let activeTab: 'workspace' | 'market' = 'workspace';
let liveSession: LiveSession | null = null;
let refreshTimer: NodeJS.Timeout | null = null;
let syncTimer: NodeJS.Timeout | null = null;

const runtimeManager = new DshRuntimeManager();
let updaterCtrl: { checkNow: () => void; installNow: () => Promise<void> } | null = null;

function emitToShell(kind: string, payload: unknown) {
  mainWindow?.webContents.send('hanton:event', { kind, payload });
}

function layoutViews() {
  if (!mainWindow) return;
  const [w, h] = mainWindow.getContentSize();
  const bounds = { x: 0, y: TOP_BAR_HEIGHT, width: w, height: Math.max(0, h - TOP_BAR_HEIGHT) };
  const hidden = { x: 0, y: 0, width: 0, height: 0 };

  if (workspaceView) {
    const showWs = activeTab === 'workspace' && Boolean(liveSession);
    workspaceView.setVisible(showWs);
    workspaceView.setBounds(showWs ? bounds : hidden);
  }
  if (marketView) {
    const showMk = activeTab === 'market' && Boolean(liveSession);
    marketView.setVisible(showMk);
    marketView.setBounds(showMk ? bounds : hidden);
  }
}

function destroyViews() {
  if (mainWindow && workspaceView) {
    mainWindow.contentView.removeChildView(workspaceView);
    workspaceView = null;
  }
  if (mainWindow && marketView) {
    mainWindow.contentView.removeChildView(marketView);
    marketView = null;
  }
}

async function forceLogout(reason: string) {
  if (refreshTimer) clearInterval(refreshTimer);
  if (syncTimer) clearInterval(syncTimer);
  refreshTimer = null;
  syncTimer = null;
  liveSession = null;
  clearStoredAuth();
  destroyViews();
  await runtimeManager.stopAll();
  emitToShell('logged-out', { reason });
}

async function startOrRestartWorkspace(session: LiveSession): Promise<string | null> {
  try {
    const dshUrl = await runtimeManager.start(session, (msg) => {
      emitToShell('workspace-state', { state: 'loading', message: msg });
    });

    if (mainWindow) {
      if (workspaceView) {
        mainWindow.contentView.removeChildView(workspaceView);
        workspaceView = null;
      }
      workspaceView = new WebContentsView();
      workspaceView.setBackgroundColor('#f6efee');
      mainWindow.contentView.addChildView(workspaceView);
      const injectBranding = () => {
        void workspaceView?.webContents.insertCSS(BRANDING_OVERLAY_CSS).catch(() => {});
        void workspaceView?.webContents.executeJavaScript(BRANDING_OVERLAY_JS).catch(() => {});
      };
      workspaceView.webContents.on('dom-ready', injectBranding);
      workspaceView.webContents.on('did-finish-load', injectBranding);
      workspaceView.webContents.on('did-fail-load', (_e, code, desc) => {
        if (code === -3) return; // benign redirect abort (303 auth cookie redirect)
        emitToShell('workspace-state', {
          state: 'error',
          message: `本地工作台页面加载失败 (${code}): ${desc}`,
        });
      });

      layoutViews();
      await workspaceView.webContents.loadURL(dshUrl);
      layoutViews();
      emitToShell('workspace-state', {
        state: 'ready',
        message: `内核 v${runtimeManager.getStatus().runtimeVersion} 运行中`,
      });
    }
    return dshUrl;
  } catch (err) {
    const msg = (err as Error).message || 'AI 工作台启动失败';
    emitToShell('workspace-state', { state: 'error', message: msg });
    return null;
  }
}

async function bootSessionWorkspace(session: LiveSession) {
  liveSession = session;
  emitToShell('status', { text: '正在同步云端能力与内核版本...' });

  const report = await syncHantonHub({
    hubUrl: session.hubUrl,
    accessToken: session.accessToken,
    dshHome: getHantonHome(),
  });

  emitToShell('sync-report', {
    skillsCount: report.skillsCount,
    remoteMcpCount: report.remoteMcpCount + report.localMcpCount,
    cliInstalledCount: report.cliInstalledCount,
    pendingApprovalAssets: report.pendingApprovalAssets,
    runtimeVersion: report.bootstrap.runtimeRelease?.runtimeVersion || runtimeManager.getStatus().runtimeVersion,
  });

  // Show topbar immediately with clear loading state so user sees live progress while runtime unpacks/boots
  activeTab = 'workspace';
  emitToShell('ready', {
    user: session.user,
    activeTab: 'workspace',
    runtime: runtimeManager.getStatus(),
  });
  emitToShell('workspace-state', { state: 'loading', message: '正在准备 AI 对话工作台内核...' });

  // Apply incremental runtime hot-update if cloud targets a newer runtimeVersion
  if (report.bootstrap.runtimeRelease) {
    try {
      await runtimeManager.applyIncrementalRuntimeUpdate(
        report.bootstrap.runtimeRelease,
        session.accessToken,
        (msg) => emitToShell('workspace-state', { state: 'loading', message: msg }),
      );
    } catch (err) {
      emitToShell('workspace-state', {
        state: 'loading',
        message: `云端增量更新跳过 (${(err as Error).message})，使用内置内核启动...`,
      });
    }
  }

  // Prepare Cloud Market view in parallel
  destroyViews();
  if (mainWindow) {
    marketView = new WebContentsView();
    mainWindow.contentView.addChildView(marketView);
    marketView.setVisible(false);
    try {
      const ticket = await requestWebTicket(session);
      void marketView.webContents.loadURL(`${session.hubUrl}/?ticket=${encodeURIComponent(ticket)}`).catch(() => {});
    } catch {
      void marketView.webContents.loadURL(session.hubUrl).catch(() => {});
    }
  }

  await startOrRestartWorkspace(session);

  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(async () => {
    const stored = loadStoredAuth();
    if (!stored) return;
    try {
      liveSession = await refreshLiveSession(stored);
    } catch {
      await forceLogout('您的账号会话已失效或被管理员停用，请重新登录');
    }
  }, 12 * 60 * 1000);

  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(async () => {
    if (!liveSession) return;
    try {
      const r = await syncHantonHub({
        hubUrl: liveSession.hubUrl,
        accessToken: liveSession.accessToken,
        dshHome: getHantonHome(),
      });
      emitToShell('sync-report', {
        skillsCount: r.skillsCount,
        remoteMcpCount: r.remoteMcpCount + r.localMcpCount,
        cliInstalledCount: r.cliInstalledCount,
        pendingApprovalAssets: r.pendingApprovalAssets,
        runtimeVersion: runtimeManager.getStatus().runtimeVersion,
      });
      if (r.patchChanged && liveSession) {
        void startOrRestartWorkspace(liveSession);
      }
    } catch (err) {
      if ((err as Error).name === 'SessionRevokedError') {
        await forceLogout('账号已被停用或会话已下线');
      }
    }
  }, 5 * 60 * 1000);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: '汉顿智能AI平台 · LEEHANTON',
    backgroundColor: '#f7f1f0',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on('resize', layoutViews);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void mainWindow.loadFile(path.resolve(__dirname, '../../renderer/index.html'));
}

app.whenReady().then(() => {
  createWindow();
  updaterCtrl = setupShellAutoUpdater(runtimeManager, (status) => {
    emitToShell('shell-update', { status });
  });
  updaterCtrl.checkNow();

  ipcMain.handle('auth:defaults', () => ({ hubUrl: getDefaultHubUrl() }));

  ipcMain.handle('auth:restore', async () => {
    const stored = loadStoredAuth();
    if (!stored) return { ok: false };
    try {
      const session = await refreshLiveSession(stored);
      await bootSessionWorkspace(session);
      return { ok: true, user: session.user };
    } catch {
      return { ok: false };
    }
  });

  ipcMain.handle('auth:login', async (_e, payload: { hubUrl: string; username: string; password: string }) => {
    const session = await loginWithPassword(payload.hubUrl, payload.username, payload.password);
    await bootSessionWorkspace(session);
    return { ok: true, user: session.user };
  });

  ipcMain.handle('auth:logout', async () => {
    if (liveSession) {
      await fetch(`${liveSession.hubUrl}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${liveSession.accessToken}` },
      }).catch(() => {});
    }
    await forceLogout('已安全退出登录');
    return { ok: true };
  });

  ipcMain.handle('ui:switch-tab', async (_e, tab: 'workspace' | 'market') => {
    const prevTab = activeTab;
    activeTab = tab;
    layoutViews();
    // Auto-install newly subscribed Skills & MCPs immediately when returning from Cloud Marketplace!
    if (prevTab === 'market' && tab === 'workspace' && liveSession) {
      void syncHantonHub({
        hubUrl: liveSession.hubUrl,
        accessToken: liveSession.accessToken,
        dshHome: getHantonHome(),
      })
        .then((r) => {
          emitToShell('sync-report', {
            skillsCount: r.skillsCount,
            remoteMcpCount: r.remoteMcpCount + r.localMcpCount,
            cliInstalledCount: r.cliInstalledCount,
            pendingApprovalAssets: r.pendingApprovalAssets,
            runtimeVersion: runtimeManager.getStatus().runtimeVersion,
          });
          if (r.patchChanged && liveSession) {
            void startOrRestartWorkspace(liveSession);
          }
        })
        .catch(() => {});
    }
    return { ok: true, activeTab };
  });

  ipcMain.handle('workspace:retry', async () => {
    if (!liveSession) return { ok: false };
    const url = await startOrRestartWorkspace(liveSession);
    return { ok: Boolean(url) };
  });

  ipcMain.handle('hub:sync-now', async () => {
    if (!liveSession) throw new Error('尚未登录');
    const report = await syncHantonHub({
      hubUrl: liveSession.hubUrl,
      accessToken: liveSession.accessToken,
      dshHome: getHantonHome(),
    });
    emitToShell('sync-report', {
      skillsCount: report.skillsCount,
      remoteMcpCount: report.remoteMcpCount + report.localMcpCount,
      cliInstalledCount: report.cliInstalledCount,
      pendingApprovalAssets: report.pendingApprovalAssets,
      runtimeVersion: runtimeManager.getStatus().runtimeVersion,
    });
    if (report.patchChanged && liveSession) {
      await startOrRestartWorkspace(liveSession);
    }
    return { ok: true, report };
  });

  ipcMain.handle('hub:approve-asset', async (_e, slug: string) => {
    approveUnverifiedAsset(slug, getHantonHome());
    if (liveSession) {
      const r = await syncHantonHub({
        hubUrl: liveSession.hubUrl,
        accessToken: liveSession.accessToken,
        dshHome: getHantonHome(),
      });
      if (r.patchChanged) await startOrRestartWorkspace(liveSession);
    }
    return { ok: true };
  });

  ipcMain.handle('updater:install', async () => {
    if (updaterCtrl) await updaterCtrl.installNow();
    return { ok: true };
  });
});

app.on('before-quit', async () => {
  await runtimeManager.stopAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
