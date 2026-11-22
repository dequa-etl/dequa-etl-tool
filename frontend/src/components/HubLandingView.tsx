import React from 'react';

interface HubCard {
  tab: string;
  title: string;
  description: string;
  icon: string;
  badge?: string;
  accent: string;
}

interface HubInfo {
  key: string;
  title: string;
  description: string;
  icon: string;
  cards: HubCard[];
}

const HUB_DEFINITIONS: Record<string, HubInfo> = {
  home: {
    key: 'home',
    title: 'Executive Trust & Overview Hub',
    description: 'Enterprise data quality scores, SLA compliance, recent execution history, and audit reports.',
    icon: '🏛️',
    cards: [
      {
        tab: 'dashboard',
        title: 'Executive Overview',
        description: 'Real-time DQS scores, 24-hour run pass/fail KPIs, and infrastructure health.',
        icon: '📊',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'reports',
        title: 'Scheduled Executive Reports',
        description: 'Automate recurring PDF and HTML quality summary report deliveries to leadership.',
        icon: '📜',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      }
    ]
  },
  quality: {
    key: 'quality',
    title: 'Quality Studio',
    description: 'Design visual DAG pipelines, synthesize self-healing SQL patches, and run cell-level diff reconciliation.',
    icon: '⚡',
    cards: [
      {
        tab: 'copilot-studio',
        title: 'Copilot Pipeline Studio',
        description: 'AI-assisted continuous reconciliation, smart column mapping, and live DAG simulation.',
        icon: '✨',
        badge: 'AI',
        accent: 'from-violet-500/10 to-purple-500/10 border-violet-200 dark:border-violet-800'
      },
      {
        tab: 'pipelines',
        title: 'Validation Pipelines',
        description: 'Schedule automated rule validation suites across production and staging data tables.',
        icon: '⚙️',
        accent: 'from-purple-500/10 to-indigo-500/10 border-purple-200 dark:border-purple-800'
      },
      {
        tab: 'visual-canvas',
        title: 'Interactive Visual DAG Canvas',
        description: 'Drag-and-drop pipeline DAG connecting sources, quality gates, and target warehouses.',
        icon: '🎨',
        badge: 'NEW',
        accent: 'from-indigo-500/10 to-blue-500/10 border-indigo-200 dark:border-indigo-800'
      },
      {
        tab: 'data-diff',
        title: 'Tabular Data Diff Explorer',
        description: 'Visual cell-by-cell comparison between source and target tables with mutation tracking.',
        icon: '🔀',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'history',
        title: 'Validation Run Logs',
        description: 'Detailed execution logs, assertion metrics, and historical audit passes.',
        icon: '📜',
        accent: 'from-slate-500/10 to-slate-500/10 border-slate-200 dark:border-slate-800'
      },
      {
        tab: 'cicd-gate',
        title: 'CI/CD Quality Gate & Bot',
        description: 'Automate pre-merge data quality verification and detect contract violations in dbt PRs.',
        icon: '🤖',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      }
    ]
  },
  observability: {
    key: 'observability',
    title: 'Observability & SLA Center',
    description: 'Monitor data downtime, isolate dimensional root causes, track warehouse spend and reconcile BI dashboards.',
    icon: '📊',
    cards: [
      {
        tab: 'incidents',
        title: 'Incident Command Center',
        description: 'Kanban incident triage workflow with ticket assignments and SLA breach tracking.',
        icon: '🚨',
        accent: 'from-red-500/10 to-rose-500/10 border-red-200 dark:border-red-800'
      },
      {
        tab: 'anomaly-rca',
        title: 'Multi-Dimensional Anomaly RCA',
        description: 'Isolate contributing dimension combinations (App version, OS, Region) and event correlations.',
        icon: '🔍',
        badge: 'AI',
        accent: 'from-rose-500/10 to-red-500/10 border-rose-200 dark:border-rose-800'
      },
      {
        tab: 'metrics',
        title: 'Observability Intelligence',
        description: 'Global Data Quality Score, SRE reliability metrics, and predictive anomaly forecasts.',
        icon: '📈',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'bi-validation',
        title: 'BI & Dashboard Reconciliation',
        description: 'Reconcile Tableau, PowerBI, and Looker series diffs against ground-truth warehouse tables.',
        icon: '📊',
        accent: 'from-amber-500/10 to-orange-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'finops',
        title: 'FinOps Cost Optimizer',
        description: 'Compute credits, TB scanned, query cost anomalies, and AI cost reduction insights.',
        icon: '💰',
        accent: 'from-emerald-500/10 to-green-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'health',
        title: 'System Health & Probes',
        description: 'Container CPU, memory, database connection pool, and daemon status.',
        icon: '🩺',
        accent: 'from-teal-500/10 to-cyan-500/10 border-teal-200 dark:border-teal-800'
      }
    ]
  },
  intelligence: {
    key: 'intelligence',
    title: 'Data Intelligence Hub',
    description: 'Enterprise data catalog, Data Mesh domains, column lineage, and versioned data contracts.',
    icon: '🧭',
    cards: [
      {
        tab: 'catalog',
        title: 'Global Data Catalog',
        description: 'Search corporate glossary, mapped table schemas, and quality grades.',
        icon: '📚',
        accent: 'from-amber-500/10 to-yellow-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'lineage',
        title: 'Table Provenance Lineage',
        description: 'Interactive visual graph tracing end-to-end table dependency graphs.',
        icon: '🌳',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'column-lineage',
        title: 'Column Lineage & Blast Radius',
        description: 'Trace column-to-column provenance and calculate downstream blast radius.',
        icon: '🧬',
        badge: 'IMPACT',
        accent: 'from-cyan-500/10 to-blue-500/10 border-cyan-200 dark:border-cyan-800'
      },
      {
        tab: 'data-contracts',
        title: 'Data Contracts Engine',
        description: 'Versioned schema agreements with SLA enforcement and breaking change gates.',
        icon: '📜',
        accent: 'from-indigo-500/10 to-blue-500/10 border-indigo-200 dark:border-indigo-800'
      },
      {
        tab: 'schema-registry',
        title: 'Schema Registry',
        description: 'Register and enforce Avro, JSON Schema, and Protobuf schema compatibility.',
        icon: '📑',
        accent: 'from-purple-500/10 to-violet-500/10 border-purple-200 dark:border-purple-800'
      }
    ]
  },
  connections: {
    key: 'connections',
    title: 'Connections & Virtual Warehouse Hub',
    description: 'Connect heterogeneous databases, manage warehouse credentials, and run zero-copy federated queries.',
    icon: '🔌',
    cards: [
      {
        tab: 'connections',
        title: 'Database Connections',
        description: 'Configure and test live connection credentials for PostgreSQL, Snowflake, S3, MySQL, and BigQuery.',
        icon: '🗄️',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'query-federation',
        title: 'Multi-Engine Query Federation',
        description: 'Zero-copy cross-source SQL queries powered by DuckDB in-memory vectorized engine and Arrow.',
        icon: '⚡',
        badge: 'NEW',
        accent: 'from-amber-500/10 to-orange-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'scratchpad',
        title: 'SQL Scratchpad Playground',
        description: 'Interactive query editor to test ad-hoc SQL assertions and inspect schema definitions.',
        icon: '📝',
        accent: 'from-blue-500/10 to-cyan-500/10 border-blue-200 dark:border-blue-800'
      }
    ]
  },
  pipelines: {
    key: 'pipelines',
    title: 'Pipelines & Validation Hub',
    description: 'Design visual DAG pipelines, synthesize self-healing SQL patches, and run cell-level diff reconciliation.',
    icon: '⚡',
    cards: [
      {
        tab: 'pipelines',
        title: 'Validation Pipelines',
        description: 'Schedule automated rule validation suites across production and staging data tables.',
        icon: '⚙️',
        accent: 'from-violet-500/10 to-purple-500/10 border-violet-200 dark:border-violet-800'
      },
      {
        tab: 'visual-canvas',
        title: 'Interactive Visual DAG Canvas',
        description: 'Drag-and-drop pipeline DAG connecting sources, quality gates, and target warehouses.',
        icon: '🎨',
        badge: 'NEW',
        accent: 'from-purple-500/10 to-indigo-500/10 border-purple-200 dark:border-purple-800'
      },
      {
        tab: 'self-healing',
        title: 'Autonomous Self-Healing Engine',
        description: 'AI synthesizes idempotent SQL patches to cleanse corrupted rows with 1-click rollback.',
        icon: '🩹',
        badge: 'NEW',
        accent: 'from-rose-500/10 to-pink-500/10 border-rose-200 dark:border-rose-800'
      },
      {
        tab: 'data-diff',
        title: 'Tabular Data Diff Explorer',
        description: 'Visual cell-by-cell comparison between source and target tables with mutation tracking.',
        icon: '🔀',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'cicd-gate',
        title: 'CI/CD Quality Gate & Bot',
        description: 'Automate pre-merge data quality verification and detect contract violations in dbt PRs.',
        icon: '🤖',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'history',
        title: 'Validation Run Logs',
        description: 'Detailed execution logs, assertion metrics, and historical audit passes.',
        icon: '📜',
        accent: 'from-slate-500/10 to-slate-500/10 border-slate-200 dark:border-slate-800'
      },
      {
        tab: 'gitops',
        title: 'GitOps Pipeline Versioning',
        description: 'Track and sync pipeline validation configurations via Git repositories.',
        icon: '🐙',
        accent: 'from-slate-500/10 to-zinc-500/10 border-slate-200 dark:border-slate-800'
      }
    ]
  },
  monitor: {
    key: 'monitor',
    title: 'Observability, SLAs & Anomaly RCA Hub',
    description: 'Monitor data downtime, isolate dimensional root causes, and track FinOps warehouse spend.',
    icon: '📊',
    cards: [
      {
        tab: 'anomaly-rca',
        title: 'Multi-Dimensional Anomaly RCA',
        description: 'Isolate contributing dimension combinations (App version, OS, Region) and event correlations.',
        icon: '🔍',
        badge: 'NEW',
        accent: 'from-rose-500/10 to-red-500/10 border-rose-200 dark:border-rose-800'
      },
      {
        tab: 'data-sla',
        title: 'Data SLA & Freshness Scorecard',
        description: 'Monitor Data Downtime, Mean Time to Resolution (MTTR), and SLA contract breaches.',
        icon: '⏱️',
        badge: 'NEW',
        accent: 'from-amber-500/10 to-orange-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'metrics',
        title: 'Observability Intelligence',
        description: 'Global Data Quality Score, SRE reliability metrics, and predictive anomaly forecasts.',
        icon: '📈',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'finops',
        title: 'FinOps Cost Optimizer',
        description: 'Compute credits, TB scanned, query cost anomalies, and AI cost reduction insights.',
        icon: '💰',
        accent: 'from-emerald-500/10 to-green-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'incidents',
        title: 'Incident Triage Board',
        description: 'Kanban incident triage workflow with ticket assignments and SLA breach tracking.',
        icon: '🚨',
        accent: 'from-red-500/10 to-rose-500/10 border-red-200 dark:border-red-800'
      },
      {
        tab: 'trends',
        title: 'Trend Validation',
        description: 'Track row count drifts and time-series anomaly thresholds over time.',
        icon: '📉',
        accent: 'from-purple-500/10 to-violet-500/10 border-purple-200 dark:border-purple-800'
      },
      {
        tab: 'health',
        title: 'System Health & Probes',
        description: 'Container CPU, memory, database connection pool, and daemon status.',
        icon: '🩺',
        accent: 'from-teal-500/10 to-cyan-500/10 border-teal-200 dark:border-teal-800'
      }
    ]
  },
  explorer: {
    key: 'explorer',
    title: 'Data Explorer, Mesh & Lineage Hub',
    description: 'Explore corporate data assets, automated Data Mesh products, column lineage, and PII privacy.',
    icon: '🧭',
    cards: [
      {
        tab: 'data-mesh',
        title: 'Automated Data Mesh Studio',
        description: 'Federated domain ownership, self-serve data product publishing, and consumer contracts.',
        icon: '🕸️',
        badge: 'NEW',
        accent: 'from-indigo-500/10 to-purple-500/10 border-indigo-200 dark:border-indigo-800'
      },
      {
        tab: 'catalog',
        title: 'Global Data Catalog',
        description: 'Search corporate glossary, mapped table schemas, and quality grades.',
        icon: '📚',
        accent: 'from-amber-500/10 to-yellow-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'pii-governance',
        title: 'AI PII & Sensitive Data Governance',
        description: 'Automated discovery of GDPR/HIPAA sensitive fields and compliance reports.',
        icon: '🔒',
        accent: 'from-rose-500/10 to-red-500/10 border-rose-200 dark:border-rose-800'
      },
      {
        tab: 'column-lineage',
        title: 'Column Lineage & Blast Radius',
        description: 'Trace column-to-column provenance and calculate downstream blast radius.',
        icon: '🧬',
        accent: 'from-cyan-500/10 to-blue-500/10 border-cyan-200 dark:border-cyan-800'
      },
      {
        tab: 'lineage',
        title: 'Table Provenance Lineage',
        description: 'Interactive visual graph tracing end-to-end table dependency graphs.',
        icon: '🌳',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      }
    ]
  },
  platform: {
    key: 'platform',
    title: 'Modern Data Platform Hub',
    description: 'Lakehouse tables, streaming DLQ triage, CDC replication, schema registries, and orchestration.',
    icon: '🏗️',
    cards: [
      {
        tab: 'lakehouse',
        title: 'Lakehouse Inspector',
        description: 'Monitor Apache Iceberg and Delta Lake tables, snapshot commits, and compaction.',
        icon: '🧊',
        accent: 'from-cyan-500/10 to-blue-500/10 border-cyan-200 dark:border-cyan-800'
      },
      {
        tab: 'streaming',
        title: 'Streaming & DLQ Manager',
        description: 'Kafka/Redpanda topic lag monitoring and 1-click poison-pill DLQ triage.',
        icon: '🌊',
        accent: 'from-amber-500/10 to-orange-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'cdc',
        title: 'CDC Connectors',
        description: 'Real-time database change data capture via Debezium & Kafka Connect.',
        icon: '🔄',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'schema-registry',
        title: 'Schema Registry',
        description: 'Register and enforce Avro, JSON Schema, and Protobuf schema compatibility.',
        icon: '📑',
        accent: 'from-purple-500/10 to-violet-500/10 border-purple-200 dark:border-purple-800'
      },
      {
        tab: 'data-contracts',
        title: 'Data Contracts Engine',
        description: 'Versioned schema agreements with SLA enforcement and breaking change gates.',
        icon: '📜',
        accent: 'from-indigo-500/10 to-blue-500/10 border-indigo-200 dark:border-indigo-800'
      },
      {
        tab: 'reverse-etl',
        title: 'Reverse ETL',
        description: 'Sync warehouse models directly into operational CRMs and webhooks.',
        icon: '↩️',
        accent: 'from-rose-500/10 to-pink-500/10 border-rose-200 dark:border-rose-800'
      },
      {
        tab: 'orchestration',
        title: 'Workflow Orchestration',
        description: 'Declarative DAG pipelines chaining ingestion, quality, and reverse ETL.',
        icon: '🎻',
        accent: 'from-teal-500/10 to-emerald-500/10 border-teal-200 dark:border-teal-800'
      }
    ]
  },
  ai: {
    key: 'ai',
    title: 'AI Engineering & Platform Studio',
    description: 'Build, benchmark, and govern custom AI models, agent personas, RAG pipelines, and synthetic data.',
    icon: '🧠',
    cards: [
      {
        tab: 'agents',
        title: 'Custom AI Agent Builder',
        description: 'Define specialized AI persona agents with custom system prompts, LLM backends, and toolchains.',
        icon: '🧠',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'model-eval',
        title: 'AI Model Validation & Benchmarks',
        description: 'Benchmark and compare LLM accuracy, latency, and token cost against golden validation cases.',
        icon: '⚗️',
        badge: 'NEW',
        accent: 'from-fuchsia-500/10 to-indigo-500/10 border-fuchsia-200 dark:border-fuchsia-800'
      },
      {
        tab: 'vector-rag',
        title: 'Vector DB & RAG Inspector',
        description: 'Audit vector embedding drift, chunk relevance (MRR/NDCG), and hallucination guards.',
        icon: '🔮',
        badge: 'NEW',
        accent: 'from-purple-500/10 to-violet-500/10 border-purple-200 dark:border-purple-800'
      },
      {
        tab: 'synthetic-data',
        title: 'AI Synthetic Data & Chaos Studio',
        description: 'Generate referentially integral mock datasets and inject controlled anomalies to stress-test pipelines.',
        icon: '🧪',
        accent: 'from-rose-500/10 to-pink-500/10 border-rose-200 dark:border-rose-800'
      },
      {
        tab: 'testing',
        title: 'AI Data Testing & Profiler',
        description: 'Profile tables, auto-generate assertion rules, detect schema drift, and triage mismatches with AI.',
        icon: '🎯',
        accent: 'from-blue-500/10 to-cyan-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'playground',
        title: 'AI Prompt Lab & Testbed',
        description: 'Author, test, and debug prompt templates with database context to generate validation scripts.',
        icon: '⚡',
        accent: 'from-indigo-500/10 to-purple-500/10 border-indigo-200 dark:border-indigo-800'
      },
      {
        tab: 'marketplace',
        title: 'Validation Marketplace',
        description: 'Apply industry-curated rule packs (Fintech, Healthcare, E-Commerce) in 1 click.',
        icon: '🏪',
        accent: 'from-amber-500/10 to-orange-500/10 border-amber-200 dark:border-amber-800'
      }
    ]
  },
  settings: {
    key: 'settings',
    title: 'Enterprise Settings, ABAC & Administration',
    description: 'Attribute-based access control, role masking, users, API keys, notifications, and licensing.',
    icon: '⚙️',
    cards: [
      {
        tab: 'access-control',
        title: 'Enterprise ABAC & Dynamic Masking',
        description: 'Row-Level Security (RLS) & Column-Level Security (CLS) with live sandbox simulation.',
        icon: '🛡️',
        badge: 'NEW',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      },
      {
        tab: 'management',
        title: 'User & Team Management',
        description: 'Manage tenant users, invite teammates, and configure RBAC roles.',
        icon: '👥',
        accent: 'from-slate-500/10 to-slate-500/10 border-slate-200 dark:border-slate-800'
      },
      {
        tab: 'alerts',
        title: 'Alerts & Webhooks',
        description: 'Slack, Email, PagerDuty, and custom webhook dispatch channels.',
        icon: '🔔',
        accent: 'from-amber-500/10 to-yellow-500/10 border-amber-200 dark:border-amber-800'
      },
      {
        tab: 'reports',
        title: 'Scheduled Reports',
        description: 'Automate recurring PDF and HTML quality summary report deliveries.',
        icon: '📊',
        accent: 'from-emerald-500/10 to-teal-500/10 border-emerald-200 dark:border-emerald-800'
      },
      {
        tab: 'llm-config',
        title: 'AI Providers & LLM Keys',
        description: 'Configure OpenAI, Anthropic, Gemini, or local Ollama endpoints.',
        icon: '🔑',
        accent: 'from-purple-500/10 to-violet-500/10 border-purple-200 dark:border-purple-800'
      },
      {
        tab: 'ticket-integrations',
        title: 'Ticketing Integrations',
        description: 'Two-way sync with Jira, Azure DevOps, and ServiceNow incident boards.',
        icon: '🎫',
        accent: 'from-cyan-500/10 to-blue-500/10 border-cyan-200 dark:border-cyan-800'
      },
      {
        tab: 'developer',
        title: 'Developer Portal & API Keys',
        description: 'REST and GraphQL tokens, SDK snippets, and OpenAPI documentation.',
        icon: '💻',
        accent: 'from-slate-500/10 to-zinc-500/10 border-slate-200 dark:border-slate-800'
      },
      {
        tab: 'license',
        title: 'License Management',
        description: 'Activate enterprise license keys and view hardware entitlements.',
        icon: '📜',
        accent: 'from-yellow-500/10 to-amber-500/10 border-yellow-200 dark:border-yellow-800'
      },
      {
        tab: 'billing',
        title: 'SaaS Subscription & Billing',
        description: 'Manage SaaS tiers, usage credit quotas, and invoices.',
        icon: '💳',
        accent: 'from-green-500/10 to-emerald-500/10 border-green-200 dark:border-green-800'
      },
      {
        tab: 'docs',
        title: 'Enterprise Documentation',
        description: 'API specs, tutorial guides, architectural blueprints, and help.',
        icon: '📖',
        accent: 'from-blue-500/10 to-indigo-500/10 border-blue-200 dark:border-blue-800'
      }
    ]
  }
};

