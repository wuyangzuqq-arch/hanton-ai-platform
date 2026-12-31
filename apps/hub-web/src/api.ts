import type {
  AllowedModelSpec,
  AssetDispatchMode,
  AssetReviewStatus,
  AssetSummary,
  AssetTrustLevel,
  AssetVisibility,
  AuditLogRecord,
  LoginResponse,
  RelayBindingSummary,
  ReleaseChannel,
  RuntimeReleaseRecord,
  UserProfile,
  UserRole,
  UserStatus,
} from '@hanton/shared-types';

const TOKEN_KEY = 'hanton_hub_access_token';
const REFRESH_KEY = 'hanton_hub_refresh_token';

export function getStoredToken(): string {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function saveTokens(accessToken: string, refreshToken?: string): void {
  localStorage.setItem(TOKEN_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res = await fetch(url, { ...init, headers });

  // Attempt transparent refresh once on 401
  if (res.status === 401) {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (refreshToken && !url.includes('/auth/')) {
      const rRes = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (rRes.ok) {
        const refreshed = (await rRes.json()) as LoginResponse;
        saveTokens(refreshed.accessToken, refreshed.refreshToken);
        headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
        res = await fetch(url, { ...init, headers });
      } else {
        clearTokens();
      }
    }
  }

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(err.message || err.error || `请求失败 (${res.status})`);
  }
  return (await res.json()) as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username,
        password,
        deviceId: `web-${navigator.userAgent.slice(0, 24)}`,
        deviceName: 'Web 浏览器后台',
        platform: 'web',
      }),
    }),
  exchangeTicket: (ticket: string) =>
    request<{ accessToken: string; user: UserProfile }>('/api/v1/auth/exchange-ticket', {
      method: 'POST',
      body: JSON.stringify({ ticket }),
    }),
  me: () => request<{ user: UserProfile }>('/api/v1/auth/me'),
  logout: () => request('/api/v1/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  listAssets: (params: { type?: string; q?: string; visibility?: string; reviewStatus?: string; mine?: boolean } = {}) => {
    const sp = new URLSearchParams();
    if (params.type && params.type !== 'all') sp.set('type', params.type);
    if (params.q) sp.set('q', params.q);
    if (params.visibility && params.visibility !== 'all') sp.set('visibility', params.visibility);
    if (params.reviewStatus && params.reviewStatus !== 'all') sp.set('reviewStatus', params.reviewStatus);
    if (params.mine) sp.set('mine', 'true');
    const qs = sp.toString();
    return request<{ assets: AssetSummary[] }>(`/api/v1/assets${qs ? '?' + qs : ''}`);
  },

  getAssetDetail: (id: string) =>
    request<{
      asset: AssetSummary;
      hasSharedCredential: boolean;
      contentPreview: string | null;
      versions: Array<{ id: string; version: string; sha256: string; sizeBytes: number; changelog: string; createdAt: string }>;
    }>(`/api/v1/assets/${encodeURIComponent(id)}`),

  createAssetForm: (form: FormData) =>
    request<{ id: string; slug: string; version: string; notifiedClients?: number }>('/api/v1/assets', {
      method: 'POST',
      body: form,
    }),

  updateAsset: (
    assetId: string,
    payload: {
      name?: string;
      description?: string;
      version?: string;
      changelog?: string;
      skillMarkdown?: string;
      manifest?: Record<string, unknown>;
    },
  ) =>
    request<{ ok: boolean; id: string; version: string; notifiedClients: number }>(
      '/api/v1/assets/' + encodeURIComponent(assetId),
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  dispatchAsset: (
    assetId: string,
    payload: {
      dispatchMode: AssetDispatchMode;
      dispatchUserIds?: string[];
    },
  ) =>
    request<{ ok: boolean; dispatchMode: AssetDispatchMode; dispatchUserIds: string[]; revision: number; notifiedClients: number }>(
      '/api/v1/admin/assets/' + encodeURIComponent(assetId) + '/dispatch',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
    ),

  pushAssetSignal: (assetId: string) =>
    request<{ ok: boolean; revision: number; notifiedClients: number }>(
      '/api/v1/admin/assets/' + encodeURIComponent(assetId) + '/push-signal',
      { method: 'POST' },
    ),

  toggleSubscription: (assetId: string, enabled: boolean) =>
    request<{ ok: boolean }>('/api/v1/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ assetId, enabled }),
    }),

  saveMcpCredentials: (assetId: string, scope: 'shared' | 'per_user', values: Record<string, string>) =>
    request('/api/v1/assets/' + encodeURIComponent(assetId) + '/credentials', {
      method: 'POST',
      body: JSON.stringify({ scope, values }),
    }),

  submitAssetForReview: (assetId: string) =>
    request<{ ok: boolean; reviewStatus: AssetReviewStatus }>(
      '/api/v1/assets/' + encodeURIComponent(assetId) + '/submit-review',
      { method: 'POST' },
    ),

  reviewAsset: (
    assetId: string,
    payload: {
      visibility?: AssetVisibility;
      trustLevel?: AssetTrustLevel;
      reviewStatus?: AssetReviewStatus;
      reviewNote?: string;
      dispatchMode?: AssetDispatchMode;
      dispatchUserIds?: string[];
    },
  ) =>
    request<{ ok: boolean; notifiedClients?: number }>('/api/v1/admin/assets/' + encodeURIComponent(assetId) + '/review', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAsset: (assetId: string) =>
    request('/api/v1/assets/' + encodeURIComponent(assetId), { method: 'DELETE' }),

  adminOverview: () =>
    request<{
      usersTotal: number;
      usersActive: number;
      sessionsActive: number;
      assetsTotal: number;
      assetsPrivate: number;
      assetsUnverified: number;
      assetsPendingReview: number;
      llmCalls24h: number;
      mcpCalls24h: number;
      spend24hUsd: number;
    }>('/api/v1/admin/overview'),

  adminUsers: () =>
    request<{
      users: Array<{ user: UserProfile; activeSessions: number; relayBinding: RelayBindingSummary }>;
    }>('/api/v1/admin/users'),

  adminCreateUser: (payload: {
    username: string;
    password: string;
    displayName: string;
    dept: string;
    role: UserRole;
    releaseChannel: ReleaseChannel;
    mustChangePassword: boolean;
    relayBaseUrl: string;
    relayKey: string;
    allowedModels: AllowedModelSpec[];
    allowedImageModels?: AllowedModelSpec[];
    allowedVideoModels?: AllowedModelSpec[];
    dailyQuotaUsd: number;
    monthlyQuotaUsd: number;
  }) =>
    request('/api/v1/admin/users', { method: 'POST', body: JSON.stringify(payload) }),

  adminUpdateUser: (
    userId: string,
    payload: {
      displayName?: string;
      dept?: string;
      role?: UserRole;
      status?: UserStatus;
      releaseChannel?: ReleaseChannel;
      newPassword?: string;
    },
  ) =>
    request(`/api/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  adminFetchRelayModels: (payload: { relayBaseUrl?: string; relayKey?: string; userId?: string }) =>
    request<{ models: AllowedModelSpec[]; count: number }>('/api/v1/admin/relay/fetch-models', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  adminUpdateRelay: (
    userId: string,
    payload: {
      relayBaseUrl: string;
      relayKey?: string;
      allowedModels?: AllowedModelSpec[];
      allowedImageModels?: AllowedModelSpec[];
      allowedVideoModels?: AllowedModelSpec[];
      autoSyncAllModels?: boolean;
      autoSyncImageModels?: boolean;
      autoSyncVideoModels?: boolean;
      dailyQuotaUsd?: number;
      monthlyQuotaUsd?: number;
    },
  ) =>
    request(`/api/v1/admin/users/${encodeURIComponent(userId)}/relay`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  adminSessions: () =>
    request<{
      sessions: Array<{
        id: string;
        userId: string;
        username: string;
        displayName: string;
        deviceId: string;
        deviceName: string;
        platform: string;
        lastIp: string;
        lastActiveAt: string;
        createdAt: string;
        revokedAt: string | null;
      }>;
    }>('/api/v1/admin/sessions'),

  adminRevokeSession: (sessionId: string) =>
    request(`/api/v1/admin/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' }),

  adminReleases: () => request<{ releases: RuntimeReleaseRecord[] }>('/api/v1/admin/releases'),

  adminUploadRelease: (form: FormData) =>
    request('/api/v1/admin/releases', { method: 'POST', body: form }),

  adminActivateRelease: (releaseId: string, channel?: ReleaseChannel) =>
    request(`/api/v1/admin/releases/${encodeURIComponent(releaseId)}/activate`, {
      method: 'POST',
      body: JSON.stringify({ channel }),
    }),

  adminAudit: (eventType?: string) =>
    request<{ logs: Array<AuditLogRecord & { costEstUsd?: number }> }>(
      `/api/v1/admin/audit?limit=100${eventType ? '&eventType=' + encodeURIComponent(eventType) : ''}`,
    ),
};
