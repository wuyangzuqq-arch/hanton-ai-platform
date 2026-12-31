import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

export interface HubConfig {
  port: number;
  host: string;
  publicUrl: string;
  databaseUrl: string;
  mcpGatewayInternalUrl: string;
  dataDir: string;
  blobsDir: string;
  webDistDir: string;
  masterKey: Buffer;
  jwtSecret: string;
  internalSecret: string;
  defaultRelayBaseUrl: string;
  defaultAdminUsername: string;
  defaultAdminPassword: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  latestShellVersion: string;
  shellUpdateFeedUrl: string;
}

function loadOrCreateSecretFile(filePath: string, byteLen = 32): string {
  if (fs.existsSync(filePath)) {
    return fs.readFileSync(filePath, 'utf8').trim();
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const generated = crypto.randomBytes(byteLen).toString('hex');
  fs.writeFileSync(filePath, generated + '\n', { mode: 0o600 });
  return generated;
}

export function loadConfig(): HubConfig {
  const dataDir = path.resolve(process.env.HANTON_DATA_DIR || path.join(process.cwd(), 'data'));
  const blobsDir = path.join(dataDir, 'blobs');
  fs.mkdirSync(blobsDir, { recursive: true });

  const masterKeyHex =
    process.env.HANTON_MASTER_KEY?.trim() || loadOrCreateSecretFile(path.join(dataDir, '.master.key'), 32);
  const masterKey = crypto.createHash('sha256').update(masterKeyHex).digest();

  const jwtSecret =
    process.env.HANTON_JWT_SECRET?.trim() || loadOrCreateSecretFile(path.join(dataDir, '.jwt.secret'), 32);
  const internalSecret =
    process.env.HANTON_INTERNAL_SECRET?.trim() || loadOrCreateSecretFile(path.join(dataDir, '.internal.secret'), 32);

  const port = Number(process.env.PORT || process.env.HUB_PORT || 18800);
  const host = process.env.HOST || '0.0.0.0';
  const publicUrl = (process.env.HANTON_PUBLIC_URL || `http://127.0.0.1:${port}`).replace(/\/+$/, '');
  const databaseUrl =
    process.env.DATABASE_URL?.trim() || 'postgresql://hanton_ai:hanton_ai_local@127.0.0.1:5432/hanton_ai_hub';

  const defaultWebDist = path.resolve(process.cwd(), '../../apps/hub-web/dist');
  const webDistDir = process.env.HANTON_WEB_DIST_DIR
    ? path.resolve(process.env.HANTON_WEB_DIST_DIR)
    : defaultWebDist;

  return {
    port,
    host,
    publicUrl,
    databaseUrl,
    mcpGatewayInternalUrl: (process.env.MCP_GATEWAY_URL || 'http://127.0.0.1:18801').replace(/\/+$/, ''),
    dataDir,
    blobsDir,
    webDistDir,
    masterKey,
    jwtSecret,
    internalSecret,
    defaultRelayBaseUrl: (process.env.DEFAULT_RELAY_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
    defaultAdminUsername: process.env.HANTON_ADMIN_USERNAME || 'admin',
    defaultAdminPassword:
      process.env.HANTON_ADMIN_PASSWORD?.trim() || loadOrCreateSecretFile(path.join(dataDir, '.admin.init.pass'), 12),
    // 7-day JWT checked live against PostgreSQL user_sessions.revoked_at + users.status on every call
    // (0ms instant kill-switch while eliminating idle-session "API 密钥无效" errors in long-running DSH!)
    accessTokenTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS || 7 * 24 * 60 * 60),
    refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30),
    latestShellVersion: process.env.LATEST_SHELL_VERSION || '1.0.0',
    shellUpdateFeedUrl: process.env.SHELL_UPDATE_FEED_URL || `${publicUrl}/releases/shell`,
  };
}
