import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { AllowedModelSpec, ReleaseChannel, UserRole, UserStatus } from '@hanton/shared-types';
import type { HubConfig } from '../config.js';
import type { DbPool } from '../db.js';
import { authenticateRequest, getAuth, iso, mapUserRow, requireAdmin, type DbUserRow } from '../auth-middleware.js';
import { decryptSecret, encryptSecret, hashPassword, maskSecretHint, randomId, sha256Hex } from '../security.js';
import { DEFAULT_MODELS, writeAudit } from '../db.js';
import { publishSyncSignal } from '../signal-hub.js';
import { invalidateRelayModelsCache } from './bootstrap.js';

const VIDEO_MODEL_RE =
  /(?:^|[-_/:.])(sora|veo|kling|runway|gen-?3|gen-?4|luma|pika|vidu|hailuo|seedance|cogvideo|pixverse|wan2|wanx[^/]*video|hunyuan[^/]*video|minimax[^/]*video|jimeng[^/]*video|video)/i;
const IMAGE_MODEL_RE =
  /(?:^|[-_/:.])(flux|dall-?e|gpt-image|imagen|midjourney|mj|sdxl|sd3|stable-diffusion|ideogram|recraft|nano-banana|kolors|cogview|seedream|jimeng|qwen-image|wanx|kontext|grok-2-image|image-gen|flash-image|pro-image|image)/i;

export function classifyModelModality(id: string): 'chat' | 'image' | 'video' {
  if (VIDEO_MODEL_RE.test(id)) return 'video';
  if (IMAGE_MODEL_RE.test(id)) return 'image';
  return 'chat';
}

