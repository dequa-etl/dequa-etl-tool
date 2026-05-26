import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, ArrowLeft, Check, Plus, Network, Edit3, Trash2, Eye, Play, Loader2, Search, AlertTriangle, Clock, Copy, Download, RefreshCw, Tag, History, X, LayoutGrid, List } from 'lucide-react';
import { apiService } from '../services/api';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';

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
}

interface Job {
  id: number;
  pipeline_id: number;
  status: string;
  started_at: string;
  completed_at: string | null;
  ai_root_cause_analysis: string | null;
  results: any[];
}

interface WizardProps {
  currentUser: any;
}

export interface ColumnMapping {
  source: string;
  target: string;
  isKey: boolean;
}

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
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="glass-panel p-8 rounded-3xl border border-brand-rose/25 bg-brand-rose/5 space-y-4 max-w-xl mx-auto shadow-2xl">
          <div className="flex items-center gap-3 text-brand-rose">
            <AlertTriangle size={24} className="shrink-0 animate-pulse" />
            <h3 className="text-md font-bold text-white font-sans uppercase tracking-wide">Wizard Component Crash</h3>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            The React engine caught a fatal rendering exception while loading this step:
          </p>
          <div className="p-4 rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-xs font-mono whitespace-pre-wrap break-all leading-normal max-h-56 overflow-y-auto shadow-inner">
            {this.state.error?.stack || this.state.error?.message || "Unknown React rendering crash"}
          </div>
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/5">
            <button
              onClick={() => { window.location.reload(); }}
              className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition-all shadow-md shadow-indigo-500/20 active:scale-[0.98]"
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

