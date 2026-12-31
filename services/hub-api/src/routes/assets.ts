import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type {
  AssetDispatchMode,
  AssetManifest,
  AssetReviewStatus,
  AssetSummary,
  AssetTrustLevel,
  AssetType,
  AssetVisibility,
} from '@hanton/shared-types';
import type { HubConfig } from '../config.js';
import type { DbPool } from '../db.js';
import { getAuth, iso, requireAdmin, requireAuth } from '../auth-middleware.js';
import { encryptSecret, randomId, sha256Hex } from '../security.js';
import { writeAudit } from '../db.js';
import { computeSignalTargets, publishSyncSignal } from '../signal-hub.js';

const SLUG_RE = /^[a-z0-9][a-z0-9-_]{1,62}$/;
const SCRIPT_EXT_RE = /\.(sh|bash|zsh|ps1|bat|cmd|py|js|mjs|cjs|ts|exe|dll|msi)$/i;

interface AssetJoinRow {
  id: string;
  type: AssetType;
  slug: string;
  name: string;
  description: string;
  owner_id: string;
  owner_name: string;
  visibility: AssetVisibility;
  trust_level: AssetTrustLevel;
  review_status: AssetReviewStatus | null;
  review_note: string | null;
  dispatch_mode: AssetDispatchMode | null;
  dispatch_user_ids: string[] | null;
  dispatch_revision: number | null;
  linked_skill_id: string | null;
  linked_skill_slug: string | null;
  download_count: number;
  created_at: Date;
  updated_at: Date;
  latest_version: string | null;
  latest_sha256: string | null;
  latest_has_scripts: boolean | null;
  latest_manifest: AssetManifest | null;
  subscribed: boolean | null;
  has_personal_cred: boolean | null;
}

function canViewAsset(
  row: { visibility: string; owner_id: string; dispatch_mode?: string | null; dispatch_user_ids?: string[] | null },
  userId: string,
  role: 'admin' | 'member',
): boolean {
  if (role === 'admin') return true;
  if (row.owner_id === userId) return true;
  if (row.dispatch_mode === 'all') return true;
  if (row.dispatch_mode === 'selected' && Array.isArray(row.dispatch_user_ids) && row.dispatch_user_ids.includes(userId)) {
    return true;
  }
  return row.visibility === 'official' || row.visibility === 'team';
}

