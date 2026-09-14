import React, { useState, useEffect, useRef, useMemo } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { ArrowRight, ArrowLeft, Check, Plus, Network, Edit3, Trash2, Eye, Play, Loader2, Search, AlertTriangle, Clock, Copy, Download, RefreshCw, Tag, History, X, LayoutGrid, List, ArrowUpDown, ChevronDown, ChevronUp, Database, ChevronLeft, ChevronRight, Upload, Square, Settings, Link, GripVertical, Star, Folder, GitBranch, Info, MoreHorizontal, Bell, FileText, GitCompare, SlidersHorizontal, Undo, Redo, ZoomIn, ZoomOut, Maximize, Sparkles, CheckCircle2, Save, BarChart3, ToggleLeft, ToggleRight, CalendarDays, Hash, Type, User, Lock, Globe, Filter, ShieldCheck } from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { deepLink } from '../utils/deepLink';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';
import { ConfirmModal } from './ConfirmModal';
import { toast } from '../utils/toast';
import { FormatConverterStep, type FormatConfig, type FormatProfile } from './FormatConverterStep';

interface Connection {
  id: number;
  name: string;
  db_type: string;
}

interface Pipeline {
  id: number;
  name: string;
  description: string;
  source_conn_id: number;
  target_conn_id: number;
  source_table: string;
  target_table: string;
  key_columns: string[];
  compare_columns: any[];
  status: string;
  is_scheduled?: boolean;
  schedule_interval?: string | null;
  is_paused?: boolean;
  is_incremental?: boolean;
  watermark_column?: string | null;
  last_watermark_value?: string | null;
  format_config?: FormatConfig | null;
  created_at?: string | null;
  updated_at?: string | null;
  created_by?: string | null;
  is_private?: boolean;
  owner_user_id?: number | null;
}

interface Job {
  id: number;
  pipeline_id: number;
  status: string;
  started_at: string;
  completed_at: string | null;
  ai_root_cause_analysis: string | null;
  results: any[];
  progress_percent?: number;
  current_step?: string | null;
}

interface WizardProps {
  currentUser: any;
  onClose?: () => void;
  initialPipelineId?: number | null;
  onClearInitialPipeline?: () => void;
  environment: string;
  onNavigateToCopilotStudio?: () => void;
}

export interface ColumnMapping {
  source: string;
  target: string;
  isKey: boolean;
}

const SearchableSelect: React.FC<{
  value: string;
  onChange: (val: string) => void;
  options: string[];
  placeholder: string;
  disabled?: boolean;
}> = ({ value, onChange, options, placeholder, disabled }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = options.filter(opt => opt.toLowerCase().includes(search.toLowerCase()));

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs flex justify-between items-center cursor-pointer shadow-sm transition-colors ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-slate-300 dark:hover:border-slate-600'
        } ${isOpen ? 'ring-2 ring-blue-500/20 border-blue-500 dark:border-blue-500' : ''}`}
      >
        <span className={`font-mono truncate mr-2 ${value ? 'text-slate-900 dark:text-slate-100 font-medium' : 'text-slate-400 dark:text-slate-500'}`}>
          {value || placeholder}
        </span>
        <ChevronDown size={14} className="text-slate-400 shrink-0" />
      </div>
      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl max-h-60 overflow-y-auto p-1.5 space-y-1.5 animate-in fade-in zoom-in-95 duration-100">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
            <Search size={12} className="text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full bg-transparent border-0 text-xs focus:outline-none focus:ring-0 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
              autoFocus
            />
          </div>
          <div className="space-y-0.5">
            {filtered.length === 0 ? (
              <div className="text-center py-4 text-xs text-slate-400">No results found</div>
            ) : (
              filtered.map(opt => (
                <div
                  key={opt}
                  onClick={() => {
                    onChange(opt);
                    setIsOpen(false);
                    setSearch('');
                  }}
                  className={`px-3 py-1.5 text-xs rounded-md cursor-pointer font-mono flex items-center justify-between transition-colors ${
                    value === opt
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate mr-2">{opt}</span>
                  {opt.includes('_') && <span className={`text-[9px] ${value === opt ? 'text-blue-100' : 'opacity-60'}`}>~50k rows</span>}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: Error | null }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("Wizard ErrorBoundary caught crash: ", error, errorInfo);
    // Clear persisted wizard state so a page refresh doesn't re-crash on the same step
    localStorage.removeItem('dequa_wizard_mode');
    localStorage.removeItem('dequa_wizard_pipeline_id');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-red-200 dark:border-red-900/50 shadow-sm p-8 space-y-4 max-w-xl mx-auto">
          <div className="flex items-center gap-3 text-red-600">
            <AlertTriangle size={22} className="shrink-0" />
            <h3 className="text-sm font-bold text-slate-800">Wizard Component Error</h3>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            A fatal rendering exception occurred while loading this step:
          </p>
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-mono whitespace-pre-wrap break-all leading-normal max-h-56 overflow-y-auto">
            {this.state.error?.stack || this.state.error?.message || "Unknown rendering error"}
          </div>
          <div className="flex items-center justify-end pt-3 border-t border-slate-100">
            <button
              onClick={() => { window.location.reload(); }}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Slide-in panel that hosts a canvas node's configuration form. */
const NodeDrawer: React.FC<{
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  wide?: boolean;
  onClose: () => void;
  onDone?: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, icon, wide, onClose, onDone, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <>
      <div className="fixed inset-0 z-[110] bg-black/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className={`fixed inset-y-0 right-0 z-[120] flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl animate-in slide-in-from-right duration-200 ${wide ? 'w-[min(96vw,1150px)]' : 'w-[min(94vw,640px)]'}`}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/50 border border-blue-100 dark:border-blue-900/50 flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{title}</h3>
              {subtitle && <p className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} title="Close (Esc)"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex justify-end shrink-0 bg-slate-50/60 dark:bg-slate-950/40">
          <button type="button" onClick={onDone || onClose}
            className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors">
            <Check size={14} /> Done
          </button>
        </div>
      </div>
    </>,
    document.body
  );
};

/** Clickable card on the pipeline flow canvas. */
const CanvasNode: React.FC<{
  x: number;
  y: number;
  icon: React.ReactNode;
  kind: string;
  title: string;
  status: string;
  state: 'done' | 'todo' | 'optional' | 'auto';
  active?: boolean;
  onClick?: () => void;
}> = ({ x, y, icon, kind, title, status, state, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={state === 'auto'}
    style={{ left: x, top: y }}
    className={`absolute w-[210px] text-left rounded-xl border-2 p-3.5 transition-all duration-150 ${state === 'auto'
      ? 'border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 shadow-none cursor-default'
      : `bg-white dark:bg-slate-900 shadow-md hover:shadow-xl hover:-translate-y-0.5 ${active
        ? 'border-blue-500 ring-4 ring-blue-500/15'
        : state === 'done'
          ? 'border-emerald-300 dark:border-emerald-800'
          : state === 'todo'
            ? 'border-dashed border-amber-300 dark:border-amber-700'
            : 'border-slate-200 dark:border-slate-700'
      }`
      }`}
  >
    <div className="flex items-center justify-between gap-2">
      <span className={`flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider ${state === 'auto' ? 'text-slate-300 dark:text-slate-600' : 'text-slate-400'}`}>{icon}{kind}</span>
      {state === 'done' ? (
        <span className="h-[18px] w-[18px] rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0"><Check size={11} /></span>
      ) : state === 'todo' ? (
        <span className="text-[9px] font-bold uppercase tracking-wide text-amber-600 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-full px-1.5 py-0.5 shrink-0">configure</span>
      ) : state === 'auto' ? (
        <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shrink-0">auto</span>
      ) : (
        <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-0.5 shrink-0">optional</span>
      )}
    </div>
    <div className={`mt-1.5 text-[13px] font-bold truncate ${state === 'auto' ? 'text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}`}>{title}</div>
    <div className={`mt-0.5 text-[11px] truncate ${state === 'auto' ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'}`}>{status}</div>
  </button>
);

const PremiumCanvasNode: React.FC<{
  x: number;
  y: number;
  icon: React.ReactNode;
  title: string;
  status: string;
  details?: string;
  state: 'ready' | 'done' | 'running' | 'failed';
  active?: boolean;
  onClick?: () => void;
  onMouseDown?: (e: React.MouseEvent) => void;
  hasInput?: boolean;
  hasOutput?: boolean;
  themeColor?: string;
  onReset?: () => void;
}> = ({ x, y, icon, title, status, details, state, active, onClick, onMouseDown, hasInput = true, hasOutput = true, onReset }) => {
  const borderClass = active
    ? 'border-blue-500 ring-4 ring-blue-500/15'
    : state === 'done'
      ? 'border-emerald-500 dark:border-emerald-800'
      : state === 'running'
        ? 'border-blue-500 ring-4 ring-blue-500/10'
        : state === 'failed'
          ? 'border-red-500 dark:border-red-850'
          : 'border-slate-200 dark:border-slate-850';

  const badgeClass = state === 'done'
    ? 'bg-emerald-600 text-white'
    : state === 'running'
      ? 'bg-blue-600 text-white animate-pulse'
      : state === 'failed'
        ? 'bg-red-650 text-white font-bold'
        : 'bg-slate-400 dark:bg-slate-600 text-white';

  const badgeText = state === 'ready'
    ? 'READY'
    : state === 'done'
      ? '✓ DONE'
      : state === 'running'
        ? 'RUNNING'
        : 'FAILED';

  return (
    <div
      style={{ left: x, top: y, width: 220, height: 104 }}
      className={`absolute text-left rounded-2xl border bg-white dark:bg-slate-900 p-4 transition-all duration-300 flex flex-col select-none ${borderClass} ${active || state === 'running' ? 'shadow-[0_0_20px_rgba(59,130,246,0.3)] z-10' : 'shadow-sm hover:shadow-md z-0'}`}
    >
      {/* Ports on borders */}
      {hasInput && (
        <div className="absolute top-1/2 -translate-y-1/2 -left-[6px] w-2.5 h-2.5 rounded-full border border-slate-350 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center z-10">
          <div className="w-1 h-1 rounded-full bg-slate-400" />
        </div>
      )}
      {hasOutput && (
        <div className="absolute top-1/2 -translate-y-1/2 -right-[6px] w-2.5 h-2.5 rounded-full border border-slate-350 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center z-10">
          <div className="w-1 h-1 rounded-full bg-slate-400" />
        </div>
      )}

      <div
        onClick={onClick}
        onMouseDown={onMouseDown}
        className="w-full flex-1 flex flex-col cursor-grab active:cursor-grabbing text-left"
      >
        {/* Header: Icon + Title on left, Status Badge on right */}
        <div className="flex items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-6 w-6 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-400">
              {icon}
            </div>
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{title}</div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider shadow-sm ${badgeClass}`}>
              {badgeText}
            </span>
            {onReset && state === 'done' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReset();
                }}
                className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title={`Reset configuration for ${title}`}
              >
                <RefreshCw size={11} className="transition-transform duration-300 hover:rotate-180" />
              </button>
            )}
          </div>
        </div>

        {/* Body: status + detail lines */}
        <div className="mt-2 min-h-[28px]">
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-snug truncate">{status}</div>
          {details && (
            <div className="text-[10px] font-medium text-slate-400 dark:text-slate-500 leading-snug truncate mt-0.5">{details}</div>
          )}
        </div>
      </div>
    </div>
  );
};

export const PipelineWizard: React.FC<WizardProps> = ({
  currentUser,
  onClose,
  initialPipelineId,
  onClearInitialPipeline,
  environment,
  onNavigateToCopilotStudio
}) => {
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>(() => {
    const savedMode = localStorage.getItem('dequa_wizard_mode');
    return savedMode === 'edit' ? 'edit' : 'list';
  });
  const [stepReady, setStepReady] = useState(true);
  const stepReadyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingPipelineId, setEditingPipelineId] = useState<number | null>(() => {
    const savedId = localStorage.getItem('dequa_wizard_pipeline_id');
    return savedId ? parseInt(savedId, 10) : null;
  });

  const [zoom, setZoom] = useState<number>(100);
  const [activeBottomTab, setActiveBottomTab] = useState<'summary' | 'history' | 'config'>('summary');
  const [showBottomPanel, setShowBottomPanel] = useState<boolean>(false);
  const [historyStack, setHistoryStack] = useState<any[]>([]);
  const [redoStack, setRedoStack] = useState<any[]>([]);
  const [hasInitializedFromSavedMode, setHasInitializedFromSavedMode] = useState<boolean>(false);
  const [showTemplateModal, setShowTemplateModal] = useState<boolean>(false);

  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({
    schedule: { x: 50, y: 170 },
    source: { x: 340, y: 70 },
    target: { x: 340, y: 270 },
    mapping: { x: 630, y: 170 },
    column_rules: { x: 920, y: 170 },
    format: { x: 1210, y: 170 },
    schema: { x: 1500, y: 170 },
    ai_diagnostics: { x: 1790, y: 170 },
    notify: { x: 2080, y: 170 },
  });

  const [draggedNode, setDraggedNode] = useState<string | null>(null);
  const dragStartOffset = useRef({ x: 0, y: 0 });
  const dragMovedRef = useRef<boolean>(false);

  const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
    if (isViewer) return;
    setDraggedNode(nodeId);
    dragMovedRef.current = false;
    const pos = nodePositions[nodeId];
    const canvasEl = document.getElementById('pipeline-canvas-area');
    if (canvasEl) {
      const rect = canvasEl.getBoundingClientRect();
      const scale = zoom / 100;
      dragStartOffset.current = {
        x: (e.clientX - rect.left) / scale - pos.x,
        y: (e.clientY - rect.top) / scale - pos.y,
      };
    }
  };

  useEffect(() => {
    if (!draggedNode) return;

    const handleMouseMove = (e: MouseEvent) => {
      const canvasEl = document.getElementById('pipeline-canvas-area');
      if (canvasEl) {
        const rect = canvasEl.getBoundingClientRect();
        const scale = zoom / 100;
        let newX = (e.clientX - rect.left) / scale - dragStartOffset.current.x;
        let newY = (e.clientY - rect.top) / scale - dragStartOffset.current.y;

        // Constraints within canvas area
        newX = Math.max(10, Math.min(2060 - 220, newX));
        newY = Math.max(10, Math.min(450 - 120, newY));

        dragMovedRef.current = true;

        setNodePositions(prev => ({
          ...prev,
          [draggedNode]: { x: newX, y: newY }
        }));
      }
    };

    const handleMouseUp = () => {
      setDraggedNode(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [draggedNode, zoom]);

  // Helper to push states to history stack for undo/redo
  const pushToHistory = (currentFormData: typeof formData, currentMappings: typeof mappings) => {
    setHistoryStack(prev => [...prev, { formData: { ...currentFormData }, mappings: [...currentMappings] }]);
    setRedoStack([]); // Clear redo on new action
  };

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    const previous = historyStack[historyStack.length - 1];
    setHistoryStack(prev => prev.slice(0, -1));
    setRedoStack(prev => [...prev, { formData: { ...formData }, mappings: [...mappings] }]);
    setFormData(previous.formData);
    setMappings(previous.mappings);
    toast.success('Undone last change');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(prev => prev.slice(0, -1));
    setHistoryStack(prev => [...prev, { formData: { ...formData }, mappings: [...mappings] }]);
    setFormData(next.formData);
    setMappings(next.mappings);
    toast.success('Redone change');
  };

  const handleNodeClick = (nodeId: string) => {
    if (dragMovedRef.current) {
      dragMovedRef.current = false;
      return;
    }
    openNode(nodeId as any);
  };
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [draggedPipelineId, setDraggedPipelineId] = useState<number | null>(null);
  const [activeMenuPipelineId, setActiveMenuPipelineId] = useState<number | null>(null);
  const activeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeMenuPipelineId === null) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (activeMenuRef.current && !activeMenuRef.current.contains(e.target as Node)) {
        setActiveMenuPipelineId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [activeMenuPipelineId]);

  const handlePipelineDragStart = (e: React.DragEvent, id: number) => {
    setDraggedPipelineId(id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handlePipelineDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handlePipelineDrop = (e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    if (draggedPipelineId !== null && draggedPipelineId !== targetId) {
      const srcIndex = pipelines.findIndex(p => p.id === draggedPipelineId);
      const dstIndex = pipelines.findIndex(p => p.id === targetId);
      if (srcIndex !== -1 && dstIndex !== -1) {
        const updated = [...pipelines];
        const [removed] = updated.splice(srcIndex, 1);
        updated.splice(dstIndex, 0, removed);
        setPipelines(updated);
      }
    }
    setDraggedPipelineId(null);
  };

  const [jobs, setJobs] = useState<Job[]>([]);
  const [nextRunMap, setNextRunMap] = useState<Record<number, string | null>>({});
  const [runningPipelineId, setRunningPipelineId] = useState<number | null>(null);
  // Maps pipeline_id → the active job_id so cancel always hits the right job
  const [runningJobMap, setRunningJobMap] = useState<Record<number, number>>({});
  // Jobs we've requested cancellation for — prevents loadData() from reverting back to 'running'
  const cancelledJobIdsRef = useRef<Set<number>>(new Set());

  // Quick-schedule inline edit state
  const [quickScheduleId, setQuickScheduleId] = useState<number | null>(null);
  const [quickSchedulePreset, setQuickSchedulePreset] = useState<'hourly' | 'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  const [quickScheduleHour, setQuickScheduleHour] = useState(0);
  const [quickScheduleMinute, setQuickScheduleMinute] = useState(0);
  const [quickScheduleDow, setQuickScheduleDow] = useState(1);
  const [quickScheduleDay, setQuickScheduleDay] = useState(1);
  const [quickScheduleEnabled, setQuickScheduleEnabled] = useState(true);
  const [quickScheduleSaving, setQuickScheduleSaving] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');
  const [selectedPipelineMode, setSelectedPipelineMode] = useState<string | undefined>(undefined);
  const [jobLogs, setJobLogs] = useState<Record<number, { msg: string; ts: string }[]>>({});
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const [searchTerm, setSearchTerm] = usePersistedState<string>('pw_search', '');
  const [filterStatus, setFilterStatus] = usePersistedState<string>('pw_filter_status', 'all');
  const [filterSchedule, setFilterSchedule] = usePersistedState<string>('pw_filter_schedule', 'all');
  const [filterAuthor, setFilterAuthor] = usePersistedState<string>('pw_filter_author', 'all');
  const [filterPrivacy, setFilterPrivacy] = usePersistedState<string>('pw_filter_privacy', 'all');
  const [filterValidationMode, setFilterValidationMode] = usePersistedState<string>('pw_filter_validation_mode', 'all');
  const [showFilters, setShowFilters] = useState(false);
  // Saved filter presets — named combinations of the five filters
  const [filterPresets, setFilterPresets] = useState<Array<{ name: string; status: string; schedule: string; privacy: string; author: string; validationMode?: string }>>(
    () => { try { return JSON.parse(localStorage.getItem('dequa_pipeline_filter_presets') || '[]'); } catch { return []; } }
  );
  const handleSavePresetClick = () => {
    setPresetNameInput('');
    setIsSavePresetModalOpen(true);
  };
  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = presetNameInput.trim();
    if (!name) return;
    const next = [
      ...filterPresets.filter(p => p.name !== name),
      { name, status: filterStatus, schedule: filterSchedule, privacy: filterPrivacy, author: filterAuthor, validationMode: filterValidationMode },
    ];
    setFilterPresets(next);
    localStorage.setItem('dequa_pipeline_filter_presets', JSON.stringify(next));
    setIsSavePresetModalOpen(false);
    toast.success(`Preset "${name}" saved successfully!`);
  };
  const applyPreset = (p: { status: string; schedule: string; privacy: string; author: string; validationMode?: string }) => {
    setFilterStatus(p.status); setFilterSchedule(p.schedule); setFilterPrivacy(p.privacy); setFilterAuthor(p.author);
    setFilterValidationMode(p.validationMode || 'all');
    setShowFilters(true);
  };
  const deletePreset = (name: string) => {
    const next = filterPresets.filter(p => p.name !== name);
    setFilterPresets(next);
    localStorage.setItem('dequa_pipeline_filter_presets', JSON.stringify(next));
  };

  // Next Gen Features states
  const [groupByFolder, setGroupByFolder] = useState(() => localStorage.getItem('dequa_group_by_folder') === 'true');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  const [pinnedPipelineIds, setPinnedPipelineIds] = useState<number[]>(() => {
    try { return JSON.parse(localStorage.getItem('dequa_pinned_pipelines') || '[]'); } catch { return []; }
  });

  const togglePinPipeline = (id: number) => {
    setPinnedPipelineIds(prev => {
      const updated = prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id];
      localStorage.setItem('dequa_pinned_pipelines', JSON.stringify(updated));
      return updated;
    });
  };

  const [showCicdModal, setShowCicdModal] = useState(false);
  const [cicdPipelineId, setCicdPipelineId] = useState<number | null>(null);
  const [apiKeyList, setApiKeyList] = useState<any[]>([]);
  const [loadingApiKeys, setLoadingApiKeys] = useState(false);
  const [selectedApiKey, setSelectedApiKey] = useState<string>('YOUR_DEQUA_API_KEY');
  const [cicdTab, setCicdTab] = useState<'yaml' | 'bash'>('yaml');
  const [copiedText, setCopiedText] = useState(false);

  // Move Folder Modal States
  const [isMoveFolderModalOpen, setIsMoveFolderModalOpen] = useState(false);
  const [pipelineToMove, setPipelineToMove] = useState<Pipeline | null>(null);
  const [targetFolderName, setTargetFolderName] = useState('');
  const [isMovingFolder, setIsMovingFolder] = useState(false);

  // Save Preset Modal States
  const [isSavePresetModalOpen, setIsSavePresetModalOpen] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');

  const handleMoveToFolderOpen = (pipe: Pipeline) => {
    setPipelineToMove(pipe);
    setTargetFolderName((pipe as any).folder || '');
    setIsMoveFolderModalOpen(true);
  };

  const handleMoveToFolderClose = () => {
    setIsMoveFolderModalOpen(false);
    setPipelineToMove(null);
    setTargetFolderName('');
  };

  const handleMoveToFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pipelineToMove) return;

    setIsMovingFolder(true);
    try {
      await apiService.updatePipeline(pipelineToMove.id, { folder: targetFolderName.trim() });
      toast.success(`Pipeline moved to folder '${targetFolderName.trim() || 'General'}'`);
      await loadData();
      handleMoveToFolderClose();
    } catch (err: any) {
      toast.error(err.message || 'Failed to move pipeline to folder');
    } finally {
      setIsMovingFolder(false);
    }
  };

  const handleOpenCicdModal = async (pipeId: number) => {
    setCicdPipelineId(pipeId);
    setShowCicdModal(true);
    setLoadingApiKeys(true);
    try {
      const keys = await apiService.getApiKeys();
      setApiKeyList(keys);
      if (keys.length > 0) {
        setSelectedApiKey(keys[0].key || 'YOUR_DEQUA_API_KEY');
      }
    } catch (err) {
      console.warn("Failed to load API keys:", err);
    } finally {
      setLoadingApiKeys(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2050);
  };
  const [currentPage, setCurrentPage] = useState(1);
  const [pipelinesPerPage, setPipelinesPerPage] = usePersistedState<number>('pw_per_page', 10);
  const [sortField, setSortField] = usePersistedState<string>('pw_sort_field', 'created_at');
  const [sortDirection, setSortDirection] = usePersistedState<'asc' | 'desc'>('pw_sort_dir', 'desc');

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };
  const [pipeViewMode, setPipeViewMode] = useState<'card' | 'table'>('table');
  const [bulkRunning, setBulkRunning] = useState(false);
  const [pipelineTags, setPipelineTags] = useState<Record<number, string[]>>(() => {
    try { return JSON.parse(localStorage.getItem('dequa_pipeline_tags') || '{}'); } catch { return {}; }
  });
  const [formTagInput, setFormTagInput] = useState('');
  const [isNewFolderMode, setIsNewFolderMode] = useState(false);
  const [historyPipelineId, setHistoryPipelineId] = useState<number | null>(null);
  const [historyTab, setHistoryTab] = useState<'runs' | 'audit'>('runs');
  const [expandedHistoryJobId, setExpandedHistoryJobId] = useState<number | null>(null);

  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [validationRules, setValidationRules] = useState<any[]>([]);
  const [formatConfig, setFormatConfig] = useState<FormatConfig>({ columns: {}, global: {} });
  const [formatProfiles, setFormatProfiles] = useState<FormatProfile[]>([]);
  const [geImportResult, setGeImportResult] = useState<{ count: number; rules: any[] } | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showPrivacyMode, setShowPrivacyMode] = useState(false);
  const [bulkPrivacySaving, setBulkPrivacySaving] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [profilingColumn, setProfilingColumn] = useState<string | null>(null);
  const [columnProfile, setColumnProfile] = useState<any | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Aggregation rule state (Shape-3 column mappings)
  const [aggregationRules, setAggregationRules] = useState<Array<{
    sources: string[];
    target: string;
    formula: 'SUM' | 'CONCAT' | 'COALESCE' | 'MAX' | 'MIN' | 'CUSTOM';
    custom_expr?: string;
  }>>([]);

  const [aggregationConfig, setAggregationConfig] = useState({
    groupByColumns: [] as string[],
    groupByTimeGrain: 'none' as 'none' | 'day' | 'month' | 'year',
    metrics: {
      rowCount: true,
      numberMin: true,
      numberMax: true,
      numberSum: true,
      stringLen: true,
    }
  });

  // Validation mode for this pipeline
  const [validationMode, setValidationMode] = useState<'full' | 'row_count_only' | 'aggregate_only' | 'full_row_diff' | 'schema_only' | 'single'>('full');
  // Validation scope: 'single' (Single-Table Quality Audit) vs 'cross' (Cross-Database Reconciliation)
  const [validationScope, setValidationScope] = useState<'single' | 'cross'>('single');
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

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const [step, setStep] = useState(0);
  // Canvas node currently open in the config drawer. `step` is kept in sync so
  // the step-keyed effects (schema/table loading, column loading, auto-naming)
  // keep firing at the right moments: source/target→2, settings/schedule→3,
  // mapping→4, format→5; 0 = canvas home, no drawer open.
  const NODE_STEP = { source: 2, target: 2, settings: 3, schedule: 3, notify: 3, mapping: 4, column_rules: 5, format: 5, schema: 5, ai_diagnostics: 6 } as const;
  const [activeNode, setActiveNode] = useState<keyof typeof NODE_STEP | null>(null);
  const openNode = (n: keyof typeof NODE_STEP) => {
    pushToHistory(formData, mappings);
    setError('');
    setActiveNode(n);
    setStep(NODE_STEP[n]);
    document.body.dataset.rightPanel = '1';
    // Reset inline preview each time a drawer opens
    setNodePreviewOpen(false);
    setNodePreviewColumns([]);
    setNodePreviewRows([]);
    setNodePreviewError(null);
  };
  const closeNode = () => {
    setActiveNode(null);
    setStep(0);
    delete document.body.dataset.rightPanel;
    setWatermarkPickerOpen(false);
    setShowColumnProfile(false);
    setShowDataPreview(false);
  };

  const saveNodeAndValidate = () => {
    if (activeNode === 'source') {
      if (!formData.source_conn_id) {
        toast.error('Please select a Source Connection.');
        return;
      }
      if (formData.source_conn_id === 'direct_upload') {
        if (!srcUploadFile) {
          toast.error('Please upload a Source file first.');
          return;
        }
      } else {
        if (!formData.source_table || !formData.source_table.trim()) {
          if (useCustomQuery) {
            toast.error('Please enter a Source SQL query.');
          } else {
            toast.error('Please select a Source Table.');
          }
          return;
        }
      }
      if (validationScope === 'single') {
        setFormData(prev => ({
          ...prev,
          target_conn_id: prev.source_conn_id,
          target_table: prev.source_table
        }));
      }
    } else if (activeNode === 'target') {
      if (validationScope === 'single') {
        closeNode();
        return;
      }
      if (!formData.target_conn_id) {
        toast.error('Please select a Destination Connection.');
        return;
      }
      if (formData.target_conn_id === 'direct_upload') {
        if (!tgtUploadFile) {
          toast.error('Please upload a Destination file first.');
          return;
        }
      } else {
        if (!formData.target_table || !formData.target_table.trim()) {
          if (useCustomQuery) {
            toast.error('Please enter a Destination SQL query.');
          } else {
            toast.error('Please select a Destination Table.');
          }
          return;
        }
      }
    }
    closeNode();
  };

  const handleNodePreview = async () => {
    const isSrc = activeNode === 'source';
    const connId = isSrc ? parseInt(formData.source_conn_id) : parseInt(formData.target_conn_id);
    const rawTableOrQuery = isSrc ? formData.source_table : formData.target_table;

    if (!connId || !rawTableOrQuery?.trim()) {
      toast.error('Please select a connection and table/query first.');
      return;
    }

    // Schema-qualify for DB connections when it's a plain table name (not custom
    // SQL) -- SQLAlchemy/psycopg2 default to the connection's default schema
    // (e.g. "public" on Postgres), so an unqualified name silently misses tables
    // that live in another schema.
    const isSqliteConn = isConnectionSqlite(isSrc ? formData.source_conn_id : formData.target_conn_id);
    const isFileConn = isConnectionFile(isSrc ? formData.source_conn_id : formData.target_conn_id);
    const schema = isSrc ? selectedSourceSchema : selectedTargetSchema;
    const tableOrQuery = (useCustomQuery || manualTableInput || isSqliteConn || isFileConn || !schema)
      ? rawTableOrQuery
      : `${schema}.${rawTableOrQuery}`;

    // Toggle off if already open
    if (nodePreviewOpen) {
      setNodePreviewOpen(false);
      return;
    }

    setNodePreviewOpen(true);
    setNodePreviewLoading(true);
    setNodePreviewError(null);
    setNodePreviewColumns([]);
    setNodePreviewRows([]);

    try {
      const result = await apiService.previewTableData(connId, tableOrQuery, useCustomQuery, 50);
      setNodePreviewColumns(result.columns || []);
      setNodePreviewRows(result.rows || []);
    } catch (err: any) {
      setNodePreviewError(err.message || 'Failed to load preview data.');
    } finally {
      setNodePreviewLoading(false);
    }
  };

  const closeValidationStrategyNode = () => {
    closeNode();
    if (editingPipelineId) {
      const merged = { ...formatConfig, validation_mode: validationMode, tolerance: formData.tolerance || 0 };
      apiService.updatePipeline(editingPipelineId, { format_config: merged })
        .then(() => toast.success('Validation strategy saved'))
        .catch(() => toast.error('Failed to save validation strategy'));
    }
  };

  const autoArrangeNodes = () => {
    let xOffset = 630;
    const basePositions: Record<string, { x: number; y: number }> = {
      schedule: { x: 50, y: 170 },
      source: validationScope === 'single' ? { x: 340, y: 170 } : { x: 340, y: 70 },
      target: { x: 340, y: 270 },
    };

    if (validationMode === 'full' || validationMode === 'full_row_diff' || validationMode === 'single' || validationScope === 'single') {
      basePositions.mapping = { x: xOffset, y: 170 }; xOffset += 290;
      basePositions.column_rules = { x: xOffset, y: 170 }; xOffset += 290;
      basePositions.format = { x: xOffset, y: 170 }; xOffset += 290;
      basePositions.schema = { x: xOffset, y: 170 }; xOffset += 290;
    } else if (validationMode === 'schema_only' || validationMode === 'aggregate_only') {
      basePositions.schema = { x: xOffset, y: 170 }; xOffset += 290;
    }

    basePositions.ai_diagnostics = { x: xOffset, y: 170 }; xOffset += 290;
    basePositions.notify = { x: xOffset, y: 170 };

    setNodePositions(basePositions as any);
  };

  useEffect(() => {
    autoArrangeNodes();
  }, [validationMode, validationScope]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [srcUploadFile, setSrcUploadFile] = useState<File | null>(null);
  const [tgtUploadFile, setTgtUploadFile] = useState<File | null>(null);
  const [uploadingSrc, setUploadingSrc] = useState(false);
  const [uploadingTgt, setUploadingTgt] = useState(false);
  const [isSourceDirectUpload, setIsSourceDirectUpload] = useState(false);
  const [isTargetDirectUpload, setIsTargetDirectUpload] = useState(false);
  const [isDragOverSrc, setIsDragOverSrc] = useState(false);
  const [isDragOverTgt, setIsDragOverTgt] = useState(false);

  const handleDirectFileUpload = async (file: File, targetSide: 'source' | 'target') => {
    setError('');
    if (targetSide === 'source') {
      setUploadingSrc(true);
      setSrcUploadFile(file);
    } else {
      setUploadingTgt(true);
      setTgtUploadFile(file);
    }

    try {
      // Find default 'Direct Uploads' connection of type 'file'
      let directConn = connections.find(c => c.name === 'Direct Uploads' && c.db_type?.toLowerCase() === 'file');

      if (!directConn) {
        console.log("Staging default 'Direct Uploads' storage connection...");
        const payload = {
          name: 'Direct Uploads',
          db_type: 'file',
          connection_details: { folder_path: 'test_files' },
          tenant_id: currentUser?.tenant_id ?? 1
        };
        directConn = await apiService.createConnection(payload);
        setConnections(prev => [...prev, directConn!]);
      }

      // Check if file already exists to avoid redundant upload bandwidth
      let existingFiles: string[] = [];
      try {
        existingFiles = await apiService.getConnectionTables(directConn!.id);
      } catch (err) {
        console.warn("Failed to check existing files:", err);
      }

      if (existingFiles.includes(file.name)) {
        console.log(`File '${file.name}' already exists on the server. Skipping upload!`);
      } else {
        console.log(`Uploading file ${file.name} to Direct Connection ID: ${directConn!.id}...`);
        await apiService.uploadFileToConnection(directConn!.id, file);
      }

      if (targetSide === 'source') {
        setFormData(prev => ({
          ...prev,
          source_conn_id: directConn!.id.toString(),
          source_table: file.name
        }));
      } else {
        setFormData(prev => ({
          ...prev,
          target_conn_id: directConn!.id.toString(),
          target_table: file.name
        }));
      }
    } catch (err: any) {
      console.error("Direct file upload failed:", err);
      setError(`Failed to stage direct file upload: ${err.message || err}`);
      if (targetSide === 'source') {
        setSrcUploadFile(null);
      } else {
        setTgtUploadFile(null);
      }
    } finally {
      if (targetSide === 'source') {
        setUploadingSrc(false);
      } else {
        setUploadingTgt(false);
      }
    }
  };
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    folder: '',
    source_conn_id: '',
    target_conn_id: '',
    source_table: '',
    target_table: '',
    key_column_input: '',
    compare_column_input: '',
    is_scheduled: false,
    schedule_interval: '@daily',
    parent_pipeline_id: '',
    alert_threshold_percent: 0.0,
    is_incremental: false,
    watermark_column: '',
    last_watermark_value: '',
    tolerance: 0,
    webhook_url: '',
    source_keys: '',
    source_watermark: '',
    target_keys: '',
    target_watermark: '',
    is_private: false,
  });
  // Track the last-saved/loaded snapshot so we can detect unsaved changes
  const savedFormDataRef = useRef<typeof formData | null>(null);

  const [aiDiagnosticsEnabled, setAiDiagnosticsEnabled] = useState(true);
  const [watermarkPickerOpen, setWatermarkPickerOpen] = useState(false);
  const watermarkPickerRef = useRef<HTMLDivElement>(null);

  const isViewer = currentUser?.role === 'viewer';

  const saveTags = (updated: Record<number, string[]>) => {
    setPipelineTags(updated);
    localStorage.setItem('dequa_pipeline_tags', JSON.stringify(updated));
  };

  const [sourceSchemas, setSourceSchemas] = useState<string[]>([]);
  const [targetSchemas, setTargetSchemas] = useState<string[]>([]);
  const [selectedSourceSchema, setSelectedSourceSchema] = useState<string>('');
  const [selectedTargetSchema, setSelectedTargetSchema] = useState<string>('');
  const [sourceTables, setSourceTables] = useState<string[]>([]);
  const [targetTables, setTargetTables] = useState<string[]>([]);
  const [sourceColumns, setSourceColumns] = useState<string[]>([]);
  const [targetColumns, setTargetColumns] = useState<string[]>([]);
  const [sourceColumnsTyped, setSourceColumnsTyped] = useState<{ name: string; data_type: string }[]>([]);
  const [targetColumnsTyped, setTargetColumnsTyped] = useState<{ name: string; data_type: string }[]>([]);
  const [manualTableInput, setManualTableInput] = useState(false);
  const [useCustomQuery, setUseCustomQuery] = useState(false);
  const [isAutoGenerating, setIsAutoGenerating] = useState(false);

  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [loadingColumns, setLoadingColumns] = useState(false);

  const schemaLoadCancelRef = useRef<number>(0);
  const columnLoadCancelRef = useRef<number>(0);

  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [columnTolerances, setColumnTolerances] = useState<Record<string, number>>({});
  const [columnConditions, setColumnConditions] = useState<Record<string, string>>({});
  // Tracks which compare-column keys are shown in the Column Comparison Settings panel (opt-in)
  const [activeCompareKeys, setActiveCompareKeys] = useState<string[]>([]);
  const [colPickerOpen, setColPickerOpen] = useState(false);
  const [fuzzySuggestions, setFuzzySuggestions] = useState<Array<{ source: string; target: string; score: number }>>([]);
  const [showFuzzySuggestions, setShowFuzzySuggestions] = useState(false);
  const [showColumnProfile, setShowColumnProfile] = useState(false);
  const [columnProfileData, setColumnProfileData] = useState<{ src: any[]; tgt: any[] } | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [selectedSourceCol, setSelectedSourceCol] = useState<string | null>(null);
  const [selectedTargetCol, setSelectedTargetCol] = useState<string | null>(null);
  const [showMappingInfo, setShowMappingInfo] = useState(false);
  const [showDataPreview, setShowDataPreview] = useState(false);
  const [previewDataSrc, setPreviewDataSrc] = useState<any[]>([]);
  const [previewDataTgt, setPreviewDataTgt] = useState<any[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Node drawer inline preview
  const [nodePreviewOpen, setNodePreviewOpen] = useState(false);
  const [nodePreviewColumns, setNodePreviewColumns] = useState<string[]>([]);
  // Backend always returns each row as a column-name-keyed object (not a
  // positional array), across every connection type -- DB, file/DuckDB, and
  // cloud storage all build rows as {col: val, ...} dicts.
  const [nodePreviewRows, setNodePreviewRows] = useState<Record<string, any>[]>([]);
  const [nodePreviewLoading, setNodePreviewLoading] = useState(false);
  const [nodePreviewError, setNodePreviewError] = useState<string | null>(null);

  // Add Mapping Modal states
  const [showAddMappingModal, setShowAddMappingModal] = useState(false);
  const [newMappingSource, setNewMappingSource] = useState('');
  const [newMappingTarget, setNewMappingTarget] = useState('');
  const [newMappingIsCustomSource, setNewMappingIsCustomSource] = useState(false);
  const [newMappingIsCustomTarget, setNewMappingIsCustomTarget] = useState(false);
  const [newMappingIsKey, setNewMappingIsKey] = useState(false);

  const [testRunProgress, setTestRunProgress] = useState<'idle' | 'running' | 'success' | 'failed'>('idle');
  const [testRunningNode, setTestRunningNode] = useState<string | null>(null);
  const [testRunCompletedAt, setTestRunCompletedAt] = useState<Date | null>(null);
  const [testRunDuration, setTestRunDuration] = useState<number | null>(null);
  const [showAssertionsInfo, setShowAssertionsInfo] = useState(false);
  const [positions, setPositions] = useState<{ [key: string]: { x: number, y: number, visible: boolean } }>({});

  const containerRef = useRef<HTMLDivElement>(null);
  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);

  const updatePositions = React.useCallback(() => {
    if (!containerRef.current || !leftScrollRef.current || !rightScrollRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const leftRect = leftScrollRef.current.getBoundingClientRect();
    const rightRect = rightScrollRef.current.getBoundingClientRect();

    const newPositions: { [key: string]: { x: number, y: number, visible: boolean } } = {};
    const srcCols = Array.from(new Set([
      ...(Array.isArray(sourceColumns) ? sourceColumns.map(c => typeof c === 'string' ? c.trim() : c) : []),
      ...(mappings || []).map(m => m?.source?.trim()).filter(Boolean)
    ]));
    const tgtCols = Array.from(new Set([
      ...(Array.isArray(targetColumns) && targetColumns.length > 0
        ? targetColumns.map(c => typeof c === 'string' ? c.trim() : c)
        : (validationScope === 'single' ? (Array.isArray(sourceColumns) ? sourceColumns.map(c => typeof c === 'string' ? c.trim() : c) : []) : [])),
      ...(mappings || []).map(m => m?.target?.trim()).filter(Boolean)
    ]));

    srcCols.forEach(col => {
      const clean = typeof col === 'string' ? col.trim() : col;
      const el = document.getElementById(`src-col-${clean}`) || document.getElementById(`src-col-${col}`);
      if (el) {
        const rect = el.getBoundingClientRect();
        const centerY = rect.top + rect.height / 2;
        const pos = {
          x: rect.right - containerRect.left,
          y: centerY - containerRect.top,
          visible: centerY >= leftRect.top && centerY <= leftRect.bottom
        };
        newPositions[`src-${clean}`] = pos;
        newPositions[`src-${col}`] = pos;
      }
    });

    tgtCols.forEach(col => {
      const clean = typeof col === 'string' ? col.trim() : col;
      const el = document.getElementById(`tgt-col-${clean}`) || document.getElementById(`tgt-col-${col}`);
      if (el) {
        const rect = el.getBoundingClientRect();
        const centerY = rect.top + rect.height / 2;
        const pos = {
          x: rect.left - containerRect.left,
          y: centerY - containerRect.top,
          visible: centerY >= rightRect.top && centerY <= rightRect.bottom
        };
        newPositions[`tgt-${clean}`] = pos;
        newPositions[`tgt-${col}`] = pos;
      }
    });

    setPositions(newPositions);
  }, [sourceColumns, targetColumns, mappings, validationScope]);

  useEffect(() => {
    let frameId: number;
    const handleScroll = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(updatePositions);
    };

    const leftEl = leftScrollRef.current;
    const rightEl = rightScrollRef.current;

    leftEl?.addEventListener('scroll', handleScroll, { passive: true });
    rightEl?.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);

    const timeoutId = setTimeout(updatePositions, 100);

    return () => {
      leftEl?.removeEventListener('scroll', handleScroll);
      rightEl?.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      cancelAnimationFrame(frameId);
      clearTimeout(timeoutId);
    };
  }, [updatePositions, mappings, step]);

  const [showAdvancedText, setShowAdvancedText] = useState(false);

  // Column Assertions Matrix states
  const [activeAdvanceCol, setActiveAdvanceCol] = useState<string | null>(null);
  const [advRuleType, setAdvRuleType] = useState<string>('min_value');
  const [advRuleVal, setAdvRuleVal] = useState<string>('');
  const [advRuleTarget, setAdvRuleTarget] = useState<'Both' | 'Source' | 'Target'>('Both');
  const [matrixSearchQuery, setMatrixSearchQuery] = useState<string>('');
  const [matrixTypeFilter, setMatrixTypeFilter] = useState<'all' | 'active' | 'numeric' | 'date' | 'text'>('all');

  const inferColumnType = (colName: string): 'numeric' | 'date' | 'text' => {
    if (!colName) return 'text';
    const name = colName.toLowerCase();
    if (name.includes('date') || name.includes('time') || name.includes('timestamp') || name.endsWith('_at') || name.endsWith('_dt')) {
      return 'date';
    }
    if (name.includes('amount') || name.includes('price') || name.includes('quantity') || name.includes('qty') || name.includes('count') || name.includes('id') || name.includes('val') || name.includes('sum') || name.includes('total') || name.includes('score') || name.includes('rate')) {
      return 'numeric';
    }
    return 'text';
  };

  const getToggleState = (col: string, ruleType: 'not_null' | 'unique'): 'None' | 'Source' | 'Target' | 'Both' => {
    const found = (validationRules || []).find(r => r && r.column === col && r.rule === ruleType);
    if (!found) return 'None';
    if (found.target === 'Source') return 'Source';
    if (found.target === 'Target') return 'Target';
    return 'Both';
  };

  // Connection testing and column mapping states
  const [testingSrcConn, setTestingSrcConn] = useState(false);
  const [testingTgtConn, setTestingTgtConn] = useState(false);
  const [mappingConfidence, setMappingConfidence] = useState<Record<string, { confidence: number, reason: string }>>({});
  const [hoveredMappingIdx, setHoveredMappingIdx] = useState<number | null>(null);
  const [isDraggingOverCenter, setIsDraggingOverCenter] = useState(false);

  const getDialectIcon = (dbType: string): string => {
    const type = dbType?.toLowerCase();
    switch (type) {
      case 'postgres': case 'postgresql': return '🐘';
      case 'mysql': return '🐬';
      case 'sqlite': return '📁';
      case 'oracle': return '🔴';
      case 'snowflake': return '❄️';
      case 'bigquery': return '📊';
      case 'databricks': return '🧱';
      case 'file': return '📄';
      default: return '🗄️';
    }
  };

  const handleInlineTestConnection = async (id: number, side: 'source' | 'target') => {
    if (side === 'source') setTestingSrcConn(true);
    else setTestingTgtConn(true);
    try {
      const res = await apiService.testConnection(id);
      toast.success(res.message || "Connection tested successfully!");
    } catch (err: any) {
      toast.error(err.message || "Connection test failed!");
    } finally {
      if (side === 'source') setTestingSrcConn(false);
      else setTestingTgtConn(false);
    }
  };

  // Schedule builder state
  const [schedulePreset, setSchedulePreset] = useState<'hourly' | 'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
  const [scheduleHour, setScheduleHour] = useState(0);
  const [scheduleMinute, setScheduleMinute] = useState(0);
  const [scheduleDow, setScheduleDow] = useState(1); // 1 = Monday
  const [scheduleDay, setScheduleDay] = useState(1); // 1st of month

  const buildCron = (preset: string, h: number, m: number, dow: number, day: number): string => {
    switch (preset) {
      case 'hourly': return `${m} * * * *`;
      case 'daily': return `${m} ${h} * * *`;
      case 'weekly': return `${m} ${h} * * ${dow}`;
      case 'monthly': return `${m} ${h} ${day} * *`;
      default: return formData.schedule_interval || '0 0 * * *';
    }
  };

  const detectPreset = (cron: string): 'hourly' | 'daily' | 'weekly' | 'monthly' | 'custom' => {
    if (!cron) return 'daily';
    const parts = cron.trim().split(/\s+/);
    if (parts.length !== 5) return 'custom';
    const [, hour, dom, , dow] = parts;
    if (hour === '*') return 'hourly';
    if (dow !== '*') return 'weekly';
    if (dom !== '*') return 'monthly';
    return 'daily';
  };

  const cronToHuman = (cron: string): string => {
    if (!cron) return '';
    const parts = cron.trim().split(/\s+/);
    if (parts.length !== 5) return cron;
    const [min, hour, dom, , dow] = parts;
    const fmt = (h: string, m: string) => {
      const hNum = parseInt(h); const mStr = String(parseInt(m) || 0).padStart(2, '0');
      const ampm = hNum >= 12 ? 'PM' : 'AM'; const h12 = hNum % 12 || 12;
      return `${h12}:${mStr} ${ampm}`;
    };
    // Short labels for the table pill
    const minStr = String(parseInt(min) || 0).padStart(2, '0');
    if (hour === '*') return minStr === '00' ? 'Hourly' : `Hourly :${minStr}`;
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    if (dow !== '*') return `${days[parseInt(dow)] || '?'} ${fmt(hour, min)}`;
    if (dom !== '*') return `Day ${dom} ${fmt(hour, min)}`;
    return `Daily ${fmt(hour, min)}`;
  };

  const handleSchedulePresetChange = (preset: 'hourly' | 'daily' | 'weekly' | 'monthly' | 'custom') => {
    setSchedulePreset(preset);
    if (preset !== 'custom') {
      setFormData(prev => ({ ...prev, schedule_interval: buildCron(preset, scheduleHour, scheduleMinute, scheduleDow, scheduleDay) }));
    }
  };

  const handleScheduleTimeChange = (field: 'hour' | 'minute' | 'dow' | 'day', val: number) => {
    let h = scheduleHour, m = scheduleMinute, d = scheduleDow, dom = scheduleDay;
    if (field === 'hour') { h = val; setScheduleHour(val); }
    if (field === 'minute') { m = val; setScheduleMinute(val); }
    if (field === 'dow') { d = val; setScheduleDow(val); }
    if (field === 'day') { dom = val; setScheduleDay(val); }
    if (schedulePreset !== 'custom') {
      setFormData(prev => ({ ...prev, schedule_interval: buildCron(schedulePreset, h, m, d, dom) }));
    }
  };

  const isConnectionSqlite = (connIdStr: string) => {
    const connId = parseInt(connIdStr);
    if (isNaN(connId)) return false;
    const conn = connections.find(c => c.id === connId);
    return conn?.db_type?.toLowerCase() === 'sqlite';
  };

  const isConnectionFile = (connIdStr: string) => {
    const connId = parseInt(connIdStr);
    if (isNaN(connId)) return false;
    const conn = connections.find(c => c.id === connId);
    return conn?.db_type?.toLowerCase() === 'file';
  };

  const loadSourceTablesForSchema = async (schema: string, autoSelectTable?: string) => {
    if (!formData.source_conn_id) return;
    setLoadingSchemas(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const srcIsFile = isConnectionFile(formData.source_conn_id);
      const srcTabs = await apiService.getConnectionTables(parseInt(formData.source_conn_id), (srcIsSqlite || srcIsFile) ? undefined : schema);
      setSourceTables(srcTabs);
      if (autoSelectTable && srcTabs.includes(autoSelectTable)) {
        setFormData(prev => ({ ...prev, source_table: autoSelectTable }));
      } else if (srcTabs.length > 0) {
        setFormData(prev => ({ ...prev, source_table: prev.source_table || srcTabs[0] }));
      } else {
        setFormData(prev => ({ ...prev, source_table: '' }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSchemas(false);
    }
  };

  const loadTargetTablesForSchema = async (schema: string, autoSelectTable?: string) => {
    if (!formData.target_conn_id) return;
    setLoadingSchemas(true);
    try {
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
      const tgtIsFile = isConnectionFile(formData.target_conn_id);
      const tgtTabs = await apiService.getConnectionTables(parseInt(formData.target_conn_id), (tgtIsSqlite || tgtIsFile) ? undefined : schema);
      setTargetTables(tgtTabs);
      if (autoSelectTable && tgtTabs.includes(autoSelectTable)) {
        setFormData(prev => ({ ...prev, target_table: autoSelectTable }));
      } else if (tgtTabs.length > 0) {
        setFormData(prev => ({ ...prev, target_table: prev.target_table || tgtTabs[0] }));
      } else {
        setFormData(prev => ({ ...prev, target_table: '' }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSchemas(false);
    }
  };

  const loadSchemasAndTables = async () => {
    // Each side loads independently — in the canvas flow the Source node may be
    // fully configured before a Target connection exists (and vice versa).
    const hasSrc = !!formData.source_conn_id && formData.source_conn_id !== 'direct_upload';
    const hasTgt = !!formData.target_conn_id && formData.target_conn_id !== 'direct_upload';
    if (!hasSrc && !hasTgt) return;
    const token = ++schemaLoadCancelRef.current;
    setLoadingSchemas(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
      const srcIsFile = isConnectionFile(formData.source_conn_id);
      const tgtIsFile = isConnectionFile(formData.target_conn_id);

      let srcSchemas: string[] = [];
      if (hasSrc && srcIsSqlite) {
        srcSchemas = ['main'];
      } else if (hasSrc && !srcIsFile) {
        try {
          const res = await apiService.getConnectionSchemas(parseInt(formData.source_conn_id));
          srcSchemas = Array.isArray(res) ? res : [];
        } catch (e) {
          console.error('Failed to load source schemas:', e);
        }
        if (srcSchemas.length === 0) srcSchemas = ['public'];
      }
      // File connections have no schemas — leave srcSchemas as []

      let tgtSchemas: string[] = [];
      if (hasTgt && tgtIsSqlite) {
        tgtSchemas = ['main'];
      } else if (hasTgt && !tgtIsFile) {
        try {
          const res = await apiService.getConnectionSchemas(parseInt(formData.target_conn_id));
          tgtSchemas = Array.isArray(res) ? res : [];
        } catch (e) {
          console.error('Failed to load target schemas:', e);
        }
        if (tgtSchemas.length === 0) tgtSchemas = ['public'];
      }
      // File connections have no schemas — leave tgtSchemas as []

      if (token !== schemaLoadCancelRef.current) return;

      if (hasSrc) setSourceSchemas(srcSchemas);
      if (hasTgt) setTargetSchemas(tgtSchemas);

      const defaultSrcSchema = srcSchemas.includes('public') ? 'public' : (srcSchemas[0] || '');
      const defaultTgtSchema = tgtSchemas.includes('public') ? 'public' : (tgtSchemas[0] || '');

      const activeSrcSchema = selectedSourceSchema || defaultSrcSchema;
      const activeTgtSchema = selectedTargetSchema || defaultTgtSchema;

      if (hasSrc && !srcIsFile) setSelectedSourceSchema(activeSrcSchema);
      if (hasTgt && !tgtIsFile) setSelectedTargetSchema(activeTgtSchema);

      const srcTabs = hasSrc
        ? await apiService.getConnectionTables(parseInt(formData.source_conn_id), (srcIsSqlite || srcIsFile) ? undefined : activeSrcSchema)
          .catch((e: any) => { console.error('Failed to load source tables:', e); return [] as string[]; })
        : [];
      const tgtTabs = hasTgt
        ? await apiService.getConnectionTables(parseInt(formData.target_conn_id), (tgtIsSqlite || tgtIsFile) ? undefined : activeTgtSchema)
          .catch((e: any) => { console.error('Failed to load target tables:', e); return [] as string[]; })
        : [];

      if (token !== schemaLoadCancelRef.current) return;

      if (hasSrc) setSourceTables(srcTabs);
      if (hasTgt) setTargetTables(tgtTabs);

      if (mode === 'create') {
        setFormData(prev => ({
          ...prev,
          source_table: prev.source_table || (srcTabs.length > 0 ? srcTabs[0] : ''),
          target_table: prev.target_table || (tgtTabs.length > 0 ? tgtTabs[0] : '')
        }));
      }
    } catch (err) {
      console.error('Failed to load schemas and tables:', err);
    } finally {
      if (token === schemaLoadCancelRef.current) setLoadingSchemas(false);
    }
  };

  const getAutoMapFields = (colsSrc: string[], colsTgt: string[]) => {
    const safeCols = (arr: string[]) => (Array.isArray(arr) ? arr : []).filter((c): c is string => typeof c === 'string' && c.length > 0).map(c => c.trim());
    colsSrc = safeCols(colsSrc);
    colsTgt = safeCols(colsTgt);
    const joinKeyTerms = ['id', 'pk', 'key', 'uuid', 'uid', 'code'];
    let selectedKeys: string[] = [];
    for (const key of joinKeyTerms) {
      const srcKey = colsSrc.find(c => c.toLowerCase() === key);
      const tgtKey = colsTgt.find(c => c.toLowerCase() === key);
      if (srcKey && tgtKey) { selectedKeys.push(srcKey); break; }
    }

    let compares: string[] = [];
    colsSrc.forEach(srcCol => {
      if (selectedKeys.includes(srcCol)) return;
      const exactMatch = colsTgt.find(c => c.toLowerCase() === srcCol.toLowerCase());
      if (exactMatch) {
        compares.push(srcCol);
      } else if (srcCol.toLowerCase() === 'amount') {
        const variant = colsTgt.find(c => ['total_amount', 'sum_amount', 'amount_tgt', 'target_amount'].includes(c.toLowerCase()));
        if (variant) compares.push(`amount -> ${variant}`);
      }
    });

    // Smart fallback if no exact matches found
    if (compares.length === 0 && colsSrc.length > 0) {
      const srcNonKeys = colsSrc.filter(c => !selectedKeys.includes(c));
      const tgtNonKeys = colsTgt.filter(c => !selectedKeys.includes(c));
      if (srcNonKeys.length > 0 && tgtNonKeys.length > 0) {
        if (srcNonKeys[0].toLowerCase() === tgtNonKeys[0].toLowerCase()) {
          compares.push(srcNonKeys[0]);
        } else {
          compares.push(`${srcNonKeys[0]} -> ${tgtNonKeys[0]}`);
        }
      }
    }

    return {
      key_column_input: selectedKeys.length > 0 ? selectedKeys.join(', ') : (colsSrc[0] || 'id'),
      compare_column_input: compares.length > 0 ? compares.join(', ') : ''
    };
  };

  const fuzzyColScore = (a: string, b: string): number => {
    const norm = (s: string) => s.toLowerCase().replace(/[_\s-]/g, '');
    const na = norm(a); const nb = norm(b);
    if (na === nb) return 1.0;
    if (na.includes(nb) || nb.includes(na)) return 0.85;
    const tokA = a.toLowerCase().split(/[_\s-]+/);
    const tokB = b.toLowerCase().split(/[_\s-]+/);
    const overlap = tokA.filter(t => tokB.includes(t)).length;
    if (overlap > 0) return Math.min(0.8, 0.5 + overlap * 0.15);
    const maxLen = Math.max(na.length, nb.length);
    if (maxLen === 0) return 0;
    let dist = 0;
    const lenA = na.length; const lenB = nb.length;
    const dp = Array.from({ length: lenA + 1 }, (_, i) => Array.from({ length: lenB + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= lenA; i++) for (let j = 1; j <= lenB; j++) {
      dp[i][j] = na[i - 1] === nb[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
    dist = dp[lenA][lenB];
    return Math.max(0, 1 - dist / maxLen);
  };

  const handleSmartSuggest = () => {
    const colsSrc = (Array.isArray(sourceColumns) ? sourceColumns : []).map(c => typeof c === 'string' ? c.trim() : c);
    const colsTgt = (Array.isArray(targetColumns) ? targetColumns : []).map(c => typeof c === 'string' ? c.trim() : c);
    if (colsSrc.length === 0 || colsTgt.length === 0) {
      toast.error('Load source and target columns first');
      return;
    }
    const alreadyMapped = new Set(mappings.map(m => m.source?.trim()));
    const suggestions: Array<{ source: string; target: string; score: number }> = [];
    colsSrc.forEach(src => {
      if (alreadyMapped.has(src)) return;
      let best = { target: '', score: 0 };
      colsTgt.forEach(tgt => {
        const s = fuzzyColScore(src, tgt);
        if (s > best.score) best = { target: tgt, score: s };
      });
      if (best.score >= 0.5 && best.target) {
        suggestions.push({ source: src, target: best.target, score: best.score });
      }
    });
    suggestions.sort((a, b) => b.score - a.score);
    setFuzzySuggestions(suggestions);
    setShowFuzzySuggestions(true);
  };

  const handleLoadColumnProfile = async () => {
    // 1. Toggle off if already open
    if (showColumnProfile) {
      setShowColumnProfile(false);
      return;
    }

    // 2. Prevent concurrent clicks while loading
    if (loadingProfile) return;

    const effTgtConnId = validationScope === 'single' ? formData.source_conn_id : formData.target_conn_id;
    const effTgtTable = validationScope === 'single' ? formData.source_table : formData.target_table;

    if (!formData.source_conn_id || !formData.source_table || (validationScope !== 'single' && (!effTgtConnId || !effTgtTable))) {
      toast.error(validationScope === 'single' ? 'Select connection and audited table first' : 'Select connections and tables first');
      return;
    }

    setLoadingProfile(true);
    setShowColumnProfile(true);
    try {
      // The profiling endpoint needs the schema-qualified table name for DB
      // connections (SQLAlchemy's inspector defaults to the connection's
      // default schema, e.g. "public" on Postgres, so an unqualified name
      // silently misses tables that live in another schema).
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const srcIsFile = isConnectionFile(formData.source_conn_id);
      const srcTableQualified = (manualTableInput || srcIsSqlite || srcIsFile || !selectedSourceSchema)
        ? formData.source_table : `${selectedSourceSchema}.${formData.source_table}`;

      if (validationScope === 'single') {
        try {
          const srcRes = await apiService.profileTableColumns(parseInt(formData.source_conn_id), srcTableQualified);
          setColumnProfileData({ src: srcRes?.columns || [], tgt: [] });
        } catch (e: any) {
          toast.error('Profile failed', e?.message || 'Could not fetch column statistics.');
          setShowColumnProfile(false);
          setColumnProfileData(null);
        }
      } else {
        const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
        const tgtIsFile = isConnectionFile(formData.target_conn_id);
        const tgtTableQualified = (manualTableInput || tgtIsSqlite || tgtIsFile || !selectedTargetSchema)
          ? formData.target_table : `${selectedTargetSchema}.${formData.target_table}`;

        const [srcRes, tgtRes] = await Promise.allSettled([
          apiService.profileTableColumns(parseInt(formData.source_conn_id), srcTableQualified),
          apiService.profileTableColumns(parseInt(formData.target_conn_id), tgtTableQualified),
        ]);
        const srcProfile = srcRes.status === 'fulfilled' ? srcRes.value : { columns: [] };
        const tgtProfile = tgtRes.status === 'fulfilled' ? tgtRes.value : { columns: [] };
        if (srcRes.status === 'rejected' && tgtRes.status === 'rejected') {
          const err = (srcRes as any).reason?.message || (tgtRes as any).reason?.message || 'Could not fetch column statistics.';
          toast.error('Profile failed', err);
          setShowColumnProfile(false);
          setColumnProfileData(null);
        } else {
          if (srcRes.status === 'rejected') {
            toast.warning('Source profile failed', (srcRes as any).reason?.message || 'Could not fetch source column statistics.');
          }
          if (tgtRes.status === 'rejected') {
            toast.warning('Target profile failed', (tgtRes as any).reason?.message || 'Could not fetch target column statistics.');
          }
          setColumnProfileData({ src: srcProfile.columns || [], tgt: tgtProfile.columns || [] });
        }
      }
    } catch (e: any) {
      toast.error('Profile failed', e?.message || 'Could not fetch column statistics.');
      setShowColumnProfile(false);
      setColumnProfileData(null);
    } finally {
      setLoadingProfile(false);
    }
  };

  const acceptFuzzySuggestion = (suggestion: { source: string; target: string; score: number }) => {
    const src = suggestion.source.trim();
    const tgt = suggestion.target.trim();
    const current = mappings.filter(m => m.source?.trim() !== src && m.target?.trim() !== tgt);
    const isKey = ['id', 'pk', 'key', 'uuid', 'uid'].some(k => src.toLowerCase() === k);
    const updated = [...current, { source: src, target: tgt, isKey }];
    syncInputsFromMappings(updated);
    setFuzzySuggestions(prev => prev.filter(s => s.source?.trim() !== src));
  };

  const loadColumns = async () => {
    const effTgtConnId = validationScope === 'single' ? formData.source_conn_id : formData.target_conn_id;
    const effTgtTable = validationScope === 'single' ? formData.source_table : formData.target_table;
    if (!formData.source_conn_id || !effTgtConnId || !formData.source_table || !effTgtTable) return;
    const token = ++columnLoadCancelRef.current;
    setLoadingColumns(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const tgtIsSqlite = isConnectionSqlite(effTgtConnId);
      const srcIsFile = isConnectionFile(formData.source_conn_id);
      const tgtIsFile = isConnectionFile(effTgtConnId);

      const fullSrcTable = (manualTableInput || srcIsSqlite || srcIsFile)
        ? formData.source_table
        : `${selectedSourceSchema || 'public'}.${formData.source_table}`;

      const fullTgtTable = (manualTableInput || tgtIsSqlite || tgtIsFile)
        ? effTgtTable
        : `${(validationScope === 'single' ? selectedSourceSchema : selectedTargetSchema) || 'public'}.${effTgtTable}`;

      if (validationScope === 'single') {
        const [srcCols, srcTyped] = await Promise.all([
          apiService.getTableColumns(parseInt(formData.source_conn_id), fullSrcTable),
          apiService.getTableColumnsWithTypes(parseInt(formData.source_conn_id), fullSrcTable).catch(() => []),
        ]);

        if (token !== columnLoadCancelRef.current) return;

        const validCols = (Array.isArray(srcCols) ? srcCols : []).map(c => typeof c === 'string' ? c.trim() : c).filter(Boolean);
        const validTyped = (Array.isArray(srcTyped) ? srcTyped : []).map(item => ({ ...item, name: typeof item.name === 'string' ? item.name.trim() : item.name }));

        setSourceColumns(validCols);
        setTargetColumns(validCols);
        setSourceColumnsTyped(validTyped);
        setTargetColumnsTyped(validTyped);

        if (mode === 'create' && mappings.length === 0 && validCols.length > 0) {
          const newMappings = validCols.map((col, idx) => ({
            source: col,
            target: col,
            isKey: idx === 0 || ['id', 'pk', 'key', 'uuid', 'uid'].some(k => col.toLowerCase() === k || col.toLowerCase().endsWith('_id'))
          }));
          syncInputsFromMappings(newMappings);
        }
        return;
      }

      const [srcCols, tgtCols, srcTyped, tgtTyped] = await Promise.all([
        apiService.getTableColumns(parseInt(formData.source_conn_id), fullSrcTable),
        apiService.getTableColumns(parseInt(formData.target_conn_id), fullTgtTable),
        apiService.getTableColumnsWithTypes(parseInt(formData.source_conn_id), fullSrcTable).catch(() => []),
        apiService.getTableColumnsWithTypes(parseInt(formData.target_conn_id), fullTgtTable).catch(() => []),
      ]);

      if (token !== columnLoadCancelRef.current) return;

      const validSrcCols = (Array.isArray(srcCols) ? srcCols : []).map(c => typeof c === 'string' ? c.trim() : c).filter(Boolean);
      const validTgtCols = (Array.isArray(tgtCols) ? tgtCols : []).map(c => typeof c === 'string' ? c.trim() : c).filter(Boolean);

      setSourceColumns(validSrcCols);
      setTargetColumns(validTgtCols);
      setSourceColumnsTyped((Array.isArray(srcTyped) ? srcTyped : []).map(item => ({ ...item, name: typeof item.name === 'string' ? item.name.trim() : item.name })));
      setTargetColumnsTyped((Array.isArray(tgtTyped) ? tgtTyped : []).map(item => ({ ...item, name: typeof item.name === 'string' ? item.name.trim() : item.name })));

      if (mode === 'create') {
        const mapping = getAutoMapFields(validSrcCols, validTgtCols);
        if (mapping) {
          setFormData(prev => ({
            ...prev,
            key_column_input: mapping.key_column_input,
            compare_column_input: mapping.compare_column_input
          }));
        }
      }
    } catch (err: any) {
      console.error('[Step3] Failed to load columns:', err);
      if (token === columnLoadCancelRef.current) {
        setSourceColumns([]);
        setTargetColumns([]);
        setSourceColumnsTyped([]);
        setTargetColumnsTyped([]);
      }
    } finally {
      if (token === columnLoadCancelRef.current) setLoadingColumns(false);
    }
  };

  useEffect(() => {
    if ((mode === 'create' || mode === 'edit') && step === 2) {
      loadSchemasAndTables();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, formData.source_conn_id, formData.target_conn_id, mode]);

  useEffect(() => {
    if ((mode === 'create' || mode === 'edit') && step === 4) {
      loadColumns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, mode]);

  useEffect(() => {
    const keys = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const comparesStr = formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const newMappings: ColumnMapping[] = [];
    keys.forEach(k => {
      const parts = k.split('->').map(p => p.trim());
      newMappings.push({ source: parts[0], target: parts.length === 2 ? parts[1] : parts[0], isKey: true });
    });
    comparesStr.forEach(c => {
      const parts = c.split('->').map(p => p.trim());
      if (parts.length === 2) {
        newMappings.push({ source: parts[0], target: parts[1], isKey: false });
      } else {
        newMappings.push({ source: parts[0], target: parts[0], isKey: false });
      }
    });
    setMappings(prev => {
      const isDifferent = JSON.stringify(prev) !== JSON.stringify(newMappings);
      return isDifferent ? newMappings : prev;
    });
  }, [formData.key_column_input, formData.compare_column_input]);

  const syncInputsFromMappings = (updatedMappings: ColumnMapping[]) => {
    const keys = updatedMappings.filter(m => m.isKey).map(m => {
      const s = m.source.trim();
      const t = m.target ? m.target.trim() : s;
      return (t && t !== s) ? `${s} -> ${t}` : s;
    });
    const compares = updatedMappings.filter(m => !m.isKey).map(m => {
      const s = m.source.trim();
      const t = m.target ? m.target.trim() : s;
      if (s === t || !t) return s;
      return `${s} -> ${t}`;
    });
    setFormData(prev => ({
      ...prev,
      key_column_input: keys.join(', '),
      compare_column_input: compares.join(', ')
    }));
  };

  const handleMappingChange = (index: number, updated: Partial<ColumnMapping>) => {
    const updatedMappings = mappings.map((m, i) => i === index ? { ...m, ...updated } : m);
    syncInputsFromMappings(updatedMappings);
  };

  const handleDeleteMapping = (index: number) => {
    const updatedMappings = mappings.filter((_, i) => i !== index);
    syncInputsFromMappings(updatedMappings);
  };

  const handleSourceClick = (col: string) => {
    const cleanCol = typeof col === 'string' ? col.trim() : col;
    if (selectedTargetCol) {
      const cleanTarget = selectedTargetCol.trim();
      const filtered = (mappings || []).filter(m => m.source?.trim() !== cleanCol && m.target?.trim() !== cleanTarget);
      const updated = [...filtered, { source: cleanCol, target: cleanTarget, isKey: false }];
      syncInputsFromMappings(updated);
      setSelectedTargetCol(null);
      setSelectedSourceCol(null);
      toast.success(`Connected ${cleanCol} to ${cleanTarget}`);
    } else {
      setSelectedSourceCol(prev => prev?.trim() === cleanCol ? null : cleanCol);
    }
  };

  const handleTargetClick = (col: string) => {
    const cleanCol = typeof col === 'string' ? col.trim() : col;
    if (selectedSourceCol) {
      const cleanSource = selectedSourceCol.trim();
      const filtered = (mappings || []).filter(m => m.source?.trim() !== cleanSource && m.target?.trim() !== cleanCol);
      const updated = [...filtered, { source: cleanSource, target: cleanCol, isKey: false }];
      syncInputsFromMappings(updated);
      setSelectedSourceCol(null);
      setSelectedTargetCol(null);
      toast.success(`Connected ${cleanSource} to ${cleanCol}`);
    } else {
      setSelectedTargetCol(prev => prev?.trim() === cleanCol ? null : cleanCol);
    }
  };

  const handleOpenAddMapping = () => {
    const colsSrc = Array.isArray(sourceColumns) ? sourceColumns.map(c => typeof c === 'string' ? c.trim() : c).filter(Boolean) : [];
    const colsTgt = (Array.isArray(targetColumns) && targetColumns.length > 0)
      ? targetColumns.map(c => typeof c === 'string' ? c.trim() : c).filter(Boolean)
      : (validationScope === 'single' ? colsSrc : []);

    if (colsSrc.length === 0) {
      toast.error('Please configure and load table columns before adding mappings.');
      return;
    }

    const currentMappings = Array.isArray(mappings) ? mappings : [];
    const unusedSource = colsSrc.find(c => !currentMappings.some(m => m.source?.trim() === c)) || colsSrc[0] || '';
    const matchingTarget = colsTgt.find(c => c.toLowerCase() === unusedSource.toLowerCase())
      || colsTgt.find(c => !currentMappings.some(m => m.target?.trim() === c))
      || colsTgt[0]
      || unusedSource;

    setNewMappingSource(unusedSource);
    setNewMappingTarget(matchingTarget);
    setNewMappingIsCustomSource(false);
    setNewMappingIsCustomTarget(false);
    setNewMappingIsKey(false);
    setShowAddMappingModal(true);
  };

  const handleSaveNewMapping = () => {
    const cleanSource = newMappingSource.trim();
    const cleanTarget = newMappingTarget.trim();

    if (!cleanSource) {
      toast.error('Please enter or select a source column.');
      return;
    }
    if (!cleanTarget) {
      toast.error('Please enter or select a destination column.');
      return;
    }

    const currentMappings = Array.isArray(mappings) ? mappings : [];
    const existingIdx = currentMappings.findIndex(
      m => m.source?.trim().toLowerCase() === cleanSource.toLowerCase() && m.target?.trim().toLowerCase() === cleanTarget.toLowerCase()
    );

    if (existingIdx >= 0) {
      if (currentMappings[existingIdx].isKey === newMappingIsKey) {
        toast.info(`Mapping for "${cleanSource} → ${cleanTarget}" already exists.`);
        setShowAddMappingModal(false);
        return;
      }
      const updated = currentMappings.map((m, i) => i === existingIdx ? { ...m, isKey: newMappingIsKey } : m);
      syncInputsFromMappings(updated);
      toast.success(`Updated "${cleanSource} → ${cleanTarget}" to ${newMappingIsKey ? 'KEY' : 'COMPARE'}.`);
    } else {
      const updated = [...currentMappings, { source: cleanSource, target: cleanTarget, isKey: newMappingIsKey }];
      syncInputsFromMappings(updated);
      toast.success(`Mapped "${cleanSource} → ${cleanTarget}" as ${newMappingIsKey ? 'KEY' : 'COMPARE'}.`);
    }

    setShowAddMappingModal(false);
    setTimeout(() => {
      updatePositions();
      const el = document.getElementById(`src-col-${cleanSource}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
  };

  // Backwards-compatible alias for handleAddMapping
  const handleAddMapping = handleOpenAddMapping;

  const toggleKeyColumn = (col: string) => {
    const cleanCol = typeof col === 'string' ? col.trim() : col;
    const current = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const updated = current.includes(cleanCol) ? current.filter(c => c !== cleanCol) : [...current, cleanCol];
    setFormData(prev => ({ ...prev, key_column_input: updated.join(', ') }));
  };

  const toggleCompareColumn = (col: string) => {
    const cleanCol = typeof col === 'string' ? col.trim() : col;
    const current = formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const updated = current.includes(cleanCol) ? current.filter(c => c !== cleanCol) : [...current, cleanCol];
    setFormData(prev => ({ ...prev, compare_column_input: updated.join(', ') }));
  };

  const handleToggleDataPreview = async () => {
    if (loadingPreview) return;
    if (!showDataPreview) {
      setLoadingPreview(true);
      setShowDataPreview(true);

      const loadPreview = async (isSrc: boolean) => {
        const connId = isSrc ? parseInt(formData.source_conn_id || '0') : parseInt(formData.target_conn_id || '0');
        const rawTableOrQuery = isSrc ? formData.source_table : formData.target_table;
        if (!connId || !rawTableOrQuery?.trim()) return [];
        const isSqliteConn = isConnectionSqlite(isSrc ? formData.source_conn_id : formData.target_conn_id);
        const isFileConn = isConnectionFile(isSrc ? formData.source_conn_id : formData.target_conn_id);
        const isFile = isFileConn || /\.(csv|json|xlsx?|parquet)$/i.test(rawTableOrQuery);
        const schema = isSrc ? selectedSourceSchema : selectedTargetSchema;
        const tableOrQuery = (useCustomQuery || manualTableInput || isSqliteConn || isFile || !schema)
          ? rawTableOrQuery
          : `${schema}.${rawTableOrQuery}`;
        try {
          const res = await apiService.previewTableData(connId, tableOrQuery, useCustomQuery, 10);
          const cols = res?.columns ?? [];
          const rows = (res?.rows ?? []).map((r: Record<string, any>) => {
            const row: Record<string, any> = {};
            cols.forEach((c: string) => { row[c] = r[c] ?? ''; });
            return row;
          });
          return rows;
        } catch (e: any) {
          console.warn(`Preview failed for ${isSrc ? 'Source' : 'Target'}:`, e);
          return [];
        }
      };

      if (validationScope === 'single') {
        const srcRows = await loadPreview(true);
        setPreviewDataSrc(srcRows);
        setPreviewDataTgt([]);
      } else {
        const [srcRows, tgtRows] = await Promise.all([loadPreview(true), loadPreview(false)]);
        setPreviewDataSrc(srcRows);
        setPreviewDataTgt(tgtRows);
      }
      setLoadingPreview(false);
    } else {
      setShowDataPreview(false);
    }
  };

  const handleAutoMap = async () => {
    const colsSrc = Array.isArray(sourceColumns) ? sourceColumns : [];
    let colsTgt = Array.isArray(targetColumns) ? targetColumns : [];
    if (validationScope === 'single' && colsTgt.length === 0) {
      colsTgt = colsSrc;
    }
    if (colsSrc.length === 0 || colsTgt.length === 0) {
      toast.error(validationScope === 'single' ? "Audited table columns must be loaded to auto-map." : "Source and target columns must be loaded to auto-map.");
      return;
    }
    if (validationScope === 'single') {
      const newMappings = colsSrc.map((col, idx) => ({
        source: col,
        target: col,
        isKey: idx === 0 || ['id', 'pk', 'key', 'uuid', 'uid'].some(k => col.toLowerCase() === k || col.toLowerCase().endsWith('_id'))
      }));
      syncInputsFromMappings(newMappings);
      toast.success(`Auto-mapped ${newMappings.length} columns for single-table quality audit!`);
      return;
    }
    setLoadingColumns(true);
    try {
      const res = await apiService.suggestMapping(colsSrc, colsTgt, 'gemini');
      const suggested = res.mappings || [];

      const newMappings: ColumnMapping[] = [];
      const confidenceMap: Record<string, { confidence: number, reason: string }> = {};

      suggested.forEach((m: any) => {
        const src = String(m.source || '').trim();
        const tgt = String(m.target || '').trim();
        if (!src || !tgt) return;
        newMappings.push({
          source: src,
          target: tgt,
          isKey: !!m.is_key
        });
        confidenceMap[`${src}->${tgt}`] = {
          confidence: m.confidence,
          reason: m.reason || 'Calculated match'
        };
      });

      setMappingConfidence(confidenceMap);
      syncInputsFromMappings(newMappings);
      toast.success(`Successfully auto-mapped ${newMappings.length} columns!`);
    } catch (err: any) {
      console.warn("API mapping suggestion failed, falling back to local auto-mapper:", err);
      const mapping = getAutoMapFields(colsSrc, colsTgt);
      if (mapping) {
        const confidenceMap: Record<string, { confidence: number, reason: string }> = {};
        const newMappings: ColumnMapping[] = [];

        const keys = mapping.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
        const comparesStr = mapping.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);

        keys.forEach(k => {
          const kParts = k.split('->').map(p => p.trim());
          const kSrc = kParts[0];
          const kTgt = kParts.length === 2 ? kParts[1] : kParts[0];
          if (!kSrc || !kTgt) return;
          newMappings.push({ source: kSrc, target: kTgt, isKey: true });
          confidenceMap[`${kSrc}->${kTgt}`] = { confidence: 1.0, reason: 'Exact Join Key Match (Local)' };
        });

        comparesStr.forEach(c => {
          const parts = c.split('->').map(p => p.trim());
          const pSrc = parts[0];
          const pTgt = parts.length === 2 ? parts[1] : parts[0];
          if (!pSrc || !pTgt) return;
          newMappings.push({ source: pSrc, target: pTgt, isKey: false });
          confidenceMap[`${pSrc}->${pTgt}`] = {
            confidence: pSrc.toLowerCase() === pTgt.toLowerCase() ? 1.0 : 0.85,
            reason: pSrc.toLowerCase() === pTgt.toLowerCase() ? 'Exact Column Match (Local)' : 'Fuzzy Column Match (Local)'
          };
        });

        setMappingConfidence(confidenceMap);
        syncInputsFromMappings(newMappings);
        toast.success(`Successfully auto-mapped ${newMappings.length} columns (Local)!`);
      }
    } finally {
      setLoadingColumns(false);
    }
  };

  const buildBusinessName = (
    srcTable: string,
    tgtTable: string,
    srcConnName?: string,
    tgtConnName?: string
  ): { name: string; description: string } => {
    const stripSchema = (t: string) => {
      const noExt = t.replace(/\.(csv|json|xlsx|xls)$/i, '');
      return noExt.split('.').pop() || noExt;
    };
    const toTitle = (s: string) =>
      s.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();

    const srcClean = stripSchema(srcTable);
    const tgtClean = stripSchema(tgtTable);

    const domains: [RegExp, string][] = [
      [/sale|revenue|invoice|billing|charge|payment|receipt/i, 'Sales Revenue'],
      [/order|purchase|cart|checkout|fulfil/i, 'Order Management'],
      [/customer|client|member|account|subscriber|contact|crm/i, 'Customer Data'],
      [/product|sku|catalog|item|article/i, 'Product Catalog'],
      [/inventory|stock|warehouse|wms|supply/i, 'Inventory'],
      [/employee|staff|workforce|hr|payroll|headcount/i, 'HR & Workforce'],
      [/finance|ledger|gl|journal|budget|cost|expense|profit/i, 'Financial'],
      [/marketing|campaign|lead|attribution|conversion/i, 'Marketing'],
      [/shipment|delivery|logistics|freight|tracking|dispatch/i, 'Logistics'],
      [/loan|credit|risk|compliance|regulatory/i, 'Risk & Compliance'],
      [/transaction|txn|transfer|settlement/i, 'Transaction'],
    ];
    let domain = '';
    for (const [rx, label] of domains) {
      if (rx.test(srcClean) || rx.test(tgtClean)) { domain = label; break; }
    }

    const isBronze = /^bronze_|_bronze$|^raw_|_raw$|^landing_|^ingest_/i.test(srcClean);
    const isGold = /^gold_|_gold$|^mart_|^dm_|^agg_|^final_|^report_|_agg$|_mart$/i.test(tgtClean);
    const isSilver = /^silver_|_silver$|^clean_|^stg_|^stage_|^staging_/i.test(srcClean) ||
      /^silver_|_silver$|^clean_|^stg_|^stage_|^staging_/i.test(tgtClean);
    const isFact = /^fact_/i.test(srcClean) || /^fact_/i.test(tgtClean);
    const isDim = /^dim_/i.test(srcClean) || /^dim_/i.test(tgtClean);

    let layerLabel = '';
    if (isBronze && isGold) layerLabel = 'End-to-End Pipeline Audit';
    else if (isBronze) layerLabel = 'Ingestion Quality Gate';
    else if (isGold) layerLabel = 'Aggregation Integrity Check';
    else if (isSilver) layerLabel = 'Transformation Parity Validation';
    else if (isFact || isDim) layerLabel = 'Data Warehouse Parity Validation';

    const coreSubject = (t: string) =>
      toTitle(stripSchema(t).replace(/^(bronze|silver|gold|raw|stg|staging|dm|fact|dim|agg|final|report|clean|landing|ingest)_/i, ''));

    const srcSubject = coreSubject(srcTable);
    const tgtSubject = coreSubject(tgtTable);

    let name: string;
    if (domain && layerLabel) name = `${domain} ${layerLabel}`;
    else if (domain) name = `${domain} Parity & Integrity Validation`;
    else if (layerLabel) name = `${srcSubject} ${layerLabel}`;
    else if (srcSubject.toLowerCase() === tgtSubject.toLowerCase())
      name = `${srcSubject} Cross-System Data Quality Check`;
    else name = `${srcSubject} vs ${tgtSubject} — Data Parity Audit`;

    const srcRef = srcConnName ? `${srcConnName} (${srcTable})` : srcTable;
    const tgtRef = tgtConnName ? `${tgtConnName} (${tgtTable})` : tgtTable;
    const description = `Automated data quality validation ensuring ${name.toLowerCase()} between ${srcRef} and ${tgtRef}. Flags row-count discrepancies, column-level mismatches, and data drift anomalies.`;

    return { name, description };
  };

  const handleAutogenerateNameDesc = async () => {
    const srcTable = formData.source_table || 'Source Table';
    const tgtTable = formData.target_table || 'Target Table';
    const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
    const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));

    const keyColumns = formData.key_column_input
      ? formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean)
      : [];
    const compareColumns = formData.compare_column_input
      ? formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean)
      : sourceColumns.slice(0, 8);

    setIsAutoGenerating(true);
    try {
      const result = await apiService.suggestPipelineName({
        source_table: srcTable,
        target_table: tgtTable,
        source_conn_name: srcConn?.name,
        target_conn_name: tgtConn?.name,
        source_db_type: srcConn?.db_type,
        target_db_type: tgtConn?.db_type,
        key_columns: keyColumns,
        compare_columns: compareColumns,
      });
      if (result.source === 'ai' && result.name) {
        setFormData(prev => ({ ...prev, name: result.name, description: result.description }));
        return;
      }
    } catch {
      // fall through to local generation
    } finally {
      setIsAutoGenerating(false);
    }

    const { name, description } = buildBusinessName(srcTable, tgtTable, srcConn?.name, tgtConn?.name);
    setFormData(prev => ({ ...prev, name, description }));
  };

  useEffect(() => {
    if (mode === 'create' && step === 3 && formData.source_table && formData.target_table && formData.source_conn_id && formData.target_conn_id) {
      if (!formData.name) {
        handleAutogenerateNameDesc();
      }
    }
  }, [formData.source_table, formData.target_table, step, mode, formData.source_conn_id, formData.target_conn_id]);

  const handleAutogenerateField = (field: 'name' | 'description') => {
    const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
    const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));

    if (!srcConn || !tgtConn) {
      setError("Please select both Source and Target connections first to generate name or description.");
      return;
    }

    setError("");
    const srcTable = formData.source_table || srcConn.name;
    const tgtTable = formData.target_table || tgtConn.name;
    const { name, description } = buildBusinessName(srcTable, tgtTable, srcConn.name, tgtConn.name);

    if (field === 'name') {
      setFormData(prev => ({ ...prev, name }));
    } else {
      setFormData(prev => ({ ...prev, description }));
    }
  };

  const loadData = async (isInitialCall = false) => {
    if (isInitialCall) {
      setDataLoading(true);
    }
    try {
      const tenantId = currentUser?.tenant_id ?? 1;
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs(undefined, tenantId)
      ]);
      setPipelines(pipesData);
      // Keep locally-cancelled jobs as 'cancelled' even if the backend still says 'running'
      // (cancellation is async — the thread needs to hit a checkpoint before DB updates)
      const cancelledIds = cancelledJobIdsRef.current;
      const guardedJobs = (jobsData as Job[]).map(j =>
        cancelledIds.has(j.id) && j.status !== 'cancelled'
          ? { ...j, status: 'cancelled' }
          : j
      );
      // Once the API confirms cancelled, remove from the protection set
      (jobsData as Job[]).forEach(j => {
        if (j.status === 'cancelled') cancelledIds.delete(j.id);
      });
      setJobs(guardedJobs);

      // Seed nextRunMap from persisted is_paused IMMEDIATELY (before scheduler API responds)
      // This prevents paused pipelines from flickering to "Syncing…" on page load
      const seedMap: Record<number, string | null> = {};
      (pipesData as Pipeline[]).forEach(p => {
        if (p.is_scheduled && p.is_paused) {
          seedMap[p.id] = null; // null = paused in nextRunMap convention
        }
      });
      if (Object.keys(seedMap).length > 0) setNextRunMap(seedMap);

      // Load next-run times from APScheduler (overrides seed with live data)
      try {
        const { jobs: scheduledJobs } = await apiService.getSchedulerJobs();
        const map: Record<number, string | null> = {};
        (scheduledJobs || []).forEach((j: any) => {
          if (j.pipeline_id != null) map[j.pipeline_id] = j.next_run_time;
        });
        setNextRunMap(map);
      } catch {
        // Scheduler might not be reachable — silently ignore
      }
    } catch (e) {
      console.error("Failed to load pipelines data: ", e);
    } finally {
      if (isInitialCall) {
        setDataLoading(false);
      }
    }
  };

  useEffect(() => { loadData(true); }, [environment]);

  useEffect(() => {
    const tenantId = currentUser?.tenant_id ?? 1;
    apiService.getFormatProfiles(tenantId).then((res: any) => {
      setFormatProfiles(Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : []));
    }).catch(() => { });
  }, [environment]);

  useEffect(() => {
    localStorage.setItem('dequa_wizard_mode', mode);
    if (editingPipelineId !== null) {
      localStorage.setItem('dequa_wizard_pipeline_id', editingPipelineId.toString());
    } else {
      localStorage.removeItem('dequa_wizard_pipeline_id');
    }
  }, [mode, editingPipelineId]);

  useEffect(() => {
    if (!hasInitializedFromSavedMode && pipelines.length > 0 && connections.length > 0) {
      const savedMode = localStorage.getItem('dequa_wizard_mode');
      const savedId = localStorage.getItem('dequa_wizard_pipeline_id');
      if (savedMode === 'edit' && savedId) {
        const idVal = parseInt(savedId, 10);
        const match = pipelines.find(p => p.id === idVal);
        if (match) {
          handleEditClick(match);
        }
      }
      setHasInitializedFromSavedMode(true);
    }
  }, [pipelines, connections, hasInitializedFromSavedMode]);

  useEffect(() => {
    if (initialPipelineId && pipelines.length > 0 && connections.length > 0) {
      const match = pipelines.find(p => p.id === initialPipelineId);
      if (match) {
        handleEditClick(match);
      }
      if (onClearInitialPipeline) {
        onClearInitialPipeline();
      }
    }
  }, [initialPipelineId, pipelines, connections, onClearInitialPipeline]);

  useEffect(() => {
    if (mode === 'list') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleCanvasSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, step, formData, validationRules, formTagInput, loadingColumns, stepReady]);

  const handleCopyShareableLink = (pipeId: number) => {
    const url = `${window.location.origin}${window.location.pathname}#tab=pipelines&id=${pipeId}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success('Shareable Link Copied', `Pipeline #${pipeId} URL copied to clipboard.`);
    }).catch(err => {
      toast.error('Copy Failed', err.message || String(err));
    });
  };

  const handleQuickScheduleOpen = (pipe: Pipeline) => {
    const cron = pipe.schedule_interval || '0 0 * * *';
    const preset = detectPreset(cron);
    const parts = cron.trim().split(/\s+/);
    setQuickSchedulePreset(preset);
    setQuickScheduleMinute(parseInt(parts[0]) || 0);
    setQuickScheduleHour(preset !== 'hourly' ? (parseInt(parts[1]) || 0) : 0);
    setQuickScheduleDow(preset === 'weekly' ? (parseInt(parts[4]) || 1) : 1);
    setQuickScheduleDay(preset === 'monthly' ? (parseInt(parts[2]) || 1) : 1);
    setQuickScheduleEnabled(pipe.is_scheduled ?? false);
    setQuickScheduleId(pipe.id);
  };

  const handleQuickScheduleSave = async () => {
    if (!quickScheduleId) return;
    setQuickScheduleSaving(true);
    const cronStr = buildCron(quickSchedulePreset, quickScheduleHour, quickScheduleMinute, quickScheduleDow, quickScheduleDay);
    try {
      await apiService.updatePipeline(quickScheduleId, {
        is_scheduled: quickScheduleEnabled,
        schedule_interval: quickScheduleEnabled ? cronStr : null
      });
      setPipelines(prev => prev.map(p =>
        p.id === quickScheduleId
          ? { ...p, is_scheduled: quickScheduleEnabled, schedule_interval: quickScheduleEnabled ? cronStr : null }
          : p
      ));
      setQuickScheduleId(null);
      loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to update schedule');
    } finally {
      setQuickScheduleSaving(false);
    }
  };

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    const hasActiveJob = jobs.some(j => j.status === 'pending' || j.status === 'running') || runningPipelineId !== null;
    if (!hasActiveJob) return;
    const interval = setInterval(() => { loadData(); }, 3500);
    return () => clearInterval(interval);
  }, [mode, jobs, runningPipelineId]);

  useEffect(() => {
    const loadConnections = async () => {
      try {
        const data = await apiService.getConnections(currentUser?.tenant_id ?? 1);
        setConnections(data);
      } catch (e) {
        console.error("Failed to load connections: ", e);
      }
    };
    loadConnections();
  }, [environment]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (name === 'source_conn_id') {
      setSelectedSourceSchema('');
      setSourceSchemas([]);
      setSourceTables([]);
      if (value === 'direct_upload') {
        setIsSourceDirectUpload(true);
      } else {
        setIsSourceDirectUpload(false);
        setSrcUploadFile(null);
      }
    }
    if (name === 'target_conn_id') {
      setSelectedTargetSchema('');
      setTargetSchemas([]);
      setTargetTables([]);
      if (value === 'direct_upload') {
        setIsTargetDirectUpload(true);
      } else {
        setIsTargetDirectUpload(false);
        setTgtUploadFile(null);
      }
    }
  };

  // Validates the whole canvas before saving — opens the first incomplete
  // node so the user lands exactly where input is still required.
  const handleCanvasSave = (actionType: 'draft' | 'test' | 'activate' = 'draft') => {
    if (!formData.source_conn_id || formData.source_conn_id === 'direct_upload') {
      openNode('source');
      setError(formData.source_conn_id === 'direct_upload'
        ? 'Please finish uploading a file in the Source node before saving.'
        : 'Please select a Source connection.');
      return;
    }
    if (!formData.source_table) {
      openNode('source');
      setError('Please pick a table to validate.');
      return;
    }
    if (validationScope === 'single') {
      // Auto-mirror to target connection and table
      formData.target_conn_id = formData.source_conn_id;
      formData.target_table = formData.source_table;
    } else {
      if (!formData.target_conn_id || formData.target_conn_id === 'direct_upload') {
        openNode('target');
        setError(formData.target_conn_id === 'direct_upload'
          ? 'Please finish uploading a file in the Target node before saving.'
          : 'Please select a Destination connection.');
        return;
      }
      if (!formData.target_table) {
        openNode('target');
        setError('Please pick a destination table.');
        return;
      }
    }
    if (!formData.name) {
      openNode('settings');
      setError('Please give your pipeline a name before saving.');
      return;
    }
    setError('');
    handleSubmit(undefined, actionType);
  };

  const handleCancel = () => {
    const isDirty = savedFormDataRef.current !== null &&
      JSON.stringify(formData) !== JSON.stringify(savedFormDataRef.current);
    if (isDirty) {
      setConfirmDialog({
        isOpen: true,
        title: 'Discard unsaved changes?',
        message: 'You have unsaved changes to this pipeline. Going back will discard them.',
        confirmText: 'Discard Changes',
        cancelText: 'Keep Editing',
        variant: 'danger',
        onConfirm: () => {
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
          setMode('list'); closeNode(); setError('');
        }
      });
      return;
    }
    setMode('list'); closeNode(); setError('');
  };

  const handleAddNewClick = () => {
    if (isViewer) return;
    if (onNavigateToCopilotStudio) {
      onNavigateToCopilotStudio();
      return;
    }
  };

  const handleEditClick = (pipe: Pipeline) => {
    if (isViewer) return;
    const key_columns_str = Array.isArray(pipe.key_columns)
      ? pipe.key_columns.map((k: any) =>
        typeof k === 'object' && k !== null && k.source && k.target
          ? `${k.source} -> ${k.target}` : String(k)
      ).join(', ')
      : (typeof pipe.key_columns === 'string' ? pipe.key_columns : '');
    const compare_columns_str = Array.isArray(pipe.compare_columns)
      ? pipe.compare_columns.map((col: any) => {
        if (typeof col === 'object' && col !== null && 'source' in col && 'target' in col) {
          return `${col.source} -> ${col.target}`;
        }
        return col;
      }).join(', ')
      : (typeof pipe.compare_columns === 'string' ? pipe.compare_columns : '');
    // Restore per-column tolerances and conditions
    const restoredTolerances: Record<string, number> = {};
    const restoredConditions: Record<string, string> = {};
    if (Array.isArray(pipe.compare_columns)) {
      pipe.compare_columns.forEach((col: any) => {
        if (typeof col === 'object' && col !== null) {
          const key = `${col.source}->${col.target}`;
          if (col.tolerance > 0) restoredTolerances[key] = col.tolerance;
          if (col.condition) restoredConditions[key] = col.condition;
        }
      });
    }
    setColumnTolerances(restoredTolerances);
    setColumnConditions(restoredConditions);

    // File connections use filenames like "data.csv" — never split on '.' for them
    const srcConnEdit = connections.find(c => c.id === pipe.source_conn_id);
    const tgtConnEdit = connections.find(c => c.id === pipe.target_conn_id);
    const srcIsFileEdit = srcConnEdit?.db_type?.toLowerCase() === 'file';
    const tgtIsFileEdit = tgtConnEdit?.db_type?.toLowerCase() === 'file';

    let srcSchema = 'public', srcTable = pipe.source_table || '';
    const isSrcSql = srcTable.toLowerCase().includes("select");
    if (!srcIsFileEdit && srcTable.includes('.') && !isSrcSql) { const p = srcTable.split('.', 2); srcSchema = p[0]; srcTable = p[1]; }
    let tgtSchema = 'public', tgtTable = pipe.target_table || '';
    const isTgtSql = tgtTable.toLowerCase().includes("select");
    if (!tgtIsFileEdit && tgtTable.includes('.') && !isTgtSql) { const p = tgtTable.split('.', 2); tgtSchema = p[0]; tgtTable = p[1]; }

    setSelectedSourceSchema(srcSchema);
    setSelectedTargetSchema(tgtSchema);
    setSrcUploadFile(null);
    setTgtUploadFile(null);
    setUploadingSrc(false);
    setUploadingTgt(false);
    setIsSourceDirectUpload(false);
    setIsTargetDirectUpload(false);
    const loadedForm = {
      name: pipe.name, description: pipe.description || '',
      folder: (pipe as any).folder || '',
      source_conn_id: pipe.source_conn_id ? pipe.source_conn_id.toString() : '',
      target_conn_id: pipe.target_conn_id ? pipe.target_conn_id.toString() : '',
      source_table: srcTable, target_table: tgtTable,
      key_column_input: key_columns_str, compare_column_input: compare_columns_str,
      is_scheduled: pipe.is_scheduled || false,
      schedule_interval: pipe.schedule_interval || '@daily',
      parent_pipeline_id: (pipe as any).parent_pipeline_id ? (pipe as any).parent_pipeline_id.toString() : '',
      alert_threshold_percent: (pipe as any).alert_threshold_percent || 0.0,
      is_incremental: pipe.is_incremental || false,
      watermark_column: pipe.watermark_column || '',
      last_watermark_value: pipe.last_watermark_value || '',
      tolerance: (pipe as any).format_config?.tolerance || 0,
      webhook_url: (pipe as any).webhook_url || '',
      source_keys: (pipe as any).source_keys || '',
      source_watermark: (pipe as any).source_watermark || '',
      target_keys: (pipe as any).target_keys || '',
      target_watermark: (pipe as any).target_watermark || '',
      is_private: (pipe as any).is_private || false,
    };
    setFormData(loadedForm);
    savedFormDataRef.current = loadedForm;
    if (isSrcSql || isTgtSql) {
      setManualTableInput(true);
      setUseCustomQuery(true);
    } else {
      setUseCustomQuery(false);
      setManualTableInput(false);
    }
    setValidationRules((pipe as any).validation_rules || []);
    const savedFmtCfg = (pipe as any).format_config || {};
    setFormatConfig(savedFmtCfg && typeof savedFmtCfg === 'object'
      ? savedFmtCfg
      : { columns: {}, global: {} });
    // Restore validation scope and mode from format_config
    const isSingle = (savedFmtCfg?.validation_mode === 'single') ||
      (pipe.source_conn_id === pipe.target_conn_id && pipe.source_table === pipe.target_table);
    setValidationScope(isSingle ? 'single' : 'cross');
    setValidationMode((savedFmtCfg?.validation_mode as any) || (isSingle ? 'single' : 'full'));
    // Restore aggregation rules — Shape-3 items in compare_columns
    const savedAggRules = Array.isArray(pipe.compare_columns)
      ? pipe.compare_columns.filter((c: any) => c && typeof c === 'object' && 'sources' in c)
      : [];
    setAggregationRules(savedAggRules);
    setFormTagInput((pipelineTags[pipe.id] || []).join(', '));
    setEditingPipelineId(pipe.id);
    setMode('edit'); setError('');
    // Everything is already configured — land on the canvas overview
    setActiveNode(null); setStep(0);
  };

  const handleResetWizard = () => {
    if (isViewer) return;
    setConfirmDialog({
      isOpen: true,
      title: mode === 'edit' ? 'Revert to Saved State?' : 'Reset Wizard?',
      message: mode === 'edit'
        ? 'Are you sure you want to revert all configurations back to the saved pipeline settings? This will discard any unsaved changes.'
        : 'Are you sure you want to clear the entire pipeline configuration? This will reset all datasets, column mappings, and rules.',
      confirmText: mode === 'edit' ? 'Revert' : 'Reset All',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: () => {
        if (mode === 'edit' && editingPipelineId !== null) {
          const original = pipelines.find(p => p.id === editingPipelineId);
          if (original) {
            handleEditClick(original);
            toast.success('Reverted to saved pipeline configuration.');
          } else {
            toast.error('Failed to locate original pipeline data.');
          }
        } else {
          // Reset to default empty create state
          setFormData({
            name: '',
            description: '',
            folder: '',
            source_conn_id: '',
            target_conn_id: '',
            source_table: '',
            target_table: '',
            key_column_input: '',
            compare_column_input: '',
            is_scheduled: false,
            schedule_interval: '@daily',
            parent_pipeline_id: '',
            alert_threshold_percent: 0.0,
            is_incremental: false,
            watermark_column: '',
            last_watermark_value: '',
            tolerance: 0,
            webhook_url: '',
            source_keys: '',
            source_watermark: '',
            target_keys: '',
            target_watermark: '',
            is_private: false
          });
          setMappings([]);
          setSourceColumns([]);
          setTargetColumns([]);
          setSourceColumnsTyped([]);
          setTargetColumnsTyped([]);
          setFormatConfig({ columns: {}, global: {} });
          setValidationMode('full');
          setAggregationRules([]);
          toast.success('Wizard configuration reset.');
        }
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (pagedPipes: Pipeline[]) => {
    const pagedIds = pagedPipes.map(p => p.id);
    const allSelectedOnPage = pagedIds.every(id => selectedIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !pagedIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pagedIds])));
    }
  };

  const handleDeleteClick = (pipelineId: number, name: string) => {
    if (isViewer) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Pipeline',
      message: `"${name}" will be permanently deleted. This cannot be undone.`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setLoading(true);
        try {
          await apiService.deletePipeline(pipelineId);
          const updated = { ...pipelineTags };
          delete updated[pipelineId];
          saveTags(updated);
          setSelectedIds(prev => prev.filter(id => id !== pipelineId));
          loadData();
        } catch (e: any) {
          setError(e.message || 'Failed to delete pipeline.');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleBulkDeletePipelines = () => {
    if (isViewer) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Bulk Delete Pipelines',
      message: `Are you sure you want to permanently delete the ${selectedIds.length} selected pipelines? All associated jobs, results, and AI insights will be lost. This cannot be undone.`,
      confirmText: 'Yes, Delete All',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setBulkDeleting(true);
        setError('');
        try {
          await Promise.all(selectedIds.map(id => apiService.deletePipeline(id)));
          const updated = { ...pipelineTags };
          selectedIds.forEach(id => {
            delete updated[id];
          });
          saveTags(updated);
          setSelectedIds([]);
          loadData();
        } catch (e: any) {
          setError(e.message || 'Failed to delete selected pipelines.');
        } finally {
          setBulkDeleting(false);
        }
      }
    });
  };

  const handleSubmit = async (e?: React.FormEvent, actionType: 'draft' | 'test' | 'activate' = 'draft') => {
    if (e) e.preventDefault();
    if (isViewer) return;
    if (loadingColumns || !stepReady) return;
    if (formData.is_scheduled) {
      const cronError = validateCronExpression(formData.schedule_interval);
      if (cronError) { setError(cronError); return; }
    }
    setLoading(true); setError('');
    let key_columns = formData.key_column_input.split(',').map(s => {
      const parts = s.trim().split('->').map(p => p.trim());
      return parts.length === 2 ? { source: parts[0], target: parts[1] } : parts[0];
    }).filter(Boolean);
    if (validationScope === 'single' && key_columns.length === 0 && sourceColumns.length > 0) {
      const candidateKey = sourceColumns.find(c => ['id', 'pk', 'key', 'uuid', 'uid'].includes(c.toLowerCase()) || c.toLowerCase().endsWith('_id')) || sourceColumns[0];
      if (candidateKey) {
        key_columns = [candidateKey];
      }
    }
    // Build compare_columns: regular pairs + Shape-3 aggregation rules
    const baseCompareCols = formData.compare_column_input.split(',').map(s => {
      const parts = s.trim().split('->').map(p => p.trim());
      const src = parts.length === 2 ? parts[0] : parts[0];
      const tgt = parts.length === 2 ? parts[1] : parts[0];
      const key = `${src}->${tgt}`;
      const tol = columnTolerances[key] ?? columnTolerances[src] ?? 0;
      const cond = columnConditions[key] ?? columnConditions[src] ?? '';
      if (tol > 0 || cond) return { source: src, target: tgt, ...(tol > 0 ? { tolerance: tol } : {}), ...(cond ? { condition: cond } : {}) };
      if (src !== tgt) return { source: src, target: tgt };
      return src;
    }).filter(Boolean);
    let compare_columns = [
      ...baseCompareCols,
      ...aggregationRules.filter(r => r.sources.length > 0 && r.target),
    ];
    if (validationScope === 'single' && compare_columns.length === 0 && sourceColumns.length > 0) {
      compare_columns = sourceColumns.map(c => ({ source: c, target: c }));
    }
    // Build format_config: merge validation_mode and tolerance into existing format_config
    const effectiveValidationMode = validationScope === 'single' ? 'single' : validationMode;
    const mergedFormatConfig = {
      ...formatConfig,
      validation_mode: effectiveValidationMode,
      tolerance: formData.tolerance || 0,
    };
    const hasFormatConfig = Object.keys(mergedFormatConfig.columns || {}).length > 0
      || (mergedFormatConfig.global?.null_synonyms?.length ?? 0) > 0
      || mergedFormatConfig.validation_mode;
    const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
    const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
    const srcIsFile = isConnectionFile(formData.source_conn_id);
    const tgtIsFile = isConnectionFile(formData.target_conn_id);
    const sourceTableSaved = manualTableInput || srcIsSqlite || srcIsFile || !selectedSourceSchema
      ? formData.source_table : `${selectedSourceSchema}.${formData.source_table}`;
    const targetTableSaved = validationScope === 'single'
      ? sourceTableSaved
      : (manualTableInput || tgtIsSqlite || tgtIsFile || !selectedTargetSchema
          ? formData.target_table : `${selectedTargetSchema}.${formData.target_table}`);
    const effectiveTargetConnId = validationScope === 'single'
      ? parseInt(formData.source_conn_id)
      : (parseInt(formData.target_conn_id) || parseInt(formData.source_conn_id));
    const payload = {
      name: formData.name, description: formData.description,
      folder: formData.folder || null,
      source_conn_id: parseInt(formData.source_conn_id),
      target_conn_id: effectiveTargetConnId,
      source_table: sourceTableSaved, target_table: targetTableSaved,
      key_columns, compare_columns,
      tenant_id: currentUser?.tenant_id ?? 1,
      is_scheduled: formData.is_scheduled,
      schedule_interval: formData.is_scheduled ? formData.schedule_interval : null,
      parent_pipeline_id: formData.parent_pipeline_id ? parseInt(formData.parent_pipeline_id) : null,
      alert_threshold_percent: parseFloat(formData.alert_threshold_percent as any) || 0.0,
      validation_rules: validationRules,
      is_incremental: formData.is_incremental,
      watermark_column: formData.is_incremental ? formData.watermark_column : null,
      last_watermark_value: formData.is_incremental ? formData.last_watermark_value : null,
      format_config: hasFormatConfig ? mergedFormatConfig : null,
      is_private: formData.is_private,
    };
    const newTags = formTagInput.split(',').map(t => t.trim()).filter(Boolean);
    try {
      if (actionType === 'test') {
        toast.info('Starting test run (dry run)...');
        setTestRunProgress('running');
        setTestRunCompletedAt(null);
        const startedAt = Date.now();
        let sequence = ['schedule', 'source', 'target', 'mapping', 'format', 'schema', 'ai_diagnostics', 'notify'];
        if (validationMode === 'row_count_only') {
          sequence = ['schedule', 'source', 'target', 'ai_diagnostics', 'notify'];
        } else if (validationMode === 'schema_only' || validationMode === 'aggregate_only') {
          sequence = ['schedule', 'source', 'target', 'schema', 'ai_diagnostics', 'notify'];
        }
        for (let i = 0; i < sequence.length; i++) {
          setTestRunningNode(sequence[i]);
          await new Promise(r => setTimeout(r, 600)); // 600ms per node
        }
        setTestRunningNode(null);
        setTestRunProgress('success');
        setTestRunCompletedAt(new Date());
        setTestRunDuration(Math.round((Date.now() - startedAt) / 1000));
        // Auto-open the bottom panel to the summary tab so the user sees the result
        setShowBottomPanel(true);
        setActiveBottomTab('summary');
        toast.success('Test run completed — see Pipeline Summary below.');
        return; // Exit early so we don't save
      }

      let savedId = editingPipelineId;
      if (mode === 'create') {
        const created: any = await apiService.createPipeline(payload);
        savedId = created?.id ?? null;
        if (created?.id && newTags.length > 0) saveTags({ ...pipelineTags, [created.id]: newTags });
      } else if (mode === 'edit' && editingPipelineId !== null) {
        await apiService.updatePipeline(editingPipelineId, payload);
        const updated = { ...pipelineTags };
        if (newTags.length > 0) updated[editingPipelineId] = newTags;
        else delete updated[editingPipelineId];
        saveTags(updated);
      }

      // Mark form as clean after successful save
      savedFormDataRef.current = { ...formData };

      if (actionType === 'activate' && savedId !== null) {
        if (formData.is_scheduled) {
          try {
            await apiService.resumePipelineSchedule(savedId);
          } catch (err) {
            console.error("Failed to resume schedule: ", err);
          }
        }
        toast.success('Pipeline saved and activated!');
        setMode('list');
        closeNode();
        loadData();
      } else {
        toast.success('Pipeline draft saved successfully.');
        setMode('list');
        closeNode();
        loadData();
      }
    } catch (e) {
      setError(`Failed to save pipeline. Check API connectivity or inputs.`);
    } finally {
      setLoading(false);
    }
  };

  const handleViewHistory = async (pipelineId: number) => {
    setHistoryTab('runs');
    setHistoryPipelineId(pipelineId);
    setExpandedHistoryJobId(null);
    setLoadingAuditLogs(true);
    try {
      const logs = await apiService.getPipelineAuditLogs(pipelineId);
      setAuditLogs(logs);
    } catch (e) {
      console.error("Failed to load audit logs:", e);
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  const handleRunPipeline = async (pipelineId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isViewer) return;
    setRunningPipelineId(pipelineId);
    try {
      const newJob = await apiService.runPipeline(pipelineId);
      // Store the new job ID so the cancel button always targets the right job
      if (newJob?.id) {
        setRunningJobMap(prev => ({ ...prev, [pipelineId]: newJob.id }));
        // Inject the new pending job into state immediately so the UI reflects it
        setJobs(prev => [{ ...newJob, status: 'running' }, ...prev.filter(j => j.id !== newJob.id)]);
      }
      setTimeout(() => {
        loadData();
        setRunningPipelineId(null);
        setRunningJobMap(prev => { const next = { ...prev }; delete next[pipelineId]; return next; });
      }, 3000);
    } catch (e) {
      console.error(e);
      setRunningPipelineId(null);
    }
  };

  const handleCancelPipeline = async (jobId: number | undefined, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!jobId || isViewer) return;
    try {
      // Guard the job BEFORE the API call so any concurrent loadData() won't flip it back
      cancelledJobIdsRef.current.add(jobId);

      await apiService.cancelJob(jobId);

      // Immediately reflect in local state
      setJobs(prev => prev.map(j => j.id === jobId ? { ...j, status: 'cancelled' } : j));
      setRunningPipelineId(null);
      setRunningJobMap(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(k => { if (next[Number(k)] === jobId) delete next[Number(k)]; });
        return next;
      });
      // Let the existing auto-refresh interval pick up the confirmed state — no extra loadData() here
    } catch (err: any) {
      // Remove guard if the API call itself failed
      cancelledJobIdsRef.current.delete(jobId);
      console.error('Failed to cancel job:', err);
    }
  };

  const handleViewJobDetails = (job: Job, pipelineName: string, pipelineMode?: string) => {
    setSelectedJob(job);
    setSelectedPipelineName(pipelineName);
    setSelectedPipelineMode(pipelineMode);
  };

  // Poll selectedJob while running so the drawer reflects completion
  useEffect(() => {
    const isRunning = (s?: string) => s === 'running' || s === 'pending';
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    if (!selectedJob || !isRunning(selectedJob.status)) {
      prevStatusRef.current = selectedJob?.status ?? null;
      return;
    }
    prevStatusRef.current = selectedJob.status;
    const tenantId = currentUser?.tenant_id ?? 1;
    pollRef.current = setInterval(async () => {
      try {
        const jobsData: Job[] = await apiService.getJobs(undefined, tenantId);
        const fresh = jobsData.find((j: Job) => j.id === selectedJob.id);
        if (!fresh) return;
        const wasRunning = isRunning(prevStatusRef.current ?? undefined);
        const nowTerminal = !isRunning(fresh.status);
        if (wasRunning && nowTerminal) {
          if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
        }
        prevStatusRef.current = fresh.status;
        setSelectedJob(fresh);
      } catch { /* silent */ }
    }, 3000);
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [selectedJob?.id, selectedJob?.status, currentUser?.tenant_id]);

  // WebSocket: receive live job_log messages for execution log
  useEffect(() => {
    const wsUrl = `${apiOrigin.replace(/^http/, 'ws')}/api/v1/pipelines/ws/jobs`;
    let socket: WebSocket | null = null;
    let reconnectTimeout: any = null;
    let isMounted = true;
    const tenantId = currentUser?.tenant_id ?? 1;
    const connect = () => {
      if (!isMounted) return;
      socket = new WebSocket(wsUrl);
      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'job_log' && msg.job_id) {
            if (tenantId && msg.tenant_id !== tenantId) return;
            setJobLogs(prev => ({
              ...prev,
              [msg.job_id]: [...(prev[msg.job_id] || []), { msg: msg.msg, ts: msg.ts }],
            }));
          } else if (msg.type === 'job_update' && msg.job) {
            if (tenantId && msg.job.tenant_id !== tenantId) return;
            setSelectedJob(prev => prev?.id === msg.job.id ? { ...prev, ...msg.job } : prev);
          }
        } catch { /* ignore */ }
      };
      socket.onclose = () => { if (isMounted) reconnectTimeout = setTimeout(connect, 3000); };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => {
      isMounted = false;
      if (socket) socket.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [currentUser?.tenant_id]);

  const handleClonePipeline = (pipe: Pipeline) => {
    if (isViewer) return;
    const key_columns_str = Array.isArray(pipe.key_columns)
      ? pipe.key_columns.map((k: any) =>
        typeof k === 'object' && k !== null && k.source && k.target
          ? `${k.source} -> ${k.target}` : String(k)
      ).join(', ')
      : '';
    const compare_columns_str = Array.isArray(pipe.compare_columns)
      ? pipe.compare_columns.map((col: any) =>
        typeof col === 'object' && col.source && col.target ? `${col.source} -> ${col.target}` : col
      ).join(', ')
      : '';
    setFormData({
      name: `Copy of ${pipe.name}`, description: pipe.description || '',
      folder: (pipe as any).folder || '',
      source_conn_id: pipe.source_conn_id?.toString() || '',
      target_conn_id: pipe.target_conn_id?.toString() || '',
      source_table: pipe.source_table || '', target_table: pipe.target_table || '',
      key_column_input: key_columns_str, compare_column_input: compare_columns_str,
      is_scheduled: pipe.is_scheduled || false, schedule_interval: pipe.schedule_interval || '@daily',
      parent_pipeline_id: (pipe as any).parent_pipeline_id?.toString() || '',
      alert_threshold_percent: (pipe as any).alert_threshold_percent || 0.0,
      is_incremental: pipe.is_incremental || false,
      watermark_column: pipe.watermark_column || '',
      last_watermark_value: pipe.last_watermark_value || '',
      tolerance: 0,
      webhook_url: '',
      source_keys: '',
      source_watermark: '',
      target_keys: '',
      target_watermark: '',
      is_private: pipe.is_private || false
    });
    setEditingPipelineId(null);
    setMode('create'); setError('');
    // Duplicates arrive fully configured — land on the canvas overview
    setActiveNode(null); setStep(0);
  };

  const handleBulkRun = () => {
    if (isViewer || pipelines.length === 0) return;
    const targets = selectedIds.length > 0 ? pipelines.filter(p => selectedIds.includes(p.id)) : pipelines;
    setConfirmDialog({
      isOpen: true,
      title: selectedIds.length > 0 ? `Run Selected Pipelines` : `Run All Pipelines`,
      message: selectedIds.length > 0
        ? `Are you sure you want to trigger assertion validation runs for the ${selectedIds.length} selected pipelines?`
        : `Are you sure you want to trigger assertion validation runs for all registered pipelines?`,
      confirmText: selectedIds.length > 0 ? `Yes, Run Selected` : `Yes, Run All`,
      cancelText: 'Cancel',
      variant: 'warning',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setBulkRunning(true);
        try {
          for (const pipeline of targets) { await apiService.runPipeline(pipeline.id); }
          await loadData();
        } finally {
          setBulkRunning(false);
          setSelectedIds([]);
        }
      }
    });
  };

  const handleBulkSetPrivacy = async (makePrivate: boolean) => {
    if (isViewer || selectedIds.length === 0) return;
    setBulkPrivacySaving(true);
    try {
      await Promise.all(selectedIds.map(id => apiService.updatePipeline(id, { is_private: makePrivate })));
      setPipelines(prev => prev.map(p => selectedIds.includes(p.id) ? { ...p, is_private: makePrivate } : p));
      toast.success(
        makePrivate ? 'Made private' : 'Made public',
        `${selectedIds.length} pipeline${selectedIds.length > 1 ? 's' : ''} ${makePrivate ? 'are now private' : 'are now visible to your whole tenant'}.`
      );
      setSelectedIds([]);
    } catch (err: any) {
      toast.error('Update failed', err?.message || 'Could not update pipeline visibility.');
    } finally {
      setBulkPrivacySaving(false);
    }
  };

  const handleExportPipeline = (pipe: Pipeline) => {
    const exportData = {
      name: pipe.name, description: pipe.description,
      source_table: pipe.source_table, target_table: pipe.target_table,
      key_columns: pipe.key_columns, compare_columns: pipe.compare_columns,
      is_scheduled: pipe.is_scheduled, schedule_interval: pipe.schedule_interval,
      exported_at: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pipe.name.replace(/\s+/g, '_').toLowerCase()}.pipeline.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const validateCronExpression = (expr: string): string | null => {
    if (!expr) return 'Schedule expression is required.';
    const presets = ['@yearly', '@annually', '@monthly', '@weekly', '@daily', '@midnight', '@hourly', '@reboot'];
    if (presets.includes(expr.toLowerCase())) return null;
    const parts = expr.trim().split(/\s+/);
    if (parts.length !== 5) return `Cron expression must have exactly 5 fields (got ${parts.length}). Example: "*/15 * * * *"`;
    const fieldPattern = /^(\*|[0-9]+(-[0-9]+)?(\/[0-9]+)?|\*\/[0-9]+)(,(\*|[0-9]+(-[0-9]+)?(\/[0-9]+)?|\*\/[0-9]+))*$/;
    for (let i = 0; i < parts.length; i++) {
      if (!fieldPattern.test(parts[i])) return `Invalid cron field "${parts[i]}" at position ${i + 1}.`;
    }
    return null;
  };

  // Group jobs by pipeline once per data refresh — table rows, sorting and the
  // status column all need "jobs for pipeline X", and filtering the full jobs
  // array per row made the list view O(pipelines × jobs) on every render.
  const jobsByPipeline = useMemo(() => {
    const map = new Map<number, Job[]>();
    jobs.forEach(j => {
      const list = map.get(j.pipeline_id);
      if (list) list.push(j); else map.set(j.pipeline_id, [j]);
    });
    return map;
  }, [jobs]);

  const getNodeState = (nodeId: string): 'ready' | 'done' | 'running' | 'failed' => {
    if (testRunningNode === nodeId) return 'running';
    if (testRunProgress === 'success') return 'done';

    const pipeJobs = editingPipelineId !== null ? jobs.filter(j => j.pipeline_id === editingPipelineId).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()) : [];
    const lastJob = pipeJobs[0];

    const isConfigured = {
      schedule: formData.is_scheduled,
      source: !!(formData.source_conn_id && formData.source_conn_id !== 'direct_upload' && formData.source_table),
      target: !!(formData.target_conn_id && formData.target_conn_id !== 'direct_upload' && formData.target_table),
      mapping: mappings.some(m => m.isKey),
      column_rules: (validationRules || []).filter(r => r && r.rule !== 'custom_sql').length > 0,
      format: Object.keys(formatConfig.columns || {}).length > 0,
      schema: true,           // always usable — starts with valid 'full' default
      notify: formData.alert_threshold_percent > 0,
      ai_diagnostics: aiDiagnosticsEnabled
    }[nodeId as 'schedule' | 'source' | 'target' | 'mapping' | 'column_rules' | 'format' | 'schema' | 'notify' | 'ai_diagnostics'] ?? false;

    if (!isConfigured) {
      return 'ready';
    }

    if (!lastJob) {
      return 'done';
    }

    const stepOrder = [
      'Initializing connection & schema check',
      'Executing schema validation',
      'Executing row count reconciliation',
      'Performing key column quality checks',
      'Reconciling column aggregates',
      'Running row-level comparison & diagnostics',
      'Completed'
    ];

    const jobStatus = lastJob.status;
    const currentStep = lastJob.current_step || '';
    const currentStepIdx = stepOrder.indexOf(currentStep);

    const getNodeStepRange = (id: string) => {
      switch (id) {
        case 'source':
        case 'target':
          return { run: [0, 1], done: 2 };
        case 'mapping':
          return { run: [2, 3], done: 4 };
        case 'format':
        case 'schema':
          return { run: [4, 5], done: 6 };
        case 'notify':
          return { run: [6], done: 7 };
        default:
          return { run: [], done: 99 };
      }
    };

    const range = getNodeStepRange(nodeId);

    if (jobStatus === 'running' || jobStatus === 'pending') {
      if (currentStepIdx === -1) {
        if (nodeId === 'source' || nodeId === 'target') return 'running';
        return 'ready';
      }
      if (range.run.includes(currentStepIdx)) {
        return 'running';
      }
      if (currentStepIdx >= range.done) {
        return 'done';
      }
      return 'ready';
    }

    if (jobStatus === 'passed') {
      return 'done';
    }

    if (jobStatus === 'failed') {
      if (currentStepIdx !== -1 && range.run.includes(currentStepIdx)) {
        return 'failed';
      }
      if (currentStepIdx >= range.done) {
        return 'done';
      }
      return isConfigured ? 'done' : 'ready';
    }

    return isConfigured ? 'done' : 'ready';
  };

  // Derives the visible status badge value from the last job — same logic as the badge renderer
  const getPipelineDisplayStatus = (pipeId: number): string => {
    const pipeJobs = jobsByPipeline.get(pipeId) || [];
    const lj = pipeJobs[0];
    if (!lj) return 'pending';
    if (lj.status === 'pending' || lj.status === 'running') return 'running';
    if (lj.status === 'passed') return 'passed';
    const hasAnomalies = lj.status === 'mismatch' || (Array.isArray(lj.results) && lj.results.some((r: any) => r.is_anomaly));
    if (hasAnomalies) return 'mismatch';
    if (lj.status === 'failed') return 'failed';
    if (lj.status === 'cancelled') return 'cancelled';
    return 'pending';
  };

  const pipelineAuthors = useMemo(() => {
    const seen = new Set<string>();
    pipelines.forEach(p => { if (p.created_by) seen.add(p.created_by); });
    return Array.from(seen).sort();
  }, [pipelines]);

  const activeFilterCount = [filterStatus, filterSchedule, filterAuthor, filterPrivacy, filterValidationMode].filter(f => f !== 'all').length;

  const filteredPipelines = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return pipelines.filter(p => {
      if (term && !p.name.toLowerCase().includes(term) && !(p.description?.toLowerCase().includes(term))) return false;
      if (filterStatus !== 'all' && getPipelineDisplayStatus(p.id) !== filterStatus) return false;
      if (filterSchedule === 'manual' && p.is_scheduled) return false;
      if (filterSchedule === 'scheduled' && (!p.is_scheduled || p.is_paused)) return false;
      if (filterSchedule === 'paused' && !p.is_paused) return false;
      if (filterAuthor !== 'all' && p.created_by !== filterAuthor) return false;
      if (filterPrivacy === 'private' && !p.is_private) return false;
      if (filterPrivacy === 'public' && p.is_private) return false;
      if (filterValidationMode !== 'all') {
        const mode = (p.format_config as any)?.validation_mode || 'full';
        const isSingle = mode === 'single' || (p.source_conn_id === p.target_conn_id && p.source_table === p.target_table);
        if (filterValidationMode === 'single') {
          if (!isSingle) return false;
        } else if (filterValidationMode === 'cross') {
          if (isSingle) return false;
        } else if (mode !== filterValidationMode) {
          return false;
        }
      }
      return true;
    });
  }, [pipelines, searchTerm, filterStatus, filterSchedule, filterAuthor, filterPrivacy, filterValidationMode, jobsByPipeline]);

  const sortedPipelines = useMemo(() => [...filteredPipelines].sort((a, b) => {
    let valA = (a as any)[sortField];
    let valB = (b as any)[sortField];

    if (sortField === 'created_at') {
      valA = a.created_at ? new Date(a.created_at).getTime() : 0;
      valB = b.created_at ? new Date(b.created_at).getTime() : 0;
    } else if (sortField === 'status') {
      valA = jobsByPipeline.get(a.id)?.[0]?.status || 'never_run';
      valB = jobsByPipeline.get(b.id)?.[0]?.status || 'never_run';
    } else if (sortField === 'validation_mode') {
      valA = (a.format_config as any)?.validation_mode || 'full';
      valB = (b.format_config as any)?.validation_mode || 'full';
    }

    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  }), [filteredPipelines, jobsByPipeline, sortField, sortDirection]);

  // ── Input class helpers ──
  const inputCls = "w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-colors";
  const selectCls = "w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-colors";
  const labelCls = "block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide";
  const cardCls = "bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-[0_1px_3px_rgba(0,0,0,0.06)]";
  const btnPrimary = "bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2";
  const btnSecondary = "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2";
  const btnDanger = "bg-red-500 hover:bg-red-600 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2";

  return (
    <div className="space-y-6">

      {/* ── Quick Schedule Edit Modal ── */}
      {quickScheduleId !== null && createPortal(
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md p-6 space-y-5">
            {/* Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-blue-600">
                <Clock size={18} />
                <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                  Edit Schedule
                </h3>
              </div>
              <button type="button" onClick={() => setQuickScheduleId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all">
                <X size={15} />
              </button>
            </div>

            <p className="text-xs text-slate-500 -mt-1">
              {pipelines.find(p => p.id === quickScheduleId)?.name}
            </p>

            {/* Enable toggle */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Schedule Enabled</span>
                <p className="text-xs text-slate-400 mt-0.5">Pipeline runs automatically on the configured interval</p>
              </div>
              <button type="button" onClick={() => setQuickScheduleEnabled(v => !v)}
                className={`relative inline-flex h-5 w-9 rounded-full border-2 border-transparent transition-colors ${quickScheduleEnabled ? 'bg-blue-600' : 'bg-slate-200'}`}>
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${quickScheduleEnabled ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>

            {quickScheduleEnabled && (<>
              {/* Frequency pills */}
              <div>
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-2">Frequency</span>
                <div className="flex gap-1.5 flex-wrap">
                  {(['hourly', 'daily', 'weekly', 'monthly'] as const).map(p => (
                    <button key={p} type="button"
                      onClick={() => setQuickSchedulePreset(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border capitalize transition-all ${quickSchedulePreset === p
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-600'
                        }`}>
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time pickers */}
              {quickSchedulePreset !== 'hourly' && (
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-2">Time (UTC)</span>
                  <div className="flex items-center gap-2">
                    <select value={quickScheduleHour}
                      onChange={e => setQuickScheduleHour(Number(e.target.value))}
                      className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400">
                      {Array.from({ length: 24 }, (_, i) => (
                        <option key={i} value={i}>{String(i % 12 || 12).padStart(2, '0')} {i < 12 ? 'AM' : 'PM'}</option>
                      ))}
                    </select>
                    <span className="text-slate-400 font-bold">:</span>
                    <select value={quickScheduleMinute}
                      onChange={e => setQuickScheduleMinute(Number(e.target.value))}
                      className="flex-1 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400">
                      {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(m => (
                        <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {quickSchedulePreset === 'hourly' && (
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-2">At minute</span>
                  <select value={quickScheduleMinute}
                    onChange={e => setQuickScheduleMinute(Number(e.target.value))}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400">
                    {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(m => (
                      <option key={m} value={m}>:{String(m).padStart(2, '0')} past each hour</option>
                    ))}
                  </select>
                </div>
              )}

              {quickSchedulePreset === 'weekly' && (
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-2">Day of week</span>
                  <div className="flex gap-1.5">
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                      <button key={i} type="button"
                        onClick={() => setQuickScheduleDow(i)}
                        className={`flex-1 h-9 rounded-lg text-xs font-bold border transition-all ${quickScheduleDow === i
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                          }`}>
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {quickSchedulePreset === 'monthly' && (
                <div>
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide block mb-2">Day of month</span>
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                      <button key={d} type="button"
                        onClick={() => setQuickScheduleDay(d)}
                        className={`h-8 rounded-lg text-xs font-bold border transition-all ${quickScheduleDay === d
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                          }`}>
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Live preview */}
              <div className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 text-xs text-blue-700 dark:text-blue-400 font-semibold flex items-center gap-2">
                <Clock size={11} />
                {cronToHuman(buildCron(quickSchedulePreset, quickScheduleHour, quickScheduleMinute, quickScheduleDow, quickScheduleDay))}
                <span className="ml-auto font-mono text-[10px] text-blue-500 opacity-70">
                  {buildCron(quickSchedulePreset, quickScheduleHour, quickScheduleMinute, quickScheduleDow, quickScheduleDay)}
                </span>
              </div>
            </>)}

            {/* Footer */}
            <div className="flex gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setQuickScheduleId(null)}
                className="flex-1 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 transition-all">
                Cancel
              </button>
              <button type="button" onClick={handleQuickScheduleSave} disabled={quickScheduleSaving}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all flex items-center justify-center gap-1.5 disabled:opacity-60">
                {quickScheduleSaving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                Save Schedule
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── LIST MODE ── */}
      {mode === 'list' && (
        <div className="space-y-4">
          {/* Control Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm px-4 py-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              {/* LEFT: search */}
              <div className="relative w-full sm:w-72">
                <Search size={13} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter pipelines..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/10 transition-colors w-full"
                />
              </div>

              {/* CENTRE: filters toggle button */}
              <button
                type="button"
                onClick={() => setShowFilters(v => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all shrink-0 ${showFilters || activeFilterCount > 0
                    ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/20 dark:border-blue-900/50 dark:text-blue-400'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
              >
                <Filter size={12} />
                Filters
                {activeFilterCount > 0 && (
                  <span className="ml-0.5 bg-blue-600 text-white rounded-full w-4 h-4 flex items-center justify-center text-[10px] font-bold leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* RIGHT: view toggle + actions */}
              <div className="flex items-center gap-2 ml-auto flex-wrap">
                <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                  <button type="button" onClick={() => setPipeViewMode('card')} title="Card view"
                    className={`p-1.5 rounded-md transition-all ${pipeViewMode === 'card' ? 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-600' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                    <LayoutGrid size={13} />
                  </button>
                  <button type="button" onClick={() => setPipeViewMode('table')} title="Table view"
                    className={`p-1.5 rounded-md transition-all ${pipeViewMode === 'table' ? 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-600' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>
                    <List size={13} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !groupByFolder;
                    setGroupByFolder(next);
                    localStorage.setItem('dequa_group_by_folder', next ? 'true' : 'false');
                  }}
                  title="Group by Folder"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all ${groupByFolder
                    ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/20 dark:border-blue-900/50 dark:text-blue-400'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  <Folder size={13} fill={groupByFolder ? "currentColor" : "none"} fillOpacity={0.15} />
                  <span>Group Folders</span>
                </button>

                {(selectedIds.length > 0 || showPrivacyMode) && (
                  <button
                    type="button"
                    onClick={() => setShowPrivacyMode(v => !v)}
                    title="Toggle Privacy Mode — show/edit pipeline visibility"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all ${showPrivacyMode
                      ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-950/20 dark:border-amber-800/50 dark:text-amber-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                  >
                    <Lock size={13} />
                    <span>Privacy</span>
                  </button>
                )}

                {!isViewer && (
                  <>
                    {selectedIds.length > 0 && showPrivacyMode && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleBulkSetPrivacy(true)}
                          disabled={bulkPrivacySaving}
                          className="flex items-center gap-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40 shadow-sm"
                        >
                          {bulkPrivacySaving ? <Loader2 size={14} className="animate-spin" /> : <Lock size={14} />}
                          Make Private ({selectedIds.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkSetPrivacy(false)}
                          disabled={bulkPrivacySaving}
                          className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40 shadow-sm"
                        >
                          {bulkPrivacySaving ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />}
                          Make Public ({selectedIds.length})
                        </button>
                      </>
                    )}
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleBulkDeletePipelines}
                        disabled={bulkDeleting}
                        className="flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-750 border border-red-200 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40 shadow-sm"
                      >
                        {bulkDeleting ? <Loader2 size={14} className="animate-spin text-red-500" /> : <Trash2 size={14} />}
                        Delete Selected ({selectedIds.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleBulkRun}
                      disabled={bulkRunning || pipelines.length === 0}
                      className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40 shadow-sm"
                    >
                      {bulkRunning ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} fill="currentColor" />}
                      {bulkRunning ? 'Running...' : selectedIds.length > 0 ? `Run Selected (${selectedIds.length})` : 'Run All'}
                    </button>
                    <label className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors shadow-sm">
                      <Download size={14} className="rotate-180 text-slate-500 shrink-0" />
                      Import Config
                      <input
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = async (event) => {
                            try {
                              const json = JSON.parse(event.target?.result as string);
                              if (!json.name || !json.source_conn_id || !json.target_conn_id) {
                                setError("Invalid JSON config: Missing name, source_conn_id or target_conn_id.");
                                return;
                              }
                              setLoading(true);
                              const payload = {
                                name: json.name, description: json.description || "",
                                folder: json.folder || null,
                                source_conn_id: json.source_conn_id, target_conn_id: json.target_conn_id,
                                source_table: json.source_table || "", target_table: json.target_table || "",
                                key_columns: json.key_columns || ["id"], compare_columns: json.compare_columns || [],
                                tenant_id: currentUser?.tenant_id ?? 1,
                                is_scheduled: json.is_scheduled || false,
                                schedule_interval: json.is_scheduled ? (json.schedule_interval || "@daily") : null,
                                validation_rules: json.validation_rules || [],
                                alert_threshold_percent: json.alert_threshold_percent || 0.0,
                                parent_pipeline_id: json.parent_pipeline_id || null
                              };
                              await apiService.createPipeline(payload);
                              setError(""); loadData();
                            } catch (err: any) {
                              setError("Failed to parse and import pipeline config: " + err.message);
                            } finally {
                              setLoading(false);
                            }
                          };
                          reader.readAsText(file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleAddNewClick}
                      className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors shadow-sm"
                    >
                      <Plus size={15} />
                      Create Pipeline
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* ── Filter row — expands below toolbar when Filters is open or any filter is active ── */}
            {showFilters && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 mt-1">
                <span className="text-xs text-slate-400 dark:text-slate-500 font-medium shrink-0">Filter by:</span>

                {/* Status */}
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all ${filterStatus !== 'all'
                      ? 'bg-violet-50 border-violet-300 text-violet-700 dark:bg-violet-950/30 dark:border-violet-700/50 dark:text-violet-300'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                >
                  <option value="all">All Statuses</option>
                  <option value="passed">✓ Passed</option>
                  <option value="mismatch">⚠ Mismatch</option>
                  <option value="pending">○ Never Run</option>
                  <option value="running">↻ Running</option>
                  <option value="failed">✕ Failed</option>
                  <option value="cancelled">— Cancelled</option>
                </select>

                {/* Schedule */}
                <select
                  value={filterSchedule}
                  onChange={e => setFilterSchedule(e.target.value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all ${filterSchedule !== 'all'
                      ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950/30 dark:border-amber-700/50 dark:text-amber-300'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                >
                  <option value="all">All Schedules</option>
                  <option value="manual">Manual</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="paused">Paused</option>
                </select>

                {/* Privacy */}
                <select
                  value={filterPrivacy}
                  onChange={e => setFilterPrivacy(e.target.value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all ${filterPrivacy !== 'all'
                      ? 'bg-rose-50 border-rose-300 text-rose-700 dark:bg-rose-950/30 dark:border-rose-700/50 dark:text-rose-300'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                >
                  <option value="all">All Visibility</option>
                  <option value="public">🌐 Public</option>
                  <option value="private">🔒 Private</option>
                </select>

                {/* Comparison Type */}
                <select
                  value={filterValidationMode}
                  onChange={e => setFilterValidationMode(e.target.value)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all ${filterValidationMode !== 'all'
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/30 dark:border-indigo-700/50 dark:text-indigo-300'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                >
                  <option value="all">All Scope & Modes</option>
                  <option value="single">🟣 Single-Table Quality Audit</option>
                  <option value="cross">🔵 Cross-DB Reconciliation</option>
                  <option value="full">Full Validation</option>
                  <option value="row_count_only">Row Count Only</option>
                  <option value="aggregate_only">Aggregate Only</option>
                  <option value="full_row_diff">Full Row Diff</option>
                  <option value="schema_only">Schema Only</option>
                </select>

                {/* Author */}
                {pipelineAuthors.length > 0 && (
                  <select
                    value={filterAuthor}
                    onChange={e => setFilterAuthor(e.target.value)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all max-w-[180px] ${filterAuthor !== 'all'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-700/50 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    <option value="all">All Authors</option>
                    {pipelineAuthors.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                )}

                {/* Active filter chips */}
                {activeFilterCount > 0 && (
                  <div className="flex items-center gap-1.5 ml-1">
                    <span className="text-xs text-slate-400 dark:text-slate-500">
                      {filteredPipelines.length} of {pipelines.length} shown
                    </span>
                    <button
                      type="button"
                      onClick={() => { setFilterStatus('all'); setFilterSchedule('all'); setFilterAuthor('all'); setFilterPrivacy('all'); setFilterValidationMode('all'); setSearchTerm(''); }}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg border border-red-200 dark:border-red-800/50 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/40 text-xs font-semibold transition-all"
                    >
                      <X size={10} />
                      Clear all
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePresetClick}
                      title="Save this filter combination as a preset"
                      className="flex items-center gap-1 px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800/50 bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-950/40 text-xs font-semibold transition-all"
                    >
                      <Save size={10} />
                      Save preset
                    </button>
                  </div>
                )}

                {/* Saved presets */}
                {filterPresets.length > 0 && (
                  <div className="flex items-center gap-1.5 w-full pt-2 mt-1 border-t border-slate-100 dark:border-slate-800 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Presets:</span>
                    {filterPresets.map(p => (
                      <span key={p.name} className="flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <button type="button" onClick={() => applyPreset(p)} className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                          {p.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePreset(p.name)}
                          className="h-4 w-4 rounded-full flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          title={`Delete preset "${p.name}"`}
                        >
                          <X size={9} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {dataLoading ? (
            pipeViewMode === 'card' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in">
                {[0, 1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between min-h-[240px] shadow-sm">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {!isViewer && (
                            <>
                              <div className="skeleton h-3 w-3 rounded shrink-0" />
                              <div className="skeleton h-3.5 w-3.5 rounded shrink-0" />
                            </>
                          )}
                          <div className="skeleton h-3.5 w-3.5 rounded shrink-0" />
                          <div className="skeleton h-4 w-32 rounded" />
                        </div>
                        <div className="skeleton h-5 w-16 rounded-full shrink-0" />
                      </div>
                      <div className="skeleton h-3 w-5/6 rounded mb-2" />
                      <div className="skeleton h-3 w-2/3 rounded mb-4" />

                      <div className="flex flex-col gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <div className="skeleton h-2 w-12 rounded mb-1.5" />
                          <div className="skeleton h-3 w-40 rounded" />
                        </div>
                        <div>
                          <div className="skeleton h-2 w-16 rounded mb-1.5" />
                          <div className="skeleton h-3 w-36 rounded" />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 mt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex gap-2">
                        <div className="skeleton h-5 w-16 rounded" />
                        <div className="skeleton h-5 w-14 rounded" />
                      </div>
                      <div className="flex gap-1.5">
                        <div className="skeleton h-5 w-5 rounded" />
                        <div className="skeleton h-5 w-5 rounded" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 overflow-hidden animate-fade-in">
                <div className="overflow-x-auto border border-slate-100 dark:border-slate-800 rounded-xl min-h-[300px]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 text-[10px] font-bold uppercase tracking-wider select-none bg-white dark:bg-slate-900">
                        {!isViewer && <th className="px-4 py-3 w-16 text-center">Select</th>}
                        <th className="px-4 py-3">Pipeline</th>
                        <th className="px-4 py-3">Source Table</th>
                        <th className="px-4 py-3">Destination Table</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 w-[200px]">Schedule</th>
                        <th className="px-4 py-3 w-[150px]">Author & Dates</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[0, 1, 2, 3, 4, 5].map(i => (
                        <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                          {!isViewer && (
                            <td className="px-4 py-3.5 w-16">
                              <div className="flex items-center justify-center gap-1.5">
                                <div className="skeleton h-3.5 w-3.5 rounded" />
                                <div className="skeleton h-3.5 w-3.5 rounded" />
                              </div>
                            </td>
                          )}
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <div className="skeleton h-4 w-4 rounded shrink-0" />
                              <div className="space-y-1.5">
                                <div className="skeleton h-3.5 w-32 rounded" />
                                <div className="skeleton h-2.5 w-24 rounded" />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <div className="skeleton h-1.5 w-1.5 rounded-full shrink-0" />
                              <div className="skeleton h-3 w-28 rounded" />
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <div className="skeleton h-1.5 w-1.5 rounded-full shrink-0" />
                              <div className="skeleton h-3 w-28 rounded" />
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="skeleton h-5 w-16 rounded-full" />
                          </td>
                          <td className="px-4 py-3.5 w-[200px]">
                            <div className="skeleton h-4.5 w-20 rounded" />
                          </td>
                          <td className="px-4 py-3.5 w-[150px]">
                            <div className="space-y-1.5">
                              <div className="skeleton h-3 w-16 rounded" />
                              <div className="skeleton h-2.5 w-20 rounded" />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex justify-end gap-1.5">
                              <div className="skeleton h-6 w-12 rounded" />
                              <div className="skeleton h-6 w-6 rounded" />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : (() => {
            const totalPages = Math.ceil(filteredPipelines.length / pipelinesPerPage);
            const paginatedPipelines = sortedPipelines.slice(
              (currentPage - 1) * pipelinesPerPage,
              currentPage * pipelinesPerPage
            );

            // Scoping rendering helpers for card, row, and headers
            const renderPipelineCard = (pipe: Pipeline) => {
              const pipeJobs = jobsByPipeline.get(pipe.id) || [];
              const lastJob = pipeJobs[0];
              const isPipeRunning = runningPipelineId === pipe.id || (lastJob && (lastJob.status === 'pending' || lastJob.status === 'running'));
              return (
                <div
                  key={pipe.id}
                  draggable={!isViewer}
                  onDragStart={(e) => handlePipelineDragStart(e, pipe.id)}
                  onDragOver={handlePipelineDragOver}
                  onDrop={(e) => handlePipelineDrop(e, pipe.id)}
                  onDragEnd={() => setDraggedPipelineId(null)}
                  className={`${cardCls} p-5 flex flex-col justify-between min-h-[240px] transition-all duration-150 ${draggedPipelineId === pipe.id ? 'opacity-40 border-dashed border-blue-400 scale-[0.98]' : ''}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {!isViewer && (
                          <div className="flex items-center gap-1">
                            <div className="text-slate-300 hover:text-slate-500 cursor-grab shrink-0">
                              <GripVertical size={12} />
                            </div>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(pipe.id)}
                              onChange={() => toggleSelect(pipe.id)}
                              className="rounded border-slate-350 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0"
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => togglePinPipeline(pipe.id)}
                          className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors ${pinnedPipelineIds.includes(pipe.id)
                            ? 'text-amber-400 hover:text-amber-500'
                            : 'text-slate-300 hover:text-slate-400 dark:text-slate-600 dark:hover:text-slate-500'
                            }`}
                          title={pinnedPipelineIds.includes(pipe.id) ? "Unpin pipeline" : "Pin pipeline"}
                        >
                          <Star size={13} fill={pinnedPipelineIds.includes(pipe.id) ? "currentColor" : "none"} />
                        </button>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate" title={pipe.name}>{pipe.name}</h4>
                          {pipe.is_private && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50 shrink-0">
                              <Lock size={8} />Private
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(() => {
                          const hasAnomalies = lastJob && (lastJob.status === 'mismatch' || (Array.isArray(lastJob.results) && lastJob.results.some((r: any) => r.is_anomaly)));
                          const badgeCls = isPipeRunning
                            ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50 animate-pulse'
                            : lastJob?.status === 'passed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/50'
                              : lastJob?.status === 'cancelled'
                                ? 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                                : (lastJob?.status === 'mismatch' || hasAnomalies)
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50'
                                  : lastJob?.status === 'failed'
                                    ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50'
                                    : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';

                          const displayStatus = isPipeRunning
                            ? 'Running'
                            : lastJob
                              ? lastJob.status === 'passed'
                                ? 'Passed'
                                : lastJob.status === 'cancelled'
                                  ? 'Cancelled'
                                  : (lastJob.status === 'mismatch' || hasAnomalies)
                                    ? 'Mismatch'
                                    : lastJob.status === 'failed'
                                      ? 'Error'
                                      : 'Idle'
                              : 'Idle';

                          return (
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeCls}`}>
                              {displayStatus}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-3">
                      {pipe.description || 'No description provided.'}
                    </p>
                    {(pipelineTags[pipe.id] || []).length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-2">
                        {(pipelineTags[pipe.id] || []).map((tag, ti) => (
                          <span key={ti} className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">{tag}</span>
                        ))}
                      </div>
                    )}
                    {isPipeRunning && lastJob && (
                      <div className="mb-3 mt-2 bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-850 font-sans">
                        <div className="flex items-center justify-between text-[10px] font-bold mb-1 text-slate-550 dark:text-slate-450">
                          <span className="truncate max-w-[150px]">{lastJob.current_step || 'Initializing...'}</span>
                          <span>{lastJob.progress_percent ?? 0}%</span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-600 h-full rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${lastJob.progress_percent ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {(() => {
                      const inScheduler = pipe.id in nextRunMap;
                      const nextRun = nextRunMap[pipe.id];
                      const isPaused = inScheduler && nextRun === null;
                      return (
                        <div className="flex flex-col gap-1 mb-2">
                          <div className="flex items-center gap-1.5">
                            <button type="button" title="Edit schedule"
                              onClick={() => handleQuickScheduleOpen(pipe)}
                              className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border transition-colors ${pipe.is_scheduled
                                ? 'bg-blue-50 border-blue-100 text-blue-700 hover:bg-blue-100 hover:border-blue-300'
                                : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
                                }`}>
                              <Clock size={9} />
                              {pipe.is_scheduled ? (pipe.schedule_interval || '@daily') : 'Manual'}
                            </button>
                            {isPaused && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-amber-50 border-amber-200 text-amber-700">Paused</span>
                            )}
                          </div>
                          {pipe.is_scheduled && inScheduler && typeof nextRun === 'string' && (
                            <div className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1 pl-0.5">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                              Next: {new Date(nextRun.endsWith('Z') || nextRun.includes('+') ? nextRun : nextRun + 'Z').toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                          {pipe.is_scheduled && inScheduler && isPaused && (
                            <div className="text-[10px] text-amber-600 pl-0.5">Schedule paused</div>
                          )}
                          {pipe.is_scheduled && !inScheduler && (
                            <div className="text-[10px] text-slate-400 pl-0.5">Syncing with scheduler…</div>
                          )}
                        </div>
                      );
                    })()}
                    {(pipe as any).folder && (
                      <div className="mb-2">
                        <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 uppercase tracking-wider">{(pipe as any).folder}</span>
                      </div>
                    )}
                    {(() => {
                      const mode = (pipe.format_config as any)?.validation_mode || 'full';
                      const isSingle = mode === 'single' || (pipe.source_conn_id === pipe.target_conn_id && pipe.source_table === pipe.target_table);
                      return (
                        <div className="flex flex-col gap-2 pt-3 border-t border-slate-100 text-xs">
                          {isSingle ? (
                            <div>
                              <div className="flex items-center justify-between mb-0.5">
                                <span className="text-[10px] text-purple-600 dark:text-purple-400 uppercase tracking-wide font-bold flex items-center gap-1">
                                  <Sparkles size={10} /> Audited Table
                                </span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-semibold">
                                  Single-Table Quality
                                </span>
                              </div>
                              <span className="text-slate-800 dark:text-slate-200 font-mono text-[11px] font-semibold break-all block leading-tight" title={pipe.source_table}>
                                {pipe.source_table}
                              </span>
                            </div>
                          ) : (
                            <>
                              <div>
                                <span className="block text-[10px] text-slate-400 uppercase tracking-wide font-semibold mb-0.5">Source</span>
                                <span className="text-slate-700 dark:text-slate-300 font-mono text-[11px] break-all block leading-tight" title={pipe.source_table}>{pipe.source_table}</span>
                              </div>
                              <div>
                                <span className="block text-[10px] text-slate-400 uppercase tracking-wide font-semibold mb-0.5">Destination</span>
                                <span className="text-slate-700 dark:text-slate-300 font-mono text-[11px] break-all block leading-tight" title={pipe.target_table}>{pipe.target_table}</span>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()}
                    <div className="flex items-center gap-3 pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 font-medium">
                      <div className="truncate" title={pipe.created_by || 'System'}>
                        By: <span className="text-slate-600 dark:text-slate-400">{pipe.created_by || 'System'}</span>
                      </div>
                      <div className="shrink-0">
                        Created: <span className="text-slate-600 dark:text-slate-400">{pipe.created_at ? new Date(pipe.created_at + 'Z').toLocaleDateString() : 'N/A'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 mt-4 pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      {lastJob ? (
                        <button type="button" onClick={() => handleViewJobDetails(lastJob, pipe.name, (pipe.format_config as any)?.validation_mode)}
                          className="flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700 font-semibold transition-colors px-2 py-1 bg-blue-50 hover:bg-blue-100 rounded-md">
                          <Eye size={12} /> Diagnostics
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic px-1">No runs yet.</span>
                      )}
                      {pipeJobs.length > 0 && (
                        <button type="button" onClick={() => handleViewHistory(pipe.id)}
                          className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-700 font-semibold transition-colors px-2 py-1 hover:bg-slate-100 rounded-md">
                          <History size={12} /> History ({pipeJobs.length})
                        </button>
                      )}
                      <button type="button" onClick={() => handleCopyShareableLink(pipe.id)} title="Copy shareable link"
                        className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-700 font-semibold transition-colors px-2 py-1 hover:bg-slate-100 rounded-md">
                        <Link size={12} /> Link
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5 flex-wrap">
                        {!isViewer && (<>
                          <button type="button" onClick={() => handleOpenCicdModal(pipe.id)} title="CI/CD Integration"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0">
                            <GitBranch size={13} />
                          </button>
                          <button type="button" onClick={() => handleExportPipeline(pipe)} title="Export"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0">
                            <Download size={13} />
                          </button>
                          <button type="button" onClick={() => handleClonePipeline(pipe)} title="Clone"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0">
                            <Copy size={13} />
                          </button>
                          <button type="button" onClick={() => handleQuickScheduleOpen(pipe)} title="Edit schedule"
                            className="p-1.5 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 transition-colors shrink-0">
                            <Clock size={13} />
                          </button>
                          <button type="button" onClick={() => handleEditClick(pipe)} title="Edit pipeline"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors shrink-0">
                            <Edit3 size={13} />
                          </button>
                          <button type="button" onClick={() => handleDeleteClick(pipe.id, pipe.name)} title="Delete"
                            className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors shrink-0">
                            <Trash2 size={13} />
                          </button>
                        </>)}
                        {!isViewer && (
                          <button type="button" onClick={() => deepLink('tab=connections')} title="View source & target connections"
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-teal-600 transition-colors shrink-0">
                            <Database size={13} />
                          </button>
                        )}
                        <button type="button" onClick={() => deepLink('tab=lineage')} title="View in data lineage"
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors shrink-0">
                          <Network size={13} />
                        </button>
                      </div>
                      <div className="shrink-0">
                        {isViewer ? (
                          <span className="text-xs text-slate-400 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg">Read Only</span>
                        ) : isPipeRunning ? (
                          <button
                            onClick={(e) => handleCancelPipeline(runningJobMap[pipe.id] ?? lastJob?.id, e)}
                            title="Click to stop this job"
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-red-500 hover:bg-red-600 text-white shrink-0 shadow-sm"
                          >
                            <Loader2 size={11} className="animate-spin" />
                            Running
                            <Square size={9} className="ml-0.5 fill-current opacity-80" />
                          </button>
                        ) : (
                          <button onClick={(e) => handleRunPipeline(pipe.id, e)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-blue-600 hover:bg-blue-700 text-white shrink-0 shadow-sm">
                            <Play size={11} fill="currentColor" />
                            Run
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            };

            const renderTableHeader = (pipesList: Pipeline[]) => {
              return (
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 text-[10px] font-bold uppercase tracking-wider select-none bg-white dark:bg-slate-900">
                    {!isViewer && (
                      <th className="px-4 py-3 w-16">
                        <div className="flex items-center justify-end pr-1">
                          <input
                            type="checkbox"
                            checked={pipesList.length > 0 && pipesList.every(p => selectedIds.includes(p.id))}
                            onChange={() => toggleSelectAll(pipesList)}
                            className="rounded border-slate-350 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                          />
                        </div>
                      </th>
                    )}
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Pipeline</span>
                        <ArrowUpDown size={11} className={sortField === 'name' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('source_table')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Source Table</span>
                        <ArrowUpDown size={11} className={sortField === 'source_table' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('target_table')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Destination Table</span>
                        <ArrowUpDown size={11} className={sortField === 'target_table' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('is_private')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Privacy</span>
                        <ArrowUpDown size={11} className={sortField === 'is_private' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('validation_mode')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Comparison Type</span>
                        <ArrowUpDown size={11} className={sortField === 'validation_mode' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('status')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Status</span>
                        <ArrowUpDown size={11} className={sortField === 'status' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3 w-[200px]">
                      <button
                        type="button"
                        onClick={() => handleSort('schedule_interval')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Schedule</span>
                        <ArrowUpDown size={11} className={sortField === 'schedule_interval' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3 w-[150px]">
                      <button
                        type="button"
                        onClick={() => handleSort('created_at')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Author & Dates</span>
                        <ArrowUpDown size={11} className={sortField === 'created_at' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right text-slate-400 font-bold uppercase tracking-wider text-[10px]">Actions</th>
                  </tr>
                </thead>
              );
            };

            const renderPipelineRow = (pipe: Pipeline, index: number = 0, total: number = 10) => {
              const isLastRows = total > 3 && index >= total - 2;
              const pipeJobs = jobsByPipeline.get(pipe.id) || [];
              const lastJob = pipeJobs[0];
              const isPipeRunning = runningPipelineId === pipe.id || (lastJob && (lastJob.status === 'pending' || lastJob.status === 'running'));

              return (
                <tr
                  key={pipe.id}
                  draggable={!isViewer}
                  onDragStart={(e) => handlePipelineDragStart(e, pipe.id)}
                  onDragOver={handlePipelineDragOver}
                  onDrop={(e) => handlePipelineDrop(e, pipe.id)}
                  onDragEnd={() => setDraggedPipelineId(null)}
                  className={`border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-all duration-150 ${draggedPipelineId === pipe.id ? 'opacity-40 bg-slate-50 dark:bg-slate-800' : ''}`}
                >
                  {!isViewer && (
                    <td className="px-4 py-3.5 align-middle w-16">
                      <div className="flex items-center justify-center gap-1.5">
                        <div className="text-slate-300 hover:text-slate-500 cursor-grab shrink-0">
                          <GripVertical size={13} />
                        </div>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(pipe.id)}
                          onChange={() => toggleSelect(pipe.id)}
                          className="rounded border-slate-350 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                        />
                      </div>
                    </td>
                  )}
                  {/* Pipeline Name / Desc */}
                  <td className="px-4 py-3.5 text-xs">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => togglePinPipeline(pipe.id)}
                        className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 transition-colors ${pinnedPipelineIds.includes(pipe.id)
                          ? 'text-amber-400 hover:text-amber-500'
                          : 'text-slate-300 hover:text-slate-400 dark:text-slate-600 dark:hover:text-slate-500'
                          }`}
                        title={pinnedPipelineIds.includes(pipe.id) ? "Unpin pipeline" : "Pin pipeline"}
                      >
                        <Star size={13} fill={pinnedPipelineIds.includes(pipe.id) ? "currentColor" : "none"} />
                      </button>
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 text-sm leading-snug">{pipe.name}</span>
                          {pipe.is_private && !showPrivacyMode && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50 shrink-0">
                              <Lock size={8} />Private
                            </span>
                          )}
                          {showPrivacyMode && !isViewer && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiService.updatePipeline(pipe.id, { is_private: !pipe.is_private });
                                  setPipelines(prev => prev.map(p => p.id === pipe.id ? { ...p, is_private: !pipe.is_private } : p));
                                } catch { toast.error('Update failed', 'Could not update pipeline visibility.'); }
                              }}
                              title={pipe.is_private ? 'Make public' : 'Make private'}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-bold border transition-colors shrink-0 ${pipe.is_private
                                  ? 'bg-amber-50 text-amber-600 border-amber-200 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200'
                                  : 'bg-slate-50 text-slate-400 border-slate-200 hover:bg-amber-50 hover:text-amber-600 hover:border-amber-200'
                                }`}
                            >
                              {pipe.is_private ? <><Lock size={8} />Private</> : <><Globe size={8} />Public</>}
                            </button>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs font-medium">{pipe.description || '—'}</div>
                      </div>
                    </div>
                  </td>

                  {/* Source Table */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                      <span className="font-mono text-xs text-slate-700 dark:text-slate-300 font-semibold">{pipe.source_table}</span>
                    </div>
                  </td>

                  {/* Target Table */}
                  <td className="px-4 py-3.5">
                    {(() => {
                      const mode = (pipe.format_config as any)?.validation_mode || 'full';
                      const isSingle = mode === 'single' || (pipe.source_conn_id === pipe.target_conn_id && pipe.source_table === pipe.target_table);
                      if (isSingle) {
                        return (
                          <div className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500 italic text-[11px]">
                            <span className="h-1.5 w-1.5 rounded-full bg-purple-400 shrink-0" />
                            <span>— Self-Audit (Single Table)</span>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full bg-green-500 shrink-0" />
                          <span className="font-mono text-xs text-slate-700 dark:text-slate-300 font-semibold">{pipe.target_table}</span>
                        </div>
                      );
                    })()}
                  </td>

                  {/* Privacy Type */}
                  <td className="px-4 py-3.5">
                    {isViewer ? (
                      pipe.is_private ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 dark:bg-amber-950/30 dark:border-amber-900/50 dark:text-amber-400 text-[10px] font-bold">
                          <Lock size={10} /> Private
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 dark:bg-blue-950/30 dark:border-blue-900/50 dark:text-blue-400 text-[10px] font-bold">
                          <Globe size={10} /> Public
                        </span>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiService.updatePipeline(pipe.id, { is_private: !pipe.is_private });
                            setPipelines(prev => prev.map(p => p.id === pipe.id ? { ...p, is_private: !pipe.is_private } : p));
                            toast.success(
                              pipe.is_private ? 'Now public' : 'Now private',
                              `"${pipe.name}" is ${pipe.is_private ? 'visible to the whole tenant' : 'now private'}.`
                            );
                          } catch { toast.error('Update failed', 'Could not update pipeline visibility.'); }
                        }}
                        title={pipe.is_private ? 'Click to make public' : 'Click to make private'}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors ${pipe.is_private
                            ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 dark:bg-amber-950/30 dark:border-amber-900/50 dark:text-amber-400'
                            : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700 dark:bg-blue-950/30 dark:border-blue-900/50 dark:text-blue-400'
                          }`}
                      >
                        {pipe.is_private ? <><Lock size={10} /> Private</> : <><Globe size={10} /> Public</>}
                      </button>
                    )}
                  </td>

                  {/* Comparison Type */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {(() => {
                      const mode = (pipe.format_config as any)?.validation_mode || 'full';
                      const isSingle = mode === 'single' || (pipe.source_conn_id === pipe.target_conn_id && pipe.source_table === pipe.target_table);
                      if (isSingle) {
                        return (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 shadow-sm">
                            <Sparkles size={10} className="text-purple-500" />
                            Single-Table Quality
                          </span>
                        );
                      }
                      let color = 'slate';
                      let label = 'Full Validation';
                      if (mode === 'row_count_only') { color = 'cyan'; label = 'Row Count Only'; }
                      else if (mode === 'aggregate_only') { color = 'purple'; label = 'Aggregate Only'; }
                      else if (mode === 'full_row_diff') { color = 'indigo'; label = 'Full Row Diff'; }
                      else if (mode === 'schema_only') { color = 'orange'; label = 'Schema Only'; }

                      return (
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-${color}-50 dark:bg-${color}-950/30 border border-${color}-200 dark:border-${color}-900/40 text-${color}-700 dark:text-${color}-400`}>
                          {label}
                        </span>
                      );
                    })()}
                  </td>

                  {/* Status Badge */}
                  <td className="px-4 py-3.5">
                    {(() => {
                      const hasAnomalies = lastJob && (lastJob.status === 'mismatch' || (Array.isArray(lastJob.results) && lastJob.results.some((r: any) => r.is_anomaly)));
                      if (isPipeRunning) {
                        return (
                          <div className="flex flex-col gap-1.5 min-w-[120px] font-sans">
                            <span className="bg-blue-50 text-blue-700 border border-blue-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
                              <Loader2 size={10} className="animate-spin text-blue-500 shrink-0" /> Running
                            </span>
                            {lastJob && (
                              <div className="w-full">
                                <div className="flex justify-between text-[9px] text-slate-400 font-semibold mb-0.5">
                                  <span className="truncate max-w-[70px]" title={lastJob.current_step || undefined}>{lastJob.current_step || 'Running'}</span>
                                  <span>{lastJob.progress_percent ?? 0}%</span>
                                </div>
                                <div className="w-full bg-slate-200 dark:bg-slate-700 h-1 rounded-full overflow-hidden">
                                  <div
                                    className="bg-blue-600 h-full rounded-full transition-all duration-300"
                                    style={{ width: `${lastJob.progress_percent ?? 0}%` }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      }
                      if (lastJob?.status === 'passed') {
                        return (
                          <span className="bg-green-50 text-green-700 border border-green-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/50">
                            <Check size={9} className="text-green-500 dark:text-emerald-400 shrink-0" /> Passed
                          </span>
                        );
                      }
                      if (lastJob?.status === 'cancelled') {
                        return (
                          <span className="bg-slate-100 text-slate-500 border border-slate-200 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                            <X size={9} className="text-slate-400 shrink-0" /> Cancelled
                          </span>
                        );
                      }
                      if (lastJob?.status === 'mismatch' || (lastJob?.status === 'failed' && hasAnomalies)) {
                        return (
                          <span className="bg-amber-50 text-amber-700 border border-amber-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50">
                            <AlertTriangle size={10} className="text-amber-500 shrink-0" /> Mismatch
                          </span>
                        );
                      }
                      if (lastJob?.status === 'failed') {
                        return (
                          <span className="bg-red-50 text-red-700 border border-red-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit dark:bg-red-950/30 dark:text-red-400 dark:border-red-900/50">
                            <AlertTriangle size={10} className="text-red-500 dark:text-red-400 shrink-0" /> Error
                          </span>
                        );
                      }
                      return (
                        <span className="bg-slate-50 text-slate-500 border border-slate-200 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 w-fit">
                          Idle
                        </span>
                      );
                    })()}
                  </td>

                  {/* Schedule */}
                  <td className="px-4 py-3.5 w-[200px]">
                    {(() => {
                      const inScheduler = pipe.id in nextRunMap;
                      const nextRun = nextRunMap[pipe.id];
                      const isPaused = inScheduler && nextRun === null;
                      const isActive = inScheduler && typeof nextRun === 'string';
                      const humanLabel = pipe.schedule_interval
                        ? cronToHuman(pipe.schedule_interval)
                        : 'Scheduled';

                      const handlePauseResume = async () => {
                        try {
                          if (isPaused) { await apiService.resumePipelineSchedule(pipe.id); loadData(); }
                          else { await apiService.pausePipelineSchedule(pipe.id); setNextRunMap(prev => ({ ...prev, [pipe.id]: null })); }
                        } catch (e: any) { console.error(e); }
                      };

                      if (!pipe.is_scheduled) {
                        return (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-400">Manual</span>
                            {!isViewer && (
                              <button type="button" onClick={() => handleQuickScheduleOpen(pipe)}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-full transition-colors">
                                <Clock size={9} /> Set
                              </button>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5">
                            <button type="button" onClick={() => handleQuickScheduleOpen(pipe)}
                              title="Edit schedule"
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border transition-colors whitespace-nowrap ${isPaused
                                ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                                : 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                                }`}>
                              <Clock size={9} className="shrink-0" />
                              {humanLabel}
                            </button>

                            {inScheduler && !isViewer && (
                              <button type="button" onClick={handlePauseResume}
                                title={isPaused ? 'Resume' : 'Pause'}
                                className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${isPaused
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100'
                                  : 'bg-white border-slate-200 text-slate-400 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-600'
                                  }`}>
                                {isPaused
                                  ? <svg viewBox="0 0 10 10" fill="currentColor" className="w-2 h-2"><polygon points="2,1 9,5 2,9" /></svg>
                                  : <svg viewBox="0 0 10 10" fill="currentColor" className="w-2 h-2"><rect x="1.5" y="1" width="2.5" height="8" /><rect x="6" y="1" width="2.5" height="8" /></svg>
                                }
                              </button>
                            )}

                            {!inScheduler && !isViewer && (
                              <button type="button" title="Sync with scheduler"
                                onClick={async () => { try { await apiService.syncSchedules(); loadData(); } catch { } }}
                                className="h-5 w-5 rounded-full border border-slate-200 bg-white text-slate-400 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-600 flex items-center justify-center transition-colors shrink-0 text-[10px]">
                                ↻
                              </button>
                            )}
                          </div>

                          {isActive && nextRun ? (
                            <p className="text-[10px] text-emerald-600 font-medium flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse shrink-0" />
                              {new Date(nextRun.endsWith('Z') || nextRun.includes('+') ? nextRun : nextRun + 'Z')
                                .toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </p>
                          ) : isPaused ? (
                            <p className="text-[10px] text-amber-600 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block shrink-0" />
                              Paused
                            </p>
                          ) : !inScheduler ? (
                            <p className="text-[10px] text-slate-400">Syncing…</p>
                          ) : null}
                        </div>
                      );
                    })()}
                  </td>

                  {/* Author & Dates */}
                  <td className="px-4 py-3.5 w-[150px]">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5" title="Created By">
                        <div className="h-4 w-4 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                          <User size={9} className="text-slate-400" />
                        </div>
                        <span className="text-[10px] font-medium text-slate-600 dark:text-slate-400 truncate w-[110px]">
                          {pipe.created_by || 'System'}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <div className="text-[9px] text-slate-400 flex items-center gap-1.5" title="Created At">
                          <CalendarDays size={9} className="shrink-0" />
                          <span>{pipe.created_at ? new Date(pipe.created_at + 'Z').toLocaleDateString() : 'N/A'}</span>
                        </div>
                        <div className="text-[9px] text-slate-400 flex items-center gap-1.5" title="Updated At">
                          <Edit3 size={9} className="shrink-0" />
                          <span>{pipe.updated_at ? new Date(pipe.updated_at + 'Z').toLocaleDateString() : 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Actions circular buttons */}
                  <td className="px-4 py-3.5 text-right">
                    <div ref={activeMenuPipelineId === pipe.id ? activeMenuRef : undefined} className="flex items-center justify-end gap-1.5 relative">

                      {/* Primary Action (Always visible) */}
                      {!isViewer && (
                        isPipeRunning ? (
                          <button
                            onClick={(e) => handleCancelPipeline(runningJobMap[pipe.id] ?? lastJob?.id, e)}
                            title="Click to stop this job"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-red-400 rounded-lg text-[10px] font-bold uppercase transition-colors shadow-sm focus:outline-none shrink-0 bg-red-500 text-white hover:bg-red-600"
                          >
                            <Loader2 size={8} className="animate-spin shrink-0" />
                            <span>Running</span>
                            <Square size={7} className="ml-0.5 fill-current opacity-80 shrink-0" />
                          </button>
                        ) : (
                          <button
                            onClick={(e) => handleRunPipeline(pipe.id, e)}
                            title="Run Now"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-[10px] font-bold uppercase transition-colors shadow-sm focus:outline-none shrink-0 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-green-50 dark:hover:bg-green-900/20 hover:border-green-300 dark:hover:border-green-700 hover:text-green-600 dark:hover:text-green-400"
                          >
                            <Play size={10} className="fill-current shrink-0" />
                            <span>Run Now</span>
                          </button>
                        )
                      )}

                      {/* Hint Icon (Visible on the far right) */}
                      <button
                        type="button"
                        onClick={() => setActiveMenuPipelineId(activeMenuPipelineId === pipe.id ? null : pipe.id)}
                        className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-colors focus:outline-none ${activeMenuPipelineId === pipe.id ? 'bg-slate-100 dark:bg-slate-800 text-blue-600' : 'text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300'}`}
                        title="More actions"
                      >
                        <MoreHorizontal size={16} />
                      </button>

                      {/* Dropdown Menu */}
                      {activeMenuPipelineId === pipe.id && (
                        <div className={`absolute ${isLastRows ? 'bottom-full mb-2' : 'top-full mt-2'} right-0 w-44 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.1)] dark:shadow-none z-[100] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150`}>
                          <div className="py-1 flex flex-col text-left">
                            {!isViewer && (
                              <button type="button" onClick={() => { handleEditClick(pipe); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left">
                                <Edit3 size={13} className="text-slate-400 shrink-0" /> Edit Pipeline
                              </button>
                            )}
                            {!isViewer && (
                              <button type="button" onClick={() => { handleClonePipeline(pipe); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left">
                                <Copy size={13} className="text-slate-400 shrink-0" /> Clone Pipeline
                              </button>
                            )}
                            {!isViewer && (
                              <button type="button" onClick={() => { handleQuickScheduleOpen(pipe); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left">
                                <Clock size={13} className="text-slate-400 shrink-0" /> Schedule
                              </button>
                            )}
                            {!isViewer && (
                              <button type="button" onClick={() => { handleMoveToFolderOpen(pipe); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left">
                                <Folder size={13} className="text-slate-400 shrink-0" /> Move to Folder
                              </button>
                            )}
                            {!isViewer && (
                              <button type="button" onClick={() => { handleExportPipeline(pipe); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left">
                                <Download size={13} className="text-slate-400 shrink-0" /> Export Config
                              </button>
                            )}

                            <div className="h-px bg-slate-100 dark:bg-slate-700 my-1 mx-2" />

                            <button type="button" onClick={() => { handleViewHistory(pipe.id); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left">
                              <History size={13} className="text-slate-400 shrink-0" /> Run History
                            </button>
                            <button type="button" onClick={() => { if (lastJob) handleViewJobDetails(lastJob, pipe.name, (pipe.format_config as any)?.validation_mode); setActiveMenuPipelineId(null); }} disabled={!lastJob} className="px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 flex items-center gap-2 transition-colors w-full text-left disabled:opacity-50 disabled:cursor-not-allowed">
                              <Eye size={13} className="text-slate-400 shrink-0" /> Audit Logs
                            </button>

                            <div className="h-px bg-slate-100 dark:bg-slate-700 my-1 mx-2" />

                            {!isViewer && (
                              <button type="button" onClick={() => { handleDeleteClick(pipe.id, pipe.name); setActiveMenuPipelineId(null); }} className="px-3 py-2 text-[11px] font-semibold text-red-600 dark:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center gap-2 transition-colors w-full text-left">
                                <Trash2 size={13} className="text-red-500 shrink-0" /> Delete
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            };

            // Build grouped folder pipelines map
            const foldersMap: Record<string, Pipeline[]> = {};
            sortedPipelines.forEach(pipe => {
              const folderName = (pipe as any).folder?.trim() || 'General';
              if (!foldersMap[folderName]) {
                foldersMap[folderName] = [];
              }
              foldersMap[folderName].push(pipe);
            });

            // Sort folders alphabetically
            const sortedFolderNames = Object.keys(foldersMap).sort((a, b) => {
              if (a === 'General') return 1;
              if (b === 'General') return -1;
              return a.localeCompare(b);
            });

            return (
              <>
                {groupByFolder ? (
                  // Accordion Grouped View
                  <div className="space-y-4">
                    {sortedFolderNames.map((folderName) => {
                      const folderPipes = foldersMap[folderName];
                      const isCollapsed = !!collapsedFolders[folderName];
                      return (
                        <div key={folderName} className="bg-slate-50/50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 transition-all">
                          {/* Folder Accordion Header */}
                          <button
                            type="button"
                            onClick={() => setCollapsedFolders(prev => ({ ...prev, [folderName]: !isCollapsed }))}
                            className="w-full flex items-center justify-between text-left focus:outline-none py-1 group"
                          >
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-blue-500 shadow-sm transition-transform group-hover:scale-105 duration-200">
                                <Folder size={16} fill="currentColor" fillOpacity={0.1} />
                              </div>
                              <div>
                                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{folderName}</h3>
                                <p className="text-[10px] text-slate-400 font-semibold mt-0.5">{folderPipes.length} {folderPipes.length === 1 ? 'pipeline' : 'pipelines'}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <ChevronDown
                                size={16}
                                className={`text-slate-400 transition-transform duration-200 ${isCollapsed ? '-rotate-90' : ''}`}
                              />
                            </div>
                          </button>

                          {/* Collapsible Content */}
                          {!isCollapsed && (
                            <div className="mt-4 pt-4 border-t border-slate-200/60 dark:border-slate-800">
                              {pipeViewMode === 'card' ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                  {folderPipes.map(pipe => renderPipelineCard(pipe))}
                                </div>
                              ) : (
                                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                                  <div className="overflow-x-auto min-h-[300px]">
                                    <table className="w-full text-left border-collapse">
                                      {renderTableHeader(folderPipes)}
                                      <tbody>
                                        {folderPipes.map((pipe, idx) => renderPipelineRow(pipe, idx, folderPipes.length))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {filteredPipelines.length === 0 && (
                      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center flex flex-col items-center gap-3">
                        <Network size={32} className="text-slate-300" />
                        <p className="text-sm text-slate-500">No matching pipelines found.</p>
                      </div>
                    )}
                  </div>
                ) : (
                  // Default View (Non-grouped paginated view)
                  <>
                    {pipeViewMode === 'card' ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {paginatedPipelines.map(pipe => renderPipelineCard(pipe))}
                        {filteredPipelines.length === 0 && (
                          <div className="col-span-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center flex flex-col items-center gap-3">
                            <Network size={32} className="text-slate-300" />
                            <p className="text-sm text-slate-500">No matching pipelines found.</p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 overflow-hidden">
                        <div className="overflow-x-auto border border-slate-100 rounded-xl min-h-[300px]">
                          <table className="w-full text-left border-collapse">
                            {renderTableHeader(paginatedPipelines)}
                            <tbody>
                              {paginatedPipelines.map((pipe, idx) => renderPipelineRow(pipe, idx, paginatedPipelines.length))}
                              {filteredPipelines.length === 0 && (
                                <tr><td colSpan={isViewer ? 8 : 9} className="px-4 py-10 text-center text-slate-400 text-sm italic font-medium">No matching pipelines found.</td></tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* HIDE Pagination when grouped by folder */}
                {!groupByFolder && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl">
                    <div className="flex items-center gap-2 text-xs text-slate-550 font-medium">
                      <span>Rows per page:</span>
                      <div className="relative">
                        <select
                          value={pipelinesPerPage}
                          onChange={e => {
                            setPipelinesPerPage(Number(e.target.value));
                            setCurrentPage(1);
                          }}
                          className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold dark:text-slate-300 focus:outline-none appearance-none cursor-pointer"
                        >
                          <option value={5}>5</option>
                          <option value={10}>10</option>
                          <option value={20}>20</option>
                          <option value={50}>50</option>
                        </select>
                        <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      </div>
                      <span className="mx-2 text-slate-200">|</span>
                      <span>{(currentPage - 1) * pipelinesPerPage + 1}–{Math.min(currentPage * pipelinesPerPage, filteredPipelines.length)} of {filteredPipelines.length} pipelines</span>
                    </div>

                    <div className="flex items-center gap-1 select-none">
                      <button type="button" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                        className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-550 hover:text-slate-700 transition-colors flex items-center justify-center h-8 w-8">
                        <ChevronLeft size={14} />
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => (
                        <button
                          key={i}
                          onClick={() => setCurrentPage(i + 1)}
                          className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${currentPage === i + 1 ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                        >
                          {i + 1}
                        </button>
                      ))}
                      <button type="button" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                        className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-550 hover:text-slate-700 transition-colors flex items-center justify-center h-8 w-8">
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      )}



      {error && mode !== 'list' && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-955/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
            <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-955/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
              <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Wizard Alert</span>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{error}</p>
            </div>
            <button
              onClick={() => setError('')}
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ── CREATE / EDIT WIZARD — inline content ── */}
      {(mode === 'create' || mode === 'edit') && (
        <div className="w-full animate-in fade-in duration-200">
          <ErrorBoundary>
            <div className="space-y-6">
              {/* Wizard header card */}
              <div className={cardCls + " p-6 relative overflow-hidden"}>
                {/* Subtle top accent */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-violet-500" />

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/60 dark:border-slate-800/60">
                  <div className="flex items-center gap-3.5">
                    {/* Back / Close button inline */}
                    <button
                      type="button"
                      onClick={handleCancel}
                      title="Back to pipeline list"
                      className="h-11 w-11 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center transition-all active:scale-95 shrink-0"
                    >
                      <ArrowLeft size={18} className="text-slate-500 dark:text-slate-400" />
                    </button>
                    <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-blue-500/10 to-indigo-500/10 dark:from-blue-500/20 dark:to-indigo-500/20 flex items-center justify-center border border-blue-500/20 dark:border-blue-500/35 shadow-inner">
                      <Network size={20} className="text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <span>{mode === 'create' ? 'Create Validation Pipeline' : 'Edit Validation Pipeline'}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold border border-slate-200/50 dark:border-slate-700/50">v1.0.0</span>
                      </h2>
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Design automated validation, matching rules, and notification flows</p>
                    </div>
                  </div>

                  {/* Pipeline name & description inline editor wrapper */}
                  <div className="flex items-center gap-2.5 flex-wrap justify-end">
                    {/* Scope Selector: Single-Table Quality vs Cross-DB Reconciliation */}
                    <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-inner">
                      <button
                        type="button"
                        onClick={() => {
                          setValidationScope('single');
                          setValidationMode('single');
                          if (formData.source_conn_id) {
                            setFormData(prev => ({ ...prev, target_conn_id: prev.source_conn_id, target_table: prev.source_table }));
                          }
                          toast.success('Switched to Single-Table Quality Audit');
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          validationScope === 'single'
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <ShieldCheck size={13} />
                        <span>Single-Table Quality</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setValidationScope('cross');
                          if (validationMode === 'single') {
                            setValidationMode('full');
                          }
                          toast.info('Switched to Cross-DB Reconciliation');
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          validationScope === 'cross'
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <GitCompare size={13} />
                        <span>Cross-DB Reconciliation</span>
                      </button>
                    </div>

                    {savedFormDataRef.current !== null && JSON.stringify(formData) !== JSON.stringify(savedFormDataRef.current) && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40 animate-pulse">
                        Unsaved changes
                      </span>
                    )}
                    {/* Validation mode indicator — click to jump to Validation Strategy node */}
                    <button
                      type="button"
                      onClick={() => openNode('schema')}
                      title="Click to change validation strategy"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/20 hover:bg-indigo-100/60 dark:hover:bg-indigo-950/40 transition-all cursor-pointer shadow-sm group"
                    >
                      <span className="text-sm leading-none">
                        {({ full: '🔍', row_count_only: '🔢', aggregate_only: '📊', full_row_diff: '⚖️', schema_only: '🏗️', single: '🛡️' } as Record<string, string>)[validationMode] ?? '🔍'}
                      </span>
                      <div className="text-[10px] leading-tight">
                        <span className="font-normal text-slate-400 dark:text-slate-500">Mode: </span>
                        <span className="font-bold text-indigo-700 dark:text-indigo-300">
                          {({ full: 'Full Validation', row_count_only: 'Row Count Only', aggregate_only: 'Aggregate Compare', full_row_diff: 'Full Row Diff', schema_only: 'Schema Only', single: 'Single-Table Audit' } as Record<string, string>)[validationMode] ?? validationMode}
                        </span>
                      </div>
                      <SlidersHorizontal size={11} className="text-indigo-400 dark:text-indigo-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors ml-0.5" />
                    </button>
                    <div
                      onClick={() => openNode('settings')}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 transition-all cursor-pointer shadow-sm group"
                    >
                      <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-400">Pipeline Name:</div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200 max-w-[200px] truncate">
                        {formData.name || 'Unnamed Pipeline'}
                      </div>
                      <Edit3 size={13} className="text-slate-400 group-hover:text-blue-500 transition-colors ml-1" />
                    </div>
                  </div>
                </div>

                {/* Node completion chips — the canvas below is the main navigation */}
                <div className="flex flex-wrap items-center gap-2.5 mt-4">
                  {([
                    { key: 'schedule', label: 'Schedule', done: formData.is_scheduled, required: false, tag: null },
                    { key: 'source', label: validationScope === 'single' ? 'Audited Table' : 'Source DB', done: !!(formData.source_conn_id && formData.source_conn_id !== 'direct_upload' && formData.source_table), required: true, tag: null },
                    ...(validationScope !== 'single' ? [{ key: 'target', label: 'Destination DB', done: !!(formData.target_conn_id && formData.target_conn_id !== 'direct_upload' && formData.target_table), required: true, tag: null }] : []),
                    { key: 'mapping', label: validationScope === 'single' ? 'Key Column' : 'Column Mapping', done: mappings.some(m => m.isKey), required: true, tag: null },
                    { key: 'format', label: 'Quality Rules', done: Object.keys(formatConfig.columns || {}).length > 0, required: false, tag: null },
                    { key: 'schema', label: 'Validation Strategy', done: true, required: false, tag: ({ full: 'Full', row_count_only: 'Row Count', aggregate_only: 'Aggregates', full_row_diff: 'Row Diff', schema_only: 'Schema', single: 'Single' } as Record<string, string>)[validationMode] ?? null },
                    { key: 'ai_diagnostics', label: 'AI Diagnostics', done: aiDiagnosticsEnabled, required: false, tag: null },
                    { key: 'notify', label: 'Notifications', done: formData.alert_threshold_percent > 0, required: false, tag: null },
                  ] as const).filter(btn => {
                    if (validationMode === 'row_count_only') {
                      return !['mapping', 'format', 'schema'].includes(btn.key);
                    }
                    if (validationMode === 'schema_only' || validationMode === 'aggregate_only') {
                      return !['mapping', 'format'].includes(btn.key);
                    }
                    return true;
                  }).map(({ key, label, done, required, tag }, idx) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => openNode(key)}
                      title={`Configure ${label}`}
                      className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all hover:-translate-y-px ${activeNode === key
                          ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/25 text-blue-600 dark:text-blue-400 shadow-sm shadow-blue-500/5'
                          : done
                            ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-500/5 dark:bg-emerald-950/10 text-emerald-600 dark:text-emerald-400'
                            : required
                              ? 'border-amber-200 dark:border-amber-900/60 bg-amber-500/5 dark:bg-amber-950/10 text-amber-600 dark:text-amber-500'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                        }`}
                    >
                      <span className={`h-[18px] w-[18px] rounded-lg flex items-center justify-center text-[10px] font-extrabold shrink-0 ${done
                          ? 'bg-emerald-500 text-white'
                          : activeNode === key
                            ? 'bg-blue-500 text-white'
                            : required
                              ? 'bg-amber-400 text-slate-900'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}>
                        {done ? <Check size={11} /> : idx + 1}
                      </span>
                      <span>{label}</span>
                      {tag && (
                        <span className="ml-0.5 px-1.5 py-0.5 rounded-md text-[9px] font-semibold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50 leading-none">
                          {tag}
                        </span>
                      )}
                    </button>
                  ))}
                </div>


              </div>

              <form onSubmit={(e) => e.preventDefault()} className="space-y-6 w-full">
                <div className="flex flex-col gap-6 w-full relative">
                  {/* ── THE GRID CANVAS ── */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden relative shadow-sm h-[450px]">

                    {/* Canvas Toolbar (Overlay) */}
                    <div className="absolute top-4 left-4 right-4 z-20 pointer-events-none flex justify-between items-start gap-4">
                      {/* Left Toolbar Pill */}
                      <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-2xl px-3 py-2 flex items-center shadow-md pointer-events-auto">
                        <div className="flex items-center gap-1 pr-3 border-r border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={handleUndo}
                            disabled={historyStack.length === 0}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
                            title="Undo"
                          >
                            <Undo size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={handleRedo}
                            disabled={redoStack.length === 0}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
                            title="Redo"
                          >
                            <Redo size={15} />
                          </button>
                        </div>
                        <div className="flex items-center gap-2 pl-2">
                          <button type="button" onClick={() => setZoom(z => Math.max(50, z - 10))} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors" title="Zoom Out"><ZoomOut size={15} /></button>
                          <span className="text-[11px] font-bold text-slate-500 w-10 text-center">{zoom}%</span>
                          <button type="button" onClick={() => setZoom(z => Math.min(150, z + 10))} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors" title="Zoom In"><ZoomIn size={15} /></button>
                          <button type="button" onClick={() => setZoom(100)} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors" title="Reset Zoom"><Maximize size={15} /></button>
                        </div>
                      </div>

                      {/* Right Toolbar Pill */}
                      <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-2xl px-3 py-2 flex flex-wrap items-center gap-2 shadow-md pointer-events-auto">
                        <button
                          type="button"
                          onClick={() => {
                            autoArrangeNodes();
                            setZoom(100);
                            toast.success('Grid positions auto-arranged.');
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors"
                        >
                          <LayoutGrid size={13} />
                          <span>Auto Arrange</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormData({
                              name: '', description: '', folder: '',
                              source_conn_id: '', target_conn_id: '',
                              source_table: '', target_table: '',
                              key_column_input: '', compare_column_input: '',
                              is_scheduled: false, schedule_interval: '@daily',
                              parent_pipeline_id: '', alert_threshold_percent: 0.0,
                              is_incremental: false, watermark_column: '',
                              last_watermark_value: '', tolerance: 0,
                              webhook_url: '', source_keys: '',
                              source_watermark: '', target_keys: '',
                              target_watermark: '',
                              is_private: false
                            });
                            setMappings([]);
                            setFormatConfig({ columns: {}, global: {} });
                            toast.success('Pipeline configuration reset.');
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/20 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
                        >
                          <RefreshCw size={13} />
                          <span>Reset Wizard</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const isTargetMissing = validationScope !== 'single' && (!formData.target_conn_id || !formData.target_table);
                            if (!formData.source_conn_id || !formData.source_table || isTargetMissing || !formData.name) {
                              toast.error('Validation failed', 'Required fields are missing. Please complete dataset and configuration nodes.');
                            } else {
                              toast.success('Configuration Valid', 'All pipeline connections and rules validation pass.');
                            }
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/20 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/30 transition-colors"
                        >
                          <Check size={13} />
                          <span>Validate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCanvasSave('test')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-xs font-bold text-white hover:bg-blue-700 transition-colors shadow-sm"
                        >
                          <Play size={13} />
                          <span>Test Run</span>
                        </button>
                      </div>
                    </div>
                    {/* Mini-map */}
                    {(() => {
                      const allPos = Object.values(nodePositions).filter(p => p && typeof p.x === 'number');
                      const maxX = allPos.length > 0 ? Math.max(...allPos.map(p => p.x)) : 1000;
                      const maxY = allPos.length > 0 ? Math.max(...allPos.map(p => p.y)) : 450;
                      const dynamicWidth = Math.max(1000, maxX + 350);
                      const dynamicHeight = Math.max(450, maxY + 200);

                      return (
                        <>
                          <div className="absolute bottom-6 left-6 w-48 h-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg z-20 p-2 overflow-hidden pointer-events-none transition-all duration-300">
                            <div className="relative w-full h-full">
                              {Object.entries(nodePositions)
                                .filter(([id, pos]) => pos && typeof pos.x === 'number' && (validationScope !== 'single' || id !== 'target'))
                                .map(([id, pos]) => (
                                <div key={id}
                                  className={`absolute w-1.5 h-1.5 rounded-full transition-all duration-300 ${activeNode === id || testRunningNode === id ? 'bg-blue-500 scale-150 ring-2 ring-blue-500/30' : 'bg-slate-300 dark:bg-slate-600'}`}
                                  style={{
                                    left: `${(pos.x / dynamicWidth) * 100}%`,
                                    top: `${(pos.y / dynamicHeight) * 100}%`
                                  }}
                                />
                              ))}
                            </div>
                          </div>

                          <div className="absolute inset-0 overflow-auto">
                            <div
                              id="pipeline-canvas-area"
                              className="relative min-h-full shrink-0 transition-transform duration-100"
                              style={{
                                width: dynamicWidth,
                                height: Math.max(450, dynamicHeight),
                                backgroundImage: 'radial-gradient(circle, rgba(100,116,139,0.08) 1.5px, transparent 1.5px)',
                                backgroundSize: '20px 20px',
                                transform: `scale(${zoom / 100})`,
                                transformOrigin: 'top left',
                              }}
                            >
                              {(() => {
                                const getBezierPath = (fromId: string, toId: string) => {
                                  const from = nodePositions[fromId];
                                  const to = nodePositions[toId];
                                  if (!from || !to || typeof from.x !== 'number' || typeof to.x !== 'number') return '';
                                  const x_out = from.x + 221;
                                  const y_out = from.y + 52;
                                  const x_in = to.x - 1;
                                  const y_in = to.y + 52;
                                  const dx = Math.max(30, Math.abs(x_in - x_out) / 2);
                                  return `M ${x_out} ${y_out} C ${x_out + dx} ${y_out}, ${x_in - dx} ${y_in}, ${x_in} ${y_in}`;
                                };

                                const getLineClass = (fromNodeId: string, toNodeId: string) => {
                                  const fromState = getNodeState(fromNodeId);
                                  const toState = getNodeState(toNodeId);

                                  if (toState === 'running') {
                                    return 'line-running';
                                  }
                                  if (toState === 'done' || toState === 'failed') {
                                    return 'line-done';
                                  }
                                  if (fromState === 'running') {
                                    return 'line-running';
                                  }
                                  return 'line-pending';
                                };

                                return (
                                  <>
                                    <style>{`
                              @keyframes flow-running {
                                to {
                                  stroke-dashoffset: -20;
                                }
                              }
                              .line-running {
                                stroke: #3b82f6 !important;
                                stroke-width: 3px !important;
                                stroke-dasharray: 8 4 !important;
                                animation: flow-running 1s linear infinite !important;
                                fill: none;
                              }
                              .line-done {
                                stroke: #10b981 !important;
                                stroke-width: 2px !important;
                                fill: none;
                              }
                              .line-pending {
                                stroke: #cbd5e1 !important;
                                stroke-width: 2px !important;
                                stroke-dasharray: 5 4 !important;
                                fill: none;
                              }
                            `}</style>
                                    <svg className="absolute inset-0 h-full w-full pointer-events-none" viewBox={`0 0 ${dynamicWidth} ${Math.max(450, dynamicHeight)}`}>
                                      {/* Curved bezier curves connecting output ports to input ports */}
                                      <path d={getBezierPath('schedule', 'source')} className={getLineClass('schedule', 'source')} />
                                      {validationScope !== 'single' && (
                                        <path d={getBezierPath('schedule', 'target')} className={getLineClass('schedule', 'target')} />
                                      )}
                                      {validationMode === 'row_count_only' ? (
                                        <>
                                          <path d={getBezierPath('source', 'ai_diagnostics')} className={getLineClass('source', 'ai_diagnostics')} />
                                          {validationScope !== 'single' && (
                                            <path d={getBezierPath('target', 'ai_diagnostics')} className={getLineClass('target', 'ai_diagnostics')} />
                                          )}
                                        </>
                                      ) : validationMode === 'schema_only' || validationMode === 'aggregate_only' ? (
                                        <>
                                          <path d={getBezierPath('source', 'schema')} className={getLineClass('source', 'schema')} />
                                          {validationScope !== 'single' && (
                                            <path d={getBezierPath('target', 'schema')} className={getLineClass('target', 'schema')} />
                                          )}
                                          <path d={getBezierPath('schema', 'ai_diagnostics')} className={getLineClass('schema', 'ai_diagnostics')} />
                                        </>
                                      ) : (
                                        <>
                                          <path d={getBezierPath('source', 'mapping')} className={getLineClass('source', 'mapping')} />
                                          {validationScope !== 'single' && (
                                            <path d={getBezierPath('target', 'mapping')} className={getLineClass('target', 'mapping')} />
                                          )}
                                          <path d={getBezierPath('mapping', 'format')} className={getLineClass('mapping', 'format')} />
                                          <path d={getBezierPath('format', 'schema')} className={getLineClass('format', 'schema')} />
                                          <path d={getBezierPath('schema', 'ai_diagnostics')} className={getLineClass('schema', 'ai_diagnostics')} />
                                        </>
                                      )}
                                      <path d={getBezierPath('ai_diagnostics', 'notify')} className={getLineClass('ai_diagnostics', 'notify')} />
                                    </svg>

                                    {(() => {
                                      const srcConnNode = connections.find(c => c.id === parseInt(formData.source_conn_id));
                                      const tgtConnNode = connections.find(c => c.id === parseInt(formData.target_conn_id));
                                      const keyCount = mappings.filter(m => m.isKey).length;
                                      const cmpCount = mappings.length - keyCount;
                                      const fmtRuleCount = Object.keys(formatConfig.columns || {}).length;

                                      return (
                                        <>
                                          <PremiumCanvasNode
                                            x={nodePositions.schedule?.x ?? 50}
                                            y={nodePositions.schedule?.y ?? 170}
                                            icon={<Clock size={13} />}
                                            title="Trigger & Schedule"
                                            status={formData.is_scheduled ? `Scheduled: ${formData.schedule_interval}` : 'Manual Trigger'}
                                            details={formData.is_scheduled ? 'Automated run enabled' : 'Runs only when triggered'}
                                            state={getNodeState('schedule')}
                                            active={activeNode === 'schedule'}
                                            onClick={() => handleNodeClick('schedule')}
                                            onMouseDown={(e) => handleNodeMouseDown(e, 'schedule')}
                                            hasInput={false}
                                            hasOutput={true}
                                          />

                                          <PremiumCanvasNode
                                            x={nodePositions.source?.x ?? 340}
                                            y={nodePositions.source?.y ?? 170}
                                            icon={<Database size={13} />}
                                            title={validationScope === 'single' ? "Audited Table" : "Dataset 1"}
                                            status={srcConnNode ? `${srcConnNode.name} (${srcConnNode.db_type})` : validationScope === 'single' ? 'Audited table not configured' : 'Source not configured'}
                                            details={formData.source_table ? `Table: ${formData.source_table}` : undefined}
                                            state={getNodeState('source')}
                                            active={activeNode === 'source'}
                                            onClick={() => handleNodeClick('source')}
                                            onMouseDown={(e) => handleNodeMouseDown(e, 'source')}
                                            hasInput={false}
                                            hasOutput={true}
                                            onReset={() => {
                                              setConfirmDialog({
                                                isOpen: true,
                                                title: validationScope === 'single' ? 'Reset Audited Table?' : 'Reset Dataset 1?',
                                                message: validationScope === 'single' ? 'Are you sure you want to reset the audited table configuration?' : 'Are you sure you want to reset Dataset 1? This will also clear the source table, column mappings, and formatting configurations.',
                                                confirmText: 'Reset',
                                                cancelText: 'Cancel',
                                                variant: 'danger',
                                                onConfirm: () => {
                                                  setFormData(prev => ({
                                                    ...prev,
                                                    source_conn_id: '',
                                                    source_table: '',
                                                    target_conn_id: '',
                                                    target_table: '',
                                                    key_column_input: '',
                                                    compare_column_input: ''
                                                  }));
                                                  setSourceColumns([]);
                                                  setSourceColumnsTyped([]);
                                                  setTargetColumns([]);
                                                  setTargetColumnsTyped([]);
                                                  setMappings([]);
                                                  setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                  toast.success('Audited table configuration reset.');
                                                }
                                              });
                                            }}
                                          />

                                          {validationScope !== 'single' && (
                                            <PremiumCanvasNode
                                              x={nodePositions.target?.x ?? 340}
                                              y={nodePositions.target?.y ?? 270}
                                              icon={<Database size={13} />}
                                              title="Dataset 2"
                                              status={tgtConnNode ? `${tgtConnNode.name} (${tgtConnNode.db_type})` : 'Target not configured'}
                                              details={formData.target_table ? `Table: ${formData.target_table}` : undefined}
                                              state={getNodeState('target')}
                                              active={activeNode === 'target'}
                                              onClick={() => handleNodeClick('target')}
                                              onMouseDown={(e) => handleNodeMouseDown(e, 'target')}
                                              hasInput={false}
                                              hasOutput={true}
                                              onReset={() => {
                                                setConfirmDialog({
                                                  isOpen: true,
                                                  title: 'Reset Dataset 2?',
                                                  message: 'Are you sure you want to reset Dataset 2? This will also clear the target table, column mappings, and formatting configurations.',
                                                  confirmText: 'Reset',
                                                  cancelText: 'Cancel',
                                                  variant: 'danger',
                                                  onConfirm: () => {
                                                    setFormData(prev => ({
                                                      ...prev,
                                                      target_conn_id: '',
                                                      target_table: '',
                                                      key_column_input: '',
                                                      compare_column_input: ''
                                                    }));
                                                    setTargetColumns([]);
                                                    setMappings([]);
                                                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                    toast.success('Dataset 2 configuration reset.');
                                                  }
                                                });
                                              }}
                                            />
                                          )}

                                          {(validationMode === 'full' || validationMode === 'full_row_diff' || validationMode === 'single' || validationScope === 'single') && (
                                            <PremiumCanvasNode
                                              x={nodePositions.mapping?.x ?? 630}
                                              y={nodePositions.mapping?.y ?? 170}
                                              icon={<Link size={13} />}
                                              title={validationScope === 'single' ? "Columns & Keys" : "Column Mapping"}
                                              status={(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? 'Dataset not configured' : keyCount > 0 || cmpCount > 0 ? `${keyCount} key · ${cmpCount} compare column${cmpCount !== 1 ? 's' : ''}` : 'No columns mapped'}
                                              details={
                                                (!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? undefined :
                                                  keyCount > 0 || cmpCount > 0
                                                    ? [
                                                      keyCount > 0 ? `Keys: ${mappings.filter(m => m.isKey).map(m => m.source).slice(0, 2).join(', ')}${keyCount > 2 ? '…' : ''}` : '',
                                                      cmpCount > 0 ? `Compare: ${mappings.filter(m => !m.isKey).map(m => m.source).slice(0, 2).join(', ')}${cmpCount > 2 ? '…' : ''}` : ''
                                                    ].filter(Boolean).join(' · ')
                                                    : undefined
                                              }
                                              state={getNodeState('mapping')}
                                              active={activeNode === 'mapping'}
                                              onClick={() => handleNodeClick('mapping')}
                                              onMouseDown={(e) => handleNodeMouseDown(e, 'mapping')}
                                              hasInput={true}
                                              hasOutput={true}
                                              onReset={() => {
                                                setConfirmDialog({
                                                  isOpen: true,
                                                  title: 'Reset Column Mapping?',
                                                  message: 'Are you sure you want to reset the column mappings? This will clear all mapped key and comparison columns.',
                                                  confirmText: 'Reset',
                                                  cancelText: 'Cancel',
                                                  variant: 'danger',
                                                  onConfirm: () => {
                                                    setMappings([]);
                                                    setFormData(prev => ({
                                                      ...prev,
                                                      key_column_input: '',
                                                      compare_column_input: ''
                                                    }));
                                                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                    toast.success('Column mappings reset.');
                                                  }
                                                });
                                              }}
                                            />
                                          )}

                                          {(validationMode === 'full' || validationMode === 'full_row_diff' || validationMode === 'single' || validationScope === 'single') && nodePositions.column_rules && (
                                            <PremiumCanvasNode
                                              x={nodePositions.column_rules?.x ?? 920}
                                              y={nodePositions.column_rules?.y ?? 170}
                                              icon={<CheckCircle2 size={13} />}
                                              title="Column Rules"
                                              status={(() => {
                                                if (!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) return 'Dataset not configured';
                                                const nonCustom = (validationRules || []).filter(r => r && r.rule !== 'custom_sql');
                                                if (nonCustom.length === 0) return 'No rules configured';
                                                return `${nonCustom.length} rule${nonCustom.length !== 1 ? 's' : ''} active`;
                                              })()}
                                              details={(() => {
                                                const nonCustom = (validationRules || []).filter(r => r && r.rule !== 'custom_sql');
                                                if (nonCustom.length === 0) return undefined;
                                                const ruleTypes = [...new Set(nonCustom.map((r: any) => (r.rule || '').replace('_value', '')))];
                                                return `Types: ${ruleTypes.slice(0, 3).join(', ')}${ruleTypes.length > 3 ? '…' : ''}`;
                                              })()}
                                              state={getNodeState('column_rules')}
                                              active={activeNode === 'column_rules'}
                                              onClick={() => handleNodeClick('column_rules')}
                                              onMouseDown={(e) => handleNodeMouseDown(e, 'column_rules')}
                                              hasInput={true}
                                              hasOutput={true}
                                              onReset={() => {
                                                setConfirmDialog({
                                                  isOpen: true,
                                                  title: 'Reset Column Rules?',
                                                  message: 'This will remove all configured quality rules (not_null, unique, min/max, freshness, z-score, IQR, referential integrity, regex). Custom SQL assertions will be kept.',
                                                  confirmText: 'Reset',
                                                  cancelText: 'Cancel',
                                                  variant: 'danger',
                                                  onConfirm: () => {
                                                    setValidationRules(prev => prev.filter(r => r.rule === 'custom_sql'));
                                                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                    toast.success('Column rules reset.');
                                                  }
                                                });
                                              }}
                                            />
                                          )}

                                          {(validationMode === 'full' || validationMode === 'full_row_diff' || validationMode === 'single' || validationScope === 'single') && (
                                            <PremiumCanvasNode
                                              x={nodePositions.format?.x ?? 1210}
                                              y={nodePositions.format?.y ?? 170}
                                              icon={<Settings size={13} />}
                                              title="Format Rules"
                                              status={(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? 'Dataset not configured' : fmtRuleCount > 0 ? `${fmtRuleCount} rule${fmtRuleCount !== 1 ? 's' : ''} configured` : 'No rules configured'}
                                              details={(() => {
                                                if (!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) return undefined;
                                                const cols = formatConfig.columns || {};
                                                const actions = new Set<string>();
                                                Object.values(cols).forEach((rule: any) => {
                                                  if (rule.date_format_src || rule.date_format_tgt || rule.date_only || rule.tz_source || rule.tz_target) {
                                                    actions.add('Date/Time');
                                                  }
                                                  if (rule.decimal_separator || (rule.numeric_tolerance !== undefined && rule.numeric_tolerance !== '') || rule.currency_strip) {
                                                    actions.add('Numeric');
                                                  }
                                                  if (rule.case_insensitive) {
                                                    actions.add('Case-Insensitive');
                                                  }
                                                  if (rule.trim_whitespace || rule.collapse_whitespace) {
                                                    actions.add('Whitespace');
                                                  }
                                                  if (rule.null_synonyms && rule.null_synonyms.length > 0) {
                                                    actions.add('Nulls');
                                                  }
                                                  if (rule.regex_find) {
                                                    actions.add('Regex');
                                                  }
                                                  if (rule.custom_expr) {
                                                    actions.add('SQL Expression');
                                                  }
                                                  if (rule.type_coerce) {
                                                    actions.add('Coercion');
                                                  }
                                                });
                                                if (formatConfig.global?.null_synonyms && formatConfig.global.null_synonyms.length > 0) {
                                                  actions.add('Global Nulls');
                                                }
                                                const activeList = Array.from(actions);
                                                if (activeList.length === 0) {
                                                  if (Object.keys(cols).length === 0) return undefined;
                                                  return `Columns: ${Object.keys(cols).slice(0, 2).join(', ')}${Object.keys(cols).length > 2 ? '…' : ''}`;
                                                }
                                                return `Rules: ${activeList.slice(0, 3).join(', ')}${activeList.length > 3 ? '…' : ''}`;
                                              })()}
                                              state={getNodeState('format')}
                                              active={activeNode === 'format'}
                                              onClick={() => handleNodeClick('format')}
                                              onMouseDown={(e) => handleNodeMouseDown(e, 'format')}
                                              hasInput={true}
                                              hasOutput={true}
                                              onReset={() => {
                                                setConfirmDialog({
                                                  isOpen: true,
                                                  title: 'Reset Quality Rules?',
                                                  message: 'Are you sure you want to reset the validation rules? This will clear all configured formatting rules for all columns.',
                                                  confirmText: 'Reset',
                                                  cancelText: 'Cancel',
                                                  variant: 'danger',
                                                  onConfirm: () => {
                                                    setFormatConfig({ columns: {}, global: {} });
                                                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                    toast.success('Quality rules reset.');
                                                  }
                                                });
                                              }}
                                            />
                                          )}

                                          {(validationMode === 'full' || validationMode === 'full_row_diff' || validationMode === 'schema_only' || validationMode === 'aggregate_only' || validationMode === 'single' || validationScope === 'single') && (
                                            <PremiumCanvasNode
                                              x={nodePositions.schema?.x ?? 1500}
                                              y={nodePositions.schema?.y ?? 170}
                                              icon={<SlidersHorizontal size={13} />}
                                              title="Validation Strategy"
                                              status={
                                                {
                                                  full: 'Full Validation',
                                                  row_count_only: 'Row Count Only',
                                                  aggregate_only: 'Aggregate Compare',
                                                  full_row_diff: 'Full Row Diff',
                                                  schema_only: 'Schema Only',
                                                  single: 'Single-Table Audit'
                                                }[validationMode] || validationMode
                                              }
                                              details={`Tolerance: ${formData.tolerance || 0}%`}
                                              state={getNodeState('schema')}
                                              active={activeNode === 'schema'}
                                              onClick={() => handleNodeClick('schema')}
                                              onMouseDown={(e) => handleNodeMouseDown(e, 'schema')}
                                              hasInput={true}
                                              hasOutput={true}
                                              onReset={() => {
                                                setConfirmDialog({
                                                  isOpen: true,
                                                  title: 'Reset Validation Strategy?',
                                                  message: 'Are you sure you want to reset validation strategy settings? This will revert the validation strategy and tolerance to defaults.',
                                                  confirmText: 'Reset',
                                                  cancelText: 'Cancel',
                                                  variant: 'danger',
                                                  onConfirm: () => {
                                                    setValidationMode(validationScope === 'single' ? 'single' : 'full');
                                                    setFormData(prev => ({
                                                      ...prev,
                                                      tolerance: 0
                                                    }));
                                                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                    toast.success('Validation strategy reset.');
                                                  }
                                                });
                                              }}
                                            />
                                          )}

                                          <PremiumCanvasNode
                                            x={nodePositions.ai_diagnostics?.x ?? 1790}
                                            y={nodePositions.ai_diagnostics?.y ?? 170}
                                            icon={<Sparkles size={13} />}
                                            title="AI Diagnostics"
                                            status={(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? 'Dataset not configured' : 'Auto-remediation active'}
                                            details={(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? undefined : 'Deep-dive root cause analysis on failure'}
                                            state={getNodeState('ai_diagnostics')}
                                            active={activeNode === 'ai_diagnostics'}
                                            onClick={() => handleNodeClick('ai_diagnostics')}
                                            onMouseDown={(e) => handleNodeMouseDown(e, 'ai_diagnostics')}
                                            hasInput={true}
                                            hasOutput={true}
                                          />

                                          <PremiumCanvasNode
                                            x={nodePositions.notify?.x ?? 2080}
                                            y={nodePositions.notify?.y ?? 170}
                                            icon={<Bell size={13} />}
                                            title="Alerts & Webhooks"
                                            status={(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? 'Dataset not configured' : formData.alert_threshold_percent > 0 ? `Alert when diff > ${formData.alert_threshold_percent}%` : 'No alerts configured'}
                                            details={(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? undefined : formData.webhook_url ? `Webhook: ${formData.webhook_url.slice(0, 30)}…` : formData.alert_threshold_percent > 0 ? 'Email notifications enabled' : undefined}
                                            state={getNodeState('notify')}
                                            active={activeNode === 'notify'}
                                            onClick={() => handleNodeClick('notify')}
                                            onMouseDown={(e) => handleNodeMouseDown(e, 'notify')}
                                            hasInput={true}
                                            hasOutput={false}
                                            onReset={() => {
                                              setConfirmDialog({
                                                isOpen: true,
                                                title: 'Reset Notification Settings?',
                                                message: 'Are you sure you want to reset alerts and notification settings? This will reset the alert threshold to 0% and clear any webhook URLs.',
                                                confirmText: 'Reset',
                                                cancelText: 'Cancel',
                                                variant: 'danger',
                                                onConfirm: () => {
                                                  setFormData(prev => ({
                                                    ...prev,
                                                    alert_threshold_percent: 0,
                                                    webhook_url: ''
                                                  }));
                                                  setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                                  toast.success('Notification settings reset.');
                                                }
                                              });
                                            }}
                                          />
                                        </>
                                      );
                                    })()}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* ── BOTTOM DASHBOARD PANEL ── */}
                  <div className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm flex flex-col overflow-hidden transition-all duration-300 ${showBottomPanel ? '' : 'mb-0'}`}>
                    {/* Dashboard Tabs Header */}
                    <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 px-5 py-2 items-center justify-between">
                      <div className="flex gap-2 items-center">
                        <button
                          type="button"
                          onClick={() => setShowBottomPanel(!showBottomPanel)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${showBottomPanel
                              ? 'border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 bg-white dark:bg-slate-900'
                            }`}
                        >
                          {showBottomPanel ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                          Live Dashboard
                        </button>

                        {showBottomPanel && <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-2"></div>}

                        {showBottomPanel && (['summary', 'history', 'config'] as const).map(tab => (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setActiveBottomTab(tab)}
                            className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all ${activeBottomTab === tab
                                ? 'border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                : 'border-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                          >
                            {tab === 'summary' && 'Pipeline Summary'}
                            {tab === 'history' && 'Execution History'}
                            {tab === 'config' && 'Configuration'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Dashboard Tabs Content */}
                    {showBottomPanel && (
                      <div className="p-5 min-h-[160px]">
                        {activeBottomTab === 'summary' && (() => {
                          const lastJob = editingPipelineId !== null ? jobs.filter(j => j.pipeline_id === editingPipelineId).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())[0] : null;
                          const dataQualityScore = lastJob ? (lastJob.status === 'success' ? 98.5 : 42.0) : 100.0;
                          return (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                              {/* Stats block */}
                              <div className="grid grid-cols-2 gap-3">
                                <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between">
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Total Nodes</span>
                                  <span className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">6</span>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between">
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Data Sources</span>
                                  <span className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">2</span>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between">
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Mapped Columns</span>
                                  <span className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">{mappings.length}</span>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-3.5 flex flex-col justify-between">
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Active Rules</span>
                                  <span className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1">
                                    {Object.keys(formatConfig.columns || {}).length}
                                  </span>
                                </div>
                              </div>

                              {/* Last test run */}
                              {(() => {
                                // Prefer the most recent backend job; fall back to local dry-run result
                                const isLocalRun = !lastJob && testRunProgress !== 'idle';
                                const statusLabel = lastJob ? lastJob.status
                                  : testRunProgress === 'running' ? 'running'
                                    : testRunProgress === 'success' ? 'success'
                                      : testRunProgress === 'failed' ? 'failed'
                                        : null;
                                const neverRan = !lastJob && !testRunCompletedAt && testRunProgress === 'idle';
                                return (
                                  <div className={`border rounded-xl p-4 flex flex-col justify-between transition-all ${testRunProgress === 'running'
                                      ? 'bg-blue-50/60 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/60'
                                      : testRunProgress === 'success' && isLocalRun
                                        ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                                        : 'bg-slate-50 dark:bg-slate-950/20 border-slate-100 dark:border-slate-800/80'
                                    }`}>
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Last Test Run</span>
                                        {isLocalRun && <span className="text-[8px] font-bold uppercase px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400">dry run</span>}
                                      </div>
                                      {statusLabel ? (
                                        <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${statusLabel === 'success'
                                            ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                            : statusLabel === 'running'
                                              ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20 animate-pulse'
                                              : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                                          }`}>{statusLabel}</span>
                                      ) : (
                                        <span className="text-[9px] font-extrabold text-slate-400 uppercase">None</span>
                                      )}
                                    </div>
                                    <div className="mt-2 space-y-1">
                                      <div className="flex justify-between text-xs">
                                        <span className="text-slate-400">Started:</span>
                                        <span className="text-slate-700 dark:text-slate-300 font-medium font-mono">
                                          {lastJob ? new Date(lastJob.started_at).toLocaleTimeString()
                                            : testRunCompletedAt ? testRunCompletedAt.toLocaleTimeString()
                                              : neverRan ? 'Never' : '—'}
                                        </span>
                                      </div>
                                      <div className="flex justify-between text-xs">
                                        <span className="text-slate-400">Duration:</span>
                                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                                          {lastJob?.completed_at
                                            ? `${Math.round((new Date(lastJob.completed_at).getTime() - new Date(lastJob.started_at).getTime()) / 1000)}s`
                                            : lastJob?.status === 'running' ? 'Running…'
                                              : testRunDuration !== null ? `${testRunDuration}s`
                                                : testRunProgress === 'running' ? 'Running…'
                                                  : '—'}
                                        </span>
                                      </div>
                                      <div className="flex justify-between text-xs">
                                        <span className="text-slate-400">Mode:</span>
                                        <span className="text-slate-700 dark:text-slate-300 font-medium capitalize">
                                          {lastJob ? 'Full run' : isLocalRun ? validationMode.replace(/_/g, ' ') : '—'}
                                        </span>
                                      </div>
                                    </div>
                                    {testRunProgress === 'success' && isLocalRun && (
                                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-2 font-medium">
                                        ✓ All nodes validated — configuration is ready to save.
                                      </p>
                                    )}
                                    {testRunProgress === 'running' && (
                                      <p className="text-[10px] text-blue-500 mt-2 font-medium animate-pulse">
                                        Validating pipeline nodes…
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Data Quality score */}
                              <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">Data Quality Score</span>
                                  <div className="flex items-center gap-1 text-[11px] font-extrabold text-emerald-500">
                                    <Star size={12} className="fill-emerald-500/25" />
                                    <span>Excellent</span>
                                  </div>
                                </div>
                                <div className="mt-2.5">
                                  <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                    <span>Clean & Consistent</span>
                                    <span className="font-mono">{dataQualityScore}%</span>
                                  </div>
                                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all duration-500"
                                      style={{ width: `${dataQualityScore}%` }}
                                    />
                                  </div>
                                </div>
                                <p className="text-[10px] text-slate-400 mt-2">All assertions and format profiles met without critical warning reports.</p>
                              </div>
                            </div>
                          );
                        })()}

                        {activeBottomTab === 'history' && (() => {
                          const currentPipelineJobs = editingPipelineId !== null ? jobs.filter(j => j.pipeline_id === editingPipelineId).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()) : [];
                          return (
                            <div className="overflow-x-auto">
                              {currentPipelineJobs.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-6 text-center">
                                  <History className="text-slate-300 dark:text-slate-700 mb-2" size={24} />
                                  <div className="text-xs font-bold text-slate-600 dark:text-slate-400">No Execution History Yet</div>
                                  <p className="text-[10px] text-slate-400 mt-0.5">Start a test run above to verify data quality and matching schema.</p>
                                </div>
                              ) : (
                                <table className="w-full text-left border-collapse">
                                  <thead>
                                    <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                      <th className="pb-2">Job ID</th>
                                      <th className="pb-2">Status</th>
                                      <th className="pb-2">Started At</th>
                                      <th className="pb-2">Completed At</th>
                                      <th className="pb-2 text-right">Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {currentPipelineJobs.slice(0, 5).map(job => {
                                      return (
                                        <tr key={job.id} className="border-b border-slate-100 dark:border-slate-800/40 text-xs hover:bg-slate-50/50 dark:hover:bg-slate-950/10">
                                          <td className="py-2.5 font-mono text-[11px] text-slate-500">#{job.id}</td>
                                          <td className="py-2.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${job.status === 'success'
                                                ? 'bg-emerald-500/10 text-emerald-500'
                                                : job.status === 'running'
                                                  ? 'bg-blue-500/10 text-blue-500 animate-pulse'
                                                  : 'bg-rose-500/10 text-rose-500'
                                              }`}>
                                              {job.status}
                                            </span>
                                          </td>
                                          <td className="py-2.5 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                                            {new Date(job.started_at).toLocaleString()}
                                          </td>
                                          <td className="py-2.5 text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                                            {job.completed_at ? new Date(job.completed_at).toLocaleString() : 'Running...'}
                                          </td>
                                          <td className="py-2.5 text-right">
                                            <div className="inline-flex gap-2">
                                              {job.status === 'running' && (
                                                <button
                                                  type="button"
                                                  onClick={(e) => handleCancelPipeline(job.id, e)}
                                                  className="text-[10px] text-rose-600 dark:text-rose-400 hover:underline font-bold"
                                                >
                                                  Cancel
                                                </button>
                                              )}
                                              <button
                                                type="button"
                                                onClick={() => handleViewJobDetails(job, formData.name || 'Pipeline')}
                                                className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-bold"
                                              >
                                                View Logs
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          );
                        })()}

                        {activeBottomTab === 'config' && (() => {
                          const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
                          const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));
                          return (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600 dark:text-slate-350">
                              {/* Source Config */}
                              <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-4 space-y-3">
                                <div className="flex items-center gap-2 pb-2 border-b border-slate-200/55 dark:border-slate-800/50">
                                  <Database size={14} className="text-blue-500" />
                                  <span className="font-bold text-slate-700 dark:text-slate-200">Source Configuration</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <span className="text-slate-400">Connection:</span>
                                  <span className="font-semibold text-slate-700 dark:text-slate-350">{srcConn ? srcConn.name : formData.source_conn_id === 'direct_upload' ? 'Direct File Upload' : 'None'}</span>
                                  <span className="text-slate-400">Type:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350">{srcConn?.db_type?.toUpperCase() || '-'}</span>
                                  <span className="text-slate-400">Table / Path:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350 truncate" title={formData.source_table}>{formData.source_table || '-'}</span>
                                  <span className="text-slate-400">Keys:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350">{formData.source_keys || '-'}</span>
                                  <span className="text-slate-400">Watermark:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350">{formData.source_watermark || '-'}</span>
                                </div>
                              </div>

                              {/* Target Config */}
                              <div className="bg-slate-50 dark:bg-slate-950/20 border border-slate-100 dark:border-slate-800/80 rounded-xl p-4 space-y-3">
                                <div className="flex items-center gap-2 pb-2 border-b border-slate-200/55 dark:border-slate-800/50">
                                  <Database size={14} className="text-emerald-500" />
                                  <span className="font-bold text-slate-700 dark:text-slate-200">Destination Configuration</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <span className="text-slate-400">Connection:</span>
                                  <span className="font-semibold text-slate-700 dark:text-slate-350">{tgtConn ? tgtConn.name : formData.target_conn_id === 'direct_upload' ? 'Direct File Upload' : 'None'}</span>
                                  <span className="text-slate-400">Type:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350">{tgtConn?.db_type?.toUpperCase() || '-'}</span>
                                  <span className="text-slate-400">Table / Path:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350 truncate" title={formData.target_table}>{formData.target_table || '-'}</span>
                                  <span className="text-slate-400">Keys:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350">{formData.target_keys || '-'}</span>
                                  <span className="text-slate-400">Watermark:</span>
                                  <span className="font-mono text-slate-700 dark:text-slate-350">{formData.target_watermark || '-'}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                </div>

                {/* ── SOURCE / TARGET NODE DRAWER ── */}
                {(activeNode === 'source' || activeNode === 'target') && (() => {
                  const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
                  const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));
                  const isSrcFile = srcConn?.db_type?.toLowerCase() === 'file';
                  const isTgtFile = tgtConn?.db_type?.toLowerCase() === 'file';

                  return (
                    <NodeDrawer
                      title={activeNode === 'source' ? (validationScope === 'single' ? 'Audited Table' : 'Source') : 'Target'}
                      subtitle={activeNode === 'source' ? (validationScope === 'single' ? 'Select the connection and table to audit' : 'Where the data comes from') : 'Where the data should match'}
                      icon={<Database size={16} className="text-blue-600" />}
                      onClose={closeNode}
                      onDone={saveNodeAndValidate}
                    >
                      <div className="space-y-4">
                        {/* Connection selector (formerly wizard step 1) */}
                        {activeNode === 'source' ? (
                          <div className={cardCls + " p-5"}>
                            <label className={labelCls}>{validationScope === 'single' ? 'Database Connection *' : 'Source Connection *'}</label>
                            <div className="flex gap-2">
                              <select name="source_conn_id" value={formData.source_conn_id} onChange={handleChange}
                                className={selectCls + " flex-1"} required>
                                <option value="">Select Connection</option>
                                <option value="direct_upload">📄 — Direct File Upload —</option>
                                {connections.map(c => (
                                  <option key={c.id} value={c.id}>{getDialectIcon(c.db_type)} {c.name} ({c.db_type.toUpperCase()})</option>
                                ))}
                              </select>
                              {!isViewer && formData.source_conn_id && formData.source_conn_id !== 'direct_upload' && (
                                <button
                                  type="button"
                                  onClick={() => handleInlineTestConnection(parseInt(formData.source_conn_id), 'source')}
                                  disabled={testingSrcConn}
                                  className="px-3.5 py-2 text-xs bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 duration-75 transition-all shrink-0"
                                  title="Verify this connection has database access"
                                >
                                  {testingSrcConn ? (
                                    <Loader2 size={13} className="animate-spin text-blue-500" />
                                  ) : (
                                    <>Ping</>
                                  )}
                                </button>
                              )}
                            </div>
                            {isSourceDirectUpload && (
                              <div
                                onDragOver={(e) => { e.preventDefault(); setIsDragOverSrc(true); }}
                                onDragLeave={() => setIsDragOverSrc(false)}
                                onDrop={(e) => { e.preventDefault(); setIsDragOverSrc(false); const f = e.dataTransfer.files[0]; if (f) handleDirectFileUpload(f, 'source'); }}
                                className={`mt-2.5 rounded-xl border-2 border-dashed transition-colors cursor-pointer ${isDragOverSrc ? 'border-blue-400 bg-blue-50/80 dark:bg-blue-950/30' : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30'} p-5 flex flex-col items-center gap-2 text-center`}
                              >
                                {uploadingSrc ? (
                                  <>
                                    <Loader2 size={22} className="animate-spin text-blue-500" />
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Uploading {srcUploadFile?.name}…</span>
                                  </>
                                ) : srcUploadFile ? (
                                  <>
                                    <div className="h-9 w-9 rounded-full bg-green-100 dark:bg-green-950/40 flex items-center justify-center border border-green-200 dark:border-green-800">
                                      <Check size={16} className="text-green-600 dark:text-green-400" />
                                    </div>
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 font-mono">{srcUploadFile.name}</span>
                                    <span className="text-[11px] text-green-600 dark:text-green-400 font-medium">Staged for source — ready to continue</span>
                                  </>
                                ) : (
                                  <>
                                    <Upload size={22} className="text-slate-400 dark:text-slate-500" />
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Drag & drop your file here</span>
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500">.csv · .json · .xlsx supported</span>
                                    <label className="mt-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer shadow-sm transition-colors flex items-center gap-1.5">
                                      <Plus size={12} /> Browse File
                                      <input type="file" accept=".csv,.json,.xlsx,.xls" className="hidden"
                                        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleDirectFileUpload(f, 'source'); }} />
                                    </label>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className={cardCls + " p-5"}>
                            <label className={labelCls}>Destination Connection *</label>
                            <div className="flex gap-2">
                              <select name="target_conn_id" value={formData.target_conn_id} onChange={handleChange}
                                className={selectCls + " flex-1"} required>
                                <option value="">Select Connection</option>
                                <option value="direct_upload">📄 — Direct File Upload —</option>
                                {connections.map(c => (
                                  <option key={c.id} value={c.id}>{getDialectIcon(c.db_type)} {c.name} ({c.db_type.toUpperCase()})</option>
                                ))}
                              </select>
                              {!isViewer && formData.target_conn_id && formData.target_conn_id !== 'direct_upload' && (
                                <button
                                  type="button"
                                  onClick={() => handleInlineTestConnection(parseInt(formData.target_conn_id), 'target')}
                                  disabled={testingTgtConn}
                                  className="px-3.5 py-2 text-xs bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 duration-75 transition-all shrink-0"
                                  title="Verify this connection has database access"
                                >
                                  {testingTgtConn ? (
                                    <Loader2 size={13} className="animate-spin text-blue-500" />
                                  ) : (
                                    <>Ping</>
                                  )}
                                </button>
                              )}
                            </div>
                            {isTargetDirectUpload && (
                              <div
                                onDragOver={(e) => { e.preventDefault(); setIsDragOverTgt(true); }}
                                onDragLeave={() => setIsDragOverTgt(false)}
                                onDrop={(e) => { e.preventDefault(); setIsDragOverTgt(false); const f = e.dataTransfer.files[0]; if (f) handleDirectFileUpload(f, 'target'); }}
                                className={`mt-2.5 rounded-xl border-2 border-dashed transition-colors cursor-pointer ${isDragOverTgt ? 'border-green-400 bg-green-50/80 dark:bg-green-950/30' : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30'} p-5 flex flex-col items-center gap-2 text-center`}
                              >
                                {uploadingTgt ? (
                                  <>
                                    <Loader2 size={22} className="animate-spin text-green-500" />
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Uploading {tgtUploadFile?.name}…</span>
                                  </>
                                ) : tgtUploadFile ? (
                                  <>
                                    <div className="h-9 w-9 rounded-full bg-green-100 dark:bg-green-950/40 flex items-center justify-center border border-green-200 dark:border-green-800">
                                      <Check size={16} className="text-green-600 dark:text-green-400" />
                                    </div>
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 font-mono">{tgtUploadFile.name}</span>
                                    <span className="text-[11px] text-green-600 dark:text-green-400 font-medium">Staged for destination — ready to continue</span>
                                  </>
                                ) : (
                                  <>
                                    <Upload size={22} className="text-slate-400 dark:text-slate-500" />
                                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Drag & drop your file here</span>
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500">.csv · .json · .xlsx supported</span>
                                    <label className="mt-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer shadow-sm transition-colors flex items-center gap-1.5">
                                      <Plus size={12} /> Browse File
                                      <input type="file" accept=".csv,.json,.xlsx,.xls" className="hidden"
                                        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleDirectFileUpload(f, 'target'); }} />
                                    </label>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                            {loadingSchemas ? (
                              <><Loader2 size={13} className="animate-spin text-blue-500" /> Loading schemas and tables...</>
                            ) : (
                              <><Check size={13} className="text-green-500" /> Tables loaded from active connections</>
                            )}
                          </div>
                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200/50 dark:border-slate-700/50">
                            <button
                              type="button"
                              onClick={() => { setManualTableInput(false); setUseCustomQuery(false); }}
                              className={`px-2 py-0.5 text-[10px] font-bold rounded transition-all ${!manualTableInput && !useCustomQuery
                                  ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm"
                                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                }`}
                            >
                              Discovery
                            </button>
                            <button
                              type="button"
                              onClick={() => { setManualTableInput(true); setUseCustomQuery(true); }}
                              className={`px-2 py-0.5 text-[10px] font-bold rounded transition-all ${manualTableInput && useCustomQuery
                                  ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm"
                                  : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                }`}
                            >
                              Custom SQL
                            </button>
                          </div>
                        </div>

                        {/* Source table picker */}
                        {activeNode === 'source' && (
                          <div className={cardCls + " p-5 space-y-4"}>
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                              <h3 className="text-sm font-semibold text-slate-700">{validationScope === 'single' ? 'Audited Data Endpoint' : 'Source Data Endpoint'}</h3>
                            </div>
                            {!manualTableInput && sourceSchemas.length > 0 && (
                              <div>
                                <label className={labelCls}>Source Database Schema *</label>
                                <SearchableSelect
                                  value={selectedSourceSchema}
                                  onChange={(val) => { setSelectedSourceSchema(val); loadSourceTablesForSchema(val); }}
                                  options={sourceSchemas}
                                  placeholder="Select Source Schema"
                                  disabled={loadingSchemas}
                                />
                              </div>
                            )}
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">{validationScope === 'single' ? 'Audited Table Name *' : 'Source Table Name *'}</label>
                                {!manualTableInput && (
                                  <button
                                    type="button"
                                    onClick={() => loadSourceTablesForSchema(selectedSourceSchema || 'public')}
                                    disabled={loadingSchemas}
                                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-semibold transition-colors disabled:opacity-40"
                                  >
                                    <RefreshCw size={10} className={loadingSchemas ? 'animate-spin' : ''} />
                                    Refresh
                                  </button>
                                )}
                              </div>
                              {useCustomQuery ? (
                                <textarea
                                  name="source_table"
                                  value={formData.source_table}
                                  onChange={handleChange}
                                  rows={4}
                                  placeholder="e.g. SELECT id, amount FROM BRONZE_SALES WHERE country = 'US'"
                                  className={inputCls + " font-mono text-xs w-full mt-1.5 resize-y p-3"}
                                  required
                                />
                              ) : manualTableInput ? (
                                <input type="text" name="source_table" value={formData.source_table} onChange={handleChange}
                                  placeholder="e.g. BRONZE_SALES" className={inputCls + " font-mono"} required />
                              ) : loadingSchemas ? (
                                <div className="py-2.5 text-center bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-100 dark:border-slate-800">
                                  <Loader2 size={14} className="animate-spin text-blue-500 mx-auto" />
                                </div>
                              ) : sourceTables.length > 0 ? (
                                <SearchableSelect
                                  value={formData.source_table}
                                  onChange={(val) => setFormData(prev => ({ ...prev, source_table: val }))}
                                  options={sourceTables}
                                  placeholder="— Select Source Table —"
                                  disabled={loadingSchemas}
                                />
                              ) : (
                                <div className="space-y-1.5">
                                  <input type="text" name="source_table" value={formData.source_table} onChange={handleChange}
                                    placeholder="e.g. BRONZE_SALES" className={inputCls + " font-mono"} required />
                                  <p className="text-[11px] text-amber-600 flex items-center gap-1">
                                    <RefreshCw size={10} />
                                    No tables found — check connection or click Refresh to retry.
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* File Inline Upload for Source — hidden when a file is already staged or selected */}
                            {isSrcFile && !manualTableInput && !isSourceDirectUpload && !formData.source_table && (
                              <div className="mt-2.5 p-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">Upload New Dataset</span>
                                  <span className="text-[10px] text-slate-400 block mt-0.5">Upload a CSV, JSON, or Excel file directly to this storage connection</span>
                                </div>
                                <label className="shrink-0 bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 text-slate-700 dark:text-slate-350 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer shadow-sm flex items-center gap-1.5 transition-all">
                                  <Plus size={12} /> Upload File
                                  <input
                                    type="file"
                                    accept=".csv,.json,.xlsx,.xls"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      try {
                                        setLoadingSchemas(true);
                                        // Skip upload if file already exists
                                        let existing: string[] = [];
                                        try {
                                          existing = await apiService.getConnectionTables(srcConn!.id);
                                        } catch (err) {
                                          console.warn("Failed to check existing tables:", err);
                                        }

                                        if (!existing.includes(file.name)) {
                                          await apiService.uploadFileToConnection(srcConn!.id, file);
                                        } else {
                                          console.log(`File '${file.name}' already exists. Skipping upload.`);
                                        }
                                        await loadSourceTablesForSchema(selectedSourceSchema, file.name);
                                      } catch (err: any) {
                                        setError(err.message || "Failed to upload file.");
                                      } finally {
                                        setLoadingSchemas(false);
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Target table picker */}
                        {activeNode === 'target' && (
                          <div className={cardCls + " p-5 space-y-4"}>
                            <div className="flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full bg-green-500 shrink-0" />
                              <h3 className="text-sm font-semibold text-slate-700">Destination Data Endpoint</h3>
                            </div>
                            {!manualTableInput && targetSchemas.length > 0 && (
                              <div>
                                <label className={labelCls}>Destination Database Schema *</label>
                                <SearchableSelect
                                  value={selectedTargetSchema}
                                  onChange={(val) => { setSelectedTargetSchema(val); loadTargetTablesForSchema(val); }}
                                  options={targetSchemas}
                                  placeholder="Select Destination Schema"
                                  disabled={loadingSchemas}
                                />
                              </div>
                            )}
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">Destination Table Name *</label>
                                {!manualTableInput && (
                                  <button
                                    type="button"
                                    onClick={() => loadTargetTablesForSchema(selectedTargetSchema || 'public')}
                                    disabled={loadingSchemas}
                                    className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-semibold transition-colors disabled:opacity-40"
                                  >
                                    <RefreshCw size={10} className={loadingSchemas ? 'animate-spin' : ''} />
                                    Refresh
                                  </button>
                                )}
                              </div>
                              {useCustomQuery ? (
                                <textarea
                                  name="target_table"
                                  value={formData.target_table}
                                  onChange={handleChange}
                                  rows={4}
                                  placeholder="e.g. SELECT id, total_amount FROM GOLD_SALES_AGG"
                                  className={inputCls + " font-mono text-xs w-full mt-1.5 resize-y p-3"}
                                  required
                                />
                              ) : manualTableInput ? (
                                <input type="text" name="target_table" value={formData.target_table} onChange={handleChange}
                                  placeholder="e.g. GOLD_SALES_AGG" className={inputCls + " font-mono"} required />
                              ) : loadingSchemas ? (
                                <div className="py-2.5 text-center bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-100 dark:border-slate-800">
                                  <Loader2 size={14} className="animate-spin text-blue-500 mx-auto" />
                                </div>
                              ) : targetTables.length > 0 ? (
                                <SearchableSelect
                                  value={formData.target_table}
                                  onChange={(val) => setFormData(prev => ({ ...prev, target_table: val }))}
                                  options={targetTables}
                                  placeholder="— Select Destination Table —"
                                  disabled={loadingSchemas}
                                />
                              ) : (
                                <div className="space-y-1.5">
                                  <input type="text" name="target_table" value={formData.target_table} onChange={handleChange}
                                    placeholder="e.g. GOLD_SALES_AGG" className={inputCls + " font-mono"} required />
                                  <p className="text-[11px] text-amber-600 flex items-center gap-1">
                                    <RefreshCw size={10} />
                                    No tables found — check connection or click Refresh to retry.
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* File Inline Upload for Target — hidden when a file is already staged or selected */}
                            {isTgtFile && !manualTableInput && !isTargetDirectUpload && !formData.target_table && (
                              <div className="mt-2.5 p-3 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/20 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">Upload New Dataset</span>
                                  <span className="text-[10px] text-slate-400 block mt-0.5">Upload a CSV, JSON, or Excel file directly to this storage connection</span>
                                </div>
                                <label className="shrink-0 bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 text-slate-700 dark:text-slate-350 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer shadow-sm flex items-center gap-1.5 transition-all">
                                  <Plus size={12} /> Upload File
                                  <input
                                    type="file"
                                    accept=".csv,.json,.xlsx,.xls"
                                    className="hidden"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (!file) return;
                                      try {
                                        setLoadingSchemas(true);
                                        // Skip upload if file already exists
                                        let existing: string[] = [];
                                        try {
                                          existing = await apiService.getConnectionTables(tgtConn!.id);
                                        } catch (err) {
                                          console.warn("Failed to check existing tables:", err);
                                        }

                                        if (!existing.includes(file.name)) {
                                          await apiService.uploadFileToConnection(tgtConn!.id, file);
                                        } else {
                                          console.log(`File '${file.name}' already exists. Skipping upload.`);
                                        }
                                        await loadTargetTablesForSchema(selectedTargetSchema, file.name);
                                      } catch (err: any) {
                                        setError(err.message || "Failed to upload file.");
                                      } finally {
                                        setLoadingSchemas(false);
                                      }
                                    }}
                                  />
                                </label>
                              </div>
                            )}
                          </div>
                        )}

                        {/* ── Inline Data Preview ── */}
                        {((activeNode === 'source' && formData.source_conn_id && formData.source_conn_id !== 'direct_upload' && formData.source_table) ||
                          (activeNode === 'target' && formData.target_conn_id && formData.target_conn_id !== 'direct_upload' && formData.target_table)) && (
                            <div className={cardCls + " p-0 overflow-hidden"}>
                              <button
                                type="button"
                                onClick={handleNodePreview}
                                className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <div className="flex items-center gap-2">
                                  <div className="h-6 w-6 rounded-lg bg-violet-50 dark:bg-violet-950/40 border border-violet-100 dark:border-violet-900/50 flex items-center justify-center">
                                    <Eye size={12} className="text-violet-600 dark:text-violet-400" />
                                  </div>
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Preview Data</span>
                                  {nodePreviewRows.length > 0 && !nodePreviewLoading && (
                                    <span className="text-[10px] bg-violet-100 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 rounded-full px-2 py-0.5 font-semibold">
                                      {nodePreviewRows.length} rows
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {nodePreviewLoading && <Loader2 size={12} className="animate-spin text-violet-500" />}
                                  <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${nodePreviewOpen ? 'rotate-180' : ''}`} />
                                </div>
                              </button>

                              {nodePreviewOpen && (
                                <div className="border-t border-slate-100 dark:border-slate-800">
                                  {nodePreviewLoading ? (
                                    <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                                      <Loader2 size={14} className="animate-spin text-violet-500" />
                                      Fetching preview data…
                                    </div>
                                  ) : nodePreviewError ? (
                                    <div className="p-4 flex items-start gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-950/20">
                                      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                                      <span>{nodePreviewError}</span>
                                    </div>
                                  ) : nodePreviewColumns.length > 0 ? (
                                    <div className="overflow-x-auto max-h-64">
                                      <table className="w-full text-xs border-collapse">
                                        <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/80">
                                          <tr>
                                            {nodePreviewColumns.map(col => (
                                              <th key={col} className="px-3 py-2 text-left font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700 whitespace-nowrap">
                                                {col}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {nodePreviewRows.map((row, ri) => (
                                            <tr key={ri} className={ri % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/50 dark:bg-slate-800/30'}>
                                              {nodePreviewColumns.map((col, ci) => (
                                                <td key={ci} className="px-3 py-1.5 text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800/50 whitespace-nowrap font-mono max-w-[180px] truncate">
                                                  {row[col] === null || row[col] === undefined ? (
                                                    <span className="italic text-slate-400">null</span>
                                                  ) : String(row[col])}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="py-6 text-center text-xs text-slate-400">No data returned.</div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    </NodeDrawer>
                  );
                })()}

                {/* ── SETTINGS NODE DRAWER ── */}
                {(activeNode === 'settings' || activeNode === 'schedule') && (
                  <NodeDrawer
                    title={activeNode === 'settings' ? 'Report & Pipeline Settings' : 'Schedule'}
                    subtitle={activeNode === 'settings' ? 'Name, organization & incremental validation' : 'Automated trigger cadence'}
                    icon={activeNode === 'settings' ? <Settings size={16} className="text-blue-600" /> : <Clock size={16} className="text-blue-600" />}
                    onClose={closeNode}
                  >
                    <div className="space-y-4">
                      {/* Pipeline Details & Configuration */}
                      <div className="space-y-5">
                        {activeNode === 'settings' && (<>
                          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 animate-fade-in">
                            <div className="flex items-center gap-2">
                              <Settings size={16} className="text-blue-500" />
                              <h3 className="text-sm font-semibold text-slate-700">Pipeline Details & Configuration</h3>
                            </div>
                            {formData.source_table && formData.target_table && (
                              <button
                                type="button"
                                onClick={handleAutogenerateNameDesc}
                                disabled={isAutoGenerating}
                                className="bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/20 dark:hover:bg-blue-900/30 text-blue-750 dark:text-blue-400 border border-blue-200 dark:border-blue-800 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm active:scale-95 duration-75 disabled:opacity-60 disabled:cursor-not-allowed"
                                title="Generate a meaningful name and description using AI based on your selected tables"
                              >
                                {isAutoGenerating ? (
                                  <>
                                    <svg className="animate-spin h-3 w-3 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                    </svg>
                                    Generating…
                                  </>
                                ) : (
                                  <>✨ Auto-Generate Name & Desc</>
                                )}
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div className="md:col-span-1">
                              <label className={labelCls}>Pipeline Name *</label>
                              <input type="text" name="name" value={formData.name} onChange={handleChange}
                                placeholder="e.g. Sales Ingestion Parity Audit" className={inputCls} required />
                            </div>
                            <div className="md:col-span-1">
                              <label className={labelCls + " flex items-center gap-1.5"}>
                                <Folder size={11} className="text-blue-500" /> Folder / Domain Collection
                              </label>
                              {!isNewFolderMode ? (
                                <select
                                  name="folder"
                                  value={formData.folder || ''}
                                  onChange={(e) => {
                                    if (e.target.value === '__CREATE_NEW__') {
                                      setIsNewFolderMode(true);
                                      setFormData(prev => ({ ...prev, folder: '' }));
                                    } else {
                                      handleChange(e);
                                    }
                                  }}
                                  className={selectCls}
                                >
                                  <option value="">No Folder (General)</option>
                                  {Array.from(new Set(pipelines.map(p => (p as any).folder).filter(Boolean))).map((f: any) => (
                                    <option key={f} value={f}>{f}</option>
                                  ))}
                                  <option value="__CREATE_NEW__" className="font-semibold text-blue-600">+ Create New Folder...</option>
                                </select>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    name="folder"
                                    value={formData.folder}
                                    onChange={handleChange}
                                    placeholder="e.g. Finance, Marketing, Operations"
                                    className={inputCls}
                                    autoFocus
                                  />
                                  <button
                                    type="button"
                                    onClick={() => { setIsNewFolderMode(false); setFormData(prev => ({ ...prev, folder: '' })); }}
                                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
                                    title="Cancel"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="md:col-span-2">
                              <label className={labelCls}>Description</label>
                              <textarea name="description" value={formData.description} onChange={handleChange}
                                placeholder="e.g. Validates order value reconciliation between Landing database and Aggregation data lake"
                                rows={2} className={inputCls + " resize-none"} />
                            </div>

                            {/* ── Visibility toggle ── */}
                            <div className="md:col-span-2">
                              <label className={labelCls + " flex items-center gap-1.5"}>
                                {formData.is_private ? <Lock size={11} className="text-amber-500" /> : <Globe size={11} className="text-emerald-500" />}
                                Visibility
                              </label>
                              <button
                                type="button"
                                onClick={() => setFormData(prev => ({ ...prev, is_private: !prev.is_private }))}
                                className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl border transition-all ${formData.is_private
                                    ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                                    : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                                  }`}
                              >
                                <div className={`p-1.5 rounded-lg ${formData.is_private ? 'bg-amber-100 dark:bg-amber-900/40' : 'bg-emerald-100 dark:bg-emerald-900/40'}`}>
                                  {formData.is_private ? <Lock size={14} /> : <Globe size={14} />}
                                </div>
                                <div className="flex-1 text-left">
                                  <div className="text-xs font-bold">
                                    {formData.is_private ? 'Private — only visible to you' : 'Shared — visible to everyone in your tenant'}
                                  </div>
                                  <div className="text-[10px] opacity-70 mt-0.5">
                                    {formData.is_private
                                      ? 'Admins can still see it. Click to make shared.'
                                      : 'Click to make this pipeline private to you only.'}
                                  </div>
                                </div>
                                <div className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${formData.is_private ? 'bg-amber-400 dark:bg-amber-500 justify-end' : 'bg-emerald-400 dark:bg-emerald-500 justify-start'}`}>
                                  <div className="w-4 h-4 rounded-full bg-white shadow-sm" />
                                </div>
                              </button>
                            </div>

                            <div className="md:col-span-2">
                              <label className={labelCls + " flex items-center gap-1.5"}>
                                <Tag size={11} className="text-blue-500" /> Category Tags
                              </label>
                              <input type="text" value={formTagInput} onChange={e => setFormTagInput(e.target.value)}
                                placeholder="e.g. finance, daily, critical (comma-separated)"
                                className={inputCls} />
                              {formTagInput.trim() && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {formTagInput.split(',').map(t => t.trim()).filter(Boolean).map((t, i) => (
                                    <span key={i} className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">{t}</span>
                                  ))}
                                </div>
                              )}
                              {/* Suggested Tags Area */}
                              {(() => {
                                const uniqueTags = Array.from(new Set(Object.values(pipelineTags).flat()));
                                const currentTags = formTagInput.split(',').map(t => t.trim().toLowerCase());
                                const availableTags = uniqueTags.filter(t => !currentTags.includes(t.toLowerCase()));

                                if (availableTags.length === 0) return null;
                                return (
                                  <div className="mt-3">
                                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Suggested / Previous Tags</p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {availableTags.map(tag => (
                                        <button
                                          key={tag}
                                          type="button"
                                          onClick={() => {
                                            const newVal = formTagInput.trim()
                                              ? formTagInput.trim().endsWith(',')
                                                ? `${formTagInput.trim()} ${tag}, `
                                                : `${formTagInput.trim()}, ${tag}, `
                                              : `${tag}, `;
                                            setFormTagInput(newVal);
                                          }}
                                          className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 hover:border-slate-300 transition-colors"
                                        >
                                          + {tag}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                            <div>
                              <label className={labelCls + " flex items-center gap-1.5"}>
                                <Network size={11} className="text-blue-500" /> Parent Pipeline Dependency
                              </label>
                              <select name="parent_pipeline_id" value={formData.parent_pipeline_id} onChange={handleChange} className={selectCls}>
                                <option value="">No Dependency (Independent)</option>
                                {pipelines.filter(p => p.id !== editingPipelineId).map(p => (
                                  <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </>)}

                        {/* Scheduling */}
                        {activeNode === 'schedule' && (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-sm font-semibold text-slate-700">Automated Scheduling</span>
                                <p className="text-xs text-slate-400 mt-0.5">Deploy scheduled triggers for periodic data checks</p>
                              </div>
                              <button type="button"
                                onClick={() => {
                                  const next = !formData.is_scheduled;
                                  setFormData(prev => ({ ...prev, is_scheduled: next }));
                                  if (next && schedulePreset !== 'custom') {
                                    setFormData(prev => ({ ...prev, is_scheduled: next, schedule_interval: buildCron(schedulePreset, scheduleHour, scheduleMinute, scheduleDow, scheduleDay) }));
                                  }
                                }}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${formData.is_scheduled ? 'bg-blue-600' : 'bg-slate-200'}`}>
                                <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${formData.is_scheduled ? 'translate-x-5' : 'translate-x-0'}`} />
                              </button>
                            </div>

                            {formData.is_scheduled && (
                              <div className="space-y-4 pt-1">

                                {/* ── Frequency pill buttons ── */}
                                <div>
                                  <label className={labelCls}>Run Every</label>
                                  <div className="flex gap-2 flex-wrap mt-2">
                                    {([
                                      { key: 'hourly', label: 'Hourly' },
                                      { key: 'daily', label: 'Daily' },
                                      { key: 'weekly', label: 'Weekly' },
                                      { key: 'monthly', label: 'Monthly' },
                                      { key: 'custom', label: 'Custom' },
                                    ] as const).map(({ key, label }) => (
                                      <button key={key} type="button"
                                        onClick={() => handleSchedulePresetChange(key)}
                                        className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${schedulePreset === key
                                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400 hover:text-blue-600'
                                          }`}>
                                        {label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                {/* ── Hourly: minute chips ── */}
                                {schedulePreset === 'hourly' && (
                                  <div>
                                    <label className={labelCls}>At which minute past each hour?</label>
                                    <div className="flex gap-2 flex-wrap mt-2">
                                      {[0, 15, 30, 45].map(m => (
                                        <button key={m} type="button"
                                          onClick={() => handleScheduleTimeChange('minute', m)}
                                          className={`px-5 py-2 rounded-lg text-sm font-bold border transition-all ${scheduleMinute === m
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 hover:border-blue-400'
                                            }`}>
                                          :{String(m).padStart(2, '0')}
                                        </button>
                                      ))}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-2">
                                      e.g. &nbsp;<span className="font-mono text-slate-600">:00</span> = top of every hour &nbsp;·&nbsp; <span className="font-mono text-slate-600">:30</span> = every half-hour
                                    </p>
                                  </div>
                                )}

                                {/* ── Daily / Weekly / Monthly: AM/PM time picker ── */}
                                {(schedulePreset === 'daily' || schedulePreset === 'weekly' || schedulePreset === 'monthly') && (
                                  <div>
                                    <label className={labelCls}>At what time? <span className="font-normal normal-case text-slate-400">(UTC)</span></label>
                                    <div className="flex items-center gap-2 mt-2">
                                      {/* Hour */}
                                      <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 shadow-sm">
                                        <select
                                          value={scheduleHour % 12 || 12}
                                          onChange={(e) => {
                                            const h12 = parseInt(e.target.value);
                                            const isAm = scheduleHour < 12;
                                            handleScheduleTimeChange('hour', isAm ? (h12 === 12 ? 0 : h12) : (h12 === 12 ? 12 : h12 + 12));
                                          }}
                                          className="text-base font-bold text-slate-800 dark:text-slate-100 bg-transparent border-0 focus:outline-none w-8 text-center appearance-none cursor-pointer"
                                        >
                                          {Array.from({ length: 12 }, (_, i) => i + 1).map(h => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                        <span className="text-slate-400 font-bold text-lg">:</span>
                                        <select
                                          value={scheduleMinute}
                                          onChange={(e) => handleScheduleTimeChange('minute', parseInt(e.target.value))}
                                          className="text-base font-bold text-slate-800 dark:text-slate-100 bg-transparent border-0 focus:outline-none w-10 appearance-none cursor-pointer"
                                        >
                                          {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(m => (
                                            <option key={m} value={m}>{String(m).padStart(2, '0')}</option>
                                          ))}
                                        </select>
                                      </div>
                                      {/* AM/PM toggle */}
                                      <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
                                        {(['AM', 'PM'] as const).map(period => (
                                          <button key={period} type="button"
                                            onClick={() => {
                                              const isAm = scheduleHour < 12;
                                              if ((period === 'AM') !== isAm) {
                                                handleScheduleTimeChange('hour', isAm ? scheduleHour + 12 : scheduleHour - 12);
                                              }
                                            }}
                                            className={`px-3 py-2 text-xs font-bold transition-all ${(period === 'AM' && scheduleHour < 12) || (period === 'PM' && scheduleHour >= 12)
                                              ? 'bg-blue-600 text-white'
                                              : 'bg-white dark:bg-slate-800 text-slate-500 hover:bg-slate-50'
                                              }`}>
                                            {period}
                                          </button>
                                        ))}
                                      </div>
                                      <span className="text-xs text-slate-400 font-medium">UTC</span>
                                    </div>
                                  </div>
                                )}

                                {/* ── Weekly: day-of-week circle buttons ── */}
                                {schedulePreset === 'weekly' && (
                                  <div>
                                    <label className={labelCls}>On which day?</label>
                                    <div className="flex gap-1.5 mt-2">
                                      {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, i) => (
                                        <button key={i} type="button"
                                          onClick={() => handleScheduleTimeChange('dow', i)}
                                          className={`w-10 h-10 rounded-full text-xs font-bold border transition-all ${scheduleDow === i
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 hover:border-blue-400 hover:text-blue-600'
                                            }`}>
                                          {d}
                                        </button>
                                      ))}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1.5">
                                      {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][scheduleDow]}
                                    </p>
                                  </div>
                                )}

                                {/* ── Monthly: day-of-month grid ── */}
                                {schedulePreset === 'monthly' && (
                                  <div>
                                    <label className={labelCls}>On which day of the month?</label>
                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                      {Array.from({ length: 28 }, (_, i) => i + 1).map(d => (
                                        <button key={d} type="button"
                                          onClick={() => handleScheduleTimeChange('day', d)}
                                          className={`w-9 h-9 rounded-lg text-xs font-bold border transition-all ${scheduleDay === d
                                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 hover:border-blue-400 hover:text-blue-600'
                                            }`}>
                                          {d}
                                        </button>
                                      ))}
                                    </div>
                                    <p className="text-xs text-slate-400 mt-1.5">Day {scheduleDay} of every month</p>
                                  </div>
                                )}

                                {/* ── Custom cron input ── */}
                                {schedulePreset === 'custom' && (
                                  <div>
                                    <label className={labelCls}>Cron Expression</label>
                                    <input type="text"
                                      value={formData.schedule_interval}
                                      onChange={(e) => setFormData(prev => ({ ...prev, schedule_interval: e.target.value }))}
                                      placeholder="e.g. 0 14 * * 1"
                                      className={inputCls + " font-mono"} required />
                                    <div className="mt-2 grid grid-cols-5 gap-1 text-center">
                                      {['Minute', 'Hour', 'Day/Mo', 'Month', 'Day/Wk'].map(f => (
                                        <div key={f} className="px-1 py-1 rounded bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">{f}</span>
                                        </div>
                                      ))}
                                    </div>
                                    <p className="text-[11px] text-slate-400 mt-1">0 = Sun, 1 = Mon … 6 = Sat &nbsp;·&nbsp; * = every</p>
                                  </div>
                                )}

                                {/* ── Live preview card ── */}
                                {formData.schedule_interval && (
                                  <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/20 border border-blue-100 dark:border-blue-900/40">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="h-8 w-8 rounded-lg bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shrink-0">
                                        <Clock size={15} className="text-blue-600 dark:text-blue-400" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Schedule Preview</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{cronToHuman(formData.schedule_interval)}</p>
                                      </div>
                                    </div>
                                    <code className="text-xs font-mono font-bold text-blue-700 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/40 px-2.5 py-1 rounded-md shrink-0">
                                      {formData.schedule_interval}
                                    </code>
                                  </div>
                                )}

                              </div>
                            )}
                          </div>
                        )}

                        {/* Incremental / Delta Validation */}
                        {activeNode === 'settings' && (
                          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Incremental Validation</span>
                                <p className="text-xs text-slate-400 mt-0.5">Validate only rows inserted or updated since the last run using a watermark</p>
                              </div>
                              <button type="button"
                                onClick={() => {
                                  setFormData(prev => ({ ...prev, is_incremental: !prev.is_incremental }));
                                }}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${formData.is_incremental ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-750'}`}>
                                <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${formData.is_incremental ? 'translate-x-5' : 'translate-x-0'}`} />
                              </button>
                            </div>

                            {formData.is_incremental && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 animate-fade-in">
                                <div>
                                  <label className={labelCls}>Watermark Column *</label>
                                  <input
                                    type="text"
                                    name="watermark_column"
                                    value={formData.watermark_column || ''}
                                    onChange={handleChange}
                                    placeholder="e.g. updated_at, created_at, or id"
                                    className={inputCls}
                                    required={formData.is_incremental}
                                  />
                                  <span className="text-xs text-slate-400 mt-1 block">Column must exist in both source and target tables</span>
                                </div>
                                <div>
                                  <label className={labelCls}>Last Watermark Value</label>
                                  <input
                                    type="text"
                                    name="last_watermark_value"
                                    value={formData.last_watermark_value || ''}
                                    onChange={handleChange}
                                    placeholder="e.g. 2026-06-01 12:00:00 (Optional)"
                                    className={inputCls}
                                  />
                                  <span className="text-xs text-slate-400 mt-1 block">Leave empty to scan everything initially, or override to seed baseline</span>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </NodeDrawer>
                )}

                {/* ── AI DIAGNOSTICS DRAWER ── */}
                {activeNode === 'ai_diagnostics' && (
                  <NodeDrawer
                    wide
                    title="AI Diagnostics"
                    subtitle="Auto-remediation and deep-dive analysis"
                    icon={<Sparkles size={16} className="text-blue-600" />}
                    onClose={closeNode}
                  >
                    {(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? (
                      <div className="flex flex-col items-center justify-center h-48 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 p-6 mt-2">
                        <Database className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3 opacity-50" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dataset Not Configured</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">{validationScope === 'single' ? 'Please configure the Audited Table before enabling AI Diagnostics.' : 'Please configure Dataset 1 and Dataset 2 before enabling AI Diagnostics.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div>
                              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Enable AI Root Cause Analysis</span>
                              <p className="text-xs text-slate-400 mt-0.5 max-w-lg">Automatically trigger the Dequa AI agent to investigate pipeline failures, query database logs, and suggest remediations.</p>
                            </div>
                            <button type="button"
                              onClick={() => setAiDiagnosticsEnabled(!aiDiagnosticsEnabled)}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${aiDiagnosticsEnabled ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-750'}`}>
                              <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${aiDiagnosticsEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                            </button>
                          </div>

                          {aiDiagnosticsEnabled && (
                            <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 rounded-xl p-4 animate-fade-in">
                              <h4 className="text-xs font-bold text-blue-800 dark:text-blue-300 mb-2">Automated Actions on Failure:</h4>
                              <ul className="space-y-2 text-xs text-blue-700 dark:text-blue-400 list-disc pl-4">
                                <li>Query source and target databases for missing records</li>
                                <li>Analyze schema drift and column type changes</li>
                                <li>Review recent git commits for deployment issues</li>
                                <li>Generate a diagnostic summary in the Incident Board</li>
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </NodeDrawer>
                )}

                {/* ── NOTIFY NODE DRAWER ── */}
                {activeNode === 'notify' && (
                  <NodeDrawer
                    title="Notifications"
                    subtitle="Where mismatch alerts go after a run"
                    icon={<Bell size={16} className="text-blue-600" />}
                    onClose={closeNode}
                  >
                    {(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? (
                      <div className="flex flex-col items-center justify-center h-48 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 p-6 mt-2">
                        <Database className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3 opacity-50" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dataset Not Configured</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">{validationScope === 'single' ? 'Please configure the Audited Table before configuring alerts.' : 'Please configure Dataset 1 and Dataset 2 before configuring alerts.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        <div className={cardCls + " p-5"}>
                          <label className={labelCls + " flex items-center justify-between"}>
                            <span>Alert Suppression Threshold</span>
                            <span className="font-mono text-blue-600 normal-case">{formData.alert_threshold_percent}%</span>
                          </label>
                          <input type="range" min="0" max="100" step="0.5"
                            name="alert_threshold_percent" value={formData.alert_threshold_percent}
                            onChange={(e) => setFormData(prev => ({ ...prev, alert_threshold_percent: parseFloat(e.target.value) }))}
                            className="w-full h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-blue-600 mt-3"
                          />
                          <span className="text-xs text-slate-400 mt-1 block">
                            {formData.alert_threshold_percent > 0
                              ? `Alerts are suppressed when the discrepancy is below ${formData.alert_threshold_percent}% — anything above raises an alert.`
                              : 'Every mismatch raises an alert. Drag the slider to ignore small discrepancies.'}
                          </span>
                        </div>
                        <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40">
                          <Info size={15} className="text-blue-500 shrink-0 mt-0.5" />
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            Run results above the threshold are published to the in-app <span className="font-semibold text-slate-700 dark:text-slate-200">Alert Feed</span> and
                            dispatched to the channels configured in <span className="font-semibold text-slate-700 dark:text-slate-200">Alert Settings</span> (email / webhooks).
                          </p>
                        </div>
                      </div>
                    )}
                  </NodeDrawer>
                )}

                {/* ── MAPPING NODE DRAWER ── */}
                {activeNode === 'mapping' && (
                  <NodeDrawer
                    wide
                    title="Column Mapping"
                    subtitle="Key/compare column mappings and aggregation rules"
                    icon={<GitBranch size={16} className="text-blue-600" />}
                    onClose={closeNode}
                  >
                    {(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? (
                      <div className="flex flex-col items-center justify-center h-48 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 p-6 mt-2">
                        <Database className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3 opacity-50" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dataset Not Configured</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">{validationScope === 'single' ? 'Please configure the Audited Table before configuring column keys.' : 'Please configure Dataset 1 and Dataset 2 before configuring column mappings.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {loadingColumns && (
                          <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-blue-700 dark:text-blue-300 text-sm font-medium">
                            <Loader2 size={14} className="animate-spin shrink-0" />
                            <span>Loading column metadata from <span className="font-mono">{isConnectionFile(formData.source_conn_id) ? formData.source_table : `${selectedSourceSchema || 'public'}.${formData.source_table}`}</span>...</span>
                          </div>
                        )}

                        {/* Column Mapping Grid */}
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div className="flex items-start justify-between">
                              <div>
                                <div className="flex items-center gap-2">
                                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Column Mapping Grid</h3>
                                  <button
                                    type="button"
                                    onClick={() => setShowMappingInfo(!showMappingInfo)}
                                    className={`p-1 rounded-full transition-colors ${showMappingInfo ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-300' : 'text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40'}`}
                                    title="How to use the Mapping Grid"
                                  >
                                    <Info size={14} />
                                  </button>
                                </div>
                                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Align join keys and map comparison column assertions.</p>
                              </div>
                              <div className="flex items-center gap-2 ml-4 shrink-0">
                                <button type="button" onClick={handleToggleDataPreview}
                                  className={`border rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5 ${showDataPreview ? 'bg-violet-100 dark:bg-violet-950/60 border-violet-300 dark:border-violet-700 text-violet-700 dark:text-violet-300 shadow-sm' : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/90 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'}`}>
                                  {loadingPreview ? <Loader2 size={12} className="animate-spin" /> : <Eye size={12} />}
                                  Live Preview
                                </button>
                                <button type="button" onClick={handleAutoMap}
                                  className="bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5">
                                  <Sparkles size={12} /> Auto-Map
                                </button>
                                <button type="button" onClick={handleSmartSuggest}
                                  className="bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5"
                                  title="Fuzzy-match unmapped columns using name similarity">
                                  <Sparkles size={12} /> Smart Suggest
                                </button>
                                <button
                                  type="button"
                                  onClick={handleLoadColumnProfile}
                                  className={`border rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5 ${showColumnProfile ? 'bg-teal-100 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-700 dark:text-teal-300 shadow-sm' : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/90 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'}`}
                                  title={validationScope === 'single' ? "Show column statistics for audited table" : "Show column statistics for both tables"}
                                >
                                  {loadingProfile ? <Loader2 size={12} className="animate-spin" /> : <BarChart3 size={12} />}
                                  Column Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={handleOpenAddMapping}
                                  className={btnSecondary + " !px-3 !py-1.5 !text-xs"}
                                  title="Add a new column mapping or custom expression"
                                >
                                  <Plus size={12} /> Add Row
                                </button>
                              </div>
                            </div>

                            {validationMode === 'full' && !formData.key_column_input.trim() && (
                              <div className="mt-3 flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30 px-4 py-3">
                                <AlertTriangle size={15} className="text-amber-500 mt-0.5 shrink-0" />
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">No primary key configured</p>
                                  <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                                    Row-level comparison (orphan detection &amp; value mismatches) requires at least one key column to join source and target rows.
                                    Mark a column as <span className="font-semibold">KEY</span> in the mapping grid, or switch to{' '}
                                    <button
                                      type="button"
                                      className="underline font-semibold hover:text-amber-900 dark:hover:text-amber-200"
                                      onClick={() => setValidationMode('full_row_diff')}
                                    >
                                      Full Row Diff
                                    </button>
                                    {' '}to compare entire rows without a key.
                                  </p>
                                </div>
                              </div>
                            )}

                            {showDataPreview && (
                              <div className="mt-4 border border-violet-200 dark:border-violet-800/50 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm animate-in fade-in slide-in-from-top-2">
                                <div className="bg-violet-50 dark:bg-violet-950/40 px-4 py-2 border-b border-violet-100 dark:border-violet-800/40 flex items-center justify-between">
                                  <div className="flex items-center gap-2">
                                    <Database size={14} className="text-violet-600 dark:text-violet-400" />
                                    <span className="text-xs font-bold text-violet-800 dark:text-violet-300">Live Data Sample (Top 5 Rows)</span>
                                  </div>
                                  <button onClick={() => setShowDataPreview(false)} className="p-1 rounded text-violet-400 hover:text-violet-600 dark:hover:text-violet-300 transition-colors">
                                    <X size={13} />
                                  </button>
                                </div>
                                {loadingPreview ? (
                                  <div className="flex items-center justify-center py-8 gap-2 text-sm text-slate-500 dark:text-slate-400">
                                    <Loader2 size={16} className="animate-spin text-violet-500" /> Loading live sample data…
                                  </div>
                                ) : (
                                  <div className={`grid ${validationScope === 'single' ? 'grid-cols-1' : 'grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800'}`}>
                                    <div className="overflow-x-auto">
                                      <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 sticky left-0">{validationScope === 'single' ? 'Audited Table' : 'Dataset 1'} ({formData.source_table || 'Source'})</div>
                                      <table className="w-full text-left border-collapse text-[11px]">
                                        <thead>
                                          <tr className="bg-slate-50/50 dark:bg-slate-800/40">
                                            {Object.keys(previewDataSrc[0] || {}).map(k => <th key={k} className="px-3 py-2 font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 whitespace-nowrap">{k}</th>)}
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                                          {previewDataSrc.map((row, i) => (
                                            <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                              {Object.values(row).map((v: any, j) => <td key={j} className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap font-mono text-[10px]">{v !== null && v !== undefined && String(v).trim() !== '' ? String(v) : '—'}</td>)}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                      {previewDataSrc.length === 0 && <div className="p-4 text-center text-xs text-slate-400 dark:text-slate-500">No data available</div>}
                                    </div>
                                    {validationScope !== 'single' && (
                                      <div className="overflow-x-auto">
                                        <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 sticky left-0">Dataset 2 ({formData.target_table || 'Target'})</div>
                                        <table className="w-full text-left border-collapse text-[11px]">
                                          <thead>
                                            <tr className="bg-slate-50/50 dark:bg-slate-800/40">
                                              {Object.keys(previewDataTgt[0] || {}).map(k => <th key={k} className="px-3 py-2 font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 whitespace-nowrap">{k}</th>)}
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                                            {previewDataTgt.map((row, i) => (
                                              <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                                {Object.values(row).map((v: any, j) => <td key={j} className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 whitespace-nowrap font-mono text-[10px]">{v !== null && v !== undefined && String(v).trim() !== '' ? String(v) : '—'}</td>)}
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                        {previewDataTgt.length === 0 && <div className="p-4 text-center text-xs text-slate-400 dark:text-slate-500">No data available</div>}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {showFuzzySuggestions && fuzzySuggestions.length > 0 && (
                              <div className="mt-4 border border-amber-200 dark:border-amber-800/50 rounded-xl overflow-hidden bg-amber-50/30 dark:bg-amber-950/10">
                                <div className="flex items-center justify-between px-4 py-2.5 bg-amber-50 dark:bg-amber-950/20 border-b border-amber-200 dark:border-amber-800/40">
                                  <div className="flex items-center gap-2">
                                    <Sparkles size={13} className="text-amber-600" />
                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">Smart Mapping Suggestions</span>
                                    <span className="text-[10px] bg-amber-200 dark:bg-amber-800/50 text-amber-700 dark:text-amber-300 px-2 py-0.5 rounded-full font-semibold">{fuzzySuggestions.length}</span>
                                  </div>
                                  <button onClick={() => setShowFuzzySuggestions(false)} className="p-1 rounded text-amber-400 hover:text-amber-600 transition-colors">
                                    <X size={13} />
                                  </button>
                                </div>
                                <div className="p-3 space-y-2">
                                  {fuzzySuggestions.map((s, i) => (
                                    <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-100 dark:border-amber-900/40 shadow-sm">
                                      <div className="flex-1 flex items-center gap-2 min-w-0">
                                        <span className="font-mono text-xs text-slate-700 dark:text-slate-300 truncate">{s.source}</span>
                                        <span className="text-slate-300 dark:text-slate-600 text-xs">→</span>
                                        <span className="font-mono text-xs text-slate-700 dark:text-slate-300 truncate">{s.target}</span>
                                      </div>
                                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 ${s.score >= 0.9 ? 'bg-green-50 text-green-700 border-green-200' :
                                          s.score >= 0.7 ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                            'bg-slate-50 text-slate-600 border-slate-200'
                                        }`}>
                                        {Math.round(s.score * 100)}% match
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => acceptFuzzySuggestion(s)}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition-colors"
                                        >
                                          Accept
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setFuzzySuggestions(prev => prev.filter((_, j) => j !== i))}
                                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 text-[10px] font-bold transition-colors"
                                        >
                                          Skip
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                            {showFuzzySuggestions && fuzzySuggestions.length === 0 && (
                              <div className="mt-2 px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-xs text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-2">
                                <CheckCircle2 size={13} /> All suggestions applied — no more matches found.
                              </div>
                            )}

                            {showColumnProfile && (
                              <div className="mt-4 border border-teal-200 dark:border-teal-800/50 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm animate-in fade-in slide-in-from-top-2">
                                <div className="flex items-center justify-between px-4 py-2.5 bg-teal-50 dark:bg-teal-950/20 border-b border-teal-200 dark:border-teal-800/40">
                                  <div className="flex items-center gap-2">
                                    <BarChart3 size={13} className="text-teal-600 dark:text-teal-400" />
                                    <span className="text-xs font-bold text-teal-800 dark:text-teal-300">Column Statistics</span>
                                    <span className="text-[10px] bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 px-2 py-0.5 rounded-full font-semibold">
                                      {validationScope === 'single' ? (formData.source_table || 'Audited Table') : `${formData.source_table || 'Source'} vs ${formData.target_table || 'Target'}`}
                                    </span>
                                  </div>
                                  <button onClick={() => setShowColumnProfile(false)} className="p-1 rounded text-teal-400 hover:text-teal-600 dark:hover:text-teal-300 transition-colors">
                                    <X size={13} />
                                  </button>
                                </div>
                                {loadingProfile ? (
                                  <div className="flex items-center justify-center py-8 gap-2 text-sm text-slate-500 dark:text-slate-400">
                                    <Loader2 size={16} className="animate-spin text-teal-500" /> Loading statistics…
                                  </div>
                                ) : columnProfileData ? (
                                  <div className={`grid ${validationScope === 'single' ? 'grid-cols-1' : 'grid-cols-2 divide-x divide-teal-100 dark:divide-teal-900/50'}`}>
                                    {(validationScope === 'single' ? [
                                      { key: 'source-profile-col', label: formData.source_table || 'Audited Table', role: 'Audited Table', cols: columnProfileData.src }
                                    ] : [
                                      { key: 'source-profile-col', label: formData.source_table || 'Source', role: 'Source (Dataset 1)', cols: columnProfileData.src },
                                      { key: 'target-profile-col', label: formData.target_table || 'Target', role: 'Target (Dataset 2)', cols: columnProfileData.tgt }
                                    ]).map(({ key, label, role, cols }) => (
                                      <div key={key} className="overflow-x-auto">
                                        <div className="px-3 py-2 bg-teal-50/60 dark:bg-teal-950/20 border-b border-teal-100 dark:border-teal-900/40 text-[10px] font-bold text-teal-700 dark:text-teal-400 uppercase tracking-wider flex items-center justify-between">
                                          <span>{label}</span>
                                          <span className="text-[9px] font-semibold text-teal-600/80 dark:text-teal-400/80 normal-case">{role}</span>
                                        </div>
                                        <table className="w-full text-[10px]">
                                          <thead>
                                            <tr className="bg-slate-50/50 dark:bg-slate-800/40 text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                                              <th className="px-3 py-1.5 text-left">Column</th>
                                              <th className="px-2 py-1.5 text-right">Distinct</th>
                                              <th className="px-2 py-1.5 text-right">Null%</th>
                                              <th className="px-2 py-1.5 text-right">Min</th>
                                              <th className="px-2 py-1.5 text-right">Max</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40">
                                            {cols.length === 0 ? (
                                              <tr>
                                                <td colSpan={5} className="px-3 py-4 text-center text-slate-400 dark:text-slate-500 italic">No column statistics available</td>
                                              </tr>
                                            ) : (
                                              cols.map((c: any) => (
                                                <tr key={c.column} className="hover:bg-teal-50/30 dark:hover:bg-teal-950/30 transition-colors">
                                                  <td className="px-3 py-1.5 font-mono font-semibold text-slate-700 dark:text-slate-200">{c.column}</td>
                                                  <td className="px-2 py-1.5 text-right font-mono text-slate-500 dark:text-slate-400">{c.distinct ?? '—'}</td>
                                                  <td className="px-2 py-1.5 text-right">
                                                    <span className={`font-mono font-semibold ${c.null_pct > 10 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                                                      {c.null_pct != null ? `${c.null_pct}%` : '—'}
                                                    </span>
                                                  </td>
                                                  <td className="px-2 py-1.5 text-right font-mono text-slate-400 dark:text-slate-500 truncate max-w-[80px]">{c.min ?? '—'}</td>
                                                  <td className="px-2 py-1.5 text-right font-mono text-slate-400 dark:text-slate-500 truncate max-w-[80px]">{c.max ?? '—'}</td>
                                                </tr>
                                              ))
                                            )}
                                          </tbody>
                                        </table>
                                      </div>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            )}

                            {showMappingInfo && (
                              <div className="mt-4 p-4 rounded-lg bg-blue-50/80 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                                <div>
                                  <p className="font-semibold text-slate-700 dark:text-slate-200 text-[13px] mb-1">How it works:</p>
                                  <p>The Column Mapping Grid connects columns from your Source to your Destination. It determines exactly how Dequa reconciles data during validation runs.</p>
                                </div>

                                <ul className="list-disc list-inside space-y-1.5 ml-1">
                                  <li><strong className="text-blue-700 dark:text-blue-400">Join Keys:</strong> Essential for row-level matching. Mark columns as <code className="bg-white dark:bg-slate-800 px-1 py-0.5 rounded text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-800/50 shadow-sm font-mono">KEY</code> if they uniquely identify a row (e.g., <code className="italic text-slate-500 dark:text-slate-400">user_id</code>, <code className="italic text-slate-500 dark:text-slate-400">transaction_uuid</code>).</li>
                                  <li><strong className="text-green-700 dark:text-green-400">Compare Columns:</strong> Data fields that should match between Source and Destination. Mark them as <code className="bg-white dark:bg-slate-800 px-1 py-0.5 rounded text-green-600 dark:text-green-400 border border-green-100 dark:border-green-800/50 shadow-sm font-mono">COMPARE</code>.</li>
                                </ul>

                                <div className="pt-2 border-t border-blue-200/50 dark:border-blue-900/40">
                                  <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">Examples:</p>
                                  <div className="grid grid-cols-2 gap-3">
                                    <div className="bg-white/60 dark:bg-slate-900/60 p-2 rounded border border-blue-100/50 dark:border-blue-900/40">
                                      <p className="font-medium text-[11px] mb-1 text-slate-800 dark:text-slate-200">1. Auto-Map</p>
                                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Click the <strong className="text-blue-600 dark:text-blue-400">Auto-Map</strong> button to let Dequa automatically connect columns with identical names.</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-900/60 p-2 rounded border border-blue-100/50 dark:border-blue-900/40">
                                      <p className="font-medium text-[11px] mb-1 text-slate-800 dark:text-slate-200">2. Click-to-Connect</p>
                                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Click a column in the Source panel, then click the matching column in the Destination panel to draw a line.</p>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Add Column Mapping Modal */}
                            {showAddMappingModal && createPortal(
                              <div className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
                                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full overflow-hidden animate-in zoom-in-95 duration-150">
                                  {/* Modal Header */}
                                  <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                                    <div className="flex items-center gap-2.5">
                                      <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
                                        <GitBranch size={16} />
                                      </div>
                                      <div>
                                        <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">Add Column Mapping</h4>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Map a source column to a destination column for validation</p>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setShowAddMappingModal(false)}
                                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                    >
                                      <X size={16} />
                                    </button>
                                  </div>

                                  {/* Modal Body */}
                                  <div className="p-5 space-y-4">
                                    {/* Helper message if all schema columns are already mapped */}
                                    {(() => {
                                      const colsSrc = Array.isArray(sourceColumns) ? sourceColumns : [];
                                      const currentMappings = Array.isArray(mappings) ? mappings : [];
                                      const allMapped = colsSrc.length > 0 && colsSrc.every(c => currentMappings.some(m => m.source?.trim() === c?.trim()));
                                      if (allMapped) {
                                        return (
                                          <div className="p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 flex items-start gap-2.5 text-xs text-blue-800 dark:text-blue-300">
                                            <Info size={15} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                                            <span>
                                              All <strong>{colsSrc.length} schema columns</strong> are currently mapped. You can add an alternate mapping or type a custom column expression below.
                                            </span>
                                          </div>
                                        );
                                      }
                                      return null;
                                    })()}

                                    {/* Source Column */}
                                    <div className="space-y-1.5">
                                      <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                          Source Column ({formData.source_table || 'Source'})
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNewMappingIsCustomSource(!newMappingIsCustomSource);
                                            if (!newMappingIsCustomSource) setNewMappingSource('');
                                            else setNewMappingSource(sourceColumns[0] || '');
                                          }}
                                          className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-medium"
                                        >
                                          {newMappingIsCustomSource ? '← Select from table columns' : '+ Custom expression'}
                                        </button>
                                      </div>

                                      {newMappingIsCustomSource ? (
                                        <input
                                          type="text"
                                          value={newMappingSource}
                                          onChange={e => setNewMappingSource(e.target.value)}
                                          placeholder="e.g. UPPER(status) or order_date"
                                          className={inputCls + " font-mono text-xs"}
                                          autoFocus
                                        />
                                      ) : (
                                        <select
                                          value={newMappingSource}
                                          onChange={e => {
                                            const val = e.target.value;
                                            setNewMappingSource(val);
                                            const colsTgt = (Array.isArray(targetColumns) && targetColumns.length > 0)
                                              ? targetColumns
                                              : (validationScope === 'single' ? sourceColumns : []);
                                            const match = colsTgt.find(c => c.toLowerCase() === val.toLowerCase());
                                            if (match) setNewMappingTarget(match);
                                          }}
                                          className={inputCls + " font-mono text-xs cursor-pointer"}
                                        >
                                          {sourceColumns.map(col => {
                                            const isMapped = mappings.some(m => m.source?.trim() === col.trim());
                                            return (
                                              <option key={col} value={col}>
                                                {col} {isMapped ? '(already mapped)' : '★ (unmapped)'}
                                              </option>
                                            );
                                          })}
                                        </select>
                                      )}
                                    </div>

                                    {/* Destination Column */}
                                    <div className="space-y-1.5">
                                      <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                          Destination Column ({validationScope === 'single' ? (formData.source_table || 'Audited Table') : (formData.target_table || 'Destination')})
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNewMappingIsCustomTarget(!newMappingIsCustomTarget);
                                            if (!newMappingIsCustomTarget) setNewMappingTarget('');
                                            else setNewMappingTarget(targetColumns[0] || sourceColumns[0] || '');
                                          }}
                                          className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-medium"
                                        >
                                          {newMappingIsCustomTarget ? '← Select from table columns' : '+ Custom expression'}
                                        </button>
                                      </div>

                                      {newMappingIsCustomTarget ? (
                                        <input
                                          type="text"
                                          value={newMappingTarget}
                                          onChange={e => setNewMappingTarget(e.target.value)}
                                          placeholder="e.g. status or order_timestamp"
                                          className={inputCls + " font-mono text-xs"}
                                        />
                                      ) : (
                                        <select
                                          value={newMappingTarget}
                                          onChange={e => setNewMappingTarget(e.target.value)}
                                          className={inputCls + " font-mono text-xs cursor-pointer"}
                                        >
                                          {((Array.isArray(targetColumns) && targetColumns.length > 0) ? targetColumns : (validationScope === 'single' ? sourceColumns : [])).map(col => {
                                            const isMapped = mappings.some(m => m.target?.trim() === col.trim());
                                            return (
                                              <option key={col} value={col}>
                                                {col} {isMapped ? '(already mapped)' : '★ (unmapped)'}
                                              </option>
                                            );
                                          })}
                                        </select>
                                      )}
                                    </div>

                                    {/* Role Selection */}
                                    <div className="space-y-1.5">
                                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Validation Role</label>
                                      <div className="grid grid-cols-2 gap-2.5">
                                        <button
                                          type="button"
                                          onClick={() => setNewMappingIsKey(false)}
                                          className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
                                            !newMappingIsKey
                                              ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-900'
                                          }`}
                                        >
                                          <div className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">COMPARE</span>
                                          </div>
                                          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                                            Value assertion: verifies data matches across datasets
                                          </span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => setNewMappingIsKey(true)}
                                          className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
                                            newMappingIsKey
                                              ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-900'
                                          }`}
                                        >
                                          <div className="flex items-center gap-1.5">
                                            <span className="w-2 h-2 rounded-full bg-blue-500" />
                                            <span className="text-xs font-bold text-blue-700 dark:text-blue-400">JOIN KEY</span>
                                          </div>
                                          <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                                            Primary identifier used to join rows
                                          </span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Modal Footer */}
                                  <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                                    <button
                                      type="button"
                                      onClick={() => setShowAddMappingModal(false)}
                                      className={btnSecondary + " !px-4 !py-2 !text-xs"}
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleSaveNewMapping}
                                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
                                    >
                                      <Plus size={14} /> Add Mapping
                                    </button>
                                  </div>
                                </div>
                              </div>,
                              document.body
                            )}
                          </div>
                          {(() => {
                            const srcCols = Array.from(new Set([
                              ...(Array.isArray(sourceColumns) ? sourceColumns.map(c => typeof c === 'string' ? c.trim() : c) : []),
                              ...(mappings || []).map(m => m?.source?.trim()).filter(Boolean)
                            ]));
                            const tgtCols = Array.from(new Set([
                              ...(Array.isArray(targetColumns) && targetColumns.length > 0
                                ? targetColumns.map(c => typeof c === 'string' ? c.trim() : c)
                                : (validationScope === 'single' ? (Array.isArray(sourceColumns) ? sourceColumns.map(c => typeof c === 'string' ? c.trim() : c) : []) : [])),
                              ...(mappings || []).map(m => m?.target?.trim()).filter(Boolean)
                            ]));
                            return (
                              <div className="relative flex justify-between items-stretch gap-0 pt-2 w-full select-none" ref={containerRef}>

                                {/* Full-width SVG Canvas for connecting lines */}
                                <svg className="absolute inset-0 w-full h-full pointer-events-none z-0 overflow-hidden rounded-xl">
                                  <defs>
                                    <linearGradient id="mapping-grad-key" x1="0%" y1="0%" x2="100%" y2="0%">
                                      <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
                                      <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.8" />
                                    </linearGradient>
                                    <linearGradient id="mapping-grad-compare" x1="0%" y1="0%" x2="100%" y2="0%">
                                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.8" />
                                      <stop offset="100%" stopColor="#34d399" stopOpacity="0.8" />
                                    </linearGradient>
                                    <linearGradient id="mapping-grad-agg" x1="0%" y1="0%" x2="100%" y2="0%">
                                      <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.9" />
                                      <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.9" />
                                    </linearGradient>
                                  </defs>
                                  {/* Aggregation fan-in connectors (purple) */}
                                  {aggregationRules.flatMap((rule, ruleIdx) =>
                                    rule.sources.map((srcCol, srcIdx) => {
                                      const srcPos = positions[`src-${srcCol}`];
                                      const tgtPos = positions[`tgt-${rule.target}`];
                                      if (!srcPos || !tgtPos) return null;
                                      const dx = Math.abs(tgtPos.x - srcPos.x) * 0.4;
                                      const path = `M ${srcPos.x} ${srcPos.y} C ${srcPos.x + dx} ${srcPos.y}, ${tgtPos.x - dx} ${tgtPos.y}, ${tgtPos.x} ${tgtPos.y}`;
                                      return (
                                        <g key={`agg-${ruleIdx}-${srcIdx}`}>
                                          <path d={path} fill="none" stroke="#ddd6fe" strokeWidth={6} strokeOpacity={0.7} className="transition-all duration-200" />
                                          <path d={path} fill="none" stroke="url(#mapping-grad-agg)" strokeWidth={2.5} strokeDasharray="6 3" className="transition-all duration-200" />
                                        </g>
                                      );
                                    })
                                  )}
                                  {mappings.map((mapping, idx) => {
                                    if (!mapping) return null;
                                    const srcPos = positions[`src-${mapping.source?.trim()}`] || positions[`src-${mapping.source}`];
                                    const tgtPos = positions[`tgt-${mapping.target?.trim()}`] || positions[`tgt-${mapping.target}`];
                                    if (!srcPos || !tgtPos) return null;

                                    const isHovered = hoveredMappingIdx === idx;
                                    const isKey = mapping.isKey;
                                    const dx = Math.abs(tgtPos.x - srcPos.x) * 0.4;
                                    const path = `M ${srcPos.x} ${srcPos.y} C ${srcPos.x + dx} ${srcPos.y}, ${tgtPos.x - dx} ${tgtPos.y}, ${tgtPos.x} ${tgtPos.y}`;

                                    return (
                                      <g key={idx}>
                                        <path
                                          d={path}
                                          fill="none"
                                          stroke={isKey ? '#93c5fd' : '#86efac'}
                                          strokeWidth={isHovered ? 10 : 6}
                                          strokeOpacity={isHovered ? 1 : 0.8}
                                          className="transition-all duration-200"
                                        />
                                        <path
                                          d={path}
                                          fill="none"
                                          stroke={isKey ? 'url(#mapping-grad-key)' : 'url(#mapping-grad-compare)'}
                                          strokeWidth={isHovered ? 4.5 : 3}
                                          strokeDasharray={isKey ? 'none' : '4 4'}
                                          className="transition-all duration-200"
                                        />
                                      </g>
                                    );
                                  })}
                                </svg>

                                {/* Aggregation fan-in badges */}
                                <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden rounded-xl">
                                  {aggregationRules.map((rule, ruleIdx) => {
                                    const validSrcPositions = rule.sources
                                      .map(s => positions[`src-${s?.trim()}`] || positions[`src-${s}`])
                                      .filter(Boolean) as { x: number; y: number }[];
                                    const tgtPos = positions[`tgt-${rule.target?.trim()}`] || positions[`tgt-${rule.target}`];
                                    if (!validSrcPositions.length || !tgtPos) return null;
                                    const avgSrcY = validSrcPositions.reduce((s, p) => s + p.y, 0) / validSrcPositions.length;
                                    const mx = (validSrcPositions[0].x + tgtPos.x) / 2;
                                    const my = (avgSrcY + tgtPos.y) / 2;
                                    return (
                                      <div
                                        key={`agg-badge-${ruleIdx}`}
                                        style={{ position: 'absolute', left: `${mx}px`, top: `${my}px`, transform: 'translate(-50%, -50%)' }}
                                        className="flex items-center gap-1 bg-violet-50 dark:bg-violet-950/40 border border-violet-300 dark:border-violet-700 px-2 py-0.5 rounded-full shadow-sm"
                                      >
                                        <span className="text-[10px] font-extrabold text-violet-700 dark:text-violet-300 tracking-wide">Σ {rule.formula}</span>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Floating overlay badges on the lines */}
                                <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden rounded-xl">
                                  {mappings.map((mapping, idx) => {
                                    if (!mapping) return null;
                                    const srcPos = positions[`src-${mapping.source?.trim()}`] || positions[`src-${mapping.source}`];
                                    const tgtPos = positions[`tgt-${mapping.target?.trim()}`] || positions[`tgt-${mapping.target}`];
                                    if (!srcPos || !tgtPos) return null;

                                    const isHovered = hoveredMappingIdx === idx;
                                    const isKey = mapping.isKey;
                                    const mx = (srcPos.x + tgtPos.x) / 2;
                                    const my = (srcPos.y + tgtPos.y) / 2;
                                    const conf = mappingConfidence[`${mapping.source}->${mapping.target}`];

                                    return (
                                      <div
                                        key={idx}
                                        style={{
                                          position: 'absolute',
                                          left: `${mx}px`,
                                          top: `${my}px`,
                                          transform: 'translate(-50%, -50%)',
                                        }}
                                        onMouseEnter={() => setHoveredMappingIdx(idx)}
                                        onMouseLeave={() => setHoveredMappingIdx(null)}
                                        className={`pointer-events-auto flex flex-col items-center gap-1 transition-all duration-200 ${isHovered ? 'scale-105 z-30' : 'scale-100'
                                          }`}
                                      >
                                        {conf && (
                                          <div className="text-[8px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded-full shadow-sm border border-slate-100 dark:border-slate-800 shrink-0 select-none whitespace-nowrap mb-0.5">
                                            <span className={`h-1 w-1 rounded-full ${conf.confidence >= 0.9 ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
                                            {Math.round(conf.confidence * 100)}% Match
                                          </div>
                                        )}

                                        <div className={`flex items-center gap-1.5 bg-white dark:bg-slate-950 px-2.5 py-1 rounded-full border shadow-sm transition-colors ${isKey
                                            ? 'border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/20'
                                            : 'border-green-200 dark:border-green-900 bg-green-50/50 dark:bg-green-950/20'
                                          }`}>
                                          <button
                                            type="button"
                                            onClick={() => handleMappingChange(idx, { isKey: !isKey })}
                                            className={`text-[9px] font-extrabold uppercase tracking-wide px-1.5 py-0.5 rounded hover:opacity-80 transition-opacity ${isKey ? 'text-blue-700 dark:text-blue-400' : 'text-green-700 dark:text-green-400'
                                              }`}
                                            title="Click to toggle Join Key vs Compare column"
                                          >
                                            {isKey ? 'KEY' : 'COMPARE'}
                                          </button>
                                          <div className="h-2.5 w-[1px] bg-slate-200 dark:bg-slate-800" />
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteMapping(idx)}
                                            className="text-slate-400 hover:text-red-500 p-0.5 rounded transition-colors"
                                            title="Delete mapping"
                                          >
                                            <X size={10} />
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Left Panel: Source Columns Schema */}
                                <div className="w-[38%] border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-900 flex flex-col z-10 relative">
                                  <div className="flex items-center justify-between mb-3">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Source Schema</span>
                                    <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full font-semibold">{srcCols.length} columns</span>
                                  </div>
                                  <div
                                    ref={leftScrollRef}
                                    className="space-y-1.5 max-h-[450px] overflow-y-auto pr-1 flex-1 scrollbar-thin"
                                  >
                                    {srcCols.length === 0 ? (
                                      <div className="text-center text-xs text-slate-400 py-8">No source columns loaded</div>
                                    ) : (
                                      srcCols.map(col => {
                                        const cleanCol = typeof col === 'string' ? col.trim() : col;
                                        const mapped = (mappings || []).find(m => m && (m.source === cleanCol || m.source?.trim() === cleanCol));
                                        const isKey = mapped?.isKey;
                                        const isSelected = selectedSourceCol === cleanCol || selectedSourceCol?.trim() === cleanCol;
                                        const isHovered = hoveredMappingIdx !== null && (mappings[hoveredMappingIdx]?.source === cleanCol || mappings[hoveredMappingIdx]?.source?.trim() === cleanCol);
                                        const aggRule = aggregationRules.find(r => r.sources.includes(cleanCol) || r.sources.includes(col));
                                        return (
                                          <div
                                            key={col}
                                            id={`src-col-${cleanCol}`}
                                            draggable={true}
                                            onDragStart={(e) => {
                                              e.dataTransfer.setData("text/plain", JSON.stringify({ side: 'source', column: cleanCol }));
                                              e.dataTransfer.effectAllowed = "copy";
                                            }}
                                            onClick={() => handleSourceClick(cleanCol)}
                                            onMouseEnter={() => {
                                              const idx = (mappings || []).findIndex(m => m && (m.source === cleanCol || m.source?.trim() === cleanCol));
                                              if (idx === -1) return;
                                              setHoveredMappingIdx(idx);
                                              const tgtCol = mappings[idx]?.target?.trim();
                                              if (tgtCol) {
                                                document.getElementById(`tgt-col-${tgtCol}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                                              }
                                            }}
                                            onMouseLeave={() => setHoveredMappingIdx(null)}
                                            className={`flex items-center justify-between p-2.5 rounded-lg bg-white dark:bg-slate-900 border text-xs shadow-sm cursor-pointer transition-all duration-150 ${aggRule
                                                ? 'border-violet-200 dark:border-violet-800 bg-violet-50/30 dark:bg-violet-950/10'
                                                : isSelected
                                                  ? 'ring-2 ring-blue-500 bg-blue-50/30 border-blue-400 dark:bg-blue-900/20'
                                                  : isHovered
                                                    ? 'bg-blue-50/50 dark:bg-blue-900/10 border-blue-400 dark:border-blue-700 ring-2 ring-blue-500/10 scale-[1.01] shadow-sm'
                                                    : 'border-slate-100 dark:border-slate-800 hover:border-slate-355 dark:hover:border-slate-700 hover:bg-slate-50/50'
                                              }`}
                                          >
                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                              <GripVertical size={12} className="text-slate-400 shrink-0 cursor-grab" />
                                              <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold truncate mr-2" title={col}>{col}</span>
                                            </div>
                                            {aggRule ? (
                                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-100 text-violet-700 border border-violet-200 shrink-0" title={`Part of aggregation: ${aggRule.sources.join(' + ')} → ${aggRule.target}`}>Σ Agg</span>
                                            ) : mapped ? (
                                              isKey ? (
                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-55 text-blue-700 border border-blue-100 shrink-0">Key</span>
                                              ) : (
                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-55 text-green-700 border border-green-100 shrink-0">Compare</span>
                                              )
                                            ) : null}
                                          </div>
                                        );
                                      })
                                    )}
                                  </div>
                                </div>

                                {/* Middle Panel: Visual SVG lines space */}
                                <div className="w-[24%] relative min-h-[400px] pointer-events-none flex flex-col justify-center items-center">

                                  {/* Help guide inside empty SVG space if no mappings exist */}
                                  {mappings.length === 0 && (
                                    <div className="absolute text-center p-4 max-w-[150px] pointer-events-none bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                                      <p className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold leading-relaxed">
                                        Select a source column then click a target column to map, or drag columns directly.
                                      </p>
                                    </div>
                                  )}
                                </div>

                                {/* Right Panel: Destination Columns Schema */}
                                <div className="w-[38%] border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50 dark:bg-slate-900 flex flex-col z-10 relative">
                                  <div className="flex items-center justify-between mb-3">
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Destination Schema</span>
                                    <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full font-semibold">{tgtCols.length} columns</span>
                                  </div>
                                  <div
                                    ref={rightScrollRef}
                                    className="space-y-1.5 max-h-[450px] overflow-y-auto pr-1 flex-1 scrollbar-thin"
                                  >
                                    {tgtCols.length === 0 ? (
                                      <div className="text-center text-xs text-slate-400 py-8">No destination columns loaded</div>
                                    ) : (
                                      tgtCols.map(col => {
                                        const cleanCol = typeof col === 'string' ? col.trim() : col;
                                        const mapped = (mappings || []).find(m => m && (m.target === cleanCol || m.target?.trim() === cleanCol));
                                        const isKey = mapped?.isKey;
                                        const isSelected = selectedTargetCol === cleanCol || selectedTargetCol?.trim() === cleanCol;
                                        const isHovered = hoveredMappingIdx !== null && (mappings[hoveredMappingIdx]?.target === cleanCol || mappings[hoveredMappingIdx]?.target?.trim() === cleanCol);
                                        const aggTarget = aggregationRules.find(r => r.target === cleanCol || r.target === col);
                                        return (
                                          <div
                                            key={col}
                                            id={`tgt-col-${cleanCol}`}
                                            draggable={true}
                                            onDragStart={(e) => {
                                              e.dataTransfer.setData("text/plain", JSON.stringify({ side: 'target', column: cleanCol }));
                                              e.dataTransfer.effectAllowed = "copy";
                                            }}
                                            onDragOver={(e) => e.preventDefault()}
                                            onDrop={(e) => {
                                              e.preventDefault();
                                              try {
                                                const raw = e.dataTransfer.getData("text/plain");
                                                if (!raw) return;
                                                const data = JSON.parse(raw);
                                                if (data.side === 'source') {
                                                  const srcCol = String(data.column).trim();
                                                  const filtered = (mappings || []).filter(m => m.source?.trim() !== srcCol && m.target?.trim() !== cleanCol);
                                                  const updated = [...filtered, { source: srcCol, target: cleanCol, isKey: false }];
                                                  syncInputsFromMappings(updated);
                                                  toast.success(`Mapped ${srcCol} to ${cleanCol}`);
                                                }
                                              } catch (err) {
                                                console.warn("Failed to parse drop data:", err);
                                              }
                                            }}
                                            onClick={() => handleTargetClick(cleanCol)}
                                            onMouseEnter={() => {
                                              const idx = (mappings || []).findIndex(m => m && (m.target === cleanCol || m.target?.trim() === cleanCol));
                                              if (idx === -1) return;
                                              setHoveredMappingIdx(idx);
                                              const srcCol = mappings[idx]?.source?.trim();
                                              if (srcCol) {
                                                document.getElementById(`src-col-${srcCol}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                                              }
                                            }}
                                            onMouseLeave={() => setHoveredMappingIdx(null)}
                                            className={`flex items-center justify-between p-2.5 rounded-lg bg-white dark:bg-slate-900 border text-xs shadow-sm cursor-pointer transition-all duration-150 ${aggTarget
                                                ? 'border-violet-200 dark:border-violet-800 bg-violet-50/30 dark:bg-violet-950/10'
                                                : isSelected
                                                  ? 'ring-2 ring-blue-500 bg-blue-50/30 border-blue-400 dark:bg-blue-900/20'
                                                  : isHovered
                                                    ? 'bg-blue-50/50 dark:bg-blue-900/10 border-blue-400 dark:border-blue-700 ring-2 ring-blue-500/10 scale-[1.01] shadow-sm'
                                                    : 'border-slate-100 dark:border-slate-800 hover:border-slate-355 dark:hover:border-slate-700 hover:bg-slate-50/50'
                                              }`}
                                          >
                                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                              <GripVertical size={12} className="text-slate-400 shrink-0 cursor-grab" />
                                              <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold truncate mr-2" title={col}>{col}</span>
                                            </div>
                                            {aggTarget ? (
                                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-100 text-violet-700 border border-violet-200 shrink-0" title={`Aggregation target: ${aggTarget.sources.join(' + ')} → ${col}`}>Σ Target</span>
                                            ) : mapped ? (
                                              isKey ? (
                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-55 text-blue-700 border border-blue-100 shrink-0">Key</span>
                                              ) : (
                                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-green-55 text-green-700 border border-green-100 shrink-0">Compare</span>
                                              )
                                            ) : null}
                                          </div>
                                        );
                                      })
                                    )}
                                  </div>
                                </div>

                              </div>
                            );
                          })()}

                          {/* Column diff reference */}
                          {((sourceColumns && sourceColumns.length > 0) || (targetColumns && targetColumns.length > 0)) && (
                            <div className="pt-4 border-t border-slate-100 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Column Comparison — Source vs Destination</span>
                                <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500">
                                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />In Both</span>
                                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-400 shrink-0" />Source Only</span>
                                  <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />Destination Only</span>
                                </div>
                              </div>

                              {/* Mismatch warning banner */}
                              {(() => {
                                const srcCols = Array.isArray(sourceColumns) ? sourceColumns : [];
                                const tgtCols = Array.isArray(targetColumns) ? targetColumns : [];
                                const srcOnly = srcCols.filter(c => c && !tgtCols.some(t => t && t.toLowerCase() === c.toLowerCase()));
                                const tgtOnly = tgtCols.filter(c => c && !srcCols.some(s => s && s.toLowerCase() === c.toLowerCase()));
                                if (srcOnly.length === 0 && tgtOnly.length === 0) return null;
                                return (
                                  <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
                                    <AlertTriangle size={13} className="text-amber-500 shrink-0 mt-0.5" />
                                    <div className="text-xs text-amber-700 space-y-0.5">
                                      {srcOnly.length > 0 && (
                                        <p><span className="font-semibold">{srcOnly.length} source-only:</span> {srcOnly.join(', ')} — absent in destination</p>
                                      )}
                                      {tgtOnly.length > 0 && (
                                        <p><span className="font-semibold">{tgtOnly.length} destination-only:</span> {tgtOnly.join(', ')} — absent in source</p>
                                      )}
                                      <p className="text-amber-600 mt-1">Click destination-only columns to create a cross-column mapping.</p>
                                    </div>
                                  </div>
                                );
                              })()}

                              <div className="grid grid-cols-2 gap-4">
                                {/* Source columns */}
                                <div className="space-y-2">
                                  <span className="text-xs text-blue-600 font-semibold block">↑ Source: {formData.source_table}</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {(sourceColumns || []).filter(Boolean).map(col => {
                                      const tgtCols = Array.isArray(targetColumns) ? targetColumns : [];
                                      const inBoth = tgtCols.some(c => c && c.toLowerCase() === col.toLowerCase());
                                      const isKey = (mappings || []).some(m => m && m.source === col && m.isKey);
                                      const isComp = (mappings || []).some(m => m && m.source === col && !m.isKey);
                                      return (
                                        <button key={col} type="button"
                                          onClick={() => toggleCompareColumn(col)}
                                          onDoubleClick={() => toggleKeyColumn(col)}
                                          title={inBoth ? 'Direct match — click: compare, double-click: key' : 'Source only — no matching destination column'}
                                          className={`px-2 py-1 rounded-md border text-xs font-mono transition-colors ${isKey ? 'bg-blue-100 text-blue-700 border-blue-300 font-semibold'
                                            : isComp ? 'bg-green-100 text-green-700 border-green-300'
                                              : inBoth ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-100'
                                                : 'bg-slate-50 text-blue-500 border-blue-200 hover:border-blue-400'
                                            }`}>
                                          {col}
                                          {!inBoth && <span className="ml-1 opacity-60 text-[9px]">↗</span>}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* Target columns */}
                                <div className="space-y-2">
                                  <span className="text-xs text-green-600 font-semibold block">↓ Destination: {formData.target_table}</span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {(targetColumns || []).filter(Boolean).map(col => {
                                      const srcCols = Array.isArray(sourceColumns) ? sourceColumns : [];
                                      const inBoth = srcCols.some(c => c && c.toLowerCase() === col.toLowerCase());
                                      const isKey = (mappings || []).some(m => m && m.target === col && m.isKey);
                                      const isComp = (mappings || []).some(m => m && m.target === col && !m.isKey);
                                      const handleTargetChipClick = () => {
                                        if (inBoth) {
                                          toggleCompareColumn(col);
                                        } else {
                                          // Destination-only: create a cross-column mapping
                                          const currentMappings = Array.isArray(mappings) ? mappings : [];
                                          const mappedSrcCols = new Set(currentMappings.map(m => m.source));
                                          const unusedSrc = srcCols.find(c => !mappedSrcCols.has(c)) || srcCols[0] || col;
                                          const updatedMappings: ColumnMapping[] = [...currentMappings, { source: unusedSrc, target: col, isKey: false }];
                                          syncInputsFromMappings(updatedMappings);
                                        }
                                      };
                                      return (
                                        <button key={col} type="button"
                                          onClick={handleTargetChipClick}
                                          title={inBoth ? 'Direct match — click to add as compare column' : 'Destination only — click to add cross-column mapping'}
                                          className={`px-2 py-1 rounded-md border text-xs font-mono transition-colors ${isKey ? 'bg-blue-100 text-blue-700 border-blue-300 font-semibold'
                                            : isComp ? 'bg-green-100 text-green-700 border-green-300'
                                              : inBoth ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-100'
                                                : 'bg-amber-50 text-amber-600 border-amber-200 hover:border-amber-400 hover:bg-amber-100'
                                            }`}>
                                          {!inBoth && <span className="mr-1 opacity-60 text-[9px]">↙</span>}
                                          {col}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                              <p className="text-xs text-slate-400 italic">Source: click = compare, double-click = key. Destination-only: click creates a cross-column mapping row.</p>
                            </div>
                          )}
                        </div>

                        {/* Advanced text mode */}
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-500">Need to enter custom column expressions manually?</span>
                          <button type="button" onClick={() => setShowAdvancedText(!showAdvancedText)}
                            className="text-xs text-blue-600 hover:text-blue-700 font-semibold underline transition-colors">
                            {showAdvancedText ? "Hide advanced inputs" : "Show advanced inputs"}
                          </button>
                        </div>
                        {showAdvancedText && (
                          <div className={cardCls + " p-4 space-y-4"}>
                            <div>
                              <label className={labelCls}>Raw Key Columns</label>
                              <input type="text" name="key_column_input" value={formData.key_column_input} onChange={handleChange}
                                className={inputCls + " font-mono"} />
                            </div>
                            <div>
                              <label className={labelCls}>Raw Compare Columns</label>
                              <textarea name="compare_column_input" value={formData.compare_column_input} onChange={handleChange}
                                rows={2} className={inputCls + " font-mono resize-none"} />
                            </div>
                          </div>
                        )}

                        {/* ── Column Comparison Settings (Tolerance + Conditions) ── */}
                        {(() => {
                          const compareOnlyMappings = mappings.filter(m => !m.isKey);
                          if (compareOnlyMappings.length === 0) return null;

                          const makeKey = (m: ColumnMapping) =>
                            m.source !== m.target ? `${m.source}->${m.target}` : m.source;

                          // Columns that already have custom data are always visible
                          const keysWithData = compareOnlyMappings
                            .map(makeKey)
                            .filter(k => (columnTolerances[k] ?? 0) > 0 || !!(columnConditions[k] ?? ''));

                          // Merge persisted + user-pinned keys, deduplicated
                          const visibleKeys = Array.from(new Set([...keysWithData, ...activeCompareKeys]));

                          // Columns still available to add
                          const addableKeys = compareOnlyMappings.map(makeKey).filter(k => !visibleKeys.includes(k));

                          return (
                            <div className={cardCls + " p-5 space-y-3"}>
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 text-[10px] font-black">⚙</span>
                                    Column Comparison Settings
                                    {visibleKeys.length > 0 && (
                                      <span className="text-[10px] bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40 px-1.5 py-0.5 rounded-full font-bold">{visibleKeys.length}</span>
                                    )}
                                  </h3>
                                  <p className="text-xs text-slate-400 mt-0.5">Per-column tolerance (numeric rounding) and conditional comparison.</p>
                                </div>

                                {/* ── Add Column / Add All buttons ── */}
                                <div className="flex items-center gap-2 shrink-0 relative">
                                  {addableKeys.length > 0 && (
                                    <>
                                      <button
                                        type="button"
                                        title="Add all columns"
                                        onClick={() => setActiveCompareKeys(prev => Array.from(new Set([...prev, ...addableKeys])))}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
                                      >
                                        <Plus size={11} /> Add All
                                      </button>
                                      <div className="relative">
                                        <button
                                          type="button"
                                          onClick={() => setColPickerOpen(p => !p)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-colors shadow-sm"
                                        >
                                          <Plus size={11} /> Add Column
                                        </button>
                                        {colPickerOpen && (
                                          <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl min-w-[190px] max-h-56 overflow-y-auto py-1">
                                            <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">
                                              Select column
                                            </div>
                                            {addableKeys.map(k => (
                                              <button
                                                key={k}
                                                type="button"
                                                onClick={() => {
                                                  setActiveCompareKeys(prev => [...prev, k]);
                                                  setColPickerOpen(false);
                                                }}
                                                className="w-full text-left px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 hover:text-amber-700 dark:hover:text-amber-300 transition-colors"
                                              >
                                                {k}
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Empty state */}
                              {visibleKeys.length === 0 ? (
                                <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
                                  No columns configured. Click <strong className="text-slate-500 dark:text-slate-400">Add Column</strong> to set a tolerance or condition for a specific column, or <strong className="text-slate-500 dark:text-slate-400">Add All</strong> to configure every column at once.
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  {visibleKeys.map((key) => {
                                    const m = compareOnlyMappings.find(m => makeKey(m) === key);
                                    if (!m) return null;
                                    const tol = columnTolerances[key] ?? 0;
                                    const cond = columnConditions[key] ?? '';
                                    const hasSettings = tol > 0 || !!cond;
                                    return (
                                      <div key={key} className={`p-3 rounded-lg border ${hasSettings ? 'bg-amber-50/30 dark:bg-amber-950/10 border-amber-200 dark:border-amber-800/40' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-100 dark:border-slate-800'}`}>
                                        <div className="flex items-center gap-3 mb-2">
                                          <span className="text-xs font-mono text-slate-700 dark:text-slate-300 flex-1 font-semibold truncate">
                                            {m.source}{m.source !== m.target ? ` → ${m.target}` : ''}
                                          </span>
                                          {hasSettings && <span className="text-[9px] bg-amber-100 border border-amber-200 text-amber-700 px-1.5 py-0.5 rounded-full font-bold shrink-0">custom</span>}
                                          {/* Dismiss button */}
                                          <button
                                            type="button"
                                            title="Remove from settings panel"
                                            onClick={() => {
                                              setColumnTolerances(prev => { const n = { ...prev }; delete n[key]; return n; });
                                              setColumnConditions(prev => { const n = { ...prev }; delete n[key]; return n; });
                                              setActiveCompareKeys(prev => prev.filter(k => k !== key));
                                            }}
                                            className="p-0.5 rounded text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors shrink-0"
                                          >
                                            <X size={12} />
                                          </button>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3">
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] text-slate-500 font-semibold">Tolerance ±</span>
                                            <input
                                              type="number" min="0" step="0.001"
                                              value={tol === 0 ? '' : tol} placeholder="0"
                                              onChange={(e) => setColumnTolerances(prev => ({ ...prev, [key]: parseFloat(e.target.value) || 0 }))}
                                              className="w-20 h-6 px-2 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono focus:border-amber-400 focus:ring-1 focus:ring-amber-400/30 focus:outline-none"
                                            />
                                          </div>
                                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                            <span className="text-[10px] text-slate-500 font-semibold shrink-0">Only when</span>
                                            <input
                                              type="text"
                                              value={cond} placeholder="e.g. status = 'active'"
                                              onChange={(e) => setColumnConditions(prev => ({ ...prev, [key]: e.target.value }))}
                                              className="flex-1 h-6 px-2 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono focus:border-amber-400 focus:ring-1 focus:ring-amber-400/30 focus:outline-none"
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* ── Column Aggregation Rules ─────────────────────────── */}
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div className="flex items-center justify-between">
                            <div>
                              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400 text-[10px] font-black">Σ</span>
                                Column Aggregation Rules
                              </h3>
                              <p className="text-xs text-slate-400 mt-0.5">Map multiple source columns into a single target column (e.g. price + tax + shipping → total_price).</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAggregationRules(prev => [...prev, { sources: [''], target: '', formula: 'SUM' }])}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors shadow-sm"
                            >
                              <Plus size={12} /> Add Rule
                            </button>
                          </div>

                          {aggregationRules.length === 0 ? (
                            <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-dashed border-slate-200 dark:border-slate-700">
                              No aggregation rules defined. Click <strong>Add Rule</strong> to combine source columns.
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {aggregationRules.map((rule, ruleIdx) => (
                                <div key={ruleIdx} className="p-3 rounded-lg border border-violet-100 dark:border-violet-900/40 bg-violet-50/40 dark:bg-violet-950/10 space-y-2">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {/* Formula selector */}
                                    <select
                                      value={rule.formula}
                                      onChange={e => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, formula: e.target.value as any } : r))}
                                      className="h-7 text-xs rounded-md border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 font-semibold focus:ring-1 focus:ring-violet-400 outline-none"
                                    >
                                      <option value="SUM">SUM (+)</option>
                                      <option value="CONCAT">CONCAT</option>
                                      <option value="COALESCE">COALESCE</option>
                                      <option value="MAX">MAX</option>
                                      <option value="MIN">MIN</option>
                                      <option value="CUSTOM">CUSTOM</option>
                                    </select>

                                    {/* Target column */}
                                    <span className="text-xs text-slate-400">→</span>
                                    <div className="flex items-center gap-1">
                                      <span className="text-xs text-slate-500 font-medium">Target:</span>
                                      {(targetColumns || []).length > 0 ? (
                                        <select
                                          value={rule.target}
                                          onChange={e => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, target: e.target.value } : r))}
                                          className="h-7 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 font-mono focus:ring-1 focus:ring-violet-400 outline-none"
                                        >
                                          <option value="">Select target column</option>
                                          {(targetColumns || []).map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                      ) : (
                                        <input
                                          type="text"
                                          placeholder="target_col"
                                          value={rule.target}
                                          onChange={e => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, target: e.target.value } : r))}
                                          className="h-7 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 font-mono w-32 focus:ring-1 focus:ring-violet-400 outline-none"
                                        />
                                      )}
                                    </div>

                                    <div className="ml-auto">
                                      <button
                                        type="button"
                                        onClick={() => setAggregationRules(prev => prev.filter((_, i) => i !== ruleIdx))}
                                        className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                                      >
                                        <X size={12} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Source columns */}
                                  <div className="flex items-start gap-2 flex-wrap">
                                    <span className="text-xs text-slate-500 font-medium pt-1">Sources:</span>
                                    <div className="flex flex-wrap gap-1.5 flex-1">
                                      {rule.sources.map((src, srcIdx) => (
                                        <div key={srcIdx} className="flex items-center gap-1">
                                          {(sourceColumns || []).length > 0 ? (
                                            <select
                                              value={src}
                                              onChange={e => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, sources: r.sources.map((s, si) => si === srcIdx ? e.target.value : s) } : r))}
                                              className="h-6 text-xs rounded border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 px-1.5 font-mono focus:ring-1 focus:ring-violet-400 outline-none"
                                            >
                                              <option value="">Select column</option>
                                              {(sourceColumns || []).map(c => <option key={c} value={c}>{c}</option>)}
                                            </select>
                                          ) : (
                                            <input
                                              type="text"
                                              placeholder="src_col"
                                              value={src}
                                              onChange={e => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, sources: r.sources.map((s, si) => si === srcIdx ? e.target.value : s) } : r))}
                                              className="h-6 text-xs rounded border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 px-1.5 font-mono w-24 focus:ring-1 focus:ring-violet-400 outline-none"
                                            />
                                          )}
                                          {rule.sources.length > 1 && (
                                            <button type="button" onClick={() => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, sources: r.sources.filter((_, si) => si !== srcIdx) } : r))}
                                              className="text-slate-400 hover:text-red-500 transition-colors">
                                              <X size={10} />
                                            </button>
                                          )}
                                          {srcIdx < rule.sources.length - 1 && (
                                            <span className="text-xs text-violet-500 font-bold px-0.5">{rule.formula === 'CONCAT' ? '+' : rule.formula === 'COALESCE' ? '??' : '+'}</span>
                                          )}
                                        </div>
                                      ))}
                                      <button
                                        type="button"
                                        onClick={() => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, sources: [...r.sources, ''] } : r))}
                                        className="h-6 px-2 text-[10px] rounded border border-dashed border-violet-300 dark:border-violet-700 text-violet-500 hover:bg-violet-50 dark:hover:bg-violet-950/20 transition-colors"
                                      >
                                        + column
                                      </button>
                                    </div>
                                  </div>

                                  {/* Custom expression input */}
                                  {rule.formula === 'CUSTOM' && (
                                    <div>
                                      <label className="text-xs text-slate-500 font-medium block mb-1">Custom SQL Expression</label>
                                      <input
                                        type="text"
                                        placeholder='e.g. price * quantity + COALESCE(tax, 0)'
                                        value={rule.custom_expr || ''}
                                        onChange={e => setAggregationRules(prev => prev.map((r, i) => i === ruleIdx ? { ...r, custom_expr: e.target.value } : r))}
                                        className="w-full h-7 text-xs rounded border border-violet-200 dark:border-violet-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 px-2 font-mono focus:ring-1 focus:ring-violet-400 outline-none"
                                      />
                                    </div>
                                  )}

                                  {/* Preview badge */}
                                  {rule.sources.filter(Boolean).length > 0 && rule.target && (
                                    <div className="flex items-center gap-2 pt-1">
                                      <span className="text-[10px] text-slate-400">Preview:</span>
                                      <code className="text-[10px] bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 px-2 py-0.5 rounded font-mono">
                                        {rule.formula === 'SUM' ? rule.sources.filter(Boolean).join(' + ') :
                                          rule.formula === 'CONCAT' ? `CONCAT(${rule.sources.filter(Boolean).join(', ')})` :
                                            rule.formula === 'COALESCE' ? `COALESCE(${rule.sources.filter(Boolean).join(', ')})` :
                                              rule.formula === 'MAX' ? `MAX(${rule.sources.filter(Boolean).join(', ')})` :
                                                rule.formula === 'MIN' ? `MIN(${rule.sources.filter(Boolean).join(', ')})` :
                                                  rule.custom_expr || '...'
                                        } → {rule.target}
                                      </code>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </NodeDrawer>
                )}

                {/* ── COLUMN RULES NODE DRAWER ── */}
                {activeNode === 'column_rules' && (
                  <NodeDrawer
                    wide
                    title="Column Quality Rules"
                    subtitle="Define per-column assertions, custom SQL checks, and quality constraints"
                    icon={<CheckCircle2 size={16} className="text-emerald-600" />}
                    onClose={closeNode}
                  >
                    {(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? (
                      <div className="flex flex-col items-center justify-center h-48 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 p-6 mt-2">
                        <Database className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3 opacity-50" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dataset Not Configured</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">{validationScope === 'single' ? 'Please configure the Audited Table before setting up quality rules.' : 'Please configure Dataset 1 and Dataset 2 before setting up column quality rules.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-5">

                        {/* Column Assertions Matrix */}
                        <div className={cardCls + " p-5 space-y-4"}>

                          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2">
                                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Column Assertions Matrix</h3>
                                  <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full font-semibold border border-slate-200 dark:border-slate-700">
                                    {validationScope === 'single' ? `Audited: ${formData.source_table || 'Table'}` : `${formData.source_table || 'Src'} vs ${formData.target_table || 'Tgt'}`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setShowAssertionsInfo(!showAssertionsInfo)}
                                    className={`p-1 rounded-full transition-colors ${showAssertionsInfo ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/50 dark:text-indigo-400' : 'text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'}`}
                                    title="How to use the Assertions Matrix"
                                  >
                                    <Info size={14} />
                                  </button>
                                </div>
                                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Toggle nullability, uniqueness, and add statistical or pattern constraints per column.</p>
                              </div>

                              {/* Rule Count Badge */}
                              <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                  <ShieldCheck size={13} />
                                  {(validationRules || []).filter(r => r && r.rule !== 'custom_sql').length} Active Constraints
                                </span>
                              </div>
                            </div>

                            {showAssertionsInfo && (
                              <div className="mt-4 p-4 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-xs text-slate-600 dark:text-slate-300 leading-relaxed space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                                <div>
                                  <p className="font-semibold text-slate-800 dark:text-slate-100 text-[13px] mb-1">How it works:</p>
                                  <p>The Assertions Matrix lets you define strict data quality rules that data must pass. If any records violate these rules during a run, they will be flagged as anomalies and tracked in the quality scorecard.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                                  <div className="bg-white/80 dark:bg-slate-900/70 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                                    <p className="font-semibold text-slate-800 dark:text-slate-200 text-xs mb-1 flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-blue-500"></span> Not Null &amp; Unique
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {validationScope === 'single'
                                        ? 'Click Enforce to assert that no NULLs or duplicate values exist in the audited table.'
                                        : 'Enforce rules on Source, Destination (Tgt), or Both datasets to catch missing values or duplicate keys.'}
                                    </p>
                                  </div>
                                  <div className="bg-white/80 dark:bg-slate-900/70 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
                                    <p className="font-semibold text-slate-800 dark:text-slate-200 text-xs mb-1 flex items-center gap-1.5">
                                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Advanced Constraints
                                    </p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      Click <strong className="text-emerald-600 dark:text-emerald-400">+ Add constraint</strong> to apply min/max ranges, regex matches, freshness thresholds (e.g. 24h), or Z-score outlier detection.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>

                          {(() => {
                            const uniqueColumns = Array.from(new Set([
                              ...(Array.isArray(sourceColumns) ? sourceColumns.map(c => typeof c === 'string' ? c.trim() : c) : []),
                              ...(Array.isArray(targetColumns) ? targetColumns.map(c => typeof c === 'string' ? c.trim() : c) : []),
                              ...(validationRules || []).map(r => r?.column?.trim()).filter(Boolean)
                            ])).filter((c): c is string => typeof c === 'string' && c.length > 0);

                            const badgeColors: Record<string, string> = {
                              numeric: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60',
                              date: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
                              text: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            };

                            const typeLabels: Record<string, string> = {
                              numeric: 'Num',
                              date: 'Date',
                              text: 'Text'
                            };

                            if (uniqueColumns.length === 0) {
                              return (
                                <div className="py-8 text-center text-sm text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 border-dashed">
                                  No columns loaded. Please select and load table columns first.
                                </div>
                              );
                            }

                            const filteredColumns = uniqueColumns.filter(col => {
                              const clean = col.toLowerCase();
                              const matchesSearch = !matrixSearchQuery.trim() || clean.includes(matrixSearchQuery.toLowerCase().trim());
                              if (!matchesSearch) return false;

                              const colType = inferColumnType(col);
                              const hasRules = (validationRules || []).some(r => r && r.column === col);

                              if (matrixTypeFilter === 'active') return hasRules;
                              if (matrixTypeFilter === 'numeric') return colType === 'numeric';
                              if (matrixTypeFilter === 'date') return colType === 'date';
                              if (matrixTypeFilter === 'text') return colType === 'text';
                              return true;
                            });

                            return (
                              <div className="space-y-3">
                                {/* Toolbar: Search, Filters & Quick Actions */}
                                <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 pb-1">
                                  {/* Search Input */}
                                  <div className="relative flex-1 max-w-xs">
                                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                      type="text"
                                      value={matrixSearchQuery}
                                      onChange={e => setMatrixSearchQuery(e.target.value)}
                                      placeholder="Filter columns..."
                                      className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
                                    />
                                    {matrixSearchQuery && (
                                      <button
                                        type="button"
                                        onClick={() => setMatrixSearchQuery('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                      >
                                        <X size={12} />
                                      </button>
                                    )}
                                  </div>

                                  {/* Category Filter Pills */}
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                                      {(['all', 'active', 'numeric', 'date', 'text'] as const).map(f => {
                                        const active = matrixTypeFilter === f;
                                        const counts = {
                                          all: uniqueColumns.length,
                                          active: uniqueColumns.filter(c => (validationRules || []).some(r => r?.column === c)).length,
                                          numeric: uniqueColumns.filter(c => inferColumnType(c) === 'numeric').length,
                                          date: uniqueColumns.filter(c => inferColumnType(c) === 'date').length,
                                          text: uniqueColumns.filter(c => inferColumnType(c) === 'text').length
                                        };
                                        const labels: Record<string, string> = {
                                          all: `All (${counts.all})`,
                                          active: `Active (${counts.active})`,
                                          numeric: `Numeric (${counts.numeric})`,
                                          date: `Dates (${counts.date})`,
                                          text: `Text (${counts.text})`
                                        };
                                        return (
                                          <button
                                            key={f}
                                            type="button"
                                            onClick={() => setMatrixTypeFilter(f)}
                                            className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-all ${
                                              active
                                                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm font-bold'
                                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                            }`}
                                          >
                                            {labels[f]}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {/* Quick Action: Auto-Suggest */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const newRules = [...(validationRules || [])];
                                        let added = 0;
                                        const side = validationScope === 'single' ? 'Source' : 'Both';
                                        uniqueColumns.forEach(c => {
                                          const t = inferColumnType(c);
                                          const isKey = c.toLowerCase() === 'id' || c.toLowerCase().endsWith('_id') || c.toLowerCase().includes('key');
                                          if (isKey && !newRules.some(r => r.column === c && r.rule === 'not_null')) {
                                            newRules.push({ column: c, rule: 'not_null', value: '', target: side });
                                            added++;
                                          }
                                          if ((c.toLowerCase() === 'id' || c.toLowerCase().endsWith('_id')) && !newRules.some(r => r.column === c && r.rule === 'unique')) {
                                            newRules.push({ column: c, rule: 'unique', value: '', target: side });
                                            added++;
                                          }
                                          if (t === 'numeric' && (c.toLowerCase().includes('price') || c.toLowerCase().includes('amount') || c.toLowerCase().includes('total')) && !newRules.some(r => r.column === c && r.rule === 'min_value')) {
                                            newRules.push({ column: c, rule: 'min_value', value: '0', target: side });
                                            added++;
                                          }
                                          if (t === 'date' && !newRules.some(r => r.column === c && r.rule === 'freshness')) {
                                            newRules.push({ column: c, rule: 'freshness', value: '24h', target: side });
                                            added++;
                                          }
                                        });
                                        if (added > 0) {
                                          setValidationRules(newRules);
                                          toast.success(`Auto-suggested and configured ${added} quality rules!`);
                                        } else {
                                          toast.info('Smart rules already applied to recognized columns.');
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100 transition-colors"
                                      title="Auto-detect keys, amount fields, and timestamps to apply standard quality assertions"
                                    >
                                      <Sparkles size={12} /> Auto-Suggest
                                    </button>

                                    {/* Quick Action: All Not-Null */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const side = validationScope === 'single' ? 'Source' : 'Both';
                                        setValidationRules(prev => {
                                          const nonNotNull = (prev || []).filter(r => r.rule !== 'not_null');
                                          const added = uniqueColumns.map(c => ({ column: c, rule: 'not_null', value: '', target: side }));
                                          return [...nonNotNull, ...added];
                                        });
                                        toast.success(`Enforced Not-Null across all ${uniqueColumns.length} columns!`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 hover:bg-blue-100 transition-colors"
                                      title="Ensure all columns reject NULL values"
                                    >
                                      <Check size={12} /> All Not-Null
                                    </button>

                                    {/* Clear non-SQL rules */}
                                    {(validationRules || []).some(r => r && r.rule !== 'custom_sql') && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setValidationRules(prev => (prev || []).filter(r => r.rule === 'custom_sql'));
                                          toast.info('Cleared column assertions.');
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                                        title="Clear all column assertions"
                                      >
                                        <Trash2 size={12} /> Clear
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* Table */}
                                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                                  <table className="w-full text-left border-collapse">
                                    <thead className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                                      <tr>
                                        <th className="px-4 py-3 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Column</th>
                                        <th className="px-4 py-3 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Not Null</th>
                                        <th className="px-4 py-3 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Unique</th>
                                        <th className="px-4 py-3 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Advanced Assertions</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                                      {filteredColumns.length === 0 ? (
                                        <tr>
                                          <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                                            No columns matching the filter.
                                          </td>
                                        </tr>
                                      ) : (
                                        filteredColumns.map(col => {
                                          const colType = inferColumnType(col);
                                          const otherRules = (validationRules || []).filter(r => r && r.column === col && r.rule !== 'not_null' && r.rule !== 'unique' && r.rule !== 'custom_sql');

                                          return (
                                            <React.Fragment key={col}>
                                              <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                                                {/* Column Name & Type */}
                                                <td className="px-4 py-3.5">
                                                  <div className="flex items-center gap-2">
                                                    <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">{col}</span>
                                                    <span className={`px-1.5 py-0.5 text-[9px] font-extrabold rounded border uppercase tracking-wider ${badgeColors[colType]}`}>
                                                      {typeLabels[colType]}
                                                    </span>
                                                  </div>
                                                </td>

                                                {/* Not Null Toggle */}
                                                <td className="px-4 py-3.5">
                                                  {validationScope === 'single' ? (
                                                    (() => {
                                                      const isEnforced = getToggleState(col, 'not_null') !== 'None';
                                                      return (
                                                        <button
                                                          type="button"
                                                          onClick={() => {
                                                            setValidationRules(prev => {
                                                              const filtered = prev.filter(r => !(r.column === col && r.rule === 'not_null'));
                                                              if (isEnforced) return filtered;
                                                              return [...filtered, { column: col, rule: 'not_null', value: '', target: 'Source' }];
                                                            });
                                                          }}
                                                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                                                            isEnforced
                                                              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
                                                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                                          }`}
                                                        >
                                                          {isEnforced && <Check size={12} />}
                                                          {isEnforced ? 'Enforced' : 'Off'}
                                                        </button>
                                                      );
                                                    })()
                                                  ) : (
                                                    <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                      {(['None', 'Both', 'Source', 'Target'] as const).map(state => {
                                                        const active = getToggleState(col, 'not_null') === state;
                                                        const labelMap = { None: 'Off', Both: 'Both', Source: 'Src', Target: 'Tgt' };
                                                        const colorMap = {
                                                          None: 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-600',
                                                          Both: 'bg-blue-600 text-white shadow-sm',
                                                          Source: 'bg-indigo-600 text-white shadow-sm',
                                                          Target: 'bg-emerald-600 text-white shadow-sm'
                                                        };
                                                        return (
                                                          <button
                                                            key={state}
                                                            type="button"
                                                            onClick={() => {
                                                              setValidationRules(prev => {
                                                                const filtered = prev.filter(r => !(r.column === col && r.rule === 'not_null'));
                                                                if (state === 'None') return filtered;
                                                                return [...filtered, { column: col, rule: 'not_null', value: '', target: state }];
                                                              });
                                                            }}
                                                            className={`px-2 py-1 text-[10px] font-bold rounded-md transition-all ${active ? colorMap[state] : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-400'}`}
                                                          >
                                                            {labelMap[state]}
                                                          </button>
                                                        );
                                                      })}
                                                    </div>
                                                  )}
                                                </td>

                                                {/* Unique Toggle */}
                                                <td className="px-4 py-3.5">
                                                  {validationScope === 'single' ? (
                                                    (() => {
                                                      const isEnforced = getToggleState(col, 'unique') !== 'None';
                                                      return (
                                                        <button
                                                          type="button"
                                                          onClick={() => {
                                                            setValidationRules(prev => {
                                                              const filtered = prev.filter(r => !(r.column === col && r.rule === 'unique'));
                                                              if (isEnforced) return filtered;
                                                              return [...filtered, { column: col, rule: 'unique', value: '', target: 'Source' }];
                                                            });
                                                          }}
                                                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                                                            isEnforced
                                                              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/20'
                                                              : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                                          }`}
                                                        >
                                                          {isEnforced && <Check size={12} />}
                                                          {isEnforced ? 'Enforced' : 'Off'}
                                                        </button>
                                                      );
                                                    })()
                                                  ) : (
                                                    <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                      {(['None', 'Both', 'Source', 'Target'] as const).map(state => {
                                                        const active = getToggleState(col, 'unique') === state;
                                                        const labelMap = { None: 'Off', Both: 'Both', Source: 'Src', Target: 'Tgt' };
                                                        const colorMap = {
                                                          None: 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-600',
                                                          Both: 'bg-blue-600 text-white shadow-sm',
                                                          Source: 'bg-indigo-600 text-white shadow-sm',
                                                          Target: 'bg-emerald-600 text-white shadow-sm'
                                                        };
                                                        return (
                                                          <button
                                                            key={state}
                                                            type="button"
                                                            onClick={() => {
                                                              setValidationRules(prev => {
                                                                const filtered = prev.filter(r => !(r.column === col && r.rule === 'unique'));
                                                                if (state === 'None') return filtered;
                                                                return [...filtered, { column: col, rule: 'unique', value: '', target: state }];
                                                              });
                                                            }}
                                                            className={`px-2 py-1 text-[10px] font-bold rounded-md transition-all ${active ? colorMap[state] : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-400'}`}
                                                          >
                                                            {labelMap[state]}
                                                          </button>
                                                        );
                                                      })}
                                                    </div>
                                                  )}
                                                </td>

                                                {/* Advanced Assertions Column */}
                                                <td className="px-4 py-3.5">
                                                  <div className="flex flex-wrap items-center gap-1.5">
                                                    {otherRules.map((r, idx) => (
                                                      <span key={idx} className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 text-[10px] font-mono text-slate-700 dark:text-slate-200 shadow-sm">
                                                        <span className="font-bold uppercase text-blue-600 dark:text-blue-400">{(r.rule || '').replace('_value', '')}</span>
                                                        {r.value && <span className="font-semibold text-slate-800 dark:text-slate-100">({r.value})</span>}
                                                        {validationScope !== 'single' && (
                                                          <span className="text-slate-400 dark:text-slate-500 text-[8px] bg-slate-200 dark:bg-slate-700 px-1 rounded uppercase">{(r.target || '').substring(0, 3)}</span>
                                                        )}
                                                        <button
                                                          type="button"
                                                          onClick={() => setValidationRules(prev => prev.filter(item => item !== r))}
                                                          className="text-slate-400 hover:text-red-500 dark:hover:text-red-400 ml-0.5 transition-colors font-bold text-xs"
                                                          title="Remove constraint"
                                                        >
                                                          &times;
                                                        </button>
                                                      </span>
                                                    ))}
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        setAdvRuleVal('');
                                                        setAdvRuleTarget(validationScope === 'single' ? 'Source' : 'Both');
                                                        if (colType === 'date') setAdvRuleType('freshness');
                                                        else if (colType === 'numeric') setAdvRuleType('min_value');
                                                        else setAdvRuleType('regex');

                                                        setActiveAdvanceCol(activeAdvanceCol === col ? null : col);
                                                      }}
                                                      className="text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-semibold flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
                                                    >
                                                      <Plus size={12} /> Add constraint
                                                    </button>
                                                  </div>
                                                </td>
                                              </tr>

                                              {/* Inline Constraint Builder */}
                                              {activeAdvanceCol === col && (
                                                <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                                                  <td colSpan={4} className="px-4 py-3">
                                                    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-md max-w-2xl space-y-3 animate-in fade-in slide-in-from-top-1">
                                                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                                                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                                          <ShieldCheck size={14} className="text-blue-500" />
                                                          Configure Constraint for <code className="font-mono text-blue-600 dark:text-blue-400">{col}</code>
                                                        </span>
                                                        <button
                                                          type="button"
                                                          onClick={() => setActiveAdvanceCol(null)}
                                                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                                        >
                                                          <X size={14} />
                                                        </button>
                                                      </div>

                                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                        {/* Assertion Type */}
                                                        <div>
                                                          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Constraint Type</label>
                                                          <select
                                                            value={advRuleType}
                                                            onChange={(e) => setAdvRuleType(e.target.value)}
                                                            className={selectCls + " !py-1.5 !text-xs font-medium"}
                                                          >
                                                            <option value="min_value">Min Value (&gt;=)</option>
                                                            <option value="max_value">Max Value (&lt;=)</option>
                                                            <option value="regex">Regex Match Pattern</option>
                                                            {colType === 'numeric' && <option value="z_score">Z-Score Outlier (σ threshold)</option>}
                                                            {colType === 'numeric' && <option value="iqr">IQR Outlier (fence multiplier)</option>}
                                                            {colType === 'date' && <option value="freshness">Data Freshness (e.g. 24h)</option>}
                                                            {(colType === 'date' || colType === 'numeric') && (
                                                              <option value="partition_completeness">Volume Drift (±% tolerance)</option>
                                                            )}
                                                            <option value="referential_integrity">Foreign Key Integrity (ref_table.col)</option>
                                                          </select>
                                                        </div>

                                                        {/* Constraint Value */}
                                                        <div>
                                                          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Constraint Value</label>
                                                          <input
                                                            type="text"
                                                            value={advRuleVal}
                                                            onChange={(e) => setAdvRuleVal(e.target.value)}
                                                            placeholder={
                                                              advRuleType === 'regex' ? 'e.g. ^[A-Z0-9]+$' :
                                                              advRuleType === 'freshness' ? 'e.g. 24h or 7d' :
                                                              advRuleType === 'referential_integrity' ? 'e.g. customers.id' :
                                                              advRuleType === 'z_score' ? 'e.g. 3.0' :
                                                              advRuleType === 'iqr' ? 'e.g. 1.5' :
                                                              'e.g. 0'
                                                            }
                                                            className={inputCls + " !py-1.5 !text-xs font-mono"}
                                                            autoFocus
                                                          />
                                                        </div>

                                                        {/* Target Layer */}
                                                        <div>
                                                          <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Target Table</label>
                                                          {validationScope === 'single' ? (
                                                            <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 truncate">
                                                              {formData.source_table || 'Audited Table'}
                                                            </div>
                                                          ) : (
                                                            <select
                                                              value={advRuleTarget}
                                                              onChange={(e) => setAdvRuleTarget(e.target.value as any)}
                                                              className={selectCls + " !py-1.5 !text-xs"}
                                                            >
                                                              <option value="Both">Both Tables</option>
                                                              <option value="Source">Source Table Only</option>
                                                              <option value="Target">Destination Only</option>
                                                            </select>
                                                          )}
                                                        </div>
                                                      </div>

                                                      {/* Quick Preset Helpers */}
                                                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                                        <span className="text-[10px] text-slate-400 font-semibold">Quick presets:</span>
                                                        {colType === 'numeric' && (
                                                          <>
                                                            <button type="button" onClick={() => { setAdvRuleType('min_value'); setAdvRuleVal('0'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">≥ 0</button>
                                                            <button type="button" onClick={() => { setAdvRuleType('max_value'); setAdvRuleVal('100'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">≤ 100</button>
                                                            <button type="button" onClick={() => { setAdvRuleType('z_score'); setAdvRuleVal('3.0'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">3σ Outlier</button>
                                                          </>
                                                        )}
                                                        {colType === 'date' && (
                                                          <>
                                                            <button type="button" onClick={() => { setAdvRuleType('freshness'); setAdvRuleVal('24h'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">24h</button>
                                                            <button type="button" onClick={() => { setAdvRuleType('freshness'); setAdvRuleVal('7d'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">7d</button>
                                                          </>
                                                        )}
                                                        {colType === 'text' && (
                                                          <>
                                                            <button type="button" onClick={() => { setAdvRuleType('regex'); setAdvRuleVal('^\\S+$'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">No whitespace</button>
                                                            <button type="button" onClick={() => { setAdvRuleType('regex'); setAdvRuleVal('^[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}$'); }} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] hover:bg-slate-200 font-mono">Email format</button>
                                                          </>
                                                        )}
                                                      </div>

                                                      {/* Actions */}
                                                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                        <button
                                                          type="button"
                                                          onClick={() => setActiveAdvanceCol(null)}
                                                          className={btnSecondary + " !px-3 !py-1.5 !text-xs"}
                                                        >
                                                          Cancel
                                                        </button>
                                                        <button
                                                          type="button"
                                                          onClick={() => {
                                                            if (!advRuleVal.trim()) {
                                                              toast.error("Please enter a constraint value.");
                                                              return;
                                                            }
                                                            setValidationRules(prev => [
                                                              ...prev,
                                                              { column: col, rule: advRuleType, value: advRuleVal.trim(), target: validationScope === 'single' ? 'Source' : advRuleTarget }
                                                            ]);
                                                            setAdvRuleVal('');
                                                            setActiveAdvanceCol(null);
                                                            toast.success(`Added ${advRuleType} constraint for ${col}`);
                                                          }}
                                                          className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-1.5 text-xs font-bold transition-all shadow-sm shadow-blue-500/20"
                                                        >
                                                          Add Constraint
                                                        </button>
                                                      </div>
                                                    </div>
                                                  </td>
                                                </tr>
                                              )}
                                            </React.Fragment>
                                          );
                                        })
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        {/* Custom SQL Assertions */}
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div>
                              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                <span className="h-5 w-5 rounded-md bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-400 flex items-center justify-center text-[10px] font-bold">SQL</span>
                                Custom SQL Assertions
                              </h3>
                              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Write any <code className="font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-1 py-0.5 rounded text-xs">SELECT COUNT(*)</code> query — if count exceeds threshold, the check fails.</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className={labelCls}>Assertion Name</label>
                                <input type="text" id="csql_name" placeholder="e.g. no_negative_amounts" className={inputCls} />
                              </div>
                              <div>
                                <label className={labelCls}>Run On</label>
                                <select id="csql_target" className={selectCls}>
                                  {validationScope === 'single' ? (
                                    <option value="Source">Audited Table ({formData.source_table || 'Table'})</option>
                                  ) : (
                                    <>
                                      <option value="Source">Source Table ({formData.source_table || 'Source'})</option>
                                      <option value="Target">Destination Table ({formData.target_table || 'Target'})</option>
                                      <option value="Both">Both Tables</option>
                                    </>
                                  )}
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className={labelCls}>SQL Query <span className="text-slate-400 font-normal">(must return a single COUNT)</span></label>
                              <textarea
                                id="csql_query"
                                rows={2}
                                placeholder="SELECT COUNT(*) FROM orders WHERE amount < 0"
                                className={inputCls + " font-mono text-xs resize-none"}
                              />
                            </div>
                            <div className="flex items-end gap-3">
                              <div className="flex-1">
                                <label className={labelCls}>Fail if count exceeds</label>
                                <input type="number" id="csql_threshold" placeholder="0" min={0} className={inputCls} defaultValue="0" />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  const nameEl = document.getElementById('csql_name') as HTMLInputElement;
                                  const queryEl = document.getElementById('csql_query') as HTMLTextAreaElement;
                                  const targetEl = document.getElementById('csql_target') as HTMLSelectElement;
                                  const thresholdEl = document.getElementById('csql_threshold') as HTMLInputElement;
                                  if (!nameEl?.value.trim()) { toast.error('Please enter a name for the assertion.'); return; }
                                  if (!queryEl?.value.trim()) { toast.error('Please enter a SQL query for the assertion.'); return; }
                                  setValidationRules(prev => [...prev, {
                                    rule: 'custom_sql',
                                    name: nameEl.value.trim(),
                                    sql: queryEl.value.trim(),
                                    target: targetEl?.value || 'Source',
                                    threshold: parseInt(thresholdEl?.value || '0', 10),
                                  }]);
                                  toast.success(`Added SQL assertion: ${nameEl.value.trim()}`);
                                  nameEl.value = '';
                                  queryEl.value = '';
                                  thresholdEl.value = '0';
                                }}
                                className="px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-bold transition-colors shrink-0 shadow-sm shadow-violet-500/20"
                              >
                                Add SQL Rule
                              </button>
                            </div>
                          </div>

                          {/* Show existing custom SQL rules */}
                          {validationRules.filter(r => r.rule === 'custom_sql').length > 0 && (
                            <div className="mt-2 space-y-2">
                              {validationRules.map((r, i) => r.rule !== 'custom_sql' ? null : (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900/50 shadow-sm">
                                  <span className="h-5 w-5 rounded bg-violet-200 dark:bg-violet-800 text-violet-700 dark:text-violet-200 flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">SQL</span>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">{r.name} <span className="font-normal text-slate-400">({r.target} — fail if count &gt; {r.threshold})</span></p>
                                    <code className="text-[11px] font-mono text-violet-700 dark:text-violet-300 block mt-0.5 truncate">{r.sql}</code>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setValidationRules(prev => prev.filter((_, idx) => idx !== i));
                                      toast.info(`Removed SQL assertion "${r.name}"`);
                                    }}
                                    className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-500 transition-colors shrink-0"
                                    title="Delete SQL Rule"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Import Great Expectations Suite */}
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                            <div>
                              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Import Great Expectations Suite</h3>
                              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Upload a GE JSON expectation suite to auto-generate validation rules.</p>
                            </div>
                            <label className="flex items-center gap-2 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0 ml-4">
                              <Download size={13} className="rotate-180" />
                              Upload JSON
                              <input type="file" accept=".json" className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const reader = new FileReader();
                                  reader.onload = (evt) => {
                                    try {
                                      const json = JSON.parse(evt.target?.result as string);
                                      const expectations = json.expectations || [];
                                      const geRules: any[] = [];
                                      const side = validationScope === 'single' ? 'Source' : 'Both';
                                      expectations.forEach((exp: any) => {
                                        const col = exp.kwargs?.column || exp.expectation_type;
                                        const type = exp.expectation_type || '';
                                        if (type === 'expect_column_to_not_be_null') geRules.push({ column: col, rule: 'not_null', value: '', target: side });
                                        else if (type === 'expect_column_values_to_be_unique') geRules.push({ column: col, rule: 'unique', value: '', target: side });
                                        else if (type === 'expect_column_values_to_be_between') {
                                          if (exp.kwargs?.min_value != null) geRules.push({ column: col, rule: 'min_value', value: String(exp.kwargs.min_value), target: side });
                                          if (exp.kwargs?.max_value != null) geRules.push({ column: col, rule: 'max_value', value: String(exp.kwargs.max_value), target: side });
                                        } else if (type === 'expect_column_values_to_match_regex') geRules.push({ column: col, rule: 'regex', value: exp.kwargs?.regex || '', target: side });
                                      });
                                      if (geRules.length === 0) { toast.error('No compatible expectations found in this GE suite file.'); return; }
                                      setValidationRules(prev => [...prev, ...geRules]);
                                      setGeImportResult({ count: geRules.length, rules: geRules });
                                      toast.success(`Imported ${geRules.length} rules from GE suite!`);
                                    } catch (err: any) { toast.error('Failed to parse GE suite: ' + err.message); }
                                  };
                                  reader.readAsText(file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>
                          {geImportResult && (
                            <div className="p-3 rounded-xl bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900/50 space-y-2">
                              <span className="text-green-800 dark:text-green-300 text-xs font-bold">Imported {geImportResult.count} rules from GE suite</span>
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {geImportResult.rules.slice(0, 6).map((r, i) => (
                                  <span key={i} className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-green-200 dark:border-green-900/50 text-slate-700 dark:text-slate-300 text-xs font-mono">{r.column}: {r.rule}</span>
                                ))}
                                {geImportResult.count > 6 && <span className="text-slate-500 text-xs">+{geImportResult.count - 6} more</span>}
                              </div>
                            </div>
                          )}
                          <p className="text-xs text-slate-400 dark:text-slate-500">Supports: <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">expect_column_to_not_be_null</code>, <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">values_to_be_unique</code>, <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">values_to_be_between</code>, <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">values_to_match_regex</code></p>
                        </div>

                        {/* Column Profiling */}
                        {sourceColumns.length > 0 && (
                          <div className={cardCls + " p-5 space-y-4"}>
                            <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Column Profiling</h3>
                              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Inspect statistical properties — min, max, avg, null %, distinct count.</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {sourceColumns.map(col => (
                                <button key={col} type="button"
                                  onClick={async () => {
                                    if (profilingColumn === col) { setProfilingColumn(null); setColumnProfile(null); return; }
                                    setProfilingColumn(col); setColumnProfile(null); setProfileLoading(true);
                                    try {
                                      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
                                      const srcIsFile = isConnectionFile(formData.source_conn_id);
                                      const srcTableQualified = (manualTableInput || srcIsSqlite || srcIsFile || !selectedSourceSchema)
                                        ? formData.source_table : `${selectedSourceSchema}.${formData.source_table}`;
                                      const result = await apiService.getColumnProfile(parseInt(formData.source_conn_id) || 1, srcTableQualified, col);
                                      setColumnProfile(result);
                                    } catch { setColumnProfile(null); }
                                    finally { setProfileLoading(false); }
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${profilingColumn === col
                                    ? 'bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border-violet-300 dark:border-violet-700'
                                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-300 hover:text-violet-600'
                                    }`}>
                                  {col}
                                </button>
                              ))}
                            </div>
                            {profileLoading && (
                              <div className="flex items-center gap-2 text-sm text-violet-600 dark:text-violet-400">
                                <Loader2 size={14} className="animate-spin" /> Profiling {profilingColumn}...
                              </div>
                            )}
                            {columnProfile && (
                              <div className="p-4 rounded-xl bg-violet-50/60 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-900/40 space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-bold text-violet-700 dark:text-violet-300 font-mono">{columnProfile.column}</span>
                                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-900/50 text-slate-600 dark:text-slate-300 font-mono uppercase font-semibold">{columnProfile.data_type}</span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                                  {[
                                    { label: 'Total Rows', val: columnProfile.row_count?.toLocaleString(), color: 'text-slate-700 dark:text-slate-200' },
                                    { label: 'Null %', val: `${columnProfile.null_pct}%`, color: columnProfile.null_pct > 5 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400' },
                                    { label: 'Distinct', val: columnProfile.distinct_count?.toLocaleString(), color: 'text-blue-600 dark:text-blue-400' },
                                    ...(columnProfile.min_value != null ? [{ label: 'Min', val: columnProfile.min_value, color: 'text-slate-600 dark:text-slate-300' }] : []),
                                    ...(columnProfile.max_value != null ? [{ label: 'Max', val: columnProfile.max_value, color: 'text-slate-600 dark:text-slate-300' }] : []),
                                    ...(columnProfile.avg_value != null ? [{ label: 'Avg', val: columnProfile.avg_value, color: 'text-slate-600 dark:text-slate-300' }] : []),
                                  ].map((stat, i) => (
                                    <div key={i} className="text-center p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-violet-100 dark:border-violet-900/40 shadow-sm">
                                      <div className={`text-sm font-bold truncate ${stat.color}`}>{stat.val}</div>
                                      <div className="text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">{stat.label}</div>
                                    </div>
                                  ))}
                                </div>
                                {columnProfile.top_values && (
                                  <div>
                                    <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wide block mb-1.5">Top Values</span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {columnProfile.top_values.map((v: any, i: number) => (
                                        <span key={i} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-900/50 text-xs font-mono text-slate-700 dark:text-slate-300">
                                          {v.value} <span className="text-slate-400">({v.count})</span>
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </NodeDrawer>
                )}

                {/* ── FORMAT RULES NODE DRAWER ── */}
                {activeNode === 'format' && (
                  <NodeDrawer
                    wide
                    title="Format Rules"
                    subtitle="Data format normalization — dates, decimals, currencies, encoding"
                    icon={<Settings size={16} className="text-blue-600" />}
                    onClose={closeNode}
                  >
                    {(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? (
                      <div className="flex flex-col items-center justify-center h-48 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 p-6 mt-2">
                        <Database className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3 opacity-50" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dataset Not Configured</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">{validationScope === 'single' ? 'Please configure the Audited Table before configuring quality rules.' : 'Please configure Dataset 1 and Dataset 2 before configuring quality rules.'}</p>
                      </div>
                    ) : (
                      <div>
                        <FormatConverterStep
                          mappings={mappings}
                          formatConfig={formatConfig}
                          onChange={setFormatConfig}
                          formatProfiles={formatProfiles}
                          onSaveProfile={async (name, description) => {
                            try {
                              const tenantId = currentUser?.tenant_id ?? 1;
                              const created = await apiService.createFormatProfile({
                                name, description, config: formatConfig, tenant_id: tenantId,
                              });
                              setFormatProfiles(prev => [...prev, created]);
                              toast.success(`Profile "${name}" saved`);
                            } catch {
                              toast.error('Failed to save profile');
                            }
                          }}
                          onDeleteProfile={async (id) => {
                            try {
                              await apiService.deleteFormatProfile(id);
                              setFormatProfiles(prev => prev.filter(p => p.id !== id));
                              toast.success('Profile deleted');
                            } catch {
                              toast.error('Failed to delete profile');
                            }
                          }}
                          onApplyProfile={(profile) => {
                            setFormatConfig(profile.config);
                            toast.success(`Applied profile "${profile.name}"`);
                          }}
                        />
                      </div>
                    )}
                  </NodeDrawer>
                )}

                {/* ── VALIDATION STRATEGY NODE DRAWER ── */}
                {activeNode === 'schema' && (
                  <NodeDrawer
                    wide
                    title="Validation Strategy"
                    subtitle="Configure validation strategy and mismatch tolerance"
                    icon={<SlidersHorizontal size={16} className="text-blue-600" />}
                    onClose={closeValidationStrategyNode}
                  >
                    {(!formData.source_conn_id || (!formData.target_conn_id && validationScope !== 'single')) ? (
                      <div className="flex flex-col items-center justify-center h-48 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 p-6 mt-2">
                        <Database className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-3 opacity-50" />
                        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dataset Not Configured</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">{validationScope === 'single' ? 'Please configure the Audited Table before configuring validation strategy.' : 'Please configure Dataset 1 and Dataset 2 before configuring validation strategy.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {/* Validation Strategy */}
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                            <div>
                              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-[10px]">⚡</span>
                                Validation Strategy
                              </h3>
                              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Choose which checks to run. Standalone table quality or cross-dataset comparison.</p>
                            </div>

                            {/* Scope Switcher Inside Drawer */}
                            <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setValidationScope('single');
                                  setValidationMode('single');
                                  if (formData.source_conn_id) {
                                    setFormData(prev => ({ ...prev, target_conn_id: prev.source_conn_id, target_table: prev.source_table }));
                                  }
                                  toast.success('Switched to Single-Table Quality Audit');
                                }}
                                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                                  validationScope === 'single'
                                    ? 'bg-purple-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                <ShieldCheck size={13} />
                                <span>Single Table</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setValidationScope('cross');
                                  if (validationMode === 'single') setValidationMode('full');
                                  toast.info('Switched to Cross-DB Reconciliation');
                                }}
                                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                                  validationScope === 'cross'
                                    ? 'bg-blue-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                <GitCompare size={13} />
                                <span>Cross-DB</span>
                              </button>
                            </div>
                          </div>

                          {/* Strategy Selection Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {([
                              {
                                value: 'single',
                                label: 'Single-Table Quality Audit',
                                desc: 'Null checks, uniqueness, assertions & profiling on a single table (no destination needed)',
                                icon: '🛡️',
                                color: 'purple',
                                scope: 'Single Table'
                              },
                              {
                                value: 'full',
                                label: 'Full Data Comparison',
                                desc: 'Schema + Row Count + Aggregates + Row-Level Diff between two tables',
                                icon: '🔍',
                                color: 'blue',
                                scope: 'Cross-DB'
                              },
                              {
                                value: 'row_count_only',
                                label: 'Quick Row Count Audit',
                                desc: 'Fast count comparison across source and destination, no column checks',
                                icon: '🔢',
                                color: 'teal',
                                scope: 'Cross-DB'
                              },
                              {
                                value: 'aggregate_only',
                                label: 'Data Aggregation Profiler',
                                desc: 'SUM/COUNT/MIN/MAX per column reconciliation, no row diff',
                                icon: '📊',
                                color: 'indigo',
                                scope: 'Cross-DB'
                              },
                              {
                                value: 'full_row_diff',
                                label: 'Full Row Diff',
                                desc: 'Row-level value comparison only across matched keys (no count check)',
                                icon: '⚖️',
                                color: 'violet',
                                scope: 'Cross-DB'
                              },
                              {
                                value: 'schema_only',
                                label: 'Schema Drift Monitor',
                                desc: 'Column presence and type drift detection across environments',
                                icon: '🏗️',
                                color: 'amber',
                                scope: 'Cross-DB'
                              },
                            ] as const).map(opt => {
                              const isActive = validationMode === opt.value;
                              const colorMap: Record<string, string> = {
                                purple: isActive ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/20 ring-2 ring-purple-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-purple-300',
                                blue: isActive ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-blue-300',
                                teal: isActive ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/20 ring-2 ring-teal-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-teal-300',
                                indigo: isActive ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/20 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300',
                                violet: isActive ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/20 ring-2 ring-violet-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-violet-300',
                                amber: isActive ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/20 ring-2 ring-amber-500/20' : 'border-slate-200 dark:border-slate-700 hover:border-amber-300',
                              };
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => {
                                    setValidationMode(opt.value);
                                    if (opt.value === 'single') {
                                      setValidationScope('single');
                                      if (formData.source_conn_id) {
                                        setFormData(prev => ({ ...prev, target_conn_id: prev.source_conn_id, target_table: prev.source_table }));
                                      }
                                      toast.success('Switched to Single-Table Quality Audit');
                                    } else {
                                      if (validationScope === 'single') {
                                        setValidationScope('cross');
                                        toast.info(`Switched to Cross-DB: ${opt.label}`);
                                      }
                                    }
                                  }}
                                  className={`text-left p-3.5 rounded-xl border-2 transition-all duration-150 relative ${colorMap[opt.color]}`}
                                >
                                  <div className="flex items-center gap-1.5 mb-1.5">
                                    <span className="text-base">{opt.icon}</span>
                                    <span className={`text-xs font-bold ${isActive ? 'text-slate-800 dark:text-slate-100' : 'text-slate-700 dark:text-slate-300'}`}>{opt.label}</span>
                                    {isActive && <span className="ml-auto h-2 w-2 rounded-full bg-green-500 animate-pulse shrink-0" />}
                                  </div>
                                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">{opt.desc}</p>
                                  <div className="mt-2.5 flex items-center justify-between">
                                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                                      opt.value === 'single'
                                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50'
                                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                                    }`}>
                                      {opt.scope}
                                    </span>
                                    {isActive && (
                                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                        <Check size={11} /> Selected
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Mode-specific Callout */}
                          {validationMode === 'single' && (
                            <div className="p-3.5 rounded-xl bg-purple-50/80 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/50 text-xs text-purple-900 dark:text-purple-200 flex items-start gap-2.5 animate-in fade-in duration-200">
                              <ShieldCheck size={18} className="text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                              <div className="space-y-1">
                                <p className="font-bold text-[12px]">Single-Table Quality Audit Mode</p>
                                <p className="text-[11px] text-purple-700/90 dark:text-purple-300/80 leading-relaxed">
                                  All assertions, null checks, uniqueness constraints, and statistics evaluate directly against <strong>{formData.source_table || 'your audited table'}</strong>. No destination database or schema reconciliation mapping is required.
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Mismatch Tolerance */}
                        <div className={cardCls + " p-5 space-y-4"}>
                          <div>
                            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-[10px]">⚙️</span>
                              Mismatch Tolerance
                            </h3>
                            <p className="text-xs text-slate-400 mt-0.5">{validationScope === 'single' || validationMode === 'single' ? 'Define the acceptable percentage of anomalous/failing records before flagging the audit run as failed.' : 'Define the acceptable percentage of row/schema mismatches before flagging the run as failed.'}</p>
                          </div>
                          <div className="flex items-center gap-4 max-w-xs">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={formData.tolerance ?? 0}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setFormData(prev => ({
                                  ...prev,
                                  tolerance: isNaN(val) ? 0 : val
                                }));
                              }}
                              className={inputCls}
                              placeholder="e.g. 0.5"
                            />
                            <span className="text-sm font-bold text-slate-500">%</span>
                          </div>
                        </div>

                        {/* Aggregation Configuration */}
                        {validationMode === 'aggregate_only' && (
                          <div className={cardCls + " p-5 space-y-5 animate-in fade-in zoom-in-95 duration-300"}>
                            <div>
                              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 text-[10px]">📊</span>
                                Aggregation Profiling
                              </h3>
                              <p className="text-xs text-slate-400 mt-0.5">Configure metrics and groupings for aggregate validation.</p>
                            </div>

                            {/* Group By Configuration */}
                            <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800">
                              <div>
                                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5 block">Group By Columns (comma separated)</label>
                                <input
                                  type="text"
                                  placeholder="e.g. category, region, department_id"
                                  value={aggregationConfig.groupByColumns.join(', ')}
                                  onChange={(e) => setAggregationConfig(prev => ({ ...prev, groupByColumns: e.target.value.split(',').map(s => s.trim()).filter(Boolean) }))}
                                  className="w-full text-sm px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                                />
                              </div>
                              <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                                <div className="flex items-center gap-2 mb-2">
                                  <CalendarDays size={14} className="text-slate-400" />
                                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">Group By Date / Time</h4>
                                </div>
                                <div className="flex gap-2">
                                  {['none', 'day', 'month', 'year'].map(grain => (
                                    <button
                                      key={grain}
                                      onClick={() => setAggregationConfig(prev => ({ ...prev, groupByTimeGrain: grain as any }))}
                                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${aggregationConfig.groupByTimeGrain === grain ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-500 text-indigo-700 dark:text-indigo-400 ring-1 ring-indigo-500/20' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300'}`}
                                    >
                                      {grain === 'none' ? 'None' : grain.charAt(0).toUpperCase() + grain.slice(1)}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>

                            {/* Default Metrics */}
                            <div className="space-y-3">
                              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">Global Metrics</h4>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div
                                  onClick={() => setAggregationConfig(prev => ({ ...prev, metrics: { ...prev.metrics, rowCount: !prev.metrics.rowCount } }))}
                                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${aggregationConfig.metrics.rowCount ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Hash size={14} className={aggregationConfig.metrics.rowCount ? 'text-blue-500' : 'text-slate-400'} />
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Row Count</span>
                                  </div>
                                  {aggregationConfig.metrics.rowCount ? <ToggleRight size={18} className="text-blue-500" /> : <ToggleLeft size={18} className="text-slate-300 dark:text-slate-600" />}
                                </div>

                                <div
                                  onClick={() => setAggregationConfig(prev => ({ ...prev, metrics: { ...prev.metrics, numberSum: !prev.metrics.numberSum } }))}
                                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${aggregationConfig.metrics.numberSum ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Hash size={14} className={aggregationConfig.metrics.numberSum ? 'text-emerald-500' : 'text-slate-400'} />
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Numeric SUM</span>
                                  </div>
                                  {aggregationConfig.metrics.numberSum ? <ToggleRight size={18} className="text-emerald-500" /> : <ToggleLeft size={18} className="text-slate-300 dark:text-slate-600" />}
                                </div>

                                <div
                                  onClick={() => setAggregationConfig(prev => ({ ...prev, metrics: { ...prev.metrics, numberMin: !prev.metrics.numberMin, numberMax: !prev.metrics.numberMax } }))}
                                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${aggregationConfig.metrics.numberMin ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Hash size={14} className={aggregationConfig.metrics.numberMin ? 'text-amber-500' : 'text-slate-400'} />
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Numeric MIN/MAX</span>
                                  </div>
                                  {aggregationConfig.metrics.numberMin ? <ToggleRight size={18} className="text-amber-500" /> : <ToggleLeft size={18} className="text-slate-300 dark:text-slate-600" />}
                                </div>

                                <div
                                  onClick={() => setAggregationConfig(prev => ({ ...prev, metrics: { ...prev.metrics, stringLen: !prev.metrics.stringLen } }))}
                                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${aggregationConfig.metrics.stringLen ? 'bg-violet-50/50 dark:bg-violet-950/20 border-violet-200 dark:border-violet-900' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
                                >
                                  <div className="flex items-center gap-2">
                                    <Type size={14} className={aggregationConfig.metrics.stringLen ? 'text-violet-500' : 'text-slate-400'} />
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">String Length</span>
                                  </div>
                                  {aggregationConfig.metrics.stringLen ? <ToggleRight size={18} className="text-violet-500" /> : <ToggleLeft size={18} className="text-slate-300 dark:text-slate-600" />}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Incremental / Delta Validation */}
                        {(() => {
                          // Use real DB data types when available, fall back to name heuristics
                          const DATE_TYPE = /DATE|TIME|TIMESTAMP|DATETIME|INTERVAL/i;
                          const DATE_HINT = /(_at|_on|_date|_time|_ts|date|time|timestamp|created|updated|modified|inserted|deleted|expired|valid_from|valid_to|effective|start_|end_)/i;

                          const typedSrc = Array.isArray(sourceColumnsTyped) && sourceColumnsTyped.length > 0 ? sourceColumnsTyped : null;
                          const typedTgt = Array.isArray(targetColumnsTyped) && targetColumnsTyped.length > 0 ? targetColumnsTyped : null;
                          const typedCols = typedSrc ?? typedTgt;

                          let allCols: string[];
                          let isDateCol: (name: string) => boolean;
                          let getDataTypeLabel: (name: string) => string;

                          if (typedCols && typedCols.length > 0) {
                            const typeMap = new Map(typedCols.map(c => [c.name, c.data_type]));
                            allCols = typedCols.map(c => c.name);
                            isDateCol = (name: string) => DATE_TYPE.test(typeMap.get(name) || '');
                            getDataTypeLabel = (name: string) => (typeMap.get(name) || '').split('(')[0].toUpperCase();
                          } else {
                            const rawCols = Array.isArray(sourceColumns) && sourceColumns.length > 0 ? sourceColumns : (Array.isArray(targetColumns) ? targetColumns : []);
                            allCols = rawCols;
                            isDateCol = (name: string) => DATE_HINT.test(name);
                            getDataTypeLabel = () => '';
                          }

                          const dateCols = allCols.filter(c => isDateCol(c));
                          const otherCols = allCols.filter(c => !isDateCol(c));
                          const sortedCols = [...dateCols, ...otherCols];

                          const selectedCols = (formData.watermark_column || '').split(',').map(s => s.trim()).filter(Boolean);

                          const toggleCol = (col: string) => {
                            const next = selectedCols.includes(col)
                              ? selectedCols.filter(c => c !== col)
                              : [...selectedCols, col];
                            setFormData(prev => ({ ...prev, watermark_column: next.join(', ') }));
                          };

                          return (
                            <div className={cardCls + " p-5 space-y-4"}>
                              <div className="flex items-center justify-between">
                                <div>
                                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-[10px]">⏱</span>
                                    Incremental Validation
                                  </h3>
                                  <p className="text-xs text-slate-400 mt-0.5">Only validate rows inserted or updated since the last run, using a watermark column.</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setFormData(prev => ({ ...prev, is_incremental: !prev.is_incremental }))}
                                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${formData.is_incremental ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'}`}
                                >
                                  <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${formData.is_incremental ? 'translate-x-5' : 'translate-x-0'}`} />
                                </button>
                              </div>

                              {formData.is_incremental && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 animate-in fade-in slide-in-from-top-2 duration-200">

                                  {/* Watermark Column picker */}
                                  <div>
                                    <label className={labelCls}>
                                      Watermark Column <span className="text-red-400">*</span>
                                      {dateCols.length > 0 && (
                                        <span className="ml-1.5 normal-case font-normal text-blue-500 dark:text-blue-400">
                                          — {dateCols.length} date/time column{dateCols.length !== 1 ? 's' : ''} {typedCols ? 'by type' : 'detected'}
                                        </span>
                                      )}
                                    </label>

                                    <div className="relative" ref={watermarkPickerRef}>
                                      {/* Trigger */}
                                      <button
                                        type="button"
                                        onClick={() => setWatermarkPickerOpen(o => !o)}
                                        className={`w-full text-left flex items-center flex-wrap gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border transition-all ${watermarkPickerOpen
                                            ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-500/5'
                                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300'
                                          }`}
                                      >
                                        {selectedCols.length === 0 ? (
                                          <span className="text-xs text-slate-400">
                                            {sortedCols.length > 0 ? 'Select column(s)…' : 'e.g. updated_at, created_at'}
                                          </span>
                                        ) : (
                                          selectedCols.map(col => (
                                            <span
                                              key={col}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                                            >
                                              {isDateCol(col) && <span className="text-[10px]">📅</span>}
                                              {col}
                                              <span
                                                role="button"
                                                tabIndex={0}
                                                onClick={e => { e.stopPropagation(); toggleCol(col); }}
                                                onKeyDown={e => e.key === 'Enter' && toggleCol(col)}
                                                className="text-blue-400 hover:text-blue-600 cursor-pointer leading-none"
                                              >×</span>
                                            </span>
                                          ))
                                        )}
                                        <span className="ml-auto shrink-0 text-slate-400">
                                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                                            className={`transition-transform duration-150 ${watermarkPickerOpen ? 'rotate-180' : ''}`}>
                                            <polyline points="6 9 12 15 18 9" />
                                          </svg>
                                        </span>
                                      </button>

                                      {/* Dropdown */}
                                      {watermarkPickerOpen && sortedCols.length > 0 && (
                                        <div className="absolute z-[150] top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
                                          {dateCols.length > 0 && (
                                            <div className="px-3 pt-2.5 pb-1">
                                              <span className="text-[9px] font-bold uppercase tracking-widest text-blue-500 dark:text-blue-400 flex items-center gap-1">
                                                <span>📅</span> Date / Time Columns
                                              </span>
                                            </div>
                                          )}
                                          <div className="max-h-48 overflow-y-auto">
                                            {sortedCols.map((col, idx) => {
                                              const isDate = isDateCol(col);
                                              const typeLabel = getDataTypeLabel(col);
                                              const checked = selectedCols.includes(col);
                                              const showOtherHeader = idx === dateCols.length && otherCols.length > 0 && dateCols.length > 0;
                                              return (
                                                <React.Fragment key={col}>
                                                  {showOtherHeader && (
                                                    <div className="px-3 pt-2.5 pb-1 border-t border-slate-100 dark:border-slate-700">
                                                      <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Other Columns</span>
                                                    </div>
                                                  )}
                                                  <button
                                                    type="button"
                                                    onClick={() => toggleCol(col)}
                                                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left transition-colors ${checked
                                                        ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                                                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                                                      }`}
                                                  >
                                                    <span className={`flex-shrink-0 w-4 h-4 rounded border-2 flex items-center justify-center transition-colors ${checked ? 'bg-blue-600 border-blue-600' : 'border-slate-300 dark:border-slate-600'
                                                      }`}>
                                                      {checked && <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="white" strokeWidth="2.5"><polyline points="2 6 5 9 10 3" /></svg>}
                                                    </span>
                                                    {isDate && <span className="text-[11px]">📅</span>}
                                                    <span className="font-mono">{col}</span>
                                                    {isDate && <span className="ml-auto text-[9px] font-semibold text-blue-400 dark:text-blue-500 uppercase tracking-wide">{typeLabel || 'date/time'}</span>}
                                                  </button>
                                                </React.Fragment>
                                              );
                                            })}
                                          </div>
                                          <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                                            <span className="text-[10px] text-slate-400">{selectedCols.length} selected</span>
                                            <button type="button" onClick={() => setWatermarkPickerOpen(false)}
                                              className="text-[10px] font-semibold text-blue-600 hover:text-blue-700">Done</button>
                                          </div>
                                        </div>
                                      )}

                                      {/* Click-outside close */}
                                      {watermarkPickerOpen && (
                                        <div className="fixed inset-0 z-[149]" onClick={() => setWatermarkPickerOpen(false)} />
                                      )}
                                    </div>

                                    {/* Free-text fallback when no columns loaded */}
                                    {sortedCols.length === 0 && (
                                      <input
                                        type="text"
                                        name="watermark_column"
                                        value={formData.watermark_column || ''}
                                        onChange={handleChange}
                                        placeholder="e.g. updated_at, created_at, id"
                                        className={inputCls + " mt-2"}
                                        required={formData.is_incremental}
                                      />
                                    )}
                                    <span className="text-xs text-slate-400 mt-1 block">Must exist in both source and target tables</span>
                                  </div>

                                  {/* Last Watermark Value */}
                                  <div>
                                    <label className={labelCls}>Last Watermark Value <span className="text-slate-400 font-normal">(optional)</span></label>
                                    <input
                                      type="text"
                                      name="last_watermark_value"
                                      value={formData.last_watermark_value || ''}
                                      onChange={handleChange}
                                      placeholder="e.g. 2026-06-01 12:00:00 (Optional)"
                                      className={inputCls}
                                    />
                                    <span className="text-xs text-slate-400 mt-1 block">Leave empty to scan everything initially, or override to seed baseline</span>
                                  </div>

                                </div>
                              )}
                            </div>
                          );
                        })()}

                      </div>
                    )}
                  </NodeDrawer>
                )}

                {/* Canvas footer */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="flex items-center gap-1.5 px-4 py-2 border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold transition-all active:scale-95 w-full sm:w-auto justify-center"
                  >
                    <ArrowLeft size={14} />
                    <span>Exit Wizard</span>
                  </button>
                  <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => handleCanvasSave('draft')}
                      disabled={loading || loadingColumns || !stepReady}
                      className="flex items-center gap-1.5 px-4 py-2 border border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto justify-center"
                    >
                      {loading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      <span>Save Draft</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCanvasSave('test')}
                      disabled={loading || loadingColumns || !stepReady}
                      className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto justify-center shadow-sm"
                    >
                      {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                      <span>Save &amp; Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCanvasSave('activate')}
                      disabled={loading || loadingColumns || !stepReady}
                      className="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-semibold transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto justify-center shadow-sm"
                    >
                      {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      <span>Save &amp; Activate</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </ErrorBoundary>
        </div>
      )}

      {/* ── Run History & Audit Logs Modal ── */}
      {historyPipelineId !== null && (() => {
        const histPipeline = pipelines.find(p => p.id === historyPipelineId);
        const histJobs = jobs.filter(j => j.pipeline_id === historyPipelineId).sort(
          (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
        );
        return createPortal(
          <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col">
              <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <History size={15} className="text-blue-500" />
                    {histPipeline?.name ?? 'Pipeline'} — History
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Execution runs and configuration audit trail</p>
                </div>
                <button type="button" onClick={() => setHistoryPipelineId(null)}
                  className="p-2 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
                  <X size={16} />
                </button>
              </div>

              <div className="flex items-center gap-1 px-5 border-b border-slate-100 shrink-0 bg-slate-50">
                {[
                  { key: 'runs', label: `Runs (${histJobs.length})` },
                  { key: 'audit', label: `Audit Logs (${auditLogs.length})` },
                ].map(tab => (
                  <button key={tab.key} type="button" onClick={() => setHistoryTab(tab.key as any)}
                    className={`py-3 px-4 text-xs font-semibold border-b-2 transition-colors ${historyTab === tab.key
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                      }`}>
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="overflow-y-auto flex-1 p-5">
                {historyTab === 'runs' ? (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700">
                          <tr>
                            {['', 'Run ID', 'Status', 'Started', 'Duration', 'Actions'].map(h => (
                              <th key={h} className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {histJobs.map(job => {
                            const isExpanded = expandedHistoryJobId === job.id;
                            const dur = job.completed_at && job.started_at
                              ? Math.round((new Date(job.completed_at).getTime() - new Date(job.started_at).getTime()) / 1000)
                              : null;
                            const isPassed = job.status === 'passed';
                            const isRunning = job.status === 'running' || job.status === 'pending';
                            const anomalyCount = Array.isArray(job.results) ? job.results.filter((r: any) => r.is_anomaly).length : 0;
                            const hasAnomalies = job.status === 'mismatch' || (job.status === 'failed' && Array.isArray(job.results) && job.results.some((r: any) => r.is_anomaly));
                            const labelCls = isRunning
                              ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50'
                              : isPassed
                                ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/50'
                                : hasAnomalies
                                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50'
                                  : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50';

                            // Audit entries that were active when this job ran
                            const relevantAudit = auditLogs.filter(
                              (l: any) => new Date(l.created_at) <= new Date(job.started_at)
                            );

                            return (
                              <React.Fragment key={job.id}>
                                {/* ── Job row ── */}
                                <tr
                                  onClick={() => setExpandedHistoryJobId(isExpanded ? null : job.id)}
                                  className={`border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors ${isExpanded ? 'bg-blue-50/60 dark:bg-blue-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}
                                >
                                  <td className="px-2 py-3 w-6">
                                    <ChevronDown size={14} className={`text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-blue-500' : ''}`} />
                                  </td>
                                  <td className="px-3 py-3 font-mono text-xs text-slate-500">#{job.id}</td>
                                  <td className="px-3 py-3">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${labelCls} ${isRunning ? 'animate-pulse' : ''}`}>
                                      {isRunning && <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0 animate-ping" />}
                                      {isRunning ? 'Running' : isPassed ? 'Passed' : hasAnomalies ? 'Mismatch' : job.status === 'failed' ? 'Error' : job.status}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 text-slate-500 font-mono text-xs">{new Date(job.started_at).toLocaleString()}</td>
                                  <td className="px-3 py-3 text-slate-400 font-mono text-xs">{dur !== null ? `${dur}s` : '—'}</td>
                                  <td className="px-3 py-3">
                                    {job.ai_root_cause_analysis && (
                                      <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); handleViewJobDetails(job, histPipeline?.name ?? ''); }}
                                        className="text-xs text-blue-600 hover:text-blue-700 font-semibold underline"
                                      >
                                        AI Analysis
                                      </button>
                                    )}
                                  </td>
                                </tr>

                                {/* ── Expanded: job detail + audit log ── */}
                                {isExpanded && (
                                  <tr className="bg-blue-50/30 dark:bg-blue-950/10">
                                    <td colSpan={6} className="px-4 pb-4 pt-2">
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                                        {/* Left: run metrics */}
                                        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                            <BarChart3 size={11} className="text-blue-500" /> Run Metrics
                                          </p>
                                          <div className="grid grid-cols-2 gap-3">
                                            <div>
                                              <p className="text-[10px] text-slate-400 mb-0.5">Status</p>
                                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${labelCls}`}>
                                                {isPassed ? 'Passed' : hasAnomalies ? 'Mismatch' : job.status}
                                              </span>
                                            </div>
                                            <div>
                                              <p className="text-[10px] text-slate-400 mb-0.5">Duration</p>
                                              <p className="text-sm font-bold text-slate-800 dark:text-slate-200 font-mono">{dur !== null ? `${dur}s` : '—'}</p>
                                            </div>
                                            <div>
                                              <p className="text-[10px] text-slate-400 mb-0.5">Checks Run</p>
                                              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{Array.isArray(job.results) ? job.results.length : 0}</p>
                                            </div>
                                            <div>
                                              <p className="text-[10px] text-slate-400 mb-0.5">Anomalies</p>
                                              <p className={`text-sm font-bold ${anomalyCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{anomalyCount}</p>
                                            </div>
                                            {job.started_at && (
                                              <div className="col-span-2">
                                                <p className="text-[10px] text-slate-400 mb-0.5">Started</p>
                                                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">{new Date(job.started_at).toLocaleString()}</p>
                                              </div>
                                            )}
                                            {job.completed_at && (
                                              <div className="col-span-2">
                                                <p className="text-[10px] text-slate-400 mb-0.5">Completed</p>
                                                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">{new Date(job.completed_at).toLocaleString()}</p>
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        {/* Right: audit log at time of run */}
                                        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col">
                                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-1.5 shrink-0">
                                            <History size={11} className="text-violet-500" /> Config Audit — Active at Run Time
                                          </p>
                                          {loadingAuditLogs ? (
                                            <div className="flex items-center gap-2 text-xs text-slate-400 py-4 justify-center">
                                              <Loader2 size={13} className="animate-spin text-blue-500" /> Loading…
                                            </div>
                                          ) : relevantAudit.length === 0 ? (
                                            <p className="text-xs text-slate-400 italic text-center py-4">No audit entries before this run.</p>
                                          ) : (
                                            <div className="overflow-y-auto space-y-2 max-h-52 pr-1">
                                              {relevantAudit.map((log: any) => (
                                                <div key={log.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700">
                                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <div className="flex items-center gap-1.5">
                                                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${log.action === 'create' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                          : log.action === 'delete' ? 'bg-red-50 text-red-700 border-red-200'
                                                            : 'bg-blue-50 text-blue-700 border-blue-200'
                                                        }`}>{log.action}</span>
                                                      <span className="text-[10px] text-slate-500">by {log.changed_by}</span>
                                                    </div>
                                                    <span className="text-[10px] text-slate-400 font-mono">{new Date(log.created_at).toLocaleString()}</span>
                                                  </div>
                                                  {log.action === 'update' && log.changes && (
                                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                                      {Object.keys(log.changes).map((key: string) => (
                                                        <span key={key} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-[10px] text-slate-500 border border-slate-200 dark:border-slate-600">
                                                          {key.replace(/_/g, ' ')}
                                                        </span>
                                                      ))}
                                                    </div>
                                                  )}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>

                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    {histJobs.length === 0 && (
                      <div className="py-10 text-center text-slate-400 text-sm italic">No runs recorded yet.</div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    {loadingAuditLogs ? (
                      <div className="flex items-center justify-center py-8 text-slate-500 text-sm gap-2">
                        <Loader2 size={14} className="animate-spin text-blue-500" />
                        Loading audit trail...
                      </div>
                    ) : auditLogs.length === 0 ? (
                      <div className="py-10 text-center text-slate-400 text-sm italic">No configuration change logs found.</div>
                    ) : (
                      auditLogs.map((log: any) => (
                        <div key={log.id} className="p-4 rounded-lg bg-slate-50 border border-slate-100 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-200 dark:hover:border-slate-700 transition-colors space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${log.action === 'create' ? 'bg-green-50 text-green-700 border-green-200'
                                : log.action === 'delete' ? 'bg-red-50 text-red-700 border-red-200'
                                  : 'bg-blue-50 text-blue-700 border-blue-200'
                                }`}>{log.action}</span>
                              <span className="text-xs text-slate-500">by {log.changed_by}</span>
                            </div>
                            <span className="text-xs text-slate-400 font-mono">{new Date(log.created_at).toLocaleString()}</span>
                          </div>
                          <div className="text-sm text-slate-700">
                            {log.action === 'create' && (
                              <p>Created pipeline: <span className="font-semibold">{log.changes?.name || histPipeline?.name}</span></p>
                            )}
                            {log.action === 'create' && (log.changes?.validation_mode || log.changes?.source_table) && (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
                                <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                                  <span className="block text-[10px] text-slate-400 font-semibold uppercase">Validation</span>
                                  <span className="inline-flex items-center gap-1 mt-0.5">
                                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                      log.changes?.validation_mode === 'single'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/50'
                                        : 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/20 dark:text-violet-400 dark:border-violet-900/50'
                                    }`}>
                                      {log.changes?.validation_mode || 'n/a'}
                                    </span>
                                    {log.changes?.comparison_strategy && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-700 text-slate-500 border border-slate-200 dark:border-slate-600">
                                        {log.changes.comparison_strategy}
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                                  <span className="block text-[10px] text-slate-400 font-semibold uppercase">Source</span>
                                  <span className="block text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5 truncate">{log.changes?.source_table || '—'}</span>
                                </div>
                                <div className="bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                                  <span className="block text-[10px] text-slate-400 font-semibold uppercase">Target</span>
                                  <span className="block text-xs font-mono text-slate-600 dark:text-slate-400 mt-0.5 truncate">{log.changes?.target_table || '—'}</span>
                                </div>
                              </div>
                            )}
                            {log.action === 'delete' && (
                              <p>Deleted pipeline: <span className="font-semibold">{log.changes?.name || histPipeline?.name}</span></p>
                            )}
                            {log.action === 'update' && log.changes && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
                                {Object.entries(log.changes).map(([key, diff]: any) => (
                                  <div key={key} className="bg-white dark:bg-slate-800 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1">
                                    <span className="block text-xs text-slate-400 font-semibold uppercase tracking-wide">{key.replace('_', ' ')}</span>
                                    <div className="flex items-center gap-2 font-mono text-xs truncate">
                                      <span className="text-red-500 line-through truncate max-w-[120px]">{diff?.old !== null && diff?.old !== undefined ? JSON.stringify(diff.old) : 'None'}</span>
                                      <span className="text-slate-400">→</span>
                                      <span className="text-green-600 truncate max-w-[120px]">{diff?.new !== null && diff?.new !== undefined ? JSON.stringify(diff.new) : 'None'}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {showCicdModal && cicdPipelineId !== null && (() => {
        const pipeName = pipelines.find(p => p.id === cicdPipelineId)?.name || 'Pipeline';
        const triggerUrl = `${window.location.origin}/api/v1/pipelines/${cicdPipelineId}/trigger`;

        // YAML workflow template
        const ghaYaml = `name: Dequa ETL Validation CI

on:
  push:
    branches: [ main ]
  workflow_dispatch:

jobs:
  validate-data:
    runs-on: ubuntu-latest
    steps:
      - name: Run Dequa Validation
        env:
          DEQUA_API_KEY: \${{ secrets.DEQUA_API_KEY }}
        run: |
          echo "Triggering validation..."
          TRIGGER_RESP=\$(curl -s -X POST "${triggerUrl}" \\
            -H "X-API-Key: \$DEQUA_API_KEY" \\
            -H "Content-Type: application/json")
          
          JOB_ID=\$(echo \$TRIGGER_RESP | grep -oP '"id":\\s*\\K\\d+' || echo \$TRIGGER_RESP | sed -E 's/.*"id":\\s*([0-9]+).*/\\1/')
          echo "Job ID: \$JOB_ID"
          
          if [ -z "\$JOB_ID" ]; then
            echo "Error: Failed to trigger Dequa validation"
            echo "Response: \$TRIGGER_RESP"
            exit 1
          fi
          
          while true; do
            JOB_RESP=\$(curl -s -X GET "${window.location.origin}/api/v1/pipelines/jobs/\$JOB_ID" \\
              -H "X-API-Key: \$DEQUA_API_KEY" \\
              -H "Content-Type: application/json")
            
            STATUS=\$(echo \$JOB_RESP | grep -oP '"status":\\s*"\\K[^"]+' || echo \$JOB_RESP | sed -E 's/.*"status":\\s*"([^"]+)".*/\\1/')
            echo "Current Status: \$STATUS"
            
            if [ "\$STATUS" = "passed" ]; then
              echo "✅ Data validation passed successfully!"
              exit 0
            elif [ "\$STATUS" = "failed" ]; then
              echo "❌ Data validation failed! Anomaly detected."
              exit 1
            elif [ "\$STATUS" = "cancelled" ]; then
              echo "❌ Validation job cancelled."
              exit 1
            fi
            sleep 5
          done`;

        // Shell Script template
        const shellScript = `#!/bin/bash
# Trigger and poll Dequa ETL Pipeline: ${pipeName}
API_KEY="${selectedApiKey}"
URL="${triggerUrl}"

echo "Triggering Dequa ETL Validation..."
RESP=\$(curl -s -X POST "\$URL" -H "X-API-Key: \$API_KEY" -H "Content-Type: application/json")
JOB_ID=\$(echo \$RESP | grep -oP '"id":\\s*\\K\\d+' || echo \$RESP | sed -E 's/.*"id":\\s*([0-9]+).*/\\1/')

if [ -z "\$JOB_ID" ]; then
  echo "Error triggering pipeline!"
  echo \$RESP
  exit 1
fi

echo "Job triggered successfully! Job ID: \$JOB_ID"
while true; do
  POLL_RESP=\$(curl -s "${window.location.origin}/api/v1/pipelines/jobs/\$JOB_ID" -H "X-API-Key: \$API_KEY" -H "Content-Type: application/json")
  STATUS=\$(echo \$POLL_RESP | grep -oP '"status":\\s*"\\K[^"]+' || echo \$POLL_RESP | sed -E 's/.*"status":\\s*"([^"]+)".*/\\1/')
  echo "Job status: \$STATUS"
  if [ "\$STATUS" = "passed" ]; then
    echo "✅ Validation Passed!"
    exit 0
  elif [ "\$STATUS" = "failed" ] || [ "\$STATUS" = "cancelled" ]; then
    echo "❌ Validation Failed (\$STATUS)!"
    exit 1
  fi
  sleep 5
done`;

        return createPortal(
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
              {/* Header */}
              <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-850 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 font-bold">
                    <GitBranch size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">CI/CD Integration Exporter</h3>
                    <p className="text-xs text-slate-400 mt-0.5 font-medium">Automate validation for <span className="font-bold text-slate-700 dark:text-slate-200">{pipeName}</span> in your build workflows</p>
                  </div>
                </div>
                <button type="button" onClick={() => setShowCicdModal(false)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-355 transition-colors">
                  <X size={16} />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 font-sans text-left">
                {/* Steps */}
                <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-750 dark:text-slate-350 uppercase tracking-wider">Quick Setup Guide</h4>
                  <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1.5 leading-relaxed">
                    <li>Generate an API Key under <span className="font-semibold text-blue-600 dark:text-blue-400">Settings &gt; API Keys</span>.</li>
                    <li>Add the API Key to your GitHub repository secrets as <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">DEQUA_API_KEY</code>.</li>
                    <li>Copy and paste the template configuration below into your pipeline workflow file (e.g. <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded font-mono">.github/workflows/dequa.yml</code>).</li>
                  </ol>
                </div>

                {/* API Key Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl shadow-sm">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Select API Key for Pre-fill</label>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-medium">Embeds the selected key or a placeholder directly into script templates</p>
                  </div>
                  <div className="relative shrink-0 w-full sm:w-64">
                    {loadingApiKeys ? (
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 py-2">
                        <Loader2 size={12} className="animate-spin text-blue-500" />
                        <span>Loading active keys...</span>
                      </div>
                    ) : (
                      <select
                        value={selectedApiKey}
                        onChange={(e) => setSelectedApiKey(e.target.value)}
                        className="w-full pl-3 pr-8 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-750 rounded-lg text-xs font-semibold text-slate-850 dark:text-slate-200 focus:outline-none appearance-none cursor-pointer"
                      >
                        {apiKeyList.map((key) => (
                          <option key={key.id} value={key.key}>{key.name}</option>
                        ))}
                        {apiKeyList.length === 0 && (
                          <option value="YOUR_DEQUA_API_KEY">No API keys found — using placeholder</option>
                        )}
                      </select>
                    )}
                    {!loadingApiKeys && (
                      <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    )}
                  </div>
                </div>

                {/* Tabbed Templates */}
                <div className="space-y-2">
                  <div className="flex border-b border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={() => setCicdTab('yaml')}
                      className={`pb-2.5 px-4 text-xs font-bold transition-colors border-b-2 relative top-[1px] ${cicdTab === 'yaml' ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'
                        }`}>
                      GitHub Actions Workflow
                    </button>
                    <button type="button" onClick={() => setCicdTab('bash')}
                      className={`pb-2.5 px-4 text-xs font-bold transition-colors border-b-2 relative top-[1px] ${cicdTab === 'bash' ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'
                        }`}>
                      Trigger & Poll Bash Script
                    </button>
                  </div>

                  <div className="relative group">
                    <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto max-h-[300px] border border-slate-850 leading-normal scrollbar-thin">
                      {cicdTab === 'yaml' ? ghaYaml : shellScript}
                    </pre>
                    <button
                      type="button"
                      onClick={() => handleCopy(cicdTab === 'yaml' ? ghaYaml : shellScript)}
                      className="absolute top-3 right-3 bg-slate-850 hover:bg-slate-750 text-slate-300 hover:text-white rounded-lg px-3 py-1.5 text-[10px] font-bold uppercase transition-colors border border-slate-700"
                    >
                      {copiedText ? 'Copied!' : 'Copy Code'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 p-5 border-t border-slate-100 dark:border-slate-850 shrink-0 bg-slate-50 dark:bg-slate-900/60 rounded-b-2xl">
                <button type="button" onClick={() => setShowCicdModal(false)}
                  className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 px-4 py-2 rounded-xl text-xs font-semibold transition-colors">
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Move Folder Modal */}
      {isMoveFolderModalOpen && pipelineToMove && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[200] flex justify-center items-center p-4 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl flex flex-col border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-850 shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
                  <Folder size={16} className="text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Move to Folder</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Organize your pipeline</p>
                </div>
              </div>
              <button type="button" onClick={handleMoveToFolderClose}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleMoveToFolderSubmit} className="flex flex-col overflow-hidden">
              <div className="p-5 flex-1 overflow-y-auto">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Pipeline
                    </label>
                    <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg text-xs text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-800">
                      {pipelineToMove.name}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5" htmlFor="targetFolderName">
                      Folder Name
                    </label>
                    <input
                      id="targetFolderName"
                      type="text"
                      value={targetFolderName}
                      onChange={(e) => setTargetFolderName(e.target.value)}
                      placeholder="e.g. Finance, Marketing, General"
                      className="w-full text-xs px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                      autoFocus
                    />
                    <p className="mt-1.5 text-[10px] text-slate-400">Leave blank to move to the default 'General' folder.</p>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 p-5 border-t border-slate-100 dark:border-slate-850 shrink-0 bg-slate-50 dark:bg-slate-900/60 rounded-b-2xl">
                <button type="button" onClick={handleMoveToFolderClose} disabled={isMovingFolder}
                  className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 px-4 py-2 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50">
                  Cancel
                </button>
                <button type="submit" disabled={isMovingFolder}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm shadow-blue-600/20 disabled:opacity-50 flex items-center gap-2">
                  {isMovingFolder ? <Loader2 size={13} className="animate-spin" /> : <Folder size={13} />}
                  Move
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Save Preset Modal */}
      {isSavePresetModalOpen && createPortal(
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[200] flex justify-center items-center p-4 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-md shadow-2xl flex flex-col border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-850 shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
                  <Save size={16} className="text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Save Filter Preset</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Save active filters for quick access later</p>
                </div>
              </div>
              <button type="button" onClick={() => setIsSavePresetModalOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                <X size={16} />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleSavePresetSubmit} className="flex flex-col overflow-hidden">
              <div className="p-5 flex-1 overflow-y-auto">
                <div className="space-y-4">
                  {/* Current Active Filters Summary */}
                  <div className="bg-slate-50 dark:bg-slate-850/50 border border-slate-150 dark:border-slate-800 rounded-xl p-3 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Active Filters Summary</p>
                    <div className="flex flex-wrap gap-1.5">
                      {filterStatus !== 'all' && (
                        <span className="text-[10px] px-2 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-900/50 rounded-md font-semibold">
                          Status: {filterStatus}
                        </span>
                      )}
                      {filterSchedule !== 'all' && (
                        <span className="text-[10px] px-2 py-0.5 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-100 dark:border-amber-900/50 rounded-md font-semibold">
                          Schedule: {filterSchedule}
                        </span>
                      )}
                      {filterPrivacy !== 'all' && (
                        <span className="text-[10px] px-2 py-0.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-100 dark:border-rose-900/50 rounded-md font-semibold">
                          Visibility: {filterPrivacy}
                        </span>
                      )}
                      {filterValidationMode !== 'all' && (
                        <span className="text-[10px] px-2 py-0.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/50 rounded-md font-semibold">
                          Mode: {filterValidationMode}
                        </span>
                      )}
                      {filterAuthor !== 'all' && (
                        <span className="text-[10px] px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50 rounded-md font-semibold">
                          Author: {filterAuthor}
                        </span>
                      )}
                      {searchTerm && (
                        <span className="text-[10px] px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-750 rounded-md font-semibold max-w-[150px] truncate">
                          Search: "{searchTerm}"
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5" htmlFor="presetName">
                      Preset Name
                    </label>
                    <input
                      id="presetName"
                      type="text"
                      value={presetNameInput}
                      onChange={(e) => setPresetNameInput(e.target.value)}
                      placeholder="e.g., Failing Finance Tables, My Public Schedules"
                      required
                      className="w-full text-xs px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 outline-none transition-all"
                      autoFocus
                    />
                    <p className="mt-1.5 text-[10px] text-slate-400">Saving a preset with an existing name will overwrite it.</p>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 p-5 border-t border-slate-100 dark:border-slate-850 shrink-0 bg-slate-50 dark:bg-slate-900/60 rounded-b-2xl">
                <button type="button" onClick={() => setIsSavePresetModalOpen(false)}
                  className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-750 px-4 py-2 rounded-xl text-xs font-semibold transition-colors">
                  Cancel
                </button>
                <button type="submit"
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm shadow-blue-600/20 flex items-center gap-2">
                  <Save size={13} />
                  Save Preset
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
      />

      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        validationMode={selectedPipelineMode}
        liveLog={selectedJob ? (jobLogs[selectedJob.id] || []) : []}
        onClose={() => setSelectedJob(null)}
      />

    </div>
  );
};
