import React, { useState } from 'react';
import {
  Shield, CheckCircle2, TrendingUp, DollarSign, Clock, Users, Database,
  Sparkles, ArrowRight, ExternalLink, Layers, Activity, ChevronRight, Play,
  Check, Zap, BarChart3, Sliders, Calculator, Building2, Server, Lock, Award,
  X, HelpCircle, FileText, Code2, Bot, Compass, RefreshCw
} from 'lucide-react';
import DequaLogo from './DequaLogo';

interface CommercialLandingPageProps {
  onEnterApp: () => void;
  onLaunchDemo: () => void;
  isLoggedIn?: boolean;
}

export const CommercialLandingPage: React.FC<CommercialLandingPageProps> = ({
  onEnterApp,
  onLaunchDemo,
  isLoggedIn = false
}) => {
  // Navigation & Modal states
  const [activePlatformTab, setActivePlatformTab] = useState<'quality' | 'observability' | 'intelligence' | 'platform' | 'ai' | 'trust'>('trust');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoSubmitted, setDemoSubmitted] = useState(false);
  const [leadForm, setLeadForm] = useState({
    name: '',
    email: '',
    company: '',
    pipelines: '50-200',
    warehouse: 'Snowflake'
  });

  // ROI Calculator States
  const [pipelinesCount, setPipelinesCount] = useState<number>(120);
  const [incidentsPerMonth, setIncidentsPerMonth] = useState<number>(18);
  const [teamSize, setTeamSize] = useState<number>(8);
  const [hourlyRate, setHourlyRate] = useState<number>(95);
  const [downtimeCostPerHour, setDowntimeCostPerHour] = useState<number>(4500);

  // Dynamic ROI Calculations
  // Manual MTTR: 4.5 hours, Dequa MTTR: 0.25 hours (15 mins) -> 4.25 hours saved per incident
  const hoursSavedPerIncident = 4.25;
  const annualIncidents = incidentsPerMonth * 12;
  const annualEngineeringHoursSaved = Math.round(annualIncidents * hoursSavedPerIncident * 1.5);
  const annualEngineeringSavings = Math.round(annualEngineeringHoursSaved * hourlyRate);
  // Downtime prevented: each incident previously caused ~2.5 hours of downstream pipeline outage
  const annualDowntimeHoursPrevented = Math.round(annualIncidents * 2.2);
  const annualDowntimeSavings = Math.round(annualDowntimeHoursPrevented * downtimeCostPerHour);
  const totalAnnualSavings = annualEngineeringSavings + annualDowntimeSavings;
  const estimatedDequaCost = 23988; // Growth tier annual cost
  const netRoiMultiple = Math.max(1, Math.round((totalAnnualSavings / estimatedDequaCost) * 10) / 10);
  const mttrReductionPercent = 94.4;

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoSubmitted(true);
    setTimeout(() => {
      setDemoModalOpen(false);
      setDemoSubmitted(false);
    }, 2500);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 font-sans selection:bg-blue-600 selection:text-white">
      {/* ── Top Announcement Banner ── */}
      <div className="bg-gradient-to-r from-blue-900/60 via-indigo-900/60 to-purple-900/60 border-b border-indigo-500/20 py-2.5 px-4 text-center text-xs sm:text-sm text-indigo-200 flex items-center justify-center gap-2">
        <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 font-semibold text-[11px] uppercase tracking-wider">
          New Release
        </span>
        <span>
          <strong>Dequa v3.0 GA:</strong> Autonomous Data Trust Platform with Vectorized DuckDB & Full MCP Agent Parity.
        </span>
        <button
          onClick={onLaunchDemo}
          className="underline font-semibold hover:text-white transition-colors ml-1 hidden sm:inline"
        >
          Try Demo ⚡
        </button>
      </div>

      {/* ── Global Header Navigation ── */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-[#090d16]/85 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-3 cursor-pointer" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
              <DequaLogo size="md" />
              <div className="flex flex-col">
                <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-indigo-300 bg-clip-text text-transparent">
                  Dequa
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-widest text-indigo-400 -mt-1">
                  Data Trust Platform
                </span>
              </div>
            </div>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
              <a href="#platform" className="hover:text-blue-400 transition-colors">Platform</a>
              <a href="#solutions" className="hover:text-blue-400 transition-colors">Solutions</a>
              <a href="#calculator" className="hover:text-blue-400 transition-colors">ROI Calculator</a>
              <a href="#pricing" className="hover:text-blue-400 transition-colors">Pricing</a>
              <a href="#architecture" className="hover:text-blue-400 transition-colors">Architecture</a>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onEnterApp}
              className="px-3 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              Sign In
            </button>
            <button
              onClick={() => setDemoModalOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-sm font-medium text-slate-200 hover:text-white transition-all shadow-sm"
            >
              Book Walkthrough
            </button>
            <button
              onClick={onLaunchDemo}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-sm font-semibold text-white shadow-lg shadow-blue-500/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
              {isLoggedIn ? 'Launch Console' : 'Explore Live Demo'}
            </button>
          </div>
        </div>
      </header>

      {/* ── Hero Section ── */}
      <section className="relative pt-24 pb-20 overflow-hidden">
        {/* Glow ambient backdrops */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-blue-600/15 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute top-1/3 left-1/3 w-[500px] h-[250px] bg-indigo-600/15 blur-[140px] rounded-full pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 text-blue-300 text-xs sm:text-sm font-medium mb-8 backdrop-blur-sm">
            <Sparkles className="w-4 h-4 text-blue-400" />
            <span>Eliminate Data Breakages Before They Reach Downstream Dashboards</span>
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight max-w-5xl mx-auto leading-[1.12]">
            The Autonomous <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
              Data Trust Platform
            </span> <br />
            for Enterprise Engineering
          </h1>

          <p className="mt-6 text-lg sm:text-xl text-slate-300 max-w-3xl mx-auto font-normal leading-relaxed">
            Continuous automated reconciliation, cryptographic data contracts, zero-egress DuckDB diffing, and AI root-cause healing across Snowflake, Databricks, PostgreSQL, and Kafka.
          </p>

          {/* Primary Action Row */}
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto sm:max-w-none">
            <button
              onClick={onLaunchDemo}
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-base shadow-xl shadow-blue-500/30 flex items-center justify-center gap-2 transition-all transform hover:-translate-y-0.5"
            >
              <Zap className="w-5 h-5 text-amber-300 fill-amber-300" />
              Launch Enterprise Demo
              <ArrowRight className="w-5 h-5" />
            </button>
            <a
              href="#calculator"
              className="w-full sm:w-auto px-8 py-4 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-slate-200 hover:text-white font-semibold text-base transition-all flex items-center justify-center gap-2"
            >
              <Calculator className="w-5 h-5 text-indigo-400" />
              Calculate ROI
            </a>
            <button
              onClick={() => setDemoModalOpen(true)}
              className="w-full sm:w-auto px-6 py-4 rounded-xl border border-transparent hover:border-slate-700 text-slate-400 hover:text-slate-200 font-medium text-base transition-all"
            >
              Talk to an Architect →
            </button>
          </div>

          {/* High-Impact Proof Metric Bar */}
          <div className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-5xl mx-auto border-y border-slate-800/80 py-8 bg-slate-900/30 backdrop-blur-sm rounded-2xl px-6">
            <div className="flex flex-col items-center">
              <span className="text-3xl sm:text-4xl font-extrabold text-blue-400">50M+</span>
              <span className="text-xs sm:text-sm text-slate-400 mt-1">Rows/sec Diff Speed</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-3xl sm:text-4xl font-extrabold text-indigo-400">95%</span>
              <span className="text-xs sm:text-sm text-slate-400 mt-1">MTTR Reduction via AI RCA</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-3xl sm:text-4xl font-extrabold text-purple-400">99.85%</span>
              <span className="text-xs sm:text-sm text-slate-400 mt-1">Average Enterprise DQS</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-3xl sm:text-4xl font-extrabold text-emerald-400">0%</span>
              <span className="text-xs sm:text-sm text-slate-400 mt-1">Data Egress (In-VPC)</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Problem vs Solution Section ── */}
      <section id="solutions" className="py-20 bg-slate-900/40 border-t border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs uppercase tracking-widest text-blue-400 font-bold">The Strategic Shift</h2>
            <p className="mt-2 text-3xl sm:text-4xl font-bold text-white tracking-tight">
              From Fragmented Testing Tools to a Unified Data Trust Platform
            </p>
            <p className="mt-4 text-slate-400 text-base">
              Enterprises juggle 8 disconnected point tools for testing, lineage, catalog, and alerting. Dequa brings them into one unified control plane.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {/* The Old Way */}
            <div className="rounded-2xl border border-red-500/20 bg-red-950/10 p-8 relative overflow-hidden">
              <div className="flex items-center gap-3 text-red-400 mb-6 font-semibold text-lg">
                <X className="w-6 h-6 p-1 rounded-full bg-red-500/20 text-red-400" />
                The Fragmented Status Quo
              </div>
              <ul className="space-y-4 text-sm text-slate-300">
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span><strong>Silent Failures:</strong> Data engineers discover corrupted tables only when the VP of Finance reports wrong numbers on Monday morning.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span><strong>Alert Fatigue & Slow MTTR:</strong> 4.5+ hours spent debugging which upstream transformation broke a column schema.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span><strong>Tool Sprawl:</strong> Separate billing, logins, and maintenance for Great Expectations, Monte Carlo, Collibra, and Airflow checks.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-red-400 font-bold shrink-0">✕</span>
                  <span><strong>High Egress Bills:</strong> Cloud monitoring SaaS tools pull terabytes of raw customer data into third-party clouds.</span>
                </li>
              </ul>
            </div>

            {/* The Dequa Way */}
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/10 p-8 relative overflow-hidden shadow-xl shadow-emerald-950/20">
              <div className="flex items-center gap-3 text-emerald-400 mb-6 font-semibold text-lg">
                <Check className="w-6 h-6 p-1 rounded-full bg-emerald-500/20 text-emerald-400" />
                The Dequa Operating Model
              </div>
              <ul className="space-y-4 text-sm text-slate-200">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span><strong>Instant 15-Minute MTTR:</strong> AI root-cause analysis pinpointing exact mismatch rows with self-healing SQL remediation.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span><strong>Cryptographic Data Contracts:</strong> Prevent unannounced breaking schema changes at the CI/CD and CDC ingestion gates.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span><strong>Zero-Egress Vectorized Engine:</strong> Vectorized DuckDB diff engine executes in-VPC at 50M rows/sec with zero cloud data transit fees.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span><strong>Complete Interface Parity:</strong> Control plane accessible identically via UI, Python SDK (`dequa_sdk`), and AI Agents (`dequa-mcp`).</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── Interactive Platform Showcase (6 Core Hubs) ── */}
      <section id="platform" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2 className="text-xs uppercase tracking-widest text-indigo-400 font-bold">Unified Operating Hubs</h2>
          <p className="mt-2 text-3xl sm:text-4xl font-bold text-white tracking-tight">
            One Architecture. Six Coherent Workspaces.
          </p>
          <p className="mt-4 text-slate-400 text-base">
            Every persona in your data organization works seamlessly inside the same unified data trust platform.
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center justify-center flex-wrap gap-2 mb-10">
          {[
            { id: 'trust', label: 'Executive Trust', icon: Shield },
            { id: 'quality', label: 'Quality Studio', icon: CheckCircle2 },
            { id: 'observability', label: 'Observability', icon: Activity },
            { id: 'intelligence', label: 'Data Intelligence', icon: Compass },
            { id: 'platform', label: 'Data Platform', icon: Database },
            { id: 'ai', label: 'AI Workspace', icon: Bot },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activePlatformTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActivePlatformTab(tab.id as any)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25 border border-blue-400/40'
                    : 'bg-slate-900/80 text-slate-400 hover:text-slate-200 border border-slate-800 hover:border-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Detail Showcase */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 lg:p-12 backdrop-blur-md shadow-2xl">
          {activePlatformTab === 'trust' && (
            <div className="grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <span className="text-xs uppercase tracking-wider text-purple-400 font-bold">Executive Visibility</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">Executive Data Trust Center</h3>
                <p className="text-slate-300 mt-4 leading-relaxed">
                  Provide Chief Data Officers, CTOs, and board members with real-time Data Quality Scores (DQS), SLA compliance metrics, and the Domain League ranking across all business units.
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Real-time Data Quality Score (DQS) calculation across 100% of tables</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Cross-departmental Domain League leaderboard ranking</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Executive monthly board audit PDF export in 1 click</span>
                  </div>
                </div>
                <button onClick={onLaunchDemo} className="mt-8 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2">
                  View Live Trust Center <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-slate-950 p-6 shadow-xl">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <span className="text-sm font-semibold text-slate-300">Enterprise Data Quality Score (DQS)</span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">98.6% PLATINUM</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6">
                  <div className="p-4 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-xs text-slate-400">Total Validations</span>
                    <p className="text-2xl font-bold text-white mt-1">24,580</p>
                    <span className="text-xs text-emerald-400">+12% vs last month</span>
                  </div>
                  <div className="p-4 rounded-lg bg-slate-900 border border-slate-800">
                    <span className="text-xs text-slate-400">SLA Compliance</span>
                    <p className="text-2xl font-bold text-white mt-1">99.7%</p>
                    <span className="text-xs text-indigo-400">Target: 99.5%</span>
                  </div>
                </div>
                <div className="mt-6">
                  <span className="text-xs font-semibold text-slate-400 uppercase">Domain Trust League</span>
                  <div className="mt-3 space-y-2">
                    <div className="flex justify-between items-center text-xs p-2 rounded bg-slate-900/60">
                      <span className="font-medium text-slate-200">1. Core Banking & Payments</span>
                      <span className="font-bold text-emerald-400">99.4% DQS</span>
                    </div>
                    <div className="flex justify-between items-center text-xs p-2 rounded bg-slate-900/60">
                      <span className="font-medium text-slate-200">2. Risk & Fraud Engine</span>
                      <span className="font-bold text-emerald-400">98.8% DQS</span>
                    </div>
                    <div className="flex justify-between items-center text-xs p-2 rounded bg-slate-900/60">
                      <span className="font-medium text-slate-200">3. Marketing & CRM Data</span>
                      <span className="font-bold text-amber-400">95.1% DQS</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePlatformTab === 'quality' && (
            <div className="grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <span className="text-xs uppercase tracking-wider text-blue-400 font-bold">Core Engineering</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">Quality Studio & Vectorized Diff</h3>
                <p className="text-slate-300 mt-4 leading-relaxed">
                  Validate 200+ column schemas in parallel with DuckDB. Reconcile source databases (Postgres, Oracle, MySQL) against modern warehouses (Snowflake, Databricks, BigQuery) with sub-second diffing.
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Sub-second row-by-row discrepancy extraction</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Declarative YAML contract and validation rules</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Automated schema drift detection and type compatibility checking</span>
                  </div>
                </div>
                <button onClick={onLaunchDemo} className="mt-8 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2">
                  Test Quality Studio <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-slate-950 p-6 shadow-xl font-mono text-xs text-slate-300">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-slate-400">
                  <span>pipeline_reconciliation.sql</span>
                  <span className="text-emerald-400">DIFF_MATCH: 99.85%</span>
                </div>
                <pre className="mt-4 text-blue-300 overflow-x-auto">
{`-- Vectorized DuckDB Reconciliation
SELECT 
  COALESCE(s.customer_id, t.customer_id) as cust_id,
  s.balance_usd AS source_amt,
  t.balance_usd AS target_amt,
  (s.balance_usd - t.balance_usd) AS delta
FROM postgres_prod.customers s
FULL OUTER JOIN snowflake_dw.dim_customers t
  ON s.customer_id = t.customer_id
WHERE s.balance_usd != t.balance_usd
  OR s.customer_id IS NULL;`}
                </pre>
                <div className="mt-4 p-3 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                  ✓ 1,250,000 records reconciled in 0.42 seconds. 0 discrepancies.
                </div>
              </div>
            </div>
          )}

          {activePlatformTab === 'observability' && (
            <div className="grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <span className="text-xs uppercase tracking-wider text-indigo-400 font-bold">Active Monitoring</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">Observability & Anomaly Suite</h3>
                <p className="text-slate-300 mt-4 leading-relaxed">
                  Real-time pipeline monitoring with machine learning anomaly detection. Group related failures into coherent incident clusters to prevent duplicate alerts.
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Jira, ServiceNow, PagerDuty, and Slack integration</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Native Prometheus & Grafana OpenTelemetry export</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Intelligent noise suppression and anomaly clustering</span>
                  </div>
                </div>
                <button onClick={onLaunchDemo} className="mt-8 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2">
                  Explore Incidents Board <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-slate-950 p-6 shadow-xl">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <Activity className="w-4 h-4" /> INC-1049: NULL Ratio Drift
                  </span>
                  <span className="text-xs text-slate-400">Detected 4m ago</span>
                </div>
                <p className="text-xs text-slate-300 mt-3">
                  Pipeline: <code>orders_reconciliation_v2</code> — Field <code>billing_country</code> spiked to 14.2% nulls (threshold 0.5%).
                </p>
                <div className="mt-4 p-3 rounded-lg bg-blue-950/40 border border-blue-500/30">
                  <span className="text-xs font-bold text-blue-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> AI Root Cause Analysis
                  </span>
                  <p className="text-xs text-slate-300 mt-1">
                    Checkout service v3.8 update omits ISO code for Guest checkouts. Recommended SQL backfill patch generated.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activePlatformTab === 'intelligence' && (
            <div className="grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <span className="text-xs uppercase tracking-wider text-cyan-400 font-bold">Deep Visibility</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">Unified Lineage & Data Intelligence</h3>
                <p className="text-slate-300 mt-4 leading-relaxed">
                  Trace data from raw source ingestion to BI dashboards. Simulate blast radius before running breaking migrations, and auto-discover PII/HIPAA columns with AI.
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Column-level bidirectional lineage graphs</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Automated Blast Radius impact scoring before migrations</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Continuous automated PII / GDPR classification</span>
                  </div>
                </div>
                <button onClick={onLaunchDemo} className="mt-8 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2">
                  Inspect Lineage Graph <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-slate-950 p-6 shadow-xl">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-xs">
                  <span className="font-semibold text-slate-300">Column Blast Radius Simulator</span>
                  <span className="text-red-400 font-bold">CRITICAL IMPACT</span>
                </div>
                <div className="mt-4 space-y-3 text-xs">
                  <div className="p-2.5 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Target Alteration:</span> <code>ALTER TABLE customers DROP user_ssn</code>
                  </div>
                  <div className="p-2.5 rounded bg-slate-900 border border-slate-800">
                    <span className="text-slate-400">Downstream Impact:</span> <strong>4 Pipelines, 3 Data Marts, 2 Tableau Reports</strong>
                  </div>
                  <div className="p-2.5 rounded bg-red-950/40 border border-red-500/30 text-red-300">
                    ⚠️ Breaking change policy: Requires Approver signoff before schema deployment.
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePlatformTab === 'platform' && (
            <div className="grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <span className="text-xs uppercase tracking-wider text-emerald-400 font-bold">Data Execution</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">Data Platform & CDC Streaming</h3>
                <p className="text-slate-300 mt-4 leading-relaxed">
                  Real-time streaming validation, dead-letter queue (DLQ) triage, and zero-copy Change Data Capture (CDC) streaming between operational OLTP databases and data warehouses.
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Real-time Debezium & Kafka CDC integration</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Pushdown SQL query studio with Monaco editor</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Automated Dead-Letter Queue (DLQ) replay router</span>
                  </div>
                </div>
                <button onClick={onLaunchDemo} className="mt-8 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2">
                  Explore CDC Manager <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-slate-950 p-6 shadow-xl text-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="font-semibold text-slate-300">Active CDC Connectors</span>
                  <span className="text-emerald-400 flex items-center gap-1 font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> 1 Connector Running
                  </span>
                </div>
                <div className="p-3 rounded bg-slate-900 border border-slate-800 flex justify-between items-center">
                  <div>
                    <span className="font-semibold text-white">PostgreSQL E-Commerce CDC</span>
                    <p className="text-[11px] text-slate-400 mt-0.5">Capturing: orders, order_items, payments</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[11px]">RUNNING</span>
                </div>
                <div className="p-3 rounded bg-slate-900 border border-slate-800 flex justify-between items-center">
                  <div>
                    <span className="font-semibold text-white">Events Processed</span>
                    <p className="text-[11px] text-slate-400 mt-0.5">Throughput: 14,200 events/sec</p>
                  </div>
                  <span className="font-mono font-bold text-blue-400">12,450,890</span>
                </div>
              </div>
            </div>
          )}

          {activePlatformTab === 'ai' && (
            <div className="grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <span className="text-xs uppercase tracking-wider text-purple-400 font-bold">Autonomous Agents</span>
                <h3 className="text-2xl sm:text-3xl font-bold text-white mt-1">AI Workspace & Self-Healing Engine</h3>
                <p className="text-slate-300 mt-4 leading-relaxed">
                  Integrate Anthropic Claude, Google Gemini, OpenAI, or self-hosted Ollama models directly into pipeline operations. Autonomous agents generate missing SQL rules and patch bad records safely.
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Autonomous Self-Healing with human-in-the-loop approval</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Full MCP v2 Server (`dequa-mcp`) with 35 tools</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>AI Model Evaluation and drift grading benchmark</span>
                  </div>
                </div>
                <button onClick={onLaunchDemo} className="mt-8 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center gap-2">
                  Open AI Workspace <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border border-slate-700/80 bg-slate-950 p-6 shadow-xl text-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="font-semibold text-purple-300 flex items-center gap-1.5">
                    <Bot className="w-4 h-4" /> Autonomous Healing Proposal
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[11px]">AWAITING APPROVAL</span>
                </div>
                <p className="text-slate-300 mt-3 text-xs leading-relaxed">
                  Proposed patch for <code>orders_tax_calculation</code> anomaly:
                </p>
                <pre className="mt-3 p-3 rounded bg-slate-900 border border-slate-800 text-indigo-300 font-mono text-[11px] overflow-x-auto">
{`-- AI Suggested Self-Healing Migration
UPDATE orders_stage
SET tax_amount = ROUND(subtotal * 0.0825, 2)
WHERE tax_amount IS NULL 
  AND state_code = 'CA'
  AND created_at >= NOW() - INTERVAL '2 hours';`}
                </pre>
                <div className="mt-4 flex gap-2">
                  <button className="flex-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs">
                    Approve Patch
                  </button>
                  <button className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs">
                    Reject
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Workstream 2: Interactive Enterprise ROI Calculator ── */}
      <section id="calculator" className="py-24 bg-gradient-to-b from-[#090d16] via-slate-900/60 to-[#090d16] border-y border-slate-800/80 relative">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-3">
              <Calculator className="w-3.5 h-3.5" /> Quantified Value Model
            </div>
            <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Interactive Enterprise ROI Calculator
            </h2>
            <p className="mt-4 text-slate-400 text-base sm:text-lg">
              Adjust your organization's pipeline metrics below to see your projected annual engineering savings and downtime prevention.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Input Sliders (7 cols) */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/80 p-8 backdrop-blur-sm shadow-xl space-y-6">
              <h3 className="text-lg font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-4">
                <Sliders className="w-5 h-5 text-blue-400" />
                Your Pipeline Environment Parameters
              </h3>

              {/* Slider 1: Active Pipelines */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium text-slate-300">Active Data Pipelines</label>
                  <span className="text-base font-bold text-blue-400 bg-blue-500/10 px-3 py-1 rounded-lg border border-blue-500/20">
                    {pipelinesCount} pipelines
                  </span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="1000"
                  step="10"
                  value={pipelinesCount}
                  onChange={(e) => setPipelinesCount(Number(e.target.value))}
                  className="w-full accent-blue-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>10</span>
                  <span>500</span>
                  <span>1,000+</span>
                </div>
              </div>

              {/* Slider 2: Monthly Incidents */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium text-slate-300">Monthly Pipeline Incidents / Drift Events</label>
                  <span className="text-base font-bold text-amber-400 bg-amber-500/10 px-3 py-1 rounded-lg border border-amber-500/20">
                    {incidentsPerMonth} / month
                  </span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="100"
                  step="1"
                  value={incidentsPerMonth}
                  onChange={(e) => setIncidentsPerMonth(Number(e.target.value))}
                  className="w-full accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>2</span>
                  <span>50</span>
                  <span>100</span>
                </div>
              </div>

              {/* Slider 3: Team Size */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium text-slate-300">Data Engineers & Analysts on On-Call Duty</label>
                  <span className="text-base font-bold text-indigo-400 bg-indigo-500/10 px-3 py-1 rounded-lg border border-indigo-500/20">
                    {teamSize} engineers
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="50"
                  step="1"
                  value={teamSize}
                  onChange={(e) => setTeamSize(Number(e.target.value))}
                  className="w-full accent-indigo-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>1</span>
                  <span>25</span>
                  <span>50</span>
                </div>
              </div>

              {/* Slider 4: Hourly Rate */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium text-slate-300">Blended Engineering Hourly Cost ($/hr)</label>
                  <span className="text-base font-bold text-slate-200 bg-slate-800 px-3 py-1 rounded-lg border border-slate-700">
                    ${hourlyRate}/hr
                  </span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="250"
                  step="5"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(Number(e.target.value))}
                  className="w-full accent-slate-400 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>$50/hr</span>
                  <span>$150/hr</span>
                  <span>$250/hr</span>
                </div>
              </div>

              {/* Slider 5: Downtime Cost Per Hour */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium text-slate-300">Estimated Business Downtime Cost Per Outage Hour</label>
                  <span className="text-base font-bold text-red-400 bg-red-500/10 px-3 py-1 rounded-lg border border-red-500/20">
                    ${downtimeCostPerHour.toLocaleString()}/hr
                  </span>
                </div>
                <input
                  type="range"
                  min="500"
                  max="25000"
                  step="500"
                  value={downtimeCostPerHour}
                  onChange={(e) => setDowntimeCostPerHour(Number(e.target.value))}
                  className="w-full accent-red-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                  <span>$500/hr</span>
                  <span>$10,000/hr</span>
                  <span>$25,000/hr</span>
                </div>
              </div>
            </div>

            {/* Projected Output Card (5 cols) */}
            <div className="lg:col-span-5 rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-950/20 via-slate-900 to-slate-950 p-8 shadow-2xl space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Projected Financial Impact</span>
                <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 font-extrabold text-sm">
                  {netRoiMultiple}x Net ROI
                </span>
              </div>

              <div>
                <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Total Net Annual Savings</span>
                <p className="text-4xl sm:text-5xl font-extrabold text-emerald-400 tracking-tight mt-1">
                  ${totalAnnualSavings.toLocaleString()}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Gross financial value delivered per year compared to current operations.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-blue-400" />
                    <div>
                      <span className="text-xs font-semibold text-slate-200">Engineering Hours Saved</span>
                      <p className="text-[11px] text-slate-400">Triage & troubleshooting avoided</p>
                    </div>
                  </div>
                  <span className="font-bold text-sm text-blue-400">
                    {annualEngineeringHoursSaved.toLocaleString()} hrs/yr
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <DollarSign className="w-4 h-4 text-indigo-400" />
                    <div>
                      <span className="text-xs font-semibold text-slate-200">Engineer Labor Saved</span>
                      <p className="text-[11px] text-slate-400">Direct engineering salary recovery</p>
                    </div>
                  </div>
                  <span className="font-bold text-sm text-indigo-400">
                    ${annualEngineeringSavings.toLocaleString()}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <Shield className="w-4 h-4 text-purple-400" />
                    <div>
                      <span className="text-xs font-semibold text-slate-200">Downtime & SLA Risk Prevented</span>
                      <p className="text-[11px] text-slate-400">Outage penalties and revenue protected</p>
                    </div>
                  </div>
                  <span className="font-bold text-sm text-purple-400">
                    ${annualDowntimeSavings.toLocaleString()}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <div>
                      <span className="text-xs font-semibold text-slate-200">MTTR Reduction</span>
                      <p className="text-[11px] text-slate-400">From 4.5 hrs to 15 mins</p>
                    </div>
                  </div>
                  <span className="font-bold text-sm text-emerald-400">
                    -{mttrReductionPercent}% MTTR
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setDemoModalOpen(true)}
                  className="w-full py-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-base shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all"
                >
                  Request Detailed ROI Breakdown <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Enterprise Pricing Matrix ── */}
      <section id="pricing" className="py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-xs uppercase tracking-widest text-blue-400 font-bold">Transparent Predictable Pricing</h2>
          <p className="mt-2 text-3xl sm:text-4xl font-bold text-white tracking-tight">
            Transparent Pricing That Scales With Your Data
          </p>
          <p className="mt-4 text-slate-400 text-base">
            No surprise volume spikes or data egress penalties. Predictable pricing built for modern data teams.
          </p>

          {/* Monthly / Annual Toggle */}
          <div className="mt-8 inline-flex items-center gap-3 p-1 rounded-xl bg-slate-900 border border-slate-800">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                billingCycle === 'monthly' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Billed Monthly
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${
                billingCycle === 'annual' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Billed Annually
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                SAVE 20%
              </span>
            </button>
          </div>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-3 gap-8 items-stretch">
          {/* Tier 1: Developer */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 flex flex-col justify-between">
            <div>
              <span className="text-sm font-bold text-slate-400 uppercase tracking-wider">Team / Developer</span>
              <h3 className="text-2xl font-bold text-white mt-1">Growth Pipelines</h3>
              <p className="text-xs text-slate-400 mt-2">
                Ideal for growing teams needing automated quality checks on critical marts.
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-white">
                  ${billingCycle === 'annual' ? '399' : '499'}
                </span>
                <span className="text-slate-400 text-sm">/month</span>
              </div>
              <ul className="mt-8 space-y-3.5 text-xs text-slate-300">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Up to <strong>50 Active Pipelines</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Up to <strong>5M Rows Reconciled / Day</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Vectorized DuckDB Diff Engine</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Up to 5 Team Seats</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Slack & Email Notification Feeds</span>
                </li>
              </ul>
            </div>
            <button
              onClick={onLaunchDemo}
              className="mt-8 w-full py-3 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-white font-semibold text-sm transition-all"
            >
              Start 14-Day Free Trial
            </button>
          </div>

          {/* Tier 2: Enterprise Growth (POPULAR) */}
          <div className="rounded-2xl border-2 border-blue-500 bg-gradient-to-b from-blue-950/20 via-slate-900 to-slate-950 p-8 flex flex-col justify-between relative shadow-2xl shadow-blue-500/15">
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[11px] font-extrabold uppercase tracking-wider shadow-md">
              Most Popular
            </div>
            <div>
              <span className="text-sm font-bold text-blue-400 uppercase tracking-wider">Enterprise Scale</span>
              <h3 className="text-2xl font-bold text-white mt-1">Full Data Trust</h3>
              <p className="text-xs text-slate-400 mt-2">
                For enterprise data platforms demanding automated contracts, lineage, and full SDK/MCP access.
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-white">
                  ${billingCycle === 'annual' ? '1,599' : '1,999'}
                </span>
                <span className="text-slate-400 text-sm">/month</span>
              </div>
              <ul className="mt-8 space-y-3.5 text-xs text-slate-200">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Up to <strong>250 Active Pipelines</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Up to <strong>50M Rows / Day</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span><strong>Full Python SDK (`dequa_sdk`) & MCP Server</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>Cryptographic Data Contracts & Schema Registry</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>End-to-End Column Lineage & Blast Radius</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>CDC Connectors & Streaming DLQ Replay</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>SSO / SAML / Okta & RBAC / ABAC Security</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => setDemoModalOpen(true)}
              className="mt-8 w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all"
            >
              Book Architecture Walkthrough
            </button>
          </div>

          {/* Tier 3: Global / Custom */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 flex flex-col justify-between">
            <div>
              <span className="text-sm font-bold text-purple-400 uppercase tracking-wider">Mission-Critical</span>
              <h3 className="text-2xl font-bold text-white mt-1">Global VPC / On-Prem</h3>
              <p className="text-xs text-slate-400 mt-2">
                For Fortune 500, Healthcare, and Financial Services requiring zero-trust isolation.
              </p>
              <div className="mt-6 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-white">Custom</span>
                <span className="text-slate-400 text-sm">/enterprise</span>
              </div>
              <ul className="mt-8 space-y-3.5 text-xs text-slate-300">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0" />
                  <span><strong>Unlimited Pipelines & Row Throughput</strong></span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Customer VPC / Air-Gapped Kubernetes Helm Deploy</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>SOC2 Type II, ISO 27001, HIPAA BAA Signed</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>99.99% Availability Financial SLA Guarantee</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Dedicated Technical Account Manager (TAM)</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Custom In-VPC LLM Fine-Tuning</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => setDemoModalOpen(true)}
              className="mt-8 w-full py-3 rounded-xl border border-purple-500/40 bg-purple-950/20 hover:bg-purple-900/40 text-purple-200 font-semibold text-sm transition-all"
            >
              Contact Enterprise Sales
            </button>
          </div>
        </div>
      </section>

      {/* ── Security & Compliance Badges ── */}
      <section className="py-16 bg-slate-900/30 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-xs uppercase tracking-widest text-slate-400 font-bold">Enterprise Trust & Security Architecture</span>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-8 sm:gap-14 text-slate-400">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Shield className="w-5 h-5 text-blue-400" /> SOC2 Type II Certified
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Lock className="w-5 h-5 text-indigo-400" /> HIPAA & BAA Ready
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Award className="w-5 h-5 text-emerald-400" /> ISO 27001 Compliant
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Server className="w-5 h-5 text-purple-400" /> Zero Data Egress (In-VPC)
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <CheckCircle2 className="w-5 h-5 text-teal-400" /> AES-256 & TLS 1.3
            </div>
          </div>
        </div>
      </section>

      {/* ── Global Footer ── */}
      <footer className="border-t border-slate-800/80 bg-[#060910] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <DequaLogo size="sm" />
                <span className="font-bold text-white text-base">Dequa</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                The Autonomous Data Trust Platform empowering data engineering and analytics teams with continuous quality.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">Product Hubs</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><a href="#platform" className="hover:text-white">Quality Studio</a></li>
                <li><a href="#platform" className="hover:text-white">Observability Suite</a></li>
                <li><a href="#platform" className="hover:text-white">Data Intelligence</a></li>
                <li><a href="#platform" className="hover:text-white">Executive Trust Center</a></li>
                <li><a href="#platform" className="hover:text-white">Model Context Protocol (MCP)</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">Developer</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><code className="text-indigo-400">pip install dequa_sdk</code></li>
                <li><a href="#platform" className="hover:text-white">Python SDK Documentation</a></li>
                <li><a href="#platform" className="hover:text-white">MCP Server Protocol</a></li>
                <li><a href="#platform" className="hover:text-white">REST API Reference</a></li>
                <li><a href="#platform" className="hover:text-white">GitHub Integration</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider mb-4">Enterprise</h4>
              <ul className="space-y-2 text-xs text-slate-400">
                <li><button onClick={() => setDemoModalOpen(true)} className="hover:text-white">Book Architecture Walkthrough</button></li>
                <li><a href="#calculator" className="hover:text-white">ROI Calculator</a></li>
                <li><a href="#pricing" className="hover:text-white">Pricing Plans</a></li>
                <li><span className="text-slate-500">Security & Privacy Policy</span></li>
              </ul>
            </div>
          </div>
          <div className="mt-12 pt-8 border-t border-slate-900 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-4">
            <span>© 2026 Dequa Technologies Inc. All rights reserved.</span>
            <div className="flex gap-6">
              <span>Privacy</span>
              <span>Terms</span>
              <span>Security</span>
              <span>Status (99.99%)</span>
            </div>
          </div>
        </div>
      </footer>

      {/* ── Book Demo / Architecture Walkthrough Modal ── */}
      {demoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-lg p-6 sm:p-8 shadow-2xl relative">
            <button
              onClick={() => setDemoModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            {demoSubmitted ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-2xl font-bold text-white">Walkthrough Scheduled!</h3>
                <p className="text-slate-300 text-sm mt-2 max-w-sm mx-auto">
                  A Principal Solutions Architect will connect with you at <strong>{leadForm.email}</strong> to review your data stack and set up your trial.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 mb-2 text-blue-400 text-xs font-bold uppercase tracking-wider">
                  <Sparkles className="w-4 h-4" /> Enterprise Evaluation
                </div>
                <h3 className="text-2xl font-bold text-white tracking-tight">
                  Book an Architecture Walkthrough
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Connect with our platform architects for a tailored 30-minute demonstration of Dequa on your cloud data warehouse.
                </p>

                <form onSubmit={handleDemoSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Your Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Alex Mercer"
                      value={leadForm.name}
                      onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Work Email</label>
                    <input
                      type="email"
                      required
                      placeholder="alex@company.com"
                      value={leadForm.email}
                      onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Company</label>
                      <input
                        type="text"
                        required
                        placeholder="Acme Corp"
                        value={leadForm.company}
                        onChange={(e) => setLeadForm({ ...leadForm, company: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Primary Warehouse</label>
                      <select
                        value={leadForm.warehouse}
                        onChange={(e) => setLeadForm({ ...leadForm, warehouse: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                      >
                        <option>Snowflake</option>
                        <option>Databricks</option>
                        <option>Google BigQuery</option>
                        <option>PostgreSQL / Redshift</option>
                        <option>Apache Iceberg / Lakehouse</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Active Pipeline Volume</label>
                    <select
                      value={leadForm.pipelines}
                      onChange={(e) => setLeadForm({ ...leadForm, pipelines: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                    >
                      <option>10 - 50 Pipelines</option>
                      <option>50 - 200 Pipelines</option>
                      <option>200 - 1,000 Pipelines</option>
                      <option>1,000+ Enterprise Pipelines</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="w-full mt-2 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all"
                  >
                    Confirm & Schedule Walkthrough
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CommercialLandingPage;
