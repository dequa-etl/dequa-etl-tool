import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search, X, Layers, Database, Activity, Bell, ArrowRight, Zap,
  LayoutDashboard, MessageSquare, FileCheck, GitBranch, CalendarClock,
  BookOpen, Sun, Settings, Play, Bot, FlaskConical
} from 'lucide-react';
import { apiService } from '../services/api';

interface SearchResult {
  pipelines: any[];
  connections: any[];
  jobs: any[];
  alerts: any[];
}

interface GlobalSearchProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

/* `keywords` holds task phrases and synonyms (N12) so users can search by what
   they want to DO ("compare tables", "schedule a report") instead of needing
   to know the page's name. */
const COMMANDS = [
  // Navigation & Core Features
  { id: 'goto-dashboard', name: 'Go to Dashboard', subtitle: 'Reconciliation overview, KPIs, and recent activity', category: 'Navigation', icon: 'LayoutDashboard', tab: 'dashboard', keywords: 'home overview kpi metrics summary stats landing start' },
  { id: 'goto-self-healing', name: 'Go to Autonomous Self-Healing', subtitle: 'AI synthesizes idempotent SQL patches to auto-fix corrupted rows', category: 'Navigation', icon: 'Zap', tab: 'self-healing', keywords: 'self healing auto fix patch sql repair nulls quarantine cleanse rollback' },
  { id: 'goto-visual-canvas', name: 'Go to Visual Pipeline Canvas', subtitle: 'Interactive drag-and-drop DAG canvas connecting data sources and sinks', category: 'Navigation', icon: 'Layers', tab: 'visual-canvas', keywords: 'visual canvas dag workflow designer drag drop graph pipeline' },
  { id: 'goto-data-sla', name: 'Go to Data SLA & Freshness', subtitle: 'Monitor Data Downtime, MTTR, and SLA freshness contracts', category: 'Navigation', icon: 'Activity', tab: 'data-sla', keywords: 'sla data downtime mttr freshness lag slo contracts breach reliability' },
  { id: 'goto-anomaly-rca', name: 'Go to Anomaly RCA Suite', subtitle: 'Isolate contributing dimension combinations and event timelines', category: 'Navigation', icon: 'Activity', tab: 'anomaly-rca', keywords: 'anomaly root cause rca dimensional entropy breakdown correlation git release' },
  { id: 'goto-access-control', name: 'Go to Enterprise ABAC & Masking', subtitle: 'Attribute-Based Access Control, RLS filters, and CLS masking sandbox', category: 'Navigation', icon: 'Settings', tab: 'access-control', keywords: 'abac pbac rls cls masking security access control redact sha256 roles' },
  { id: 'goto-data-mesh', name: 'Go to Automated Data Mesh', subtitle: 'Federated domain topologies, published data products, and contracts', category: 'Navigation', icon: 'BookOpen', tab: 'data-mesh', keywords: 'data mesh domain data products ownership federated iceberg delta contracts' },
  { id: 'goto-query-federation', name: 'Go to Query Federation', subtitle: 'Multi-engine virtual warehouse powered by DuckDB in-memory vectorized engine', category: 'Navigation', icon: 'Database', tab: 'query-federation', keywords: 'query federation virtual warehouse duckdb arrow cross database sql join' },
  { id: 'goto-vector-rag', name: 'Go to Vector DB & RAG Inspector', subtitle: 'Audit vector embedding drift, chunk relevance, and LLM hallucination guards', category: 'Navigation', icon: 'Bot', tab: 'vector-rag', keywords: 'vector rag embeddings chunk drift semantic relevance ndcg mrr llm' },
  { id: 'goto-data-diff', name: 'Go to Tabular Data Diff', subtitle: 'Visual Git-like cell-level comparison between source and target datasets', category: 'Navigation', icon: 'FileCheck', tab: 'data-diff', keywords: 'data diff compare tables cell difference mutations mismatch reconciliation' },
  { id: 'goto-cicd-gate', name: 'Go to CI/CD Quality Gate', subtitle: 'Automate pre-merge data verification and post PR review comments', category: 'Navigation', icon: 'GitBranch', tab: 'cicd-gate', keywords: 'cicd github gitlab pull request pr gate linter dbt check pre merge' },
  { id: 'goto-streaming', name: 'Go to Streaming & DLQ Manager', subtitle: 'Real-time Kafka topic lag monitoring and poison-pill DLQ triage', category: 'Navigation', icon: 'Activity', tab: 'streaming', keywords: 'streaming kafka redpanda lag dlq dead letter queue poison pill' },
  { id: 'goto-lakehouse', name: 'Go to Lakehouse Inspector', subtitle: 'Monitor Apache Iceberg and Delta Lake tables and snapshot commits', category: 'Navigation', icon: 'Database', tab: 'lakehouse', keywords: 'lakehouse iceberg delta lake parquet snapshot compaction time travel' },
  { id: 'goto-synthetic-data', name: 'Go to AI Synthetic Data & Chaos', subtitle: 'Generate referentially integral mock datasets and inject anomalies', category: 'Navigation', icon: 'Bot', tab: 'synthetic-data', keywords: 'synthetic data mock faker test data chaos injection stress test' },
  { id: 'goto-model-eval', name: 'Go to AI Model Validation', subtitle: 'Benchmark and compare LLM accuracy, latency and cost against golden test cases', category: 'Navigation', icon: 'FlaskConical', tab: 'model-eval', keywords: 'model evaluation eval benchmark compare llm accuracy latency test cases golden set' },
  { id: 'goto-pii-governance', name: 'Go to AI PII & Privacy Studio', subtitle: 'Automated discovery of GDPR/HIPAA sensitive fields and masking policies', category: 'Navigation', icon: 'Settings', tab: 'pii-governance', keywords: 'pii gdpr hipaa privacy sensitive data masking ssn email compliance' },
  { id: 'goto-column-lineage', name: 'Go to Column Lineage & Blast Radius', subtitle: 'Trace column-to-column provenance and calculate downstream blast radius', category: 'Navigation', icon: 'GitBranch', tab: 'column-lineage', keywords: 'column lineage blast radius impact analysis provenance downstream' },
  { id: 'goto-finops', name: 'Go to FinOps Cost Optimizer', subtitle: 'Real-time compute credits, TB scanned, and query cost anomalies', category: 'Navigation', icon: 'Activity', tab: 'finops', keywords: 'finops cost warehouse spend compute credits query optimization dollars' },
  { id: 'goto-bi-validation', name: 'Go to BI & Viz Validation', subtitle: 'Reconcile BI dashboard metrics against data warehouse baselines', category: 'Navigation', icon: 'LayoutDashboard', tab: 'bi-validation', keywords: 'bi validation tableau powerbi looker visualization series diff' },
  { id: 'goto-scratchpad', name: 'Go to SQL Scratchpad', subtitle: 'Execute custom SQL queries on connected data sources', category: 'Navigation', icon: 'Database', tab: 'scratchpad', keywords: 'sql scratchpad playground query editor execute test assertions' },
  { id: 'goto-playground', name: 'Go to AI Prompt Lab & Testbed', subtitle: 'Author and test prompt templates with database context to generate validation scripts', category: 'Navigation', icon: 'Sparkles', tab: 'playground', keywords: 'prompt lab script generator testbed prompt template ask ai test script sql query help llm' },
  { id: 'goto-history', name: 'Go to Validation Runs', subtitle: 'Assertion logs and execution history', category: 'Navigation', icon: 'FileCheck', tab: 'history', keywords: 'review failed runs results executions job log audit what went wrong errors' },
  { id: 'goto-connections', name: 'Go to Connections', subtitle: 'Manage database connections and credentials', category: 'Navigation', icon: 'Database', tab: 'connections', keywords: 'add data source database connect postgres mysql snowflake upload csv credentials' },
  { id: 'goto-pipelines', name: 'Go to Pipelines', subtitle: 'Configure and schedule validation workflows', category: 'Navigation', icon: 'Layers', tab: 'pipelines', keywords: 'compare tables validate two tables reconcile reconciliation build workflow cron' },
  { id: 'goto-catalog', name: 'Go to Data Catalog', subtitle: 'Search glossary, schemas and compliance tags', category: 'Navigation', icon: 'BookOpen', tab: 'catalog', keywords: 'glossary dictionary metadata pii compliance what data do we have discover browse' },
  { id: 'goto-incidents', name: 'Go to Incident Board', subtitle: 'Triage, assign and resolve pipeline anomalies', category: 'Navigation', icon: 'Activity', tab: 'incidents', keywords: 'incident triage outage problem broken investigate assign ticket anomaly kanban' },
  { id: 'goto-alerts', name: 'Go to Alerts & Webhooks', subtitle: 'Configure notifications and alert channels', category: 'Navigation', icon: 'Bell', tab: 'alerts', keywords: 'set up alerts notify notifications email slack teams webhook threshold' },
  { id: 'goto-reports', name: 'Go to Scheduled Reports', subtitle: 'Automate scheduled email reports list', category: 'Navigation', icon: 'CalendarClock', tab: 'reports', keywords: 'schedule a report daily weekly digest email pdf summary automated recurring' },
  { id: 'goto-health', name: 'Go to System Health', subtitle: 'Infrastructure and service monitoring', category: 'Navigation', icon: 'Activity', tab: 'health', keywords: 'is anything down uptime status infrastructure services monitor logs cpu memory' },
  { id: 'goto-agents', name: 'Go to AI Agent Builder', subtitle: 'Define custom AI agent personas and prompt rules', category: 'Navigation', icon: 'Bot', tab: 'agents', keywords: 'custom agent persona prompt configure ai behaviour model' },
  { id: 'goto-docs', name: 'Go to Documentation', subtitle: 'Open guides and API reference manuals', category: 'Navigation', icon: 'BookOpen', tab: 'docs', keywords: 'help how do i guide manual faq api reference learn tutorial' },

  // Interactive Actions
  { id: 'action-tour', name: 'Launch Guided Workflow Tour', subtitle: 'Explore interactive step-by-step business workflows', category: 'Actions', icon: 'Zap', event: 'dequa:show-tour', keywords: 'tour guide onboarding walkthrough help step by step learn how to use' },
  { id: 'action-theme', name: 'Toggle Light/Dark Theme', subtitle: 'Switch color modes matching system/preference', category: 'Actions', icon: 'Sun', event: 'dequa:toggle-theme', keywords: 'dark mode light mode appearance night' },
  { id: 'action-run-all', name: 'Run All Active Pipelines', subtitle: 'Trigger execution of all configured data pipelines', category: 'Actions', icon: 'Play', event: 'dequa:trigger-all-pipelines', keywords: 'execute everything trigger validate all start runs' },
  { id: 'action-create-connection', name: 'Create New Connection', subtitle: 'Configure and add a new database connection source', category: 'Actions', icon: 'Database', event: 'dequa:create-connection', keywords: 'add data source new database connect upload dataset' },
  { id: 'action-create-pipeline', name: 'Create New Pipeline', subtitle: 'Launch the wizard to build a new validation pipeline', category: 'Actions', icon: 'Layers', event: 'dequa:create-pipeline', keywords: 'compare two tables validate data new validation wizard build check' },
];