function mapAssetRow(row: AssetJoinRow): AssetSummary {
  return {
    id: row.id,
    type: row.type,
    slug: row.slug,
    name: row.name,
    description: row.description,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    visibility: row.visibility,
    trustLevel: row.trust_level,
    reviewStatus: row.review_status || 'none',
    reviewNote: row.review_note || '',
    dispatchMode: (row.dispatch_mode || 'none') as AssetDispatchMode,
    dispatchUserIds: Array.isArray(row.dispatch_user_ids) ? row.dispatch_user_ids : [],
    dispatchRevision: Number(row.dispatch_revision || 1),
    linkedSkillId: row.linked_skill_id,
    linkedSkillSlug: row.linked_skill_slug,
    latestVersion: row.latest_version || '1.0.0',
    latestSha256: row.latest_sha256 || '',
    hasScripts: Boolean(row.latest_has_scripts),
    subscribed: Boolean(row.subscribed),
    hasPersonalCredential: Boolean(row.has_personal_cred),
    downloadCount: row.download_count || 0,
    latestManifest: row.latest_manifest || { entryFile: 'SKILL.md' },
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function detectHasScripts(type: AssetType, filename: string, contentBuffer?: Buffer): boolean {
  if (type === 'cli' || type === 'mcp_local') return true;
  if (SCRIPT_EXT_RE.test(filename)) return true;
  if (filename.toLowerCase().endsWith('.zip') && contentBuffer) {
    if (/\.(sh|ps1|bat|cmd|py|js|mjs|exe)\b/i.test(contentBuffer.toString('latin1'))) return true;
  }
  return false;
}

export function registerAssetRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  app.get<{ Querystring: { type?: string; q?: string; visibility?: string; mine?: string; reviewStatus?: string } }>(
    '/api/v1/assets',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const { type, q, visibility, mine, reviewStatus } = req.query;

      const res = await pool.query<AssetJoinRow>(
        `
        SELECT
          a.*,
          u.display_name AS owner_name,
          ls.slug AS linked_skill_slug,
          v.version AS latest_version,
          v.sha256 AS latest_sha256,
          v.has_scripts AS latest_has_scripts,
          v.manifest AS latest_manifest,
          COALESCE(s.enabled, FALSE) AS subscribed,
          (mc.id IS NOT NULL) AS has_personal_cred
        FROM assets a
        JOIN users u ON u.id = a.owner_id
        LEFT JOIN assets ls ON ls.id = a.linked_skill_id
        LEFT JOIN LATERAL (
          SELECT av.version, av.sha256, av.has_scripts, av.manifest
          FROM asset_versions av WHERE av.asset_id = a.id ORDER BY av.created_at DESC LIMIT 1
        ) v ON TRUE
        LEFT JOIN user_subscriptions s ON s.asset_id = a.id AND s.user_id = $1
        LEFT JOIN mcp_credentials mc ON mc.asset_id = a.id AND mc.scope = 'per_user' AND mc.user_id = $1
        ORDER BY
          CASE a.visibility WHEN 'official' THEN 0 WHEN 'team' THEN 1 ELSE 2 END,
          a.updated_at DESC
        `,
        [auth.user.id],
      );

      let filtered = res.rows.filter((r) => canViewAsset(r, auth.user.id, auth.user.role));
      if (type && type !== 'all') filtered = filtered.filter((r) => r.type === type);
      if (visibility && visibility !== 'all') filtered = filtered.filter((r) => r.visibility === visibility);
      if (reviewStatus && reviewStatus !== 'all') filtered = filtered.filter((r) => (r.review_status || 'none') === reviewStatus);
      if (mine === 'true') filtered = filtered.filter((r) => r.owner_id === auth.user.id);
      if (q && q.trim()) {
        const needle = q.trim().toLowerCase();
        filtered = filtered.filter(
          (r) =>
            r.name.toLowerCase().includes(needle) ||
            r.slug.toLowerCase().includes(needle) ||
            r.description.toLowerCase().includes(needle) ||
            r.owner_name.toLowerCase().includes(needle),
        );
      }

      return reply.send({ assets: filtered.map(mapAssetRow) });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/v1/assets/:id',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<AssetJoinRow>(
        `
        SELECT a.*, u.display_name AS owner_name, ls.slug AS linked_skill_slug,
          v.version AS latest_version, v.sha256 AS latest_sha256, v.has_scripts AS latest_has_scripts,
          v.manifest AS latest_manifest,
          COALESCE(s.enabled, FALSE) AS subscribed,
          (mc.id IS NOT NULL) AS has_personal_cred
        FROM assets a
        JOIN users u ON u.id = a.owner_id
        LEFT JOIN assets ls ON ls.id = a.linked_skill_id
        LEFT JOIN LATERAL (
          SELECT av.version, av.sha256, av.has_scripts, av.manifest
          FROM asset_versions av WHERE av.asset_id = a.id ORDER BY av.created_at DESC LIMIT 1
        ) v ON TRUE
        LEFT JOIN user_subscriptions s ON s.asset_id = a.id AND s.user_id = $1
        LEFT JOIN mcp_credentials mc ON mc.asset_id = a.id AND mc.scope = 'per_user' AND mc.user_id = $1
        WHERE a.id = $2 OR a.slug = $2
        `,
        [auth.user.id, req.params.id],
      );
      const row = res.rows[0];
      if (!row || !canViewAsset(row, auth.user.id, auth.user.role)) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在或无访问权限' });
      }

      const versRes = await pool.query<{
        id: string;
        asset_id: string;
        version: string;
        storage_key: string | null;
        sha256: string;
        size_bytes: string;
        has_scripts: boolean;
        manifest: AssetManifest;
        changelog: string;
        created_at: Date;
      }>('SELECT * FROM asset_versions WHERE asset_id = $1 ORDER BY created_at DESC', [row.id]);

      const sharedRes = await pool.query("SELECT id FROM mcp_credentials WHERE asset_id = $1 AND scope = 'shared'", [
        row.id,
      ]);

      let contentPreview: string | null = null;
      const latestVer = versRes.rows[0];
      if (latestVer?.storage_key) {
        const blobPath = path.join(config.blobsDir, latestVer.storage_key);
        if (
          fs.existsSync(blobPath) &&
          Number(latestVer.size_bytes) <= 262_144 &&
          /\.(md|txt|json|yml|yaml|cmd|bat|ps1|sh|js|ts|py)$/i.test(latestVer.storage_key)
        ) {
          contentPreview = fs.readFileSync(blobPath, 'utf8');
        }
      }

      return reply.send({
        asset: mapAssetRow(row),
        hasSharedCredential: sharedRes.rows.length > 0,
        contentPreview,
        versions: versRes.rows.map((v) => ({
          id: v.id,
          assetId: v.asset_id,
          version: v.version,
          storageKey: v.storage_key,
          sha256: v.sha256,
          sizeBytes: Number(v.size_bytes),
          hasScripts: v.has_scripts,
          manifest: v.manifest,
          changelog: v.changelog,
          createdAt: iso(v.created_at),
        })),
      });
    },
  );

  app.post('/api/v1/assets', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const fields: Record<string, string> = {};
    let fileBuffer: Buffer | undefined;
    let uploadedFilename = '';

    if (req.isMultipart()) {
      for await (const part of req.parts()) {
        if (part.type === 'file') {
          uploadedFilename = part.filename || 'upload.bin';
          fileBuffer = await part.toBuffer();
        } else {
          fields[part.fieldname] = String(part.value ?? '');
        }
      }
    } else {
      const body = (req.body || {}) as Record<string, unknown>;
      for (const [k, v] of Object.entries(body)) {
        fields[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }

    const type = fields.type as AssetType;
    if (!['skill', 'mcp_remote', 'mcp_local', 'cli'].includes(type)) {
      return reply.code(400).send({ error: 'INVALID_TYPE', message: '资产类型仅支持 skill / mcp_remote / mcp_local / cli' });
    }

    const slug = (fields.slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!SLUG_RE.test(slug)) {
      return reply.code(400).send({ error: 'INVALID_SLUG', message: '标识 slug 需为 2~63 位小写字母、数字或短横线' });
    }

    const exists = await pool.query('SELECT id FROM assets WHERE slug = $1', [slug]);
    if (exists.rows.length > 0) {
      return reply.code(409).send({ error: 'SLUG_EXISTS', message: `标识 "${slug}" 已存在` });
    }

    const name = (fields.name || slug).trim();
    const description = (fields.description || '').trim();
    const version = (fields.version || '1.0.0').trim();
    const changelog = (fields.changelog || '首次上传').trim();
    const requestedVis = (fields.visibility || 'private') as AssetVisibility;
    const submitForReview = fields.submitForReview === 'true' || requestedVis !== 'private';
    // Non-admin employees ALWAYS land in private until an admin approves publishing to team/official cloud market.
    const visibility: AssetVisibility = auth.user.role === 'admin' ? requestedVis : 'private';
    const trustLevel: AssetTrustLevel = auth.user.role === 'admin' ? 'verified' : 'unverified';
    const reviewStatus: AssetReviewStatus =
      auth.user.role === 'admin'
        ? visibility === 'private'
          ? 'none'
          : 'approved'
        : submitForReview
          ? 'pending'
          : 'none';
    const rawDispatchMode = fields.dispatchMode as AssetDispatchMode | undefined;
    let dispatchMode: AssetDispatchMode = 'none';
    let dispatchUserIds: string[] = [];
    if (auth.user.role === 'admin') {
      if (rawDispatchMode === 'all' || rawDispatchMode === 'selected' || rawDispatchMode === 'none') {
        dispatchMode = rawDispatchMode;
      } else {
        dispatchMode = visibility === 'official' || visibility === 'team' ? 'all' : 'none';
      }
      if (dispatchMode === 'selected' && fields.dispatchUserIds) {
        try {
          const parsed = JSON.parse(fields.dispatchUserIds);
          if (Array.isArray(parsed)) dispatchUserIds = [...new Set(parsed.map(String).filter(Boolean))];
        } catch {
          // ignore malformed array
        }
      }
    }
    const linkedSkillId = fields.linkedSkillId?.trim() || null;

    let manifest: Record<string, unknown> = {};
    if (fields.manifest) {
      try {
        manifest = JSON.parse(fields.manifest);
      } catch {
        return reply.code(400).send({ error: 'INVALID_MANIFEST', message: 'manifest JSON 格式错误' });
      }
    }

    let storageKey: string | null = null;
    let payloadBuf: Buffer;
    let hasScripts = false;

    if (fileBuffer && fileBuffer.length > 0) {
      const safeExt = path.extname(uploadedFilename).replace(/[^a-zA-Z0-9.]/g, '') || '.bin';
      storageKey = `${type}/${slug}-${version}-${Date.now()}${safeExt}`;
      const fullPath = path.join(config.blobsDir, storageKey);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, fileBuffer);
      payloadBuf = fileBuffer;
      hasScripts = detectHasScripts(type, uploadedFilename, fileBuffer);

      if (type === 'cli') {
        const commandName = String(manifest.commandName || slug);
        const installKind =
          safeExt === '.zip'
            ? 'zip'
            : safeExt === '.cmd' || safeExt === '.bat'
              ? 'cmd-script'
              : safeExt === '.js' || safeExt === '.mjs'
                ? 'node-script'
                : 'binary';
        manifest = {
          ...manifest,
          commandName,
          platforms: {
            ...((manifest.platforms as Record<string, unknown>) || {}),
            'win32-x64': {
              filename: uploadedFilename || `${commandName}${safeExt}`,
              entry: uploadedFilename || `${commandName}${safeExt}`,
              installKind,
              sha256: sha256Hex(payloadBuf),
            },
          },
        };
      } else if (type === 'skill') {
        manifest = {
          entryFile: uploadedFilename || 'SKILL.md',
          ...manifest,
          ...(safeExt === '.md' ? { skillMarkdown: fileBuffer.toString('utf8') } : {}),
        };
      }
    } else if (type === 'skill') {
      const markdown = fields.skillMarkdown || String(manifest.skillMarkdown || '');
      if (!markdown.trim()) {
        return reply.code(400).send({ error: 'MISSING_CONTENT', message: '请上传 Skill 文件或填写 SKILL.md 内容' });
      }
      storageKey = `skill/${slug}-${version}-${Date.now()}.md`;
      const fullPath = path.join(config.blobsDir, storageKey);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, markdown, 'utf8');
      payloadBuf = Buffer.from(markdown, 'utf8');
      manifest = { entryFile: 'SKILL.md', ...manifest, skillMarkdown: markdown };
    } else {
      if (type === 'mcp_remote' && !manifest.upstreamUrl) {
        return reply.code(400).send({ error: 'MISSING_URL', message: '远程 MCP 必须填写 upstreamUrl' });
      }
      if (type === 'mcp_local' && !manifest.command) {
        return reply.code(400).send({ error: 'MISSING_COMMAND', message: '本地 stdio MCP 必须填写 command' });
      }
      hasScripts = type === 'mcp_local';
      payloadBuf = Buffer.from(JSON.stringify(manifest), 'utf8');
    }

    const digest = sha256Hex(payloadBuf);
    const assetId = randomId('ast');
    const versionId = randomId('ver');

    await pool.query(
      `INSERT INTO assets (id, type, slug, name, description, owner_id, visibility, trust_level, review_status, review_note, dispatch_mode, dispatch_user_ids, dispatch_revision, linked_skill_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '', $10, $11::jsonb, 1, $12)`,
      [
        assetId,
        type,
        slug,
        name,
        description,
        auth.user.id,
        visibility,
        trustLevel,
        reviewStatus,
        dispatchMode,
        JSON.stringify(dispatchUserIds),
        linkedSkillId,
      ],
    );

    await pool.query(
      `INSERT INTO asset_versions (id, asset_id, version, storage_key, sha256, size_bytes, has_scripts, manifest, changelog)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
      [versionId, assetId, version, storageKey, digest, payloadBuf.length, hasScripts, JSON.stringify(manifest), changelog],
    );

    if (type === 'mcp_remote' && fields.sharedCredentials) {
      try {
        const parsedCred = JSON.parse(fields.sharedCredentials) as Record<string, string>;
        if (Object.keys(parsedCred).length > 0) {
          await pool.query(
            `INSERT INTO mcp_credentials (id, asset_id, scope, user_id, encrypted_payload)
             VALUES ($1, $2, 'shared', NULL, $3)`,
            [randomId('crd'), assetId, encryptSecret(JSON.stringify(parsedCred), config.masterKey)],
          );
        }
      } catch {
        // ignore invalid optional sharedCredentials
      }
    }

    await pool.query(
      `INSERT INTO user_subscriptions (user_id, asset_id, enabled) VALUES ($1, $2, TRUE)
       ON CONFLICT (user_id, asset_id) DO UPDATE SET enabled = TRUE, updated_at = NOW()`,
      [auth.user.id, assetId],
    );

    if (linkedSkillId) {
      await pool.query(
        `INSERT INTO user_subscriptions (user_id, asset_id, enabled) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING`,
        [auth.user.id, linkedSkillId],
      );
    }

    await writeAudit(pool, {
      userId: auth.user.id,
      username: auth.user.username,
      assetId,
      assetSlug: slug,
      eventType: 'asset_upload',
      meta: { type, version, visibility, dispatchMode, dispatchUserIdsCount: dispatchUserIds.length, hasScripts, sha256: digest },
    });

    const sigTargets =
      dispatchMode === 'all'
        ? 'all'
        : dispatchMode === 'selected'
          ? [...new Set([auth.user.id, ...dispatchUserIds])]
          : [auth.user.id];
    const sig = publishSyncSignal({
      targetUserIds: sigTargets,
      reason: dispatchMode !== 'none' ? 'dispatch' : 'asset_update',
      assetId,
      assetSlug: slug,
      assetName: name,
      assetType: type,
      message: dispatchMode !== 'none' ? `收到管理员新下发：${name}` : `新上传能力已同步：${name}`,
    });

    return reply.code(201).send({
      id: assetId,
      slug,
      version,
      sha256: digest,
      visibility,
      trustLevel,
      reviewStatus,
      dispatchMode,
      dispatchUserIds,
      notifiedClients: sig.notifiedClients,
    });
  });

  // Update an existing Skill / MCP content & publish a new version + instant client update signal
  app.put<{
    Params: { id: string };
    Body: {
      name?: string;
      description?: string;
      version?: string;
      changelog?: string;
      skillMarkdown?: string;
      manifest?: Record<string, unknown>;
    };
  }>('/api/v1/assets/:id', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const res = await pool.query<{
      id: string;
      type: AssetType;
      slug: string;
      name: string;
      description: string;
      owner_id: string;
      dispatch_mode: AssetDispatchMode;
      dispatch_user_ids: string[] | null;
    }>('SELECT id, type, slug, name, description, owner_id, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1 OR slug = $1', [
      req.params.id,
    ]);
    const asset = res.rows[0];
    if (!asset) return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在' });
    if (auth.user.role !== 'admin' && asset.owner_id !== auth.user.id) {
      return reply.code(403).send({ error: 'FORBIDDEN', message: '仅上传者或管理员可更新' });
    }

    const body = req.body || {};
    const nextName = body.name !== undefined ? String(body.name).trim() || asset.name : asset.name;
    const nextDesc = body.description !== undefined ? String(body.description).trim() : asset.description;
    const changelog = String(body.changelog || '内容更新').trim();

    const latestVerRes = await pool.query<{
      version: string;
      storage_key: string | null;
      has_scripts: boolean;
      manifest: Record<string, unknown>;
    }>('SELECT version, storage_key, has_scripts, manifest FROM asset_versions WHERE asset_id = $1 ORDER BY created_at DESC LIMIT 1', [
      asset.id,
    ]);
    const latestVer = latestVerRes.rows[0];

    const autoBump = (v: string): string => {
      const m = v.match(/^(\d+)\.(\d+)\.(\d+)$/);
      return m ? `${m[1]}.${m[2]}.${Number(m[3]) + 1}` : `${v}-${Date.now().toString().slice(-4)}`;
    };
    let nextVersion = String(body.version || '').trim() || autoBump(latestVer?.version || '1.0.0');
    const verConflict = await pool.query('SELECT id FROM asset_versions WHERE asset_id = $1 AND version = $2', [
      asset.id,
      nextVersion,
    ]);
    if (verConflict.rows.length > 0) {
      nextVersion = autoBump(nextVersion);
    }

    let nextStorageKey = latestVer?.storage_key || null;
    let nextManifest: Record<string, unknown> = { ...(latestVer?.manifest || {}), ...(body.manifest || {}) };
    let payloadBuf: Buffer;

    if (asset.type === 'skill' && typeof body.skillMarkdown === 'string' && body.skillMarkdown.trim()) {
      const markdown = body.skillMarkdown;
      nextStorageKey = `skill/${asset.slug}-${nextVersion}-${Date.now()}.md`;
      const fullPath = path.join(config.blobsDir, nextStorageKey);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, markdown, 'utf8');
      payloadBuf = Buffer.from(markdown, 'utf8');
      nextManifest = { ...nextManifest, entryFile: 'SKILL.md', skillMarkdown: markdown };
    } else {
      payloadBuf = Buffer.from(JSON.stringify(nextManifest), 'utf8');
    }

    const digest = sha256Hex(payloadBuf);
    await pool.query(
      `INSERT INTO asset_versions (id, asset_id, version, storage_key, sha256, size_bytes, has_scripts, manifest, changelog)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
      [
        randomId('ver'),
        asset.id,
        nextVersion,
        nextStorageKey,
        digest,
        payloadBuf.length,
        Boolean(latestVer?.has_scripts),
        JSON.stringify(nextManifest),
        changelog,
      ],
    );

    await pool.query(
      'UPDATE assets SET name = $1, description = $2, dispatch_revision = dispatch_revision + 1, updated_at = NOW() WHERE id = $3',
      [nextName, nextDesc, asset.id],
    );

    const targets = computeSignalTargets(
      asset.dispatch_mode,
      Array.isArray(asset.dispatch_user_ids) ? asset.dispatch_user_ids : [],
      asset.dispatch_mode,
      Array.isArray(asset.dispatch_user_ids) ? asset.dispatch_user_ids : [],
      [asset.owner_id],
    );
    const sig = publishSyncSignal({
      targetUserIds: targets,
      reason: 'asset_update',
      assetId: asset.id,
      assetSlug: asset.slug,
      assetName: nextName,
      assetType: asset.type,
      message: `「${nextName}」已发布更新 v${nextVersion}，客户端正在自动拉取安装`,
    });

    await writeAudit(pool, {
      userId: auth.user.id,
      username: auth.user.username,
      assetId: asset.id,
      assetSlug: asset.slug,
      eventType: 'asset_upload',
      meta: { action: 'update_version', version: nextVersion, notifiedClients: sig.notifiedClients },
    });

    return reply.send({ ok: true, id: asset.id, version: nextVersion, sha256: digest, notifiedClients: sig.notifiedClients });
  });

  // Admin dispatch controller: choose 'all' | 'selected' (with user IDs) | 'none' and push real-time SSE signal!
  app.put<{
    Params: { id: string };
    Body: {
      dispatchMode: AssetDispatchMode;
      dispatchUserIds?: string[];
    };
  }>('/api/v1/admin/assets/:id/dispatch', { preHandler: requireAdmin(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const res = await pool.query<{
      id: string;
      type: AssetType;
      slug: string;
      name: string;
      visibility: AssetVisibility;
      trust_level: AssetTrustLevel;
      review_status: AssetReviewStatus | null;
      dispatch_mode: AssetDispatchMode | null;
      dispatch_user_ids: string[] | null;
    }>('SELECT id, type, slug, name, visibility, trust_level, review_status, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1 OR slug = $1', [
      req.params.id,
    ]);
    const asset = res.rows[0];
    if (!asset) return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在' });

    const nextMode: AssetDispatchMode =
      req.body?.dispatchMode === 'all' || req.body?.dispatchMode === 'selected' ? req.body.dispatchMode : 'none';
    const nextUserIds =
      nextMode === 'selected' && Array.isArray(req.body?.dispatchUserIds)
        ? [...new Set(req.body.dispatchUserIds.map(String).filter(Boolean))]
        : [];

    if (nextMode === 'selected' && nextUserIds.length === 0) {
      return reply.code(400).send({ error: 'EMPTY_TARGETS', message: '选择指定人员下发时，请至少勾选 1 名员工' });
    }

    const oldMode = (asset.dispatch_mode || 'none') as AssetDispatchMode;
    const oldUserIds = Array.isArray(asset.dispatch_user_ids) ? asset.dispatch_user_ids : [];

    const nextTrust: AssetTrustLevel = nextMode !== 'none' ? 'verified' : asset.trust_level;
    const nextReview: AssetReviewStatus = nextMode !== 'none' ? 'approved' : asset.review_status || 'none';
    const nextVis: AssetVisibility =
      nextMode === 'all' ? 'official' : nextMode === 'selected' ? 'team' : asset.visibility === 'official' ? 'team' : asset.visibility;

    await pool.query(
      `UPDATE assets
       SET dispatch_mode = $1,
           dispatch_user_ids = $2::jsonb,
           dispatch_revision = dispatch_revision + 1,
           trust_level = $3,
           review_status = $4,
           visibility = $5,
           updated_at = NOW()
       WHERE id = $6`,
      [nextMode, JSON.stringify(nextUserIds), nextTrust, nextReview, nextVis, asset.id],
    );

    const signalTargets = computeSignalTargets(oldMode, oldUserIds, nextMode, nextUserIds);
    const sig = publishSyncSignal({
      targetUserIds: signalTargets,
      reason: 'dispatch',
      assetId: asset.id,
      assetSlug: asset.slug,
      assetName: asset.name,
      assetType: asset.type,
      message:
        nextMode === 'all'
          ? `管理员已全员下发「${asset.name}」，客户端正在自动拉取安装`
          : nextMode === 'selected'
            ? `管理员已向指定员工下发「${asset.name}」，客户端正在自动拉取安装`
            : `管理员已停止下发「${asset.name}」，客户端正在同步更新`,
    });

    await writeAudit(pool, {
      userId: auth.user.id,
      username: auth.user.username,
      assetId: asset.id,
      assetSlug: asset.slug,
      eventType: 'asset_dispatch',
      meta: { oldMode, nextMode, targetCount: nextUserIds.length, notifiedClients: sig.notifiedClients },
    });

    return reply.send({
      ok: true,
      id: asset.id,
      dispatchMode: nextMode,
      dispatchUserIds: nextUserIds,
      revision: sig.revision,
      notifiedClients: sig.notifiedClients,
    });
  });

  // Admin manual push-update signal for an already dispatched Skill / MCP
  app.post<{ Params: { id: string } }>(
    '/api/v1/admin/assets/:id/push-signal',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{
        id: string;
        type: AssetType;
        slug: string;
        name: string;
        dispatch_mode: AssetDispatchMode | null;
        dispatch_user_ids: string[] | null;
      }>('SELECT id, type, slug, name, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1 OR slug = $1', [
        req.params.id,
      ]);
      const asset = res.rows[0];
      if (!asset) return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在' });

      const mode = (asset.dispatch_mode || 'none') as AssetDispatchMode;
      const userIds = Array.isArray(asset.dispatch_user_ids) ? asset.dispatch_user_ids : [];
      if (mode === 'none') {
        return reply.code(400).send({ error: 'NOT_DISPATCHED', message: '该能力尚未配置下发对象，请先点击「选择下发」' });
      }

      await pool.query('UPDATE assets SET dispatch_revision = dispatch_revision + 1, updated_at = NOW() WHERE id = $1', [
        asset.id,
      ]);

      const sig = publishSyncSignal({
        targetUserIds: mode === 'all' ? 'all' : userIds,
        reason: 'asset_update',
        assetId: asset.id,
        assetSlug: asset.slug,
        assetName: asset.name,
        assetType: asset.type,
        message: `管理员推送了「${asset.name}」的更新信号，客户端正在自动同步安装`,
      });

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        assetId: asset.id,
        assetSlug: asset.slug,
        eventType: 'asset_dispatch',
        meta: { action: 'push_signal', mode, notifiedClients: sig.notifiedClients },
      });

      return reply.send({ ok: true, revision: sig.revision, notifiedClients: sig.notifiedClients });
    },
  );

  // Employee submits an existing private asset for Admin review & cloud publication
  app.post<{ Params: { id: string } }>(
    '/api/v1/assets/:id/submit-review',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{ id: string; slug: string; owner_id: string }>(
        'SELECT id, slug, owner_id FROM assets WHERE id = $1 OR slug = $1',
        [req.params.id],
      );
      const asset = res.rows[0];
      if (!asset) return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在' });
      if (auth.user.role !== 'admin' && asset.owner_id !== auth.user.id) {
        return reply.code(403).send({ error: 'FORBIDDEN', message: '仅资产上传者可提交审核' });
      }
      await pool.query(
        "UPDATE assets SET review_status = 'pending', review_note = '', updated_at = NOW() WHERE id = $1",
        [asset.id],
      );
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        assetId: asset.id,
        assetSlug: asset.slug,
        eventType: 'asset_review',
        meta: { action: 'submit_review' },
      });
      return reply.send({ ok: true, id: asset.id, reviewStatus: 'pending' });
    },
  );

  app.post<{ Body: { assetId: string; enabled: boolean } }>(
    '/api/v1/subscriptions',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const { assetId, enabled } = req.body || {};
      const res = await pool.query<{
        id: string;
        type: AssetType;
        slug: string;
        name: string;
        owner_id: string;
        visibility: string;
        dispatch_mode: string | null;
        dispatch_user_ids: string[] | null;
        linked_skill_id: string | null;
      }>('SELECT id, type, slug, name, owner_id, visibility, dispatch_mode, dispatch_user_ids, linked_skill_id FROM assets WHERE id = $1 OR slug = $1', [assetId]);
      const asset = res.rows[0];
      if (!asset || !canViewAsset(asset, auth.user.id, auth.user.role)) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在或无权订阅' });
      }

      await pool.query(
        `INSERT INTO user_subscriptions (user_id, asset_id, enabled)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, asset_id) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = NOW()`,
        [auth.user.id, asset.id, Boolean(enabled)],
      );

      if (enabled && asset.linked_skill_id) {
        await pool.query(
          `INSERT INTO user_subscriptions (user_id, asset_id, enabled)
           VALUES ($1, $2, TRUE)
           ON CONFLICT (user_id, asset_id) DO UPDATE SET enabled = TRUE, updated_at = NOW()`,
          [auth.user.id, asset.linked_skill_id],
        );
      }

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        assetId: asset.id,
        assetSlug: asset.slug,
        eventType: 'asset_subscribe',
        meta: { enabled: Boolean(enabled) },
      });

      publishSyncSignal({
        targetUserIds: [auth.user.id],
        reason: 'dispatch',
        assetId: asset.id,
        assetSlug: asset.slug,
        assetName: asset.name,
        assetType: asset.type,
        message: enabled ? `已启用「${asset.name}」，客户端正在自动安装` : `已停用「${asset.name}」，客户端正在同步`,
      });

      return reply.send({ ok: true, assetId: asset.id, enabled: Boolean(enabled) });
    },
  );

  app.post<{ Params: { id: string }; Body: { scope?: 'shared' | 'per_user'; values: Record<string, string> } }>(
    '/api/v1/assets/:id/credentials',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{ id: string; type: string; owner_id: string; visibility: string; dispatch_mode: string | null; dispatch_user_ids: string[] | null }>(
        'SELECT id, type, owner_id, visibility, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1 OR slug = $1',
        [req.params.id],
      );
      const asset = res.rows[0];
      if (!asset || asset.type !== 'mcp_remote' || !canViewAsset(asset, auth.user.id, auth.user.role)) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: '远程 MCP 资产不存在' });
      }

      const scope = req.body?.scope === 'shared' ? 'shared' : 'per_user';
      if (scope === 'shared' && auth.user.role !== 'admin' && asset.owner_id !== auth.user.id) {
        return reply.code(403).send({ error: 'FORBIDDEN', message: '仅资产上传者或管理员可更新公共凭证' });
      }

      const encrypted = encryptSecret(JSON.stringify(req.body?.values || {}), config.masterKey);
      if (scope === 'shared') {
        await pool.query("DELETE FROM mcp_credentials WHERE asset_id = $1 AND scope = 'shared'", [asset.id]);
        await pool.query(
          `INSERT INTO mcp_credentials (id, asset_id, scope, user_id, encrypted_payload) VALUES ($1, $2, 'shared', NULL, $3)`,
          [randomId('crd'), asset.id, encrypted],
        );
      } else {
        await pool.query("DELETE FROM mcp_credentials WHERE asset_id = $1 AND scope = 'per_user' AND user_id = $2", [
          asset.id,
          auth.user.id,
        ]);
        await pool.query(
          `INSERT INTO mcp_credentials (id, asset_id, scope, user_id, encrypted_payload) VALUES ($1, $2, 'per_user', $3, $4)`,
          [randomId('crd'), asset.id, auth.user.id, encrypted],
        );
      }

      return reply.send({ ok: true, scope });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/v1/assets/:id/download',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{ id: string; slug: string; owner_id: string; visibility: string; dispatch_mode: string | null; dispatch_user_ids: string[] | null }>(
        'SELECT id, slug, owner_id, visibility, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1 OR slug = $1',
        [req.params.id],
      );
      const asset = res.rows[0];
      if (!asset || !canViewAsset(asset, auth.user.id, auth.user.role)) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在或无权下载' });
      }

      const verRes = await pool.query<{ storage_key: string | null; sha256: string; version: string }>(
        'SELECT storage_key, sha256, version FROM asset_versions WHERE asset_id = $1 ORDER BY created_at DESC LIMIT 1',
        [asset.id],
      );
      const ver = verRes.rows[0];
      if (!ver?.storage_key) return reply.code(404).send({ error: 'NO_BLOB', message: '该资产无实体下载文件' });

      const fullPath = path.join(config.blobsDir, ver.storage_key);
      if (!fs.existsSync(fullPath)) return reply.code(404).send({ error: 'FILE_MISSING', message: '文件已丢失' });

      await pool.query('UPDATE assets SET download_count = download_count + 1 WHERE id = $1', [asset.id]);
      reply.header('X-Hanton-Sha256', ver.sha256);
      reply.header('X-Hanton-Version', ver.version);
      reply.header('Content-Disposition', `attachment; filename="${path.basename(ver.storage_key)}"`);
      return reply.send(fs.createReadStream(fullPath));
    },
  );

  app.patch<{
    Params: { id: string };
    Body: {
      visibility?: AssetVisibility;
      trustLevel?: AssetTrustLevel;
      reviewStatus?: AssetReviewStatus;
      reviewNote?: string;
      dispatchMode?: AssetDispatchMode;
      dispatchUserIds?: string[];
    };
  }>(
    '/api/v1/admin/assets/:id/review',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{
        id: string;
        type: AssetType;
        slug: string;
        name: string;
        owner_id: string;
        visibility: AssetVisibility;
        trust_level: AssetTrustLevel;
        review_status: AssetReviewStatus | null;
        review_note: string | null;
        dispatch_mode: AssetDispatchMode | null;
        dispatch_user_ids: string[] | null;
      }>(
        'SELECT id, type, slug, name, owner_id, visibility, trust_level, review_status, review_note, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1',
        [req.params.id],
      );
      const asset = res.rows[0];
      if (!asset) return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在' });

      const nextVis = req.body?.visibility || asset.visibility;
      const nextTrust = req.body?.trustLevel || asset.trust_level;
      let nextReview: AssetReviewStatus = req.body?.reviewStatus || asset.review_status || 'none';
      if (!req.body?.reviewStatus) {
        if (nextTrust === 'verified' && (nextVis === 'team' || nextVis === 'official')) nextReview = 'approved';
      }
      const nextNote = req.body?.reviewNote !== undefined ? String(req.body.reviewNote).trim() : asset.review_note || '';

      const oldDispatchMode = (asset.dispatch_mode || 'none') as AssetDispatchMode;
      const oldDispatchUsers = Array.isArray(asset.dispatch_user_ids) ? asset.dispatch_user_ids : [];
      let nextDispatchMode: AssetDispatchMode = req.body?.dispatchMode || oldDispatchMode;
      let nextDispatchUsers: string[] = Array.isArray(req.body?.dispatchUserIds)
        ? [...new Set(req.body.dispatchUserIds.map(String).filter(Boolean))]
        : oldDispatchUsers;
      if (nextReview === 'rejected' || nextVis === 'private') {
        nextDispatchMode = 'none';
        nextDispatchUsers = [];
      } else if (!req.body?.dispatchMode && nextReview === 'approved' && nextVis === 'official') {
        nextDispatchMode = 'all';
        nextDispatchUsers = [];
      }

      await pool.query(
        `UPDATE assets
         SET visibility = $1, trust_level = $2, review_status = $3, review_note = $4,
             dispatch_mode = $5, dispatch_user_ids = $6::jsonb, dispatch_revision = dispatch_revision + 1, updated_at = NOW()
         WHERE id = $7`,
        [nextVis, nextTrust, nextReview, nextNote, nextDispatchMode, JSON.stringify(nextDispatchUsers), asset.id],
      );

      const signalTargets = computeSignalTargets(
        oldDispatchMode,
        oldDispatchUsers,
        nextDispatchMode,
        nextDispatchUsers,
        [asset.owner_id],
      );
      const sig = publishSyncSignal({
        targetUserIds: signalTargets,
        reason: 'review_approved',
        assetId: asset.id,
        assetSlug: asset.slug,
        assetName: asset.name,
        assetType: asset.type,
        message:
          nextReview === 'approved' && nextDispatchMode !== 'none'
            ? `「${asset.name}」已审核通过并下发，客户端正在自动安装`
            : `「${asset.name}」审核状态已更新`,
      });

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        assetId: asset.id,
        assetSlug: asset.slug,
        eventType: 'asset_review',
        meta: {
          visibility: nextVis,
          trustLevel: nextTrust,
          reviewStatus: nextReview,
          reviewNote: nextNote,
          dispatchMode: nextDispatchMode,
          notifiedClients: sig.notifiedClients,
        },
      });
      return reply.send({
        ok: true,
        id: asset.id,
        visibility: nextVis,
        trustLevel: nextTrust,
        reviewStatus: nextReview,
        dispatchMode: nextDispatchMode,
        dispatchUserIds: nextDispatchUsers,
        notifiedClients: sig.notifiedClients,
      });
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/v1/assets/:id',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{
        id: string;
        type: AssetType;
        slug: string;
        name: string;
        owner_id: string;
        dispatch_mode: AssetDispatchMode | null;
        dispatch_user_ids: string[] | null;
      }>('SELECT id, type, slug, name, owner_id, dispatch_mode, dispatch_user_ids FROM assets WHERE id = $1', [
        req.params.id,
      ]);
      const asset = res.rows[0];
      if (!asset) return reply.code(404).send({ error: 'NOT_FOUND' });
      if (auth.user.role !== 'admin' && asset.owner_id !== auth.user.id) {
        return reply.code(403).send({ error: 'FORBIDDEN', message: '仅上传者或管理员可删除' });
      }
      await pool.query('DELETE FROM assets WHERE id = $1', [asset.id]);
      const targets = computeSignalTargets(
        asset.dispatch_mode || 'none',
        Array.isArray(asset.dispatch_user_ids) ? asset.dispatch_user_ids : [],
        'none',
        [],
        [asset.owner_id],
      );
      publishSyncSignal({
        targetUserIds: targets,
        reason: 'asset_deleted',
        assetId: asset.id,
        assetSlug: asset.slug,
        assetName: asset.name,
        assetType: asset.type,
        message: `能力「${asset.name}」已下架移除，客户端正在同步`,
      });
      return reply.send({ ok: true });
    },
  );
}