export async function fetchModelsFromRelay(relayBaseUrl: string, relayKey: string): Promise<AllowedModelSpec[]> {
  const cleanUrl = relayBaseUrl.trim().replace(/\/+$/, '');
  const modelsUrl = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(modelsUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${relayKey}`,
        Accept: 'application/json',
      },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`中转站 /models 返回 HTTP ${res.status}`);
    }
    const body = (await res.json()) as { data?: Array<{ id?: string; name?: string }> };
    const list = Array.isArray(body?.data) ? body.data : [];
    const seen = new Set<string>();
    const models: AllowedModelSpec[] = [];
    for (const item of list) {
      const id = String(item?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      models.push({
        id,
        displayName: String(item?.name || id),
        input: ['text'],
        reasoning: /reasoner|r1|o1|o3|o4|thinking/i.test(id),
        modality: classifyModelModality(id),
      });
    }
    models.sort((a, b) => a.id.localeCompare(b.id));
    return models;
  } finally {
    clearTimeout(timer);
  }
}

export function registerAdminRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  app.get('/api/v1/admin/overview', { preHandler: requireAdmin(pool, config) }, async (_req, reply) => {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [uRes, sRes, aRes, lRes] = await Promise.all([
      pool.query<{ total: string; active: string }>(
        "SELECT COUNT(*)::text AS total, COUNT(*) FILTER (WHERE status = 'active')::text AS active FROM users",
      ),
      pool.query<{ c: string }>(
        'SELECT COUNT(*)::text AS c FROM user_sessions WHERE revoked_at IS NULL AND expires_at > NOW()',
      ),
      pool.query<{ total: string; priv: string; unver: string; pend: string }>(
        `SELECT COUNT(*)::text AS total,
                COUNT(*) FILTER (WHERE visibility = 'private')::text AS priv,
                COUNT(*) FILTER (WHERE trust_level = 'unverified')::text AS unver,
                COUNT(*) FILTER (WHERE review_status = 'pending')::text AS pend
         FROM assets`,
      ),
      pool.query<{ llm: string; mcp: string; spend: string }>(
        `SELECT COUNT(*) FILTER (WHERE event_type = 'llm_call')::text AS llm,
                COUNT(*) FILTER (WHERE event_type = 'mcp_call')::text AS mcp,
                COALESCE(SUM(CASE WHEN event_type = 'llm_call' THEN cost_est_usd ELSE 0 END), 0)::text AS spend
         FROM audit_logs WHERE created_at >= $1`,
        [since24h],
      ),
    ]);

    return reply.send({
      usersTotal: Number(uRes.rows[0]?.total || 0),
      usersActive: Number(uRes.rows[0]?.active || 0),
      sessionsActive: Number(sRes.rows[0]?.c || 0),
      assetsTotal: Number(aRes.rows[0]?.total || 0),
      assetsPrivate: Number(aRes.rows[0]?.priv || 0),
      assetsUnverified: Number(aRes.rows[0]?.unver || 0),
      assetsPendingReview: Number(aRes.rows[0]?.pend || 0),
      llmCalls24h: Number(lRes.rows[0]?.llm || 0),
      mcpCalls24h: Number(lRes.rows[0]?.mcp || 0),
      spend24hUsd: Number(lRes.rows[0]?.spend || 0),
    });
  });

  app.get('/api/v1/admin/users', { preHandler: requireAdmin(pool, config) }, async (_req, reply) => {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const res = await pool.query<
      DbUserRow & {
        relay_base_url: string | null;
        relay_key_encrypted: string | null;
        key_hint: string | null;
        api_protocol: 'openai-completions' | 'openai-responses' | null;
        allowed_models: AllowedModelSpec[] | null;
        allowed_image_models: AllowedModelSpec[] | null;
        allowed_video_models: AllowedModelSpec[] | null;
        daily_quota_usd: number | null;
        monthly_quota_usd: number | null;
        binding_updated_at: Date | null;
        active_sessions: string;
        day_spend: string;
        month_spend: string;
      }
    >(
      `
      SELECT u.*,
        rb.relay_base_url, rb.relay_key_encrypted, rb.key_hint, rb.api_protocol,
        rb.allowed_models, rb.allowed_image_models, rb.allowed_video_models, rb.daily_quota_usd, rb.monthly_quota_usd, rb.updated_at AS binding_updated_at,
        (SELECT COUNT(*)::text FROM user_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > NOW()) AS active_sessions,
        (SELECT COALESCE(SUM(cost_est_usd), 0)::text FROM audit_logs al WHERE al.user_id = u.id AND al.event_type = 'llm_call' AND al.created_at >= $1) AS day_spend,
        (SELECT COALESCE(SUM(cost_est_usd), 0)::text FROM audit_logs al WHERE al.user_id = u.id AND al.event_type = 'llm_call' AND al.created_at >= $2) AS month_spend
      FROM users u
      LEFT JOIN user_relay_bindings rb ON rb.user_id = u.id
      ORDER BY u.created_at ASC
      `,
      [dayStart, monthStart],
    );

    return reply.send({
      users: res.rows.map((u) => ({
        user: mapUserRow(u),
        activeSessions: Number(u.active_sessions || 0),
        relayBinding: {
          userId: u.id,
          relayBaseUrl: u.relay_base_url || config.defaultRelayBaseUrl,
          hasKey: Boolean(u.relay_key_encrypted),
          keyHint: u.key_hint || '',
          apiProtocol: u.api_protocol || 'openai-completions',
          allowedModels: u.allowed_models || [],
          allowedImageModels: u.allowed_image_models || [],
          allowedVideoModels: u.allowed_video_models || [],
          dailyQuotaUsd: u.daily_quota_usd ?? 20,
          monthlyQuotaUsd: u.monthly_quota_usd ?? 200,
          todaySpendEstUsd: Number(u.day_spend || 0),
          monthSpendEstUsd: Number(u.month_spend || 0),
          updatedAt: iso(u.binding_updated_at || u.updated_at),
        },
      })),
    });
  });

  app.post<{
    Body: {
      username: string;
      password: string;
      displayName: string;
      dept?: string;
      role?: UserRole;
      releaseChannel?: ReleaseChannel;
      mustChangePassword?: boolean;
      relayBaseUrl?: string;
      relayKey?: string;
      apiProtocol?: 'openai-completions' | 'openai-responses';
      allowedModels?: AllowedModelSpec[];
      allowedImageModels?: AllowedModelSpec[];
      allowedVideoModels?: AllowedModelSpec[];
      dailyQuotaUsd?: number;
      monthlyQuotaUsd?: number;
    };
  }>('/api/v1/admin/users', { preHandler: requireAdmin(pool, config) }, async (req, reply) => {
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const displayName = String(body.displayName || username).trim();
    if (!username || password.length < 6) {
      return reply.code(400).send({ error: 'INVALID_INPUT', message: '请填写账号以及不少于 6 位的初始密码' });
    }

    const exists = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
    if (exists.rows.length > 0) {
      return reply.code(409).send({ error: 'USER_EXISTS', message: `账号 "${username}" 已存在` });
    }

    const userId = randomId('usr');
    await pool.query(
      `INSERT INTO users (id, username, password_hash, display_name, dept, role, status, release_channel, must_change_pwd)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8)`,
      [
        userId,
        username,
        hashPassword(password),
        displayName,
        (body.dept || '汉顿团队').trim(),
        body.role === 'admin' ? 'admin' : 'member',
        body.releaseChannel === 'canary' ? 'canary' : 'stable',
        Boolean(body.mustChangePassword),
      ],
    );

    const relayKey = String(body.relayKey || '').trim();
    const relayBaseUrl = String(body.relayBaseUrl || config.defaultRelayBaseUrl).trim().replace(/\/+$/, '');
    const models: AllowedModelSpec[] = Array.isArray(body.allowedModels) ? body.allowedModels : [];
    const imageModels: AllowedModelSpec[] = Array.isArray(body.allowedImageModels) ? body.allowedImageModels : [];
    const videoModels: AllowedModelSpec[] = Array.isArray(body.allowedVideoModels) ? body.allowedVideoModels : [];

    await pool.query(
      `INSERT INTO user_relay_bindings (user_id, relay_base_url, relay_key_encrypted, key_hint, api_protocol, allowed_models, allowed_image_models, allowed_video_models, daily_quota_usd, monthly_quota_usd)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10)`,
      [
        userId,
        relayBaseUrl,
        relayKey ? encryptSecret(relayKey, config.masterKey) : '',
        relayKey ? maskSecretHint(relayKey) : '',
        body.apiProtocol === 'openai-responses' ? 'openai-responses' : 'openai-completions',
        JSON.stringify(models),
        JSON.stringify(imageModels),
        JSON.stringify(videoModels),
        Number(body.dailyQuotaUsd ?? 20),
        Number(body.monthlyQuotaUsd ?? 200),
      ],
    );

    await pool.query(
      `INSERT INTO user_subscriptions (user_id, asset_id, enabled)
       SELECT $1, id, TRUE FROM assets WHERE visibility = 'official' ON CONFLICT DO NOTHING`,
      [userId],
    );

    return reply.code(201).send({ ok: true, id: userId, username });
  });

  app.patch<{
    Params: { id: string };
    Body: {
      displayName?: string;
      dept?: string;
      role?: UserRole;
      status?: UserStatus;
      releaseChannel?: ReleaseChannel;
      newPassword?: string;
      mustChangePassword?: boolean;
    };
  }>('/api/v1/admin/users/:id', { preHandler: requireAdmin(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const res = await pool.query<DbUserRow>('SELECT * FROM users WHERE id = $1', [req.params.id]);
    const existing = res.rows[0];
    if (!existing) return reply.code(404).send({ error: 'NOT_FOUND', message: '账号不存在' });

    const b = req.body || {};
    const nextStatus = b.status || existing.status;

    await pool.query(
      `UPDATE users SET display_name = $1, dept = $2, role = $3, status = $4, release_channel = $5, must_change_pwd = $6, updated_at = NOW() WHERE id = $7`,
      [
        b.displayName ?? existing.display_name,
        b.dept ?? existing.dept,
        b.role ?? existing.role,
        nextStatus,
        b.releaseChannel ?? existing.release_channel,
        b.mustChangePassword !== undefined ? Boolean(b.mustChangePassword) : existing.must_change_pwd,
        existing.id,
      ],
    );

    if (b.newPassword && b.newPassword.length >= 6) {
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hashPassword(b.newPassword), existing.id]);
    }

    if (nextStatus === 'disabled') {
      await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL', [
        existing.id,
      ]);
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'auth_revoke',
        meta: { targetUserId: existing.id, targetUsername: existing.username, reason: 'account_disabled' },
      });
    }

    return reply.send({ ok: true });
  });

  // Live-fetch available model list from relay station server-side (supports saved userId key without exposing plaintext)
  app.post<{ Body: { relayBaseUrl?: string; relayKey?: string; userId?: string } }>(
    '/api/v1/admin/relay/fetch-models',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      let baseUrl = String(req.body?.relayBaseUrl || '').trim();
      let key = String(req.body?.relayKey || '').trim();
      if (req.body?.userId && (!key || !baseUrl)) {
        const res = await pool.query<{ relay_base_url: string; relay_key_encrypted: string }>(
          'SELECT relay_base_url, relay_key_encrypted FROM user_relay_bindings WHERE user_id = $1',
          [req.body.userId],
        );
        const row = res.rows[0];
        if (row) {
          if (!baseUrl) baseUrl = row.relay_base_url;
          if (!key && row.relay_key_encrypted) {
            key = decryptSecret(row.relay_key_encrypted, config.masterKey);
          }
        }
      }
      if (!baseUrl || !key) {
        return reply.code(400).send({ error: 'MISSING_RELAY', message: '请先填写中转站地址和 Key（或先保存过 Key）再拉取模型' });
      }
      try {
        const models = await fetchModelsFromRelay(baseUrl, key);
        return reply.send({ models, count: models.length });
      } catch (err) {
        return reply.code(502).send({ error: 'FETCH_MODELS_FAILED', message: `拉取中转站模型失败：${(err as Error).message}` });
      }
    },
  );

  app.put<{
    Params: { id: string };
    Body: {
      relayBaseUrl: string;
      relayKey?: string;
      apiProtocol?: 'openai-completions' | 'openai-responses';
      allowedModels?: AllowedModelSpec[];
      allowedImageModels?: AllowedModelSpec[];
      allowedVideoModels?: AllowedModelSpec[];
      autoSyncAllModels?: boolean;
      autoSyncImageModels?: boolean;
      autoSyncVideoModels?: boolean;
      dailyQuotaUsd?: number;
      monthlyQuotaUsd?: number;
    };
  }>('/api/v1/admin/users/:id/relay', { preHandler: requireAdmin(pool, config) }, async (req, reply) => {
    const userExists = await pool.query('SELECT id FROM users WHERE id = $1', [req.params.id]);
    if (userExists.rows.length === 0) return reply.code(404).send({ error: 'NOT_FOUND', message: '账号不存在' });

    const curRes = await pool.query<{
      relay_key_encrypted: string;
      key_hint: string;
      allowed_models: AllowedModelSpec[];
      allowed_image_models: AllowedModelSpec[];
      allowed_video_models: AllowedModelSpec[];
    }>(
      'SELECT relay_key_encrypted, key_hint, allowed_models, allowed_image_models, allowed_video_models FROM user_relay_bindings WHERE user_id = $1',
      [req.params.id],
    );
    const current = curRes.rows[0];

    const b = req.body || {};
    const cleanUrl = String(b.relayBaseUrl || config.defaultRelayBaseUrl).trim().replace(/\/+$/, '');
    const cleanKey = (b.relayKey || '').trim();
    const encryptedKey = cleanKey ? encryptSecret(cleanKey, config.masterKey) : current?.relay_key_encrypted || '';
    const keyHint = cleanKey ? maskSecretHint(cleanKey) : current?.key_hint || '';

    const models: AllowedModelSpec[] = b.autoSyncAllModels
      ? []
      : Array.isArray(b.allowedModels)
        ? b.allowedModels
        : current?.allowed_models || [];
    const imageModels: AllowedModelSpec[] = b.autoSyncImageModels
      ? []
      : Array.isArray(b.allowedImageModels)
        ? b.allowedImageModels
        : current?.allowed_image_models || [];
    const videoModels: AllowedModelSpec[] = b.autoSyncVideoModels
      ? []
      : Array.isArray(b.allowedVideoModels)
        ? b.allowedVideoModels
        : current?.allowed_video_models || [];

    await pool.query(
      `INSERT INTO user_relay_bindings (user_id, relay_base_url, relay_key_encrypted, key_hint, api_protocol, allowed_models, allowed_image_models, allowed_video_models, daily_quota_usd, monthly_quota_usd, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb, $9, $10, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         relay_base_url = EXCLUDED.relay_base_url,
         relay_key_encrypted = EXCLUDED.relay_key_encrypted,
         key_hint = EXCLUDED.key_hint,
         api_protocol = EXCLUDED.api_protocol,
         allowed_models = EXCLUDED.allowed_models,
         allowed_image_models = EXCLUDED.allowed_image_models,
         allowed_video_models = EXCLUDED.allowed_video_models,
         daily_quota_usd = EXCLUDED.daily_quota_usd,
         monthly_quota_usd = EXCLUDED.monthly_quota_usd,
         updated_at = NOW()`,
      [
        req.params.id,
        cleanUrl,
        encryptedKey,
        keyHint,
        b.apiProtocol === 'openai-responses' ? 'openai-responses' : 'openai-completions',
        JSON.stringify(models),
        JSON.stringify(imageModels),
        JSON.stringify(videoModels),
        Number(b.dailyQuotaUsd ?? 20),
        Number(b.monthlyQuotaUsd ?? 200),
      ],
    );

    invalidateRelayModelsCache(req.params.id);

    publishSyncSignal({
      targetUserIds: [req.params.id],
      reason: 'relay_update',
      message: '管理员更新了你的模型与中转站配置，正在自动同步',
    });

    return reply.send({ ok: true, keyHint, modelCount: models.length, imageModelCount: imageModels.length, videoModelCount: videoModels.length });
  });

  app.get('/api/v1/admin/sessions', { preHandler: requireAdmin(pool, config) }, async (_req, reply) => {
    const res = await pool.query<{
      id: string;
      user_id: string;
      username: string;
      display_name: string;
      device_id: string;
      device_name: string;
      platform: string;
      last_ip: string;
      last_active_at: Date;
      created_at: Date;
      revoked_at: Date | null;
    }>(
      `SELECT s.*, u.username, u.display_name
       FROM user_sessions s JOIN users u ON u.id = s.user_id
       ORDER BY s.last_active_at DESC LIMIT 100`,
    );

    return reply.send({
      sessions: res.rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        username: r.username,
        displayName: r.display_name,
        deviceId: r.device_id,
        deviceName: r.device_name,
        platform: r.platform,
        lastIp: r.last_ip,
        lastActiveAt: iso(r.last_active_at),
        createdAt: iso(r.created_at),
        revokedAt: r.revoked_at ? iso(r.revoked_at) : null,
      })),
    });
  });

  app.post<{ Params: { id: string } }>(
    '/api/v1/admin/sessions/:id/revoke',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1', [req.params.id]);
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'auth_revoke',
        meta: { sessionId: req.params.id },
      });
      return reply.send({ ok: true });
    },
  );

  app.get('/api/v1/admin/releases', { preHandler: requireAdmin(pool, config) }, async (_req, reply) => {
    const res = await pool.query<{
      id: string;
      channel: ReleaseChannel;
      platform: 'win32-x64' | 'darwin-arm64' | 'linux-x64';
      runtime_version: string;
      dsh_upstream_version: string;
      min_shell_version: string;
      external_url: string | null;
      sha256: string;
      size_bytes: string;
      notes: string;
      is_active: boolean;
      created_at: Date;
    }>('SELECT * FROM runtime_releases ORDER BY created_at DESC');

    return reply.send({
      releases: res.rows.map((r) => ({
        id: r.id,
        channel: r.channel,
        platform: r.platform,
        runtimeVersion: r.runtime_version,
        dshUpstreamVersion: r.dsh_upstream_version,
        minShellVersion: r.min_shell_version,
        tarballUrl: r.external_url || `${config.publicUrl}/api/v1/releases/${r.id}/download`,
        sha256: r.sha256,
        sizeBytes: Number(r.size_bytes),
        notes: r.notes,
        isActive: r.is_active,
        createdAt: iso(r.created_at),
      })),
    });
  });

  app.post('/api/v1/admin/releases', { preHandler: requireAdmin(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const fields: Record<string, string> = {};
    let fileBuffer: Buffer | undefined;

    if (req.isMultipart()) {
      for await (const part of req.parts()) {
        if (part.type === 'file') fileBuffer = await part.toBuffer();
        else fields[part.fieldname] = String(part.value ?? '');
      }
    } else {
      const b = (req.body || {}) as Record<string, unknown>;
      for (const [k, v] of Object.entries(b)) fields[k] = String(v ?? '');
    }

    const runtimeVersion = (fields.runtimeVersion || '').trim();
    const dshUpstreamVersion = (fields.dshUpstreamVersion || '0.4.0-rc.2').trim();
    const channel: ReleaseChannel = fields.channel === 'canary' ? 'canary' : 'stable';
    const platform = (fields.platform || 'win32-x64').trim();
    const minShellVersion = (fields.minShellVersion || '1.0.0').trim();
    const notes = (fields.notes || '').trim();
    const activate = fields.activate !== 'false';

    if (!runtimeVersion) {
      return reply.code(400).send({ error: 'INVALID_INPUT', message: '请填写 runtimeVersion' });
    }

    let storageKey: string | null = null;
    const externalUrl: string | null = fields.externalUrl?.trim() || null;
    let sha256 = (fields.sha256 || '').trim();
    let sizeBytes = Number(fields.sizeBytes || 0);

    if (fileBuffer && fileBuffer.length > 0) {
      storageKey = `releases/runtime-${platform}-${runtimeVersion}-${Date.now()}.tar.gz`;
      const fullPath = path.join(config.blobsDir, storageKey);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, fileBuffer);
      sha256 = sha256Hex(fileBuffer);
      sizeBytes = fileBuffer.length;
    } else if (!externalUrl || !sha256) {
      return reply.code(400).send({ error: 'MISSING_ARTIFACT', message: '请上传内核压缩包或提供 externalUrl 与 sha256' });
    }

    const id = randomId('rel');
    if (activate) {
      await pool.query('UPDATE runtime_releases SET is_active = FALSE WHERE channel = $1 AND platform = $2', [
        channel,
        platform,
      ]);
    }

    await pool.query(
      `INSERT INTO runtime_releases (id, channel, platform, runtime_version, dsh_upstream_version, min_shell_version, storage_key, external_url, sha256, size_bytes, notes, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        id,
        channel,
        platform,
        runtimeVersion,
        dshUpstreamVersion,
        minShellVersion,
        storageKey,
        externalUrl,
        sha256,
        sizeBytes,
        notes,
        activate,
      ],
    );

    await writeAudit(pool, {
      userId: auth.user.id,
      username: auth.user.username,
      eventType: 'runtime_release',
      meta: { id, channel, platform, runtimeVersion, dshUpstreamVersion, activate },
    });

    return reply.code(201).send({ ok: true, id, sha256 });
  });

  app.post<{ Params: { id: string }; Body: { channel?: ReleaseChannel } }>(
    '/api/v1/admin/releases/:id/activate',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{ id: string; channel: ReleaseChannel; platform: string; runtime_version: string }>(
        'SELECT id, channel, platform, runtime_version FROM runtime_releases WHERE id = $1',
        [req.params.id],
      );
      const rel = res.rows[0];
      if (!rel) return reply.code(404).send({ error: 'NOT_FOUND' });

      const targetChannel = req.body?.channel || rel.channel;
      await pool.query('UPDATE runtime_releases SET is_active = FALSE WHERE channel = $1 AND platform = $2', [
        targetChannel,
        rel.platform,
      ]);
      await pool.query('UPDATE runtime_releases SET is_active = TRUE, channel = $1 WHERE id = $2', [targetChannel, rel.id]);

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'runtime_release',
        meta: { action: 'activate_or_rollback', id: rel.id, channel: targetChannel, runtimeVersion: rel.runtime_version },
      });

      return reply.send({ ok: true });
    },
  );

  app.get<{ Params: { id: string } }>('/api/v1/releases/:id/download', async (req, reply) => {
    const res = await pool.query<{ storage_key: string | null; sha256: string }>(
      'SELECT storage_key, sha256 FROM runtime_releases WHERE id = $1',
      [req.params.id],
    );
    const rel = res.rows[0];
    if (!rel?.storage_key) return reply.code(404).send({ error: 'NOT_FOUND' });
    const fullPath = path.join(config.blobsDir, rel.storage_key);
    if (!fs.existsSync(fullPath)) return reply.code(404).send({ error: 'FILE_MISSING' });
    reply.header('X-Hanton-Sha256', rel.sha256);
    return reply.send(fs.createReadStream(fullPath));
  });

  app.get<{ Querystring: { limit?: string; eventType?: string } }>(
    '/api/v1/admin/audit',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      const limit = Math.min(200, Math.max(10, Number(req.query.limit || 80)));
      const eventType = req.query.eventType?.trim();
      const res = eventType
        ? await pool.query('SELECT * FROM audit_logs WHERE event_type = $1 ORDER BY created_at DESC LIMIT $2', [
            eventType,
            limit,
          ])
        : await pool.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1', [limit]);

      return reply.send({
        logs: res.rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          username: r.username,
          assetId: r.asset_id,
          assetSlug: r.asset_slug,
          eventType: r.event_type,
          status: r.status,
          latencyMs: r.latency_ms,
          costEstUsd: r.cost_est_usd,
          meta: r.meta || {},
          createdAt: iso(r.created_at),
        })),
      });
    },
  );

  app.post<{ Body: { slug: string; accessToken: string } }>('/internal/mcp/resolve', async (req, reply) => {
    if (req.headers['x-hanton-internal'] !== config.internalSecret) {
      return reply.code(403).send({ error: 'FORBIDDEN' });
    }
    const { slug, accessToken } = req.body || {};
    const fakeReq = { headers: { authorization: `Bearer ${accessToken}` } } as unknown as Parameters<
      typeof authenticateRequest
    >[0];
    const auth = await authenticateRequest(fakeReq, pool, config);
    if (!auth) return reply.code(401).send({ error: 'UNAUTHORIZED' });

    const assetRes = await pool.query<{
      id: string;
      slug: string;
      owner_id: string;
      visibility: string;
      dispatch_mode: string | null;
      dispatch_user_ids: string[] | null;
      manifest: {
        upstreamUrl: string;
        credentialScope?: 'shared' | 'per_user';
        credentialFields?: Array<{ key: string; headerName?: string; prefix?: string }>;
      };
    }>(
      `SELECT a.id, a.slug, a.owner_id, a.visibility, a.dispatch_mode, a.dispatch_user_ids, v.manifest
       FROM assets a
       LEFT JOIN LATERAL (
         SELECT av.manifest FROM asset_versions av WHERE av.asset_id = a.id ORDER BY av.created_at DESC LIMIT 1
       ) v ON TRUE
       WHERE a.slug = $1 AND a.type = 'mcp_remote'`,
      [slug],
    );
    const asset = assetRes.rows[0];
    if (!asset) return reply.code(404).send({ error: 'MCP_NOT_FOUND' });
    const dispatchedToUser =
      asset.dispatch_mode === 'all' ||
      (asset.dispatch_mode === 'selected' && Array.isArray(asset.dispatch_user_ids) && asset.dispatch_user_ids.includes(auth.user.id));
    if (!dispatchedToUser && auth.user.role !== 'admin' && asset.owner_id !== auth.user.id && asset.visibility === 'private') {
      return reply.code(403).send({ error: 'FORBIDDEN' });
    }

    const manifest = asset.manifest || { upstreamUrl: '' };
    const scope = manifest.credentialScope || 'shared';
    const credRes =
      scope === 'per_user'
        ? await pool.query<{ encrypted_payload: string }>(
            "SELECT encrypted_payload FROM mcp_credentials WHERE asset_id = $1 AND scope = 'per_user' AND user_id = $2",
            [asset.id, auth.user.id],
          )
        : await pool.query<{ encrypted_payload: string }>(
            "SELECT encrypted_payload FROM mcp_credentials WHERE asset_id = $1 AND scope = 'shared'",
            [asset.id],
          );

    let credentials: Record<string, string> = {};
    if (credRes.rows[0]?.encrypted_payload) {
      try {
        credentials = JSON.parse(decryptSecret(credRes.rows[0].encrypted_payload, config.masterKey));
      } catch {
        credentials = {};
      }
    }

    return reply.send({
      userId: auth.user.id,
      username: auth.user.username,
      assetId: asset.id,
      assetSlug: asset.slug,
      upstreamUrl: manifest.upstreamUrl,
      credentialScope: scope,
      credentialFields: manifest.credentialFields || [],
      credentials,
    });
  });

  app.post<{
    Body: {
      userId: string;
      username: string;
      assetId: string;
      assetSlug: string;
      status: 'ok' | 'error' | 'blocked';
      latencyMs: number;
      meta?: Record<string, unknown>;
    };
  }>('/internal/mcp/audit', async (req, reply) => {
    if (req.headers['x-hanton-internal'] !== config.internalSecret) {
      return reply.code(403).send({ error: 'FORBIDDEN' });
    }
    const b = req.body;
    await writeAudit(pool, {
      userId: b.userId,
      username: b.username,
      assetId: b.assetId,
      assetSlug: b.assetSlug,
      eventType: 'mcp_call',
      status: b.status,
      latencyMs: b.latencyMs,
      meta: b.meta,
    });
    return reply.send({ ok: true });
  });
}
