import React, { useState, useEffect, useCallback, lazy, Suspense, useRef } from 'react';
import {
  LayoutDashboard, MessageSquare, Database,
  LogOut, Layers, Activity, Search, Menu, X,
  ChevronDown, HelpCircle, BookOpen,
  ChevronLeft, ChevronRight, Settings, Sun, Moon, AlertTriangle, Info,
  Bell, Boxes, Sparkles, Compass, Calculator, Brain
} from 'lucide-react';
import { GuidedDemoTour } from './components/GuidedDemoTour';
import { Login } from './components/Login';
import { FirstBootWizard } from './components/FirstBootWizard';
import DequaLogo from './components/DequaLogo';
import { apiService, EnvironmentConfig, DEFAULT_ENVIRONMENTS, apiOrigin } from './services/api';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastContainer } from './components/ToastContainer';
import { toast } from './utils/toast';
import { trackAnalytics } from './utils/featureFlags';
import { PersonaSwitcher } from './components/PersonaSwitcher';
import { InteractiveTourGuide } from './components/InteractiveTourGuide';
import { OmniPresentAIDrawer } from './components/OmniPresentAIDrawer';
import { PilotFeedbackDrawer } from './components/PilotFeedbackDrawer';

// Helper to retry dynamic imports (chunk loading) if they fail (e.g. during deployments/rebuilds)
function retryImport(fn: () => Promise<any>, retriesLeft = 3, interval = 1000): Promise<any> {
  return new Promise((resolve, reject) => {
    fn()
      .then(resolve)
      .catch((error) => {
        if (retriesLeft <= 1) {
          reject(error);
          return;
        }
        setTimeout(() => {
          retryImport(fn, retriesLeft - 1, interval).then(resolve, reject);
        }, interval);
      });
  });
}

const lazyWithRetry = (componentImport: () => Promise<any>) => {
  return lazy(() => retryImport(componentImport, 3, 1000));
};

const AdoptionAnalyticsDashboard = lazyWithRetry(() => import('./components/AdoptionAnalyticsDashboard').then(m => ({ default: m.AdoptionAnalyticsDashboard })));
const EnterpriseAuditLogs = lazyWithRetry(() => import('./components/EnterpriseAuditLogs').then(m => ({ default: m.EnterpriseAuditLogs })));
const TenantHealthScorecard = lazyWithRetry(() => import('./components/TenantHealthScorecard').then(m => ({ default: m.TenantHealthScorecard })));
const QualityStudio = lazyWithRetry(() => import('./components/QualityStudio').then(m => ({ default: m.QualityStudio })));
const ExecutiveDataTrustCenter = lazyWithRetry(() => import('./components/ExecutiveDataTrustCenter').then(m => ({ default: m.ExecutiveDataTrustCenter })));
const UnifiedLineageStudio = lazyWithRetry(() => import('./components/UnifiedLineageStudio').then(m => ({ default: m.UnifiedLineageStudio })));
const GovernanceContractsStudio = lazyWithRetry(() => import('./components/GovernanceContractsStudio').then(m => ({ default: m.GovernanceContractsStudio })));
const IntegratedNotificationSettings = lazyWithRetry(() => import('./components/IntegratedNotificationSettings').then(m => ({ default: m.IntegratedNotificationSettings })));

// Tab pages are code-split so the initial bundle only ships the app shell —
// each page's chunk is downloaded the first time the user opens it.
const Dashboard = lazyWithRetry(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const AIChatPlayground = lazyWithRetry(() => import('./components/AIChatPlayground').then(m => ({ default: m.AIChatPlayground })));
const PipelineWizard = lazyWithRetry(() => import('./components/PipelineWizard').then(m => ({ default: m.PipelineWizard })));
const CopilotPipelineStudio = lazyWithRetry(() => import('./components/CopilotPipelineStudio').then(m => ({ default: m.CopilotPipelineStudio })));
const UserManagement = lazyWithRetry(() => import('./components/UserManagement').then(m => ({ default: m.UserManagement })));
const DataConnections = lazyWithRetry(() => import('./components/DataConnections').then(m => ({ default: m.DataConnections })));
const AlertSettings = lazyWithRetry(() => import('./components/AlertSettings').then(m => ({ default: m.AlertSettings })));
const SystemHealth = lazyWithRetry(() => import('./components/SystemHealth').then(m => ({ default: m.SystemHealth })));
const LicenseSettings = lazyWithRetry(() => import('./components/LicenseSettings').then(m => ({ default: m.LicenseSettings })));
const DataLineage = lazyWithRetry(() => import('./components/DataLineage').then(m => ({ default: m.DataLineage })));
const GlobalSearch = lazyWithRetry(() => import('./components/GlobalSearch').then(m => ({ default: m.GlobalSearch })));
const OnboardingWizard = lazyWithRetry(() => import('./components/OnboardingWizard').then(m => ({ default: m.OnboardingWizard })));
const ScheduledReports = lazyWithRetry(() => import('./components/ScheduledReports').then(m => ({ default: m.ScheduledReports })));
const ValidationHistory = lazyWithRetry(() => import('./components/ValidationHistory').then(m => ({ default: m.ValidationHistory })));
const Documentation = lazyWithRetry(() => import('./components/Documentation').then(m => ({ default: m.Documentation })));
const CustomAgentBuilder = lazyWithRetry(() => import('./components/CustomAgentBuilder').then(m => ({ default: m.CustomAgentBuilder })));
const FloatingChatWidget = lazyWithRetry(() => import('./components/FloatingChatWidget').then(m => ({ default: m.FloatingChatWidget })));
const LLMProviderSettings = lazyWithRetry(() => import('./components/LLMProviderSettings').then(m => ({ default: m.LLMProviderSettings })));
const TicketIntegrationSettings = lazyWithRetry(() => import('./components/TicketIntegrationSettings').then(m => ({ default: m.TicketIntegrationSettings })));
const ManageEnvironmentsModal = lazyWithRetry(() => import('./components/ManageEnvironmentsModal').then(m => ({ default: m.ManageEnvironmentsModal })));
const IncidentBoard = lazyWithRetry(() => import('./components/IncidentBoard').then(m => ({ default: m.IncidentBoard })));
const StatusPage = lazyWithRetry(() => import('./components/StatusPage').then(m => ({ default: m.StatusPage })));
const DataCatalog = lazyWithRetry(() => import('./components/DataCatalog').then(m => ({ default: m.DataCatalog })));
const AIDataTesting = lazyWithRetry(() => import('./components/AIDataTesting').then(m => ({ default: m.AIDataTesting })));
const ModelEvaluation = lazyWithRetry(() => import('./components/ModelEvaluation').then(m => ({ default: m.ModelEvaluation })));
const ValidationMarketplace = lazyWithRetry(() => import('./components/ValidationMarketplace'));
const TrendValidation = lazyWithRetry(() => import('./components/TrendValidation'));
const MetricsObservability = lazyWithRetry(() => import('./components/MetricsObservability').then(m => ({ default: m.MetricsObservability })));
const GitOpsPanel = lazyWithRetry(() => import('./components/GitOpsPanel').then(m => ({ default: m.GitOpsPanel })));
const SqlScratchpad = lazyWithRetry(() => import('./components/SqlScratchpad').then(m => ({ default: m.SqlScratchpad })));
const SQLStudio = lazyWithRetry(() => import('./components/SQLStudio').then(m => ({ default: m.SQLStudio })));
const BillingSettings = lazyWithRetry(() => import('./components/BillingSettings').then(m => ({ default: m.BillingSettings })));
const DeveloperPortal = lazyWithRetry(() => import('./components/DeveloperPortal').then(m => ({ default: m.DeveloperPortal })));
const BIValidationPanel = lazyWithRetry(() => import('./components/BIValidationPanel'));
const CDCConnectorManager = lazyWithRetry(() => import('./components/CDCConnectorManager').then(m => ({ default: m.CDCConnectorManager })));
const SchemaRegistryExplorer = lazyWithRetry(() => import('./components/SchemaRegistryExplorer').then(m => ({ default: m.SchemaRegistryExplorer })));
const DataContractManager = lazyWithRetry(() => import('./components/DataContractManager').then(m => ({ default: m.DataContractManager })));
const ReverseEtlManager = lazyWithRetry(() => import('./components/ReverseEtlManager').then(m => ({ default: m.ReverseEtlManager })));
const OrchestrationManager = lazyWithRetry(() => import('./components/OrchestrationManager').then(m => ({ default: m.OrchestrationManager })));
const FinOpsCostManager = lazyWithRetry(() => import('./components/FinOpsCostManager').then(m => ({ default: m.FinOpsCostManager })));
const TabularDataDiff = lazyWithRetry(() => import('./components/TabularDataDiff').then(m => ({ default: m.TabularDataDiff })));
const SyntheticDataStudio = lazyWithRetry(() => import('./components/SyntheticDataStudio').then(m => ({ default: m.SyntheticDataStudio })));
const PIIGovernanceStudio = lazyWithRetry(() => import('./components/PIIGovernanceStudio').then(m => ({ default: m.PIIGovernanceStudio })));
const LakehouseInspector = lazyWithRetry(() => import('./components/LakehouseInspector').then(m => ({ default: m.LakehouseInspector })));
const CICDQualityGate = lazyWithRetry(() => import('./components/CICDQualityGate').then(m => ({ default: m.CICDQualityGate })));
const ColumnLineageBlastRadius = lazyWithRetry(() => import('./components/ColumnLineageBlastRadius').then(m => ({ default: m.ColumnLineageBlastRadius })));
const StreamingDLQManager = lazyWithRetry(() => import('./components/StreamingDLQManager').then(m => ({ default: m.StreamingDLQManager })));
const VectorRAGInspector = lazyWithRetry(() => import('./components/VectorRAGInspector').then(m => ({ default: m.VectorRAGInspector })));
const AutonomousSelfHealing = lazyWithRetry(() => import('./components/AutonomousSelfHealing').then(m => ({ default: m.AutonomousSelfHealing })));
const VisualPipelineCanvas = lazyWithRetry(() => import('./components/VisualPipelineCanvas').then(m => ({ default: m.VisualPipelineCanvas })));
const DataSLAScorecard = lazyWithRetry(() => import('./components/DataSLAScorecard').then(m => ({ default: m.DataSLAScorecard })));
const ABACSecurityStudio = lazyWithRetry(() => import('./components/ABACSecurityStudio').then(m => ({ default: m.ABACSecurityStudio })));
const DataMeshStudio = lazyWithRetry(() => import('./components/DataMeshStudio').then(m => ({ default: m.DataMeshStudio })));
const QueryFederationStudio = lazyWithRetry(() => import('./components/QueryFederationStudio').then(m => ({ default: m.QueryFederationStudio })));
const AnomalyRCASuite = lazyWithRetry(() => import('./components/AnomalyRCASuite').then(m => ({ default: m.AnomalyRCASuite })));












const TabFallback = () => (
  <div className="flex items-center justify-center py-24">
    <div className="h-8 w-8 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
  </div>
);

class TabErrorBoundary extends React.Component<
  { children: React.ReactNode; tabKey?: string },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, info: any) {
    console.error('[TabErrorBoundary] Caught crash:', error, info);
    // Clear wizard-persisted state so a refresh doesn't re-crash
    localStorage.removeItem('dequa_wizard_mode');
    localStorage.removeItem('dequa_wizard_pipeline_id');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center py-24 gap-5 text-center px-6">
          <div className="h-12 w-12 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center">
            <AlertTriangle size={22} className="text-red-500" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800 mb-1">Something went wrong</h3>
            <p className="text-xs text-slate-500 max-w-xs">
              A rendering error occurred in this tab. Your data is safe — click below to reload.
            </p>
          </div>
          {this.state.error && (
            <pre className="text-[10px] text-left font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 max-w-md w-full overflow-x-auto text-red-700 max-h-32 overflow-y-auto">
              {this.state.error.message}
            </pre>
          )}
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors"
          >
            Reload
          </button>
        </div>
      );
    }
    return <>{this.props.children}</>;
  }
}

