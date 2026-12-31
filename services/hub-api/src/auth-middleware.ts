import type { FastifyRequest, FastifyReply } from 'fastify';
import type { UserProfile, UserRole } from '@hanton/shared-types';
import type { HubConfig } from './config.js';
import type { DbPool } from './db.js';
import { verifyAccessToken } from './security.js';

export interface AuthContext {
  user: UserProfile;
  sessionId: string;
}

export interface DbUserRow {
  id: string;
  username: string;
  password_hash: string;
  display_name: string;
  dept: string;
  role: UserRole;
  status: 'active' | 'disabled';
  release_channel: 'canary' | 'stable';
  must_change_pwd: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

export function iso(val: Date | string | null | undefined): string {
  if (!val) return '';
  return val instanceof Date ? val.toISOString() : String(val);
}

export function mapUserRow(row: DbUserRow): UserProfile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    dept: row.dept,
    role: row.role,
    status: row.status,
    releaseChannel: row.release_channel,
    mustChangePassword: Boolean(row.must_change_pwd),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export function extractBearerToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (header && header.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  const query = req.query as Record<string, string | undefined> | undefined;
  if (query?.token && query.token.trim()) {
    return query.token.trim();
  }
  return null;
}

export async function authenticateRequest(
  req: FastifyRequest,
  pool: DbPool,
  config: HubConfig,
): Promise<AuthContext | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  const payload = verifyAccessToken(token, config.jwtSecret);
  if (!payload) return null;

  // Live check against PostgreSQL: instant kill-switch on disable or revoke
  const sessRes = await pool.query<{ id: string; revoked_at: Date | null; expires_at: Date }>(
    'SELECT id, revoked_at, expires_at FROM user_sessions WHERE id = $1 AND user_id = $2',
    [payload.sid, payload.sub],
  );
  const session = sessRes.rows[0];
  if (!session || session.revoked_at !== null || new Date(session.expires_at).getTime() <= Date.now()) {
    return null;
  }

  const userRes = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [payload.sub]);
  const userRow = userRes.rows[0];
  if (!userRow || userRow.status !== 'active') return null;

  return {
    user: mapUserRow(userRow),
    sessionId: session.id,
  };
}

export function requireAuth(pool: DbPool, config: HubConfig) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const auth = await authenticateRequest(req, pool, config);
    if (!auth) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: '登录已失效或账号已停用，请重新登录' });
    }
    (req as FastifyRequest & { auth: AuthContext }).auth = auth;
  };
}

export function requireAdmin(pool: DbPool, config: HubConfig) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const auth = await authenticateRequest(req, pool, config);
    if (!auth) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: '登录已失效，请重新登录' });
    }
    if (auth.user.role !== 'admin') {
      return reply.code(403).send({ error: 'FORBIDDEN', message: '仅管理员可执行此操作' });
    }
    (req as FastifyRequest & { auth: AuthContext }).auth = auth;
  };
}

export function getAuth(req: FastifyRequest): AuthContext {
  return (req as FastifyRequest & { auth: AuthContext }).auth;
}
