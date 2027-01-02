export const apiOrigin = (
  import.meta.env.VITE_API_URL ||
  (['5173', '5174'].includes(window.location.port)
    ? 'http://localhost:3000'
    : `${window.location.protocol}//${window.location.host}`)
) as string;
const _apiOrigin = apiOrigin;
const BASE_API_URL = `${_apiOrigin}/api/v1`;
const BASE_WS_URL = `${_apiOrigin.replace(/^http/, 'ws')}/api/v1`;
let sessionToken = '';

function setSessionToken(token: string) {
  sessionToken = token;
}

function clearSessionToken() {
  sessionToken = '';
}

function getAuthHeaders(headers: Record<string, string> = {}) {
  const token = sessionToken;
  const authHeaders: Record<string, string> = { ...headers };
  if (token) {
    authHeaders["Authorization"] = `Bearer ${token}`;
  }
  const envId = localStorage.getItem("dequa_environment");
  if (envId && /^\d+$/.test(envId)) {
    authHeaders["X-Environment-Id"] = envId;
  }
  return authHeaders;
}

function handleAuthError(res: Response) {
  if (res.status === 401) {
    clearSessionToken();
    localStorage.removeItem("dequa_user");
    window.dispatchEvent(new CustomEvent("dequa:auth-expired"));
  }
}

// ── Environments ──────────────────────────────────────────────────────────
export interface EnvironmentConfig {
  id: string;
  name: string;
  label: string;
  color: string;
  badge: string;
  dot: string;
  isProd?: boolean;
  isDefault?: boolean;
  description?: string;
}

export const ENVIRONMENT_COLORS = ['indigo', 'emerald', 'amber', 'cyan', 'fuchsia', 'red'] as const;
export type EnvironmentColor = typeof ENVIRONMENT_COLORS[number];

export function environmentColorClasses(color: string): { badge: string; dot: string; bg: string; iconBg: string; border: string } {
  const c = (ENVIRONMENT_COLORS as readonly string[]).includes(color) ? color : 'indigo';
  const mapping: Record<string, { badge: string; dot: string; bg: string; iconBg: string; border: string }> = {
    indigo: {
      badge: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
      dot: 'bg-indigo-500',
      bg: 'bg-indigo-500',
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400',
      border: 'border-indigo-200 dark:border-indigo-950/40',
    },
    emerald: {
      badge: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      dot: 'bg-emerald-500',
      bg: 'bg-emerald-500',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400',
      border: 'border-emerald-200 dark:border-emerald-950/40',
    },
    amber: {
      badge: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      dot: 'bg-amber-500',
      bg: 'bg-amber-500',
      iconBg: 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400',
      border: 'border-amber-200 dark:border-amber-950/40',
    },
    cyan: {
      badge: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800',
      dot: 'bg-cyan-500',
      bg: 'bg-cyan-500',
      iconBg: 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-600 dark:text-cyan-400',
      border: 'border-cyan-200 dark:border-cyan-950/40',
    },
    fuchsia: {
      badge: 'bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-200 dark:border-fuchsia-800',
      dot: 'bg-fuchsia-500',
      bg: 'bg-fuchsia-500',
      iconBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/30 text-fuchsia-600 dark:text-fuchsia-400',
      border: 'border-fuchsia-200 dark:border-fuchsia-950/40',
    },
    red: {
      badge: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
      dot: 'bg-red-500',
      bg: 'bg-red-500',
      iconBg: 'bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400',
      border: 'border-red-200 dark:border-red-950/40',
    }
  };
  return mapping[c];
}

function toEnvironmentConfig(env: { id: number; name: string; label: string; color?: string; is_prod?: boolean; is_default?: boolean; description?: string }): EnvironmentConfig {
  const classes = environmentColorClasses(env.color || 'indigo');
  return {
    id: String(env.id),
    name: env.name,
    label: env.label,
    color: env.color || 'indigo',
    badge: classes.badge,
    dot: classes.dot,
    isProd: !!env.is_prod,
    isDefault: !!env.is_default,
    description: env.description,
  };
}

export const DEFAULT_ENVIRONMENTS: EnvironmentConfig[] = [
  { id: '0', name: 'production', label: 'Production', color: 'indigo', badge: environmentColorClasses('indigo').badge, dot: environmentColorClasses('indigo').dot, isProd: true, isDefault: true, description: 'Live environment for end users' },
];

// ── AI Model Validation types ─────────────────────────────────────────────
export interface ModelEvalCase {
  id: string;
  prompt: string;
  expected: string;
  rubric?: string | null;
}

export interface ModelEvalSpec {
  provider_key: string;
  model: string;
  custom_url?: string | null;
}

export interface ModelEvaluateRequest {
  provider_key: string;
  model: string;
  custom_url?: string | null;
  cases?: ModelEvalCase[] | null;
}

export interface ModelCompareRequest {
  models: ModelEvalSpec[];
  cases?: ModelEvalCase[] | null;
}

export interface ModelEvalSummaryMetrics {
  total_cases: number;
  correct: number;
  incorrect: number;
  accuracy_percent: number;
  avg_latency_ms: number;
  cost_usd: number;
}

export interface ModelEvalPerCaseResult {
  id: string;
  prompt: string;
  expected: string;
  answer: string;
  correct: boolean;
  reason: string | null;
  latency_ms: number;
  tokens: number;
}

export interface ModelEvaluateResponse {
  provider_key: string;
  model: string;
  custom_url?: string | null;
  source: 'live' | 'mock' | 'mixed';
  summary: ModelEvalSummaryMetrics;
  per_case: ModelEvalPerCaseResult[];
}

export interface ModelCompareMetrics {
  accuracy_percent: number;
  avg_latency_ms: number;
  cost_usd: number;
}

export interface ModelCompareResultEntry {
  provider_key: string;
  model: string;
  metrics: ModelCompareMetrics;
}

export interface ModelComparePerCaseResultItem {
  provider_key: string;
  model: string;
  answer: string;
  correct: boolean;
}

export interface ModelCompareCaseResult {
  id: string;
  prompt: string;
  expected: string;
  results: ModelComparePerCaseResultItem[];
}

export interface ModelCompareRankingEntry {
  rank: number;
  provider_key: string;
  model: string;
  accuracy_percent: number;
}

export interface ModelCompareResponse {
  source: 'live' | 'mock' | 'mixed';
  models: ModelCompareResultEntry[];
  per_case: ModelCompareCaseResult[];
  ranking: ModelCompareRankingEntry[];
}

export interface ModelEvalConfiguredModel {
  provider_key: string;
  model: string;
  enabled: boolean;
  is_default: boolean;
  has_api_key: boolean;
}

export interface ModelEvalSummaryResponse {
  configured_models: ModelEvalConfiguredModel[];
  configured_count: number;
  last_run: Record<string, unknown> | null;
  evaluation_history: Record<string, unknown>[];
}

