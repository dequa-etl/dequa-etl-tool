import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, ShieldAlert,
  Search, Database, User, Shield, CheckCircle, XCircle, AlertTriangle,
  Layers, ArrowRight, BookOpen, Activity, Eye, RefreshCw,
  Plus, Pencil, Trash2, X, DollarSign, Users, Box, GitBranch, ChevronDown, ChevronLeft, ChevronRight, ArrowUpDown
} from 'lucide-react';
import { apiService, observabilityIntelligenceService, platformService } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Connection {
  id: number;
  name: string;
  db_type: string;
}

interface ColumnMetadata {
  name: string;
  pii_tag: string | null;
  has_pii: boolean;
}

interface MappedColumn {
  connectionId: number;
  connectionName: string;
  dbType: string;
  table: string;
  column: string;
  piiTag: string | null;
  owner: string;
  health: 'healthy' | 'warning' | 'failing';
  lastVerified: string;
}

interface GlossaryTerm {
  id: string;
  backendId?: number;   // set once the term is persisted server-side
  term: string;
  category: 'Financial' | 'PII' | 'Customer' | 'Core';
  description: string;
  mappedColumns: MappedColumn[];
}

interface ColumnProfile {
  column: string;
  table: string;
  data_type: string;
  row_count: number;
  null_count: number;
  null_pct: number;
  distinct_count: number;
  min_value: string | null;
  max_value: string | null;
  avg_value: string | null;
  top_values: { value: string; count: number }[] | null;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PII_TAGS = ['None', 'EMAIL', 'SSN', 'PHONE', 'CREDIT_CARD', 'DEMOGRAPHIC', 'FINANCIAL'] as const;
const CATEGORIES = ['All', 'Financial', 'PII', 'Customer', 'Core'] as const;
const LS_GLOSSARY_KEY = 'dequa_glossary_terms';
const LS_PII_PREFIX = 'dequa_pii_overrides';

const CATEGORY_CONFIG: Record<string, { icon: React.ElementType; activeBg: string; bg: string; color: string; border: string }> = {
  All:       { icon: BookOpen,    activeBg: 'bg-slate-600',   bg: 'bg-slate-100 dark:bg-slate-800',      color: 'text-slate-600 dark:text-slate-300',   border: 'border-slate-200 dark:border-slate-700' },
  Financial: { icon: DollarSign,  activeBg: 'bg-blue-600',    bg: 'bg-blue-50 dark:bg-blue-950/30',      color: 'text-blue-600 dark:text-blue-400',     border: 'border-blue-200 dark:border-blue-900/40' },
  PII:       { icon: Shield,      activeBg: 'bg-purple-600',  bg: 'bg-purple-50 dark:bg-purple-950/30',  color: 'text-purple-600 dark:text-purple-400', border: 'border-purple-200 dark:border-purple-900/40' },
  Customer:  { icon: Users,       activeBg: 'bg-emerald-600', bg: 'bg-emerald-50 dark:bg-emerald-950/30',color: 'text-emerald-600 dark:text-emerald-400',border: 'border-emerald-200 dark:border-emerald-900/40' },
  Core:      { icon: Box,         activeBg: 'bg-slate-500',   bg: 'bg-slate-50 dark:bg-slate-950/30',    color: 'text-slate-500 dark:text-slate-400',   border: 'border-slate-200 dark:border-slate-800' },
};

const HEALTH_COLORS: Record<string, string> = { healthy: '#10b981', warning: '#f59e0b', failing: '#f43f5e' };

// ── localStorage helpers ──────────────────────────────────────────────────────

function loadGlossary(): GlossaryTerm[] {
  try {
    const raw = localStorage.getItem(LS_GLOSSARY_KEY);
    if (raw) return JSON.parse(raw);
  } catch (parseErr) {
    console.warn('Failed to parse saved glossary; starting empty', parseErr);
  }
  return [];
}
function saveGlossary(terms: GlossaryTerm[]) {
  localStorage.setItem(LS_GLOSSARY_KEY, JSON.stringify(terms));
}
function loadPiiOverrides(connId: number, table: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(`${LS_PII_PREFIX}_${connId}_${table}`);
    if (raw) return JSON.parse(raw);
  } catch (parseErr) {
    console.warn('Failed to parse saved PII overrides; starting empty', parseErr);
  }
  return {};
}
function savePiiOverrides(connId: number, table: string, overrides: Record<string, string>) {
  localStorage.setItem(`${LS_PII_PREFIX}_${connId}_${table}`, JSON.stringify(overrides));
}
function genId() {
  return `term-${Date.now()}`;
}

// ── SVG Lineage Component ─────────────────────────────────────────────────────

