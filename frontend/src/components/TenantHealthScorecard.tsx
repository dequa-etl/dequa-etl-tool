import React from 'react';
import {
  Activity, Server, HardDrive, Cpu, ShieldCheck,
  Zap
} from 'lucide-react';
import {
  StandardPageHeader,
  StandardKPIGrid,
  StandardMetricsCard,
  StandardBadge
} from './ui';

export const TenantHealthScorecard: React.FC = () => {
  const stats = {
    healthScore: 99.4,
    activeWorkers: 4,
    taskQueueLatencyMs: 142,
    storageUsedGb: 4.8,
    storageLimitGb: 50.0,
    connectionsOnline: 6,
    connectionsTotal: 6,
    avgQueryLatencyMs: 24,
    slaCompliancePct: 99.8,
    openAnomalies: 2,
    licenseTier: 'Enterprise (Production)',
    licenseStatus: 'Valid — Renews in 314 days'
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <StandardPageHeader
        title="Tenant Telemetry & Infrastructure Health"
        subtitle="Real-time cluster telemetry, compute engine latency, worker thread pools, and customer quota attainment."
        badge={<StandardBadge variant="success" size="sm" dot>System Healthy</StandardBadge>}
      />

      {/* 4 Standard Health KPI Cards */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Overall Health Score"
          value={`${stats.healthScore}%`}
          subtext="Zero unhandled worker exceptions"
          trend={{ value: 'Optimal', direction: 'neutral', isPositive: true }}
          icon={<ShieldCheck className="w-5 h-5" />}
          variant="success"
        />

        <StandardMetricsCard
          label="Task Queue Latency"
          value={`${stats.taskQueueLatencyMs}ms`}
          subtext="4/4 Celery workers responsive"
          trend={{ value: '142ms', direction: 'neutral', isPositive: true }}
          icon={<Zap className="w-5 h-5" />}
          variant="info"
        />

        <StandardMetricsCard
          label="Storage & DuckDB Cache"
          value={`${stats.storageUsedGb} GB`}
          subtext={`/ ${stats.storageLimitGb} GB (9.6% utilized)`}
          trend={{ value: '9.6%', direction: 'neutral', isPositive: true }}
          icon={<HardDrive className="w-5 h-5" />}
          variant="default"
        />

        <StandardMetricsCard
          label="Connections Online"
          value={`${stats.connectionsOnline} / ${stats.connectionsTotal}`}
          subtext="100% database endpoints healthy"
          trend={{ value: '100%', direction: 'up', isPositive: true }}
          icon={<Server className="w-5 h-5" />}
          variant="success"
        />
      </StandardKPIGrid>

      {/* Telemetry Breakdown Details */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Worker Subsystem & Query Dispatcher</span>
          </h3>
          <div className="space-y-3 font-mono text-xs">
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Vectorized Engine:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">DuckDB 1.0 (Zero-Copy Arrow)</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Pushdown Execution Pool:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">SQLAlchemy Connection Pool (Active)</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Distributed Task Queue:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">Redis Broker (0 stalled jobs)</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Air-Gapped Safety Guard:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Enforcing Local LLM Anonymization</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Customer Health & License Status</span>
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Current License:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">{stats.licenseTier}</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Key Cryptography:</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">HMAC-SHA256 Verified</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">SLA Attainment:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">{stats.slaCompliancePct}%</span>
            </div>
            <div className="flex justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Renewal Cycle:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{stats.licenseStatus}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