interface HubLandingViewProps {
  hubKey: string;
  onNavigateTab: (tab: string) => void;
  onOpenTour: () => void;
}

export const HubLandingView: React.FC<HubLandingViewProps> = ({
  hubKey,
  onNavigateTab,
  onOpenTour
}) => {
  const hub = HUB_DEFINITIONS[hubKey] || HUB_DEFINITIONS.pipelines;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Hub Hero Banner */}
      <div className="rounded-2xl p-6 bg-gradient-to-r from-slate-900 to-slate-800 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2.5">
              <span className="text-3xl">{hub.icon}</span>
              <h2 className="text-2xl font-bold tracking-tight">{hub.title}</h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              {hub.description}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onOpenTour}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/20 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2"
            >
              <span>🧭</span>
              <span>Guided Workflow Tour</span>
            </button>
          </div>
        </div>

        {/* Subtle decorative background circle */}
        <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
      </div>

      {/* Feature Navigation Cards Grid */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          Available Capabilities ({hub.cards.length})
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 lg:gap-6">
          {hub.cards.map(card => (
            <div
              key={card.tab}
              onClick={() => onNavigateTab(card.tab)}
              className={`p-5 sm:p-6 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-gradient-to-br transition-all duration-200 cursor-pointer group hover:shadow-md hover:-translate-y-0.5 bg-white dark:bg-slate-900 ${card.accent}`}
            >
              <div className="flex items-start justify-between">
                <span className="text-2xl p-2.5 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200/80 dark:border-slate-700 group-hover:scale-105 transition-transform">
                  {card.icon}
                </span>
                {card.badge && (
                  <span className="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-blue-600 text-white shadow-sm uppercase tracking-wider">
                    {card.badge}
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-1.5">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
                  <span>{card.title}</span>
                  <span className="text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">&rarr;</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {card.description}
                </p>
              </div>

              <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-mono text-xs">#tab={card.tab}</span>
                <span className="font-bold text-blue-600 dark:text-blue-400 group-hover:underline">Launch tool &rarr;</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
export default HubLandingView;
