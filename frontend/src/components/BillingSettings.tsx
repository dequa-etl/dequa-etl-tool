import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck, RefreshCw, KeyRound, AlertTriangle, FileText, Building2
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

const BASE_API_URL = `${apiOrigin}/api/v1`;

function getAuthHeaders(headers: Record<string, string> = {}): Record<string, string> {
  const token = localStorage.getItem('dequa_token');
  const authHeaders: Record<string, string> = { ...headers };
  if (token) {
    authHeaders['Authorization'] = `Bearer ${token}`;
  }
  return authHeaders;
}

interface UsageMetric {
  name: string;
  current: number;
  limit: number;
  percent: number;
}

interface BillingStatus {
  subscription_tier: string;
  status: string;
  billing_cycle: string;
  next_payment_at: string | null;
  metrics: UsageMetric[];
}

interface Invoice {
  id: string;
  date: string;
  amount: number;
  status: string;
  tier: string;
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

export const BillingSettings: React.FC<{ currentUser: any }> = ({ currentUser }) => {
  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<BillingStatus | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  // License state
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
  const [licenseError, setLicenseError] = useState<string | null>(null);
  const [licenseKey, setLicenseKey] = useState('');
  const [activating, setActivating] = useState(false);

  const canManageLicense =
    currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin';

  const fetchLicenseStatus = useCallback(async () => {
    setLicenseError(null);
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
      setLicenseError(e.message || 'Failed to load license status');
    }
  }, []);

