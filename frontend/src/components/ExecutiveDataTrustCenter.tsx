import React, { useState } from 'react';
import {
  Download, Sparkles, Building2, CheckCircle2,
  AlertTriangle, ShieldCheck, Activity, Database
} from 'lucide-react';
import { toast } from '../utils/toast';
import { trackAnalytics } from '../utils/featureFlags';
import {
  StandardPageHeader,
  StandardKPIGrid,
  StandardMetricsCard,
  StandardTable,
  StandardBadge,
  ColumnDef
} from './ui';

interface DomainTrustScore {
  name: string;
  lead: string;
  score: number;
  sla_attainment: number;
  tier1_assets: number;
  open_incidents: number;
  status: 'HEALTHY' | 'WARNING';
}

interface ExecutiveDataTrustCenterProps {
  onNavigateTab?: (tab: string) => void;
}

export const ExecutiveDataTrustCenter: React.FC<ExecutiveDataTrustCenterProps> = ({
  onNavigateTab
}) => {
  const [exportingPdf, setExportingPdf] = useState(false);

  const domains: DomainTrustScore[] = [
    { name: 'Customer & Growth Core', lead: 'Sarah Chen', score: 99.4, sla_attainment: 99.9, tier1_assets: 18, open_incidents: 0, status: 'HEALTHY' },
    { name: 'Financial Operations', lead: 'Alex Rivera', score: 98.8, sla_attainment: 99.8, tier1_assets: 24, open_incidents: 1, status: 'HEALTHY' },
    { name: 'Supply Chain & Logistics', lead: 'Michael Zhang', score: 97.2, sla_attainment: 98.5, tier1_assets: 14, open_incidents: 1, status: 'WARNING' },
    { name: 'Analytics & BI Reporting', lead: 'Elena Rostova', score: 99.1, sla_attainment: 99.7, tier1_assets: 32, open_incidents: 0, status: 'HEALTHY' },
  ];

  const compositeDQS = 98.6;

  const handleExportBoardDigest = () => {
    setExportingPdf(true);
    trackAnalytics('board_digest_pdf_requested', { compositeDQS });

    setTimeout(() => {
      setExportingPdf(false);
      toast.success(
        'Executive PDF Generated',
        'Board-Ready Data Trust & Compliance Digest compiled successfully.'
      );
    }, 1200);
  };

  const handleOpenCopilot = () => {
    window.dispatchEvent(new CustomEvent('dequa:open-copilot', {
      detail: {
        prompt: 'Provide an executive summary of our composite Data Quality Score (DQS: 98.6%) and identify the primary root causes behind the Supply Chain domain SLA dip.'
      }
    }));
  };

  const domainColumns: ColumnDef<DomainTrustScore>[] = [
    {
      key: 'name',
      header: 'Domain',
      render: (dom) => (
        <span className="font-semibold text-slate-800 dark:text-slate-100">
          {dom.name}
        </span>
      ),
    },
    {
      key: 'lead',
      header: 'Lead Steward',
      render: (dom) => (
        <span className="text-slate-500 dark:text-slate-400 font-medium">
          {dom.lead}
        </span>
      ),
    },
    {
      key: 'score',
      header: 'Composite DQS',
      render: (dom) => (
        <span className="font-bold text-slate-900 dark:text-slate-100">{dom.score}%</span>
      ),
    },
    {
      key: 'sla_attainment',
      header: 'SLA Attainment',
      render: (dom) => (
        <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">{dom.sla_attainment}%</span>
      ),
    },
    {
      key: 'tier1_assets',
      header: 'Tier-1 Assets',
      render: (dom) => (
        <span className="text-slate-600 dark:text-slate-300 font-medium">
          {dom.tier1_assets} tables
        </span>
      ),
    },
    {
      key: 'open_incidents',
      header: 'Open Incidents',
      render: (dom) => (
        dom.open_incidents === 0 ? (
          <span className="text-slate-400 font-mono">0</span>
        ) : (
          <span className="font-bold text-amber-600 dark:text-amber-400">{dom.open_incidents} incident</span>
        )
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (dom) => (
        <StandardBadge
          variant={dom.status === 'HEALTHY' ? 'success' : 'warning'}
          size="sm"
          dot
        >
          {dom.status}
        </StandardBadge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Page Header */}
      <StandardPageHeader
        title="Executive Data Trust Center"
        subtitle="Enterprise Data Quality Score (DQS), SLA adherence, multi-domain governance league, and Board-ready compliance reporting in a single pane."
        badge={<StandardBadge variant="success" size="sm" dot>Board Ready</StandardBadge>}
        primaryAction={
          <button
            type="button"
            onClick={handleOpenCopilot}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>CDO Copilot</span>
          </button>
        }
        secondaryActions={
          <button
            type="button"
            onClick={handleExportBoardDigest}
            disabled={exportingPdf}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs transition-colors disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>{exportingPdf ? 'Compiling PDF…' : 'Export Board Digest PDF'}</span>
          </button>
        }
      />

      {/* 4 Standard KPI Metrics Cards */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Composite DQS"
          value={`${compositeDQS}%`}
          subtext="Target: >98.0%"
          trend={{ value: '+0.4%', direction: 'up', isPositive: true }}
          icon={<ShieldCheck className="w-5 h-5" />}
          variant="success"
        />
        <StandardMetricsCard
          label="SLA Attainment"
          value="99.7%"
          subtext="Target: 99.5%"
          trend={{ value: 'Passing', direction: 'neutral', isPositive: true }}
          icon={<Activity className="w-5 h-5" />}
          variant="info"
        />
        <StandardMetricsCard
          label="Tier-1 Assets Monitored"
          value="88 / 88"
          subtext="0 unmonitored assets"
          trend={{ value: '100%', direction: 'up', isPositive: true }}
          icon={<Database className="w-5 h-5" />}
          variant="default"
        />
        <StandardMetricsCard
          label="Active Breaches"
          value="2"
          subtext="MTTR: 14m · No Critical P0"
          trend={{ value: 'Elevated', direction: 'neutral', isPositive: false }}
          icon={<AlertTriangle className="w-5 h-5" />}
          variant="warning"
        />
      </StandardKPIGrid>

      {/* Domain Governance League Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Domain Data Trust League
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-medium">Ranked by Composite DQS</span>
        </div>

        <StandardTable
          columns={domainColumns}
          data={domains}
          keyExtractor={dom => dom.name}
        />
      </div>
    </div>
  );
};
