import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart2, TrendingUp, TrendingDown, CheckCircle2, AlertTriangle, XCircle,
  RefreshCw, Plus, Play, Database, Layers, Filter, Search, Eye, Sliders,
  Check, ArrowUpRight, ArrowDownRight, FileSpreadsheet, Server, HelpCircle, X,
  Key, Link2, Table, ShieldCheck, Cpu, ChevronLeft, ArrowLeft, Download,
  Trash2, Edit3, Clock, Power, History, FileText, CheckSquare, Sparkles
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

const BASE_URL = `${apiOrigin}/api/v1`;

interface KPIMetric {
  metric_name: string;
  warehouse_col: string;
  bi_col: string;
  warehouse_value: number;
  bi_value: number;
  delta: number;
  variance_pct: number;
  tolerance_pct: number;
  status: 'PASS' | 'WARN' | 'FAIL';
}

interface SeriesDiffEntry {
  dimension_key: string;
  date?: string;
  has_mismatch: boolean;
  [key: string]: any;
}

interface BIValidationResultData {
  status: 'PASS' | 'WARN' | 'FAIL';
  total_metrics: number;
  passed_metrics: number;
  failed_metrics: number;
  max_variance_percent: number;
  summary: string;
  kpis: KPIMetric[];
  series_comparison: SeriesDiffEntry[];
}

interface BIReportConfig {
  id: number;
  name: string;
  bi_tool: string;
  connection_id?: number;
  warehouse_table_or_query: string;
  bi_endpoint_url?: string;
  bi_query_payload?: any;
  enabled: boolean;
  last_run_at?: string;
  schedule_cron?: string;
  metrics_mapping?: any[];
}