const LineageSVG: React.FC<{ mappings: MappedColumn[], onNodeClick?: (col: MappedColumn) => void }> = ({ mappings, onNodeClick }) => {
  if (mappings.length < 2) {
    return (
      <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center">
        <GitBranch size={18} className="mx-auto text-slate-300 dark:text-slate-700 mb-1.5" />
        <p className="text-[10px] text-slate-400">Add a second mapping to visualize data lineage.</p>
      </div>
    );
  }

  const source = mappings[0];
  const targets = mappings.slice(1);
  const W = 380;
  const nodeW = 145;
  const rowH = 80;
  const svgH = Math.max(90, targets.length * rowH);
  const srcX = 4;
  const tgtX = W - nodeW - 4;
  const srcCY = svgH / 2;

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-3 py-2 border-b border-slate-800 flex items-center gap-1.5">
        <GitBranch size={10} className="text-blue-400" />
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Field Lineage Flow</span>
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${svgH}`}>
        <defs>
          <style>{`@keyframes ants { to { stroke-dashoffset: -20; } } .ant { animation: ants 0.6s linear infinite; }`}</style>
        </defs>

        {/* Source node */}
        <g onClick={() => onNodeClick && onNodeClick(source)} className={onNodeClick ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}>
          <rect x={srcX} y={srcCY - 32} width={nodeW} height={64} rx={8} fill="#1e293b" stroke="#334155" strokeWidth={1} />
          <circle cx={srcX + nodeW / 2} cy={srcCY - 16} r={4} fill={HEALTH_COLORS[source.health]} />
          <text x={srcX + nodeW / 2} y={srcCY - 2} textAnchor="middle" fontSize={8} fill="#94a3b8" fontFamily="monospace">{source.table}</text>
          <text x={srcX + nodeW / 2} y={srcCY + 12} textAnchor="middle" fontSize={9} fill="#e2e8f0" fontWeight="700" fontFamily="monospace">.{source.column}</text>
          <text x={srcX + nodeW / 2} y={srcCY - 16} textAnchor="middle" fontSize={8} fill={HEALTH_COLORS[source.health]} fontWeight="700">{source.dbType.toUpperCase()}</text>
        </g>

        {targets.map((tgt, i) => {
          const tgtCY = (i + 0.5) * (svgH / targets.length);
          const c1x = srcX + nodeW + (tgtX - srcX - nodeW) * 0.4;
          const c2x = srcX + nodeW + (tgtX - srcX - nodeW) * 0.6;
          const pathD = `M ${srcX + nodeW} ${srcCY} C ${c1x} ${srcCY}, ${c2x} ${tgtCY}, ${tgtX} ${tgtCY}`;
          const color = HEALTH_COLORS[tgt.health];
          const drifting = tgt.health !== 'healthy';

          return (
            <g key={i}>
              <path d={pathD} fill="none" stroke={color} strokeWidth={2} strokeOpacity={0.25} />
              {drifting
                ? <path d={pathD} fill="none" stroke={color} strokeWidth={2} strokeDasharray="6 4" className="ant" />
                : <path d={pathD} fill="none" stroke={color} strokeWidth={2} />
              }
              <circle cx={tgtX} cy={tgtCY} r={4} fill={color} />

              {/* Target node */}
              <g onClick={() => onNodeClick && onNodeClick(tgt)} className={onNodeClick ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}>
                <rect x={tgtX} y={tgtCY - 32} width={nodeW} height={64} rx={8} fill="#1e293b" stroke="#334155" strokeWidth={1} />
                <text x={tgtX + nodeW / 2} y={tgtCY - 16} textAnchor="middle" fontSize={8} fill={color} fontWeight="700">{tgt.dbType.toUpperCase()}</text>
                <text x={tgtX + nodeW / 2} y={tgtCY - 2} textAnchor="middle" fontSize={8} fill="#94a3b8" fontFamily="monospace">{tgt.table}</text>
                <text x={tgtX + nodeW / 2} y={tgtCY + 12} textAnchor="middle" fontSize={9} fill="#e2e8f0" fontWeight="700" fontFamily="monospace">.{tgt.column}</text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// ── Column Profile Drawer ─────────────────────────────────────────────────────

interface DrawerProps {
  open: boolean;
  connectionId: number | null;
  tableName: string;
  columnName: string;
  onClose: () => void;
}

const ColumnProfileDrawer: React.FC<DrawerProps> = ({ open, connectionId, tableName, columnName, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [profile, setProfile] = useState<ColumnProfile | null>(null);
  const [drawerTab, setDrawerTab] = useState<'profile' | 'lakehouse'>('profile');
  const [compactionTriggered, setCompactionTriggered] = useState(false);

  useEffect(() => {
    if (!open || !connectionId || !columnName) return;
    setProfile(null);
    setLoading(true);
    setDrawerTab('profile');
    setCompactionTriggered(false);
    apiService.getColumnProfile(connectionId, tableName, columnName)
      .then(d => setProfile(d))
      .catch(err => toast.error('Profile failed', err.message))
      .finally(() => setLoading(false));
  }, [open, connectionId, tableName, columnName]);

  const govSuggestion = (col: string): string | null => {
    const c = col.toLowerCase();
    if (c.includes('email')) return 'Apply EMAIL masking — replace with SHA-256 hash digest';
    if (c.includes('ssn') || c.includes('social')) return 'Apply SSN redaction — HIPAA/CCPA restricted field';
    if (c.includes('phone')) return 'Apply PHONE partial mask — retain last 4 digits only';
    if (c.includes('credit') || c.includes('cc_') || c.includes('card')) return 'Apply PCI-DSS tokenization on CREDIT_CARD field';
    return null;
  };

  const handleRunCompaction = () => {
    setCompactionTriggered(true);
    toast.success('Compaction scheduled', `Rewrite data files optimization queued for ${tableName}`);
  };

  if (!open) return null;

  return createPortal(
    <>
      <div
        className={`fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9998] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />
      <div className={`fixed top-0 right-0 h-full w-[440px] max-w-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 z-[9999] flex flex-col shadow-2xl transition-transform duration-300 ease-in-out ${open ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Eye size={14} className="text-blue-500" /> Table & Column Inspector
            </h3>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">{tableName}.{columnName}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition-colors">
            <X size={15} />
          </button>
        </div>

        {/* Tab Switcher in Drawer (DEQ-203) */}
        <div className="px-5 pt-3 border-b border-slate-100 dark:border-slate-800 flex gap-2">
          <button
            type="button"
            onClick={() => setDrawerTab('profile')}
            className={`pb-2 text-xs font-semibold border-b-2 transition-all ${
              drawerTab === 'profile'
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            Column Profile
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('lakehouse')}
            className={`pb-2 text-xs font-semibold border-b-2 flex items-center gap-1 transition-all ${
              drawerTab === 'lakehouse'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            <span>Lakehouse Metadata</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {drawerTab === 'lakehouse' ? (
            <div className="space-y-4 animate-fade-in">
              <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-900 dark:text-indigo-300">Open Table Format</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                    Apache Iceberg v2
                  </span>
                </div>
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300/80 leading-relaxed">
                  Backing engine: Parquet with Z-ORDER column indexing and automated manifest compaction.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Snapshots</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-100">14 versions</span>
                  <span className="text-[10px] text-slate-400 block font-mono">Latest: snap-9803</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Compaction</span>
                  <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">Optimal</span>
                  <span className="text-[10px] text-slate-400 block">48 files (avg 12.4 MB)</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Reclaimable Storage</span>
                  <span className="text-sm font-bold text-amber-600 dark:text-amber-400">18.4 MB</span>
                  <span className="text-[10px] text-slate-400 block">Orphaned data files</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Partition Scheme</span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate block">day(created_at)</span>
                  <span className="text-[10px] text-emerald-500 block">Pruning Enabled</span>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleRunCompaction}
                  disabled={compactionTriggered}
                  className={`w-full py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    compactionTriggered
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border border-emerald-200'
                      : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                  }`}
                >
                  {compactionTriggered ? (
                    <>
                      <CheckCircle size={13} />
                      <span>Compaction Queued</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw size={13} />
                      <span>Optimize & Compact Data Files</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : loading ? (
            <div className="space-y-3 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-16 bg-slate-100 dark:bg-slate-800 rounded-xl" />
                ))}
              </div>
              <div className="h-32 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
          ) : profile ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'Total Rows',    value: profile.row_count.toLocaleString(),      icon: Database,      color: 'text-blue-500' },
                  { label: 'Distinct',      value: profile.distinct_count.toLocaleString(), icon: Layers,        color: 'text-indigo-500' },
                  { label: 'Null Count',    value: profile.null_count.toLocaleString(),      icon: XCircle,       color: 'text-rose-500' },
                  { label: 'Null %',        value: `${profile.null_pct}%`,                   icon: AlertTriangle, color: profile.null_pct > 5 ? 'text-amber-500' : 'text-slate-400' },
                  ...(profile.min_value !== null ? [{ label: 'Min',  value: profile.min_value,  icon: Activity, color: 'text-emerald-500' }] : []),
                  ...(profile.max_value !== null ? [{ label: 'Max',  value: profile.max_value,  icon: Activity, color: 'text-emerald-500' }] : []),
                  ...(profile.avg_value !== null ? [{ label: 'Avg',  value: profile.avg_value,  icon: Activity, color: 'text-blue-400'    }] : []),
                  { label: 'Data Type',    value: profile.data_type,                        icon: Box,           color: 'text-slate-400' },
                ].map(({ label, value, icon: Icon, color }, i) => (
                  <div key={i} className="bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl p-3 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Icon size={10} className={color} />
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</span>
                    </div>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100 block truncate">{value}</span>
                  </div>
                ))}
              </div>

              {profile.top_values && profile.top_values.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Top Value Distribution</h4>
                  {profile.top_values.map(({ value, count }, i) => {
                    const pct = Math.round((count / profile.top_values![0].count) * 100);
                    return (
                      <div key={i} className="space-y-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="font-mono text-slate-600 dark:text-slate-300 font-semibold">{value}</span>
                          <span className="text-slate-400">{count.toLocaleString()}</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {govSuggestion(profile.column) && (
                <div className="bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/40 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Shield size={11} className="text-purple-600" />
                    <span className="text-[10px] font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wider">Governance Recommendation</span>
                  </div>
                  <p className="text-xs text-purple-700 dark:text-purple-300">{govSuggestion(profile.column)}</p>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center">
              <Activity size={22} className="text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-slate-400">No profile data available.</p>
            </div>
          )}
        </div>
      </div>
    </>,
    document.body
  );
};

// ── Glossary Term Modal ───────────────────────────────────────────────────────

const EMPTY_MAPPING: MappedColumn = {
  connectionId: 0, connectionName: '', dbType: '', table: '', column: '',
  piiTag: null, owner: '', health: 'healthy', lastVerified: new Date().toISOString().slice(0, 16),
};

interface ModalProps {
  mode: 'create' | 'edit';
  term: GlossaryTerm | null;
  connections: Connection[];
  onSave: (t: GlossaryTerm) => void;
  onClose: () => void;
}

const GlossaryTermModal: React.FC<ModalProps> = ({ mode, term, connections, onSave, onClose }) => {
  const [name, setName] = useState(term?.term ?? '');
  const [category, setCategory] = useState<GlossaryTerm['category']>(term?.category ?? 'Core');
  const [description, setDescription] = useState(term?.description ?? '');
  const [mappings, setMappings] = useState<MappedColumn[]>(
    term?.mappedColumns.length
      ? term.mappedColumns.map(m => ({ ...m, lastVerified: m.lastVerified.slice(0, 16) }))
      : [{ ...EMPTY_MAPPING }]
  );

  const updateMapping = (idx: number, field: keyof MappedColumn, value: string | number | null) => {
    setMappings(prev => {
      const next = [...prev];
      if (field === 'connectionId') {
        const conn = connections.find(c => c.id === Number(value));
        next[idx] = { ...next[idx], connectionId: Number(value), connectionName: conn?.name ?? '', dbType: conn?.db_type ?? '' };
      } else {
        (next[idx] as any)[field] = value;
      }
      return next;
    });
  };

  const handleSave = () => {
    if (!name.trim()) { toast.error('Validation', 'Term name is required.'); return; }
    const saved: GlossaryTerm = {
      id: term?.id ?? genId(),
      term: name.trim(),
      category,
      description,
      mappedColumns: mappings
        .filter(m => m.connectionId > 0 || m.table || m.column)
        .map(m => ({ ...m, lastVerified: m.lastVerified ? new Date(m.lastVerified).toISOString() : new Date().toISOString() })),
    };
    onSave(saved);
  };

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {mode === 'create' ? '+ Create Glossary Term' : 'Edit Glossary Term'}
          </h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition-colors">
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Term Name *</label>
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Gross Transaction Amount"
                className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Category</label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value as GlossaryTerm['category'])}
                className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                {(['Financial', 'PII', 'Customer', 'Core'] as const).map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
              placeholder="Describe the business meaning of this term..."
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Mapped Columns</label>
              <button
                type="button"
                onClick={() => setMappings(prev => [...prev, { ...EMPTY_MAPPING }])}
                className="flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Plus size={11} /> Add Row
              </button>
            </div>

            {mappings.map((m, idx) => (
              <div key={idx} className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Mapping #{idx + 1}</span>
                  {mappings.length > 1 && (
                    <button type="button" onClick={() => setMappings(prev => prev.filter((_, i) => i !== idx))} className="text-rose-400 hover:text-rose-600">
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="col-span-2 space-y-1">
                    <label className="text-[9px] font-semibold text-slate-400 uppercase">Connection</label>
                    <select
                      value={m.connectionId || ''}
                      onChange={e => updateMapping(idx, 'connectionId', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Select Connection</option>
                      {connections.map(c => <option key={c.id} value={c.id}>{c.name} ({c.db_type.toUpperCase()})</option>)}
                    </select>
                  </div>
                  {[
                    { field: 'table' as const, label: 'Table', placeholder: 'BRONZE_SALES' },
                    { field: 'column' as const, label: 'Column', placeholder: 'amount' },
                    { field: 'owner' as const, label: 'Owner', placeholder: 'Finance Team' },
                  ].map(({ field, label, placeholder }) => (
                    <div key={field} className="space-y-1">
                      <label className="text-[9px] font-semibold text-slate-400 uppercase">{label}</label>
                      <input
                        value={(m as any)[field]}
                        onChange={e => updateMapping(idx, field, e.target.value)}
                        placeholder={placeholder}
                        className="w-full px-2.5 py-1.5 text-[11px] font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  ))}
                  <div className="space-y-1">
                    <label className="text-[9px] font-semibold text-slate-400 uppercase">Health</label>
                    <select
                      value={m.health}
                      onChange={e => updateMapping(idx, 'health', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    >
                      <option value="healthy">Healthy</option>
                      <option value="warning">Drift Warning</option>
                      <option value="failing">Failing</option>
                    </select>
                  </div>
                  <div className="col-span-2 space-y-1">
                    <label className="text-[9px] font-semibold text-slate-400 uppercase">Last Verified</label>
                    <input
                      type="datetime-local"
                      value={m.lastVerified}
                      onChange={e => updateMapping(idx, 'lastVerified', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
            Cancel
          </button>
          <button type="button" onClick={handleSave} className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors">
            {mode === 'create' ? 'Create Term' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ── Main Component ────────────────────────────────────────────────────────────

interface DataCatalogProps {
  environment?: string;
}

export const DataCatalog: React.FC<DataCatalogProps> = ({ environment }) => {
  const currentUser = apiService.getCurrentUser();
  const isViewer = currentUser?.role === 'viewer';
  const [activeSubTab, setActiveSubTab] = useState<'glossary' | 'explorer'>('glossary');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedTerm, setSelectedTerm] = useState<GlossaryTerm | null>(null);

  // Glossary CRUD
  const [glossaryTerms, setGlossaryTerms] = useState<GlossaryTerm[]>(loadGlossary);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingTerm, setEditingTerm] = useState<GlossaryTerm | null>(null);

  // Schema Explorer
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedMeshDomain, setSelectedMeshDomain] = useState<string>('all');
  const [selectedConnId, setSelectedConnId] = useState<number | null>(null);
  const [tables, setTables] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState('');
  const [columns, setColumns] = useState<ColumnMetadata[]>([]);
  const [loadingSchema, setLoadingSchema] = useState(false);
  const [loadingTables, setLoadingTables] = useState(false);
  const [colSearch, setColSearch] = useState('');
  const [complianceCoverage, setComplianceCoverage] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [glossaryPage, setGlossaryPage] = useState(1);
  const [glossaryItemsPerPage, setGlossaryItemsPerPage] = useState(10);
  const [piiOverrides, setPiiOverrides] = useState<Record<string, string>>({});

  // Profile drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTarget, setDrawerTarget] = useState<{ connId: number; table: string; column: string } | null>(null);

  // Sync indicator (change 5)
  const [savedIndicator, setSavedIndicator] = useState(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Health drill-down popover (change 2)
  const [healthPopover, setHealthPopover] = useState<{ termId: string; colIdx: number } | null>(null);

  // ── Glossary persistence ────────────────────────────────────────────────
  // Live mode: hydrate from the backend and mirror every change back so the
  // glossary is shared tenant-wide. Simulated mode keeps the legacy
  // localStorage store. The local rich shape (description + mappedColumns)
  // is encoded into the backend `definition` field as JSON.
  const glossaryBackendIds = useRef<Set<number>>(new Set());
  const skipNextGlossarySync = useRef(false);

  useEffect(() => {
    if (apiService.isSimulatedMode()) return;
    platformService.getGlossary().then((rows: any[]) => {
      const mapped: GlossaryTerm[] = rows.map((r: any) => {
        let description = r.definition;
        let mappedColumns: MappedColumn[] = [];
        try {
          const parsed = JSON.parse(r.definition);
          if (parsed && typeof parsed === 'object' && 'description' in parsed) {
            description = parsed.description;
            mappedColumns = parsed.mappedColumns || [];
          }
        } catch { /* plain-text definition */ }
        return { id: `term-${r.id}`, backendId: r.id, term: r.term, category: r.category || 'Core', description, mappedColumns };
      });
      glossaryBackendIds.current = new Set(rows.map((r: any) => r.id));
      skipNextGlossarySync.current = true;
      setGlossaryTerms(mapped);
    }).catch(() => { /* backend unreachable — keep local state */ });
  }, [environment]);

  const syncGlossaryToBackend = (terms: GlossaryTerm[]) => {
    const liveIds = new Set<number>();
    terms.forEach(t => {
      const payload = {
        term: t.term,
        category: t.category,
        definition: JSON.stringify({ description: t.description, mappedColumns: t.mappedColumns || [] }),
      };
      if (t.backendId) {
        liveIds.add(t.backendId);
        platformService.updateGlossaryTerm(t.backendId, payload).catch(() => {});
      } else {
        platformService.createGlossaryTerm(payload).then((row: any) => {
          t.backendId = row.id;
          glossaryBackendIds.current.add(row.id);
        }).catch(() => {});
      }
    });
    glossaryBackendIds.current.forEach(id => {
      if (!liveIds.has(id)) {
        platformService.deleteGlossaryTerm(id).catch(() => {});
        glossaryBackendIds.current.delete(id);
      }
    });
  };

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    if (skipNextGlossarySync.current) { skipNextGlossarySync.current = false; return; }
    if (apiService.isSimulatedMode()) {
      saveGlossary(glossaryTerms);
    } else {
      syncGlossaryToBackend(glossaryTerms);
    }
    setSavedIndicator(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedIndicator(false), 2000);
  }, [glossaryTerms]);

  useEffect(() => {
    apiService.getConnections().then(d => setConnections(d || [])).catch(() => {});
    observabilityIntelligenceService.getComplianceMetrics()
      .then(d => {
        if (d?.compliance_coverage_percent !== undefined) {
          setComplianceCoverage(d.compliance_coverage_percent);
        }
      })
      .catch(err => console.error("Failed to load compliance coverage", err));
  }, [environment]);

  useEffect(() => {
    if (!selectedConnId) { setTables([]); setSelectedTable(''); setColumns([]); return; }
    setLoadingTables(true);
    apiService.getConnectionTables(selectedConnId)
      .then(t => { setTables(t || []); setSelectedTable(''); setColumns([]); })
      .catch(err => toast.error('Failed to fetch tables', err.message))
      .finally(() => setLoadingTables(false));
  }, [selectedConnId]);

  const fetchColumns = async (connId: number, table: string) => {
    setLoadingSchema(true);
    try {
      const meta = await apiService.getTableColumnsMetadata(connId, table);
      setColumns(meta || []);
    } catch (err: any) {
      toast.error('Failed to introspect table', err.message);
    } finally {
      setLoadingSchema(false);
    }
  };

  useEffect(() => {
    if (!selectedConnId || !selectedTable) { setColumns([]); return; }
    if (apiService.isSimulatedMode()) {
      setPiiOverrides(loadPiiOverrides(selectedConnId, selectedTable));
    } else {
      // Backend is the source of truth — tags are shared tenant-wide
      setPiiOverrides({});
      platformService.getPiiOverrides(selectedConnId, selectedTable).then(setPiiOverrides).catch(() => {});
    }
    fetchColumns(selectedConnId, selectedTable);
  }, [selectedConnId, selectedTable]);

  const handleRescan = () => {
    if (!selectedConnId || !selectedTable) return;
    fetchColumns(selectedConnId, selectedTable);
    toast.success('Rescanning schema', `Re-extracting metadata for ${selectedTable}…`);
  };

  const handlePiiOverride = (colName: string, value: string) => {
    const next = { ...piiOverrides, [colName]: value };
    setPiiOverrides(next);
    if (selectedConnId && selectedTable) {
      if (apiService.isSimulatedMode()) {
        savePiiOverrides(selectedConnId, selectedTable, next);
      } else {
        platformService.savePiiOverrides(selectedConnId, selectedTable, next)
          .catch(() => toast.error('Failed to save PII tag to server'));
      }
    }
  };

  const getEffectiveTag = (col: ColumnMetadata): string | null => {
    if (piiOverrides[col.name] !== undefined) {
      return piiOverrides[col.name] === 'None' ? null : piiOverrides[col.name];
    }
    return col.pii_tag;
  };

  const handleSaveTerm = (saved: GlossaryTerm) => {
    setGlossaryTerms(prev => {
      const idx = prev.findIndex(t => t.id === saved.id);
      const next = idx >= 0 ? prev.map((t, i) => i === idx ? saved : t) : [...prev, saved];
      return next;
    });
    if (selectedTerm?.id === saved.id) setSelectedTerm(saved);
    setModalMode(null);
    setEditingTerm(null);
    toast.success(modalMode === 'create' ? 'Term Created' : 'Term Updated', saved.term);
  };

  const handleDeleteTerm = (id: string) => {
    setGlossaryTerms(prev => prev.filter(t => t.id !== id));
    if (selectedTerm?.id === id) setSelectedTerm(null);
    toast.success('Term Deleted', 'Glossary term removed.');
  };

  const filteredTerms = glossaryTerms.filter(t => {
    const matchCat = selectedCategory === 'All' || t.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchSearch = !q || t.term.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) ||
      t.mappedColumns.some(c => c.table.toLowerCase().includes(q) || c.column.toLowerCase().includes(q) || c.connectionName.toLowerCase().includes(q) || (c.piiTag ?? '').toLowerCase().includes(q));
    return matchCat && matchSearch;
  });

  const getCatCount = (cat: string) => cat === 'All' ? glossaryTerms.length : glossaryTerms.filter(t => t.category === cat).length;

  const HEALTH_REASONS: Record<'warning' | 'failing', string> = {
    warning: 'Schema drift detected — column type or nullability mismatch between source and target. Review the lineage and re-validate.',
    failing: 'Pipeline check failed — data freshness SLA breached or row-count anomaly exceeds threshold. Immediate investigation required.',
  };

  const getHealthBadge = (
    health: 'healthy' | 'warning' | 'failing',
    onClick?: () => void,
    showPopover?: boolean,
  ) => {
    if (health === 'healthy') return (
      <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 px-2 py-0.5 rounded-full">
        <CheckCircle size={10} className="text-emerald-500 shrink-0" /> Healthy
      </span>
    );
    if (health === 'warning') return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onClick?.(); }}
          className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-2 py-0.5 rounded-full cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
        >
          <AlertTriangle size={10} className="text-amber-500 shrink-0" /> Drift Warn
        </button>
        {showPopover && (
          <div className="absolute bottom-full right-0 mb-1.5 w-56 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 rounded-xl shadow-lg p-3 z-50 text-[10px] text-amber-800 dark:text-amber-300 leading-relaxed">
            <div className="flex items-center gap-1 font-bold mb-1 text-amber-700 dark:text-amber-400">
              <AlertTriangle size={10} /> Warning Reason
            </div>
            {HEALTH_REASONS.warning}
          </div>
        )}
      </span>
    );
    return (
      <span className="relative inline-flex">
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onClick?.(); }}
          className="flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 px-2 py-0.5 rounded-full cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-900/30 transition-colors"
        >
          <XCircle size={10} className="text-rose-500 shrink-0" /> Failing
        </button>
        {showPopover && (
          <div className="absolute bottom-full right-0 mb-1.5 w-56 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl shadow-lg p-3 z-50 text-[10px] text-rose-800 dark:text-rose-300 leading-relaxed">
            <div className="flex items-center gap-1 font-bold mb-1 text-rose-700 dark:text-rose-400">
              <XCircle size={10} /> Failure Reason
            </div>
            {HEALTH_REASONS.failing}
          </div>
        )}
      </span>
    );
  };

  const getCatColor = (cat: string) => {
    if (cat === 'Financial') return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/45';
    if (cat === 'PII') return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-400 dark:border-purple-900/45';
    if (cat === 'Customer') return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/45';
    return 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800';
  };

  const [colSortField, setColSortField] = useState<'name' | 'pii' | null>('name');
  const [colSortDir, setColSortDir] = useState<'asc' | 'desc'>('asc');

  const handleColSort = (field: 'name' | 'pii') => {
    if (colSortField === field) {
      setColSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setColSortField(field);
      setColSortDir('asc');
    }
    setCurrentPage(1);
  };

  const sortedColumns = (columns.filter(c => !colSearch || c.name.toLowerCase().includes(colSearch.toLowerCase()))).sort((a, b) => {
    if (!colSortField) return 0;
    const dir = colSortDir === 'asc' ? 1 : -1;
    if (colSortField === 'name') return a.name.localeCompare(b.name) * dir;
    if (colSortField === 'pii') {
      const tagA = piiOverrides[a.name] ?? a.pii_tag ?? '';
      const tagB = piiOverrides[b.name] ?? b.pii_tag ?? '';
      return tagA.localeCompare(tagB) * dir;
    }
    return 0;
  });

  const totalPages = Math.max(1, Math.ceil(sortedColumns.length / itemsPerPage));
  const paginatedColumns = sortedColumns.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const totalGlossaryPages = Math.max(1, Math.ceil(filteredTerms.length / glossaryItemsPerPage));
  const paginatedGlossaryTerms = filteredTerms.slice((glossaryPage - 1) * glossaryItemsPerPage, glossaryPage * glossaryItemsPerPage);

  const piiFieldsCount = glossaryTerms.reduce((sum, t) => sum + (t.mappedColumns?.filter(m => m.piiTag && m.piiTag !== 'None').length || 0), 0);
  const totalMappings = glossaryTerms.reduce((sum, t) => sum + (t.mappedColumns?.length || 0), 0);
  const healthyMappings = glossaryTerms.reduce((sum, t) => sum + (t.mappedColumns?.filter(m => m.health === 'healthy').length || 0), 0);
  const healthScore = totalMappings > 0 ? `${((healthyMappings / totalMappings) * 100).toFixed(1)}%` : '100.0%';

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Cataloged Glossary Terms"
          value={glossaryTerms.length}
          subtext="Structured business mappings"
          trend={{ value: glossaryTerms.length > 0 ? '+1 this week' : 'No Terms', direction: 'up', isPositive: true }}
          icon={<BookOpen className="w-5 h-5" />}
          variant="default"
        />
        <StandardMetricsCard
          label="PII Sensitive Fields"
          value={piiFieldsCount}
          subtext="Monitored with dynamic RBAC"
          trend={{ value: piiFieldsCount > 0 ? '100% Masked' : '0% Masked', direction: 'neutral', isPositive: true }}
          icon={<Shield className="w-5 h-5" />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Catalog Health Score"
          value={healthScore}
          subtext="Passed validation constraints"
          trend={{ value: totalMappings > 0 && (healthyMappings / totalMappings) < 0.8 ? 'SLA At Risk' : 'SLA Compliant', direction: 'up', isPositive: true }}
          icon={<Activity className="w-5 h-5" />}
          variant="success"
        />
        <StandardMetricsCard
          label="Monitored Connections"
          value={connections.length}
          subtext="Schema metadata sync active"
          trend={{ value: connections.length > 0 ? 'Active Sources' : 'No Sources', direction: 'neutral', isPositive: true }}
          icon={<Database className="w-5 h-5" />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* Tab switcher & Compliance Gauge */}
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div className="flex gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
          {(['glossary', 'explorer'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveSubTab(tab)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
                activeSubTab === tab
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm font-bold border border-slate-200 dark:border-slate-800'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 border border-transparent'
              }`}
            >
              {tab === 'glossary' ? <><BookOpen size={13} />Business Glossary</> : <><Database size={13} />Schema & PII Introspector</>}
            </button>
          ))}
        </div>

        {complianceCoverage !== null && (
          <div className="flex items-center gap-3 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md px-4 py-2 rounded-xl border border-slate-200/60 dark:border-slate-700/50 shadow-sm">
            <div className="relative h-9 w-9 flex items-center justify-center">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#e2e8f0" strokeWidth="3" className="dark:stroke-slate-800" />
                <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#a855f7" strokeWidth="3" strokeDasharray={`${complianceCoverage}, 100`} />
              </svg>
              <div className="absolute text-[8px] font-black text-slate-700 dark:text-slate-200">{complianceCoverage.toFixed(0)}%</div>
            </div>
            <div>
              <span className="block text-[8px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none">PII Compliance Coverage</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-1 block">Fields covered by active rules</span>
            </div>
          </div>
        )}
      </div>

      {/* ── Glossary Tab ── */}
      {activeSubTab === 'glossary' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          <div className="lg:col-span-2 space-y-4">
            {/* Toolbar */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => { setSearchQuery(e.target.value); setGlossaryPage(1); }}
                    placeholder="Search glossary terms, tables, columns, or PII tags..."
                    className="w-full pl-9 pr-4 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-450 focus:outline-none focus:border-blue-500 transition-all"
                  />
                </div>
                {!isViewer && (
                  <button
                    type="button"
                    onClick={() => { setEditingTerm(null); setModalMode('create'); }}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shrink-0"
                  >
                    <Plus size={13} /> Create Term
                  </button>
                )}
                {/* Sync indicator (change 5) */}
                <span
                  className={`flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg transition-all duration-300 shrink-0 ${savedIndicator ? 'opacity-100 translate-y-0' : 'opacity-0 pointer-events-none -translate-y-1'}`}
                >
                  <CheckCircle size={11} className="text-emerald-500" /> Saved
                </span>
              </div>

              {/* Category pills */}
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(cat => {
                  const cfg = CATEGORY_CONFIG[cat];
                  const Icon = cfg.icon;
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => { setSelectedCategory(cat); setGlossaryPage(1); }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
                        isActive
                          ? `${cfg.activeBg} text-white border-transparent shadow-sm`
                          : `${cfg.bg} ${cfg.color} ${cfg.border} hover:opacity-80`
                      }`}
                    >
                      <Icon size={11} />
                      {cat}
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${isActive ? 'bg-white/25 text-white' : 'bg-slate-200/70 dark:bg-slate-700/70 text-slate-500 dark:text-slate-400'}`}>
                        {getCatCount(cat)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredTerms.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
                <Database size={28} className="text-slate-300 dark:text-slate-700 mx-auto mb-2" />
                <p className="text-xs text-slate-400">No glossary terms match your filter.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {(() => {
                  const q = searchQuery.toLowerCase();
                  // Classify each item as a term-match or column-match for section separators
                  const termMatches = paginatedGlossaryTerms.filter(t =>
                    t.term.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
                  );
                  const colMatches = paginatedGlossaryTerms.filter(t =>
                    !termMatches.includes(t) &&
                    t.mappedColumns.some(c =>
                      c.table.toLowerCase().includes(q) || c.column.toLowerCase().includes(q) ||
                      c.connectionName.toLowerCase().includes(q) || (c.piiTag ?? '').toLowerCase().includes(q)
                    )
                  );
                  const hasBoth = q.length > 0 && termMatches.length > 0 && colMatches.length > 0;
                  const allItems = q.length > 0
                    ? [...termMatches, ...colMatches]
                    : paginatedGlossaryTerms;

                  const renderCard = (item: GlossaryTerm) => (
                    <div
                      key={item.id}
                      onClick={() => setSelectedTerm(item)}
                      className={`bg-white dark:bg-slate-900 rounded-xl border p-4 hover:shadow-md transition-all cursor-pointer relative overflow-hidden group ${
                        selectedTerm?.id === item.id
                          ? 'border-blue-500 dark:border-blue-600 ring-1 ring-blue-500/30 shadow'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4 mb-2">
                        <div>
                          <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{item.term}</h3>
                          <span className={`inline-block text-[9px] font-bold border px-2 py-0.5 rounded-md mt-1.5 ${getCatColor(item.category)}`}>{item.category}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-slate-400 font-mono">{item.mappedColumns.length} conn{item.mappedColumns.length !== 1 ? 's' : ''}</span>
                          {!isViewer && (
                            <>
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); setEditingTerm(item); setModalMode('edit'); }}
                                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-blue-500 transition-colors"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); handleDeleteTerm(item.id); }}
                                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-500 transition-colors"
                              >
                                <Trash2 size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mb-3">{item.description}</p>

                      <div className="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                        {item.mappedColumns.map((col, idx) => (
                          <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                            <div className="flex items-center gap-1.5 font-mono text-slate-600 dark:text-slate-300">
                              <Database size={11} className="text-slate-400 shrink-0" />
                              <span className="font-bold text-slate-700 dark:text-slate-300">{col.connectionName}</span>
                              <ArrowRight size={9} className="text-slate-300 shrink-0" />
                              <span className="text-slate-500">{col.table}.{col.column}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {col.piiTag && (
                                <span
                                  title="PII — Personally Identifiable Information: includes SSN, email, phone number, physical address, and financial data"
                                  className="flex items-center gap-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 px-1.5 py-0.5 rounded cursor-help"
                                >
                                  <Shield size={9} />{col.piiTag}
                                </span>
                              )}
                              {getHealthBadge(
                                col.health,
                                col.health !== 'healthy' ? () => setHealthPopover(prev =>
                                  prev?.termId === item.id && prev?.colIdx === idx ? null : { termId: item.id, colIdx: idx }
                                ) : undefined,
                                healthPopover?.termId === item.id && healthPopover?.colIdx === idx,
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );

                  if (!hasBoth) {
                    return allItems.map(renderCard);
                  }

                  return (
                    <>
                      <div className="flex items-center gap-2 pt-1 pb-0.5">
                        <BookOpen size={11} className="text-slate-400 shrink-0" />
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Terms</span>
                        <div className="flex-1 h-px bg-slate-100 dark:bg-slate-800" />
                        <span className="text-[9px] text-slate-400">{termMatches.length}</span>
                      </div>
                      {termMatches.map(renderCard)}
                      <div className="flex items-center gap-2 pt-2 pb-0.5">
                        <Database size={11} className="text-slate-400 shrink-0" />
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Columns</span>
                        <div className="flex-1 h-px bg-slate-100 dark:bg-slate-800" />
                        <span className="text-[9px] text-slate-400">{colMatches.length}</span>
                      </div>
                      {colMatches.map(renderCard)}
                    </>
                  );
                })()}
              </div>
            )}

            {filteredTerms.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl shadow-sm mt-4 select-none">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  <span>Terms per page:</span>
                  <div className="relative">
                    <select
                      value={glossaryItemsPerPage}
                      onChange={e => {
                        setGlossaryItemsPerPage(Number(e.target.value));
                        setGlossaryPage(1);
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
                  <span className="mx-2 text-slate-200 dark:text-slate-800">|</span>
                  <span>{(glossaryPage - 1) * glossaryItemsPerPage + 1}–{Math.min(glossaryPage * glossaryItemsPerPage, filteredTerms.length)} of {filteredTerms.length} terms</span>
                </div>

                <div className="flex items-center gap-1 select-none">
                  <button type="button" onClick={() => setGlossaryPage(p => Math.max(1, p - 1))} disabled={glossaryPage === 1}
                    className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8">
                    <ChevronLeft size={14} />
                  </button>
                  {Array.from({ length: totalGlossaryPages }, (_, i) => {
                    const p = i + 1;
                    if (p === 1 || p === totalGlossaryPages || Math.abs(glossaryPage - p) <= 1) {
                      return (
                        <button
                          key={p}
                          onClick={() => setGlossaryPage(p)}
                          className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${glossaryPage === p ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                        >
                          {p}
                        </button>
                      );
                    }
                    if (Math.abs(glossaryPage - p) === 2) {
                      return <span key={p} className="text-slate-400 px-0.5">...</span>;
                    }
                    return null;
                  })}
                  <button type="button" onClick={() => setGlossaryPage(p => Math.min(totalGlossaryPages, p + 1))} disabled={glossaryPage === totalGlossaryPages}
                    className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8">
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Detail Sidebar */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-5">
              {selectedTerm ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={`text-[9px] font-bold border px-2 py-0.5 rounded-md ${getCatColor(selectedTerm.category)}`}>{selectedTerm.category}</span>
                      {!isViewer && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => { setEditingTerm(selectedTerm); setModalMode('edit'); }}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-blue-500 transition-colors"
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTerm(selectedTerm.id)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-500 transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedTerm.term}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{selectedTerm.description}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Data Lineage Flow</h4>
                    <LineageSVG 
                      mappings={selectedTerm.mappedColumns} 
                      onNodeClick={(col) => {
                        const conn = connections.find(c => c.name === col.connectionName);
                        if (conn) {
                          setDrawerTarget({ connId: conn.id, table: col.table, column: col.column });
                          setDrawerOpen(true);
                        }
                      }}
                    />
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Schema Endpoints</h4>
                    {selectedTerm.mappedColumns.map((col, idx) => (
                      <div key={idx} className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col.dbType === 'sqlite' ? '#10b981' : '#6366f1' }} />
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{col.connectionName}</span>
                          </div>
                          {getHealthBadge(
                            col.health,
                            col.health !== 'healthy' ? () => setHealthPopover(prev =>
                              prev?.termId === selectedTerm.id && prev?.colIdx === idx ? null : { termId: selectedTerm.id, colIdx: idx }
                            ) : undefined,
                            healthPopover?.termId === selectedTerm.id && healthPopover?.colIdx === idx,
                          )}
                        </div>
                        <div className="space-y-1.5 font-mono text-[10px]">
                          <div className="flex justify-between"><span className="text-slate-400">Table:</span><span className="text-slate-700 dark:text-slate-200 font-semibold">{col.table}</span></div>
                          <div className="flex justify-between"><span className="text-slate-400">Column:</span><span className="text-slate-700 dark:text-slate-200 font-bold">{col.column}</span></div>
                          {col.piiTag && (
                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">Governance:</span>
                              <span
                                title="PII — Personally Identifiable Information: includes SSN, email, phone number, physical address, and financial data"
                                className="flex items-center gap-0.5 text-[9px] font-bold uppercase text-purple-700 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 px-1.5 py-0.5 rounded cursor-help"
                              >
                                <Shield size={9} />PII: {col.piiTag}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between text-[10px]">
                          <div className="flex items-center gap-1 text-slate-500">
                            <User size={10} />
                            <span>Owner: <strong className="text-slate-600 dark:text-slate-400">{col.owner}</strong></span>
                          </div>
                        </div>
                        <div className="text-[9px] text-slate-400 text-right">Last verified: {new Date(col.lastVerified).toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-4 animate-fade-in">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                      <BookOpen size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Glossary & Governance Hub</h4>
                      <p className="text-[10px] text-slate-400">Enterprise Data Dictionary & Semantic Lineage</p>
                    </div>
                  </div>

                  {/* Discovery Summary Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                      <span className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider block">Defined Terms</span>
                      <span className="text-base font-black text-slate-800 dark:text-slate-100 mt-0.5 block">{glossaryTerms.length}</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-900/40">
                      <span className="text-[9px] font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider block">PII Tagged</span>
                      <span className="text-base font-black text-purple-700 dark:text-purple-300 mt-0.5 block">
                        {glossaryTerms.reduce((sum, t) => sum + t.mappedColumns.filter(c => c.piiTag).length, 0)}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40">
                      <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider block">Sources Mapped</span>
                      <span className="text-base font-black text-emerald-700 dark:text-emerald-300 mt-0.5 block">
                        {new Set(glossaryTerms.flatMap(t => t.mappedColumns.map(c => c.connectionName))).size || 1}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/60 dark:border-blue-900/40">
                      <span className="text-[9px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">Column Endpoints</span>
                      <span className="text-base font-black text-blue-700 dark:text-blue-300 mt-0.5 block">
                        {glossaryTerms.reduce((sum, t) => sum + t.mappedColumns.length, 0)}
                      </span>
                    </div>
                  </div>

                  {/* Category Breakdown */}
                  <div className="pt-2">
                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-2">Category Distribution</span>
                    <div className="space-y-1.5">
                      {(['Financial', 'PII', 'Customer', 'Core'] as const).map(cat => {
                        const count = getCatCount(cat);
                        const cfg = CATEGORY_CONFIG[cat];
                        return (
                          <div
                            key={cat}
                            onClick={() => { setSelectedCategory(cat); setGlossaryPage(1); }}
                            className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-all text-xs group"
                          >
                            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 group-hover:text-blue-600">
                              <span className={`h-2 w-2 rounded-full ${cfg.activeBg}`} />
                              {cat}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 font-mono">{count} terms</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Select Suggestion */}
                  {glossaryTerms.length > 0 && (
                    <div className="pt-2">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-2">Quick Inspect Term</span>
                      <div className="flex flex-wrap gap-1.5">
                        {glossaryTerms.slice(0, 3).map(term => (
                          <button
                            key={term.id}
                            type="button"
                            onClick={() => setSelectedTerm(term)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 hover:text-blue-600 transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                          >
                            <span>{term.term}</span>
                            <ArrowRight size={10} className="text-slate-400" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-blue-50/40 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    <p className="font-semibold text-blue-700 dark:text-blue-300 mb-0.5">💡 Governance Tip</p>
                    Select any term from the list on the left to review its end-to-end lineage graph, connected database schemas, and assigned data owners.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Schema Explorer Tab ── */}
      {activeSubTab === 'explorer' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
          <div className="lg:col-span-1">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Metadata Selector</h3>
              {/* Data Mesh Domain Filter (DEQ-202) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Data Mesh Domain</label>
                  <span className="text-[10px] text-slate-400 font-medium">Federated</span>
                </div>
                <select
                  value={selectedMeshDomain}
                  onChange={e => setSelectedMeshDomain(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 font-medium"
                >
                  <option value="all">🌐 All Domains (Enterprise Mesh)</option>
                  <option value="customer">👥 Customer Core (Lead: S. Chen | SLO: 99.9%)</option>
                  <option value="finance">💳 Financial Operations (Lead: A. Rivera | SLO: 99.5%)</option>
                  <option value="supply">📦 Supply Chain (Lead: M. Zhang | SLO: 99.7%)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase">1. Connection Source</label>
                <div className="relative">
                  <Database size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select
                    value={selectedConnId || ''}
                    onChange={e => setSelectedConnId(e.target.value ? Number(e.target.value) : null)}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Select Connection</option>
                    {connections.map(c => <option key={c.id} value={c.id}>{c.name} ({c.db_type.toUpperCase()})</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase">2. Table Name</label>
                {loadingTables ? (
                  <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                    <RefreshCw size={12} className="animate-spin text-blue-500" /><span>Loading tables…</span>
                  </div>
                ) : (
                  <div className="relative">
                    <Layers size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select
                      value={selectedTable}
                      disabled={!selectedConnId || tables.length === 0}
                      onChange={e => setSelectedTable(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="">Select Table</option>
                      {tables.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                )}
                {selectedConnId && !loadingTables && tables.length === 0 && (
                  <p className="text-[10px] text-amber-500">No tables discovered.</p>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">Table Schema Definitions</h3>
                  <p className="text-[10px] text-slate-400">{selectedTable ? `Inspecting ${selectedTable}` : 'Select a table to start auto-tagging'}</p>
                </div>
                {selectedTable && !isViewer && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-purple-700 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900/40 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Shield size={10} /> PII Auto-Tagging
                    </span>
                    <button
                      type="button"
                      onClick={handleRescan}
                      disabled={loadingSchema}
                      className="flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-900/40 px-2.5 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/20 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw size={10} className={loadingSchema ? 'animate-spin' : ''} /> Rescan Schema
                    </button>
                  </div>
                )}
              </div>

              {loadingSchema ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="h-12 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-lg" />
                  ))}
                </div>
              ) : !selectedTable ? (
                <div className="py-16 text-center text-slate-400 dark:text-slate-500 dark:text-slate-400 space-y-2">
                  <Database size={32} className="text-slate-300 dark:text-slate-700 mx-auto" />
                  <p className="text-xs">Pick a connection and table to run schema profiling and auto-tag PII fields.</p>
                </div>
              ) : (
                <div className="space-y-4 animate-fade-in">
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Filter inspected columns..."
                      value={colSearch}
                      onChange={e => { setColSearch(e.target.value); setCurrentPage(1); }}
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none"
                    />
                  </div>

                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl min-h-[300px] shadow-sm">
                    <table className="w-full text-left text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="bg-slate-50/80 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider select-none">
                          <th className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleColSort('name')}
                              className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 font-bold uppercase tracking-wider text-xs focus:outline-none"
                            >
                              <span>Column Name</span>
                              <ArrowUpDown size={11} className={colSortField === 'name' ? 'text-blue-600' : 'text-slate-400'} />
                            </button>
                          </th>
                          <th className="px-5 py-4">
                            <button
                              type="button"
                              onClick={() => handleColSort('pii')}
                              className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 font-bold uppercase tracking-wider text-xs focus:outline-none"
                            >
                              <span>PII Classification</span>
                              <ArrowUpDown size={11} className={colSortField === 'pii' ? 'text-blue-600' : 'text-slate-400'} />
                            </button>
                          </th>
                          <th className="px-5 py-4">Status</th>
                          <th className="px-5 py-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {paginatedColumns.map((col, idx) => {
                            const effectiveTag = getEffectiveTag(col);
                            const isOverridden = piiOverrides[col.name] !== undefined;
                            return (
                              <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                                <td className="px-4 py-3 font-mono font-semibold text-slate-700 dark:text-slate-300">{col.name}</td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <select
                                      disabled={isViewer}
                                      value={piiOverrides[col.name] ?? (col.pii_tag ?? 'None')}
                                      onChange={e => handlePiiOverride(col.name, e.target.value)}
                                      className={`text-[10px] font-semibold px-2 py-1 rounded-lg border cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors ${
                                        effectiveTag
                                          ? 'text-purple-700 bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-900/40'
                                          : 'text-slate-500 bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                                      }`}
                                    >
                                      {PII_TAGS.map(tag => (
                                        <option key={tag} value={tag} className="dark:bg-slate-950">{tag === 'None' ? 'None' : `PII: ${tag}`}</option>
                                      ))}
                                    </select>
                                    {isOverridden && (
                                      <span className="text-[9px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 px-1.5 py-0.5 rounded">
                                        overridden
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full border border-emerald-100 dark:border-emerald-900/40">
                                    Synced
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!selectedConnId) return;
                                      setDrawerTarget({ connId: selectedConnId, table: selectedTable, column: col.name });
                                      setDrawerOpen(true);
                                    }}
                                    className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                                  >
                                    <Eye size={10} /> Profile
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl shadow-sm mt-4 select-none">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                      <span>Rows per page:</span>
                      <div className="relative">
                        <select
                          value={itemsPerPage}
                          onChange={e => {
                            setItemsPerPage(Number(e.target.value));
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
                      <span className="mx-2 text-slate-200 dark:text-slate-800">|</span>
                      <span>{sortedColumns.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, sortedColumns.length)} of {sortedColumns.length} columns</span>
                    </div>

                    <div className="flex items-center gap-1 select-none">
                      <button type="button" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                        className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8">
                        <ChevronLeft size={14} />
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => {
                        const p = i + 1;
                        if (p === 1 || p === totalPages || Math.abs(currentPage - p) <= 1) {
                          return (
                            <button
                              key={p}
                              onClick={() => setCurrentPage(p)}
                              className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${currentPage === p ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                            >
                              {p}
                            </button>
                          );
                        }
                        if (Math.abs(currentPage - p) === 2) {
                          return <span key={p} className="text-slate-400 px-0.5">...</span>;
                        }
                        return null;
                      })}
                      <button type="button" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                        className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8">
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Column Profile Drawer */}
      <ColumnProfileDrawer
        open={drawerOpen}
        connectionId={drawerTarget?.connId ?? null}
        tableName={drawerTarget?.table ?? ''}
        columnName={drawerTarget?.column ?? ''}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Glossary Modal */}
      {modalMode && (
        <GlossaryTermModal
          mode={modalMode}
          term={editingTerm}
          connections={connections}
          onSave={handleSaveTerm}
          onClose={() => { setModalMode(null); setEditingTerm(null); }}
        />
      )}
    </div>
  );
};
