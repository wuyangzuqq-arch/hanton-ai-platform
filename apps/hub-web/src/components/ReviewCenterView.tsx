import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileCode2,
  Plug,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { AssetDispatchMode, AssetSummary, AssetType } from '@hanton/shared-types';
import { api } from '../api';
import { LiquidGlassSurface } from './LiquidGlass';
import { DispatchModal } from './DispatchModal';

const TYPE_LABEL: Record<AssetType, { label: string; icon: React.ReactNode }> = {
  skill: { label: 'Skill', icon: <Sparkles size={13} /> },
  mcp_remote: { label: '云端 MCP', icon: <Plug size={13} /> },
  mcp_local: { label: '本地 MCP', icon: <FileCode2 size={13} /> },
  cli: { label: 'CLI 工具', icon: <Terminal size={13} /> },
};

export const ReviewCenterView: React.FC<{
  onNotify: (msg: string, isError?: boolean) => void;
  onPendingCountChange?: (count: number) => void;
}> = ({ onNotify, onPendingCountChange }) => {
  const [assets, setAssets] = useState<AssetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [previewData, setPreviewData] = useState<{ asset: AssetSummary; contentPreview: string | null } | null>(null);
  const [dispatchApproveTarget, setDispatchApproveTarget] = useState<AssetSummary | null>(null);

  const loadAssets = async () => {
    setLoading(true);
    try {
      const res = await api.listAssets();
      setAssets(res.assets);
      const pendingCount = res.assets.filter(
        (a) => a.reviewStatus === 'pending' || (a.visibility === 'private' && a.trustLevel === 'unverified' && a.reviewStatus !== 'rejected'),
      ).length;
      onPendingCountChange?.(pendingCount);
    } catch (e) {
      onNotify((e as Error).message, true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAssets();
  }, []);

  const isPending = (a: AssetSummary) =>
    a.reviewStatus === 'pending' || (a.visibility === 'private' && a.trustLevel === 'unverified' && a.reviewStatus !== 'rejected');

  const pendingItems = assets.filter(isPending);
  const approvedItems = assets.filter((a) => a.reviewStatus === 'approved' || a.trustLevel === 'verified');
  const rejectedItems = assets.filter((a) => a.reviewStatus === 'rejected');

  const visible =
    filter === 'pending'
      ? pendingItems
      : filter === 'approved'
        ? approvedItems
        : filter === 'rejected'
          ? rejectedItems
          : assets;

  const openPreview = async (id: string) => {
    try {
      const d = await api.getAssetDetail(id);
      setPreviewData({ asset: d.asset, contentPreview: d.contentPreview });
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const approveWithDispatch = async (asset: AssetSummary, mode: AssetDispatchMode, userIds: string[]) => {
    try {
      const res = await api.reviewAsset(asset.id, {
        visibility: mode === 'all' ? 'official' : 'team',
        trustLevel: 'verified',
        reviewStatus: 'approved',
        reviewNote: '',
        dispatchMode: mode,
        dispatchUserIds: userIds,
      });
      const pushed = res.notifiedClients ? `，已实时推送给 ${res.notifiedClients} 台在线客户端` : '';
      onNotify(
        mode === 'all'
          ? `已审核通过「${asset.name}」并全员下发${pushed}`
          : mode === 'selected'
            ? `已审核通过「${asset.name}」并下发给 ${userIds.length} 名员工${pushed}`
            : `已审核通过「${asset.name}」入库（暂未下发）`,
      );
      setDispatchApproveTarget(null);
      setPreviewData(null);
      await loadAssets();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handleReject = async (asset: AssetSummary) => {
    const note = window.prompt(`请输入驳回「${asset.name}」的原因（将展示给提交员工）：`, asset.reviewNote || '');
    if (note === null) return;
    try {
      await api.reviewAsset(asset.id, {
        visibility: 'private',
        trustLevel: 'unverified',
        reviewStatus: 'rejected',
        reviewNote: note.trim(),
        dispatchMode: 'none',
        dispatchUserIds: [],
      });
      onNotify(`已驳回「${asset.name}」`);
      setPreviewData(null);
      await loadAssets();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  const handleDelete = async (asset: AssetSummary) => {
    if (!window.confirm(`确定永久删除「${asset.name}」吗？`)) return;
    try {
      await api.deleteAsset(asset.id);
      onNotify(`已删除「${asset.name}」`);
      setPreviewData(null);
      await loadAssets();
    } catch (e) {
      onNotify((e as Error).message, true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Summary KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
        <LiquidGlassSurface role="card" padding="16px 20px">
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 600 }}>待审核申请</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: pendingItems.length > 0 ? '#b45309' : '#2B7CE9', marginTop: 4 }}>
            {pendingItems.length}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>员工提交的新 Skill / MCP</div>
        </LiquidGlassSurface>
        <LiquidGlassSurface role="card" padding="16px 20px">
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 600 }}>已通过入库</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#047857', marginTop: 4 }}>{approvedItems.length}</div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>可在 Skill 中心 / MCP 中心随时下发</div>
        </LiquidGlassSurface>
        <LiquidGlassSurface role="card" padding="16px 20px">
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', fontWeight: 600 }}>已驳回记录</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#556c88', marginTop: 4 }}>{rejectedItems.length}</div>
          <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 3 }}>可通知员工修改后重新提交</div>
        </LiquidGlassSurface>
      </div>

      {/* Filter Bar */}
      <LiquidGlassSurface role="card" padding="14px 20px">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { id: 'pending' as const, label: `待审核 (${pendingItems.length})` },
              { id: 'approved' as const, label: `已通过 (${approvedItems.length})` },
              { id: 'rejected' as const, label: `已驳回 (${rejectedItems.length})` },
              { id: 'all' as const, label: `全部记录 (${assets.length})` },
            ].map((t) => (
              <button
                key={t.id}
                className={`hanton-btn ${filter === t.id ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                onClick={() => setFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button className="hanton-btn hanton-btn--glass" onClick={() => void loadAssets()}>
            <RefreshCw size={14} /> 刷新队列
          </button>
        </div>
      </LiquidGlassSurface>

      {/* Queue Cards */}
      {loading ? (
        <LiquidGlassSurface role="card" padding="44px">
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>正在加载审核台数据...</div>
        </LiquidGlassSurface>
      ) : visible.length === 0 ? (
        <LiquidGlassSurface role="card" padding="48px">
          <div style={{ textAlign: 'center', color: 'var(--ink-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <ClipboardCheck size={28} color="#2B7CE9" />
            <div style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
              {filter === 'pending' ? '当前没有待审核的 Skill / MCP 上传' : '该分类下暂无记录'}
            </div>
            <div style={{ fontSize: 12.5 }}>员工在桌面端「插件中心」或网页端上传能力后，将第一时间出现在此审核台。</div>
          </div>
        </LiquidGlassSurface>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visible.map((a) => {
            const tm = TYPE_LABEL[a.type];
            const pending = isPending(a);
            return (
              <LiquidGlassSurface key={a.id} role="card" padding="18px 22px">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
                  <div style={{ flex: 1, minWidth: 260 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                      <span className="hanton-badge hanton-badge--official" style={{ background: 'rgba(15,29,51,0.07)', color: '#0f1d33', border: 'none' }}>
                        {tm.icon} {tm.label}
                      </span>
                      <strong style={{ fontSize: 16, color: 'var(--ink-primary)' }}>{a.name}</strong>
                      <span className="hanton-code">{a.slug}</span>
                      <span className="hanton-code">v{a.latestVersion}</span>
                      {pending ? (
                        <span className="hanton-badge hanton-badge--warn">
                          <ShieldAlert size={11} /> 待审核
                        </span>
                      ) : a.reviewStatus === 'rejected' ? (
                        <span className="hanton-badge hanton-badge--warn" style={{ background: 'rgba(185,28,28,0.12)', color: '#991b1b' }}>
                          已驳回{a.reviewNote ? `：${a.reviewNote}` : ''}
                        </span>
                      ) : (
                        <span className="hanton-badge hanton-badge--verified">
                          <CheckCircle2 size={11} /> 已通过
                        </span>
                      )}
                      {a.dispatchMode === 'all' && <span className="hanton-badge hanton-badge--official">已全员下发</span>}
                      {a.dispatchMode === 'selected' && (
                        <span className="hanton-badge hanton-badge--team">已下发给 {a.dispatchUserIds.length} 人</span>
                      )}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 6 }}>
                      提交员工：<strong>{a.ownerName}</strong> · {a.description || '暂无说明'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                    <button className="hanton-btn hanton-btn--glass" style={{ padding: '7px 12px', fontSize: 12.5 }} onClick={() => void openPreview(a.id)}>
                      <Eye size={14} /> 审查源码
                    </button>
                    <button
                      className="hanton-btn hanton-btn--primary"
                      style={{ padding: '7px 13px', fontSize: 12.5 }}
                      onClick={() => void approveWithDispatch(a, 'all', [])}
                    >
                      <CheckCircle2 size={14} /> 通过并全员下发
                    </button>
                    <button
                      className="hanton-btn hanton-btn--glass"
                      style={{ padding: '7px 12px', fontSize: 12.5, borderColor: 'rgba(43,124,233,0.32)', color: '#2B7CE9' }}
                      onClick={() => setDispatchApproveTarget(a)}
                    >
                      <Send size={13} /> 通过并选择下发
                    </button>
                    {pending && (
                      <button
                        className="hanton-btn hanton-btn--danger"
                        style={{ padding: '7px 11px', fontSize: 12.5 }}
                        onClick={() => void handleReject(a)}
                      >
                        驳回
                      </button>
                    )}
                    <button
                      className="hanton-btn hanton-btn--glass"
                      style={{ padding: '7px 10px', fontSize: 12.5 }}
                      title="永久删除"
                      onClick={() => void handleDelete(a)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </LiquidGlassSurface>
            );
          })}
        </div>
      )}

      {/* Source / Manifest Review Modal */}
      {previewData && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            background: 'rgba(15, 29, 51, 0.36)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <LiquidGlassSurface role="modal" padding="26px" style={{ width: '100%', maxWidth: 720, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, color: '#2B7CE9' }}>源码与安全审查 · {previewData.asset.name}</h3>
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
                  <span className="hanton-code">{previewData.asset.slug}</span> · v{previewData.asset.latestVersion} · 上传者：{previewData.asset.ownerName}
                </div>
              </div>
              <button className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={() => setPreviewData(null)}>
                <X size={16} />
              </button>
            </div>

            <pre
              style={{
                marginTop: 14,
                padding: 14,
                borderRadius: 14,
                background: 'rgba(15,29,51,0.06)',
                fontSize: 12.5,
                lineHeight: 1.55,
                maxHeight: 360,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
              }}
            >
              {previewData.contentPreview || JSON.stringify(previewData.asset.latestManifest, null, 2)}
            </pre>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="hanton-btn hanton-btn--primary" onClick={() => void approveWithDispatch(previewData.asset, 'all', [])}>
                  <CheckCircle2 size={14} /> 通过并全员下发
                </button>
                <button
                  className="hanton-btn hanton-btn--glass"
                  onClick={() => {
                    const target = previewData.asset;
                    setPreviewData(null);
                    setDispatchApproveTarget(target);
                  }}
                >
                  <Send size={14} /> 通过并选择下发对象
                </button>
                <button className="hanton-btn hanton-btn--glass" onClick={() => void approveWithDispatch(previewData.asset, 'none', [])}>
                  仅通过入库（暂不下发）
                </button>
              </div>
              <button className="hanton-btn hanton-btn--danger" onClick={() => void handleReject(previewData.asset)}>
                驳回申请
              </button>
            </div>
          </LiquidGlassSurface>
        </div>
      )}

      {/* Approve + Choose Dispatch Modal */}
      {dispatchApproveTarget && (
        <DispatchModal
          asset={dispatchApproveTarget}
          initialMode="selected"
          confirmLabel="审核通过并立即下发信号"
          onClose={() => setDispatchApproveTarget(null)}
          onConfirm={(mode, userIds) => approveWithDispatch(dispatchApproveTarget, mode, userIds)}
        />
      )}
    </div>
  );
};
