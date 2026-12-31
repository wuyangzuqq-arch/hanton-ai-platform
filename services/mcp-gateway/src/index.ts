import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import Fastify from 'fastify';
import cors from '@fastify/cors';

interface ResolvedMcp {
  userId: string;
  username: string;
  assetId: string;
  assetSlug: string;
  upstreamUrl: string;
  credentialScope: 'shared' | 'per_user';
  credentialFields: Array<{ key: string; headerName?: string; prefix?: string }>;
  credentials: Record<string, string>;
}

function resolveInternalSecret(): string {
  if (process.env.HANTON_INTERNAL_SECRET?.trim()) {
    return process.env.HANTON_INTERNAL_SECRET.trim();
  }
  const dataDir = path.resolve(process.env.HANTON_DATA_DIR || path.join(process.cwd(), '../hub-api/data'));
  const secretPath = path.join(dataDir, '.internal.secret');
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, 'utf8').trim();
  }
  return '';
}

function extractBearer(authHeader?: string): string {
  if (!authHeader) return '';
  if (authHeader.toLowerCase().startsWith('bearer ')) return authHeader.slice(7).trim();
  return '';
}

async function main() {
  const port = Number(process.env.MCP_GATEWAY_PORT || 18801);
  const host = process.env.MCP_GATEWAY_HOST || '127.0.0.1';
  const hubApiUrl = (process.env.HUB_API_INTERNAL_URL || 'http://127.0.0.1:18800').replace(/\/+$/, '');

  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL || 'info' },
    bodyLimit: 32 * 1024 * 1024,
  });

  await app.register(cors, { origin: true, credentials: true });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'hanton-mcp-gateway',
    time: new Date().toISOString(),
  }));

  const handleMcp = async (
    req: import('fastify').FastifyRequest<{ Params: { slug: string; '*': string } }>,
    reply: import('fastify').FastifyReply,
  ) => {
    const started = Date.now();
    const slug = req.params.slug;
    const accessToken = extractBearer(req.headers.authorization);
    if (!accessToken) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: '缺少汉顿平台身份 Token' });
    }

    const internalSecret = resolveInternalSecret();
    let resolved: ResolvedMcp;
    try {
      const res = await fetch(`${hubApiUrl}/internal/mcp/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hanton-internal': internalSecret,
        },
        body: JSON.stringify({ slug, accessToken }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({ error: 'ACCESS_DENIED' }));
        return reply.code(res.status).send(errBody);
      }
      resolved = (await res.json()) as ResolvedMcp;
    } catch {
      return reply.code(502).send({ error: 'HUB_UNREACHABLE', message: '无法校验云端 MCP 权限' });
    }

    // Build target URL preserving optional sub-path & query string
    const restPath = req.params['*'] ? `/${req.params['*']}` : '';
    const queryIdx = req.url.indexOf('?');
    const queryStr = queryIdx >= 0 ? req.url.slice(queryIdx) : '';
    const targetUrl = `${resolved.upstreamUrl.replace(/\/+$/, '')}${restPath}${queryStr}`;

    const upstreamHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      const lk = k.toLowerCase();
      if (lk === 'host' || lk === 'authorization' || lk === 'content-length' || v === undefined) continue;
      upstreamHeaders[k] = Array.isArray(v) ? v.join(', ') : String(v);
    }

    // Inject decrypted shared or per-user credentials strictly server-side
    const creds = resolved.credentials || {};
    if (resolved.credentialFields.length > 0) {
      for (const field of resolved.credentialFields) {
        const val = creds[field.key];
        if (!val) continue;
        const headerName = field.headerName || 'Authorization';
        const prefix = field.prefix !== undefined ? field.prefix : headerName.toLowerCase() === 'authorization' ? 'Bearer ' : '';
        upstreamHeaders[headerName] = `${prefix}${val}`;
      }
    } else if (creds.Authorization || creds.authorization || creds.token || creds.apiKey) {
      const raw = creds.Authorization || creds.authorization || creds.token || creds.apiKey;
      upstreamHeaders.Authorization = raw.startsWith('Bearer ') || raw.startsWith('Basic ') ? raw : `Bearer ${raw}`;
    } else {
      // Allow arbitrary header key/value pairs from credentials
      for (const [k, v] of Object.entries(creds)) {
        if (v) upstreamHeaders[k] = v;
      }
    }

    let body: string | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }

    // Extract JSON-RPC method/tool name for audit telemetry
    let rpcMethod = req.method;
    let toolName: string | undefined;
    if (body) {
      try {
        const rpc = JSON.parse(body) as { method?: string; params?: { name?: string } };
        if (rpc.method) rpcMethod = rpc.method;
        if (rpc.params?.name) toolName = rpc.params.name;
      } catch {
        // ignore
      }
    }

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(targetUrl, {
        method: req.method,
        headers: upstreamHeaders,
        body,
      });
    } catch {
      void fetch(`${hubApiUrl}/internal/mcp/audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-hanton-internal': internalSecret },
        body: JSON.stringify({
          userId: resolved.userId,
          username: resolved.username,
          assetId: resolved.assetId,
          assetSlug: resolved.assetSlug,
          status: 'error',
          latencyMs: Date.now() - started,
          meta: { rpcMethod, toolName, reason: 'upstream_unreachable' },
        }),
      }).catch(() => {});
      return reply.code(502).send({ error: 'UPSTREAM_MCP_UNREACHABLE', message: `远程 MCP (${slug}) 暂时不可达` });
    }

    void fetch(`${hubApiUrl}/internal/mcp/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-hanton-internal': internalSecret },
      body: JSON.stringify({
        userId: resolved.userId,
        username: resolved.username,
        assetId: resolved.assetId,
        assetSlug: resolved.assetSlug,
        status: upstreamRes.ok ? 'ok' : 'error',
        latencyMs: Date.now() - started,
        meta: { rpcMethod, toolName, httpStatus: upstreamRes.status, credentialScope: resolved.credentialScope },
      }),
    }).catch(() => {});

    reply.hijack();
    const outHeaders: Record<string, string> = {};
    upstreamRes.headers.forEach((v, k) => {
      if (k.toLowerCase() !== 'transfer-encoding') outHeaders[k] = v;
    });
    reply.raw.writeHead(upstreamRes.status, outHeaders);
    if (upstreamRes.body) {
      Readable.fromWeb(upstreamRes.body as unknown as import('node:stream/web').ReadableStream).pipe(reply.raw);
    } else {
      reply.raw.end();
    }
  };

  app.all('/mcp/:slug', handleMcp as never);
  app.all('/mcp/:slug/*', handleMcp as never);

  await app.listen({ port, host });
  app.log.info(`Hanton MCP Gateway running at http://${host}:${port} -> hub ${hubApiUrl}`);
}

main().catch((err) => {
  console.error('Failed to start Hanton MCP Gateway:', err);
  process.exit(1);
});
