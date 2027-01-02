import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, shell, WebContentsView } from 'electron';
import { BRANDING_OVERLAY_CSS, BRANDING_OVERLAY_JS } from '@hanton/dsh-branding';
import {
  approveUnverifiedAsset,
  readMediaSelection,
  syncHantonHub,
  writeMediaSelection,
  writeRuntimeSessionFile,
  type SyncReport,
} from '@hanton/dsh-team-hub';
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
import { DshRuntimeManager, resolveNodeExecutable } from './runtime-manager';
import { setupShellAutoUpdater } from './updater';
import {
  buildSkillLabelMap,
  importLocalSkillFromPath,
  packLocalSkillForUpload,
  scanLocalInstalledSkills,
  toValidSkillSlug,
} from './local-skills';

const TOP_BAR_HEIGHT = 48;

let mainWindow: BrowserWindow | null = null;
let workspaceView: WebContentsView | null = null;
let liveSession: LiveSession | null = null;
let lastSyncReport: SyncReport | null = null;
let refreshTimer: NodeJS.Timeout | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let signalAbortCtrl: AbortController | null = null;
let signalReconnectTimer: NodeJS.Timeout | null = null;
let signalDebounceTimer: NodeJS.Timeout | null = null;
let syncInFlight = false;
let pendingSignalSync: string | null = null;
let lastPushedLabelsJson = '';
let lastPushedMediaJson = '';

const runtimeManager = new DshRuntimeManager();
let updaterCtrl: { checkNow: () => void; installNow: () => Promise<void> } | null = null;

function emitToShell(kind: string, payload: unknown) {
  mainWindow?.webContents.send('hanton:event', { kind, payload });
}

function pushSkillLabelsToWorkspace(force = false) {
  if (!workspaceView) return;
  const labels = buildSkillLabelMap(getHantonHome(), lastSyncReport?.bootstrap.assets || []);
  const json = JSON.stringify(labels);
  if (force || json !== lastPushedLabelsJson) {
    lastPushedLabelsJson = json;
    workspaceView.webContents.send('hanton:skill-labels', labels);
    void workspaceView.webContents
      .executeJavaScript(`window.__hantonSkillLabels = ${json}; window.__hantonApplyLabels && window.__hantonApplyLabels();`)
      .catch(() => {});
  }

  const mediaState = readMediaSelection(getHantonHome());
  const mJson = JSON.stringify(mediaState);
  if (force || mJson !== lastPushedMediaJson) {
    lastPushedMediaJson = mJson;
    workspaceView.webContents.send('hanton:media-state', mediaState);
    void workspaceView.webContents
      .executeJavaScript(`window.__hantonMediaState = ${mJson}; window.__hantonRenderMediaSlots && window.__hantonRenderMediaSlots();`)
      .catch(() => {});
  }
}

function layoutViews() {
  if (!mainWindow || !workspaceView) return;
  const [w, h] = mainWindow.getContentSize();
  const bounds = { x: 0, y: TOP_BAR_HEIGHT, width: w, height: Math.max(0, h - TOP_BAR_HEIGHT) };
  const hidden = { x: 0, y: 0, width: 0, height: 0 };
  const show = Boolean(liveSession);
  workspaceView.setVisible(show);
  workspaceView.setBounds(show ? bounds : hidden);
}

function destroyViews() {
  if (mainWindow && workspaceView) {
    mainWindow.contentView.removeChildView(workspaceView);
    workspaceView = null;
  }
}

function notifyWorkspaceToast(msg: string, isError = false) {
  if (!workspaceView) return;
  const msgJson = JSON.stringify(msg);
  void workspaceView.webContents
    .executeJavaScript(
      `window.__hantonShowToast && window.__hantonShowToast(${msgJson}, ${isError ? 'true' : 'false'}); window.__hantonRefreshPluginCenter && window.__hantonRefreshPluginCenter();`,
    )
    .catch(() => {});
}

function stopSignalStream() {
  if (signalDebounceTimer) {
    clearTimeout(signalDebounceTimer);
    signalDebounceTimer = null;
  }
  if (signalReconnectTimer) {
    clearTimeout(signalReconnectTimer);
    signalReconnectTimer = null;
  }
  if (signalAbortCtrl) {
    try {
      signalAbortCtrl.abort();
    } catch {
      // ignore
    }
    signalAbortCtrl = null;
  }
}

