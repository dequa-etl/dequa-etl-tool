import React, { useState, useEffect, useCallback } from 'react';
import {
  Ticket, Plus, Pencil, Trash2, Loader2, AlertTriangle, CheckCircle,
  Copy, Zap, RefreshCw, X, PlugZap} from 'lucide-react';
import { apiOrigin } from '../services/api';

const BASE_API_URL = `${apiOrigin}/api/v1`;

function getAuthHeaders(headers: Record<string, string> = {}): Record<string, string> {
  const token = localStorage.getItem('dequa_token');
  const authHeaders: Record<string, string> = { ...headers };
  if (token) {
    authHeaders['Authorization'] = `Bearer ${token}`;
  }
  return authHeaders;
}

interface TicketIntegration {
  id: number;
  name: string;
  provider: 'jira' | 'azure_devops' | 'servicenow';
  base_url: string;
  project_key: string;
  email: string | null;
  issue_type: string;
  is_active: boolean;
  auto_create: boolean;
  has_token: boolean;
  status_mapping: Record<string, unknown> | null;
  sync_status: boolean;
  sync_comments: boolean;
  sync_assignee: boolean;
  webhook_path: string | null;
  created_at: string | null;
  updated_at: string | null;
}

interface TestResult {
  success: boolean;
  message: string;
  simulated?: boolean;
}

const PROVIDER_LABELS: Record<string, string> = {
  jira: 'Jira',
  azure_devops: 'Azure DevOps',
  servicenow: 'ServiceNow',
};

const EMPTY_FORM = {
  name: '',
  provider: 'jira' as TicketIntegration['provider'],
  base_url: '',
  project_key: '',
  email: '',
  api_token: '',
  issue_type: 'Bug',
  is_active: true,
  auto_create: false,
  sync_status: true,
  sync_comments: true,
  sync_assignee: true,
};

type FormState = typeof EMPTY_FORM;