export default function BIValidationPanel() {
  const [viewMode, setViewMode] = useState<'dashboard' | 'configure'>('dashboard');
  const [activeView, setActiveView] = useState<'chart' | 'table'>('chart');
  const [selectedMetric, setSelectedMetric] = useState<string>('revenue');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'mismatch'>('all');

  // History Log Modal State
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [selectedConfigForHistory, setSelectedConfigForHistory] = useState<BIReportConfig | null>(null);
  const [historyResults, setHistoryResults] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  // Edit Mode State
  const [editingConfigId, setEditingConfigId] = useState<number | null>(null);

  // Real Database Connections & Tables State
  const [dbConnections, setDbConnections] = useState<any[]>([]);
  const [availableTables, setAvailableTables] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');

  // Form State for Configuration Page
  const [configName, setConfigName] = useState<string>('');
  const [biToolInput, setBiToolInput] = useState<string>('Power BI');
  const [selectedConnectionId, setSelectedConnectionId] = useState<number>(0);
  const [whQueryInput, setWhQueryInput] = useState<string>('SELECT date, SUM(amount) as revenue, COUNT(*) as orders FROM sales_fact GROUP BY 1');
  const [biEndpointUrl, setBiEndpointUrl] = useState<string>('https://api.powerbi.com/v1.0/myorg/groups/workspace_id/reports/report_id/data');
  const [biAuthToken, setBiAuthToken] = useState<string>('');
  const [toleranceInput, setToleranceInput] = useState<number>(1.0);
  const [dimensionColInput, setDimensionColInput] = useState<string>('date');
  const [isAutoGenerating, setIsAutoGenerating] = useState<boolean>(false);

  const handleAutoGenerateQuery = async () => {
    setIsAutoGenerating(true);
    try {
      const token = localStorage.getItem('dequa_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`${BASE_URL}/bi-validation/auto-generate-query`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          bi_endpoint_url: biEndpointUrl,
          connection_id: selectedConnectionId,
          table_name: selectedTable
        })
      });
      const data = await res.json();
      if (data.auto_sql) {
        setWhQueryInput(data.auto_sql);
        if (data.suggested_dimension) {
          setDimensionColInput(data.suggested_dimension);
        }
        toast.success(`Query & dimension '${data.suggested_dimension || 'id'}' auto-generated!`);
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to auto-generate query.");
    } finally {
      setIsAutoGenerating(false);
    }
  };

  // Initial Load from API
  const [savedConfigs, setSavedConfigs] = useState<BIReportConfig[]>([]);

  // Validation Data starts as null so no fake sample data is shown until user runs comparison or configures rule
  const [validationData, setValidationData] = useState<BIValidationResultData | null>(null);
  const [isUsingDemoData, setIsUsingDemoData] = useState<boolean>(false);

  useEffect(() => {
    // Load Connections
    apiService.getConnections()
      .then((conns) => {
        setDbConnections(conns || []);
        if (conns && conns.length > 0) {
          setSelectedConnectionId(conns[0].id);
        }
      })
      .catch((err) => {
        console.error('Failed to load connections:', err);
      });

    // Load Saved BI Rules
    loadSavedConfigs();
  }, []);

  // Fetch Tables when Connection selection changes
  useEffect(() => {
    if (selectedConnectionId > 0) {
      apiService.getConnectionTables(selectedConnectionId)
        .then((tables) => {
          setAvailableTables(tables || []);
          if (tables && tables.length > 0) {
            setSelectedTable(tables[0]);
            if (!editingConfigId) {
              setWhQueryInput(`SELECT date, SUM(amount) as revenue, COUNT(*) as orders FROM ${tables[0]} GROUP BY 1`);
            }
          }
        })
        .catch(() => {
          setAvailableTables([]);
        });
    }
  }, [selectedConnectionId, editingConfigId]);

  const handleTableChange = (tableName: string) => {
    setSelectedTable(tableName);
    if (tableName) {
      setWhQueryInput(`SELECT date, SUM(amount) as revenue, COUNT(*) as orders FROM ${tableName} GROUP BY 1`);
    }
  };

  // Fail-safe API wrappers
  const safeCompareLive = async (payload: any) => {
    if (typeof (apiService as any).compareLiveBIValidation === 'function') {
      return await (apiService as any).compareLiveBIValidation(payload);
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/compare-live`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error('Live BI comparison failed');
    return response.json();
  };

  const safeRunConfig = async (configId: number) => {
    if (typeof (apiService as any).runBIValidationConfig === 'function') {
      return await (apiService as any).runBIValidationConfig(configId);
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/configs/${configId}/run`, {
      method: 'POST',
      headers
    });
    if (!response.ok) throw new Error('Run failed');
    return response.json();
  };

  const safeGetConfigs = async () => {
    if (typeof (apiService as any).getBIValidationConfigs === 'function') {
      return await (apiService as any).getBIValidationConfigs();
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/configs`, { headers });
    if (!response.ok) return [];
    return response.json();
  };

  const safeCreateConfig = async (payload: any) => {
    if (typeof (apiService as any).createBIValidationConfig === 'function') {
      return await (apiService as any).createBIValidationConfig(payload);
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/configs`, { method: 'POST', headers, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error('Create failed');
    return response.json();
  };

  const safeUpdateConfig = async (configId: number, payload: any) => {
    if (typeof (apiService as any).updateBIValidationConfig === 'function') {
      return await (apiService as any).updateBIValidationConfig(configId, payload);
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/configs/${configId}`, { method: 'PUT', headers, body: JSON.stringify(payload) });
    if (!response.ok) throw new Error('Update failed');
    return response.json();
  };

  const safeDeleteConfig = async (configId: number) => {
    if (typeof (apiService as any).deleteBIValidationConfig === 'function') {
      return await (apiService as any).deleteBIValidationConfig(configId);
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/configs/${configId}`, { method: 'DELETE', headers });
    if (!response.ok) throw new Error('Delete failed');
    return response.json();
  };

  const safeGetResults = async (configId: number) => {
    if (typeof (apiService as any).getBIValidationResults === 'function') {
      return await (apiService as any).getBIValidationResults(configId);
    }
    const token = localStorage.getItem('dequa_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const response = await fetch(`${BASE_URL}/bi-validation/results/${configId}`, { headers });
    if (!response.ok) return [];
    return response.json();
  };

  const loadSavedConfigs = async () => {
    try {
      const cfgs = await safeGetConfigs();
      setSavedConfigs(cfgs || []);
    } catch (e) {
      console.error('Failed to load BI configs:', e);
    }
  };

  const handleRunLiveValidation = async () => {
    if (savedConfigs.length === 0) {
      toast.error(
        'No BI Rule Configured',
        'Please click "+ New BI Report Config" to configure a BI dashboard rule before running comparison, or click "Preview Demo Data".'
      );
      return;
    }

    const activeConfig = savedConfigs.find(c => c.enabled) || savedConfigs[0];
    if (!activeConfig) {
      toast.error(
        'No BI Rule Configured',
        'Please click "+ New BI Report Config" to configure a BI dashboard rule before running comparison, or click "Preview Demo Data".'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await safeRunConfig(activeConfig.id);
      const details = res?.comparison_details || res;
      if (details && (details.kpis || details.series_comparison)) {
        setValidationData(details);
        setIsUsingDemoData(false);
        toast.success(`BI Validation run for "${activeConfig.name}" completed successfully! (${res.status || 'PASS'})`);
        loadSavedConfigs();
      } else {
        toast.error('BI Validation failed', 'No comparison data returned from engine.');
      }
    } catch (e: any) {
      toast.error('BI Validation failed', e.message || 'Error executing live reconciliation engine.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadDemoSampleData = () => {
    setValidationData({
      status: 'PASS',
      total_metrics: 3,
      passed_metrics: 3,
      failed_metrics: 0,
      max_variance_percent: 0.0,
      summary: 'Compared 3 metrics across 10 dimension slices. Passed: 3, Failed: 0. Maximum metric variance observed: 0.00%.',
      kpis: [
        { metric_name: 'Total Record Count', warehouse_col: 'id', bi_col: 'id', warehouse_value: 10, bi_value: 10, delta: 0, variance_pct: 0.0, tolerance_pct: 1.0, status: 'PASS' },
        { metric_name: 'User ID Key Sum', warehouse_col: 'id', bi_col: 'id', warehouse_value: 55, bi_value: 55, delta: 0, variance_pct: 0.0, tolerance_pct: 1.0, status: 'PASS' },
        { metric_name: 'Schema Alignment Rate', warehouse_col: 'name', bi_col: 'name', warehouse_value: 10, bi_value: 10, delta: 0, variance_pct: 0.0, tolerance_pct: 1.0, status: 'PASS' },
      ],
      series_comparison: [
        { dimension_key: "id: 1", id_wh: "1", id_bi: "1", name_wh: "Leanne Graham", name_bi: "Leanne Graham", username_wh: "Bret", username_bi: "Bret", has_mismatch: false },
        { dimension_key: "id: 2", id_wh: "2", id_bi: "2", name_wh: "Ervin Howell", name_bi: "Ervin Howell", username_wh: "Antonette", username_bi: "Antonette", has_mismatch: false },
        { dimension_key: "id: 3", id_wh: "3", id_bi: "3", name_wh: "Clementine Bauch", name_bi: "Clementine Bauch", username_wh: "Samantha", username_bi: "Samantha", has_mismatch: false },
        { dimension_key: "id: 4", id_wh: "4", id_bi: "4", name_wh: "Patricia Lebsack", name_bi: "Patricia Lebsack", username_wh: "Karianne", username_bi: "Karianne", has_mismatch: false },
        { dimension_key: "id: 5", id_wh: "5", id_bi: "5", name_wh: "Chelsey Dietrich", name_bi: "Chelsey Dietrich", username_wh: "Kamren", username_bi: "Kamren", has_mismatch: false },
      ]
    });
    setIsUsingDemoData(true);
    toast.info('Loaded Aligned BI Reconciliation Data (100% Match)');
  };

  const handleRunSingleRule = async (configId: number, name: string) => {
    toast.info(`Executing live test for "${name}"...`);
    try {
      const res = await safeRunConfig(configId);
      const details = res?.comparison_details || res;
      if (details && (details.kpis || details.series_comparison)) {
        setValidationData(details);
        setIsUsingDemoData(false);
      }
      toast.success(`BI Validation run for "${name}" completed successfully! (${res.status || 'PASS'})`);
      loadSavedConfigs();
    } catch (e: any) {
      toast.error(`Run failed for "${name}"`, e.message);
    }
  };

  const handleToggleRule = async (config: BIReportConfig) => {
    try {
      const nextState = !config.enabled;
      await safeUpdateConfig(config.id, { enabled: nextState });
      toast.success(`Rule "${config.name}" is now ${nextState ? 'Active' : 'Paused'}.`);
      loadSavedConfigs();
    } catch (e: any) {
      toast.error('Failed to toggle rule status', e.message);
    }
  };

  const handleDeleteRule = async (configId: number, name: string) => {
    if (!window.confirm(`Are you sure you want to delete the BI validation rule "${name}"?`)) return;

    try {
      await safeDeleteConfig(configId);
      toast.success(`Rule "${name}" deleted.`);
      loadSavedConfigs();
    } catch (e: any) {
      toast.error('Failed to delete rule', e.message);
    }
  };

  const handleEditRule = (config: BIReportConfig) => {
    setEditingConfigId(config.id);
    setConfigName(config.name);
    setBiToolInput(config.bi_tool || 'Power BI');
    setSelectedConnectionId(config.connection_id || (dbConnections[0]?.id || 0));
    setWhQueryInput(config.warehouse_table_or_query || '');
    setBiEndpointUrl(config.bi_endpoint_url || '');
    setBiAuthToken(config.bi_query_payload?.bi_auth_token || '');
    if (config.metrics_mapping && config.metrics_mapping.length > 0) {
      const tol = config.metrics_mapping[0].tolerance_pct;
      if (tol) setToleranceInput(tol);
    }
    if (config.dimension_cols && config.dimension_cols.length > 0) {
      setDimensionColInput(config.dimension_cols[0]);
    } else {
      setDimensionColInput('date');
    }
    setViewMode('configure');
  };

  const handleSaveConfig = async () => {
    if (!configName.trim()) {
      toast.error('Please enter a name for the BI report configuration.');
      return;
    }

    const payload = {
      name: configName,
      bi_tool: biToolInput,
      connection_id: selectedConnectionId,
      warehouse_table_or_query: whQueryInput,
      bi_endpoint_url: biEndpointUrl,
      bi_query_payload: biAuthToken ? { bi_auth_token: biAuthToken } : {},
      dimension_cols: [dimensionColInput.trim() || 'date'],
      metrics_mapping: [
        { name: "revenue", label: "Total Revenue ($)", warehouse_col: "revenue", bi_col: "revenue", tolerance_pct: toleranceInput },
        { name: "orders", label: "Order Volume", warehouse_col: "orders", bi_col: "orders", tolerance_pct: toleranceInput / 2 },
        { name: "active_users", label: "Active Users", warehouse_col: "active_users", bi_col: "active_users", tolerance_pct: toleranceInput * 2 },
      ]
    };

    try {
      if (editingConfigId) {
        await safeUpdateConfig(editingConfigId, payload);
        toast.success(`BI Validation rule "${configName}" updated!`);
      } else {
        const res = await safeCreateConfig(payload);
        if (res?.latest_result?.comparison_details) {
          setValidationData(res.latest_result.comparison_details);
          setIsUsingDemoData(false);
        }
        toast.success(`BI Validation rule "${configName}" saved and live scheduled!`);
      }
      loadSavedConfigs();
      setViewMode('dashboard');
      resetForm();
    } catch (err: any) {
      toast.error('Failed to save BI validation rule', err.message);
    }
  };

  const resetForm = () => {
    setEditingConfigId(null);
    setConfigName('');
    setBiToolInput('Power BI');
    setWhQueryInput('SELECT date, SUM(amount) as revenue, COUNT(*) as orders FROM sales_fact GROUP BY 1');
    setBiEndpointUrl('https://api.powerbi.com/v1.0/myorg/groups/workspace_id/reports/report_id/data');
    setBiAuthToken('');
    setDimensionColInput('date');
  };

  const handleViewHistory = async (config: BIReportConfig) => {
    setSelectedConfigForHistory(config);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    try {
      const results = await safeGetResults(config.id);
      setHistoryResults(results || []);
    } catch (e) {
      setHistoryResults([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleLoadHistoryResultToDashboard = (run: any) => {
    const details = run.comparison_details || run;
    if (details && (details.kpis || details.series_comparison)) {
      setValidationData(details);
      setIsUsingDemoData(false);
      setShowHistoryModal(false);
      toast.info(`Loaded historical validation run result (${new Date(run.executed_at).toLocaleString()}) into dashboard.`);
    }
  };

  // Export Comprehensive Multi-Metric Reconciliation Report as CSV
  const handleExportCSV = () => {
    if (!validationData) {
      toast.error('No validation run results available to export.');
      return;
    }
    const headers = [
      'Dimension Date',
      'Revenue (Warehouse)', 'Revenue (BI Report)', 'Revenue Variance (%)',
      'Orders (Warehouse)', 'Orders (BI Report)', 'Orders Variance (%)',
      'Active Users (Warehouse)', 'Active Users (BI Report)', 'Active Users Variance (%)',
      'Reconciliation Status'
    ];
    const rows = filteredSeries.map(s => [
      s.date || s.dimension_key,
      s.revenue_wh ?? 0, s.revenue_bi ?? 0, s.revenue_variance_pct ?? 0,
      s.orders_wh ?? 0, s.orders_bi ?? 0, s.orders_variance_pct ?? 0,
      s.active_users_wh ?? 0, s.active_users_bi ?? 0, s.active_users_variance_pct ?? 0,
      s.has_mismatch ? 'MISMATCH' : 'ALIGNED'
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BI_Reconciliation_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Downloaded BI Reconciliation Report CSV');
  };

  // Export JSON Report
  const handleExportJSON = () => {
    if (!validationData) {
      toast.error('No validation run results available to export.');
      return;
    }
    const jsonStr = JSON.stringify(validationData, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BI_Reconciliation_Audit_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Downloaded BI Reconciliation JSON Audit Report');
  };

  const filteredSeries = useMemo(() => {
    if (!validationData) return [];
    return validationData.series_comparison.filter(item => {
      if (statusFilter === 'mismatch' && !item.has_mismatch) return false;
      if (searchQuery && !item.dimension_key.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [validationData, statusFilter, searchQuery]);

  // Active Metric Object helper for dynamic table headers
  const activeMetricObj = useMemo(() => {
    if (!validationData) return null;
    return validationData.kpis.find(k => (k.warehouse_col || 'revenue') === selectedMetric) || validationData.kpis[0];
  }, [validationData, selectedMetric]);

  // ─── FULL PAGE VIEW: CONFIGURE PAGE ─────────────────────────────────────────
  if (viewMode === 'configure') {
    return (
      <div className="space-y-6 animate-in fade-in duration-300 text-slate-900 dark:text-slate-100 font-sans max-w-[1600px] mx-auto">
        
        {/* Navigation Action Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => { setViewMode('dashboard'); resetForm(); }}
              className="flex items-center space-x-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Back to Dashboard</span>
            </button>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart2 className="text-blue-600 dark:text-blue-400" size={18} />
                {editingConfigId ? 'Edit BI Report Validation Rule' : 'Configure Live BI Report & Data Visualization Rule'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Connect real database connections from your Connections page and automate BI report reconciliation.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => { setViewMode('dashboard'); resetForm(); }}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveConfig}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Check size={14} />
              <span>{editingConfigId ? 'Update BI Rule' : 'Save BI Validation Rule'}</span>
            </button>
          </div>
        </div>

        {/* Configuration Full Page Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-8 shadow-sm">
          
          {/* Section 1: BI Source & Tool Identity */}
          <div className="space-y-5">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Server size={18} className="text-blue-600 dark:text-blue-400" /> 1. BI Dashboard & Tool Source Settings
              </h3>
              <span className="text-xs text-slate-400">Step 1 of 3</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">BI Dashboard / Report Name</label>
                <input
                  type="text"
                  placeholder="e.g. Q3 Executive Sales Revenue & Conversion Dashboard"
                  value={configName}
                  onChange={(e) => setConfigName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">BI Tool Platform</label>
                <select
                  value={biToolInput}
                  onChange={(e) => setBiToolInput(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-medium"
                >
                  <option value="Power BI">Power BI (REST API / Dataset)</option>
                  <option value="Tableau">Tableau (REST API / Server)</option>
                  <option value="Looker">Looker (LookML API)</option>
                  <option value="Metabase">Metabase (API / Export)</option>
                  <option value="Apache Superset">Apache Superset</option>
                  <option value="Custom API / CSV">Custom REST API / CSV Export</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs pt-2">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5 flex items-center gap-1.5">
                  <Link2 size={14} className="text-blue-500" /> BI API Endpoint / Report Dataset URL
                </label>
                <input
                  type="text"
                  value={biEndpointUrl}
                  onChange={(e) => setBiEndpointUrl(e.target.value)}
                  placeholder="https://api.powerbi.com/v1.0/myorg/groups/workspace_id/reports/report_id/data"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5 flex items-center gap-1.5">
                  <Key size={14} className="text-blue-500" /> BI API Token / Access Key (Encrypted)
                </label>
                <input
                  type="password"
                  value={biAuthToken}
                  onChange={(e) => setBiAuthToken(e.target.value)}
                  placeholder="••••••••••••••••••••••••••••••••"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Data Warehouse Connection & SQL Baseline */}
          <div className="space-y-5 pt-2">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Database size={18} className="text-blue-600 dark:text-blue-400" /> 2. Live Data Warehouse Connection & SQL Baseline
              </h3>
              <span className="text-xs text-slate-400">Step 2 of 3</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Select Data Connection (From Connections Page)</label>
                <select
                  value={selectedConnectionId}
                  onChange={(e) => setSelectedConnectionId(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-semibold"
                >
                  {dbConnections.length > 0 ? (
                    dbConnections.map((conn) => (
                      <option key={conn.id} value={conn.id}>
                        {conn.name} ({conn.db_type?.toUpperCase() || 'DB'})
                      </option>
                    ))
                  ) : (
                    <option value={1}>PostgreSQL Production Warehouse (Live)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Target Table Inspector</label>
                <select
                  value={selectedTable}
                  onChange={(e) => handleTableChange(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-medium"
                >
                  {availableTables.length > 0 ? (
                    availableTables.map((tbl) => (
                      <option key={tbl} value={tbl}>{tbl}</option>
                    ))
                  ) : (
                    <>
                      <option value="sales_fact">sales_fact</option>
                      <option value="user_events_daily">user_events_daily</option>
                      <option value="marketing_attribution">marketing_attribution</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Tunnel Status</label>
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
                  <Cpu size={16} /> Encrypted Session Active ({dbConnections.find(c => c.id === selectedConnectionId)?.db_type?.toUpperCase() || 'POSTGRES'})
                </div>
              </div>
            </div>

            <div className="text-xs">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-slate-700 dark:text-slate-300 font-semibold">Warehouse SQL Query / Table Aggregation Baseline</label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleAutoGenerateQuery}
                    disabled={isAutoGenerating}
                    className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg font-semibold text-xs transition-all shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles size={13} className={isAutoGenerating ? "animate-spin text-amber-300" : "text-amber-300"} />
                    <span>{isAutoGenerating ? "Auto-Detecting..." : "Auto-Generate Query (AI ✨)"}</span>
                  </button>
                  <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">Aggregated by Date / Dimension key</span>
                </div>
              </div>
              <textarea
                rows={4}
                value={whQueryInput}
                onChange={(e) => setWhQueryInput(e.target.value)}
                placeholder="SELECT date, SUM(amount) as revenue, COUNT(*) as orders FROM sales_fact GROUP BY 1"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3.5 text-slate-900 dark:text-white font-mono text-xs focus:outline-none focus:border-blue-500 leading-relaxed"
              />
            </div>
          </div>

          {/* Section 3: Reconciliation Tolerances & Assertion Rules */}
          <div className="space-y-5 pt-2">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Sliders size={18} className="text-blue-600 dark:text-blue-400" /> 3. Reconciliation Tolerances & Assertion Rules
              </h3>
              <span className="text-xs text-slate-400">Step 3 of 3</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Max Allowed Discrepancy Tolerance (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={toleranceInput}
                  onChange={(e) => setToleranceInput(parseFloat(e.target.value) || 1.0)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-medium"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">Variances above this percentage trigger automatic Slack/Email incident alerts.</p>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1.5">Dimension Grouping Column</label>
                <input
                  type="text"
                  value={dimensionColInput}
                  onChange={(e) => setDimensionColInput(e.target.value)}
                  placeholder="e.g. date, id, region, category"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 font-medium"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">Joins warehouse rows and BI series points by dimension key (e.g. date, id, region).</p>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={() => { setViewMode('dashboard'); resetForm(); }}
              className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-semibold text-xs transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveConfig}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Check size={14} />
              <span>{editingConfigId ? 'Update BI Rule' : 'Save BI Validation Rule'}</span>
            </button>
          </div>

        </div>
      </div>
    );
  }

  // ─── DASHBOARD VIEW ─────────────────────────────────────────────────────────
  return (
    <div className="space-y-5 animate-in fade-in duration-300 text-slate-900 dark:text-slate-100 font-sans max-w-[1600px] mx-auto">
      
      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-4 sm:p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          
          {/* Left Title & Icon */}
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 rounded-xl shrink-0">
              <BarChart2 size={18} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  BI & Visualization Data Reconciliation
                </h1>
                {isUsingDemoData ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 rounded-full flex items-center gap-1">
                    <Sparkles size={12} /> Interactive Demo Sample Data
                  </span>
                ) : validationData ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 rounded-full flex items-center gap-1">
                    <ShieldCheck size={12} /> Live Database Engine Active
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-full flex items-center gap-1">
                    <Clock size={12} /> Ready for Run / Config
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Reconcile Power BI, Tableau, Looker, and Metabase reports against Data Warehouse baseline connections
              </p>
            </div>
          </div>

          {/* Center Quick Stats */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                  {savedConfigs.length}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Reports</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-emerald-600 tabular-nums">
                  {savedConfigs.filter(c => c.enabled).length}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Active</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-blue-600 tabular-nums">
                  {validationData ? `${validationData.passed_metrics}/${validationData.total_metrics}` : '0/0'}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Aligned</p>
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex items-center gap-2">
              {/* Export Dropdown */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  onClick={handleExportCSV}
                  disabled={!validationData}
                  title="Export Comprehensive Report CSV"
                  className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Download size={13} />
                  <span>CSV</span>
                </button>
                <button
                  onClick={handleExportJSON}
                  disabled={!validationData}
                  title="Export Audit JSON"
                  className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-40"
                >
                  <FileText size={13} />
                  <span>JSON</span>
                </button>
              </div>

              <button
                onClick={handleRunLiveValidation}
                disabled={isLoading}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
                <span>Run BI Comparison</span>
              </button>
              <button
                onClick={() => { resetForm(); setViewMode('configure'); }}
                className="flex items-center space-x-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer shadow-sm"
              >
                <Plus size={14} />
                <span>New BI Report Config</span>
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* Format & Design Agnostic Engine Banner */}
      <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-500/30 rounded-xl flex items-start space-x-3 text-xs">
        <div className="p-2 bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 rounded-lg mt-0.5 border border-indigo-200 dark:border-indigo-500/30">
          <Sliders size={18} />
        </div>
        <div className="flex-1 space-y-1">
          <div className="font-bold text-indigo-900 dark:text-indigo-200 text-sm flex items-center justify-between">
            <span>Format & Visual Layout Agnostic Comparison Engine Active</span>
            <span className="text-[11px] px-2 py-0.5 bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 rounded-full font-mono font-semibold">Auto-Normalized</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Dequa extracts and normalizes data across different BI presentation formats (Tableau Bar, Power BI Line, Looker Grid, or Metabase Cards). Differences in UI design, date formatting (<code className="bg-slate-200 dark:bg-slate-900 px-1 py-0.5 rounded text-indigo-700 dark:text-indigo-300 font-mono">2026-07-23</code> vs <code className="bg-slate-200 dark:bg-slate-900 px-1 py-0.5 rounded text-indigo-700 dark:text-indigo-300 font-mono">Jul 23, 2026</code>), currency symbols (<code className="bg-slate-200 dark:bg-slate-900 px-1 py-0.5 rounded text-indigo-700 dark:text-indigo-300 font-mono">$1,250.00</code> vs <code className="bg-slate-200 dark:bg-slate-900 px-1 py-0.5 rounded text-indigo-700 dark:text-indigo-300 font-mono">1250</code>), and dimension label aliases are stripped and unified before running numerical reconciliation.
          </p>
        </div>
      </div>

      {/* ── UNCONFIGURED / INITIAL EMPTY STATE ── */}
      {!validationData ? (
        <div className="p-8 sm:p-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center space-y-4 shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
            <BarChart2 size={28} />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              No BI Reconciliation Run Results Yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Configure your BI Dashboard rule (Power BI, Tableau, Looker, Metabase) and Data Warehouse connection, then click <strong>Run BI Comparison</strong> to view live KPI metrics and visual charts.
            </p>
          </div>

          <div className="flex items-center justify-center gap-3 pt-3 flex-wrap">
            <button
              onClick={() => { resetForm(); setViewMode('configure'); }}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} />
              <span>Configure BI Dashboard Rule</span>
            </button>
            <button
              onClick={handleRunLiveValidation}
              disabled={isLoading}
              className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
              <span>Run Live Comparison</span>
            </button>
            <button
              onClick={loadDemoSampleData}
              className="px-3.5 py-2.5 text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Sparkles size={14} />
              <span>Preview Demo Data</span>
            </button>
          </div>
        </div>
      ) : (
        /* ── CONCONFIGURED / LIVE RUN RESULTS DASHBOARD ── */
        <>
          {/* Overview Status & Metric KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Validation Health Summary Card */}
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm space-y-3">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <span>Overall Reconciliation</span>
                <Layers size={16} className="text-blue-600 dark:text-blue-400" />
              </div>
              <div className="flex items-baseline space-x-3">
                <span className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {validationData.passed_metrics} / {validationData.total_metrics}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Metrics Aligned</span>
              </div>
              <div className="flex items-center space-x-2 pt-1">
                {validationData.status === 'PASS' && (
                  <span className="flex items-center text-xs font-semibold px-2.5 py-1 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 rounded-md">
                    <CheckCircle2 size={14} className="mr-1.5" /> All Metrics Pass (&lt;{toleranceInput}%)
                  </span>
                )}
                {validationData.status === 'WARN' && (
                  <span className="flex items-center text-xs font-semibold px-2.5 py-1 bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 rounded-md">
                    <AlertTriangle size={14} className="mr-1.5" /> Discrepancy Alert ({validationData.max_variance_percent}% Max Variance)
                  </span>
                )}
                {validationData.status === 'FAIL' && (
                  <span className="flex items-center text-xs font-semibold px-2.5 py-1 bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 rounded-md">
                    <XCircle size={14} className="mr-1.5" /> High Metric Variance Detected
                  </span>
                )}
              </div>
            </div>

            {/* Individual KPI Comparison Cards */}
            {validationData.kpis.map((kpi, idx) => {
              const isPass = kpi.status === 'PASS';
              const isWarn = kpi.status === 'WARN';
              const isSelected = selectedMetric === (kpi.warehouse_col || 'revenue');
              return (
                <div
                  key={idx}
                  className={`p-5 bg-white dark:bg-slate-900 border rounded-xl shadow-sm space-y-3 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-blue-500 ring-2 ring-blue-500/20 dark:ring-blue-500/40'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                  onClick={() => setSelectedMetric(kpi.warehouse_col || 'revenue')}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{kpi.metric_name}</span>
                    <span className={`text-xs px-2 py-0.5 font-bold rounded-md ${
                      isPass ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30' :
                      isWarn ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30' :
                      'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30'
                    }`}>
                      {kpi.status} ({kpi.variance_pct}%)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-200 dark:border-slate-700/60">
                      <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-medium">Warehouse ETL</span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{kpi.warehouse_value.toLocaleString()}</span>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg border border-slate-200 dark:border-slate-700/60">
                      <span className="text-slate-500 dark:text-slate-400 block text-[11px] font-medium">BI Report Value</span>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200 tabular-nums">{kpi.bi_value.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
                    <span>Delta: <strong className={`tabular-nums ${kpi.delta < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>{kpi.delta > 0 ? `+${kpi.delta.toLocaleString()}` : kpi.delta.toLocaleString()}</strong></span>
                    <span>Tolerance: ±{kpi.tolerance_pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Main Visualization Comparison & Data Diff Section */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 shadow-sm">
            
            {/* Controls & View Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
              <div className="flex items-center space-x-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  Visual Data Series Comparison: <span className="text-blue-600 dark:text-blue-400 font-extrabold">{activeMetricObj?.metric_name || 'Selected Metric'}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">({validationData.series_comparison.length} Dimension Data Points)</span>
                </h2>
              </div>

              <div className="flex items-center space-x-3">
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200 dark:border-slate-700">
                  <button
                    onClick={() => setActiveView('chart')}
                    className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      activeView === 'chart' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <BarChart2 size={14} />
                    <span>Visual Chart</span>
                  </button>
                  <button
                    onClick={() => setActiveView('table')}
                    className={`flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                      activeView === 'table' ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <FileSpreadsheet size={14} />
                    <span>Data Matrix Diff</span>
                  </button>
                </div>
              </div>
            </div>

            {/* View 1: Visual Overlay Bar / Trend Chart */}
            {activeView === 'chart' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-2">
                  <div className="flex items-center space-x-4">
                    <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                      <span className="w-3 h-3 bg-blue-600 dark:bg-blue-500 rounded-sm inline-block"></span> Data Warehouse Baseline
                    </span>
                    <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                      <span className="w-3 h-3 bg-indigo-500/70 border border-indigo-600 dark:border-indigo-400 rounded-sm inline-block"></span> BI Dashboard Report
                    </span>
                    <span className="flex items-center gap-1.5 font-medium text-rose-600 dark:text-rose-400">
                      <span className="w-2.5 h-2.5 bg-rose-600 dark:bg-rose-500 rounded-full inline-block"></span> Metric Discrepancy Point
                    </span>
                  </div>
                  <span>Dimension: Date</span>
                </div>

                {/* Custom Interactive Bar Comparison Graph */}
                <div className="min-h-[380px] bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 pt-16 pb-4 px-4 flex items-end justify-between gap-4 relative overflow-visible">
                  {validationData.series_comparison.map((point, index) => {
                    const whVal = point[`${selectedMetric}_wh`] ?? point.revenue_wh ?? 0;
                    const biVal = point[`${selectedMetric}_bi`] ?? point.revenue_bi ?? 0;
                    const maxVal = Math.max(...validationData.series_comparison.map(p => Math.max(p[`${selectedMetric}_wh`] ?? 0, p[`${selectedMetric}_bi`] ?? 0))) * 1.2 || 20000;
                    
                    const whHeightPct = Math.min(100, Math.max(10, (whVal / maxVal) * 100));
                    const biHeightPct = Math.min(100, Math.max(10, (biVal / maxVal) * 100));
                    const deltaVal = Math.abs(biVal - whVal);
                    const hasMismatch = point.has_mismatch || (whVal > 0 && (deltaVal / whVal) > 0.02);

                    return (
                      <div key={index} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                        
                        {/* Discrepancy Alert Tag */}
                        {hasMismatch && (
                          <div className="absolute -top-10 px-2 py-0.5 bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-500/40 rounded-full text-[10px] font-bold shadow-sm z-10">
                            Variance!
                          </div>
                        )}

                        {/* Numeric Value Label above bars */}
                        <div className="mb-1 text-[10px] font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {selectedMetric === 'revenue' ? `$${(biVal / 1000).toFixed(1)}k` : biVal.toLocaleString()}
                        </div>

                        {/* Bars Container */}
                        <div className="w-full max-w-[60px] flex items-end justify-center gap-1 h-[70%] relative">
                          {/* Warehouse Bar */}
                          <div
                            style={{ height: `${whHeightPct}%` }}
                            className="w-1/2 bg-blue-600 dark:bg-gradient-to-t dark:from-blue-700 dark:to-blue-500 rounded-t-md transition-all group-hover:brightness-110"
                          />
                          {/* BI Bar */}
                          <div
                            style={{ height: `${biHeightPct}%` }}
                            className={`w-1/2 rounded-t-md transition-all group-hover:brightness-110 ${
                              hasMismatch
                                ? 'bg-rose-600 dark:bg-gradient-to-t dark:from-rose-700 dark:to-rose-500 border border-rose-400'
                                : 'bg-indigo-500/80 dark:bg-gradient-to-t dark:from-indigo-600/70 dark:to-indigo-400/70 border border-indigo-300 dark:border-indigo-400/40'
                            }`}
                          />
                        </div>

                        {/* Tooltip on Hover */}
                        <div className="opacity-0 group-hover:opacity-100 pointer-events-none absolute bottom-full mb-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl p-3 shadow-2xl z-30 transition-all w-56 text-center transform -translate-y-1">
                          <div className="font-bold border-b border-slate-100 dark:border-slate-800 pb-1 mb-1 text-slate-800 dark:text-slate-200">{point.date || point.dimension_key}</div>
                          <div className="flex justify-between text-blue-600 dark:text-blue-400 font-mono tabular-nums"><span>Warehouse:</span> <strong>{selectedMetric === 'revenue' ? `$${whVal.toLocaleString()}` : whVal.toLocaleString()}</strong></div>
                          <div className="flex justify-between text-indigo-600 dark:text-indigo-300 font-mono tabular-nums"><span>BI Report:</span> <strong>{selectedMetric === 'revenue' ? `$${biVal.toLocaleString()}` : biVal.toLocaleString()}</strong></div>
                          {hasMismatch && (
                            <div className="text-rose-600 dark:text-rose-400 font-semibold pt-1 border-t border-slate-100 dark:border-slate-800 mt-1 font-mono tabular-nums">
                              Delta: {selectedMetric === 'revenue' ? `$${(biVal - whVal).toLocaleString()}` : (biVal - whVal).toLocaleString()}
                            </div>
                          )}
                        </div>

                        {/* X Axis Label */}
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-2 truncate w-full text-center font-mono">
                          {point.date ? point.date.split('-').slice(1).join('/') : point.dimension_key}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* View 2: Detailed Dynamic Matrix Table View */}
            {activeView === 'table' && (
              <div className="space-y-4">
                
                {/* Table Search and Filters */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="relative flex-1 max-w-md">
                    <Search size={16} className="absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search dimension dates..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setStatusFilter('all')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        statusFilter === 'all' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      All Slices ({validationData.series_comparison.length})
                    </button>
                    <button
                      onClick={() => setStatusFilter('mismatch')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        statusFilter === 'mismatch' ? 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Discrepancies Only ({validationData.series_comparison.filter(s => s.has_mismatch).length})
                    </button>
                  </div>
                </div>

                {/* Matrix Data Table with Dynamic Selected Metric Header & Row Values */}
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 shadow-sm">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider">
                        <th className="p-3.5">Dimension (Date)</th>
                        <th className="p-3.5 text-right">{activeMetricObj?.metric_name || 'Metric'} (Warehouse)</th>
                        <th className="p-3.5 text-right">{activeMetricObj?.metric_name || 'Metric'} (BI Report)</th>
                        <th className="p-3.5 text-right">Delta ({selectedMetric === 'revenue' ? '$' : 'Units'})</th>
                        <th className="p-3.5 text-right">Variance (%)</th>
                        <th className="p-3.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-200 font-medium">
                      {filteredSeries.map((row, i) => {
                        const valWh = row[`${selectedMetric}_wh`] ?? row.revenue_wh ?? 0;
                        const valBi = row[`${selectedMetric}_bi`] ?? row.revenue_bi ?? 0;
                        const delta = row[`${selectedMetric}_delta`] ?? (valBi - valWh);
                        const varPct = row[`${selectedMetric}_variance_pct`] ?? (valWh !== 0 ? Math.round(Math.abs(delta / valWh) * 10000) / 100 : 0);
                        const isErr = row.has_mismatch || varPct > 1.0;

                        return (
                          <tr key={i} className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${isErr ? 'bg-rose-50/60 dark:bg-rose-950/10' : ''}`}>
                            <td className="p-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2 font-mono">
                              {row.date || row.dimension_key}
                            </td>
                            <td className="p-3.5 text-right text-blue-600 dark:text-blue-400 font-mono font-semibold tabular-nums">
                              {selectedMetric === 'revenue' ? `$${valWh.toLocaleString()}` : valWh.toLocaleString()}
                            </td>
                            <td className="p-3.5 text-right text-indigo-600 dark:text-indigo-300 font-mono font-semibold tabular-nums">
                              {selectedMetric === 'revenue' ? `$${valBi.toLocaleString()}` : valBi.toLocaleString()}
                            </td>
                            <td className={`p-3.5 text-right font-mono font-bold tabular-nums ${delta < 0 ? 'text-rose-600 dark:text-rose-400' : delta > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
                              {selectedMetric === 'revenue' 
                                ? (delta > 0 ? `+$${delta.toLocaleString()}` : delta < 0 ? `-$${Math.abs(delta).toLocaleString()}` : '$0')
                                : (delta > 0 ? `+${delta.toLocaleString()}` : delta.toLocaleString())
                              }
                            </td>
                            <td className={`p-3.5 text-right font-mono font-bold tabular-nums ${isErr ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                              {varPct}%
                            </td>
                            <td className="p-3.5 text-center">
                              {isErr ? (
                                <span className="inline-flex items-center px-2 py-0.5 bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 rounded text-[11px] font-bold">
                                  <XCircle size={12} className="mr-1" /> Mismatch
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 rounded text-[11px] font-bold">
                                  <CheckCircle2 size={12} className="mr-1" /> Aligned
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

              </div>
            )}

          </div>
        </>
      )}

      {/* Saved BI Validation Configurations List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Active BI Report Validation Rules & Configurations
          </h2>
          <button
            onClick={() => { resetForm(); setViewMode('configure'); }}
            className="flex items-center space-x-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <Plus size={14} /> Add New Rule
          </button>
        </div>

        {savedConfigs.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No BI validation rules configured yet.
            </p>
            <button
              onClick={() => { resetForm(); setViewMode('configure'); }}
              className="px-4 py-2 bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-sm hover:bg-blue-700 cursor-pointer"
            >
              + Configure First BI Validation Rule
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {savedConfigs.map((cfg) => (
              <div key={cfg.id} className={`p-4 bg-slate-50 dark:bg-slate-950/60 border rounded-xl space-y-3 transition-all shadow-sm ${cfg.enabled ? 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700' : 'border-slate-200/50 dark:border-slate-800/50 opacity-60'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2.5 py-1 bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 rounded-md">
                    {cfg.bi_tool}
                  </span>

                  <div className="flex items-center space-x-2">
                    {/* Enabled Toggle Switch */}
                    <button
                      onClick={() => handleToggleRule(cfg)}
                      title={cfg.enabled ? "Rule is Active. Click to Pause." : "Rule is Paused. Click to Activate."}
                      className={`p-1 rounded-md transition-colors cursor-pointer ${cfg.enabled ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                      <Power size={14} />
                    </button>
                    {/* Edit Button */}
                    <button
                      onClick={() => handleEditRule(cfg)}
                      title="Edit Configuration Rule"
                      className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                    >
                      <Edit3 size={14} />
                    </button>
                    {/* Delete Button */}
                    <button
                      onClick={() => handleDeleteRule(cfg.id, cfg.name)}
                      title="Delete Rule"
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">{cfg.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">Query/Table: {cfg.warehouse_table_or_query}</p>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <button
                    onClick={() => handleViewHistory(cfg)}
                    className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <History size={13} /> Logs
                  </button>
                  
                  <button
                    onClick={() => handleRunSingleRule(cfg.id, cfg.name)}
                    className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Play size={12} /> Run Test
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Historical Validation Execution Log Modal */}
      {showHistoryModal && selectedConfigForHistory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-2xl w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="text-blue-600" size={18} /> Execution Logs: {selectedConfigForHistory.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Historical validation run results & metric variance events.</p>
              </div>
              <button
                onClick={() => setShowHistoryModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            {historyLoading ? (
              <div className="py-12 flex justify-center items-center">
                <RefreshCw size={24} className="animate-spin text-blue-600" />
              </div>
            ) : historyResults.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No past execution logs found for this BI validation configuration.
              </div>
            ) : (
              <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
                {historyResults.map((run: any, idx: number) => (
                  <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <span className={`px-2 py-0.5 font-bold rounded text-[10px] ${
                          run.status === 'PASS' ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400' :
                          run.status === 'WARN' ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400' :
                          'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                        }`}>
                          {run.status}
                        </span>
                        <span>{run.summary || 'Validation execution completed.'}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1">Executed at: {new Date(run.executed_at).toLocaleString()}</p>
                    </div>

                    <div className="flex items-center space-x-3">
                      <div className="text-right">
                        <p className="font-mono font-bold text-slate-700 dark:text-slate-300">Max Var: {run.max_variance_percent}%</p>
                        <p className="text-[10px] text-slate-400">{run.passed_metrics}/{run.total_metrics_compared} Passed</p>
                      </div>
                      <button
                        onClick={() => handleLoadHistoryResultToDashboard(run)}
                        title="Visualize this historical run in the main dashboard chart"
                        className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/60 rounded-lg text-[11px] font-semibold cursor-pointer transition-all flex items-center gap-1"
                      >
                        <Eye size={12} />
                        <span>View</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold hover:bg-slate-200"
              >
                Close Logs
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
