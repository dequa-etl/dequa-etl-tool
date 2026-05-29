import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ArrowLeft, Check, Plus, Network, Edit3, Trash2, Eye, Play, Loader2, Search, AlertTriangle, Clock, Copy, Download, RefreshCw, Tag, History, X, LayoutGrid, List, ArrowUpDown, ChevronDown, Database, ChevronLeft, ChevronRight, Upload, Square } from 'lucide-react';
import { apiService } from '../services/api';
import { AIDiagnosticsDrawer } from './AIDiagnosticsDrawer';
import { ConfirmModal } from './ConfirmModal';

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

export const PipelineWizard: React.FC<WizardProps> = ({ currentUser }) => {
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [stepReady, setStepReady] = useState(true);
  const stepReadyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editingPipelineId, setEditingPipelineId] = useState<number | null>(null);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [runningPipelineId, setRunningPipelineId] = useState<number | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [selectedPipelineName, setSelectedPipelineName] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pipelinesPerPage, setPipelinesPerPage] = useState(10);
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
  const [geImportResult, setGeImportResult] = useState<{ count: number; rules: any[] } | null>(null);
  const [profilingColumn, setProfilingColumn] = useState<string | null>(null);
  const [columnProfile, setColumnProfile] = useState<any | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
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

  const [step, setStep] = useState(1);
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

  const [sourceSchemas, setSourceSchemas] = useState<string[]>([]);
  const [targetSchemas, setTargetSchemas] = useState<string[]>([]);
  const [selectedSourceSchema, setSelectedSourceSchema] = useState<string>('');
  const [selectedTargetSchema, setSelectedTargetSchema] = useState<string>('');
  const [sourceTables, setSourceTables] = useState<string[]>([]);
  const [targetTables, setTargetTables] = useState<string[]>([]);
  const [sourceColumns, setSourceColumns] = useState<string[]>([]);
  const [targetColumns, setTargetColumns] = useState<string[]>([]);
  const [loadingSchemas, setLoadingSchemas] = useState(false);
  const [loadingColumns, setLoadingColumns] = useState(false);
  const [manualTableInput, setManualTableInput] = useState(false);

  const schemaLoadCancelRef = useRef<number>(0);
  const columnLoadCancelRef = useRef<number>(0);

  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [showAdvancedText, setShowAdvancedText] = useState(false);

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
    if (!formData.source_conn_id || !formData.target_conn_id) return;
    const token = ++schemaLoadCancelRef.current;
    setLoadingSchemas(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
      const srcIsFile = isConnectionFile(formData.source_conn_id);
      const tgtIsFile = isConnectionFile(formData.target_conn_id);

      let srcSchemas: string[] = [];
      if (srcIsSqlite) {
        srcSchemas = ['main'];
      } else if (!srcIsFile) {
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
      if (tgtIsSqlite) {
        tgtSchemas = ['main'];
      } else if (!tgtIsFile) {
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

      setSourceSchemas(srcSchemas);
      setTargetSchemas(tgtSchemas);

      const defaultSrcSchema = srcSchemas.includes('public') ? 'public' : (srcSchemas[0] || '');
      const defaultTgtSchema = tgtSchemas.includes('public') ? 'public' : (tgtSchemas[0] || '');

      const activeSrcSchema = selectedSourceSchema || defaultSrcSchema;
      const activeTgtSchema = selectedTargetSchema || defaultTgtSchema;

      if (!srcIsFile) setSelectedSourceSchema(activeSrcSchema);
      if (!tgtIsFile) setSelectedTargetSchema(activeTgtSchema);

      const srcTabs = await apiService.getConnectionTables(parseInt(formData.source_conn_id), (srcIsSqlite || srcIsFile) ? undefined : activeSrcSchema);
      const tgtTabs = await apiService.getConnectionTables(parseInt(formData.target_conn_id), (tgtIsSqlite || tgtIsFile) ? undefined : activeTgtSchema);

      if (token !== schemaLoadCancelRef.current) return;

      setSourceTables(srcTabs);
      setTargetTables(tgtTabs);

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

  const loadColumns = async () => {
    if (!formData.source_conn_id || !formData.target_conn_id || !formData.source_table || !formData.target_table) return;
    const token = ++columnLoadCancelRef.current;
    setLoadingColumns(true);
    try {
      const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
      const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
      const srcIsFile = isConnectionFile(formData.source_conn_id);
      const tgtIsFile = isConnectionFile(formData.target_conn_id);

      const fullSrcTable = (manualTableInput || srcIsSqlite || srcIsFile)
        ? formData.source_table
        : `${selectedSourceSchema || 'public'}.${formData.source_table}`;

      const fullTgtTable = (manualTableInput || tgtIsSqlite || tgtIsFile)
        ? formData.target_table
        : `${selectedTargetSchema || 'public'}.${formData.target_table}`;

      const [srcCols, tgtCols] = await Promise.all([
        apiService.getTableColumns(parseInt(formData.source_conn_id), fullSrcTable),
        apiService.getTableColumns(parseInt(formData.target_conn_id), fullTgtTable)
      ]);

      if (token !== columnLoadCancelRef.current) return;

      setSourceColumns(Array.isArray(srcCols) ? srcCols : []);
      setTargetColumns(Array.isArray(tgtCols) ? tgtCols : []);
    } catch (err: any) {
      console.error('[Step3] Failed to load columns:', err);
      if (token === columnLoadCancelRef.current) {
        setSourceColumns([]);
        setTargetColumns([]);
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
    if ((mode === 'create' || mode === 'edit') && step === 3) {
      loadColumns();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, mode]);

  useEffect(() => {
    const keys = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const comparesStr = formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const newMappings: ColumnMapping[] = [];
    keys.forEach(k => { newMappings.push({ source: k, target: k, isKey: true }); });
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
    const updatedMappings: ColumnMapping[] = [...currentMappings, { source: unusedSource, target: matchingTarget, isKey: false }];
    syncInputsFromMappings(updatedMappings);
  };

  const toggleKeyColumn = (col: string) => {
    const current = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const updated = current.includes(col) ? current.filter(c => c !== col) : [...current, col];
    setFormData(prev => ({ ...prev, key_column_input: updated.join(', ') }));
  };

  const toggleCompareColumn = (col: string) => {
    const current = formData.compare_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const updated = current.includes(col) ? current.filter(c => c !== col) : [...current, col];
    setFormData(prev => ({ ...prev, compare_column_input: updated.join(', ') }));
  };

  const handleAutoMap = () => {
    const colsSrc = Array.isArray(sourceColumns) ? sourceColumns : [];
    const colsTgt = Array.isArray(targetColumns) ? targetColumns : [];
    if (colsSrc.length === 0 || colsTgt.length === 0) return;
    const joinKeyTerms = ['id', 'key', 'code', 'email', 'uuid', '_id'];
    let selectedKeys: string[] = [];
    for (const key of joinKeyTerms) {
      const srcKey = colsSrc.find(c => c.toLowerCase() === key);
      const tgtKey = colsTgt.find(c => c.toLowerCase() === key);
      if (srcKey && tgtKey) { selectedKeys.push(srcKey); break; }
    }
    if (selectedKeys.length === 0) {
      const firstSrc = colsSrc[0];
      if (firstSrc) {
        const firstTgt = colsTgt.find(c => c.toLowerCase() === firstSrc.toLowerCase());
        if (firstTgt) selectedKeys.push(firstSrc);
      }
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
    setFormData(prev => ({
      ...prev,
      key_column_input: selectedKeys.length > 0 ? selectedKeys.join(', ') : 'id',
      compare_column_input: compares.length > 0 ? compares.join(', ') : 'amount, total_amount, date'
    }));
  };

  const handleAutogenerateNameDesc = () => {
    const srcTable = formData.source_table || 'Source Table';
    const tgtTable = formData.target_table || 'Target Table';
    const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
    const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));

    // Clean up names (remove schemas or extensions)
    const cleanSrc = srcTable.split('.').pop()?.replace(/\.(csv|json|xlsx|xls)$/i, '') || srcTable;
    const cleanTgt = tgtTable.split('.').pop()?.replace(/\.(csv|json|xlsx|xls)$/i, '') || tgtTable;

    // Format table names to Title Case or nicely spaced
    const formatName = (str: string) => {
      return str
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase())
        .trim();
    };

    const nameSrc = formatName(cleanSrc);
    const nameTgt = formatName(cleanTgt);

    const generatedName = `${nameSrc} to ${nameTgt} Reconciliation`;
    const generatedDesc = `Automated data reconciliation pipeline verifying and checking column assertions between ${srcConn?.name || 'Source'} (${srcTable}) and ${tgtConn?.name || 'Target'} (${tgtTable}).`;

    setFormData(prev => ({
      ...prev,
      name: generatedName,
      description: generatedDesc
    }));
  };

  const handleAutogenerateField = (field: 'name' | 'description') => {
    const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
    const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));

    if (!srcConn || !tgtConn) {
      setError("Please select both Source and Target connections first to generate name or description.");
      return;
    }

    setError("");

    const srcTable = formData.source_table || '';
    const tgtTable = formData.target_table || '';

    // Clean up names (remove schemas or extensions)
    const cleanSrc = srcTable ? (srcTable.split('.').pop()?.replace(/\.(csv|json|xlsx|xls)$/i, '') || srcTable) : '';
    const cleanTgt = tgtTable ? (tgtTable.split('.').pop()?.replace(/\.(csv|json|xlsx|xls)$/i, '') || tgtTable) : '';

    const formatName = (str: string) => {
      return str
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase())
        .trim();
    };

    const nameSrc = cleanSrc ? formatName(cleanSrc) : formatName(srcConn.name);
    const nameTgt = cleanTgt ? formatName(cleanTgt) : formatName(tgtConn.name);

    if (field === 'name') {
      const generatedName = `${nameSrc} to ${nameTgt} Reconciliation`;
      setFormData(prev => ({ ...prev, name: generatedName }));
    } else {
      const generatedDesc = `Automated data reconciliation pipeline verifying and checking column assertions between ${srcConn.name}${srcTable ? ` (${srcTable})` : ''} and ${tgtConn.name}${tgtTable ? ` (${tgtTable})` : ''}.`;
      setFormData(prev => ({ ...prev, description: generatedDesc }));
    }
  };

  const loadData = async () => {
    try {
      const tenantId = currentUser?.tenant_id ?? 1;
      const [pipesData, jobsData] = await Promise.all([
        apiService.getPipelines(tenantId),
        apiService.getJobs(undefined, tenantId)
      ]);
      setPipelines(pipesData);
      setJobs(jobsData);
    } catch (e) {
      console.error("Failed to load pipelines data: ", e);
    }
  };

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  useEffect(() => {
    if (mode !== 'list') return;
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
  }, []);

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

  const handleNext = () => {
    if (step === 1 && (!formData.name || !formData.source_conn_id || !formData.target_conn_id)) {
      setError('Please fill in pipeline name and select connection endpoints.');
      return;
    }
    if (step === 1 && (formData.source_conn_id === 'direct_upload' || formData.target_conn_id === 'direct_upload')) {
      setError('Please upload a file before continuing — drop a file in the upload zone below.');
      return;
    }
    if (step === 2 && (!formData.source_table || !formData.target_table)) {
      setError('Please enter source and target table names.');
      return;
    }
    setError('');
    setStepReady(false);
    if (stepReadyTimerRef.current) clearTimeout(stepReadyTimerRef.current);
    stepReadyTimerRef.current = setTimeout(() => setStepReady(true), 600);
    setStep(step + 1);
  };

  const handleBack = () => { setError(''); setStep(step - 1); };
  const handleCancel = () => { setMode('list'); setStep(1); setError(''); };

  const handleAddNewClick = () => {
    if (isViewer) return;
    setFormData({
      name: '', description: '', source_conn_id: '', target_conn_id: '',
      source_table: '', target_table: '', key_column_input: 'id',
      compare_column_input: 'amount, total_amount, date', is_scheduled: false,
      schedule_interval: '@daily', parent_pipeline_id: '', alert_threshold_percent: 0.0
    });
    setValidationRules([]);
    setSelectedSourceSchema('public');
    setSelectedTargetSchema('public');
    setSourceSchemas([]); setTargetSchemas([]);
    setSourceTables([]); setTargetTables([]);
    setSrcUploadFile(null);
    setTgtUploadFile(null);
    setUploadingSrc(false);
    setUploadingTgt(false);
    setIsSourceDirectUpload(false);
    setIsTargetDirectUpload(false);
    setFormTagInput('');
    setMode('create'); setStep(1); setError('');
  };

  const handleEditClick = (pipe: Pipeline) => {
    if (isViewer) return;
    const key_columns_str = Array.isArray(pipe.key_columns)
      ? pipe.key_columns.join(', ')
      : (typeof pipe.key_columns === 'string' ? pipe.key_columns : '');
    const compare_columns_str = Array.isArray(pipe.compare_columns)
      ? pipe.compare_columns.map((col: any) => {
        if (typeof col === 'object' && col !== null && 'source' in col && 'target' in col) {
          return `${col.source} -> ${col.target}`;
        }
        return col;
      }).join(', ')
      : (typeof pipe.compare_columns === 'string' ? pipe.compare_columns : '');

    // File connections use filenames like "data.csv" — never split on '.' for them
    const srcConnEdit = connections.find(c => c.id === pipe.source_conn_id);
    const tgtConnEdit = connections.find(c => c.id === pipe.target_conn_id);
    const srcIsFileEdit = srcConnEdit?.db_type?.toLowerCase() === 'file';
    const tgtIsFileEdit = tgtConnEdit?.db_type?.toLowerCase() === 'file';

    let srcSchema = 'public', srcTable = pipe.source_table || '';
    if (!srcIsFileEdit && srcTable.includes('.')) { const p = srcTable.split('.', 2); srcSchema = p[0]; srcTable = p[1]; }
    let tgtSchema = 'public', tgtTable = pipe.target_table || '';
    if (!tgtIsFileEdit && tgtTable.includes('.')) { const p = tgtTable.split('.', 2); tgtSchema = p[0]; tgtTable = p[1]; }

    setSelectedSourceSchema(srcSchema);
    setSelectedTargetSchema(tgtSchema);
    setSrcUploadFile(null);
    setTgtUploadFile(null);
    setUploadingSrc(false);
    setUploadingTgt(false);
    setIsSourceDirectUpload(false);
    setIsTargetDirectUpload(false);
    setFormData({
      name: pipe.name, description: pipe.description || '',
      source_conn_id: pipe.source_conn_id ? pipe.source_conn_id.toString() : '',
      target_conn_id: pipe.target_conn_id ? pipe.target_conn_id.toString() : '',
      source_table: srcTable, target_table: tgtTable,
      key_column_input: key_columns_str, compare_column_input: compare_columns_str,
      is_scheduled: pipe.is_scheduled || false,
      schedule_interval: pipe.schedule_interval || '@daily',
      parent_pipeline_id: (pipe as any).parent_pipeline_id ? (pipe as any).parent_pipeline_id.toString() : '',
      alert_threshold_percent: (pipe as any).alert_threshold_percent || 0.0
    });
    setValidationRules((pipe as any).validation_rules || []);
    setFormTagInput((pipelineTags[pipe.id] || []).join(', '));
    setEditingPipelineId(pipe.id);
    setMode('edit'); setStep(1); setError('');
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
          loadData();
        } catch (e: any) {
          setError(e.message || 'Failed to delete pipeline.');
        } finally {
          setLoading(false);
        }
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    if (loadingColumns || !stepReady) return;
    if (formData.is_scheduled) {
      const cronError = validateCronExpression(formData.schedule_interval);
      if (cronError) { setError(cronError); return; }
    }
    setLoading(true); setError('');
    const key_columns = formData.key_column_input.split(',').map(s => s.trim()).filter(Boolean);
    const compare_columns = formData.compare_column_input.split(',').map(s => {
      const parts = s.trim().split('->').map(p => p.trim());
      if (parts.length === 2) return { source: parts[0], target: parts[1] };
      return parts[0];
    }).filter(Boolean);
    const srcIsSqlite = isConnectionSqlite(formData.source_conn_id);
    const tgtIsSqlite = isConnectionSqlite(formData.target_conn_id);
    const srcIsFile = isConnectionFile(formData.source_conn_id);
    const tgtIsFile = isConnectionFile(formData.target_conn_id);
    const sourceTableSaved = manualTableInput || srcIsSqlite || srcIsFile || !selectedSourceSchema
      ? formData.source_table : `${selectedSourceSchema}.${formData.source_table}`;
    const targetTableSaved = manualTableInput || tgtIsSqlite || tgtIsFile || !selectedTargetSchema
      ? formData.target_table : `${selectedTargetSchema}.${formData.target_table}`;
    const payload = {
      name: formData.name, description: formData.description,
      source_conn_id: parseInt(formData.source_conn_id),
      target_conn_id: parseInt(formData.target_conn_id),
      source_table: sourceTableSaved, target_table: targetTableSaved,
      key_columns, compare_columns,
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
        if (created?.id && newTags.length > 0) saveTags({ ...pipelineTags, [created.id]: newTags });
      } else if (mode === 'edit' && editingPipelineId !== null) {
        await apiService.updatePipeline(editingPipelineId, payload);
        const updated = { ...pipelineTags };
        if (newTags.length > 0) updated[editingPipelineId] = newTags;
        else delete updated[editingPipelineId];
        saveTags(updated);
      }
      setMode('list'); setStep(1); loadData();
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
      setTimeout(() => { loadData(); setRunningPipelineId(null); }, 3000);
    } catch (e) {
      console.error(e);
      setRunningPipelineId(null);
    }
  };

  const handleCancelPipeline = async (jobId: number | undefined, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!jobId || isViewer) return;
    try {
      await apiService.cancelJob(jobId);
      setRunningPipelineId(null);
      setTimeout(() => loadData(), 800);
    } catch (err) {
      console.error('Failed to cancel job:', err);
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
      name: `Copy of ${pipe.name}`, description: pipe.description || '',
      source_conn_id: pipe.source_conn_id?.toString() || '',
      target_conn_id: pipe.target_conn_id?.toString() || '',
      source_table: pipe.source_table || '', target_table: pipe.target_table || '',
      key_column_input: key_columns_str, compare_column_input: compare_columns_str,
      is_scheduled: pipe.is_scheduled || false, schedule_interval: pipe.schedule_interval || '@daily'
    });
    setEditingPipelineId(null);
    setMode('create'); setStep(1); setError('');
  };

  const handleBulkRun = () => {
    if (isViewer || pipelines.length === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Run All Pipelines',
      message: 'Are you sure you want to trigger assertion validation runs for all registered pipelines?',
      confirmText: 'Yes, Run All',
      cancelText: 'Cancel',
      variant: 'warning',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setBulkRunning(true);
        try {
          for (const pipeline of pipelines) { await apiService.runPipeline(pipeline.id); }
          await loadData();
        } finally {
          setBulkRunning(false);
        }
      }
    });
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

  const filteredPipelines = pipelines.filter(p =>
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  // ── Input class helpers ──
  const inputCls = "w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-colors";
  const selectCls = "w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 focus:outline-none transition-colors";
  const labelCls = "block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wide";
  const cardCls = "bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-[0_1px_3px_rgba(0,0,0,0.06)]";
  const btnPrimary = "bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2";
  const btnSecondary = "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2";
  const btnDanger = "bg-red-500 hover:bg-red-600 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors flex items-center gap-2";

  return (
    <div className="space-y-6">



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

                {!isViewer && (
                  <>
                    <button
                      type="button"
                      onClick={handleBulkRun}
                      disabled={bulkRunning || pipelines.length === 0}
                      className="flex items-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-40 shadow-sm"
                    >
                      {bulkRunning ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} fill="currentColor" />}
                      {bulkRunning ? 'Running...' : 'Run All'}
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
          </div>

          {(() => {
            const totalPages = Math.ceil(filteredPipelines.length / pipelinesPerPage);
            const paginatedPipelines = filteredPipelines.slice(
              (currentPage - 1) * pipelinesPerPage,
              currentPage * pipelinesPerPage
            );
            return (
              <>
                {pipeViewMode === 'card' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {paginatedPipelines.map((pipe) => {
                      const pipeJobs = jobs.filter(j => j.pipeline_id === pipe.id);
                      const lastJob = pipeJobs[0];
                      const isPipeRunning = runningPipelineId === pipe.id || (lastJob && (lastJob.status === 'pending' || lastJob.status === 'running'));
                      return (
                        <div key={pipe.id} className={`${cardCls} p-5 flex flex-col justify-between min-h-[240px]`}>
                          <div>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <h4 className="text-sm font-semibold text-slate-800 truncate" title={pipe.name}>{pipe.name}</h4>
                              <div className="flex items-center gap-1 shrink-0">
                                {(() => {
                                  const hasAnomalies = lastJob && Array.isArray(lastJob.results) && lastJob.results.some((r: any) => r.is_anomaly);
                                  const badgeCls = isPipeRunning
                                    ? 'bg-blue-50 text-blue-705 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/50 animate-pulse'
                                    : lastJob?.status === 'passed'
                                      ? 'bg-emerald-50 text-emerald-705 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/50'
                                      : lastJob?.status === 'cancelled'
                                        ? 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                                        : lastJob?.status === 'failed'
                                          ? hasAnomalies
                                            ? 'bg-amber-50 text-amber-705 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50'
                                            : 'bg-red-50 text-red-705 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50'
                                          : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';

                                  const displayStatus = isPipeRunning
                                    ? 'Running'
                                    : lastJob
                                      ? lastJob.status === 'passed'
                                        ? 'Passed'
                                        : lastJob.status === 'cancelled'
                                          ? 'Cancelled'
                                          : hasAnomalies
                                            ? 'Mismatch'
                                            : 'Failed'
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
                            {pipe.is_scheduled && (
                              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-2">
                                <Clock size={12} className="text-blue-500 shrink-0" />
                                <span className="font-mono">{pipe.schedule_interval || '@daily'}</span>
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-xs">
                              <div>
                                <span className="block text-xs text-slate-400 uppercase tracking-wide font-semibold mb-0.5">Source</span>
                                <span className="text-slate-700 font-mono truncate block" title={pipe.source_table}>{pipe.source_table}</span>
                              </div>
                              <div>
                                <span className="block text-xs text-slate-400 uppercase tracking-wide font-semibold mb-0.5">Destination</span>
                                <span className="text-slate-700 font-mono truncate block" title={pipe.target_table}>{pipe.target_table}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
                            <div className="flex items-center gap-2">
                              {lastJob ? (
                                <button type="button" onClick={() => handleViewJobDetails(lastJob, pipe.name)}
                                  className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-semibold transition-colors">
                                  <Eye size={12} /> Diagnostics
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400 italic">No runs yet.</span>
                              )}
                              {pipeJobs.length > 0 && (
                                <button type="button" onClick={() => handleViewHistory(pipe.id)}
                                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 font-semibold transition-colors">
                                  <History size={12} /> ({pipeJobs.length})
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {!isViewer && (<>
                                <button type="button" onClick={() => handleExportPipeline(pipe)} title="Export"
                                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
                                  <Download size={13} />
                                </button>
                                <button type="button" onClick={() => handleClonePipeline(pipe)} title="Clone"
                                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
                                  <Copy size={13} />
                                </button>
                                <button type="button" onClick={() => handleEditClick(pipe)} title="Edit"
                                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
                                  <Edit3 size={13} />
                                </button>
                                <button type="button" onClick={() => handleDeleteClick(pipe.id, pipe.name)} title="Delete"
                                  className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors">
                                  <Trash2 size={13} />
                                </button>
                              </>)}
                              {isViewer ? (
                                <span className="text-xs text-slate-400 bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg">Read Only</span>
                              ) : isPipeRunning ? (
                                <button
                                  onClick={(e) => handleCancelPipeline(lastJob?.id, e)}
                                  title="Click to stop this job"
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-red-500 hover:bg-red-600 text-white"
                                >
                                  <Loader2 size={11} className="animate-spin" />
                                  Running
                                  <Square size={9} className="ml-0.5 fill-current opacity-80" />
                                </button>
                              ) : (
                                <button onClick={(e) => handleRunPipeline(pipe.id, e)}
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors bg-blue-600 hover:bg-blue-700 text-white">
                                  <Play size={11} fill="currentColor" />
                                  Run
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {filteredPipelines.length === 0 && (
                      <div className="col-span-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center flex flex-col items-center gap-3">
                        <Network size={32} className="text-slate-300" />
                        <p className="text-sm text-slate-500">No matching pipelines found.</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 overflow-hidden">
                    <div className="overflow-x-auto border border-slate-100 rounded-xl">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-100 text-slate-400 text-[10px] font-bold uppercase tracking-wider select-none bg-white dark:bg-slate-900">
                            <th className="px-4 py-3">
                              <div className="flex items-center gap-1.5 cursor-pointer">
                                <span>Pipeline</span>
                                <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                              </div>
                            </th>
                            <th className="px-4 py-3">
                              <div className="flex items-center gap-1.5 cursor-pointer">
                                <span>Source Table</span>
                                <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                              </div>
                            </th>
                            <th className="px-4 py-3">
                              <div className="flex items-center gap-1.5 cursor-pointer">
                                <span>Destination Table</span>
                                <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                              </div>
                            </th>
                            <th className="px-4 py-3">
                              <div className="flex items-center gap-1.5 cursor-pointer">
                                <span>Status</span>
                                <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                              </div>
                            </th>
                            <th className="px-4 py-3">
                              <div className="flex items-center gap-1.5 cursor-pointer">
                                <span>Schedule</span>
                                <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                              </div>
                            </th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedPipelines.map((pipe) => {
                            const pipeJobs = jobs.filter(j => j.pipeline_id === pipe.id);
                            const lastJob = pipeJobs[0];
                            const isPipeRunning = runningPipelineId === pipe.id || (lastJob && (lastJob.status === 'pending' || lastJob.status === 'running'));

                            return (
                              <tr key={pipe.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                                {/* Pipeline Name / Desc */}
                                <td className="px-4 py-3.5">
                                  <div className="font-semibold text-slate-800 text-sm leading-snug">{pipe.name}</div>
                                  <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-xs font-medium">{pipe.description || '—'}</div>
                                </td>

                                {/* Source Table */}
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                                    <span className="font-mono text-xs text-slate-700 font-semibold">{pipe.source_table}</span>
                                  </div>
                                </td>

                                {/* Target Table */}
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 rounded-full bg-green-500 shrink-0" />
                                    <span className="font-mono text-xs text-slate-700 font-semibold">{pipe.target_table}</span>
                                  </div>
                                </td>

                                {/* Status Badge */}
                                <td className="px-4 py-3.5">
                                   {(() => {
                                     const hasAnomalies = lastJob && Array.isArray(lastJob.results) && lastJob.results.some((r: any) => r.is_anomaly);
                                     if (isPipeRunning) {
                                       return (
                                         <span className="bg-blue-50 text-blue-700 border border-blue-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit animate-pulse">
                                           <Loader2 size={10} className="animate-spin text-blue-500 shrink-0" /> Running
                                         </span>
                                       );
                                     }
                                     if (lastJob?.status === 'passed') {
                                       return (
                                         <span className="bg-green-50 text-green-705 border border-green-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                                           <Check size={9} className="text-green-500 shrink-0" /> Passed
                                         </span>
                                       );
                                     }
                                     if (lastJob?.status === 'cancelled') {
                                       return (
                                         <span className="bg-slate-100 text-slate-500 border border-slate-200 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                                           <X size={9} className="text-slate-400 shrink-0" /> Cancelled
                                         </span>
                                       );
                                     }
                                     if (lastJob?.status === 'failed') {
                                       if (hasAnomalies) {
                                         return (
                                           <span className="bg-amber-50 text-amber-705 border border-amber-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                                             <AlertTriangle size={10} className="text-amber-500 shrink-0" /> Mismatch
                                           </span>
                                         );
                                       }
                                       return (
                                         <span className="bg-red-50 text-red-705 border border-red-100 rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit">
                                           <AlertTriangle size={10} className="text-red-500 shrink-0" /> Failed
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

                                {/* Schedule Type */}
                                <td className="px-4 py-3.5">
                                  {pipe.is_scheduled ? (
                                    <div className="space-y-1">
                                      <span className="bg-blue-50 border border-blue-100 text-blue-700 px-2 py-0.5 rounded-md text-[10px] font-bold">
                                        Cron Expression
                                      </span>
                                      <div className="text-[9px] text-slate-400 font-mono flex items-center gap-1">
                                        <Clock size={8} />
                                        <span>{pipe.schedule_interval || '@daily'}</span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="bg-slate-100 border border-slate-200 text-slate-600 px-2 py-0.5 rounded-md text-[10px] font-bold">
                                      Manual
                                    </span>
                                  )}
                                </td>

                                {/* Actions circular buttons */}
                                <td className="px-4 py-3.5 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    {/* Run Now / Stop button */}
                                    {!isViewer && (
                                      isPipeRunning ? (
                                        <button
                                          onClick={(e) => handleCancelPipeline(lastJob?.id, e)}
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
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-[10px] font-bold uppercase transition-colors shadow-sm focus:outline-none shrink-0 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                                        >
                                          <Play size={8} className="fill-slate-800 text-slate-800 shrink-0" />
                                          <span>Run Now</span>
                                        </button>
                                      )
                                    )}

                                    {/* Circular Diagnostics detail */}
                                    {lastJob && (
                                      <button type="button" onClick={() => handleViewJobDetails(lastJob, pipe.name)} title="Diagnostics"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors">
                                        <Eye size={12} />
                                      </button>
                                    )}

                                    {!isViewer && (<>
                                      {/* Circular Edit Button */}
                                      <button type="button" onClick={() => handleEditClick(pipe)} title="Edit"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors">
                                        <Edit3 size={12} />
                                      </button>

                                      {/* Circular Clone Button */}
                                      <button type="button" onClick={() => handleClonePipeline(pipe)} title="Clone"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors">
                                        <Copy size={12} />
                                      </button>

                                      {/* Circular Delete Button */}
                                      <button type="button" onClick={() => handleDeleteClick(pipe.id, pipe.name)} title="Delete"
                                        className="h-7 w-7 rounded-full bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/30 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 hover:text-red-500 flex items-center justify-center shrink-0 shadow-sm transition-colors">
                                        <Trash2 size={12} />
                                      </button>
                                    </>)}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                          {filteredPipelines.length === 0 && (
                            <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400 text-sm italic font-medium">No matching pipelines found.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {totalPages > 1 && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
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
                        className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 hover:text-slate-700 transition-colors flex items-center justify-center h-8 w-8">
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
                        className="p-1.5 rounded-full border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 hover:text-slate-700 transition-colors flex items-center justify-center h-8 w-8">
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
          <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
            <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
              <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <span className="block font-bold text-slate-850 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Wizard Alert</span>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{error}</p>
            </div>
            <button 
              onClick={() => setError('')} 
              className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-650 hover:bg-slate-100 dark:hover:bg-slate-805 transition-all active:scale-90"
              title="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ── CREATE / EDIT WIZARD ── */}
      {(mode === 'create' || mode === 'edit') && (
        <ErrorBoundary>
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Wizard header card */}
            <div className={cardCls + " p-6"}>
              <div className="flex items-center gap-3 mb-6">
                <div className="h-9 w-9 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                  <Network size={18} className="text-blue-600" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-800">
                    {mode === 'create' ? 'Create Validation Pipeline' : 'Edit Validation Pipeline'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">Set up automated schema and row-level reconciliation jobs</p>
                </div>
              </div>

              {/* Step indicator */}
              <div className="flex items-center gap-2">
                {[
                  { n: 1, label: 'Configuration' },
                  { n: 2, label: 'Tables' },
                  { n: 3, label: 'Columns & Rules' },
                ].map(({ n, label }) => (
                  <React.Fragment key={n}>
                    <div className="flex items-center gap-2">
                      <div className={`flex items-center justify-center h-8 w-8 rounded-full text-sm font-semibold transition-all ${step > n
                          ? 'bg-green-500 text-white'
                          : step === n
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-2 border-slate-200 dark:border-slate-700'
                        }`}>
                        {step > n ? <Check size={14} /> : n}
                      </div>
                      <span className={`text-xs font-semibold hidden sm:block ${step === n ? 'text-blue-600' : step > n ? 'text-green-600' : 'text-slate-400'}`}>{label}</span>
                    </div>
                    {n < 3 && (
                      <div className={`flex-1 h-0.5 rounded transition-all ${step > n ? 'bg-green-400' : 'bg-slate-200'}`} />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              {/* ── STEP 1 ── */}
              {step === 1 && (
                <div className={cardCls + " p-6 space-y-5"}>
                  <h3 className="text-sm font-semibold text-slate-700 mb-3">Pipeline Configuration</h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className={labelCls + " !mb-0"}>Pipeline Name *</label>
                        {formData.source_conn_id && formData.target_conn_id && formData.source_table && formData.target_table && (
                          <button
                            type="button"
                            onClick={handleAutogenerateNameDesc}
                            className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-1"
                            title="Autogenerate both fields simultaneously"
                          >
                            ✨ Sync Name & Desc
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <input type="text" name="name" value={formData.name} onChange={handleChange}
                          placeholder="e.g. Sales Reconciliation"
                          className={inputCls + " flex-1"} required />
                        <button
                          type="button"
                          onClick={() => handleAutogenerateField('name')}
                          className="px-3.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 transition-all shrink-0 flex items-center gap-1 shadow-sm active:scale-95 duration-75"
                          title="Generate name dynamically"
                        >
                          ✨ Generate
                        </button>
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <label className={labelCls}>Description</label>
                      <div className="flex gap-2 items-start">
                        <textarea name="description" value={formData.description} onChange={handleChange}
                          placeholder="Describe pipeline verification context..."
                          rows={2} className={inputCls + " flex-1 resize-none"} />
                        <button
                          type="button"
                          onClick={() => handleAutogenerateField('description')}
                          className="px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 transition-all shrink-0 flex items-center gap-1 shadow-sm active:scale-95 duration-75 self-stretch justify-center"
                          title="Generate description dynamically"
                        >
                          ✨ Generate
                        </button>
                      </div>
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
                    </div>
                    <div>
                      <label className={labelCls}>Source Connection *</label>
                      <select name="source_conn_id" value={formData.source_conn_id} onChange={handleChange}
                        className={selectCls} required>
                        <option value="">Select Connection</option>
                        <option value="direct_upload">— Direct File Upload —</option>
                        {connections.map(c => (
                          <option key={c.id} value={c.id}>{c.name} ({c.db_type.toUpperCase()})</option>
                        ))}
                      </select>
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
                    <div>
                      <label className={labelCls}>Destination Connection *</label>
                      <select name="target_conn_id" value={formData.target_conn_id} onChange={handleChange}
                        className={selectCls} required>
                        <option value="">Select Connection</option>
                        <option value="direct_upload">— Direct File Upload —</option>
                        {connections.map(c => (
                          <option key={c.id} value={c.id}>{c.name} ({c.db_type.toUpperCase()})</option>
                        ))}
                      </select>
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
                    <div>
                      <label className={labelCls + " flex items-center justify-between"}>
                        <span>Alert Suppression Threshold</span>
                        <span className="font-mono text-blue-600 normal-case">{formData.alert_threshold_percent}%</span>
                      </label>
                      <input type="range" min="0" max="100" step="0.5"
                        name="alert_threshold_percent" value={formData.alert_threshold_percent}
                        onChange={(e) => setFormData(prev => ({ ...prev, alert_threshold_percent: parseFloat(e.target.value) }))}
                        className="w-full h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-blue-600 mt-3"
                      />
                      <span className="text-xs text-slate-400 mt-1 block">Suppress alerts if discrepancy is below this threshold</span>
                    </div>
                  </div>

                  {/* Scheduling */}
                  <div className="pt-5 border-t border-slate-100 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm font-semibold text-slate-700">Automated Scheduling</span>
                        <p className="text-xs text-slate-400 mt-0.5">Deploy scheduled triggers for periodic data checks</p>
                      </div>
                      <button type="button"
                        onClick={() => setFormData(prev => ({ ...prev, is_scheduled: !prev.is_scheduled }))}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${formData.is_scheduled ? 'bg-blue-600' : 'bg-slate-200'}`}>
                        <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${formData.is_scheduled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    {formData.is_scheduled && (
                      <div className="grid grid-cols-2 gap-4 pt-1">
                        <div>
                          <label className={labelCls}>Schedule Interval *</label>
                          <select name="schedule_interval" value={formData.schedule_interval}
                            onChange={(e) => setFormData(prev => ({ ...prev, schedule_interval: e.target.value }))}
                            className={selectCls}>
                            <option value="@hourly">Hourly (@hourly)</option>
                            <option value="@daily">Daily (@daily)</option>
                            <option value="@weekly">Weekly (@weekly)</option>
                            <option value="@monthly">Monthly (@monthly)</option>
                            <option value="custom">Custom Cron Expression</option>
                          </select>
                        </div>
                        {!['@hourly', '@daily', '@weekly', '@monthly'].includes(formData.schedule_interval) && (
                          <div>
                            <label className={labelCls}>Cron Expression *</label>
                            <input type="text"
                              value={formData.schedule_interval === 'custom' ? '*/15 * * * *' : formData.schedule_interval}
                              onChange={(e) => setFormData(prev => ({ ...prev, schedule_interval: e.target.value }))}
                              placeholder="e.g. */15 * * * *"
                              className={inputCls + " font-mono"} required />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── STEP 2 ── */}
              {step === 2 && (() => {
                const srcConn = connections.find(c => c.id === parseInt(formData.source_conn_id));
                const tgtConn = connections.find(c => c.id === parseInt(formData.target_conn_id));
                const isSrcFile = srcConn?.db_type?.toLowerCase() === 'file';
                const isTgtFile = tgtConn?.db_type?.toLowerCase() === 'file';

                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                        {loadingSchemas ? (
                          <><Loader2 size={13} className="animate-spin text-blue-500" /> Loading schemas and tables...</>
                        ) : (
                          <><Check size={13} className="text-green-500" /> Tables loaded from active connections</>
                        )}
                      </div>
                      <button type="button" onClick={() => setManualTableInput(!manualTableInput)}
                        className="text-xs text-blue-600 hover:text-blue-700 font-semibold underline transition-colors">
                        {manualTableInput ? "Use connection dropdown" : "Enter table name manually"}
                      </button>
                    </div>

                    {/* Source */}
                    <div className={cardCls + " p-5 space-y-4"}>
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" />
                        <h3 className="text-sm font-semibold text-slate-700">Source Data Endpoint</h3>
                      </div>
                      {!manualTableInput && sourceSchemas.length > 0 && (
                        <div>
                          <label className={labelCls}>Source Database Schema *</label>
                          <select value={selectedSourceSchema}
                            onChange={(e) => { const val = e.target.value; setSelectedSourceSchema(val); loadSourceTablesForSchema(val); }}
                            className={selectCls} required>
                            {sourceSchemas.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className={labelCls}>Source Table Name *</label>
                        {manualTableInput || sourceTables.length === 0 ? (
                          <input type="text" name="source_table" value={formData.source_table} onChange={handleChange}
                            placeholder="e.g. BRONZE_SALES" className={inputCls + " font-mono"} required />
                        ) : (
                          <select name="source_table" value={formData.source_table} onChange={handleChange} className={selectCls} required>
                            <option value="">Select Source Table</option>
                            {sourceTables.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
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
                                  } catch (err) {}
                                  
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

                    {/* Target */}
                    <div className={cardCls + " p-5 space-y-4"}>
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-green-500 shrink-0" />
                        <h3 className="text-sm font-semibold text-slate-700">Destination Data Endpoint</h3>
                      </div>
                      {!manualTableInput && targetSchemas.length > 0 && (
                        <div>
                          <label className={labelCls}>Destination Database Schema *</label>
                          <select value={selectedTargetSchema}
                            onChange={(e) => { const val = e.target.value; setSelectedTargetSchema(val); loadTargetTablesForSchema(val); }}
                            className={selectCls} required>
                            {targetSchemas.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className={labelCls}>Destination Table Name *</label>
                        {manualTableInput || targetTables.length === 0 ? (
                          <input type="text" name="target_table" value={formData.target_table} onChange={handleChange}
                            placeholder="e.g. GOLD_SALES_AGG" className={inputCls + " font-mono"} required />
                        ) : (
                          <select name="target_table" value={formData.target_table} onChange={handleChange} className={selectCls} required>
                            <option value="">Select Destination Table</option>
                            {targetTables.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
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
                                  } catch (err) {}
                                  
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

                    {/* Autogenerate Name & Description Tips / Actions Block */}
                    {formData.source_table && formData.target_table && (
                      <div className="bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">✨ Dynamic Pipeline Discovery</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">Generate a smart Title and Description using selected sources automatically!</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleAutogenerateNameDesc}
                          className="shrink-0 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
                        >
                          Autogenerate Info
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ── STEP 3 ── */}
              {step === 3 && (
                <div className="space-y-5">
                  {loadingColumns && (
                    <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-sm font-medium">
                      <Loader2 size={14} className="animate-spin shrink-0" />
                      <span>Loading column metadata from <span className="font-mono">{selectedSourceSchema}.{formData.source_table}</span>...</span>
                    </div>
                  )}

                  {/* Column Mapping Grid */}
                  <div className={cardCls + " p-5 space-y-4"}>
                    <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700">Column Mapping Grid</h3>
                        <p className="text-xs text-slate-400 mt-0.5">Align join keys and map comparison column assertions.</p>
                        <div className="mt-3 p-3 rounded-lg bg-blue-50 border border-blue-100 text-xs text-slate-600 leading-relaxed space-y-1.5">
                          <p className="font-semibold text-slate-700">Join Key Configuration:</p>
                          <p>Aegis performs row-level reconciliation using columns marked as <span className="text-blue-600 font-semibold font-mono">Join Key</span>.</p>
                          <p>Click <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-semibold font-mono">Auto-Map</span> to scan headers, or add rows manually below.</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-4 shrink-0">
                        <button type="button" onClick={handleAutoMap}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5">
                          Auto-Map
                        </button>
                        <button type="button" onClick={handleAddMapping}
                          className={btnSecondary + " !px-3 !py-1.5 !text-xs"}>
                          <Plus size={12} /> Add Row
                        </button>
                      </div>
                    </div>

                    {mappings.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 text-sm bg-slate-50 rounded-lg border border-slate-100 border-dashed">
                        No columns mapped yet. Click "Auto-Map" or add rows manually.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                              {['Match Type', 'Source Column', 'Role', 'Destination Column', ''].map(h => (
                                <th key={h} className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {(mappings || []).map((mapping, idx) => {
                              if (!mapping) return null;
                              const exactMatch = (mapping.source || '').toLowerCase() === (mapping.target || '').toLowerCase();
                              return (
                                <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                                  <td className="px-3 py-2.5">
                                    {mapping.isKey ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">Join Key</span>
                                    ) : exactMatch ? (
                                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">Direct Match</span>
                                    ) : (
                                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">Alias Map</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2">
                                    <select value={mapping.source} onChange={(e) => handleMappingChange(idx, { source: e.target.value })}
                                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 w-full max-w-[150px] font-mono">
                                      {(() => {
                                        const opts = Array.isArray(sourceColumns) ? [...sourceColumns] : [];
                                        if (mapping.source && !opts.includes(mapping.source)) opts.unshift(mapping.source);
                                        if (opts.length === 0) return <option value={mapping.source}>{mapping.source}</option>;
                                        return opts.map(c => <option key={c} value={c}>{c}</option>);
                                      })()}
                                    </select>
                                  </td>
                                  <td className="px-3 py-2">
                                    <div className="flex items-center gap-1">
                                      <button type="button" onClick={() => handleMappingChange(idx, { isKey: true })}
                                        className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${mapping.isKey ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                                        Key
                                      </button>
                                      <button type="button" onClick={() => handleMappingChange(idx, { isKey: false })}
                                        className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${!mapping.isKey ? 'bg-green-500 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                                        Compare
                                      </button>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2">
                                    <select value={mapping.target || ""} onChange={(e) => handleMappingChange(idx, { target: e.target.value })}
                                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 w-full max-w-[150px] font-mono">
                                      {(() => {
                                        const opts = Array.isArray(targetColumns) ? [...targetColumns] : [];
                                        if (mapping.target && !opts.includes(mapping.target)) opts.unshift(mapping.target);
                                        if (opts.length === 0) return <option value={mapping.target}>{mapping.target}</option>;
                                        return opts.map(c => <option key={c} value={c}>{c}</option>);
                                      })()}
                                    </select>
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    <button type="button" onClick={() => handleDeleteMapping(idx)}
                                      className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors"
                                      title="Remove mapping">
                                      <Trash2 size={13} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Column chip reference */}
                    {((sourceColumns && sourceColumns.length > 0) || (targetColumns && targetColumns.length > 0)) && (
                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide block">Quick-Add Column Reference</span>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <span className="text-xs text-slate-400 font-semibold block">Source: {formData.source_table}</span>
                            <div className="flex flex-wrap gap-1.5">
                              {(sourceColumns || []).map(col => {
                                const isKey = (mappings || []).some(m => m && m.source === col && m.isKey);
                                const isComp = (mappings || []).some(m => m && m.source === col && !m.isKey);
                                return (
                                  <button key={col} type="button" onClick={() => toggleCompareColumn(col)} onDoubleClick={() => toggleKeyColumn(col)}
                                    title="Click: toggle compare | Double-click: toggle key"
                                    className={`px-2 py-1 rounded-md border text-xs font-mono transition-colors ${isKey ? 'bg-blue-100 text-blue-700 border-blue-300 font-semibold'
                                        : isComp ? 'bg-green-100 text-green-700 border-green-300'
                                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-400'
                                      }`}>
                                    {col}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <div className="space-y-2">
                            <span className="text-xs text-slate-400 font-semibold block">Destination: {formData.target_table}</span>
                            <div className="flex flex-wrap gap-1.5">
                              {(targetColumns || []).map(col => {
                                const isKey = (mappings || []).some(m => m && m.target === col && m.isKey);
                                const isComp = (mappings || []).some(m => m && m.target === col && !m.isKey);
                                return (
                                  <button key={col} type="button" onClick={() => toggleCompareColumn(col)} onDoubleClick={() => toggleKeyColumn(col)}
                                    title="Click: toggle compare | Double-click: toggle key"
                                    className={`px-2 py-1 rounded-md border text-xs font-mono transition-colors ${isKey ? 'bg-blue-100 text-blue-700 border-blue-300 font-semibold'
                                        : isComp ? 'bg-green-100 text-green-700 border-green-300'
                                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:border-slate-400'
                                      }`}>
                                    {col}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-slate-400 italic">Click to toggle compare column, double-click to toggle key column.</p>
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

                  {/* Assertions editor */}
                  <div className={cardCls + " p-5 space-y-4"}>
                    <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700">Column-Level Assertions</h3>
                        <p className="text-xs text-slate-400 mt-0.5">Define data quality constraints to assert on datasets.</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2 items-end bg-slate-50 p-4 rounded-lg border border-slate-100">
                      <div>
                        <label className={labelCls}>Column</label>
                        <select id="rule_col_selector" className={selectCls}>
                          <option value="">Select Column</option>
                          {Array.from(new Set([...sourceColumns, ...targetColumns])).map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Assertion Type</label>
                        <select id="rule_type_selector" className={selectCls}>
                          <option value="not_null">Not Null</option>
                          <option value="unique">Unique</option>
                          <option value="min_value">Min Value</option>
                          <option value="max_value">Max Value</option>
                          <option value="regex">Regex Match</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Constraint Value</label>
                        <input type="text" id="rule_val_input" placeholder="e.g. 0, ^[A-Z]+$" className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Target Dataset</label>
                        <select id="rule_target_selector" className={selectCls}>
                          <option value="Source">Source</option>
                          <option value="Target">Target</option>
                          <option value="Both">Both</option>
                        </select>
                      </div>
                      <div>
                        <button type="button"
                          onClick={() => {
                            const colEl = document.getElementById("rule_col_selector") as HTMLSelectElement;
                            const typeEl = document.getElementById("rule_type_selector") as HTMLSelectElement;
                            const valEl = document.getElementById("rule_val_input") as HTMLInputElement;
                            const targetEl = document.getElementById("rule_target_selector") as HTMLSelectElement;
                            if (!colEl.value) { setError("Please select a column for the quality rule."); return; }
                            setValidationRules(prev => [...prev, { column: colEl.value, rule: typeEl.value, value: valEl.value || "", target: targetEl.value }]);
                            colEl.value = ""; valEl.value = ""; setError("");
                          }}
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors">
                          Add Rule
                        </button>
                      </div>
                    </div>

                    {validationRules.length === 0 ? (
                      <div className="py-6 text-center text-sm text-slate-400 bg-slate-50 rounded-lg border border-slate-100 border-dashed">
                        No quality rules configured yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                              {['Column', 'Rule Type', 'Constraint Value', 'Target Layer', ''].map(h => (
                                <th key={h} className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {validationRules.map((r, i) => (
                              <tr key={i} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                                <td className="px-3 py-2.5 font-mono text-xs text-blue-700">{r.column}</td>
                                <td className="px-3 py-2.5 text-xs font-semibold text-slate-700 uppercase">{r.rule.replace('_', ' ')}</td>
                                <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{r.value || "—"}</td>
                                <td className="px-3 py-2.5 text-xs text-slate-500">{r.target}</td>
                                <td className="px-3 py-2.5 text-right">
                                  <button type="button" onClick={() => setValidationRules(prev => prev.filter((_, idx) => idx !== i))}
                                    className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors">
                                    <Trash2 size={13} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Great Expectations Import */}
                  <div className={cardCls + " p-5 space-y-4"}>
                    <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-700">Import Great Expectations Suite</h3>
                        <p className="text-xs text-slate-400 mt-0.5">Upload a GE JSON expectation suite to auto-generate validation rules.</p>
                      </div>
                      <label className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors shrink-0 ml-4">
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
                                expectations.forEach((exp: any) => {
                                  const col = exp.kwargs?.column || exp.expectation_type;
                                  const type = exp.expectation_type || '';
                                  if (type === 'expect_column_to_not_be_null') geRules.push({ column: col, rule: 'not_null', value: '', target: 'Both' });
                                  else if (type === 'expect_column_values_to_be_unique') geRules.push({ column: col, rule: 'unique', value: '', target: 'Both' });
                                  else if (type === 'expect_column_values_to_be_between') {
                                    if (exp.kwargs?.min_value != null) geRules.push({ column: col, rule: 'min_value', value: String(exp.kwargs.min_value), target: 'Both' });
                                    if (exp.kwargs?.max_value != null) geRules.push({ column: col, rule: 'max_value', value: String(exp.kwargs.max_value), target: 'Both' });
                                  } else if (type === 'expect_column_values_to_match_regex') geRules.push({ column: col, rule: 'regex', value: exp.kwargs?.regex || '', target: 'Both' });
                                });
                                if (geRules.length === 0) { setError('No compatible expectations found in this GE suite file.'); return; }
                                setValidationRules(prev => [...prev, ...geRules]);
                                setGeImportResult({ count: geRules.length, rules: geRules });
                                setError('');
                              } catch (err: any) { setError('Failed to parse GE suite: ' + err.message); }
                            };
                            reader.readAsText(file);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    {geImportResult && (
                      <div className="p-3 rounded-lg bg-green-50 border border-green-200 space-y-2">
                        <span className="text-green-700 text-sm font-semibold">Imported {geImportResult.count} rules from GE suite</span>
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {geImportResult.rules.slice(0, 6).map((r, i) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-green-200 dark:border-green-900/50 text-slate-600 dark:text-slate-400 text-xs font-mono">{r.column}: {r.rule}</span>
                          ))}
                          {geImportResult.count > 6 && <span className="text-slate-500 text-xs">+{geImportResult.count - 6} more</span>}
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-slate-400">Supports: <code className="bg-slate-100 px-1 rounded">expect_column_to_not_be_null</code>, <code className="bg-slate-100 px-1 rounded">values_to_be_unique</code>, <code className="bg-slate-100 px-1 rounded">values_to_be_between</code>, <code className="bg-slate-100 px-1 rounded">values_to_match_regex</code></p>
                  </div>

                  {/* Column Profiling */}
                  {sourceColumns.length > 0 && (
                    <div className={cardCls + " p-5 space-y-4"}>
                      <div className="border-b border-slate-100 pb-4">
                        <h3 className="text-sm font-semibold text-slate-700">Column Profiling</h3>
                        <p className="text-xs text-slate-400 mt-0.5">Inspect statistical properties — min, max, avg, null %, distinct count.</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {sourceColumns.map(col => (
                          <button key={col} type="button"
                            onClick={async () => {
                              if (profilingColumn === col) { setProfilingColumn(null); setColumnProfile(null); return; }
                              setProfilingColumn(col); setColumnProfile(null); setProfileLoading(true);
                              try {
                                const result = await apiService.getColumnProfile(parseInt(formData.source_conn_id) || 1, formData.source_table, col);
                                setColumnProfile(result);
                              } catch { setColumnProfile(null); }
                              finally { setProfileLoading(false); }
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${profilingColumn === col
                                ? 'bg-violet-50 text-violet-700 border-violet-300'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-violet-300 hover:text-violet-600'
                              }`}>
                            {col}
                          </button>
                        ))}
                      </div>
                      {profileLoading && (
                        <div className="flex items-center gap-2 text-sm text-violet-600">
                          <Loader2 size={14} className="animate-spin" /> Profiling {profilingColumn}...
                        </div>
                      )}
                      {columnProfile && (
                        <div className="p-4 rounded-lg bg-violet-50 border border-violet-200 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-violet-700 font-mono">{columnProfile.column}</span>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-900/50 text-slate-500 dark:text-slate-400 font-mono uppercase">{columnProfile.data_type}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-3">
                            {[
                              { label: 'Total Rows', val: columnProfile.row_count?.toLocaleString(), color: 'text-slate-700' },
                              { label: 'Null %', val: `${columnProfile.null_pct}%`, color: columnProfile.null_pct > 5 ? 'text-amber-600' : 'text-green-600' },
                              { label: 'Distinct', val: columnProfile.distinct_count?.toLocaleString(), color: 'text-blue-600' },
                              ...(columnProfile.min_value != null ? [{ label: 'Min', val: columnProfile.min_value, color: 'text-slate-600' }] : []),
                              ...(columnProfile.max_value != null ? [{ label: 'Max', val: columnProfile.max_value, color: 'text-slate-600' }] : []),
                              ...(columnProfile.avg_value != null ? [{ label: 'Avg', val: columnProfile.avg_value, color: 'text-slate-600' }] : []),
                            ].map((stat, i) => (
                              <div key={i} className="text-center p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-violet-100 dark:border-violet-900/50">
                                <div className={`text-sm font-bold ${stat.color}`}>{stat.val}</div>
                                <div className="text-xs text-slate-400 uppercase tracking-wide mt-0.5">{stat.label}</div>
                              </div>
                            ))}
                          </div>
                          {columnProfile.top_values && (
                            <div>
                              <span className="text-xs text-slate-500 font-semibold uppercase tracking-wide block mb-1.5">Top Values</span>
                              <div className="flex flex-wrap gap-1.5">
                                {columnProfile.top_values.map((v: any, i: number) => (
                                  <span key={i} className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-900/50 text-xs font-mono text-slate-600">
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

              {/* Navigation footer */}
              <div className={cardCls + " p-4 mt-4 flex items-center justify-between"}>
                <button type="button" onClick={step === 1 ? handleCancel : handleBack}
                  className={btnSecondary}>
                  <ArrowLeft size={14} />
                  {step === 1 ? 'Cancel' : 'Back'}
                </button>
                {step < 3 ? (
                  <button type="button" onClick={handleNext} className={btnPrimary}>
                    Continue <ArrowRight size={14} />
                  </button>
                ) : (
                  <button type="submit" disabled={loading || loadingColumns || !stepReady}
                    title={loadingColumns ? 'Loading column metadata...' : !stepReady ? 'Please wait...' : ''}
                    className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${loadingColumns || !stepReady
                        ? 'bg-slate-200 text-slate-500'
                        : 'bg-green-600 hover:bg-green-700 text-white'
                      }`}>
                    {loadingColumns ? (
                      <><Loader2 size={14} className="animate-spin" />Loading Columns...</>
                    ) : loading ? (
                      <><Loader2 size={14} className="animate-spin" />Saving...</>
                    ) : !stepReady ? (
                      <><Loader2 size={14} className="animate-spin" />Please wait...</>
                    ) : (
                      <><Check size={14} />Save Pipeline</>
                    )}
                  </button>
                )}
              </div>
            </form>
          </div>
        </ErrorBoundary>
      )}

      {/* ── Run History & Audit Logs Modal ── */}
      {historyPipelineId !== null && (() => {
        const histPipeline = pipelines.find(p => p.id === historyPipelineId);
        const histJobs = jobs.filter(j => j.pipeline_id === historyPipelineId).sort(
          (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime()
        );
        return createPortal(
          <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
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
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          {['Run ID', 'Status', 'Started', 'Duration', 'AI Analysis'].map(h => (
                            <th key={h} className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {histJobs.map(job => {
                          const dur = job.completed_at && job.started_at
                            ? Math.round((new Date(job.completed_at).getTime() - new Date(job.started_at).getTime()) / 1000)
                            : null;
                          return (
                            <tr key={job.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                              <td className="px-3 py-3 font-mono text-xs text-slate-500">#{job.id}</td>
                              <td className="px-3 py-3">
                                {(() => {
                                  const isPassed = job.status === 'passed';
                                  const hasAnomalies = job.status === 'failed' && Array.isArray(job.results) && job.results.some((r: any) => r.is_anomaly);
                                  const labelCls = isPassed
                                    ? 'bg-green-50 text-green-705 border-green-200 dark:bg-green-950/20 dark:text-green-400 dark:border-green-900/50'
                                    : job.status === 'failed'
                                      ? hasAnomalies
                                        ? 'bg-amber-50 text-amber-750 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/50'
                                        : 'bg-red-50 text-red-750 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/50'
                                      : 'bg-slate-50 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
                                  return (
                                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${labelCls}`}>
                                      {isPassed ? 'Passed' : hasAnomalies ? 'Mismatch' : job.status}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="px-3 py-3 text-slate-500 font-mono text-xs">
                                {new Date(job.started_at).toLocaleString()}
                              </td>
                              <td className="px-3 py-3 text-slate-400 font-mono text-xs">{dur !== null ? `${dur}s` : '—'}</td>
                              <td className="px-3 py-3">
                                {job.ai_root_cause_analysis ? (
                                  <button type="button" onClick={() => handleViewJobDetails(job, histPipeline?.name ?? '')}
                                    className="text-xs text-blue-600 hover:text-blue-700 font-semibold underline">
                                    View AI Analysis
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400 italic">—</span>
                                )}
                              </td>
                            </tr>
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
        onClose={() => setSelectedJob(null)}
      />
    </div>
  );
};