export const apiService = {
  isSimulatedMode: () => false,
  apiVersion: () => 2 as const,
  getToken: () => sessionToken,
  setToken: (token: string) => setSessionToken(token),
  clearToken: () => clearSessionToken(),
  getAuthHeaders: (headers?: Record<string, string>) => getAuthHeaders(headers),

  get: async (path: string) => {
    if (path === '/support/tickets') {
      try {
        const localTickets = JSON.parse(localStorage.getItem('dequa_support_tickets') || '[]');
        return localTickets;
      } catch {
        return [];
      }
    }
    if (path === '/feedback/features') {
      try {
        return JSON.parse(localStorage.getItem('dequa_feature_requests') || '[]');
      } catch {
        return [];
      }
    }
    const res = await fetch(`${BASE_API_URL}${path}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Request failed: ${res.status}`);
    }
    return res.json();
  },

  post: async (path: string, body?: any) => {
    if (path === '/support/tickets') {
      try {
        const localTickets = JSON.parse(localStorage.getItem('dequa_support_tickets') || '[]');
        const newTicket = {
          id: `TICK-${Date.now().toString().slice(-4)}`,
          created_at: new Date().toISOString(),
          status: 'OPEN',
          ...body
        };
        localTickets.unshift(newTicket);
        localStorage.setItem('dequa_support_tickets', JSON.stringify(localTickets));
        return newTicket;
      } catch {
        return { status: 'success' };
      }
    }
    if (path === '/feedback/features') {
      try {
        const requests = JSON.parse(localStorage.getItem('dequa_feature_requests') || '[]');
        const newReq = {
          id: `FEAT-${Date.now().toString().slice(-4)}`,
          created_at: new Date().toISOString(),
          votes: 1,
          ...body
        };
        requests.unshift(newReq);
        localStorage.setItem('dequa_feature_requests', JSON.stringify(requests));
        return newReq;
      } catch {
        return { status: 'success' };
      }
    }
    const res = await fetch(`${BASE_API_URL}${path}`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Request failed: ${res.status}`);
    }
    return res.json();
  },

  put: async (path: string, body?: any) => {
    const res = await fetch(`${BASE_API_URL}${path}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Request failed: ${res.status}`);
    }
    return res.json();
  },

  del: async (path: string, body?: any) => {
    const res = await fetch(`${BASE_API_URL}${path}`, {
      method: 'DELETE',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok && res.status !== 204) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Request failed: ${res.status}`);
    }
    try { return await res.json(); } catch { return { status: 'success' }; }
  },

  initialize: async () => {},
  // --- Authentication ---
  login: async (email: string, password: string, rememberMe = false) => {

    const params = new URLSearchParams();
    params.append("username", email);
    params.append("password", password);
    if (rememberMe) params.append("scope", "remember_me");

    const res = await fetch(`${BASE_API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Authentication failed");
    }
    const data = await res.json();

    if (data.requires_2fa) {
      return { ...data, user: null };
    }

    setSessionToken(data.access_token);
    const profileRes = await fetch(`${BASE_API_URL}/users/me`, { headers: getAuthHeaders() });
    if (profileRes.ok) {
      const userProfile = await profileRes.json();
      localStorage.setItem("dequa_user", JSON.stringify(userProfile));
      return { ...data, user: userProfile };
    }
    return data;
  },

  signup: async (payload: { email: string; password_plain: string }) => {

    const res = await fetch(`${BASE_API_URL}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: payload.email,
        password: payload.password_plain,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Access request failed");
    }
    return await res.json();
  },

  verifyEmail: async (token: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Email verification failed");
    }
    return res.json();
  },

  complete2FALogin: async (partialToken: string, code: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partial_token: partialToken, code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Invalid 2FA code");
    }
    const data = await res.json();
    setSessionToken(data.access_token);
    const profileRes = await fetch(`${BASE_API_URL}/users/me`, { headers: getAuthHeaders() });
    if (profileRes.ok) {
      const userProfile = await profileRes.json();
      localStorage.setItem("dequa_user", JSON.stringify(userProfile));
      return { ...data, user: userProfile };
    }
    return data;
  },

  forgotPassword: async (email: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Request failed");
    }
    return res.json();
  },

  resetPassword: async (token: string, newPassword: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Reset failed");
    }
    return res.json();
  },

  setup2FA: async () => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/setup`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to set up 2FA");
    return res.json();
  },

  enable2FA: async (code: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/enable`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to enable 2FA");
    }
    return res.json();
  },

  disable2FA: async (code: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/disable`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to disable 2FA");
    }
    return res.json();
  },

  // --- API Keys ---
  getApiKeys: async () => {
    const res = await fetch(`${BASE_API_URL}/api-keys/`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error("Failed to fetch API keys");
    return res.json();
  },

  createApiKey: async (name: string, expiresDays?: number) => {
    const res = await fetch(`${BASE_API_URL}/api-keys/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name, expires_days: expiresDays }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to create API key");
    }
    return res.json();
  },

  revokeApiKey: async (keyId: number) => {
    const res = await fetch(`${BASE_API_URL}/api-keys/${keyId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to revoke API key");
  },

  getCurrentUser: () => {
    const userStr = localStorage.getItem("dequa_user");
    return userStr ? JSON.parse(userStr) : null;
  },

  logout: async () => {
    clearSessionToken();
    localStorage.removeItem("dequa_user");
  },

  // --- Users Management ---
  getUsers: async () => {

    const res = await fetch(`${BASE_API_URL}/users/`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch users");
    }
    return res.json();
  },

  createUser: async (payload: any) => {

    const res = await fetch(`${BASE_API_URL}/users/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to create user");
    }
    return res.json();
  },

  updateUser: async (userId: number, payload: any) => {

    const res = await fetch(`${BASE_API_URL}/users/${userId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update user");
    }
    return res.json();
  },

  deleteUser: async (userId: number) => {

    const res = await fetch(`${BASE_API_URL}/users/${userId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete user");
    }
  },

  getUserEnvironmentPermissions: async (userId: number) => {
    const res = await fetch(`${BASE_API_URL}/users/${userId}/environment-permissions`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to fetch user environment permissions");
    }
    return res.json();
  },

  updateUserEnvironmentPermissions: async (userId: number, permissions: { environment_id: number; role: string }[]) => {
    const res = await fetch(`${BASE_API_URL}/users/${userId}/environment-permissions`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ permissions })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to update user environment permissions");
    }
    return res.json();
  },

  // --- User Sessions ---
  getSessions: async () => {
    const res = await fetch(`${BASE_API_URL}/users/sessions`, { headers: getAuthHeaders() });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch sessions: ${res.status}`); }
    return res.json();
  },

  revokeSession: async (sessionId: string) => {
    const res = await fetch(`${BASE_API_URL}/users/sessions/${sessionId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || "Failed to revoke session"); }
    return res.json();
  },

  revokeAllSessions: async () => {
    const res = await fetch(`${BASE_API_URL}/users/sessions`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || "Failed to revoke sessions"); }
    return res.json();
  },

  // --- Tenants ---
  getTenants: async () => {
    const res = await fetch(`${BASE_API_URL}/tenants/`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch tenants: ${res.status}`); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  // --- Connections ---
  getConnections: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/connections/tenant/${tenantId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch connections: ${res.status}`); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  createConnection: async (payload: any) => {
    const res = await fetch(`${BASE_API_URL}/connections/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || `Failed to create connection: ${res.status}`); }
    return res.json();
  },

  importConnections: async (payload: any[]) => {
    const res = await fetch(`${BASE_API_URL}/connections/import`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Bulk import failed");
    }
    return res.json();
  },

  updateConnection: async (connectionId: number, payload: any) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update connection");
    }
    return res.json();
  },

  deleteConnection: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete connection");
    }
    return res.json().catch(() => ({}));
  },

  cloneConnection: async (connectionId: number, targetEnvId: number) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/clone?target_env_id=${targetEnvId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to clone connection");
    }
    return res.json();
  },

  testConnection: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/connections/test/${connectionId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Connection test failed");
    }
    const data = await res.json();
    if (data.status === "error") {
      throw new Error(data.message || "Connection test failed");
    }
    return data;
  },

  uploadFileToConnection: async (connectionId: number, file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/upload`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to upload file to connection.");
    }
    return res.json();
  },

  runConnectionQuery: async (connectionId: number, query: string, signal?: AbortSignal) => {

    const res = await fetch(`${BASE_API_URL}/connections/test/${connectionId}/query`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ query }),
      signal
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Query execution failed.");
    }

    return res.json();
  },

  getConnectionSchemas: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/schemas`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch schemas");
    }
    return res.json();
  },

  getConnectionTables: async (connectionId: number, schema?: string) => {
    const url = schema
      ? `${BASE_API_URL}/connections/${connectionId}/tables?schema=${encodeURIComponent(schema)}`
      : `${BASE_API_URL}/connections/${connectionId}/tables`;

    const res = await fetch(url, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch tables");
    }
    return res.json();
  },

  getConnectionFiles: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/files`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch files");
    }
    return res.json();
  },

  deleteConnectionFile: async (connectionId: number, filename: string) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/files/${encodeURIComponent(filename)}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete file");
    }
    return res.json();
  },

  getTableColumns: async (connectionId: number, tableName: string) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch columns");
    }
    return res.json();
  },

  getTableColumnsWithTypes: async (connectionId: number, tableName: string): Promise<{name: string; data_type: string}[]> => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns-with-types`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch column types");
    }
    return res.json();
  },

  getTableColumnsMetadata: async (connectionId: number, tableName: string) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns-metadata`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch columns metadata");
    }
    return res.json();
  },

  // --- Table Observability ---
  getTableObservability: async (connectionId: number, tableName: string) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/observability`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch observability config");
    }
    return res.json();
  },

  configureTableObservability: async (connectionId: number, tableName: string, config: any) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/observability`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(config)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to configure observability");
    }
    return res.json();
  },

  runTableObservabilityCheck: async (connectionId: number, tableName: string) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/observability/run`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to run observability check");
    }
    return res.json();
  },

  // --- Notification Channels ---
  getNotificationChannels: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/notifications/tenant/${tenantId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); const err = await res.json(); throw new Error(err.detail || "Failed to fetch notification channels"); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  createNotificationChannel: async (payload: any) => {
    const res = await fetch(`${BASE_API_URL}/notifications/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to register notification channel");
    }
    return res.json();
  },

  updateNotificationChannel: async (channelId: number, payload: any) => {
    const res = await fetch(`${BASE_API_URL}/notifications/${channelId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update notification channel");
    }
    return res.json();
  },

  deleteNotificationChannel: async (channelId: number) => {
    const res = await fetch(`${BASE_API_URL}/notifications/${channelId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete notification channel");
    }
    return res.json();
  },

  testNotificationChannel: async (channelId: number) => {
    const res = await fetch(`${BASE_API_URL}/notifications/test/${channelId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Test webhook ping failed");
    }
    return res.json();
  },

  // --- Alert Feeds ---
  getAlertFeeds: async (tenantId: number = 1) => {
    try {
      const res = await fetch(`${BASE_API_URL}/notifications/feeds/tenant/${tenantId}`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch alert feeds: ${res.status}`); }
      const data = await res.json();
      return Array.isArray(data) ? data : (data.items ?? []);
    } catch (e) {
      console.warn("Failed to fetch live alert feeds: ", e);
      return [];
    }
  },

  markAlertFeedAsRead: async (feedId: number, isRead: boolean = true) => {
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/${feedId}/read`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ is_read: isRead })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update alert feed status");
    }
    return res.json();
  },

  markAllAlertFeedsAsRead: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/tenant/${tenantId}/read-all`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to mark all alerts as read");
    }
    return res.json();
  },

  clearReadAlertFeeds: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/tenant/${tenantId}/clear-read`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to clear read alerts");
    }
    return res.json();
  },

  deleteAlertFeed: async (feedId: number) => {
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/${feedId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete alert feed item");
    }
    return res.json();
  },

  retryAlertDispatch: async (feedId: number) => {
    const res = await fetch(`${BASE_API_URL}/notifications/alert-feeds/${feedId}/retry`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to retry alert dispatch");
    }
    return res.json();
  },



  getPipelines: async (tenantId: number = 1, limit: number = 500) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/?tenant_id=${tenantId}&limit=${limit}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch pipelines: ${res.status}`); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  suggestPipelineName: async (params: {
    source_table: string;
    target_table: string;
    source_conn_name?: string;
    target_conn_name?: string;
    source_db_type?: string;
    target_db_type?: string;
    key_columns?: string[];
    compare_columns?: string[];
  }): Promise<{ name: string; description: string; source: 'ai' | 'fallback' }> => {
    const res = await fetch(`${BASE_API_URL}/ai/suggest-pipeline-name`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`suggest-pipeline-name failed: ${res.status}`);
    return res.json();
  },

  suggestMapping: async (sourceCols: string[], targetCols: string[], provider?: string) => {

    const res = await fetch(`${BASE_API_URL}/pipelines/suggest-mapping`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        source_columns: sourceCols,
        target_columns: targetCols,
        provider: provider
      })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || `Failed to get mapping suggestions: ${res.status}`);
    }
    return res.json();
  },

  nlpSuggestPipeline: async (prompt: string, tenantId: number = 1, provider?: string) => {

    const res = await fetch(`${BASE_API_URL}/pipelines/nlp-suggest`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        prompt: prompt,
        tenant_id: tenantId,
        provider: provider
      })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || `Failed to parse prompt with AI: ${res.status}`);
    }
    return res.json();
  },


  createPipeline: async (payload: any) => {
    const tenantId = payload.tenant_id || 1;
    const res = await fetch(`${BASE_API_URL}/pipelines/?tenant_id=${tenantId}`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ tenant_id: tenantId, ...payload })
    });
    if (!res.ok) {
      let msg = `Failed to create pipeline: ${res.status}`;
      try {
        const err = await res.json();
        if (err.detail) {
          msg = Array.isArray(err.detail)
            ? err.detail.map((e: any) => `${e.loc?.slice(-1)[0] || 'field'}: ${e.msg}`).join('; ')
            : String(err.detail);
        }
      } catch (parseErr) {
        console.warn('Failed to parse pipeline error response; using status-based message', parseErr);
      }
      throw new Error(msg);
    }
    return res.json();
  },

  updatePipeline: async (pipelineId: number, payload: any) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update pipeline");
    }
    return res.json();
  },

  deletePipeline: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete pipeline");
    }
    return res.json();
  },

  getPipelineAuditLogs: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/audit-logs`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      throw new Error("Failed to fetch pipeline audit logs");
    }
    return res.json();
  },

  // --- Validation Jobs ---
  runPipeline: async (pipelineId: number, tenantId: number = 1) => {
    const safePipelineId = encodeURIComponent(String(Number(pipelineId)));
    const safeTenantId = encodeURIComponent(String(Number(tenantId)));
    const res = await fetch(`${BASE_API_URL}/pipelines/${safePipelineId}/run?tenant_id=${safeTenantId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || `Failed to run pipeline: ${res.status}`); }
    return res.json();
  },

  cancelJob: async (jobId: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/${jobId}/cancel`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `Failed to cancel job ${jobId}`); }
    return res.json();
  },

  rerunJob: async (jobId: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/${jobId}/rerun`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `Failed to re-run job ${jobId}`); }
    return res.json();
  },

  // --- W7: Acknowledged / Ignore Anomalies ---
  acknowledgeAnomaly: async (pipelineId: number, anomaly: { key_value: string; column_name?: string; reason?: string }) => {

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/anomalies/acknowledge`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(anomaly)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Failed to acknowledge anomaly: ${res.status}`);
    }
    return res.json();
  },

  getAcknowledgedAnomalies: async (pipelineId: number) => {

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/anomalies/acknowledged`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Failed to fetch acknowledged anomalies: ${res.status}`);
    }
    return res.json();
  },

  revokeAcknowledgedAnomaly: async (pipelineId: number, anomalyId: number) => {

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/anomalies/acknowledged/${anomalyId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Failed to revoke acknowledged anomaly: ${res.status}`);
    }
    return res.json();
  },

  getJobs: async (pipelineId?: number, tenantId: number = 1, limit: number = 500) => {
    try {
      const res = await fetch(`${BASE_API_URL}/pipelines/jobs/?tenant_id=${tenantId}&limit=${limit}`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const items: any[] = Array.isArray(data) ? data : (data.items ?? []);
        return pipelineId ? items.filter((j: any) => j.pipeline_id === pipelineId) : items;
      }
      throw new Error("Failed to load validation jobs from the API");
    } catch (e) {
      console.error("Failed to fetch live validation jobs: ", e);
      throw new Error("Failed to load validation jobs from the API");
    }
  },

  deleteJob: async (jobId: number) => {
    const safeJobId = encodeURIComponent(String(Number(jobId)));
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/${safeJobId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete validation run");
    }
  },

  bulkDeleteJobs: async (jobIds: number[]) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/bulk-delete`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ job_ids: jobIds })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete validation runs");
    }
    return res.json();
  },


  // --- PIP-002: Clone pipeline ---
  clonePipeline: async (pipelineId: number, targetEnvId?: number, targetSourceConnId?: number, targetTargetConnId?: number) => {
    let url = `${BASE_API_URL}/pipelines/${pipelineId}/clone`;
    const params = new URLSearchParams();
    if (targetEnvId) params.append("target_env_id", targetEnvId.toString());
    if (targetSourceConnId) params.append("target_source_conn_id", targetSourceConnId.toString());
    if (targetTargetConnId) params.append("target_target_conn_id", targetTargetConnId.toString());
    if (params.toString()) {
      url += `?${params.toString()}`;
    }
    const res = await fetch(url, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to clone pipeline");
    }
    return res.json();
  },

  // --- PIP-003: Bulk run ---
  bulkRunPipelines: async (pipelineIds: number[], tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/bulk-run`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ pipeline_ids: pipelineIds, tenant_id: tenantId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to start bulk run");
    }
    return res.json();
  },

  // --- PIP-004: Export / Import pipeline config ---
  exportPipeline: (pipelineId: number) => {
    const url = `${BASE_API_URL}/pipelines/${pipelineId}/export`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `pipeline-${pipelineId}.json`;
    // Fetch with auth then trigger download
    fetch(url, { headers: getAuthHeaders() })
      .then(r => r.blob())
      .then(blob => {
        const blobUrl = URL.createObjectURL(blob);
        a.href = blobUrl;
        a.click();
        URL.revokeObjectURL(blobUrl);
      });
  },

  importPipeline: async (tenantId: number, sourceConnId: number, targetConnId: number, config: object) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/import`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ tenant_id: tenantId, source_conn_id: sourceConnId, target_conn_id: targetConnId, config }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to import pipeline");
    }
    return res.json();
  },

  // --- REP-002: Export job results ---
  exportJobResults: (jobId: number, format: "csv" | "json" = "csv") => {
    const url = `${BASE_API_URL}/pipelines/jobs/${jobId}/export?format=${format}`;
    fetch(url, { headers: getAuthHeaders() })
      .then(r => r.blob())
      .then(blob => {
        const ext = format === "json" ? "json" : "csv";
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `job-${jobId}-results.${ext}`;
        a.click();
        URL.revokeObjectURL(blobUrl);
      });
  },

  downloadMismatchExport: (jobId: number, category: "combined" | "value_mismatches" | "not_in_target" | "not_in_source"): Promise<void> => {
    const url = `${BASE_API_URL}/pipelines/jobs/${jobId}/download-mismatches?category=${category}`;
    const filename = category === "combined" ? `job-${jobId}-exceptions.csv` : `job-${jobId}-${category}.csv`;
    return fetch(url, { headers: getAuthHeaders() })
      .then(r => {
        if (!r.ok) return r.json().then(e => { throw new Error(e.detail || "Download failed"); });
        return r.blob();
      })
      .then(blob => {
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(blobUrl);
      });
  },

  // --- MON-004: Quality score history ---
  getQualityHistory: async (pipelineId: number, limit = 30) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/quality-history?limit=${limit}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to fetch quality history");
    return res.json() as Promise<{
      pipeline_id: number;
      current_score: number | null;
      history: { job_id: number; run_at: string | null; status: string; score: number; total_checks: number; anomalies: number }[];
    }>;
  },

  // --- MON-005: Compare two runs ---
  compareJobs: async (jobA: number, jobB: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/compare?job_a=${jobA}&job_b=${jobB}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to compare jobs");
    return res.json();
  },

  // --- REP-003: Column Profiling ---
  profileTableColumns: async (connId: number, table: string, columns: string[] = []) => {
    const params = new URLSearchParams({ table });
    if (columns.length > 0) params.set("columns", columns.join(","));
    const res = await fetch(`${BASE_API_URL}/pipelines/connections/${connId}/profile?${params}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to profile table columns");
    }
    return res.json();
  },

  // --- WebSocket Streaming ---
  getWSUrl: () => {
    return `${BASE_WS_URL}/ai/ws/generate-pyspark-test`;
  },

  // --- System Health & Metrics ---
  getSystemHealth: async () => {
    try {
      const res = await fetch(`${BASE_API_URL}/system/health`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return null;
    } catch {
      return null;
    }
  },

  getSystemMetrics: async () => {
    try {
      const res = await fetch(`${BASE_API_URL}/system/metrics`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return null;
    } catch {
      return null;
    }
  },

  getBackendLogs: async (limit: number = 50) => {
    try {
      const res = await fetch(`${BASE_API_URL}/system/logs?limit=${limit}`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return [];
    } catch { return []; }
  },

  getDbTableStats: async () => {
    try {
      const res = await fetch(`${BASE_API_URL}/system/db-stats`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return [];
    } catch { return []; }
  },

  // --- SMTP Configuration ---
  getSmtpConfig: async () => {
    const res = await fetch(`${BASE_API_URL}/notifications/smtp-config`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error("Failed to fetch SMTP config");
    return res.json();
  },

  updateSmtpConfig: async (payload: any) => {
    const res = await fetch(`${BASE_API_URL}/notifications/smtp-config`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to save SMTP config"); }
    return res.json();
  },

  // --- Data Lineage ---
  getPipelineLineage: async (tenantId: number = 1) => {
    try {
      const [pipes, conns, jobs] = await Promise.all([
        fetch(`${BASE_API_URL}/pipelines/?tenant_id=${tenantId}`, { headers: getAuthHeaders() }).then(r => r.json()),
        fetch(`${BASE_API_URL}/connections/tenant/${tenantId}`, { headers: getAuthHeaders() }).then(r => r.json()),
        fetch(`${BASE_API_URL}/pipelines/jobs/?tenant_id=${tenantId}`, { headers: getAuthHeaders() }).then(r => r.json()),
      ]);
      const rawPipelines: any[] = Array.isArray(pipes) ? pipes : (pipes?.items ?? []);
      const connsList: any[] = Array.isArray(conns) ? conns : (conns?.items ?? []);
      const jobsList: any[] = Array.isArray(jobs) ? jobs : (jobs?.items ?? []);
      return rawPipelines.map((p: any) => ({
        pipeline: p,
        sourceConnection: connsList.find((c: any) => c.id === p.source_conn_id) || null,
        targetConnection: connsList.find((c: any) => c.id === p.target_conn_id) || null,
        lastJob: jobsList.filter((j: any) => j.pipeline_id === p.id).slice(-1)[0] || null,
      }));
    } catch (e) {
      console.error("Failed to load getPipelineLineage:", e);
      return [];
    }
  },

  // ── AI API Usage Statistics ───────────────────────────────────────────────
  getAiUsage: async () => {
    const res = await fetch(`${BASE_API_URL}/system/ai-usage`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch AI usage stats');
    return res.json();
  },

  // ── #104 — Weekly Digest Trigger ──────────────────────────────────────────
  triggerWeeklyDigest: async () => {
    const res = await fetch(`${BASE_API_URL}/system/digest/trigger`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Digest trigger failed'); }
    return res.json();
  },

  // ── #105 — Column Profiling ───────────────────────────────────────────────
  getColumnProfile: async (connectionId: number, tableName: string, columnName: string) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns/${encodeURIComponent(columnName)}/profile`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to fetch column profile'); }
    return res.json();
  },

  // ── #108 — dbt Model Discovery ────────────────────────────────────────────
  getDbtModels: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/dbt-models`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to fetch dbt models'); }
    return res.json();
  },

  // ── #109 — Environment Management (backend-enforced) ───────────────────────
  getEnvironments: async (): Promise<EnvironmentConfig[]> => {
    const res = await fetch(`${BASE_API_URL}/environments/`, { headers: getAuthHeaders() });
    if (!res.ok) { handleAuthError(res); return DEFAULT_ENVIRONMENTS; }
    const data = await res.json();
    return (data as any[]).map(toEnvironmentConfig);
  },

  createEnvironment: async (payload: { name: string; label: string; color?: string; description?: string; is_prod?: boolean; is_default?: boolean }): Promise<EnvironmentConfig> => {
    const res = await fetch(`${BASE_API_URL}/environments/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Failed to create environment'); }
    return toEnvironmentConfig(await res.json());
  },

  updateEnvironment: async (id: string, payload: { label?: string; color?: string; description?: string; is_prod?: boolean; is_default?: boolean }): Promise<EnvironmentConfig> => {
    const res = await fetch(`${BASE_API_URL}/environments/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Failed to update environment'); }
    return toEnvironmentConfig(await res.json());
  },

  deleteEnvironment: async (id: string): Promise<void> => {
    const res = await fetch(`${BASE_API_URL}/environments/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok && res.status !== 204) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Failed to delete environment'); }
  },

  getEnvironment: (): string => {
    return localStorage.getItem('dequa_environment') || '';
  },

  setEnvironment: (env: string) => {
    localStorage.setItem('dequa_environment', env);
  },

  // ── #104 — Scheduled Reports CRUD ────────────────────────────────────────
  getScheduledReports: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/reports/tenant/${tenantId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to fetch scheduled reports"); }
    return res.json();
  },

  createScheduledReport: async (payload: { name: string; frequency: string; recipients: string[]; include_failed_only: boolean; tenant_id: number; environment_id?: number }) => {
    const res = await fetch(`${BASE_API_URL}/reports/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to create scheduled report"); }
    return res.json();
  },

  updateScheduledReport: async (reportId: number, payload: Partial<{ name: string; frequency: string; recipients: string[]; include_failed_only: boolean; is_active: boolean; environment_id: number }>) => {
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to update scheduled report"); }
    return res.json();
  },

  deleteScheduledReport: async (reportId: number) => {
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}`, { method: "DELETE", headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to delete scheduled report"); }
  },

  sendReportNow: async (reportId: number) => {
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}/send-now`, { method: "POST", headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to send report"); }
    return res.json();
  },

  cloneScheduledReport: async (reportId: number, targetEnvId: number) => {
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}/clone?target_env_id=${targetEnvId}`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to clone scheduled report"); }
    return res.json();
  },

  downloadScheduledReportHTML: async (reportId: number) => {
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}/download`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to download scheduled report HTML"); }
    return res.text();
  },

  // ── #107 — Great Expectations suite import ────────────────────────────────
  importGESuite: async (suite: any, tenantId: number, pipelineId?: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/import-ge-suite`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ suite, tenant_id: tenantId, pipeline_id: pipelineId ?? null }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "GE suite import failed"); }
    return res.json();
  },

  // ── #111 — Global Search ─────────────────────────────────────────────────
  globalSearch: async (query: string) => {
    const q = query.toLowerCase().trim();
    if (!q) return { pipelines: [], connections: [], jobs: [], alerts: [] };


    // Live mode — fetch real data in parallel and filter client-side
    const userStr = localStorage.getItem('dequa_user');
    const tenantId = userStr ? (JSON.parse(userStr).tenant_id || 1) : 1;
    try {
      const [pRes, cRes, jRes] = await Promise.allSettled([
        fetch(`${BASE_API_URL}/pipelines/tenant/${tenantId}`, { headers: getAuthHeaders() }),
        fetch(`${BASE_API_URL}/connections/tenant/${tenantId}`, { headers: getAuthHeaders() }),
        fetch(`${BASE_API_URL}/jobs/?tenant_id=${tenantId}&limit=500`, { headers: getAuthHeaders() }),
      ]);

      const rawP = pRes.status === 'fulfilled' && pRes.value.ok ? await pRes.value.json() : [];
      const rawC = cRes.status === 'fulfilled' && cRes.value.ok ? await cRes.value.json() : [];
      const rawJ = jRes.status === 'fulfilled' && jRes.value.ok ? await jRes.value.json() : [];

      const allPipelines: any[] = Array.isArray(rawP) ? rawP : (rawP.items ?? []);
      const allConnections: any[] = Array.isArray(rawC) ? rawC : (rawC.items ?? []);
      const allJobs: any[] = Array.isArray(rawJ) ? rawJ : (rawJ.items ?? []);

      const pipelines = allPipelines.filter(p =>
        p.name?.toLowerCase().includes(q) ||
        p.source_table?.toLowerCase().includes(q) ||
        p.target_table?.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
      const connections = allConnections.filter(c =>
        c.name?.toLowerCase().includes(q) ||
        c.db_type?.toLowerCase().includes(q)
      );
      const jobs = allJobs.filter(j =>
        String(j.id).includes(q) ||
        j.status?.toLowerCase().includes(q) ||
        allPipelines.find(p => p.id === j.pipeline_id)?.name?.toLowerCase().includes(q)
      );

      return { pipelines, connections, jobs, alerts: [] };
    } catch {
      return { pipelines: [], connections: [], jobs: [], alerts: [] };
    }
  },

  // ── Scheduler (APScheduler) ──────────────────────────────────────────────
  getSchedulerStatus: async () => {
    const res = await fetch(`${BASE_API_URL}/scheduler/status`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch scheduler status');
    return res.json();
  },

  getSchedulerJobs: async () => {
    const res = await fetch(`${BASE_API_URL}/scheduler/jobs`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch scheduled jobs');
    return res.json();
  },

  getPipelineNextRun: async (pipelineId: number) => {
    try {
      const res = await fetch(`${BASE_API_URL}/scheduler/jobs/${pipelineId}`, { headers: getAuthHeaders() });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      return res.json();
    } catch { return null; }
  },

  pausePipelineSchedule: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/scheduler/jobs/${pipelineId}/pause`, {
      method: 'POST', headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to pause schedule'); }
    return res.json();
  },

  resumePipelineSchedule: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/scheduler/jobs/${pipelineId}/resume`, {
      method: 'POST', headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to resume schedule'); }
    return res.json();
  },

  syncSchedules: async () => {
    const res = await fetch(`${BASE_API_URL}/scheduler/sync`, { method: 'POST', headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to sync schedules');
    return res.json();
  },

  chat: async (query: string, context: any, provider = 'ollama', customAgentId?: number) => {
    const res = await fetch(`${BASE_API_URL}/ai/chat`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ query, context, provider, custom_agent_id: customAgentId })
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Chat request failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  validateData: async (payload: {
    source_connection_id: number;
    source_table?: string;
    target_connection_id: number;
    target_table?: string;
    key_columns: string[];
    compare_columns: any[];
    provider?: string;
    custom_agent_id?: number;
    source_query?: string;
    target_query?: string;
  }) => {
    const res = await fetch(`${BASE_API_URL}/ai/validate-data`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Data validation request failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  autoDocument: async (payload: {
    connection_id: number;
    table_name: string;
    columns: string[];
    provider?: string;
  }) => {
    const res = await fetch(`${BASE_API_URL}/ai/auto-document`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Auto-document request failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  liveCheck: async (payload: {
    check: string;
    source_connection_id: number;
    source_table: string;
    target_connection_id?: number | null;
    target_table?: string | null;
    key_columns?: string[];
    columns?: string[];
  }) => {
    const res = await fetch(`${BASE_API_URL}/ai/live-check`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Live check failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  dryRunScript: async (payload: {
    pyspark_code: string;
    source_connection_id: number;
    source_table: string;
    target_connection_id?: number | null;
    target_table?: string | null;
  }) => {
    const res = await fetch(`${BASE_API_URL}/ai/dry-run`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Dry run execution failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  // ── AI Provider Configurations ─────────────────────────────────────────────
  getProviderConfigs: async () => {
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch AI provider configurations');
    return res.json();
  },

  saveProviderConfig: async (providerKey: string, payload: { enabled?: boolean; apiKey?: string; model?: string; customUrl?: string; is_default?: boolean }) => {
    const apiPayload = {
      enabled: payload.enabled,
      api_key: payload.apiKey,
      model: payload.model,
      custom_url: payload.customUrl,
      is_default: payload.is_default
    };
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers/${providerKey}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(apiPayload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Failed to save AI provider configuration');
    }
    return res.json();
  },

  setDefaultProvider: async (providerKey: string) => {
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers/default/${providerKey}`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Failed to set default AI provider');
    }
    return res.json();
  },

  testProviderConfig: async (providerKey: string, payload?: { apiKey?: string; model?: string; customUrl?: string }) => {
    const apiPayload = payload ? {
      api_key: payload.apiKey,
      model: payload.model,
      custom_url: payload.customUrl
    } : {};
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers/${providerKey}/test`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(apiPayload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Connection test failed');
    }
    return res.json();
  },

  // ── AI Model Validation ──────────────────────────────────────────────────
  getModelEvalSummary: async (): Promise<ModelEvalSummaryResponse> => {
    const res = await fetch(`${BASE_API_URL}/model-eval/summary`, { headers: getAuthHeaders() });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.detail || `Failed to load model validation summary: ${res.status}`);
    }
    return res.json();
  },

  evaluateModel: async (payload: ModelEvaluateRequest): Promise<ModelEvaluateResponse> => {
    const res = await fetch(`${BASE_API_URL}/model-eval/evaluate`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.detail || `Model evaluation failed: ${res.status}`);
    }
    return res.json();
  },

  compareModels: async (payload: ModelCompareRequest): Promise<ModelCompareResponse> => {
    const res = await fetch(`${BASE_API_URL}/model-eval/compare`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(e.detail || `Model comparison failed: ${res.status}`);
    }
    return res.json();
  },

  // ── Custom Agents ─────────────────────────────────────────────────────────
  getCustomAgents: async () => {
    const res = await fetch(`${BASE_API_URL}/custom-agents/`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch custom agents');
    return res.json();
  },

  createCustomAgent: async (agent: any) => {
    const res = await fetch(`${BASE_API_URL}/custom-agents/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(agent)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to create custom agent'); }
    return res.json();
  },

  updateCustomAgent: async (id: number, agent: any) => {
    const res = await fetch(`${BASE_API_URL}/custom-agents/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(agent)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to update custom agent'); }
    return res.json();
  },

  deleteCustomAgent: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/custom-agents/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to delete custom agent'); }
  },

  getRagContext: async () => {
    const res = await fetch(`${BASE_API_URL}/ai/context`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch RAG context');
    return res.json();
  },

  // --- Observability & Incidents (Phase 7) ---
  getIncidents: async () => {
    const res = await fetch(`${BASE_API_URL}/incidents/`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch incidents: ${res.status}`); }
    return res.json();
  },

  createIncident: async (data: {
    pipeline_id: number;
    job_id?: number | null;
    title: string;
    description: string;
    severity?: string;
    status?: string;
  }) => {
    const res = await fetch(`${BASE_API_URL}/incidents/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to create incident: ${res.status}`); }
    return res.json();
  },

  updateIncident: async (id: number, data: any) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to update incident: ${res.status}`); }
    return res.json();
  },

  syncIncident: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${id}/sync`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to sync incident: ${res.status}`); }
    return res.json();
  },

  archiveIncident: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${id}/archive`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to archive incident: ${res.status}`); }
    return res.json();
  },

  unarchiveIncident: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${id}/unarchive`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to unarchive incident: ${res.status}`); }
    return res.json();
  },

  getArchivedIncidents: async () => {
    const res = await fetch(`${BASE_API_URL}/incidents/?archived=true`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch archived incidents: ${res.status}`); }
    return res.json();
  },

  deleteIncident: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to delete incident: ${res.status}`); }
  },

  commentMention: async (incidentId: number, commentText: string, mentionedEmails: string[], commenter: string) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/comment-mention`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ comment_text: commentText, mentioned_emails: mentionedEmails, commenter }),
    });
    if (!res.ok) {
      handleAuthError(res);
      let detail = `Failed to send mention notifications: ${res.status}`;
      try {
        const e = await res.json();
        detail = e.detail || detail;
      } catch (parseErr) {
        console.warn('Failed to parse mention-notification error response; using status-based message', parseErr);
      }
      throw new Error(detail);
    }
    return res.json();
  },

  deduplicateAlerts: async () => {
    const res = await fetch(`${BASE_API_URL}/incidents/deduplicate-alerts`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    if (!res.ok) {
      handleAuthError(res);
      let detail = `Failed to deduplicate alerts: ${res.status}`;
      try {
        const e = await res.json();
        detail = e.detail || detail;
      } catch (parseErr) {
        console.warn('Failed to parse deduplicate-alerts error response; using status-based message', parseErr);
      }
      throw new Error(detail);
    }
    return res.json();
  },

  getStatusPageData: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/status-pages/?tenant_id=${tenantId}`);
    if (!res.ok) throw new Error(`Failed to fetch status page data: ${res.status}`);
    return res.json();
  },

  diagnoseJob: async (jobId: number, provider: string = "ollama") => {
    const res = await fetch(`${BASE_API_URL}/ai/diagnose`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ job_id: jobId, provider })
    });
    if (!res.ok) throw new Error(`Diagnosis trigger failed: ${res.status}`);
    return res.json();
  },

  // ── Phase 8 F14: Format Profile CRUD ─────────────────────────────────────

  getFormatProfiles: async (tenantId: number) => {
    const res = await fetch(`${BASE_API_URL}/format-profiles/?tenant_id=${tenantId}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch format profiles');
    return res.json();
  },

  createFormatProfile: async (payload: { name: string; description?: string; config: any; tenant_id: number }) => {
    const res = await fetch(`${BASE_API_URL}/format-profiles/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to create format profile'); }
    return res.json();
  },

  updateFormatProfile: async (profileId: number, payload: { name?: string; description?: string; config?: any }) => {
    const res = await fetch(`${BASE_API_URL}/format-profiles/${profileId}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to update format profile'); }
    return res.json();
  },

  deleteFormatProfile: async (profileId: number) => {
    const res = await fetch(`${BASE_API_URL}/format-profiles/${profileId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to delete format profile');
  },

  // ═══ Phase 10 — AI-Powered Data Testing (AT1–AT14) ═══════════════════════

  // AT1 — full-table statistical profile
  profileTable: async (connectionId: number, tableName: string, sampleLimit = 5000) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/profile`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, sample_limit: sampleLimit }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Profiling failed'); }
    return res.json();
  },

  // AT2 — profile → suggested validation rules
  suggestValidationRules: async (connectionId: number, tableName: string, provider = 'ollama') => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/suggest-rules`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, provider }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Rule suggestion failed'); }
    return res.json();
  },

  // AT2 — merge accepted rules into a pipeline
  applySuggestedRules: async (pipelineId: number, rules: any[], replace = false) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/apply-rules`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pipeline_id: pipelineId, rules, replace }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Applying rules failed'); }
    return res.json();
  },

  // AT3 — natural language → validation rule
  compileNlRule: async (text: string, columns: string[] = [], tableName = '', connectionId?: number, provider = 'ollama') => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/nl-rule`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text, columns, table_name: tableName, connection_id: connectionId ?? null, provider }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Rule compilation failed'); }
    return res.json();
  },

  // AT4 — dbt schema.yml test generation
  generateDbtTests: async (connectionId: number, tableName: string) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/dbt-tests`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'dbt test generation failed'); }
    return res.json();
  },

  // AT5 — SLA data contract drafting
  draftDataContract: async (connectionId: number, tableName: string, pipelineId?: number, applyToPipeline = false) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/draft-contract`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, pipeline_id: pipelineId ?? null, apply_to_pipeline: applyToPipeline }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Contract drafting failed'); }
    return res.json();
  },

  // AT7 — distribution drift (PSI + KS)
  detectDrift: async (sourceConnectionId: number, sourceTable: string, targetConnectionId: number, targetTable: string, columns?: string[]) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/drift`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ source_connection_id: sourceConnectionId, source_table: sourceTable, target_connection_id: targetConnectionId, target_table: targetTable, columns: columns ?? null }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Drift analysis failed'); }
    return res.json();
  },

  // AT9 + AT10 — mismatch clustering & false-positive scoring
  analyzeMismatches: async (jobId: number, applyFormatPatch = false) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/analyze-mismatches`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ job_id: jobId, apply_format_patch: applyFormatPatch }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Mismatch analysis failed'); }
    return res.json();
  },

  // AT11 — synthetic edge-case test data
  generateSyntheticData: async (connectionId: number, tableName: string, rowCount = 25) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/synthetic-data`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, row_count: rowCount }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Synthetic data generation failed'); }
    return res.json();
  },

  // AT12 — freshness breach forecast
  getFreshnessForecast: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/freshness-forecast/${pipelineId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Freshness forecast failed'); }
    return res.json();
  },

  getFreshnessForecasts: async (tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/freshness-forecast?tenant_id=${tenantId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Freshness forecasts failed'); }
    return res.json();
  },

  // --- Data Preview ---
  // Rows are column-name-keyed objects (e.g. {cord_uid: "...", sha: "..."}),
  // matching the shape the backend actually returns for every connection type
  // (DB, file/DuckDB, cloud storage) -- NOT positional arrays.
  previewTableData: async (connectionId: number, tableOrQuery: string, isQuery = false, limit = 50): Promise<{ columns: string[]; rows: Record<string, any>[] }> => {
    let sql: string;
    const trimmed = (tableOrQuery || '').trim();
    if (isQuery || /^\s*(SELECT|WITH)\b/i.test(trimmed)) {
      sql = `${trimmed.replace(/;?\s*$/, '')} LIMIT ${limit}`;
    } else {
      // If already quoted or a subquery, use as-is
      if (/^["'`].*["'`]$/.test(trimmed) || trimmed.startsWith('(')) {
        sql = `SELECT * FROM ${trimmed} LIMIT ${limit}`;
      } else if (/\.(csv|json|xlsx?|parquet)$/i.test(trimmed)) {
        // File connection table (e.g. "Amazon Sale Report.csv" or accidental "public.Amazon Sale Report.csv")
        let cleanFile = trimmed;
        if (/^[a-zA-Z0-9_]+\.[^\s]+\.(csv|json|xlsx?|parquet)$/i.test(trimmed) || /^(public|default)\./i.test(trimmed)) {
          cleanFile = trimmed.replace(/^[a-zA-Z0-9_]+\./, '');
        }
        sql = `SELECT * FROM "${cleanFile.replace(/"/g, '')}" LIMIT ${limit}`;
      } else if (trimmed.includes('.')) {
        // Schema-qualified table (e.g. "public.users" or "my schema.my table")
        const parts = trimmed.split('.').map(p => `"${p.replace(/"/g, '')}"`).join('.');
        sql = `SELECT * FROM ${parts} LIMIT ${limit}`;
      } else {
        // Standard table name
        sql = `SELECT * FROM "${trimmed}" LIMIT ${limit}`;
      }
    }
    const res = await fetch(`${BASE_API_URL}/connections/test/${connectionId}/query`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ query: sql }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Preview query failed');
    }
    return res.json();
  },
};


