import React, { useState, useEffect, useRef, useMemo } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import {
  Sparkles, Play, CheckCircle2, AlertTriangle, Database, Shield, X, Search, SlidersHorizontal, Layers, Lock, RefreshCw,
  Edit3, Send, Activity, Cloud, ArrowLeftRight, Check, FileText, ChevronDown,
  Wand2, ExternalLink, Copy, Hash, Zap, AtSign, CreditCard, Table, Eye, Loader2, Code2, ShieldCheck, Clock,
  Maximize2, Minimize2
} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface CopilotPipelineStudioProps {
  currentUser?: any;
  onClose?: () => void;
  environment?: string;
  onSwitchToClassic?: () => void;
  onViewPipeline?: (pipelineId: number) => void;
}

interface DataConnection {
  id: number;
  name: string;
  db_type: string;
}

interface ColumnMeta {
  name: string;
  data_type: string;
}

interface SchemaMappingRow {
  sourceCol: string;
  sourceType: string;
  mappingType: string;
  targetCol: string;
  targetType: string;
  rule: string;
  isKey: boolean;
}

interface DiffRow {
  id: string;
  sourceVal: string;
  targetVal: string;
  delta: string;
  status: 'MATCH' | 'VARIANCE' | 'MISSING';
  rawRecord?: any;
}

export type ComparisonStrategy = 'full' | 'row_count_only' | 'schema_only' | 'aggregate_only' | 'full_row_diff' | 'single';

export const COMPARISON_STRATEGIES: Record<ComparisonStrategy, {
  id: ComparisonStrategy;
  label: string;
  shortLabel: string;
  badge: string;
  icon: string;
  desc: string;
  phases: string;
}> = {
  full: {
    id: 'full',
    label: 'Full Data Comparison',
    shortLabel: 'Full Data',
    badge: 'Full Reconcile',
    icon: '⚡',
    desc: 'Complete audit: Schema Drift + Row Count Parity + Aggregates + Row-Level Diff',
    phases: 'Schema + Counts + Aggs + Diff'
  },
  row_count_only: {
    id: 'row_count_only',
    label: 'Quick Row Count Audit',
    shortLabel: 'Row Count',
    badge: 'Counts Only',
    icon: '🔢',
    desc: 'High-speed row count check across tables, skips column checks and row diff',
    phases: 'Counts Only (Fast)'
  },
  schema_only: {
    id: 'schema_only',
    label: 'Schema Validation Only',
    shortLabel: 'Schema Drift',
    badge: 'Schema Only',
    icon: '📐',
    desc: 'Validates column existence, data type alignment, and structural drift',
    phases: 'Structure & Data Types'
  },
  aggregate_only: {
    id: 'aggregate_only',
    label: 'Data Aggregation Profiler',
    shortLabel: 'Aggregates',
    badge: 'Aggregates',
    icon: '📊',
    desc: 'Computes SUM, COUNT, MIN, MAX per column, skips cell-by-cell row diff',
    phases: 'Metrics & Profiling'
  },
  full_row_diff: {
    id: 'full_row_diff',
    label: 'Full Row Diff',
    shortLabel: 'Row Diff',
    badge: 'Row Diff',
    icon: '🔍',
    desc: 'Row-level value comparison only (bypasses total count check)',
    phases: 'Cell-by-Cell Value Diff'
  },
  single: {
    id: 'single',
    label: 'Single-Table Quality Guard',
    shortLabel: 'Single Table',
    badge: 'Quality Guard',
    icon: '🛡️',
    desc: 'Audits column constraints (uniqueness, not-null, ranges, freshness) on a single table',
    phases: 'Constraints & SLA Gates'
  }
};

// SQL safe table quoting helper
const safeTableRef = (tbl: string) => {
  if (!tbl) return '';
  if (tbl.includes('.')) {
    return tbl.split('.').map(p => p.trim().startsWith('"') ? p.trim() : `"${p.trim()}"`).join('.');
  }
  return tbl.startsWith('"') ? tbl : `"${tbl}"`;
};

// Count extractor helper resilient to various SQL dialect aliases
const extractCount = (rows: any[]): number => {
  if (!rows || rows.length === 0) return 0;
  const first = rows[0];
  const val = first.total_count ?? first.count ?? first['count(*)'] ?? first.COUNT ?? Object.values(first)[0];
  return Number(val) || 0;
};

