export type UserRole = 'admin' | 'member';
export type UserStatus = 'active' | 'disabled';
export type ReleaseChannel = 'canary' | 'stable';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  dept: string;
  role: UserRole;
  status: UserStatus;
  releaseChannel: ReleaseChannel;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AllowedModelSpec {
  id: string;
  displayName?: string;
  input?: Array<'text' | 'image'>;
  reasoning?: boolean;
  modality?: 'chat' | 'image' | 'video';
}

export interface RelayBindingSummary {
  userId: string;
  relayBaseUrl: string;
  hasKey: boolean;
  keyHint: string;
  apiProtocol: 'openai-completions' | 'openai-responses';
  allowedModels: AllowedModelSpec[];
  allowedImageModels: AllowedModelSpec[];
  allowedVideoModels: AllowedModelSpec[];
  dailyQuotaUsd: number;
  monthlyQuotaUsd: number;
  todaySpendEstUsd: number;
  monthSpendEstUsd: number;
  updatedAt: string;
}

export interface SessionInfo {
  id: string;
  userId: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  lastIp: string;
  lastActiveAt: string;
  createdAt: string;
  revokedAt: string | null;
}

export type AssetType = 'skill' | 'mcp_remote' | 'mcp_local' | 'cli';
export type AssetVisibility = 'private' | 'team' | 'official';
export type AssetTrustLevel = 'unverified' | 'verified';
export type AssetReviewStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type AssetDispatchMode = 'all' | 'selected' | 'none';
export type McpCredentialScope = 'shared' | 'per_user';

export interface SkillManifest {
  entryFile: string;
  whenToUse?: string;
  tags?: string[];
  skillMarkdown?: string;
}

export interface McpRemoteManifest {
  upstreamUrl: string;
  transport: 'streamable-http' | 'sse';
  credentialScope: McpCredentialScope;
  credentialFields?: Array<{
    key: string;
    label: string;
    headerName?: string;
    prefix?: string;
    required?: boolean;
    placeholder?: string;
  }>;
  toolCallTimeoutMs?: number;
}

export interface McpLocalManifest {
  command: string;
  args: string[];
  envTemplate: Array<{
    key: string;
    label: string;
    required?: boolean;
    placeholder?: string;
  }>;
}

export interface CliManifest {
  commandName: string;
  platforms: Record<
    string,
    {
      filename: string;
      entry: string;
      installKind: 'binary' | 'cmd-script' | 'node-script' | 'zip';
      sha256?: string;
      downloadPath?: string;
    }
  >;
  usageHint?: string;
}

export type AssetManifest = SkillManifest | McpRemoteManifest | McpLocalManifest | CliManifest;

export interface AssetVersionRecord {
  id: string;
  assetId: string;
  version: string;
  storageKey: string | null;
  sha256: string;
  sizeBytes: number;
  hasScripts: boolean;
  manifest: AssetManifest;
  changelog: string;
  createdAt: string;
}

export interface AssetSummary {
  id: string;
  type: AssetType;
  slug: string;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  visibility: AssetVisibility;
  trustLevel: AssetTrustLevel;
  reviewStatus: AssetReviewStatus;
  reviewNote: string;
  dispatchMode: AssetDispatchMode;
  dispatchUserIds: string[];
  dispatchRevision: number;
  linkedSkillId: string | null;
  linkedSkillSlug: string | null;
  latestVersion: string;
  latestSha256: string;
  hasScripts: boolean;
  subscribed: boolean;
  hasPersonalCredential: boolean;
  downloadCount: number;
  latestManifest: AssetManifest;
  createdAt: string;
  updatedAt: string;
}

export interface RuntimeReleaseRecord {
  id: string;
  channel: ReleaseChannel;
  platform: 'win32-x64' | 'darwin-arm64' | 'linux-x64';
  runtimeVersion: string;
  dshUpstreamVersion: string;
  minShellVersion: string;
  tarballUrl: string;
  sha256: string;
  sizeBytes: number;
  notes: string;
  isActive: boolean;
  createdAt: string;
}

export interface BootstrapAssetItem {
  id: string;
  type: AssetType;
  slug: string;
  name: string;
  description: string;
  version: string;
  sha256: string;
  visibility: AssetVisibility;
  trustLevel: AssetTrustLevel;
  hasScripts: boolean;
  ownerId: string;
  ownerName: string;
  downloadUrl: string | null;
  mcpGatewayUrl: string | null;
  linkedSkillSlug: string | null;
  manifest: AssetManifest;
}

export interface SyncSignalEvent {
  revision: number;
  reason: 'dispatch' | 'asset_update' | 'review_approved' | 'relay_update' | 'asset_deleted';
  assetId?: string;
  assetSlug?: string;
  assetName?: string;
  assetType?: AssetType;
  message: string;
  ts: string;
}

export interface ClientBootstrapResponse {
  serverTime: string;
  syncSignalRevision?: number;
  hubUrl: string;
  user: UserProfile;
  shellUpdate: {
    latestVersion: string;
    feedUrl: string;
    forceUpdate: boolean;
  };
  runtimeRelease: RuntimeReleaseRecord | null;
  /** Zero-secret LLM configuration: points strictly to Hub anti-leak proxy */
  llmProxy: {
    providerId: string;
    displayName: string;
    api: 'openai-completions' | 'openai-responses';
    baseURL: string;
    models: AllowedModelSpec[];
  };
  /** Zero-secret Image & Video generation proxy endpoints + authorized model lists */
  mediaProxy?: {
    baseURL: string;
    imageModels: AllowedModelSpec[];
    videoModels: AllowedModelSpec[];
  };
  assets: BootstrapAssetItem[];
}

export interface AuditLogRecord {
  id: string;
  userId: string | null;
  username: string | null;
  assetId: string | null;
  assetSlug: string | null;
  eventType:
    | 'auth_login'
    | 'auth_logout'
    | 'auth_revoke'
    | 'llm_call'
    | 'media_image'
    | 'media_video'
    | 'mcp_call'
    | 'asset_upload'
    | 'asset_review'
    | 'asset_dispatch'
    | 'asset_subscribe'
    | 'runtime_release'
    | 'client_sync';
  status: 'ok' | 'error' | 'blocked';
  latencyMs: number;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface LoginRequest {
  username: string;
  password: string;
  deviceId: string;
  deviceName: string;
  platform: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  sessionId: string;
  user: UserProfile;
}
