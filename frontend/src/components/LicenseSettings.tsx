import React, { useState, useEffect } from 'react';
import { Key, ShieldCheck, AlertTriangle, CheckCircle, Loader2, Award, Users, Calendar } from 'lucide-react';
import { apiOrigin } from '../services/api';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

const _apiOrigin = apiOrigin;
const BASE_API_URL = `${_apiOrigin}/api/v1`;

function getAuthHeaders(headers: Record<string, string> = {}): Record<string, string> {
  const token = localStorage.getItem('dequa_token');
  const authHeaders: Record<string, string> = { ...headers };
  if (token) {
    authHeaders['Authorization'] = `Bearer ${token}`;
  }
  return authHeaders;
}

interface LicenseStatus {
  tier: 'trial' | 'team' | 'enterprise';
  max_users: number;
  expires_at: string | null;
  days_remaining: number | null;
  is_valid: boolean;
  customer_name: string | null;
  license_key_preview: string | null;
}

interface LicenseSettingsProps {
  currentUser: any;
}

export function LicenseSettings({ currentUser }: LicenseSettingsProps) {
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [licenseKey, setLicenseKey] = useState('');
  const [activating, setActivating] = useState(false);
  const [activateSuccess, setActivateSuccess] = useState<string | null>(null);
  const [activateError, setActivateError] = useState<string | null>(null);

  const canManageLicense =
    currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin';

  useEffect(() => {
    async function fetchLicenseStatus() {
      setLoadingStatus(true);
      setStatusError(null);
      try {
        const res = await fetch(`${BASE_API_URL}/license/status`, {
          headers: getAuthHeaders(),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Failed to fetch license status (${res.status})`);
        }
        const data: LicenseStatus = await res.json();
        setLicenseStatus(data);
      } catch (e: any) {
        setStatusError(e.message || 'Failed to load license status');
      } finally {
        setLoadingStatus(false);
      }
    }

    fetchLicenseStatus();
  }, []);

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault();
    if (!licenseKey.trim()) return;

    setActivating(true);
    setActivateSuccess(null);
    setActivateError(null);

    try {
      const res = await fetch(`${BASE_API_URL}/license/activate`, {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ license_key: licenseKey.trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Activation failed (${res.status})`);
      }
      const data = await res.json();
      setActivateSuccess(data.detail || 'License activated successfully.');
      setLicenseKey('');

      // Refresh license status after activation
      const statusRes = await fetch(`${BASE_API_URL}/license/status`, {
        headers: getAuthHeaders(),
      });
      if (statusRes.ok) {
        const updatedStatus: LicenseStatus = await statusRes.json();
        setLicenseStatus(updatedStatus);
      }
    } catch (e: any) {
      setActivateError(e.message || 'License activation failed');
    } finally {
      setActivating(false);
    }
  }

  // ─── Tier badge ──────────────────────────────────────────────────────────────

  function TierBadge({ tier }: { tier: string }) {
    const styles: Record<string, string> = {
      trial:
        'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600',
      team: 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-700',
      enterprise:
        'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-700',
    };
    const cls = styles[tier] ?? styles.trial;
    return (
      <span
        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest ${cls}`}
      >
        {tier}
      </span>
    );
  }

  // ─── Expiry color ────────────────────────────────────────────────────────────

  function expiryTextClass(daysRemaining: number | null): string {
    if (daysRemaining === null) return 'text-slate-500 dark:text-slate-400';
    if (daysRemaining < 30) return 'text-red-600 dark:text-red-400';
    if (daysRemaining < 90) return 'text-amber-600 dark:text-amber-400';
    return 'text-green-600 dark:text-green-400';
  }

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Section header */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
          <ShieldCheck size={20} />
        </div>
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            License
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            View your current license status and activate a new key.
          </p>
        </div>
      </div>

      {/* Status card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          License Status
        </h3>

        {loadingStatus && (
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
            <Loader2 size={16} className="animate-spin" />
            Loading license information…
          </div>
        )}

        {!loadingStatus && statusError && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-400">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}

        {!loadingStatus && !statusError && licenseStatus && (
          <StandardKPIGrid columns={4}>
            <StandardMetricsCard
              label="License Tier"
              value={licenseStatus.tier.toUpperCase()}
              icon={Award}
              variant={licenseStatus.tier === 'enterprise' ? 'purple' : licenseStatus.tier === 'team' ? 'indigo' : 'amber'}
              trend={{
                value: licenseStatus.tier === 'enterprise' ? 'Enterprise Tier' : 'Standard Edition',
                direction: 'up'
              }}
              sparklineData={[50, 60, 75, 80, 85, 95, 100]}
            />
            <StandardMetricsCard
              label="Seat Allocation"
              value={`${licenseStatus.max_users} Users`}
              icon={Users}
              variant="cyan"
              trend={{ value: 'Full Access', direction: 'neutral' }}
              sparklineData={[5, 10, 15, 20, 25, 30, licenseStatus.max_users || 50]}
            />
            <StandardMetricsCard
              label="Days Remaining"
              value={licenseStatus.days_remaining !== null ? `${licenseStatus.days_remaining}d` : 'Perpetual'}
              icon={Calendar}
              variant={(licenseStatus.days_remaining ?? 999) > 30 ? 'emerald' : 'rose'}
              trend={{
                value: licenseStatus.expires_at ? `Expires ${new Date(licenseStatus.expires_at).toLocaleDateString()}` : 'Never Expires',
                direction: (licenseStatus.days_remaining ?? 999) > 30 ? 'up' : 'down'
              }}
              sparklineData={[180, 150, 120, 90, 60, 45, licenseStatus.days_remaining || 365]}
            />
            <StandardMetricsCard
              label="Cryptographic Proof"
              value={licenseStatus.is_valid ? 'VERIFIED' : 'INVALID'}
              icon={ShieldCheck}
              variant={licenseStatus.is_valid ? 'emerald' : 'rose'}
              trend={{ value: 'RSA 4096 Signed', direction: 'up' }}
              sparklineData={[99, 99.5, 99.8, 100, 100, 100, 100]}
            />
          </StandardKPIGrid>
        )}

        {/* Trial warning banner */}
        {!loadingStatus && licenseStatus?.tier === 'trial' && (
          <div className="flex items-start gap-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-sm text-amber-800 dark:text-amber-300">
              You are on the free trial plan ({licenseStatus.max_users} users max).{' '}
              To unlock more users and priority support, contact the product owner to obtain a license key.
            </p>
          </div>
        )}
      </div>

      {/* License activation form — only for admins */}
      {canManageLicense && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Key size={15} className="text-slate-500 dark:text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Activate License Key
            </h3>
          </div>

          <form onSubmit={handleActivate} className="space-y-3">
            <div>
              <label
                htmlFor="license-key-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                License Key
              </label>
              <input
                id="license-key-input"
                type="text"
                value={licenseKey}
                onChange={(e) => {
                  setLicenseKey(e.target.value);
                  setActivateSuccess(null);
                  setActivateError(null);
                }}
                placeholder="DEQUA-XXXXX-XXXXX-XXXXX-XXXXXXXX"
                spellCheck={false}
                className="w-full font-mono text-sm px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
              />
            </div>

            <button
              type="submit"
              disabled={activating || !licenseKey.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 dark:disabled:bg-indigo-800 text-white transition focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
            >
              {activating ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Activating…
                </>
              ) : (
                <>
                  <Key size={14} />
                  Activate License
                </>
              )}
            </button>
          </form>

          {/* Success message */}
          {activateSuccess && (
            <div className="flex items-start gap-2 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 px-4 py-3 text-sm text-green-700 dark:text-green-400">
              <CheckCircle size={15} className="mt-0.5 shrink-0" />
              <span>{activateSuccess}</span>
            </div>
          )}

          {/* Error message */}
          {activateError && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-400">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{activateError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