type Tab =
  | 'dashboard' | 'history' | 'playground' | 'pipelines' | 'copilot-studio'
  | 'management' | 'connections' | 'alerts' | 'health'
  | 'lineage' | 'reports' | 'docs' | 'agents' | 'incidents' | 'catalog' | 'testing' | 'trends' | 'marketplace'
  | 'llm-config' | 'license' | 'billing' | 'metrics' | 'developer' | 'gitops' | 'scratchpad' | 'bi-validation' | 'ticket-integrations'
  | 'cdc' | 'schema-registry' | 'data-contracts' | 'reverse-etl' | 'orchestration' | 'finops' | 'data-diff' | 'synthetic-data' | 'pii-governance' | 'lakehouse' | 'cicd-gate' | 'column-lineage' | 'streaming'
  | 'vector-rag' | 'self-healing' | 'visual-canvas' | 'data-sla'
  | 'model-eval'
  | 'access-control' | 'data-mesh' | 'query-federation' | 'anomaly-rca' | 'adoption-analytics' | 'audit-logs' | 'tenant-health';

/* ─── Workflow Hubs ───────────────────────────────────────────────────────────
   The sidebar is organized by user journey (connect → build → run → monitor →
   configure) instead of one entry per feature. Each hub groups related pages
   as sub-tabs; the existing Tab ids and #tab= deep links keep working. */
interface Hub {
  key: string;
  icon: React.ComponentType<any>;
  label: string;
  description: string;
  tabs: Tab[];
  /* Colored icon tile — gives each hub a visual identity in the sidebar */
  tint: string;
}

const HUBS: Hub[] = [
  {
    key: 'home',
    icon: LayoutDashboard,
    label: 'Home',
    description: 'Executive overview, KPIs, and recent activity',
    tabs: ['dashboard', 'adoption-analytics', 'reports'],
    tint: 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
  },
  {
    key: 'quality',
    icon: Layers,
    label: 'Quality Studio',
    description: 'Build, validate, observe, and deploy data validation pipelines',
    tabs: ['copilot-studio', 'pipelines', 'self-healing', 'visual-canvas', 'data-diff', 'cicd-gate', 'history', 'gitops'],
    tint: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400'
  },
  {
    key: 'observability',
    icon: Activity,
    label: 'Observability',
    description: 'Incidents, Anomaly RCA, Data SLAs, FinOps spend, and BI validation',
    tabs: ['incidents', 'metrics', 'tenant-health', 'anomaly-rca', 'data-sla', 'finops', 'trends', 'health', 'bi-validation'],
    tint: 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
  },
  {
    key: 'intelligence',
    icon: BookOpen,
    label: 'Data Intelligence',
    description: 'Data catalog, mesh domains, column lineage, schema registry, and contracts',
    tabs: ['catalog', 'data-mesh', 'pii-governance', 'lineage', 'schema-registry', 'data-contracts'],
    tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
  },
  {
    key: 'platform',
    icon: Boxes,
    label: 'Data Platform',
    description: 'Connections, SQL Studio, CDC streaming, orchestration, and Reverse ETL',
    tabs: ['connections', 'query-federation', 'scratchpad', 'cdc', 'streaming', 'orchestration', 'lakehouse', 'reverse-etl'],
    tint: 'bg-teal-50 text-teal-600 dark:bg-teal-950/50 dark:text-teal-400'
  },
  {
    key: 'ai',
    icon: Brain,
    label: 'AI Engineering Hub',
    description: 'Build, benchmark, and govern custom AI models, agent personas, RAG pipelines, and synthetic data',
    tabs: ['agents', 'model-eval', 'vector-rag', 'synthetic-data', 'testing', 'playground', 'marketplace'],
    tint: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400'
  },
  {
    key: 'settings',
    icon: Settings,
    label: 'Settings',
    description: 'Documentation, ABAC access control, notifications, users, and license',
    tabs: ['docs', 'audit-logs', 'access-control', 'management', 'alerts', 'llm-config', 'ticket-integrations', 'developer', 'license', 'billing'],
    tint: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
  },
];

/* Short labels for the sub-tab bar inside a hub */
const TAB_LABELS: Record<Tab, string> = {
  dashboard: 'Overview',
  'adoption-analytics': 'Product Adoption',
  'audit-logs': 'Audit Logs',
  'tenant-health': 'Tenant Health',
  'copilot-studio': 'Pipeline Copilot',
  pipelines: 'Pipelines',
  'self-healing': 'Self-Healing',
  'visual-canvas': 'Visual Canvas',
  'data-diff': 'Data Diff',
  'cicd-gate': 'CI/CD Gate',
  history: 'All Runs',
  gitops: 'Git Versioning',
  connections: 'Connections',
  'query-federation': 'Virtual Warehouse (DuckDB)',
  scratchpad: 'SQL Studio (Pushdown)',
  incidents: 'Incidents',
  finops: 'FinOps Cost',
  'data-sla': 'Data SLA',
  'anomaly-rca': 'Anomaly RCA',
  health: 'System Health',
  trends: 'Trend Validation',
  'bi-validation': 'BI & Viz Validation',
  metrics: 'Observability Intelligence',
  catalog: 'Catalog',
  'data-mesh': 'Data Mesh',
  'pii-governance': 'PII Privacy',
  lineage: 'Unified Lineage',
  'column-lineage': 'Column Lineage',
  playground: 'Prompt Lab',
  'vector-rag': 'Vector & RAG',
  'synthetic-data': 'Synthetic & Chaos',
  testing: 'Data Testing',
  'model-eval': 'Model Validation',
  agents: 'Custom Agents',
  alerts: 'Notifications',
  reports: 'Scheduled Reports',
  'access-control': 'Access Control',
  management: 'Users',
  'llm-config': 'AI Providers',
  'ticket-integrations': 'Ticketing',
  license: 'License',
  docs: 'Documentation',
  marketplace: 'Marketplace',
  billing: 'Billing',
  developer: 'Developer Portal',
  streaming: 'Streaming & DLQ',
  lakehouse: 'Lakehouse Tables',
  cdc: 'CDC Connectors',
  'schema-registry': 'Schema Registry',
  'data-contracts': 'Data Contracts',
  'reverse-etl': 'Reverse ETL',
  orchestration: 'Orchestration',
};

const PAGE_TITLES: Record<Tab, { title: string; subtitle: string }> = {
  dashboard: { title: 'Reconciliation Dashboard', subtitle: 'Real-time insights and execution history' },
  'copilot-studio': { title: 'Autonomous Pipeline Copilot', subtitle: 'Continuous Data Guard — AI-assisted reconciliation, smart column mapping, and live DAG simulation' },
  history: { title: 'Validation Runs', subtitle: 'Assertion logs and execution history' },
  gitops: { title: 'GitOps Pipeline Versioning', subtitle: 'Track and sync pipeline configurations via Git' },
  scratchpad: { title: 'SQL Studio — Database Pushdown', subtitle: 'Execute native SQL queries, inspect table schemas, and test assertions on database connections' },
  playground: { title: 'AI Prompt Lab & Testbed', subtitle: 'Author, test, and debug prompt templates and multi-turn system instructions with database context' },
  connections: { title: 'Connections', subtitle: 'Manage database connections and local datasets' },
  'query-federation': { title: 'SQL Studio — Virtual Warehouse (DuckDB)', subtitle: 'Execute zero-copy cross-source SQL queries joining PostgreSQL, Snowflake, Apache Iceberg, and Kafka streams' },
  pipelines: { title: 'Validation Pipelines', subtitle: 'Configure and schedule validation workflows' },
  'self-healing': { title: 'Autonomous Self-Healing & Auto-Fix Engine', subtitle: 'AI synthesizes idempotent SQL patches to cleanse corrupted rows, backfill nulls, and fix quarantined records with 1-click rollback' },
  'visual-canvas': { title: 'Interactive Visual Pipeline Canvas', subtitle: 'Drag-and-drop interactive DAG canvas connecting sources, transformations, validation quality gates, and target warehouses' },
  'data-diff': { title: 'Interactive Tabular Data Diff Explorer', subtitle: 'Visual Git-like cell-level comparison between Source and Target datasets with mutation tracking' },
  'cicd-gate': { title: 'CI/CD Quality Gate & GitHub PR Bot', subtitle: 'Automate pre-merge data quality verification, detect contract violations in dbt/SQL PRs, and post review comments' },
  management: { title: 'User Management', subtitle: 'Manage team members and access control' },
  'access-control': { title: 'Enterprise ABAC & Dynamic Data Masking', subtitle: 'Attribute-Based Access Control, Row-Level Security (RLS), and Column-Level Masking (CLS)' },
  alerts: { title: 'Alerts & Webhooks', subtitle: 'Configure notifications and alert channels' },
  health: { title: 'System Health', subtitle: 'Infrastructure and service monitoring' },
  trends: { title: 'Trend Validation', subtitle: 'Monitor row count trends and configure alerts' },
  'bi-validation': { title: 'BI & Data Visualization Validation', subtitle: 'Reconcile BI dashboard metrics against data warehouse baselines & visualize series diffs' },
  metrics: { title: 'Observability Intelligence', subtitle: 'Global Data Quality Score, SRE metrics, business impact, and forecasts' },
  'data-sla': { title: 'Data SLA & Freshness Scorecard', subtitle: 'Monitor Data Downtime, Mean Time to Resolution (MTTR), freshness lag thresholds, and contract breaches' },
  'anomaly-rca': { title: 'Multi-Dimensional Anomaly RCA & Telemetry Graph', subtitle: 'Isolate contributing dimension combinations (App version, OS, Region) and correlate Git/Schema events with failure bursts' },
  finops: { title: 'FinOps & Warehouse Cost Optimizer', subtitle: 'Real-time compute credits, TB scanned, query cost anomalies, and AI cost-reduction recommendations' },
  lineage: { title: 'Unified Lineage Studio', subtitle: 'Interactive dataset DAG, cross-database pipeline flows, and downstream column mutation blast radius simulator' },
  'column-lineage': { title: 'Column Lineage & Blast Radius Simulator', subtitle: 'Trace column-to-column provenance and calculate downstream operational blast radius before modifying schemas' },
  reports: { title: 'Scheduled Reports', subtitle: 'Automate report delivery via email' },
  docs: { title: 'Documentation', subtitle: 'Guides, references, and help resources' },
  agents: { title: 'Custom AI Agents Studio', subtitle: 'Define, configure, and orchestrate autonomous AI personas and toolchains' },
  incidents: { title: 'Incident Triage Board', subtitle: 'Manage, assign, and resolve pipeline anomalies' },
  catalog: { title: 'Global Data Catalog', subtitle: 'Search corporate glossary, mapped schemas, and compliance tags' },
  'data-mesh': { title: 'Automated Data Mesh & Domain Governance', subtitle: 'Federated domain ownership, self-serve data product publishing, and consumer contracts' },
  'pii-governance': { title: 'AI PII & Sensitive Data Governance Studio', subtitle: 'Automated discovery of GDPR/HIPAA sensitive fields, column-level masking policy enforcement, and audit reports' },
  'vector-rag': { title: 'Vector DB & RAG Quality Inspector', subtitle: 'Audit vector embedding drift, orphan chunks, semantic retrieval relevance (MRR/NDCG), and LLM hallucination guardrails' },
  'synthetic-data': { title: 'AI Synthetic Test Data & Chaos Studio', subtitle: 'Generate referentially integral mock datasets and inject controlled anomalies to stress-test pipelines' },
  testing: { title: 'AI Data Testing & Profiler', subtitle: 'Profile tables, auto-generate assertion rules, detect schema drift, and triage mismatches with AI' },
  'model-eval': { title: 'LLM Benchmark & Model Evaluation', subtitle: 'Compare accuracy, latency, token costs, and hallucinations across LLMs' },
  marketplace: { title: 'Validation Marketplace', subtitle: 'Apply industry-curated validation rule packs in one click' },
  'llm-config': { title: 'AI Provider Settings', subtitle: 'Configure LLM providers, API keys, and default models' },
  'ticket-integrations': { title: 'Ticketing Integrations', subtitle: 'Connect Jira, Azure DevOps, or ServiceNow for real incident tickets and two-way sync' },
  license: { title: 'License', subtitle: 'Activate and manage your Dequa software license' },
  billing: { title: 'SaaS Billing & Subscriptions', subtitle: 'Manage subscription plans, limits, and view past invoices' },
  developer: { title: 'Developer Portal & API Keys', subtitle: 'Access authentication tokens and view integration scripts' },
  streaming: { title: 'Real-Time Stream Quality & Dead-Letter Queue (DLQ) Manager', subtitle: 'Real-time Kafka/Redpanda lag & SLA monitoring, stream validation, and 1-click poison-pill DLQ message triage' },
  lakehouse: { title: 'Lakehouse Table & Metadata Inspector', subtitle: 'Monitor Apache Iceberg and Delta Lake tables, track snapshot commits, time-travel diffs, and small-file compaction' },
  cdc: { title: 'Change Data Capture', subtitle: 'Real-time data replication from databases via Debezium & Kafka Connect' },
  'schema-registry': { title: 'Schema Registry', subtitle: 'Register, version and enforce compatibility for Avro, JSON Schema and Protobuf' },
  'data-contracts': { title: 'Data Contracts', subtitle: 'Versioned schema agreements with SLA enforcement and breaking-change policies' },
  'reverse-etl': { title: 'Reverse ETL', subtitle: 'Activate warehouse data by syncing it into operational systems' },
  orchestration: { title: 'Workflow Orchestration', subtitle: 'Declarative DAG pipelines chaining CDC, validation, reverse ETL and more' },
  'adoption-analytics': { title: 'Product Adoption & Customer Success', subtitle: 'Adoption metrics, pilot feedback, design partners, and customer health telemetry' },
  'audit-logs': { title: 'Enterprise Audit Logs', subtitle: 'Tamper-evident audit trail of all platform operations and security events' },
  'tenant-health': { title: 'Tenant Health Scorecard', subtitle: 'Real-time infrastructure health, resource limits, and service statuses' },
};


