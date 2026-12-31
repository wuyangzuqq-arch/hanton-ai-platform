import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type {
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
  row: { visibility: string; owner_id: string },
  userId: string,
  role: 'admin' | 'member',
): boolean {
  if (role === 'admin') return true;
  if (row.owner_id === userId) return true;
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
      `INSERT INTO assets (id, type, slug, name, description, owner_id, visibility, trust_level, review_status, review_note, linked_skill_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, '', $10)`,
      [assetId, type, slug, name, description, auth.user.id, visibility, trustLevel, reviewStatus, linkedSkillId],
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
      meta: { type, version, visibility, hasScripts, sha256: digest },
    });

    return reply.code(201).send({ id: assetId, slug, version, sha256: digest, visibility, trustLevel, reviewStatus });
  });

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
        slug: string;
        owner_id: string;
        visibility: string;
        linked_skill_id: string | null;
      }>('SELECT id, slug, owner_id, visibility, linked_skill_id FROM assets WHERE id = $1 OR slug = $1', [assetId]);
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

      return reply.send({ ok: true, assetId: asset.id, enabled: Boolean(enabled) });
    },
  );

  app.post<{ Params: { id: string }; Body: { scope?: 'shared' | 'per_user'; values: Record<string, string> } }>(
    '/api/v1/assets/:id/credentials',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{ id: string; type: string; owner_id: string; visibility: string }>(
        'SELECT id, type, owner_id, visibility FROM assets WHERE id = $1 OR slug = $1',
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
      const res = await pool.query<{ id: string; slug: string; owner_id: string; visibility: string }>(
        'SELECT id, slug, owner_id, visibility FROM assets WHERE id = $1 OR slug = $1',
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
    Body: { visibility?: AssetVisibility; trustLevel?: AssetTrustLevel; reviewStatus?: AssetReviewStatus; reviewNote?: string };
  }>(
    '/api/v1/admin/assets/:id/review',
    { preHandler: requireAdmin(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{
        id: string;
        slug: string;
        visibility: AssetVisibility;
        trust_level: AssetTrustLevel;
        review_status: AssetReviewStatus | null;
        review_note: string | null;
      }>('SELECT id, slug, visibility, trust_level, review_status, review_note FROM assets WHERE id = $1', [req.params.id]);
      const asset = res.rows[0];
      if (!asset) return reply.code(404).send({ error: 'NOT_FOUND', message: '资产不存在' });

      const nextVis = req.body?.visibility || asset.visibility;
      const nextTrust = req.body?.trustLevel || asset.trust_level;
      let nextReview: AssetReviewStatus = req.body?.reviewStatus || asset.review_status || 'none';
      if (!req.body?.reviewStatus) {
        if (nextTrust === 'verified' && (nextVis === 'team' || nextVis === 'official')) nextReview = 'approved';
      }
      const nextNote = req.body?.reviewNote !== undefined ? String(req.body.reviewNote).trim() : asset.review_note || '';

      await pool.query(
        'UPDATE assets SET visibility = $1, trust_level = $2, review_status = $3, review_note = $4, updated_at = NOW() WHERE id = $5',
        [nextVis, nextTrust, nextReview, nextNote, asset.id],
      );

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        assetId: asset.id,
        assetSlug: asset.slug,
        eventType: 'asset_review',
        meta: { visibility: nextVis, trustLevel: nextTrust, reviewStatus: nextReview, reviewNote: nextNote },
      });
      return reply.send({ ok: true, id: asset.id, visibility: nextVis, trustLevel: nextTrust, reviewStatus: nextReview });
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/v1/assets/:id',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const res = await pool.query<{ id: string; owner_id: string }>('SELECT id, owner_id FROM assets WHERE id = $1', [
        req.params.id,
      ]);
      const asset = res.rows[0];
      if (!asset) return reply.code(404).send({ error: 'NOT_FOUND' });
      if (auth.user.role !== 'admin' && asset.owner_id !== auth.user.id) {
        return reply.code(403).send({ error: 'FORBIDDEN', message: '仅上传者或管理员可删除' });
      }
      await pool.query('DELETE FROM assets WHERE id = $1', [asset.id]);
      return reply.send({ ok: true });
    },
  );
}
