import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { GitBranch, Search, CheckCircle, XCircle, Clock, Database, ArrowRight, X, Layers, ArrowLeft, ZoomIn, ZoomOut, Maximize2, Download, AlertTriangle, LayoutGrid, List, Play, Loader2 } from 'lucide-react';
import { apiService } from '../services/api';

interface Connection {
  id: number;
  name: string;
  db_type: string;
  connection_details: Record<string, string>;
}

interface Pipeline {
  id: number;
  name: string;
  description: string;
  source_table: string;
  target_table: string;
  key_columns: string[];
  compare_columns: any[];
  status: string;
  source_conn_id: number;
  target_conn_id: number;
  parent_pipeline_id?: number | null;
}

interface Job {
  id: number;
  pipeline_id: number;
  status: string;
  started_at: string;
  completed_at: string | null;
}

interface LineageNode {
  pipeline: Pipeline;
  sourceConnection: Connection | null;
  targetConnection: Connection | null;
  lastJob: Job | null;
}

const DB_COLORS: Record<string, string> = {
  sqlite: '#10b981',
  postgresql: '#6366f1',
  oracle: '#f43f5e',
  snowflake: '#06b6d4',
  bigquery: '#8b5cf6',
  databricks: '#f59e0b',
  mssql: '#3b82f6',
  sftp: '#14b8a6',
};

function getDbColor(dbType: string) {
  return DB_COLORS[dbType?.toLowerCase()] ?? '#6366f1';
}

function escapeXml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function DbTypeBadge({ dbType }: { dbType: string }) {
  const color = getDbColor(dbType);
  return (
    <span className="px-2 py-0.5 rounded-md text-[8px] font-bold uppercase tracking-wider"
      style={{ backgroundColor: `${color}20`, color, border: `1px solid ${color}40` }}>
      {dbType || 'unknown'}
    </span>
  );
}

const AnimatedEdge = React.memo(function AnimatedEdge({ svgRef, fromId, toId, status, tick, highlighted, faded }: {
  svgRef: React.RefObject<SVGSVGElement>;
  fromId: string;
  toId: string;
  status: string;
  tick: number;
  highlighted?: boolean;
  faded?: boolean;
}) {
  const baseColor = status === 'passed' ? '#10b981' : status === 'failed' ? '#f43f5e' : '#6366f1';
  const color = highlighted ? '#06b6d4' : baseColor;
  const strokeOpacity = faded ? 0.01 : highlighted ? 0.9 : 0.7;
  const bgOpacity = faded ? 0.01 : highlighted ? 0.25 : 0.08;
  const [path, setPath] = useState('');
  const rafRef = useRef<number>(0);

  const calcPath = useCallback(() => {
    if (!svgRef.current) return;
    const svgRect = svgRef.current.getBoundingClientRect();
    const fromEl = document.getElementById(fromId);
    const toEl = document.getElementById(toId);
    if (!fromEl || !toEl) return;

    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();

    if (fromRect.width === 0 || toRect.width === 0) return;

    const x1 = fromRect.right - svgRect.left;
    const y1 = fromRect.top + fromRect.height / 2 - svgRect.top;
    const x2 = toRect.left - svgRect.left;
    const y2 = toRect.top + toRect.height / 2 - svgRect.top;
    const cx = (x1 + x2) / 2;

    setPath(`M ${x1} ${y1} C ${cx} ${y1} ${cx} ${y2} ${x2} ${y2}`);
  }, [fromId, toId, svgRef]);

  useLayoutEffect(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(calcPath);
    });
    return () => cancelAnimationFrame(rafRef.current);
  }, [calcPath, tick]);

  useEffect(() => {
    window.addEventListener('resize', calcPath);
    return () => window.removeEventListener('resize', calcPath);
  }, [calcPath]);

  if (!path) return null;

  return (
    <g style={{ transition: 'all 0.3s ease' }}>
      <path d={path} fill="none" stroke={color} strokeWidth={highlighted ? "8" : "6"} strokeOpacity={bgOpacity} />
      <path d={path} fill="none" stroke={color} strokeWidth={highlighted ? "2.5" : "2"} strokeOpacity={strokeOpacity} strokeLinecap="round" />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={highlighted ? "2.5" : "2"}
        strokeLinecap="round"
        strokeDasharray={highlighted ? "10 8" : "8 12"}
        strokeOpacity={faded ? 0 : 0.9}
        style={{ animation: 'dashflow 2s linear infinite' }}
      />
    </g>
  );
});

