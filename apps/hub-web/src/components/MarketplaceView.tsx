import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Edit3,
  Eye,
  FileCode2,
  KeyRound,
  Link2,
  Plug,
  Radio,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AssetDispatchMode,
  AssetSummary,
  AssetType,
  McpRemoteManifest,
  UserProfile,
} from '@hanton/shared-types';
import { api } from '../api';
import { LiquidGlassSurface } from './LiquidGlass';
import { DispatchModal } from './DispatchModal';

const TYPE_META: Record<AssetType, { label: string; icon: React.ReactNode }> = {
  skill: { label: 'Skill', icon: <Sparkles size={13} /> },
  mcp_remote: { label: '云端 MCP', icon: <Plug size={13} /> },
  mcp_local: { label: '本地 MCP', icon: <FileCode2 size={13} /> },
  cli: { label: 'CLI 工具', icon: <Terminal size={13} /> },
};

function renderDispatchBadge(asset: AssetSummary) {
  if (asset.dispatchMode === 'all') {
    return (
      <span className="hanton-badge hanton-badge--official">
        <Radio size={11} /> 已全员下发
      </span>
    );
  }
  if (asset.dispatchMode === 'selected') {
    return (
      <span className="hanton-badge hanton-badge--team">
        <Users size={11} /> 已下发给 {asset.dispatchUserIds.length} 人
      </span>
    );
  }
  return <span className="hanton-badge hanton-badge--private">未下发（仅库存）</span>;
}

