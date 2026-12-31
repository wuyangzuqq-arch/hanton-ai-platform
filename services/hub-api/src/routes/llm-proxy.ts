import { Readable, Transform } from 'node:stream';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AllowedModelSpec } from '@hanton/shared-types';
import type { HubConfig } from '../config.js';
import type { DbPool } from '../db.js';
import { authenticateRequest } from '../auth-middleware.js';
import { decryptSecret } from '../security.js';
import { writeAudit } from '../db.js';
import { fetchModelsFromRelay } from './admin.js';

interface RelayBindingRow {
  user_id: string;
  relay_base_url: string;
  relay_key_encrypted: string;
  api_protocol: string;
  allowed_models: AllowedModelSpec[];
  daily_quota_usd: number;
  monthly_quota_usd: number;
}

async function getSpendSummary(pool: DbPool, userId: string): Promise<{ todayUsd: number; monthUsd: number }> {
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const res = await pool.query<{ today_usd: number; month_usd: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN created_at >= $2 THEN cost_est_usd ELSE 0 END), 0) AS today_usd,
       COALESCE(SUM(CASE WHEN created_at >= $3 THEN cost_est_usd ELSE 0 END), 0) AS month_usd
     FROM audit_logs
     WHERE user_id = $1 AND event_type = 'llm_call' AND created_at >= $3`,
    [userId, dayStart, monthStart],
  );
  return {
    todayUsd: Number(res.rows[0]?.today_usd || 0),
    monthUsd: Number(res.rows[0]?.month_usd || 0),
  };
}

function estimateCostUsd(promptTokens: number, completionTokens: number): number {
  return (promptTokens * 0.5 + completionTokens * 2.0) / 1_000_000;
}

export function registerLlmProxyRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  app.get('/llm/v1/models', async (req, reply) => {
    const auth = await authenticateRequest(req, pool, config);
    if (!auth) {
      return reply.code(401).send({ error: { message: '登录会话已失效，请重新登录汉顿智能AI平台', type: 'auth_error' } });
    }
    const res = await pool.query<{
      relay_base_url: string;
      relay_key_encrypted: string;
      allowed_models: AllowedModelSpec[];
    }>('SELECT relay_base_url, relay_key_encrypted, allowed_models FROM user_relay_bindings WHERE user_id = $1', [
      auth.user.id,
    ]);
    const row = res.rows[0];
    let models = row?.allowed_models || [];
    if (models.length === 0 && row?.relay_base_url && row?.relay_key_encrypted) {
      try {
        const key = decryptSecret(row.relay_key_encrypted, config.masterKey);
        models = await fetchModelsFromRelay(row.relay_base_url, key);
      } catch {
        models = [];
      }
    }
    const nowSec = Math.floor(Date.now() / 1000);
    return reply.send({
      object: 'list',
      data: models.map((m) => ({ id: m.id, object: 'model', created: nowSec, owned_by: 'leehanton-ai' })),
    });
  });

  const handleProxy = async (req: FastifyRequest, reply: FastifyReply) => {
    const started = Date.now();
    const auth = await authenticateRequest(req, pool, config);
    if (!auth) {
      return reply.code(401).send({
        error: { message: '账号会话已失效或已被禁用，请重新登录汉顿智能AI平台', type: 'authentication_error' },
      });
    }

    const bindRes = await pool.query<RelayBindingRow>('SELECT * FROM user_relay_bindings WHERE user_id = $1', [
      auth.user.id,
    ]);
    const binding = bindRes.rows[0];
    if (!binding || !binding.relay_base_url || !binding.relay_key_encrypted) {
      return reply.code(503).send({
        error: {
          message: '当前账号尚未绑定模型通道凭证，请联系汉顿管理员在后台完成中转站 Key 绑定',
          type: 'configuration_error',
        },
      });
    }

    let relayKey: string;
    try {
      relayKey = decryptSecret(binding.relay_key_encrypted, config.masterKey);
    } catch {
      return reply.code(500).send({
        error: { message: '服务端凭证解密异常，请联系管理员重新保存中转站 Key', type: 'server_error' },
      });
    }

    const spend = await getSpendSummary(pool, auth.user.id);
    if (binding.daily_quota_usd > 0 && spend.todayUsd >= binding.daily_quota_usd) {
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'llm_call',
        status: 'blocked',
        meta: { reason: 'daily_quota_exceeded', todayUsd: spend.todayUsd, limit: binding.daily_quota_usd },
      });
      return reply.code(429).send({ error: { message: '今日模型额度已用完，请联系管理员调整限额', type: 'quota_exceeded' } });
    }
    if (binding.monthly_quota_usd > 0 && spend.monthUsd >= binding.monthly_quota_usd) {
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'llm_call',
        status: 'blocked',
        meta: { reason: 'monthly_quota_exceeded', monthUsd: spend.monthUsd, limit: binding.monthly_quota_usd },
      });
      return reply.code(429).send({ error: { message: '本月模型额度已用完，请联系管理员调整限额', type: 'quota_exceeded' } });
    }

    let requestedModel = 'unknown';
    let serializedBody: string | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      if (typeof req.body === 'string') {
        serializedBody = req.body;
        try {
          const parsed = JSON.parse(req.body) as { model?: string };
          if (parsed.model) requestedModel = parsed.model;
        } catch {
          // passthrough
        }
      } else {
        const obj = req.body as { model?: string };
        if (obj?.model) requestedModel = String(obj.model);
        serializedBody = JSON.stringify(req.body);
      }
    }

    const allowedModels = binding.allowed_models || [];
    if (allowedModels.length > 0 && requestedModel !== 'unknown') {
      if (!allowedModels.some((m) => m.id === requestedModel)) {
        await writeAudit(pool, {
          userId: auth.user.id,
          username: auth.user.username,
          eventType: 'llm_call',
          status: 'blocked',
          meta: { reason: 'model_not_allowed', requestedModel },
        });
        return reply.code(403).send({
          error: { message: `当前账号未授权使用模型 "${requestedModel}"`, type: 'permission_error' },
        });
      }
    }

    const subPath = req.url.replace(/^\/llm\/v1/, '') || '/chat/completions';
    const upstreamUrl = `${binding.relay_base_url.replace(/\/+$/, '')}${subPath.startsWith('/') ? subPath : '/' + subPath}`;
    const upstreamHeaders: Record<string, string> = {
      Authorization: `Bearer ${relayKey}`,
      'Content-Type': String(req.headers['content-type'] || 'application/json'),
    };
    if (req.headers.accept) upstreamHeaders.Accept = String(req.headers.accept);

    void pool
      .query('UPDATE user_sessions SET last_active_at = NOW(), last_ip = $1 WHERE id = $2', [req.ip || '', auth.sessionId])
      .catch(() => {});

    const abortCtrl = new AbortController();
    req.raw.on('close', () => {
      if (!reply.raw.writableEnded) abortCtrl.abort();
    });

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(upstreamUrl, {
        method: req.method,
        headers: upstreamHeaders,
        body: serializedBody,
        signal: abortCtrl.signal,
      });
    } catch {
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'llm_call',
        status: 'error',
        latencyMs: Date.now() - started,
        meta: { model: requestedModel, reason: 'upstream_unreachable' },
      });
      return reply.code(502).send({
        error: { message: '模型中转网关暂时不可达，请稍后重试或联系汉顿管理员', type: 'upstream_error' },
      });
    }

    reply.hijack();
    reply.raw.writeHead(upstreamRes.status, {
      'Content-Type': upstreamRes.headers.get('content-type') || 'application/json',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    });

    if (!upstreamRes.body) {
      reply.raw.end();
      void writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'llm_call',
        status: upstreamRes.ok ? 'ok' : 'error',
        latencyMs: Date.now() - started,
        meta: { model: requestedModel, httpStatus: upstreamRes.status },
      }).catch(() => {});
      return;
    }

    let tailText = '';
    const tap = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        tailText = (tailText + chunk.toString('utf8')).slice(-8192);
        cb(null, chunk);
      },
    });

    const nodeReadable = Readable.fromWeb(upstreamRes.body as unknown as import('node:stream/web').ReadableStream);
    nodeReadable.on('error', () => {
      if (!reply.raw.writableEnded) reply.raw.end();
    });

    reply.raw.on('finish', () => {
      let promptTokens = 0;
      let completionTokens = 0;
      try {
        const usageMatches = tailText.match(/"usage"\s*:\s*\{[^}]+\}/g);
        if (usageMatches && usageMatches.length > 0) {
          const parsed = JSON.parse(`{${usageMatches[usageMatches.length - 1]}}`) as {
            usage?: { prompt_tokens?: number; completion_tokens?: number; input_tokens?: number; output_tokens?: number };
          };
          promptTokens = parsed.usage?.prompt_tokens ?? parsed.usage?.input_tokens ?? 0;
          completionTokens = parsed.usage?.completion_tokens ?? parsed.usage?.output_tokens ?? 0;
        }
      } catch {
        // best-effort telemetry
      }
      void writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'llm_call',
        status: upstreamRes.ok ? 'ok' : 'error',
        latencyMs: Date.now() - started,
        costEstUsd: estimateCostUsd(promptTokens, completionTokens),
        meta: { model: requestedModel, httpStatus: upstreamRes.status, promptTokens, completionTokens },
      }).catch(() => {});
    });

    nodeReadable.pipe(tap).pipe(reply.raw);
  };

  app.all('/llm/v1/*', handleProxy);
}