function startSignalStream(session: LiveSession, backoffMs = 3000) {
  stopSignalStream();
  if (!liveSession || liveSession.user.id !== session.user.id) return;

  const ctrl = new AbortController();
  signalAbortCtrl = ctrl;
  const url = `${session.hubUrl.replace(/\/+$/, '')}/api/v1/events/stream`;

  void (async () => {
    try {
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${liveSession?.accessToken || session.accessToken}`,
          Accept: 'text/event-stream',
        },
        signal: ctrl.signal,
      });
      if (res.status === 401) {
        await forceLogout('账号已被停用或会话已下线');
        return;
      }
      if (!res.ok || !res.body) {
        throw new Error(`SSE HTTP ${res.status}`);
      }

      // Reset backoff once connected
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      while (!ctrl.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let sepIdx = buf.indexOf('\n\n');
        while (sepIdx !== -1) {
          const rawBlock = buf.slice(0, sepIdx);
          buf = buf.slice(sepIdx + 2);
          sepIdx = buf.indexOf('\n\n');

          let evtName = 'message';
          let dataStr = '';
          for (const line of rawBlock.split(/\r?\n/)) {
            if (line.startsWith('event:')) evtName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += (dataStr ? '\n' : '') + line.slice(5).trim();
          }

          if (evtName === 'sync_signal' && dataStr) {
            let sigMsg = '收到云端下发更新信号，已自动拉取并安装完成';
            try {
              const parsed = JSON.parse(dataStr) as { message?: string; assetName?: string };
              if (parsed.message) sigMsg = parsed.message;
            } catch {
              // ignore
            }
            if (signalDebounceTimer) clearTimeout(signalDebounceTimer);
            signalDebounceTimer = setTimeout(() => {
              signalDebounceTimer = null;
              void runSilentAutoSync(true, sigMsg);
            }, 350);
          }
        }
      }
    } catch {
      // reconnect below unless aborted
    }

    if (!ctrl.signal.aborted && liveSession) {
      const nextDelay = Math.min(20_000, Math.max(3000, backoffMs));
      signalReconnectTimer = setTimeout(() => {
        if (liveSession) {
          // Catch up silently on reconnect WITHOUT disrupting active workspace
          void runSilentAutoSync(false);
          startSignalStream(liveSession, Math.min(20_000, nextDelay * 2));
        }
      }, nextDelay);
    }
  })();
}

async function forceLogout(reason: string) {
  stopSignalStream();
  if (refreshTimer) clearInterval(refreshTimer);
  if (syncTimer) clearInterval(syncTimer);
  refreshTimer = null;
  syncTimer = null;
  liveSession = null;
  lastSyncReport = null;
  clearStoredAuth();
  destroyViews();
  await runtimeManager.stopAll();
  emitToShell('logged-out', { reason });
}

function emitSyncSummary(report: SyncReport) {
  lastSyncReport = report;
  emitToShell('sync-report', {
    skillsCount: report.skillsCount,
    remoteMcpCount: report.remoteMcpCount + report.localMcpCount,
    cliInstalledCount: report.cliInstalledCount,
    pendingApprovalAssets: report.pendingApprovalAssets,
    runtimeVersion: report.bootstrap.runtimeRelease?.runtimeVersion || runtimeManager.getStatus().runtimeVersion,
  });
  pushSkillLabelsToWorkspace();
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
      workspaceView = new WebContentsView({
        webPreferences: {
          preload: path.join(__dirname, 'workspace-preload.js'),
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      workspaceView.setBackgroundColor('#eef6ff');
      mainWindow.contentView.addChildView(workspaceView);

      lastPushedLabelsJson = '';
      lastPushedMediaJson = '';
      let lastInjectedNavUrl = '';
      const injectBranding = () => {
        if (!workspaceView) return;
        const curUrl = workspaceView.webContents.getURL();
        if (curUrl && curUrl === lastInjectedNavUrl) {
          pushSkillLabelsToWorkspace(true);
          return;
        }
        lastInjectedNavUrl = curUrl;
        void workspaceView.webContents.insertCSS(BRANDING_OVERLAY_CSS).catch(() => {});
        void workspaceView.webContents.executeJavaScript(BRANDING_OVERLAY_JS).catch(() => {});
        pushSkillLabelsToWorkspace(true);
      };
      workspaceView.webContents.on('did-start-navigation', (_e, _u, _isInPlace, isMainFrame) => {
        if (isMainFrame) lastInjectedNavUrl = '';
      });
      workspaceView.webContents.on('dom-ready', injectBranding);
      workspaceView.webContents.on('did-finish-load', injectBranding);
      workspaceView.webContents.on('did-fail-load', (_e, code, desc) => {
        if (code === -3) return; // benign 303 auth cookie redirect abort
        emitToShell('workspace-state', {
          state: 'error',
          message: `本地工作台页面加载失败 (${code}): ${desc}`,
        });
      });

      layoutViews();
      await workspaceView.webContents.loadURL(dshUrl);
      layoutViews();
      pushSkillLabelsToWorkspace(true);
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

async function runSilentAutoSync(restartIfPatchChanged: boolean, signalNotice?: string): Promise<SyncReport | null> {
  if (!liveSession) return null;
  if (syncInFlight) {
    if (signalNotice) pendingSignalSync = signalNotice;
    return null;
  }
  syncInFlight = true;
  try {
    const r = await syncHantonHub({
      hubUrl: liveSession.hubUrl,
      accessToken: liveSession.accessToken,
      dshHome: getHantonHome(),
      nodeExecutable: resolveNodeExecutable(),
    });
    emitSyncSummary(r);

    // Stage incremental runtime update in background WITHOUT interrupting active tasks
    let needsUserReload = false;
    if (r.bootstrap.runtimeRelease) {
      try {
        const updated = await runtimeManager.applyIncrementalRuntimeUpdate(
          r.bootstrap.runtimeRelease,
          liveSession.accessToken,
        );
        if (updated) needsUserReload = true;
      } catch {
        // non-fatal; keep running current runtime
      }
    }

    if (r.patchChanged) needsUserReload = true;

    // NEVER abruptly kill DSH or reload WebContentsView behind the user's back (which aborts active tasks & jumps to New Chat)!
    // Skills & Image/Video models take effect immediately without restart; MCP/Chat-model changes surface a clean topbar button.
    if (needsUserReload) {
      emitToShell('pending-reload', {
        visible: true,
        label: '有新配置 · 点此生效',
      });
      if (signalNotice) {
        notifyWorkspaceToast(`${signalNotice}（当前对话不受影响，空闲时点顶部「点此生效」即可）`);
      }
    } else if (signalNotice || r.skillsChanged) {
      notifyWorkspaceToast(signalNotice ? `${signalNotice}（已自动安装，可直接使用）` : '云端 Skill 已自动拉取安装，可直接使用');
    }
    void restartIfPatchChanged;
    return r;
  } catch (err) {
    if ((err as Error).name === 'SessionRevokedError') {
      await forceLogout('账号已被停用或会话已下线');
    }
    return null;
  } finally {
    syncInFlight = false;
    if (pendingSignalSync && liveSession) {
      const nextNotice = pendingSignalSync;
      pendingSignalSync = null;
      void runSilentAutoSync(true, nextNotice);
    }
  }
}

async function bootSessionWorkspace(session: LiveSession) {
  liveSession = session;
  emitToShell('status', { text: '正在同步云端能力与内核版本...' });

  const report = await syncHantonHub({
    hubUrl: session.hubUrl,
    accessToken: session.accessToken,
    dshHome: getHantonHome(),
    nodeExecutable: resolveNodeExecutable(),
  });
  emitSyncSummary(report);

  emitToShell('ready', {
    user: session.user,
    runtime: runtimeManager.getStatus(),
  });
  emitToShell('workspace-state', { state: 'loading', message: '正在启动 AI 对话工作台...' });

  // Apply incremental runtime hot-update if cloud targets a newer runtimeVersion
  if (report.bootstrap.runtimeRelease) {
    try {
      await runtimeManager.applyIncrementalRuntimeUpdate(
        report.bootstrap.runtimeRelease,
        session.accessToken,
        (msg) => emitToShell('workspace-state', { state: 'loading', message: msg }),
      );
    } catch {
      // fallback to bundled pre-unpacked runtime
    }
  }

  destroyViews();
  await startOrRestartWorkspace(session);

  if (refreshTimer) clearInterval(refreshTimer);
  // Access token lasts 7 days (live DB revocation checked on every call), so refresh calmly every 6 hours
  refreshTimer = setInterval(async () => {
    const stored = loadStoredAuth();
    if (!stored) return;
    try {
      liveSession = await refreshLiveSession(stored);
      writeRuntimeSessionFile(liveSession.hubUrl, liveSession.accessToken, getHantonHome());
    } catch {
      await forceLogout('您的账号会话已失效或被管理员停用，请重新登录');
    }
  }, 6 * 60 * 60 * 1000);

  // Start real-time SSE signal stream so Cloud dispatch & update signals install in ~1-2 seconds!
  startSignalStream(session);

  // Gentle 5-minute safety-net sync that NEVER interrupts or reloads an active workspace
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = setInterval(() => {
    void runSilentAutoSync(false);
  }, 5 * 60 * 1000);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: '汉顿智能AI平台 · LEEHANTON',
    backgroundColor: '#eef6ff',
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

  ipcMain.handle('workspace:retry', async () => {
    if (!liveSession) return { ok: false };
    emitToShell('pending-reload', { visible: false });
    const url = await startOrRestartWorkspace(liveSession);
    return { ok: Boolean(url) };
  });

  ipcMain.handle('hub:approve-asset', async (_e, slug: string) => {
    approveUnverifiedAsset(slug, getHantonHome());
    await runSilentAutoSync(true);
    return { ok: true };
  });

  ipcMain.handle('media:get-state', () => readMediaSelection(getHantonHome()));

  ipcMain.handle('media:set-selection', (_e, patch: { imageModel?: string; videoModel?: string }) => {
    const next = writeMediaSelection(patch || {}, getHantonHome());
    pushSkillLabelsToWorkspace();
    return next;
  });

  ipcMain.handle('shell:open-admin', async () => {
    if (!liveSession) return { ok: false };
    try {
      const ticket = await requestWebTicket(liveSession);
      await shell.openExternal(`${liveSession.hubUrl}/?ticket=${encodeURIComponent(ticket)}`);
    } catch {
      await shell.openExternal(liveSession.hubUrl);
    }
    return { ok: true };
  });

  // ---- Native Liquid Glass 「插件中心」 IPC APIs ----
  ipcMain.handle('plugin-center:data', async () => {
    if (!liveSession) throw new Error('尚未登录');
    // Refresh silently first so Plugin Center always shows the latest cloud skills & MCPs
    const report = (await runSilentAutoSync(false)) || lastSyncReport;
    const cloudAssets = report?.bootstrap.assets || [];

    const cloudSkills = cloudAssets
      .filter((a) => a.type === 'skill')
      .map((a) => ({
        id: a.id,
        slug: a.slug,
        dshSlug: toValidSkillSlug(a.slug),
        name: a.name,
        description: a.description,
        version: a.version,
        visibility: a.visibility,
        ownerName: a.ownerName,
      }));

    const mcps = [
      {
        id: 'builtin-hanton-media',
        slug: 'hanton_media',
        type: 'mcp_remote',
        name: '汉顿原生生图与生视频引擎',
        description: '内置防泄露生图（文生图/改图）与生视频（文生视频/图生视频）能力，自动使用你在输入框底部槽位选定的图片模型和视频模型。',
        version: '1.0.0',
        visibility: 'official',
        ownerName: '汉顿平台内置',
      },
      ...cloudAssets
        .filter((a) => a.type === 'mcp_remote' || a.type === 'mcp_local')
        .map((a) => ({
          id: a.id,
          slug: a.slug,
          type: a.type,
          name: a.name,
          description: a.description,
          version: a.version,
          visibility: a.visibility,
          ownerName: a.ownerName,
        })),
    ];

    const allLocal = scanLocalInstalledSkills(getHantonHome(), cloudAssets);
    const localOnlySkills = allLocal.filter((s) => !s.isCloudManaged);

    // Fetch user's own uploaded assets & live review statuses from Cloud Hub
    let myUploads: Array<{
      id: string;
      type: string;
      slug: string;
      name: string;
      description: string;
      visibility: string;
      reviewStatus: string;
      reviewNote: string;
      latestVersion: string;
    }> = [];
    try {
      const res = await fetch(`${liveSession.hubUrl}/api/v1/assets?mine=true`, {
        headers: { Authorization: `Bearer ${liveSession.accessToken}` },
      });
      if (res.ok) {
        const body = (await res.json()) as { assets?: typeof myUploads };
        myUploads = body.assets || [];
      }
    } catch {
      // ignore offline
    }

    return {
      cloudSkills,
      localSkills: localOnlySkills,
      mcps,
      myUploads,
      skillLabels: buildSkillLabelMap(getHantonHome(), cloudAssets),
      isAdmin: liveSession.user.role === 'admin',
      userName: liveSession.user.displayName,
    };
  });

  ipcMain.handle('plugin-center:import-skill', async (_e, mode: 'file' | 'folder') => {
    if (!mainWindow) return { canceled: true };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: mode === 'folder' ? '选择本地 Skill 文件夹（包含 SKILL.md）' : '选择本地 Skill 文件（.md / .zip）',
      properties: mode === 'folder' ? ['openDirectory'] : ['openFile'],
      filters: mode === 'file' ? [{ name: 'Skill 文件', extensions: ['md', 'zip'] }] : undefined,
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };

    const imported = importLocalSkillFromPath(result.filePaths[0], getHantonHome());
    pushSkillLabelsToWorkspace();
    return { canceled: false, skill: imported };
  });

  ipcMain.handle(
    'plugin-center:submit-skill',
    async (
      _e,
      payload: {
        dirPath: string;
        slug: string;
        name: string;
        description: string;
        version?: string;
      },
    ) => {
      if (!liveSession) throw new Error('尚未登录');
      const slug = toValidSkillSlug(payload.slug || payload.name);
      const name = String(payload.name || '').trim();
      const description = String(payload.description || '').trim();
      if (!name) throw new Error('请填写中文标题');
      if (!description) throw new Error('请填写功能与调用说明');

      const packed = packLocalSkillForUpload(payload.dirPath, slug, name, description);
      const form = new FormData();
      form.set('type', 'skill');
      form.set('slug', slug);
      form.set('name', name);
      form.set('description', description);
      form.set('version', (payload.version || '1.0.0').trim());
      form.set('visibility', liveSession.user.role === 'admin' ? 'official' : 'private');
      form.set('submitForReview', 'true');
      form.set('manifest', JSON.stringify({ entryFile: packed.filename }));
      form.set('file', new Blob([new Uint8Array(packed.buffer)], { type: packed.mimeType }), packed.filename);

      const res = await fetch(`${liveSession.hubUrl}/api/v1/assets`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${liveSession.accessToken}` },
        body: form,
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || `上传失败 (${res.status})`);
      }

      await runSilentAutoSync(false);
      return { ok: true, slug, isAdmin: liveSession.user.role === 'admin' };
    },
  );

  ipcMain.handle(
    'plugin-center:submit-mcp',
    async (
      _e,
      payload: {
        type: 'mcp_remote' | 'mcp_local';
        slug: string;
        name: string;
        description: string;
        version?: string;
        upstreamUrl?: string;
        authToken?: string;
        command?: string;
        args?: string;
      },
    ) => {
      if (!liveSession) throw new Error('尚未登录');
      const slug = toValidSkillSlug(payload.slug || payload.name);
      const name = String(payload.name || '').trim();
      const description = String(payload.description || '').trim();
      if (!name) throw new Error('请填写 MCP 标题');
      if (!description) throw new Error('请填写功能与调用说明');

      const form = new FormData();
      form.set('type', payload.type);
      form.set('slug', slug);
      form.set('name', name);
      form.set('description', description);
      form.set('version', (payload.version || '1.0.0').trim());
      form.set('visibility', liveSession.user.role === 'admin' ? 'official' : 'private');
      form.set('submitForReview', 'true');

      if (payload.type === 'mcp_remote') {
        const url = String(payload.upstreamUrl || '').trim();
        if (!url) throw new Error('请填写远程 MCP 地址');
        form.set(
          'manifest',
          JSON.stringify({ upstreamUrl: url, transport: 'streamable-http', credentialScope: 'shared' }),
        );
        if (payload.authToken?.trim()) {
          form.set('sharedCredentials', JSON.stringify({ Authorization: payload.authToken.trim() }));
        }
      } else {
        const cmd = String(payload.command || '').trim();
        if (!cmd) throw new Error('请填写本地 MCP 启动命令');
        const args = String(payload.args || '')
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        form.set('manifest', JSON.stringify({ command: cmd, args, envTemplate: [] }));
      }

      const res = await fetch(`${liveSession.hubUrl}/api/v1/assets`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${liveSession.accessToken}` },
        body: form,
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || `上传失败 (${res.status})`);
      }

      // Immediately sync & mount locally so uploader can use it right away
      await runSilentAutoSync(true);
      return { ok: true, slug, isAdmin: liveSession.user.role === 'admin' };
    },
  );

  ipcMain.handle('updater:install', async () => {
    if (updaterCtrl) await updaterCtrl.installNow();
    return { ok: true };
  });
});

app.on('before-quit', async () => {
  stopSignalStream();
  await runtimeManager.stopAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
