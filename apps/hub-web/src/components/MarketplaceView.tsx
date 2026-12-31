import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Eye,
  FileCode2,
  KeyRound,
  Link2,
  Plug,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { AssetSummary, AssetType, AssetVisibility, McpRemoteManifest, UserProfile } from '@hanton/shared-types';
import { api } from '../api';
import { LiquidGlassSurface } from './LiquidGlass';

const TYPE_META: Record<AssetType, { label: string; icon: React.ReactNode }> = {
  skill: { label: 'Skill 规范', icon: <Sparkles size={14} /> },
  mcp_remote: { label: '云端 MCP', icon: <Plug size={14} /> },
  mcp_local: { label: '本地 MCP', icon: <FileCode2 size={14} /> },
  cli: { label: 'Windows CLI', icon: <Terminal size={14} /> },
};

const VIS_LABEL: Record<AssetVisibility, { text: string; cls: string }> = {
  official: { text: '官方必装', cls: 'hanton-badge--official' },
  team: { text: '团队共享', cls: 'hanton-badge--team' },
  private: { text: '个人私有', cls: 'hanton-badge--private' },
};

export const MarketplaceView: React.FC<{
  user: UserProfile;
  onNotify: (msg: string, isError?: boolean) => void;
}> = ({ user, onNotify }) => {
  const [assets, setAssets] = useState<AssetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [visFilter, setVisFilter] = useState<string>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [search, setSearch] = useState('');

  const [showUpload, setShowUpload] = useState(false);
  const [detailAssetId, setDetailAssetId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<{
    asset: AssetSummary;
    hasSharedCredential: boolean;
    contentPreview: string | null;
    versions: Array<{ id: string; version: string; sha256: string; sizeBytes: number; changelog: string; createdAt: string }>;
  } | null>(null);

  // Upload modal state
  const [upType, setUpType] = useState<AssetType>('skill');
  const [upSlug, setUpSlug] = useState('');
  const [upName, setUpName] = useState('');
  const [upDesc, setUpDesc] = useState('');
  const [upVersion, setUpVersion] = useState('1.0.0');
  const [upVis, setUpVis] = useState<AssetVisibility>(user.role === 'admin' ? 'official' : 'private');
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

  const loadAssets = async () => {
    setLoading(true);
    try {
      const res = await api.listAssets({ type: typeFilter, visibility: visFilter, mine: mineOnly, q: search });
      setAssets(res.assets);
    } catch (e) {
      onNotify((e as Error).message, true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAssets();
  }, [typeFilter, visFilter, mineOnly]);

  const skillOptions = useMemo(() => assets.filter((a) => a.type === 'skill'), [assets]);

  const openDetail = async (id: string) => {
    setDetailAssetId(id);
    setDetailData(null);
    setCredTokenVal('');
    try {
      const d = await api.getAssetDetail(id);
      setDetailData(d);
      const manifest = d.asset.latestManifest as McpRemoteManifest;
      setCredScopeEdit(manifest.credentialScope === 'shared' ? 'shared' : 'per_user');
    } catch (e) {
      onNotify((e as Error).message, true);
      setDetailAssetId(null);
    }
  };

  const handleToggleSub = async (asset: AssetSummary) => {
    try {
      const next = !asset.subscribed;
      await api.toggleSubscription(asset.id, next);
      onNotify(
        next
          ? `已启用「${asset.name}」，切回 AI 工作台或点击顶部同步后将自动安装并生效`
          : `已停用「${asset.name}」，同步后将从本地卸载`,
      );
      await loadAssets();
      if (detailAssetId === asset.id) await openDetail(asset.id);
    } catch (e) {
      onNotify((e as Error).message, true);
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
      form.set('visibility', user.role === 'admin' ? upVis : 'private');
      form.set('submitForReview', user.role !== 'admin' && upSubmitReview ? 'true' : 'false');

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
        if (!upFile) throw new Error('请上传 Windows CLI 可执行文件或脚本 (.exe / .cmd / .js / .zip)');
        form.set('file', upFile);
        if (upLinkedSkill) form.set('linkedSkillId', upLinkedSkill);
        form.set('manifest', JSON.stringify({ commandName: upCliCmd.trim() || upSlug.trim() }));
      }

      await api.createAssetForm(form);
      onNotify(
        user.role === 'admin'
          ? `「${upName || upSlug}」已上架至云端（${upVis === 'official' ? '全员自动安装' : upVis === 'team' ? '团队市场共享' : '个人私有'}）`
          : upSubmitReview
            ? `「${upName || upSlug}」上传成功！已自动启用到你的电脑，并已提交管理员后台审核上架`
            : `「${upName || upSlug}」上传成功！已自动启用到你的电脑（个人私有）`,
      );
      setShowUpload(false);
      setUpSlug('');
      setUpName('');
      setUpDesc('');
      setUpFile(null);
      setUpMcpUrl('');
      setUpMcpToken('');
      await loadAssets();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (
    id: string,
    patch: { visibility?: AssetVisibility; trustLevel?: 'verified' | 'unverified'; reviewStatus?: 'none' | 'pending' | 'approved' | 'rejected'; reviewNote?: string },
  ) => {
    try {
      await api.reviewAsset(id, patch);
      onNotify('审核与上架状态已更新');
      await loadAssets();
      if (detailAssetId === id) await openDetail(id);
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handleSubmitForReview = async (asset: AssetSummary) => {
    try {
      await api.submitAssetForReview(asset.id);
      onNotify(`「${asset.name}」已提交至管理员后台，审核通过后将上架到云端市场`);
      await loadAssets();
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
    if (!window.confirm(`确定删除资产「${asset.name}」吗？此操作不可撤销。`)) return;
    try {
      await api.deleteAsset(asset.id);
      setDetailAssetId(null);
      onNotify('资产已删除');
      await loadAssets();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero Filter & Action Bar */}
      <LiquidGlassSurface role="card" padding="18px 22px">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            {[
              { id: 'all', label: '全部能力' },
              { id: 'skill', label: 'Skill 规范' },
              { id: 'mcp_remote', label: '云端 MCP' },
              { id: 'mcp_local', label: '本地 MCP' },
              { id: 'cli', label: 'Windows CLI' },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`hanton-btn ${typeFilter === tab.id ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                onClick={() => setTypeFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}

            {user.role === 'admin' && (
              <select
                className="hanton-select"
                style={{ width: 'auto', borderRadius: 999, padding: '8px 14px' }}
                value={visFilter}
                onChange={(e) => setVisFilter(e.target.value)}
              >
                <option value="all">全员可见性（含员工私有）</option>
                <option value="official">仅官方必装</option>
                <option value="team">仅团队共享</option>
                <option value="private">仅员工私有</option>
              </select>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--ink-secondary)', marginLeft: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
              我上传的
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ position: 'relative', width: 220 }}>
              <Search size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--ink-muted)' }} />
              <input
                className="hanton-input"
                style={{ paddingLeft: 34, borderRadius: 999 }}
                placeholder="搜索名称、标识或作者..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void loadAssets()}
              />
            </div>
            <button className="hanton-btn hanton-btn--primary" onClick={() => setShowUpload(true)}>
              <CloudUpload size={16} />
              上传 Skill / MCP / CLI
            </button>
          </div>
        </div>
      </LiquidGlassSurface>

      {user.role === 'admin' && (
        <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', padding: '0 6px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={15} color="#82151F" />
          <span>
            <strong>管理员全局视角已开启</strong>：你可以直接看到全员上传的私有 Skill / MCP / CLI，点开预览源码或点击「启用」即可同步到你自己的电脑试用，确认安全后可一键审核通过并共享给全员。
          </span>
        </div>
      )}

      {/* Asset Grid */}
      {loading ? (
        <LiquidGlassSurface role="card" padding="48px">
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>正在加载云端能力市场...</div>
        </LiquidGlassSurface>
      ) : assets.length === 0 ? (
        <LiquidGlassSurface role="card" padding="48px">
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
            暂无匹配的能力资产，点击右上角「上传 Skill / MCP / CLI」发布第一个吧。
          </div>
        </LiquidGlassSurface>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: 18 }}>
          {assets.map((asset) => {
            const tm = TYPE_META[asset.type];
            const vm = VIS_LABEL[asset.visibility];
            return (
              <LiquidGlassSurface key={asset.id} role="card" padding="20px">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span className="hanton-badge hanton-badge--official" style={{ background: 'rgba(26,17,19,0.07)', color: '#1a1113', border: 'none' }}>
                        {tm.icon} {tm.label}
                      </span>
                      <span className={`hanton-badge ${vm.cls}`}>{vm.text}</span>
                      {asset.reviewStatus === 'pending' ? (
                        <span className="hanton-badge hanton-badge--warn">
                          <ShieldAlert size={12} /> 待管理员审核上架
                        </span>
                      ) : asset.reviewStatus === 'rejected' ? (
                        <span className="hanton-badge hanton-badge--warn" style={{ background: 'rgba(185,28,28,0.12)', color: '#991b1b' }}>
                          <ShieldAlert size={12} /> 已驳回{asset.reviewNote ? `：${asset.reviewNote}` : ''}
                        </span>
                      ) : asset.trustLevel === 'verified' ? (
                        <span className="hanton-badge hanton-badge--verified">
                          <CheckCircle2 size={12} /> 已审核
                        </span>
                      ) : (
                        <span className="hanton-badge hanton-badge--private">个人未上架</span>
                      )}
                    </div>
                    <span className="hanton-code">v{asset.latestVersion}</span>
                  </div>

                  <div>
                    <div style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--ink-primary)' }}>{asset.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 2 }}>
                      <span className="hanton-code">{asset.slug}</span> · 作者：{asset.ownerName}
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.55, color: 'var(--ink-secondary)', minHeight: 42 }}>
                      {asset.description || '暂无描述'}
                    </p>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 11.5, color: 'var(--ink-muted)' }}>
                    {asset.hasScripts && (
                      <span className="hanton-badge hanton-badge--warn">含可执行脚本/程序</span>
                    )}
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

                  <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid rgba(130,21,31,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="hanton-btn hanton-btn--glass" onClick={() => void openDetail(asset.id)}>
                        <Eye size={14} /> 详情{user.role === 'admin' ? ' / 审核' : ''}
                      </button>
                      {user.role !== 'admin' && asset.ownerId === user.id && asset.visibility === 'private' && asset.reviewStatus !== 'pending' && (
                        <button className="hanton-btn hanton-btn--glass" onClick={() => void handleSubmitForReview(asset)}>
                          申请上架审核
                        </button>
                      )}
                    </div>
                    <button
                      className={`hanton-btn ${asset.subscribed ? 'hanton-btn--glass' : 'hanton-btn--primary'}`}
                      onClick={() => void handleToggleSub(asset)}
                    >
                      {asset.subscribed
                        ? '已启用（点此停用）'
                        : asset.visibility === 'private' && asset.ownerId !== user.id
                          ? '管理员一键试用'
                          : '启用并自动安装'}
                    </button>
                  </div>
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      )}

      {/* Upload Asset Modal */}
      {showUpload && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(26, 17, 19, 0.34)',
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
                <h3 style={{ margin: 0, fontSize: 19, color: '#82151F' }}>上传能力到汉顿云端市场</h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 3 }}>
                  上传后自动启用到你自己的电脑；管理员也可在后台看到并试用
                </div>
              </div>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setShowUpload(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                {(['skill', 'mcp_remote', 'mcp_local', 'cli'] as AssetType[]).map((t) => (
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>唯一标识 (slug)*</label>
                  <input className="hanton-input" required placeholder="如: order-report-skill" value={upSlug} onChange={(e) => setUpSlug(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>展示名称*</label>
                  <input className="hanton-input" required placeholder="如: 订单报表整理规范" value={upName} onChange={(e) => setUpName(e.target.value)} />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600 }}>能力描述</label>
                <input className="hanton-input" placeholder="说明适用场景、注意事项..." value={upDesc} onChange={(e) => setUpDesc(e.target.value)} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600 }}>版本号</label>
                  <input className="hanton-input" value={upVersion} onChange={(e) => setUpVersion(e.target.value)} />
                </div>
                {user.role === 'admin' ? (
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>上架方式（管理员直通）</label>
                    <select className="hanton-select" value={upVis} onChange={(e) => setUpVis(e.target.value as AssetVisibility)}>
                      <option value="official">官方必装（全员自动拉取安装）</option>
                      <option value="team">团队市场（全员可自选一键安装）</option>
                      <option value="private">个人私有（仅自己与管理员可见）</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>上架审核选项</label>
                    <select
                      className="hanton-select"
                      value={upSubmitReview ? 'submit' : 'private'}
                      onChange={(e) => setUpSubmitReview(e.target.value === 'submit')}
                    >
                      <option value="submit">提交管理员审核上架云端（审核前自己先用）</option>
                      <option value="private">仅个人私有使用（暂不提交上架）</option>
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
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>可选：上传文件 (.md / .zip)</label>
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
                      <option value="shared">公共共享凭证（加密存在网关，其他人免配直用）</option>
                      <option value="per_user">个人身份模板（启用者各自填写自己的 Token）</option>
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
                      <label style={{ fontSize: 12.5, fontWeight: 600 }}>绑定配套 Skill（推荐）</label>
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
                    <label style={{ fontSize: 12.5, fontWeight: 600 }}>上传 Windows CLI 程序 (.exe / .cmd / .js / .zip)*</label>
                    <input type="file" required onChange={(e) => setUpFile(e.target.files?.[0] || null)} />
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button type="button" className="hanton-btn hanton-btn--glass" onClick={() => setShowUpload(false)}>
                  取消
                </button>
                <button type="submit" className="hanton-btn hanton-btn--primary" disabled={submitting}>
                  {submitting ? '上传校验中...' : '确认发布'}
                </button>
              </div>
            </form>
          </LiquidGlassSurface>
        </div>
      )}

      {/* Detail & Admin Review Modal */}
      {detailAssetId && detailData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(26, 17, 19, 0.34)',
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
                <h3 style={{ margin: 0, fontSize: 20, color: '#82151F' }}>{detailData.asset.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                  <span className="hanton-code">{detailData.asset.slug}</span> · v{detailData.asset.latestVersion} · 作者：{detailData.asset.ownerName} · SHA-256:{' '}
                  <span className="hanton-code">{detailData.asset.latestSha256.slice(0, 14)}...</span>
                </div>
              </div>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setDetailAssetId(null)}>
                <X size={16} />
              </button>
            </div>

            <p style={{ fontSize: 14, color: 'var(--ink-secondary)', marginTop: 14 }}>{detailData.asset.description}</p>

            {/* Remote MCP Credential Configurator */}
            {detailData.asset.type === 'mcp_remote' && (
              <div style={{ marginTop: 14, padding: 14, borderRadius: 16, background: 'rgba(130,21,31,0.05)', border: '1px solid rgba(130,21,31,0.12)' }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={15} color="#82151F" /> 云端 MCP 网关凭证配置（加密保存，员工本机零明文）
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginBottom: 10 }}>
                  网关接入地址：<span className="hanton-code">{window.location.origin}/mcp/{detailData.asset.slug}</span>
                  {' · '}公共凭证：{detailData.hasSharedCredential ? '已配置' : '未配置'}
                  {' · '}我的个人凭证：{detailData.asset.hasPersonalCredential ? '已配置' : '未配置'}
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

            {/* Preview Content / Manifest */}
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 6 }}>
                {detailData.contentPreview ? '文件内容预览' : 'Manifest 配置预览'}
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: 14,
                  borderRadius: 14,
                  background: 'rgba(26, 17, 19, 0.06)',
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

            {/* Admin Governance Controls */}
            {user.role === 'admin' && (
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(130,21,31,0.12)', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    className="hanton-btn hanton-btn--primary"
                    onClick={() => void handleReview(detailData.asset.id, { trustLevel: 'verified' })}
                  >
                    <ShieldCheck size={14} /> 审核通过 (Verified)
                  </button>
                  <button
                    className="hanton-btn hanton-btn--glass"
                    onClick={() => void handleReview(detailData.asset.id, { visibility: 'team', trustLevel: 'verified' })}
                  >
                    设为团队共享
                  </button>
                  <button
                    className="hanton-btn hanton-btn--glass"
                    onClick={() => void handleReview(detailData.asset.id, { visibility: 'official', trustLevel: 'verified' })}
                  >
                    晋升官方必装
                  </button>
                  <button
                    className="hanton-btn hanton-btn--glass"
                    onClick={() => void handleReview(detailData.asset.id, { visibility: 'private' })}
                  >
                    退回私有
                  </button>
                </div>
                <button className="hanton-btn hanton-btn--danger" onClick={() => void handleDelete(detailData.asset)}>
                  <Trash2 size={14} /> 删除
                </button>
              </div>
            )}
          </LiquidGlassSurface>
        </div>
      )}
    </div>
  );
};
