import React, { useState, useEffect, useCallback } from 'react';
import {
  HeartHandshake, Activity, ShieldAlert, AlertTriangle, CheckCircle2,
  TrendingUp, TrendingDown, Users, DollarSign, Sparkles, RefreshCw,
  Send, ArrowUpRight, Filter, Search, ChevronRight, X, Star,
  FileText, Zap, BarChart3, Clock, AlertCircle, ShieldCheck, Layers
} from 'lucide-react';
import { apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

interface ComponentScores {
  login: number;
  pipeline: number;
  validation: number;
  ai: number;
  incident: number;
  contract: number;
  engagement: number;
}

interface TelemetryMetrics {
  active_users: number;
  pipelines: number;
  validations: number;
  ai_interactions: number;
  incidents: number;
  contracts: number;
  days_since_login: number;
  trend_pct: number;
}

interface AccountHealth {
  id: number;
  name: string;
  industry: string;
  cloud_platform: string;
  team_size: number;
  primary_contact_email: string;
  pilot_status: string;
  activation_pct: number;
  nps_score: number | null;
  health_score: number;
  health_status: 'HEALTHY' | 'ATTENTION' | 'AT_RISK';
  scores: ComponentScores;
  churn_risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  churn_risk_factors: string[];
  conversion_probability_pct: number;
  expansion_potential: 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
  estimated_expansion_arr: number;
  recommended_intervention: string;
  metrics: TelemetryMetrics;
  last_calculated_at: string;
}

interface CustomerSuccessOverview {
  total_accounts: number;
  healthy_count: number;
  attention_count: number;
  at_risk_count: number;
  avg_health_score: number;
  avg_nps: number;
  avg_conversion_probability: number;
  total_expansion_pipeline_arr: number;
  top_risk_factors: Array<{ factor: string; count: number }>;
  urgent_interventions: Array<{
    account_id: number;
    account_name: string;
    health_score: number;
    health_status: string;
    risk_level: string;
    recommendation: string;
    primary_contact: string;
  }>;
}

export const CustomerSuccessDashboard: React.FC = () => {
  const [overview, setOverview] = useState<CustomerSuccessOverview | null>(null);
  const [accounts, setAccounts] = useState<AccountHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals & Drawers
  const [selectedAccount, setSelectedAccount] = useState<AccountHealth | null>(null);
  const [interventionModalAccount, setInterventionModalAccount] = useState<AccountHealth | null>(null);
  const [interventionForm, setInterventionForm] = useState({
    intervention_type: 'CTO_OUTREACH',
    severity: 'P1',
    notes: '',
    assigned_owner: 'CTO Office'
  });
  const [recalculatingId, setRecalculatingId] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('dequa_token');
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (searchQuery) params.append('search', searchQuery);

      const [resOverview, resAccounts] = await Promise.all([
        fetch(`${apiOrigin}/api/v1/customer-success/overview`, { headers }),
        fetch(`${apiOrigin}/api/v1/customer-success/accounts?${params.toString()}`, { headers })
      ]);

      if (resOverview.ok) {
        const dataOverview = await resOverview.json();
        setOverview(dataOverview);
      }
      if (resAccounts.ok) {
        const dataAccounts = await resAccounts.json();
        setAccounts(dataAccounts);
      }
    } catch (err) {
      console.error('Failed to load customer success telemetry', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Recalculate Health
  const handleRecalculate = async (accountId: number) => {
    setRecalculatingId(accountId);
    try {
      const token = localStorage.getItem('dequa_token');
      const res = await fetch(`${apiOrigin}/api/v1/customer-success/accounts/${accountId}/recalculate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({})
      });
      if (res.ok) {
        toast.success('Account health score updated with latest telemetry');
        await fetchData();
      } else {
        toast.error('Failed to recalculate health');
      }
    } catch (err) {
      console.error(err);
      toast.error('Network error during recalculation');
    } finally {
      setRecalculatingId(null);
    }
  };

  // Submit Intervention Log
  const handleLogIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interventionModalAccount) return;

    try {
      const token = localStorage.getItem('dequa_token');
      const res = await fetch(`${apiOrigin}/api/v1/customer-success/accounts/${interventionModalAccount.id}/log-intervention`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(interventionForm)
      });
      if (res.ok) {
        toast.success(`Intervention logged and dispatched for ${interventionModalAccount.name}`);
        setInterventionModalAccount(null);
        setInterventionForm({
          intervention_type: 'CTO_OUTREACH',
          severity: 'P1',
          notes: '',
          assigned_owner: 'CTO Office'
        });
        await fetchData();
      } else {
        toast.error('Failed to record intervention');
      }
    } catch (err) {
      console.error(err);
      toast.error('Network error');
    }
  };

  // Seed Cohort Telemetry
  const handleSeedTelemetry = async () => {
    try {
      const token = localStorage.getItem('dequa_token');
      const res = await fetch(`${apiOrigin}/api/v1/customer-success/seed-telemetry`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.ok) {
        toast.success('Refreshed rich telemetry across design partner cohort');
        await fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive CS Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-900/40 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5">
                <HeartHandshake className="w-3.5 h-3.5" />
                Customer Health & Telemetry
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Live Monitoring
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              Customer Health & Churn Risk Engine
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              7-factor weighted health scoring, real-time churn risk detection, conversion probability,
              and expansion opportunity forecasting for the Founding Design Partner cohort.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleSeedTelemetry}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/10 text-xs font-semibold backdrop-blur-md transition-all shadow-sm"
              title="Refresh and simulate cohort telemetry"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Simulate Cohort Telemetry</span>
            </button>
            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Metrics</span>
            </button>
          </div>
        </div>

        {/* Decorative Grid Background */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,rgba(99,102,241,0.15),transparent_50%)] pointer-events-none" />
      </div>

      {/* 6 Top-Level KPI Tiles */}
      {overview && (
        <StandardKPIGrid columns={6}>
          <StandardMetricsCard
            label="Healthy Accounts"
            value={overview.healthy_count}
            subtext={`Score ≥ 80 · / ${overview.total_accounts}`}
            trend={{ value: `${overview.healthy_count} of ${overview.total_accounts}`, direction: 'up', isPositive: true }}
            icon={<CheckCircle2 className="w-5 h-5" />}
            variant="success"
          />
          <StandardMetricsCard
            label="Needs Attention"
            value={overview.attention_count}
            subtext="Health Score 50 - 79"
            trend={{ value: `${overview.attention_count} accounts`, direction: 'neutral', isPositive: overview.attention_count === 0 }}
            icon={<AlertTriangle className="w-5 h-5" />}
            variant="warning"
          />
          <StandardMetricsCard
            label="At-Risk Critical"
            value={overview.at_risk_count}
            subtext="Health Score < 50"
            trend={{ value: `${overview.at_risk_count} critical`, direction: 'down', isPositive: false }}
            icon={<ShieldAlert className="w-5 h-5" />}
            variant="failure"
          />
          <StandardMetricsCard
            label="Average Health"
            value={`${overview.avg_health_score}/100`}
            subtext="7-Factor Weighted Score"
            trend={{ value: overview.avg_health_score >= 80 ? 'Optimal' : 'Needs Review', direction: 'up', isPositive: overview.avg_health_score >= 80 }}
            icon={<Activity className="w-5 h-5" />}
            variant="governance"
          />
          <StandardMetricsCard
            label="Conversion Prob."
            value={`${overview.avg_conversion_probability}%`}
            subtext="Paid MSA Forecast"
            trend={{ value: 'Cohort Avg', direction: 'up', isPositive: true }}
            icon={<Zap className="w-5 h-5" />}
            variant="default"
          />
          <StandardMetricsCard
            label="Expansion Pipeline"
            value={`$${(overview.total_expansion_pipeline_arr / 1000).toFixed(0)}k`}
            subtext="Cross-sell / Seats"
            trend={{ value: 'ARR Pipeline', direction: 'up', isPositive: true }}
            icon={<DollarSign className="w-5 h-5" />}
            variant="info"
          />
        </StandardKPIGrid>
      )}

      {/* Urgent Intervention Callout (if accounts in attention or at-risk) */}
      {overview && overview.urgent_interventions.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="p-2 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
              <AlertCircle className="w-5 h-5" />
            </span>
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  {overview.urgent_interventions.length} Account(s) Triggered Friction or Inactivity Flags
                </h3>
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Proactive Customer Success Active
                </span>
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300/80 mt-1">
                Automated risk engine detected declining usage or stalled onboarding. Review recommended interventions below.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
                {overview.urgent_interventions.map((item) => (
                  <div
                    key={item.account_id}
                    className="p-2.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/60 rounded-lg flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white mr-2">{item.account_name}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        item.health_status === 'AT_RISK'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                      }`}>
                        {item.health_score} / 100 ({item.health_status})
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-sm">
                        {item.recommendation}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        const acc = accounts.find((a) => a.id === item.account_id);
                        if (acc) setInterventionModalAccount(acc);
                      }}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded text-[11px] whitespace-nowrap ml-2 shadow-xs transition-colors"
                    >
                      Dispatch Intervention
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {(['all', 'HEALTHY', 'ATTENTION', 'AT_RISK'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {st === 'all' && `All Accounts (${accounts.length})`}
              {st === 'HEALTHY' && `🟢 Healthy (${overview?.healthy_count || 0})`}
              {st === 'ATTENTION' && `🟡 Attention (${overview?.attention_count || 0})`}
              {st === 'AT_RISK' && `🔴 At-Risk (${overview?.at_risk_count || 0})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search account or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Account Health Cards Grid */}
      <div className="space-y-4">
        {accounts.map((account) => {
          const isHealthy = account.health_status === 'HEALTHY';
          const isAttention = account.health_status === 'ATTENTION';
          const isAtRisk = account.health_status === 'AT_RISK';

          return (
            <div
              key={account.id}
              className={`p-5 bg-white dark:bg-slate-900 border rounded-2xl shadow-xs transition-all hover:shadow-md ${
                isHealthy
                  ? 'border-slate-200 dark:border-slate-800'
                  : isAttention
                  ? 'border-amber-300 dark:border-amber-800/80 bg-amber-50/20'
                  : 'border-rose-300 dark:border-rose-800/80 bg-rose-50/20'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                {/* Account Details & Badges */}
                <div className="space-y-3 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {account.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {account.industry}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      {account.cloud_platform}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                      {account.team_size} Eng Seats
                    </span>
                    <span className="text-xs text-slate-400">
                      Contact: <span className="font-mono text-slate-600 dark:text-slate-300">{account.primary_contact_email}</span>
                    </span>
                  </div>

                  {/* 7-Factor Health Score Breakdown Segment Bars */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      <span className="flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-indigo-500" />
                        7-Factor Health Breakdown (Max 100 pts)
                      </span>
                      <span className="text-slate-500 text-[11px]">
                        Last evaluated: {new Date(account.last_calculated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Login (20%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.login} <span className="text-[10px] text-slate-400 font-normal">/ 20</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-indigo-500 h-full rounded-full" style={{ width: `${(account.scores.login / 20) * 100}%` }} />
                        </div>
                      </div>

                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Pipelines (20%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.pipeline} <span className="text-[10px] text-slate-400 font-normal">/ 20</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-blue-500 h-full rounded-full" style={{ width: `${(account.scores.pipeline / 20) * 100}%` }} />
                        </div>
                      </div>

                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Validation (20%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.validation} <span className="text-[10px] text-slate-400 font-normal">/ 20</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${(account.scores.validation / 20) * 100}%` }} />
                        </div>
                      </div>

                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">AI Usage (10%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.ai} <span className="text-[10px] text-slate-400 font-normal">/ 10</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-purple-500 h-full rounded-full" style={{ width: `${(account.scores.ai / 10) * 100}%` }} />
                        </div>
                      </div>

                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Incidents (10%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.incident} <span className="text-[10px] text-slate-400 font-normal">/ 10</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-amber-500 h-full rounded-full" style={{ width: `${(account.scores.incident / 10) * 100}%` }} />
                        </div>
                      </div>

                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Contracts (10%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.contract} <span className="text-[10px] text-slate-400 font-normal">/ 10</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-teal-500 h-full rounded-full" style={{ width: `${(account.scores.contract / 10) * 100}%` }} />
                        </div>
                      </div>

                      <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <div className="text-slate-400 text-[10px] uppercase font-semibold">Team (10%)</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {account.scores.engagement} <span className="text-[10px] text-slate-400 font-normal">/ 10</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-1 overflow-hidden">
                          <div className="bg-pink-500 h-full rounded-full" style={{ width: `${(account.scores.engagement / 10) * 100}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Telemetry Metrics Row */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 pt-1">
                    <div className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-500" />
                      <span><strong>{account.metrics.active_users}</strong> / {account.team_size} active users</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-500" />
                      <span><strong>{account.metrics.pipelines}</strong> pipelines</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BarChart3 className="w-3.5 h-3.5 text-emerald-500" />
                      <span><strong>{account.metrics.validations}</strong> runs (7d)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {account.metrics.trend_pct >= 0 ? (
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 text-rose-500" />
                      )}
                      <span className={account.metrics.trend_pct >= 0 ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                        {account.metrics.trend_pct > 0 ? `+${account.metrics.trend_pct}%` : `${account.metrics.trend_pct}%`} WoW
                      </span>
                    </div>
                    {account.nps_score !== null && (
                      <div className="flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>NPS: <strong>{account.nps_score}/10</strong></span>
                      </div>
                    )}
                  </div>

                  {/* Detected Churn Risks (if any) */}
                  {account.churn_risk_factors.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" />
                        Risk Flags:
                      </span>
                      {account.churn_risk_factors.map((factor, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900"
                        >
                          ⚠️ {factor}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Prescriptive Recommended Next Action */}
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex items-start gap-2 text-xs">
                    <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <span className="font-bold text-slate-900 dark:text-white mr-1.5">
                        Recommended CS Play:
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {account.recommended_intervention}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Side: Health Score Gauge & Conversion Metrics */}
                <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between lg:justify-start gap-4 shrink-0 min-w-[210px] pt-2 lg:pt-0">
                  {/* Health Score Pill */}
                  <div className="text-right">
                    <div className="flex items-center lg:justify-end gap-2">
                      <div className={`px-3 py-1.5 rounded-xl font-black text-lg flex items-center gap-2 shadow-xs ${
                        isHealthy
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                          : isAttention
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                      }`}>
                        <span>{account.health_score}</span>
                        <span className="text-xs font-bold uppercase tracking-wider">/ 100</span>
                      </div>
                    </div>
                    <span className={`text-[11px] font-bold block mt-1 ${
                      isHealthy ? 'text-emerald-600' : isAttention ? 'text-amber-600' : 'text-rose-600'
                    }`}>
                      {isHealthy ? '🟢 HEALTHY (Low Risk)' : isAttention ? '🟡 ATTENTION (Medium Risk)' : '🔴 AT RISK (High Churn)'}
                    </span>
                  </div>

                  {/* Conversion Probability & Expansion */}
                  <div className="space-y-1.5 text-right text-xs">
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Conversion Prob.</span>
                      <div className="flex items-center justify-end gap-2">
                        <div className="w-20 bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-indigo-600 h-full rounded-full"
                            style={{ width: `${account.conversion_probability_pct}%` }}
                          />
                        </div>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {account.conversion_probability_pct}%
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Expansion ARR</span>
                      <div className="font-bold text-teal-600 dark:text-teal-400">
                        ${(account.estimated_expansion_arr).toLocaleString()} / yr
                        <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded bg-teal-100 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-semibold uppercase">
                          {account.expansion_potential}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      onClick={() => handleRecalculate(account.id)}
                      disabled={recalculatingId === account.id}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs transition-colors"
                      title="Recalculate health telemetry"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${recalculatingId === account.id ? 'animate-spin' : ''}`} />
                    </button>

                    <button
                      onClick={() => setSelectedAccount(account)}
                      className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-semibold transition-colors"
                    >
                      Deep Dive
                    </button>

                    <button
                      onClick={() => setInterventionModalAccount(account)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      Intervention
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal 1: Account Telemetry Deep Dive */}
      {selectedAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedAccount.name} — Telemetry Diagnostics
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Full 7-dimension scoring breakdown and real-time usage metrics
                </p>
              </div>
              <button
                onClick={() => setSelectedAccount(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                <span className="text-slate-400 font-semibold uppercase text-[10px]">Cloud & Stack</span>
                <p className="font-bold text-slate-900 dark:text-white text-sm mt-0.5">
                  {selectedAccount.cloud_platform} ({selectedAccount.industry})
                </p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                <span className="text-slate-400 font-semibold uppercase text-[10px]">Primary Contact</span>
                <p className="font-bold text-slate-900 dark:text-white text-sm mt-0.5 font-mono">
                  {selectedAccount.primary_contact_email}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Detailed 7-Factor Component Point Distribution
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">1. Login & Session Activity (20%)</span>
                  <span className="font-bold text-indigo-600">{selectedAccount.scores.login} / 20.0 pts</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">2. Active Pipeline Volume (20%)</span>
                  <span className="font-bold text-blue-600">{selectedAccount.scores.pipeline} / 20.0 pts</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">3. 7-Day Validation Execution Rate (20%)</span>
                  <span className="font-bold text-emerald-600">{selectedAccount.scores.validation} / 20.0 pts</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">4. AI Diagnostics & Copilot Usage (10%)</span>
                  <span className="font-bold text-purple-600">{selectedAccount.scores.ai} / 10.0 pts</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">5. Incident MTTR & Triage Resolution (10%)</span>
                  <span className="font-bold text-amber-600">{selectedAccount.scores.incident} / 10.0 pts</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">6. Governance Data Contract Enforcement (10%)</span>
                  <span className="font-bold text-teal-600">{selectedAccount.scores.contract} / 10.0 pts</span>
                </div>
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">7. Team Seat Adoption & Multi-Persona (10%)</span>
                  <span className="font-bold text-pink-600">{selectedAccount.scores.engagement} / 10.0 pts</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="text-xs">
                <span className="text-slate-400">Total Calculated Health: </span>
                <span className="text-base font-black text-slate-900 dark:text-white">
                  {selectedAccount.health_score} / 100
                </span>
              </div>
              <button
                onClick={() => {
                  setSelectedAccount(null);
                  setInterventionModalAccount(selectedAccount);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-xs"
              >
                Log Customer Intervention
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Log Customer Success Intervention */}
      {interventionModalAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Dispatch Customer Intervention
                </h3>
                <p className="text-xs text-slate-500">
                  Target Account: <strong>{interventionModalAccount.name}</strong>
                </p>
              </div>
              <button
                onClick={() => setInterventionModalAccount(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleLogIntervention} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Intervention Playbook Type
                </label>
                <select
                  value={interventionForm.intervention_type}
                  onChange={(e) => setInterventionForm({ ...interventionForm, intervention_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-medium"
                >
                  <option value="CTO_OUTREACH">CTO Executive Outreach (1-on-1 Pairing)</option>
                  <option value="ARCHITECTURE_PAIRING">Solutions Architect Quality Studio Session</option>
                  <option value="CONTRACT_WORKSHOP">Governance Studio Data Contract Workshop</option>
                  <option value="TRUST_REVIEW">Day 30 Executive Trust Center Presentation</option>
                  <option value="EXPANSION_MEETING">Commercial Expansion & Paid MSA Proposal</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Severity & Priority Level
                </label>
                <select
                  value={interventionForm.severity}
                  onChange={(e) => setInterventionForm({ ...interventionForm, severity: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-medium"
                >
                  <option value="P1">P1 - Urgent (Immediate response within 4 hours)</option>
                  <option value="P2">P2 - Standard (Within 24 hours)</option>
                  <option value="P3">P3 - Informational / Milestone Follow-up</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Assigned Owner
                </label>
                <input
                  type="text"
                  value={interventionForm.assigned_owner}
                  onChange={(e) => setInterventionForm({ ...interventionForm, assigned_owner: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Notes & Action Log
                </label>
                <textarea
                  rows={3}
                  placeholder="Detail the root cause or conversation agenda..."
                  value={interventionForm.notes}
                  onChange={(e) => setInterventionForm({ ...interventionForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInterventionModalAccount(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg shadow-sm"
                >
                  Dispatch & Record Intervention
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerSuccessDashboard;