export const PipelineWizard: React.FC<WizardProps> = ({ currentUser }) => {
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');

  // stepReady: prevents the Save Pipeline submit button from being clickable
  // immediately after step changes (phantom double-click protection)
  const [stepReady, setStepReady] = useState(true);
  const stepReadyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingPipelineId, setEditingPipelineId] = useState<number | null>(null);
  const [deletingPipelineId, setDeletingPipelineId] = useState<number | null>(null);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [runningPipelineId, setRunningPipelineId] = useState<number | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pipeViewMode, setPipeViewMode] = useState<'card' | 'table'>('table');
  const [bulkRunning, setBulkRunning] = useState(false);
  const [pipelineTags, setPipelineTags] = useState<Record<number, string[]>>(() => {
    try { return JSON.parse(localStorage.getItem('aegis_pipeline_tags') || '{}'); } catch { return {}; }
  });
  const [formTagInput, setFormTagInput] = useState('');
  const [historyPipelineId, setHistoryPipelineId] = useState<number | null>(null);
  const [historyTab, setHistoryTab] = useState<'runs' | 'audit'>('runs');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [validationRules, setValidationRules] = useState<any[]>([]);

  // ── #107 Great Expectations import ──
  const [geImportResult, setGeImportResult] = useState<{ count: number; rules: any[] } | null>(null);

  // ── #105 Column Profiling ──
  const [profilingColumn, setProfilingColumn] = useState<string | null>(null);
  const [columnProfile, setColumnProfile] = useState<any | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  // Wizard Steps
  const [step, setStep] = useState(1);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    source_conn_id: '',
    target_conn_id: '',
    source_table: '',
    target_table: '',
    key_column_input: 'id',
    compare_column_input: 'amount, total_amount, date',
    is_scheduled: false,
    schedule_interval: '@daily',
    parent_pipeline_id: '',
    alert_threshold_percent: 0.0
  });

  const isViewer = currentUser?.role === 'viewer';

  const saveTags = (updated: Record<number, string[]>) => {
    setPipelineTags(updated);
    localStorage.setItem('aegis_pipeline_tags', JSON.stringify(updated));
  };

  // Schema Discovery States
  const [sourceSchemas, setSourceSchemas] = useState<string[]>([]);
  const [targetSchemas, setTargetSchemas] = useState<string[]>([]);
  const [selectedSourceSchema, setSelectedSourceSchema] = useState<string>('public');
  const [selectedTargetSchema, setSelectedTargetSchema] = useState<string>('public');
  const [sourceTables, setSourceTables] = useState<string[]>([]);
  const [targetTables, setTargetTables] = useState<string[]>([]);
  const [sourceColumns, setSourceColumns] = useState<string[]>([]);
  const [targetColumns, setTargetColumns] = useState<string[]>([]);
  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [loadingColumns, setLoadingColumns] = useState(false);
  const [manualTableInput, setManualTableInput] = useState(false);

  // Cancellation refs to prevent stale async state updates after step changes
  const schemaLoadCancelRef = useRef<number>(0);
  const columnLoadCancelRef = useRef<number>(0);

  // Column Mappings State
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [showAdvancedText, setShowAdvancedText] = useState(false);

  // Connection type helper to seamlessly extract SQLite database metadata
  const isConnectionSqlite = (connIdStr: string) => {
    const connId = parseInt(connIdStr);
    if (isNaN(connId)) return false;
    const conn = connections.find(c => c.id === connId);
    return conn?.db_type?.toLowerCase() === 'sqlite';
  };

  const loadSourceTablesForSchema = async (schema: string) => {
    if (!formData.source_conn_id) return;
    setLoadingSchemas(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const srcTabs = await apiService.getConnectionTables(parseInt(formData.source_conn_id), srcIsSqlite ? undefined : schema);
      setSourceTables(srcTabs);
      if (srcTabs.length > 0) {
        setFormData(prev => ({ ...prev, source_table: srcTabs[0] }));
      } else {
        setFormData(prev => ({ ...prev, source_table: '' }));
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSchemas(false);
    }
  };

  const loadTargetTablesForSchema = async (schema: string) => {
    if (!formData.target_conn_id) return;
    setLoadingSchemas(true);
    try {
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
      const tgtTabs = await apiService.getConnectionTables(parseInt(formData.target_conn_id), tgtIsSqlite ? undefined : schema);
      setTargetTables(tgtTabs);
      if (tgtTabs.length > 0) {
        setFormData(prev => ({ ...prev, target_table: tgtTabs[0] }));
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
    if (!formData.source_conn_id || !formData.target_conn_id) return;
    // Increment token to cancel any prior stale call
    const token = ++schemaLoadCancelRef.current;
    setLoadingSchemas(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);

      // 1. Fetch schemas (SQLite gets default 'main', Postgres/etc. dynamically loads)
      let srcSchemas: string[] = [];
      if (srcIsSqlite) {
        srcSchemas = ['main'];
      } else {
        try {
          const res = await apiService.getConnectionSchemas(parseInt(formData.source_conn_id));
          srcSchemas = Array.isArray(res) ? res : [];
        } catch (e) {
          console.error('Failed to load source schemas:', e);
        }
        if (srcSchemas.length === 0) srcSchemas = ['public'];
      }

      let tgtSchemas: string[] = [];
      if (tgtIsSqlite) {
        tgtSchemas = ['main'];
      } else {
        try {
          const res = await apiService.getConnectionSchemas(parseInt(formData.target_conn_id));
          tgtSchemas = Array.isArray(res) ? res : [];
        } catch (e) {
          console.error('Failed to load target schemas:', e);
        }
        if (tgtSchemas.length === 0) tgtSchemas = ['public'];
      }

      // Guard: discard stale call if another was started
      if (token !== schemaLoadCancelRef.current) {
        console.warn('loadSchemasAndTables: stale call discarded (token mismatch)');
        return;
      }

      setSourceSchemas(srcSchemas);
      setTargetSchemas(tgtSchemas);
      
      const defaultSrcSchema = srcSchemas.includes('public') ? 'public' : (srcSchemas[0] || 'public');
      const defaultTgtSchema = tgtSchemas.includes('public') ? 'public' : (tgtSchemas[0] || 'public');
      
      // In edit mode, respect the already-set schema from handleEditClick
      const activeSrcSchema = selectedSourceSchema || defaultSrcSchema;
      const activeTgtSchema = selectedTargetSchema || defaultTgtSchema;
      
      setSelectedSourceSchema(activeSrcSchema);
      setSelectedTargetSchema(activeTgtSchema);

      // 2. Fetch tables for active schemas
      const srcTabs = await apiService.getConnectionTables(parseInt(formData.source_conn_id), srcIsSqlite ? undefined : activeSrcSchema);
      const tgtTabs = await apiService.getConnectionTables(parseInt(formData.target_conn_id), tgtIsSqlite ? undefined : activeTgtSchema);

      // Guard again after second batch of async calls
      if (token !== schemaLoadCancelRef.current) {
        console.warn('loadSchemasAndTables: stale call discarded after table fetch');
        return;
      }

      setSourceTables(srcTabs);
      setTargetTables(tgtTabs);
      
      // In create mode: auto-select first table if nothing selected yet
      // In edit mode: do NOT override formData since handleEditClick already set the table
      if (mode === 'create') {
        setFormData(prev => ({
          ...prev,
          source_table: prev.source_table || (srcTabs.length > 0 ? srcTabs[0] : ''),
          target_table: prev.target_table || (tgtTabs.length > 0 ? tgtTabs[0] : '')
        }));
      }
    } catch (err) {
      console.error('Failed to load schemas and tables inside wizard:', err);
    } finally {
      if (token === schemaLoadCancelRef.current) {
        setLoadingSchemas(false);
      }
    }
  };

  const loadColumns = async () => {
    console.log('[Step3] loadColumns initialized. srcConn:', formData.source_conn_id, 'tgtConn:', formData.target_conn_id, 'srcTable:', formData.source_table, 'tgtTable:', formData.target_table);
    if (!formData.source_conn_id || !formData.target_conn_id || !formData.source_table || !formData.target_table) {
      console.warn('[Step3] loadColumns skipped — missing required parameters.');
      return;
    }
    // Increment token to invalidate any previous stale call
    const token = ++columnLoadCancelRef.current;
    setLoadingColumns(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
      console.log('[Step3] SQLite flags: srcIsSqlite =', srcIsSqlite, 'tgtIsSqlite =', tgtIsSqlite);

      const fullSrcTable = (manualTableInput || srcIsSqlite)
        ? formData.source_table 
        : `${selectedSourceSchema || 'public'}.${formData.source_table}`;
        
      const fullTgtTable = (manualTableInput || tgtIsSqlite)
        ? formData.target_table 
        : `${selectedTargetSchema || 'public'}.${formData.target_table}`;

      console.log('[Step3] Fetching columns for tables:', fullSrcTable, 'and', fullTgtTable);
      
      const [srcCols, tgtCols] = await Promise.all([
        apiService.getTableColumns(parseInt(formData.source_conn_id), fullSrcTable),
        apiService.getTableColumns(parseInt(formData.target_conn_id), fullTgtTable)
      ]);

      console.log('[Step3] Fetched source columns:', srcCols);
      console.log('[Step3] Fetched target columns:', tgtCols);

      // Guard: discard if this call is stale (another loadColumns was started)
      if (token !== columnLoadCancelRef.current) {
        console.warn('[Step3] loadColumns: stale call discarded');
        return;
      }

      setSourceColumns(Array.isArray(srcCols) ? srcCols : []);
      setTargetColumns(Array.isArray(tgtCols) ? tgtCols : []);
      console.log('[Step3] Column state set successfully. Src:', srcCols?.length, 'Tgt:', tgtCols?.length);
    } catch (err: any) {
      console.error('[Step3] Failed to load columns:', err);
      // Guard before updating error state
      if (token === columnLoadCancelRef.current) {
        setSourceColumns([]);
        setTargetColumns([]);
      }
      // Do NOT rethrow — unhandled promise rejections break global error handler
    } finally {
      if (token === columnLoadCancelRef.current) {
        setLoadingColumns(false);
      }
    }
  };

  useEffect(() => {
    if ((mode === 'create' || mode === 'edit') && step === 2) {
      console.log('[Step2] Loading schemas and tables for step 2...');
      loadSchemasAndTables();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, formData.source_conn_id, formData.target_conn_id, mode]);

  useEffect(() => {
    if ((mode === 'create' || mode === 'edit') && step === 3) {
      console.log('[Step3] Effect triggered — loading columns...');
      loadColumns();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, mode]);

  useEffect(() => {
    const keys = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const comparesStr = formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);
    
    const newMappings: ColumnMapping[] = [];
    keys.forEach(k => {
      newMappings.push({ source: k, target: k, isKey: true });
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
    const keys = updatedMappings.filter(m => m.isKey).map(m => m.source);
    const compares = updatedMappings.filter(m => !m.isKey).map(m => {
      if (m.source === m.target || !m.target) return m.source;
      return `${m.source} -> ${m.target}`;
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

  const handleAddMapping = () => {
    const colsSrc = Array.isArray(sourceColumns) ? sourceColumns : [];
    const colsTgt = Array.isArray(targetColumns) ? targetColumns : [];
    const currentMappings = Array.isArray(mappings) ? mappings : [];

    const unusedSource = colsSrc.find(c => !currentMappings.some(m => m.source === c)) || colsSrc[0] || 'id';
    const matchingTarget = colsTgt.find(c => c.toLowerCase() === unusedSource.toLowerCase()) || colsTgt[0] || 'id';
    
    const updatedMappings: ColumnMapping[] = [...currentMappings, {
      source: unusedSource,
      target: matchingTarget,
      isKey: false
    }];
    syncInputsFromMappings(updatedMappings);
  };

  const toggleKeyColumn = (col: string) => {
    const current = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    let updated;
    if (current.includes(col)) {
      updated = current.filter(c => c !== col);
    } else {
      updated = [...current, col];
    }
    setFormData(prev => ({ ...prev, key_column_input: updated.join(', ') }));
  };

  const toggleCompareColumn = (col: string) => {
    const current = formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);
    let updated;
    if (current.includes(col)) {
      updated = current.filter(c => c !== col);
    } else {
      updated = [...current, col];
    }
    setFormData(prev => ({ ...prev, compare_column_input: updated.join(', ') }));
  };

  const handleAutoMap = () => {
    const colsSrc = Array.isArray(sourceColumns) ? sourceColumns : [];
    const colsTgt = Array.isArray(targetColumns) ? targetColumns : [];
    if (colsSrc.length === 0 || colsTgt.length === 0) return;
    
    const joinKeyTerms = ['id', 'key', 'code', 'email', 'uuid', '_id'];
    let selectedKeys: string[] = [];
    
    // 1. Identify primary Join Key
    for (const key of joinKeyTerms) {
      const srcKey = colsSrc.find(c => c.toLowerCase() === key);
      const tgtKey = colsTgt.find(c => c.toLowerCase() === key);
      if (srcKey && tgtKey) {
        selectedKeys.push(srcKey);
        break;
      }
    }
    
    // Fallback: use first column if identical case-insensitive
    if (selectedKeys.length === 0) {
      const firstSrc = colsSrc[0];
      if (firstSrc) {
        const firstTgt = colsTgt.find(c => c.toLowerCase() === firstSrc.toLowerCase());
        if (firstTgt) {
          selectedKeys.push(firstSrc);
        }
      }
    }

    // 2. Identify matching value columns
    let compares: string[] = [];
    colsSrc.forEach(srcCol => {
      if (selectedKeys.includes(srcCol)) return;
      
      const exactMatch = colsTgt.find(c => c.toLowerCase() === srcCol.toLowerCase());
      if (exactMatch) {
        compares.push(srcCol);
      } else {
        // Look for common aliases drift
        if (srcCol.toLowerCase() === 'amount') {
          const variant = colsTgt.find(c => ['total_amount', 'sum_amount', 'amount_tgt', 'target_amount'].includes(c.toLowerCase()));
          if (variant) {
            compares.push(`amount -> ${variant}`);
          }
        }
      }
    });

    const keyInput = selectedKeys.length > 0 ? selectedKeys.join(', ') : 'id';
    const compareInput = compares.length > 0 ? compares.join(', ') : 'amount, total_amount, date';
    
    setFormData(prev => ({
      ...prev,
      key_column_input: keyInput,
      compare_column_input: compareInput
    }));
  };

  // Load pipelines, jobs, and database connections
  const loadData = async () => {
    try {
      const pipesData = await apiService.getPipelines(currentUser?.tenant_id ?? 1);
      const jobsData = await apiService.getJobs();
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e) {
      console.error("Failed to load pipelines data: ", e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (mode !== 'list') return;
    
    // Smart Polling: Only query the server if there's an active or pending background run
    const hasActiveJob = jobs.some(j => j.status === 'pending' || j.status === 'running') || runningPipelineId !== null;
    if (!hasActiveJob) return;

    const interval = setInterval(() => {
      loadData();
    }, 3500);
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
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleNext = () => {
    console.log("handleNext clicked. Current step:", step);
    if (step === 1 && (!formData.name || !formData.source_conn_id || !formData.target_conn_id)) {
      setError('Please fill in pipeline name and select connection endpoints.');
      console.warn("handleNext step 1 validation failed:", formData);
      return;
    }
    if (step === 2 && (!formData.source_table || !formData.target_table)) {
      setError('Please enter source and target table names.');
      console.warn("handleNext step 2 validation failed:", formData);
      return;
    }
    setError('');
    console.log("handleNext step validation passed. Incrementing step to:", step + 1);

    // Mark step as not ready to block phantom clicks on the new Save Pipeline button
    setStepReady(false);
    if (stepReadyTimerRef.current) clearTimeout(stepReadyTimerRef.current);
    stepReadyTimerRef.current = setTimeout(() => setStepReady(true), 600);

    setStep(step + 1);
  };

  const handleBack = () => {
    setError('');
    setStep(step - 1);
  };

  const handleCancel = () => {
    setMode('list');
    setStep(1);
    setError('');
  };

  const handleAddNewClick = () => {
    if (isViewer) return;
    setFormData({
      name: '',
      description: '',
      source_conn_id: '',
      target_conn_id: '',
      source_table: '',
      target_table: '',
      key_column_input: 'id',
      compare_column_input: 'amount, total_amount, date',
      is_scheduled: false,
      schedule_interval: '@daily',
      parent_pipeline_id: '',
      alert_threshold_percent: 0.0
    });
    setValidationRules([]);
    setSelectedSourceSchema('public');
    setSelectedTargetSchema('public');
    setSourceSchemas([]);
    setTargetSchemas([]);
    setSourceTables([]);
    setTargetTables([]);
    setFormTagInput('');
    setMode('create');
    setStep(1);
    setError('');
  };

  const handleEditClick = (pipe: Pipeline) => {
    if (isViewer) return;

    // Parse keys and compared columns to pre-populate strings (with defensive checks for non-array structures)
    const key_columns_str = Array.isArray(pipe.key_columns)
      ? pipe.key_columns.join(', ')
      : (typeof pipe.key_columns === 'string' ? pipe.key_columns : '');

    const compare_columns_str = Array.isArray(pipe.compare_columns)
      ? pipe.compare_columns
          .map((col: any) => {
            if (typeof col === 'object' && col !== null && 'source' in col && 'target' in col) {
              return `${col.source} -> ${col.target}`;
            }
            return col;
          })
          .join(', ')
      : (typeof pipe.compare_columns === 'string' ? pipe.compare_columns : '');

    // Parse qualified schema and table names
    let srcSchema = 'public';
    let srcTable = pipe.source_table || '';
    if (srcTable.includes('.')) {
      const parts = srcTable.split('.', 2);
      srcSchema = parts[0];
      srcTable = parts[1];
    }

    let tgtSchema = 'public';
    let tgtTable = pipe.target_table || '';
    if (tgtTable.includes('.')) {
      const parts = tgtTable.split('.', 2);
      tgtSchema = parts[0];
      tgtTable = parts[1];
    }

    setSelectedSourceSchema(srcSchema);
    setSelectedTargetSchema(tgtSchema);

    setFormData({
      name: pipe.name,
      description: pipe.description || '',
      source_conn_id: pipe.source_conn_id ? pipe.source_conn_id.toString() : '',
      target_conn_id: pipe.target_conn_id ? pipe.target_conn_id.toString() : '',
      source_table: srcTable,
      target_table: tgtTable,
      key_column_input: key_columns_str,
      compare_column_input: compare_columns_str,
      is_scheduled: pipe.is_scheduled || false,
      schedule_interval: pipe.schedule_interval || '@daily',
      parent_pipeline_id: (pipe as any).parent_pipeline_id ? (pipe as any).parent_pipeline_id.toString() : '',
      alert_threshold_percent: (pipe as any).alert_threshold_percent || 0.0
    });

    setValidationRules((pipe as any).validation_rules || []);
    setFormTagInput((pipelineTags[pipe.id] || []).join(', '));
    setEditingPipelineId(pipe.id);
    setMode('edit');
    setStep(1);
    setError('');
  };

  const handleDeleteClick = (pipelineId: number) => {
    if (isViewer) return;
    setDeletingPipelineId(pipelineId);
  };

  const confirmDeletePipeline = async () => {
    if (deletingPipelineId === null || isViewer) return;
    setLoading(true);
    try {
      await apiService.deletePipeline(deletingPipelineId);
      const updated = { ...pipelineTags };
      delete updated[deletingPipelineId];
      saveTags(updated);
      setDeletingPipelineId(null);
      loadData();
    } catch (e: any) {
      setError(e.message || 'Failed to delete pipeline.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;

    // Guard: reject phantom submits while columns are still loading or step not ready
    if (loadingColumns || !stepReady) {
      console.warn('[handleSubmit] Blocked: columns still loading or step not settled. loadingColumns:', loadingColumns, 'stepReady:', stepReady);
      return;
    }

    if (formData.is_scheduled) {
      const cronError = validateCronExpression(formData.schedule_interval);
      if (cronError) { setError(cronError); return; }
    }

    setLoading(true);
    setError('');

    // Parse keys and compared columns
    const key_columns = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    
    const compare_columns = formData.compare_column_input.split(',').map(s => {
      const parts = s.trim().split('->').map(p => p.trim());
      if (parts.length === 2) {
        return { source: parts[0], target: parts[1] };
      }
      return parts[0];
    }).filter(Boolean);

    const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
    const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);

    const sourceTableSaved = manualTableInput || srcIsSqlite || !selectedSourceSchema
      ? formData.source_table
      : `${selectedSourceSchema}.${formData.source_table}`;

    const targetTableSaved = manualTableInput || tgtIsSqlite || !selectedTargetSchema
      ? formData.target_table
      : `${selectedTargetSchema}.${formData.target_table}`;

    const payload = {
      name: formData.name,
      description: formData.description,
      source_conn_id: parseInt(formData.source_conn_id),
      target_conn_id: parseInt(formData.target_conn_id),
      source_table: sourceTableSaved,
      target_table: targetTableSaved,
      key_columns,
      compare_columns,
      tenant_id: currentUser?.tenant_id ?? 1,
      is_scheduled: formData.is_scheduled,
      schedule_interval: formData.is_scheduled ? formData.schedule_interval : null,
      parent_pipeline_id: formData.parent_pipeline_id ? parseInt(formData.parent_pipeline_id) : null,
      alert_threshold_percent: parseFloat(formData.alert_threshold_percent as any) || 0.0,
      validation_rules: validationRules
    };

    const newTags = formTagInput.split(',').map(t => t.trim()).filter(Boolean);
    try {
      if (mode === 'create') {
        const created: any = await apiService.createPipeline(payload);
        if (created?.id && newTags.length > 0) {
          saveTags({ ...pipelineTags, [created.id]: newTags });
        }
      } else if (mode === 'edit' && editingPipelineId !== null) {
        await apiService.updatePipeline(editingPipelineId, payload);
        const updated = { ...pipelineTags };
        if (newTags.length > 0) updated[editingPipelineId] = newTags;
        else delete updated[editingPipelineId];
        saveTags(updated);
      }
      setMode('list');
      setStep(1);
      loadData();
    } catch (e) {
      setError(`Failed to save pipeline. Check API connectivity or inputs.`);
    } finally {
      setLoading(false);
    }
  };

  const handleViewHistory = async (pipelineId: number) => {
    setHistoryTab('runs');
    setHistoryPipelineId(pipelineId);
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
      await apiService.runPipeline(pipelineId);
      setTimeout(() => {
        loadData();
        setRunningPipelineId(null);
      }, 3000);
    } catch (e) {
      console.error(e);
      setRunningPipelineId(null);
    }
  };

  const handleViewJobDetails = (job: Job, pipelineName: string) => {
    setSelectedJob(job);
    setSelectedPipelineName(pipelineName);
  };

  const handleClonePipeline = (pipe: Pipeline) => {
    if (isViewer) return;
    const key_columns_str = Array.isArray(pipe.key_columns) ? pipe.key_columns.join(', ') : '';
    const compare_columns_str = Array.isArray(pipe.compare_columns)
      ? pipe.compare_columns.map((col: any) =>
          typeof col === 'object' && col.source && col.target ? `${col.source} -> ${col.target}` : col
        ).join(', ')
      : '';
    setFormData({
      name: `Copy of ${pipe.name}`,
      description: pipe.description || '',
      source_conn_id: pipe.source_conn_id?.toString() || '',
      target_conn_id: pipe.target_conn_id?.toString() || '',
      source_table: pipe.source_table || '',
      target_table: pipe.target_table || '',
      key_column_input: key_columns_str,
      compare_column_input: compare_columns_str,
      is_scheduled: pipe.is_scheduled || false,
      schedule_interval: pipe.schedule_interval || '@daily'
    });
    setEditingPipelineId(null);
    setMode('create');
    setStep(1);
    setError('');
  };

  const handleBulkRun = async () => {
    if (isViewer || pipelines.length === 0) return;
    setBulkRunning(true);
    try {
      for (const pipeline of pipelines) {
        await apiService.runPipeline(pipeline.id);
      }
      await loadData();
    } finally {
      setBulkRunning(false);
    }
  };

  const handleExportPipeline = (pipe: Pipeline) => {
    const exportData = {
      name: pipe.name,
      description: pipe.description,
      source_table: pipe.source_table,
      target_table: pipe.target_table,
      key_columns: pipe.key_columns,
      compare_columns: pipe.compare_columns,
      is_scheduled: pipe.is_scheduled,
      schedule_interval: pipe.schedule_interval,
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

  const filteredPipelines = pipelines.filter(p =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">
      
      {/* Dynamic Modal Dialog for Deletion Confirmation */}
      {deletingPipelineId !== null && (
        <div className="fixed inset-0 bg-brand-deep/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel p-6 max-w-md w-full rounded-3xl border border-white/10 shadow-2xl space-y-4 bg-brand-dark/95">
            <div className="flex items-center gap-3 text-brand-rose">
              <AlertTriangle size={24} />
              <h3 className="text-lg font-bold text-white">Delete Pipeline?</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to delete this validation pipeline? This action will permanently remove the configuration mapping and all associated execution log data.
            </p>
            {error && (
              <div className="p-3.5 rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-xs font-medium">
                {error}
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => { setDeletingPipelineId(null); setError(''); }}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                onClick={confirmDeletePipeline}
                className="px-4 py-2 rounded-xl bg-brand-rose hover:bg-rose-600 text-brand-light text-xs font-semibold transition-all shadow-lg shadow-rose-500/20 flex items-center gap-1.5"
                disabled={loading}
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : null}
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Title Header Panel */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white font-sans tracking-tight">Validation Pipelines</h1>
          <p className="text-xs text-slate-400 mt-1">
            {mode === 'list' 
              ? 'Configure schema constraints, join rules, and value mappings to run automated reconciliations.'
              : mode === 'create'
                ? 'Register a new data reconciliation mapping pipeline.'
                : 'Modify and update schema mapping parameters for the selected pipeline.'
            }
          </p>
        </div>
        {mode === 'list' && !isViewer && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBulkRun}
              disabled={bulkRunning || pipelines.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-brand-emerald font-semibold transition-all border border-emerald-500/20 disabled:opacity-40"
            >
              {bulkRunning ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} fill="currentColor" />}
              {bulkRunning ? 'Running...' : 'Run All'}
            </button>
            <label className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 cursor-pointer font-semibold transition-all">
              <Download size={14} className="rotate-180 text-indigo-400 shrink-0" />
              <span>Import Config</span>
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
                        name: json.name,
                        description: json.description || "",
                        source_conn_id: json.source_conn_id,
                        target_conn_id: json.target_conn_id,
                        source_table: json.source_table || "",
                        target_table: json.target_table || "",
                        key_columns: json.key_columns || ["id"],
                        compare_columns: json.compare_columns || [],
                        tenant_id: currentUser?.tenant_id ?? 1,
                        is_scheduled: json.is_scheduled || false,
                        schedule_interval: json.is_scheduled ? (json.schedule_interval || "@daily") : null,
                        validation_rules: json.validation_rules || [],
                        alert_threshold_percent: json.alert_threshold_percent || 0.0,
                        parent_pipeline_id: json.parent_pipeline_id || null
                      };
                      
                      await apiService.createPipeline(payload);
                      setError("");
                      loadData();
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
              className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold transition-all shadow-lg shadow-indigo-500/20"
            >
              <Plus size={15} />
              Create Pipeline
            </button>
          </div>
        )}
      </div>

      {error && mode !== 'list' && (
        <div className="mb-5 p-3.5 rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-xs font-medium">
          {error}
        </div>
      )}

      {/* --- MODE 1: Pipelines Registry Card Grid --- */}
      {mode === 'list' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Active Registries</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Volumetric assertions and target comparison schemas</p>
            </div>
            
            <div className="flex items-center gap-2">
              {/* Filtering Search Bar */}
              <div className="relative flex items-center">
                <Search size={13} className="absolute left-3 text-slate-500 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Filter registries..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="bg-white/5 border border-white/10 rounded-xl pl-8 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors w-full sm:w-48"
                />
              </div>
              {/* View toggle */}
              <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0">
                <button type="button" onClick={() => setPipeViewMode('card')} title="Card view"
                  className={`p-1.5 rounded-lg transition-all ${pipeViewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                  <LayoutGrid size={13} />
                </button>
                <button type="button" onClick={() => setPipeViewMode('table')} title="Table view"
                  className={`p-1.5 rounded-lg transition-all ${pipeViewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                  <List size={13} />
                </button>
              </div>
            </div>
          </div>

          {(() => {
            const ITEMS_PER_PAGE = 9;
            const totalPages = Math.ceil(filteredPipelines.length / ITEMS_PER_PAGE);
            const paginatedPipelines = filteredPipelines.slice(
              (currentPage - 1) * ITEMS_PER_PAGE,
              currentPage * ITEMS_PER_PAGE
            );

            return (
              <>
                {pipeViewMode === 'card' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {paginatedPipelines.map((pipe) => {
                    const pipeJobs = jobs.filter(j => j.pipeline_id === pipe.id);
                    const lastJob = pipeJobs[0];
                    const isPipeRunning = runningPipelineId === pipe.id || (lastJob && lastJob.status === 'pending');

                    return (
                      <div 
                        key={pipe.id}
                        className="glass-panel p-5 rounded-3xl border border-white/10 shadow-xl relative overflow-hidden flex flex-col justify-between min-h-[280px] bg-brand-dark/40"
                      >
                        <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full blur-xl pointer-events-none" />
                        
                        <div>
                          {/* Header: Name and Status */}
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-bold text-white truncate w-40" title={pipe.name}>{pipe.name}</h4>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className={`px-2 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-wider ${
                                lastJob 
                                  ? lastJob.status === 'passed' 
                                    ? 'bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/20' 
                                    : 'bg-brand-rose/10 text-brand-rose border border-brand-rose/20'
                                  : 'bg-slate-500/10 text-slate-400 border border-white/5'
                              }`}>
                                {isPipeRunning ? 'Running' : lastJob ? lastJob.status : 'Idle'}
                              </span>

                              {/* Actions for editing and deleting */}
                              {!isViewer && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleExportPipeline(pipe)}
                                    title="Export pipeline as JSON"
                                    className="p-1 rounded bg-white/5 hover:bg-amber-500/10 text-slate-400 hover:text-amber-400 transition-all"
                                  >
                                    <Download size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleClonePipeline(pipe)}
                                    title="Duplicate Pipeline"
                                    className="p-1 rounded bg-white/5 hover:bg-violet-500/10 text-slate-400 hover:text-violet-400 transition-all"
                                  >
                                    <Copy size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleEditClick(pipe)}
                                    title="Edit Pipeline Configuration"
                                    className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all"
                                  >
                                    <Edit3 size={10} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteClick(pipe.id)}
                                    title="Delete Pipeline"
                                    className="p-1 rounded bg-white/5 hover:bg-brand-rose/10 text-slate-400 hover:text-brand-rose transition-all"
                                  >
                                    <Trash2 size={10} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <p className="text-[11px] text-slate-400 mt-2 line-clamp-2 h-8 leading-relaxed">
                            {pipe.description || 'No description provided.'}
                          </p>

                          {/* Tag chips */}
                          {(pipelineTags[pipe.id] || []).length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {(pipelineTags[pipe.id] || []).map((tag, ti) => (
                                <span key={ti} className="px-2 py-0.5 rounded-full text-[8px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Schedule Indicator Badges */}
                          {pipe.is_scheduled && (
                            <div className="flex items-center gap-1.5 mt-2.5 text-[9px] text-indigo-400 font-bold uppercase font-mono tracking-wider animate-pulse">
                              <Clock size={11} className="text-indigo-400 shrink-0" />
                              <span>Schedule: {pipe.schedule_interval || '@daily'}</span>
                            </div>
                          )}

                          {/* Tables Details metadata */}
                          <div className="grid grid-cols-2 gap-2 mt-4 pt-3.5 border-t border-white/5 text-[9px] font-mono text-slate-500 leading-normal">
                            <div>
                              <span className="block text-[8px] uppercase tracking-wider text-slate-400">Bronze Source</span>
                              <span className="text-slate-300 font-semibold truncate block" title={pipe.source_table}>{pipe.source_table}</span>
                            </div>
                            <div>
                              <span className="block text-[8px] uppercase tracking-wider text-slate-400">Gold Target</span>
                              <span className="text-slate-300 font-semibold truncate block" title={pipe.target_table}>{pipe.target_table}</span>
                            </div>
                          </div>
                        </div>

                        {/* Actions Bar */}
                        <div className="flex items-center justify-between mt-4">
                          <div className="flex items-center gap-3">
                            {lastJob ? (
                              <button
                                type="button"
                                onClick={() => handleViewJobDetails(lastJob, pipe.name)}
                                className="flex items-center gap-1 text-[10px] text-indigo-400 font-bold hover:text-indigo-300 transition-colors uppercase tracking-wider"
                              >
                                <Eye size={12} />
                                Diagnostics
                              </button>
                            ) : (
                              <span className="text-[9px] text-slate-500 italic">No runs yet.</span>
                            )}
                            {pipeJobs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleViewHistory(pipe.id)}
                                className="flex items-center gap-1 text-[10px] text-slate-400 font-bold hover:text-white transition-colors uppercase tracking-wider"
                              >
                                <History size={12} />
                                History ({pipeJobs.length})
                              </button>
                            )}
                          </div>

                          {isViewer ? (
                            <span className="px-2.5 py-1.5 rounded-lg text-[9px] font-bold bg-white/5 text-slate-500 border border-white/5 uppercase tracking-wider cursor-not-allowed">
                              Read-Only
                            </span>
                          ) : (
                            <button 
                              onClick={(e) => handleRunPipeline(pipe.id, e)}
                              disabled={isPipeRunning}
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                                isPipeRunning 
                                  ? 'bg-white/5 text-slate-400 border border-white/5 cursor-not-allowed animate-validation-pulse' 
                                  : 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-md shadow-indigo-500/10'
                              }`}
                            >
                              {isPipeRunning ? (
                                <Loader2 size={10} className="animate-spin text-indigo-400" />
                              ) : (
                                <Play size={10} fill="currentColor" />
                              )}
                              {isPipeRunning ? 'Validating' : 'Execute'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {filteredPipelines.length === 0 && (
                    <div className="col-span-full glass-panel p-12 rounded-3xl text-center text-slate-500 flex flex-col items-center justify-center space-y-3 bg-brand-dark/20 border border-white/5">
                      <Network size={36} className="opacity-30" />
                      <p className="text-xs italic">No matching pipelines found in registry.</p>
                    </div>
                  )}
                </div>
                ) : (
                <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-brand-dark/40">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                          <th className="px-5 py-3.5">Pipeline</th>
                          <th className="px-5 py-3.5">Source Table</th>
                          <th className="px-5 py-3.5">Target Table</th>
                          <th className="px-5 py-3.5">Status</th>
                          <th className="px-5 py-3.5">Schedule</th>
                          <th className="px-5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 text-xs">
                        {paginatedPipelines.map((pipe) => {
                          const pipeJobs = jobs.filter(j => j.pipeline_id === pipe.id);
                          const lastJob = pipeJobs[0];
                          const isPipeRunning = runningPipelineId === pipe.id || (lastJob && lastJob.status === 'pending');
                          return (
                            <tr key={pipe.id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="px-5 py-3.5">
                                <div className="font-bold text-white">{pipe.name}</div>
                                <div className="text-[9px] text-slate-500 mt-0.5 truncate max-w-xs">{pipe.description || '—'}</div>
                              </td>
                              <td className="px-5 py-3.5 font-mono text-[10px] text-indigo-300">{pipe.source_table}</td>
                              <td className="px-5 py-3.5 font-mono text-[10px] text-emerald-300">{pipe.target_table}</td>
                              <td className="px-5 py-3.5">
                                <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                  isPipeRunning ? 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                                  : lastJob?.status === 'passed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : lastJob?.status === 'failed' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                  : 'bg-white/5 text-slate-400 border-white/5'
                                }`}>{isPipeRunning ? 'Running' : lastJob ? lastJob.status : 'Idle'}</span>
                              </td>
                              <td className="px-5 py-3.5 text-[10px] font-mono text-slate-500">
                                {pipe.is_scheduled ? pipe.schedule_interval || '@daily' : '—'}
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-1.5 justify-end">
                                  {lastJob && (
                                    <button type="button" onClick={() => handleViewJobDetails(lastJob, pipe.name)} title="Diagnostics"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 border border-white/5 transition-all">
                                      <Eye size={11} />
                                    </button>
                                  )}
                                  {!isViewer && (<>
                                    <button type="button" onClick={() => handleEditClick(pipe)} title="Edit"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/5 transition-all">
                                      <Edit3 size={11} />
                                    </button>
                                    <button type="button" onClick={() => handleClonePipeline(pipe)} title="Clone"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-violet-500/10 text-slate-400 hover:text-violet-400 border border-white/5 transition-all">
                                      <Copy size={11} />
                                    </button>
                                    <button type="button" onClick={() => handleDeleteClick(pipe.id)} title="Delete"
                                      className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-white/5 transition-all">
                                      <Trash2 size={11} />
                                    </button>
                                    <button onClick={(e) => handleRunPipeline(pipe.id, e)} disabled={isPipeRunning} title="Run"
                                      className={`p-1.5 rounded-lg border transition-all ${isPipeRunning ? 'bg-white/5 border-white/5 text-slate-400 cursor-not-allowed' : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400 hover:bg-indigo-500/20'}`}>
                                      {isPipeRunning ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} fill="currentColor" />}
                                    </button>
                                  </>)}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredPipelines.length === 0 && (
                          <tr><td colSpan={6} className="px-5 py-10 text-center text-slate-600 italic text-xs">No matching pipelines found in registry.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                )}

                {/* Pagination Controls */}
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
            );
          })()}
        </div>
      )}

      {/* --- MODE 2 & 3: Create / Edit Pipeline 3-Step Wizard --- */}
      {(mode === 'create' || mode === 'edit') && (
        <ErrorBoundary>
          <div className="max-w-5xl mx-auto glass-panel p-8 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden bg-gradient-to-br from-brand-dark to-brand-deep transition-all duration-300">
          {/* Glowing Accents */}
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center gap-3 mb-6">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
              <Network size={20} />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">
                {mode === 'create' ? 'Create Validation Pipeline' : 'Edit Validation Pipeline'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Setup automated schemas & row-level reconciliation jobs</p>
            </div>
          </div>

          {/* Stepper indicator bar */}
          <div className="flex items-center gap-2 mb-8">
            {[1, 2, 3].map((s) => (
              <React.Fragment key={s}>
                <div className={`flex items-center justify-center h-7 w-7 rounded-full text-xs font-bold transition-all duration-300 ${
                  step >= s 
                    ? 'bg-indigo-500 text-white glow-indigo' 
                    : 'bg-white/5 text-slate-500 border border-white/5'
                }`}>
                  {step > s ? <Check size={13} /> : s}
                </div>
                {s < 3 && (
                  <div className={`flex-1 h-0.5 rounded transition-all duration-300 ${
                    step > s ? 'bg-indigo-500' : 'bg-white/5'
                  }`} />
                )}
              </React.Fragment>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            
            {/* Step 1: Core Setup */}
            {step === 1 && (
              <div className="space-y-4 transition-all duration-300">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Pipeline Name *</label>
                  <input 
                    type="text" 
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Sales Bronze-Gold Reconciliation"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Description</label>
                  <textarea
                    name="description"
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Describe pipeline verification context..."
                    rows={2}
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                    <Tag size={11} className="text-indigo-400" /> Category Tags
                  </label>
                  <input
                    type="text"
                    value={formTagInput}
                    onChange={e => setFormTagInput(e.target.value)}
                    placeholder="e.g. finance, daily, critical (comma-separated)"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                  {formTagInput.trim() && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {formTagInput.split(',').map(t => t.trim()).filter(Boolean).map((t, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Source Connection *</label>
                    <select 
                      name="source_conn_id"
                      value={formData.source_conn_id}
                      onChange={handleChange}
                      className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    >
                      <option value="">Select Connection</option>
                      {connections.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.db_type.toUpperCase()})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Target Connection *</label>
                    <select 
                      name="target_conn_id"
                      value={formData.target_conn_id}
                      onChange={handleChange}
                      className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                      required
                    >
                      <option value="">Select Connection</option>
                      {connections.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.db_type.toUpperCase()})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                      <Network size={11} className="text-indigo-400" /> Parent Pipeline Dependency
                    </label>
                    <select
                      name="parent_pipeline_id"
                      value={formData.parent_pipeline_id}
                      onChange={handleChange}
                      className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                    >
                      <option value="">No Dependency (Independent)</option>
                      {pipelines.filter(p => p.id !== editingPipelineId).map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center justify-between">
                      <span>Alert suppression threshold</span>
                      <span className="font-mono text-indigo-400 font-bold">{formData.alert_threshold_percent}%</span>
                    </label>
                    <div className="flex items-center gap-3 pt-2">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="0.5"
                        name="alert_threshold_percent"
                        value={formData.alert_threshold_percent}
                        onChange={(e) => setFormData(prev => ({ ...prev, alert_threshold_percent: parseFloat(e.target.value) }))}
                        className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      />
                    </div>
                    <span className="text-[9px] text-slate-500 mt-1 block">Suppress alert dispatches if discrepancy percent is below threshold</span>
                  </div>
                </div>

                {/* Scheduling Stepper Controls */}
                <div className="pt-5 border-t border-white/5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="block text-xs font-bold uppercase tracking-wider text-slate-300">Enable Automated Scheduling</span>
                      <p className="text-[10px] text-slate-500 mt-0.5">Deploy Airflow DAG triggers for periodic data checks</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, is_scheduled: !prev.is_scheduled }))}
                      className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        formData.is_scheduled ? 'bg-indigo-500' : 'bg-white/10'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          formData.is_scheduled ? 'translate-x-4.5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {formData.is_scheduled && (
                    <div className="grid grid-cols-2 gap-4 pt-1 animate-fade-in">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Schedule Interval *</label>
                        <select
                          name="schedule_interval"
                          value={formData.schedule_interval}
                          onChange={(e) => {
                            setFormData(prev => ({ ...prev, schedule_interval: e.target.value }));
                          }}
                          className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        >
                          <option value="@hourly">Hourly (@hourly)</option>
                          <option value="@daily">Daily (@daily)</option>
                          <option value="@weekly">Weekly (@weekly)</option>
                          <option value="@monthly">Monthly (@monthly)</option>
                          <option value="custom">Custom Cron Expression</option>
                        </select>
                      </div>

                      {formData.schedule_interval !== '@hourly' && 
                       formData.schedule_interval !== '@daily' && 
                       formData.schedule_interval !== '@weekly' && 
                       formData.schedule_interval !== '@monthly' && (
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Cron Expression *</label>
                          <input
                            type="text"
                            value={formData.schedule_interval === 'custom' ? '*/15 * * * *' : formData.schedule_interval}
                            onChange={(e) => {
                              setFormData(prev => ({ ...prev, schedule_interval: e.target.value }));
                            }}
                            placeholder="e.g. */15 * * * *"
                            className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                            required
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 2: Source and Target Schema and Table Names */}
            {step === 2 && (
              <div className="space-y-5 transition-all">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider flex items-center gap-1">
                    {loadingSchemas ? (
                      <>
                        <Loader2 size={10} className="animate-spin text-indigo-400" />
                        Querying active connection schemas & tables...
                      </>
                    ) : (
                      "✅ Tables & Schemas loaded from active connections"
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualTableInput(!manualTableInput)}
                    className="text-[10px] text-slate-400 hover:text-white underline font-semibold transition-all"
                  >
                    {manualTableInput ? "Use connection dropdown" : "Enter table name manually"}
                  </button>
                </div>

                {/* Source Selection Group */}
                <div className="glass-panel p-4.5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    <span className="text-[10px] font-bold text-white uppercase tracking-wider">Source Data Endpoint Configuration</span>
                  </div>

                  {!manualTableInput && sourceSchemas.length > 0 && (
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Source Database Schema *</label>
                      <select
                        value={selectedSourceSchema}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedSourceSchema(val);
                          loadSourceTablesForSchema(val);
                        }}
                        className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      >
                        {sourceSchemas.map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Source Table Name *</label>
                    {manualTableInput || sourceTables.length === 0 ? (
                      <input 
                        type="text" 
                        name="source_table"
                        value={formData.source_table}
                        onChange={handleChange}
                        placeholder="e.g. BRONZE_SALES"
                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                        required
                      />
                    ) : (
                      <select
                        name="source_table"
                        value={formData.source_table}
                        onChange={handleChange}
                        className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      >
                        <option value="">Select Source Table</option>
                        {sourceTables.map(t => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Target Selection Group */}
                <div className="glass-panel p-4.5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span className="text-[10px] font-bold text-white uppercase tracking-wider">Target Data Endpoint Configuration</span>
                  </div>

                  {!manualTableInput && targetSchemas.length > 0 && (
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Target Database Schema *</label>
                      <select
                        value={selectedTargetSchema}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedTargetSchema(val);
                          loadTargetTablesForSchema(val);
                        }}
                        className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      >
                        {targetSchemas.map(s => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">Target Table Name *</label>
                    {manualTableInput || targetTables.length === 0 ? (
                      <input 
                        type="text" 
                        name="target_table"
                        value={formData.target_table}
                        onChange={handleChange}
                        placeholder="e.g. GOLD_SALES_AGG"
                        className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                        required
                      />
                    ) : (
                      <select
                        name="target_table"
                        value={formData.target_table}
                        onChange={handleChange}
                        className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                        required
                      >
                        <option value="">Select Target Table</option>
                        {targetTables.map(t => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Assertions and Columns comparison config */}
            {step === 3 && (
              <div className="space-y-5 transition-all">

                {/* Column Loading Status Banner */}
                {loadingColumns && (
                  <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold">
                    <Loader2 size={14} className="animate-spin shrink-0 text-indigo-400" />
                    <span>Loading column metadata from <span className="font-mono text-indigo-200">{selectedSourceSchema}.{formData.source_table}</span> …</span>
                  </div>
                )}

                {/* Visual Column Mapping Grid */}
                <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-wide">📐 Schema Column Mapping Grid</h3>
                      <p className="text-[10px] text-slate-500 mt-0.5">Align join primary keys and map compared column assertions.</p>
                      <div className="mt-2.5 p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/10 text-[10px] text-slate-400 leading-normal space-y-1">
                        <p className="font-bold text-slate-300 flex items-center gap-1.5">
                          🔑 <span className="text-indigo-400">Join Key (Primary Key) Configuration:</span>
                        </p>
                        <p>
                          Aegis performs row-level reconciliation using the mapped columns marked as <span className="text-indigo-400 font-bold font-mono">Join Key</span>.
                        </p>
                        <p>
                          • <span className="text-white font-semibold">Automatic Setup:</span> Click <span className="text-indigo-400 font-semibold font-mono">Auto-Map</span> to scan column headers and auto-select keys (e.g. <span className="font-mono text-slate-300">id</span>, <span className="font-mono text-slate-300">code</span>, etc.).
                        </p>
                        <p>
                          • <span className="text-white font-semibold">Manual Setup:</span> Easily add custom mappings or select columns from the dropdowns below, then click the <span className="bg-indigo-500/20 text-indigo-300 px-1 py-0.5 rounded font-bold font-mono">Join Key</span> role button.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAutoMap}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 text-[10px] font-bold uppercase tracking-wider transition-all active:scale-95 flex items-center gap-1.5"
                      >
                        🤖 Auto-Map
                      </button>
                      <button
                        type="button"
                        onClick={handleAddMapping}
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 text-[10px] font-bold uppercase tracking-wider transition-all active:scale-95 flex items-center gap-1.5"
                      >
                        <Plus size={11} /> Add Mapping
                      </button>
                    </div>
                  </div>

                  {/* Mapping Table */}
                  {mappings.length === 0 ? (
                    <div className="p-8 text-center text-slate-500 text-xs italic bg-white/5 rounded-xl border border-white/5">
                      No columns mapped yet. Click "Auto-Map" to scan fields or add custom mapping rows.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-300 border-collapse">
                        <thead>
                          <tr className="border-b border-white/5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="py-2.5 px-2">Match Status</th>
                            <th className="py-2.5 px-2">Source Column</th>
                            <th className="py-2.5 px-2">Mapping Role</th>
                            <th className="py-2.5 px-2">Target Column</th>
                            <th className="py-2.5 px-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {(mappings || []).map((mapping, idx) => {
                            if (!mapping) return null;
                            const exactMatch = (mapping.source || '').toLowerCase() === (mapping.target || '').toLowerCase();
                            return (
                              <tr key={idx} className="hover:bg-white/5 transition-colors">
                                <td className="py-3 px-2">
                                  {mapping.isKey ? (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 uppercase tracking-wide">
                                      🔑 Join Key
                                    </span>
                                  ) : exactMatch ? (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/20 uppercase tracking-wide">
                                      ⚖️ Direct Match
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 uppercase tracking-wide">
                                      🔀 Alias Map
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-2">
                                  <select
                                    value={mapping.source}
                                    onChange={(e) => handleMappingChange(idx, { source: e.target.value })}
                                    className="bg-brand-dark border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors w-full max-w-[150px] font-mono"
                                  >
                                    {(() => {
                                      const opts = Array.isArray(sourceColumns) ? [...sourceColumns] : [];
                                      if (mapping.source && !opts.includes(mapping.source)) {
                                        opts.unshift(mapping.source);
                                      }
                                      if (opts.length === 0) {
                                        return <option value={mapping.source}>{mapping.source}</option>;
                                      }
                                      return opts.map(c => <option key={c} value={c}>{c}</option>);
                                    })()}
                                  </select>
                                </td>
                                <td className="py-2 px-2">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleMappingChange(idx, { isKey: true })}
                                      className={`px-2 py-1 rounded-lg text-[9px] font-bold transition-all ${
                                        mapping.isKey
                                          ? "bg-indigo-500 text-white font-extrabold"
                                          : "bg-white/5 text-slate-400 hover:bg-white/10"
                                      }`}
                                    >
                                      Join Key
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMappingChange(idx, { isKey: false })}
                                      className={`px-2 py-1 rounded-lg text-[9px] font-bold transition-all ${
                                        !mapping.isKey
                                          ? "bg-emerald-500 text-brand-light font-extrabold"
                                          : "bg-white/5 text-slate-400 hover:bg-white/10"
                                      }`}
                                    >
                                      Compare
                                    </button>
                                  </div>
                                </td>
                                <td className="py-2 px-2">
                                  <select
                                    value={mapping.target || ""}
                                    onChange={(e) => handleMappingChange(idx, { target: e.target.value })}
                                    className="bg-brand-dark border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors w-full max-w-[150px] font-mono"
                                  >
                                    {(() => {
                                      const opts = Array.isArray(targetColumns) ? [...targetColumns] : [];
                                      if (mapping.target && !opts.includes(mapping.target)) {
                                        opts.unshift(mapping.target);
                                      }
                                      if (opts.length === 0) {
                                        return <option value={mapping.target}>{mapping.target}</option>;
                                      }
                                      return opts.map(c => <option key={c} value={c}>{c}</option>);
                                    })()}
                                  </select>
                                </td>
                                <td className="py-2 px-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMapping(idx)}
                                    className="p-1.5 rounded-lg bg-white/5 hover:bg-brand-rose/10 text-slate-400 hover:text-brand-rose transition-all inline-flex items-center justify-center"
                                    title="Remove this mapping"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Schema Chips Reference Library */}
                  {((sourceColumns && sourceColumns.length > 0) || (targetColumns && targetColumns.length > 0)) && (
                    <div className="pt-3.5 border-t border-white/5 space-y-2.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                        💡 Columns Quick Add Reference Library
                      </span>
                      <div className="grid grid-cols-2 gap-4 text-[10px]">
                        {/* Source Columns */}
                        <div className="space-y-1.5">
                          <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold block">Source Columns ({formData.source_table})</span>
                          <div className="flex flex-wrap gap-1.5">
                            {(sourceColumns || []).map(col => {
                              const isKey = (mappings || []).some(m => m && m.source === col && m.isKey);
                              const isComp = (mappings || []).some(m => m && m.source === col && !m.isKey);
                              return (
                                <button
                                  key={col}
                                  type="button"
                                  onClick={() => toggleCompareColumn(col)}
                                  onDoubleClick={() => toggleKeyColumn(col)}
                                  title="Click to toggle compare, Double-click to toggle Key"
                                  className={`px-2 py-1 rounded-lg border text-[9px] font-mono transition-all active:scale-95 ${
                                    isKey
                                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 font-bold'
                                      : isComp
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                        : 'bg-white/5 text-slate-400 border-white/5 hover:border-slate-500'
                                  }`}
                                >
                                  {col}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Target Columns */}
                        <div className="space-y-1.5">
                          <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold block">Target Columns ({formData.target_table})</span>
                          <div className="flex flex-wrap gap-1.5">
                            {(targetColumns || []).map(col => {
                              const isKey = (mappings || []).some(m => m && m.target === col && m.isKey);
                              const isComp = (mappings || []).some(m => m && m.target === col && !m.isKey);
                              return (
                                <button
                                  key={col}
                                  type="button"
                                  onClick={() => toggleCompareColumn(col)}
                                  onDoubleClick={() => toggleKeyColumn(col)}
                                  title="Click to toggle compare, Double-click to toggle Key"
                                  className={`px-2 py-1 rounded-lg border text-[9px] font-mono transition-all active:scale-95 ${
                                    isKey
                                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40 font-bold'
                                      : isComp
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                        : 'bg-white/5 text-slate-400 border-white/5 hover:border-slate-500'
                                  }`}
                                >
                                  {col}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                      <span className="text-[8px] text-slate-500 block italic leading-normal pt-1 border-t border-white/5">
                        💡 Click a reference chip to toggle comparison field, double-click to toggle key column.
                      </span>
                    </div>
                  )}
                </div>

                {/* Advanced Text mode section */}
                <div className="pt-2 border-t border-white/5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">Need specific custom dialect or manual strings?</span>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedText(!showAdvancedText)}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 underline font-semibold transition-all"
                    >
                      {showAdvancedText ? "Hide advanced raw inputs" : "Show advanced raw inputs"}
                    </button>
                  </div>

                  {showAdvancedText && (
                    <div className="mt-3.5 space-y-4 animate-fade-in p-4 rounded-2xl bg-white/5 border border-white/5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Raw Key Columns Input</label>
                        <input
                          type="text"
                          name="key_column_input"
                          value={formData.key_column_input}
                          onChange={handleChange}
                          className="w-full bg-brand-dark border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Raw Compared Columns Input</label>
                        <textarea
                          name="compare_column_input"
                          value={formData.compare_column_input}
                          onChange={handleChange}
                          rows={2}
                          className="w-full bg-brand-dark border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors font-mono resize-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Column-Level assertions editor */}
                <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4 mt-6">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-wide">🛡️ Column-Level Assertions & Quality Rules</h3>
                      <p className="text-[10px] text-slate-500 mt-0.5">Specify fine-grained data quality constraints to assert on datasets.</p>
                    </div>
                  </div>

                  {/* Form to add a new rule */}
                  <div className="grid grid-cols-5 gap-2 items-end bg-white/5 p-4 rounded-xl border border-white/5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Column Name</label>
                      <select
                        id="rule_col_selector"
                        className="w-full bg-brand-dark border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="">Select Column</option>
                        {Array.from(new Set([...sourceColumns, ...targetColumns])).map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Assertion Type</label>
                      <select
                        id="rule_type_selector"
                        className="w-full bg-brand-dark border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="not_null">Not Null</option>
                        <option value="unique">Unique</option>
                        <option value="min_value">Min Value</option>
                        <option value="max_value">Max Value</option>
                        <option value="regex">Regex Match</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Constraint Value</label>
                      <input
                        type="text"
                        id="rule_val_input"
                        placeholder="e.g. 0, ^[A-Z]+$"
                        className="w-full bg-brand-dark border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Target Dataset</label>
                      <select
                        id="rule_target_selector"
                        className="w-full bg-brand-dark border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="Source">Source (Bronze)</option>
                        <option value="Target">Target (Gold)</option>
                        <option value="Both">Both Layers</option>
                      </select>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          const colEl = document.getElementById("rule_col_selector") as HTMLSelectElement;
                          const typeEl = document.getElementById("rule_type_selector") as HTMLSelectElement;
                          const valEl = document.getElementById("rule_val_input") as HTMLInputElement;
                          const targetEl = document.getElementById("rule_target_selector") as HTMLSelectElement;
                          
                          if (!colEl.value) {
                            setError("Please select a column for the quality rule.");
                            return;
                          }
                          
                          const newRule = {
                            column: colEl.value,
                            rule: typeEl.value,
                            value: valEl.value || "",
                            target: targetEl.value
                          };
                          
                          setValidationRules(prev => [...prev, newRule]);
                          colEl.value = "";
                          valEl.value = "";
                          setError("");
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold uppercase tracking-wider transition-all"
                      >
                        Add Rule
                      </button>
                    </div>
                  </div>

                  {/* Active Rules List */}
                  {validationRules.length === 0 ? (
                    <div className="text-center text-slate-500 text-xs italic p-4 bg-white/5 rounded-xl border border-white/5">
                      No column-level constraints configured yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs text-slate-300 border-collapse">
                        <thead>
                          <tr className="border-b border-white/5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <th className="py-2 px-2">Column</th>
                            <th className="py-2 px-2">Rule Type</th>
                            <th className="py-2 px-2">Constraint Value</th>
                            <th className="py-2 px-2">Target Layer</th>
                            <th className="py-2 px-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {validationRules.map((r, i) => (
                            <tr key={i} className="hover:bg-white/5 transition-colors">
                              <td className="py-2 px-2 font-mono text-indigo-300">{r.column}</td>
                              <td className="py-2 px-2 font-semibold uppercase text-slate-300">{r.rule.replace('_', ' ')}</td>
                              <td className="py-2 px-2 font-mono text-slate-400">{r.value || "N/A"}</td>
                              <td className="py-2 px-2 text-slate-400">{r.target}</td>
                              <td className="py-2 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => setValidationRules(prev => prev.filter((_, idx) => idx !== i))}
                                  className="p-1 rounded bg-white/5 hover:bg-brand-rose/10 text-slate-400 hover:text-brand-rose transition-all"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* ── #107 Great Expectations Import ── */}
                <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/5 pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-wide">📥 Import Great Expectations Suite</h3>
                      <p className="text-[10px] text-slate-500 mt-0.5">Upload a GE JSON expectation suite to auto-generate validation rules.</p>
                    </div>
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 text-indigo-300 text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-all">
                      <span>📂 Upload JSON</span>
                      <input
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (evt) => {
                            try {
                              const json = JSON.parse(evt.target?.result as string);
                              // Parse GE ExpectationSuite format
                              const expectations = json.expectations || [];
                              const geRules: any[] = [];
                              expectations.forEach((exp: any) => {
                                const col = exp.kwargs?.column || exp.expectation_type;
                                const type = exp.expectation_type || '';
                                if (type === 'expect_column_to_not_be_null') {
                                  geRules.push({ column: col, rule: 'not_null', value: '', target: 'Both' });
                                } else if (type === 'expect_column_values_to_be_unique') {
                                  geRules.push({ column: col, rule: 'unique', value: '', target: 'Both' });
                                } else if (type === 'expect_column_values_to_be_between') {
                                  if (exp.kwargs?.min_value != null) geRules.push({ column: col, rule: 'min_value', value: String(exp.kwargs.min_value), target: 'Both' });
                                  if (exp.kwargs?.max_value != null) geRules.push({ column: col, rule: 'max_value', value: String(exp.kwargs.max_value), target: 'Both' });
                                } else if (type === 'expect_column_values_to_match_regex') {
                                  geRules.push({ column: col, rule: 'regex', value: exp.kwargs?.regex || '', target: 'Both' });
                                }
                              });
                              if (geRules.length === 0) {
                                setError('No compatible expectations found in this GE suite file.');
                                return;
                              }
                              setValidationRules(prev => [...prev, ...geRules]);
                              setGeImportResult({ count: geRules.length, rules: geRules });
                              setError('');
                            } catch (err: any) {
                              setError('Failed to parse GE suite: ' + err.message);
                            }
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {geImportResult && (
                    <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/15 text-[10px] space-y-1.5">
                      <span className="text-emerald-400 font-bold">✅ Imported {geImportResult.count} rules from GE suite</span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {geImportResult.rules.slice(0, 6).map((r, i) => (
                          <span key={i} className="px-1.5 py-0.5 rounded bg-white/5 border border-white/5 text-slate-400 font-mono">{r.column}: {r.rule}</span>
                        ))}
                        {geImportResult.count > 6 && <span className="text-slate-500">+{geImportResult.count - 6} more</span>}
                      </div>
                    </div>
                  )}
                  <p className="text-[10px] text-slate-600">Supports: <code>expect_column_to_not_be_null</code>, <code>values_to_be_unique</code>, <code>values_to_be_between</code>, <code>values_to_match_regex</code></p>
                </div>

                {/* ── #105 Column Profiling Panel ── */}
                {sourceColumns.length > 0 && (
                  <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4">
                    <div className="flex items-center justify-between border-b border-white/5 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-white tracking-wide">📊 Column Profiling</h3>
                        <p className="text-[10px] text-slate-500 mt-0.5">Inspect statistical properties — min, max, avg, null%, distinct count.</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sourceColumns.map(col => (
                        <button
                          key={col}
                          type="button"
                          onClick={async () => {
                            if (profilingColumn === col) { setProfilingColumn(null); setColumnProfile(null); return; }
                            setProfilingColumn(col);
                            setColumnProfile(null);
                            setProfileLoading(true);
                            try {
                              const result = await apiService.getColumnProfile(
                                parseInt(formData.source_conn_id) || 1,
                                formData.source_table,
                                col
                              );
                              setColumnProfile(result);
                            } catch { setColumnProfile(null); }
                            finally { setProfileLoading(false); }
                          }}
                          className={`px-2.5 py-1.5 rounded-xl text-[10px] font-mono font-bold border transition-all ${
                            profilingColumn === col
                              ? 'bg-violet-500/20 text-violet-300 border-violet-500/40'
                              : 'bg-white/5 text-slate-400 border-white/5 hover:border-violet-500/30 hover:text-violet-300'
                          }`}
                        >
                          {col}
                        </button>
                      ))}
                    </div>
                    {profileLoading && (
                      <div className="flex items-center gap-2 text-xs text-violet-300"><Loader2 size={13} className="animate-spin" /> Profiling {profilingColumn}…</div>
                    )}
                    {columnProfile && (
                      <div className="p-4 rounded-xl bg-violet-500/5 border border-violet-500/15 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-violet-300 font-mono">{columnProfile.column}</span>
                          <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-slate-400 font-mono uppercase">{columnProfile.data_type}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          {[
                            { label: 'Total Rows', val: columnProfile.row_count?.toLocaleString(), color: 'text-white' },
                            { label: 'Null %', val: `${columnProfile.null_pct}%`, color: columnProfile.null_pct > 5 ? 'text-amber-400' : 'text-emerald-400' },
                            { label: 'Distinct', val: columnProfile.distinct_count?.toLocaleString(), color: 'text-indigo-400' },
                            ...(columnProfile.min_value != null ? [{ label: 'Min', val: columnProfile.min_value, color: 'text-slate-300' }] : []),
                            ...(columnProfile.max_value != null ? [{ label: 'Max', val: columnProfile.max_value, color: 'text-slate-300' }] : []),
                            ...(columnProfile.avg_value != null ? [{ label: 'Avg', val: columnProfile.avg_value, color: 'text-slate-300' }] : []),
                          ].map((stat, i) => (
                            <div key={i} className="text-center p-2 rounded-lg bg-white/5 border border-white/5">
                              <div className={`text-sm font-bold ${stat.color}`}>{stat.val}</div>
                              <div className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">{stat.label}</div>
                            </div>
                          ))}
                        </div>
                        {columnProfile.top_values && (
                          <div>
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1.5">Top Values</span>
                            <div className="flex flex-wrap gap-1.5">
                              {columnProfile.top_values.map((v: any, i: number) => (
                                <span key={i} className="px-2 py-0.5 rounded-full bg-white/5 border border-white/5 text-[9px] font-mono text-slate-300">
                                  {v.value} <span className="text-slate-500">({v.count})</span>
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

            {/* Controls Bar */}
            <div className="flex items-center justify-between border-t border-white/10 pt-5 mt-8">
              <button 
                type="button"
                onClick={step === 1 ? handleCancel : handleBack}
                className="flex items-center gap-2 px-5 py-2.5 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-all font-semibold"
              >
                <ArrowLeft size={14} />
                {step === 1 ? 'Cancel' : 'Back'}
              </button>
              
              {step < 3 ? (
                <button 
                  type="button"
                  onClick={handleNext}
                  className="flex items-center gap-2 px-5 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold shadow-lg shadow-indigo-500/20 transition-all ml-auto"
                >
                  Continue
                  <ArrowRight size={14} />
                </button>
              ) : (
                <button 
                  type="submit"
                  disabled={loading || loadingColumns || !stepReady}
                  title={loadingColumns ? 'Loading column metadata…' : !stepReady ? 'Please wait…' : ''}
                  className={`flex items-center gap-2 px-5 py-2.5 text-xs rounded-xl font-semibold shadow-lg transition-all ml-auto disabled:opacity-50 disabled:cursor-not-allowed ${
                    loadingColumns || !stepReady
                      ? 'bg-slate-600 text-slate-400 shadow-none'
                      : 'bg-brand-emerald hover:bg-emerald-600 text-brand-light shadow-emerald-500/20'
                  }`}
                >
                  {loadingColumns ? (
                    <><Loader2 size={14} className="animate-spin" />Loading Columns…</>
                  ) : loading ? (
                    'Saving...'
                  ) : !stepReady ? (
                    <><Loader2 size={14} className="animate-spin" />Please wait…</>
                  ) : (
                    'Save Pipeline'
                  )}
                  {!loadingColumns && !loading && stepReady && <Check size={14} />}
                </button>
              )}
            </div>

          </form>
        </div>
      </ErrorBoundary>
    )}

      {/* ── Run History & Change Audit Logs Modal (#37, #44) ──────────────────────────────────────── */}
      {historyPipelineId !== null && (() => {
        const histPipeline = pipelines.find(p => p.id === historyPipelineId);
        const histJobs = jobs.filter(j => j.pipeline_id === historyPipelineId).sort(
          (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
            <div className="glass-panel rounded-3xl border border-white/10 w-full max-w-2xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between p-5 border-b border-white/5">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <History size={15} className="text-indigo-400" />
                    {histPipeline?.name ?? 'Pipeline'} — History Details
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">Track executions and configuration audit logs</p>
                </div>
                <button type="button" onClick={() => setHistoryPipelineId(null)} aria-label="Close history"
                  className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-all">
                  <X size={16} />
                </button>
              </div>

              {/* Tabs for switching between execution history and configuration audit logs */}
              <div className="flex items-center gap-4 px-5 border-b border-white/5 bg-brand-deep/50">
                <button
                  type="button"
                  onClick={() => setHistoryTab('runs')}
                  className={`py-3 text-xs font-bold border-b-2 transition-all ${
                    historyTab === 'runs'
                      ? 'border-indigo-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  Execution Runs ({histJobs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab('audit')}
                  className={`py-3 text-xs font-bold border-b-2 transition-all ${
                    historyTab === 'audit'
                      ? 'border-indigo-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  Configuration Audit Logs ({auditLogs.length})
                </button>
              </div>

              <div className="overflow-y-auto flex-1 p-5">
                {historyTab === 'runs' ? (
                  <>
                    <table className="w-full text-xs text-slate-300">
                      <thead>
                        <tr className="border-b border-white/5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="px-3 py-2 text-left">Run ID</th>
                          <th className="px-3 py-2 text-left">Status</th>
                          <th className="px-3 py-2 text-left">Started</th>
                          <th className="px-3 py-2 text-left">Duration</th>
                          <th className="px-3 py-2 text-left">AI Analysis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {histJobs.map(job => {
                          const dur = job.completed_at && job.started_at
                            ? Math.round((new Date(job.completed_at).getTime() - new Date(job.started_at).getTime()) / 1000)
                            : null;
                          return (
                            <tr key={job.id} className="hover:bg-white/3 transition-colors">
                              <td className="px-3 py-3 font-mono text-slate-500">#{job.id}</td>
                              <td className="px-3 py-3">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
                                  job.status === 'passed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : job.status === 'failed' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                  : 'bg-slate-500/10 text-slate-400 border-white/5'
                                }`}>
                                  {job.status}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-slate-400 font-mono text-[10px]">
                                {new Date(job.started_at).toLocaleString()}
                              </td>
                              <td className="px-3 py-3 text-slate-500 font-mono text-[10px]">
                                {dur !== null ? `${dur}s` : '—'}
                              </td>
                              <td className="px-3 py-3">
                                {job.ai_root_cause_analysis ? (
                                  <button type="button" onClick={() => { handleViewJobDetails(job, histPipeline?.name ?? ''); }}
                                    className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold underline transition-all">
                                    View AI Analysis
                                  </button>
                                ) : (
                                  <span className="text-[10px] text-slate-600 italic">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {histJobs.length === 0 && (
                      <div className="py-12 text-center text-slate-500 text-xs italic">No runs recorded yet.</div>
                    )}
                  </>
                ) : (
                  <div className="space-y-4">
                    {loadingAuditLogs ? (
                      <div className="flex items-center justify-center p-8 text-slate-400 text-xs gap-2">
                        <Loader2 size={14} className="animate-spin text-indigo-400" />
                        <span>Loading configuration audit trail...</span>
                      </div>
                    ) : auditLogs.length === 0 ? (
                      <div className="py-12 text-center text-slate-500 text-xs italic">No configuration change logs found.</div>
                    ) : (
                      <div className="space-y-3">
                        {auditLogs.map((log: any) => (
                          <div key={log.id} className="p-4 rounded-xl bg-white/5 border border-white/5 space-y-2.5 hover:bg-white/[0.08] transition-colors">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide border ${
                                  log.action === 'create' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                  : log.action === 'delete' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                  : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                                }`}>
                                  {log.action}
                                </span>
                                <span className="text-[10px] text-slate-400 font-medium">by {log.changed_by}</span>
                              </div>
                              <span className="text-[9px] text-slate-500 font-mono">{new Date(log.created_at).toLocaleString()}</span>
                            </div>
                            
                            {/* Render changes list depending on action */}
                            <div className="text-xs text-slate-300">
                              {log.action === 'create' && (
                                <p>Created pipeline: <span className="font-semibold text-white">{log.changes?.name || histPipeline?.name}</span></p>
                              )}
                              {log.action === 'delete' && (
                                <p>Deleted pipeline: <span className="font-semibold text-white">{log.changes?.name || histPipeline?.name}</span></p>
                              )}
                              {log.action === 'update' && log.changes && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
                                  {Object.entries(log.changes).map(([key, diff]: any) => (
                                    <div key={key} className="bg-brand-dark/40 p-2.5 rounded-lg border border-white/5 space-y-1">
                                      <span className="block text-[9px] uppercase tracking-wider text-slate-500 font-bold">{key.replace('_', ' ')}</span>
                                      <div className="flex items-center gap-2 font-mono text-[10px] truncate">
                                        <span className="text-brand-rose line-through truncate max-w-[120px]">{diff?.old !== null && diff?.old !== undefined ? JSON.stringify(diff.old) : 'None'}</span>
                                        <span className="text-slate-500">→</span>
                                        <span className="text-brand-emerald truncate max-w-[120px]">{diff?.new !== null && diff?.new !== undefined ? JSON.stringify(diff.new) : 'None'}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* AIDiagnosticsDrawer Integration inside this component for modularity and seamless analytics */}
      <AIDiagnosticsDrawer
        job={selectedJob}
        pipelineName={selectedPipelineName}
        onClose={() => setSelectedJob(null)}
      />

    </div>
  );
};