export function TicketIntegrationSettings({ currentUser }: { currentUser: any }) {
  const [integrations, setIntegrations] = useState<TicketIntegration[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [testingId, setTestingId] = useState<number | null>(null);
  const [testResults, setTestResults] = useState<Record<number, TestResult>>({});
  const [rotatingId, setRotatingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const isAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin';

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      const res = await fetch(`${BASE_API_URL}/integrations/tickets/`, { headers: getAuthHeaders() });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed to load integrations (${res.status})`);
      }
      setIntegrations(await res.json());
    } catch (e: any) {
      setListError(e.message || 'Failed to load ticket integrations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadIntegrations(); }, [loadIntegrations]);

  function openCreate() {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setFormError(null);
    setFormSuccess(null);
    setShowForm(true);
  }

  function openEdit(integration: TicketIntegration) {
    setEditingId(integration.id);
    setForm({
      name: integration.name,
      provider: integration.provider,
      base_url: integration.base_url,
      project_key: integration.project_key,
      email: integration.email || '',
      api_token: '', // never pre-fill; blank keeps stored credential
      issue_type: integration.issue_type || 'Bug',
      is_active: integration.is_active,
      auto_create: integration.auto_create,
      sync_status: integration.sync_status,
      sync_comments: integration.sync_comments,
      sync_assignee: integration.sync_assignee,
    });
    setFormError(null);
    setFormSuccess(null);
    setShowForm(true);
  }

  function updateForm(patch: Partial<FormState>) {
    setForm(prev => ({ ...prev, ...patch }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        provider: form.provider,
        base_url: form.base_url.trim(),
        project_key: form.project_key.trim(),
        issue_type: form.issue_type.trim() || 'Bug',
        is_active: form.is_active,
        auto_create: form.auto_create,
        sync_status: form.sync_status,
        sync_comments: form.sync_comments,
        sync_assignee: form.sync_assignee,
      };
      if (form.email.trim()) payload.email = form.email.trim();
      if (form.api_token.trim()) payload.api_token = form.api_token.trim();

      const res = await fetch(
        editingId ? `${BASE_API_URL}/integrations/tickets/${editingId}` : `${BASE_API_URL}/integrations/tickets/`,
        {
          method: editingId ? 'PUT' : 'POST',
          headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(typeof err.detail === 'string' ? err.detail : `Save failed (${res.status})`);
      }
      setFormSuccess(editingId ? 'Integration updated.' : 'Integration created.');
      setShowForm(false);
      await loadIntegrations();
    } catch (e: any) {
      setFormError(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest(id: number) {
    setTestingId(id);
    try {
      const res = await fetch(`${BASE_API_URL}/integrations/tickets/${id}/test`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      setTestResults(prev => ({
        ...prev,
        [id]: { success: !!data.success, message: data.message || (data.success ? 'Connected.' : 'Test failed.'), simulated: data.simulated },
      }));
    } catch (e: any) {
      setTestResults(prev => ({ ...prev, [id]: { success: false, message: e.message || 'Test failed' } }));
    } finally {
      setTestingId(null);
    }
  }

  async function handleRotateSecret(id: number) {
    setRotatingId(id);
    try {
      await fetch(`${BASE_API_URL}/integrations/tickets/${id}/rotate-secret`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      await loadIntegrations();
    } finally {
      setRotatingId(null);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm('Delete this integration? Linked tickets stay linked — only the connection is removed.')) return;
    setDeletingId(id);
    try {
      await fetch(`${BASE_API_URL}/integrations/tickets/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      await loadIntegrations();
    } finally {
      setDeletingId(null);
    }
  }

  function copyWebhook(path: string) {
    navigator.clipboard.writeText(`${window.location.origin}${path}`).catch(() => {});
  }

  // ─── Field helpers ───────────────────────────────────────────────────────────

  function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={checked}
          onChange={e => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        {label}
      </label>
    );
  }

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500';
  const labelCls = 'block text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1';

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Section header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
            <Ticket size={20} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Ticketing Integrations</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Connect Jira, Azure DevOps, or ServiceNow to file incidents as real tickets and keep them in sync.
            </p>
          </div>
        </div>
        {isAdmin && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-sm font-medium text-white"
          >
            <Plus size={16} /> Add Integration
          </button>
        )}
      </div>

      {/* List */}
      {loading && (
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
          <Loader2 size={16} className="animate-spin" /> Loading integrations…
        </div>
      )}

      {!loading && listError && (
        <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-400">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> <span>{listError}</span>
        </div>
      )}

      {!loading && !listError && integrations.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No ticketing integrations yet. Incidents fall back to simulated tracker IDs until you connect one.
        </div>
      )}

      <div className="space-y-4">
        {integrations.map(it => (
          <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                  {PROVIDER_LABELS[it.provider] ?? it.provider}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{it.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {it.project_key} · {it.base_url}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {it.is_active ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-green-100 dark:bg-green-900/40 px-2 py-0.5 text-xs font-semibold text-green-700 dark:text-green-300">
                    <CheckCircle size={12} /> Active
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">Inactive</span>
                )}
                {it.auto_create && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 dark:bg-indigo-900/40 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    <Zap size={12} /> Auto-create
                  </span>
                )}
              </div>
            </div>

            {/* Sync flags + webhook URL */}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Status sync: {it.sync_status ? 'on' : 'off'}</span>
              <span>Comments: {it.sync_comments ? 'on' : 'off'}</span>
              <span>Assignee: {it.sync_assignee ? 'on' : 'off'}</span>
              <span>Credential: {it.has_token ? 'stored' : 'none'}</span>
            </div>

            {it.webhook_path && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                <PlugZap size={14} className="text-slate-400 shrink-0" />
                <code className="text-xs text-slate-600 dark:text-slate-300 break-all flex-1 min-w-0">
                  {`${typeof window !== 'undefined' ? window.location.origin : ''}${it.webhook_path}`}
                </code>
                <button onClick={() => copyWebhook(it.webhook_path!)} title="Copy webhook URL"
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400">
                  <Copy size={14} />
                </button>
                <button onClick={() => handleRotateSecret(it.id)} disabled={rotatingId === it.id || !isAdmin} title="Rotate secret (invalidates old URL)"
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 disabled:opacity-50">
                  <RefreshCw size={14} className={rotatingId === it.id ? 'animate-spin' : ''} />
                </button>
              </div>
            )}

            {testResults[it.id] && (
              <div className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${testResults[it.id].success ? 'bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300' : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400'}`}>
                {testResults[it.id].success ? <CheckCircle size={15} className="mt-0.5 shrink-0" /> : <AlertTriangle size={15} className="mt-0.5 shrink-0" />}
                <span>{testResults[it.id].message}{testResults[it.id].simulated ? ' (simulated mode)' : ''}</span>
              </div>
            )}

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button onClick={() => handleTest(it.id)} disabled={testingId === it.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">
                  {testingId === it.id ? <Loader2 size={13} className="animate-spin" /> : <Zap size={13} />} Test Connection
                </button>
                <button onClick={() => openEdit(it)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Pencil size={13} /> Edit
                </button>
                <button onClick={() => handleDelete(it.id)} disabled={deletingId === it.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50">
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Create / Edit modal */}
      {showForm && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => setShowForm(false)}>
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
               onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {editingId ? 'Edit Integration' : 'New Ticketing Integration'}
              </h3>
              <button onClick={() => setShowForm(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 px-3 py-2 text-sm text-red-700 dark:text-red-400">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" /> <span>{formError}</span>
              </div>
            )}
            {formSuccess && (
              <div className="flex items-center gap-2 rounded-lg bg-green-50 dark:bg-green-950/30 px-3 py-2 text-sm text-green-700 dark:text-green-300">
                <CheckCircle size={14} /> <span>{formSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className={labelCls}>Name</label>
                <input required value={form.name} onChange={e => updateForm({ name: e.target.value })}
                       placeholder="e.g. Acme Engineering Jira" className={inputCls} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Provider</label>
                  <select value={form.provider} onChange={e => updateForm({ provider: e.target.value as FormState['provider'] })} className={inputCls}>
                    <option value="jira">Jira</option>
                    <option value="azure_devops">Azure DevOps</option>
                    <option value="servicenow">ServiceNow</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>{form.provider === 'jira' ? 'Project Key' : form.provider === 'azure_devops' ? 'Project Name' : 'Instance'}</label>
                  <input required value={form.project_key} onChange={e => updateForm({ project_key: e.target.value })}
                         placeholder={form.provider === 'jira' ? 'ENG' : form.provider === 'azure_devops' ? 'DataPlatform' : 'Leave empty'} className={inputCls} />
                </div>
              </div>

              <div>
                <label className={labelCls}>Base URL</label>
                <input required value={form.base_url} onChange={e => updateForm({ base_url: e.target.value })}
                       placeholder={form.provider === 'jira' ? 'https://acme.atlassian.net'
                         : form.provider === 'azure_devops' ? 'https://dev.azure.com/your-org'
                         : 'https://acme.service-now.com'}
                       className={inputCls} />
              </div>

              {form.provider !== 'azure_devops' && (
                <div>
                  <label className={labelCls}>{form.provider === 'jira' ? 'Account Email' : 'Username'}</label>
                  <input type="email" required value={form.email} onChange={e => updateForm({ email: e.target.value })}
                         placeholder="you@company.com" className={inputCls} />
                </div>
              )}

              <div>
                <label className={labelCls}>
                  {form.provider === 'azure_devops' ? 'Personal Access Token' : form.provider === 'jira' ? 'API Token' : 'Password'}
                  {editingId && <span className="normal-case text-slate-400"> (leave blank to keep stored)</span>}
                </label>
                <input type="password" value={form.api_token} onChange={e => updateForm({ api_token: e.target.value })}
                       required={!editingId} autoComplete="new-password" className={inputCls} />
              </div>

              {form.provider !== 'servicenow' && (
                <div>
                  <label className={labelCls}>Issue / Work Item Type</label>
                  <input value={form.issue_type} onChange={e => updateForm({ issue_type: e.target.value })} placeholder="Bug" className={inputCls} />
                </div>
              )}

              <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                <Toggle label="Active" checked={form.is_active} onChange={v => updateForm({ is_active: v })} />
                <Toggle label="Auto-create tickets for new incidents" checked={form.auto_create} onChange={v => updateForm({ auto_create: v })} />
                <Toggle label="Sync status changes" checked={form.sync_status} onChange={v => updateForm({ sync_status: v })} />
                <Toggle label="Mirror comments" checked={form.sync_comments} onChange={v => updateForm({ sync_comments: v })} />
                <Toggle label="Sync assignee changes" checked={form.sync_assignee} onChange={v => updateForm({ sync_assignee: v })} />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowForm(false)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {editingId ? 'Save Changes' : 'Create Integration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
