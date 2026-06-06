import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Search, X, Layers, Database, Activity, Bell, ArrowRight, Zap,
  LayoutDashboard, MessageSquare, FileCheck, GitBranch, CalendarClock,
  BookOpen, Sun, Settings, Play, Bot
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

const COMMANDS = [
  { id: 'goto-dashboard', name: 'Go to Dashboard', subtitle: 'Navigate to reconciliation dashboard', category: 'Navigation', icon: 'LayoutDashboard', tab: 'dashboard' },
  { id: 'goto-playground', name: 'Go to AI Studio', subtitle: 'Navigate to AI Playground code helper', category: 'Navigation', icon: 'MessageSquare', tab: 'playground' },
  { id: 'goto-history', name: 'Go to Validation Runs', subtitle: 'Navigate to history audit list', category: 'Navigation', icon: 'FileCheck', tab: 'history' },
  { id: 'goto-connections', name: 'Go to Connections', subtitle: 'Navigate to connections page', category: 'Navigation', icon: 'Database', tab: 'connections' },
  { id: 'goto-pipelines', name: 'Go to Pipelines', subtitle: 'Navigate to pipeline configurations', category: 'Navigation', icon: 'Layers', tab: 'pipelines' },
  { id: 'goto-lineage', name: 'Go to Data Lineage', subtitle: 'Navigate to column lineage graph', category: 'Navigation', icon: 'GitBranch', tab: 'lineage' },
  { id: 'goto-alerts', name: 'Go to Alerts & Webhooks', subtitle: 'Navigate to alert configuration settings', category: 'Navigation', icon: 'Bell', tab: 'alerts' },
  { id: 'goto-reports', name: 'Go to Scheduled Reports', subtitle: 'Navigate to scheduled email reports list', category: 'Navigation', icon: 'CalendarClock', tab: 'reports' },
  { id: 'goto-health', name: 'Go to System Health', subtitle: 'Navigate to service & logs monitor', category: 'Navigation', icon: 'Activity', tab: 'health' },
  { id: 'goto-agents', name: 'Go to AI Agent Builder', subtitle: 'Navigate to custom AI personas page', category: 'Navigation', icon: 'Bot', tab: 'agents' },
  { id: 'goto-docs', name: 'Go to Documentation', subtitle: 'Open guides and API reference manuals', category: 'Navigation', icon: 'BookOpen', tab: 'docs' },
  
  // Actions
  { id: 'action-theme', name: 'Toggle Light/Dark Theme', subtitle: 'Switch color modes matching system/preference', category: 'Actions', icon: 'Sun', event: 'aegis:toggle-theme' },
  { id: 'action-changelog', name: 'Open Release Notes', subtitle: 'View latest changes in the Aegis v1.1.0 update', category: 'Actions', icon: 'Zap', event: 'aegis:show-changelog' },
  { id: 'action-onboarding', name: 'Restart Setup Tour', subtitle: 'Re-run the step-by-step tour guide onboarding wizard', category: 'Actions', icon: 'Settings', event: 'aegis:show-onboarding' },
  { id: 'action-run-all', name: 'Run All Active Pipelines', subtitle: 'Trigger execution of all configured data pipelines', category: 'Actions', icon: 'Play', event: 'aegis:trigger-all-pipelines' },
  { id: 'action-create-connection', name: 'Create New Connection', subtitle: 'Configure and add a new database connection source', category: 'Actions', icon: 'Database', event: 'aegis:create-connection' },
  { id: 'action-create-pipeline', name: 'Create New Pipeline', subtitle: 'Launch the wizard to build a new validation pipeline', category: 'Actions', icon: 'Layers', event: 'aegis:create-pipeline' },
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
    const q = query.startsWith('>') ? query.slice(1).trim() : query.trim();
    if (!q) return true;
    return (
      cmd.name.toLowerCase().includes(q.toLowerCase()) ||
      cmd.subtitle.toLowerCase().includes(q.toLowerCase()) ||
      cmd.category.toLowerCase().includes(q.toLowerCase())
    );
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
        if (result.event === 'aegis:create-connection') {
          onNavigate('connections');
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent(result.event!));
          }, 100);
        } else if (result.event === 'aegis:create-pipeline') {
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