const renderIcon = (iconName: string) => {
  switch (iconName) {
    case 'LayoutDashboard': return <LayoutDashboard size={14} className="text-blue-400 shrink-0" />;
    case 'MessageSquare': return <MessageSquare size={14} className="text-violet-400 shrink-0" />;
    case 'FileCheck': return <FileCheck size={14} className="text-indigo-400 shrink-0" />;
    case 'Database': return <Database size={14} className="text-emerald-400 shrink-0" />;
    case 'Layers': return <Layers size={14} className="text-cyan-400 shrink-0" />;
    case 'GitBranch': return <GitBranch size={14} className="text-pink-400 shrink-0" />;
    case 'Bell': return <Bell size={14} className="text-amber-400 shrink-0" />;
    case 'CalendarClock': return <CalendarClock size={14} className="text-orange-400 shrink-0" />;
    case 'Activity': return <Activity size={14} className="text-rose-400 shrink-0" />;
    case 'Bot': return <Bot size={14} className="text-indigo-400 shrink-0" />;
    case 'FlaskConical': return <FlaskConical size={14} className="text-fuchsia-400 shrink-0" />;
    case 'BookOpen': return <BookOpen size={14} className="text-teal-400 shrink-0" />;
    case 'Sun': return <Sun size={14} className="text-yellow-400 shrink-0 animate-spin" style={{ animationDuration: '8s' }} />;
    case 'Zap': return <Zap size={14} className="text-yellow-400 shrink-0" />;
    case 'Settings': return <Settings size={14} className="text-slate-400 shrink-0" />;
    case 'Play': return <Play size={14} className="text-green-400 shrink-0" fill="currentColor" />;
    default: return <Zap size={14} className="text-indigo-400 shrink-0" />;
  }
};