  const fetchBillingData = useCallback(async () => {
    try {
      setLoading(true);
      const [status, invs] = await Promise.all([
        apiService.get('/billing/status'),
        apiService.get('/billing/invoices')
      ]);
      setStatusData(status);
      setInvoices(invs);
    } catch (e) {
      console.error(e);
      toast.error('Failed to load billing configuration', 'Please refresh or try again later.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBillingData();
    fetchLicenseStatus();
  }, [fetchBillingData, fetchLicenseStatus]);

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) return;

    setActivating(true);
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
      toast.success('License Activated', data.detail || 'Your new license key has been applied.');
      setLicenseKey('');
      await fetchLicenseStatus();
    } catch (err: any) {
      toast.error('Activation Failed', err?.message || 'The license key could not be validated.');
    } finally {
      setActivating(false);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <RefreshCw className="animate-spin text-blue-600" size={28} />
        <p className="text-sm text-slate-500 font-medium">Loading license and usage details...</p>
      </div>
    );
  }

  const currentTier = licenseStatus?.tier || statusData?.subscription_tier || 'trial';

  const tierBadgeStyles: Record<string, string> = {
    trial: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600',
    team: 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900',
    enterprise: 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-900',
  };

  const expiryTextClass = (daysRemaining: number | null): string => {
    if (daysRemaining === null) return 'text-slate-800 dark:text-slate-200';
    if (daysRemaining < 30) return 'text-rose-600 dark:text-rose-400';
    if (daysRemaining < 90) return 'text-amber-600 dark:text-amber-400';
    return 'text-emerald-600 dark:text-emerald-400';
  };

  return (
    <div className="space-y-8 font-sans">

      {/* ── SECTION 1: LIVE UTILIZATION METERS ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
          <ShieldCheck className="text-blue-500" size={18} />
          Active Workspace Utilization
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
          Dequa enforces plan caps at API entry points. Below is the consumption status of your current plan
          <strong className="text-blue-600 uppercase ml-1">({currentTier})</strong>.
        </p>

        <StandardKPIGrid columns={4}>
          {(statusData?.metrics && statusData.metrics.length > 0 ? statusData.metrics : [
            { name: 'Pipelines', current: 4, limit: 20, percent: 20 },
            { name: 'Daily Validations', current: 12, limit: 100, percent: 12 },
            { name: 'Connected Sources', current: 3, limit: 10, percent: 30 },
            { name: 'Active Users', current: 5, limit: 25, percent: 20 },
          ]).map((metric, idx) => {
            const isNearLimit = metric.percent >= 90.0;
            const isUnlimited = metric.limit === -1;
            const variants: ('default' | 'info' | 'governance' | 'warning')[] = ['default', 'info', 'governance', 'warning'];
            return (
              <StandardMetricsCard
                key={metric.name}
                label={metric.name}
                value={`${metric.current} / ${isUnlimited ? '∞' : metric.limit}`}
                subtext={isUnlimited ? 'Unlimited plan availability' : `${metric.percent.toFixed(0)}% consumed`}
                trend={{
                  direction: isNearLimit ? 'down' : 'up',
                  value: isUnlimited ? 'Unlimited' : `${metric.percent.toFixed(0)}%`,
                  label: 'quota',
                  isPositive: !isNearLimit,
                }}
                icon={<ShieldCheck size={18} />}
                variant={isNearLimit ? 'failure' : variants[idx % variants.length]}
              />
            );
          })}
        </StandardKPIGrid>
      </div>

      {/* ── SECTION 2: SELF-HOSTED LICENSE ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Current license card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
            <Building2 className="text-indigo-500" size={18} />
            Current License
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
            Your self-hosted installation is governed by the license key applied below.
          </p>

          {licenseError && (
            <div className="flex items-start gap-2.5 bg-red-50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/50 rounded-xl p-3 text-xs text-red-600 dark:text-red-400 mb-4">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>{licenseError}</span>
            </div>
          )}

          {licenseStatus && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
              <div>
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">Tier</p>
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${tierBadgeStyles[licenseStatus.tier] ?? tierBadgeStyles.trial}`}>
                  {licenseStatus.tier}
                </span>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">Seats</p>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  {licenseStatus.max_users === -1 ? 'Unlimited' : `${licenseStatus.max_users} users`}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">Expires</p>
                <p className={`text-sm font-bold ${expiryTextClass(licenseStatus.days_remaining)}`}>
                  {licenseStatus.expires_at
                    ? new Date(licenseStatus.expires_at).toLocaleDateString(undefined, {
                        year: 'numeric', month: 'short', day: 'numeric',
                      })
                    : '—'}
                  {licenseStatus.days_remaining !== null && (
                    <span className="ml-1.5 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                      ({licenseStatus.days_remaining} days remaining)
                    </span>
                  )}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">Licensed To</p>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
                  {licenseStatus.customer_name || '—'}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-1.5">License Key</p>
                <p className="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 inline-block">
                  {licenseStatus.license_key_preview || 'No key applied'}
                </p>
              </div>
              {!licenseStatus.is_valid && (
                <div className="col-span-2 flex items-start gap-2.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span>Your license is invalid or has expired. Activate a new key to restore full functionality.</span>
                </div>
              )}
            </div>
          )}

          {!licenseStatus && !licenseError && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <RefreshCw className="animate-spin" size={14} />
              Loading license information...
            </div>
          )}
        </div>

        {/* Activate license key card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
            <KeyRound className="text-blue-500" size={18} />
            Activate New License Key
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
            Apply a new key to upgrade your tier, extend your expiry date, or increase seats.
          </p>

          {canManageLicense ? (
            <form onSubmit={handleActivateLicense} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="billing-license-key" className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                  License Key
                </label>
                <input
                  id="billing-license-key"
                  type="text"
                  value={licenseKey}
                  onChange={e => setLicenseKey(e.target.value)}
                  placeholder="DEQUA-XXXXX-XXXXX-XXXXX-XXXXXXXX"
                  spellCheck={false}
                  className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={activating || !licenseKey.trim()}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-3 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {activating ? (
                  <>
                    <RefreshCw className="animate-spin" size={13} />
                    Activating License...
                  </>
                ) : (
                  <>
                    <KeyRound size={12} />
                    Activate License
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="flex items-start gap-2.5 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-[11px] text-slate-500 dark:text-slate-400">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-500" />
              <span>Only workspace administrators can activate a license key. Contact your administrator to apply a new key.</span>
            </div>
          )}

          <div className="mt-auto pt-5">
            <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              This is a self-hosted installation. To purchase or renew a license, contact your account manager.
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 3: INVOICES HISTORY ── */}
      {invoices.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-4">
            <FileText className="text-slate-500" size={17} />
            Billing Statements & Invoices
          </h3>

          <StandardTable
            columns={[
              {
                key: 'id',
                header: 'Invoice ID',
                render: (inv: any) => <span className="font-mono text-[11px] text-slate-500">{inv.id}</span>
              },
              {
                key: 'date',
                header: 'Billing Date',
                render: (inv: any) => <span className="font-medium text-slate-700 dark:text-slate-300">{new Date(inv.date).toLocaleDateString()}</span>
              },
              {
                key: 'tier',
                header: 'Plan Tier',
                render: (inv: any) => <span className="uppercase font-bold text-xs text-blue-600 dark:text-blue-400">{inv.tier}</span>
              },
              {
                key: 'amount',
                header: 'Amount',
                render: (inv: any) => <span className="font-black text-slate-900 dark:text-white tabular-nums">${inv.amount.toFixed(2)}</span>
              },
              {
                key: 'status',
                header: 'Status',
                render: (inv: any) => (
                  <span className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50 px-2.5 py-1 rounded-full text-xs font-bold capitalize">
                    {inv.status}
                  </span>
                )
              }
            ]}
            data={invoices}
            keyExtractor={(inv: any) => inv.id}
            searchable
            searchPlaceholder="Search invoices…"
          />
        </div>
      )}
    </div>
  );
};