export const MarketplaceView: React.FC<{
  section: 'skills' | 'mcps';
  user: UserProfile;
  onNotify: (msg: string, isError?: boolean) => void;
  onDataChanged?: () => void;
}> = ({ section, user, onNotify, onDataChanged }) => {
  const [assets, setAssets] = useState<AssetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [mcpSubFilter, setMcpSubFilter] = useState<'all' | 'mcp_remote' | 'mcp_local' | 'cli'>('all');
  const [dispatchFilter, setDispatchFilter] = useState<'all' | 'dispatched_all' | 'dispatched_selected' | 'none'>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [dispatchTarget, setDispatchTarget] = useState<AssetSummary | null>(null);
  const [detailAssetId, setDetailAssetId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<{
    asset: AssetSummary;
    hasSharedCredential: boolean;
    contentPreview: string | null;
    versions: Array<{ id: string; version: string; sha256: string; sizeBytes: number; changelog: string; createdAt: string }>;
  } | null>(null);

  // Edit / publish new version state inside detail modal
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVersion, setEditVersion] = useState('');
  const [editMarkdown, setEditMarkdown] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Upload modal state
  const [upType, setUpType] = useState<AssetType>(section === 'skills' ? 'skill' : 'mcp_remote');
  const [upSlug, setUpSlug] = useState('');
  const [upName, setUpName] = useState('');
  const [upDesc, setUpDesc] = useState('');
  const [upVersion, setUpVersion] = useState('1.0.0');
  const [upDispatchMode, setUpDispatchMode] = useState<AssetDispatchMode>('all');
  const [upSubmitReview, setUpSubmitReview] = useState(user.role !== 'admin');
  const [upMarkdown, setUpMarkdown] = useState(
    '---\nname: my-team-skill\ndescription: 描述这个 Skill 的用途与触发时机\n---\n\n# 操作步骤\n\n1. ...\n',
  );
  const [upMcpUrl, setUpMcpUrl] = useState('');
  const [upMcpScope, setUpMcpScope] = useState<'shared' | 'per_user'>('shared');
  const [upMcpToken, setUpMcpToken] = useState('');
  const [upLocalCmd, setUpLocalCmd] = useState('npx');
  const [upLocalArgs, setUpLocalArgs] = useState('-y @modelcontextprotocol/server-filesystem .');
  const [upCliCmd, setUpCliCmd] = useState('');
  const [upLinkedSkill, setUpLinkedSkill] = useState('');
  const [upFile, setUpFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Personal MCP credential state in detail modal
  const [credHeaderName, setCredHeaderName] = useState('Authorization');
  const [credTokenVal, setCredTokenVal] = useState('');
  const [credScopeEdit, setCredScopeEdit] = useState<'per_user' | 'shared'>('per_user');

  useEffect(() => {
    setUpType(section === 'skills' ? 'skill' : 'mcp_remote');
    setMcpSubFilter('all');
    setDispatchFilter('all');
  }, [section]);

  const loadAssets = async () => {
    setLoading(true);
    try {
      const res = await api.listAssets({ mine: mineOnly, q: search });
      setAssets(res.assets);
    } catch (e) {
      onNotify((e as Error).message, true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAssets();
  }, [section, mineOnly]);

  const skillOptions = useMemo(() => assets.filter((a) => a.type === 'skill'), [assets]);

  const visibleAssets = useMemo(() => {
    let list =
      section === 'skills'
        ? assets.filter((a) => a.type === 'skill')
        : assets.filter((a) => a.type !== 'skill');

    if (section === 'mcps' && mcpSubFilter !== 'all') {
      list = list.filter((a) => a.type === mcpSubFilter);
    }
    if (dispatchFilter === 'dispatched_all') list = list.filter((a) => a.dispatchMode === 'all');
    else if (dispatchFilter === 'dispatched_selected') list = list.filter((a) => a.dispatchMode === 'selected');
    else if (dispatchFilter === 'none') list = list.filter((a) => a.dispatchMode === 'none');

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.ownerName.toLowerCase().includes(q),
      );
    }
    return list;
  }, [assets, section, mcpSubFilter, dispatchFilter, search]);

  const openDetail = async (id: string, startEdit = false) => {
    setDetailAssetId(id);
    setDetailData(null);
    setEditing(startEdit);
    setCredTokenVal('');
    try {
      const d = await api.getAssetDetail(id);
      setDetailData(d);
      setEditName(d.asset.name);
      setEditDesc(d.asset.description);
      const m = d.asset.latestVersion.match(/^(\d+)\.(\d+)\.(\d+)$/);
      setEditVersion(m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : `${d.asset.latestVersion}.1`);
      setEditMarkdown(d.contentPreview || '');
      const manifest = d.asset.latestManifest as McpRemoteManifest;
      setCredScopeEdit(manifest.credentialScope === 'shared' ? 'shared' : 'per_user');
    } catch (e) {
      onNotify((e as Error).message, true);
      setDetailAssetId(null);
    }
  };

  const handleDispatchConfirm = async (asset: AssetSummary, mode: AssetDispatchMode, userIds: string[]) => {
    try {
      const res = await api.dispatchAsset(asset.id, { dispatchMode: mode, dispatchUserIds: userIds });
      const onlineHint = res.notifiedClients > 0 ? `，已向 ${res.notifiedClients} 台在线客户端推送即时安装信号` : '（在线客户端 1~2 秒内自动拉取，离线客户端上线即同步）';
      onNotify(
        mode === 'all'
          ? `已全员下发「${asset.name}」${onlineHint}`
          : mode === 'selected'
            ? `已向 ${userIds.length} 名员工下发「${asset.name}」${onlineHint}`
            : `已停止下发「${asset.name}」，客户端将自动移除`,
      );
      setDispatchTarget(null);
      await loadAssets();
      onDataChanged?.();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handlePushSignal = async (asset: AssetSummary) => {
    try {
      const res = await api.pushAssetSignal(asset.id);
      onNotify(
        res.notifiedClients > 0
          ? `已向 ${res.notifiedClients} 台在线客户端推送「${asset.name}」更新信号，正在自动拉取安装`
          : `已发布「${asset.name}」更新信号，员工客户端上线后将立即自动同步`,
      );
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailData) return;
    setEditSaving(true);
    try {
      const res = await api.updateAsset(detailData.asset.id, {
        name: editName,
        description: editDesc,
        version: editVersion,
        changelog: `更新至 v${editVersion}`,
        ...(detailData.asset.type === 'skill' ? { skillMarkdown: editMarkdown } : {}),
      });
      onNotify(
        `「${editName}」已更新至 v${res.version}，已向 ${res.notifiedClients} 台在线客户端推送自动更新信号`,
      );
      setEditing(false);
      await loadAssets();
      await openDetail(detailData.asset.id, false);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setEditSaving(false);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const form = new FormData();
      form.set('type', upType);
      form.set('slug', upSlug);
      form.set('name', upName || upSlug);
      form.set('description', upDesc);
      form.set('version', upVersion || '1.0.0');
      if (user.role === 'admin') {
        form.set('visibility', upDispatchMode === 'all' ? 'official' : 'team');
        form.set('dispatchMode', upDispatchMode);
      } else {
        form.set('visibility', 'private');
        form.set('submitForReview', upSubmitReview ? 'true' : 'false');
      }

      if (upType === 'skill') {
        if (upFile) form.set('file', upFile);
        else form.set('skillMarkdown', upMarkdown);
        form.set('manifest', JSON.stringify({ entryFile: upFile ? upFile.name : 'SKILL.md' }));
      } else if (upType === 'mcp_remote') {
        form.set(
          'manifest',
          JSON.stringify({
            upstreamUrl: upMcpUrl.trim(),
            transport: 'streamable-http',
            credentialScope: upMcpScope,
          }),
        );
        if (upMcpScope === 'shared' && upMcpToken.trim()) {
          form.set('sharedCredentials', JSON.stringify({ Authorization: upMcpToken.trim() }));
        }
      } else if (upType === 'mcp_local') {
        form.set(
          'manifest',
          JSON.stringify({
            command: upLocalCmd.trim(),
            args: upLocalArgs.trim().split(/\s+/).filter(Boolean),
            envTemplate: [],
          }),
        );
      } else if (upType === 'cli') {
        if (!upFile) throw new Error('请上传 CLI 可执行文件或脚本 (.exe / .cmd / .js / .zip)');
        form.set('file', upFile);
        if (upLinkedSkill) form.set('linkedSkillId', upLinkedSkill);
        form.set('manifest', JSON.stringify({ commandName: upCliCmd.trim() || upSlug.trim() }));
      }

      const res = await api.createAssetForm(form);
      onNotify(
        user.role === 'admin'
          ? upDispatchMode === 'all'
            ? `「${upName || upSlug}」已上架并全员下发（已推送 ${res.notifiedClients || 0} 台在线客户端）`
            : `「${upName || upSlug}」已入库，点击卡片「选择下发」可指定员工下发`
          : upSubmitReview
            ? `「${upName || upSlug}」已提交至审核台，管理员审核通过并下发后即可共享给团队`
            : `「${upName || upSlug}」上传成功，已同步到你自己的电脑`,
      );
      setShowUpload(false);
      setUpSlug('');
      setUpName('');
      setUpDesc('');
      setUpFile(null);
      setUpMcpUrl('');
      setUpMcpToken('');
      await loadAssets();
      onDataChanged?.();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitForReview = async (asset: AssetSummary) => {
    try {
      await api.submitAssetForReview(asset.id);
      onNotify(`「${asset.name}」已提交至审核台，等待管理员审核下发`);
      await loadAssets();
      onDataChanged?.();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handleSaveCreds = async (assetId: string) => {
    if (!credTokenVal.trim()) {
      onNotify('请输入凭证内容', true);
      return;
    }
    try {
      await api.saveMcpCredentials(assetId, credScopeEdit, { [credHeaderName || 'Authorization']: credTokenVal.trim() });
      setCredTokenVal('');
      onNotify('MCP 加密凭证已保存至云端网关（员工本地零落盘）');
      await openDetail(assetId);
      await loadAssets();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handleDelete = async (asset: AssetSummary) => {
    if (!window.confirm(`确定删除「${asset.name}」吗？删除后已下发的客户端将自动移除此能力。`)) return;
    try {
      await api.deleteAsset(asset.id);
      setDetailAssetId(null);
      onNotify('已删除并通知客户端同步移除');
      await loadAssets();
      onDataChanged?.();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const sectionTitle = section === 'skills' ? 'Skill 中心' : 'MCP 中心';
  const uploadBtnText = section === 'skills' ? '上传 Skill' : '上传 MCP';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Section Header & Filter Bar */}
      <LiquidGlassSurface role="card" padding="16px 22px">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            {section === 'mcps' && (
              <>
                {[
                  { id: 'all' as const, label: '全部 MCP' },
                  { id: 'mcp_remote' as const, label: '云端 MCP' },
                  { id: 'mcp_local' as const, label: '本地 MCP' },
                  { id: 'cli' as const, label: 'CLI 工具' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    className={`hanton-btn ${mcpSubFilter === tab.id ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                    onClick={() => setMcpSubFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </>
            )}

            {user.role === 'admin' && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { id: 'all' as const, label: `全部 (${section === 'skills' ? assets.filter((a) => a.type === 'skill').length : assets.filter((a) => a.type !== 'skill').length})` },
                  { id: 'dispatched_all' as const, label: '已全员下发' },
                  { id: 'dispatched_selected' as const, label: '指定人员下发' },
                  { id: 'none' as const, label: '未下发' },
                ].map((f) => (
                  <button
                    key={f.id}
                    className={`hanton-btn ${dispatchFilter === f.id ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                    style={{ padding: '7px 13px', fontSize: 12.5 }}
                    onClick={() => setDispatchFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--ink-secondary)', marginLeft: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
              仅看我上传的
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative', width: 220 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--ink-muted)' }} />
              <input
                className="hanton-input"
                style={{ paddingLeft: 34, borderRadius: 999 }}
                placeholder={`搜索 ${sectionTitle}...`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              className="hanton-btn hanton-btn--primary"
              onClick={() => {
                setUpType(section === 'skills' ? 'skill' : 'mcp_remote');
                setShowUpload(true);
              }}
            >
              <CloudUpload size={15} /> {uploadBtnText}
            </button>
          </div>
        </div>
      </LiquidGlassSurface>

      {user.role === 'admin' && (
        <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', padding: '0 6px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radio size={15} color="#2B7CE9" />
          <span>
            <strong>实时下发与自动安装已开启</strong>：在下方点击<strong>「选择下发」</strong>（支持全员下发或指定员工下发）或编辑更新内容后，员工 Windows 客户端将在 1~2 秒内收到云端下发信号，自动拉取安装并立即可用。
          </span>
        </div>
      )}

      {/* Asset Cards Grid */}
      {loading ? (
        <LiquidGlassSurface role="card" padding="48px">
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>正在加载{sectionTitle}...</div>
        </LiquidGlassSurface>
      ) : visibleAssets.length === 0 ? (
        <LiquidGlassSurface role="card" padding="48px">
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
            暂无匹配的{section === 'skills' ? ' Skill' : ' MCP'}，点击右上角「{uploadBtnText}」添加吧。
          </div>
        </LiquidGlassSurface>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 18 }}>
          {visibleAssets.map((asset) => {
            const tm = TYPE_META[asset.type];
            const isDispatched = asset.dispatchMode !== 'none';
            return (
              <LiquidGlassSurface key={asset.id} role="card" padding="20px">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 11, height: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span className="hanton-badge hanton-badge--official" style={{ background: 'rgba(15,29,51,0.07)', color: '#0f1d33', border: 'none' }}>
                        {tm.icon} {tm.label}
                      </span>
                      {renderDispatchBadge(asset)}
                      {asset.reviewStatus === 'pending' && (
                        <span className="hanton-badge hanton-badge--warn">
                          <ShieldAlert size={11} /> 待审核
                        </span>
                      )}
                      {asset.reviewStatus === 'rejected' && (
                        <span className="hanton-badge hanton-badge--warn" style={{ background: 'rgba(185,28,28,0.12)', color: '#991b1b' }}>
                          已驳回
                        </span>
                      )}
                    </div>
                    <span className="hanton-code">v{asset.latestVersion}</span>
                  </div>

                  <div>
                    <div style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--ink-primary)' }}>{asset.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      <span className="hanton-code">{asset.slug}</span> · 作者：{asset.ownerName}
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.55, color: 'var(--ink-secondary)', minHeight: 40 }}>
                      {asset.description || '暂无说明'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {asset.linkedSkillSlug && (
                      <span className="hanton-badge hanton-badge--team">
                        <Link2 size={11} /> 绑定 Skill: {asset.linkedSkillSlug}
                      </span>
                    )}
                    {asset.type === 'mcp_remote' && (asset.latestManifest as McpRemoteManifest).credentialScope === 'per_user' && (
                      <span className={`hanton-badge ${asset.hasPersonalCredential ? 'hanton-badge--verified' : 'hanton-badge--warn'}`}>
                        <KeyRound size={11} /> {asset.hasPersonalCredential ? '已绑个人凭证' : '需绑个人凭证'}
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: 11,
                      borderTop: '1px solid rgba(43,124,233,0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 7,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="hanton-btn hanton-btn--glass" style={{ padding: '7px 11px', fontSize: 12.5 }} onClick={() => void openDetail(asset.id, false)}>
                        <Eye size={13} /> 详情
                      </button>
                      {(user.role === 'admin' || asset.ownerId === user.id) && asset.type === 'skill' && (
                        <button className="hanton-btn hanton-btn--glass" style={{ padding: '7px 11px', fontSize: 12.5 }} onClick={() => void openDetail(asset.id, true)}>
                          <Edit3 size={13} /> 更新内容
                        </button>
                      )}
                    </div>

                    {user.role === 'admin' ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        {isDispatched && (
                          <button
                            className="hanton-btn hanton-btn--glass"
                            style={{ padding: '7px 10px', fontSize: 12 }}
                            title="立即向目标客户端推送更新信号"
                            onClick={() => void handlePushSignal(asset)}
                          >
                            <Radio size={13} /> 推送更新
                          </button>
                        )}
                        <button
                          className="hanton-btn hanton-btn--primary"
                          style={{ padding: '7px 13px', fontSize: 12.5 }}
                          onClick={() => setDispatchTarget(asset)}
                        >
                          <Send size={13} /> {isDispatched ? '调整下发' : '选择下发'}
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {asset.ownerId === user.id && asset.visibility === 'private' && asset.reviewStatus !== 'pending' && (
                          <button className="hanton-btn hanton-btn--primary" style={{ padding: '7px 12px', fontSize: 12.5 }} onClick={() => void handleSubmitForReview(asset)}>
                            提交审核台
                          </button>
                        )}
                        {(asset.dispatchMode === 'all' ||
                          (asset.dispatchMode === 'selected' && asset.dispatchUserIds.includes(user.id))) && (
                          <span className="hanton-badge hanton-badge--verified">
                            <CheckCircle2 size={11} /> 客户端已自动安装
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      )}

      {/* Dispatch Target Selection Modal */}
      {dispatchTarget && (
        <DispatchModal
          asset={dispatchTarget}
          onClose={() => setDispatchTarget(null)}
          onConfirm={(mode, userIds) => handleDispatchConfirm(dispatchTarget, mode, userIds)}
        />
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            background: 'rgba(15, 29, 51, 0.34)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <LiquidGlassSurface role="modal" padding="26px" style={{ width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 19, color: '#2B7CE9' }}>
                  {section === 'skills' ? '上传 Skill 到 Skill 中心' : '上传 MCP 到 MCP 中心'}
                </h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                  {user.role === 'admin'
                    ? '管理员可直接选择全员下发，或先入库再按人员精准下发'
                    : '上传后将提交至审核台，管理员审核通过后统一下发给团队'}
                </div>
              </div>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setShowUpload(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {section === 'mcps' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {(['mcp_remote', 'mcp_local', 'cli'] as AssetType[]).map((t) => (
                    <button
                      type="button"
                      key={t}
                      className={`hanton-btn ${upType === t ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                      onClick={() => setUpType(t)}
                    >
                      {TYPE_META[t].icon} {TYPE_META[t].label}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>唯一标识 (slug)*</label>
                  <input className="hanton-input" required placeholder="如: order-report-skill" value={upSlug} onChange={(e) => setUpSlug(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>中文展示名称*</label>
                  <input className="hanton-input" required placeholder="如: 订单报表整理助手" value={upName} onChange={(e) => setUpName(e.target.value)} />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>功能与调用说明</label>
                <input className="hanton-input" placeholder="说明适用场景、怎么调用..." value={upDesc} onChange={(e) => setUpDesc(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>版本号</label>
                  <input className="hanton-input" value={upVersion} onChange={(e) => setUpVersion(e.target.value)} />
                </div>
                {user.role === 'admin' ? (
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>上传后下发方式</label>
                    <select
                      className="hanton-select"
                      value={upDispatchMode}
                      onChange={(e) => setUpDispatchMode(e.target.value as AssetDispatchMode)}
                    >
                      <option value="all">立即全员下发（客户端自动拉取安装）</option>
                      <option value="none">仅上传入库（稍后点「选择下发」指定员工）</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>上架选项</label>
                    <select
                      className="hanton-select"
                      value={upSubmitReview ? 'submit' : 'private'}
                      onChange={(e) => setUpSubmitReview(e.target.value === 'submit')}
                    >
                      <option value="submit">提交至审核台供管理员下发</option>
                      <option value="private">仅自己使用（不提交审核）</option>
                    </select>
                  </div>
                )}
              </div>

              {upType === 'skill' && (
                <>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>直接编写 SKILL.md（或下方上传 .md / .zip 包）</label>
                    <textarea className="hanton-textarea" rows={7} style={{ fontFamily: 'monospace' }} value={upMarkdown} onChange={(e) => setUpMarkdown(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>可选：上传 Skill 文件 (.md / .zip)</label>
                    <input type="file" accept=".md,.zip" onChange={(e) => setUpFile(e.target.files?.[0] || null)} />
                  </div>
                </>
              )}

              {upType === 'mcp_remote' && (
                <>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>远程 MCP 地址 (Streamable HTTP URL)*</label>
                    <input className="hanton-input" required placeholder="https://mcp.example.com/mcp" value={upMcpUrl} onChange={(e) => setUpMcpUrl(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>凭证模式</label>
                    <select className="hanton-select" value={upMcpScope} onChange={(e) => setUpMcpScope(e.target.value as 'shared' | 'per_user')}>
                      <option value="shared">公共共享凭证（加密存在网关，员工免配直用）</option>
                      <option value="per_user">个人身份模板（员工各自填写自己的 Token）</option>
                    </select>
                  </div>
                  {upMcpScope === 'shared' && (
                    <div>
                      <label style={{ fontSize: 12.5, fontWeight: 600 }}>可选：公共 Authorization Token（服务端加密存储）</label>
                      <input className="hanton-input" type="password" placeholder="Bearer xxx 或 API Token" value={upMcpToken} onChange={(e) => setUpMcpToken(e.target.value)} />
                    </div>
                  )}
                </>
              )}

              {upType === 'mcp_local' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>启动命令 (command)*</label>
                    <input className="hanton-input" required value={upLocalCmd} onChange={(e) => setUpLocalCmd(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>参数列表 (空格分隔)</label>
                    <input className="hanton-input" value={upLocalArgs} onChange={(e) => setUpLocalArgs(e.target.value)} />
                  </div>
                </div>
              )}

              {upType === 'cli' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: 12.5, fontWeight: 600 }}>命令行名称*</label>
                      <input className="hanton-input" placeholder="如: hanton-sync" value={upCliCmd} onChange={(e) => setUpCliCmd(e.target.value)} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12.5, fontWeight: 600 }}>绑定配套 Skill</label>
                      <select className="hanton-select" value={upLinkedSkill} onChange={(e) => setUpLinkedSkill(e.target.value)}>
                        <option value="">不绑定</option>
                        {skillOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.slug})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>上传 CLI 程序 (.exe / .cmd / .js / .zip)*</label>
                    <input type="file" required onChange={(e) => setUpFile(e.target.files?.[0] || null)} />
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="hanton-btn hanton-btn--glass" onClick={() => setShowUpload(false)}>
                  取消
                </button>
                <button type="submit" className="hanton-btn hanton-btn--primary" disabled={submitting}>
                  {submitting ? '提交中...' : '确认上传'}
                </button>
              </div>
            </form>
          </LiquidGlassSurface>
        </div>
      )}

      {/* Detail & Live Update Modal */}
      {detailAssetId && detailData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            background: 'rgba(15, 29, 51, 0.34)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <LiquidGlassSurface role="modal" padding="26px" style={{ width: '100%', maxWidth: 720, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 20, color: '#2B7CE9' }}>{detailData.asset.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                  <span className="hanton-code">{detailData.asset.slug}</span> · v{detailData.asset.latestVersion} · 作者：{detailData.asset.ownerName}
                </div>
              </div>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setDetailAssetId(null)}>
                <X size={16} />
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>展示名称</label>
                    <input className="hanton-input" required value={editName} onChange={(e) => setEditName(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>新版本号</label>
                    <input className="hanton-input" required value={editVersion} onChange={(e) => setEditVersion(e.target.value)} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>说明</label>
                  <input className="hanton-input" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
                </div>
                {detailData.asset.type === 'skill' && (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>SKILL.md 内容（保存后将立即向目标客户端推送更新信号并自动安装）</label>
                    <textarea
                      className="hanton-textarea"
                      rows={12}
                      style={{ fontFamily: 'monospace', fontSize: 12.5 }}
                      value={editMarkdown}
                      onChange={(e) => setEditMarkdown(e.target.value)}
                    />
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="hanton-btn hanton-btn--glass" onClick={() => setEditing(false)}>
                    取消编辑
                  </button>
                  <button type="submit" className="hanton-btn hanton-btn--primary" disabled={editSaving}>
                    <Radio size={14} /> {editSaving ? '发布并推送中...' : '保存新版本并推送客户端更新'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginTop: 14 }}>{detailData.asset.description}</p>

                {detailData.asset.type === 'mcp_remote' && (
                  <div style={{ marginTop: 14, padding: 14, borderRadius: 16, background: 'rgba(43,124,233,0.05)', border: '1px solid rgba(43,124,233,0.12)' }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <KeyRound size={15} color="#2B7CE9" /> 云端 MCP 网关凭证配置（加密保存，员工本机零明文）
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 10 }}>
                      网关地址：<span className="hanton-code">{window.location.origin}/mcp/{detailData.asset.slug}</span>
                      {' · '}公共凭证：{detailData.hasSharedCredential ? '已配置' : '未配置'}
                      {' · '}我的凭证：{detailData.asset.hasPersonalCredential ? '已配置' : '未配置'}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '140px 140px 1fr auto', gap: 8 }}>
                      <select className="hanton-select" value={credScopeEdit} onChange={(e) => setCredScopeEdit(e.target.value as 'per_user' | 'shared')}>
                        <option value="per_user">我的个人凭证</option>
                        {(user.role === 'admin' || detailData.asset.ownerId === user.id) && <option value="shared">公共共享凭证</option>}
                      </select>
                      <input className="hanton-input" value={credHeaderName} onChange={(e) => setCredHeaderName(e.target.value)} placeholder="Header 名称" />
                      <input className="hanton-input" type="password" value={credTokenVal} onChange={(e) => setCredTokenVal(e.target.value)} placeholder="输入 Token / API Key" />
                      <button className="hanton-btn hanton-btn--primary" onClick={() => void handleSaveCreds(detailData.asset.id)}>
                        加密保存
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 6 }}>
                    {detailData.contentPreview ? 'SKILL.md 内容预览' : 'Manifest 配置预览'}
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 14,
                      borderRadius: 14,
                      background: 'rgba(15, 29, 51, 0.06)',
                      fontSize: 12.5,
                      lineHeight: 1.55,
                      maxHeight: 280,
                      overflow: 'auto',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {detailData.contentPreview || JSON.stringify(detailData.asset.latestManifest, null, 2)}
                  </pre>
                </div>

                {user.role === 'admin' && (
                  <div
                    style={{
                      marginTop: 18,
                      paddingTop: 14,
                      borderTop: '1px solid rgba(43,124,233,0.12)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        className="hanton-btn hanton-btn--primary"
                        onClick={() => {
                          const t = detailData.asset;
                          setDetailAssetId(null);
                          setDispatchTarget(t);
                        }}
                      >
                        <Send size={14} /> 选择下发范围
                      </button>
                      {detailData.asset.type === 'skill' && (
                        <button className="hanton-btn hanton-btn--glass" onClick={() => setEditing(true)}>
                          <Edit3 size={14} /> 编辑内容并发布更新
                        </button>
                      )}
                      {detailData.asset.dispatchMode !== 'none' && (
                        <button className="hanton-btn hanton-btn--glass" onClick={() => void handlePushSignal(detailData.asset)}>
                          <Radio size={14} /> 立即推送更新信号
                        </button>
                      )}
                    </div>
                    <button className="hanton-btn hanton-btn--danger" onClick={() => void handleDelete(detailData.asset)}>
                      <Trash2 size={14} /> 删除
                    </button>
                  </div>
                )}
              </>
            )}
          </LiquidGlassSurface>
        </div>
      )}
    </div>
  );
};
