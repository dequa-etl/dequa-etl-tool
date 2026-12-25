import React, { useState, useEffect } from 'react';
import { ShieldCheck, Clock, Activity, Zap } from 'lucide-react';
import { apiService } from '../services/api';
import {
  StandardPageHeader,
  StandardKPIGrid,
  StandardMetricsCard,
  StandardBadge,
  StandardModal,
  StandardTable,
  ColumnDef
} from './ui';

interface SLADashboard {
  overall_compliance_percent: number;
  total_sla_contracts: number;
  active_breaches: number;
  data_downtime_hours_mtd: number;
  mttd_minutes: number;
  mttr_minutes: number;
  total_cost_saved_usd: number;
  reliability_tier: string;
  weekly_compliance_trend: { day: string; score: number }[];
}

interface SLAContract {
  id: string;
  table_name: string;
  tier: string;
  freshness_threshold_minutes: number;
  current_freshness_minutes: number;
  min_accuracy_percent: number;
  current_accuracy_percent: number;
  compliance_status: 'COMPLIANT' | 'BREACHED' | 'WARNING';
  owner: string;
  business_impact_usd_per_hour: number;
}

interface SLABreach {
  id: string;
  table_name: string;
  breach_type: string;
  threshold: string;
  actual_value: string;
  breached_at: string;
  duration_minutes: number;
  estimated_cost_usd: number;
  resolution_status: string;
  rca: string;
}

const DEFAULT_SLA_DASHBOARD: SLADashboard = {
  overall_compliance_percent: 99.7,
  total_sla_contracts: 16,
  active_breaches: 1,
  data_downtime_hours_mtd: 0.4,
  mttd_minutes: 3.5,
  mttr_minutes: 14.2,
  total_cost_saved_usd: 124800,
  reliability_tier: 'Enterprise Five-9s',
  weekly_compliance_trend: [
    { day: 'Mon', score: 99.8 },
    { day: 'Tue', score: 99.6 },
    { day: 'Wed', score: 99.9 },
    { day: 'Thu', score: 99.7 },
    { day: 'Fri', score: 99.5 },
  ]
};

const DEFAULT_SLA_CONTRACTS: SLAContract[] = [
  { id: 'sla-1', table_name: 'core_ledger_transactions', tier: 'Tier-1 Mission Critical', current_freshness_minutes: 12, freshness_threshold_minutes: 30, current_accuracy_percent: 99.98, min_accuracy_percent: 99.90, compliance_status: 'COMPLIANT', owner: 'sarah.chen@dequa.ai', business_impact_usd_per_hour: 8500 },
  { id: 'sla-2', table_name: 'customer_360_profiles', tier: 'Tier-1 Mission Critical', current_freshness_minutes: 24, freshness_threshold_minutes: 60, current_accuracy_percent: 99.85, min_accuracy_percent: 99.50, compliance_status: 'COMPLIANT', owner: 'alex.rivera@dequa.ai', business_impact_usd_per_hour: 4200 },
  { id: 'sla-3', table_name: 'supply_chain_telemetry', tier: 'Tier-2 High Priority', current_freshness_minutes: 68, freshness_threshold_minutes: 45, current_accuracy_percent: 97.40, min_accuracy_percent: 98.50, compliance_status: 'BREACHED', owner: 'michael.zhang@dequa.ai', business_impact_usd_per_hour: 2400 },
];

const DEFAULT_SLA_BREACHES: SLABreach[] = [
  { id: 'breach-104', table_name: 'supply_chain_telemetry', breach_type: 'Freshness SLA Exceeded', threshold: '45m max', actual_value: '68m lag', duration_minutes: 23, estimated_cost_usd: 920, rca: 'Kafka partition rebalance stall on consumer group', breached_at: '2026-11-22T10:15:00Z', resolution_status: 'RESOLVED' },
];

