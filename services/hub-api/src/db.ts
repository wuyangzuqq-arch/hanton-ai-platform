import path from 'node:path';
import fs from 'node:fs';
import pg from 'pg';
import type { AllowedModelSpec } from '@hanton/shared-types';
import type { HubConfig } from './config.js';
import { hashPassword, randomId, sha256Hex } from './security.js';

const { Pool } = pg;

export type DbPool = pg.Pool;

export const DEFAULT_MODELS: AllowedModelSpec[] = [];

export async function initDatabase(config: HubConfig): Promise<DbPool> {
  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  await pool.query('SELECT 1');

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      dept TEXT NOT NULL DEFAULT '汉顿团队',
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      release_channel TEXT NOT NULL DEFAULT 'stable',
      must_change_pwd BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_relay_bindings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      relay_base_url TEXT NOT NULL,
      relay_key_encrypted TEXT NOT NULL DEFAULT '',
      key_hint TEXT NOT NULL DEFAULT '',
      api_protocol TEXT NOT NULL DEFAULT 'openai-completions',
      allowed_models JSONB NOT NULL DEFAULT '[]'::jsonb,
      allowed_image_models JSONB NOT NULL DEFAULT '[]'::jsonb,
      allowed_video_models JSONB NOT NULL DEFAULT '[]'::jsonb,
      daily_quota_usd DOUBLE PRECISION NOT NULL DEFAULT 20.0,
      monthly_quota_usd DOUBLE PRECISION NOT NULL DEFAULT 200.0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE user_relay_bindings ADD COLUMN IF NOT EXISTS allowed_image_models JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE user_relay_bindings ADD COLUMN IF NOT EXISTS allowed_video_models JSONB NOT NULL DEFAULT '[]'::jsonb;

    CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL DEFAULT 'Windows PC',
      platform TEXT NOT NULL DEFAULT 'win32-x64',
      refresh_token_hash TEXT NOT NULL,
      last_ip TEXT NOT NULL DEFAULT '',
      last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions(refresh_token_hash);

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      owner_id TEXT NOT NULL REFERENCES users(id),
      visibility TEXT NOT NULL DEFAULT 'private',
      trust_level TEXT NOT NULL DEFAULT 'unverified',
      review_status TEXT NOT NULL DEFAULT 'none',
      review_note TEXT NOT NULL DEFAULT '',
      dispatch_mode TEXT NOT NULL DEFAULT 'none',
      dispatch_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
      dispatch_revision INTEGER NOT NULL DEFAULT 1,
      linked_skill_id TEXT REFERENCES assets(id) ON DELETE SET NULL,
      download_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE assets ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'none';
    ALTER TABLE assets ADD COLUMN IF NOT EXISTS review_note TEXT NOT NULL DEFAULT '';
    ALTER TABLE assets ADD COLUMN IF NOT EXISTS dispatch_mode TEXT NOT NULL DEFAULT 'legacy';
    ALTER TABLE assets ADD COLUMN IF NOT EXISTS dispatch_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE assets ADD COLUMN IF NOT EXISTS dispatch_revision INTEGER NOT NULL DEFAULT 1;
    UPDATE assets SET review_status = 'approved' WHERE trust_level = 'verified' AND review_status = 'none' AND visibility IN ('team', 'official');
    UPDATE assets SET dispatch_mode = CASE
      WHEN trust_level = 'verified' AND visibility IN ('official', 'team') THEN 'all'
      ELSE 'none'
    END WHERE dispatch_mode = 'legacy';
    ALTER TABLE assets ALTER COLUMN dispatch_mode SET DEFAULT 'none';
    CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(type);
    CREATE INDEX IF NOT EXISTS idx_assets_owner ON assets(owner_id);
    CREATE INDEX IF NOT EXISTS idx_assets_review ON assets(review_status);
    CREATE INDEX IF NOT EXISTS idx_assets_dispatch ON assets(dispatch_mode);

    CREATE TABLE IF NOT EXISTS asset_versions (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      version TEXT NOT NULL,
      storage_key TEXT,
      sha256 TEXT NOT NULL,
      size_bytes BIGINT NOT NULL DEFAULT 0,
      has_scripts BOOLEAN NOT NULL DEFAULT FALSE,
      manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
      changelog TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(asset_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_versions_asset ON asset_versions(asset_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      pinned_version TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, asset_id)
    );

    CREATE TABLE IF NOT EXISTS mcp_credentials (
      id TEXT PRIMARY KEY,
      asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
      scope TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      encrypted_payload TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_mcp_cred_lookup ON mcp_credentials(asset_id, scope, user_id);

    CREATE TABLE IF NOT EXISTS runtime_releases (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'win32-x64',
      runtime_version TEXT NOT NULL,
      dsh_upstream_version TEXT NOT NULL,
      min_shell_version TEXT NOT NULL DEFAULT '1.0.0',
      storage_key TEXT,
      external_url TEXT,
      sha256 TEXT NOT NULL,
      size_bytes BIGINT NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      is_active BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_releases_channel ON runtime_releases(channel, platform, is_active);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      username TEXT,
      asset_id TEXT,
      asset_slug TEXT,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ok',
      latency_ms INTEGER NOT NULL DEFAULT 0,
      cost_est_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
      meta JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_user_event ON audit_logs(user_id, event_type, created_at);

    CREATE TABLE IF NOT EXISTS web_tickets (
      ticket_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      expires_at BIGINT NOT NULL
    );
  `);

  await seedInitialData(pool, config);
  return pool;
}

async function seedInitialData(pool: DbPool, config: HubConfig): Promise<void> {
  const existing = await pool.query<{ id: string }>('SELECT id FROM users WHERE username = $1', [
    config.defaultAdminUsername,
  ]);

  let adminId = existing.rows[0]?.id;
  if (!adminId) {
    adminId = randomId('usr');
    await pool.query(
      `INSERT INTO users (id, username, password_hash, display_name, dept, role, status, release_channel, must_change_pwd)
       VALUES ($1, $2, $3, $4, $5, 'admin', 'active', 'canary', FALSE)`,
      [adminId, config.defaultAdminUsername, hashPassword(config.defaultAdminPassword), '汉顿管理员', '平台管理'],
    );
    await pool.query(
      `INSERT INTO user_relay_bindings (user_id, relay_base_url, relay_key_encrypted, key_hint, api_protocol, allowed_models, daily_quota_usd, monthly_quota_usd)
       VALUES ($1, $2, '', '', 'openai-completions', $3::jsonb, 50.0, 500.0)`,
      [adminId, config.defaultRelayBaseUrl, JSON.stringify(DEFAULT_MODELS)],
    );
  }

  const assetCountRes = await pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM assets');
  if (Number(assetCountRes.rows[0]?.cnt || 0) === 0) {
    const welcomeSkillMd = `---
name: hanton-workplace-guide
description: 汉顿智能AI平台官方工作流规范：指导 Agent 如何结合团队 Skill、云端 MCP 与内部 CLI 高效完成日常任务。
---

# 汉顿智能AI平台工作流规范

1. 执行任务前先检查当前工作区已挂载的团队 Skill 与云端 MCP 工具。
2. 遇到需要整理报表、商品资料或内部文档时，优先输出结构化 Markdown 表格与可执行结论。
3. 严禁在对话或代码仓库中输出任何凭证、Token 或内部服务器密码。
4. 若你编写了可复用的工作流 Skill，可使用内置工具一键上传到汉顿能力市场供团队复用。
`;

    const skillBlobKey = `skills/hanton-workplace-guide-1.0.0.md`;
    const skillFullPath = path.join(config.blobsDir, skillBlobKey);
    fs.mkdirSync(path.dirname(skillFullPath), { recursive: true });
    fs.writeFileSync(skillFullPath, welcomeSkillMd, 'utf8');
    const skillBuf = Buffer.from(welcomeSkillMd, 'utf8');
    const skillId = randomId('ast');

    await pool.query(
      `INSERT INTO assets (id, type, slug, name, description, owner_id, visibility, trust_level)
       VALUES ($1, 'skill', 'hanton-workplace-guide', '汉顿团队工作流规范', '官方内置示例 Skill：规范 Agent 执行流程与数据脱敏要求。', $2, 'official', 'verified')`,
      [skillId, adminId],
    );
    await pool.query(
      `INSERT INTO asset_versions (id, asset_id, version, storage_key, sha256, size_bytes, has_scripts, manifest, changelog)
       VALUES ($1, $2, '1.0.0', $3, $4, $5, FALSE, $6::jsonb, '初始化官方示例 Skill')`,
      [
        randomId('ver'),
        skillId,
        skillBlobKey,
        sha256Hex(skillBuf),
        skillBuf.length,
        JSON.stringify({
          entryFile: 'SKILL.md',
          whenToUse: '处理汉顿内部业务、整理文档或团队协作时启用',
          tags: ['官方', '规范'],
          skillMarkdown: welcomeSkillMd,
        }),
      ],
    );
    await pool.query(
      `INSERT INTO user_subscriptions (user_id, asset_id, enabled) VALUES ($1, $2, TRUE) ON CONFLICT DO NOTHING`,
      [adminId, skillId],
    );

    const cliSkillMd = `---
name: hanton-env-check-cli-guide
description: 使用团队内置 hanton-check CLI 快速检测 Windows 员工端到汉顿智能AI平台云端网关的连通性。
---

# hanton-check CLI 使用说明

在终端执行 \`hanton-check\` 即可检测当前员工终端到汉顿智能AI平台云端网关的状态与环境变量。
`;
    const cliSkillBlobKey = `skills/hanton-env-check-cli-guide-1.0.0.md`;
    const cliSkillPath = path.join(config.blobsDir, cliSkillBlobKey);
    fs.writeFileSync(cliSkillPath, cliSkillMd, 'utf8');
    const cliSkillBuf = Buffer.from(cliSkillMd, 'utf8');
    const cliSkillId = randomId('ast');

    await pool.query(
      `INSERT INTO assets (id, type, slug, name, description, owner_id, visibility, trust_level)
       VALUES ($1, 'skill', 'hanton-env-check-cli-guide', 'hanton-check CLI 配套说明', '配合 hanton-check 命令行工具自动加载的调用说明 Skill。', $2, 'official', 'verified')`,
      [cliSkillId, adminId],
    );
    await pool.query(
      `INSERT INTO asset_versions (id, asset_id, version, storage_key, sha256, size_bytes, has_scripts, manifest, changelog)
       VALUES ($1, $2, '1.0.0', $3, $4, $5, FALSE, $6::jsonb, '初始化 CLI 配套 Skill')`,
      [
        randomId('ver'),
        cliSkillId,
        cliSkillBlobKey,
        sha256Hex(cliSkillBuf),
        cliSkillBuf.length,
        JSON.stringify({
          entryFile: 'SKILL.md',
          tags: ['CLI配套', '诊断'],
          skillMarkdown: cliSkillMd,
        }),
      ],
    );

    const cliScript = `@echo off\r\necho [LEEHANTON] Hanton AI Platform CLI Check OK\r\necho Hub Endpoint: %HANTON_HUB_URL%\r\n`;
    const cliBlobKey = `cli/hanton-check-1.0.0.cmd`;
    const cliFullPath = path.join(config.blobsDir, cliBlobKey);
    fs.mkdirSync(path.dirname(cliFullPath), { recursive: true });
    fs.writeFileSync(cliFullPath, cliScript, 'utf8');
    const cliBuf = Buffer.from(cliScript, 'utf8');
    const cliId = randomId('ast');

    await pool.query(
      `INSERT INTO assets (id, type, slug, name, description, owner_id, visibility, trust_level, linked_skill_id)
       VALUES ($1, 'cli', 'hanton-check', '汉顿终端自检 CLI', '官方示例 Windows CLI 工具，订阅后自动安装到隔离目录并挂载配套 Skill。', $2, 'official', 'verified', $3)`,
      [cliId, adminId, cliSkillId],
    );
    await pool.query(
      `INSERT INTO asset_versions (id, asset_id, version, storage_key, sha256, size_bytes, has_scripts, manifest, changelog)
       VALUES ($1, $2, '1.0.0', $3, $4, $5, TRUE, $6::jsonb, '初始化官方 Windows CLI 示例')`,
      [
        randomId('ver'),
        cliId,
        cliBlobKey,
        sha256Hex(cliBuf),
        cliBuf.length,
        JSON.stringify({
          commandName: 'hanton-check',
          usageHint: 'hanton-check',
          platforms: {
            'win32-x64': {
              filename: 'hanton-check.cmd',
              entry: 'hanton-check.cmd',
              installKind: 'cmd-script',
              sha256: sha256Hex(cliBuf),
            },
          },
        }),
      ],
    );
  }
}

export async function writeAudit(
  pool: DbPool,
  entry: {
    userId?: string | null;
    username?: string | null;
    assetId?: string | null;
    assetSlug?: string | null;
    eventType: string;
    status?: 'ok' | 'error' | 'blocked';
    latencyMs?: number;
    costEstUsd?: number;
    meta?: Record<string, unknown>;
  },
): Promise<void> {
  await pool.query(
    `INSERT INTO audit_logs (id, user_id, username, asset_id, asset_slug, event_type, status, latency_ms, cost_est_usd, meta)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
    [
      randomId('aud'),
      entry.userId ?? null,
      entry.username ?? null,
      entry.assetId ?? null,
      entry.assetSlug ?? null,
      entry.eventType,
      entry.status ?? 'ok',
      entry.latencyMs ?? 0,
      entry.costEstUsd ?? 0,
      JSON.stringify(entry.meta ?? {}),
    ],
  );
}
