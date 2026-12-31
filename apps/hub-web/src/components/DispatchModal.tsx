import React, { useEffect, useState } from 'react';
import { Check, Radio, Send, Users, X } from 'lucide-react';
import type { AssetDispatchMode, AssetSummary, UserProfile } from '@hanton/shared-types';
import { api } from '../api';
import { LiquidGlassSurface } from './LiquidGlass';

export const DispatchModal: React.FC<{
  asset: AssetSummary;
  initialMode?: AssetDispatchMode;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (mode: AssetDispatchMode, userIds: string[]) => Promise<void>;
}> = ({ asset, initialMode, confirmLabel, onClose, onConfirm }) => {
  const [mode, setMode] = useState<AssetDispatchMode>(initialMode || (asset.dispatchMode === 'none' ? 'all' : asset.dispatchMode));
  const [selectedIds, setSelectedIds] = useState<string[]>(asset.dispatchUserIds || []);
  const [users, setUsers] = useState<Array<{ user: UserProfile; activeSessions: number }>>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void api
      .adminUsers()
      .then((res) => {
        if (alive) setUsers(res.users.filter((u) => u.user.status === 'active'));
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingUsers(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const filteredUsers = users.filter(({ user: u }) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.dept.toLowerCase().includes(q)
    );
  });

  const toggleUser = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'selected' && selectedIds.length === 0) return;
    setSaving(true);
    try {
      await onConfirm(mode, mode === 'selected' ? selectedIds : []);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 130,
        background: 'rgba(15, 29, 51, 0.38)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <LiquidGlassSurface role="modal" padding="26px" style={{ width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18.5, color: '#2B7CE9', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Send size={17} /> 选择下发范围 · {asset.name}
            </h3>
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginTop: 4 }}>
              确认后将立即向目标员工客户端推送实时下发信号，客户端自动拉取并安装生效
            </div>
          </div>
          <button type="button" className="hanton-btn hanton-btn--glass" style={{ padding: 8 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {[
              { id: 'all' as AssetDispatchMode, title: '全员下发', desc: '所有员工自动安装' },
              { id: 'selected' as AssetDispatchMode, title: '指定人员下发', desc: '勾选指定员工账号' },
              { id: 'none' as AssetDispatchMode, title: '暂不下发 / 撤回', desc: '仅保留在云端仓库' },
            ].map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setMode(opt.id)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 13px',
                    borderRadius: 16,
                    cursor: 'pointer',
                    border: active ? '1.5px solid #2B7CE9' : '1px solid rgba(43,124,233,0.16)',
                    background: active ? 'rgba(43,124,233,0.10)' : 'rgba(255,255,255,0.68)',
                    transition: 'all 0.16s ease',
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: active ? '#2B7CE9' : '#0f1d33' }}>
                    {opt.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }}>{opt.desc}</div>
                </button>
              );
            })}
          </div>

          {mode === 'selected' && (
            <div style={{ padding: 14, borderRadius: 16, background: 'rgba(255,255,255,0.66)', border: '1px solid rgba(43,124,233,0.12)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="hanton-input"
                  style={{ flex: 1, minWidth: 160, padding: '7px 12px', fontSize: 12.5 }}
                  placeholder="搜索员工姓名、账号或部门..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button
                  type="button"
                  className="hanton-btn hanton-btn--glass"
                  style={{ padding: '6px 10px', fontSize: 12 }}
                  onClick={() => setSelectedIds(users.map((u) => u.user.id))}
                >
                  全选 ({users.length})
                </button>
                <button
                  type="button"
                  className="hanton-btn hanton-btn--glass"
                  style={{ padding: '6px 10px', fontSize: 12 }}
                  onClick={() => setSelectedIds([])}
                >
                  清空
                </button>
              </div>

              {loadingUsers ? (
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', padding: '12px 0' }}>正在加载员工列表...</div>
              ) : filteredUsers.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--ink-muted)', padding: '12px 0' }}>暂无匹配的员工账号</div>
              ) : (
                <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {filteredUsers.map(({ user: u, activeSessions }) => {
                    const checked = selectedIds.includes(u.id);
                    return (
                      <button
                        type="button"
                        key={u.id}
                        onClick={() => toggleUser(u.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 12,
                          cursor: 'pointer',
                          border: checked ? '1px solid #2B7CE9' : '1px solid rgba(43,124,233,0.1)',
                          background: checked ? 'rgba(43,124,233,0.08)' : 'rgba(255,255,255,0.85)',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 6,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: checked ? '#2B7CE9' : 'rgba(15,29,51,0.08)',
                              color: '#fff',
                              flexShrink: 0,
                            }}
                          >
                            {checked && <Check size={12} />}
                          </span>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1d33' }}>
                              {u.displayName}{' '}
                              <span style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--ink-muted)' }}>({u.username})</span>
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>{u.dept}</div>
                          </div>
                        </div>
                        <span
                          className={`hanton-badge ${activeSessions > 0 ? 'hanton-badge--verified' : 'hanton-badge--private'}`}
                          style={{ fontSize: 11 }}
                        >
                          {activeSessions > 0 ? `${activeSessions} 台在线` : '离线（上线后自动拉取）'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div style={{ fontSize: 12, color: selectedIds.length > 0 ? '#2B7CE9' : '#b45309', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Users size={13} />
                {selectedIds.length > 0 ? `已选择 ${selectedIds.length} 名员工` : '请至少勾选 1 名员工'}
              </div>
            </div>
          )}

          <div
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(43,124,233,0.06)',
              fontSize: 12,
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Radio size={14} color="#2B7CE9" />
            <span>
              {mode === 'all'
                ? '在线员工电脑将在 1~2 秒内收到下发信号，自动拉取安装并立即可用；离线电脑上线后自动同步。'
                : mode === 'selected'
                  ? '所选员工电脑将在 1~2 秒内收到下发信号自动安装；未勾选的员工不会安装此能力。'
                  : '停止下发后，已安装该能力的客户端将在收到同步信号后自动卸载移除。'}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="hanton-btn hanton-btn--glass" onClick={onClose}>
              取消
            </button>
            <button
              type="submit"
              className="hanton-btn hanton-btn--primary"
              disabled={saving || (mode === 'selected' && selectedIds.length === 0)}
            >
              <Send size={14} /> {saving ? '下发推送中...' : confirmLabel || '确认下发并推送客户端信号'}
            </button>
          </div>
        </form>
      </LiquidGlassSurface>
    </div>
  );
};