export const DataSLAScorecard: React.FC = () => {
  const [dashboard, setDashboard] = useState<SLADashboard>(DEFAULT_SLA_DASHBOARD);
  const [contracts, setContracts] = useState<SLAContract[]>(DEFAULT_SLA_CONTRACTS);
  const [breaches, setBreaches] = useState<SLABreach[]>(DEFAULT_SLA_BREACHES);
  const [, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'contracts' | 'breaches'>('contracts');
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  // New SLA form state
  const [newTable, setNewTable] = useState<string>('orders_realtime');
  const [newTier, setNewTier] = useState<string>('Tier-1 (Mission Critical)');
  const [newFreshness, setNewFreshness] = useState<number>(30);
  const [newAccuracy, setNewAccuracy] = useState<number>(99.9);
  const [newOwner, setNewOwner] = useState<string>('data-eng@dequa.io');
  const [newImpact, setNewImpact] = useState<number>(6000);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [dash, contracts, breaches] = await Promise.all([
        apiService.get('/data-sla/dashboard').catch(() => null),
        apiService.get('/data-sla/contracts').catch(() => null),
        apiService.get('/data-sla/breaches').catch(() => null)
      ]);
      if (dash) setDashboard(dash);
      if (contracts) setContracts(contracts);
      if (breaches) setBreaches(breaches);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiService.post('/data-sla/contracts', {
          table_name: newTable,
          tier: newTier,
          freshness_threshold_minutes: newFreshness,
          min_accuracy_percent: newAccuracy,
          owner: newOwner,
          business_impact_usd_per_hour: newImpact
        });
        setShowAddModal(false);
        loadData();
    } catch (e) {
      console.error(e);
    }
  };

  const contractColumns: ColumnDef<SLAContract>[] = [
    {
      key: 'table_name',
      header: 'Table Name',
      render: (c) => <span className="font-bold font-mono text-purple-600 dark:text-purple-400">{c.table_name}</span>
    },
    {
      key: 'tier',
      header: 'Tier',
      render: (c) => <span className="text-slate-600 dark:text-slate-300 font-medium">{c.tier}</span>
    },
    {
      key: 'current_freshness_minutes',
      header: 'Freshness SLA',
      render: (c) => (
        <div>
          <span className="font-semibold text-slate-900 dark:text-white">{c.current_freshness_minutes}m</span>
          <span className="text-slate-400 text-xs"> / {c.freshness_threshold_minutes}m max</span>
        </div>
      )
    },
    {
      key: 'current_accuracy_percent',
      header: 'Accuracy SLA',
      render: (c) => (
        <div>
          <span className="font-semibold text-slate-900 dark:text-white">{c.current_accuracy_percent}%</span>
          <span className="text-slate-400 text-xs"> / {c.min_accuracy_percent}% min</span>
        </div>
      )
    },
    {
      key: 'compliance_status',
      header: 'Compliance',
      render: (c) => (
        <StandardBadge
          variant={c.compliance_status === 'COMPLIANT' ? 'success' : 'failure'}
          size="sm"
          dot
        >
          {c.compliance_status}
        </StandardBadge>
      )
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (c) => <span className="text-slate-500 dark:text-slate-400 font-medium">{c.owner}</span>
    },
    {
      key: 'business_impact_usd_per_hour',
      header: 'Downtime Cost',
      align: 'right',
      render: (c) => <span className="font-mono font-bold text-slate-900 dark:text-white">${c.business_impact_usd_per_hour.toLocaleString()}/hr</span>
    }
  ];

  const breachColumns: ColumnDef<SLABreach>[] = [
    {
      key: 'id',
      header: 'Breach ID',
      render: (b) => <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">{b.id}</span>
    },
    {
      key: 'table_name',
      header: 'Table',
      render: (b) => <span className="font-semibold text-slate-900 dark:text-white">{b.table_name}</span>
    },
    {
      key: 'breach_type',
      header: 'Breach Type',
      render: (b) => <span className="text-slate-600 dark:text-slate-300 font-medium">{b.breach_type}</span>
    },
    {
      key: 'actual_value',
      header: 'Threshold vs Actual',
      render: (b) => (
        <div>
          <span className="text-slate-400 line-through text-xs">{b.threshold}</span> &rarr;{' '}
          <span className="font-bold text-rose-600 dark:text-rose-400">{b.actual_value}</span>
        </div>
      )
    },
    {
      key: 'duration_minutes',
      header: 'Duration',
      render: (b) => <span className="text-slate-700 dark:text-slate-300 font-medium">{b.duration_minutes} mins</span>
    },
    {
      key: 'estimated_cost_usd',
      header: 'Cost Impact',
      render: (b) => <span className="font-mono font-bold text-slate-900 dark:text-white">${b.estimated_cost_usd}</span>
    },
    {
      key: 'rca',
      header: 'Root Cause (RCA)',
      render: (b) => <span className="text-slate-500 dark:text-slate-400 max-w-xs truncate block">{b.rca}</span>
    }
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <StandardPageHeader
        title="Data SLA & Reliability Governance"
        subtitle="Monitor Data Downtime, MTTR, freshness lag thresholds, and contract breaches."
        badge={<StandardBadge variant="governance" size="sm" dot>Reliability Governance</StandardBadge>}
        primaryAction={
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-all shadow-xs flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>+</span> New SLA Contract
          </button>
        }
      />

      {/* KPI Stats Cards */}
      {dashboard && (
        <StandardKPIGrid columns={4}>
          <StandardMetricsCard
            label="Overall SLA Compliance"
            value={`${dashboard.overall_compliance_percent}%`}
            subtext={dashboard.reliability_tier}
            trend={{ value: 'Passing', direction: 'neutral', isPositive: true }}
            icon={<ShieldCheck className="w-5 h-5" />}
            variant="success"
          />
          <StandardMetricsCard
            label="Data Downtime (MTD)"
            value={`${dashboard.data_downtime_hours_mtd} hrs`}
            subtext={`Across ${dashboard.total_sla_contracts} Contracted Tables`}
            trend={{ value: `${dashboard.data_downtime_hours_mtd}h`, direction: 'neutral', isPositive: dashboard.data_downtime_hours_mtd === 0 }}
            icon={<Clock className="w-5 h-5" />}
            variant="default"
          />
          <StandardMetricsCard
            label="Mean Time to Detection"
            value={`${dashboard.mttd_minutes} min`}
            subtext="Automated anomaly alerts"
            trend={{ value: 'MTTD', direction: 'neutral', isPositive: true }}
            icon={<Activity className="w-5 h-5" />}
            variant="info"
          />
          <StandardMetricsCard
            label="Mean Time to Resolution"
            value={`${dashboard.mttr_minutes} min`}
            subtext={`+$${dashboard.total_cost_saved_usd.toLocaleString()} saved`}
            trend={{ value: 'Fast', direction: 'neutral', isPositive: true }}
            icon={<Zap className="w-5 h-5" />}
            variant="governance"
          />
        </StandardKPIGrid>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setActiveTab('contracts')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeTab === 'contracts'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
        >
          Active SLA Contracts ({contracts.length})
        </button>
        <button
          onClick={() => setActiveTab('breaches')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeTab === 'breaches'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
        >
          Breach Incident Log ({breaches.length})
        </button>
      </div>

      {/* Tab 1: Contracts Table */}
      {activeTab === 'contracts' && (
        <StandardTable
          columns={contractColumns}
          data={contracts}
          keyExtractor={c => c.id}
          searchable
          searchPlaceholder="Search SLA contracts…"
        />
      )}

      {/* Tab 2: Breaches Log */}
      {activeTab === 'breaches' && (
        <StandardTable
          columns={breachColumns}
          data={breaches}
          keyExtractor={b => b.id}
          searchable
          searchPlaceholder="Search breach incidents…"
        />
      )}

      {/* Modal: Add SLA Contract */}
      <StandardModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Register Data SLA Contract"
        subtitle="Define freshness thresholds, accuracy guarantees, and downtime cost impact."
      >
        <form onSubmit={handleCreateContract} className="space-y-4">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Target Table Name</label>
            <input
              type="text"
              value={newTable}
              onChange={e => setNewTable(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
              required
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Reliability Tier</label>
            <select
              value={newTier}
              onChange={e => setNewTier(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
            >
              <option>Tier-1 (Mission Critical)</option>
              <option>Tier-2 (High Priority)</option>
              <option>Tier-3 (Standard)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Max Freshness (mins)</label>
              <input
                type="number"
                value={newFreshness}
                onChange={e => setNewFreshness(parseInt(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Min Accuracy (%)</label>
              <input
                type="number"
                step="0.01"
                value={newAccuracy}
                onChange={e => setNewAccuracy(parseFloat(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                required
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Contract Owner Email</label>
            <input
              type="email"
              value={newOwner}
              onChange={e => setNewOwner(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
              required
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Downtime Cost Impact ($/hr)</label>
            <input
              type="number"
              value={newImpact}
              onChange={e => setNewImpact(parseFloat(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
              required
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-xs text-xs transition-colors"
            >
              Save Contract
            </button>
          </div>
        </form>
      </StandardModal>
    </div>
  );
};
export default DataSLAScorecard;
