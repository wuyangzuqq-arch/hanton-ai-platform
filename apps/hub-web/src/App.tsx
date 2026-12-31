import React, { useEffect, useState } from 'react';
import { ClipboardCheck, KeyRound, LogOut, Plug, Shield, Sparkles, UserCheck } from 'lucide-react';
import type { UserProfile } from '@hanton/shared-types';
import { api, clearTokens, getStoredToken, saveTokens } from './api';
import { HantonBrandLockup, LeehantonLogoMark } from './components/BrandLogo';
import { LiquidGlassBackdrop, LiquidGlassFilterPool, LiquidGlassSurface } from './components/LiquidGlass';
import { MarketplaceView } from './components/MarketplaceView';
import { ReviewCenterView } from './components/ReviewCenterView';
import { AdminConsoleView } from './components/AdminConsoleView';

type TopPage = 'skills' | 'mcps' | 'review' | 'admin';

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [activePage, setActivePage] = useState<TopPage>('skills');
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [toast, setToast] = useState<{ msg: string; isError?: boolean } | null>(null);

  // Login form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Change password modal
  const [showChangePwd, setShowChangePwd] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  const notify = (msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 4200);
  };

  const refreshPendingBadge = async (u: UserProfile | null) => {
    if (!u || u.role !== 'admin') return;
    try {
      const ov = await api.adminOverview();
      setPendingReviewCount(ov.assetsPendingReview || 0);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const boot = async () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const ticket = sp.get('ticket');
        if (ticket) {
          const res = await api.exchangeTicket(ticket);
          saveTokens(res.accessToken);
          setUser(res.user);
          void refreshPendingBadge(res.user);
          if (res.user.mustChangePassword) setShowChangePwd(true);
          window.history.replaceState({}, '', window.location.pathname);
          return;
        }

        if (getStoredToken()) {
          const res = await api.me();
          setUser(res.user);
          void refreshPendingBadge(res.user);
          if (res.user.mustChangePassword) setShowChangePwd(true);
        }
      } catch {
        clearTokens();
      } finally {
        setBooting(false);
      }
    };
    void boot();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    try {
      const res = await api.login(username, password);
      saveTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      void refreshPendingBadge(res.user);
      setPassword('');
      if (res.user.mustChangePassword) setShowChangePwd(true);
      notify(`欢迎回来，${res.user.displayName}`);
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    clearTokens();
    setUser(null);
    setPendingReviewCount(0);
    setActivePage('skills');
  };

  const handleChangePwd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.changePassword(oldPwd, newPwd);
      setShowChangePwd(false);
      setOldPwd('');
      setNewPwd('');
      setUser((u) => (u ? { ...u, mustChangePassword: false } : null));
      notify('密码修改成功');
    } catch (err) {
      notify((err as Error).message, true);
    }
  };

  return (
    <>
      <LiquidGlassFilterPool />
      <LiquidGlassBackdrop />

      {toast && (
        <div style={{ position: 'fixed', top: 20, right: 24, zIndex: 200 }}>
          <LiquidGlassSurface
            role="pill"
            padding="11px 20px"
            style={{
              border: toast.isError ? '1px solid rgba(185,28,28,0.4)' : '1px solid rgba(43,124,233,0.28)',
            }}
          >
            <span style={{ fontSize: 13.5, fontWeight: 600, color: toast.isError ? '#991b1b' : '#2B7CE9' }}>
              {toast.msg}
            </span>
          </LiquidGlassSurface>
        </div>
      )}

      {booting ? (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <LiquidGlassSurface role="pill" padding="16px 28px">
            <span style={{ fontWeight: 600, color: '#2B7CE9' }}>正在连接汉顿智能AI平台...</span>
          </LiquidGlassSurface>
        </div>
      ) : !user ? (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <LiquidGlassSurface role="modal" padding="36px 34px" style={{ width: '100%', maxWidth: 430 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 26 }}>
              <LeehantonLogoMark size={64} />
              <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.24em', color: '#2B7CE9', marginTop: 10 }}>
                LEEHANTON
              </div>
              <h1 style={{ margin: '6px 0 4px', fontSize: 23, fontWeight: 800, color: '#0f1d33' }}>汉顿智能AI平台</h1>
              <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>Skill 中心 · MCP 中心 · 审核台 · 防泄露控制中心</div>
            </div>

            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 5 }}>员工账号</label>
                <input
                  className="hanton-input"
                  autoFocus
                  required
                  placeholder="请输入管理员发放的账号"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 5 }}>登录密码</label>
                <input
                  className="hanton-input"
                  type="password"
                  required
                  placeholder="请输入密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <button type="submit" className="hanton-btn hanton-btn--primary" style={{ marginTop: 6, padding: '12px 20px', fontSize: 15 }} disabled={loggingIn}>
                {loggingIn ? '验证身份中...' : '登录汉顿智能AI平台'}
              </button>
            </form>

            <div style={{ marginTop: 22, paddingTop: 14, borderTop: '1px solid rgba(43,124,233,0.1)', fontSize: 11.5, color: 'var(--ink-muted)', textAlign: 'center' }}>
              全链路零本地密钥 · Powered by DeepSeek Harness (MIT)
            </div>
          </LiquidGlassSurface>
        </div>
      ) : (
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '18px 22px 48px' }}>
          {/* Sticky Liquid Glass Floating Navigation Dock */}
          <div style={{ position: 'sticky', top: 14, zIndex: 40, marginBottom: 22 }}>
            <LiquidGlassSurface role="dock" padding="10px 18px">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <HantonBrandLockup compact />

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    className={`hanton-btn ${activePage === 'skills' ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                    onClick={() => setActivePage('skills')}
                  >
                    <Sparkles size={15} /> Skill 中心
                  </button>
                  <button
                    className={`hanton-btn ${activePage === 'mcps' ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                    onClick={() => setActivePage('mcps')}
                  >
                    <Plug size={15} /> MCP 中心
                  </button>
                  {user.role === 'admin' && (
                    <>
                      <button
                        className={`hanton-btn ${activePage === 'review' ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                        onClick={() => setActivePage('review')}
                      >
                        <ClipboardCheck size={15} /> 审核台
                        {pendingReviewCount > 0 && (
                          <span
                            style={{
                              marginLeft: 3,
                              padding: '1px 7px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 800,
                              background: activePage === 'review' ? '#fff' : '#2B7CE9',
                              color: activePage === 'review' ? '#2B7CE9' : '#fff',
                            }}
                          >
                            {pendingReviewCount}
                          </span>
                        )}
                      </button>
                      <button
                        className={`hanton-btn ${activePage === 'admin' ? 'hanton-btn--primary' : 'hanton-btn--glass'}`}
                        onClick={() => setActivePage('admin')}
                      >
                        <Shield size={15} /> 管理后台
                      </button>
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--ink-secondary)' }}>
                    <UserCheck size={15} color="#2B7CE9" />
                    <strong>{user.displayName}</strong>
                    <span className="hanton-badge hanton-badge--official">{user.dept}</span>
                  </div>
                  <button className="hanton-btn hanton-btn--glass" style={{ padding: '7px 12px', fontSize: 12.5 }} onClick={() => setShowChangePwd(true)}>
                    <KeyRound size={13} /> 改密
                  </button>
                  <button className="hanton-btn hanton-btn--glass" style={{ padding: '7px 12px', fontSize: 12.5 }} onClick={() => void handleLogout()}>
                    <LogOut size={13} /> 退出
                  </button>
                </div>
              </div>
            </LiquidGlassSurface>
          </div>

          {activePage === 'skills' ? (
            <MarketplaceView section="skills" user={user} onNotify={notify} onDataChanged={() => void refreshPendingBadge(user)} />
          ) : activePage === 'mcps' ? (
            <MarketplaceView section="mcps" user={user} onNotify={notify} onDataChanged={() => void refreshPendingBadge(user)} />
          ) : activePage === 'review' && user.role === 'admin' ? (
            <ReviewCenterView onNotify={notify} onPendingCountChange={setPendingReviewCount} />
          ) : (
            <AdminConsoleView onNotify={notify} />
          )}

          {showChangePwd && (
            <div style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(15,29,51,0.36)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
              <LiquidGlassSurface role="modal" padding="26px" style={{ width: '100%', maxWidth: 400 }}>
                <h3 style={{ margin: '0 0 6px', color: '#2B7CE9' }}>修改登录密码</h3>
                {user.mustChangePassword && (
                  <p style={{ fontSize: 12.5, color: '#b45309', margin: '0 0 12px' }}>
                    首次登录请先修改管理员分配的初始密码。
                  </p>
                )}
                <form onSubmit={handleChangePwd} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <input className="hanton-input" type="password" required placeholder="原密码" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} />
                  <input className="hanton-input" type="password" required minLength={8} placeholder="新密码（至少 8 位）" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    {!user.mustChangePassword && (
                      <button type="button" className="hanton-btn hanton-btn--glass" onClick={() => setShowChangePwd(false)}>
                        取消
                      </button>
                    )}
                    <button type="submit" className="hanton-btn hanton-btn--primary">
                      保存新密码
                    </button>
                  </div>
                </form>
              </LiquidGlassSurface>
            </div>
          )}
        </div>
      )}
    </>
  );
}