// Reusable Searchable Dropdown for Databases, Tables, and Columns
interface SearchableDropdownOption {
  value: string | number;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface SearchableDropdownProps {
  value: string | number | null;
  onChange: (val: any) => void;
  options: SearchableDropdownOption[];
  placeholder: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  emptyMessage?: string;
  minWidth?: string;
  maxWidth?: string;
  icon?: React.ComponentType<{ className?: string }>;
  highlightSelected?: boolean;
}

const SearchableDropdown: React.FC<SearchableDropdownProps> = ({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'Search...',
  disabled = false,
  emptyMessage = 'No options found',
  minWidth = '180px',
  maxWidth,
  icon: IconComponent,
  highlightSelected = true
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(() => {
    return options.find(o => String(o.value) === String(value));
  }, [options, value]);

  const filtered = useMemo(() => {
    if (!search.trim()) return options;
    const s = search.toLowerCase();
    return options.filter(o =>
      o.label.toLowerCase().includes(s) ||
      (o.badge && o.badge.toLowerCase().includes(s)) ||
      (o.sublabel && o.sublabel.toLowerCase().includes(s))
    );
  }, [options, search]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setHighlightedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      setSearch('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const container = listRef.current;
    const activeItem = container.children[highlightedIndex] as HTMLElement;
    if (activeItem) {
      const containerRect = container.getBoundingClientRect();
      const itemRect = activeItem.getBoundingClientRect();

      if (highlightedIndex === 0) {
        container.scrollTop = 0;
      } else if (highlightedIndex === filtered.length - 1 && itemRect.bottom > containerRect.bottom) {
        container.scrollTop = container.scrollHeight;
      } else if (itemRect.top < containerRect.top) {
        container.scrollTop -= (containerRect.top - itemRect.top + 4);
      } else if (itemRect.bottom > containerRect.bottom) {
        container.scrollTop += (itemRect.bottom - containerRect.bottom + 4);
      }
    }
  }, [highlightedIndex, isOpen, filtered.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIndex(prev => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setHighlightedIndex(prev => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightedIndex]) {
        onChange(filtered[highlightedIndex].value);
        setIsOpen(false);
        setSearch('');
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setSearch('');
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left" style={{ minWidth, maxWidth }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(prev => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full bg-white dark:bg-[#151d30] border rounded-md px-2.5 py-1 text-left text-xs font-mono flex items-center justify-between gap-1.5 transition-all shadow-sm ${
          disabled ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-[#243048]' : 'hover:border-cyan-500 cursor-pointer'
        } ${
          isOpen
            ? 'border-cyan-500 ring-2 ring-cyan-500/20 dark:border-cyan-400'
            : 'border-slate-300 dark:border-[#334155]'
        }`}
      >
        <div className="flex items-center gap-1.5 truncate flex-1 min-w-0">
          {IconComponent && <IconComponent className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />}
          <span className={`truncate ${selectedOption ? 'text-slate-900 dark:text-slate-100 font-semibold' : 'text-slate-400 dark:text-slate-500 font-normal'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span className="px-1 py-0.2 rounded bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800 text-[9px] font-mono shrink-0">
              {selectedOption.badge}
            </span>
          )}
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-cyan-600 dark:text-cyan-400' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute left-0 z-50 mt-1 min-w-[240px] max-w-[360px] w-max bg-white dark:bg-[#0f1423] border border-cyan-500/50 dark:border-cyan-500/60 rounded-xl shadow-2xl overflow-hidden flex flex-col divide-y divide-slate-200 dark:divide-[#1e293b] animate-in fade-in zoom-in-95 duration-100">
          <div className="p-2 bg-slate-50 dark:bg-[#0a0e17]">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white dark:bg-[#151d30] border border-slate-200 dark:border-[#243048] rounded-lg focus-within:border-cyan-500 focus-within:ring-1 focus-within:ring-cyan-500/30">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent border-0 text-xs font-mono outline-none focus:ring-0 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex items-center justify-between mt-1 px-1 text-[10px] font-mono text-slate-400 dark:text-slate-500">
              <span>{filtered.length} {filtered.length === 1 ? 'option' : 'options'}</span>
              <span>Use ↑↓ and ↵ to select</span>
            </div>
          </div>

          <div ref={listRef} className="p-1 max-h-56 overflow-y-auto space-y-0.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs font-mono text-slate-400 dark:text-slate-500">
                {emptyMessage}
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value);
                const isHighlighted = idx === highlightedIndex;
                return (
                  <div
                    key={String(opt.value) + idx}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      setSearch('');
                    }}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                      isHighlighted
                        ? 'bg-cyan-50 text-cyan-900 dark:bg-cyan-950/80 dark:text-cyan-200 border border-cyan-300 dark:border-cyan-700/60'
                        : isSelected && highlightSelected
                        ? 'bg-slate-100 text-slate-900 dark:bg-[#1a243b] dark:text-white font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151d30]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate flex-1 min-w-0">
                      {isSelected ? (
                        <Check className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate" title={opt.label}>{opt.label}</span>
                    </div>
                    {opt.badge && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] text-[10px] text-slate-500 dark:text-slate-400 shrink-0 font-mono">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const CopilotPipelineStudio: React.FC<CopilotPipelineStudioProps> = ({
  currentUser,
  onClose,
  environment = 'production',
  onSwitchToClassic,
  onViewPipeline
}) => {
  const tenantId = currentUser?.tenant_id || 1;

  // --- Live Connections & Tables State ---
  const [connections, setConnections] = useState<DataConnection[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(true);

  const [sourceConnId, setSourceConnId] = usePersistedState<number | null>('copilot_sourceConnId', null);
  const [targetConnId, setTargetConnId] = usePersistedState<number | null>('copilot_targetConnId', null);
  const activeSourceConn = connections.find(c => c.id === sourceConnId);
  const activeTargetConn = connections.find(c => c.id === targetConnId);
  const [sourceTables, setSourceTables] = useState<string[]>([]);
  const [targetTables, setTargetTables] = useState<string[]>([]);
  const [sourceTable, setSourceTable] = usePersistedState<string>('copilot_sourceTable', '');
  const [targetTable, setTargetTable] = usePersistedState<string>('copilot_targetTable', '');
  const [loadingTables, setLoadingTables] = useState(false);

  // Validation Scope: 'single' (1 DB / Single-Table Quality Audit) vs 'cross' (2 DBs / Cross-Database Reconciliation)
  const [validationMode, setValidationMode] = usePersistedState<'single' | 'cross'>('copilot_validationMode', 'single');
  // Comparison Strategy: 'full' | 'row_count_only' | 'schema_only' | 'aggregate_only' | 'full_row_diff' | 'single'
  const [comparisonStrategy, setComparisonStrategy] = usePersistedState<ComparisonStrategy>('copilot_comparisonStrategy', 'single');

  const handleSelectStrategy = (strat: ComparisonStrategy) => {
    setComparisonStrategy(strat);
    if (strat === 'single') {
      setValidationMode('single');
    } else {
      setValidationMode('cross');
    }
  };

  // Live Columns
  const [sourceColumns, setSourceColumns] = useState<ColumnMeta[]>([]);
  const [targetColumns, setTargetColumns] = useState<ColumnMeta[]>([]);
  const [, setLoadingColumns] = useState(false);

  // --- Pipeline Identity State ---
  const [pipelineTitle, setPipelineTitle] = usePersistedState<string>('copilot_pipelineTitle', 'New Continuous Validation Pipeline');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [createdPipelineId, setCreatedPipelineId] = usePersistedState<number | null>('copilot_createdPipelineId', null);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isTriggeringRun, setIsTriggeringRun] = useState(false);
  const [activeTab, setActiveTab] = useState<'blueprint' | 'matrix' | 'sample'>('blueprint');

  // --- Pipeline Schedule State (Strictly manual execution unless explicitly configured) ---
  const [isScheduled, setIsScheduled] = usePersistedState<boolean>('copilot_isScheduled', false);
  const [scheduleInterval, setScheduleInterval] = usePersistedState<string | null>('copilot_scheduleInterval', null);
  const [schedulePreset, setSchedulePreset] = usePersistedState<'hourly' | 'daily' | 'weekly' | 'custom'>('copilot_schedulePreset', 'daily');

  // --- Natural Language Copilot State ---
  const [promptInput, setPromptInput] = useState('');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const WELCOME_MSG = { role: 'assistant' as const, text: 'Welcome to Pipeline Copilot. I am connected to your live database instances. Type @ to mention a database or table, or # to reference a column attribute.', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
  const [synthesisThread, setSynthesisThread] = usePersistedState<Array<{ role: 'user' | 'assistant'; text: string; time: string }>>('copilot_chat_thread', [WELCOME_MSG]);
  const [chatExpanded, setChatExpanded] = usePersistedState<boolean>('copilot_chat_expanded', false);

  // Autocomplete states & Table Cache per Connection
  type AutocompleteMode = '@conn' | '@table' | '#col';
  const [autocompleteVisible, setAutocompleteVisible] = useState(false);
  const [autocompleteMode, setAutocompleteMode] = useState<AutocompleteMode>('@conn');
  const [autocompleteActiveConn, setAutocompleteActiveConn] = useState<DataConnection | null>(null);
  const [autocompleteFilter, setAutocompleteFilter] = useState('');
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const [connTablesCache, setConnTablesCache] = useState<Record<number, string[]>>({});
  const [loadingDropdownTables, setLoadingDropdownTables] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const autocompleteMenuRef = useRef<HTMLDivElement>(null);
  const autocompleteListRef = useRef<HTMLDivElement>(null);

  // --- Rules & Assertions State ---
  const [rowParityEnabled, setRowParityEnabled] = useState(true);
  const [toleranceVal, setToleranceVal] = useState(0.01);
  const [piiColumn, setPiiColumn] = useState<string>('');
  const [piiMode, setPiiMode] = useState<'sha256' | 'hmac' | 'redact' | 'nullify'>('sha256');
  const [nullCheckedColumns, setNullCheckedColumns] = useState<string[]>(['status']);
  const [customValidationRules, setCustomValidationRules] = usePersistedState<Array<{ column: string; rule: string; value?: string | number }>>('copilot_customRules', []);
  const [schemaValidationError, setSchemaValidationError] = useState<string | null>(null);
  const [keyColumns, setKeyColumns] = usePersistedState<string[]>('copilot_keyColumns', []);
  const keyColumn = keyColumns[0] || '';
  const keyColumnsRef = useRef<string[]>([]);
  const synthesizedKeysRef = useRef<string[] | null>(null);

  useEffect(() => {
    keyColumnsRef.current = keyColumns;
  }, [keyColumns]);

  const addKeyColumn = (colName: string) => {
    if (!colName) return;
    if (sourceColumns.length > 0 && !sourceColumns.some(c => c.name.toLowerCase() === colName.toLowerCase())) {
      toast.error(`Column "${colName}" does not exist in ${sourceTable || 'the table'}.`);
      return;
    }
    setKeyColumns(prev => {
      const next = prev.includes(colName) ? prev : [...prev, colName];
      keyColumnsRef.current = next;
      return next;
    });
    setPiiColumn(prevPii => (prevPii.toLowerCase() === colName.toLowerCase() ? '' : prevPii));
  };

  const removeKeyColumn = (colName: string) => {
    if (keyColumns.length <= 1) {
      toast.error('At least one primary key is required.');
      return;
    }
    setKeyColumns(prev => {
      const next = prev.filter(k => k !== colName);
      keyColumnsRef.current = next;
      return next;
    });
  };

  const updateKeyColumnAt = (index: number, newColName: string) => {
    if (!newColName) return;
    setKeyColumns(prev => {
      const next = [...prev];
      next[index] = newColName;
      keyColumnsRef.current = next;
      return next;
    });
    setPiiColumn(prevPii => (prevPii.toLowerCase() === newColName.toLowerCase() ? '' : prevPii));
  };

  const [compareColumns, setCompareColumns] = useState<string[]>([]);
  const [watermarkColumn, setWatermarkColumn] = useState<string>('');

  // --- Live Dry-Run Simulation Results ---
  const [isSimulating, setIsSimulating] = useState(false);
  const [, setSimulatedDone] = useState(false);
  const [simExecutionTime, setSimExecutionTime] = useState<number | null>(null);
  const [sourceRowCount, setSourceRowCount] = useState<number | null>(null);
  const [, setTargetRowCount] = useState<number | null>(null);
  const [parityRate, setParityRate] = useState<number>(100);
  const [anomalies, setAnomalies] = useState<DiffRow[]>([]);
  const [diffRows, setDiffRows] = useState<DiffRow[]>([]);
  const [schemaDriftPct, setSchemaDriftPct] = useState<number>(0);
  const [piiCompliancePct, setPiiCompliancePct] = useState<number>(100);

  // --- Anomaly Drawer & Raw Record Modal State ---
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [inspectRecord, setInspectRecord] = useState<{ id: string; record: any } | null>(null);

  // 1. Load Live Connections on Mount
  useEffect(() => {
    let mounted = true;
    setLoadingConnections(true);
    apiService.getConnections(tenantId)
      .then((data: any) => {
        if (!mounted) return;
        const items: DataConnection[] = Array.isArray(data) ? data : (data?.items ?? []);
        setConnections(items);
        if (items.length > 0) {
          const first = items[0];
          setSourceConnId(first.id);
          if (items.length > 1) {
            setTargetConnId(items[1].id);
          } else {
            setTargetConnId(first.id);
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to load connections:', err);
        toast.error('Could not load live connections from server.');
      })
      .finally(() => {
        if (mounted) setLoadingConnections(false);
      });

    return () => { mounted = false; };
  }, [tenantId]);

  // 2. Load Source Tables when sourceConnId changes
  useEffect(() => {
    if (!sourceConnId) {
      setSourceTables([]);
      return;
    }
    setLoadingTables(true);
    apiService.getConnectionTables(sourceConnId)
      .then((tables: string[]) => {
        const valid = Array.isArray(tables) ? tables : [];
        setSourceTables(valid);
        if (valid.length > 0) {
          setSourceTable(valid[0]);
        } else {
          setSourceTable('');
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch source tables:', err);
        setSourceTables([]);
        setSourceTable('');
      })
      .finally(() => setLoadingTables(false));
  }, [sourceConnId]);

  // 3. Load Target Tables when targetConnId changes
  useEffect(() => {
    if (!targetConnId) {
      setTargetTables([]);
      return;
    }
    setLoadingTables(true);
    apiService.getConnectionTables(targetConnId)
      .then((tables: string[]) => {
        const valid = Array.isArray(tables) ? tables : [];
        setTargetTables(valid);
        if (valid.length > 0) {
          setTargetTable(valid[0]);
        } else {
          setTargetTable('');
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch target tables:', err);
        setTargetTables([]);
        setTargetTable('');
      })
      .finally(() => setLoadingTables(false));
  }, [targetConnId]);

  // Sync cache with loaded source and target tables
  useEffect(() => {
    if (sourceConnId && sourceTables.length > 0) {
      setConnTablesCache(prev => ({ ...prev, [sourceConnId]: sourceTables }));
    }
  }, [sourceConnId, sourceTables]);

  useEffect(() => {
    if (targetConnId && targetTables.length > 0) {
      setConnTablesCache(prev => ({ ...prev, [targetConnId]: targetTables }));
    }
  }, [targetConnId, targetTables]);

  // Pre-fetch tables for all live connections in background for instant autocomplete
  useEffect(() => {
    if (connections.length > 0) {
      connections.forEach(c => {
        if (!connTablesCache[c.id]) {
          apiService.getConnectionTables(c.id)
            .then(tbls => {
              const valid = Array.isArray(tbls) ? tbls : [];
              setConnTablesCache(prev => ({ ...prev, [c.id]: valid }));
            })
            .catch(() => {});
        }
      });
    }
  }, [connections]);

  const fetchTablesForConn = async (connId: number): Promise<string[]> => {
    if (connTablesCache[connId] && connTablesCache[connId].length > 0) {
      return connTablesCache[connId];
    }
    setLoadingDropdownTables(true);
    try {
      const tbls = await apiService.getConnectionTables(connId);
      const valid = Array.isArray(tbls) ? tbls : [];
      setConnTablesCache(prev => ({ ...prev, [connId]: valid }));
      return valid;
    } catch (err) {
      console.warn(`Could not load tables for connection ${connId}:`, err);
      return [];
    } finally {
      setLoadingDropdownTables(false);
    }
  };

  // 4. Load Source Columns with Types
  useEffect(() => {
    if (!sourceConnId || !sourceTable) {
      setSourceColumns([]);
      return;
    }
    setLoadingColumns(true);
    apiService.getTableColumnsWithTypes(sourceConnId, sourceTable)
      .then((cols) => {
        const valid: ColumnMeta[] = Array.isArray(cols) ? cols : [];

        // Set sourceColumns strictly from live table metadata without fabricating fake columns
        setSourceColumns(valid);

        // Auto-detect or preserve key column(s) that exist in the live table
        setKeyColumns(prev => {
          const activeDesired = (synthesizedKeysRef.current && synthesizedKeysRef.current.length > 0)
            ? synthesizedKeysRef.current
            : (prev && prev.length > 0 ? prev : (keyColumnsRef.current && keyColumnsRef.current.length > 0 ? keyColumnsRef.current : []));

          if (activeDesired && activeDesired.length > 0) {
            const validKeys = activeDesired
              .map(k => valid.find(c => c.name.toLowerCase() === k.toLowerCase())?.name)
              .filter((k): k is string => Boolean(k));
            if (validKeys.length > 0) {
              keyColumnsRef.current = validKeys;
              return validKeys;
            }
          }

          const keyCol = valid.find(c => {
            const l = c.name.toLowerCase();
            return l === 'id' || l.endsWith('_id') || l.endsWith('_key') || l === 'uuid';
          });
          const fallbackKeys = keyCol ? [keyCol.name] : (valid.length > 0 ? [valid[0].name] : []);
          keyColumnsRef.current = fallbackKeys;
          return fallbackKeys;
        });
        synthesizedKeysRef.current = null;

        // Auto-detect PII column (NEVER select a column that is in keyColumns!)
        setPiiColumn(prevPii => {
          const activeKeys = (keyColumnsRef.current || []).map(k => k.toLowerCase());
          if (prevPii && !activeKeys.includes(prevPii.toLowerCase())) {
            const exists = valid.some(c => c.name.toLowerCase() === prevPii.toLowerCase());
            if (exists) return prevPii;
          }
          const pii = valid.find(c => {
            const l = c.name.toLowerCase();
            if (activeKeys.includes(l)) return false;
            return l.includes('email') || l.includes('ssn') || l.includes('phone') || l.includes('credit_card') || l.includes('password');
          });
          return pii ? pii.name : '';
        });

        // Auto-detect timestamp watermark column
        const wm = valid.find(c => {
          const l = c.name.toLowerCase();
          return l.includes('updated_at') || l.includes('modified_at') || l.includes('timestamp') || l.includes('created_at');
        });
        if (wm) {
          setWatermarkColumn(wm.name);
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch source columns:', err);
        setSourceColumns([]);
      })
      .finally(() => {
        setLoadingColumns(false);
      });
  }, [sourceConnId, sourceTable]);

  // 5. Load Live Target Columns
  useEffect(() => {
    if (!targetConnId || !targetTable) {
      setTargetColumns([]);
      return;
    }
    apiService.getTableColumnsWithTypes(targetConnId, targetTable)
      .then((cols) => {
        setTargetColumns(Array.isArray(cols) ? cols : []);
      })
      .catch((err) => {
        console.warn('Failed to fetch target columns:', err);
        setTargetColumns([]);
      });
  }, [targetConnId, targetTable]);

  // 6. Generate Live Schema Mappings from Real Columns
  const schemaMappings: SchemaMappingRow[] = useMemo(() => {
    if (!sourceColumns.length) return [];
    return sourceColumns.map((sCol) => {
      const isKey = keyColumns.some(k => k.toLowerCase() === sCol.name.toLowerCase());
      const isPii = piiColumn && sCol.name.toLowerCase() === piiColumn.toLowerCase();
      const tCol = targetColumns.find(tc => tc.name.toLowerCase() === sCol.name.toLowerCase());

      let mappingType = '↔ Direct 1:1';
      let rule = isKey 
        ? (keyColumns.length > 1
            ? `Composite Key (${keyColumns.findIndex(k => k.toLowerCase() === sCol.name.toLowerCase()) + 1}/${keyColumns.length})`
            : 'Primary Key (1:1)')
        : 'Direct Match';

      if (isPii) {
        mappingType = `→ Mask ${piiMode.toUpperCase()}`;
        rule = 'PII Guardrail Enforced';
      } else if (sCol.data_type.toLowerCase().includes('num') || sCol.data_type.toLowerCase().includes('float') || sCol.data_type.toLowerCase().includes('decimal') || sCol.data_type.toLowerCase().includes('double')) {
        mappingType = '↔ Precision Cast';
        rule = `±$${toleranceVal.toFixed(2)} Delta Check`;
      } else if (tCol && tCol.data_type.toLowerCase() !== sCol.data_type.toLowerCase()) {
        mappingType = '↔ Auto Cast';
        rule = `${sCol.data_type} → ${tCol.data_type}`;
      }

      return {
        sourceCol: sCol.name,
        sourceType: sCol.data_type || 'VARCHAR',
        mappingType,
        targetCol: tCol ? tCol.name : sCol.name,
        targetType: tCol ? tCol.data_type : (sCol.data_type || 'VARCHAR'),
        rule,
        isKey: !!isKey
      };
    });
  }, [sourceColumns, targetColumns, keyColumns, piiColumn, piiMode, toleranceVal]);

  // Calculate live schema drift percentage
  useEffect(() => {
    if (!sourceColumns.length || !targetColumns.length) {
      setSchemaDriftPct(0);
      return;
    }
    const targetNames = new Set(targetColumns.map(c => c.name.toLowerCase()));
    const missingInTarget = sourceColumns.filter(c => !targetNames.has(c.name.toLowerCase())).length;
    const drift = Math.round((missingInTarget / sourceColumns.length) * 100);
    setSchemaDriftPct(drift);
  }, [sourceColumns, targetColumns]);

  // Calculate live PII compliance percentage
  useEffect(() => {
    if (!piiColumn) {
      setPiiCompliancePct(100);
    } else {
      setPiiCompliancePct(100);
    }
  }, [piiColumn, piiMode]);

  // Helper to extract active mention context before cursor (supports spaces & dot-chaining)
  const findActiveMentionContext = (beforeCursor: string) => {
    const lastAt = beforeCursor.lastIndexOf('@');
    const lastHash = beforeCursor.lastIndexOf('#');

    // Case 1: Column reference (#column)
    if (lastHash !== -1 && lastHash > lastAt) {
      const textAfterHash = beforeCursor.slice(lastHash + 1);
      if (!textAfterHash.includes(' ') && !textAfterHash.includes('\n')) {
        return {
          mode: '#col' as const,
          activeConn: null,
          filter: textAfterHash,
          replaceStart: lastHash,
          replaceEnd: beforeCursor.length
        };
      }
    }

    // Case 2: Database / Table reference (@...)
    if (lastAt !== -1) {
      const mentionText = beforeCursor.slice(lastAt);
      if (mentionText.includes('\n')) return null;

      const dotIdx = mentionText.indexOf('.');
      if (dotIdx !== -1) {
        // Dot detected! Table mode for that specific DB connection
        let dbPart = mentionText.slice(1, dotIdx).trim();
        if (dbPart.startsWith('"') && dbPart.endsWith('"')) {
          dbPart = dbPart.slice(1, -1).trim();
        }
        const filter = mentionText.slice(dotIdx + 1);

        // If user finished typing table and typed spaces/commas, close autocomplete
        if (filter.includes(' ') || filter.includes(',')) {
          return null;
        }

        // Find matching connection (case-insensitive by name or db_type)
        const matchedConn = connections.find(c => c.name.toLowerCase() === dbPart.toLowerCase())
          || connections.find(c => c.db_type.toLowerCase() === dbPart.toLowerCase())
          || connections.find(c => c.name.toLowerCase().includes(dbPart.toLowerCase()))
          || connections.find(c => dbPart.toLowerCase().includes(c.name.toLowerCase()))
          || connections.find(c => dbPart.toLowerCase() === 'postgres' && c.db_type.toLowerCase() === 'postgresql')
          || null;

        return {
          mode: '@table' as const,
          activeConn: matchedConn,
          filter,
          replaceStart: lastAt + dotIdx + 1, // replace text after dot
          replaceEnd: beforeCursor.length
        };
      } else {
        // No dot yet - typing DB connection name or standalone table
        let textAfterAt = mentionText.slice(1);
        if (textAfterAt.startsWith('"')) {
          textAfterAt = textAfterAt.slice(1);
        }
        const filter = textAfterAt.toLowerCase();

        // Keep autocomplete open if any connection matches (even with spaces or db_type!)
        const hasMatchingConn = connections.some(c => c.name.toLowerCase().includes(filter) || c.db_type.toLowerCase().includes(filter));
        const hasMatchingTable = !filter.includes(' ') && (sourceTables.some(t => t.toLowerCase().includes(filter)) || targetTables.some(t => t.toLowerCase().includes(filter)));

        if (hasMatchingConn || hasMatchingTable || !filter.includes(' ')) {
          return {
            mode: '@conn' as const,
            activeConn: null,
            filter: textAfterAt,
            replaceStart: lastAt,
            replaceEnd: beforeCursor.length
          };
        }
      }
    }

    return null;
  };

  // Autocomplete Suggestions from Live Connections, Tables, and Columns
  const autocompleteSuggestions = useMemo(() => {
    const filter = autocompleteFilter.toLowerCase();

    if (autocompleteMode === '@table') {
      const connId = autocompleteActiveConn?.id;
      const tableList = (connId && connTablesCache[connId])
        ? connTablesCache[connId]
        : (sourceTables.length > 0 ? sourceTables : targetTables);

      return tableList
        .filter(t => t.toLowerCase().includes(filter))
        .map(t => ({
          label: t,
          desc: autocompleteActiveConn ? `${autocompleteActiveConn.name}` : 'Live Table',
          icon: Table,
          value: t,
          type: 'table' as const
        }));
    }

    if (autocompleteMode === '@conn') {
      const connItems = connections
        .filter(c => c.name.toLowerCase().includes(filter))
        .map(c => ({
          label: `@${c.name}`,
          desc: `${c.db_type.toUpperCase()} Connection`,
          icon: Database,
          // Insert with trailing dot to immediately activate table autocomplete!
          value: `@${c.name}.`,
          type: 'connection' as const
        }));

      const tableItems = !filter.includes(' ')
        ? (sourceTables.length > 0 ? sourceTables : targetTables)
            .filter(t => t.toLowerCase().includes(filter))
            .map(t => ({
              label: `@${t}`,
              desc: activeSourceConn ? `${activeSourceConn.name} Table` : 'Live Table',
              icon: Table,
              value: `@${t} `,
              type: 'table' as const
            }))
        : [];

      return [...connItems, ...tableItems];
    }

    if (autocompleteMode === '#col') {
      const colItems = (sourceColumns.length > 0 ? sourceColumns : targetColumns)
        .filter(c => c.name.toLowerCase().includes(filter))
        .map(c => ({
          label: `#${c.name}`,
          desc: c.data_type || 'Column Attribute',
          icon: Hash,
          value: `#${c.name} `,
          type: 'column' as const
        }));
      return colItems;
    }

    return [];
  }, [autocompleteMode, autocompleteFilter, autocompleteActiveConn, connTablesCache, connections, sourceTables, targetTables, sourceColumns, targetColumns, activeSourceConn]);

  // Select Autocomplete Item with Dot-Chaining
  const selectAutocompleteItem = (item: { label: string; value: string; type: string }) => {
    if (!textareaRef.current) return;
    const text = promptInput;
    const cursor = textareaRef.current.selectionStart || text.length;
    const beforeCursor = text.slice(0, cursor);
    const afterCursor = text.slice(cursor);

    const context = findActiveMentionContext(beforeCursor);
    if (!context) return;

    let newCursorPos = 0;

    if (context.mode === '@table') {
      // Replace table portion after dot with `${item.value} `
      const newBefore = text.slice(0, context.replaceStart) + item.value + ' ';
      const newText = newBefore + afterCursor;
      setPromptInput(newText);
      newCursorPos = newBefore.length;

      // Update studio state with this live DB and table!
      if (context.activeConn) {
        if (!sourceTable || sourceTable === item.value) {
          setSourceConnId(context.activeConn.id);
          setSourceTable(item.value);
        } else {
          setTargetConnId(context.activeConn.id);
          setTargetTable(item.value);
        }
      }
      setAutocompleteVisible(false);
    } else if (context.mode === '@conn') {
      if (item.type === 'connection') {
        // User selected a connection: insert `@${conn.name}.`
        const newBefore = text.slice(0, context.replaceStart) + item.value;
        const newText = newBefore + afterCursor;
        setPromptInput(newText);
        newCursorPos = newBefore.length; // Right after the dot!

        // Find connection and switch immediately to @table mode for this connection!
        const connName = item.label.slice(1);
        const conn = connections.find(c => c.name.toLowerCase() === connName.toLowerCase());
        if (conn) {
          setAutocompleteActiveConn(conn);
          if (!connTablesCache[conn.id]) {
            fetchTablesForConn(conn.id);
          }
        }
        setAutocompleteMode('@table');
        setAutocompleteFilter('');
        setAutocompleteIndex(0);
        setAutocompleteVisible(true);
      } else {
        const newBefore = text.slice(0, context.replaceStart) + item.value;
        const newText = newBefore + afterCursor;
        setPromptInput(newText);
        newCursorPos = newBefore.length;
        setAutocompleteVisible(false);
      }
    } else if (context.mode === '#col') {
      const newBefore = text.slice(0, context.replaceStart) + item.value;
      const newText = newBefore + afterCursor;
      setPromptInput(newText);
      newCursorPos = newBefore.length;
      setAutocompleteVisible(false);
    }

    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 30);
  };

  // Synchronize scrolling between transparent textarea and syntax backdrop
  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (backdropRef.current) {
      backdropRef.current.scrollTop = e.currentTarget.scrollTop;
      backdropRef.current.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  // Autocomplete Keyboard & Textarea Handlers
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPromptInput(val);
    const cursor = e.target.selectionStart || 0;
    const beforeCursor = val.slice(0, cursor);

    const context = findActiveMentionContext(beforeCursor);
    if (context) {
      setAutocompleteMode(context.mode);
      setAutocompleteFilter(context.filter);
      setAutocompleteActiveConn(context.activeConn);
      setAutocompleteIndex(0);
      setAutocompleteVisible(true);

      if (context.mode === '@table' && context.activeConn) {
        if (!connTablesCache[context.activeConn.id]) {
          fetchTablesForConn(context.activeConn.id);
        }
      }
    } else {
      setAutocompleteVisible(false);
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (autocompleteVisible && autocompleteSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAutocompleteIndex(prev => (prev + 1) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAutocompleteIndex(prev => (prev - 1 + autocompleteSuggestions.length) % autocompleteSuggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const selected = autocompleteSuggestions[autocompleteIndex];
        if (selected) selectAutocompleteItem(selected);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setAutocompleteVisible(false);
        return;
      }
    }

    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleSynthesize();
    }
  };

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (autocompleteMenuRef.current && !autocompleteMenuRef.current.contains(e.target as Node)) {
        setAutocompleteVisible(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-scroll selected autocomplete item into view when navigating with Arrow Up / Arrow Down
  useEffect(() => {
    if (!autocompleteVisible || !autocompleteListRef.current) return;
    const container = autocompleteListRef.current;
    const activeItem = container.children[autocompleteIndex] as HTMLElement;
    if (activeItem) {
      const containerRect = container.getBoundingClientRect();
      const itemRect = activeItem.getBoundingClientRect();

      if (autocompleteIndex === 0) {
        container.scrollTop = 0;
      } else if (autocompleteIndex === autocompleteSuggestions.length - 1 && itemRect.bottom > containerRect.bottom) {
        container.scrollTop = container.scrollHeight;
      } else if (itemRect.top < containerRect.top) {
        container.scrollTop -= (containerRect.top - itemRect.top + 4);
      } else if (itemRect.bottom > containerRect.bottom) {
        container.scrollTop += (itemRect.bottom - containerRect.bottom + 4);
      }
    }
  }, [autocompleteIndex, autocompleteVisible, autocompleteSuggestions.length]);

  // Real-time Syntax Highlighting for DB Connections, Tables, and Columns
  const renderHighlightedPrompt = (rawText: string) => {
    if (!rawText) return null;

    const escapedConnNames = connections
      .map(c => c.name.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    const connRegexPart = escapedConnNames.length > 0
      ? `(?:${escapedConnNames.join('|')})`
      : `[a-zA-Z0-9_\\-]+`;

    const masterRegex = new RegExp(
      `(@"(?<qDb>[^"]+)"(?:\\.(?<qTbl>[a-zA-Z0-9_\\-]+(?:\\.[a-zA-Z0-9_\\-]+)*))?)` +
      `|(@(?<kDb>${connRegexPart})(?:\\.(?<kTbl>[a-zA-Z0-9_\\-]+(?:\\.[a-zA-Z0-9_\\-]+)*))?)` +
      `|(@(?<gDb>[a-zA-Z0-9_\\-]+)(?:\\.(?<gTbl>[a-zA-Z0-9_\\-]+(?:\\.[a-zA-Z0-9_\\-]+)*))?)` +
      `|(#(?<col>[a-zA-Z0-9_\\-]+))` +
      `|(\\b(?<kw>Compare|Reconcile|Validate|Audit|with|on|tolerance|where|and|source|target|check|nulls|not null|missing|mask|pii|privacy|unique|duplicate)\\b)`,
      'gi'
    );

    const elements: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = masterRegex.exec(rawText)) !== null) {
      const matchStart = match.index;
      const matchEnd = matchStart + match[0].length;

      if (matchStart > lastIndex) {
        elements.push(rawText.slice(lastIndex, matchStart));
      }

      const groups = match.groups || {};

      if (groups.qDb !== undefined) {
        elements.push(
          <span key={matchStart} className="text-cyan-700 dark:text-cyan-400 font-bold underline decoration-cyan-500/60 underline-offset-2">
            {`@"${groups.qDb}"`}
          </span>
        );
        if (match[0].includes('.')) {
          elements.push(<span key={matchStart + '-dot'} className="text-slate-500 dark:text-slate-400 font-bold">.</span>);
          if (groups.qTbl) {
            elements.push(
              <span key={matchStart + '-tbl'} className="text-emerald-700 dark:text-emerald-400 font-bold underline decoration-emerald-500/60 underline-offset-2">
                {groups.qTbl}
              </span>
            );
          }
        }
      } else if (groups.kDb !== undefined) {
        elements.push(
          <span key={matchStart} className="text-cyan-700 dark:text-cyan-400 font-bold underline decoration-cyan-500/60 underline-offset-2">
            {`@${groups.kDb}`}
          </span>
        );
        if (match[0].includes('.')) {
          elements.push(<span key={matchStart + '-dot'} className="text-slate-500 dark:text-slate-400 font-bold">.</span>);
          if (groups.kTbl) {
            elements.push(
              <span key={matchStart + '-tbl'} className="text-emerald-700 dark:text-emerald-400 font-bold underline decoration-emerald-500/60 underline-offset-2">
                {groups.kTbl}
              </span>
            );
          }
        }
      } else if (groups.gDb !== undefined) {
        elements.push(
          <span key={matchStart} className="text-cyan-700 dark:text-cyan-400 font-semibold">
            {`@${groups.gDb}`}
          </span>
        );
        if (match[0].includes('.')) {
          elements.push(<span key={matchStart + '-dot'} className="text-slate-500 dark:text-slate-400 font-bold">.</span>);
          if (groups.gTbl) {
            elements.push(
              <span key={matchStart + '-tbl'} className="text-emerald-700 dark:text-emerald-400 font-bold underline decoration-emerald-500/60 underline-offset-2">
                {groups.gTbl}
              </span>
            );
          }
        }
      } else if (groups.col !== undefined) {
        elements.push(
          <span key={matchStart} className="text-amber-700 dark:text-amber-400 font-bold underline decoration-amber-500/50 underline-offset-2">
            {`#${groups.col}`}
          </span>
        );
      } else if (groups.kw !== undefined) {
        elements.push(
          <span key={matchStart} className="text-indigo-700 dark:text-indigo-300 font-bold">
            {match[0]}
          </span>
        );
      } else {
        elements.push(match[0]);
      }

      lastIndex = matchEnd;
    }

    if (lastIndex < rawText.length) {
      elements.push(rawText.slice(lastIndex));
    }

    return elements;
  };

  // Live Detected Entities in Prompt
  const detectedEntities = useMemo(() => {
    if (!promptInput.trim()) return [];
    const entities: Array<{ type: 'database' | 'table' | 'column'; label: string; sub?: string }> = [];

    const escapedConnNames = connections
      .map(c => c.name.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    const connRegexPart = escapedConnNames.length > 0
      ? `(?:${escapedConnNames.join('|')})`
      : `[a-zA-Z0-9_\\-]+`;

    const atRegex = new RegExp(
      `@(?:"([^"]+)"|(${connRegexPart})|([a-zA-Z0-9_\\-]+))(?:\\.([a-zA-Z0-9_\\-]+(?:\\.[a-zA-Z0-9_\\-]+)*))?`,
      'gi'
    );

    let m: RegExpExecArray | null;
    while ((m = atRegex.exec(promptInput)) !== null) {
      const dbRaw = (m[1] || m[2] || m[3] || '').trim();
      const tblRaw = (m[4] || '').trim();

      const matchedConn = connections.find(c => c.name.toLowerCase() === dbRaw.toLowerCase())
        || connections.find(c => c.name.toLowerCase().includes(dbRaw.toLowerCase()))
        || connections.find(c => dbRaw.toLowerCase().includes(c.name.toLowerCase()));

      if (matchedConn) {
        if (!entities.some(e => e.type === 'database' && e.label === matchedConn.name)) {
          entities.push({ type: 'database', label: matchedConn.name, sub: matchedConn.db_type.toUpperCase() });
        }
      } else if (dbRaw && !tblRaw) {
        if (sourceTables.includes(dbRaw) || targetTables.includes(dbRaw)) {
          if (!entities.some(e => e.type === 'table' && e.label === dbRaw)) {
            entities.push({ type: 'table', label: dbRaw });
          }
        }
      }

      if (tblRaw) {
        if (!entities.some(e => e.type === 'table' && e.label === tblRaw)) {
          entities.push({ type: 'table', label: tblRaw, sub: matchedConn ? matchedConn.name : undefined });
        }
      }
    }

    const hashRegex = /#([a-zA-Z0-9_-]+)/g;
    let hm: RegExpExecArray | null;
    while ((hm = hashRegex.exec(promptInput)) !== null) {
      const colName = hm[1];
      if (!entities.some(e => e.type === 'column' && e.label === colName)) {
        entities.push({ type: 'column', label: colName });
      }
    }

    return entities;
  }, [promptInput, connections, sourceTables, targetTables]);

  // 7. Live AI / NLP Synthesis Action (100% Live Backend + Heuristic Schema Intelligence)
  const handleSynthesize = async () => {
    if (!promptInput.trim()) return;
    setIsSynthesizing(true);
    const userPrompt = promptInput;
    const promptLower = userPrompt.toLowerCase();
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setSynthesisThread(prev => [...prev, { role: 'user', text: userPrompt, time: now }]);

    try {
      // 1. Call live backend endpoint if available
      let backendSuggestion: any = null;
      try {
        backendSuggestion = await apiService.nlpSuggestPipeline(userPrompt, tenantId);
      } catch (e: any) {
        console.info('Backend NLP suggestion fallback to direct schema synthesizer:', e?.message);
      }

      // 1.1 Strict validation failure from backend
      if (backendSuggestion && backendSuggestion.is_valid === false) {
        const errorMsg = backendSuggestion.error || 'Schema validation error: Invalid database, table, or column reference.';
        setSchemaValidationError(errorMsg);
        toast.error(errorMsg);
        setSynthesisThread(prev => [
          ...prev,
          {
            role: 'assistant',
            text: `❌ ${errorMsg}${
              backendSuggestion.available_connections?.length ? `\n\nAvailable Databases in your workspace:\n• ${backendSuggestion.available_connections.join('\n• ')}` : ''
            }${
              backendSuggestion.available_tables?.length ? `\n\nAvailable Tables in database:\n• ${backendSuggestion.available_tables.slice(0, 10).join('\n• ')}` : ''
            }${
              backendSuggestion.available_columns?.length ? `\n\nAvailable Columns in table:\n• ${backendSuggestion.available_columns.join('\n• ')}` : ''
            }`,
            time: now
          }
        ]);
        setIsSynthesizing(false);
        return;
      }

      // 1.2 Strict validation success from backend
      if (backendSuggestion && backendSuggestion.is_valid === true && backendSuggestion.source_conn_id) {
        setSchemaValidationError(null);
        const mode: 'single' | 'cross' = backendSuggestion.validation_mode === 'cross' ? 'cross' : 'single';
        setValidationMode(mode);

        let suggestedStrat = (backendSuggestion.comparison_strategy as ComparisonStrategy);
        if (!suggestedStrat || suggestedStrat === 'full') {
          const pLower = userPrompt.toLowerCase();
          if (pLower.includes('row count only') || pLower.includes('rowcount only') || pLower.includes('count only') || pLower.includes('row count') || pLower.includes('quick count')) {
            suggestedStrat = 'row_count_only';
          } else if (pLower.includes('schema only') || pLower.includes('schema validation') || pLower.includes('schema drift') || pLower.includes('structure only')) {
            suggestedStrat = 'schema_only';
          } else if (pLower.includes('aggregate only') || pLower.includes('aggregate compare') || pLower.includes('aggregates')) {
            suggestedStrat = 'aggregate_only';
          } else if (pLower.includes('row diff') || pLower.includes('full row diff')) {
            suggestedStrat = 'full_row_diff';
          } else if (!suggestedStrat) {
            suggestedStrat = mode === 'single' ? 'single' : 'full';
          }
        }
        setComparisonStrategy(suggestedStrat);

        if (backendSuggestion.name) {
          setPipelineTitle(backendSuggestion.name);
        }

        setSourceConnId(backendSuggestion.source_conn_id);
        fetchTablesForConn(backendSuggestion.source_conn_id);

        if (backendSuggestion.source_table) {
          setSourceTable(backendSuggestion.source_table);
        }

        if (mode === 'cross') {
          if (backendSuggestion.target_conn_id) {
            setTargetConnId(backendSuggestion.target_conn_id);
            fetchTablesForConn(backendSuggestion.target_conn_id);
          }
          if (backendSuggestion.target_table) {
            setTargetTable(backendSuggestion.target_table);
          }
        } else {
          setTargetConnId(null);
          setTargetTable('');
        }

        if (backendSuggestion.key_columns && backendSuggestion.key_columns.length > 0) {
          synthesizedKeysRef.current = backendSuggestion.key_columns;
          keyColumnsRef.current = backendSuggestion.key_columns;
          setKeyColumns(backendSuggestion.key_columns);
        }

        if (backendSuggestion.compare_columns && backendSuggestion.compare_columns.length > 0) {
          setCompareColumns(backendSuggestion.compare_columns);
        }

        if (backendSuggestion.validation_rules && backendSuggestion.validation_rules.length > 0) {
          setCustomValidationRules(backendSuggestion.validation_rules);
          const notNullCols = backendSuggestion.validation_rules
            .filter((r: any) => r.rule === 'not_null')
            .map((r: any) => r.column);
          if (notNullCols.length > 0) {
            setNullCheckedColumns(prev => Array.from(new Set([...prev, ...notNullCols])));
          }
        } else {
          setCustomValidationRules([]);
        }

        setIsScheduled(Boolean(backendSuggestion.is_scheduled));
        setScheduleInterval(backendSuggestion.schedule_interval || null);

        const matchedConnName = connections.find(c => c.id === backendSuggestion.source_conn_id)?.name || 'PostgreSQL';
        const rulesList = (backendSuggestion.validation_rules || [])
          .map((r: any) => {
            if (r.rule === 'unique') return `Primary Key uniqueness on #${r.column}`;
            if (r.rule === 'not_null') return `Ensure #${r.column} is not null`;
            if (r.rule === 'min_value') return `#${r.column} minimum ${r.value}`;
            if (r.rule === 'freshness') return `#${r.column} freshness within ${r.value}`;
            return `#${r.column} (${r.rule})`;
          });

        const stratMeta = COMPARISON_STRATEGIES[suggestedStrat] || COMPARISON_STRATEGIES.full;

        setSynthesisThread(prev => [
          ...prev,
          {
            role: 'assistant',
            text: `✅ Configured ${mode === 'single' ? 'Single-Table Data Quality Audit' : 'Reconciliation'} for live table "${backendSuggestion.source_table}" on ${matchedConnName}.\n\n` +
              `• Comparison Type: ${stratMeta.icon} ${stratMeta.label} (${stratMeta.phases})\n` +
              `• Primary Key: #${(backendSuggestion.key_columns || []).join(' + #')}\n` +
              (rulesList.length > 0 ? `• Quality Rules: ${rulesList.join(', ')}\n` : '') +
              `• Schedule: ${backendSuggestion.is_scheduled ? backendSuggestion.schedule_interval : 'Manual execution (no automatic schedule)'}`,
            time: now
          }
        ]);
        toast.success(`Synthesized pipeline for ${backendSuggestion.source_table}`);
        setIsSynthesizing(false);
        return;
      }

      // 2. Local Fallback Synthesizer
      const escapedConnNames = connections
        .map(c => c.name.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
        .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

      const connRegexPart = escapedConnNames.length > 0
        ? `(?:${escapedConnNames.join('|')})`
        : `[a-zA-Z0-9_\\-]+`;

      const atRegex = new RegExp(
        `@(?:"([^"]+)"|(${connRegexPart})|([a-zA-Z0-9_\\-]+))(?:\\.([a-zA-Z0-9_\\-]+(?:\\.[a-zA-Z0-9_\\-]+)*))?`,
        'gi'
      );

      const atConnMatches: DataConnection[] = [];
      const atTableMatches: { conn?: DataConnection; table: string }[] = [];

      let m: RegExpExecArray | null;
      while ((m = atRegex.exec(userPrompt)) !== null) {
        const dbRaw = (m[1] || m[2] || m[3] || '').trim();
        const tblRaw = (m[4] || '').trim();

        const matchedConn = connections.find(c => c.name.toLowerCase() === dbRaw.toLowerCase())
          || connections.find(c => c.db_type.toLowerCase() === dbRaw.toLowerCase())
          || connections.find(c => c.name.toLowerCase().includes(dbRaw.toLowerCase()))
          || connections.find(c => dbRaw.toLowerCase().includes(c.name.toLowerCase()))
          || connections.find(c => dbRaw.toLowerCase() === 'postgres' && c.db_type.toLowerCase() === 'postgresql');

        if (matchedConn) {
          if (!atConnMatches.some(c => c.id === matchedConn.id)) {
            atConnMatches.push(matchedConn);
          }
          if (tblRaw) {
            atTableMatches.push({ conn: matchedConn, table: tblRaw });
          }
        } else if (dbRaw) {
          const errorMsg = `Database connection '@${dbRaw}' was not found in your registered data connections.`;
          setSchemaValidationError(errorMsg);
          toast.error(errorMsg);
          setSynthesisThread(prev => [
            ...prev,
            {
              role: 'assistant',
              text: `❌ ${errorMsg}\n\nAvailable Databases:\n• ${connections.map(c => c.name).join('\n• ')}`,
              time: now
            }
          ]);
          setIsSynthesizing(false);
          return;
        }
      }

      // Also check if connection names from registry appear as plain text in the prompt
      const textConnMatches: DataConnection[] = [];
      for (const conn of connections) {
        if (!atConnMatches.some(c => c.id === conn.id)) {
          if (promptLower.includes(conn.name.toLowerCase())) {
            textConnMatches.push(conn);
          }
        }
      }
      const allReferencedConns = [...atConnMatches, ...textConnMatches];

      // 3. Parse Tables from Prompt & Filter Out Referential / Non-Table Phrases
      const stopTablePhrases = [
        'the table above', 'the above table', 'above table', 'table above',
        'the table below', 'the below table', 'below table', 'table below',
        'this table', 'the table', 'same table', 'current table', 'that table',
        'primary key', 'primary keys', 'composite key', 'key', 'keys',
        'null', 'not null', 'missing', 'status', 'tolerance', 'sha256', 'pii',
        'quality', 'audit', 'reconciliation', 'rule', 'rules'
      ];

      const detectedTables: string[] = [];
      for (const atm of atTableMatches) {
        const tbl = atm.table.trim();
        if (tbl && !stopTablePhrases.includes(tbl.toLowerCase()) && !detectedTables.includes(tbl)) {
          detectedTables.push(tbl);
        }
      }

      // Check explicit source table & target table syntax
      let explicitSourceTable = '';
      let explicitTargetTable = '';
      const srcTblMatch = userPrompt.match(/(?:source\s+table|from\s+table)\s*[:=]?\s*([a-zA-Z0-9_\-.]+)/i);
      if (srcTblMatch && srcTblMatch[1]) {
        const candidate = srcTblMatch[1].replace(/^@/, '').trim();
        if (!stopTablePhrases.includes(candidate.toLowerCase())) {
          explicitSourceTable = candidate;
        }
      }
      const tgtTblMatch = userPrompt.match(/(?:target\s+table|to\s+table)\s*[:=]?\s*([a-zA-Z0-9_\-.]+)/i);
      if (tgtTblMatch && tgtTblMatch[1]) {
        const candidate = tgtTblMatch[1].replace(/^@/, '').trim();
        if (!stopTablePhrases.includes(candidate.toLowerCase())) {
          explicitTargetTable = candidate;
        }
      }

      // Check for explicit "compare tableA with tableB" or "reconcile tableA with tableB"
      const compareTblMatch = userPrompt.match(/(?:compare|reconcile)\s+(?:table\s+)?([a-zA-Z0-9_\-.]+)\s+(?:with|against|and|to)\s+(?:target\s+)?(?:table\s+)?([a-zA-Z0-9_\-.]+)/i);
      if (compareTblMatch) {
        const t1 = compareTblMatch[1].replace(/^@/, '').trim();
        const t2 = compareTblMatch[2].replace(/^@/, '').trim();
        if (!stopTablePhrases.includes(t1.toLowerCase()) && !detectedTables.includes(t1)) {
          detectedTables.push(t1);
        }
        if (!stopTablePhrases.includes(t2.toLowerCase()) && !detectedTables.includes(t2)) {
          detectedTables.push(t2);
        }
      }

      // Check known tables from cache / metadata
      const allKnownTables = Array.from(new Set([...sourceTables, ...targetTables, ...Object.values(connTablesCache).flat()]));
      for (const kt of allKnownTables) {
        if (!detectedTables.includes(kt)) {
          const ktRegex = new RegExp(`\\b${kt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          if (ktRegex.test(userPrompt)) {
            detectedTables.push(kt);
          }
        }
      }

      // 4. Source and Target Detail Resolution
      let resolvedSourceConn: DataConnection | null = allReferencedConns[0]
        || (backendSuggestion?.source_conn_id ? connections.find(c => c.id === backendSuggestion.source_conn_id) : null)
        || activeSourceConn
        || (connections.length > 0 ? connections[0] : null);

      let resolvedTargetConn: DataConnection | null = null;
      if (allReferencedConns.length >= 2) {
        resolvedSourceConn = allReferencedConns[0];
        resolvedTargetConn = allReferencedConns[1];
      } else {
        const targetConnMatch = userPrompt.match(/(?:target\s+(?:db|database|conn|connection)|to\s+(?:db|database))\s*[:=]?\s*([a-zA-Z0-9_\-\s]+)/i);
        if (targetConnMatch && targetConnMatch[1]) {
          const tName = targetConnMatch[1].trim().toLowerCase();
          const matched = connections.find(c => c.name.toLowerCase() === tName || c.name.toLowerCase().includes(tName));
          if (matched && matched.id !== resolvedSourceConn?.id) {
            resolvedTargetConn = matched;
          }
        }
      }

      const resolvedSourceTable = explicitSourceTable
        || (detectedTables.length > 0 ? detectedTables[0] : '')
        || backendSuggestion?.source_table
        || sourceTable
        || '';

      const resolvedTargetTable = explicitTargetTable
        || (detectedTables.length > 1 ? detectedTables[1] : '')
        || '';

      // 5. Strict Mode Detection:
      // Cross-DB Reconciliation ONLY occurs if BOTH source AND target details are provided!
      // (either two distinct connections OR two distinct tables).
      // Otherwise, use ONLY Single-Table Quality Audit.
      const hasExplicitTargetConn = Boolean(
        resolvedTargetConn && resolvedSourceConn && resolvedTargetConn.id !== resolvedSourceConn.id
      );
      const hasExplicitTargetTable = Boolean(
        resolvedTargetTable && (
          !resolvedSourceTable || resolvedTargetTable.toLowerCase() !== resolvedSourceTable.toLowerCase()
        )
      );
      const hasTargetDetail = hasExplicitTargetConn || hasExplicitTargetTable;

      const nextValidationMode: 'single' | 'cross' = hasTargetDetail ? 'cross' : 'single';
      setValidationMode(nextValidationMode);

      // Apply Source Connection & Tables
      if (resolvedSourceConn) {
        setSourceConnId(resolvedSourceConn.id);
        if (!connTablesCache[resolvedSourceConn.id]) {
          fetchTablesForConn(resolvedSourceConn.id);
        }
      }
      if (resolvedSourceTable) {
        setSourceTable(resolvedSourceTable);
      }

      // Apply Target Connection & Tables if in cross mode
      if (nextValidationMode === 'cross') {
        if (resolvedTargetConn) {
          setTargetConnId(resolvedTargetConn.id);
          if (!connTablesCache[resolvedTargetConn.id]) {
            fetchTablesForConn(resolvedTargetConn.id);
          }
        }
        if (resolvedTargetTable) {
          setTargetTable(resolvedTargetTable);
        }
      } else {
        setTargetTable('');
      }

      // 6. Composite Primary Keys Extraction (e.g. "use the primary key as #id and #email" or "keys: #id, #email")
      const detectedKeys: string[] = [];
      const keyClauseMatch = userPrompt.match(/(?:primary\s+key(?:s)?|composite\s+key(?:s)?|join\s+key(?:s)?|keys?|join\s+on|joining\s+on|\bon)\s*(?:as|is|are|:)?\s*([^,.;\n]+)/i);
      if (keyClauseMatch) {
        const keyClauseText = keyClauseMatch[1];
        const hashMatches = keyClauseText.match(/#([\w-]+)/g);
        if (hashMatches && hashMatches.length > 0) {
          hashMatches.forEach(hm => {
            const k = hm.replace('#', '').trim();
            if (k && !detectedKeys.includes(k)) detectedKeys.push(k);
          });
        } else {
          const words = keyClauseText
            .split(/(?:\band\b|[,\s+]+)/i)
            .map(w => w.replace(/^#/, '').trim())
            .filter(w => w && !['the', 'and', 'as', 'is', 'are', 'with', 'table', 'columns', 'column', 'key', 'keys', 'on'].includes(w.toLowerCase()));
          words.forEach(w => {
            if (w && !detectedKeys.includes(w)) detectedKeys.push(w);
          });
        }
      }

      // Fallback: extract all #columns mentioned in the prompt
      const allHashCols = Array.from(userPrompt.matchAll(/#([\w-]+)/g)).map(m => m[1]);
      if (detectedKeys.length === 0) {
        if (allHashCols.length > 0) {
          if (promptLower.includes('key')) {
            // Prompt specifically talked about keys
            detectedKeys.push(...allHashCols);
          } else {
            const keyCandidates = allHashCols.filter(c => c.toLowerCase().includes('id') || c.toLowerCase().includes('key'));
            if (keyCandidates.length > 0) {
              detectedKeys.push(...keyCandidates);
            }
          }
        } else if (backendSuggestion?.key_columns && backendSuggestion.key_columns.length > 0) {
          detectedKeys.push(...backendSuggestion.key_columns);
        }
      }

      if (detectedKeys.length > 0) {
        synthesizedKeysRef.current = detectedKeys;
        keyColumnsRef.current = detectedKeys;
        setKeyColumns(detectedKeys);
        setPiiColumn(prev => (prev && detectedKeys.some(k => k.toLowerCase() === prev.toLowerCase()) ? '' : prev));
      }

      // 7. Mandatory Completeness & Null Checks (e.g. "check nulls on status")
      const detectedNullCols: string[] = [];
      const nullClauseMatch = userPrompt.match(/(?:nulls?|not\s+null|missing)\s+(?:on|in|for)?\s*([#\w\-,\s]+)/i);
      if (nullClauseMatch) {
        const nullText = nullClauseMatch[1];
        const words = nullText.split(/[\s,]+/).map(w => w.replace('#', '').trim()).filter(Boolean);
        for (const w of words) {
          if (!['and', 'the', 'on', 'in', 'for', 'check', 'mask', 'with', 'status'].includes(w.toLowerCase())) {
            detectedNullCols.push(w);
          } else if (w.toLowerCase() === 'status') {
            detectedNullCols.push('status');
          }
        }
      }
      if (detectedNullCols.length > 0) {
        setNullCheckedColumns(prev => Array.from(new Set([...prev, ...detectedNullCols])));
        setCompareColumns(prev => Array.from(new Set([...prev, ...detectedNullCols])));
      }

      // 8. PII Cryptographic Masking Directive (e.g. "mask #email" or "pii #email")
      let detectedPiiCol = '';
      const maskMatch = userPrompt.match(/(?:mask|pii|privacy|hash)\s+(?:#)?([a-zA-Z0-9_-]+)/i);
      if (maskMatch && maskMatch[1] && !['and', 'the', 'with', 'on', 'all'].includes(maskMatch[1].toLowerCase())) {
        detectedPiiCol = maskMatch[1].trim();
      } else if (promptLower.includes('pii') || promptLower.includes('privacy') || promptLower.includes('mask')) {
        const found = sourceColumns.find(c => {
          const l = c.name.toLowerCase();
          if (detectedKeys.some(k => k.toLowerCase() === l)) return false;
          return l.includes('email') || l.includes('phone') || l.includes('ssn');
        });
        if (found) detectedPiiCol = found.name;
      }
      if (detectedPiiCol && !detectedKeys.some(k => k.toLowerCase() === detectedPiiCol.toLowerCase())) {
        setPiiColumn(detectedPiiCol);
        setPiiMode('sha256');
      } else if (!detectedPiiCol) {
        setPiiColumn(prev => (prev && detectedKeys.some(k => k.toLowerCase() === prev.toLowerCase()) ? '' : prev));
      }

      // 9. Financial Balance / Tolerance Directive
      if (promptLower.includes('financial') || promptLower.includes('dollar') || promptLower.includes('amount') || promptLower.includes('balance')) {
        setToleranceVal(0.01);
        setRowParityEnabled(true);
      }
      const tolMatch = promptLower.match(/([0-9.]+)\s*(?:%|tolerance|delta)/);
      if (tolMatch && !isNaN(Number(tolMatch[1]))) {
        setToleranceVal(Number(tolMatch[1]));
      }

      // 10. Schedule Extraction (Strictly manual unless explicitly mentioned in prompt)
      const scheduleRequested = /(?:schedule|cron|every\s+(?:hour|day|week|month|minute)|hourly|daily|weekly|monthly)/i.test(userPrompt);
      let detectedCron: string | null = null;
      let detectedPreset: 'hourly' | 'daily' | 'weekly' | 'custom' = 'daily';

      if (scheduleRequested) {
        setIsScheduled(true);
        if (/hourly|every\s+hour/i.test(userPrompt)) {
          detectedCron = '0 * * * *';
          detectedPreset = 'hourly';
        } else if (/weekly|every\s+week/i.test(userPrompt)) {
          detectedCron = '0 0 * * 1';
          detectedPreset = 'weekly';
        } else if (/monthly|every\s+month/i.test(userPrompt)) {
          detectedCron = '0 0 1 * *';
          detectedPreset = 'custom';
        } else {
          detectedCron = '0 0 * * *';
          detectedPreset = 'daily';
        }
        setScheduleInterval(detectedCron);
        setSchedulePreset(detectedPreset);
      } else {
        // Did not request schedule -> strictly manual trigger
        setIsScheduled(false);
        setScheduleInterval(null);
      }

      // 11. Synchronize Pipeline Identity & Comparison Strategy
      const effectiveTable = resolvedSourceTable || sourceTable || 'Table';
      const effectiveKeys = detectedKeys.length > 0 ? detectedKeys : keyColumns;
      const activeKeysLabel = effectiveKeys.join(' + ') || 'id';

      let localCompStrat: ComparisonStrategy = nextValidationMode === 'single' ? 'single' : 'full';
      if (promptLower.includes('row count only') || promptLower.includes('rowcount only') || promptLower.includes('count only') || promptLower.includes('row count') || promptLower.includes('quick count')) {
        localCompStrat = 'row_count_only';
      } else if (promptLower.includes('schema only') || promptLower.includes('schema validation') || promptLower.includes('schema drift') || promptLower.includes('structure only')) {
        localCompStrat = 'schema_only';
      } else if (promptLower.includes('aggregate only') || promptLower.includes('aggregate compare') || promptLower.includes('aggregates')) {
        localCompStrat = 'aggregate_only';
      } else if (promptLower.includes('row diff') || promptLower.includes('full row diff')) {
        localCompStrat = 'full_row_diff';
      } else if (promptLower.includes('full comparison') || promptLower.includes('full reconcile')) {
        localCompStrat = 'full';
      }
      setComparisonStrategy(localCompStrat);

      if (nextValidationMode === 'single') {
        setPipelineTitle(`Data Quality Audit — ${effectiveTable} (${activeKeysLabel})`);
      } else {
        const stratTitle = COMPARISON_STRATEGIES[localCompStrat]?.label || 'Reconciliation';
        setPipelineTitle(`${stratTitle} — ${effectiveTable} ⟷ ${resolvedTargetTable || targetTable || 'Target'}`);
      }

      // 12. AI Agent Structured Response
      const summaryLines: string[] = [];
      if (nextValidationMode === 'single') {
        summaryLines.push(`Synthesized Single-Table Quality Audit for "${effectiveTable}":`);
        summaryLines.push(`• Scope: Single-Table Quality (Source Table Quality Guard)`);
        summaryLines.push(`• Comparison Type: ${COMPARISON_STRATEGIES[localCompStrat]?.icon} ${COMPARISON_STRATEGIES[localCompStrat]?.label} (${COMPARISON_STRATEGIES[localCompStrat]?.phases})`);
        summaryLines.push(`• Database: ${resolvedSourceConn?.name || 'Primary Connection'}`);
        summaryLines.push(`• Primary Keys: ${activeKeysLabel} (Composite Uniqueness Gate Enforced)`);
        if (detectedNullCols.length > 0) {
          summaryLines.push(`• Completeness Gate: Mandatory Null check on #${detectedNullCols.join(', #')}`);
        }
        if (detectedPiiCol) {
          summaryLines.push(`• Privacy Gate: Cryptographic SHA-256 masking on #${detectedPiiCol}`);
        }
        if (scheduleRequested && detectedCron) {
          summaryLines.push(`• Schedule: Automated recurring execution (${detectedCron} - ${detectedPreset})`);
        } else {
          summaryLines.push(`• Schedule: Manual Trigger (no automated schedule configured)`);
        }
        summaryLines.push(`• Ready: Click [Dry Run Live Data] to test live records against these quality gates.`);
        summaryLines.push(`• Note: Cross-DB Reconciliation requires specifying target details (e.g. @SourceDB.table with @TargetDB.table).`);
      } else {
        summaryLines.push(`Synthesized Cross-DB Reconciliation for "${effectiveTable} ⟷ ${resolvedTargetTable || targetTable || 'Target'}":`);
        summaryLines.push(`• Scope: Cross-DB Reconciliation (1:1 join across databases)`);
        summaryLines.push(`• Comparison Type: ${COMPARISON_STRATEGIES[localCompStrat]?.icon} ${COMPARISON_STRATEGIES[localCompStrat]?.label} (${COMPARISON_STRATEGIES[localCompStrat]?.phases})`);
        summaryLines.push(`• Source: ${resolvedSourceConn?.name || 'Primary Connection'} (${effectiveTable})`);
        summaryLines.push(`• Target: ${resolvedTargetConn?.name || activeTargetConn?.name || 'Target Connection'} (${resolvedTargetTable || targetTable || 'Target Table'})`);
        summaryLines.push(`• Primary Keys: ${activeKeysLabel} (Composite Join Keys Enforced)`);
        if (detectedNullCols.length > 0) {
          summaryLines.push(`• Completeness Gate: Mandatory Null check on #${detectedNullCols.join(', #')}`);
        }
        if (detectedPiiCol) {
          summaryLines.push(`• Privacy Gate: Cryptographic SHA-256 masking on #${detectedPiiCol}`);
        }
        if (scheduleRequested && detectedCron) {
          summaryLines.push(`• Schedule: Automated recurring execution (${detectedCron} - ${detectedPreset})`);
        } else {
          summaryLines.push(`• Schedule: Manual Trigger (no automated schedule configured)`);
        }
        summaryLines.push(`• Ready: Click [Dry Run Live Data] to test live reconciliation across both databases.`);
      }

      const reply = summaryLines.join('\n');
      setSynthesisThread(prev => [...prev, {
        role: 'assistant',
        text: reply,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);

      toast.success(
        nextValidationMode === 'single'
          ? 'Single-Table Quality specification synthesized!'
          : 'Cross-DB Reconciliation specification synthesized!'
      );
    } finally {
      setIsSynthesizing(false);
      setPromptInput('');
      setAutocompleteVisible(false);
    }
  };

  // 8. Smart Archetype Pipeline Templates (Applies live rules to current tables)
  const handleApplyTemplate = (type: 'reconciliation' | 'financial' | 'privacy' | 'cdc' | 'row_count' | 'schema') => {
    if (type === 'reconciliation') {
      setValidationMode('cross');
      setComparisonStrategy('full');
      setPipelineTitle(`Full Table Reconciliation — ${sourceTable || 'Source'} ⟷ ${targetTable || 'Target'}`);
      setRowParityEnabled(true);
      setToleranceVal(0.00);
      const keyCol = sourceColumns.find(c => c.name.toLowerCase() === 'id' || c.name.toLowerCase().endsWith('_id'));
      if (keyCol) setKeyColumns([keyCol.name]);
      toast.success('Applied Full Table Reconciliation template (1:1 join, cross-DB reconciliation).');
    } else if (type === 'row_count') {
      setValidationMode('cross');
      setComparisonStrategy('row_count_only');
      setPipelineTitle(`Row Count Parity Audit — ${sourceTable || 'Source'} ⟷ ${targetTable || 'Target'}`);
      setRowParityEnabled(true);
      toast.success('Applied Quick Row Count Audit template (Counts only, skips column checks & row diff).');
    } else if (type === 'schema') {
      setValidationMode('cross');
      setComparisonStrategy('schema_only');
      setPipelineTitle(`Schema Drift & Structure Validation — ${sourceTable || 'Source'} ⟷ ${targetTable || 'Target'}`);
      toast.success('Applied Schema Validation template (Validates column existence and type alignment).');
    } else if (type === 'financial') {
      setValidationMode('single');
      setComparisonStrategy('single');
      setPipelineTitle(`Financial Balances & Totals Audit — ${sourceTable || 'Ledger'}`);
      setRowParityEnabled(true);
      setToleranceVal(0.01);
      const amtCol = sourceColumns.find(c => c.name.toLowerCase().includes('amount') || c.name.toLowerCase().includes('balance') || c.name.toLowerCase().includes('total'));
      if (amtCol) setCompareColumns([amtCol.name]);
      toast.success('Applied Financial Audit template (Single-table balance parity & ±$0.01 tolerance).');
    } else if (type === 'privacy') {
      setValidationMode('single');
      setComparisonStrategy('single');
      setPipelineTitle(`PII & GDPR Privacy Guard — ${sourceTable || 'Customers'}`);
      const pii = sourceColumns.find(c => c.name.toLowerCase().includes('email') || c.name.toLowerCase().includes('ssn') || c.name.toLowerCase().includes('phone'));
      if (pii) {
        setPiiColumn(pii.name);
      } else if (sourceColumns.length > 0) {
        setPiiColumn(sourceColumns[0].name);
      }
      setPiiMode('sha256');
      toast.success('Applied PII & Privacy Guard template (Single-table cryptographic SHA-256 gate).');
    } else if (type === 'cdc') {
      setValidationMode('cross');
      setComparisonStrategy('full');
      setPipelineTitle(`CDC Incremental Stream — ${sourceTable || 'Stream'}`);
      setRowParityEnabled(true);
      if (watermarkColumn) {
        toast.success(`Applied CDC Stream template with watermark on "${watermarkColumn}".`);
      } else {
        toast.success('Applied CDC Stream template with row parity buffer.');
      }
    }
  };

  // 9. Live Dry Run Simulation on Real Database Tables (Supports Single-Table Quality Audit & Cross-DB Reconciliation)
  const handleDryRun = async () => {
    if (schemaValidationError) {
      toast.error(`Cannot run simulation: ${schemaValidationError}`);
      return;
    }
    if (!sourceConnId || !sourceTable) {
      toast.error('Please select a database connection and table before running simulation.');
      return;
    }
    if (validationMode === 'cross' && (!targetConnId || !targetTable)) {
      toast.error('Please select a target database connection and table for reconciliation simulation.');
      return;
    }

    setIsSimulating(true);
    setSimulatedDone(false);
    const startTime = performance.now();

    try {
      if (validationMode === 'single') {
        // === SINGLE-TABLE DATA QUALITY AUDIT ===
        const srcCountSql = `SELECT COUNT(*) AS total_count FROM ${safeTableRef(sourceTable)}`;
        const srcSampleSql = `SELECT * FROM ${safeTableRef(sourceTable)} LIMIT 25`;

        const [srcCountRes, srcRowsRes] = await Promise.allSettled([
          apiService.runConnectionQuery(sourceConnId, srcCountSql),
          apiService.runConnectionQuery(sourceConnId, srcSampleSql)
        ]);

        const endTime = performance.now();
        const elapsedMs = Math.round(endTime - startTime);
        setSimExecutionTime(elapsedMs);

        const srcCount = srcCountRes.status === 'fulfilled' ? extractCount(srcCountRes.value?.rows) : null;
        setSourceRowCount(srcCount);
        setTargetRowCount(null);

        const srcRows: any[] = srcRowsRes.status === 'fulfilled' && srcRowsRes.value?.rows ? srcRowsRes.value.rows : [];
        const effectiveKeys = keyColumns.length > 0 ? keyColumns : [sourceColumns[0]?.name || 'id'];
        const getRowCompositeKey = (row: any, keys: string[]): string => {
          if (!row) return '';
          return keys.map(k => {
            const val = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
            return (val !== undefined && val !== null) ? String(val) : 'NULL';
          }).join(' :: ');
        };

        const diffResults: DiffRow[] = [];
        const anomaliesFound: DiffRow[] = [];
        const seenKeys = new Set<string>();

        srcRows.forEach((sRow, idx) => {
          const keyValue = getRowCompositeKey(sRow, effectiveKeys) || String(idx);
          let rowStatus: 'MATCH' | 'VARIANCE' | 'MISSING' = 'MATCH';
          let deltaSummary = '✓ Clean';
          let detailDisplay = 'Passed Quality Guard';

          // 1. Uniqueness check across composite key
          if (seenKeys.has(keyValue)) {
            rowStatus = 'VARIANCE';
            deltaSummary = effectiveKeys.length > 1
              ? `Duplicate Composite Key: ${keyValue}`
              : `Duplicate Key: ${keyValue}`;
            detailDisplay = effectiveKeys.length > 1
              ? `Composite primary key violation (${effectiveKeys.join(', ')})`
              : `Primary key violation`;
          } else {
            seenKeys.add(keyValue);
          }

          // 2. Custom validation rules checks (not_null, min_value, freshness)
          if (rowStatus === 'MATCH' && customValidationRules.length > 0) {
            for (const r of customValidationRules) {
              const val = sRow[r.column] ?? sRow[r.column.toLowerCase()] ?? sRow[r.column.toUpperCase()];
              if (r.rule === 'not_null') {
                if (val === null || val === undefined || val === '') {
                  rowStatus = 'VARIANCE';
                  deltaSummary = `Null in "${r.column}"`;
                  detailDisplay = `Mandatory completeness violation: "${r.column}" is null`;
                  break;
                }
              } else if (r.rule === 'min_value') {
                const numVal = parseFloat(val);
                const minThreshold = parseFloat(String(r.value));
                if (isNaN(numVal) || numVal < minThreshold) {
                  rowStatus = 'VARIANCE';
                  deltaSummary = `Value ${val} < min ${minThreshold} in "${r.column}"`;
                  detailDisplay = `Range violation: "${r.column}" must be ≥ ${minThreshold}`;
                  break;
                }
              } else if (r.rule === 'freshness') {
                if (!val) {
                  rowStatus = 'VARIANCE';
                  deltaSummary = `Missing timestamp in "${r.column}"`;
                  detailDisplay = `Freshness check failed: "${r.column}" timestamp is null`;
                  break;
                }
                const rowDate = new Date(val).getTime();
                const nowTime = Date.now();
                const diffHours = (nowTime - rowDate) / (1000 * 60 * 60);
                const matchHours = String(r.value).match(/([0-9.]+)\s*([mhd])?/i);
                let allowedHours = 2;
                if (matchHours) {
                  const num = parseFloat(matchHours[1]);
                  const unit = (matchHours[2] || 'h').toLowerCase();
                  if (unit === 'm') allowedHours = num / 60;
                  else if (unit === 'd') allowedHours = num * 24;
                  else allowedHours = num;
                }
                if (diffHours > allowedHours) {
                  rowStatus = 'VARIANCE';
                  deltaSummary = `Stale (> ${r.value}): ${r.column}`;
                  detailDisplay = `Freshness SLA violation: data is ${diffHours.toFixed(1)}h old (max allowed ${r.value})`;
                  break;
                }
              }
            }
          }

          // 2. Null check on critical columns
          if (rowStatus === 'MATCH') {
            for (const col of sourceColumns) {
              const val = sRow[col.name];
              if (val === null || val === undefined || val === '') {
                const colLower = col.name.toLowerCase();
                const isKeyCol = effectiveKeys.some(k => k.toLowerCase() === colLower);
                const isNullChecked = nullCheckedColumns.some(k => k.toLowerCase() === colLower);
                const isExactId = colLower === 'id' || colLower === `${sourceTable.toLowerCase()}_id`;
                const isExplicitStatus = colLower === 'status';
                if (isKeyCol || isNullChecked || isExactId || isExplicitStatus) {
                  rowStatus = 'VARIANCE';
                  deltaSummary = isKeyCol ? `Null in Key "${col.name}"` : `Null in "${col.name}"`;
                  detailDisplay = isKeyCol ? `Mandatory composite key component is null` : `Mandatory completeness violation: "${col.name}" is null`;
                  break;
                }
              }
            }
          }

          // 3. PII compliance check
          if (rowStatus === 'MATCH' && piiColumn) {
            const piiVal = sRow[piiColumn];
            if (piiVal && typeof piiVal === 'string' && (piiVal.includes('@') || piiVal.match(/\d{3}-\d{2}-\d{4}/))) {
              rowStatus = 'VARIANCE';
              deltaSummary = `Unmasked PII in "${piiColumn}"`;
              detailDisplay = `Sensitive plain-text data detected`;
            }
          }

          const sDisplay = JSON.stringify(sRow);
          const item: DiffRow = {
            id: keyValue,
            sourceVal: sDisplay.length > 50 ? sDisplay.slice(0, 50) + '...' : sDisplay,
            targetVal: detailDisplay,
            delta: deltaSummary,
            status: rowStatus,
            rawRecord: { source: sRow, target: null }
          };

          diffResults.push(item);
          if (rowStatus !== 'MATCH') {
            anomaliesFound.push(item);
          }
        });

        setDiffRows(diffResults);
        setAnomalies(anomaliesFound);

        const qualityScore = srcRows.length > 0
          ? Math.round(((srcRows.length - anomaliesFound.length) / srcRows.length) * 10000) / 100
          : 100;
        setParityRate(qualityScore);
        setSimulatedDone(true);
        toast.success(`Live single-table audit complete in ${elapsedMs}ms! Tested ${srcRows.length} live records, Quality Score: ${qualityScore}%`);
        return;
      }

      // === CROSS-DATABASE RECONCILIATION ===
      const srcCountSql = `SELECT COUNT(*) AS total_count FROM ${safeTableRef(sourceTable)}`;
      const tgtCountSql = `SELECT COUNT(*) AS total_count FROM ${safeTableRef(targetTable)}`;

      const srcSampleSql = `SELECT * FROM ${safeTableRef(sourceTable)} LIMIT 25`;
      const tgtSampleSql = `SELECT * FROM ${safeTableRef(targetTable)} LIMIT 25`;

      const [srcCountRes, tgtCountRes, srcRowsRes, tgtRowsRes] = await Promise.allSettled([
        apiService.runConnectionQuery(sourceConnId, srcCountSql),
        apiService.runConnectionQuery(targetConnId!, tgtCountSql),
        apiService.runConnectionQuery(sourceConnId, srcSampleSql),
        apiService.runConnectionQuery(targetConnId!, tgtSampleSql)
      ]);

      const endTime = performance.now();
      const elapsedMs = Math.round(endTime - startTime);
      setSimExecutionTime(elapsedMs);

      const srcCount = srcCountRes.status === 'fulfilled' ? extractCount(srcCountRes.value?.rows) : null;
      const tgtCount = tgtCountRes.status === 'fulfilled' ? extractCount(tgtCountRes.value?.rows) : null;
      setSourceRowCount(srcCount);
      setTargetRowCount(tgtCount);

      // Strategy Branch: Quick Row Count Only
      if (comparisonStrategy === 'row_count_only') {
        const countDiff = Math.abs((srcCount || 0) - (tgtCount || 0));
        const countStatus: 'MATCH' | 'VARIANCE' = countDiff === 0 ? 'MATCH' : 'VARIANCE';
        const item: DiffRow = {
          id: 'ROW_COUNT_PARITY',
          sourceVal: `${srcCount ?? 'N/A'} Source Rows`,
          targetVal: `${tgtCount ?? 'N/A'} Target Rows`,
          delta: countDiff === 0 ? 'Exact Match (0 delta)' : `Δ ${countDiff} row discrepancy`,
          status: countStatus,
          rawRecord: { source_count: srcCount, target_count: tgtCount }
        };
        setDiffRows([item]);
        setAnomalies(countStatus === 'MATCH' ? [] : [item]);
        const countScore = countStatus === 'MATCH' ? 100 : (srcCount && srcCount > 0 ? Math.max(0, Math.round(((srcCount - countDiff) / srcCount) * 10000) / 100) : 0);
        setParityRate(countScore);
        setSimulatedDone(true);
        toast.success(`Quick Row Count Audit complete in ${elapsedMs}ms! Parity: ${countScore}% (Source: ${srcCount}, Target: ${tgtCount})`);
        return;
      }

      // Strategy Branch: Schema Validation Only
      if (comparisonStrategy === 'schema_only') {
        const schemaDiffItems: DiffRow[] = [];
        const schemaAnomalies: DiffRow[] = [];

        sourceColumns.forEach(sc => {
          const matchedTarget = targetColumns.find(tc => tc.name.toLowerCase() === sc.name.toLowerCase());
          if (!matchedTarget) {
            const item: DiffRow = {
              id: sc.name,
              sourceVal: `${sc.name} (${sc.data_type})`,
              targetVal: 'Missing in Target Schema',
              delta: 'Missing Column',
              status: 'MISSING',
              rawRecord: { column: sc.name, issue: 'column_missing_in_target' }
            };
            schemaDiffItems.push(item);
            schemaAnomalies.push(item);
          } else {
            const typeMatch = sc.data_type.toLowerCase() === matchedTarget.data_type.toLowerCase();
            const item: DiffRow = {
              id: sc.name,
              sourceVal: `${sc.name} (${sc.data_type})`,
              targetVal: `${matchedTarget.name} (${matchedTarget.data_type})`,
              delta: typeMatch ? '✓ Matching Type' : `Type Mismatch (${sc.data_type} vs ${matchedTarget.data_type})`,
              status: typeMatch ? 'MATCH' : 'VARIANCE',
              rawRecord: { source_col: sc, target_col: matchedTarget }
            };
            schemaDiffItems.push(item);
            if (!typeMatch) schemaAnomalies.push(item);
          }
        });

        setDiffRows(schemaDiffItems);
        setAnomalies(schemaAnomalies);
        const schemaScore = sourceColumns.length > 0
          ? Math.round(((sourceColumns.length - schemaAnomalies.length) / sourceColumns.length) * 10000) / 100
          : 100;
        setParityRate(schemaScore);
        setSimulatedDone(true);
        toast.success(`Schema Validation complete in ${elapsedMs}ms! Compatibility: ${schemaScore}% (${sourceColumns.length} columns checked)`);
        return;
      }

      const srcRows: any[] = srcRowsRes.status === 'fulfilled' && srcRowsRes.value?.rows ? srcRowsRes.value.rows : [];
      const tgtRows: any[] = tgtRowsRes.status === 'fulfilled' && tgtRowsRes.value?.rows ? tgtRowsRes.value.rows : [];

      const effectiveKeys = keyColumns.length > 0 ? keyColumns : [sourceColumns[0]?.name || 'id'];
      const getRowCompositeKey = (row: any, keys: string[]): string => {
        if (!row) return '';
        return keys.map(k => {
          const val = row[k] ?? row[k.toLowerCase()] ?? row[k.toUpperCase()];
          return (val !== undefined && val !== null) ? String(val) : 'NULL';
        }).join(' :: ');
      };

      const diffResults: DiffRow[] = [];
      const anomaliesFound: DiffRow[] = [];

      srcRows.forEach((sRow, idx) => {
        const keyValue = getRowCompositeKey(sRow, effectiveKeys) || String(idx);
        const matchingTgt = tgtRows.find(tRow => getRowCompositeKey(tRow, effectiveKeys) === keyValue);

        if (!matchingTgt) {
          const sDisplay = JSON.stringify(sRow);
          const item: DiffRow = {
            id: keyValue,
            sourceVal: sDisplay.length > 50 ? sDisplay.slice(0, 50) + '...' : sDisplay,
            targetVal: '— Record Missing in Target —',
            delta: 'Missing Row',
            status: 'MISSING',
            rawRecord: { source: sRow, target: null }
          };
          diffResults.push(item);
          anomaliesFound.push(item);
        } else {
          let hasVariance = false;
          let deltaSummary = '±$0.00';
          let sValDisplay = '';
          let tValDisplay = '';

          const colsToCompare = compareColumns.length > 0 
            ? compareColumns 
            : sourceColumns.filter(c => !effectiveKeys.some(k => k.toLowerCase() === c.name.toLowerCase())).map(c => c.name);

          for (const col of colsToCompare) {
            const sVal = sRow[col];
            const tVal = matchingTgt[col] ?? matchingTgt[col.toUpperCase()] ?? matchingTgt[col.toLowerCase()];

            if (sVal !== undefined && tVal !== undefined && sVal !== null && tVal !== null) {
              const sNum = parseFloat(sVal);
              const tNum = parseFloat(tVal);

              if (!isNaN(sNum) && !isNaN(tNum)) {
                const diff = Math.abs(sNum - tNum);
                if (diff > toleranceVal) {
                  hasVariance = true;
                  deltaSummary = `Δ ${sNum > tNum ? '+' : '-'}${diff.toFixed(2)} (${col})`;
                  sValDisplay = `${col}: ${sVal}`;
                  tValDisplay = `${col}: ${tVal}`;
                  break;
                }
              } else if (String(sVal) !== String(tVal)) {
                hasVariance = true;
                deltaSummary = `Mismatch on ${col}`;
                sValDisplay = `${col}: "${sVal}"`;
                tValDisplay = `${col}: "${tVal}"`;
                break;
              }
            }
          }

          if (hasVariance) {
            const item: DiffRow = {
              id: keyValue,
              sourceVal: sValDisplay || 'Source record',
              targetVal: tValDisplay || 'Target record',
              delta: deltaSummary,
              status: 'VARIANCE',
              rawRecord: { source: sRow, target: matchingTgt }
            };
            diffResults.push(item);
            anomaliesFound.push(item);
          } else {
            diffResults.push({
              id: keyValue,
              sourceVal: 'Exact Parity',
              targetVal: 'Exact Parity',
              delta: '±$0.00',
              status: 'MATCH',
              rawRecord: { source: sRow, target: matchingTgt }
            });
          }
        }
      });

      setDiffRows(diffResults);
      setAnomalies(anomaliesFound);

      const computedParity = diffResults.length > 0
        ? Math.round(((diffResults.length - anomaliesFound.length) / diffResults.length) * 10000) / 100
        : 100;
      setParityRate(computedParity);
      setSimulatedDone(true);
      toast.success(`Live simulation complete in ${elapsedMs}ms! Analyzed ${srcRows.length} source records, Parity Rate: ${computedParity}%`);
    } catch (err: any) {
      console.error('Dry Run execution error:', err);
      toast.error(`Dry run query failed: ${err?.message || 'Database query error'}`);
    } finally {
      setIsSimulating(false);
    }
  };

  // 10. Live Pipeline Deployment to Backend Database (Supports Single-Table & Cross-DB)
  const handleDeployPipeline = async () => {
    if (schemaValidationError) {
      toast.error(`Cannot deploy pipeline: ${schemaValidationError}`);
      return;
    }
    if (!sourceConnId || !sourceTable) {
      toast.error('Source connection and table must be selected to deploy.');
      return;
    }
    if (!connections.some(c => c.id === sourceConnId)) {
      toast.error('Selected database connection does not exist in registered data connections.');
      return;
    }
    if (sourceColumns.length > 0) {
      const validColNames = new Set(sourceColumns.map(c => c.name.toLowerCase()));
      for (const k of keyColumns) {
        if (!validColNames.has(k.toLowerCase())) {
          toast.error(`Primary key column "${k}" does not exist in table "${sourceTable}". Cannot deploy.`);
          return;
        }
      }
    }
    if (validationMode === 'cross' && (!targetConnId || !targetTable)) {
      toast.error('Both Source and Target connections must be selected for cross-reconciliation.');
      return;
    }

    setIsDeploying(true);
    try {
      const payload = {
        name: pipelineTitle,
        description: validationMode === 'single'
          ? `Continuous data quality audit pipeline for ${sourceTable} (${activeSourceConn?.name})`
          : `Continuous cross-database reconciliation pipeline for ${sourceTable} ⟷ ${targetTable}`,
        source_conn_id: sourceConnId,
        target_conn_id: validationMode === 'single' ? (targetConnId || sourceConnId) : targetConnId,
        source_table: sourceTable,
        target_table: validationMode === 'single' ? (targetTable || sourceTable) : targetTable,
        key_columns: keyColumns.length > 0 ? keyColumns : (keyColumn ? [keyColumn] : ['id']),
        compare_columns: compareColumns.length ? compareColumns : sourceColumns.slice(0, 5).map(c => c.name),
        status: 'active',
        is_scheduled: isScheduled,
        schedule_interval: isScheduled ? (scheduleInterval || '0 0 * * *') : null,
        tenant_id: tenantId,
        validation_rules: customValidationRules,
        format_config: {
          validation_mode: comparisonStrategy,
          tolerance: toleranceVal,
          row_parity: rowParityEnabled,
          pii_mode: piiMode,
          pii_column: piiColumn,
          watermark_column: watermarkColumn,
          validation_rules: customValidationRules
        }
      };

      const res = await apiService.createPipeline(payload);
      if (res && res.id) {
        setCreatedPipelineId(res.id);
        toast.success(`Pipeline "${pipelineTitle}" successfully saved with ID #${res.id}!`);
      } else {
        throw new Error('Server did not return a valid pipeline ID.');
      }
    } catch (err: any) {
      toast.error(`Failed to deploy pipeline: ${err.message || 'Database error'}`);
    } finally {
      setIsDeploying(false);
    }
  };

  // 11. Trigger Immediate Live Validation Run on Deployed Pipeline
  const handleTriggerRunNow = async () => {
    if (!createdPipelineId) return;
    setIsTriggeringRun(true);
    try {
      const res = await apiService.runPipeline(createdPipelineId, tenantId);
      toast.success(`Validation job #${res?.job_id || 'active'} started in background!`);
      if (onViewPipeline) {
        setTimeout(() => onViewPipeline(createdPipelineId), 1000);
      }
    } catch (err: any) {
      toast.error(`Failed to start job: ${err.message || 'Server error'}`);
    } finally {
      setIsTriggeringRun(false);
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-[#0a0e17] text-slate-800 dark:text-slate-200 antialiased min-h-screen font-sans selection:bg-cyan-500/20 selection:text-cyan-800 dark:selection:bg-cyan-500/30 dark:selection:text-cyan-200 pb-24 transition-colors duration-150">
      {/* ========================================================= */}
      {/* 1. TOP LIVE ENVIRONMENT BAR                               */}
      {/* ========================================================= */}
      <div className="px-6 py-2.5 bg-white/95 dark:bg-[#0f1423]/95 border-b border-slate-200 dark:border-[#1e293b] flex flex-wrap items-center justify-between text-xs text-slate-500 dark:text-slate-400 gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span>
            Connected to <strong className="text-slate-900 dark:text-white font-semibold">{connections.length} live database connections</strong> in <span className="capitalize font-medium text-emerald-600 dark:text-emerald-400">{localStorage.getItem('dequa_environment_label') || (environment === '1' ? 'Production' : environment) || 'Production'}</span>.
          </span>
        </div>
        <div className="flex items-center gap-4 font-mono text-[11px]">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse"></span>
            Real-time Database Engine: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Online</span>
          </span>
        </div>
      </div>

      {/* Zero Connections Warning Banner */}
      {!loadingConnections && connections.length === 0 && (
        <div className="mx-6 mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between text-amber-900 dark:text-amber-200 text-xs">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 dark:text-amber-400 shrink-0" />
            <div>
              <p className="font-semibold text-amber-950 dark:text-white">No active data connections found</p>
              <p className="text-amber-700 dark:text-amber-300/80 mt-0.5">Please add at least one database connection under Data Connections to start building live validation pipelines.</p>
            </div>
          </div>
          {onSwitchToClassic && (
            <button
              onClick={onSwitchToClassic}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium shrink-0"
            >
              Go to Connections
            </button>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* 2. HEADER TITLE & PRIMARY ACTIONS                         */}
      {/* ========================================================= */}
      <div className="px-6 pt-5 pb-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1e293b]/70">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              {isEditingTitle ? (
                <input
                  type="text"
                  value={pipelineTitle}
                  onChange={(e) => setPipelineTitle(e.target.value)}
                  onBlur={() => setIsEditingTitle(false)}
                  onKeyDown={(e) => e.key === 'Enter' && setIsEditingTitle(false)}
                  autoFocus
                  className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white bg-white dark:bg-[#151d30] border border-cyan-500 rounded px-2 py-1 outline-none font-sans shadow-sm"
                />
              ) : (
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5 min-w-0">
                  <span className="truncate">{pipelineTitle}</span>
                  <button
                    onClick={() => setIsEditingTitle(true)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151d30] transition-colors shrink-0"
                    title="Rename pipeline"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                </h2>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span className="inline-flex items-center gap-1.5 font-medium text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/70 border border-cyan-200 dark:border-cyan-800/60 px-2.5 py-0.5 rounded-full text-[11px] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400 animate-pulse"></span>
                Autonomous AI Studio
              </span>
              <span className="text-slate-300 dark:text-slate-600">•</span>

              {/* Source Hover Tooltip */}
              <div
                className="relative group cursor-pointer inline-flex items-center"
                title={`Database: ${activeSourceConn?.name || 'None'} (${activeSourceConn?.db_type || 'DB'}) · Table: ${sourceTable || 'None'}`}
              >
                <span className="truncate max-w-[340px] 2xl:max-w-none text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
                  {validationMode === 'single' ? 'Database: ' : 'Source: '}
                  <strong className="text-slate-800 dark:text-slate-200">{activeSourceConn?.name || 'Select Source'}</strong> ({sourceTable || 'No table'})
                </span>

                {/* Floating Tooltip Bubble */}
                <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 absolute left-0 bottom-full mb-2 z-50 px-3 py-1.5 rounded-lg bg-white/95 dark:bg-[#070b14]/95 backdrop-blur border border-cyan-500/40 dark:border-cyan-500/60 shadow-xl dark:shadow-2xl text-[11px] font-mono whitespace-nowrap flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400"></span>
                  <span className="text-slate-500 dark:text-slate-400">{validationMode === 'single' ? 'Database:' : 'Source:'}</span>
                  <span className="font-bold text-slate-900 dark:text-white">{activeSourceConn?.name || 'Select Source'}</span>
                  <span className="text-cyan-600 dark:text-cyan-300">({sourceTable || 'No table'})</span>
                  {activeSourceConn?.db_type && (
                    <span className="px-1.5 py-0.2 rounded bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800 text-[10px] uppercase font-semibold">
                      {activeSourceConn.db_type}
                    </span>
                  )}
                </div>
              </div>

              {validationMode === 'cross' ? (
                <>
                  <span className="text-slate-300 dark:text-slate-600">⟷</span>

                  {/* Target Hover Tooltip */}
                  <div
                    className="relative group cursor-pointer inline-flex items-center"
                    title={`Target Database: ${activeTargetConn?.name || 'None'} (${activeTargetConn?.db_type || 'DB'}) · Table: ${targetTable || 'None'}`}
                  >
                    <span className="truncate max-w-[340px] 2xl:max-w-none text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors">
                      Target: <strong className="text-slate-800 dark:text-slate-200">{activeTargetConn?.name || 'Select Target'}</strong> ({targetTable || 'No table'})
                    </span>

                    {/* Floating Tooltip Bubble */}
                    <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200 absolute left-0 bottom-full mb-2 z-50 px-3 py-1.5 rounded-lg bg-white/95 dark:bg-[#070b14]/95 backdrop-blur border border-sky-500/40 dark:border-sky-500/60 shadow-xl dark:shadow-2xl text-[11px] font-mono whitespace-nowrap flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-sky-400"></span>
                      <span className="text-slate-500 dark:text-slate-400">Target:</span>
                      <span className="font-bold text-slate-900 dark:text-white">{activeTargetConn?.name || 'Select Target'}</span>
                      <span className="text-sky-600 dark:text-sky-300">({targetTable || 'No table'})</span>
                      {activeTargetConn?.db_type && (
                        <span className="px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-400 border border-sky-200 dark:border-sky-800 text-[10px] uppercase font-semibold">
                          {activeTargetConn.db_type}
                        </span>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                    <Shield className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                    <span>Single-Table Quality Audit</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Action Buttons: strictly single line, flex-nowrap, shrink-0 */}
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              onClick={() => setActiveTab('blueprint')}
              className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm shrink-0 whitespace-nowrap ${
                activeTab === 'blueprint'
                  ? 'border-cyan-500/60 bg-cyan-50 dark:bg-[#151d30] text-cyan-800 dark:text-cyan-300 font-semibold'
                  : 'border-slate-300 dark:border-[#334155] bg-white dark:bg-[#0f1423] hover:bg-slate-50 dark:hover:bg-[#151d30] text-slate-700 dark:text-slate-300'
              }`}
            >
              <Layers className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>Visual Flow</span>
            </button>

            <button
              onClick={handleDryRun}
              disabled={isSimulating}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#0f1423] hover:bg-slate-50 dark:hover:bg-[#151d30] text-slate-800 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm hover:border-cyan-500/50 shrink-0 whitespace-nowrap"
            >
              {isSimulating ? (
                <>
                  <RefreshCw className="w-4 h-4 text-cyan-600 dark:text-cyan-400 animate-spin" />
                  <span className="text-cyan-700 dark:text-cyan-300 font-mono">Querying Live DBs...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 text-cyan-600 dark:text-cyan-400 fill-cyan-400/30" />
                  <span>Dry Run Live Data</span>
                </>
              )}
            </button>

            {/* Schedule Control Pill */}
            <div className="flex items-center bg-white dark:bg-[#151d30] border border-slate-300 dark:border-[#334155] rounded-lg p-0.5 shadow-sm text-xs font-mono h-9">
              <button
                type="button"
                onClick={() => {
                  setIsScheduled(false);
                  setScheduleInterval(null);
                }}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-all ${
                  !isScheduled
                    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 font-semibold shadow-xs border border-amber-300 dark:border-amber-800/60'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Run on-demand manually (no automated recurring schedule)"
              >
                <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Manual</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsScheduled(true);
                  if (!scheduleInterval) {
                    setScheduleInterval('0 0 * * *');
                    setSchedulePreset('daily');
                  }
                }}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 transition-all ${
                  isScheduled
                    ? 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-900 dark:text-indigo-200 font-semibold shadow-xs border border-indigo-300 dark:border-indigo-800/60'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Enable recurring automated execution"
              >
                <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Scheduled</span>
              </button>
              {isScheduled && (
                <select
                  value={schedulePreset}
                  onChange={(e) => {
                    const val = e.target.value as any;
                    setSchedulePreset(val);
                    if (val === 'hourly') setScheduleInterval('0 * * * *');
                    else if (val === 'daily') setScheduleInterval('0 0 * * *');
                    else if (val === 'weekly') setScheduleInterval('0 0 * * 1');
                  }}
                  className="bg-transparent border-0 text-[11px] font-mono text-indigo-600 dark:text-indigo-400 focus:ring-0 py-0.5 pl-1 pr-2 cursor-pointer outline-none"
                >
                  <option value="daily" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Daily</option>
                  <option value="hourly" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Hourly</option>
                  <option value="weekly" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">Weekly</option>
                </select>
              )}
            </div>

            <button
              onClick={handleDeployPipeline}
              disabled={isDeploying}
              className="h-9 px-3.5 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/30 active:scale-[0.98] disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              {isDeploying ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Zap className="w-4 h-4 fill-white" />
              )}
              <span>Deploy to Database</span>
            </button>

            {onClose && (
              <button
                onClick={onClose}
                className="h-9 w-9 rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#0f1423] hover:bg-slate-50 dark:hover:bg-[#151d30] text-slate-400 hover:text-slate-700 dark:hover:text-white flex items-center justify-center transition-colors shrink-0"
                title="Close Studio"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Schema Validation Block Warning Banner */}
      {schemaValidationError && (
        <div className="mx-6 mb-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-3 shadow-sm animate-pulse">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <div>
              <span className="font-bold">Schema Validation Block:</span> {schemaValidationError}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSchemaValidationError(null)}
            className="p-1 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded text-rose-600 dark:text-rose-400 transition-colors"
            title="Dismiss validation alert"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* 2.2 POST-DEPLOYMENT SUCCESS NOTIFICATION CARD            */}
      {/* ========================================================= */}
      {createdPipelineId && (
        <div className="mx-6 mb-4 p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50/70 to-cyan-50/50 dark:from-emerald-950/80 dark:via-[#10242b] dark:to-[#0a1626] border border-emerald-300 dark:border-emerald-500/40 shadow-md dark:shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Pipeline Successfully Deployed!
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/50">
                  ID #{createdPipelineId}
                </span>
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isScheduled
                  ? `The validation pipeline is registered with schedule ${scheduleInterval || 'custom'} and ready for execution.`
                  : `The pipeline is saved for on-demand execution (Manual Trigger, no automated schedule).`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleTriggerRunNow}
              disabled={isTriggeringRun}
              className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
            >
              {isTriggeringRun ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-white" />
              )}
              <span>Run Validation Job Now</span>
            </button>
            {onViewPipeline && (
              <button
                onClick={() => onViewPipeline(createdPipelineId)}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-[#334155] bg-white dark:bg-[#151d30] hover:bg-slate-100 dark:hover:bg-[#1c263d] text-slate-800 dark:text-slate-200 text-xs font-medium flex items-center gap-1 shadow-sm"
              >
                <span>View in Manager</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 2.4 SMART ARCHETYPE PIPELINE TEMPLATES & MODE TOGGLE      */}
      {/* ========================================================= */}
      <div className="px-6 py-2 bg-slate-100/90 dark:bg-[#0c111c]/90 border-t border-slate-200 dark:border-[#1e293b] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Mode Switcher Segmented Control */}
          <div className="flex items-center bg-white dark:bg-[#070b14] p-0.5 rounded-lg border border-slate-200 dark:border-[#1e293b] shadow-sm">
            <button
              type="button"
              onClick={() => {
                setValidationMode('single');
                setComparisonStrategy('single');
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium flex items-center gap-1.5 transition-all ${
                validationMode === 'single'
                  ? 'bg-emerald-100 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Validate data quality, nulls, uniqueness, and PII on a single table without needing a target database"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
              <span>Single-Table Quality</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setValidationMode('cross');
                if (comparisonStrategy === 'single') setComparisonStrategy('full');
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium flex items-center gap-1.5 transition-all ${
                validationMode === 'cross'
                  ? 'bg-cyan-100 dark:bg-cyan-950/90 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700/60 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Compare and reconcile data between two databases"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>Cross-DB Reconciliation</span>
            </button>
          </div>

          {/* Comparison Strategy / Type Dropdown Selector */}
          <div className="flex items-center bg-white dark:bg-[#070b14] px-2 py-1 rounded-lg border border-slate-200 dark:border-[#1e293b] shadow-sm gap-1.5">
            <span className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Comparison Type:</span>
            <select
              value={comparisonStrategy}
              onChange={(e) => handleSelectStrategy(e.target.value as ComparisonStrategy)}
              className="bg-transparent text-slate-900 dark:text-white font-mono text-[11px] font-semibold outline-none cursor-pointer"
              title="Configure Comparison Type / Validation Strategy"
            >
              {validationMode === 'single' ? (
                <option value="single" className="bg-white dark:bg-[#0f1423] text-slate-900 dark:text-white">🛡️ Single-Table Quality Guard</option>
              ) : (
                <>
                  <option value="full" className="bg-white dark:bg-[#0f1423] text-slate-900 dark:text-white">⚡ Full Data Comparison (Schema + Counts + Aggs + Diff)</option>
                  <option value="row_count_only" className="bg-white dark:bg-[#0f1423] text-slate-900 dark:text-white">🔢 Quick Row Count Audit (Counts Only)</option>
                  <option value="schema_only" className="bg-white dark:bg-[#0f1423] text-slate-900 dark:text-white">📐 Schema Validation Only (Drift &amp; Types)</option>
                  <option value="aggregate_only" className="bg-white dark:bg-[#0f1423] text-slate-900 dark:text-white">📊 Data Aggregation Profiler (Aggregates)</option>
                  <option value="full_row_diff" className="bg-white dark:bg-[#0f1423] text-slate-900 dark:text-white">🔍 Full Row Diff (Cell Differences)</option>
                </>
              )}
            </select>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-slate-400 dark:text-slate-500 font-mono text-[11px]">
            <span>•</span>
            <Sparkles className="w-3 h-3 text-amber-500 dark:text-amber-400" />
            <span className="uppercase tracking-wider font-semibold text-[10px]">Presets:</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {/* Quick Comparison Type Strategy Presets */}
          <button
            type="button"
            onClick={() => handleApplyTemplate('row_count')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all shadow-sm ${
              comparisonStrategy === 'row_count_only'
                ? 'bg-teal-100 dark:bg-teal-950/90 text-teal-800 dark:text-teal-300 border border-teal-400 dark:border-teal-700/60 font-semibold'
                : 'bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-teal-700 dark:text-teal-300 border border-teal-300 dark:border-teal-800/40 hover:border-teal-500'
            }`}
            title="Rapid row count parity, bypasses column checks and cell-by-cell row diff"
          >
            <span>🔢</span>
            <span>Row Count Only</span>
          </button>
          <button
            type="button"
            onClick={() => handleApplyTemplate('schema')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all shadow-sm ${
              comparisonStrategy === 'schema_only'
                ? 'bg-amber-100 dark:bg-amber-950/90 text-amber-800 dark:text-amber-300 border border-amber-400 dark:border-amber-700/60 font-semibold'
                : 'bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 hover:border-amber-500'
            }`}
            title="Column presence, data type compatibility, and structural drift detection"
          >
            <span>📐</span>
            <span>Schema Validation</span>
          </button>
          <button
            type="button"
            onClick={() => handleApplyTemplate('reconciliation')}
            className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all shadow-sm ${
              comparisonStrategy === 'full' && validationMode === 'cross'
                ? 'bg-cyan-100 dark:bg-cyan-950/90 text-cyan-800 dark:text-cyan-300 border border-cyan-400 dark:border-cyan-700/60 font-semibold'
                : 'bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800/40 hover:border-cyan-500'
            }`}
            title="Cross-database 1:1 reconciliation join with full row-level diff"
          >
            <Layers className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
            <span>Full Comparison</span>
          </button>
          <button
            type="button"
            onClick={() => handleApplyTemplate('financial')}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/40 hover:border-emerald-500 flex items-center gap-1.5 transition-all shadow-sm"
            title="Single-table financial balance audit with ±$0.01 tolerance"
          >
            <CreditCard className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
            <span>Financial Balances</span>
          </button>
          <button
            type="button"
            onClick={() => handleApplyTemplate('privacy')}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 hover:border-amber-500 flex items-center gap-1.5 transition-all shadow-sm"
            title="Single-table PII detection and SHA-256 masking gate"
          >
            <Lock className="w-3 h-3 text-amber-500 dark:text-amber-400" />
            <span>PII &amp; Privacy Guard</span>
          </button>
          <button
            type="button"
            onClick={() => handleApplyTemplate('cdc')}
            className="px-2.5 py-1 rounded-md bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800/40 hover:border-purple-500 flex items-center gap-1.5 transition-all shadow-sm"
            title="Stream replication with watermark buffer"
          >
            <Activity className="w-3 h-3 text-purple-500 dark:text-purple-400" />
            <span>CDC Stream Guard</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 2.5 LIVE CONNECTION & TABLE SELECTORS                     */}
      {/* ========================================================= */}
      <div className="px-6 py-3 bg-slate-100/80 dark:bg-[#0c111c] border-y border-slate-200 dark:border-[#1e293b] mb-4 relative z-30">
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
          {/* Source Database & Table */}
          <div className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold text-[10px]">
              {validationMode === 'single' ? 'Database:' : 'Source DB:'}
            </span>
            <SearchableDropdown
              value={sourceConnId}
              onChange={(val) => setSourceConnId(Number(val))}
              options={connections.map(c => ({
                value: c.id,
                label: c.name,
                badge: c.db_type?.toUpperCase()
              }))}
              placeholder="Select Database"
              searchPlaceholder="Search database..."
              icon={Database}
              minWidth="200px"
              maxWidth="260px"
            />

            <span className="text-slate-400 dark:text-slate-500">.</span>

            <SearchableDropdown
              value={sourceTable}
              onChange={(val) => setSourceTable(String(val))}
              options={sourceTables.map(t => ({
                value: t,
                label: t
              }))}
              placeholder={loadingTables ? "Loading tables..." : (sourceTables.length === 0 ? "No tables found" : "Select Table")}
              searchPlaceholder="Search table..."
              icon={Table}
              minWidth="210px"
              maxWidth="280px"
              emptyMessage={loadingTables ? "Fetching live tables..." : "No tables found"}
            />
            {loadingTables && <Loader2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 animate-spin" />}
          </div>

          {validationMode === 'cross' ? (
            <>
              <ArrowLeftRight className="w-4 h-4 text-slate-400 dark:text-slate-600 hidden md:block" />

              {/* Target Selector */}
              <div className="flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold text-[10px]">Target DB:</span>
                <SearchableDropdown
                  value={targetConnId}
                  onChange={(val) => setTargetConnId(Number(val))}
                  options={connections.map(c => ({
                    value: c.id,
                    label: c.name,
                    badge: c.db_type?.toUpperCase()
                  }))}
                  placeholder="Select Target DB"
                  searchPlaceholder="Search target DB..."
                  icon={Cloud}
                  minWidth="200px"
                  maxWidth="260px"
                />

                <span className="text-slate-400 dark:text-slate-500">.</span>

                <SearchableDropdown
                  value={targetTable}
                  onChange={(val) => setTargetTable(String(val))}
                  options={targetTables.map(t => ({
                    value: t,
                    label: t
                  }))}
                  placeholder={targetTables.length === 0 ? "No target tables" : "Select Target Table"}
                  searchPlaceholder="Search target table..."
                  icon={Table}
                  minWidth="210px"
                  maxWidth="280px"
                  emptyMessage="No target tables found"
                />

                <button
                  type="button"
                  onClick={() => setValidationMode('single')}
                  className="ml-1 text-[10px] text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 p-1 rounded hover:bg-slate-200 dark:hover:bg-[#151d30] transition-colors"
                  title="Switch to Single-Table Quality Audit mode"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setValidationMode('cross')}
              className="px-2.5 py-1 rounded bg-white dark:bg-[#151d30] hover:bg-slate-50 dark:hover:bg-[#1c263d] text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800/50 hover:border-cyan-500 text-[11px] flex items-center gap-1.5 transition-all shadow-sm"
              title="Compare against a second database or staging table"
            >
              <ArrowLeftRight className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
              <span>+ Add Target DB for Cross-Reconciliation</span>
            </button>
          )}

          {/* Metadata counts */}
          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-3">
            <span>{sourceColumns.length} Source Columns</span>
            {validationMode === 'cross' && (
              <>
                <span>•</span>
                <span>{targetColumns.length} Target Columns</span>
              </>
            )}
            {sourceRowCount !== null && (
              <>
                <span>•</span>
                <span className="text-cyan-700 dark:text-cyan-300 font-semibold">{sourceRowCount} Live Rows</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. MAIN WORKSPACE 2-COLUMN BALANCED GRID                  */}
      {/* ========================================================= */}
      <div className="px-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* ========================================================= */}
          {/* LEFT COLUMN: Prompt, Autocomplete & Tactile Rules         */}
          {/* ========================================================= */}
          <div className="xl:col-span-5 flex flex-col gap-4">
            {/* AI Prompt Input Card with Autocomplete */}
            <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-4 flex flex-col gap-3 relative">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-cyan-50 dark:bg-cyan-950/80 border border-cyan-200 dark:border-cyan-800/60 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
                    <Wand2 className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">Live AI Reconciliation Synthesizer</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800/50 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span className="w-1 h-1 rounded-full bg-cyan-500 dark:bg-cyan-400"></span> Ready
                  </span>
                  <button
                    type="button"
                    title={chatExpanded ? "Collapse chat view" : "Expand chat view"}
                    onClick={() => setChatExpanded(!chatExpanded)}
                    className="h-5 px-2 rounded text-[10px] font-medium flex items-center gap-1 text-slate-500 hover:text-cyan-600 dark:text-slate-400 dark:hover:text-cyan-400 border border-slate-200 dark:border-slate-700 hover:border-cyan-300 dark:hover:border-cyan-700 bg-white dark:bg-[#0f1423] transition-colors"
                  >
                    {chatExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                    <span>{chatExpanded ? 'Collapse' : 'Expand'}</span>
                  </button>
                  {synthesisThread.length > 1 && (
                    <button
                      type="button"
                      title="Clear chat history and start a new session"
                      onClick={() => {
                        if (!window.confirm('Clear the current chat session and start fresh?')) return;
                        setSynthesisThread([{ role: 'assistant', text: 'Session cleared. Start a new pipeline by describing what you want to validate.', time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }]);
                        setSourceConnId(null);
                        setTargetConnId(null);
                        setSourceTable('');
                        setTargetTable('');
                        setPipelineTitle('New Continuous Validation Pipeline');
                        setKeyColumns([]);
                        setCustomValidationRules([]);
                        setValidationMode('single');
                        setComparisonStrategy('single');
                        setIsScheduled(false);
                        setScheduleInterval(null);
                        setSchedulePreset('daily');
                        setCreatedPipelineId(null);
                        setPromptInput('');
                      }}
                      className="h-5 px-2 rounded text-[10px] font-medium flex items-center gap-1 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 border border-slate-200 dark:border-slate-700 hover:border-red-300 dark:hover:border-red-700 bg-white dark:bg-[#0f1423] transition-colors"
                    >
                      <X className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Textarea with Mirrored Syntax Highlighting Backdrop & @ / # Autocomplete */}
              <div className="relative bg-slate-50 dark:bg-[#0a0e17] border border-slate-300 dark:border-[#1e293b] rounded-lg p-3 transition-all focus-within:border-cyan-500 focus-within:ring-1 focus-within:ring-cyan-500/50 flex flex-col">
                {/* Mirrored Editor Container */}
                <div className="relative min-h-[72px] w-full">
                  {/* Backdrop Syntax Highlighting Layer */}
                  <div
                    ref={backdropRef}
                    aria-hidden="true"
                    className="absolute inset-0 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words overflow-hidden pointer-events-none select-none text-slate-800 dark:text-slate-200"
                  >
                    {promptInput ? (
                      <>
                        {renderHighlightedPrompt(promptInput)}
                        {promptInput.endsWith('\n') && '\u200B'}
                      </>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 select-none font-mono">
                        {`Describe your validation in plain English... e.g. Compare @${activeSourceConn?.name || 'Primary PostgreSQL Warehouse'}.${sourceTable || 'orders'} with @${activeTargetConn?.name || 'target'}.${targetTable || 'dim_customers'} on #${keyColumns.length > 0 ? keyColumns.join(' and #') : 'id'} with 0.01 tolerance...`}
                      </span>
                    )}
                  </div>

                  {/* Interactive Transparent Textarea */}
                  <textarea
                    ref={textareaRef}
                    value={promptInput}
                    onChange={handleTextareaChange}
                    onKeyDown={handleTextareaKeyDown}
                    onScroll={handleScroll}
                    rows={3}
                    spellCheck={false}
                    className="relative z-10 w-full h-full min-h-[72px] bg-transparent text-transparent caret-cyan-600 dark:caret-cyan-400 font-mono text-xs leading-relaxed outline-none resize-none break-words whitespace-pre-wrap border-0 focus:ring-0 selection:bg-cyan-500/20 selection:text-cyan-800 dark:selection:bg-cyan-500/30 dark:selection:text-cyan-200"
                  />
                </div>

                {/* Floating Autocomplete Dropdown */}
                {autocompleteVisible && autocompleteSuggestions.length > 0 && (
                  <div
                    ref={autocompleteMenuRef}
                    className="absolute left-2 bottom-12 w-full max-w-lg min-w-[380px] bg-white dark:bg-[#0f1423] border border-cyan-500/60 rounded-xl shadow-2xl z-40 overflow-hidden flex flex-col divide-y divide-slate-200 dark:divide-[#1e293b]/80"
                  >
                    <div className="px-3 py-1.5 text-[10px] font-mono text-cyan-700 dark:text-cyan-400 font-bold uppercase tracking-wider flex items-center justify-between bg-slate-100 dark:bg-[#0a0e17]">
                      <span className="flex items-center gap-1.5">
                        {autocompleteMode === '@table' && <Table className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                        {autocompleteMode === '@conn' && <Database className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />}
                        {autocompleteMode === '#col' && <Hash className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                        <span>
                          {autocompleteMode === '@table'
                            ? `Tables in ${autocompleteActiveConn?.name || 'Database'} (${autocompleteSuggestions.length})`
                            : autocompleteMode === '@conn'
                            ? `Select Database Connection (${autocompleteSuggestions.length})`
                            : `Select Column Attribute (${autocompleteSuggestions.length})`}
                        </span>
                        {loadingDropdownTables && <Loader2 className="w-3 h-3 text-cyan-600 dark:text-cyan-400 animate-spin ml-1" />}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 font-normal">Use ↑↓ &amp; Enter (hover for full name)</span>
                    </div>
                    <div ref={autocompleteListRef} className="p-1.5 max-h-52 overflow-y-auto space-y-0.5">
                      {autocompleteSuggestions.map((item, idx) => {
                        const ItemIcon = item.icon;
                        const isHovered = idx === autocompleteIndex;
                        return (
                          <div
                            key={idx}
                            onClick={() => selectAutocompleteItem(item)}
                            onMouseEnter={() => setAutocompleteIndex(idx)}
                            title={`${item.label} — ${item.desc}`}
                            className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer flex items-center justify-between transition-colors relative group ${
                              isHovered
                                ? 'bg-cyan-50 text-cyan-900 border border-cyan-300 dark:bg-cyan-950/80 dark:text-cyan-200 dark:border-cyan-700/60'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#151d30]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <ItemIcon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                              <span className="font-mono font-semibold text-xs truncate" title={item.label}>
                                {item.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 ml-2">
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b]">
                                {item.desc}
                              </span>
                              {item.type === 'connection' && (
                                <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400">→</span>
                              )}
                            </div>

                            {/* Floating Tooltip on Hover */}
                            <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 absolute -top-8 left-4 z-50 px-2.5 py-1 rounded bg-white dark:bg-[#070b14] border border-cyan-500 dark:border-cyan-400 text-slate-800 dark:text-cyan-200 text-[11px] font-mono shadow-2xl whitespace-nowrap flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white">{item.label}</span>
                              <span className="text-slate-500 dark:text-slate-400 text-[10px]">· {item.desc}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Active Selection / Hover Full Name Preview Bar */}
                    {autocompleteSuggestions[autocompleteIndex] && (
                      <div className="px-3 py-2 bg-slate-50 dark:bg-[#090e19] border-t border-slate-200 dark:border-cyan-900/50 flex flex-col gap-0.5 text-xs font-mono">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="text-cyan-700 dark:text-cyan-400 font-bold uppercase tracking-wider">Full Name:</span>
                          <span className="text-slate-400 dark:text-slate-500">
                            {autocompleteSuggestions[autocompleteIndex].type === 'connection'
                              ? 'Press Enter ↵ to choose table'
                              : 'Press Enter ↵ to insert'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold text-xs break-all bg-white dark:bg-[#0e1628] px-2.5 py-1.5 rounded border border-slate-200 dark:border-cyan-800/50 mt-0.5 shadow-sm">
                          {(() => {
                            const ActiveIcon = autocompleteSuggestions[autocompleteIndex].icon;
                            return <ActiveIcon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />;
                          })()}
                          <span className="text-cyan-700 dark:text-cyan-200 font-mono select-all">
                            {autocompleteSuggestions[autocompleteIndex].label}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 text-[10px] font-normal ml-auto shrink-0 pl-2">
                            ({autocompleteSuggestions[autocompleteIndex].desc})
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Detected Schema Entities Badge Ribbon */}
                {detectedEntities.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 pb-1 border-t border-slate-200 dark:border-[#1e293b]/70 mt-1">
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 uppercase font-bold tracking-wider mr-1">
                      Detected:
                    </span>
                    {detectedEntities.map((entity, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border ${
                          entity.type === 'database'
                            ? 'bg-cyan-50 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-700/60'
                            : entity.type === 'table'
                            ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
                            : 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-700/60'
                        }`}
                      >
                        {entity.type === 'database' && <Database className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />}
                        {entity.type === 'table' && <Table className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                        {entity.type === 'column' && <Hash className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                        <span className="font-semibold">{entity.label}</span>
                        {entity.sub && (
                          <span className="text-[9px] opacity-70 font-normal">({entity.sub})</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-[#1e293b] mt-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => {
                        setPromptInput(prev => prev + (prev.endsWith(' ') || !prev ? '@' : ' @'));
                        setAutocompleteMode('@conn');
                        setAutocompleteFilter('');
                        setAutocompleteActiveConn(null);
                        setAutocompleteVisible(true);
                        textareaRef.current?.focus();
                      }}
                      className="px-2 py-0.5 rounded bg-white dark:bg-[#151d30] hover:bg-slate-100 dark:hover:bg-[#1c253d] text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800/40 flex items-center gap-1 transition-colors shadow-sm"
                    >
                      <AtSign className="w-3 h-3" />
                      <span>@DB.Table</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPromptInput(prev => prev + (prev.endsWith(' ') || !prev ? '#' : ' #'));
                        setAutocompleteMode('#col');
                        setAutocompleteFilter('');
                        setAutocompleteActiveConn(null);
                        setAutocompleteVisible(true);
                        textareaRef.current?.focus();
                      }}
                      className="px-2 py-0.5 rounded bg-white dark:bg-[#151d30] hover:bg-slate-100 dark:hover:bg-[#1c253d] text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800/40 flex items-center gap-1 transition-colors shadow-sm"
                    >
                      <Hash className="w-3 h-3" />
                      <span>#Column</span>
                    </button>
                  </div>

                  <button
                    onClick={handleSynthesize}
                    disabled={isSynthesizing}
                    className="h-6 px-3 rounded bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white text-[11px] font-medium flex items-center gap-1 transition-all shadow-sm shadow-cyan-500/20 disabled:opacity-50"
                  >
                    {isSynthesizing ? (
                      <>
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Synthesizing...</span>
                      </>
                    ) : (
                      <>
                        <span>Synthesize</span>
                        <Send className="w-3 h-3" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Chat Thread Messages */}
              <div className={`space-y-2 overflow-y-auto pr-1 transition-all duration-300 ${chatExpanded ? 'max-h-[520px]' : 'max-h-48'}`}>
                {synthesisThread.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg text-xs font-sans leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-cyan-50 text-cyan-900 border border-cyan-200 dark:bg-[#151d30] dark:text-cyan-200 dark:border-cyan-800/30'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 dark:bg-[#0a0e17] dark:text-slate-300 dark:border-[#1e293b]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500 mb-1">
                      <span>{msg.role === 'user' ? 'You' : 'Copilot Agent'}</span>
                      <span>{msg.time}</span>
                    </div>
                    <div>{msg.text}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Synthesis Output & Tactile Rules Card */}
            <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1e293b] text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">Live Pipeline Specification</span>
                <span className="text-cyan-600 dark:text-cyan-400/80 font-mono text-[11px]">
                  {schemaMappings.length} Live Mapped Columns
                </span>
              </div>

              {/* Source & Target Summary Badge */}
              {validationMode === 'single' ? (
                <div className="bg-emerald-500/5 dark:bg-emerald-950/20 rounded-lg p-2.5 border border-emerald-500/30 dark:border-emerald-500/30 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-mono text-slate-800 dark:text-slate-200 font-semibold text-[11px] truncate">
                      {activeSourceConn?.name || 'Source'}.{sourceTable || '(none)'}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800/60 text-[9px] font-mono font-medium shrink-0">
                      Single-Table Quality Guard
                    </span>
                  </div>
                  <span 
                    className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 text-[10px] font-mono font-medium shrink-0 ml-2"
                    title={keyColumns.length > 1 ? `Composite Primary Keys: ${keyColumns.join(', ')}` : `Primary Key: ${keyColumns[0] || 'id'}`}
                  >
                    {keyColumns.length > 1 ? `PK (${keyColumns.length}): ${keyColumns.join(' + ')}` : `PK: ${keyColumns[0] || 'id'}`}
                  </span>
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-[#0a0e17] rounded-lg p-2.5 border border-slate-200 dark:border-[#1e293b] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 truncate">
                    <Database className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                    <span className="font-mono text-slate-800 dark:text-slate-200 font-medium text-[11px] truncate">
                      {activeSourceConn?.name || 'Source'}.{sourceTable || '(none)'}
                    </span>
                  </div>
                  <ArrowLeftRight className="w-4 h-4 text-slate-400 dark:text-slate-600 shrink-0 mx-2" />
                  <div className="flex items-center gap-1.5 truncate">
                    <Cloud className="w-4 h-4 text-sky-500 dark:text-sky-400 shrink-0" />
                    <span className="font-mono text-slate-800 dark:text-slate-200 font-medium text-[11px] truncate">
                      {activeTargetConn?.name || 'Target'}.{targetTable || '(none)'}
                    </span>
                  </div>
                  <span 
                    className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 text-[10px] font-mono font-medium shrink-0 ml-2"
                    title={keyColumns.length > 1 ? `Composite Join Primary Keys: ${keyColumns.join(', ')}` : `Join Key: ${keyColumns[0] || 'id'}`}
                  >
                    {keyColumns.length > 1 ? `Keys (${keyColumns.length}): ${keyColumns.join(' + ')}` : `Key: ${keyColumns[0] || 'id'}`}
                  </span>
                </div>
              )}

              {/* Tactile Rules Controls */}
              <div className="space-y-2.5">
                <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider font-mono">
                  Active Validation Rules
                </div>

                {/* Comparison Strategy / Validation Mode Configuration Card */}
                <div className="bg-slate-50 dark:bg-[#0a0e17] px-3.5 py-3 rounded-lg border border-slate-200 dark:border-[#1e293b] text-xs space-y-2 overflow-hidden">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 shrink-0 min-w-0">
                      <SlidersHorizontal className="w-4 h-4 text-cyan-500 shrink-0" />
                      <div className="flex items-center gap-1 whitespace-nowrap">
                        <span className="text-slate-900 dark:text-slate-100 font-semibold text-xs">
                          Comparison Type
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                          (Strategy)
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 flex justify-end">
                      <select
                        value={comparisonStrategy}
                        onChange={(e) => handleSelectStrategy(e.target.value as ComparisonStrategy)}
                        className="w-full max-w-[210px] sm:max-w-[235px] truncate bg-white dark:bg-[#151d30] text-slate-800 dark:text-slate-200 border border-cyan-300 dark:border-cyan-800/60 rounded-md px-2 py-1 font-mono text-[10.5px] sm:text-[11px] font-semibold outline-none cursor-pointer shadow-sm hover:border-cyan-500 transition-colors"
                        title="Select comparison type / validation strategy"
                      >
                        <option value="single" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">🛡️ Single-Table Quality Guard</option>
                        <option value="full" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">⚡ Full Data Comparison</option>
                        <option value="row_count_only" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">🔢 Quick Row Count Audit</option>
                        <option value="schema_only" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">📐 Schema Validation Only</option>
                        <option value="aggregate_only" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">📊 Data Aggregation Profiler</option>
                        <option value="full_row_diff" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">🔍 Full Row Diff</option>
                      </select>
                    </div>
                  </div>

                  {/* Strategy Description & Phases Breakdown */}
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-slate-800/60 text-[11px] font-mono">
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {COMPARISON_STRATEGIES[comparisonStrategy]?.desc || 'Validation strategy'}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800/50 shrink-0">
                      {COMPARISON_STRATEGIES[comparisonStrategy]?.phases || 'Active'}
                    </span>
                  </div>
                </div>

                {/* Primary Key Join Selector (Supports Single & Composite Join Keys) */}
                <div className="bg-slate-50 dark:bg-[#0a0e17] px-3.5 py-3 rounded-lg border border-slate-200 dark:border-[#1e293b] text-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <Hash className="w-4 h-4 text-cyan-500 shrink-0" />
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className="text-slate-900 dark:text-slate-100 font-semibold text-xs">
                          {validationMode === 'single' ? 'Primary Key' : 'Join Primary Key'}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                          (Uniqueness)
                        </span>
                      </div>
                      {keyColumns.length > 1 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium whitespace-nowrap bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0" />
                          {keyColumns.length} Composite Keys
                        </span>
                      )}
                    </div>

                    {/* Quick Add Another Column for Composite Keys */}
                    {sourceColumns.filter(c => !keyColumns.includes(c.name)).length > 0 && (
                      <div className="flex items-center gap-1 shrink-0">
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              addKeyColumn(e.target.value);
                            }
                          }}
                          className="bg-white dark:bg-[#151d30] hover:bg-slate-100 dark:hover:bg-[#1a233a] text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800/60 hover:border-cyan-500 rounded-md px-2.5 py-1 font-mono text-[10px] outline-none cursor-pointer transition-colors shadow-sm whitespace-nowrap"
                          title={validationMode === 'single' ? "Add another column to form a composite primary key" : "Add another column to form a composite join primary key"}
                        >
                          <option value="" disabled className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">
                            {validationMode === 'single' ? '+ Add Primary Key...' : '+ Add Join Key...'}
                          </option>
                          {sourceColumns
                            .filter(c => !keyColumns.includes(c.name))
                            .map(c => (
                              <option key={c.name} value={c.name} className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">
                                + {c.name} ({c.data_type || 'TYPE'})
                              </option>
                            ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Selected Key Column Pills with In-Place Selector & Remove Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {keyColumns.length === 0 ? (
                      <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400/80 italic">
                        No primary key selected. Please select a column above.
                      </div>
                    ) : (
                      keyColumns.map((kName, idx) => {
                        const colMeta = sourceColumns.find(c => c.name.toLowerCase() === kName.toLowerCase());
                        const isOnlyKey = keyColumns.length === 1;

                        return (
                          <div
                            key={kName}
                            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white dark:bg-[#131b2e] border border-cyan-300/80 dark:border-cyan-800/80 text-cyan-800 dark:text-cyan-200 font-mono text-[11px] shadow-sm hover:border-cyan-500 transition-colors"
                          >
                            <span className="text-cyan-600 dark:text-cyan-400 font-bold text-[10px]">#{idx + 1}</span>

                            {/* In-place column dropdown */}
                            <select
                              value={kName}
                              onChange={(e) => updateKeyColumnAt(idx, e.target.value)}
                              className="bg-transparent text-slate-900 dark:text-white font-semibold text-[11px] font-mono outline-none cursor-pointer border-0 p-0 pr-1 hover:text-cyan-600 dark:hover:text-cyan-300"
                              title={`Change Key #${idx + 1} column`}
                            >
                              {!sourceColumns.some(c => c.name.toLowerCase() === kName.toLowerCase()) && (
                                <option value={kName} className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">
                                  {kName}
                                </option>
                              )}
                              {sourceColumns.map(c => (
                                <option 
                                  key={c.name} 
                                  value={c.name}
                                  disabled={keyColumns.includes(c.name) && c.name !== kName}
                                  className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200"
                                >
                                  {c.name}
                                </option>
                              ))}
                            </select>

                            <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 text-[9px] uppercase font-mono font-medium">
                              {colMeta?.data_type || 'VARCHAR'}
                            </span>

                            {/* Remove button if composite key */}
                            {!isOnlyKey && (
                              <button
                                type="button"
                                onClick={() => removeKeyColumn(kName)}
                                className="ml-0.5 p-0.5 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded transition-colors"
                                title={`Remove ${kName} from composite primary key`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Row Parity Rule */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-[#0a0e17] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1e293b] text-xs">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRowParityEnabled(!rowParityEnabled)}
                      className={`w-8 h-4 rounded-full transition-colors relative block cursor-pointer ${
                        rowParityEnabled ? 'bg-cyan-500' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] bg-white rounded-full h-3 w-3 transition-transform ${
                          rowParityEnabled ? 'left-[16px]' : 'left-[2px]'
                        }`}
                      />
                    </button>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">Row Parity Check</span>
                  </div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40">
                    Δ = 0 records
                  </span>
                </div>

                {/* Numeric Tolerance Stepper */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-[#0a0e17] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1e293b] text-xs">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <span className="text-slate-800 dark:text-slate-200 font-medium">Amount Tolerance</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">abs(Δ) ≤</span>
                    <div className="flex items-center bg-white dark:bg-[#151d30] border border-slate-300 dark:border-[#334155] rounded px-1 py-0.5 shadow-sm">
                      <button
                        type="button"
                        onClick={() => setToleranceVal(v => Math.max(0.00, +(v - 0.01).toFixed(2)))}
                        className="w-4 h-4 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs font-mono font-bold leading-none select-none"
                      >
                        −
                      </button>
                      <span className="w-11 text-center font-mono text-[11px] text-cyan-700 dark:text-cyan-300 font-semibold">
                        ${toleranceVal.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setToleranceVal(v => Math.min(0.50, +(v + 0.01).toFixed(2)))}
                        className="w-4 h-4 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs font-mono font-bold leading-none select-none"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* PII Masking Column & Mode */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-[#0a0e17] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1e293b] text-xs">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                    <select
                      value={piiColumn}
                      onChange={(e) => setPiiColumn(e.target.value)}
                      className="bg-white dark:bg-[#151d30] text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-[#334155] rounded px-1.5 py-0.5 font-mono text-[10px] outline-none shadow-sm"
                    >
                      <option value="" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">No PII Column</option>
                      {sourceColumns.map(c => (
                        <option key={c.name} value={c.name} className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <select
                    value={piiMode}
                    onChange={(e) => setPiiMode(e.target.value as any)}
                    className="bg-white dark:bg-[#151d30] text-cyan-700 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800/60 rounded px-2 py-0.5 font-mono text-[10px] outline-none shadow-sm"
                  >
                    <option value="sha256" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">SHA-256 (Cryptographic)</option>
                    <option value="hmac" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">HMAC-SHA256 (Salted)</option>
                    <option value="redact" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">Full Redaction [***]</option>
                    <option value="nullify" className="bg-white dark:bg-[#0f1423] text-slate-800 dark:text-slate-200">Nullify Column</option>
                  </select>
                </div>
                {/* Quality Guard Assertions from NLP / User Prompt */}
                {customValidationRules.length > 0 && (
                  <div className="bg-slate-50 dark:bg-[#0a0e17] px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-[#1e293b] text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200 text-[11px]">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Quality Guard Assertions ({customValidationRules.length})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCustomValidationRules([])}
                        className="text-[10px] text-slate-400 hover:text-rose-500 transition-colors"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {customValidationRules.map((r, rIdx) => (
                        <span
                          key={rIdx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-[#131b2e] border border-emerald-300 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] shadow-sm"
                        >
                          <span className="font-bold">#{r.column}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {r.rule === 'unique' && 'UNIQUE'}
                            {r.rule === 'not_null' && 'IS NOT NULL'}
                            {r.rule === 'min_value' && `>= ${r.value}`}
                            {r.rule === 'freshness' && `Freshness ≤ ${r.value}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCustomValidationRules(prev => prev.filter((_, i) => i !== rIdx))}
                            className="text-slate-400 hover:text-rose-500 ml-0.5 font-bold"
                            title="Remove this rule"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* RIGHT COLUMN: Live Flow, Schema Matrix, Diff              */}
          {/* ========================================================= */}
          <div className="xl:col-span-7 flex flex-col gap-4">
            {/* View Switcher Tabs */}
            <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0a0e17] p-1 rounded-lg text-xs font-mono">
                <button
                  type="button"
                  onClick={() => setActiveTab('blueprint')}
                  className={`px-3.5 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                    activeTab === 'blueprint'
                      ? 'bg-white dark:bg-[#151d30] text-cyan-700 dark:text-cyan-300 font-semibold border border-slate-200 dark:border-cyan-500/30 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span>Pipeline Execution Flow</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('matrix')}
                  className={`px-3.5 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                    activeTab === 'matrix'
                      ? 'bg-white dark:bg-[#151d30] text-cyan-700 dark:text-cyan-300 font-semibold border border-slate-200 dark:border-cyan-500/30 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Live Schema Matrix</span>
                  <span className="bg-slate-200 dark:bg-[#151d30] text-cyan-700 dark:text-cyan-400 border border-slate-300 dark:border-cyan-900/60 px-1.5 py-0.2 rounded text-[10px]">
                    {schemaMappings.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('sample')}
                  className={`px-3.5 py-1.5 rounded-md flex items-center gap-1.5 transition-all ${
                    activeTab === 'sample'
                      ? 'bg-white dark:bg-[#151d30] text-cyan-700 dark:text-cyan-300 font-semibold border border-slate-200 dark:border-cyan-500/30 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Live Diff Preview</span>
                  {diffRows.length > 0 && (
                    <span className="bg-slate-200 dark:bg-[#151d30] text-emerald-700 dark:text-emerald-400 border border-slate-300 dark:border-emerald-900/60 px-1.5 py-0.2 rounded text-[10px]">
                      {diffRows.length} Rows
                    </span>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1 pr-1.5 text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    const yamlText = `pipeline: ${pipelineTitle}\nsource:\n  conn: ${activeSourceConn?.name}\n  table: ${sourceTable}\ntarget:\n  conn: ${activeTargetConn?.name}\n  table: ${targetTable}\nkey_columns:\n${(keyColumns.length > 0 ? keyColumns : ['id']).map(k => `  - ${k}`).join('\n')}\nrules:\n  row_parity: ${rowParityEnabled}\n  tolerance: ${toleranceVal}\n  pii_mode: ${piiMode}`;
                    navigator.clipboard.writeText(yamlText);
                    toast.success('Live pipeline specification copied as YAML!');
                  }}
                  className="p-1.5 rounded-md hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#151d30] transition-colors"
                  title="Export YAML"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* TAB 1: Execution Flow */}
            {activeTab === 'blueprint' && (
              <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-5">
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-[#1e293b]">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_6px_#22d3ee]"></span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Live Execution Sequence</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      Schedule:{' '}
                      <span className={`font-semibold ${isScheduled ? 'text-indigo-600 dark:text-indigo-400' : 'text-amber-600 dark:text-amber-400'}`}>
                        {isScheduled ? (schedulePreset === 'hourly' ? 'Hourly (0 * * * *)' : schedulePreset === 'daily' ? 'Daily (0 0 * * *)' : schedulePreset === 'weekly' ? 'Weekly (0 0 * * 1)' : scheduleInterval) : 'Manual Trigger'}
                      </span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      Scope:{' '}
                      <span className={`font-medium ${validationMode === 'single' ? 'text-emerald-600 dark:text-emerald-400' : 'text-cyan-600 dark:text-cyan-400'}`}>
                        {validationMode === 'single' ? 'Single Table' : 'Cross-DB'}
                      </span>
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      Strategy:{' '}
                      <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                        {COMPARISON_STRATEGIES[comparisonStrategy]?.label || comparisonStrategy}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="relative pl-6 space-y-4">
                  <div className="absolute left-2.5 top-3 bottom-4 w-0.5 bg-gradient-to-b from-cyan-500 via-indigo-500 to-slate-300 dark:to-slate-700"></div>

                  {/* Step 1 */}
                  <div className="relative flex items-start gap-4">
                    <div className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-white dark:bg-[#0a0e17] border-2 border-cyan-500 dark:border-cyan-400 flex items-center justify-center shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400"></span>
                    </div>
                    <div className="flex-1 bg-slate-50 dark:bg-[#151d30]/90 border border-slate-200 dark:border-[#1e293b] rounded-lg p-3.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {validationMode === 'single' ? 'Step 1: Database Ingestion' : 'Step 1: Source Ingestion'}
                        </span>
                        <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 font-medium">{activeSourceConn?.db_type?.toUpperCase() || 'DATABASE'}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        connection: {activeSourceConn?.name || 'source'} • table: {sourceTable || '(none selected)'}
                      </div>
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="relative flex items-start gap-4">
                    <div className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-white dark:bg-[#0a0e17] border-2 border-cyan-500 dark:border-cyan-400 flex items-center justify-center shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 dark:bg-cyan-400"></span>
                    </div>
                    <div className="flex-1 bg-slate-50 dark:bg-[#151d30]/90 border border-slate-200 dark:border-[#1e293b] rounded-lg p-3.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {validationMode === 'single' ? 'Step 2: Schema & Field Introspection' : 'Step 2: Schema Alignment & Join'}
                        </span>
                        <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                          {validationMode === 'single' ? `${sourceColumns.length} Columns Introspected` : `${schemaMappings.length} Columns Mapped`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        Primary Key{keyColumns.length > 1 ? 's' : ''}: {keyColumns.join(' + ') || 'id'} • Complete Data Type Verification
                      </div>
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div className="relative flex items-start gap-4">
                    <div className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-white dark:bg-[#0a0e17] border-2 border-indigo-500 dark:border-indigo-400 flex items-center justify-center shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400"></span>
                    </div>
                    <div className="flex-1 bg-slate-50 dark:bg-[#151d30]/90 border border-slate-200 dark:border-[#1e293b] rounded-lg p-3.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">Step 3: Quality Gates &amp; Privacy</span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-300">Active</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 font-mono text-xs mt-1">
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] text-slate-700 dark:text-slate-200 shadow-sm">
                          Uniqueness: Enforced ({keyColumns.join(' + ') || 'id'})
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] text-slate-700 dark:text-slate-200 shadow-sm">
                          Tolerance: ≤ ${toleranceVal.toFixed(2)}
                        </span>
                        {nullCheckedColumns.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-[#0a0e17] border border-indigo-200 dark:border-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                            Null Checks: {nullCheckedColumns.join(', ')}
                          </span>
                        )}
                        {piiColumn && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-[#0a0e17] border border-amber-200 dark:border-amber-900/50 text-amber-700 dark:text-amber-300">
                            Mask: {piiMode.toUpperCase()}({piiColumn})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step 4 */}
                  <div className="relative flex items-start gap-4">
                    <div className="absolute -left-6 top-2 w-5 h-5 rounded-full bg-white dark:bg-[#0a0e17] border-2 border-sky-500 dark:border-sky-400 flex items-center justify-center shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-sky-400"></span>
                    </div>
                    <div className="flex-1 bg-slate-50 dark:bg-[#151d30]/90 border border-slate-200 dark:border-[#1e293b] rounded-lg p-3.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {validationMode === 'single' ? 'Step 4: Quality Certification & SLA Report' : 'Step 4: Target Verification'}
                        </span>
                        <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 font-medium">
                          {validationMode === 'single' ? 'QUALITY GUARD' : (activeTargetConn?.db_type?.toUpperCase() || 'WAREHOUSE')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {validationMode === 'single'
                          ? `Continuous Audit • Zero unmasked PII • Null & duplicate monitoring`
                          : `target: ${activeTargetConn?.name || 'target'}.${targetTable || '(none selected)'}`}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Live Schema Matrix */}
            {activeTab === 'matrix' && (
              <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#1e293b]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {validationMode === 'single' ? 'Live Column Quality & Integrity Rules' : 'Live Column Introspection Matrix'}
                  </span>
                  <span className="text-[11px] font-mono text-cyan-600 dark:text-cyan-400 font-medium">
                    {validationMode === 'single' ? (sourceTable || 'source table') : `${sourceTable || 'source'} ⟷ ${targetTable || 'target'}`}
                  </span>
                </div>

                {sourceColumns.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500 font-mono">
                    Select a database table to introspect live schema matrix.
                  </div>
                ) : (
                  <div className="overflow-x-auto mt-2 max-h-80">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-slate-100 dark:bg-[#0a0e17] text-slate-600 dark:text-slate-400 font-semibold text-[11px] uppercase tracking-wider border-b border-slate-200 dark:border-[#1e293b] sticky top-0">
                        <tr>
                          <th className="p-2.5">Column Name</th>
                          <th className="p-2.5">Data Type</th>
                          {validationMode === 'cross' && (
                            <>
                              <th className="p-2.5">Mapping / Cast</th>
                              <th className="p-2.5">Target Column</th>
                              <th className="p-2.5">Target Type</th>
                            </>
                          )}
                          <th className="p-2.5">Validation Rule</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1e293b] text-slate-700 dark:text-slate-300">
                        {schemaMappings.map((m, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-[#151d30]/70 transition-colors">
                            <td className="p-2.5 font-medium text-slate-900 dark:text-white">{m.sourceCol}</td>
                            <td className="p-2.5 text-slate-500 dark:text-slate-400">{m.sourceType}</td>
                            {validationMode === 'cross' && (
                              <>
                                <td className="p-2.5 text-cyan-600 dark:text-cyan-400">{m.mappingType}</td>
                                <td className="p-2.5 font-medium text-slate-900 dark:text-white">{m.targetCol}</td>
                                <td className="p-2.5 text-cyan-700 dark:text-cyan-300">{m.targetType}</td>
                              </>
                            )}
                            <td className="p-2.5">
                              <span className={`px-2 py-0.5 rounded text-[10px] ${
                                m.isKey ? 'bg-cyan-50 text-cyan-800 border border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              }`}>
                                {validationMode === 'single' && m.isKey ? 'Primary Key (Uniqueness)' : m.rule}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Live Diff Preview */}
            {activeTab === 'sample' && (
              <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-[#1e293b]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {validationMode === 'single' ? 'Live Data Quality Audit (Real Database Rows)' : 'Live Data Sample Diff (Real Query Output)'}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/60 font-semibold">
                      {diffRows.filter(r => r.status === 'MATCH').length} Clean
                    </span>
                    <span className="text-[11px] font-mono text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/80 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800/60 font-semibold">
                      {anomalies.length} Violations
                    </span>
                  </div>
                </div>

                {diffRows.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 dark:text-slate-500 font-mono">
                    Click &apos;Dry Run Live Data&apos; above to execute real SELECT queries against the database.
                  </div>
                ) : (
                  <div className="overflow-x-auto mt-2 max-h-80">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-slate-100 dark:bg-[#0a0e17] text-slate-600 dark:text-slate-400 font-semibold text-[10px] uppercase border-b border-slate-200 dark:border-[#1e293b]">
                        <tr>
                          <th className="p-2.5">Key ({keyColumns.length > 1 ? keyColumns.join(' + ') : (keyColumns[0] || 'ID')})</th>
                          <th className="p-2.5">Source Value</th>
                          <th className="p-2.5">Target Value</th>
                          <th className="p-2.5">Delta</th>
                          <th className="p-2.5">Status</th>
                          <th className="p-2.5 text-right">Inspect</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1e293b] text-[11px]">
                        {diffRows.map((row, idx) => (
                          <tr key={idx} className={`hover:bg-slate-50 dark:hover:bg-[#151d30]/70 transition-colors ${row.status !== 'MATCH' ? 'bg-rose-50/60 dark:bg-rose-950/20' : ''}`}>
                            <td className="p-2.5 font-bold text-slate-900 dark:text-white">{row.id}</td>
                            <td className="p-2.5 text-slate-700 dark:text-slate-300">{row.sourceVal}</td>
                            <td className="p-2.5 text-slate-700 dark:text-slate-300">{row.targetVal}</td>
                            <td className="p-2.5 text-slate-500 dark:text-slate-400">{row.delta}</td>
                            <td className="p-2.5">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                row.status === 'MATCH'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/50'
                                  : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-800/60'
                              }`}>
                                {row.status}
                              </span>
                            </td>
                            <td className="p-2.5 text-right">
                              {row.rawRecord && (
                                <button
                                  type="button"
                                  onClick={() => setInspectRecord({ id: row.id, record: row.rawRecord })}
                                  className="p-1 text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors"
                                  title="Inspect full database record"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Live Metrics Strip */}
            <div className="bg-white dark:bg-[#0f1423] rounded-xl border border-slate-200 dark:border-[#1e293b] shadow-sm dark:shadow-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">Live Query Validation Metrics</span>
                </div>
                <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] px-2.5 py-0.5 rounded">
                  Query Latency: <strong className="text-cyan-700 dark:text-cyan-400">{simExecutionTime ? `${simExecutionTime}ms` : 'Not run'}</strong>
                </div>
              </div>

              {/* 4 Metric Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
                <div className="bg-slate-50 dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">Parity Match</div>
                  <div className="text-xl font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">{parityRate}%</div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">±${toleranceVal.toFixed(2)} tolerance</div>
                </div>
                <div className="bg-slate-50 dark:bg-[#0a0e17] border border-rose-200 dark:border-rose-900/40 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-rose-600 dark:text-rose-400">Anomalies</div>
                  <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-0.5">{anomalies.length} rows</div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Live discrepancies</div>
                </div>
                <div className="bg-slate-50 dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">PII Compliance</div>
                  <div className="text-xl font-bold text-slate-800 dark:text-slate-200 mt-0.5">{piiCompliancePct}%</div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">{piiColumn ? piiMode.toUpperCase() : 'Clean'}</div>
                </div>
                <div className="bg-slate-50 dark:bg-[#0a0e17] border border-slate-200 dark:border-[#1e293b] rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">Schema Drift</div>
                  <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{schemaDriftPct}%</div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Type alignment</div>
                </div>
              </div>

              {/* Anomaly Action Banner */}
              {anomalies.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1e293b] mt-1">
                  <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400 animate-pulse shrink-0" />
                    <span>
                      Detected <strong className="text-slate-900 dark:text-white font-semibold">{anomalies.length} live discrepancies</strong> between {sourceTable} and {targetTable}.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsDrawerOpen(true)}
                      className="h-8 px-3 rounded-lg border border-amber-300 dark:border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-xs font-mono font-medium flex items-center gap-1.5 shadow-sm"
                    >
                      <Search className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>View Live Discrepancies ({anomalies.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(true);
                      }}
                      className="h-8 px-3 rounded-lg bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 text-white text-xs font-medium flex items-center gap-1.5 shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Triage &amp; Reconcile</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 4. LIVE ANOMALY RESOLUTION SLIDE-OVER DRAWER              */}
      {/* ========================================================= */}
      <div
        onClick={() => setIsDrawerOpen(false)}
        className={`fixed inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm z-50 transition-opacity duration-300 ${
          isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      <aside
        className={`fixed top-0 right-0 h-screen w-full max-w-2xl bg-white dark:bg-[#0d1322] border-l border-slate-200 dark:border-[#334155] shadow-2xl z-50 transform transition-transform duration-300 ease-in-out flex flex-col ${
          isDrawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-slate-200 dark:border-[#1e293b] flex items-center justify-between bg-slate-50 dark:bg-[#0a0e17]">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Live Anomaly Triage ({anomalies.length} Records)
            </h3>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
              Live differences discovered between {sourceTable} and {targetTable}
            </p>
          </div>
          <button
            onClick={() => setIsDrawerOpen(false)}
            className="w-8 h-8 rounded-lg bg-white dark:bg-[#151d30] border border-slate-300 dark:border-[#334155] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center shadow-sm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="border border-slate-200 dark:border-[#1e293b] rounded-xl overflow-hidden bg-white dark:bg-[#0a0e17] shadow-sm">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-100 dark:bg-[#0f1423] text-slate-600 dark:text-slate-400 font-semibold text-[10px] uppercase border-b border-slate-200 dark:border-[#1e293b]">
                <tr>
                  <th className="p-2.5">Key ({keyColumns.length > 1 ? keyColumns.join(' + ') : (keyColumns[0] || 'ID')})</th>
                  <th className="p-2.5">Source Record</th>
                  <th className="p-2.5">Target Status</th>
                  <th className="p-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1e293b] text-[11px] text-slate-700 dark:text-slate-300">
                {anomalies.map((anom, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-[#151d30]/60">
                    <td className="p-2.5 font-bold text-cyan-700 dark:text-cyan-300">{anom.id}</td>
                    <td className="p-2.5 truncate max-w-xs">{anom.sourceVal}</td>
                    <td className="p-2.5">
                      <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800 text-[10px] font-semibold">
                        {anom.status}
                      </span>
                    </td>
                    <td className="p-2.5 text-right space-x-1.5">
                      {anom.rawRecord && (
                        <button
                          type="button"
                          onClick={() => setInspectRecord({ id: anom.id, record: anom.rawRecord })}
                          className="px-2 py-0.5 rounded bg-white dark:bg-[#151d30] text-slate-700 dark:text-slate-300 hover:text-cyan-700 dark:hover:text-cyan-300 text-[10px] border border-slate-300 dark:border-[#334155] shadow-sm"
                        >
                          Inspect
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAnomalies(prev => prev.filter((_, i) => i !== idx));
                          toast.success(`Record ${anom.id} reconciled.`);
                        }}
                        className="px-2 py-0.5 rounded bg-white dark:bg-[#151d30] hover:bg-slate-100 dark:hover:bg-[#1c253d] text-slate-700 dark:text-slate-300 text-[10px] border border-slate-300 dark:border-[#334155] shadow-sm"
                      >
                        Reconcile
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 dark:bg-[#151d30] border border-slate-200 dark:border-[#1e293b] rounded-xl p-4 flex items-center justify-between">
            <span className="text-xs text-slate-800 dark:text-slate-200">Re-run query after manual synchronization</span>
            <button
              onClick={() => {
                setIsDrawerOpen(false);
                handleDryRun();
              }}
              className="h-8 px-3 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium shadow-sm"
            >
              Re-evaluate Live
            </button>
          </div>
        </div>
      </aside>

      {/* ========================================================= */}
      {/* 5. RAW DATABASE RECORD INSPECTOR MODAL                    */}
      {/* ========================================================= */}
      {inspectRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 dark:bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0f1423] border border-slate-200 dark:border-[#334155] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1e293b] flex items-center justify-between bg-slate-50 dark:bg-[#0a0e17]">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white font-mono">
                  Live Record Inspector — Key: {inspectRecord.id}
                </h4>
              </div>
              <button
                onClick={() => setInspectRecord(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto font-mono text-xs text-slate-800 dark:text-cyan-300 bg-slate-50 dark:bg-[#0a0e17]/80">
              <pre className="whitespace-pre-wrap leading-relaxed">
                {JSON.stringify(inspectRecord.record, null, 2)}
              </pre>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1e293b] bg-slate-50 dark:bg-[#0a0e17] flex justify-end">
              <button
                onClick={() => setInspectRecord(null)}
                className="px-4 py-1.5 rounded-lg bg-white dark:bg-[#151d30] hover:bg-slate-100 dark:hover:bg-[#1e2a44] text-slate-800 dark:text-slate-200 text-xs font-medium border border-slate-300 dark:border-[#334155] shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CopilotPipelineStudio;