/* ═══════════════════════════════════════════════════════════════════════════ */
const App: React.FC = () => {
  const [setupChecked, setSetupChecked] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>(() => (localStorage.getItem('dequa_active_tab') as Tab) || 'dashboard');
  
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('token');
    
    // Check if the URL indicates an email verification lander
    if (verifyToken && (window.location.pathname.includes('verify-email') || window.location.href.includes('verify-email'))) {
      const verify = async () => {
        try {
          const res = await apiService.verifyEmail(verifyToken);
          setVerificationMessage(res.message || 'Email verified successfully! You can now log in.');
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (e: any) {
          setVerificationError(e.message || 'Failed to verify email. The link may have expired or is invalid.');
        }
      };
      verify();
    }
  }, []);

  // Mount the AI playground only after its first visit (it stays mounted after
  // that to preserve chat state) — saves its chunk + render cost at startup.
  const [playgroundVisited, setPlaygroundVisited] = useState(false);
  const [visitedTabs, setVisitedTabs] = useState<Set<Tab>>(() => new Set([activeTab as Tab]));
  useEffect(() => {
    if (activeTab === 'playground') {
      setPlaygroundVisited(true);
      localStorage.setItem('dequa_ai_studio_used', 'true');
    }
    setVisitedTabs(prev => { const next = new Set(prev); next.add(activeTab); return next; });
  }, [activeTab]);
  const [currentUser, setCurrentUser] = useState<any | null>(() => {
    try { return JSON.parse(localStorage.getItem('dequa_user') || 'null'); } catch { return null; }
  });
  const [environments, setEnvironments] = useState<EnvironmentConfig[]>(DEFAULT_ENVIRONMENTS);
  const [environment, setEnvironmentState] = useState<string>(() => apiService.getEnvironment());
  const [showManageEnvModal, setShowManageEnvModal] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('dequa_sidebar_collapsed') === 'true');

  // Auto-collapse sidebar in full-screen studios like Copilot Studio only if user hasn't explicitly set a preference
  useEffect(() => {
    if (activeTab === 'copilot-studio' && localStorage.getItem('dequa_sidebar_collapsed') === null) {
      setSidebarCollapsed(true);
    }
  }, [activeTab]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showEnvMenu, setShowEnvMenu] = useState(false);
  const [deploymentMode, setDeploymentMode] = useState<'on-premise' | 'saas'>('on-premise');
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const q = new URLSearchParams(window.location.search).get('theme');
    if (q === 'dark' || q === 'light') return q;
    return (localStorage.getItem('dequa_theme') as 'light' | 'dark') || 'light';
  });
  const [chatWidgetVisible, setChatWidgetVisible] = useState(() => {
    return localStorage.getItem('dequa_chat_widget_visible') !== 'false';
  });
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [chatFullPageRequest, setChatFullPageRequest] = useState(0);
  const [showCookieBanner, setShowCookieBanner] = useState(() => {
    return localStorage.getItem('dequa_cookie_consent') !== 'accepted';
  });
  const [showChangelog, setShowChangelog] = useState(false);
  const [showHelpMenu, setShowHelpMenu] = useState(false);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [showNotificationMenu, setShowNotificationMenu] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Guided Tour State
  const [guidedTourOpen, setGuidedTourOpen] = useState<boolean>(false);

  const handleLaunchDemo = useCallback(async () => {
    try {
      let token = '';
      try {
        const demoUsername = (import.meta as any).env?.VITE_DEMO_USER || 'admin@dequa.com';
        const demoPassword = (import.meta as any).env?.VITE_DEMO_PASSWORD || 'Admin123!';
        const authRes = await fetch(`${apiOrigin}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ username: demoUsername, password: demoPassword })
        });
        if (authRes.ok) {
          const authData = await authRes.json();
          token = authData.access_token;
        }
      } catch (e) {
        console.warn('Auto-login failed, fallback to demo', e);
      }

      const demoUser = {
        id: 2,
        username: "admin@dequa.com",
        email: "admin@dequa.com",
        role: "admin",
        tenant_id: 1,
        full_name: "Enterprise Admin User"
      };
      localStorage.setItem('dequa_user', JSON.stringify(demoUser));
      if (token) {
        localStorage.setItem('dequa_token', token);
      }
      setCurrentUser(demoUser);
      setGuidedTourOpen(true);
      setActiveTab('dashboard');
      toast.success("Enterprise Demo Loaded! Starting Guided Tour ⚡");
      
      fetch(`${apiOrigin}/api/v1/setup/seed-demo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ tenant_id: 1, reset_existing: false })
      }).catch(() => {});
    } catch (err) {
      console.error("Demo launch failed", err);
    }
  }, []);
  const [currentPersona, setCurrentPersona] = useState<string>(() => localStorage.getItem('dequa_selected_persona') || 'Data Engineer');
  const [seedingDemo, setSeedingDemo] = useState(false);

  const handleSeedDemo = async () => {
    setSeedingDemo(true);
    try {
      const res = await fetch(`${apiOrigin}/api/v1/setup/seed-demo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ tenant_id: 1, reset_existing: false })
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('⚡ Enterprise Demo Loaded! 3 Data Sources, 5 Pipelines, 2 Incidents, 2 Contracts, 50 Catalog Tables are active.');
        trackAnalytics('pipeline_created', { demo_seeded: true, pipelines: 5 });
        setTimeout(() => {
          window.location.hash = '#tab=quality-studio';
          window.location.reload();
        }, 1200);
      } else {
        toast.error(`Error loading demo: ${data.detail || 'Failed'}`);
      }
    } catch (err) {
      toast.error('Network error loading demo environment.');
      console.error('Demo seed error:', err);
    } finally {
      setSeedingDemo(false);
    }
  };
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { }
  });

  const envCfg = environments.find(e => e.id === environment) || {
    id: environment,
    name: '',
    label: localStorage.getItem('dequa_environment_label') || 'Loading...',
    color: 'slate',
    badge: 'bg-slate-50 text-slate-600 border border-slate-200 dark:bg-slate-900/50 dark:border-slate-800/50 dark:text-slate-400',
    dot: 'bg-slate-400',
    isProd: false,
    isDefault: false,
    description: ''
  };
  const isAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'tenant_admin';
  const isViewer = currentUser?.role === 'viewer';

  const getVisibleTabs = useCallback((tabs: Tab[]) => {
    return tabs.filter(tb => {
      if (tb === 'billing' && deploymentMode === 'on-premise') return false;
      if (tb === 'license' && deploymentMode === 'saas') return false;
      if (['management', 'health', 'agents', 'trends', 'license', 'llm-config', 'ticket-integrations', 'billing'].includes(tb)) return isAdmin;
      if (['alerts', 'playground', 'testing', 'developer', 'model-eval', 'synthetic-data'].includes(tb)) return !isViewer;
      return true;
    });
  }, [isAdmin, isViewer, deploymentMode]);

  const [initialPipelineId, setInitialPipelineId] = useState<number | null>(null);
  const [initialJobId, setInitialJobId] = useState<number | null>(null);
  const [returnToTab, setReturnToTab] = useState<Tab | null>(null);

  // Legacy deep link hash alias map (DEQ-106)
  const LEGACY_TAB_ALIASES: Record<string, Tab> = {
    'pipeline-wizard': 'pipelines',
    'wizard': 'pipelines',
    'pipeline-canvas': 'visual-canvas',
    'canvas': 'visual-canvas',
    'copilot': 'copilot-studio',
    'pipeline-studio': 'copilot-studio',
    'runs': 'history',
    'run-history': 'history',
    'observability': 'metrics',
    'dqs': 'metrics',
    'trust-center': 'dashboard',
    'sql': 'scratchpad',
    'sql-studio': 'scratchpad',
    'federation': 'query-federation',
    'governance': 'catalog',
    'intelligence': 'catalog',
    'quality': 'copilot-studio',
    'quality-studio': 'copilot-studio',
    'platform': 'connections',
    'ai-engineering': 'agents',
    'ai-workspace': 'agents',
    'prompt-lab': 'playground',
    'chat': 'playground',
    'ai-copilot': 'agents',
    'ai-assistant': 'agents',
    'diff': 'data-diff',
    'cell-diff': 'data-diff',
    'contracts': 'data-contracts',
    'schemas': 'schema-registry',
  };

  // Hash parameters parser for deep-linking (DEQ-106)
  const parseHashParams = useCallback(() => {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#')) return;

    const params = new URLSearchParams(hash.substring(1));
    const rawTab = params.get('tab');
    if (rawTab) {
      const tab = (LEGACY_TAB_ALIASES[rawTab] || rawTab) as Tab;
      if (tab) {
        setActiveTab(tab);
        localStorage.setItem('dequa_active_tab', tab);

        const id = params.get('id');
        if (id) {
          setInitialPipelineId(Number(id));
        } else {
          setInitialPipelineId(null);
        }

        const jobId = params.get('jobId');
        if (jobId) {
          setInitialJobId(Number(jobId));
        } else {
          setInitialJobId(null);
        }

        const returnTo = params.get('returnTo') as Tab | null;
        setReturnToTab(returnTo);
      }
    } else {
      const hubParam = params.get('hub');
      if (hubParam) {
        const matchingHub = HUBS.find(h => h.key === hubParam);
        if (matchingHub && matchingHub.tabs.length > 0) {
          setActiveTab(matchingHub.tabs[0]);
          localStorage.setItem('dequa_active_tab', matchingHub.tabs[0]);
        }
      }
    }
  }, []);

  // Listen to window location hash updates
  useEffect(() => {
    parseHashParams();
    window.addEventListener('hashchange', parseHashParams);
    return () => window.removeEventListener('hashchange', parseHashParams);
  }, [parseHashParams]);

  // Error handlers
  useEffect(() => {
    const onError = (e: ErrorEvent) => setGlobalError(e.error?.stack || e.message);
    const onReject = (e: PromiseRejectionEvent) => setGlobalError(e.reason?.stack || String(e.reason));
    const onAuthExpired = () => setCurrentUser(null);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onReject);
    window.addEventListener('dequa:auth-expired', onAuthExpired);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onReject);
      window.removeEventListener('dequa:auth-expired', onAuthExpired);
    };
  }, []);

  // Persist tab
  useEffect(() => { localStorage.setItem('dequa_active_tab', activeTab); }, [activeTab]);

  // Theme
  useEffect(() => {
    localStorage.setItem('dequa_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const fetchAlerts = useCallback(async () => {
    try {
      const data = await apiService.getAlertFeeds(currentUser?.tenant_id || 1);
      setAlerts(data);
      setUnreadCount(data.filter((a: any) => !a.is_read).length);
    } catch (err) {
      console.warn("Failed to fetch alert feeds", err);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    fetchAlerts();

    // Poll every 15 seconds, but skip while the browser tab is hidden and
    // catch up immediately when the user returns.
    const interval = setInterval(() => {
      if (!document.hidden) fetchAlerts();
    }, 15000);
    const handleVisibility = () => {
      if (!document.hidden) fetchAlerts();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Real-time custom event listener
    const handleNewAlert = () => {
      fetchAlerts();
    };
    const handleShowTour = () => {
      setShowNotificationMenu(false);
      setShowHelpMenu(false);
      setShowEnvMenu(false);
      setTourOpen(true);
    };
    window.addEventListener('dequa:new-alert', handleNewAlert);
    window.addEventListener('dequa:show-tour', handleShowTour);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('dequa:new-alert', handleNewAlert);
      window.removeEventListener('dequa:show-tour', handleShowTour);
    };
  }, [currentUser, fetchAlerts]);

  // Background prefetch — warms pipeline/connection data as soon as user is known
  useEffect(() => {
    if (!currentUser) return;
    const tenantId = currentUser.tenant_id || 1;
    apiService.getPipelines(tenantId).catch(err => console.warn('Background pipeline prefetch failed:', err));
    apiService.getConnections(tenantId).catch(err => console.warn('Background connection prefetch failed:', err));
  }, [currentUser]);

  // License expiry banner — shown when the license is expired or expiring within 14 days
  const [licenseWarning, setLicenseWarning] = useState<{ expired: boolean; days: number } | null>(null);
  const [licenseBannerDismissed, setLicenseBannerDismissed] = useState(false);
  useEffect(() => {
    if (!currentUser) return;
    fetch(`${apiOrigin}/api/v1/license/status`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('dequa_token')}` },
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        const days = data.days_remaining ?? 999;
        if (!data.is_valid || days <= 0) setLicenseWarning({ expired: true, days: 0 });
        else if (days <= 14) setLicenseWarning({ expired: false, days });
      })
      .catch(err => console.warn('Failed to load license status:', err));
  }, [currentUser]);

  // Keyboard shortcuts: Cmd+J (AI Drawer), Ctrl+K (search), "g" then d/p/c/h/i
  const gPressedAt = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Global hotkey: Cmd+J or Ctrl+J toggles the OmniPresent AI Drawer (DEQ-101)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAiDrawerOpen(prev => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setAiDrawerOpen(false);
      }

      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const now = Date.now();
      if (e.key === 'g') { gPressedAt.current = now; return; }
      if (now - gPressedAt.current < 1500) {
        const map: Record<string, Tab> = {
          d: 'dashboard', p: 'pipelines', c: 'connections', h: 'history', i: 'incidents',
        };
        const dest = map[e.key];
        if (dest) {
          e.preventDefault();
          setActiveTab(dest);
          setVisitedTabs(prev => new Set(prev).add(dest));
        }
        gPressedAt.current = 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Support ?demo=1 launch link from the separate Business Website
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      params.delete('demo');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
      handleLaunchDemo();
    }
  }, [handleLaunchDemo]);

  // First-boot setup check — runs once before auth
  useEffect(() => {
    const base = `${apiOrigin}/api/v1`;
    fetch(`${base}/setup/status`)
      .then(r => r.json())
      .then(data => {
        setNeedsSetup(data.needs_setup === true);
        if (data.deployment_mode) {
          setDeploymentMode(data.deployment_mode);
        }
        setSetupChecked(true);
      })
      .catch(() => setSetupChecked(true));
  }, []);

  // Init API
  useEffect(() => {
    const init = async () => {
      await apiService.initialize();
      const saved = apiService.getCurrentUser();
      if (saved) {
        const token = localStorage.getItem('dequa_token');
        const isRealJwt = !!token && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);
        if (!isRealJwt) {
          localStorage.removeItem('dequa_token');
          localStorage.removeItem('dequa_user');
        } else {
          setCurrentUser(saved);
          if (!localStorage.getItem('dequa_onboarded')) {
            localStorage.setItem('dequa_onboarded', 'true');
            setTimeout(() => setShowOnboarding(true), 500);
          }
        }
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    
    Promise.all([
      apiService.getEnvironments(),
      apiService.getUserEnvironmentPermissions(currentUser.id).catch(() => [])
    ]).then(([envs, perms]) => {
      if (cancelled) return;
      
      const isGlobalAdmin = ["superadmin", "tenant_admin"].includes(currentUser.role?.toLowerCase() || "");
      let allowedEnvs = envs;
      
      if (!isGlobalAdmin) {
        const permMap = new Map(perms.map((p: any) => [p.environment_id, p.role]));
        allowedEnvs = envs.filter((env: EnvironmentConfig) => {
          const role = permMap.get(env.id);
          if (role === "none") return false;
          if (!role && currentUser.role?.toLowerCase() === "viewer") return true;
          return !!role;
        });
      }
      
      if (allowedEnvs.length === 0) {
        allowedEnvs = envs;
      }
      
      setEnvironments(allowedEnvs);
      setEnvironmentState(prev => {
        let nextId = prev;
        if (!allowedEnvs.some((e: EnvironmentConfig) => e.id === prev)) {
          const fallback = allowedEnvs.find((e: EnvironmentConfig) => e.isDefault) || allowedEnvs[0];
          apiService.setEnvironment(fallback.id);
          nextId = fallback.id;
        }
        const activeEnv = allowedEnvs.find((e: EnvironmentConfig) => e.id === nextId);
        if (activeEnv) {
          localStorage.setItem('dequa_environment_label', activeEnv.label);
        }
        return nextId;
      });
    }).catch(err => console.error('Failed to load environments and permissions:', err));

    return () => { cancelled = true; };
  }, [currentUser]);

  // Handle OAuth redirect: ?oauth_token=<jwt> or ?oauth_error=<code>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthToken = params.get('oauth_token');
    const oauthError = params.get('oauth_error');

    if (oauthError) {
      const messages: Record<string, string> = {
        google_failed: 'Google sign-in failed. Please try again.',
        microsoft_failed: 'Microsoft sign-in failed. Please try again.',
        domain_not_allowed: 'Your email domain is not authorised to access this application.',
        missing_email: 'OAuth provider did not return an email address.',
        pending_approval: 'Your access request has been submitted. An administrator must approve your account before you can sign in.',
        account_disabled: 'This account has been deactivated. Contact your administrator.',
        setup_required: 'This instance has not been set up yet. Complete the first-boot setup first.',
      };
      sessionStorage.setItem('dequa_oauth_error', messages[oauthError] || 'Sign-in failed. Please try again.');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (!oauthToken) return;

    window.history.replaceState({}, '', window.location.pathname);
    localStorage.setItem('dequa_token', oauthToken);

    const base = `${apiOrigin}/api/v1`;

    fetch(`${base}/users/me`, { headers: { Authorization: `Bearer ${oauthToken}` } })
      .then(r => { if (!r.ok) throw new Error('profile fetch failed'); return r.json(); })
      .then(user => {
        localStorage.setItem('dequa_user', JSON.stringify(user));
        setCurrentUser(user);
        if (!localStorage.getItem('dequa_onboarded')) {
          localStorage.setItem('dequa_onboarded', 'true');
          setTimeout(() => setShowOnboarding(true), 600);
        }
      })
      .catch(() => { localStorage.removeItem('dequa_token'); });
  }, []);

  // Ctrl+K and Global Command Event Listeners
  useEffect(() => {
    const keyHandler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(p => !p); }
    };
    
    const toggleThemeHandler = () => setTheme(t => t === 'light' ? 'dark' : 'light');
    const showChangelogHandler = () => setShowChangelog(true);
    const showOnboardingHandler = () => setShowOnboarding(true);
    
    const triggerAllHandler = async () => {
      try {
        const tenantId = currentUser?.tenant_id || 1;
        const data = await apiService.getPipelines(tenantId);
        if (data && data.length > 0) {
          for (const p of data) {
            await apiService.runPipeline(p.id, tenantId);
          }
          toast.success('Runs Triggered', `Triggered execution for ${data.length} pipeline(s) successfully.`);
        } else {
          toast.warning('No Pipelines Found', 'There are no active pipelines to run.');
        }
      } catch (err: any) {
        toast.error('Trigger Failed', err.message || 'Could not trigger pipelines execution.');
      }
    };

    window.addEventListener('keydown', keyHandler);
    window.addEventListener('dequa:toggle-theme', toggleThemeHandler);
    window.addEventListener('dequa:show-changelog', showChangelogHandler);
    window.addEventListener('dequa:show-onboarding', showOnboardingHandler);
    window.addEventListener('dequa:trigger-all-pipelines', triggerAllHandler);
    
    return () => {
      window.removeEventListener('keydown', keyHandler);
      window.removeEventListener('dequa:toggle-theme', toggleThemeHandler);
      window.removeEventListener('dequa:show-changelog', showChangelogHandler);
      window.removeEventListener('dequa:show-onboarding', showOnboardingHandler);
      window.removeEventListener('dequa:trigger-all-pipelines', triggerAllHandler);
    };
  }, [currentUser]);

  const handleLogout = async () => {
    setConfirmDialog({
      isOpen: true,
      title: "Sign Out",
      message: "Are you sure you want to sign out of Dequa ETL?",
      confirmText: "Sign Out",
      variant: "info",
      onConfirm: async () => {
        await apiService.logout();
        setCurrentUser(null);
        setActiveTab('dashboard');
        setConfirmDialog(p => ({ ...p, isOpen: false }));
      }
    });
  };

  const handleNav = (tab: Tab) => {
    // Drop any stale #tab= deep-link so a reload lands on the page the user
    // actually navigated to, not the old hash target.
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setActiveTab(tab);
    localStorage.setItem('dequa_active_tab', tab);
    setSidebarOpen(false);
  };

  const switchEnvironment = (envId: string) => {
    apiService.setEnvironment(envId);
    const selectedEnv = environments.find(e => e.id === envId);
    if (selectedEnv) {
      localStorage.setItem('dequa_environment_label', selectedEnv.label);
    }
    setEnvironmentState(envId);
    setShowEnvMenu(false);
  };

  // Public status page route bypass
  if (window.location.pathname === '/status') {
    return <Suspense fallback={<TabFallback />}><StatusPage /></Suspense>;
  }

  // Documentation full page bypass
  if (window.location.pathname === '/docs') {
    return (
      <div className="h-screen w-full flex bg-slate-50 dark:bg-slate-950 font-sans p-2 sm:p-4 md:p-6">
        <Documentation currentUser={currentUser} />
      </div>
    );
  }

  // Public shared chat session bypass
  const shareMatch = window.location.pathname.match(/^\/share\/chat\/(\d+)/);
  if (shareMatch) {
    const sharedSessionId = parseInt(shareMatch[1], 10);
    return (
      <div className="h-screen w-full flex bg-slate-50 dark:bg-slate-950 font-sans p-2 sm:p-4 md:p-6">
        <AIChatPlayground
          currentUser={{ role: 'viewer' }}
          isPublicSharedView={true}
          sharedSessionId={sharedSessionId}
        />
      </div>
    );
  }

  // First-boot gate
  if (!setupChecked) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
    </div>
  );
  if (needsSetup) return <FirstBootWizard onComplete={() => window.location.reload()} />;

  // Login screen for unauthenticated visitors — direct entry to the application
  if (!currentUser) {
    return (
      <Login
        verificationMessage={verificationMessage}
        verificationError={verificationError}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          if (!localStorage.getItem('dequa_onboarded')) {
            localStorage.setItem('dequa_onboarded', 'true');
            setTimeout(() => setShowOnboarding(true), 600);
          }
        }}
      />
    );
  }

  const page = PAGE_TITLES[activeTab] || { title: (TAB_LABELS as any)[activeTab] || activeTab, subtitle: 'Enterprise Data Trust' };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-100 dark:bg-[#0d1117] font-sans">

      {/* ── Mobile overlay ── */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* ══════════════════════════════════════════
          SIDEBAR
      ══════════════════════════════════════════ */}
      <aside
        className={`
          fixed md:relative inset-y-0 left-0 z-40 flex flex-col shrink-0
          bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800
          transition-[width,transform] duration-300 ease-in-out
          ${sidebarCollapsed ? 'md:w-[68px]' : 'w-64'}
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* Logo */}
        <div className="flex items-center border-b border-slate-100 dark:border-slate-800 h-16 shrink-0 px-3 gap-3 overflow-hidden">
          <div className="shrink-0 flex items-center justify-center">
            <DequaLogo size={32} theme={theme} />
          </div>
          <div className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-300 ease-in-out ${sidebarCollapsed ? 'max-w-0 opacity-0' : 'max-w-[160px] opacity-100'}`}>
            <p className="text-base font-extrabold text-slate-900 dark:text-slate-100 leading-tight">Dequa</p>
            <p className="text-[11px] font-medium text-slate-400 mt-0.5">AI SaaS Platform</p>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className={`md:hidden ml-auto p-1 text-slate-400 hover:text-slate-600 transition-[opacity,max-width] duration-300 overflow-hidden ${sidebarCollapsed ? 'max-w-0 opacity-0' : 'max-w-[32px] opacity-100'}`}
          >
            <X size={16} />
          </button>
        </div>

        {/* Workflow hubs */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5">
          <p className={`text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-[0.14em] px-2 pb-2 overflow-hidden whitespace-nowrap transition-[max-height,opacity] duration-300 ${sidebarCollapsed ? 'max-h-0 opacity-0 pb-0' : 'max-h-8 opacity-100'}`}>
            Workspace
          </p>
          {HUBS.map(hub => {
            const visibleTabs = getVisibleTabs(hub.tabs);
            if (visibleTabs.length === 0) return null;
            const active = visibleTabs.includes(activeTab);
            const Icon = hub.icon;
            return (
              <div key={hub.key}>
                <button
                  onClick={() => handleNav(active ? activeTab : visibleTabs[0])}
                  title={sidebarCollapsed ? `${hub.label} — ${hub.description}` : hub.description}
                  className={`group relative flex items-center gap-3 w-full rounded-xl my-0.5 py-1.5 text-sm font-medium transition-all duration-200 ${sidebarCollapsed ? 'justify-center px-0' : 'px-2'} ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-[0_4px_14px_rgba(59,130,246,0.35)]'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 transition-transform duration-200 ${
                      active ? 'bg-white/15 text-white' : `${hub.tint} group-hover:scale-105`
                    }`}
                  >
                    <Icon size={16} />
                  </span>
                  <span className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-300 ease-in-out ${sidebarCollapsed ? 'max-w-0 opacity-0' : 'max-w-[140px] opacity-100'}`}>
                    {hub.label}
                  </span>
                </button>

                {/* Nested sub-pages of the active hub */}
                {active && !sidebarCollapsed && visibleTabs.length > 1 && (
                  <div className="ml-[26px] mt-1 mb-1.5 space-y-0.5 border-l-2 border-slate-100 dark:border-slate-800 pl-2.5 animate-fade-in">
                    {visibleTabs.map(tb => (
                      <button
                        key={tb}
                        onClick={() => handleNav(tb)}
                        title={PAGE_TITLES[tb].subtitle}
                        className={`flex items-center gap-2 w-full text-left px-2.5 py-1.5 rounded-lg text-[13px] transition-colors duration-150 ${
                          activeTab === tb
                            ? 'text-blue-700 dark:text-blue-400 font-semibold bg-blue-50 dark:bg-blue-950/40'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full shrink-0 transition-colors ${activeTab === tb ? 'bg-blue-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
                        {TAB_LABELS[tb]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom footer — version + system status */}
        <div className={`border-t border-slate-100 dark:border-slate-800 overflow-hidden transition-[max-height,opacity] duration-300 ease-in-out shrink-0 ${sidebarCollapsed ? 'max-h-0 opacity-0' : 'max-h-16 opacity-100'}`}>
          <div className="flex items-center justify-between px-4 py-2.5">
            <p className="text-[10px] font-medium text-slate-400 dark:text-slate-500">v1.1.0 · Dequa</p>
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 pulse-green" />
              Online
            </span>
          </div>
        </div>
      </aside>

      {/* ══════════════════════════════════════════
          MAIN CONTENT
      ══════════════════════════════════════════ */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">

        {/* ── Top Navbar ── */}
        <header className={`h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 md:px-5 flex items-center justify-between gap-3 shrink-0 ${tourOpen ? 'z-10' : 'z-[60]'}`}>
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {/* Mobile hamburger */}
            <button
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="md:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors shrink-0"
            >
              <Menu size={18} />
            </button>

            {/* Mobile header logo */}
            <div className="md:hidden flex items-center gap-2 shrink-0">
              <DequaLogo size={28} theme={theme} />
              <span className="font-extrabold text-base text-slate-900 dark:text-slate-100">Dequa</span>
            </div>

            {/* Desktop Sidebar Toggle */}
            <button
              onClick={() => {
                const next = !sidebarCollapsed;
                setSidebarCollapsed(next);
                localStorage.setItem('dequa_sidebar_collapsed', String(next));
              }}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden md:flex p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </button>

            {/* Environment badge + switcher */}
            <div className="relative shrink-0">
              <button
                data-testid="environment-switcher"
                aria-label={`Current environment: ${envCfg.label}. Click to switch environment.`}
                title={`Switch environment (Current: ${envCfg.label})`}
                onClick={() => { setShowEnvMenu(p => !p); setShowNotificationMenu(false); setShowHelpMenu(false); }}
                className={`h-8 flex items-center gap-2 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 ${envCfg.badge} hover:opacity-80 transition-opacity`}
              >
                <span className={`h-2 w-2 rounded-full shrink-0 ${envCfg.dot}`} />
                {envCfg.label}
                <ChevronDown size={12} className="shrink-0" />
              </button>
              {showEnvMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowEnvMenu(false)} />
                  <div className="absolute top-full mt-1 left-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden min-w-[180px] opacity-100">
                    {environments.map(env => (
                      <button
                        key={env.id}
                        onClick={() => switchEnvironment(env.id)}
                        className={`w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${environment === env.id ? 'text-blue-600 font-semibold' : 'text-slate-700 dark:text-slate-300'}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${env.dot}`} />
                        {env.label}
                      </button>
                    ))}
                    <div className="border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => { setShowEnvMenu(false); setShowManageEnvModal(true); }}
                        className="w-full flex items-center gap-2 px-4 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-blue-600 font-semibold"
                      >
                        <Settings size={13} className="shrink-0" />
                        Manage Environments
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Breadcrumb */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500 font-medium min-w-0">
              <span className="shrink-0">Dequa</span>
              <ChevronRight size={12} className="shrink-0" />
              <span className="text-slate-700 dark:text-slate-300 font-semibold truncate">{page.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Guided Enterprise Walkthrough */}
            <button
              onClick={() => setGuidedTourOpen(true)}
              className="hidden sm:flex h-8 items-center gap-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium shadow-sm transition-all whitespace-nowrap shrink-0"
              title="Launch interactive enterprise walkthrough"
            >
              <Compass size={13} className="text-blue-500 shrink-0" />
              <span className="hidden xl:inline">Guided Tour</span>
            </button>

            {/* Quick Demo Dataset Seeder */}
            <button
              onClick={handleSeedDemo}
              disabled={seedingDemo}
              className="hidden lg:flex h-8 items-center gap-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Load complete enterprise demo dataset"
            >
              <Sparkles size={13} className={`shrink-0 ${seedingDemo ? "animate-spin" : ""}`} />
              <span>{seedingDemo ? "Loading Demo…" : "Load Demo Data"}</span>
            </button>

            {/* Search */}
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search (Ctrl+K)"
              className="h-8 flex items-center gap-2 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 text-xs font-medium transition-colors border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0"
            >
              <Search size={14} className="shrink-0" />
              <span className="hidden md:block">Search</span>
              <kbd className="hidden xl:block px-1.5 py-0.5 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded text-[10px] font-mono text-slate-400 dark:text-slate-400">ctrl+K</kbd>
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowNotificationMenu(v => !v);
                  setShowHelpMenu(false);
                  setShowEnvMenu(false);
                }}
                title="Notifications"
                aria-label="Notifications"
                className={`p-2 rounded-lg transition-colors relative ${showNotificationMenu ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full flex items-center justify-center text-[9px] font-bold h-4 w-4 border border-white dark:border-slate-900 animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotificationMenu && (
                <>
                  <div className="fixed inset-0 z-[90]" onClick={() => setShowNotificationMenu(false)} />
                  <div className="absolute right-0 top-11 z-[100] w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden animate-fade-in">
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Notifications</p>
                        {unreadCount > 0 && (
                          <span className="bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            {unreadCount} new
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            onClick={async () => {
                              try {
                                await apiService.markAllAlertFeedsAsRead(currentUser?.tenant_id || 1);
                                fetchAlerts();
                                toast.success('Marked All Read', 'All notifications marked as read.');
                              } catch (e: any) {
                                toast.error('Failed to mark read', e.message);
                              }
                            }}
                            className="text-[10px] font-bold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
                          >
                            Mark all read
                          </button>
                        )}
                        {unreadCount > 0 && alerts.some((a: any) => a.is_read) && (
                          <span className="text-slate-200 dark:text-slate-700 text-[10px]">|</span>
                        )}
                        {alerts.some((a: any) => a.is_read) && (
                          <button
                            onClick={async () => {
                              try {
                                await apiService.clearReadAlertFeeds(currentUser?.tenant_id || 1);
                                fetchAlerts();
                                toast.success('Cleared Read', 'Read notifications cleared successfully.');
                              } catch (e: any) {
                                toast.error('Failed to clear read', e.message);
                              }
                            }}
                            className="text-[10px] font-bold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 transition-colors"
                          >
                            Clear read
                          </button>
                        )}
                      </div>
                    </div>
                    
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {alerts.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                          No notifications
                        </div>
                      ) : (
                        alerts.map(alert => {
                          const isUnread = !alert.is_read;
                          const createdTime = alert.created_at ? new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                          const createdDate = alert.created_at ? new Date(alert.created_at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
                          
                          const handleAlertClick = async () => {
                            try {
                              if (isUnread) {
                                await apiService.markAlertFeedAsRead(alert.id, true);
                                fetchAlerts();
                              }
                              setShowNotificationMenu(false);
                              
                              if (alert.message.includes('assigned to') || alert.message.includes('Incident INC-')) {
                                handleNav('incidents');
                              } else if (alert.pipeline_name) {
                                handleNav('history');
                              }
                            } catch (e) {
                              console.warn("Failed to mark alert as read", e);
                            }
                          };

                          return (
                            <div
                              key={alert.id}
                              onClick={handleAlertClick}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleAlertClick();
                                }
                              }}
                              role="button"
                              tabIndex={0}
                              aria-label={`Alert: ${alert.message}`}
                              className={`p-3.5 text-left text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors relative flex items-start gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 ${isUnread ? 'bg-blue-50/20 dark:bg-blue-950/10' : ''}`}
                            >
                              {isUnread && (
                                <span className="h-2 w-2 rounded-full bg-blue-500 mt-1.5 shrink-0 animate-pulse" />
                              )}
                              <div className="flex-1 min-w-0 space-y-1">
                                <p className={`leading-normal break-words ${isUnread ? 'font-bold text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>
                                  {alert.message}
                                </p>
                                <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
                                  <span className="capitalize">{alert.channel_type} · {alert.severity}</span>
                                  <span>{createdDate} {createdTime}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                    
                    <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 text-center">
                      <button
                        onClick={() => {
                          setShowNotificationMenu(false);
                          handleNav('alerts');
                        }}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300 transition-colors"
                      >
                        Manage Notification Channels
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Help & Resources */}
            <div className="relative hidden sm:block">
              <button
                onClick={() => { setShowHelpMenu(v => !v); setShowNotificationMenu(false); setShowEnvMenu(false); }}
                title="Help & Resources"
                aria-label="Help & Resources"
                className={`p-2 rounded-lg transition-colors ${showHelpMenu ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
              >
                <HelpCircle size={16} />
              </button>

              {showHelpMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowHelpMenu(false)} />
                  <div className="absolute right-0 top-11 z-50 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
                    <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Help & Resources</p>
                    </div>
                    <div className="py-1">
                      <button
                        onClick={() => { setActiveTab('docs'); setShowHelpMenu(false); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                      >
                        <BookOpen size={15} className="text-indigo-500 shrink-0" />
                        <div>
                          <p className="font-medium leading-none">Documentation Hub</p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Guides, Runbooks & Ticketing</p>
                        </div>
                      </button>
                      <button
                        onClick={() => {
                          const websiteUrl = (import.meta as any).env?.VITE_WEBSITE_URL || 'http://localhost:5174';
                          window.open(websiteUrl, '_blank', 'noopener,noreferrer');
                          setShowHelpMenu(false);
                        }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                      >
                        <Calculator size={15} className="text-blue-500 shrink-0" />
                        <div>
                          <p className="font-medium leading-none">Product Overview & ROI</p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Value metrics & platform specs</p>
                        </div>
                      </button>
                      <button
                        onClick={() => { setTourOpen(true); setShowHelpMenu(false); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                      >
                        <Compass size={15} className="text-emerald-500 shrink-0" />
                        <div>
                          <p className="font-medium leading-none">Interactive Feature Tour</p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Quick UI orientation</p>
                        </div>
                      </button>
                      <button
                        onClick={() => { setShowChangelog(true); setShowHelpMenu(false); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                      >
                        <Info size={15} className="text-amber-500 shrink-0" />
                        <div>
                          <p className="font-medium leading-none">What's New</p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Latest updates & changelog</p>
                        </div>
                      </button>
                      <button
                        onClick={() => { setShowOnboarding(true); setShowHelpMenu(false); }}
                        className="flex items-center gap-3 w-full px-3 py-2.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                      >
                        <Settings size={15} className="text-slate-400 shrink-0" />
                        <div>
                          <p className="font-medium leading-none">Setup Tour</p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Replay the onboarding wizard</p>
                        </div>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Persona Switcher (DEQ-306) */}
            <div className="hidden md:block">
              <PersonaSwitcher
                onSwitchPersona={(persona) => {
                  setCurrentPersona(persona.label);
                  localStorage.setItem('dequa_selected_persona', persona.label);
                  setActiveTab(persona.defaultTab as Tab);
                  toast.success(`Switched to ${persona.label}`, `Navigated to default workspace: ${persona.role}`);
                }}
              />
            </div>

            {/* OmniPresent AI Assistant toggle (Cmd+J / DEQ-101) */}
            <button
              onClick={() => setAiDrawerOpen(v => !v)}
              title={aiDrawerOpen ? "Close AI Copilot (Cmd+J / Ctrl+J)" : "Open AI Copilot (Cmd+J / Ctrl+J)"}
              aria-label="Toggle Dequa AI Copilot"
              className={`h-8 px-2.5 rounded-lg transition-all flex items-center gap-1.5 border text-xs font-semibold whitespace-nowrap shrink-0 ${
                aiDrawerOpen
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Sparkles size={14} className={`shrink-0 ${aiDrawerOpen ? "animate-pulse text-indigo-600 dark:text-indigo-400" : "text-indigo-500"}`} />
              <span className="hidden sm:inline">AI Copilot</span>
              <kbd className="hidden xl:inline-block text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-slate-500 border border-slate-200 dark:border-slate-700">⌘J</kbd>
            </button>

            {/* Theme toggle */}
            <button
              onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
              title="Toggle theme"
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} className="text-amber-500" />}
            </button>

            {/* Divider */}
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

            {/* User */}
            <div className="flex items-center gap-2.5">
              <div className="text-right hidden md:block">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-none">{currentUser.email?.split('@')[0] || 'User'}</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 uppercase tracking-wide">{currentUser.role}</p>
              </div>
              <div className="h-9 w-9 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold text-white uppercase shrink-0 icon-glow-blue">
                {currentUser.email?.substring(0, 2) || 'U'}
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-500 transition-colors"
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </header>

        {/* ── Prod warning banner ── */}
        {envCfg?.isProd && (
          <div className="bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/50 px-6 py-2 flex items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-400 shrink-0">
            <AlertTriangle size={13} />
            You are in the <strong>{envCfg.label.toUpperCase()}</strong> environment. Changes affect live data.
          </div>
        )}
        {!envCfg?.isProd && envCfg?.id !== 'dev' && (
          <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 px-6 py-2 flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400 shrink-0">
            <Info size={13} />
            You are in the <strong>{envCfg.label}</strong> environment.
          </div>
        )}

        {/* ── Page title bar ── */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 sm:py-4 shrink-0">
          {/* Dynamic Breadcrumb */}
          {(() => {
            const hub = HUBS.find(h => h.tabs.includes(activeTab));
            if (!hub) return null;
            return (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 mb-1 font-medium">
                <span
                  className="hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                  onClick={() => handleNav(hub.tabs[0])}
                >
                  {hub.label} Hub
                </span>
                <span>/</span>
                <span className="text-slate-700 dark:text-slate-300 font-semibold">{TAB_LABELS[activeTab] || page.title}</span>
              </div>
            );
          })()}

          {returnToTab && (
            <button
              onClick={() => { setActiveTab(returnToTab); setReturnToTab(null); }}
              className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 mb-2 transition-colors"
            >
              <ChevronLeft size={14} />Back to {PAGE_TITLES[returnToTab]?.title ?? returnToTab}
            </button>
          )}
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">{page.title}</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">{page.subtitle}</p>
          {(() => {
            const hub = HUBS.find(h => h.tabs.includes(activeTab));
            const visibleTabs = hub ? getVisibleTabs(hub.tabs) : [];
            if (visibleTabs.length < 2) return null;
            return (
              <div className="flex items-center gap-1.5 mt-2.5 overflow-x-auto pb-1 max-w-full no-scrollbar">
                {visibleTabs.map(tb => (
                  <button
                    key={tb}
                    onClick={() => handleNav(tb)}
                    title={PAGE_TITLES[tb].subtitle}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      activeTab === tb
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    {TAB_LABELS[tb]}
                  </button>
                ))}
              </div>
            );
          })()}
        </div>

        {/* ── License expiry banner ── */}
        {licenseWarning && !licenseBannerDismissed && (
          <div className={`flex items-center justify-between gap-3 px-4 py-2 text-xs font-semibold ${
            licenseWarning.expired
              ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-b border-red-200 dark:border-red-900/50'
              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-b border-amber-200 dark:border-amber-900/50'
          }`}>
            <span>
              {licenseWarning.expired
                ? '⚠ Your license has expired — changes are blocked until a new key is activated in Settings → License.'
                : `Your license expires in ${licenseWarning.days} day${licenseWarning.days === 1 ? '' : 's'}. Renew soon to avoid interruption.`}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setActiveTab('license')}
                className="underline hover:no-underline font-bold"
              >
                Manage license
              </button>
              <button onClick={() => setLicenseBannerDismissed(true)} className="opacity-60 hover:opacity-100 p-1 text-sm leading-none" title="Dismiss banner">✕</button>
            </div>
          </div>
        )}

        {/* ── Page content ── */}
        {/* Regular tabs: scrollable with padding */}
        <main
          className={`flex-1 min-h-0 ${
            activeTab === 'playground'
              ? 'flex flex-col overflow-hidden'
              : 'overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 md:p-6'
          }`}
        >
          {/* Keep-alive tab panels — each mounts on first visit and stays mounted,
              hidden via display:none so in-progress work (AI profiling, runs, etc.)
              continues in the background while the user navigates other pages. */}
          {visitedTabs.has('adoption-analytics') && (
            <div style={{ display: activeTab === 'adoption-analytics' ? 'block' : 'none' }} aria-hidden={activeTab !== 'adoption-analytics'}>
              <TabErrorBoundary tabKey="adoption-analytics"><Suspense fallback={<TabFallback />}>
                <AdoptionAnalyticsDashboard />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('audit-logs') && (
            <div style={{ display: activeTab === 'audit-logs' ? 'block' : 'none' }} aria-hidden={activeTab !== 'audit-logs'}>
              <TabErrorBoundary tabKey="audit-logs"><Suspense fallback={<TabFallback />}>
                <EnterpriseAuditLogs />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('tenant-health') && (
            <div style={{ display: activeTab === 'tenant-health' ? 'block' : 'none' }} aria-hidden={activeTab !== 'tenant-health'}>
              <TabErrorBoundary tabKey="tenant-health"><Suspense fallback={<TabFallback />}>
                <TenantHealthScorecard />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('dashboard') && (
            <div style={{ display: activeTab === 'dashboard' ? 'block' : 'none' }} aria-hidden={activeTab !== 'dashboard'}>
              <TabErrorBoundary tabKey="dashboard"><Suspense fallback={<TabFallback />}>
                <div className="space-y-6">
                  <ExecutiveDataTrustCenter onNavigateTab={(tab: string) => setActiveTab(tab as Tab)} />
                  <Dashboard onCreatePipelineClick={() => setActiveTab('copilot-studio')} onViewHistoryClick={() => setActiveTab('history')} currentUser={currentUser} environment={environment} environmentLabel={envCfg.label} />
                </div>
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('history') && (
            <div style={{ display: activeTab === 'history' ? 'block' : 'none' }} aria-hidden={activeTab !== 'history'}>
              <TabErrorBoundary tabKey="history"><Suspense fallback={<TabFallback />}>
                <ValidationHistory currentUser={currentUser} initialJobId={initialJobId} onClearInitialJob={() => setInitialJobId(null)} environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('connections') && (
            <div style={{ display: activeTab === 'connections' ? 'block' : 'none' }} aria-hidden={activeTab !== 'connections'}>
              <TabErrorBoundary tabKey="connections"><Suspense fallback={<TabFallback />}>
                <DataConnections currentUser={currentUser} environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('copilot-studio') && (
            <div style={{ display: activeTab === 'copilot-studio' ? 'block' : 'none' }} aria-hidden={activeTab !== 'copilot-studio'}>
              <TabErrorBoundary tabKey="copilot-studio"><Suspense fallback={<TabFallback />}>
                <QualityStudio
                  currentUser={currentUser}
                  environment={environment}
                  initialMode="copilot"
                  onClose={() => { setActiveTab(returnToTab || 'pipelines'); setReturnToTab(null); }}
                  onNavigateTab={(t: string) => setActiveTab(t as Tab)}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('pipelines') && (
            <div style={{ display: activeTab === 'pipelines' ? 'block' : 'none' }} aria-hidden={activeTab !== 'pipelines'}>
              <TabErrorBoundary tabKey="pipelines"><Suspense fallback={<TabFallback />}>
                <QualityStudio
                  currentUser={currentUser}
                  environment={environment}
                  initialMode="wizard"
                  initialPipelineId={initialPipelineId}
                  onClose={() => { setActiveTab(returnToTab || 'dashboard'); setReturnToTab(null); }}
                  onNavigateTab={(t: string) => setActiveTab(t as Tab)}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('alerts') && !isViewer && (
            <div style={{ display: activeTab === 'alerts' ? 'block' : 'none' }} aria-hidden={activeTab !== 'alerts'}>
              <TabErrorBoundary tabKey="alerts"><Suspense fallback={<TabFallback />}>
                <AlertSettings currentUser={currentUser} environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('reports') && (
            <div style={{ display: activeTab === 'reports' ? 'block' : 'none' }} aria-hidden={activeTab !== 'reports'}>
              <TabErrorBoundary tabKey="reports"><Suspense fallback={<TabFallback />}>
                <ScheduledReports currentUser={currentUser} environments={environments} environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('health') && isAdmin && (
            <div style={{ display: activeTab === 'health' ? 'block' : 'none' }} aria-hidden={activeTab !== 'health'}>
              <TabErrorBoundary tabKey="health"><Suspense fallback={<TabFallback />}>
                <SystemHealth />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('lineage') && (
            <div style={{ display: activeTab === 'lineage' ? 'block' : 'none' }} aria-hidden={activeTab !== 'lineage'}>
              <TabErrorBoundary tabKey="lineage"><Suspense fallback={<TabFallback />}>
                <UnifiedLineageStudio environment={environment} initialView="table" />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('catalog') && (
            <div style={{ display: activeTab === 'catalog' ? 'block' : 'none' }} aria-hidden={activeTab !== 'catalog'}>
              <TabErrorBoundary tabKey="catalog"><Suspense fallback={<TabFallback />}>
                <DataCatalog environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('pii-governance') && (
            <div style={{ display: activeTab === 'pii-governance' ? 'block' : 'none' }} aria-hidden={activeTab !== 'pii-governance'}>
              <TabErrorBoundary tabKey="pii-governance"><Suspense fallback={<TabFallback />}>
                <PIIGovernanceStudio />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('column-lineage') && (
            <div style={{ display: activeTab === 'column-lineage' ? 'block' : 'none' }} aria-hidden={activeTab !== 'column-lineage'}>
              <TabErrorBoundary tabKey="column-lineage"><Suspense fallback={<TabFallback />}>
                <UnifiedLineageStudio environment={environment} initialView="column" />
              </Suspense></TabErrorBoundary>
            </div>
          )}


          {visitedTabs.has('docs') && (
            <div style={{ display: activeTab === 'docs' ? 'block' : 'none' }} aria-hidden={activeTab !== 'docs'}>
              <TabErrorBoundary tabKey="docs"><Suspense fallback={<TabFallback />}>
                <Documentation currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('management') && isAdmin && (
            <div style={{ display: activeTab === 'management' ? 'block' : 'none' }} aria-hidden={activeTab !== 'management'}>
              <TabErrorBoundary tabKey="management"><Suspense fallback={<TabFallback />}>
                <UserManagement />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('llm-config') && isAdmin && (
            <div style={{ display: activeTab === 'llm-config' ? 'block' : 'none' }} aria-hidden={activeTab !== 'llm-config'}>
              <TabErrorBoundary tabKey="llm-config"><Suspense fallback={<TabFallback />}>
                <LLMProviderSettings currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('ticket-integrations') && isAdmin && (
            <div style={{ display: activeTab === 'ticket-integrations' ? 'block' : 'none' }} aria-hidden={activeTab !== 'ticket-integrations'}>
              <TabErrorBoundary tabKey="ticket-integrations"><Suspense fallback={<TabFallback />}>
                <TicketIntegrationSettings currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('license') && isAdmin && (
            <div style={{ display: activeTab === 'license' ? 'block' : 'none' }} aria-hidden={activeTab !== 'license'}>
              <TabErrorBoundary tabKey="license"><Suspense fallback={<TabFallback />}>
                <LicenseSettings currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('billing') && isAdmin && (
            <div style={{ display: activeTab === 'billing' ? 'block' : 'none' }} aria-hidden={activeTab !== 'billing'}>
              <TabErrorBoundary tabKey="billing"><Suspense fallback={<TabFallback />}>
                <BillingSettings currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('developer') && !isViewer && (
            <div style={{ display: activeTab === 'developer' ? 'block' : 'none' }} aria-hidden={activeTab !== 'developer'}>
              <TabErrorBoundary tabKey="developer"><Suspense fallback={<TabFallback />}>
                <DeveloperPortal currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('agents') && isAdmin && (
            <div style={{ display: activeTab === 'agents' ? 'block' : 'none' }} aria-hidden={activeTab !== 'agents'}>
              <TabErrorBoundary tabKey="agents"><Suspense fallback={<TabFallback />}>
                <CustomAgentBuilder />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('incidents') && (
            <div style={{ display: activeTab === 'incidents' ? 'block' : 'none' }} aria-hidden={activeTab !== 'incidents'}>
              <TabErrorBoundary tabKey="incidents"><Suspense fallback={<TabFallback />}>
                <IncidentBoard environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('testing') && !isViewer && (
            <div style={{ display: activeTab === 'testing' ? 'block' : 'none' }} aria-hidden={activeTab !== 'testing'}>
              <TabErrorBoundary tabKey="testing"><Suspense fallback={<TabFallback />}>
                <AIDataTesting currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('model-eval') && !isViewer && (
            <div style={{ display: activeTab === 'model-eval' ? 'block' : 'none' }} aria-hidden={activeTab !== 'model-eval'}>
              <TabErrorBoundary tabKey="model-eval"><Suspense fallback={<TabFallback />}>
                <ModelEvaluation />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('synthetic-data') && !isViewer && (
            <div style={{ display: activeTab === 'synthetic-data' ? 'block' : 'none' }} aria-hidden={activeTab !== 'synthetic-data'}>
              <TabErrorBoundary tabKey="synthetic-data"><Suspense fallback={<TabFallback />}>
                <SyntheticDataStudio />
              </Suspense></TabErrorBoundary>
            </div>
          )}

          {visitedTabs.has('marketplace') && (
            <div style={{ display: activeTab === 'marketplace' ? 'block' : 'none' }} aria-hidden={activeTab !== 'marketplace'}>
              <TabErrorBoundary tabKey="marketplace"><Suspense fallback={<TabFallback />}>
                <ValidationMarketplace />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('trends') && (
            <div style={{ display: activeTab === 'trends' ? 'block' : 'none' }} aria-hidden={activeTab !== 'trends'}>
              <TabErrorBoundary tabKey="trends"><Suspense fallback={<TabFallback />}>
                <TrendValidation environment={environment} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('bi-validation') && (
            <div style={{ display: activeTab === 'bi-validation' ? 'block' : 'none' }} aria-hidden={activeTab !== 'bi-validation'}>
              <TabErrorBoundary tabKey="bi-validation"><Suspense fallback={<TabFallback />}>
                <BIValidationPanel />
              </Suspense></TabErrorBoundary>
            </div>
          )}

          {visitedTabs.has('metrics') && (
            <div style={{ display: activeTab === 'metrics' ? 'block' : 'none' }} aria-hidden={activeTab !== 'metrics'}>
              <TabErrorBoundary tabKey="metrics"><Suspense fallback={<TabFallback />}>
                <MetricsObservability currentUser={currentUser} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('finops') && (
            <div style={{ display: activeTab === 'finops' ? 'block' : 'none' }} aria-hidden={activeTab !== 'finops'}>
              <TabErrorBoundary tabKey="finops"><Suspense fallback={<TabFallback />}>
                <FinOpsCostManager />
              </Suspense></TabErrorBoundary>
            </div>
          )}

          {visitedTabs.has('data-diff') && (
            <div style={{ display: activeTab === 'data-diff' ? 'block' : 'none' }} aria-hidden={activeTab !== 'data-diff'}>
              <TabErrorBoundary tabKey="data-diff"><Suspense fallback={<TabFallback />}>
                <TabularDataDiff />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('cicd-gate') && (
            <div style={{ display: activeTab === 'cicd-gate' ? 'block' : 'none' }} aria-hidden={activeTab !== 'cicd-gate'}>
              <TabErrorBoundary tabKey="cicd-gate"><Suspense fallback={<TabFallback />}>
                <CICDQualityGate />
              </Suspense></TabErrorBoundary>
            </div>
          )}

          {visitedTabs.has('gitops') && (
            <div style={{ display: activeTab === 'gitops' ? 'block' : 'none' }} aria-hidden={activeTab !== 'gitops'}>
              <TabErrorBoundary tabKey="gitops"><Suspense fallback={<TabFallback />}>
                <GitOpsPanel />
              </Suspense></TabErrorBoundary>
            </div>
          )}

          {/* ── Data Platform hub: Lakehouse, Streaming & DLQ, CDC, Schema Registry, Contracts, Reverse ETL, Orchestration ── */}
          {visitedTabs.has('streaming') && (
            <div style={{ display: activeTab === 'streaming' ? 'block' : 'none' }} aria-hidden={activeTab !== 'streaming'}>
              <TabErrorBoundary tabKey="streaming"><Suspense fallback={<TabFallback />}>
                <StreamingDLQManager />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('lakehouse') && (
            <div style={{ display: activeTab === 'lakehouse' ? 'block' : 'none' }} aria-hidden={activeTab !== 'lakehouse'}>
              <TabErrorBoundary tabKey="lakehouse"><Suspense fallback={<TabFallback />}>
                <LakehouseInspector />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('cdc') && (
            <div style={{ display: activeTab === 'cdc' ? 'block' : 'none' }} aria-hidden={activeTab !== 'cdc'}>
              <TabErrorBoundary tabKey="cdc"><Suspense fallback={<TabFallback />}>
                <CDCConnectorManager />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('schema-registry') && (
            <div style={{ display: activeTab === 'schema-registry' ? 'block' : 'none' }} aria-hidden={activeTab !== 'schema-registry'}>
              <TabErrorBoundary tabKey="schema-registry"><Suspense fallback={<TabFallback />}>
                <GovernanceContractsStudio initialSubTab="registry" />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('data-contracts') && (
            <div style={{ display: activeTab === 'data-contracts' ? 'block' : 'none' }} aria-hidden={activeTab !== 'data-contracts'}>
              <TabErrorBoundary tabKey="data-contracts"><Suspense fallback={<TabFallback />}>
                <GovernanceContractsStudio initialSubTab="contracts" />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('reverse-etl') && (
            <div style={{ display: activeTab === 'reverse-etl' ? 'block' : 'none' }} aria-hidden={activeTab !== 'reverse-etl'}>
              <TabErrorBoundary tabKey="reverse-etl"><Suspense fallback={<TabFallback />}>
                <ReverseEtlManager />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('orchestration') && (
            <div style={{ display: activeTab === 'orchestration' ? 'block' : 'none' }} aria-hidden={activeTab !== 'orchestration'}>
              <TabErrorBoundary tabKey="orchestration"><Suspense fallback={<TabFallback />}>
                <OrchestrationManager />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('self-healing') && (
            <div style={{ display: activeTab === 'self-healing' ? 'block' : 'none' }} aria-hidden={activeTab !== 'self-healing'}>
              <TabErrorBoundary tabKey="self-healing"><Suspense fallback={<TabFallback />}>
                <AutonomousSelfHealing />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('visual-canvas') && (
            <div style={{ display: activeTab === 'visual-canvas' ? 'block' : 'none' }} aria-hidden={activeTab !== 'visual-canvas'}>
              <TabErrorBoundary tabKey="visual-canvas"><Suspense fallback={<TabFallback />}>
                <QualityStudio
                  currentUser={currentUser}
                  environment={environment}
                  initialMode="canvas"
                  onNavigateTab={(t: string) => setActiveTab(t as Tab)}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('data-sla') && (
            <div style={{ display: activeTab === 'data-sla' ? 'block' : 'none' }} aria-hidden={activeTab !== 'data-sla'}>
              <TabErrorBoundary tabKey="data-sla"><Suspense fallback={<TabFallback />}>
                <DataSLAScorecard />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('vector-rag') && (
            <div style={{ display: activeTab === 'vector-rag' ? 'block' : 'none' }} aria-hidden={activeTab !== 'vector-rag'}>
              <TabErrorBoundary tabKey="vector-rag"><Suspense fallback={<TabFallback />}>
                <VectorRAGInspector />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('query-federation') && (
            <div style={{ display: activeTab === 'query-federation' ? 'block' : 'none' }} aria-hidden={activeTab !== 'query-federation'}>
              <TabErrorBoundary tabKey="query-federation"><Suspense fallback={<TabFallback />}>
                <SQLStudio currentUser={currentUser} initialMode="federated" onNavigateTab={handleNav} />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('data-mesh') && (
            <div style={{ display: activeTab === 'data-mesh' ? 'block' : 'none' }} aria-hidden={activeTab !== 'data-mesh'}>
              <TabErrorBoundary tabKey="data-mesh"><Suspense fallback={<TabFallback />}>
                <DataMeshStudio />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('anomaly-rca') && (
            <div style={{ display: activeTab === 'anomaly-rca' ? 'block' : 'none' }} aria-hidden={activeTab !== 'anomaly-rca'}>
              <TabErrorBoundary tabKey="anomaly-rca"><Suspense fallback={<TabFallback />}>
                <AnomalyRCASuite />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('access-control') && (
            <div style={{ display: activeTab === 'access-control' ? 'block' : 'none' }} aria-hidden={activeTab !== 'access-control'}>
              <TabErrorBoundary tabKey="access-control"><Suspense fallback={<TabFallback />}>
                <ABACSecurityStudio />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('scratchpad') && (
            <div style={{ display: activeTab === 'scratchpad' ? 'block' : 'none' }} aria-hidden={activeTab !== 'scratchpad'}>
              <TabErrorBoundary tabKey="scratchpad"><Suspense fallback={<TabFallback />}>
                <SQLStudio currentUser={currentUser} initialMode="direct" onNavigateTab={handleNav} />
              </Suspense></TabErrorBoundary>
            </div>
          )}

          {/* AI Playground — mounted on first visit, then kept alive to preserve chat state */}
          {!isViewer && (playgroundVisited || activeTab === 'playground') && (
            <div
              style={{ display: activeTab === 'playground' ? 'flex' : 'none', flexDirection: 'column', flex: 1, minHeight: 0, padding: '24px' }}
              aria-hidden={activeTab !== 'playground'}
            >
              <Suspense fallback={<TabFallback />}>
                <AIChatPlayground currentUser={currentUser} forceFullPage={chatFullPageRequest} isActive={activeTab === 'playground'} />
              </Suspense>
            </div>
          )}
        </main>
      </div>

      {/* Close env menu on outside click (moved inside dropdown stacking context) */}

      {/* Changelog Modal */}
      {showChangelog && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Release Changelog"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-dropdown max-w-2xl w-full p-6 space-y-4 animate-fade-in"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
                  🚀
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Release Changelog</h3>
                  <p className="text-xs text-slate-400">Track the latest upgrades and new features</p>
                </div>
              </div>
              <button
                onClick={() => setShowChangelog(false)}
                aria-label="Close changelog"
                title="Close changelog"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            
            <div className="overflow-y-auto max-h-[400px] space-y-6 pr-1 font-sans">
              {/* Version 1.1.0 */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800 px-2.5 py-0.5 rounded-full text-[10px] font-bold">v1.1.0</span>
                  <span className="text-[11px] text-slate-400 font-medium">June 2026 (Active)</span>
                </div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Parallel Execution & Fast-Fail Comparative Checksums</h4>
                <ul className="list-disc pl-5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                  <li><strong>Parallel check execution (V7)</strong>: Refactored validation check execution engine to evaluate in-memory pandas assertions and mixed database push-down checks concurrently using a thread pool executor, with full thread safety on SQLAlchemy sessions.</li>
                  <li><strong>Checksum-based fast comparison (V8)</strong>: Implemented zero-row-transfer table-level fingerprint checks that execute first, fast-failing mismatched homogeneous connections without reading row-by-row data.</li>
                  <li><strong>Pipeline Wizard Pinned state (UX7)</strong>: Added star-icon pin controls to prioritize critical validation pipelines, persisting settings to local storage.</li>
                </ul>
              </div>

              {/* Version 1.0.0 */}
              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex items-center gap-2">
                  <span className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 rounded-full text-[10px] font-bold">v1.0.0</span>
                  <span className="text-[11px] text-slate-400 font-medium">May 2026</span>
                </div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Initial SaaS Release</h4>
                <ul className="list-disc pl-5 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                  <li><strong>Database Introspection</strong>: Dynamic schema, table, and column fetching with client rate limits and transparent credential encryption (AES-256).</li>
                  <li><strong>Downstream dependencies</strong>: Asynchronous chained execution of subsequent dependent pipelines in background worker queues.</li>
                  <li><strong>Global search & Onboarding</strong>: Keyboard command overlay (Ctrl+K) search switcher and interactive layout tour guide.</li>
                </ul>
              </div>
            </div>
            
            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <button onClick={() => setShowChangelog(false)} className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-xs font-semibold transition-colors">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Search — chunk loads on first open */}
      {searchOpen && (
        <Suspense fallback={null}>
          <GlobalSearch isOpen={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={(tab: string) => { setActiveTab(tab as Tab); setSearchOpen(false); }} />
        </Suspense>
      )}

      {/* Interactive Guided Tour Guide */}
      <InteractiveTourGuide
        isOpen={tourOpen}
        onClose={() => setTourOpen(false)}
        onNavigateTab={(tab: string) => {
          handleNav(tab as Tab);
          setTourOpen(false);
        }}
      />

      {/* Onboarding */}
      {showOnboarding && (
        <Suspense fallback={null}>
          <OnboardingWizard
            onComplete={() => setShowOnboarding(false)}
            onNavigate={(tab: string) => { setActiveTab(tab as Tab); setSidebarOpen(false); }}
          />
        </Suspense>
      )}

      {/* Global error dialog */}
      {globalError && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="System Error"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-dropdown max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center gap-3 text-red-600">
              <AlertTriangle size={22} />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">System Error</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">An unexpected error occurred. Copy the log below to share with support:</p>
            <pre className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 text-xs font-mono p-4 rounded-xl overflow-auto max-h-48 whitespace-pre-wrap break-all">{globalError}</pre>
            <div className="flex gap-3 justify-end pt-2 border-t border-slate-200 dark:border-slate-800">
              <button onClick={() => { localStorage.clear(); window.location.reload(); }} className="btn-secondary">
                Clear Cache & Reload
              </button>
              <button onClick={() => setGlobalError(null)} className="btn-danger">
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(p => ({ ...p, isOpen: false }))}
      />

      {/* Global Toast Notifications */}
      <ToastContainer />

      {/* Manage Environments Modal — chunk loads on first open */}
      {showManageEnvModal && (
        <Suspense fallback={null}>
          <ManageEnvironmentsModal
            isOpen={showManageEnvModal}
            onClose={() => setShowManageEnvModal(false)}
            environments={environments}
            activeEnvironmentId={environment}
            onSave={async (envs: EnvironmentConfig[]) => {
              const originalById = new Map(environments.map((e: EnvironmentConfig) => [e.id, e]));
              const nextIds = new Set(envs.map((e: EnvironmentConfig) => e.id));
              try {
                // Deletions
                for (const orig of environments) {
                  if (!nextIds.has(orig.id)) {
                    await apiService.deleteEnvironment(orig.id);
                  }
                }
                // Creates + updates
                for (const env of envs) {
                  const isNew = env.id.startsWith('new-');
                  if (isNew) {
                    await apiService.createEnvironment({
                      name: (env.name || env.label).toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      label: env.label,
                      color: env.color,
                      description: env.description,
                      is_prod: env.isProd,
                      is_default: env.isDefault,
                    });
                  } else {
                    const orig = originalById.get(env.id);
                    if (!orig || orig.label !== env.label || orig.color !== env.color || orig.description !== env.description || !!orig.isProd !== !!env.isProd || !!orig.isDefault !== !!env.isDefault) {
                      await apiService.updateEnvironment(env.id, {
                        label: env.label,
                        color: env.color,
                        description: env.description,
                        is_prod: env.isProd,
                        is_default: env.isDefault,
                      });
                    }
                  }
                }
                const refreshed = await apiService.getEnvironments();
                setEnvironments(refreshed);
                if (!refreshed.some(e => e.id === environment)) {
                  const fallback = refreshed.find(e => e.isDefault) || refreshed[0];
                  if (fallback) {
                    apiService.setEnvironment(fallback.id);
                    setEnvironmentState(fallback.id);
                  }
                }
                toast.success('Environments Saved', 'Environment settings have been saved successfully.');
              } catch (err: any) {
                toast.error('Save Failed', err?.message || 'Failed to save environment changes.');
              }
            }}
          />
        </Suspense>
      )}

      {/* Floating AI Copilot Trigger — unified with canonical AI Copilot Drawer */}
      {currentUser && chatWidgetVisible && activeTab !== 'playground' && (
        <Suspense fallback={null}>
          <FloatingChatWidget
            onOpenDrawer={() => setAiDrawerOpen(true)}
            onNavigateToStudio={() => {
              setActiveTab('playground');
              localStorage.setItem('dequa_active_tab', 'playground');
              setChatFullPageRequest(n => n + 1);
            }}
            onHide={() => {
              setChatWidgetVisible(false);
              localStorage.setItem('dequa_chat_widget_visible', 'false');
              toast.info('AI Copilot trigger hidden', 'You can re-open AI Copilot anytime via Cmd+J or the top header button.');
            }}
          />
        </Suspense>
      )}

      {/* Omni-Present AI Assistant Drawer (Cmd+J / DEQ-101) */}
      <OmniPresentAIDrawer
        isOpen={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        activeTab={activeTab}
        currentUser={currentUser}
        environment={environment}
        onNavigateTab={(tab: string) => {
          setActiveTab(tab as Tab);
          setAiDrawerOpen(false);
        }}
      />

      {/* Pilot Feedback & Friction Logger Drawer (DEQ-502) */}
      <PilotFeedbackDrawer
        currentHub={activeTab}
        currentPage={activeTab}
        currentPersona={currentPersona}
      />

      {/* Guided Enterprise Demo Tour Overlay (DEQ-504) */}
      <GuidedDemoTour
        isOpen={guidedTourOpen}
        onClose={() => setGuidedTourOpen(false)}
        onNavigateTab={(tab: string) => setActiveTab(tab as Tab)}
      />

      {/* Cookie Consent Banner (L7) */}
      {showCookieBanner && (
        <div className="fixed bottom-4 right-4 max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-4 z-[9999] flex flex-col gap-3 animate-fade-in">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <span className="text-base">🍪</span> Cookie Preferences
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Dequa uses cookies to manage sessions, persist UI themes, track onboarding tours, and store local environment profiles.
              </p>
            </div>
            <button onClick={() => setShowCookieBanner(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
              <X size={14} />
            </button>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => {
                localStorage.setItem('dequa_cookie_consent', 'accepted');
                setShowCookieBanner(false);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors shadow-sm"
            >
              Accept Cookies
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