// ── Phase 10 simulated-mode helper: realistic AT1 table profile ─────────────

export const observabilityApi = {
  getConfigs: async () => {
    const res = await fetch(`${BASE_API_URL}/observability/`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  createConfig: async (data: any) => {
    const res = await fetch(`${BASE_API_URL}/observability/`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  createConfigBatch: async (data: {
    connection_id: number;
    table_names: string[];
    enabled?: boolean;
    trend_type?: string;
    lookback_days?: number;
    max_drop_percent?: number;
    max_increase_percent?: number | null;
    email_recipients?: string[] | null;
  }) => {
    const res = await fetch(`${BASE_API_URL}/observability/batch`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Batch create failed: ${res.status}`);
    }
    return res.json();
  },
  updateConfig: async (id: number, data: any) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  deleteConfig: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders()
    });
    return res.json();
  },
  getLogs: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}/logs`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  scheduleConfig: async (id: number, data: { schedule_cron: string | null; schedule_enabled: boolean }) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}/schedule`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  runNow: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}/run-now`, {
        method: "POST",
        headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Run failed: ${res.status}`);
    }
    return res.json();
  },
  getSummary: async () => {
    const res = await fetch(`${BASE_API_URL}/observability/summary`, {
        headers: getAuthHeaders()
    });
    if (!res.ok) return [];
    return res.json();
  },
  getSchemaConfigs: async () => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-configs`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  getSchemaConfig: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${connectionId}`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  updateSchemaConfig: async (configId: number, data: any) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${configId}`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  scheduleSchemaConfig: async (configId: number, data: { schedule_cron: string | null; schedule_enabled: boolean }) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${configId}/schedule`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  runSchemaNow: async (configId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${configId}/run-now`, {
        method: "POST",
        headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Run failed: ${res.status}`);
    }
    return res.json();
  },
  getSchemaAlerts: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${connectionId}/alerts`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
};

// ── Phase 11: AI Platform & Product Gaps ───────────────────────────────────

export const phase11Service = {

  // P11-1: Incident Auto-Triage
  triageIncident: async (payload: {
    pipeline_id?: number;
    pipeline_name: string;
    source_table?: string;
    target_table?: string;
    error_text?: string;
    mismatch_count?: number;
    schema_drift?: boolean;
    row_count_delta?: number;
    created_by?: string;
    tags?: string[];
    provider?: string;
  }) => {
    const res = await fetch(`${BASE_API_URL}/incidents/triage`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Triage failed'); }
    return res.json();
  },

  // P11-2: Documentation Copilot (RAG)
  ragQuery: async (question: string, topK = 3, provider = 'ollama') => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/rag-query`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ question, top_k: topK, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'RAG query failed'); }
    return res.json();
  },

  // P11-3: Alert Deduplication
  deduplicateAlerts: async (alertItems: any[], windowMinutes = 60, minGroupSize = 3, provider = 'ollama') => {
    const res = await fetch(`${BASE_API_URL}/incidents/deduplicate-alerts`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ alert_items: alertItems, window_minutes: windowMinutes, min_group_size: minGroupSize, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Deduplication failed'); }
    return res.json();
  },

  // P11-4: AI Executive Summary
  generateExecutiveSummary: async (tenantId: number, periodLabel = 'This week', provider = 'ollama') => {
    const res = await fetch(`${BASE_API_URL}/reports/generate-summary`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ tenant_id: tenantId, period_label: periodLabel, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Summary generation failed'); }
    return res.json();
  },

  // P11-5: Validation Coverage Score
  getCoverageScore: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/coverage/${pipelineId}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Coverage score failed'); }
    return res.json();
  },

  // P11-6: SQL Optimization Advisor
  optimizeSQL: async (sql: string, provider = 'ollama') => {
    const res = await fetch(`${BASE_API_URL}/ai-testing/optimize-sql`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ sql, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'SQL analysis failed'); }
    return res.json();
  },

  // P11-7: Validation Marketplace
  getMarketplacePacks: async () => {
    const res = await fetch(`${BASE_API_URL}/marketplace/packs`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to load packs'); }
    return res.json();
  },

  getMarketplacePack: async (packId: string) => {
    const res = await fetch(`${BASE_API_URL}/marketplace/packs/${packId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Pack not found'); }
    return res.json();
  },

  recommendMarketplacePack: async (columnNames: string[]) => {
    const res = await fetch(`${BASE_API_URL}/marketplace/recommend?column_names=${encodeURIComponent(columnNames.join(','))}`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Recommendation failed'); }
    return res.json();
  },

  applyMarketplacePack: async (packId: string, pipelineId: number, replace = false) => {
    const res = await fetch(`${BASE_API_URL}/marketplace/packs/${packId}/apply`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pipeline_id: pipelineId, replace }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Apply failed'); }
    return res.json();
  },
};

export const observabilityIntelligenceService = {
  getDashboardMetrics: async () => {
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/dashboard`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch dashboard metrics'); }
    return res.json();
  },

  getPipelineObservability: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/pipelines/${pipelineId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch pipeline metrics'); }
    return res.json();
  },

  getRuleEffectiveness: async () => {
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/rules`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch rule effectiveness'); }
    return res.json();
  },

  archiveDeadRules: async (pipelineId: number, columns: string[], ruleTypes: string[]) => {
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/rules/archive-dead`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pipeline_id: pipelineId, columns, rule_types: ruleTypes }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to archive dead rules'); }
    return res.json();
  },

  getComplianceMetrics: async () => {
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/compliance`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch compliance'); }
    return res.json();
  },

  getPipelinePerformance: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/pipelines/${pipelineId}/performance`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch pipeline performance'); }
    return res.json();
  }
};

export const gitopsService = {
  getGitStatus: async () => {
    const res = await fetch(`${BASE_API_URL}/gitops/status`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch git status'); }
    return res.json();
  },

  commitChanges: async (message: string) => {
    const res = await fetch(`${BASE_API_URL}/gitops/commit`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to commit changes'); }
    return res.json();
  },

  pushChanges: async (remoteUrl: string) => {
    const res = await fetch(`${BASE_API_URL}/gitops/push`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ remote_url: remoteUrl }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to push changes'); }
    return res.json();
  },

  pullChanges: async (remoteUrl: string) => {
    const res = await fetch(`${BASE_API_URL}/gitops/pull`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ remote_url: remoteUrl }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to pull changes'); }
    return res.json();
  }
};



// ═══ Platform services — catalog, chat sessions, admin ops, incidents extras ═══
// Backs the persistence work: glossary/PII, incident comments, agent deploy
// state, chat history, diagnostics, backup, SMTP test, and the global audit log.

export const platformService = {
  // ── Data Catalog: glossary ────────────────────────────────────────────────
  getGlossary: async () => {
    const res = await fetch(`${BASE_API_URL}/catalog/glossary`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load glossary');
    return res.json();
  },
  createGlossaryTerm: async (term: { term: string; definition: string; category?: string; owner?: string; status?: string }) => {
    const res = await fetch(`${BASE_API_URL}/catalog/glossary`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(term),
    });
    if (!res.ok) throw new Error('Failed to create glossary term');
    return res.json();
  },
  updateGlossaryTerm: async (id: number, patch: any) => {
    const res = await fetch(`${BASE_API_URL}/catalog/glossary/${id}`, {
      method: 'PUT', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update glossary term');
    return res.json();
  },
  deleteGlossaryTerm: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/catalog/glossary/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete glossary term');
  },

  // ── Data Catalog: PII tag overrides ───────────────────────────────────────
  getPiiOverrides: async (connectionId: number, tableName: string): Promise<Record<string, string>> => {
    const res = await fetch(`${BASE_API_URL}/catalog/pii-overrides/${connectionId}/${encodeURIComponent(tableName)}`, { headers: getAuthHeaders() });
    if (!res.ok) return {};
    const data = await res.json();
    return data.overrides || {};
  },
  savePiiOverrides: async (connectionId: number, tableName: string, overrides: Record<string, string>) => {
    const res = await fetch(`${BASE_API_URL}/catalog/pii-overrides/${connectionId}/${encodeURIComponent(tableName)}`, {
      method: 'PUT', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ overrides }),
    });
    if (!res.ok) throw new Error('Failed to save PII overrides');
    return res.json();
  },

  // ── Incident comments & activity ──────────────────────────────────────────
  getIncidentComments: async (incidentId: number) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/comments`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load comments');
    return res.json();
  },
  addIncidentComment: async (incidentId: number, body: string, mentions: string[] = []) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/comments`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ body, mentions }),
    });
    if (!res.ok) throw new Error('Failed to post comment');
    return res.json();
  },
  getIncidentActivity: async (incidentId: number) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/activity`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load activity');
    return res.json();
  },
  addIncidentActivity: async (incidentId: number, action: string, detail?: string) => {
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/activity`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ action, detail }),
    });
    if (!res.ok) throw new Error('Failed to record activity');
    return res.json();
  },

  // ── Custom agent deploy state ─────────────────────────────────────────────
  setAgentDeployed: async (agentId: number, deployed: boolean) => {
    const res = await fetch(`${BASE_API_URL}/custom-agents/${agentId}/deploy?deployed=${deployed}`, {
      method: 'PATCH', headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to update deploy state');
    return res.json();
  },

  // ── Chat sessions ─────────────────────────────────────────────────────────
  listChatSessions: async () => {
    const res = await fetch(`${BASE_API_URL}/chat-sessions/`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load chat sessions');
    return res.json();
  },
  createChatSession: async (title: string, messages: any[] = []) => {
    const res = await fetch(`${BASE_API_URL}/chat-sessions/`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ title, messages }),
    });
    if (!res.ok) throw new Error('Failed to create chat session');
    return res.json();
  },
  updateChatSession: async (id: number, patch: { title?: string; messages?: any[] }) => {
    const res = await fetch(`${BASE_API_URL}/chat-sessions/${id}`, {
      method: 'PUT', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update chat session');
    return res.json();
  },
  deleteChatSession: async (id: number) => {
    const safeId = encodeURIComponent(String(Number(id)));
    const res = await fetch(`${BASE_API_URL}/chat-sessions/${safeId}`, { method: 'DELETE', headers: getAuthHeaders() });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete chat session');
  },
  shareChatSession: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/chat-sessions/${id}/share`, {
      method: 'POST', headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to toggle chat sharing');
    return res.json();
  },
  getPublicChatSession: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/chat-sessions/public/${id}`);
    if (!res.ok) throw new Error('Failed to fetch public chat session');
    return res.json();
  },

  // ── Admin ops ─────────────────────────────────────────────────────────────
  getDiagnostics: async () => {
    const res = await fetch(`${BASE_API_URL}/admin/diagnostics`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'Failed to load diagnostics'); }
    return res.json();
  },
  downloadBackup: async () => {
    const res = await fetch(`${BASE_API_URL}/admin/backup`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'Backup failed'); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dequa-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  },
  sendTestEmail: async (toAddress: string) => {
    const res = await fetch(`${BASE_API_URL}/admin/smtp-test`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ to_address: toAddress }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'SMTP test failed'); }
    return res.json();
  },
  getAuditLogs: async (limit: number = 200) => {
    const res = await fetch(`${BASE_API_URL}/admin/audit-logs?limit=${limit}`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load audit logs');
    return res.json();
  },

  // ── BI Validation & Data Visualization Reconciliation ─────────────────────
  getBIValidationConfigs: async () => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load BI validation configurations');
    return res.json();
  },

  createBIValidationConfig: async (payload: any) => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to create BI validation configuration');
    return res.json();
  },

  updateBIValidationConfig: async (configId: number, payload: any) => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs/${configId}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to update BI validation configuration');
    return res.json();
  },

  deleteBIValidationConfig: async (configId: number) => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs/${configId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to delete BI validation configuration');
    return res.json();
  },

  runBIValidationConfig: async (configId: number) => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs/${configId}/run`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to run BI validation');
    return res.json();
  },

  compareLiveBIValidation: async (payload: any) => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/compare-live`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to perform live BI comparison');
    return res.json();
  },

  getBIValidationResults: async (configId: number) => {
    const res = await fetch(`${BASE_API_URL}/bi-validation/results/${configId}`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load BI validation history');
    return res.json();
  },
};

export const api = apiService;
export default apiService;

