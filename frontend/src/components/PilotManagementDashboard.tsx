import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Building2, CheckCircle2, Clock, AlertTriangle, ShieldCheck,
  TrendingUp, Star, ArrowUpRight, Plus, RefreshCw, BookOpen, Filter,
  Search, ExternalLink, Zap, ChevronRight, X, Sparkles, Database, Layers
} from 'lucide-react';
import { apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

interface PilotCustomer {
  id: number;
  name: string;
  industry: string;
  cloud_platform: string;
  team_size: number;
  primary_contact_email: string;
  status: 'INVITED' | 'ONBOARDING' | 'ACTIVE' | 'AT_RISK' | 'CONVERTED';
  activation_pct: number;
  milestone_connection: boolean;
  milestone_pipeline: boolean;
  milestone_contract: boolean;
  milestone_incident: boolean;
  milestone_trust_report: boolean;
  nps_score: number | null;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  pilot_start_date: string;
  pilot_end_date: string | null;
  last_active_at: string;
  notes: string | null;
}

interface PilotSummary {
  total_pilots: number;
  target_pilots: number;
  active_count: number;
  onboarding_count: number;
  at_risk_count: number;
  converted_count: number;
  avg_activation_pct: number;
  avg_nps: number;
  funnel: {
    connection_pct: number;
    pipeline_pct: number;
    contract_pct: number;
    incident_pct: number;
    trust_report_pct: number;
  };
}

export const PilotManagementDashboard: React.FC = () => {
  const [pilots, setPilots] = useState<PilotCustomer[]>([]);
  const [summary, setSummary] = useState<PilotSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [industryFilter, setIndustryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [playbookModalOpen, setPlaybookModalOpen] = useState(false);
  const [activePlaybookStage, setActivePlaybookStage] = useState<number>(0);

  // New Pilot Form State
  const [newPilot, setNewPilot] = useState({
    name: '',
    industry: 'FinTech',
    cloud_platform: 'Snowflake',
    team_size: 10,
    primary_contact_email: '',
    notes: ''
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('dequa_token');
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      // 1. Fetch Pilot list
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (industryFilter !== 'all') params.append('industry', industryFilter);
      if (searchQuery) params.append('search', searchQuery);

      const [resList, resSummary] = await Promise.all([
        fetch(`${apiOrigin}/api/v1/pilots?${params.toString()}`, { headers }),
        fetch(`${apiOrigin}/api/v1/pilots/summary`, { headers })
      ]);

      if (resList.ok) {
        const listData = await resList.json();
        setPilots(listData);
      }
      if (resSummary.ok) {
        const summaryData = await resSummary.json();
        setSummary(summaryData);
      }
    } catch (err) {
      console.error('Failed to load pilot data', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, industryFilter, searchQuery]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Toggle milestone handler
  const handleToggleMilestone = async (pilotId: number, field: string, currentValue: boolean) => {
    try {
      const token = localStorage.getItem('dequa_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const res = await fetch(`${apiOrigin}/api/v1/pilots/${pilotId}/milestones`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ [field]: !currentValue })
      });

      if (res.ok) {
        const updated = await res.json();
        setPilots(prev => prev.map(p => p.id === pilotId ? updated : p));
        toast.success(`Milestone updated: ${updated.activation_pct}% activated!`);
        // Refresh summary
        const resSummary = await fetch(`${apiOrigin}/api/v1/pilots/summary`, { headers });
        if (resSummary.ok) setSummary(await resSummary.json());
      } else {
        toast.error('Failed to update milestone.');
      }
    } catch {
      toast.error('Network error updating milestone.');
    }
  };

  // Update status handler
  const handleUpdateStatus = async (pilotId: number, newStatus: string) => {
    try {
      const token = localStorage.getItem('dequa_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const res = await fetch(`${apiOrigin}/api/v1/pilots/${pilotId}/status`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: newStatus })
      });

      if (res.ok) {
        const updated = await res.json();
        setPilots(prev => prev.map(p => p.id === pilotId ? updated : p));
        toast.success(`Status updated to ${newStatus}`);
      }
    } catch {
      toast.error('Failed to update status.');
    }
  };

  // Submit New Pilot
  const handleCreatePilot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const token = localStorage.getItem('dequa_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const res = await fetch(`${apiOrigin}/api/v1/pilots`, {
        method: 'POST',
        headers,
        body: JSON.stringify(newPilot)
      });

      if (res.ok) {
        toast.success(`Design Partner ${newPilot.name} enrolled!`);
        setAddModalOpen(false);
        setNewPilot({
          name: '',
          industry: 'FinTech',
          cloud_platform: 'Snowflake',
          team_size: 10,
          primary_contact_email: '',
          notes: ''
        });
        fetchData();
      } else {
        toast.error('Failed to enroll pilot.');
      }
    } catch {
      toast.error('Network error enrolling pilot.');
    }
  };

  const PLAYBOOK_STAGES = [
    {
      stage: 'Day 0',
      title: 'White-Glove Onboarding & In-VPC Deployment',
      objective: 'Deploy Dequa worker in customer private VPC and establish read-only database connections.',
      keyActions: [
        'Run 1-command Docker or Helm deployment inside customer AWS/Azure VPC.',
        'Configure IAM roles and test zero-egress connectivity to PostgreSQL and Snowflake.',
        'Deliver 60-day enterprise license key and assign Dedicated Solutions Architect.'
      ],
      exitCriteria: 'System Health endpoint returns 200 OK with zero egress verification.'
    },
    {
      stage: 'Day 7',
      title: 'First Production Connection & Vectorized Benchmark',
      objective: 'Run automated reconciliation across 200+ columns on a 1M+ row table.',
      keyActions: [
        'Build primary validation pipeline in Quality Studio comparing source OLTP vs target DW.',
        'Execute DuckDB vectorized diff and verify sub-second execution (< 1.0s).',
        'Review row-level discrepancies with customer lead data engineer.'
      ],
      exitCriteria: '1 Production Connection & 1 Active Validation Pipeline verified.'
    },
    {
      stage: 'Day 14',
      title: 'Incident Detection & AI Root-Cause Healing',
      objective: 'Validate real-time schema drift alerting and automated self-healing SQL remediation.',
      keyActions: [
        'Simulate or detect real schema drift in staging/prod pipeline.',
        'Inspect AI Root-Cause Analysis diagnostics and verify noise suppression clustering.',
        'Integrate Dequa CI/CD pre-commit gate in customer dbt / GitHub repository.'
      ],
      exitCriteria: '1 Incident triaged and 1 Data Contract enforced at the CI/CD gate.'
    },
    {
      stage: 'Day 30',
      title: 'Executive Trust Center & Domain League Review',
      objective: 'Present board-level Data Quality Scores (DQS) to Chief Data Officer / VP Data.',
      keyActions: [
        'Review cross-departmental Domain League leaderboard ranking with leadership.',
        'Export monthly executive PDF audit summary.',
        'Gather formal 30-day NPS feedback from on-call data engineering team.'
      ],
      exitCriteria: 'CDO sign-off on DQS reliability gauge and formal NPS >= 9.'
    },
    {
      stage: 'Day 60',
      title: 'Commercial Conversion & Multi-Year Expansion',
      objective: 'Convert pilot partner into annual paying enterprise customer.',
      keyActions: [
        'Deliver quantified ROI summary using actual pilot operational savings.',
        'Finalize enterprise growth or custom VPC license agreement.',
        'Schedule quarterly product roadmap prioritization review.'
      ],
      exitCriteria: 'Signed Annual SaaS Agreement + Anonymized Case Study Rights.'
    }
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8 animate-fade-in text-slate-900 dark:text-slate-100 font-sans">
      {/* ── Top Header Bar ── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-xs font-bold uppercase tracking-wider">
              Pilot Initiative
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Target: 5 Founding Design Partners
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1.5 tracking-tight flex items-center gap-2.5">
            <Building2 className="w-8 h-8 text-blue-600 dark:text-blue-400" />
            First Customer Program & Pilot Management
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Track design partners through the 14-day activation funnel. Monitor milestone completion across connections, pipelines, contracts, incidents, and executive trust reports.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setPlaybookModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-all"
          >
            <BookOpen className="w-4 h-4 text-indigo-500" />
            Customer Playbooks
          </button>
          <button
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all hover:scale-105 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Enroll Design Partner
          </button>
        </div>
      </div>

      {/* ── KPI Summary Grid ── */}
      {summary && (
        <StandardKPIGrid columns={4}>
          <StandardMetricsCard
            label="Cohort Target"
            value={`${summary.total_pilots} / ${summary.target_pilots}`}
            subtext={`${summary.active_count} Active design partners`}
            trend={{ value: '100% Target Reached', direction: 'up', isPositive: true }}
            icon={<Users className="w-5 h-5" />}
            variant="default"
          />
          <StandardMetricsCard
            label="Average Activation Rate"
            value={`${summary.avg_activation_pct}%`}
            subtext="Based on 5 core milestones"
            trend={{ value: summary.avg_activation_pct >= 70 ? '+12.4% MoM' : 'In Progress', direction: 'up', isPositive: true }}
            icon={<TrendingUp className="w-5 h-5" />}
            variant="success"
          />
          <StandardMetricsCard
            label="Pilot Cohort NPS"
            value={`${summary.avg_nps}/10`}
            subtext="World-Class Satisfaction"
            trend={{ value: 'Cohort CSAT', direction: 'up', isPositive: true }}
            icon={<Star className="w-5 h-5" />}
            variant="warning"
          />
          <StandardMetricsCard
            label="Risk Distribution"
            value={`${summary.total_pilots - summary.at_risk_count} Healthy`}
            subtext={`/ ${summary.at_risk_count} At Risk`}
            trend={{ value: `${summary.at_risk_count === 0 ? 'Zero Risk' : `${summary.at_risk_count} flagged`}`, direction: summary.at_risk_count === 0 ? 'up' : 'down', isPositive: summary.at_risk_count === 0 }}
            icon={<AlertTriangle className="w-5 h-5" />}
            variant="governance"
          />
        </StandardKPIGrid>
      )}

      {/* ── 14-Day Activation Funnel Bar ── */}
      {summary && (
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-500" />
                14-Day Customer Activation Milestone Funnel
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                A design partner must complete all 5 milestones within 14 days to graduate to an annual enterprise contract.
              </p>
            </div>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-3 py-1 rounded-full border border-blue-200 dark:border-blue-900/40">
              Target: 100% Funnel Completion
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            {[
              { label: '1. Production Connection', pct: summary.funnel.connection_pct, icon: Database },
              { label: '2. Validation Pipeline', pct: summary.funnel.pipeline_pct, icon: CheckCircle2 },
              { label: '3. Data Contract Enforced', pct: summary.funnel.contract_pct, icon: ShieldCheck },
              { label: '4. Incident Triaged', pct: summary.funnel.incident_pct, icon: AlertTriangle },
              { label: '5. Executive Trust Report', pct: summary.funnel.trust_report_pct, icon: TrendingUp }
            ].map((step, idx) => {
              const Icon = step.icon;
              return (
                <div key={idx} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{step.label}</span>
                      <Icon className="w-3.5 h-3.5 text-blue-500" />
                    </div>
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {step.pct}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                    <div className="bg-gradient-to-r from-blue-500 to-indigo-500 h-full rounded-full" style={{ width: `${step.pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Search & Filter Controls ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search customer, industry, or contact..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 shadow-sm"
          >
            <option value="all">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="ONBOARDING">Onboarding</option>
            <option value="AT_RISK">At Risk</option>
            <option value="CONVERTED">Converted</option>
          </select>

          <select
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 shadow-sm"
          >
            <option value="all">All Industries</option>
            <option value="FinTech">FinTech</option>
            <option value="Healthcare Analytics">Healthcare Analytics</option>
            <option value="E-commerce">E-commerce</option>
            <option value="Mid-size SaaS">Mid-size SaaS</option>
            <option value="Data Consulting">Data Consulting</option>
          </select>

          <button
            onClick={fetchData}
            title="Refresh Cohort"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── Pilot Customers Table ── */}
      <StandardTable
        columns={[
          {
            key: 'name',
            header: 'Design Partner',
            render: (p: PilotCustomer) => (
              <div className="font-medium">
                <div className="font-bold text-slate-900 dark:text-white text-sm">
                  {p.name}
                </div>
                <div className="text-slate-400 text-[11px] mt-0.5">
                  {p.primary_contact_email} • {p.team_size} engineers
                </div>
              </div>
            )
          },
          {
            key: 'cloud_platform',
            header: 'Tech Stack',
            render: (p: PilotCustomer) => (
              <div>
                <div className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900/40 mb-1">
                  {p.cloud_platform}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {p.industry}
                </div>
              </div>
            )
          },
          {
            key: 'status',
            header: 'Status & Risk',
            render: (p: PilotCustomer) => {
              const statusStyles = {
                ACTIVE: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
                ONBOARDING: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
                AT_RISK: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
                CONVERTED: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
                INVITED: 'bg-slate-500/10 text-slate-400 border-slate-500/20'
              }[p.status] || 'bg-slate-500/10 text-slate-400';

              const riskStyles = {
                LOW: 'text-emerald-500',
                MEDIUM: 'text-amber-500',
                HIGH: 'text-red-500'
              }[p.risk_level];

              return (
                <div>
                  <select
                    value={p.status}
                    onChange={(e) => handleUpdateStatus(p.id, e.target.value)}
                    className={`px-2 py-0.5 rounded-full border text-[11px] font-bold uppercase cursor-pointer focus:outline-none ${statusStyles}`}
                  >
                    <option value="ONBOARDING">ONBOARDING</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="AT_RISK">AT RISK</option>
                    <option value="CONVERTED">CONVERTED</option>
                  </select>
                  <div className={`text-[10px] font-semibold mt-1 ${riskStyles}`}>
                    ● {p.risk_level} RISK
                  </div>
                </div>
              );
            }
          },
          {
            key: 'activation_pct',
            header: 'Activation %',
            render: (p: PilotCustomer) => (
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-bold text-slate-900 dark:text-white text-xs">{p.activation_pct}%</span>
                  <span className="text-[10px] text-slate-400">activated</span>
                </div>
                <div className="w-24 bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full"
                    style={{ width: `${p.activation_pct}%` }}
                  />
                </div>
              </div>
            )
          },
          {
            key: 'milestones',
            header: '14-Day Milestone Checklist',
            align: 'center',
            sortable: false,
            render: (p: PilotCustomer) => (
              <div className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200 dark:border-slate-800 text-[10px]">
                {[
                  { key: 'milestone_connection', label: 'Conn', val: p.milestone_connection, title: '1 Production Connection' },
                  { key: 'milestone_pipeline', label: 'Pipe', val: p.milestone_pipeline, title: '1 Validation Pipeline' },
                  { key: 'milestone_contract', label: 'Contr', val: p.milestone_contract, title: '1 Data Contract' },
                  { key: 'milestone_incident', label: 'Inc', val: p.milestone_incident, title: '1 Incident Detection' },
                  { key: 'milestone_trust_report', label: 'Trust', val: p.milestone_trust_report, title: '1 Executive Trust Report' }
                ].map(m => (
                  <button
                    key={m.key}
                    onClick={() => handleToggleMilestone(p.id, m.key, m.val)}
                    title={`${m.title}: Click to toggle`}
                    className={`px-1.5 py-0.5 rounded font-bold transition-all ${
                      m.val
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'bg-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )
          },
          {
            key: 'nps_score',
            header: 'NPS',
            align: 'center',
            render: (p: PilotCustomer) => p.nps_score !== null ? (
              <div className="inline-flex items-center gap-1 font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 text-xs">
                <Star className="w-3 h-3 fill-amber-500" />
                <span>{p.nps_score}</span>
              </div>
            ) : (
              <span className="text-slate-400 text-[11px]">Pending</span>
            )
          },
          {
            key: 'notes',
            header: 'Timeline / Notes',
            render: (p: PilotCustomer) => (
              <span className="max-w-xs truncate text-[11px] text-slate-500 dark:text-slate-400 block">
                {p.notes || 'No notes logged'}
              </span>
            )
          }
        ]}
        data={pilots}
        keyExtractor={(p: PilotCustomer) => p.id}
        searchable
        searchPlaceholder="Search design partners by name, platform, industry…"
      />

      {/* ── Modal: Enroll Design Partner ── */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
            <button
              onClick={() => setAddModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-500" /> Enroll Design Partner
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Grant a 60-day pilot license with dedicated architecture advisory.
            </p>

            <form onSubmit={handleCreatePilot} className="mt-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">Company / Organization Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Apex FinTech Labs"
                  value={newPilot.name}
                  onChange={(e) => setNewPilot({ ...newPilot, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Industry</label>
                  <select
                    value={newPilot.industry}
                    onChange={(e) => setNewPilot({ ...newPilot, industry: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  >
                    <option>FinTech</option>
                    <option>Healthcare Analytics</option>
                    <option>E-commerce</option>
                    <option>Mid-size SaaS</option>
                    <option>Data Consulting</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Primary Warehouse</label>
                  <select
                    value={newPilot.cloud_platform}
                    onChange={(e) => setNewPilot({ ...newPilot, cloud_platform: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  >
                    <option>Snowflake</option>
                    <option>Databricks</option>
                    <option>BigQuery</option>
                    <option>PostgreSQL</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Team Size (Engineers)</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={newPilot.team_size}
                    onChange={(e) => setNewPilot({ ...newPilot, team_size: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Contact Email</label>
                  <input
                    type="email"
                    required
                    placeholder="lead@company.com"
                    value={newPilot.primary_contact_email}
                    onChange={(e) => setNewPilot({ ...newPilot, primary_contact_email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Evaluation Scope & Notes</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Reconciling payment transactions against snowflake DW..."
                  value={newPilot.notes}
                  onChange={(e) => setNewPilot({ ...newPilot, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-all"
              >
                Enroll Design Partner
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Customer Success Playbooks ── */}
      {playbookModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl relative">
            <button
              onClick={() => setPlaybookModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                <BookOpen className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Customer Success Playbooks</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Standardized 60-day customer journey from Day 0 Onboarding to Expansion.
                </p>
              </div>
            </div>

            {/* Stages Navigator */}
            <div className="flex items-center gap-1.5 mt-5 border-b border-slate-200 dark:border-slate-800 pb-3 overflow-x-auto">
              {PLAYBOOK_STAGES.map((s, idx) => (
                <button
                  key={idx}
                  onClick={() => setActivePlaybookStage(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    activePlaybookStage === idx
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {s.stage}: {s.title.split('&')[0].trim()}
                </button>
              ))}
            </div>

            {/* Stage Content */}
            <div className="mt-5 space-y-4 text-xs">
              <div>
                <span className="text-[11px] font-bold text-blue-500 uppercase tracking-wider">
                  {PLAYBOOK_STAGES[activePlaybookStage].stage} Milestone
                </span>
                <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {PLAYBOOK_STAGES[activePlaybookStage].title}
                </h4>
                <p className="text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                  {PLAYBOOK_STAGES[activePlaybookStage].objective}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <span className="font-bold text-slate-900 dark:text-white text-xs block mb-1">
                  Required Engineering Actions:
                </span>
                {PLAYBOOK_STAGES[activePlaybookStage].keyActions.map((act, i) => (
                  <div key={i} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{act}</span>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300 text-xs">
                <strong>Exit Criteria:</strong> {PLAYBOOK_STAGES[activePlaybookStage].exitCriteria}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PilotManagementDashboard;