export const GlobalSearch: React.FC<GlobalSearchProps> = ({ isOpen, onClose, onNavigate }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult>({ pipelines: [], connections: [], jobs: [], alerts: [] });
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filteredCommands = COMMANDS.filter(cmd => {
    const q = (query.startsWith('>') ? query.slice(1).trim() : query.trim()).toLowerCase();
    if (!q) return true;
    const haystack = `${cmd.name} ${cmd.subtitle} ${cmd.category} ${cmd.keywords || ''}`.toLowerCase();
    if (haystack.includes(q)) return true;
    // Task-phrase matching (N12): every meaningful word of the query must
    // appear somewhere, so "schedule a report" or "compare two tables" match
    // even when the exact phrase isn't in the command text.
    const words = q.split(/\s+/).filter(w => w.length > 2);
    return words.length > 0 && words.every(w => haystack.includes(w));
  });

  const allItems = [
    ...filteredCommands.map(c => ({
      type: 'command' as const,
      item: c,
      label: c.name,
      sub: c.subtitle,
      tab: c.tab || null,
      event: c.event || null,
      icon: c.icon
    })),
    ...results.pipelines.map(p => ({ type: 'pipeline' as const, item: p, label: p.name, sub: `${p.source_table} → ${p.target_table}`, tab: 'pipelines', event: null, icon: undefined })),
    ...results.connections.map(c => ({ type: 'connection' as const, item: c, label: c.name, sub: c.db_type.toUpperCase(), tab: 'connections', event: null, icon: undefined })),
    ...results.jobs.map(j => ({ type: 'job' as const, item: j, label: `Run #${j.id}`, sub: j.status.toUpperCase(), tab: 'dashboard', event: null, icon: undefined })),
    ...results.alerts.map(a => ({ type: 'alert' as const, item: a, label: a.pipeline_name, sub: a.message.slice(0, 60) + '…', tab: 'alerts', event: null, icon: undefined })),
  ];

  const totalResults = allItems.length;

  const doSearch = useCallback(async (q: string) => {
    const cleanQ = q.startsWith('>') ? q.slice(1).trim() : q.trim();
    if (!cleanQ) {
      setResults({ pipelines: [], connections: [], jobs: [], alerts: [] });
      return;
    }
    setLoading(true);
    try {
      const data = await apiService.globalSearch(cleanQ);
      setResults(data);
      setActiveIdx(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => doSearch(query), 200);
    return () => { if (searchTimeout.current) clearTimeout(searchTimeout.current); };
  }, [query, doSearch]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setResults({ pipelines: [], connections: [], jobs: [], alerts: [] });
      setActiveIdx(0);
    }
  }, [isOpen]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, allItems.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && allItems[activeIdx]) {
      handleSelect(allItems[activeIdx]);
    }
  };

  const handleSelect = (result: typeof allItems[0]) => {
    if (result.type === 'command') {
      if (result.tab) {
        onNavigate(result.tab);
      }
      if (result.event) {
        if (result.event === 'dequa:create-connection') {
          onNavigate('connections');
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent(result.event!));
          }, 100);
        } else if (result.event === 'dequa:create-pipeline') {
          onNavigate('pipelines');
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent(result.event!));
          }, 100);
        } else {
          window.dispatchEvent(new CustomEvent(result.event));
        }
      }
      onClose();
    } else {
      if (result.tab) {
        onNavigate(result.tab);
      }
      onClose();
    }
  };

  const typeIcon = (type: string, iconStr?: string) => {
    if (type === 'command' && iconStr) {
      return renderIcon(iconStr);
    }
    switch (type) {
      case 'pipeline': return <Layers size={14} className="text-indigo-400 shrink-0" />;
      case 'connection': return <Database size={14} className="text-emerald-400 shrink-0" />;
      case 'job': return <Activity size={14} className="text-violet-400 shrink-0" />;
      case 'alert': return <Bell size={14} className="text-amber-400 shrink-0" />;
      default: return null;
    }
  };

  const typeBadge = (type: string) => {
    const map: Record<string, string> = {
      command: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      pipeline: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
      connection: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      job: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
      alert: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    };
    return map[type] || '';
  };

  const jobStatusColor = (status: string) => {
    if (status === 'PASSED') return 'text-emerald-400';
    if (status === 'FAILED') return 'text-rose-400';
    return 'text-indigo-400';
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center pt-24 px-4"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-brand-deep/80 backdrop-blur-md" />

      {/* Search panel */}
      <div
        className="relative w-full max-w-2xl glass-panel rounded-2xl border border-white/10 shadow-2xl overflow-hidden animate-fade-in"
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Input bar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10">
          <Search size={18} className={`shrink-0 transition-colors ${loading ? 'text-indigo-400 animate-pulse' : 'text-slate-400'}`} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type '>' for commands or search pipelines, connections, jobs…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
            id="global-search-input"
            autoComplete="off"
          />
          <div className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-500 bg-white/5 border border-white/10">ESC</kbd>
            {query && (
              <button onClick={() => setQuery('')} className="p-1 rounded text-slate-500 hover:text-white transition-colors">
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="max-h-[420px] overflow-y-auto">
          {totalResults === 0 && !loading && (
            <div className="p-8 text-center text-slate-500 text-sm">
              No results for "<span className="text-white">{query}</span>"
            </div>
          )}

          {allItems.length > 0 && (
            <div className="p-2 space-y-0.5">
              {/* Group headers */}
              {(['command', 'pipeline', 'connection', 'job', 'alert'] as const).map(type => {
                const group = allItems.filter(i => i.type === type);
                if (group.length === 0) return null;
                const groupLabels: Record<string, string> = { command: 'Commands', pipeline: 'Pipelines', connection: 'Connections', job: 'Validation Jobs', alert: 'Alerts' };
                return (
                  <div key={type}>
                    <div className="px-3 py-1.5 text-[10px] uppercase tracking-widest text-slate-600 font-bold">
                      {groupLabels[type]}
                    </div>
                    {group.map((result, i) => {
                      const globalIdx = allItems.indexOf(result);
                      const isActive = globalIdx === activeIdx;
                      return (
                        <button
                          key={`${type}-${i}`}
                          id={`search-result-${globalIdx}`}
                          onClick={() => handleSelect(result)}
                          onMouseEnter={() => setActiveIdx(globalIdx)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all ${
                            isActive
                              ? 'bg-indigo-500/10 border border-indigo-500/20'
                              : 'hover:bg-white/5 border border-transparent'
                          }`}
                        >
                          {typeIcon(result.type, result.icon)}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-white truncate">{result.label}</span>
                              {result.type === 'job' && (
                                <span className={`text-[9px] font-bold ${jobStatusColor(result.sub)}`}>{result.sub}</span>
                              )}
                            </div>
                            {result.type !== 'job' && (
                              <span className="text-[10px] text-slate-500 truncate block">{result.sub}</span>
                            )}
                          </div>
                          <span className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border ${typeBadge(result.type)}`}>
                            {result.type}
                          </span>
                          {isActive && <ArrowRight size={13} className="text-indigo-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {totalResults > 0 && (
          <div className="px-5 py-2.5 border-t border-white/5 flex items-center justify-between">
            <span className="text-[10px] text-slate-600">
              {totalResults} result{totalResults !== 1 ? 's' : ''} found
            </span>
            <div className="flex items-center gap-3 text-[10px] text-slate-600 font-mono">
              <span className="flex items-center gap-1"><kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10 text-slate-500">↑↓</kbd> Navigate</span>
              <span className="flex items-center gap-1"><kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10 text-slate-500">↵</kbd> Open</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
