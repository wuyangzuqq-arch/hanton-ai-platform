import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  KeyRound,
  Laptop,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AllowedModelSpec,
  AssetSummary,
  AssetVisibility,
  AuditLogRecord,
  RelayBindingSummary,
  ReleaseChannel,
  RuntimeReleaseRecord,
  UserProfile,
  UserRole,
} from '@hanton/shared-types';
import { api } from '../api';
import { LiquidGlassSurface } from './LiquidGlass';

type AdminTab = 'users' | 'assets' | 'sessions' | 'releases' | 'audit';

const RelayModelPicker: React.FC<{
  autoSyncAll: boolean;
  onChangeAutoSyncAll: (v: boolean) => void;
  fetchedModels: AllowedModelSpec[];
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  fetching: boolean;
  fetchError: string | null;
  onFetchNow: () => void;
}> = ({
  autoSyncAll,
  onChangeAutoSyncAll,
  fetchedModels,
  selectedIds,
  onChangeSelectedIds,
  fetching,
  fetchError,
  onFetchNow,
}) => {
  const [filterText, setFilterText] = useState('');
  const visible = fetchedModels.filter((m) => m.id.toLowerCase().includes(filterText.trim().toLowerCase()));
  const selectedSet = new Set(selectedIds);

  const toggle = (id: string) => {
    if (selectedSet.has(id)) onChangeSelectedIds(selectedIds.filter((x) => x !== id));
    else onChangeSelectedIds([...selectedIds, id]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <label style={{ fontSize: 12, fontWeight: 700 }}>可用模型配置（自动从中转站拉取，无需手填）</label>
        <button
          type="button"
          className="hanton-btn hanton-btn--glass"
          style={{ padding: '4px 12px', fontSize: 12 }}
          disabled={fetching}
          onClick={onFetchNow}
        >
          <RefreshCw size={12} /> {fetching ? '正在拉取模型...' : '刷新拉取中转站模型'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 14, fontSize: 12.5 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="radio" checked={autoSyncAll} onChange={() => onChangeAutoSyncAll(true)} />
          <strong>全部跟随该 Key 自动同步（推荐）</strong>
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="radio" checked={!autoSyncAll} onChange={() => onChangeAutoSyncAll(false)} />
          仅勾选指定模型 ({selectedIds.length})
        </label>
      </div>

      {fetchError && <div style={{ fontSize: 12, color: '#991b1b' }}>{fetchError}</div>}

      {autoSyncAll ? (
        <div style={{ fontSize: 12, color: 'var(--ink-secondary)', padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.65)' }}>
          {fetchedModels.length > 0
            ? `已自动拉取到 ${fetchedModels.length} 个可用模型（${fetchedModels.slice(0, 4).map((m) => m.id).join('、')}${fetchedModels.length > 4 ? ' 等' : ''}），员工桌面端将实时同步该 Key 的全部模型。`
            : '员工登录和同步时，服务端会自动从你的中转站拉取该 Key 有权限的全部模型并下发到桌面端。'}
        </div>
      ) : (
        <div style={{ padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.72)', border: '1px solid rgba(130,21,31,0.12)', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              className="hanton-input"
              style={{ padding: '6px 10px', fontSize: 12 }}
              placeholder={`搜索已拉取的 ${fetchedModels.length} 个模型...`}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
            <button
              type="button"
              className="hanton-btn hanton-btn--glass"
              style={{ padding: '5px 10px', fontSize: 11.5, whiteSpace: 'nowrap' }}
              onClick={() => onChangeSelectedIds(fetchedModels.map((m) => m.id))}
            >
              全选
            </button>
            <button
              type="button"
              className="hanton-btn hanton-btn--glass"
              style={{ padding: '5px 10px', fontSize: 11.5, whiteSpace: 'nowrap' }}
              onClick={() => onChangeSelectedIds([])}
            >
              清空
            </button>
          </div>
          <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {visible.length === 0 ? (
              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                {fetching ? '正在从中转站获取模型列表...' : '暂无模型，请先填入中转站地址和 Key 后点右上角「刷新拉取」'}
              </span>
            ) : (
              visible.map((m) => {
                const active = selectedSet.has(m.id);
                return (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => toggle(m.id)}
                    style={{
                      border: active ? '1px solid #82151F' : '1px solid rgba(130,21,31,0.16)',
                      background: active ? 'rgba(130,21,31,0.12)' : 'rgba(255,255,255,0.85)',
                      color: active ? '#82151F' : '#1a1113',
                      borderRadius: 999,
                      padding: '4px 10px',
                      fontSize: 12,
                      fontWeight: active ? 700 : 500,
                      cursor: 'pointer',
                    }}
                  >
                    {active ? '✓ ' : ''}
                    {m.id}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminConsoleView: React.FC<{
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ onNotify }) => {
  const [tab, setTab] = useState<AdminTab>('users');
  const [overview, setOverview] = useState<{
    usersTotal: number;
    usersActive: number;
    sessionsActive: number;
    assetsTotal: number;
    assetsPrivate: number;
    assetsUnverified: number;
    assetsPendingReview: number;
    llmCalls24h: number;
    mcpCalls24h: number;
    spend24hUsd: number;
  } | null>(null);

  const [adminAssets, setAdminAssets] = useState<AssetSummary[]>([]);
  const [assetFilter, setAssetFilter] = useState<'all' | 'pending' | 'official' | 'team' | 'private'>('all');
  const [previewAsset, setPreviewAsset] = useState<{
    asset: AssetSummary;
    contentPreview: string | null;
  } | null>(null);

  const [users, setUsers] = useState<Array<{ user: UserProfile; activeSessions: number; relayBinding: RelayBindingSummary }>>([]);
  const [sessions, setSessions] = useState<
    Array<{
      id: string;
      userId: string;
      username: string;
      displayName: string;
      deviceName: string;
      platform: string;
      lastIp: string;
      lastActiveAt: string;
      revokedAt: string | null;
    }>
  >([]);
  const [releases, setReleases] = useState<RuntimeReleaseRecord[]>([]);
  const [logs, setLogs] = useState<Array<AuditLogRecord & { costEstUsd?: number }>>([]);

  // Create user modal
  const [showNewUser, setShowNewUser] = useState(false);
  const [nuUsername, setNuUsername] = useState('');
  const [nuPassword, setNuPassword] = useState('');
  const [nuDisplayName, setNuDisplayName] = useState('');
  const [nuDept, setNuDept] = useState('业务部');
  const [nuRole, setNuRole] = useState<UserRole>('member');
  const [nuChannel, setNuChannel] = useState<ReleaseChannel>('stable');
  const [nuRelayUrl, setNuRelayUrl] = useState('https://api.hanrouter.ai/v1');
  const [nuRelayKey, setNuRelayKey] = useState('');
  const [nuAutoSyncAll, setNuAutoSyncAll] = useState(true);
  const [nuFetchedModels, setNuFetchedModels] = useState<AllowedModelSpec[]>([]);
  const [nuSelectedIds, setNuSelectedIds] = useState<string[]>([]);
  const [nuFetchingModels, setNuFetchingModels] = useState(false);
  const [nuFetchErr, setNuFetchErr] = useState<string | null>(null);
  const [nuDailyQuota, setNuDailyQuota] = useState(20);
  const [nuMonthlyQuota, setNuMonthlyQuota] = useState(200);

  // Edit relay modal
  const [editRelayTarget, setEditRelayTarget] = useState<{ user: UserProfile; relayBinding: RelayBindingSummary } | null>(null);
  const [erUrl, setErUrl] = useState('');
  const [erKey, setErKey] = useState('');
  const [erAutoSyncAll, setErAutoSyncAll] = useState(true);
  const [erFetchedModels, setErFetchedModels] = useState<AllowedModelSpec[]>([]);
  const [erSelectedIds, setErSelectedIds] = useState<string[]>([]);
  const [erFetchingModels, setErFetchingModels] = useState(false);
  const [erFetchErr, setErFetchErr] = useState<string | null>(null);
  const [erDaily, setErDaily] = useState(20);
  const [erMonthly, setErMonthly] = useState(200);

  // Upload release form
  const [relVersion, setRelVersion] = useState('1.0.0');
  const [relDshVer, setRelDshVer] = useState('0.4.0-rc.2');
  const [relChannel, setRelChannel] = useState<ReleaseChannel>('canary');
  const [relExternalUrl, setRelExternalUrl] = useState('');
  const [relSha256, setRelSha256] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relFile, setRelFile] = useState<File | null>(null);

  const loadAll = async () => {
    try {
      const [ov, uRes] = await Promise.all([api.adminOverview(), api.adminUsers()]);
      setOverview(ov);
      setUsers(uRes.users);
      if (tab === 'assets') setAdminAssets((await api.listAssets()).assets);
      if (tab === 'sessions') setSessions((await api.adminSessions()).sessions);
      if (tab === 'releases') setReleases((await api.adminReleases()).releases);
      if (tab === 'audit') setLogs((await api.adminAudit()).logs);
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [tab]);

  const fetchModelsForNewUser = async () => {
    setNuFetchingModels(true);
    setNuFetchErr(null);
    try {
      const res = await api.adminFetchRelayModels({ relayBaseUrl: nuRelayUrl, relayKey: nuRelayKey });
      setNuFetchedModels(res.models);
      if (nuSelectedIds.length === 0) setNuSelectedIds(res.models.map((m) => m.id));
    } catch (err) {
      setNuFetchErr((err as Error).message);
    } finally {
      setNuFetchingModels(false);
    }
  };

  const fetchModelsForEditUser = async (userId: string, urlOverride?: string, keyOverride?: string) => {
    setErFetchingModels(true);
    setErFetchErr(null);
    try {
      const res = await api.adminFetchRelayModels({
        userId,
        relayBaseUrl: urlOverride ?? erUrl,
        relayKey: (keyOverride ?? erKey).trim() || undefined,
      });
      setErFetchedModels(res.models);
      const validSet = new Set(res.models.map((m) => m.id));
      setErSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
    } catch (err) {
      setErFetchErr((err as Error).message);
    } finally {
      setErFetchingModels(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const chosenModels = nuAutoSyncAll
        ? []
        : nuSelectedIds.map((id) => nuFetchedModels.find((m) => m.id === id) || { id, displayName: id, input: ['text'] as Array<'text' | 'image'> });
      await api.adminCreateUser({
        username: nuUsername,
        password: nuPassword,
        displayName: nuDisplayName || nuUsername,
        dept: nuDept,
        role: nuRole,
        releaseChannel: nuChannel,
        mustChangePassword: true,
        relayBaseUrl: nuRelayUrl,
        relayKey: nuRelayKey,
        allowedModels: chosenModels,
        dailyQuotaUsd: Number(nuDailyQuota),
        monthlyQuotaUsd: Number(nuMonthlyQuota),
      });
      onNotify(`员工账号「${nuUsername}」创建成功，中转站 Key 已加密绑定在服务端`);
      setShowNewUser(false);
      setNuUsername('');
      setNuPassword('');
      setNuDisplayName('');
      setNuRelayKey('');
      setNuFetchedModels([]);
      setNuSelectedIds([]);
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const openEditRelay = (item: { user: UserProfile; relayBinding: RelayBindingSummary }) => {
    setEditRelayTarget(item);
    setErUrl(item.relayBinding.relayBaseUrl);
    setErKey('');
    const existingIds = item.relayBinding.allowedModels.map((m) => m.id);
    setErAutoSyncAll(existingIds.length === 0);
    setErSelectedIds(existingIds);
    setErFetchedModels([]);
    setErFetchErr(null);
    setErDaily(item.relayBinding.dailyQuotaUsd);
    setErMonthly(item.relayBinding.monthlyQuotaUsd);
    if (item.relayBinding.hasKey) {
      void fetchModelsForEditUser(item.user.id, item.relayBinding.relayBaseUrl, '');
    }
  };

  const handleSaveRelay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRelayTarget) return;
    try {
      const chosenModels = erAutoSyncAll
        ? []
        : erSelectedIds.map((id) => erFetchedModels.find((m) => m.id === id) || { id, displayName: id, input: ['text'] as Array<'text' | 'image'> });
      await api.adminUpdateRelay(editRelayTarget.user.id, {
        relayBaseUrl: erUrl,
        relayKey: erKey.trim() || undefined,
        autoSyncAllModels: erAutoSyncAll,
        allowedModels: chosenModels,
        dailyQuotaUsd: Number(erDaily),
        monthlyQuotaUsd: Number(erMonthly),
      });
      onNotify(`已更新「${editRelayTarget.user.displayName}」的中转站绑定（模型自动同步，零 Key 落地）`);
      setEditRelayTarget(null);
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handleToggleUserStatus = async (u: UserProfile) => {
    const next = u.status === 'active' ? 'disabled' : 'active';
    if (next === 'disabled' && !window.confirm(`确定禁用账号「${u.displayName}」吗？禁用后该员工所有在线电脑将立即断网下线。`)) {
      return;
    }
    try {
      await api.adminUpdateUser(u.id, { status: next });
      onNotify(next === 'disabled' ? `已禁用「${u.displayName}」并踢掉所有在线设备` : `已重新启用「${u.displayName}」`);
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handleResetPassword = async (u: UserProfile) => {
    const np = window.prompt(`请输入「${u.displayName}」的新密码（至少 6 位）：`);
    if (!np) return;
    try {
      await api.adminUpdateUser(u.id, { newPassword: np });
      onNotify(`已重置「${u.displayName}」的登录密码`);
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handleSwitchChannel = async (u: UserProfile) => {
    const next: ReleaseChannel = u.releaseChannel === 'canary' ? 'stable' : 'canary';
    try {
      await api.adminUpdateUser(u.id, { releaseChannel: next });
      onNotify(`「${u.displayName}」已切换至 ${next === 'canary' ? '灰度通道 (Canary)' : '正式通道 (Stable)'}`);
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handleUploadRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const form = new FormData();
      form.set('runtimeVersion', relVersion);
      form.set('dshUpstreamVersion', relDshVer);
      form.set('channel', relChannel);
      form.set('platform', 'win32-x64');
      form.set('notes', relNotes);
      if (relFile) form.set('file', relFile);
      else {
        form.set('externalUrl', relExternalUrl);
        form.set('sha256', relSha256);
      }
      await api.adminUploadRelease(form);
      onNotify(`Windows 内核包 v${relVersion} 已发布至 ${relChannel === 'canary' ? '灰度' : '全量'} 通道`);
      setRelFile(null);
      setRelNotes('');
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handleAdminReviewAsset = async (
    asset: AssetSummary,
    action: 'approve_team' | 'approve_official' | 'reject' | 'delist',
  ) => {
    try {
      if (action === 'approve_team') {
        await api.reviewAsset(asset.id, { visibility: 'team', trustLevel: 'verified', reviewStatus: 'approved', reviewNote: '' });
        onNotify(`已审核通过「${asset.name}」并上架到团队云端市场`);
      } else if (action === 'approve_official') {
        await api.reviewAsset(asset.id, { visibility: 'official', trustLevel: 'verified', reviewStatus: 'approved', reviewNote: '' });
        onNotify(`已审核通过「${asset.name}」并设为官方全员自动安装`);
      } else if (action === 'reject') {
        const note = window.prompt(`请输入驳回「${asset.name}」的原因（可选）：`) ?? '';
        await api.reviewAsset(asset.id, { visibility: 'private', trustLevel: 'unverified', reviewStatus: 'rejected', reviewNote: note });
        onNotify(`已驳回「${asset.name}」的上架申请`);
      } else if (action === 'delist') {
        await api.reviewAsset(asset.id, { visibility: 'private', reviewStatus: 'none' });
        onNotify(`已将「${asset.name}」从云端市场下架`);
      }
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handlePreviewAdminAsset = async (id: string) => {
    try {
      const detail = await api.getAssetDetail(id);
      setPreviewAsset({ asset: detail.asset, contentPreview: detail.contentPreview });
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  const handleDeleteAdminAsset = async (asset: AssetSummary) => {
    if (!window.confirm(`确定永久删除「${asset.name}」吗？`)) return;
    try {
      await api.deleteAsset(asset.id);
      onNotify(`已删除「${asset.name}」`);
      setPreviewAsset(null);
      await loadAll();
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* KPI Cards */}
      {overview && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14 }}>
          {[
            { label: '活跃员工账号', val: `${overview.usersActive} / ${overview.usersTotal}`, sub: `在线设备 ${overview.sessionsActive} 台` },
            { label: '云端能力资产', val: overview.assetsTotal, sub: `待审核上架 ${overview.assetsPendingReview} · 私有 ${overview.assetsPrivate}` },
            { label: '24h 防泄露模型调用', val: overview.llmCalls24h, sub: `估算消耗 $${overview.spend24hUsd.toFixed(3)}` },
            { label: '24h 云端 MCP 调用', val: overview.mcpCalls24h, sub: '凭证全程云端托管' },
          ].map((kpi) => (
            <LiquidGlassSurface key={kpi.label} role="card" padding="16px 20px">
              <div style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 600 }}>{kpi.label}</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#82151F', marginTop: 4 }}>{kpi.val}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 4 }}>{kpi.sub}</div>
            </LiquidGlassSurface>
          ))}
        </div>
      )}

      {/* Admin Sub-Nav */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[
            { id: 'users' as AdminTab, label: '账号与中转站 Key', icon: <Users size={14} />, badge: 0 },
            { id: 'assets' as AdminTab, label: '能力审核与云端上架', icon: <Sparkles size={14} />, badge: overview?.assetsPendingReview || 0 },
            { id: 'sessions' as AdminTab, label: '在线设备会话', icon: <Laptop size={14} />, badge: 0 },
            { id: 'releases' as AdminTab, label: 'DSH 内核增量发版', icon: <PackageCheck size={14} />, badge: 0 },
            { id: 'audit' as AdminTab, label: '安全审计日志', icon: <Activity size={14} />, badge: 0 },
          ].map((t) => (
            <button
              key={t.id}
              className={`hanton-btn ${tab === t.id ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
              onClick={() => setTab(t.id)}
            >
              {t.icon} {t.label}
              {t.badge > 0 && (
                <span
                  style={{
                    marginLeft: 4,
                    padding: '1px 7px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 800,
                    background: tab === t.id ? '#fff' : '#82151F',
                    color: tab === t.id ? '#82151F' : '#fff',
                  }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="hanton-btn hanton-btn--glass" onClick={() => void loadAll()}>
            <RefreshCw size={14} /> 刷新
          </button>
          {tab === 'users' && (
            <button className="hanton-btn hanton-btn--primary" onClick={() => setShowNewUser(true)}>
              <Plus size={15} /> 新建员工账号
            </button>
          )}
        </div>
      </div>

      {/* Users & Relay Bindings Tab */}
      {tab === 'users' && (
        <LiquidGlassSurface role="card" padding="18px 20px" style={{ overflowX: 'auto' }}>
          <table className="hanton-table">
            <thead>
              <tr>
                <th>员工 / 账号</th>
                <th>部门 / 角色</th>
                <th>状态 / 更新通道</th>
                <th>绑定中转站 Key（云端加密）</th>
                <th>可用模型 & 限额</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {users.map(({ user: u, activeSessions, relayBinding }) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{u.displayName}</div>
                    <div className="hanton-code" style={{ display: 'inline-block', marginTop: 3 }}>
                      {u.username}
                    </div>
                  </td>
                  <td>
                    <div>{u.dept}</div>
                    <span className={`hanton-badge ${u.role === 'admin' ? 'hanton-badge--official' : 'hanton-badge--private'}`} style={{ marginTop: 4 }}>
                      {u.role === 'admin' ? '管理员' : '成员'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-start' }}>
                      <span className={`hanton-badge ${u.status === 'active' ? 'hanton-badge--verified' : 'hanton-badge--warn'}`}>
                        {u.status === 'active' ? `正常 (${activeSessions} 台在线)` : '已禁用'}
                      </span>
                      <button
                        className="hanton-btn hanton-btn--glass"
                        style={{ padding: '3px 10px', fontSize: 11.5 }}
                        onClick={() => void handleSwitchChannel(u)}
                      >
                        通道: {u.releaseChannel === 'canary' ? '灰度 Canary' : '正式 Stable'}
                      </button>
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>{relayBinding.relayBaseUrl}</div>
                    <div style={{ marginTop: 4 }}>
                      {relayBinding.hasKey ? (
                        <span className="hanton-badge hanton-badge--verified">
                          <KeyRound size={11} /> 已绑定 ({relayBinding.keyHint})
                        </span>
                      ) : (
                        <span className="hanton-badge hanton-badge--warn">未绑定中转站 Key</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 12 }}>
                      {relayBinding.allowedModels.length === 0
                        ? '自动同步该 Key 全部模型'
                        : `${relayBinding.allowedModels.length} 个指定模型 (${relayBinding.allowedModels.slice(0, 2).map((m) => m.id).join(', ')}${relayBinding.allowedModels.length > 2 ? '…' : ''})`}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                      今日 ${relayBinding.todaySpendEstUsd.toFixed(2)} / ${relayBinding.dailyQuotaUsd} · 本月 ${relayBinding.monthSpendEstUsd.toFixed(2)} / ${relayBinding.monthlyQuotaUsd}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="hanton-btn hanton-btn--primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => openEditRelay({ user: u, relayBinding })}>
                        配置中转站 Key
                      </button>
                      <button className="hanton-btn hanton-btn--glass" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => void handleResetPassword(u)}>
                        改密
                      </button>
                      <button
                        className={`hanton-btn ${u.status === 'active' ? 'hanton-btn--danger' : 'hanton-btn--glass'}`}
                        style={{ padding: '6px 10px', fontSize: 12 }}
                        onClick={() => void handleToggleUserStatus(u)}
                      >
                        {u.status === 'active' ? (
                          <>
                            <ShieldBan size={13} /> 禁用
                          </>
                        ) : (
                          <>
                            <ShieldCheck size={13} /> 启用
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </LiquidGlassSurface>
      )}

      {/* Admin Skill / MCP Review & Cloud Management Tab */}
      {tab === 'assets' && (() => {
        const pendingList = adminAssets.filter((a) => a.reviewStatus === 'pending' || (a.visibility === 'private' && a.trustLevel === 'unverified'));
        const filteredList = adminAssets.filter((a) => {
          if (assetFilter === 'all') return true;
          if (assetFilter === 'pending') return a.reviewStatus === 'pending' || a.trustLevel === 'unverified';
          return a.visibility === assetFilter;
        });
        const typeLabel = (t: string) =>
          t === 'skill' ? 'Skill' : t === 'mcp_remote' ? '云端 MCP' : t === 'mcp_local' ? '本地 MCP' : 'Windows CLI';
        const visLabel = (v: AssetVisibility) =>
          v === 'official' ? '官方全员必装' : v === 'team' ? '团队市场已上架' : '员工私有';

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Pending Review Queue */}
            <LiquidGlassSurface role="card" padding="20px">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldAlert size={18} color="#82151F" />
                  <h4 style={{ margin: 0, fontSize: 16, color: '#82151F' }}>
                    待审核员工上传（审核通过即上架云端，员工客户端自动安装）
                  </h4>
                </div>
                <span className="hanton-badge hanton-badge--warn">待处理 {pendingList.length} 项</span>
              </div>

              {pendingList.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '12px 0' }}>
                  当前没有待审核的员工 Skill / MCP 上传。员工在市场上传并提交审核后，将自动出现在这里。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {pendingList.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: 16,
                        background: 'rgba(255,255,255,0.68)',
                        border: '1px solid rgba(130,21,31,0.14)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ minWidth: 240, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="hanton-badge hanton-badge--official">{typeLabel(a.type)}</span>
                          <strong style={{ fontSize: 15 }}>{a.name}</strong>
                          <span className="hanton-code">{a.slug}</span>
                          {a.reviewStatus === 'pending' && <span className="hanton-badge hanton-badge--warn">已申请上架</span>}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
                          上传员工：<strong>{a.ownerName}</strong> · v{a.latestVersion} · {a.description || '无描述'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button className="hanton-btn hanton-btn--glass" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => void handlePreviewAdminAsset(a.id)}>
                          <Eye size={13} /> 审查内容
                        </button>
                        <button
                          className="hanton-btn hanton-btn--primary"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          onClick={() => void handleAdminReviewAsset(a, 'approve_team')}
                        >
                          <CheckCircle2 size={13} /> 通过并上架团队市场
                        </button>
                        <button
                          className="hanton-btn hanton-btn--glass"
                          style={{ padding: '6px 12px', fontSize: 12, borderColor: '#82151F', color: '#82151F' }}
                          onClick={() => void handleAdminReviewAsset(a, 'approve_official')}
                        >
                          通过并全员自动安装
                        </button>
                        <button
                          className="hanton-btn hanton-btn--danger"
                          style={{ padding: '6px 10px', fontSize: 12 }}
                          onClick={() => void handleAdminReviewAsset(a, 'reject')}
                        >
                          驳回
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassSurface>

            {/* All Cloud Assets Management Table */}
            <LiquidGlassSurface role="card" padding="18px 20px" style={{ overflowX: 'auto' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <h4 style={{ margin: 0, fontSize: 15.5, color: '#82151F' }}>云端 Skill / MCP / CLI 全量管理</h4>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { id: 'all' as const, label: `全部 (${adminAssets.length})` },
                    { id: 'official' as const, label: '官方全员必装' },
                    { id: 'team' as const, label: '团队市场' },
                    { id: 'private' as const, label: '员工私有' },
                    { id: 'pending' as const, label: '待审核' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      className={`hanton-btn ${assetFilter === f.id ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                      style={{ padding: '5px 12px', fontSize: 12 }}
                      onClick={() => setAssetFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <table className="hanton-table">
                <thead>
                  <tr>
                    <th>能力名称 / 标识</th>
                    <th>类型</th>
                    <th>上传人</th>
                    <th>当前状态</th>
                    <th>云端管理操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredList.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{a.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                          <span className="hanton-code">{a.slug}</span> · v{a.latestVersion}
                        </div>
                      </td>
                      <td>
                        <span className="hanton-badge hanton-badge--private">{typeLabel(a.type)}</span>
                      </td>
                      <td>{a.ownerName}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <span className={`hanton-badge ${a.visibility === 'official' ? 'hanton-badge--official' : a.visibility === 'team' ? 'hanton-badge--team' : 'hanton-badge--private'}`}>
                            {visLabel(a.visibility)}
                          </span>
                          {a.reviewStatus === 'pending' && <span className="hanton-badge hanton-badge--warn">待审核</span>}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button className="hanton-btn hanton-btn--glass" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => void handlePreviewAdminAsset(a.id)}>
                            <Eye size={12} /> 查看
                          </button>
                          {a.visibility !== 'official' && (
                            <button className="hanton-btn hanton-btn--primary" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => void handleAdminReviewAsset(a, 'approve_official')}>
                              全员自动安装
                            </button>
                          )}
                          {a.visibility !== 'team' && (
                            <button className="hanton-btn hanton-btn--glass" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => void handleAdminReviewAsset(a, 'approve_team')}>
                              上架团队市场
                            </button>
                          )}
                          {a.visibility !== 'private' && (
                            <button className="hanton-btn hanton-btn--glass" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => void handleAdminReviewAsset(a, 'delist')}>
                              下架
                            </button>
                          )}
                          <button className="hanton-btn hanton-btn--danger" style={{ padding: '5px 9px', fontSize: 11.5 }} onClick={() => void handleDeleteAdminAsset(a)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </LiquidGlassSurface>
          </div>
        );
      })()}

      {/* Active Sessions Tab */}
      {tab === 'sessions' && (
        <LiquidGlassSurface role="card" padding="18px 20px" style={{ overflowX: 'auto' }}>
          <table className="hanton-table">
            <thead>
              <tr>
                <th>员工</th>
                <th>设备名称</th>
                <th>平台</th>
                <th>最近 IP</th>
                <th>最近活跃</th>
                <th>状态 / 管控</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.displayName}</strong> <span className="hanton-code">{s.username}</span>
                  </td>
                  <td>{s.deviceName}</td>
                  <td>
                    <span className="hanton-code">{s.platform}</span>
                  </td>
                  <td>{s.lastIp}</td>
                  <td style={{ fontSize: 12 }}>{new Date(s.lastActiveAt).toLocaleString()}</td>
                  <td>
                    {s.revokedAt ? (
                      <span className="hanton-badge hanton-badge--private">已下线</span>
                    ) : (
                      <button
                        className="hanton-btn hanton-btn--danger"
                        style={{ padding: '5px 12px', fontSize: 12 }}
                        onClick={async () => {
                          await api.adminRevokeSession(s.id);
                          onNotify(`已将「${s.displayName}」的设备强制踢下线`);
                          await loadAll();
                        }}
                      >
                        强制踢下线
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </LiquidGlassSurface>
      )}

      {/* Runtime Releases Tab */}
      {tab === 'releases' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 18 }}>
          <LiquidGlassSurface role="card" padding="20px">
            <h4 style={{ margin: '0 0 12px', color: '#82151F' }}>发布新的 DSH Windows 内核包</h4>
            <form onSubmit={handleUploadRelease} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>汉顿内核版本*</label>
                  <input className="hanton-input" required value={relVersion} onChange={(e) => setRelVersion(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>官方 DSH 版本*</label>
                  <input className="hanton-input" required value={relDshVer} onChange={(e) => setRelDshVer(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>目标通道</label>
                <select className="hanton-select" value={relChannel} onChange={(e) => setRelChannel(e.target.value as ReleaseChannel)}>
                  <option value="canary">灰度测试组 (Canary)</option>
                  <option value="stable">全员正式版 (Stable)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>方式一：直接上传 runtime-win-x64.tar.gz</label>
                <input type="file" accept=".gz,.tgz,.zip" onChange={(e) => setRelFile(e.target.files?.[0] || null)} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>方式二：填写 GitHub Release 下载链接与 SHA-256</label>
                <input className="hanton-input" placeholder="https://github.com/.../runtime-win32-x64.tar.gz" value={relExternalUrl} onChange={(e) => setRelExternalUrl(e.target.value)} />
                <input className="hanton-input" style={{ marginTop: 6 }} placeholder="64位 SHA-256 校验码" value={relSha256} onChange={(e) => setRelSha256(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>更新说明</label>
                <input className="hanton-input" placeholder="同步官方 DSH 新特性..." value={relNotes} onChange={(e) => setRelNotes(e.target.value)} />
              </div>
              <button type="submit" className="hanton-btn hanton-btn--primary" style={{ marginTop: 6 }}>
                发布并激活该内核包
              </button>
            </form>
          </LiquidGlassSurface>

          <LiquidGlassSurface role="card" padding="20px">
            <h4 style={{ margin: '0 0 12px', color: '#82151F' }}>历史内核版本与一键回滚</h4>
            {releases.length === 0 ? (
              <div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>
                尚未上传云端内核包（GitHub Actions 打包产出 `runtime-win32-x64.tar.gz` 后即可在此登记灰度发布）。
              </div>
            ) : (
              <table className="hanton-table">
                <thead>
                  <tr>
                    <th>版本 / 官方底座</th>
                    <th>通道 / 状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {releases.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>v{r.runtimeVersion}</div>
                        <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                          DSH {r.dshUpstreamVersion} · {r.platform}
                        </div>
                      </td>
                      <td>
                        <span className={`hanton-badge ${r.isActive ? 'hanton-badge--verified' : 'hanton-badge--private'}`}>
                          {r.channel.toUpperCase()} {r.isActive ? '· 当前生效' : '· 历史存档'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="hanton-btn hanton-btn--glass"
                            style={{ padding: '5px 10px', fontSize: 12 }}
                            onClick={async () => {
                              await api.adminActivateRelease(r.id, 'stable');
                              onNotify(`已将 v${r.runtimeVersion} 推为全员正式版 (Stable)`);
                              await loadAll();
                            }}
                          >
                            <RotateCcw size={12} /> 推全量 / 回滚
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </LiquidGlassSurface>
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === 'audit' && (
        <LiquidGlassSurface role="card" padding="18px 20px" style={{ overflowX: 'auto' }}>
          <table className="hanton-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>事件类型</th>
                <th>操作人</th>
                <th>状态</th>
                <th>耗时</th>
                <th>详情摘要</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{new Date(l.createdAt).toLocaleString()}</td>
                  <td>
                    <span className="hanton-code">{l.eventType}</span>
                  </td>
                  <td>{l.username || '-'}</td>
                  <td>
                    <span className={`hanton-badge ${l.status === 'ok' ? 'hanton-badge--verified' : 'hanton-badge--warn'}`}>
                      {l.status}
                    </span>
                  </td>
                  <td style={{ fontSize: 12 }}>{l.latencyMs ? `${l.latencyMs}ms` : '-'}</td>
                  <td style={{ fontSize: 12, color: 'var(--ink-secondary)', maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {l.assetSlug ? `[${l.assetSlug}] ` : ''}
                    {JSON.stringify(l.meta)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </LiquidGlassSurface>
      )}

      {/* Create User Modal */}
      {showNewUser && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(26,17,19,0.34)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <LiquidGlassSurface role="modal" padding="24px" style={{ width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, color: '#82151F' }}>新建员工账号 & 绑定中转站唯一 Key</h3>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setShowNewUser(false)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>登录账号*</label>
                  <input className="hanton-input" required placeholder="如: zhangsan" value={nuUsername} onChange={(e) => setNuUsername(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>初始密码*（≥6位）</label>
                  <input className="hanton-input" required type="text" placeholder="发给员工登录用" value={nuPassword} onChange={(e) => setNuPassword(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>员工姓名*</label>
                  <input className="hanton-input" required placeholder="张三" value={nuDisplayName} onChange={(e) => setNuDisplayName(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>部门</label>
                  <input className="hanton-input" value={nuDept} onChange={(e) => setNuDept(e.target.value)} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>角色</label>
                  <select className="hanton-select" value={nuRole} onChange={(e) => setNuRole(e.target.value as UserRole)}>
                    <option value="member">普通员工</option>
                    <option value="admin">管理员</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>更新通道</label>
                  <select className="hanton-select" value={nuChannel} onChange={(e) => setNuChannel(e.target.value as ReleaseChannel)}>
                    <option value="stable">正式版 (Stable)</option>
                    <option value="canary">灰度组 (Canary)</option>
                  </select>
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 14, background: 'rgba(130,21,31,0.05)', border: '1px solid rgba(130,21,31,0.12)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#82151F' }}>防泄露中转站绑定（加密存于服务端，不下发员工电脑）</div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>中转站 API Base URL</label>
                  <input className="hanton-input" value={nuRelayUrl} onChange={(e) => setNuRelayUrl(e.target.value)} placeholder="https://你的中转站/v1" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>该员工专属唯一 Key (sk-...)</label>
                  <input className="hanton-input" type="password" value={nuRelayKey} onChange={(e) => setNuRelayKey(e.target.value)} placeholder="sk-..." />
                </div>
                <RelayModelPicker
                  autoSyncAll={nuAutoSyncAll}
                  onChangeAutoSyncAll={setNuAutoSyncAll}
                  fetchedModels={nuFetchedModels}
                  selectedIds={nuSelectedIds}
                  onChangeSelectedIds={setNuSelectedIds}
                  fetching={nuFetchingModels}
                  fetchError={nuFetchErr}
                  onFetchNow={() => void fetchModelsForNewUser()}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>日限额 ($)</label>
                    <input className="hanton-input" type="number" value={nuDailyQuota} onChange={(e) => setNuDailyQuota(Number(e.target.value))} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>月限额 ($)</label>
                    <input className="hanton-input" type="number" value={nuMonthlyQuota} onChange={(e) => setNuMonthlyQuota(Number(e.target.value))} />
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="hanton-btn hanton-btn--glass" onClick={() => setShowNewUser(false)}>
                  取消
                </button>
                <button type="submit" className="hanton-btn hanton-btn--primary">
                  创建并绑定 Key
                </button>
              </div>
            </form>
          </LiquidGlassSurface>
        </div>
      )}

      {/* Edit Relay Modal */}
      {editRelayTarget && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(26,17,19,0.34)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <LiquidGlassSurface role="modal" padding="24px" style={{ width: '100%', maxWidth: 520 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, color: '#82151F' }}>配置「{editRelayTarget.user.displayName}」的中转站绑定</h3>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setEditRelayTarget(null)}>
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveRelay} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>中转站 Base URL</label>
                <input className="hanton-input" required value={erUrl} onChange={(e) => setErUrl(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>
                  替换专属中转站 Key（留空保持原 Key：{editRelayTarget.relayBinding.keyHint || '未配置'}）
                </label>
                <input className="hanton-input" type="password" placeholder="输入新的 sk-... Key" value={erKey} onChange={(e) => setErKey(e.target.value)} />
              </div>
              <RelayModelPicker
                autoSyncAll={erAutoSyncAll}
                onChangeAutoSyncAll={setErAutoSyncAll}
                fetchedModels={erFetchedModels}
                selectedIds={erSelectedIds}
                onChangeSelectedIds={setErSelectedIds}
                fetching={erFetchingModels}
                fetchError={erFetchErr}
                onFetchNow={() => void fetchModelsForEditUser(editRelayTarget.user.id)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>日限额 ($)</label>
                  <input className="hanton-input" type="number" value={erDaily} onChange={(e) => setErDaily(Number(e.target.value))} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>月限额 ($)</label>
                  <input className="hanton-input" type="number" value={erMonthly} onChange={(e) => setErMonthly(Number(e.target.value))} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="hanton-btn hanton-btn--glass" onClick={() => setEditRelayTarget(null)}>
                  取消
                </button>
                <button type="submit" className="hanton-btn hanton-btn--primary">
                  加密保存配置
                </button>
              </div>
            </form>
          </LiquidGlassSurface>
        </div>
      )}
      {/* Admin Asset Content Review Modal */}
      {previewAsset && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 110, background: 'rgba(26,17,19,0.36)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <LiquidGlassSurface role="modal" padding="24px" style={{ width: '100%', maxWidth: 680, maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, color: '#82151F' }}>审查：{previewAsset.asset.name}</h3>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
                  <span className="hanton-code">{previewAsset.asset.slug}</span> · 上传人：{previewAsset.asset.ownerName} · v{previewAsset.asset.latestVersion}
                </div>
              </div>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setPreviewAsset(null)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', marginTop: 6 }}>{previewAsset.asset.description}</p>
            <pre
              style={{
                margin: '10px 0 16px',
                padding: 14,
                borderRadius: 14,
                background: 'rgba(26,17,19,0.06)',
                fontSize: 12.5,
                lineHeight: 1.55,
                maxHeight: 320,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
              }}
            >
              {previewAsset.contentPreview || JSON.stringify(previewAsset.asset.latestManifest, null, 2)}
            </pre>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  className="hanton-btn hanton-btn--primary"
                  onClick={async () => {
                    await handleAdminReviewAsset(previewAsset.asset, 'approve_team');
                    setPreviewAsset(null);
                  }}
                >
                  <CheckCircle2 size={14} /> 通过并上架团队市场
                </button>
                <button
                  className="hanton-btn hanton-btn--glass"
                  style={{ borderColor: '#82151F', color: '#82151F' }}
                  onClick={async () => {
                    await handleAdminReviewAsset(previewAsset.asset, 'approve_official');
                    setPreviewAsset(null);
                  }}
                >
                  通过并全员自动安装
                </button>
                <button
                  className="hanton-btn hanton-btn--danger"
                  onClick={async () => {
                    await handleAdminReviewAsset(previewAsset.asset, 'reject');
                    setPreviewAsset(null);
                  }}
                >
                  驳回申请
                </button>
              </div>
              <button className="hanton-btn hanton-btn--danger" onClick={() => void handleDeleteAdminAsset(previewAsset.asset)}>
                <Trash2 size={14} /> 删除
              </button>
            </div>
          </LiquidGlassSurface>
        </div>
      )}
    </div>
  );
};
