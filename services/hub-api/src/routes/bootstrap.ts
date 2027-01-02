import { Readable } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import type {
  AllowedModelSpec,
  AssetManifest,
  AssetTrustLevel,
  AssetType,
  AssetVisibility,
  BootstrapAssetItem,
  ClientBootstrapResponse,
  ReleaseChannel,
  RuntimeReleaseRecord,
} from '@hanton/shared-types';
import type { HubConfig } from '../config.js';
import type { DbPool } from '../db.js';
import { getAuth, iso, requireAuth } from '../auth-middleware.js';
import { DEFAULT_MODELS, writeAudit } from '../db.js';
import { decryptSecret } from '../security.js';
import { classifyModelModality, fetchModelsFromRelay } from './admin.js';
import { getCurrentSyncRevision } from '../signal-hub.js';

const RELAY_MODELS_CACHE_TTL_MS = 3 * 60 * 1000;
const relayModelsCache = new Map<string, { models: AllowedModelSpec[]; fetchedAt: number }>();

export function invalidateRelayModelsCache(userId?: string): void {
  if (userId) relayModelsCache.delete(userId);
  else relayModelsCache.clear();
}

export function registerBootstrapRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  const resolvePublicUrl = (hostHeader?: string): string => {
    if (process.env.HANTON_PUBLIC_URL) return config.publicUrl;
    if (hostHeader) return `http://${hostHeader}`;
    return config.publicUrl;
  };

  app.get<{ Querystring: { platform?: string } }>(
    '/api/v1/client/bootstrap',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const platform = (req.query.platform || 'win32-x64').trim();
      const publicUrl = resolvePublicUrl(req.headers.host);

      const bindRes = await pool.query<{
        relay_base_url: string;
        relay_key_encrypted: string;
        api_protocol: 'openai-completions' | 'openai-responses';
        allowed_models: AllowedModelSpec[];
        allowed_image_models: AllowedModelSpec[];
        allowed_video_models: AllowedModelSpec[];
      }>(
        'SELECT relay_base_url, relay_key_encrypted, api_protocol, allowed_models, allowed_image_models, allowed_video_models FROM user_relay_bindings WHERE user_id = $1',
        [auth.user.id],
      );
      const binding = bindRes.rows[0];
      let models: AllowedModelSpec[] = binding?.allowed_models || [];
      let imageModels: AllowedModelSpec[] = binding?.allowed_image_models || [];
      let videoModels: AllowedModelSpec[] = binding?.allowed_video_models || [];

      // Fetch live relay /models (with 3-min cache + last-known-good fallback so transient blips never wipe models!)
      if (
        (models.length === 0 || imageModels.length === 0 || videoModels.length === 0) &&
        binding?.relay_base_url &&
        binding?.relay_key_encrypted
      ) {
        const cached = relayModelsCache.get(auth.user.id);
        let allLive: AllowedModelSpec[] = [];
        if (cached && Date.now() - cached.fetchedAt < RELAY_MODELS_CACHE_TTL_MS) {
          allLive = cached.models;
        } else {
          try {
            const decryptedKey = decryptSecret(binding.relay_key_encrypted, config.masterKey);
            allLive = await fetchModelsFromRelay(binding.relay_base_url, decryptedKey);
            if (allLive.length > 0) {
              relayModelsCache.set(auth.user.id, { models: allLive, fetchedAt: Date.now() });
            } else if (cached) {
              allLive = cached.models;
            }
          } catch {
            if (cached) allLive = cached.models;
          }
        }
        if (allLive.length > 0) {
          if (models.length === 0) {
            const chatOnly = allLive.filter((m) => (m.modality || classifyModelModality(m.id)) === 'chat');
            models = chatOnly.length > 0 ? chatOnly : allLive;
          }
          if (imageModels.length === 0) {
            imageModels = allLive.filter((m) => (m.modality || classifyModelModality(m.id)) === 'image');
          }
          if (videoModels.length === 0) {
            videoModels = allLive.filter((m) => (m.modality || classifyModelModality(m.id)) === 'video');
          }
        }
      }

      const fetchRelease = async (ch: ReleaseChannel) => {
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
          created_at: Date;
        }>('SELECT * FROM runtime_releases WHERE channel = $1 AND platform = $2 AND is_active = TRUE LIMIT 1', [
          ch,
          platform,
        ]);
        return res.rows[0];
      };

      const relRow =
        (auth.user.releaseChannel === 'canary' ? await fetchRelease('canary') : undefined) ||
        (await fetchRelease('stable'));

      const runtimeRelease: RuntimeReleaseRecord | null = relRow
        ? {
            id: relRow.id,
            channel: relRow.channel,
            platform: relRow.platform,
            runtimeVersion: relRow.runtime_version,
            dshUpstreamVersion: relRow.dsh_upstream_version,
            minShellVersion: relRow.min_shell_version,
            tarballUrl: relRow.external_url || `${publicUrl}/api/v1/releases/${relRow.id}/download`,
            sha256: relRow.sha256,
            sizeBytes: Number(relRow.size_bytes),
            notes: relRow.notes,
            isActive: true,
            createdAt: iso(relRow.created_at),
          }
        : null;

      const assetsRes = await pool.query<{
        id: string;
        type: AssetType;
        slug: string;
        name: string;
        description: string;
        visibility: AssetVisibility;
        trust_level: AssetTrustLevel;
        dispatch_mode: string;
        dispatch_user_ids: string[] | null;
        owner_id: string;
        owner_name: string;
        linked_skill_slug: string | null;
        version: string;
        sha256: string;
        storage_key: string | null;
        has_scripts: boolean;
        manifest: AssetManifest;
      }>(
        `
        SELECT
          a.id, a.type, a.slug, a.name, a.description, a.visibility, a.trust_level,
          a.dispatch_mode, a.dispatch_user_ids, a.owner_id,
          u.display_name AS owner_name,
          ls.slug AS linked_skill_slug,
          v.version, v.sha256, v.storage_key, v.has_scripts, v.manifest
        FROM assets a
        JOIN users u ON u.id = a.owner_id
        LEFT JOIN assets ls ON ls.id = a.linked_skill_id
        JOIN LATERAL (
          SELECT av.version, av.sha256, av.storage_key, av.has_scripts, av.manifest
          FROM asset_versions av WHERE av.asset_id = a.id ORDER BY av.created_at DESC LIMIT 1
        ) v ON TRUE
        LEFT JOIN user_subscriptions s ON s.asset_id = a.id AND s.user_id = $1
        WHERE
          (a.dispatch_mode = 'all' AND a.trust_level = 'verified')
          OR (a.dispatch_mode = 'selected' AND a.trust_level = 'verified' AND COALESCE(a.dispatch_user_ids, '[]'::jsonb) ? $1)
          OR (a.owner_id = $1 AND (s.enabled IS NULL OR s.enabled = TRUE))
          OR (s.enabled = TRUE AND (a.visibility IN ('official', 'team') OR a.owner_id = $1))
        ORDER BY
          CASE a.dispatch_mode WHEN 'all' THEN 0 WHEN 'selected' THEN 1 ELSE 2 END,
          a.slug ASC
        `,
        [auth.user.id],
      );

      const assets: BootstrapAssetItem[] = assetsRes.rows
        .filter((r) => {
          const dispatchedToMe =
            r.dispatch_mode === 'all' ||
            (r.dispatch_mode === 'selected' && Array.isArray(r.dispatch_user_ids) && r.dispatch_user_ids.includes(auth.user.id));
          return (
            dispatchedToMe ||
            auth.user.role === 'admin' ||
            r.owner_id === auth.user.id ||
            r.visibility === 'official' ||
            r.visibility === 'team'
          );
        })
        .map((r) => ({
          id: r.id,
          type: r.type,
          slug: r.slug,
          name: r.name,
          description: r.description,
          version: r.version,
          sha256: r.sha256,
          visibility: r.visibility,
          trustLevel: r.trust_level,
          hasScripts: r.has_scripts,
          ownerId: r.owner_id,
          ownerName: r.owner_name,
          downloadUrl: r.storage_key ? `${publicUrl}/api/v1/assets/${r.id}/download` : null,
          mcpGatewayUrl: r.type === 'mcp_remote' ? `${publicUrl}/mcp/${r.slug}` : null,
          linkedSkillSlug: r.linked_skill_slug,
          manifest: r.manifest || { entryFile: 'SKILL.md' },
        }));

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'client_sync',
        meta: { platform, assetCount: assets.length, runtimeVersion: runtimeRelease?.runtimeVersion || null },
      });

      const response: ClientBootstrapResponse = {
        serverTime: new Date().toISOString(),
        syncSignalRevision: getCurrentSyncRevision(),
        hubUrl: publicUrl,
        user: auth.user,
        shellUpdate: {
          latestVersion: config.latestShellVersion,
          feedUrl: config.shellUpdateFeedUrl,
          forceUpdate: false,
        },
        runtimeRelease,
        llmProxy: {
          providerId: 'hanton-cloud',
          displayName: '汉顿智能模型中心',
          api: binding?.api_protocol || 'openai-completions',
          baseURL: `${publicUrl}/llm/v1`,
          models,
        },
        mediaProxy: {
          baseURL: `${publicUrl}/api/v1/media`,
          imageModels,
          videoModels,
        },
        assets,
      };

      return reply.send(response);
    },
  );

  app.all('/mcp/*', async (req, reply) => {
    const targetUrl = `${config.mcpGatewayInternalUrl}${req.url}`;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) {
      if (k.toLowerCase() === 'host' || v === undefined) continue;
      headers[k] = Array.isArray(v) ? v.join(', ') : String(v);
    }

    let body: string | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }

    try {
      const upstream = await fetch(targetUrl, { method: req.method, headers, body });
      reply.hijack();
      const outHeaders: Record<string, string> = {};
      upstream.headers.forEach((v, k) => {
        if (k.toLowerCase() !== 'transfer-encoding') outHeaders[k] = v;
      });
      reply.raw.writeHead(upstream.status, outHeaders);
      if (upstream.body) {
        Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream).pipe(reply.raw);
      } else {
        reply.raw.end();
      }
    } catch {
      return reply.code(502).send({ error: 'MCP_GATEWAY_UNAVAILABLE', message: '云端 MCP 网关暂不可用' });
    }
  });
}
