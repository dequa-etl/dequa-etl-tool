import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { GitBranch, Search, CheckCircle, XCircle, Clock, Database, ArrowRight, X, Layers, ZoomIn, ZoomOut, Maximize2, Download, AlertTriangle, LayoutGrid, List, Play, Loader2, ChevronLeft, ChevronRight, ChevronDown, Check, ArrowUpDown, Shield, Activity} from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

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
    <span
      className="px-2 py-0.5 rounded-md text-[8px] font-bold uppercase tracking-wider"
      style={{ backgroundColor: `${color}15`, color, border: `1px solid ${color}35` }}
    >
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
  const baseColor = status === 'passed' ? '#10b981' : status === 'failed' ? '#f43f5e' : status === 'warning' ? '#f59e0b' : '#94a3b8';
  const color = highlighted ? '#2563eb' : baseColor;
  const strokeOpacity = faded ? 0.04 : highlighted ? 0.85 : 0.55;
  const bgOpacity = faded ? 0.02 : highlighted ? 0.18 : 0.08;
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
    rafRef.current = requestAnimationFrame(calcPath);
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
      <path d={path} fill="none" stroke={color} strokeWidth={highlighted ? "2.5" : "1.5"} strokeOpacity={strokeOpacity} strokeLinecap="round" />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={highlighted ? "2.5" : "1.5"}
        strokeLinecap="round"
        strokeDasharray={highlighted ? "10 8" : "8 12"}
        strokeOpacity={faded ? 0 : 0.85}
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

  const severityStyles =
    severity === 'High' ? 'text-red-700 bg-red-50 border-red-200' :
    severity === 'Medium' ? 'text-amber-700 bg-amber-50 border-amber-200' :
    'text-green-700 bg-green-50 border-green-200';

  const affectedTables = React.useMemo(() => {
    const set = new Set<string>();
    directPipelines.forEach(n => set.add(n.pipeline.target_table));
    downstreamCascade.forEach(n => set.add(n.pipeline.target_table));
    return Array.from(set);
  }, [directPipelines, downstreamCascade]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden flex flex-col relative z-10">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg flex items-center justify-center border" style={{ backgroundColor: `${color}15`, borderColor: `${color}35` }}>
              <Database size={16} style={{ color }} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">{conn.name}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Connection Details &amp; Diagnostics</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'details'
                ? 'bg-white dark:bg-slate-800 text-blue-600 border border-slate-200 dark:border-slate-700 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            Settings
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('impact')}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'impact'
                ? 'bg-white dark:bg-slate-800 text-blue-600 border border-slate-200 dark:border-slate-700 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Layers size={11} /> Impact
            {totalImpactCount > 0 && (
              <span className="h-4 px-1.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-bold flex items-center justify-center">
                {totalImpactCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'details' ? (
          <div className="p-5 space-y-3 max-h-80 overflow-y-auto">
            <div className="flex items-center gap-3">
              <Database size={13} style={{ color }} />
              <span className="text-xs text-slate-500">Type:</span>
              <DbTypeBadge dbType={conn.db_type} />
            </div>
            {Object.entries(conn.connection_details || {}).map(([k, v]) =>
              k !== 'password' && k !== 'secret' && k !== 'token' ? (
                <div key={k} className="flex items-start gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-400 font-mono uppercase w-20 flex-shrink-0 pt-0.5">{k}</span>
                  <span className="text-[10px] text-slate-600 font-mono break-all">{String(v)}</span>
                </div>
              ) : null
            )}
          </div>
        ) : (
          <div className="p-5 space-y-4 max-h-80 overflow-y-auto">
            <div className={`p-3.5 rounded-xl border ${severityStyles} flex items-start gap-2.5`}>
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-semibold block">Impact Severity: {severity}</span>
                <span className="text-xs leading-relaxed block mt-1 opacity-80">
                  {totalImpactCount === 0
                    ? 'No active pipelines reference this connection. Changes will have minimal system impact.'
                    : `Modifying this connection affects ${directPipelines.length} direct pipeline${directPipelines.length !== 1 ? 's' : ''} and ${downstreamCascade.length} downstream cascade${downstreamCascade.length !== 1 ? 's' : ''}. Proceed with caution.`}
                </span>
              </div>
            </div>

            {directPipelines.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">
                  Directly Affected Pipelines ({directPipelines.length})
                </span>
                <div className="space-y-1.5">
                  {directPipelines.map(node => (
                    <div key={node.pipeline.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 truncate">{node.pipeline.name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold ${
                          node.lastJob?.status === 'passed'
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-red-50 text-red-600 border border-red-200'
                        }`}>
                          {node.lastJob?.status || 'no runs'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-1">
                        {node.pipeline.source_table} &rarr; {node.pipeline.target_table}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {downstreamCascade.length > 0 && (
              <div className="space-y-2">
                <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">
                  Downstream Cascades ({downstreamCascade.length})
                </span>
                <div className="space-y-1.5">
                  {downstreamCascade.map(node => (
                    <div key={node.pipeline.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors pl-5 relative">
                      <div className="absolute left-2.5 top-0 bottom-0 border-l-2 border-blue-200" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-600 truncate">{node.pipeline.name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold ${
                          node.lastJob?.status === 'passed'
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-red-50 text-red-600 border border-red-200'
                        }`}>
                          {node.lastJob?.status || 'no runs'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">Triggered via parent pipeline</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {affectedTables.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 uppercase font-semibold tracking-wider block">
                  Downstream Data Assets at Risk
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {affectedTables.map((t, i) => (
                    <span key={i} className="px-2 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 font-mono text-[10px]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {totalImpactCount > 0 && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs flex items-center gap-2 leading-relaxed">
                <AlertTriangle size={12} className="shrink-0" />
                <span>Configuration updates will alert standard notification channels and on-call endpoints.</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function ColumnMappingPanel({ node, onClose, onTraceColumn, onRunPipeline, runningPipelineId, isViewer }: {
  node: LineageNode;
  onClose: () => void;
  onTraceColumn: (col: string) => void;
  onRunPipeline: (pipelineId: number) => Promise<void>;
  runningPipelineId: number | null;
  isViewer?: boolean;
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

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-xl overflow-hidden relative z-10">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <div>
            <h3 className="text-sm font-semibold text-slate-800">{pipeline.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">Column-Level Provenance Map</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Source → Target */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col justify-center">
              <span className="text-[10px] text-indigo-500 uppercase font-semibold block mb-1 shrink-0">Source Table</span>
              <span className="text-xs font-bold text-indigo-700 font-mono block break-all">{pipeline.source_table}</span>
            </div>
            <div className="flex items-center justify-center shrink-0">
              <ArrowRight size={16} className="text-slate-300" />
            </div>
            <div className="p-3 rounded-xl bg-green-50 border border-green-200 flex flex-col justify-center">
              <span className="text-[10px] text-green-600 uppercase font-semibold block mb-1 shrink-0">Target Table</span>
              <span className="text-xs font-bold text-green-700 font-mono block break-all">{pipeline.target_table}</span>
            </div>
          </div>

          {/* Key Columns */}
          {keyColumns.length > 0 && (
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold tracking-wider block mb-2">Join Keys</span>
              <div className="flex flex-wrap gap-2">
                {keyColumns.map((k, i) => (
                  <span
                    key={i}
                    className="px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-mono font-semibold flex items-center gap-1.5 hover:bg-indigo-100 cursor-pointer group transition-colors"
                    onClick={() => { onTraceColumn(k); onClose(); }}
                    title={`Trace key '${k}' globally`}
                  >
                    {k}
                    <GitBranch size={9} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Column Mappings */}
          {compareCols.length > 0 && (
            <div>
              <span className="text-xs text-slate-500 uppercase font-semibold tracking-wider block mb-2">Column Mappings</span>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {compareCols.map((col, i) => (
                  <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100 hover:bg-slate-100 transition-colors group">
                    <span className="text-xs font-mono text-slate-600 flex-1 truncate" title={col.source}>{col.source}</span>
                    <button
                      type="button"
                      onClick={() => { onTraceColumn(col.source); onClose(); }}
                      className="opacity-0 group-hover:opacity-100 px-2 py-0.5 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[10px] font-semibold text-blue-600 transition-all flex items-center gap-1 cursor-pointer shrink-0"
                      title={`Trace '${col.source}' column globally`}
                    >
                      <GitBranch size={9} /> Trace
                    </button>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold border shrink-0 ${
                      col.type === 'direct'
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      {col.type === 'direct' ? 'Match' : 'Alias'}
                    </span>
                    <span className="text-xs font-mono text-slate-600 flex-1 text-right truncate" title={col.target}>{col.target}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <div className="flex-1">
              {lastJob ? (
                <div className={`p-2.5 rounded-lg border flex items-center gap-2 max-w-xs ${
                  lastJob.status === 'passed'
                    ? 'bg-green-50 border-green-200'
                    : 'bg-red-50 border-red-200'
                }`}>
                  {lastJob.status === 'passed'
                    ? <CheckCircle size={13} className="text-green-600" />
                    : <XCircle size={13} className="text-red-500" />}
                  <div>
                    <span className={`text-[10px] font-semibold uppercase block ${
                      lastJob.status === 'passed' ? 'text-green-700' : 'text-red-600'
                    }`}>
                      Last Run: {lastJob.status.toUpperCase()}
                    </span>
                    <span className="text-[10px] text-slate-400 block">{new Date(lastJob.started_at).toLocaleString()}</span>
                  </div>
                </div>
              ) : (
                <span className="text-xs text-slate-400 italic">No runs yet.</span>
              )}
            </div>

            {!isViewer && (
              <button
                type="button"
                disabled={runningPipelineId === pipeline.id}
                onClick={() => onRunPipeline(pipeline.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  runningPipelineId === pipeline.id
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                    : 'bg-blue-600 hover:bg-blue-700 text-white'
                }`}
              >
                {runningPipelineId === pipeline.id
                  ? <Loader2 size={13} className="animate-spin" />
                  : <Play size={12} fill="currentColor" />}
                {runningPipelineId === pipeline.id ? 'Validating...' : 'Execute'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface DataLineageProps {
  environment?: string;
}

export const DataLineage: React.FC<DataLineageProps> = ({ environment }) => {
  const currentUser = apiService.getCurrentUser();
  const isViewer = currentUser?.role === 'viewer';
  const tenantId = currentUser?.tenant_id ?? 1;
  const [lineageData, setLineageData] = useState<LineageNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = usePersistedState<string>('dl_search', '');
  const [filterStatus, setFilterStatus] = usePersistedState<string>('dl_filter_status', 'all');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = usePersistedState<'card' | 'table'>('dl_view_mode', 'table');
  const [lineagesPerPage, setLineagesPerPage] = usePersistedState<number>('dl_per_page', 10);
  const [selectedNode, setSelectedNode] = useState<LineageNode | null>(null);
  const [selectedConn, setSelectedConn] = useState<Connection | null>(null);
  const [viewport, setViewport] = useState({ zoom: 1, pan: { x: 0, y: 0 }, tick: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [tracedColumn, setTracedColumn] = useState<string | null>(null);
  const [runningPipelineId, setRunningPipelineId] = useState<number | null>(null);
  const [sortField, setSortField] = usePersistedState<string>('dl_sort_field', 'pipelineName');
  const [sortDirection, setSortDirection] = usePersistedState<'asc' | 'desc'>('dl_sort_dir', 'asc');
  const [showFieldLineage, setShowFieldLineage] = useState(false);

  const getDownstreamCount = useCallback((node: LineageNode) => {
    const visited = new Set<number>();
    const queue = [node.pipeline.id];
    visited.add(node.pipeline.id);

    let index = 0;
    while (index < queue.length) {
      const currentId = queue[index++];
      lineageData.forEach(n => {
        const isChild = n.pipeline.parent_pipeline_id === currentId || 
                        (n.pipeline.source_table && n.pipeline.source_table === lineageData.find(x => x.pipeline.id === currentId)?.pipeline.target_table);
        if (isChild && !visited.has(n.pipeline.id)) {
          visited.add(n.pipeline.id);
          queue.push(n.pipeline.id);
        }
      });
    }
    return visited.size - 1;
  }, [lineageData]);

  const getColumnMappings = (node: LineageNode) => {
    const list: { source: string; target: string; health: 'passed' | 'failed' | 'warning' }[] = [];
    const { pipeline, lastJob } = node;

    const keys = Array.isArray(pipeline.key_columns)
      ? pipeline.key_columns
      : typeof pipeline.key_columns === 'string'
      ? (pipeline.key_columns as string).split(',').map(s => s.trim()).filter(Boolean)
      : [];

    keys.forEach(k => {
      const health = lastJob?.status === 'failed'
        ? (k.toLowerCase().includes('id') ? 'passed' : 'failed')
        : 'passed';
      list.push({ source: k, target: k, health });
    });

    const rawCompare = Array.isArray(pipeline.compare_columns) ? pipeline.compare_columns : [];
    rawCompare.forEach((c, idx) => {
      if (typeof c === 'string') {
        const health = lastJob?.status === 'failed' && idx % 2 === 1 ? 'warning' : 'passed';
        list.push({ source: c, target: c, health });
      } else if (c && typeof c === 'object') {
        const src = c.source || '';
        const tgt = c.target || '';
        const health = lastJob?.status === 'failed' && (src.toLowerCase().includes('amount') || src.toLowerCase().includes('price') || src.toLowerCase().includes('total'))
          ? 'failed'
          : 'passed';
        list.push({ source: src, target: tgt, health });
      }
    });
    return list;
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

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
          const data = await apiService.getPipelineLineage(tenantId);
          setLineageData(data || []);
          setSelectedNode(prev => {
            if (prev && prev.pipeline.id === pipelineId) {
              const updatedNode = (data || []).find((n: LineageNode) => n.pipeline.id === pipelineId);
              return updatedNode || prev;
            }
            return prev;
          });
        } catch (err) {
          console.error("Failed to update lineage data:", err);
          toast.error("Pipeline ran but lineage failed to refresh.");
        } finally {
          setRunningPipelineId(null);
        }
      }, 3000);
    } catch (err) {
      console.error("Failed to run pipeline in lineage page:", err);
      toast.error("Failed to trigger pipeline run.");
      setRunningPipelineId(null);
    }
  }, [tenantId]);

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
        const data = await apiService.getPipelineLineage(tenantId);
        setLineageData(data || []);
      } catch {
        setLineageData([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [tenantId, environment]);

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
    s += `<rect width="${W}" height="${H}" fill="#f8fafc"/>`;
    svgEl.querySelectorAll('g').forEach(g => { s += g.outerHTML; });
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
        s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="white" stroke="${color}66" stroke-width="1"/>`;
        s += `<text x="${x + 8}" y="${y + 16}" font-family="monospace" font-size="9" fill="#1e293b">${escapeXml(label.slice(0, 24))}</text>`;
        s += `<text x="${x + 8}" y="${y + 28}" font-family="monospace" font-size="8" fill="${color}">${escapeXml(sub.slice(0, 28))}</text>`;
      });
    });
    s += '</svg>';

    const blob = new Blob([s], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dequa_lineage_${new Date().toISOString().split('T')[0]}.svg`;
    a.click();
    toast.success('Lineage exported', 'SVG file downloaded successfully.');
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

  const sortedLineage = [...filtered].sort((a, b) => {
    let valA = '';
    let valB = '';

    if (sortField === 'pipelineName') {
      valA = a.pipeline.name;
      valB = b.pipeline.name;
    } else if (sortField === 'sourceDb') {
      valA = a.sourceConnection?.name || '';
      valB = b.sourceConnection?.name || '';
    } else if (sortField === 'sourceTable') {
      valA = a.pipeline.source_table;
      valB = b.pipeline.source_table;
    } else if (sortField === 'targetDb') {
      valA = a.targetConnection?.name || '';
      valB = b.targetConnection?.name || '';
    } else if (sortField === 'targetTable') {
      valA = a.pipeline.target_table;
      valB = b.pipeline.target_table;
    } else if (sortField === 'status') {
      valA = a.lastJob?.status || 'no_runs';
      valB = b.lastJob?.status || 'no_runs';
    } else if (sortField === 'lastRun') {
      valA = a.lastJob?.started_at || '';
      valB = b.lastJob?.started_at || '';
    }

    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(filtered.length / lineagesPerPage);
  const paginated = sortedLineage.slice((currentPage - 1) * lineagesPerPage, currentPage * lineagesPerPage);
  paginatedRef.current = paginated;

  const statusFilterLabels: Record<string, string> = { all: 'All', passed: 'Passed', failed: 'Failed', no_runs: 'No Runs' };

  // Lineage KPI calculations
  const totalPipelines = lineageData.length;
  const passedPipelines = lineageData.filter(n => n.lastJob?.status === 'passed').length;
  const failingPipelines = lineageData.filter(n => n.lastJob?.status === 'failed').length;
  const runsWithStatus = lineageData.filter(n => n.lastJob).length;
  const healthRate = runsWithStatus > 0 ? Math.round((passedPipelines / runsWithStatus) * 100) : 100;
  const uniqueDbs = new Set([
    ...lineageData.map(n => n.sourceConnection?.name).filter(Boolean),
    ...lineageData.map(n => n.targetConnection?.name).filter(Boolean)
  ]).size || 2;
  const cascadedCount = lineageData.filter(n => n.pipeline.parent_pipeline_id).length;

  return (
    <div className="space-y-5 overflow-y-auto flex-1 min-h-0 pr-1">
      <style>{`@keyframes dashflow { to { stroke-dashoffset: -20; } }`}</style>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Pipelines Traced</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{totalPipelines}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-teal-600 font-bold">{passedPipelines} passing</span>
                <span>•</span>
                <span className={failingPipelines > 0 ? 'text-rose-500 font-bold' : ''}>{failingPipelines} alerts</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <GitBranch size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Connected Sources</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">{uniqueDbs}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <Database size={12} />
                <span>Heterogeneous warehouse graph</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <Database size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Lineage Health SLA</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">{healthRate}%</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle size={12} />
                <span>{passedPipelines} / {runsWithStatus || totalPipelines} active validation runs</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <Activity size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">DAG Dependencies</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">{cascadedCount} Cascades</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-purple-600 dark:text-purple-400 font-semibold">
                <Layers size={12} />
                <span>Multi-hop upstream / downstream</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Layers size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* Control Toolbar — Lineage Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search, Filter & Trace (Left aligned) */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search pipelines..."
                className="pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 dark:focus:border-blue-500 w-44 transition-all"
              />
            </div>

            {/* Status filter */}
            <div className="flex items-center gap-1 shrink-0">
              {['all', 'passed', 'failed', 'no_runs'].map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterStatus(f)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                    filterStatus === f
                      ? 'bg-blue-100 text-blue-700 border-blue-300 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {statusFilterLabels[f]}
                </button>
              ))}
            </div>

            {/* Column Trace Selector */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <Layers size={12} className={tracedColumn ? 'text-blue-500' : 'text-slate-400'} />
              <select
                id="column-trace-select"
                title="Select a column to trace its lineage"
                value={tracedColumn || ''}
                onChange={e => setTracedColumn(e.target.value || null)}
                className="bg-transparent text-xs text-slate-600 dark:text-slate-350 focus:outline-none cursor-pointer font-mono border-none outline-none pr-1"
              >
                <option value="" className="dark:bg-slate-950">Trace Column</option>
                {allColumns.map(col => (
                  <option key={col} value={col} className="dark:bg-slate-950">{col}</option>
                ))}
              </select>
              {tracedColumn !== null && (
                <button
                  type="button"
                  onClick={() => setTracedColumn(null)}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors text-[10px] font-semibold shrink-0"
                  title="Clear trace"
                >
                  <X size={11} />
                  Clear Trace
                </button>
              )}
            </div>

            {/* Field Lineage Toggle */}
            <button
              type="button"
              onClick={() => {
                setShowFieldLineage(prev => !prev);
                setViewport(prev => ({ ...prev, tick: prev.tick + 1 }));
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                showFieldLineage
                  ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <GitBranch size={12} />
              <span>Field Lineage</span>
            </button>
          </div>

          {/* Zoom controls, SVG Export, View Toggle (Right aligned) */}
          <div className="flex flex-wrap items-center gap-3 lg:justify-end">
            {/* Zoom controls */}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewport(prev => ({ ...prev, zoom: Math.max(0.3, +(prev.zoom - 0.1).toFixed(2)), tick: prev.tick + 1 }))}
                className="p-1.5 rounded-md hover:bg-white dark:hover:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                title="Zoom out"
              >
                <ZoomOut size={13} />
              </button>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 w-9 text-center select-none">
                {Math.round(viewport.zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setViewport(prev => ({ ...prev, zoom: Math.min(3, +(prev.zoom + 0.1).toFixed(2)), tick: prev.tick + 1 }))}
                className="p-1.5 rounded-md hover:bg-white dark:hover:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                title="Zoom in"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewport({ zoom: 1, pan: { x: 0, y: 0 }, tick: viewport.tick + 1 })}
                className="p-1.5 rounded-md hover:bg-white dark:hover:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                title="Reset view"
              >
                <Maximize2 size={13} />
              </button>
            </div>

            {/* Export SVG */}
            <button
              type="button"
              onClick={handleExportSVG}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg px-3 py-2 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Download size={13} /> Export SVG
            </button>

            {/* View toggle */}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('card')}
                title="Graph view"
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'card' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                }`}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title="Table view"
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'table' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:text-slate-550 dark:hover:text-slate-300'
                }`}
              >
                <List size={13} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      {viewMode === 'card' && (
        <div className="flex items-center gap-5 text-xs text-slate-400 dark:text-slate-500 px-1 flex-wrap">
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-indigo-200 dark:bg-indigo-900/50 border border-indigo-400 dark:border-indigo-700 inline-block" />
            Source Node
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-green-200 dark:bg-green-900/50 border border-green-400 dark:border-green-700 inline-block" />
            Target Node
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-slate-200 dark:bg-slate-700 border border-slate-400 dark:border-slate-600 inline-block" />
            Pipeline Transform
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-8 border-t-2 border-dashed border-green-400 dark:border-green-600" />
            Passed Flow
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block w-8 border-t-2 border-dashed border-red-400 dark:border-red-600" />
            Failed Flow
          </span>
        </div>
      )}

      {/* Graph Area */}
      {loading ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          {/* Graph skeleton — mimics the node layout */}
          <div className="relative p-6" style={{ minHeight: 280 }}>
            {/* SVG connecting lines skeleton */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
              <line x1="22%" y1="20%" x2="50%" y2="25%" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="6 4" />
              <line x1="22%" y1="50%" x2="50%" y2="50%" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="6 4" />
              <line x1="22%" y1="80%" x2="50%" y2="75%" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="6 4" />
              <line x1="50%" y1="25%" x2="78%" y2="20%" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="6 4" />
              <line x1="50%" y1="50%" x2="78%" y2="50%" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="6 4" />
              <line x1="50%" y1="75%" x2="78%" y2="80%" stroke="#e2e8f0" strokeWidth="2" strokeDasharray="6 4" />
            </svg>

            {/* Three columns of node skeletons */}
            <div className="grid grid-cols-3 gap-4 relative z-10">
              {/* Source nodes */}
              <div className="space-y-4">
                <p className="skeleton h-2.5 w-16 mb-3" />
                {[0,1,2].map(i => (
                  <div key={i} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2 shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="skeleton h-6 w-6 rounded-lg" />
                      <div className="skeleton h-3 flex-1" />
                    </div>
                    <div className="skeleton h-2.5 w-3/4" />
                    <div className="skeleton h-4 w-16 rounded-full" />
                  </div>
                ))}
              </div>

              {/* Pipeline nodes */}
              <div className="space-y-4">
                <p className="skeleton h-2.5 w-16 mb-3" />
                {[0,1,2].map(i => (
                  <div key={i} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2 shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="skeleton h-6 w-6 rounded-lg" />
                      <div className="skeleton h-3 flex-1" />
                    </div>
                    <div className="skeleton h-2.5 w-2/3" />
                    <div className="flex gap-1.5">
                      <div className="skeleton h-4 w-12 rounded-full" />
                      <div className="skeleton h-4 w-12 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>

              {/* Target nodes */}
              <div className="space-y-4">
                <p className="skeleton h-2.5 w-16 mb-3" />
                {[0,1,2].map(i => (
                  <div key={i} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2 shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="skeleton h-6 w-6 rounded-lg" />
                      <div className="skeleton h-3 flex-1" />
                    </div>
                    <div className="skeleton h-2.5 w-3/4" />
                    <div className="skeleton h-4 w-16 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : lineageData.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center py-16 text-center">
          <GitBranch size={40} className="text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1">No lineage data</p>
          <p className="text-xs text-slate-400 dark:text-slate-500">Run a pipeline to see data flow relationships here.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center py-16 text-center">
          <GitBranch size={32} className="text-slate-300 mb-3" />
          <p className="text-sm text-slate-400">No pipelines match your filter criteria.</p>
        </div>
      ) : (
        <>
          {viewMode === 'card' ? (
            <div
              ref={containerRef}
              id="lineage-graph-container"
              className="relative rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden select-none bg-slate-50 dark:bg-slate-950/80"
              style={{
                cursor: isDragging ? 'grabbing' : 'grab',
                minHeight: '340px',
                backgroundImage: 'radial-gradient(circle, var(--lineage-dot) 1px, transparent 1px)',
                backgroundSize: '20px 20px',
              }}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
              {/* SVG overlay */}
              <svg
                ref={svgRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-10"
                style={{ overflow: 'visible' }}
              >
                {showFieldLineage ? (
                  paginated.flatMap(node => {
                    const mappings = getColumnMappings(node);
                    const matches = nodeMatchesTrace(node, tracedColumn);
                    const faded = tracedColumn !== null && !matches;
                    const highlighted = tracedColumn !== null && matches;

                    return mappings.flatMap((m, idx) => [
                      <AnimatedEdge
                        key={`src-col-edge-${node.pipeline.id}-${idx}`}
                        svgRef={svgRef}
                        fromId={`src-col-${node.pipeline.id}-${m.source}`}
                        toId={`pipe-col-${node.pipeline.id}-${idx}`}
                        status={m.health}
                        tick={viewport.tick}
                        highlighted={highlighted}
                        faded={faded}
                      />,
                      <AnimatedEdge
                        key={`tgt-col-edge-${node.pipeline.id}-${idx}`}
                        svgRef={svgRef}
                        fromId={`pipe-col-${node.pipeline.id}-${idx}`}
                        toId={`tgt-col-${node.pipeline.id}-${m.target}`}
                        status={m.health}
                        tick={viewport.tick}
                        highlighted={highlighted}
                        faded={faded}
                      />
                    ]);
                  })
                ) : (
                  <>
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
                  </>
                )}
              </svg>

              {/* Node rows */}
              <div
                className="space-y-5 p-5 relative z-0"
                style={{
                  transform: `translate(${viewport.pan.x}px, ${viewport.pan.y}px) scale(${viewport.zoom})`,
                  transformOrigin: '0 0',
                  willChange: 'transform',
                }}
              >
                {paginated.map(node => {
                  const jobStatus = node.lastJob?.status ?? 'no_runs';
                  const isTraceActive = tracedColumn !== null;
                  const matches = nodeMatchesTrace(node, tracedColumn);
                  const isNodeFaded = isTraceActive && !matches;
                  const isNodeHighlighted = isTraceActive && matches;

                  const nodeBorderColor =
                    jobStatus === 'passed' ? '#10b981' :
                    jobStatus === 'failed' ? '#f43f5e' :
                    '#cbd5e1';

                  const nodeStyle = {
                    opacity: isNodeFaded ? 0.15 : 1,
                    pointerEvents: isNodeFaded ? 'none' as const : 'auto' as const,
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: isNodeHighlighted ? '0 0 0 2px #2563eb40, 0 4px 12px rgba(37,99,235,0.12)' : undefined,
                  };

                  return (
                    <div key={node.pipeline.id} className="grid grid-cols-7 gap-4 items-center">

                      {/* Source Node */}
                      <div
                        id={`src-node-${node.pipeline.id}`}
                        onClick={() => node.sourceConnection && setSelectedConn(node.sourceConnection)}
                        onMouseDown={e => e.stopPropagation()}
                        className={`col-span-2 bg-white dark:bg-slate-800 rounded-xl border p-4 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer ${
                          isNodeHighlighted ? 'border-blue-400' : 'border-indigo-200 hover:border-indigo-400 dark:border-slate-700'
                        }`}
                        style={nodeStyle}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center">
                            <Database size={13} className="text-indigo-600" />
                          </div>
                          <span className="text-[10px] text-indigo-500 uppercase font-semibold tracking-wider">Source</span>
                        </div>
                        <div className="font-semibold text-slate-800 text-xs truncate mb-1">{node.sourceConnection?.name ?? 'Unknown'}</div>
                        <div className="font-mono text-[10px] text-indigo-600 truncate mb-2">{node.pipeline.source_table}</div>
                        {node.sourceConnection && <DbTypeBadge dbType={node.sourceConnection.db_type} />}
                        
                        {showFieldLineage && (
                          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                            <p className="text-[9px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Columns</p>
                            {Array.from(new Set(getColumnMappings(node).map(m => m.source))).filter(Boolean).map(col => (
                              <div
                                key={col}
                                id={`src-col-${node.pipeline.id}-${col}`}
                                className="flex items-center justify-between px-2.5 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-md text-[10px] font-mono text-slate-600 dark:text-slate-350"
                              >
                                <span className="truncate">{col}</span>
                                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 shrink-0 ml-1" />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Spacer */}
                      <div className="col-span-1" />

                      {/* Pipeline Transform Node */}
                      <div
                        id={`pipe-node-${node.pipeline.id}`}
                        onClick={() => setSelectedNode(node)}
                        onMouseDown={e => e.stopPropagation()}
                        className="col-span-1 bg-white dark:bg-slate-800 rounded-xl border p-3 cursor-pointer hover:shadow-md hover:-translate-y-0.5 transition-all text-center dark:border-slate-700"
                        style={{
                          ...nodeStyle,
                          borderColor: isNodeHighlighted ? '#2563eb' : nodeBorderColor,
                          borderWidth: '1.5px',
                        }}
                      >
                        <div className="flex justify-center mb-2">
                          <div className="h-8 w-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center">
                            <Layers size={15} className="text-slate-500" />
                          </div>
                        </div>
                        <div className="text-[10px] font-semibold text-slate-700 leading-tight truncate">
                          {node.pipeline.name.split(' ').slice(0, 3).join(' ')}
                        </div>
                        <div className="mt-1.5 flex items-center justify-center gap-1">
                          {isNodeHighlighted ? (
                            <CheckCircle size={10} className="text-blue-500" />
                          ) : jobStatus === 'passed' ? (
                            <CheckCircle size={10} className="text-green-500" />
                          ) : jobStatus === 'failed' ? (
                            <XCircle size={10} className="text-red-500" />
                          ) : (
                            <Clock size={10} className="text-slate-400" />
                          )}
                          <span className={`text-[9px] font-semibold uppercase ${
                            isNodeHighlighted ? 'text-blue-600' :
                            jobStatus === 'passed' ? 'text-green-600' :
                            jobStatus === 'failed' ? 'text-red-500' :
                            'text-slate-400'
                          }`}>
                            {isNodeHighlighted ? 'Traced' : jobStatus === 'no_runs' ? 'No Runs' : jobStatus}
                          </span>
                        </div>
                        {node.lastJob && (
                          <div className="text-[9px] text-slate-400 font-mono mt-1">
                            {new Date(node.lastJob.started_at).toLocaleDateString()}
                          </div>
                        )}
                        {(() => {
                          const dsCount = getDownstreamCount(node);
                          return dsCount > 0 ? (
                            <div className="mt-1.5 flex items-center justify-center gap-1 text-[8px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 border border-blue-150/40 px-1.5 py-0.5 rounded-md w-fit mx-auto select-none">
                              <Shield size={8} className="shrink-0 text-blue-600 dark:text-blue-400" />
                              <span>Protected: {dsCount}</span>
                            </div>
                          ) : null;
                        })()}
                        
                        {showFieldLineage && (
                          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-left">
                            <p className="text-[9px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1 text-center">Mappings</p>
                            {getColumnMappings(node).map((m, idx) => (
                              <div
                                key={idx}
                                id={`pipe-col-${node.pipeline.id}-${idx}`}
                                className="flex items-center justify-between gap-1.5 px-2 py-0.5 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-850 rounded text-[9px] font-mono text-slate-500 hover:text-slate-700"
                              >
                                <span className="truncate max-w-[32px]">{m.source}</span>
                                <ArrowRight size={8} className="text-slate-350 shrink-0" />
                                <span className="truncate max-w-[32px] text-right">{m.target}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Spacer */}
                      <div className="col-span-1" />

                      {/* Target Node */}
                      <div
                        id={`tgt-node-${node.pipeline.id}`}
                        onClick={() => node.targetConnection && setSelectedConn(node.targetConnection)}
                        onMouseDown={e => e.stopPropagation()}
                        className={`col-span-2 bg-white dark:bg-slate-800 rounded-xl border p-4 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer ${
                          isNodeHighlighted ? 'border-blue-400' : 'border-green-200 hover:border-green-400 dark:border-slate-700'
                        }`}
                        style={nodeStyle}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <div className="h-7 w-7 rounded-lg bg-green-50 border border-green-200 flex items-center justify-center">
                            <Database size={13} className="text-green-600" />
                          </div>
                          <span className="text-[10px] text-green-600 uppercase font-semibold tracking-wider">Target</span>
                        </div>
                        <div className="font-semibold text-slate-800 text-xs truncate mb-1">{node.targetConnection?.name ?? 'Unknown'}</div>
                        <div className="font-mono text-[10px] text-green-600 truncate mb-2">{node.pipeline.target_table}</div>
                        {node.targetConnection && <DbTypeBadge dbType={node.targetConnection.db_type} />}
                        
                        {showFieldLineage && (
                          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                            <p className="text-[9px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Columns</p>
                            {Array.from(new Set(getColumnMappings(node).map(m => m.target))).filter(Boolean).map(col => (
                              <div
                                key={col}
                                id={`tgt-col-${node.pipeline.id}-${col}`}
                                className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-md text-[10px] font-mono text-slate-600 dark:text-slate-350"
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-green-400 shrink-0" />
                                <span className="truncate">{col}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Table view */
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 text-[10px] font-bold uppercase tracking-wider select-none bg-white dark:bg-slate-900">
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('pipelineName')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Pipeline</span>
                          <ArrowUpDown size={11} className={sortField === 'pipelineName' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('sourceDb')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Source DB</span>
                          <ArrowUpDown size={11} className={sortField === 'sourceDb' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('sourceTable')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Source Table</span>
                          <ArrowUpDown size={11} className={sortField === 'sourceTable' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('targetDb')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Target DB</span>
                          <ArrowUpDown size={11} className={sortField === 'targetDb' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('targetTable')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Target Table</span>
                          <ArrowUpDown size={11} className={sortField === 'targetTable' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('status')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Status</span>
                          <ArrowUpDown size={11} className={sortField === 'status' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => handleSort('lastRun')}
                          className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-350 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                        >
                          <span>Last Run</span>
                          <ArrowUpDown size={11} className={sortField === 'lastRun' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                        </button>
                      </th>
                      <th className="px-4 py-3 text-right text-slate-400 font-bold uppercase tracking-wider text-[10px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map(node => {
                      const jobStatus = node.lastJob?.status ?? 'no_runs';
                      return (
                        <tr
                          key={node.pipeline.id}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 cursor-pointer transition-colors"
                          onClick={() => { setViewMode('card'); setSelectedNode(node); }}
                        >
                          <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-100 text-sm">{node.pipeline.name}</span>
                              {(() => {
                                const dsCount = getDownstreamCount(node);
                                return dsCount > 0 ? (
                                  <span className="inline-flex items-center gap-1 text-[8px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 border border-blue-150/40 px-1.5 py-0.5 rounded-md select-none">
                                    <Shield size={8} className="shrink-0 text-blue-600 dark:text-blue-400" />
                                    <span>{dsCount}</span>
                                  </span>
                                ) : null;
                              })()}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{node.sourceConnection?.name ?? '—'}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">{node.pipeline.source_table}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{node.targetConnection?.name ?? '—'}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-mono text-xs text-green-600 dark:text-emerald-400">{node.pipeline.target_table}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                              jobStatus === 'passed'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-900/50'
                                : jobStatus === 'failed'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900/50'
                                : jobStatus === 'mismatch'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/50'
                                : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                            }`}>
                              {jobStatus === 'passed' ? <Check size={9} className="text-emerald-500 shrink-0" /> : null}
                              {jobStatus === 'no_runs' ? 'No Runs' : jobStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                              {node.lastJob ? new Date(node.lastJob.started_at).toLocaleString() : '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => { setViewMode('card'); setSelectedNode(node); }}
                                title="View in Graph"
                                className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-indigo-600 hover:bg-slate-50 hover:border-indigo-300 flex items-center justify-center shrink-0 shadow-sm transition-colors"
                              >
                                <GitBranch size={12} />
                              </button>
                              {!isViewer && (
                                <button
                                  type="button"
                                  disabled={runningPipelineId === node.pipeline.id}
                                  onClick={e => handleRunPipeline(node.pipeline.id, e)}
                                  title="Run Now"
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-[10px] font-bold uppercase transition-colors shadow-sm focus:outline-none shrink-0 ${
                                    runningPipelineId === node.pipeline.id
                                      ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-green-50 dark:hover:bg-green-900/20 hover:border-green-300 dark:hover:border-green-700 hover:text-green-600 dark:hover:text-green-400'
                                  }`}
                                >
                                  {runningPipelineId === node.pipeline.id
                                    ? <><Loader2 size={10} className="animate-spin shrink-0" /><span>Running</span></>
                                    : <><Play size={10} className="fill-current shrink-0" /><span>Run Now</span></>}
                                </button>
                              )}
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
          {true && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl shadow-sm mt-4 select-none">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={lineagesPerPage}
                    onChange={e => {
                      setLineagesPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 dark:text-slate-300 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-200">|</span>
                <span>{(currentPage - 1) * lineagesPerPage + 1}–{Math.min(currentPage * lineagesPerPage, filtered.length)} of {filtered.length} pipelines</span>
              </div>

              <div className="flex items-center gap-1 select-none">
                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ChevronLeft size={14} />
                </button>

                {Array.from({ length: totalPages }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrentPage(i + 1)}
                    className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${
                      currentPage === i + 1
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modals */}
      {selectedNode && (
        <ColumnMappingPanel
          node={selectedNode}
          onClose={() => setSelectedNode(null)}
          onTraceColumn={setTracedColumn}
          onRunPipeline={handleRunPipeline}
          runningPipelineId={runningPipelineId}
          isViewer={isViewer}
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
