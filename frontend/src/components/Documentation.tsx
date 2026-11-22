import React, { useState, useRef, useEffect } from 'react';
import {
  BookOpen, Search, ChevronRight, ChevronDown, LayoutDashboard, MessageSquare,
  Database, Layers, Bell, Activity, GitBranch, FileCheck, Users, CalendarClock,
  Zap, Key, Shield, Terminal, HelpCircle, Keyboard, ExternalLink, Copy, Check,
  PlayCircle, Settings, AlertTriangle, CheckCircle, Info, ArrowRight, BookMarked,
  Code2, Cpu, RefreshCw, Hash, Star, LifeBuoy, ChevronLeft, Bot, Sparkles,
  Send, X, Loader2, FileText, Workflow, Network, Sliders} from 'lucide-react';
import { phase11Service, apiService } from '../services/api';
import { toast } from '../utils/toast';

/* ─── Support Ticketing & SLA Component ───────────────────────────────────── */
const SupportSection: React.FC = () => {
  const [subject, setSubject] = useState('');
  const [severity, setSeverity] = useState('low');
  const [description, setDescription] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [tickets, setTickets] = useState<any[]>([]);
  const [license, setLicense] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchTicketsAndLicense = async () => {
    try {
      const [ticketsData, licenseData] = await Promise.all([
        apiService.get('/support/tickets'),
        apiService.get('/license/status')
      ]);
      setTickets(ticketsData || []);
      setLicense(licenseData);
    } catch (e) {
      console.error('Failed to load support metadata', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTicketsAndLicense();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) return;

    setSubmitting(true);
    try {
      let diagnostics = null;
      if (includeDiagnostics) {
        diagnostics = {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          language: navigator.language,
          screenResolution: `${window.screen.width}x${window.screen.height}`,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          url: window.location.href,
        };
      }

      await apiService.post('/support/tickets', {
        subject,
        severity,
        description,
        diagnostics,
      });

      setSubject('');
      setDescription('');
      
      toast.success('Support ticket submitted! A support agent will review it shortly.');
      fetchTicketsAndLicense();
    } catch (err: any) {
      toast.error('Failed to submit support ticket: ' + (err.message || 'Server error'));
    } finally {
      setSubmitting(false);
    }
  };

  const tier = (license?.tier || 'trial') as 'trial' | 'team' | 'enterprise';
  const slaText = {
    trial: '48h best-effort response time (Email support only)',
    team: '8h business hours response time (Email, community forum)',
    enterprise: '1h critical / 4h high / 8h normal response time (Dedicated Slack & CSM support)'
  }[tier] || '48h best-effort response time';

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
          <LifeBuoy size={20} />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Help Desk & Ticketing</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Open tickets, inspect your SLA entitlements, or view operational runbooks.</p>
        </div>
      </div>

      <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3">
        <Shield className="text-blue-500 mt-0.5 shrink-0" size={16} />
        <div>
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
            Active Entitlement Tier: <span className="uppercase text-blue-600 dark:text-blue-400">{tier}</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-normal">
            Your support SLA is governed by your active license contract: <br />
            <strong>Entitled SLA:</strong> {slaText}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Support Form */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 rounded-xl p-5 space-y-4 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Open New Support Request</h3>
          
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Ticket Subject</label>
              <input 
                type="text" 
                required 
                placeholder="e.g. Failed to Introspect Database Schema" 
                value={subject} 
                onChange={e => setSubject(e.target.value)} 
                className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Severity Level</label>
              <select 
                value={severity} 
                onChange={e => setSeverity(e.target.value)}
                className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="low">Low (General guidance, query optimizing)</option>
                <option value="medium">Medium (Degraded performance, warnings)</option>
                <option value="high">High (Pipeline failing, system warning)</option>
                <option value="critical">Critical (System down, security issue)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide">Problem Description</label>
              <textarea 
                rows={4} 
                required 
                placeholder="Detail the steps to reproduce the issue..." 
                value={description} 
                onChange={e => setDescription(e.target.value)}
                className="w-full text-xs border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 bg-slate-50 dark:bg-slate-950/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <label className="flex items-center gap-2 select-none cursor-pointer text-slate-500 dark:text-slate-400">
              <input 
                type="checkbox" 
                checked={includeDiagnostics} 
                onChange={e => setIncludeDiagnostics(e.target.checked)} 
                className="rounded border-slate-300 dark:border-slate-700 text-blue-600 focus:ring-blue-500 shrink-0" 
              />
              <span>Attach system environment diagnostics payload</span>
            </label>

            <button 
              type="submit" 
              disabled={submitting} 
              className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2.5 font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <RefreshCw className="animate-spin animate-duration-1000" size={13} /> Submitting ticket...
                </>
              ) : (
                <>
                  <Send size={12} /> Submit Request
                </>
              )}
            </button>
          </form>
        </div>

        {/* Tickets History List */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 rounded-xl p-5 flex flex-col min-h-0 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-3 flex items-center justify-between">
            <span>Ticket History</span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-normal">({tickets.length} total)</span>
          </h3>

          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-slate-400">
              <RefreshCw className="animate-spin" size={15} />
              <span>Loading tickets...</span>
            </div>
          ) : tickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
              <LifeBuoy className="text-slate-300 dark:text-slate-700" size={32} />
              <p className="text-xs font-semibold text-slate-500">No support requests submitted yet.</p>
              <p className="text-[10px] text-slate-400 max-w-[240px]">Submitted tickets will be tracked here for SLA compliance check.</p>
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-[360px] pr-1">
              {tickets.map(t => {
                const badgeColor = ({
                  Open: 'bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-900/50',
                  'In Progress': 'bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-100 dark:border-amber-900/50',
                  Resolved: 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50'
                } as Record<string, string>)[t.status || 'Open'] || 'bg-slate-50 text-slate-700 border border-slate-200';

                return (
                  <div key={t.id} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/50 dark:bg-slate-950/20 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-bold text-slate-800 dark:text-slate-200 leading-snug">{t.subject}</span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 uppercase tracking-wide ${badgeColor}`}>{t.status}</span>
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 mt-1 leading-normal line-clamp-3">{t.description}</p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/50">
                      <span>Severity: <strong className="uppercase font-semibold text-rose-500">{t.severity}</strong></span>
                      <span>{new Date(t.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─── RAG Copilot Chat Panel ─────────────────────────────────────────────── */
interface ChatMessage { role: 'user' | 'assistant'; text: string; sources?: any[] }

const RagCopilot: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: 'Hi! I\'m the Dequa Documentation Copilot. Ask me anything about configuring pipelines, validation rules, alerts, or troubleshooting issues.' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = async () => {
    const q = input.trim();
    if (!q || loading) return;
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await phase11Service.ragQuery(q);
      setMessages(prev => [...prev, { role: 'assistant', text: res.answer, sources: res.sources }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Sorry, I couldn\'t reach the knowledge base right now. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  const SUGGESTIONS = ['How do I create a pipeline?', 'What validation rules are available?', 'How do I fix a connection failure?', 'What is a Coverage Score?'];

  return (
    <div className="fixed inset-y-0 right-0 z-[80] w-[420px] flex flex-col bg-white/97 dark:bg-slate-900/97 backdrop-blur-2xl border-l border-slate-200 dark:border-slate-700 shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Sparkles size={14} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Documentation Copilot</p>
            <p className="text-[10px] text-slate-400">Powered by RAG · Dequa knowledge base</p>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors">
          <X size={18} />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
              m.role === 'user'
                ? 'bg-indigo-600 text-white rounded-br-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-sm'
            }`}>
              {m.text}
              {m.sources && m.sources.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-200/50 dark:border-slate-700/50 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Sources</p>
                  {m.sources.slice(0, 2).map((s: any, si: number) => (
                    <div key={si} className="flex items-start gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                      <FileText size={10} className="mt-0.5 shrink-0" />
                      <span>{s.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-100 dark:bg-slate-800 rounded-xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-indigo-500" />
              <span className="text-xs text-slate-500">Searching knowledge base…</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggestions */}
      {messages.length <= 1 && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
          {SUGGESTIONS.map(s => (
            <button key={s} onClick={() => { setInput(s); }} className="text-[11px] px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 rounded-full hover:bg-indigo-100 transition-colors">
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Ask about Dequa…"
            className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-400"
          />
          <button
            onClick={send}
            disabled={!input.trim() || loading}
            className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-50"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─── Types ─────────────────────────────────────────────────────────────── */
type DocSection =
  | 'overview' | 'quickstart' | 'dashboard' | 'connections' | 'pipelines'
  | 'playground' | 'alerts' | 'reports' | 'health' | 'lineage' | 'history'
  | 'management' | 'auth' | 'api' | 'mcp' | 'shortcuts' | 'faq' | 'troubleshooting' | 'agents'
  | 'catalog' | 'support' | 'legal' | 'gitops' | 'scratchpad' | 'metrics'
  | 'orchestration' | 'cdc' | 'schema-registry' | 'data-contracts' | 'reverse-etl';

interface NavItem {
  id: DocSection;
  label: string;
  icon: React.ElementType;
  badge?: string;
  group?: string;
}

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const CodeBlock: React.FC<{ code: string; language?: string }> = ({ code, language = 'bash' }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative rounded-lg bg-slate-900 border border-slate-800 overflow-hidden my-3">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-slate-950/60">
        <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">{language}</span>
        <button
          onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
          className="flex items-center gap-1.5 text-[10px] text-slate-400 hover:text-slate-200 transition-all"
        >
          {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed whitespace-pre-wrap">{code}</pre>
    </div>
  );
};

const Callout: React.FC<{ type?: 'info' | 'warn' | 'tip' | 'danger'; children: React.ReactNode }> = ({ type = 'info', children }) => {
  const styles = {
    info:   { bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60',   icon: Info,          iconColor: 'text-blue-500 dark:text-blue-400',   textColor: 'text-blue-900 dark:text-blue-200',   label: 'Note' },
    warn:   { bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',  icon: AlertTriangle, iconColor: 'text-amber-500 dark:text-amber-400',  textColor: 'text-amber-900 dark:text-amber-200',  label: 'Warning' },
    tip:    { bg: 'bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800/60',  icon: Star,          iconColor: 'text-green-500 dark:text-green-400',  textColor: 'text-green-900 dark:text-green-200',  label: 'Tip' },
    danger: { bg: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800/60',      icon: AlertTriangle, iconColor: 'text-red-500 dark:text-red-400',    textColor: 'text-red-900 dark:text-red-200',    label: 'Danger' },
  }[type];
  const Icon = styles.icon;
  return (
    <div className={`flex gap-3 p-4 rounded-xl border ${styles.bg} my-3`}>
      <Icon size={16} className={`${styles.iconColor} shrink-0 mt-0.5`} />
      <div>
        <span className={`text-xs font-bold ${styles.iconColor} block mb-1`}>{styles.label}</span>
        <div className={`text-xs ${styles.textColor} leading-relaxed`}>{children}</div>
      </div>
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-8">
    <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2">
      {title}
      <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
    </h3>
    {children}
  </div>
);

const StepCard: React.FC<{ step: number; title: string; children: React.ReactNode }> = ({ step, title, children }) => (
  <div className="flex gap-4 mb-4">
    <div className="shrink-0 h-7 w-7 rounded-full bg-blue-600 flex items-center justify-center text-[11px] font-extrabold text-white">{step}</div>
    <div className="flex-1">
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-1">{title}</p>
      <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{children}</div>
    </div>
  </div>
);

const FeatureRow: React.FC<{ icon: React.ElementType; title: string; desc: string; color?: string }> = ({ icon: Icon, title, desc, color = 'text-blue-500' }) => (
  <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-all mb-2">
    <Icon size={16} className={`${color} shrink-0 mt-0.5`} />
    <div>
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{desc}</p>
    </div>
  </div>
);

const ShortcutRow: React.FC<{ keys: string[]; desc: string }> = ({ keys, desc }) => (
  <div className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
    <span className="text-xs text-slate-600 dark:text-slate-300">{desc}</span>
    <div className="flex items-center gap-1">
      {keys.map((k, i) => (
        <React.Fragment key={i}>
          <kbd className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300">{k}</kbd>
          {i < keys.length - 1 && <span className="text-slate-400 dark:text-slate-500 text-[10px]">+</span>}
        </React.Fragment>
      ))}
    </div>
  </div>
);

const FaqItem: React.FC<{ q: string; a: React.ReactNode }> = ({ q, a }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden mb-2 bg-white dark:bg-slate-900/40">
      <button
        onClick={() => setOpen(p => !p)}
        className="w-full flex items-center justify-between p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all"
      >
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{q}</span>
        <ChevronDown size={14} className={`text-slate-400 transition-transform shrink-0 ml-3 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
          {a}
        </div>
      )}
    </div>
  );
};

/* ─── Nav Items ──────────────────────────────────────────────────────────── */
const NAV_ITEMS: NavItem[] = [
  { id: 'overview',       label: 'Overview',               icon: BookOpen,        group: 'Getting Started' },
  { id: 'quickstart',     label: 'Quick Start Guide',      icon: Zap,             group: 'Getting Started', badge: 'Start Here' },
  { id: 'auth',           label: 'Authentication & Security', icon: Shield,        group: 'Getting Started' },
  
  { id: 'orchestration',  label: 'Workflow Orchestration', icon: Workflow,        group: 'Data Platform', badge: 'DAG' },
  { id: 'cdc',            label: 'CDC Connectors',         icon: Activity,        group: 'Data Platform', badge: 'Debezium' },
  { id: 'schema-registry',label: 'Schema Registry',        icon: Network,         group: 'Data Platform' },
  { id: 'data-contracts', label: 'Data Contracts',         icon: FileCheck,       group: 'Data Platform', badge: 'SLA' },
  { id: 'reverse-etl',    label: 'Reverse ETL',            icon: RefreshCw,       group: 'Data Platform' },

  { id: 'dashboard',      label: 'Reconciliation Dashboard', icon: LayoutDashboard, group: 'Features' },
  { id: 'metrics',        label: 'Metrics & Observability', icon: Activity,         group: 'Features', badge: 'New' },
  { id: 'connections',    label: 'Data Connections',        icon: Database,         group: 'Features' },
  { id: 'scratchpad',     label: 'SQL Scratchpad',          icon: Terminal,         group: 'Features' },
  { id: 'pipelines',      label: 'Validation Pipelines',    icon: Layers,           group: 'Features' },
  { id: 'gitops',         label: 'GitOps Version Control',  icon: GitBranch,        group: 'Features' },
  { id: 'playground',     label: 'AI Agent Playground',     icon: MessageSquare,    group: 'Features' },
  { id: 'agents',         label: 'AI Agent Builder',        icon: Bot,              group: 'Features' },
  { id: 'alerts',         label: 'Alerts & Webhooks',       icon: Bell,             group: 'Features' },
  { id: 'reports',        label: 'Scheduled Reports',       icon: CalendarClock,    group: 'Features' },
  { id: 'health',         label: 'System Health',           icon: Activity,         group: 'Features' },
  { id: 'catalog',        label: 'Data Catalog',            icon: BookMarked,       group: 'Features', badge: 'New' },
  { id: 'lineage',        label: 'Data Lineage',            icon: GitBranch,        group: 'Features' },
  { id: 'history',        label: 'Validation History',      icon: FileCheck,        group: 'Features' },
  { id: 'management',     label: 'User Management',         icon: Users,            group: 'Features' },
  { id: 'api',            label: 'API Reference',           icon: Code2,            group: 'Developer' },
  { id: 'mcp',            label: 'MCP v2 & External Agents', icon: Cpu,             group: 'Developer', badge: 'v2' },
  { id: 'shortcuts',      label: 'Keyboard Shortcuts',      icon: Keyboard,         group: 'Developer' },
  { id: 'faq',            label: 'FAQ',                     icon: HelpCircle,       group: 'Help Center' },
  { id: 'troubleshooting',label: 'Troubleshooting',         icon: Settings,         group: 'Help Center' },
  { id: 'support',        label: 'Support & Ticketing',     icon: LifeBuoy,         group: 'Help Center', badge: 'Active' },
  { id: 'legal',          label: 'Legal & Compliance',      icon: FileText,         group: 'Help Center' },
];

/* ═══════════════════════════════════════════════════════════════════════════
   SECTION CONTENT
═══════════════════════════════════════════════════════════════════════════ */
const CONTENT: Record<DocSection, React.ReactNode> = {

  /* ── Overview ─────────────────────────────────────────────────────────── */
  overview: (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center">
          <BookOpen size={24} className="text-blue-600" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">Dequa ETL — Documentation</h2>
          <p className="text-xs text-blue-600 font-semibold tracking-wider uppercase mt-0.5">AI-Powered Data Quality & Reconciliation SaaS</p>
        </div>
      </div>

      <p className="text-sm text-slate-600 leading-relaxed mb-6">
        Dequa ETL is an enterprise-grade, AI-powered data quality and reconciliation platform.
        It automatically validates data pipelines, detects schema anomalies, generates AI root-cause
        diagnostics, and sends real-time alerts — ensuring your data is always trustworthy and compliant.
      </p>

      <Section title="Platform Capabilities">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { icon: Database,        color: 'text-emerald-500', title: 'Multi-Database Connectivity', desc: 'PostgreSQL, MySQL, Snowflake, BigQuery, Databricks, Oracle, Azure Synapse, SQLite & more' },
            { icon: Layers,          color: 'text-violet-500',  title: 'Validation Pipelines',        desc: '3-step wizard to define column-level assertions, schedules, and dependency chains' },
            { icon: MessageSquare,   color: 'text-cyan-500',    title: 'AI Agent Playground',         desc: 'CrewAI + Ollama-powered test script generation with real-time streaming logs' },
            { icon: LayoutDashboard, color: 'text-blue-500',    title: 'Reconciliation Dashboard',    desc: 'KPIs, trend charts, pipeline heatmaps, and SLA breach detection in real-time' },
            { icon: Bell,            color: 'text-amber-500',   title: 'Alerts & Webhooks',           desc: 'Slack, Teams, Email, PagerDuty, Discord. Instant, hourly, daily, or weekly digests' },
            { icon: GitBranch,       color: 'text-rose-500',    title: 'Data Lineage',                desc: 'Visual Bronze → Silver → Gold provenance graph for full data traceability' },
            { icon: Shield,          color: 'text-teal-500',    title: 'Enterprise Security',         desc: 'JWT auth, 2FA (TOTP), account lockout, AES-256-GCM encrypted credentials' },
            { icon: Users,           color: 'text-pink-500',    title: 'Multi-Tenant RBAC',           desc: 'Superadmin, Tenant Admin, Engineer, and Viewer roles with row-level isolation' },
          ].map(f => <FeatureRow key={f.title} {...f} />)}
        </div>
      </Section>

      <Section title="Technology Stack">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: 'Frontend',   value: 'React 18 + TypeScript + Tailwind' },
            { label: 'Backend',    value: 'FastAPI (Python 3.11+) + WebSockets' },
            { label: 'AI Engine',  value: 'CrewAI + Ollama (Mistral/Llama)' },
            { label: 'Database',   value: 'SQLAlchemy ORM · SQLite/PostgreSQL' },
            { label: 'Scheduler',  value: 'Apache Airflow (DAG-based)' },
            { label: 'Infra',      value: 'Docker · Kubernetes · Helm' },
            { label: 'Auth',       value: 'JWT · bcrypt · pyotp TOTP' },
            { label: 'Encryption', value: 'AES-256-GCM for stored credentials' },
          ].map(s => (
            <div key={s.label} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">{s.label}</p>
              <p className="text-xs text-slate-700 mt-1">{s.value}</p>
            </div>
          ))}
        </div>
      </Section>
    </div>
  ),

  /* ── Quick Start ──────────────────────────────────────────────────────── */
  quickstart: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Quick Start Guide</h2>
      <p className="text-sm text-slate-500 mb-6">Get your first data reconciliation pipeline running in under 10 minutes.</p>

      <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 mb-6">
        <p className="text-xs text-blue-700 font-semibold mb-1">Prerequisites</p>
        <ul className="text-xs text-blue-800 space-y-1 list-disc list-inside">
          <li>Python 3.11+ and Node.js 18+ installed</li>
          <li>Docker &amp; Docker Compose (recommended for local setup)</li>
          <li>At least one database you want to validate (source or target)</li>
        </ul>
      </div>

      <Callout type="info">
        <strong>Role Requirements:</strong> Setting up connections, validation pipelines, custom agents, alert channels, and scheduled reports requires a role of at least <strong>Data Engineer</strong> or <strong>Administrator</strong>. Users with the <strong>Viewer</strong> role have read-only access to dashboards, history, and lineage.
      </Callout>

      <Section title="Step 1 — Launch the Platform">
        <StepCard step={1} title="Clone and start with Docker Compose">
          Start all services (backend, frontend, database) in one command:
          <CodeBlock language="bash" code={`git clone https://github.com/your-org/dequa-etl.git
cd dequa-etl
cp .env.example .env
docker-compose up -d`} />
        </StepCard>
        <StepCard step={2} title="Verify the API is running">
          The backend should be accessible at <code className="text-blue-600 text-[10px]">http://localhost:8000/health</code>. Open the frontend at <code className="text-blue-600 text-[10px]">http://localhost:5173</code>.
        </StepCard>
        <StepCard step={3} title="Log in with the default superadmin account">
          Use the seeded credentials from your <code className="text-blue-600 text-[10px]">.env</code> file. Default: <code className="text-blue-600 text-[10px]">admin@dequa.local</code> / <code className="text-blue-600 text-[10px]">admin123</code>.
          <Callout type="warn">Change the default credentials immediately in production.</Callout>
        </StepCard>
      </Section>

      <Section title="Step 2 — Register a Database Connection">
        <StepCard step={1} title="Navigate to Data Connections">
          Click <strong>Data Connections</strong> in the left sidebar, then click <strong>+ Add Connection</strong>.
        </StepCard>
        <StepCard step={2} title="Fill in connection details">
          Select your database type, enter the host, port, database name, username, and password. For cloud warehouses, paste the connection string.
        </StepCard>
        <StepCard step={3} title="Test and save">
          Click <strong>Test Connection</strong> — a green tick confirms success. Click <strong>Save</strong>.
        </StepCard>
      </Section>

      <Section title="Step 3 — Create a Validation Pipeline">
        <StepCard step={1} title="Open Pipeline Wizard">
          Go to <strong>Validation Pipelines → + New Pipeline</strong>.
        </StepCard>
        <StepCard step={2} title="Configure source &amp; target">
          Select your source connection and table, then choose a target connection and table to reconcile against.
        </StepCard>
        <StepCard step={3} title="Add validation assertions">
          Define rules: row count match, column nullability, value ranges, regex patterns, uniqueness checks.
        </StepCard>
        <StepCard step={4} title="Set a schedule and save">
          Choose a cron expression (e.g. <code className="text-blue-600 text-[10px]">0 6 * * *</code> = daily at 6 AM) and click <strong>Save Pipeline</strong>.
        </StepCard>
      </Section>

      <Section title="Step 4 — Run and Monitor">
        <StepCard step={1} title="Trigger a manual run">
          From the Pipelines list, click the <strong>▶ Run</strong> button next to your pipeline.
        </StepCard>
        <StepCard step={2} title="View results on the Dashboard">
          Switch to <strong>Reconciliation Dashboard</strong> to see pass/fail metrics, anomalies, and trend charts.
        </StepCard>
        <StepCard step={3} title="Check Validation History">
          Navigate to <strong>Validation History</strong> for full assertion logs, row-level discrepancies, and AI diagnostics.
        </StepCard>
      </Section>

      <Callout type="tip">
        Use the <strong>AI Agent Playground</strong> to auto-generate PySpark or Python test scripts for complex validations — just describe what you want to check in plain English.
      </Callout>
    </div>
  ),

  /* ── Auth & Security ──────────────────────────────────────────────────── */
  auth: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Authentication &amp; Security</h2>
      <p className="text-sm text-slate-500 mb-6">Dequa ETL uses JWT-based authentication with optional two-factor authentication and account lockout protection.</p>

      <Section title="Login Flow">
        <FeatureRow icon={Shield} title="JWT Token Authentication" color="text-blue-500"
          desc="Access tokens are valid for 24 hours. Enable 'Remember Me' to extend to 30 days. Tokens are stored in localStorage and sent as Bearer tokens." />
        <FeatureRow icon={Key} title="Two-Factor Authentication (2FA)" color="text-emerald-500"
          desc="Enable TOTP (Google Authenticator / Authy) or email OTP from your profile settings. Once enabled, 2FA is required on every login." />
        <FeatureRow icon={AlertTriangle} title="Account Lockout" color="text-amber-500"
          desc="Accounts are locked for 30 minutes after 5 consecutive failed login attempts. Use 'Forgot Password' to reset." />
        <FeatureRow icon={Key} title="Password Reset" color="text-violet-500"
          desc="Click 'Forgot Password' on the login screen. A secure reset link is emailed and expires in 1 hour." />
      </Section>

      <Section title="Role-Based Access Control (RBAC)">
        <div className="rounded-lg border border-slate-200 overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-2.5 text-slate-500 font-bold">Role</th>
                <th className="text-left px-4 py-2.5 text-slate-500 font-bold">Permissions</th>
              </tr>
            </thead>
            <tbody>
              {[
                { role: 'Superadmin',   color: 'text-rose-600',   perms: 'Full system access. Manage all tenants, users, system settings, Custom AI Agents, and System Health logs.' },
                { role: 'Tenant Admin', color: 'text-amber-600',  perms: 'Full tenant administration. Manage connections, pipelines, reports, alerts, Custom AI Agents, and System Health.' },
                { role: 'Engineer',     color: 'text-blue-600',   perms: 'Create, update, and trigger validation runs for pipelines, connections, reports, and alerts. System Health and AI Agent Builder are hidden.' },
                { role: 'Viewer',       color: 'text-slate-500',  perms: 'Read-only dashboard, lineage, and history views. Cannot run tests. Sensitive connections, alerts, system health, and agent builder screens are hidden.' },
              ].map(r => (
                <tr key={r.role} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className={`px-4 py-3 font-bold ${r.color}`}>{r.role}</td>
                  <td className="px-4 py-3 text-slate-500">{r.perms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Credential Security">
        <FeatureRow icon={Shield} title="AES-256-GCM Encryption" color="text-emerald-500"
          desc="All database passwords and connection secrets are encrypted at rest using AES-256-GCM before storage in the database." />
        <FeatureRow icon={Key} title="API Keys" color="text-blue-500"
          desc="Generate API keys for programmatic access. Each key is scoped, can be revoked individually, and is displayed only once at creation." />
      </Section>

      <CodeBlock language="http" code={`Authorization: Bearer <your-jwt-token>
# or for API key access:
X-API-Key: <your-api-key>`} />
    </div>
  ),

  /* ── Dashboard ────────────────────────────────────────────────────────── */
  dashboard: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Reconciliation Dashboard</h2>
      <p className="text-sm text-slate-500 mb-6">Your real-time command center for data quality health. Monitor KPIs, trends, anomalies, and pipeline health at a glance.</p>

      <Section title="KPI Cards">
        <FeatureRow icon={Activity} title="Active Pipelines" color="text-blue-500"
          desc="Total configured pipelines currently enabled and scheduled. Click to jump to Validation Pipelines." />
        <FeatureRow icon={PlayCircle} title="Execution Runs" color="text-emerald-500"
          desc="Total pipeline runs in the selected time window (7d/30d/90d). Includes scheduled and manual runs." />
        <FeatureRow icon={CheckCircle} title="Pass Rate %" color="text-teal-500"
          desc="Percentage of assertions that passed in the selected period. Target: ≥ 99.5% for healthy pipelines." />
        <FeatureRow icon={AlertTriangle} title="Anomalies Detected" color="text-rose-500"
          desc="Count of unexpected data deviations flagged by AI root-cause analysis. Click to view details." />
      </Section>

      <Section title="Charts &amp; Visualizations">
        <FeatureRow icon={Hash} title="Data Ingestion Volume Chart" color="text-cyan-500"
          desc="SVG line chart showing data volume over time with logarithmic scaling. Hover to see exact values." />
        <FeatureRow icon={Activity} title="Pass/Fail Trend Chart" color="text-violet-500"
          desc="7-day, 30-day, or 90-day trend of pass and fail counts. Switch time windows from the dropdown." />
        <FeatureRow icon={LayoutDashboard} title="Pipeline Health Heatmap" color="text-amber-500"
          desc="Grid view of all pipelines. Green = healthy, amber = warnings, red = failing. Click a cell for details." />
        <FeatureRow icon={Star} title="Data Quality Score" color="text-rose-500"
          desc="Aggregate quality score computed from pass rates, freshness, and anomaly counts across all pipelines." />
      </Section>

      <Section title="Actions">
        <FeatureRow icon={PlayCircle} title="Run All Pipelines" color="text-emerald-500"
          desc="Bulk-trigger all active pipelines from the dashboard header. Each runs independently." />
        <FeatureRow icon={FileCheck} title="View Execution History" color="text-blue-500"
          desc="Opens Validation History filtered to the last 24 hours. Shows run logs, row counts, and assertion details." />
      </Section>

      <Callout type="tip">
        The dashboard auto-refreshes every 30 seconds. To force a refresh, click the <strong>Refresh</strong> icon in the top-right corner of the dashboard.
      </Callout>
    </div>
  ),
  metrics: (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-indigo-50 border border-indigo-200 dark:border-indigo-950/40 flex items-center justify-center">
          <Activity size={24} className="text-indigo-600 dark:text-indigo-400" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">Metrics &amp; Observability</h2>
          <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold tracking-wider uppercase mt-0.5">Fleet-wide Quality Intelligence &amp; SLA Tracking</p>
        </div>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
        The Metrics &amp; Observability hub provides key analytics on the health and performance of your data pipelines. 
        It integrates advanced Data Quality Scoring (DQS), SRE performance metrics, rule effectiveness scores, and trend predictions.
      </p>

      <Section title="Data Quality Score (DQS)">
        <FeatureRow icon={Star} title="Composite DQS Index" color="text-yellow-500"
          desc="An aggregated score out of 100 based on six dimensions: Completeness, Uniqueness, Consistency, Validity, Timeliness, and Accuracy." />
        <FeatureRow icon={Layers} title="Six DQS Dimensions" color="text-indigo-500"
          desc="Completeness (null counts), Uniqueness (distinct counts), Consistency (referential integrity), Validity (value ranges/regex), Timeliness (freshness), and Accuracy (row differences)." />
      </Section>

      <Section title="SRE Performance Metrics">
        <FeatureRow icon={Activity} title="MTTD &amp; MTTR" color="text-rose-500"
          desc="Mean Time to Detect (MTTD) tracks how fast validation failures are caught. Mean Time to Resolve (MTTR) tracks the speed of ticket resolution." />
        <FeatureRow icon={Bell} title="Alert Fatigue Index" color="text-amber-500"
          desc="Measures alert volume versus actions taken to help tune rule thresholds and reduce noisy notifications." />
      </Section>

      <Section title="Rule &amp; Pipeline Analytics">
        <FeatureRow icon={CheckCircle} title="Rule Effectiveness Scorer" color="text-emerald-500"
          desc="Analyses rule fire rates to identify dead-weight rules that never fire, allowing you to clean up redundant assertions." />
        <FeatureRow icon={AlertTriangle} title="Flaky Pipeline Detector" color="text-orange-500"
          desc="Flags brittle pipelines that alternate between pass/fail status without underlying data changes, signalling unstable rules." />
        <FeatureRow icon={Zap} title="7-day Trajectory Forecast" color="text-blue-500"
          desc="Uses linear regression to project future Data Quality Scores based on the last 14 days of run histories." />
      </Section>
    </div>
  ),

  /* ── Data Connections ─────────────────────────────────────────────────── */
  connections: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Data Connections</h2>
      <p className="text-sm text-slate-500 mb-6">Register, test, and manage database connections. Supports 10+ database types with SSH tunnel support.</p>

      <Callout type="info">
        <strong>Access Control Note:</strong> Creating, modifying, or testing database connections is restricted to <strong>Data Engineers</strong> and <strong>Administrators</strong>. Connection settings are hidden entirely from <strong>Viewer</strong> roles to prevent exposure of sensitive infrastructure credentials.
      </Callout>

      <Section title="Supported Databases">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {['PostgreSQL','MySQL','SQLite','Oracle','Snowflake','BigQuery','Databricks','Azure Synapse','Amazon Redshift','ClickHouse','MongoDB','Salesforce','HubSpot','Stripe','Shopify','Zendesk','Google Analytics 4','Jira','ServiceNow','Google Sheets','CockroachDB','Apache Kafka','Amazon S3','REST API / GraphQL','dbt Core'].map(db => (
            <div key={db} className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 font-medium">
              <Database size={12} className="text-emerald-500 shrink-0" /> {db}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Creating a Connection">
        <StepCard step={1} title="Click + Add Connection">
          Opens the connection form panel. Select the database type from the dropdown.
        </StepCard>
        <StepCard step={2} title="Enter connection details">
          Fill in Host, Port, Database name, Username, Password. For cloud warehouses, use the connection string field.
        </StepCard>
        <StepCard step={3} title="Optional: SSH Tunnel">
          Enable SSH tunnel for connections behind firewalls. Enter the SSH host, user, and private key (PEM format).
        </StepCard>
        <StepCard step={4} title="Test &amp; Save">
          Click <strong>Test Connection</strong>. The diagnostic log shows latency and any errors. Click <strong>Save Connection</strong> to persist.
        </StepCard>
      </Section>

      <Section title="Schema Discovery">
        <FeatureRow icon={Database} title="Auto Schema Introspection" color="text-emerald-500"
          desc="After saving, click 'Browse Schema' to load all schemas, tables, and columns. Results are cached for 5 minutes." />
        <FeatureRow icon={Terminal} title="Custom Query Runner" color="text-blue-500"
          desc="Run SELECT queries directly from the UI. Results are shown in a table with execution time metrics." />
        <FeatureRow icon={RefreshCw} title="Rate Limiting" color="text-amber-500"
          desc="Schema introspection is rate-limited to 30 requests/minute per tenant to prevent database overload." />
      </Section>

      <Section title="Bulk Operations">
        <FeatureRow icon={Copy} title="Import / Export Connections" color="text-violet-500"
          desc="Export all connections to a JSON config file. Import from a JSON file to bulk-register connections across environments." />
        <FeatureRow icon={Database} title="Clone Connection" color="text-cyan-500"
          desc="Duplicate an existing connection and change only the environment or credentials for staging/prod variants." />
      </Section>

      <Section title="BI Dashboard & Viz Validation (with AI Query Generation)">
        <FeatureRow icon={Activity} title="Power BI & BI Report Reconciliation" color="text-indigo-500"
          desc="Reconcile Power BI, Tableau, Looker, Metabase, and REST API metrics directly against Data Warehouse baselines (PostgreSQL, Snowflake, BigQuery, Databricks, Redshift)." />
        <FeatureRow icon={Sparkles} title="AI Auto-Query Generation" color="text-amber-500"
          desc="Click 'Auto-Generate Query (AI ✨)' to auto-detect BI API payload schemas, identify dimension keys (like id or date), and generate matching SQL baseline queries on the fly." />
        <FeatureRow icon={Sliders} title="Editable Dimension Grouping & Tolerances" color="text-emerald-500"
          desc="Fully customizable Dimension Grouping Column (e.g. id, name, date, region) and configurable discrepancy variance tolerance percentage." />
      </Section>

      <Callout type="warn">
        Connection passwords are encrypted before storage (AES-256-GCM) but are <strong>never</strong> returned in API responses after initial save.
      </Callout>
    </div>
  ),
  scratchpad: (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-cyan-50 border border-cyan-200 dark:border-cyan-950/40 flex items-center justify-center">
          <Terminal size={24} className="text-cyan-600 dark:text-cyan-400" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">SQL Scratchpad Playground</h2>
          <p className="text-xs text-cyan-600 dark:text-cyan-400 font-semibold tracking-wider uppercase mt-0.5">Database Query Workspace</p>
        </div>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
        The SQL Scratchpad is a secure, interactive playground where you can query any of your connected databases, 
        inspect schemas in detail, and store reusable queries in your local library.
      </p>

      <Section title="Interactive Features">
        <FeatureRow icon={Terminal} title="SQL Editor" color="text-cyan-500"
          desc="Write and execute SQL queries directly against your connections. Results are rendered in a fast, scrollable data table." />
        <FeatureRow icon={Database} title="Schema Explorer" color="text-indigo-500"
          desc="Browse tables, columns, and data types from the sidebar. Easily double-click column names to copy or insert them into the SQL editor." />
        <FeatureRow icon={Code2} title="Query Library" color="text-emerald-500"
          desc="Save useful SQL snippets and query templates. Saved queries are scoped to your user session and can be retrieved instantly." />
        <FeatureRow icon={FileText} title="CSV &amp; JSON Export" color="text-blue-500"
          desc="Export query results directly to CSV or JSON formats for downstream usage." />
      </Section>
    </div>
  ),

  /* ── Validation Pipelines ─────────────────────────────────────────────── */
  pipelines: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Validation Pipelines</h2>
      <p className="text-sm text-slate-500 mb-6">Create, schedule, and manage data reconciliation pipelines using a guided 3-step wizard.</p>

      <Callout type="info">
        <strong>Access Control Note:</strong> Creating, editing, cloning, pausing/resuming, deleting, or manually running validation pipelines is restricted to <strong>Data Engineers</strong> and <strong>Administrators</strong>. Users with the <strong>Viewer</strong> role have read-only access and cannot execute runs or mutations.
      </Callout>

      <Section title="Pipeline Wizard — Steps">
        <StepCard step={1} title="Basic Configuration">
          Set the pipeline name, select the source connection + table, target connection + table, and primary key columns for row-level reconciliation.
        </StepCard>
        <StepCard step={2} title="Assertions (Validation Rules)">
          Add column-level assertions:
          <ul className="list-disc list-inside mt-1 space-y-0.5 text-[11px] text-slate-500">
            <li><strong className="text-slate-600">Not Null</strong> — ensure column has no null values</li>
            <li><strong className="text-slate-600">Unique</strong> — no duplicate values</li>
            <li><strong className="text-slate-600">Min / Max Value</strong> — numeric range bounds</li>
            <li><strong className="text-slate-600">Regex Pattern</strong> — string format validation</li>
            <li><strong className="text-slate-600">Row Count Match</strong> — source and target must match</li>
            <li><strong className="text-slate-600">Column Sum Match</strong> — aggregate reconciliation</li>
          </ul>
        </StepCard>
        <StepCard step={3} title="Schedule &amp; Triggers">
          Set a cron expression for automated runs, configure mismatch threshold alerts (e.g., alert if &gt;1% mismatch), and define pipeline dependencies.
        </StepCard>
      </Section>

      <Section title="Cron Schedule Examples">
        <CodeBlock language="cron" code={`0 6 * * *       # Every day at 6:00 AM
0 */4 * * *     # Every 4 hours
0 0 * * 1       # Every Monday at midnight
*/15 * * * *    # Every 15 minutes
0 8,20 * * *    # Twice daily at 8 AM and 8 PM`} />
      </Section>

      <Section title="Pipeline Actions">
        <FeatureRow icon={PlayCircle} title="Manual Run" color="text-emerald-500"
          desc="Trigger any pipeline immediately with the ▶ Run button. Results appear in Validation History within seconds." />
        <FeatureRow icon={Copy} title="Clone Pipeline" color="text-blue-500"
          desc="Duplicate a pipeline to create environment variants (dev/staging/prod) without rebuilding from scratch." />
        <FeatureRow icon={FileCheck} title="Run History Modal" color="text-violet-500"
          desc="View full execution logs, assertion results, row counts, and discrepancy previews per run." />
        <FeatureRow icon={AlertTriangle} title="Cascade Deletion" color="text-rose-500"
          desc="Deleting a pipeline also removes all associated jobs, results, and AI insights. This is irreversible." />
      </Section>

      <Section title="Pipeline Dependencies">
        <p className="text-xs text-slate-500 leading-relaxed">
          Set Pipeline B to only run after Pipeline A completes successfully. Useful for Bronze → Silver → Gold medallion architectures where downstream validation depends on upstream data freshness.
        </p>
      </Section>

      <Callout type="tip">
        Use the <strong>Config Export</strong> (JSON/YAML) feature to version-control your pipeline definitions in Git alongside your dbt models or Airflow DAGs.
      </Callout>
    </div>
  ),
  gitops: (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-indigo-50 border border-indigo-200 dark:border-indigo-950/40 flex items-center justify-center">
          <GitBranch size={24} className="text-indigo-600 dark:text-indigo-400" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">GitOps Version Control</h2>
          <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold tracking-wider uppercase mt-0.5">Config As Code Synchronization</p>
        </div>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
        Dequa's GitOps Console enables you to treat your validation pipeline configurations as code. 
        It hooks into local and remote git repositories, allowing teams to commit, push, and pull pipeline JSON descriptors.
      </p>

      <Section title="Key Operations">
        <FeatureRow icon={GitBranch} title="Git Status tracking" color="text-indigo-500"
          desc="Compares active database configurations against local Git files. Displays untracked, modified, deleted, and identical files." />
        <FeatureRow icon={Layers} title="Commit Changes" color="text-emerald-500"
          desc="Write database pipelines into JSON configurations and commit them locally with a customizable commit message." />
        <FeatureRow icon={RefreshCw} title="Sync with Remote (Push/Pull)" color="text-blue-500"
          desc="Push local commits to your remote repository. Pull remote configurations to automatically update, delete, or create database pipelines." />
        <FeatureRow icon={Terminal} title="Interactive Git Terminal" color="text-slate-600 dark:text-slate-400"
          desc="Inspect real-time git execution outputs and stdout logs directly from the UI console." />
      </Section>
    </div>
  ),

  /* ── AI Playground ────────────────────────────────────────────────────── */
  playground: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">AI Agent Playground</h2>
      <p className="text-sm text-slate-500 mb-6">Generate PySpark and Python validation test scripts using natural language. Powered by CrewAI + Ollama.</p>

      <Callout type="info">
        <strong>Access Control Note:</strong> The AI Agent Playground (AI Studio) is only accessible to <strong>Data Engineers</strong> and <strong>Administrators</strong>. It is hidden from <strong>Viewer</strong> roles.
      </Callout>

      <Section title="3-Column Workspace Layout">
        <FeatureRow icon={Database} title="Left Panel — Pipeline Setup" color="text-emerald-500"
          desc="Select source and target connections, choose tables, map columns, set primary keys, and pick comparison rules." />
        <FeatureRow icon={MessageSquare} title="Center Panel — AI Chat Console" color="text-blue-500"
          desc="Describe the validation you need in plain English. The AI generates complete, executable Python/PySpark test scripts." />
        <FeatureRow icon={Terminal} title="Right Panel — Agent Thinking Logs" color="text-violet-500"
          desc="Real-time WebSocket stream of the AI agent's reasoning steps: tool calls, data sampling, code synthesis decisions." />
      </Section>

      <Section title="Example Prompts">
        <CodeBlock language="prompt" code={`"Check that all order IDs in the orders table exist in the payments table"

"Generate a PySpark script to validate that total_revenue in the summary table
matches the sum of amount in the transactions table, grouped by month"

"Create a test that flags any rows where discount_pct exceeds 50% as anomalies"

"Validate that the customer_id column has no nulls and is unique across both tables"`} />
      </Section>

      <Section title="AI Engine Fallback">
        <FeatureRow icon={Cpu} title="Primary: Ollama (Mistral/Llama)" color="text-blue-500"
          desc="Runs locally with no external API calls. Fully private. Detected automatically if Ollama is running on port 11434." />
        <FeatureRow icon={Zap} title="Fallback: Syntax Compiler" color="text-amber-500"
          desc="If Ollama is unavailable, a backend rule-based compiler generates valid Python validation scripts using exact connection credentials." />
        <FeatureRow icon={Star} title="Optional: OpenAI / Gemini" color="text-emerald-500"
          desc="Configure API keys in System Health settings to use GPT-4 or Gemini as the AI engine instead of local Ollama." />
      </Section>

      <Callout type="info">
        The AI Playground maintains a persistent WebSocket connection. If you navigate away and return, your chat history, column mappings, and generated code are preserved.
      </Callout>

      <Section title="Generated Script Example">
        <CodeBlock language="python" code={`from pyspark.sql import SparkSession
from pyspark.sql.functions import col, count

spark = SparkSession.builder.appName("DequaValidation").getOrCreate()

# Load source and target
source_df = spark.read.jdbc(url=SOURCE_JDBC, table="orders", properties=props)
target_df = spark.read.jdbc(url=TARGET_JDBC, table="payments", properties=props)

# Assertion: all order IDs exist in payments
missing = source_df.join(target_df, source_df.order_id == target_df.order_id, "left_anti")
assert missing.count() == 0, f"Missing {missing.count()} order IDs in payments table"

print("✓ Validation passed: all order IDs reconciled")`} />
      </Section>
    </div>
  ),

  /* ── AI Agent Builder ─────────────────────────────────────────────────── */
  agents: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">AI Agent Builder</h2>
      <p className="text-sm text-slate-500 mb-6">Create, edit, and configure custom AI agent personas to automate complex data quality operations and data troubleshooting.</p>

      <Callout type="warn">
        <strong>Access Control Note:</strong> The <strong>AI Agent Builder</strong> page is strictly restricted to <strong>Administrators</strong> (Superadmin and Tenant Admin roles). It is hidden from <strong>Data Engineers</strong> and <strong>Viewers</strong>.
      </Callout>

      <Section title="Agent Configuration Options">
        <FeatureRow icon={Bot} title="Role-Based Persona Definition" color="text-indigo-500"
          desc="Define custom roles, goals, and backstories for your AI agents. This context shapes how they reason about schema mismatches, pipeline failures, and custom test script generation." />
        <FeatureRow icon={Cpu} title="LLM Provider & Model Configuration" color="text-violet-500"
          desc="Select the AI brain for each agent. Choose from Gemini (default: gemini-1.5-flash), OpenAI (default: gpt-4o), or local Ollama instances (default: mistral)." />
        <FeatureRow icon={Activity} title="Status Toggle" color="text-emerald-500"
          desc="Activate or deactivate agent personas on demand. Only active agents will be available in the AI Studio or execution workflows." />
      </Section>

      <Section title="How to Create a Custom Agent">
        <StepCard step={1} title="Navigate to AI Agent Builder">Click the **AI Agent Builder** tab in the sidebar (under System).</StepCard>
        <StepCard step={2} title="Open the Builder Dialog">Click **+ New Custom Agent** to open the creation modal. The creation modal will overlay the page with a blurred background overlay.</StepCard>
        <StepCard step={3} title="Fill in Persona Details">Specify the agent's name, role, goal, and backstory. Choose the LLM provider and model name.</StepCard>
        <StepCard step={4} title="Save the Agent Persona">Click **Save Agent** to persist. You can edit or delete existing custom agents from the main grid view.</StepCard>
      </Section>
    </div>
  ),

  /* ── Alerts ───────────────────────────────────────────────────────────── */
  alerts: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Alerts &amp; Webhooks</h2>
      <p className="text-sm text-slate-500 mb-6">Configure multi-channel notifications for pipeline failures, anomalies, and SLA breaches.</p>

      <Callout type="info">
        <strong>Access Control Note:</strong> Configuring notification channels, alerts, webhooks, and digest settings is restricted to <strong>Data Engineers</strong> and <strong>Administrators</strong>. This page is completely hidden from <strong>Viewer</strong> roles.
      </Callout>

      <Callout type="tip">
        <strong>Professional Layout:</strong> All system alerts and notifications use a standardized, business-friendly, professional slate-indigo layout without decorative emojis.
      </Callout>

      <Section title="Notification Channels">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[
            { name: 'Email (SMTP)',    color: 'text-blue-600' },
            { name: 'Slack',           color: 'text-emerald-600' },
            { name: 'Microsoft Teams', color: 'text-violet-600' },
            { name: 'Discord',         color: 'text-cyan-600' },
            { name: 'Custom Webhook',  color: 'text-amber-600' },
            { name: 'PagerDuty',       color: 'text-rose-600' },
          ].map(c => (
            <div key={c.name} className={`flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs ${c.color} font-medium`}>
              <Bell size={12} className="shrink-0" /> {c.name}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Digest Modes">
        <FeatureRow icon={Bell} title="Instant" color="text-rose-500"
          desc="Alert fires within seconds of the failure event. Best for critical production pipelines." />
        <FeatureRow icon={Bell} title="Hourly Digest" color="text-amber-500"
          desc="Bundles all alerts from the past hour into a single message. Reduces notification fatigue." />
        <FeatureRow icon={Bell} title="Daily Digest" color="text-blue-500"
          desc="One email/message per day summarizing all events. Best for non-critical monitoring." />
        <FeatureRow icon={Bell} title="Weekly Digest" color="text-slate-500"
          desc="Weekly summary for executive-level reporting and low-priority pipelines." />
      </Section>

      <Section title="Alert Configuration">
        <StepCard step={1} title="Add a Channel">Navigate to Alerts &amp; Webhooks → + Add Channel. Select the channel type.</StepCard>
        <StepCard step={2} title="Configure credentials">For Slack: paste the webhook URL. For email: enter SMTP settings. For PagerDuty: enter the routing key.</StepCard>
        <StepCard step={3} title="Set digest mode and rate limits">Choose how frequently to send alerts and set a max-requests-per-minute to prevent flooding.</StepCard>
        <StepCard step={4} title="Customize the payload template">Edit the JSON/text template to include pipeline name, failure count, timestamp, and a deep link to Dequa.</StepCard>
        <StepCard step={5} title="Test the alert">Click Send Test to verify the channel receives the message before saving.</StepCard>
      </Section>

      <Callout type="tip">
        Use <strong>Conditional Routing</strong> to send critical pipeline failures to PagerDuty and informational alerts to Slack — keeping the right people informed without alert fatigue.
      </Callout>
    </div>
  ),

  /* ── Reports ──────────────────────────────────────────────────────────── */
  reports: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Scheduled Reports</h2>
      <p className="text-sm text-slate-500 mb-6">Schedule automated email reports summarizing pipeline health, quality scores, and validation trends.</p>

      <Callout type="info">
        <strong>Access Control Note:</strong> Creating, editing, or deleting scheduled reports is restricted to <strong>Data Engineers</strong> and <strong>Administrators</strong>. Users with the <strong>Viewer</strong> role have read-only access to view scheduled reports and cannot execute or modify them.
      </Callout>

      <Callout type="tip">
        <strong>Business-Friendly Format:</strong> Reports are sent as professional, high-contrast, slate-indigo emails with standardized headers and no decorative emojis, making them ideal for business executive distribution.
      </Callout>

      <Section title="Creating a Scheduled Report">
        <StepCard step={1} title="Open Scheduled Reports">Navigate to the Scheduled Reports section in the sidebar.</StepCard>
        <StepCard step={2} title="Click + New Report">Opens the report configuration form.</StepCard>
        <StepCard step={3} title="Choose content and recipients">Select which pipelines to include, set recipient email addresses, and choose the report template (summary, detailed, or executive).</StepCard>
        <StepCard step={4} title="Set the schedule">Use a cron expression or select a preset: Daily, Weekly, or Monthly.</StepCard>
        <StepCard step={5} title="Preview and save">Use Preview to see the report output before enabling it.</StepCard>
      </Section>

      <Section title="Report Templates">
        <FeatureRow icon={FileCheck} title="Summary Report" color="text-blue-500"
          desc="Pass/fail counts, quality score, top 5 failing pipelines. 1-page digest for daily standup." />
        <FeatureRow icon={FileCheck} title="Detailed Report" color="text-emerald-500"
          desc="Full assertion results, discrepancy counts, anomaly list, and trend charts per pipeline." />
        <FeatureRow icon={FileCheck} title="Executive Report" color="text-violet-500"
          desc="High-level data quality score, SLA adherence percentage, and cost of poor data quality estimates." />
      </Section>

      <Callout type="info">
        Reports are generated by the FastAPI backend and sent via the SMTP server configured in System Settings. Ensure your SMTP credentials are valid in the .env file.
      </Callout>
    </div>
  ),

  /* ── System Health ────────────────────────────────────────────────────── */
  health: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">System Health</h2>
      <p className="text-sm text-slate-500 mb-6">Monitor infrastructure health, LLM provider status, service latency, and real-time system metrics.</p>

      <Callout type="warn">
        <strong>Access Control Note:</strong> The System Health page is restricted to <strong>Administrators</strong> (Superadmin and Tenant Admin roles) only. It is hidden from <strong>Data Engineers</strong> and <strong>Viewers</strong>.
      </Callout>

      <Section title="Health Panels">
        <FeatureRow icon={Activity} title="Service Status Cards" color="text-emerald-500"
          desc="Shows status (healthy / degraded / unreachable) and latency for: FastAPI, Database, Ollama/LLM, Redis, Airflow." />
        <FeatureRow icon={Cpu} title="System Metrics" color="text-blue-500"
          desc="Real-time CPU usage, memory usage (used/total GB), and disk usage with warn/critical thresholds." />
        <FeatureRow icon={Terminal} title="Live Log Stream" color="text-violet-500"
          desc="Scrolling event log showing recent health checks, service restarts, and error events." />
        <FeatureRow icon={Activity} title="Latency History Charts" color="text-cyan-500"
          desc="Sparkline charts showing response latency over the last 30 pings for each service." />
      </Section>

      <Section title="LLM Provider Detection">
        <p className="text-xs text-slate-500 leading-relaxed mb-3">
          The System Health page automatically detects which AI engine is active. The LLM Provider card shows:
        </p>
        <FeatureRow icon={Cpu} title="Ollama (Local)" color="text-emerald-500"
          desc="Detected when Ollama is running on localhost:11434. Shows the active model (Mistral, Llama 3, etc.)." />
        <FeatureRow icon={Zap} title="OpenAI" color="text-blue-500"
          desc="Active when OPENAI_API_KEY is set in the backend .env. Model defaults to gpt-4o." />
        <FeatureRow icon={Star} title="Google Gemini" color="text-violet-500"
          desc="Active when GOOGLE_API_KEY is set. Model defaults to gemini-1.5-pro." />
      </Section>

      <Section title="Threshold Configuration">
        <p className="text-xs text-slate-500 leading-relaxed">
          Adjust warn/critical thresholds for CPU, memory, disk, and latency from the Settings icon in the System Health header. Changes persist in localStorage.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
          {[
            { metric: 'CPU Warn',      default: '60%' },
            { metric: 'CPU Critical',  default: '80%' },
            { metric: 'Memory Warn',   default: '65%' },
            { metric: 'Memory Crit',   default: '85%' },
            { metric: 'Disk Warn',     default: '70%' },
            { metric: 'Disk Critical', default: '88%' },
          ].map(t => (
            <div key={t.metric} className="flex justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span className="text-slate-500">{t.metric}</span>
              <span className="text-slate-800 dark:text-slate-200 font-mono font-semibold">{t.default}</span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  ),

  /* ── Data Lineage ─────────────────────────────────────────────────────── */
  lineage: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Data Lineage</h2>
      <p className="text-sm text-slate-500 mb-6">Visualize the full provenance of your data across Bronze, Silver, and Gold medallion layers.</p>

      <Section title="Lineage Graph">
        <FeatureRow icon={GitBranch} title="Interactive Node Graph" color="text-blue-500"
          desc="Each node represents a table or transformation. Edges show data flow direction. Click a node to see metadata, row counts, and last-updated timestamps." />
        <FeatureRow icon={GitBranch} title="Medallion Architecture View" color="text-emerald-500"
          desc="Bronze (raw), Silver (cleaned), and Gold (aggregated) layers are color-coded. Instantly see where data originates and how it transforms." />
        <FeatureRow icon={GitBranch} title="Pipeline Relationship Overlay" color="text-violet-500"
          desc="Toggle to show validation pipeline connections overlaid on the lineage graph. See which pipelines validate which transformations." />
      </Section>

      <Section title="Traceability">
        <p className="text-xs text-slate-500 leading-relaxed">
          When a validation failure occurs, use the lineage graph to quickly trace the root cause upstream. A failure in a Gold table often originates from a data quality issue in Bronze — Dequa highlights the affected lineage path automatically.
        </p>
      </Section>

      <Callout type="tip">
        Export the lineage graph as SVG or JSON for inclusion in data governance documentation and compliance reports.
      </Callout>
    </div>
  ),

  /* ── Validation History ───────────────────────────────────────────────── */
  history: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Validation History</h2>
      <p className="text-sm text-slate-500 mb-6">Full audit log of every pipeline execution, assertion result, and AI diagnostic generated by Dequa.</p>

      <Callout type="info">
        <strong>Access Control Note:</strong> Users with the <strong>Viewer</strong> role have read-only access to Validation History. They can view run logs and discrepancy details, but cannot trigger manual runs or request new AI diagnostics.
      </Callout>

      <Section title="History Table">
        <FeatureRow icon={FileCheck} title="Execution Records" color="text-blue-500"
          desc="Each row shows: pipeline name, run timestamp, duration, assertion pass/fail counts, mismatch percentage." />
        <FeatureRow icon={AlertTriangle} title="Assertion Details" color="text-amber-500"
          desc="Expand any run to see individual assertion results: which columns passed, which failed, with exact discrepancy counts." />
        <FeatureRow icon={MessageSquare} title="AI Diagnostics" color="text-violet-500"
          desc="For failed runs, the AI Diagnostics Drawer provides root-cause analysis explaining why the failure occurred and recommending fixes." />
      </Section>

      <Section title="Filtering &amp; Search">
        <FeatureRow icon={Search} title="Pipeline Filter" color="text-emerald-500"
          desc="Filter history to a specific pipeline, date range, or status (passed / failed / partial)." />
        <FeatureRow icon={FileCheck} title="Export CSV" color="text-blue-500"
          desc="Export the filtered history view as a CSV file for reporting, auditing, or further analysis." />
      </Section>

      <Section title="Retention Policy">
        <p className="text-xs text-slate-500 leading-relaxed">
          By default, Dequa retains 90 days of validation history. Configure the retention period in System Settings. Older records are archived to a compressed table and can be restored on demand.
        </p>
      </Section>
    </div>
  ),

  /* ── User Management ──────────────────────────────────────────────────── */
  management: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">User Management</h2>
      <p className="text-sm text-slate-500 mb-6">Provision and manage team members within your tenant. Accessible to Superadmin and Tenant Admin roles only.</p>

      <Callout type="warn">
        <strong>Access Control Note:</strong> User Management is strictly restricted to <strong>Administrators</strong> (Superadmin and Tenant Admin). It is hidden from <strong>Data Engineers</strong> and <strong>Viewers</strong>.
      </Callout>

      <Section title="User Actions">
        <FeatureRow icon={Users} title="Invite User" color="text-blue-500"
          desc="Send an invitation email to a new team member. They receive a magic link to set their password and activate their account." />
        <FeatureRow icon={Users} title="Edit User" color="text-emerald-500"
          desc="Update email address, display name, and role for any user in your tenant." />
        <FeatureRow icon={Shield} title="Toggle Account State" color="text-amber-500"
          desc="Deactivate a user to block access without deleting their history. Reactivate at any time." />
        <FeatureRow icon={Key} title="Reset Password" color="text-violet-500"
          desc="Force a password reset email. Useful for compromised accounts or onboarding new team members." />
        <FeatureRow icon={AlertTriangle} title="Delete User" color="text-rose-500"
          desc="Permanently removes the user account. Their historical run data is retained but unlinked." />
      </Section>

      <Section title="RBAC Roles">
        <p className="text-xs text-slate-500 leading-relaxed mb-3">Assign roles when inviting or editing users. See the <strong className="text-slate-700">Authentication &amp; Security</strong> section for full permissions breakdown.</p>
      </Section>

      <Section title="API Keys">
        <FeatureRow icon={Key} title="Generate API Key" color="text-blue-500"
          desc="Create a scoped API key for CI/CD pipelines, Airflow DAGs, or programmatic access. The key is shown once — copy it immediately." />
        <FeatureRow icon={Key} title="Revoke API Key" color="text-rose-500"
          desc="Revoke any key from the API Keys table. The key is immediately invalidated." />
        <CodeBlock language="bash" code={`# Trigger a pipeline run via API key
curl -X POST https://your-dequa-host/api/v1/pipelines/{id}/run \\
  -H "X-API-Key: aeg_xxxxxxxxxxxxx"`} />
      </Section>
    </div>
  ),

  /* ── API Reference ────────────────────────────────────────────────────── */
  api: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">API Reference</h2>
      <p className="text-sm text-slate-500 mb-6">Dequa ETL exposes a REST API at <code className="text-blue-600">/api/v1/</code>. Authenticate with a JWT Bearer token or API key.</p>

      <Section title="Base URL">
        <CodeBlock language="bash" code={`http://localhost:8000/api/v1/
# or your production domain:
https://your-dequa-host/api/v1/`} />
      </Section>

      <Section title="Authentication">
        <CodeBlock language="http" code={`# JWT Token
Authorization: Bearer <your-jwt-token>

# API Key
X-API-Key: <your-api-key>`} />
      </Section>

      <Section title="Core Endpoints">
        <div className="rounded-lg border border-slate-200 overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-3 py-2.5 text-slate-500 font-bold w-28">Method</th>
                <th className="text-left px-3 py-2.5 text-slate-500 font-bold">Endpoint</th>
                <th className="text-left px-3 py-2.5 text-slate-500 font-bold hidden sm:table-cell">Description</th>
              </tr>
            </thead>
            <tbody>
              {[
                { method: 'POST',   color: 'text-emerald-600', path: '/auth/login',                  desc: 'Obtain JWT token' },
                { method: 'POST',   color: 'text-emerald-600', path: '/auth/refresh',                desc: 'Refresh access token' },
                { method: 'GET',    color: 'text-blue-600',    path: '/connections',                 desc: 'List all connections' },
                { method: 'POST',   color: 'text-emerald-600', path: '/connections',                 desc: 'Create connection' },
                { method: 'POST',   color: 'text-emerald-600', path: '/connections/{id}/test',       desc: 'Test connection liveness' },
                { method: 'GET',    color: 'text-blue-600',    path: '/pipelines',                   desc: 'List all pipelines' },
                { method: 'POST',   color: 'text-emerald-600', path: '/pipelines',                   desc: 'Create pipeline' },
                { method: 'POST',   color: 'text-emerald-600', path: '/pipelines/{id}/run',          desc: 'Trigger pipeline run' },
                { method: 'GET',    color: 'text-blue-600',    path: '/pipelines/{id}/history',      desc: 'Run history for pipeline' },
                { method: 'GET',    color: 'text-blue-600',    path: '/system/health',               desc: 'System health status' },
                { method: 'WS',     color: 'text-violet-600',  path: '/ai/ws/generate-pyspark-test', desc: 'AI script generation stream' },
              ].map(e => (
                <tr key={e.path + e.method} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className={`px-3 py-2.5 font-bold font-mono ${e.color}`}>{e.method}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-600">{e.path}</td>
                  <td className="px-3 py-2.5 text-slate-400 hidden sm:table-cell">{e.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Callout type="info">
        The full interactive API docs (Swagger UI) are available at <code className="text-blue-600">/docs</code> and the ReDoc version at <code className="text-blue-600">/redoc</code> when the backend is running.
      </Callout>

      <Section title="WebSocket — AI Script Generation">
        <CodeBlock language="javascript" code={`const ws = new WebSocket('ws://localhost:8000/api/v1/ai/ws/generate-pyspark-test');
ws.onopen = () => ws.send(JSON.stringify({
  source_connection_id: 1,
  target_connection_id: 2,
  source_table: "orders",
  target_table: "order_archive",
  prompt: "Validate row counts match"
}));
ws.onmessage = (e) => console.log(JSON.parse(e.data));`} />
      </Section>
    </div>
  ),

  /* ── Model Context Protocol (MCP v2) ─────────────────────────────────── */
  mcp: (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center border border-purple-200 dark:border-purple-800">
          <Cpu size={20} />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">Model Context Protocol (MCP v2)</h2>
          <p className="text-xs text-purple-600 dark:text-purple-400 font-semibold uppercase tracking-wider">Enterprise Agent Integration & Manual Testing</p>
        </div>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
        Dequa ETL includes a native <strong>MCP v2</strong> server that connects Cursor, Claude Desktop, VS Code, and autonomous AI agents directly to your data reconciliation engine with strict 5-tier RBAC, deterministic SHA-256 schema hash locks, and dry-run simulation gates.
      </p>

      <Section title="How to Test Manually (4 Options)">
        <div className="space-y-4">
          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-emerald-100 text-emerald-700 text-xs flex items-center justify-center font-bold">1</span>
              One-Command Interactive Test (Fastest — 5 Seconds)
            </h4>
            <p className="text-xs text-slate-500 mb-2">Executes all 9 reconciliation lifecycle steps sequentially against your live PostgreSQL instance with automated security gate verification.</p>
            <CodeBlock language="powershell" code={`python backend/scripts/manual_test_mcp.py`} />
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-blue-100 text-blue-700 text-xs flex items-center justify-center font-bold">2</span>
              Web Browser GUI via Official MCP Inspector
            </h4>
            <p className="text-xs text-slate-500 mb-2">Opens Anthropic's graphical MCP inspector in your web browser where you can inspect all 10 tools, fill out inputs, and test responses point-and-click.</p>
            <CodeBlock language="powershell" code={`cd backend\nnpx @modelcontextprotocol/inspector python -m app.mcp.cli`} />
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-purple-100 text-purple-700 text-xs flex items-center justify-center font-bold">3</span>
              Cursor IDE Native Tool Calling
            </h4>
            <p className="text-xs text-slate-500 mb-2">Open Cursor Settings (Ctrl + ,) ➔ Features ➔ MCP. Verify dequa-etl is active, then prompt in Cursor Chat (Ctrl + L):</p>
            <CodeBlock language="markdown" code={`@dequa-etl list connections for tenant 10\n@dequa-etl prepare a reconciliation strategy for orders_source and orders_target on connection 501 and 502\n@dequa-etl simulate and approve the strategy, then execute`} />
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-amber-100 text-amber-700 text-xs flex items-center justify-center font-bold">4</span>
              Python REPL Manual Execution
            </h4>
            <p className="text-xs text-slate-500 mb-2">Step through tool calls line-by-line directly in a Python terminal.</p>
            <CodeBlock language="python" code={`from app.mcp.server import dequa_list_connections, dequa_prepare_strategy, dequa_simulate_strategy, dequa_approve_strategy, dequa_execute_strategy\n\n# 1. Discover data connections\nprint(dequa_list_connections(tenant_id=10))\n\n# 2. Prepare strategy with SHA-256 schema hash\nstrat = dequa_prepare_strategy(source_connection_id=501, target_connection_id=502, source_table="products_source", target_table="products_target", tenant_id=10)\ns_id = strat["data"]["strategy_id"]\n\n# 3. Simulate (Dry-run forecast)\nprint(dequa_simulate_strategy(strategy_id=s_id, tenant_id=10))\n\n# 4. Formally Approve (Approver role)\nprint(dequa_approve_strategy(strategy_id=s_id, approved=True, tenant_id=10, role="approver"))\n\n# 5. Execute vectorized reconciliation\nprint(dequa_execute_strategy(strategy_id=s_id, approved=True, tenant_id=10, role="admin"))`} />
          </div>
        </div>
      </Section>

      <Section title="Registered Enterprise MCP Tools">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-2.5">Tool Name</th>
                <th className="p-2.5">Min Role</th>
                <th className="p-2.5">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.list_connections</td><td className="p-2.5">Viewer</td><td className="p-2.5">Lists tenant data connections</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.prepare_strategy</td><td className="p-2.5">Analyst</td><td className="p-2.5">Auto-maps 250+ columns & creates PENDING_SIMULATION strategy</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.simulate_strategy</td><td className="p-2.5">Analyst</td><td className="p-2.5">Pre-flight dry run forecasting memory, runtime, & key health</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.approve_strategy</td><td className="p-2.5">Approver</td><td className="p-2.5">Governance gate (blocks unsimulated strategies)</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.execute_strategy</td><td className="p-2.5">Admin</td><td className="p-2.5">Enforces hash lock & runs DuckDB in-memory reconciliation</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.get_strategy_history</td><td className="p-2.5">Viewer</td><td className="p-2.5">Retrieves immutable chronological audit trail</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.detect_schema_drift</td><td className="p-2.5">Viewer</td><td className="p-2.5">Detects live column additions, removals, or type changes</td></tr>
              <tr><td className="p-2.5 font-mono text-blue-600 dark:text-blue-400">dequa.get_telemetry</td><td className="p-2.5">Viewer</td><td className="p-2.5">Prometheus metrics (/metrics) & resident memory stats</td></tr>
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  ),

  /* ── Keyboard Shortcuts ───────────────────────────────────────────────── */
  shortcuts: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Keyboard Shortcuts</h2>
      <p className="text-sm text-slate-500 mb-6">Navigate and operate Dequa ETL faster with these keyboard shortcuts.</p>

      <Section title="Global Navigation">
        <div className="rounded-lg border border-slate-200 overflow-hidden p-4">
          {[
            { keys: ['Ctrl', 'K'],      desc: 'Open Global Search / Command Palette' },
            { keys: ['Esc'],            desc: 'Close modal, drawer, or overlay' },
            { keys: ['Ctrl', '/'],      desc: 'Open this documentation panel' },
          ].map((s, i) => <ShortcutRow key={i} {...s} />)}
        </div>
      </Section>

      <Section title="Pipeline Actions">
        <div className="rounded-lg border border-slate-200 overflow-hidden p-4">
          {[
            { keys: ['Ctrl', 'Enter'],  desc: 'Run selected pipeline / Submit form' },
            { keys: ['Ctrl', 'S'],      desc: 'Save current pipeline or connection form' },
            { keys: ['Ctrl', 'D'],      desc: 'Duplicate / Clone selected item' },
            { keys: ['Delete'],         desc: 'Delete selected assertion rule (in wizard)' },
          ].map((s, i) => <ShortcutRow key={i} {...s} />)}
        </div>
      </Section>

      <Section title="Dashboard">
        <div className="rounded-lg border border-slate-200 overflow-hidden p-4">
          {[
            { keys: ['R'],              desc: 'Refresh dashboard data' },
            { keys: ['1'],              desc: 'Switch to 7-day trend view' },
            { keys: ['2'],              desc: 'Switch to 30-day trend view' },
            { keys: ['3'],              desc: 'Switch to 90-day trend view' },
          ].map((s, i) => <ShortcutRow key={i} {...s} />)}
        </div>
      </Section>

      <Section title="AI Playground">
        <div className="rounded-lg border border-slate-200 overflow-hidden p-4">
          {[
            { keys: ['Shift', 'Enter'], desc: 'Send message to AI agent' },
            { keys: ['Ctrl', 'L'],      desc: 'Clear chat history' },
            { keys: ['Ctrl', 'C'],      desc: 'Copy generated script to clipboard' },
          ].map((s, i) => <ShortcutRow key={i} {...s} />)}
        </div>
      </Section>
    </div>
  ),

  /* ── FAQ ──────────────────────────────────────────────────────────────── */
  faq: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Frequently Asked Questions</h2>
      <p className="text-sm text-slate-500 mb-6">Common questions about Dequa ETL setup, configuration, and usage.</p>

      {[
        {
          q: 'What databases and data sources does Dequa ETL support?',
          a: 'PostgreSQL, MySQL, SQLite, Oracle, Snowflake, BigQuery, Databricks, Azure Synapse, Amazon Redshift, ClickHouse, MongoDB, Salesforce, HubSpot, Stripe, Shopify, Zendesk, GA4, Jira, ServiceNow, Google Sheets, CockroachDB, Apache Kafka, Amazon S3, Azure Blob, GCS, REST/GraphQL APIs, and dbt Core.',
        },
        {
          q: 'How does BI Validation and AI Auto-Query Generation work?',
          a: 'BI Validation reconciles Power BI, Tableau, Looker, or REST API metrics against Data Warehouse baselines. The AI Auto-Query Generator (Auto-Generate Query AI ✨) inspects live BI API payloads, detects dimension keys (like id or date), and synthesizes matching SQL baseline queries automatically.',
        },
        {
          q: 'What tools and platforms does Dequa integrate with?',
          a: 'Apache Airflow (DAG generation & webhooks), Amazon S3, Databricks (Delta Lake), Google Cloud (BigQuery/GCS), Jupyter Notebooks (%dequa magics), Microsoft Azure (Blob/Synapse), PostgreSQL, Snowflake, dbt Core/Cloud, Slack, Jira, and ServiceNow.',
        },
        {
          q: 'Do I need Ollama installed to use the AI Playground?',
          a: 'No. If Ollama is not running, the backend automatically falls back to a rule-based syntax compiler that generates valid Python test scripts without AI. For richer, context-aware scripts, install Ollama locally and pull a model (e.g. ollama pull mistral).',
        },
        {
          q: 'How are database passwords stored?',
          a: 'All passwords and connection secrets are encrypted using AES-256-GCM before storage. The encryption key is derived from your SECRET_KEY in the .env file. Passwords are never returned in API responses after the initial save.',
        },
        {
          q: 'Can I run Dequa ETL without Docker?',
          a: 'Yes. Start the backend with uvicorn backend.main:app --reload from the project root, and the frontend with npm run dev inside the frontend/ directory. Ensure Python 3.11+ and Node.js 18+ are installed.',
        },
        {
          q: 'How do I invite a new team member?',
          a: 'Navigate to User Management (admin only) → Invite User. Enter their email and role. They receive an activation email with a magic link. The link expires in 24 hours.',
        },
        {
          q: 'What is "Simulated Sandbox" mode?',
          a: 'When the FastAPI backend is unreachable, Dequa automatically switches to Simulated Sandbox mode. All UI interactions work with mock data so you can explore the interface. The yellow dot in the sidebar bottom indicates simulated mode. Click Retry to reconnect to the live backend.',
        },
        {
          q: 'How do I set up Airflow for scheduled runs?',
          a: 'Copy the DAGs from the airflow/ directory to your Airflow DAGs folder. Set the AIRFLOW_DEQUA_API_URL variable in Airflow to point to your Dequa backend. Enable the dequa_pipeline_runner DAG in the Airflow UI.',
        },
        {
          q: 'How do I export pipeline configurations?',
          a: 'In Validation Pipelines, click the Export button (download icon) on any pipeline. Choose JSON or YAML format. You can import these configs into other Dequa tenants or check them into version control.',
        },
        {
          q: 'What is the data retention period for validation history?',
          a: 'Default retention is 90 days. Configure the HISTORY_RETENTION_DAYS variable in your .env file. Records older than the retention period are compressed and archived — not deleted — and can be restored on request.',
        },
        {
          q: 'How do I reset the superadmin password if I am locked out?',
          a: 'Run the backend seeding command: python -m backend.scripts.reset_admin_password --email admin@dequa.local --password <new-password>. This bypasses the lockout mechanism and resets the password directly in the database.',
        },
      ].map((item, i) => <FaqItem key={i} q={item.q} a={item.a} />)}
    </div>
  ),

  /* ── Troubleshooting ──────────────────────────────────────────────────── */
  troubleshooting: (
    <div>
      <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mb-2">Troubleshooting</h2>
      <p className="text-sm text-slate-500 mb-6">Common issues and how to resolve them.</p>

      <Section title="Backend / API Issues">
        <div className="space-y-3">
          {[
            {
              title: 'Backend shows "Simulated Sandbox" — cannot connect to FastAPI',
              steps: [
                'Ensure the backend is running: docker-compose up backend or uvicorn backend.main:app',
                'Check port 8000 is not blocked: curl http://localhost:8000/health',
                'Verify VITE_API_BASE_URL in frontend/.env points to the correct host/port',
                'Check browser console for CORS errors — ensure BACKEND_CORS_ORIGINS includes your frontend URL',
              ],
            },
            {
              title: 'Database connection test fails',
              steps: [
                'Confirm the host/port is reachable from the Dequa server (not just from your machine)',
                'For Docker setups, use the Docker service name as host (e.g. postgres instead of localhost)',
                'Check firewall rules — Dequa backend needs outbound access to the database port',
                'For SSH tunnels: verify the SSH key is in PEM format and the SSH user has permission to forward ports',
              ],
            },
            {
              title: 'Pipeline runs but shows 0 rows processed',
              steps: [
                'Open the run log (click the run in Validation History) and check for SELECT query errors',
                'Verify the selected table exists in the schema and is accessible with the connection credentials',
                'Check that the primary key column is correctly configured — mismatched keys cause empty result sets',
              ],
            },
          ].map((issue, i) => (
            <div key={i} className="p-4 rounded-lg bg-amber-50 border border-amber-200">
              <p className="text-sm font-semibold text-amber-800 mb-2 flex items-start gap-2">
                <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                {issue.title}
              </p>
              <ol className="space-y-1">
                {issue.steps.map((s, j) => (
                  <li key={j} className="flex gap-2 text-xs text-amber-700">
                    <span className="text-amber-400 shrink-0 font-semibold">{j + 1}.</span> {s}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Section>

      <Section title="AI Playground Issues">
        <div className="space-y-3">
          {[
            {
              title: 'AI generates empty or invalid scripts',
              steps: [
                'Check System Health — verify Ollama status shows "healthy"',
                'Ensure Ollama has a model pulled: ollama pull mistral',
                'Try a simpler prompt first: "Validate row counts match between source and target"',
                'If Ollama is unavailable, the fallback compiler requires at least one source and target table selected',
              ],
            },
            {
              title: 'WebSocket connection drops during script generation',
              steps: [
                'Check your network proxy/firewall allows WebSocket connections (ws:// or wss://)',
                'Look for "WebSocket connection closed" errors in browser DevTools > Network > WS',
                'Increase the server WS_TIMEOUT in .env (default: 120s). Long Ollama generations can exceed this.',
              ],
            },
          ].map((issue, i) => (
            <div key={i} className="p-4 rounded-lg bg-amber-50 border border-amber-200">
              <p className="text-sm font-semibold text-amber-800 mb-2 flex items-start gap-2">
                <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                {issue.title}
              </p>
              <ol className="space-y-1">
                {issue.steps.map((s, j) => (
                  <li key={j} className="flex gap-2 text-xs text-amber-700">
                    <span className="text-amber-400 shrink-0 font-semibold">{j + 1}.</span> {s}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Getting Support">
        <div className="p-4 rounded-lg bg-blue-50 border border-blue-200">
          <p className="text-xs text-blue-700 leading-relaxed mb-3">
            If you cannot resolve an issue, collect the following before reaching out:
          </p>
          <ul className="text-xs text-blue-800 space-y-1 list-disc list-inside">
            <li>Browser console errors (F12 → Console tab)</li>
            <li>Backend logs: <code className="text-blue-600">docker-compose logs backend --tail=100</code></li>
            <li>The error message from the Uncaught System Exception dialog (if shown)</li>
            <li>Your Dequa version: visible in System Health → About</li>
          </ul>
        </div>
      </Section>
    </div>
  ),

  /* ── Data Catalog ─────────────────────────────────────────────────────── */
  catalog: (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
          <BookMarked size={24} className="text-emerald-600" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Data Catalog</h2>
          <p className="text-sm text-slate-500 mt-0.5">Business glossary, schema introspection, PII governance and field lineage in one place.</p>
        </div>
      </div>

      <Callout type="tip">
        The Data Catalog has two tabs: <strong>Business Glossary</strong> for managing semantic term definitions and column mappings, and <strong>Schema & PII Introspector</strong> for live schema exploration and PII classification overrides.
      </Callout>

      {/* ── Business Glossary ── */}
      <Section title="Business Glossary">
        <p className="text-xs text-slate-500 leading-relaxed mb-4">
          The Business Glossary is your organisation's central registry of data terms. Each term maps a business concept (e.g. "Gross Transaction Amount") to one or more physical columns across any number of connections.
        </p>

        <FeatureRow icon={Search} title="Search & Category Filter Pills" color="text-blue-500"
          desc="Type in the search bar to filter by term name, description, table, column name, or PII tag. Use the colour-coded category pills (All · Financial · PII · Customer · Core) to narrow results. Each pill shows a live item count that updates as terms are created or deleted." />
        <FeatureRow icon={BookMarked} title="Term Cards" color="text-emerald-500"
          desc="Each card shows the term name, category badge, description, and a summary of all mapped columns with their connection, table.column path, health status and PII tag. Click a card to load the full detail sidebar on the right." />
        <FeatureRow icon={GitBranch} title="Detail Sidebar & Lineage Flow" color="text-indigo-500"
          desc="The sidebar shows the full term description, an SVG lineage diagram (when two or more mappings exist), and an expanded endpoint card for every mapped column including owner and last-verified timestamp." />
      </Section>

      <Section title="Creating & Editing Terms">
        <StepCard step={1} title='Click "+ Create Term"'>
          The button is in the top-right of the glossary toolbar. A full-page modal opens over the rest of the UI.
        </StepCard>
        <StepCard step={2} title="Fill in the term details">
          Enter a <strong>Term Name</strong> (required), choose a <strong>Category</strong> (Financial, PII, Customer, or Core), and write a <strong>Description</strong> explaining the business meaning.
        </StepCard>
        <StepCard step={3} title="Add Mapped Column rows">
          Click <strong>+ Add Row</strong> under "Mapped Columns". For each row: select the source <strong>Connection</strong> from the dropdown, type the <strong>Table</strong> and <strong>Column</strong> names, set an <strong>Owner</strong>, choose the <strong>Health</strong> state (Healthy / Drift Warning / Failing), and set the <strong>Last Verified</strong> timestamp.
        </StepCard>
        <StepCard step={4} title='Click "Create Term"'>
          The term is saved immediately and appears in the glossary list. It is also persisted to <code className="text-blue-600">localStorage</code> so it survives page reloads.
        </StepCard>

        <Callout type="info">
          To <strong>edit</strong> a term, click the pencil icon on the card or in the detail sidebar. The same modal opens pre-populated with existing values. Click <strong>Save Changes</strong> when done. To <strong>delete</strong>, click the trash icon — the term is removed immediately from both the list and localStorage.
        </Callout>
      </Section>

      <Section title="SVG Data Lineage Flow">
        <p className="text-xs text-slate-500 leading-relaxed mb-4">
          When a term has <strong>two or more mapped columns</strong>, the detail sidebar renders an interactive SVG lineage diagram. The first mapping is treated as the <em>source</em> node; all subsequent mappings are <em>target</em> nodes.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse mb-3">
            <thead>
              <tr className="bg-slate-50 border border-slate-200 text-slate-500 text-[10px] uppercase font-bold">
                <th className="px-3 py-2 text-left">Health State</th>
                <th className="px-3 py-2 text-left">Curve Colour</th>
                <th className="px-3 py-2 text-left">Animation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 border border-slate-200">
              {[
                ['Healthy',      '#10b981 Emerald', 'Solid line — no animation'],
                ['Drift Warning','#f59e0b Amber',   'Dashed "marching ants" — data drift detected'],
                ['Failing',      '#f43f5e Rose',    'Dashed "marching ants" — pipeline failure'],
              ].map(([state, color, anim]) => (
                <tr key={state} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="px-3 py-2 font-semibold text-slate-700">{state}</td>
                  <td className="px-3 py-2 text-slate-500">{color}</td>
                  <td className="px-3 py-2 text-slate-500">{anim}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Callout type="tip">
          Add a second mapped column to a term (e.g. a source Bronze table and a target Gold table) to see the lineage curve appear automatically.
        </Callout>
      </Section>

      {/* ── Schema & PII Introspector ── */}
      <Section title="Schema & PII Introspector">
        <p className="text-xs text-slate-500 leading-relaxed mb-4">
          Switch to the <strong>Schema & PII Introspector</strong> tab to browse live schema metadata from any configured connection and override PII classifications at the column level.
        </p>

        <StepCard step={1} title="Select a Connection">
          Choose any active connection from the left-hand "Connection Source" dropdown. Dequa will immediately fetch the list of available tables.
        </StepCard>
        <StepCard step={2} title="Select a Table">
          Pick a table from the "Table Name" dropdown. Dequa runs automatic PII detection and returns column metadata with inferred tags.
        </StepCard>
        <StepCard step={3} title="Review auto-detected PII tags">
          The schema table shows every column with its inferred PII tag (EMAIL, SSN, PHONE, CREDIT_CARD, DEMOGRAPHIC, FINANCIAL, or None). Use the inline dropdown to override any tag manually.
        </StepCard>
        <StepCard step={4} title="Profile a column">
          Click <strong>Profile</strong> next to any column to open the Column Profile Drawer with deep statistics.
        </StepCard>
      </Section>

      <Section title="PII Classification Overrides">
        <FeatureRow icon={Shield} title="Override Any PII Tag" color="text-purple-500"
          desc='Each column in the schema table has an inline dropdown listing all supported tag types: None, EMAIL, SSN, PHONE, CREDIT_CARD, DEMOGRAPHIC, FINANCIAL. Changing the value immediately updates the badge colour and saves the override to localStorage.' />
        <FeatureRow icon={RefreshCw} title="Rescan Schema" color="text-blue-500"
          desc='Click "Rescan Schema" in the top-right of the introspector to re-fetch fresh metadata from the database. A skeleton shimmer loader is shown during extraction. Previously saved overrides are preserved — only newly detected tags are updated.' />

        <Callout type="warn">
          PII overrides are stored per-connection per-table in <code>localStorage</code> using the key pattern <code>dequa_pii_overrides_&#123;connId&#125;_&#123;table&#125;</code>. Clearing browser storage will reset all overrides to the auto-detected values.
        </Callout>

        <p className="text-xs font-semibold text-slate-600 mt-4 mb-2">Supported PII Tag Types</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[
            ['EMAIL',       'Email addresses — hash masking recommended'],
            ['SSN',         'US Social Security Numbers — HIPAA/CCPA restricted'],
            ['PHONE',       'Phone numbers — partial mask (last 4 digits)'],
            ['CREDIT_CARD', 'Card PANs — PCI-DSS tokenization required'],
            ['DEMOGRAPHIC', 'Name, gender, ethnicity — GDPR sensitive'],
            ['FINANCIAL',   'Salary, revenue, account balances'],
          ].map(([tag, desc]) => (
            <div key={tag} className="flex gap-2 p-2.5 rounded-lg bg-purple-50 border border-purple-100">
              <Shield size={12} className="text-purple-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-bold text-purple-700 uppercase tracking-wider">{tag}</p>
                <p className="text-[10px] text-purple-600 mt-0.5">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Column Profile Drawer">
        <p className="text-xs text-slate-500 leading-relaxed mb-4">
          Clicking <strong>Profile</strong> on any column opens a slide-over drawer from the right. It fetches statistics from <code className="text-blue-600">apiService.getColumnProfile</code> and displays a rich profiling report.
        </p>
        <FeatureRow icon={Activity} title="Statistics Cards" color="text-blue-500"
          desc="Displays Total Rows, Distinct Count, Null Count, Null %, Min, Max, Avg, and Data Type in a 2-column card grid. Null % above 5% is highlighted in amber as a data quality signal." />
        <FeatureRow icon={Layers} title="Top Value Distribution" color="text-indigo-500"
          desc="For categorical (VARCHAR) columns, a bar chart shows the top distinct values and their occurrence counts as animated progress bars — scaled relative to the most frequent value." />
        <FeatureRow icon={Shield} title="Governance Recommendations" color="text-purple-500"
          desc="If the column name matches a known PII pattern (e.g. 'email', 'ssn', 'phone', 'credit'), the drawer surfaces an automated masking policy suggestion such as SHA-256 hashing, PCI-DSS tokenization, or partial redaction." />

        <Callout type="info">
          The drawer is non-blocking — you can close it with the × button or by clicking the backdrop, then open a different column's profile immediately.
        </Callout>
      </Section>

      <Section title="Data Persistence">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border border-slate-200 text-slate-500 text-[10px] uppercase font-bold">
                <th className="px-3 py-2 text-left">localStorage Key</th>
                <th className="px-3 py-2 text-left">What Is Stored</th>
                <th className="px-3 py-2 text-left">Reset Method</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 border border-slate-200">
              {[
                ['dequa_glossary_terms', 'All glossary terms including custom ones created in-app', 'Delete the key or clear site data'],
                ['dequa_pii_overrides_{connId}_{table}', 'Manual PII tag overrides per connection and table', 'Rescan Schema resets auto-tags; clear browser storage resets overrides'],
              ].map(([key, stored, reset]) => (
                <tr key={key} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="px-3 py-2 font-mono text-[10px] text-blue-700 bg-blue-50/40">{key}</td>
                  <td className="px-3 py-2 text-slate-500">{stored}</td>
                  <td className="px-3 py-2 text-slate-500">{reset}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  ),
  support: (
    <SupportSection />
  ),
  legal: (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="h-12 w-12 rounded-2xl bg-slate-50 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <FileText size={24} className="text-slate-600 dark:text-slate-400" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">Legal Agreements & Compliance</h2>
          <p className="text-xs text-slate-500 font-semibold tracking-wider uppercase mt-0.5">Terms, Policies, and Security Standards</p>
        </div>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
        Please review our standard legal documents, including our Terms of Service, Privacy Policy,
        Service Level Agreement (SLA), and Data Processing Agreement (DPA). These documents define
        our compliance with GDPR, CCPA, and the India DPDP Act.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-900/50 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-base">📜</span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-200">Terms of Service (ToS)</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Covers usage terms, subscription billing, licensing grants for SaaS and local on-premise keys, and limitations of liability.
          </p>
          <a
            href="file:///d:/AI-Agent/etl_agent_saas/docs/legal/TERMS_OF_SERVICE.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 font-semibold pt-1"
          >
            Open Terms of Service <ExternalLink size={12} />
          </a>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-900/50 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-base">📋</span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-200">Terms of Service (ToS)</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Covers usage terms, subscription billing, licensing grants for SaaS and local on-premise keys, and limitations of liability.
          </p>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-600 dark:text-slate-300">
            Available in repository root under <code className="text-blue-600 dark:text-blue-400">docs/legal/TERMS_OF_SERVICE.md</code>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-900/50 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-base">🔒</span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-200">Privacy Policy</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Details cookie consent practices, AES-256 database credential encryption, and compliance with GDPR, CCPA, and the India DPDP Act.
          </p>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-600 dark:text-slate-300">
            Available in repository root under <code className="text-blue-600 dark:text-blue-400">docs/legal/PRIVACY_POLICY.md</code>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-900/50 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-base">📈</span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-200">Service Level Agreement (SLA)</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Guarantees 99.9% monthly uptime availability, outlines billing credits, and defines support response times (e.g. 1-hour critical response).
          </p>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-600 dark:text-slate-300">
            Available in repository root under <code className="text-blue-600 dark:text-blue-400">docs/legal/SERVICE_LEVEL_AGREEMENT.md</code>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-5 bg-white dark:bg-slate-900/50 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-base">💼</span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-200">Data Processing Agreement (DPA)</h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Defines the processor/controller obligations for handling personal records, subprocessor registry, and technical security controls.
          </p>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-[11px] text-slate-600 dark:text-slate-300">
            Available in repository root under <code className="text-blue-600 dark:text-blue-400">docs/legal/DATA_PROCESSING_AGREEMENT.md</code>
          </div>
        </div>
      </div>
    </div>
  ),

  /* ── Workflow Orchestration ────────────────────────────────────────────── */
  'orchestration': (
    <div>
      <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">Workflow Orchestration</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
        Build, execute, and monitor declarative DAG (Directed Acyclic Graph) pipelines. Chain together CDC streaming, data validation checks, dbt models, SQL tasks, and Reverse ETL syncs with dependency resolution and automated cron schedules.
      </p>

      <Section title="Overview & Architecture">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
          Dequa Orchestration uses a declarative YAML DAG engine powered by topological sort algorithms and APScheduler. It coordinates complex multi-step data pipelines across heterogeneous databases and SaaS tools.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <FeatureRow icon={Workflow} title="Declarative YAML DAGs" desc="Define nodes, upstream/downstream dependencies, retry policies, and timeouts." color="text-indigo-500" />
          <FeatureRow icon={CalendarClock} title="Cron & Trigger Scheduling" desc="Run on recurring cron patterns or trigger ad-hoc via REST API." color="text-blue-500" />
          <FeatureRow icon={Activity} title="Execution Logs & Runs" desc="Inspect step-by-step task logs, duration, error stacks, and artifacts." color="text-emerald-500" />
          <FeatureRow icon={Shield} title="Automatic Failure Halting" desc="Prevent downstream corruption when upstream assertions or contracts fail." color="text-rose-500" />
        </div>
      </Section>

      <Section title="Sample Workflow YAML Definition">
        <CodeBlock language="yaml" code={`name: daily_finance_reconciliation
version: 1
description: Reconciles PostgreSQL transactions with BigQuery and pushes to CRM
schedule_cron: "0 2 * * *"
nodes:
  - id: cdc_ingest
    name: Ingest Orders CDC Stream
    type: cdc_sync
    config:
      connector_id: 1
      timeout_seconds: 300
    dependencies: []

  - id: validate_contract
    name: Validate Gold Contract
    type: validation
    config:
      contract_id: 2
      strict_mode: true
    dependencies:
      - cdc_ingest

  - id: reverse_etl_sync
    name: Sync High-Value Customers to CRM
    type: reverse_etl
    config:
      sync_id: 4
      batch_size: 250
    dependencies:
      - validate_contract`} />
      </Section>
    </div>
  ),

  /* ── CDC Connectors ─────────────────────────────────────────────────────── */
  'cdc': (
    <div>
      <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">Change Data Capture (CDC)</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
        Capture row-level database changes in real-time from PostgreSQL, MySQL, and Oracle using Debezium and Apache Kafka Connect with zero polling overhead.
      </p>

      <Section title="Key Capabilities">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <FeatureRow icon={Activity} title="Debezium Engine" desc="Read database transaction logs (WAL/binlog) with minimal source database load." color="text-teal-500" />
          <FeatureRow icon={Database} title="Table Filtering & Routing" desc="Whitelist specific schemas and tables to replicate into targeted Kafka topics." color="text-indigo-500" />
          <FeatureRow icon={RefreshCw} title="Snapshot + Streaming" desc="Perform initial full baseline snapshot followed by uninterrupted change streaming." color="text-blue-500" />
          <FeatureRow icon={Shield} title="Health & Lag Monitoring" desc="Monitor connector status, consumer lag, and automatic restart on crash." color="text-amber-500" />
        </div>
      </Section>

      <Section title="PostgreSQL Configuration">
        <Callout type="info">
          Ensure your PostgreSQL instance has <code>wal_level = logical</code> enabled in <code>postgresql.conf</code> and appropriate replication permissions granted.
        </Callout>
      </Section>
    </div>
  ),

  /* ── Schema Registry ───────────────────────────────────────────────────── */
  'schema-registry': (
    <div>
      <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">Schema Registry</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
        Centralized schema catalog and evolution manager for streaming topics. Register schemas, track version diffs, and enforce compatibility rules across event producers and consumers.
      </p>

      <Section title="Supported Schema Formats">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <FeatureRow icon={Code2} title="Apache Avro" desc="Binary serialization with schema evolution." color="text-blue-500" />
          <FeatureRow icon={FileText} title="JSON Schema" desc="Standardized JSON validation definitions." color="text-amber-500" />
          <FeatureRow icon={Cpu} title="Protocol Buffers" desc="Google Protobuf streaming schemas." color="text-purple-500" />
        </div>
      </Section>

      <Section title="Compatibility Modes">
        <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <strong className="text-slate-800 dark:text-slate-100">BACKWARD (Default):</strong> Consumers with new schema can read data produced with previous schema.
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <strong className="text-slate-800 dark:text-slate-100">FORWARD:</strong> Consumers with previous schema can read data produced with new schema.
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <strong className="text-slate-800 dark:text-slate-100">FULL:</strong> Both backward and forward compatibility guaranteed.
          </div>
        </div>
      </Section>
    </div>
  ),

  /* ── Data Contracts ────────────────────────────────────────────────────── */
  'data-contracts': (
    <div>
      <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">Data Contracts & SLA Enforcers</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
        Establish formal, machine-readable contracts between data producers and consumers. Define column schema specifications, freshness SLAs, nullability constraints, and breaking change policies.
      </p>

      <Section title="Contract Lifecycle">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <StepCard step={1} title="Draft">Author schema specification, freshness threshold (e.g. 24h), and SLA owner.</StepCard>
          <StepCard step={2} title="Active">Enforce against live database tables; breaches trigger alert webhooks.</StepCard>
          <StepCard step={3} title="Deprecated">Retire versioned contracts with an audit trail and reason code.</StepCard>
        </div>
      </Section>

      <Section title="Breaking Change Policies">
        <Callout type="warn">
          <strong>BLOCK Policy:</strong> Automatically halts downstream ingestion or transformation if an unexpected column deletion or data type mismatch violates the active contract.
        </Callout>
      </Section>
    </div>
  ),

  /* ── Reverse ETL ───────────────────────────────────────────────────────── */
  'reverse-etl': (
    <div>
      <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">Reverse ETL</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
        Sync transformed, reconciled warehouse models back into operational business tools (HubSpot, Salesforce, webhook endpoints, and external databases).
      </p>

      <Section title="Capabilities">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <FeatureRow icon={Database} title="SQL Source Queries" desc="Extract enriched metrics using arbitrary SQL queries with incremental cursor timestamps." color="text-indigo-500" />
          <FeatureRow icon={Zap} title="Flexible Destinations" desc="Deliver batches via REST Webhooks, PostgreSQL, MySQL, or cloud endpoints." color="text-emerald-500" />
          <FeatureRow icon={Layers} title="Custom Field Mappings" desc="Map source database columns directly to destination JSON schema keys." color="text-blue-500" />
          <FeatureRow icon={Activity} title="Execution Logs & Auditing" desc="Track success counts, failed records, and retry failed batches automatically." color="text-amber-500" />
        </div>
      </Section>
    </div>
  ),
};

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
═══════════════════════════════════════════════════════════════════════════ */
interface DocumentationProps {
  currentUser?: { email: string; role: string };
}

export const Documentation: React.FC<DocumentationProps> = () => {
  const [active, setActive] = useState<DocSection>('overview');
  const [search, setSearch] = useState('');
  const [navOpen, setNavOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const groups = Array.from(new Set(NAV_ITEMS.map(n => n.group)));
  const filtered = search.trim()
    ? NAV_ITEMS.filter(n => n.label.toLowerCase().includes(search.toLowerCase()))
    : NAV_ITEMS;

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [active]);

  const handleNav = (id: DocSection) => {
    setActive(id);
    setNavOpen(false);
  };

  return (
    <>
    <div className="flex w-full h-full min-h-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">

      {/* ── Mobile nav overlay ── */}
      {navOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-sm md:hidden" onClick={() => setNavOpen(false)} />
      )}

      {/* ── Left Nav ── */}
      <aside className={`
        fixed md:relative inset-y-0 left-0 z-[80]
        w-64 flex flex-col border-r border-slate-200 dark:border-slate-800 shrink-0
        bg-slate-50 dark:bg-slate-900
        transition-transform duration-300
        ${navOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        {/* Sidebar Header */}
        <div
          className="p-4 border-b border-slate-200 shrink-0 docs-sidebar-header"
        >
          <div className="flex items-center gap-2.5 mb-3">
            <div
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 docs-sidebar-header-icon"
            >
              <BookOpen size={14} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-sm font-extrabold text-slate-800 dark:text-slate-100 block leading-tight">Documentation</span>
              <span className="text-[10px] text-slate-500">Guides &amp; references</span>
            </div>
            <button className="md:hidden p-1 rounded-lg hover:bg-white dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors" onClick={() => setNavOpen(false)}>
              <ChevronLeft size={16} />
            </button>
          </div>
          <div className="relative">
            <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search docs..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {search.trim() ? (
            filtered.length > 0 ? filtered.map(item => {
              const Icon = item.icon;
              return (
                <button key={item.id} onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                    active === item.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}>
                  <Icon size={13} className="shrink-0" />
                  {item.label}
                </button>
              );
            }) : (
              <p className="text-xs text-slate-400 px-3 py-2">No results found</p>
            )
          ) : (
            groups.map(group => (
              <div key={group} className="mb-1">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 py-1.5 mt-3">{group}</p>
                {NAV_ITEMS.filter(n => n.group === group).map(item => {
                  const Icon = item.icon;
                  return (
                    <button key={item.id} onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all ${
                        active === item.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}>
                      <Icon size={13} className="shrink-0" />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                          active === item.id
                            ? 'bg-white/20 text-white'
                            : 'bg-blue-100 text-blue-600'
                        }`}>{item.badge}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </nav>
      </aside>

      {/* ── Content ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Content top bar */}
        <div
          className="h-12 flex items-center gap-3 px-4 md:px-6 border-b border-slate-200 shrink-0 docs-content-header"
        >
          <button className="md:hidden p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-all" onClick={() => setNavOpen(true)}>
            <BookOpen size={14} />
          </button>
          {/* Breadcrumb */}
          <div className="flex items-center gap-1.5 text-[11px] font-medium">
            <span className="text-slate-400">Docs</span>
            <ChevronRight size={12} className="text-slate-300" />
            <span className="text-slate-700 font-semibold">{NAV_ITEMS.find(n => n.id === active)?.label ?? active}</span>
          </div>
          {/* P11-2: Copilot toggle */}
          <button
            onClick={() => setCopilotOpen(o => !o)}
            className="flex items-center gap-1.5 ml-3 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm"
          >
            <Sparkles size={12} />
            Ask Copilot
          </button>

          {/* Prev / Next */}
          <div className="ml-2 flex items-center gap-1">
            {(() => {
              const idx = NAV_ITEMS.findIndex(n => n.id === active);
              const prev = NAV_ITEMS[idx - 1];
              const next = NAV_ITEMS[idx + 1];
              return <>
                {prev && (
                  <button onClick={() => handleNav(prev.id)} title={prev.label}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-all border border-slate-200">
                    <ChevronLeft size={13} />
                  </button>
                )}
                {next && (
                  <button onClick={() => handleNav(next.id)} title={next.label}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-600 transition-all border border-slate-200">
                    <ChevronRight size={13} />
                  </button>
                )}
              </>;
            })()}
          </div>
        </div>

        {/* Scrollable content */}
        <div ref={contentRef} className="flex-1 overflow-y-auto p-6 md:p-8 max-w-4xl mx-auto w-full">
          {CONTENT[active]}

          {/* Next page navigation */}
          {(() => {
            const idx = NAV_ITEMS.findIndex(n => n.id === active);
            const next = NAV_ITEMS[idx + 1];
            if (!next) return null;
            const Icon = next.icon;
            return (
              <div className="mt-10 pt-6 border-t border-slate-200">
                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mb-2">Next</p>
                <button onClick={() => handleNav(next.id)}
                  className="flex items-center gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 hover:bg-blue-50 hover:border-blue-300 transition-all group w-full text-left">
                  <Icon size={16} className="text-blue-500 shrink-0" />
                  <span className="text-sm font-semibold text-slate-700 group-hover:text-blue-600 transition-colors">{next.label}</span>
                  <ArrowRight size={14} className="ml-auto text-slate-400 group-hover:text-blue-500 transition-all" />
                </button>
              </div>
            );
          })()}
        </div>
      </div>
    </div>

    {/* P11-2: RAG Documentation Copilot */}
    {copilotOpen && <RagCopilot onClose={() => setCopilotOpen(false)} />}
    </>
  );
};