function ConnectionDetailModal({ conn, onClose, lineageData }: { conn: Connection; onClose: () => void; lineageData: LineageNode[] }) {
  const [activeTab, setActiveTab] = useState<'details' | 'impact'>('details');
  const color = getDbColor(conn.db_type);

  const directPipelines = React.useMemo(() => {
    return lineageData.filter(node => 
      node.pipeline.source_conn_id === conn.id || 
      node.pipeline.target_conn_id === conn.id
    );
  }, [lineageData, conn.id]);

  const downstreamCascade = React.useMemo(() => {
    const visited = new Set<number>();
    const cascade: LineageNode[] = [];
    const queue = directPipelines.map(node => node.pipeline.id);
    directPipelines.forEach(node => visited.add(node.pipeline.id));
    
    let index = 0;
    while (index < queue.length) {
      const currentId = queue[index++];
      lineageData.forEach(node => {
        const parentId = node.pipeline.parent_pipeline_id;
        if (parentId === currentId && !visited.has(node.pipeline.id)) {
          visited.add(node.pipeline.id);
          queue.push(node.pipeline.id);
          cascade.push(node);
        }
      });
    }
    return cascade;
  }, [lineageData, directPipelines]);

  const totalImpactCount = directPipelines.length + downstreamCascade.length;
  const severity = totalImpactCount >= 3 ? 'High' : totalImpactCount >= 1 ? 'Medium' : 'Low';
  
  const severityColor = 
    severity === 'High' ? 'text-rose-400 bg-rose-500/10 border-rose-500/20' : 
    severity === 'Medium' ? 'text-amber-400 bg-amber-500/10 border-amber-500/20' : 
    'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';

  const affectedTables = React.useMemo(() => {
    const set = new Set<string>();
    directPipelines.forEach(n => set.add(n.pipeline.target_table));
    downstreamCascade.forEach(n => set.add(n.pipeline.target_table));
    return Array.from(set);
  }, [directPipelines, downstreamCascade]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}>
      <div className="glass-panel rounded-3xl border border-white/10 w-full max-w-md shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-5 border-b border-white/5">
          <div>
            <h3 className="text-sm font-bold text-white">{conn.name}</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Connection Details & Diagnostics</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close connection detail"
            className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-all">
            <X size={16} />
          </button>
        </div>

        {/* Tab Header */}
        <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/5 mx-5 mt-4">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
              activeTab === 'details' ? 'bg-indigo-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('impact')}
            className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'impact' ? 'bg-indigo-500 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers size={10} /> Impact Diagnostics
            {totalImpactCount > 0 && (
              <span className="h-4 px-1.5 rounded-full bg-white/20 text-[8px] font-bold font-mono text-white flex items-center justify-center">
                {totalImpactCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'details' ? (
          <div className="p-5 space-y-3 max-h-[25rem] overflow-y-auto">
            <div className="flex items-center gap-3">
              <Database size={14} style={{ color }} />
              <span className="text-xs text-slate-400">Type:</span>
              <DbTypeBadge dbType={conn.db_type} />
            </div>
            {Object.entries(conn.connection_details || {}).map(([k, v]) =>
              k !== 'password' && k !== 'secret' && k !== 'token' ? (
                <div key={k} className="flex items-start gap-3 p-2 rounded-xl bg-white/3 border border-white/5">
                  <span className="text-[10px] text-slate-500 font-mono uppercase w-20 flex-shrink-0">{k}</span>
                  <span className="text-[10px] text-slate-300 font-mono break-all">{String(v)}</span>
                </div>
              ) : null
            )}
          </div>
        ) : (
          <div className="p-5 space-y-4 max-h-[25rem] overflow-y-auto">
            <div className={`p-4 rounded-2xl border ${severityColor} flex items-start gap-3`}>
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider block">Impact Severity: {severity}</span>
                <span className="text-[9px] text-slate-300 leading-normal block mt-1">
                  {totalImpactCount === 0 
                    ? "No active pipelines reference this connection. Changes will have minimal system impact." 
                    : `Modifying this connection affects ${directPipelines.length} direct pipelines and ${downstreamCascade.length} dependent cascade transformations. Proceed with extreme caution.`}
                </span>
              </div>
            </div>

            {directPipelines.length > 0 && (
              <div className="space-y-2">
                <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block">🚨 Directly Affected Pipelines ({directPipelines.length})</span>
                <div className="space-y-1.5">
                  {directPipelines.map(node => (
                    <div key={node.pipeline.id} className="p-2.5 rounded-xl bg-white/3 border border-white/5 hover:bg-white/5 transition-all">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-white truncate">{node.pipeline.name}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[7px] font-mono font-bold uppercase ${node.lastJob?.status === 'passed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                          {node.lastJob?.status || 'no runs'}
                        </span>
                      </div>
                      <div className="text-[8px] text-slate-400 font-mono mt-1">
                        Source: <span className="text-indigo-300">{node.pipeline.source_table}</span> &rarr; Target: <span className="text-emerald-300">{node.pipeline.target_table}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {downstreamCascade.length > 0 && (
              <div className="space-y-2">
                <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block">⛓️ Downstream Dependent Cascades ({downstreamCascade.length})</span>
                <div className="space-y-1.5">
                  {downstreamCascade.map(node => (
                    <div key={node.pipeline.id} className="p-2.5 rounded-xl bg-white/3 border border-white/5 hover:bg-white/5 transition-all pl-5 relative">
                      <div className="absolute left-2.5 top-0 bottom-0 border-l border-indigo-500/20" />
                      <div className="absolute left-2.5 top-1/2 -translate-y-1/2 w-1.5 border-t border-indigo-500/20" />
                      
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-slate-300 truncate">{node.pipeline.name}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[7px] font-mono font-bold uppercase ${node.lastJob?.status === 'passed' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                          {node.lastJob?.status || 'no runs'}
                        </span>
                      </div>
                      <div className="text-[8px] text-slate-400 font-mono mt-1">
                        Triggered via Parent Pipeline
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {affectedTables.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/5">
                <span className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block">📊 Downstream Data Assets At Risk</span>
                <div className="flex flex-wrap gap-1.5">
                  {affectedTables.map((t, i) => (
                    <span key={i} className="px-2 py-1 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono text-[8px]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {totalImpactCount > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/10 text-amber-300 text-[8px] flex items-center gap-1.5 leading-normal">
                <AlertTriangle size={12} className="shrink-0" />
                <span>Warnings: Triggering configuration updates will alert standard Slack channels and PagerDuty endpoints.</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ColumnMappingPanel({ node, onClose, onTraceColumn, onRunPipeline, runningPipelineId }: {
  node: LineageNode;
  onClose: () => void;
  onTraceColumn: (col: string) => void;
  onRunPipeline: (pipelineId: number) => Promise<void>;
  runningPipelineId: number | null;
}) {
  const { pipeline, lastJob } = node;

  const keyColumns = Array.isArray(pipeline.key_columns)
    ? pipeline.key_columns
    : typeof pipeline.key_columns === 'string'
    ? (pipeline.key_columns as string).split(',').map(s => s.trim()).filter(Boolean)
    : [];

  const compareCols: Array<{ source: string; target: string; type: string }> = [];
  const rawCompare = Array.isArray(pipeline.compare_columns) ? pipeline.compare_columns : [];
  rawCompare.forEach(c => {
    if (typeof c === 'string') {
      compareCols.push({ source: c, target: c, type: 'direct' });
    } else if (c && typeof c === 'object' && c.source && c.target) {
      compareCols.push({ source: c.source, target: c.target, type: c.source === c.target ? 'direct' : 'alias' });
    }
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}>
      <div className="glass-panel rounded-3xl border border-white/10 w-full max-w-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-5 border-b border-white/5">
          <div>
            <h3 className="text-sm font-bold text-white">{pipeline.name}</h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Column-Level Provenance Map</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close column mapping panel"
            className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-all">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="glass-panel p-3 rounded-xl border border-indigo-500/20">
              <span className="text-[8px] text-slate-400 uppercase block mb-1">Source Table</span>
              <span className="text-xs font-bold text-indigo-400 font-mono">{pipeline.source_table}</span>
            </div>
            <div className="flex items-center justify-center">
              <ArrowRight size={16} className="text-slate-500" />
            </div>
            <div className="glass-panel p-3 rounded-xl border border-emerald-500/20">
              <span className="text-[8px] text-slate-400 uppercase block mb-1">Target Table</span>
              <span className="text-xs font-bold text-emerald-400 font-mono">{pipeline.target_table}</span>
            </div>
          </div>

          {keyColumns.length > 0 && (
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-2">🔑 Join Keys</span>
              <div className="flex flex-wrap gap-2">
                {keyColumns.map((k, i) => (
                  <span key={i} className="px-3 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] font-mono font-bold flex items-center gap-1.5 hover:bg-indigo-500/20 cursor-pointer group transition-all"
                    onClick={() => { onTraceColumn(k); onClose(); }}
                    title={`Trace key '${k}' globally`}
                  >
                    {k}
                    <GitBranch size={9} className="opacity-0 group-hover:opacity-100 text-indigo-400 transition-all font-bold" />
                  </span>
                ))}
              </div>
            </div>
          )}

          {compareCols.length > 0 && (
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-2">⚖️ Column Mappings</span>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {compareCols.map((col, i) => (
                  <div key={i} className="flex items-center gap-3 p-2 rounded-xl bg-white/3 border border-white/5 hover:bg-white/5 transition-all group">
                    <span className="text-[10px] font-mono text-slate-300 flex-1">{col.source}</span>
                    <button
                      type="button"
                      onClick={() => {
                        onTraceColumn(col.source);
                        onClose();
                      }}
                      className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 text-[9px] font-bold text-cyan-400 uppercase transition-all flex items-center gap-1 select-none cursor-pointer"
                      title={`Trace '${col.source}' column globally`}
                    >
                      <GitBranch size={9} /> Trace
                    </button>
                    <span className={`px-2 py-0.5 rounded text-[8px] font-bold uppercase ${col.type === 'direct' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>
                      {col.type === 'direct' ? '⚖️ Match' : '🔀 Alias'}
                    </span>
                    <span className="text-[10px] font-mono text-slate-300 flex-1 text-right">{col.target}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-4">
            <div className="flex-1">
              {lastJob ? (
                <div className={`p-2.5 rounded-xl border flex items-center gap-2 max-w-xs ${lastJob.status === 'passed' ? 'bg-emerald-500/5 border-emerald-500/10' : 'bg-rose-500/5 border-rose-500/10'}`}>
                  {lastJob.status === 'passed' ? <CheckCircle size={13} className="text-emerald-400" /> : <XCircle size={13} className="text-rose-400" />}
                  <div>
                    <span className={`text-[9px] font-bold uppercase block ${lastJob.status === 'passed' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      Last Run: {lastJob.status.toUpperCase()}
                    </span>
                    <span className="text-[8px] text-slate-500 block">{new Date(lastJob.started_at).toLocaleString()}</span>
                  </div>
                </div>
              ) : (
                <span className="text-[9px] text-slate-500 italic">No runs yet.</span>
              )}
            </div>

            <button
              type="button"
              disabled={runningPipelineId === pipeline.id}
              onClick={() => onRunPipeline(pipeline.id)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all select-none cursor-pointer ${
                runningPipelineId === pipeline.id
                  ? 'bg-white/5 text-slate-400 border border-white/5 cursor-not-allowed'
                  : 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-md shadow-indigo-500/15'
              }`}
            >
              {runningPipelineId === pipeline.id ? (
                <Loader2 size={12} className="animate-spin text-indigo-400" />
              ) : (
                <Play size={10} fill="currentColor" />
              )}
              {runningPipelineId === pipeline.id ? 'Validating...' : 'Execute'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const DataLineage: React.FC = () => {
  const [lineageData, setLineageData] = useState<LineageNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'card' | 'table'>('table');
  const [selectedNode, setSelectedNode] = useState<LineageNode | null>(null);
  const [selectedConn, setSelectedConn] = useState<Connection | null>(null);
  const [viewport, setViewport] = useState({ zoom: 1, pan: { x: 0, y: 0 }, tick: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [tracedColumn, setTracedColumn] = useState<string | null>(null);
  const [runningPipelineId, setRunningPipelineId] = useState<number | null>(null);

  const handleRunPipeline = useCallback(async (pipelineId: number, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setRunningPipelineId(pipelineId);
    try {
      await apiService.runPipeline(pipelineId);
      setTimeout(async () => {
        try {
          const data = await apiService.getPipelineLineage();
          setLineageData(data || []);
          setSelectedNode(prev => {
            if (prev && prev.pipeline.id === pipelineId) {
              const updatedNode = (data || []).find(n => n.pipeline.id === pipelineId);
              return updatedNode || prev;
            }
            return prev;
          });
        } catch (err) {
          console.error("Failed to update lineage data:", err);
        } finally {
          setRunningPipelineId(null);
        }
      }, 3000);
    } catch (err) {
      console.error("Failed to run pipeline in lineage page:", err);
      setRunningPipelineId(null);
    }
  }, []);

  const allColumns = React.useMemo(() => {
    const cols = new Set<string>();
    lineageData.forEach(node => {
      const { pipeline } = node;
      const keys = Array.isArray(pipeline.key_columns)
        ? pipeline.key_columns
        : typeof pipeline.key_columns === 'string'
        ? (pipeline.key_columns as string).split(',').map(s => s.trim()).filter(Boolean)
        : [];
      keys.forEach(k => cols.add(k));

      const rawCompare = Array.isArray(pipeline.compare_columns) ? pipeline.compare_columns : [];
      rawCompare.forEach(c => {
        if (typeof c === 'string') {
          cols.add(c);
        } else if (c && typeof c === 'object') {
          if (c.source) cols.add(c.source);
          if (c.target) cols.add(c.target);
        }
      });
    });
    return Array.from(cols).sort();
  }, [lineageData]);

  const nodeMatchesTrace = useCallback((node: LineageNode, col: string | null) => {
    if (!col) return true;
    const { pipeline } = node;
    const keys = Array.isArray(pipeline.key_columns)
      ? pipeline.key_columns
      : typeof pipeline.key_columns === 'string'
      ? (pipeline.key_columns as string).split(',').map(s => s.trim()).filter(Boolean)
      : [];
    if (keys.includes(col)) return true;

    const rawCompare = Array.isArray(pipeline.compare_columns) ? pipeline.compare_columns : [];
    let found = false;
    rawCompare.forEach(c => {
      if (typeof c === 'string') {
        if (c === col) found = true;
      } else if (c && typeof c === 'object') {
        if (c.source === col || c.target === col) found = true;
      }
    });
    return found;
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterStatus, tracedColumn]);

  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ startX: 0, startY: 0, panX: 0, panY: 0 });
  const paginatedRef = useRef<LineageNode[]>([]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterStatus]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        await apiService.initialize();
        const data = await apiService.getPipelineLineage();
        setLineageData(data || []);
      } catch {
        setLineageData([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Trigger edge recalculation after data loads
  useEffect(() => {
    if (lineageData.length === 0) return;
    const t = setTimeout(() => setViewport(prev => ({ ...prev, tick: prev.tick + 1 })), 150);
    return () => clearTimeout(t);
  }, [lineageData]);

  // Non-passive wheel handler for zoom-toward-cursor
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      setViewport(prev => {
        const newZoom = Math.min(3, Math.max(0.3, prev.zoom * factor));
        return {
          zoom: newZoom,
          pan: {
            x: mouseX - (mouseX - prev.pan.x) * (newZoom / prev.zoom),
            y: mouseY - (mouseY - prev.pan.y) * (newZoom / prev.zoom),
          },
          tick: prev.tick + 1,
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: viewport.pan.x, panY: viewport.pan.y };
  }, [viewport.pan.x, viewport.pan.y]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setViewport(prev => ({
      ...prev,
      pan: { x: dragRef.current.panX + dx, y: dragRef.current.panY + dy },
      tick: prev.tick + 1,
    }));
  }, [isDragging]);

  const handleMouseUp = useCallback(() => setIsDragging(false), []);

  const handleExportSVG = useCallback(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svgRect = svgEl.getBoundingClientRect();
    const W = Math.round(svgRect.width);
    const H = Math.round(svgRect.height);

    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`;
    s += `<rect width="${W}" height="${H}" fill="#0f1118"/>`;
    // Copy live edge paths from the overlay SVG
    svgEl.querySelectorAll('g').forEach(g => { s += g.outerHTML; });
    // Draw node boxes and labels
    paginatedRef.current.forEach(node => {
      const nodeStatus = node.lastJob?.status;
      const pipeColor = nodeStatus === 'passed' ? '#10b981' : nodeStatus === 'failed' ? '#f43f5e' : '#6366f1';
      [
        { id: `src-node-${node.pipeline.id}`, label: node.sourceConnection?.name ?? 'Unknown', sub: node.pipeline.source_table, color: '#6366f1' },
        { id: `pipe-node-${node.pipeline.id}`, label: node.pipeline.name, sub: nodeStatus ?? 'no runs', color: pipeColor },
        { id: `tgt-node-${node.pipeline.id}`, label: node.targetConnection?.name ?? 'Unknown', sub: node.pipeline.target_table, color: '#10b981' },
      ].forEach(({ id, label, sub, color }) => {
        const el = document.getElementById(id);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const x = Math.round(r.left - svgRect.left);
        const y = Math.round(r.top - svgRect.top);
        const w = Math.round(r.width);
        const h = Math.round(r.height);
        s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${color}1a" stroke="${color}66" stroke-width="1"/>`;
        s += `<text x="${x + 8}" y="${y + 16}" font-family="monospace" font-size="9" fill="white">${escapeXml(label.slice(0, 24))}</text>`;
        s += `<text x="${x + 8}" y="${y + 28}" font-family="monospace" font-size="8" fill="${color}">${escapeXml(sub.slice(0, 28))}</text>`;
      });
    });
    s += '</svg>';

    const blob = new Blob([s], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `aegis_lineage_${new Date().toISOString().split('T')[0]}.svg`;
    a.click();
  }, []);

  const filtered = lineageData.filter(n => {
    const matchSearch = !search ||
      n.pipeline.name.toLowerCase().includes(search.toLowerCase()) ||
      n.pipeline.source_table.toLowerCase().includes(search.toLowerCase()) ||
      n.pipeline.target_table.toLowerCase().includes(search.toLowerCase());

    const jobStatus = n.lastJob?.status ?? 'no_runs';
    const matchStatus = filterStatus === 'all' ||
      (filterStatus === 'passed' && jobStatus === 'passed') ||
      (filterStatus === 'failed' && jobStatus === 'failed') ||
      (filterStatus === 'no_runs' && !n.lastJob);

    return matchSearch && matchStatus;
  });

  const ITEMS_PER_PAGE = 5;
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  const paginated = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
  paginatedRef.current = paginated;

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">

      <style>{`@keyframes dashflow { to { stroke-dashoffset: -20; } }`}</style>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-3">
            <GitBranch size={24} className="text-indigo-400" />
            Data Lineage Graph
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Scroll to zoom · drag to pan · click source/target nodes to inspect connections
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Search */}
          <div className="relative">
            <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search pipelines..."
              className="pl-8 pr-3 py-2 text-xs rounded-xl bg-white/5 border border-white/10 text-slate-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500/40 w-44"
            />
          </div>

          {/* Status filter */}
          <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/5">
            {['all', 'passed', 'failed', 'no_runs'].map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setFilterStatus(f)}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                  filterStatus === f ? 'bg-indigo-500 text-white shadow-lg' : 'text-slate-400 hover:text-white'
                }`}
              >
                {f === 'no_runs' ? 'No Runs' : f}
              </button>
            ))}
          </div>

          {/* Column Trace Selector */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-white/5 border border-white/5">
            <Layers size={11} className={tracedColumn ? "text-cyan-400 animate-pulse ml-1" : "text-slate-500 ml-1"} />
            <select
              id="column-trace-select"
              title="Select a column to trace its lineage"
              value={tracedColumn || ''}
              onChange={e => setTracedColumn(e.target.value || null)}
              className="bg-transparent rounded-lg px-1.5 py-0.5 text-[10px] text-slate-400 placeholder-slate-600 focus:outline-none font-mono cursor-pointer"
            >
              <option value="" className="bg-slate-900 text-slate-500">-- Trace Column --</option>
              {allColumns.map(col => (
                <option key={col} value={col} className="bg-slate-900 text-white font-mono">{col}</option>
              ))}
            </select>
            {tracedColumn && (
              <button
                type="button"
                onClick={() => setTracedColumn(null)}
                className="p-1 rounded bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 transition-all text-[9px] font-bold uppercase cursor-pointer"
                title="Clear Column Trace"
              >
                <X size={10} />
              </button>
            )}
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5">
            <button type="button"
              onClick={() => setViewport(prev => ({ ...prev, zoom: Math.max(0.3, +(prev.zoom - 0.1).toFixed(2)), tick: prev.tick + 1 }))}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-all" title="Zoom out">
              <ZoomOut size={13} />
            </button>
            <span className="text-[10px] font-mono text-slate-400 w-10 text-center select-none">
              {Math.round(viewport.zoom * 100)}%
            </span>
            <button type="button"
              onClick={() => setViewport(prev => ({ ...prev, zoom: Math.min(3, +(prev.zoom + 0.1).toFixed(2)), tick: prev.tick + 1 }))}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-all" title="Zoom in">
              <ZoomIn size={13} />
            </button>
            <button type="button"
              onClick={() => setViewport({ zoom: 1, pan: { x: 0, y: 0 }, tick: viewport.tick + 1 })}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-all" title="Reset view">
              <Maximize2 size={13} />
            </button>
          </div>

          {/* Export SVG */}
          <button type="button" onClick={handleExportSVG}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-500/30 text-xs font-bold text-slate-300 hover:text-white transition-all">
            <Download size={13} /> Export SVG
          </button>

          {/* View toggle */}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5">
            <button type="button" onClick={() => setViewMode('card')} title="Graph view"
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutGrid size={13} />
            </button>
            <button type="button" onClick={() => setViewMode('table')} title="Table view"
              className={`p-1.5 rounded-lg transition-all ${viewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Legend ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-6 text-[10px] font-mono text-slate-500 px-1">
        <span className="flex items-center gap-2"><span className="h-2 w-8 rounded-full bg-indigo-400/60" style={{ display: 'inline-block' }} />Source Node</span>
        <span className="flex items-center gap-2"><span className="h-2 w-8 rounded-full bg-emerald-400/60" style={{ display: 'inline-block' }} />Target Node</span>
        <span className="flex items-center gap-2"><span className="h-2 w-8 rounded-full bg-slate-600/60" style={{ display: 'inline-block' }} />Pipeline Transform</span>
        <span className="flex items-center gap-2">
          <span className="inline-block w-8 border-t-2 border-dashed border-emerald-400/60" />Passed Flow
        </span>
        <span className="flex items-center gap-2">
          <span className="inline-block w-8 border-t-2 border-dashed border-rose-400/60" />Failed Flow
        </span>
      </div>

      {/* ── Graph Area ─────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="flex items-center justify-center h-64 text-slate-500 text-xs">
          <div className="animate-spin h-5 w-5 border-2 border-indigo-500 border-t-transparent rounded-full mr-3" />
          Loading lineage graph...
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-slate-600 gap-3">
          <GitBranch size={32} className="opacity-30" />
          <p className="text-sm italic">No pipelines match your filter criteria.</p>
        </div>
      ) : (
        <>
          {viewMode === 'card' ? (<>
          {/* Zoomable / pannable container */}
          <div
            ref={containerRef}
            id="lineage-graph-container"
            className="relative rounded-2xl border border-white/5 bg-white/2 overflow-hidden select-none"
            style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            {/* SVG overlay — NOT transformed; drawn in viewport/screen space */}
            <svg
              ref={svgRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              style={{ overflow: 'visible' }}
            >
              {paginated.map(node => {
                const matches = nodeMatchesTrace(node, tracedColumn);
                const faded = tracedColumn !== null && !matches;
                const highlighted = tracedColumn !== null && matches;
                return (
                  <AnimatedEdge
                    key={`src-${node.pipeline.id}`}
                    svgRef={svgRef}
                    fromId={`src-node-${node.pipeline.id}`}
                    toId={`pipe-node-${node.pipeline.id}`}
                    status={node.lastJob?.status ?? 'none'}
                    tick={viewport.tick}
                    highlighted={highlighted}
                    faded={faded}
                  />
                );
              })}
              {paginated.map(node => {
                const matches = nodeMatchesTrace(node, tracedColumn);
                const faded = tracedColumn !== null && !matches;
                const highlighted = tracedColumn !== null && matches;
                return (
                  <AnimatedEdge
                    key={`tgt-${node.pipeline.id}`}
                    svgRef={svgRef}
                    fromId={`pipe-node-${node.pipeline.id}`}
                    toId={`tgt-node-${node.pipeline.id}`}
                    status={node.lastJob?.status ?? 'none'}
                    tick={viewport.tick}
                    highlighted={highlighted}
                    faded={faded}
                  />
                );
              })}
            </svg>

            {/* Node rows — transformed for zoom/pan */}
            <div
              className="space-y-6 p-4 relative z-0"
              style={{
                transform: `translate(${viewport.pan.x}px, ${viewport.pan.y}px) scale(${viewport.zoom})`,
                transformOrigin: '0 0',
                willChange: 'transform',
              }}
            >
              {paginated.map(node => {
                const jobStatus = node.lastJob?.status ?? 'no_runs';
                const statusColor = jobStatus === 'passed' ? '#10b981' : jobStatus === 'failed' ? '#f43f5e' : '#6366f1';

                const isTraceActive = tracedColumn !== null;
                const matches = nodeMatchesTrace(node, tracedColumn);
                const isNodeFaded = isTraceActive && !matches;
                const isNodeHighlighted = isTraceActive && matches;

                const nodeStyle = {
                  opacity: isNodeFaded ? 0.15 : 1,
                  pointerEvents: isNodeFaded ? 'none' as const : 'auto' as const,
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  boxShadow: isNodeHighlighted ? '0 0 15px rgba(6, 182, 212, 0.25)' : undefined,
                };

                return (
                  <div key={node.pipeline.id} className="grid grid-cols-7 gap-4 items-center">

                    {/* Source Node — clickable → ConnectionDetailModal */}
                    <div
                      id={`src-node-${node.pipeline.id}`}
                      onClick={() => node.sourceConnection && setSelectedConn(node.sourceConnection)}
                      onMouseDown={e => e.stopPropagation()}
                      className={`col-span-2 glass-panel p-4 rounded-2xl border hover:scale-105 transition-all cursor-pointer ${isNodeHighlighted ? 'border-[#06b6d4]' : 'border-indigo-500/20 hover:border-indigo-500/50'}`}
                      style={nodeStyle}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <div className="h-7 w-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                          <Database size={14} className="text-indigo-400" />
                        </div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold">Source</span>
                      </div>
                      <div className="font-bold text-white text-xs truncate mb-1">{node.sourceConnection?.name ?? 'Unknown'}</div>
                      <div className="font-mono text-[10px] text-indigo-300 truncate mb-2">{node.pipeline.source_table}</div>
                      {node.sourceConnection && <DbTypeBadge dbType={node.sourceConnection.db_type} />}
                    </div>

                    {/* Spacer */}
                    <div className="col-span-1" />

                    {/* Pipeline Transform Node — clickable → ColumnMappingPanel */}
                    <div
                      id={`pipe-node-${node.pipeline.id}`}
                      onClick={() => setSelectedNode(node)}
                      onMouseDown={e => e.stopPropagation()}
                      className={`col-span-1 glass-panel p-4 rounded-2xl border cursor-pointer hover:scale-105 transition-all text-center ${isNodeHighlighted ? 'border-[#06b6d4]' : ''}`}
                      style={{
                        ...nodeStyle,
                        borderColor: isNodeHighlighted ? '#06b6d4' : `${statusColor}40`,
                        backgroundColor: isNodeHighlighted ? 'rgba(6, 182, 212, 0.08)' : `${statusColor}08`,
                      }}
                    >
                      <div className="flex justify-center mb-2">
                        <div className="h-8 w-8 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: isNodeHighlighted ? 'rgba(6, 182, 212, 0.2)' : `${statusColor}20`, border: `1px solid ${isNodeHighlighted ? '#06b6d4' : `${statusColor}40`}` }}>
                          <Layers size={16} style={{ color: isNodeHighlighted ? '#06b6d4' : statusColor }} />
                        </div>
                      </div>
                      <div className="text-[9px] font-bold text-slate-300 leading-tight truncate">
                        {node.pipeline.name.split(' ').slice(0, 3).join(' ')}
                      </div>
                      <div className="mt-1.5 flex items-center justify-center gap-1">
                        {isNodeHighlighted ? (
                          <CheckCircle size={10} className="text-cyan-400 animate-pulse" />
                        ) : jobStatus === 'passed' ? (
                          <CheckCircle size={10} className="text-emerald-400" />
                        ) : jobStatus === 'failed' ? (
                          <XCircle size={10} className="text-rose-400" />
                        ) : (
                          <Clock size={10} className="text-slate-500" />
                        )}
                        <span className="text-[8px] font-bold uppercase" style={{ color: isNodeHighlighted ? '#06b6d4' : statusColor }}>
                          {isNodeHighlighted ? 'Active Trace' : jobStatus === 'no_runs' ? 'No Runs' : jobStatus}
                        </span>
                      </div>
                      {node.lastJob && (
                        <div className="text-[8px] text-slate-600 font-mono mt-1">
                          {new Date(node.lastJob.started_at).toLocaleDateString()}
                        </div>
                      )}
                    </div>

                    {/* Spacer */}
                    <div className="col-span-1" />

                    {/* Target Node — clickable → ConnectionDetailModal */}
                    <div
                      id={`tgt-node-${node.pipeline.id}`}
                      onClick={() => node.targetConnection && setSelectedConn(node.targetConnection)}
                      onMouseDown={e => e.stopPropagation()}
                      className={`col-span-2 glass-panel p-4 rounded-2xl border hover:scale-105 transition-all cursor-pointer ${isNodeHighlighted ? 'border-[#06b6d4]' : 'border-emerald-500/20 hover:border-emerald-500/50'}`}
                      style={nodeStyle}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <div className="h-7 w-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                          <Database size={14} className="text-emerald-400" />
                        </div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold">Target</span>
                      </div>
                      <div className="font-bold text-white text-xs truncate mb-1">{node.targetConnection?.name ?? 'Unknown'}</div>
                      <div className="font-mono text-[10px] text-emerald-300 truncate mb-2">{node.pipeline.target_table}</div>
                      {node.targetConnection && <DbTypeBadge dbType={node.targetConnection.db_type} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </>) : (
          <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-brand-dark/40">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                    <th className="px-5 py-3.5">Pipeline</th>
                    <th className="px-5 py-3.5">Source DB</th>
                    <th className="px-5 py-3.5">Source Table</th>
                    <th className="px-5 py-3.5">Target DB</th>
                    <th className="px-5 py-3.5">Target Table</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Last Run</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-300 text-xs">
                  {paginated.map(node => {
                    const jobStatus = node.lastJob?.status ?? 'no_runs';
                    return (
                      <tr 
                        key={node.pipeline.id} 
                        className="hover:bg-white/[0.02] transition-colors cursor-pointer" 
                        onClick={() => {
                          setViewMode('card');
                          setSelectedNode(node);
                        }}
                      >
                        <td className="px-5 py-3.5 font-bold text-white">{node.pipeline.name}</td>
                        <td className="px-5 py-3.5 text-slate-400">{node.sourceConnection?.name ?? '—'}</td>
                        <td className="px-5 py-3.5 font-mono text-indigo-300 text-[10px]">{node.pipeline.source_table}</td>
                        <td className="px-5 py-3.5 text-slate-400">{node.targetConnection?.name ?? '—'}</td>
                        <td className="px-5 py-3.5 font-mono text-emerald-300 text-[10px]">{node.pipeline.target_table}</td>
                        <td className="px-5 py-3.5">
                          <span className={`text-[9px] font-bold uppercase tracking-wider ${
                            jobStatus === 'passed' ? 'text-emerald-400' : jobStatus === 'failed' ? 'text-rose-400' : 'text-slate-500'
                          }`}>{jobStatus === 'no_runs' ? 'No Runs' : jobStatus}</span>
                        </td>
                        <td className="px-5 py-3.5 text-[10px] text-slate-500 font-mono">
                          {node.lastJob ? new Date(node.lastJob.started_at).toLocaleString() : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            {/* Locate in Graph Button */}
                            <button
                              type="button"
                              onClick={() => {
                                setViewMode('card');
                                setSelectedNode(node);
                              }}
                              title="Locate in Graph View"
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 border border-white/5 hover:border-indigo-500/20 transition-all cursor-pointer flex items-center"
                            >
                              <GitBranch size={12} />
                            </button>
                            {/* Run Validation Pipeline Button */}
                            <button
                              type="button"
                              disabled={runningPipelineId === node.pipeline.id}
                              onClick={(e) => handleRunPipeline(node.pipeline.id, e)}
                              title="Execute Pipeline"
                              className={`p-1.5 rounded-lg border transition-all cursor-pointer flex items-center ${
                                runningPipelineId === node.pipeline.id
                                  ? 'bg-white/5 text-slate-500 border-white/5 cursor-not-allowed'
                                  : 'bg-white/5 hover:bg-emerald-500/10 text-slate-400 hover:text-emerald-400 border-white/5 hover:border-emerald-500/20'
                              }`}
                            >
                              {runningPipelineId === node.pipeline.id ? (
                                <Loader2 size={12} className="animate-spin text-emerald-400" />
                              ) : (
                                <Play size={12} fill="currentColor" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-6 px-1">
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 disabled:hover:bg-white/5 transition-all flex items-center gap-1.5"
              >
                <ArrowLeft size={13} /> Prev
              </button>
              <span className="text-[10px] text-slate-500 font-mono tracking-wider">
                Page <span className="text-white font-bold">{currentPage}</span> of <span className="text-white font-bold">{totalPages}</span>
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 disabled:hover:bg-white/5 transition-all flex items-center gap-1.5"
              >
                Next <ArrowRight size={13} />
              </button>
            </div>
          )}
        </>
      )}

      {/* ── Modals ─────────────────────────────────────────────────────────── */}
      {selectedNode && (
        <ColumnMappingPanel 
          node={selectedNode} 
          onClose={() => setSelectedNode(null)} 
          onTraceColumn={setTracedColumn}
          onRunPipeline={handleRunPipeline}
          runningPipelineId={runningPipelineId}
        />
      )}
      {selectedConn && (
        <ConnectionDetailModal 
          conn={selectedConn} 
          onClose={() => setSelectedConn(null)} 
          lineageData={lineageData}
        />
      )}
    </div>
  );
};
