import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { LoginRequest, LoginResponse } from '@hanton/shared-types';
import type { HubConfig } from '../config.js';
import type { DbPool } from '../db.js';
import {
  generateRefreshToken,
  hashPassword,
  LoginRateLimiter,
  randomId,
  sha256Hex,
  signAccessToken,
  verifyPassword,
} from '../security.js';
import { writeAudit } from '../db.js';
import { getAuth, mapUserRow, requireAuth, type DbUserRow } from '../auth-middleware.js';

export function registerAuthRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  const rateLimiter = new LoginRateLimiter();

  app.post<{ Body: LoginRequest }>('/api/v1/auth/login', async (req, reply) => {
    const { username, password, deviceId, deviceName, platform } = req.body || {};
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    const clientIp = req.ip || 'unknown';
    const limiterKey = `${clientIp}:${cleanUser.toLowerCase()}`;

    if (rateLimiter.isBlocked(limiterKey)) {
      await writeAudit(pool, {
        username: cleanUser,
        eventType: 'auth_login',
        status: 'blocked',
        meta: { ip: clientIp, reason: 'rate_limited' },
      });
      return reply.code(429).send({ error: 'RATE_LIMITED', message: '密码尝试次数过多，请 5 分钟后再试' });
    }

    if (!cleanUser || !cleanPass) {
      return reply.code(400).send({ error: 'INVALID_INPUT', message: '请输入账号和密码' });
    }

    const userRes = await pool.query<DbUserRow>('SELECT * FROM users WHERE username = $1', [cleanUser]);
    const userRow = userRes.rows[0];
    if (!userRow || !verifyPassword(cleanPass, userRow.password_hash)) {
      rateLimiter.recordFailure(limiterKey);
      await writeAudit(pool, {
        username: cleanUser,
        eventType: 'auth_login',
        status: 'error',
        meta: { ip: clientIp, reason: 'invalid_credentials' },
      });
      return reply.code(401).send({ error: 'INVALID_CREDENTIALS', message: '账号或密码错误' });
    }

    if (userRow.status !== 'active') {
      await writeAudit(pool, {
        userId: userRow.id,
        username: userRow.username,
        eventType: 'auth_login',
        status: 'blocked',
        meta: { ip: clientIp, reason: 'account_disabled' },
      });
      return reply.code(403).send({ error: 'ACCOUNT_DISABLED', message: '该账号已被管理员禁用' });
    }

    rateLimiter.clear(limiterKey);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
    const sessionId = randomId('ses');
    const refreshToken = generateRefreshToken();
    const cleanDeviceId = String(deviceId || randomId('dev')).slice(0, 64);
    const cleanDeviceName = String(deviceName || 'Windows PC').slice(0, 120);
    const cleanPlatform = String(platform || 'win32-x64').slice(0, 40);

    await pool.query(
      'UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND device_id = $2 AND revoked_at IS NULL',
      [userRow.id, cleanDeviceId],
    );

    await pool.query(
      `INSERT INTO user_sessions (id, user_id, device_id, device_name, platform, refresh_token_hash, last_ip, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [sessionId, userRow.id, cleanDeviceId, cleanDeviceName, cleanPlatform, sha256Hex(refreshToken), clientIp, expiresAt],
    );

    const accessToken = signAccessToken(
      { sub: userRow.id, sid: sessionId, role: userRow.role, username: userRow.username },
      config.jwtSecret,
      config.accessTokenTtlSeconds,
    );

    await writeAudit(pool, {
      userId: userRow.id,
      username: userRow.username,
      eventType: 'auth_login',
      status: 'ok',
      meta: { ip: clientIp, deviceName: cleanDeviceName, platform: cleanPlatform },
    });

    const res: LoginResponse = {
      accessToken,
      refreshToken,
      expiresInSeconds: config.accessTokenTtlSeconds,
      sessionId,
      user: mapUserRow(userRow),
    };
    return reply.send(res);
  });

  app.post<{ Body: { refreshToken: string } }>('/api/v1/auth/refresh', async (req, reply) => {
    const token = String(req.body?.refreshToken || '').trim();
    if (!token) {
      return reply.code(400).send({ error: 'INVALID_INPUT', message: '缺少 refreshToken' });
    }

    const sessRes = await pool.query<{ id: string; user_id: string; revoked_at: Date | null; expires_at: Date }>(
      'SELECT id, user_id, revoked_at, expires_at FROM user_sessions WHERE refresh_token_hash = $1',
      [sha256Hex(token)],
    );
    const session = sessRes.rows[0];
    if (!session || session.revoked_at !== null || new Date(session.expires_at).getTime() <= Date.now()) {
      return reply.code(401).send({ error: 'SESSION_EXPIRED', message: '登录会话已失效，请重新登录' });
    }

    const userRes = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [session.user_id]);
    const userRow = userRes.rows[0];
    if (!userRow || userRow.status !== 'active') {
      return reply.code(401).send({ error: 'ACCOUNT_DISABLED', message: '该账号已被停用' });
    }

    const newRefreshToken = generateRefreshToken();
    const newExpires = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
    await pool.query(
      'UPDATE user_sessions SET refresh_token_hash = $1, last_ip = $2, last_active_at = NOW(), expires_at = $3 WHERE id = $4',
      [sha256Hex(newRefreshToken), req.ip || '', newExpires, session.id],
    );

    const accessToken = signAccessToken(
      { sub: userRow.id, sid: session.id, role: userRow.role, username: userRow.username },
      config.jwtSecret,
      config.accessTokenTtlSeconds,
    );

    return reply.send({
      accessToken,
      refreshToken: newRefreshToken,
      expiresInSeconds: config.accessTokenTtlSeconds,
      sessionId: session.id,
      user: mapUserRow(userRow),
    });
  });

  app.post('/api/v1/auth/logout', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1', [auth.sessionId]);
    await writeAudit(pool, { userId: auth.user.id, username: auth.user.username, eventType: 'auth_logout', status: 'ok' });
    return reply.send({ ok: true });
  });

  app.get('/api/v1/auth/me', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    return reply.send({ user: auth.user, sessionId: auth.sessionId });
  });

  app.post<{ Body: { currentPassword: string; newPassword: string } }>(
    '/api/v1/auth/change-password',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 8) {
        return reply.code(400).send({ error: 'WEAK_PASSWORD', message: '新密码长度不能少于 8 位' });
      }
      const userRes = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [auth.user.id]);
      const userRow = userRes.rows[0];
      if (!userRow || !verifyPassword(currentPassword, userRow.password_hash)) {
        return reply.code(400).send({ error: 'WRONG_PASSWORD', message: '原密码不正确' });
      }
      await pool.query('UPDATE users SET password_hash = $1, must_change_pwd = FALSE, updated_at = NOW() WHERE id = $2', [
        hashPassword(newPassword),
        auth.user.id,
      ]);
      return reply.send({ ok: true });
    },
  );

  app.post('/api/v1/auth/web-ticket', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const rawTicket = `hwt_${crypto.randomBytes(24).toString('hex')}`;
    const expiresAt = Date.now() + 30_000;
    await pool.query('DELETE FROM web_tickets WHERE expires_at < $1', [Date.now()]);
    await pool.query('INSERT INTO web_tickets (ticket_hash, user_id, session_id, expires_at) VALUES ($1, $2, $3, $4)', [
      sha256Hex(rawTicket),
      auth.user.id,
      auth.sessionId,
      expiresAt,
    ]);
    return reply.send({ ticket: rawTicket, expiresInSeconds: 30 });
  });

  app.post<{ Body: { ticket: string } }>('/api/v1/auth/exchange-ticket', async (req, reply) => {
    const ticket = String(req.body?.ticket || '').trim();
    if (!ticket) return reply.code(400).send({ error: 'INVALID_TICKET', message: '缺少免登票据' });
    const ticketHash = sha256Hex(ticket);
    const res = await pool.query<{ ticket_hash: string; user_id: string; session_id: string; expires_at: string }>(
      'DELETE FROM web_tickets WHERE ticket_hash = $1 RETURNING *',
      [ticketHash],
    );
    const row = res.rows[0];
    if (!row || Number(row.expires_at) < Date.now()) {
      return reply.code(401).send({ error: 'TICKET_EXPIRED', message: '免登票据已过期，请重新登录' });
    }

    const sessRes = await pool.query<{ id: string; revoked_at: Date | null }>(
      'SELECT id, revoked_at FROM user_sessions WHERE id = $1 AND user_id = $2',
      [row.session_id, row.user_id],
    );
    const userRes = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [row.user_id]);
    const session = sessRes.rows[0];
    const userRow = userRes.rows[0];
    if (!session || session.revoked_at !== null || !userRow || userRow.status !== 'active') {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: '会话已失效' });
    }

    const accessToken = signAccessToken(
      { sub: userRow.id, sid: session.id, role: userRow.role, username: userRow.username },
      config.jwtSecret,
      config.accessTokenTtlSeconds,
    );
    return reply.send({
      accessToken,
      expiresInSeconds: config.accessTokenTtlSeconds,
      sessionId: session.id,
      user: mapUserRow(userRow),
    });
  });
}
