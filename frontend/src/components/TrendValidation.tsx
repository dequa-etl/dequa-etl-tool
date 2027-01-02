import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { observabilityApi, apiService } from '../services/api';
import { toast } from '../utils/toast';
import { BarChart2, TrendingDown, Clock, Activity, Plus, Trash2, Mail, Database, Search, Check, X, CalendarClock, Play, Pause, Zap, CheckSquare, Square, PlayCircle, ArrowUpRight, ArrowDownRight, Minus, AlertTriangle, RefreshCw, Home, ChevronLeft, ChevronRight, Sliders, Edit3, CheckCircle2, ArrowUpDown, ChevronDown } from 'lucide-react';
import { List } from 'react-window';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

interface ObservabilityConfig {
  id: number;
  connection_id: number;
  table_name: string;
  enabled: boolean;
  trend_type: string;
  lookback_days: number;
  max_drop_percent: number;
  max_increase_percent?: number | null;
  email_recipients?: string[] | null;
  schedule_cron?: string | null;
  schedule_enabled?: boolean;
  next_run_at?: string | null;
  last_run_at?: string | null;
}

const FREQ_PRESETS = [
  { label: 'Hourly', cron: '0 * * * *' },
  { label: 'Daily', cron: '0 9 * * *' },
  { label: 'Weekly', cron: '0 9 * * 1' },
  { label: 'Custom', cron: '' },
] as const;

const DAY_OPTIONS = [
  { label: 'Mon', value: '1' }, { label: 'Tue', value: '2' }, { label: 'Wed', value: '3' },
  { label: 'Thu', value: '4' }, { label: 'Fri', value: '5' }, { label: 'Sat', value: '6' }, { label: 'Sun', value: '0' },
];

function describeCron(cron: string | null | undefined): string {
  if (!cron) return 'Not set';
  const parts = cron.split(' ');
  if (parts.length !== 5) return cron;
  const [min, hr, , , dow] = parts;
  const time = `${hr.padStart(2, '0')}:${min.padStart(2, '0')} UTC`;
  if (hr === '*') return 'Every hour';
  if (dow === '*') return `Daily at ${time}`;
  const dayName = DAY_OPTIONS.find(d => d.value === dow)?.label ?? dow;
  return `Weekly ${dayName} at ${time}`;
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const hrs = Math.round(abs / 3600000);
  const days = Math.round(abs / 86400000);
  const suffix = diff < 0 ? 'ago' : 'from now';
  if (mins < 2) return 'just now';
  if (hrs < 2) return `${mins}m ${suffix}`;
  if (days < 2) return `${hrs}h ${suffix}`;
  return `${days}d ${suffix}`;
}

const AvailableRow = ({ index, style, items, onToggle }: any) => {
  const table = items[index];
  return (
    <div style={style} className="pr-2 py-0.5">
      <div
        onClick={() => onToggle(table, true)}
        className="flex items-center justify-between px-3 py-1.5 h-full text-[13px] font-medium text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:text-blue-600 dark:hover:text-blue-400 rounded-md cursor-pointer group transition-colors border border-transparent hover:border-blue-100 dark:hover:border-blue-800/50"
      >
        <span className="truncate">{table}</span>
        <Plus size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </div>
  );
};

const SelectedRow = ({ index, style, items, onToggle }: any) => {
  const table = items[index];
  return (
    <div style={style} className="pr-2 py-0.5">
      <div
        onClick={() => onToggle(table, false)}
        className="flex items-center justify-between px-3 py-1.5 h-full text-[13px] font-medium text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-900/20 hover:text-rose-600 dark:hover:text-rose-400 rounded-md cursor-pointer group transition-colors border border-transparent hover:border-rose-100 dark:hover:border-rose-800/50"
      >
        <span className="truncate">{table}</span>
        <X size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
    </div>
  );
};

interface TrendValidationProps {
  environment?: string;
}

export default function TrendValidation({ environment }: TrendValidationProps = {}) {
  const currentUser = apiService.getCurrentUser();
  const [envRole, setEnvRole] = useState<string>('viewer');

  useEffect(() => {
    if (!currentUser) return;
    const isGlobalAdmin = ['superadmin', 'tenant_admin'].includes(currentUser.role?.toLowerCase() || '');
    if (isGlobalAdmin) {
      setEnvRole('admin');
      return;
    }
    apiService.getUserEnvironmentPermissions(currentUser.id).then(perms => {
      const activePerm = perms.find((p: any) => p.environment_id === Number(environment));
      if (activePerm) {
        setEnvRole(activePerm.role);
      } else {
        setEnvRole(currentUser.role === 'viewer' ? 'viewer' : 'none');
      }
    }).catch(() => {
      setEnvRole(currentUser.role === 'viewer' ? 'viewer' : 'none');
    });
  }, [environment, currentUser]);

  const canModify = currentUser?.role !== 'viewer' && ['engineer', 'admin'].includes(envRole);
  const [configs, setConfigs] = useState<ObservabilityConfig[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedLogs, setSelectedLogs] = useState<any[]>([]);
  const [activeConfigId, setActiveConfigId] = useState<number | null>(null);
  const [configSearchQuery, setConfigSearchQuery] = usePersistedState<string>('tv_search', '');
  const [runningNow, setRunningNow] = useState<number | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [creating, setCreating] = useState(false);
  const [summary, setSummary] = useState<any[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [availableTables, setAvailableTables] = useState<string[]>([]);
  const [selectedTables, setSelectedTables] = useState<Set<string>>(new Set());
  const [availableSearch, setAvailableSearch] = useState('');
  const [selectedSearch, setSelectedSearch] = useState('');

  // Scheduling form state for the "New Trend Check" drawer
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleFreq, setScheduleFreq] = useState<'Hourly' | 'Daily' | 'Weekly' | 'Custom'>('Daily');
  const [scheduleHour, setScheduleHour] = useState('09');
  const [scheduleMinute, setScheduleMinute] = useState('00');
  const [scheduleDow, setScheduleDow] = useState('1'); // Monday
  const [customCron, setCustomCron] = useState('');

  const [newConfig, setNewConfig] = useState({
    connection_id: 0,
    enabled: true,
    trend_type: 'daily',
    lookback_days: 7,
    max_drop_percent: 20.0,
    max_increase_percent: null as number | null,
    email_recipients: ''
  });

  // ── Individual edit state ──
  const [editingConfig, setEditingConfig] = useState<ObservabilityConfig | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    trend_type: 'daily',
    lookback_days: 7,
    max_drop_percent: 20.0,
    email_recipients: '',
    schedule_enabled: false,
    schedule_freq: 'Daily' as 'Hourly' | 'Daily' | 'Weekly' | 'Custom',
    schedule_hour: '09',
    schedule_minute: '00',
    schedule_dow: '1',
    custom_cron: ''
  });

  const editDerivedCron = useMemo(() => {
    if (!editForm.schedule_enabled) return null;
    if (editForm.schedule_freq === 'Hourly') return '0 * * * *';
    if (editForm.schedule_freq === 'Daily') return `${editForm.schedule_minute} ${editForm.schedule_hour} * * *`;
    if (editForm.schedule_freq === 'Weekly') return `${editForm.schedule_minute} ${editForm.schedule_hour} * * ${editForm.schedule_dow}`;
    return editForm.custom_cron.trim() || null;
  }, [editForm.schedule_enabled, editForm.schedule_freq, editForm.schedule_hour, editForm.schedule_minute, editForm.schedule_dow, editForm.custom_cron]);

  // ── Schema individual edit state ──
  const [editingSchemaConn, setEditingSchemaConn] = useState<any | null>(null);
  const [savingSchemaEdit, setSavingSchemaEdit] = useState(false);
  const [schemaEditForm, setSchemaEditForm] = useState({
    enabled: false,
    schedule_enabled: false,
    schedule_freq: 'Daily' as 'Hourly' | 'Daily' | 'Weekly' | 'Custom',
    schedule_hour: '09',
    schedule_minute: '00',
    schedule_dow: '1',
    custom_cron: '',
    email_recipients: ''
  });

  const schemaEditDerivedCron = useMemo(() => {
    if (!schemaEditForm.schedule_enabled) return null;
    if (schemaEditForm.schedule_freq === 'Hourly') return '0 * * * *';
    if (schemaEditForm.schedule_freq === 'Daily') return `${schemaEditForm.schedule_minute} ${schemaEditForm.schedule_hour} * * *`;
    if (schemaEditForm.schedule_freq === 'Weekly') return `${schemaEditForm.schedule_minute} ${schemaEditForm.schedule_hour} * * ${schemaEditForm.schedule_dow}`;
    return schemaEditForm.custom_cron.trim() || null;
  }, [schemaEditForm.schedule_enabled, schemaEditForm.schedule_freq, schemaEditForm.schedule_hour, schemaEditForm.schedule_minute, schemaEditForm.schedule_dow, schemaEditForm.custom_cron]);

  // ── Bulk edit state ──
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkConfig, setBulkConfig] = useState({ trend_type: 'daily', lookback_days: 7, max_drop_percent: 20.0, email_recipients: '' });
  const [applyAnomaly, setApplyAnomaly] = useState(false);
  const [applyNotifications, setApplyNotifications] = useState(false);
  const [applySchedule, setApplySchedule] = useState(false);
  const [bulkScheduleEnabled, setBulkScheduleEnabled] = useState(false);
  const [bulkScheduleFreq, setBulkScheduleFreq] = useState<'Hourly' | 'Daily' | 'Weekly' | 'Custom'>('Daily');
  const [bulkScheduleHour, setBulkScheduleHour] = useState('09');
  const [bulkScheduleMinute, setBulkScheduleMinute] = useState('00');
  const [bulkScheduleDow, setBulkScheduleDow] = useState('1');
  const [bulkCustomCron, setBulkCustomCron] = useState('');

  const derivedCron = useMemo(() => {
    if (!scheduleEnabled) return null;
    if (scheduleFreq === 'Hourly') return '0 * * * *';
    if (scheduleFreq === 'Daily') return `${scheduleMinute} ${scheduleHour} * * *`;
    if (scheduleFreq === 'Weekly') return `${scheduleMinute} ${scheduleHour} * * ${scheduleDow}`;
    return customCron.trim() || null;
  }, [scheduleEnabled, scheduleFreq, scheduleHour, scheduleMinute, scheduleDow, customCron]);

  const bulkDerivedCron = useMemo(() => {
    if (!bulkScheduleEnabled) return null;
    if (bulkScheduleFreq === 'Hourly') return '0 * * * *';
    if (bulkScheduleFreq === 'Daily') return `${bulkScheduleMinute} ${bulkScheduleHour} * * *`;
    if (bulkScheduleFreq === 'Weekly') return `${bulkScheduleMinute} ${bulkScheduleHour} * * ${bulkScheduleDow}`;
    return bulkCustomCron.trim() || null;
  }, [bulkScheduleEnabled, bulkScheduleFreq, bulkScheduleHour, bulkScheduleMinute, bulkScheduleDow, bulkCustomCron]);

  useEffect(() => {
    loadData();
    loadSummary();
    // Reset selection and drawer states to prevent leakage between environments
    setActiveConfigId(null);
    setSelectedConnectionId(0);
    setSelectedLogs([]);
    setSchemaConfig(null);
    setSchemaAlerts([]);
    setEditingConfig(null);
    setEditingSchemaConn(null);
    setSelectedIds(new Set());
  }, [environment]);

  useEffect(() => {
    if (newConfig.connection_id > 0) {
      apiService.getConnectionTables(newConfig.connection_id).then(tables => {
        setAvailableTables(tables);
        setSelectedTables(new Set());
      }).catch(err => {
        console.error(err);
        setAvailableTables([]);
        setSelectedTables(new Set());
      });
    } else {
      setAvailableTables([]);
      setSelectedTables(new Set());
    }
  }, [newConfig.connection_id]);

  const [activeTab, setActiveTab] = useState<'volume' | 'schema'>('volume');
  const [selectedConnectionId, setSelectedConnectionId] = useState<number>(0);
  const [schemaConfig, setSchemaConfig] = useState<any>(null);
  const [schemaConfigs, setSchemaConfigs] = useState<any[]>([]);
  const [schemaAlerts, setSchemaAlerts] = useState<any[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaRunning, setSchemaRunning] = useState(false);

  // Schema form state
  const [, setSchemaEnabled] = useState(false);
  const [, setSchemaScheduleEnabled] = useState(false);
  const [, setSchemaScheduleFreq] = useState<'Hourly' | 'Daily' | 'Weekly' | 'Custom'>('Daily');
  const [, setSchemaScheduleHour] = useState('09');
  const [, setSchemaScheduleMinute] = useState('00');
  const [, setSchemaScheduleDow] = useState('1');
  const [, setSchemaCustomCron] = useState('');

  // Schema email alerts
  const [, setSchemaEmailRecipients] = useState('');

  const loadSchemaData = useCallback(async (connId: number) => {
    if (!connId) return;
    setSchemaLoading(true);
    try {
      const [cfg, alerts] = await Promise.all([
        observabilityApi.getSchemaConfig(connId),
        observabilityApi.getSchemaAlerts(connId)
      ]);
      setSchemaConfig(cfg);
      setSchemaAlerts(alerts);

      setSchemaEnabled(cfg.enabled);
      setSchemaScheduleEnabled(cfg.schedule_enabled);
      setSchemaEmailRecipients(cfg.email_recipients ? cfg.email_recipients.join(', ') : '');
      
      if (cfg.schedule_cron) {
        const parts = cfg.schedule_cron.split(' ');
        if (parts.length === 5) {
          const [min, hr, , , dow] = parts;
          setSchemaScheduleMinute(min);
          setSchemaScheduleHour(hr);
          if (hr === '*') {
            setSchemaScheduleFreq('Hourly');
          } else if (dow === '*') {
            setSchemaScheduleFreq('Daily');
          } else {
            setSchemaScheduleFreq('Weekly');
            setSchemaScheduleDow(dow);
          }
          setSchemaCustomCron(cfg.schedule_cron);
        } else {
          setSchemaScheduleFreq('Custom');
          setSchemaCustomCron(cfg.schedule_cron);
        }
      }
    } catch (e) {
      console.error('Failed to load schema observability config:', e);
      toast.error('Failed to load schema configurations');
    } finally {
      setSchemaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedConnectionId > 0 && activeTab === 'schema') {
      loadSchemaData(selectedConnectionId);
    }
  }, [selectedConnectionId, activeTab, loadSchemaData]);

  useEffect(() => {
    if (connections.length > 0 && selectedConnectionId === 0) {
      setSelectedConnectionId(connections[0].id);
    }
  }, [connections, selectedConnectionId]);

  const handleRunSchemaNow = async () => {
    if (!schemaConfig) return;
    setSchemaRunning(true);
    try {
      await observabilityApi.runSchemaNow(schemaConfig.id);
      toast.success('Schema check triggered', 'Scanning database metadata for changes...');
      setTimeout(() => {
        loadSchemaData(selectedConnectionId);
      }, 3000);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to run schema check', e?.message || 'Unknown error');
    } finally {
      setSchemaRunning(false);
    }
  };

  const toggleSchemaEnabled = async (conn: any) => {
    try {
      const cfg = await observabilityApi.getSchemaConfig(conn.id);
      await observabilityApi.updateSchemaConfig(cfg.id, {
        enabled: !cfg.enabled,
        email_recipients: cfg.email_recipients || []
      });
      toast.success('Monitor updated', `${conn.name} Schema Drift Protection is now ${!cfg.enabled ? 'Enabled' : 'Disabled'}.`);
      loadData();
    } catch (err) {
      console.error(err);
      toast.error('Failed to toggle monitor.');
    }
  };

  const openSchemaEditDrawer = async (conn: any) => {
    try {
      const cfg = await observabilityApi.getSchemaConfig(conn.id);
      
      let freq: 'Hourly' | 'Daily' | 'Weekly' | 'Custom' = 'Daily';
      let hour = '09';
      let minute = '00';
      let dow = '1';
      let custom = '';

      if (cfg.schedule_cron) {
        const parts = cfg.schedule_cron.split(' ');
        if (cfg.schedule_cron === '0 * * * *') {
          freq = 'Hourly';
        } else if (parts.length === 5 && parts[2] === '*' && parts[3] === '*' && parts[4] === '*') {
          freq = 'Daily';
          minute = parts[0];
          hour = parts[1];
          dow = '*';
        } else if (parts.length === 5 && parts[2] === '*' && parts[3] === '*' && parts[4] !== '*') {
          freq = 'Weekly';
          minute = parts[0];
          hour = parts[1];
          dow = parts[4];
        } else {
          freq = 'Custom';
          custom = cfg.schedule_cron;
        }
      }

      setSchemaEditForm({
        enabled: cfg.enabled,
        schedule_enabled: cfg.schedule_enabled,
        schedule_freq: freq,
        schedule_hour: hour,
        schedule_minute: minute,
        schedule_dow: dow,
        custom_cron: custom,
        email_recipients: Array.isArray(cfg.email_recipients) ? cfg.email_recipients.join(', ') : ''
      });
      setEditingSchemaConn({ conn, cfg });
    } catch (err: any) {
      toast.error('Failed to load monitor config', err?.message || 'Server error occurred.');
    }
  };

  const handleSaveSchemaEdit = async () => {
    if (!editingSchemaConn) return;
    setSavingSchemaEdit(true);
    try {
      const { conn, cfg } = editingSchemaConn;
      const emailRecipients = schemaEditForm.email_recipients
        ? schemaEditForm.email_recipients.split(',').map((e: string) => e.trim()).filter(Boolean)
        : null;

      await observabilityApi.updateSchemaConfig(cfg.id, {
        enabled: schemaEditForm.enabled,
        email_recipients: emailRecipients
      });

      let cron: string | null = null;
      if (schemaEditForm.schedule_enabled) {
        if (schemaEditForm.schedule_freq === 'Hourly') cron = '0 * * * *';
        else if (schemaEditForm.schedule_freq === 'Daily') cron = `${schemaEditForm.schedule_minute} ${schemaEditForm.schedule_hour} * * *`;
        else if (schemaEditForm.schedule_freq === 'Weekly') cron = `${schemaEditForm.schedule_minute} ${schemaEditForm.schedule_hour} * * ${schemaEditForm.schedule_dow}`;
        else cron = schemaEditForm.custom_cron.trim() || null;
      }

      await observabilityApi.scheduleSchemaConfig(cfg.id, {
        schedule_cron: cron,
        schedule_enabled: schemaEditForm.schedule_enabled,
      });

      toast.success('Monitor updated', `Schema Drift settings for ${conn.name} have been updated.`);
      setEditingSchemaConn(null);
      loadData();
      if (selectedConnectionId === conn.id) {
        loadSchemaData(conn.id);
      }
    } catch (err: any) {
      toast.error('Failed to update monitor', err?.message || 'Server error occurred.');
    } finally {
      setSavingSchemaEdit(false);
    }
  };

  const handleRunSchemaNowWithConfig = async (config: any) => {
    setSchemaRunning(true);
    try {
      await observabilityApi.runSchemaNow(config.id);
      toast.success('Schema check triggered', 'Scanning database metadata for changes...');
      setTimeout(() => {
        loadSchemaData(config.connection_id);
      }, 3000);
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to run schema check', e?.message || 'Unknown error');
    } finally {
      setSchemaRunning(false);
    }
  };

  const handleRunAllSchema = async () => {
    const toRun = schemaConfigs.filter(c => c.enabled);
    if (!toRun.length) return;
    setRunningAll(true);
    try {
      await Promise.all(toRun.map(c => observabilityApi.runSchemaNow(c.id)));
      toast.success("Triggered all schema scans in backend.");
      setTimeout(() => {
        loadSchemaData(selectedConnectionId);
        loadData();
      }, 2500);
    } catch (err) {
      console.error(err);
      toast.error("Failed to run schema checks.");
    } finally {
      setRunningAll(false);
    }
  };

  const loadData = async () => {
    const [confResult, connResult, schemaConfigsResult] = await Promise.allSettled([
      observabilityApi.getConfigs(),
      apiService.getConnections(currentUser?.tenant_id ?? 1),
      observabilityApi.getSchemaConfigs(),
    ]);
    if (confResult.status === 'fulfilled') {
      setConfigs(Array.isArray(confResult.value) ? confResult.value : []);
    } else {
      console.error('Failed to load observability configs:', confResult.reason);
    }
    if (connResult.status === 'fulfilled') {
      setConnections(connResult.value ?? []);
    } else {
      console.error('Failed to load connections:', connResult.reason);
    }
    if (schemaConfigsResult.status === 'fulfilled') {
      setSchemaConfigs(Array.isArray(schemaConfigsResult.value) ? schemaConfigsResult.value : []);
    } else {
      console.error('Failed to load schema configs:', schemaConfigsResult.reason);
    }
  };

  const loadSummary = async () => {
    setSummaryLoading(true);
    try {
      const data = await observabilityApi.getSummary();
      setSummary(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Failed to load summary:', e);
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!newConfig.connection_id || selectedTables.size === 0) return;
    setCreating(true);
    try {
      const emailRecipients = newConfig.email_recipients
        ? newConfig.email_recipients.split(',').map((e: string) => e.trim()).filter(Boolean)
        : null;

      // Single batch request — all tables in one transaction, no SQLite lock contention
      const created: any[] = await observabilityApi.createConfigBatch({
        connection_id: newConfig.connection_id,
        table_names: Array.from(selectedTables),
        enabled: newConfig.enabled,
        trend_type: newConfig.trend_type,
        lookback_days: newConfig.lookback_days,
        max_drop_percent: newConfig.max_drop_percent,
        max_increase_percent: newConfig.max_increase_percent,
        email_recipients: emailRecipients,
      });

      if (!Array.isArray(created) || created.length === 0) {
        toast.error('Failed to create checks', 'Server returned an unexpected response.');
        return;
      }

      // Wire schedule sequentially to avoid lock contention
      if (scheduleEnabled && derivedCron) {
        for (const cfg of created) {
          await observabilityApi.scheduleConfig(cfg.id, {
            schedule_cron: derivedCron,
            schedule_enabled: true,
          });
        }
      }

      toast.success(
        `${created.length} check${created.length > 1 ? 's' : ''} created`,
        scheduleEnabled ? `Scheduled: ${derivedCron}` : 'Monitoring is now active.'
      );

      setShowCreate(false);
      setNewConfig(prev => ({ ...prev, connection_id: 0 }));
      setSelectedTables(new Set());
      setScheduleEnabled(false);
      setScheduleFreq('Daily');
      loadData();
    } catch (e: any) {
      toast.error('Failed to create checks', e?.message ?? 'Unknown error');
    } finally {
      setCreating(false);
    }
  };

  const handleRunNow = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setRunningNow(id);
    try {
      await observabilityApi.runNow(id);
      toast.success('Check triggered', 'Results will appear in ~2 seconds.');
      setTimeout(() => {
        loadData();
        loadSummary();
        if (activeConfigId === id) viewLogs(id);
      }, 2000);
    } catch (err: any) {
      toast.error('Run failed', err?.message ?? 'Unknown error');
    } finally {
      setRunningNow(null);
    }
  };

  const toggleSelect = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next;
    });
  };

  const handleRunAll = async () => {
    const toRun = configs.filter(c => c.enabled);
    if (!toRun.length) return;
    setRunningAll(true);
    try {
      await Promise.all(toRun.map(c => observabilityApi.runNow(c.id)));
      setTimeout(() => loadData(), 2500);
    } catch (err) {
      console.error(err);
      toast.error("Failed to run validation checks.");
    } finally {
      setRunningAll(false);
    }
  };

  const handleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(prev => {
        const next = new Set(prev);
        filteredConfigs.forEach(c => next.delete(c.id));
        return next;
      });
    } else {
      setSelectedIds(prev => {
        const next = new Set(prev);
        filteredConfigs.forEach(c => next.add(c.id));
        return next;
      });
    }
  };

  const openBulkEdit = () => {
    const firstId = [...selectedIds][0];
    const first = configs.find(c => c.id === firstId);
    if (first) {
      setBulkConfig({
        trend_type: first.trend_type,
        lookback_days: first.lookback_days,
        max_drop_percent: first.max_drop_percent,
        email_recipients: (first.email_recipients ?? []).join(', '),
      });
      if (first.schedule_cron) {
        const parts = first.schedule_cron.split(' ');
        if (parts.length === 5) {
          const [min, hr, , , dow] = parts;
          setBulkScheduleEnabled(first.schedule_enabled ?? false);
          if (hr === '*') { setBulkScheduleFreq('Hourly'); }
          else if (dow === '*') { setBulkScheduleFreq('Daily'); setBulkScheduleHour(hr); setBulkScheduleMinute(min); }
          else { setBulkScheduleFreq('Weekly'); setBulkScheduleHour(hr); setBulkScheduleMinute(min); setBulkScheduleDow(dow); }
        }
      } else {
        setBulkScheduleEnabled(false);
        setBulkScheduleFreq('Daily');
      }
    }
    setApplyAnomaly(false);
    setApplyNotifications(false);
    setApplySchedule(false);
    setShowBulkEdit(true);
  };

  const handleBulkEdit = async () => {
    if (!applyAnomaly && !applyNotifications && !applySchedule) {
      toast.error('Nothing to apply', 'Enable at least one section to apply changes.');
      return;
    }
    setBulkSaving(true);
    try {
      const ids = [...selectedIds];
      const configUpdates: any = {};
      if (applyAnomaly) {
        configUpdates.trend_type = bulkConfig.trend_type;
        configUpdates.lookback_days = bulkConfig.lookback_days;
        configUpdates.max_drop_percent = bulkConfig.max_drop_percent;
      }
      if (applyNotifications) {
        configUpdates.email_recipients = bulkConfig.email_recipients
          ? bulkConfig.email_recipients.split(',').map((e: string) => e.trim()).filter(Boolean)
          : null;
      }
      if (Object.keys(configUpdates).length > 0) {
        await Promise.all(ids.map(id => observabilityApi.updateConfig(id, configUpdates)));
      }
      if (applySchedule) {
        for (const id of ids) {
          await observabilityApi.scheduleConfig(id, {
            schedule_cron: bulkDerivedCron ?? '0 9 * * *',
            schedule_enabled: bulkScheduleEnabled,
          });
        }
      }
      toast.success(`${ids.length} check${ids.length > 1 ? 's' : ''} updated`);
      setShowBulkEdit(false);
      setSelectedIds(new Set());
      loadData();
    } catch (e: any) {
      toast.error('Bulk update failed', e?.message ?? 'Unknown error');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleRunSelected = async () => {
    if (!selectedIds.size) return;
    setRunningAll(true);
    try {
      await Promise.all([...selectedIds].map(id => observabilityApi.runNow(id)));
      setSelectedIds(new Set());
      setTimeout(() => loadData(), 2500);
    } catch (err) {
      console.error(err);
      toast.error("Failed to run selected checks.");
    } finally {
      setRunningAll(false);
    }
  };

  const handleToggleSchedule = async (e: React.MouseEvent, config: ObservabilityConfig) => {
    e.stopPropagation();
    if (!config.schedule_cron) return;
    try {
      await observabilityApi.scheduleConfig(config.id, {
        schedule_cron: config.schedule_cron,
        schedule_enabled: !config.schedule_enabled,
      });
      loadData();
    } catch (err) {
      console.error(err);
      toast.error("Failed to toggle schedule.");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await observabilityApi.deleteConfig(id);
      loadData();
      if (activeConfigId === id) {
        setActiveConfigId(null);
        setSelectedLogs([]);
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete validation check.");
    }
  };

  const openEditDrawer = (c: ObservabilityConfig) => {
    let freq: 'Hourly' | 'Daily' | 'Weekly' | 'Custom' = 'Daily';
    let hour = '09';
    let minute = '00';
    let dow = '1';
    let custom = '';

    if (c.schedule_cron) {
      const parts = c.schedule_cron.split(' ');
      if (c.schedule_cron === '0 * * * *') {
        freq = 'Hourly';
      } else if (parts.length === 5 && parts[2] === '*' && parts[3] === '*' && parts[4] === '*') {
        freq = 'Daily';
        minute = parts[0];
        hour = parts[1];
      } else if (parts.length === 5 && parts[2] === '*' && parts[3] === '*' && parts[4] !== '*') {
        freq = 'Weekly';
        minute = parts[0];
        hour = parts[1];
        dow = parts[4];
      } else {
        freq = 'Custom';
        custom = c.schedule_cron;
      }
    }

    setEditForm({
      trend_type: c.trend_type,
      lookback_days: c.lookback_days,
      max_drop_percent: c.max_drop_percent,
      email_recipients: Array.isArray(c.email_recipients) ? c.email_recipients.join(', ') : '',
      schedule_enabled: !!c.schedule_enabled,
      schedule_freq: freq,
      schedule_hour: hour,
      schedule_minute: minute,
      schedule_dow: dow,
      custom_cron: custom
    });
    setEditingConfig(c);
  };

  const handleSaveEdit = async () => {
    if (!editingConfig) return;
    setSavingEdit(true);
    try {
      const emailRecipients = editForm.email_recipients
        ? editForm.email_recipients.split(',').map((e: string) => e.trim()).filter(Boolean)
        : null;

      await observabilityApi.updateConfig(editingConfig.id, {
        trend_type: editForm.trend_type,
        lookback_days: editForm.lookback_days,
        max_drop_percent: editForm.max_drop_percent,
        email_recipients: emailRecipients,
      });

      let cron: string | null = null;
      if (editForm.schedule_enabled) {
        if (editForm.schedule_freq === 'Hourly') cron = '0 * * * *';
        else if (editForm.schedule_freq === 'Daily') cron = `${editForm.schedule_minute} ${editForm.schedule_hour} * * *`;
        else if (editForm.schedule_freq === 'Weekly') cron = `${editForm.schedule_minute} ${editForm.schedule_hour} * * ${editForm.schedule_dow}`;
        else cron = editForm.custom_cron.trim() || null;
      }

      await observabilityApi.scheduleConfig(editingConfig.id, {
        schedule_cron: cron,
        schedule_enabled: editForm.schedule_enabled,
      });

      toast.success('Check updated', `Trend monitor for ${editingConfig.table_name} has been successfully updated.`);
      setEditingConfig(null);
      loadData();
    } catch (err: any) {
      toast.error('Failed to update check', err?.message || 'Server error occurred.');
    } finally {
      setSavingEdit(false);
    }
  };

  const viewLogs = async (id: number) => {
    setActiveConfigId(id);
    try {
      const logs = await observabilityApi.getLogs(id);
      setSelectedLogs(logs.reverse());
    } catch (e) {
      console.error(e);
      toast.error("Failed to load validation logs.");
    }
  };

  const toggleEnabled = async (config: ObservabilityConfig) => {
    try {
      await observabilityApi.updateConfig(config.id, { enabled: !config.enabled });
      loadData();
    } catch (e) {
      console.error(e);
      toast.error("Failed to update check status.");
    }
  };

  const maxLogValue = selectedLogs.length > 0 ? Math.max(...selectedLogs.map(l => l.row_count)) : 1;

  const filteredAvailable = useMemo(() => {
    return availableTables
      .filter(t => !selectedTables.has(t))
      .filter(t => t.toLowerCase().includes(availableSearch.toLowerCase()));
  }, [availableTables, selectedTables, availableSearch]);

  const filteredSelected = useMemo(() => {
    return Array.from(selectedTables)
      .filter(t => t.toLowerCase().includes(selectedSearch.toLowerCase()));
  }, [selectedTables, selectedSearch]);

  const moveAllToSelected = () => {
    const newSet = new Set(selectedTables);
    filteredAvailable.forEach(t => newSet.add(t));
    setSelectedTables(newSet);
  };

  const moveAllToAvailable = () => {
    const newSet = new Set(selectedTables);
    filteredSelected.forEach(t => newSet.delete(t));
    setSelectedTables(newSet);
  };

  const toggleTable = useCallback((table: string, toSelected: boolean) => {
    setSelectedTables(prev => {
      const newSet = new Set(prev);
      if (toSelected) newSet.add(table);
      else newSet.delete(table);
      return newSet;
    });
  }, []);

  const activeChecks = configs.filter(c => c.enabled).length;
  const scheduledChecks = configs.filter(c => c.schedule_enabled).length;

  const filteredConfigs = useMemo(() => {
    const currentConnIds = new Set(connections.map(cn => cn.id));
    const envConfigs = configs.filter(c => currentConnIds.has(c.connection_id));
    return envConfigs.filter(c =>
      c.table_name.toLowerCase().includes(configSearchQuery.toLowerCase()) ||
      (connections.find(cn => cn.id === c.connection_id)?.name ?? '').toLowerCase().includes(configSearchQuery.toLowerCase())
    );
  }, [configs, connections, configSearchQuery]);

  const rawFilteredSummary = useMemo(() => {
    const currentConnIds = new Set(connections.map(cn => cn.id));
    return summary.filter(s => currentConnIds.has(s.connection_id));
  }, [summary, connections]);

  const [trendSortField, setTrendSortField] = useState<'table_name' | 'latest_count' | 'change_pct'>('table_name');
  const [trendSortDir, setTrendSortDir] = useState<'asc' | 'desc'>('asc');
  const [trendPage, setTrendPage] = useState<number>(1);
  const [trendPageSize, setTrendPageSize] = useState<number>(10);

  const handleTrendSort = (field: 'table_name' | 'latest_count' | 'change_pct') => {
    if (trendSortField === field) {
      setTrendSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setTrendSortField(field);
      setTrendSortDir('asc');
    }
  };

  const filteredSummary = useMemo(() => {
    return [...rawFilteredSummary].sort((a, b) => {
      const dir = trendSortDir === 'asc' ? 1 : -1;
      if (trendSortField === 'table_name') {
        return (a.table_name || '').localeCompare(b.table_name || '') * dir;
      }
      if (trendSortField === 'latest_count') {
        return ((a.latest_count ?? 0) - (b.latest_count ?? 0)) * dir;
      }
      if (trendSortField === 'change_pct') {
        return ((a.change_pct ?? 0) - (b.change_pct ?? 0)) * dir;
      }
      return 0;
    });
  }, [rawFilteredSummary, trendSortField, trendSortDir]);

  const pagedSummary = useMemo(() => {
    return filteredSummary.slice((trendPage - 1) * trendPageSize, trendPage * trendPageSize);
  }, [filteredSummary, trendPage, trendPageSize]);

  const allFilteredSelected = filteredConfigs.length > 0 && filteredConfigs.every(c => selectedIds.has(c.id));
  const someFilteredSelected = filteredConfigs.length > 0 && filteredConfigs.some(c => selectedIds.has(c.id)) && !allFilteredSelected;

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 rounded-xl shrink-0">
              {activeTab === 'volume' ? (
                <Activity size={18} className="text-white" />
              ) : (
                <Database size={18} className="text-white" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                {activeTab === 'volume' ? 'Trend & Volume Validation' : 'Schema Drift Protection'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeTab === 'volume'
                  ? 'Monitor row counts and alert on unusual drops or spikes'
                  : 'Scan database metadata and alert on table, column, or datatype changes'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Quick stats */}
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {activeTab === 'volume' ? configs.length : connections.length}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Total</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-emerald-600">
                  {activeTab === 'volume' ? activeChecks : schemaConfigs.filter(c => c.enabled).length}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Active</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-blue-600">
                  {activeTab === 'volume' ? scheduledChecks : schemaConfigs.filter(c => c.enabled && c.schedule_enabled).length}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Scheduled</p>
              </div>
            </div>
            
            {activeTab === 'volume' ? (
              <>
                <button
                  onClick={handleRunAll}
                  disabled={runningAll || !canModify || configs.filter(c => c.enabled).length === 0}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all disabled:opacity-50"
                  title="Run all enabled checks now"
                >
                  {runningAll ? <Activity size={15} className="animate-pulse" /> : <PlayCircle size={15} />} Run All
                </button>
                {canModify && (
                  <button
                    onClick={() => setShowCreate(true)}
                    className="bg-blue-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-500/20 flex items-center gap-2 transition-all active:scale-95"
                  >
                    <Plus size={15} /> New Check
                  </button>
                )}
              </>
            ) : (
              <button
                onClick={handleRunAllSchema}
                disabled={runningAll || !canModify || schemaConfigs.filter(c => c.enabled).length === 0}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200/60 dark:border-slate-700/50 bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-blue-300 hover:text-blue-600 transition-all disabled:opacity-50"
                title="Run all enabled schema checks now"
              >
                {runningAll ? <Activity size={15} className="animate-pulse" /> : <PlayCircle size={15} />} Run All Scans
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Flagship KPI Metrics Grid */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Monitored Tables"
          value={activeTab === 'volume' ? configs.length : connections.length}
          icon={Activity}
          variant="indigo"
          trend={{ value: 'Parity Monitored', direction: 'neutral' }}
          sparklineData={[10, 15, 20, 25, 30, configs.length || 35]}
        />
        <StandardMetricsCard
          label="Active Continuous Checks"
          value={activeTab === 'volume' ? activeChecks : schemaConfigs.filter(c => c.enabled).length}
          icon={CheckCircle2}
          variant="emerald"
          trend={{ value: 'Hourly / Daily Run', direction: 'up' }}
          sparklineData={[8, 12, 18, 22, 28, activeChecks || 30]}
        />
        <StandardMetricsCard
          label="Lookback Profiles"
          value={activeTab === 'volume' ? summary.length : schemaConfigs.length}
          icon={BarChart2}
          variant="cyan"
          trend={{ value: '30-Day Window', direction: 'neutral' }}
          sparklineData={[5, 10, 15, 20, 22, 25, summary.length || 28]}
        />
        <StandardMetricsCard
          label="Anomalies & Drifts"
          value={summary.filter((s: any) => s.change_pct !== null && s.change_pct < -s.max_drop_percent).length}
          icon={AlertTriangle}
          variant={summary.filter((s: any) => s.change_pct !== null && s.change_pct < -s.max_drop_percent).length > 0 ? 'rose' : 'emerald'}
          trend={{
            value: summary.filter((s: any) => s.change_pct !== null && s.change_pct < -s.max_drop_percent).length > 0 ? 'Action Needed' : 'Zero Drift',
            direction: summary.filter((s: any) => s.change_pct !== null && s.change_pct < -s.max_drop_percent).length > 0 ? 'down' : 'up'
          }}
          sparklineData={[3, 2, 4, 1, 2, 3, summary.filter((s: any) => s.change_pct !== null && s.change_pct < -s.max_drop_percent).length]}
        />
      </StandardKPIGrid>

      {/* ── Tab Switcher ── */}
      <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/50 rounded-xl w-fit shrink-0">
        <button
          onClick={() => setActiveTab('volume')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 ${
            activeTab === 'volume'
              ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Activity size={13} /> Row Count Trends
        </button>
        <button
          onClick={() => setActiveTab('schema')}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 ${
            activeTab === 'schema'
              ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Database size={13} /> Schema Drift Monitors
        </button>
      </div>

      {/* Slide-over Drawer for Editing */}
      {editingConfig && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity" onClick={() => setEditingConfig(null)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <Sliders size={18} />
                </div>
                <div>
                  <span className="block">Edit Trend Check</span>
                  <span className="block text-xs font-normal text-slate-500 dark:text-slate-400 mt-0.5 font-mono">{editingConfig.table_name}</span>
                </div>
              </h2>
              <button onClick={() => setEditingConfig(null)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Form Section 1: Anomaly Criteria */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">1. Anomaly Criteria</h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Trend Type</label>
                    <div className="relative">
                      <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select 
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                        value={editForm.trend_type}
                        onChange={(e) => setEditForm({...editForm, trend_type: e.target.value})}
                      >
                        <option value="daily">Daily Comparison</option>
                        <option value="weekly">Weekly Comparison</option>
                        <option value="monthly">Monthly Comparison</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5" title="Average across X days">Lookback Window (Days)</label>
                    <input 
                      type="number" 
                      min="1"
                      className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      value={editForm.lookback_days}
                      onChange={(e) => setEditForm({...editForm, lookback_days: parseInt(e.target.value) || 1})}
                    />
                  </div>
                </div>
                
                <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-100 dark:border-amber-800/50 rounded-xl p-4 flex items-start gap-3">
                  <TrendingDown className="text-amber-500 shrink-0 mt-0.5" size={16} />
                  <div>
                    <label className="block text-[13px] font-bold text-slate-800 dark:text-slate-200 mb-1">Max Acceptable Drop (%)</label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Alert when the row count drops below the historical average by this percentage.</p>
                    <div className="relative w-1/2">
                      <input 
                        type="number"
                        min="0"
                        step="0.1"
                        className="w-full pl-4 pr-8 py-2 bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/50 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono font-medium"
                        value={editForm.max_drop_percent}
                        onChange={(e) => setEditForm({...editForm, max_drop_percent: parseFloat(e.target.value) || 0})}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form Section 2: Notifications */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">2. Notifications</h3>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alert Emails (comma-separated)</label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      placeholder="alerts@company.com"
                      value={editForm.email_recipients}
                      onChange={(e) => setEditForm({...editForm, email_recipients: e.target.value})}
                    />
                  </div>
                </div>
              </div>

              {/* Form Section 3: Schedule */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
                  <CalendarClock size={14} className="text-blue-500" /> 3. Schedule
                </h3>

                {/* Enable toggle */}
                <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">Enable automatic schedule</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run this check on a recurring basis</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditForm(p => ({ ...p, schedule_enabled: !p.schedule_enabled }))}
                    className={`w-11 h-6 rounded-full relative shrink-0 self-center transition-all duration-300 border ${editForm.schedule_enabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}
                  >
                    <span className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full shadow transition-transform duration-300 ${editForm.schedule_enabled ? 'translate-x-[18px]' : ''}`} />
                  </button>
                </label>

                {editForm.schedule_enabled && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Frequency presets */}
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Frequency</label>
                      <div className="flex gap-2 flex-wrap">
                        {FREQ_PRESETS.map(p => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setEditForm(prev => ({ ...prev, schedule_freq: p.label as any }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${editForm.schedule_freq === p.label ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                          >{p.label}</button>
                        ))}
                      </div>
                    </div>

                    {/* Time picker — shown for Daily & Weekly */}
                    {(editForm.schedule_freq === 'Daily' || editForm.schedule_freq === 'Weekly') && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Hour (UTC)</label>
                          <select
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            value={editForm.schedule_hour}
                            onChange={e => setEditForm(p => ({ ...p, schedule_hour: e.target.value }))}
                          >
                            {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(h => (
                              <option key={h} value={h}>{h}:00</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Minute</label>
                          <select
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            value={editForm.schedule_minute}
                            onChange={e => setEditForm(p => ({ ...p, schedule_minute: e.target.value }))}
                          >
                            {['00', '15', '30', '45'].map(m => (
                              <option key={m} value={m}>:{m}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Day of week — shown for Weekly */}
                    {editForm.schedule_freq === 'Weekly' && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Day of week</label>
                        <div className="flex gap-1.5 flex-wrap">
                          {DAY_OPTIONS.map(d => (
                            <button
                              key={d.value}
                              type="button"
                              onClick={() => setEditForm(p => ({ ...p, schedule_dow: d.value }))}
                              className={`w-10 h-10 rounded-lg text-xs font-bold border transition-all ${editForm.schedule_dow === d.value ? 'bg-blue-500 text-white border-blue-600' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                            >{d.label}</button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Custom cron */}
                    {editForm.schedule_freq === 'Custom' && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Cron expression</label>
                        <input
                          type="text"
                          placeholder="e.g. 0 9 * * 1-5"
                          className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                          value={editForm.custom_cron}
                          onChange={e => setEditForm(p => ({ ...p, custom_cron: e.target.value }))}
                        />
                        <p className="text-xs text-slate-400 mt-1">Format: minute hour day month day-of-week</p>
                      </div>
                    )}

                    {/* Cron preview */}
                    {editDerivedCron && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-100 dark:border-blue-800/40">
                        <CalendarClock size={13} className="text-blue-500 shrink-0" />
                        <span className="text-xs font-medium text-blue-700 dark:text-blue-300">{describeCron(editDerivedCron)}</span>
                        <code className="ml-auto text-[10px] text-slate-400 font-mono">{editDerivedCron}</code>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3 shrink-0">
              <button onClick={() => setEditingConfig(null)} className="px-5 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Cancel</button>
              <button
                onClick={handleSaveEdit}
                disabled={savingEdit || !canModify}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm shadow-blue-500/20 active:scale-95 flex items-center gap-2"
              >
                {savingEdit ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                    Saving…
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Slide-over Drawer for Form */}
      {showCreate && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity" onClick={() => setShowCreate(false)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Activity size={18} />
                </div>
                Configure Trend Check
              </h2>
              <button onClick={() => setShowCreate(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Form Section 1 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">1. Data Source Selection</h3>
                
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Data Connection</label>
                  <div className="relative">
                    <Database size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select 
                      className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                      value={newConfig.connection_id}
                      onChange={(e) => setNewConfig({...newConfig, connection_id: parseInt(e.target.value)})}
                    >
                      <option value={0}>Select a connection...</option>
                      {connections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>

                {/* Dual Listbox for Table Selection */}
                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Tables to Monitor</label>
                  {newConfig.connection_id === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500 bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                      Please select a data connection above to load available tables.
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-4 h-[350px]">
                      {/* Available List */}
                      <div className="flex-1 flex flex-col border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                        <div className="p-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Available ({filteredAvailable.length})</span>
                          <button onClick={moveAllToSelected} disabled={filteredAvailable.length === 0} className="text-xs font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50 transition-colors">Select All</button>
                        </div>
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                          <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder="Search tables..." className="w-full pl-7 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:ring-1 focus:ring-blue-500 outline-none" value={availableSearch} onChange={(e) => setAvailableSearch(e.target.value)} />
                          </div>
                        </div>
                        <div className="flex-1 p-1">
                          {filteredAvailable.length > 0 ? (
                            <List style={{ height: 240, width: '100%' }} rowCount={filteredAvailable.length} rowHeight={36} rowComponent={AvailableRow} rowProps={{ items: filteredAvailable, onToggle: toggleTable }} />
                          ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400">No tables found</div>
                          )}
                        </div>
                      </div>
                      
                      {/* Selected List */}
                      <div className="flex-1 flex flex-col border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-sm">
                        <div className="p-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Selected ({filteredSelected.length})</span>
                          <button onClick={moveAllToAvailable} disabled={filteredSelected.length === 0} className="text-xs font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50 transition-colors">Clear All</button>
                        </div>
                        <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                          <div className="relative">
                            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder="Search selected..." className="w-full pl-7 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded focus:ring-1 focus:ring-blue-500 outline-none" value={selectedSearch} onChange={(e) => setSelectedSearch(e.target.value)} />
                          </div>
                        </div>
                        <div className="flex-1 p-1">
                          {filteredSelected.length > 0 ? (
                            <List style={{ height: 240, width: '100%' }} rowCount={filteredSelected.length} rowHeight={36} rowComponent={SelectedRow} rowProps={{ items: filteredSelected, onToggle: toggleTable }} />
                          ) : (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">Click tables from the left to select them</div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Form Section 2 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">2. Anomaly Criteria</h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Trend Type</label>
                    <div className="relative">
                      <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <select 
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                        value={newConfig.trend_type}
                        onChange={(e) => setNewConfig({...newConfig, trend_type: e.target.value})}
                      >
                        <option value="daily">Daily Comparison</option>
                        <option value="weekly">Weekly Comparison</option>
                        <option value="monthly">Monthly Comparison</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5" title="Average across X days">Lookback Window (Days)</label>
                    <input 
                      type="number" 
                      min="1"
                      className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      value={newConfig.lookback_days}
                      onChange={(e) => setNewConfig({...newConfig, lookback_days: parseInt(e.target.value)})}
                    />
                  </div>
                </div>
                
                <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/50 rounded-xl p-4 flex items-start gap-3">
                  <TrendingDown className="text-blue-500 shrink-0 mt-0.5" size={16} />
                  <div>
                    <label className="block text-[13px] font-bold text-slate-800 dark:text-slate-200 mb-1">Max Acceptable Drop (%)</label>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Alert when the row count drops below the historical average by this percentage.</p>
                    <div className="relative w-1/2">
                      <input 
                        type="number"
                        min="0"
                        step="0.1"
                        className="w-full pl-4 pr-8 py-2 bg-white dark:bg-slate-950 border border-blue-200 dark:border-blue-800/50 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono font-medium"
                        value={newConfig.max_drop_percent}
                        onChange={(e) => setNewConfig({...newConfig, max_drop_percent: parseFloat(e.target.value)})}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form Section 3 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">3. Notifications</h3>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alert Emails (comma-separated)</label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      placeholder="alerts@company.com"
                      value={newConfig.email_recipients}
                      onChange={(e) => setNewConfig({...newConfig, email_recipients: e.target.value})}
                    />
                  </div>
                </div>
              </div>

              {/* Form Section 4: Schedule */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
                  <CalendarClock size={14} className="text-blue-500" /> 4. Schedule
                </h3>

                {/* Enable toggle */}
                <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">Enable automatic schedule</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run this check on a recurring basis</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScheduleEnabled(v => !v)}
                    className={`w-11 h-6 rounded-full relative shrink-0 self-center transition-all duration-300 border ${scheduleEnabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}
                  >
                    <span className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full shadow transition-transform duration-300 ${scheduleEnabled ? 'translate-x-[18px]' : ''}`} />
                  </button>
                </label>

                {scheduleEnabled && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Frequency presets */}
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Frequency</label>
                      <div className="flex gap-2 flex-wrap">
                        {FREQ_PRESETS.map(p => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setScheduleFreq(p.label as any)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${scheduleFreq === p.label ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                          >{p.label}</button>
                        ))}
                      </div>
                    </div>

                    {/* Time picker — shown for Daily & Weekly */}
                    {(scheduleFreq === 'Daily' || scheduleFreq === 'Weekly') && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Hour (UTC)</label>
                          <select
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            value={scheduleHour}
                            onChange={e => setScheduleHour(e.target.value)}
                          >
                            {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(h => (
                              <option key={h} value={h}>{h}:00</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Minute</label>
                          <select
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            value={scheduleMinute}
                            onChange={e => setScheduleMinute(e.target.value)}
                          >
                            {['00', '15', '30', '45'].map(m => (
                              <option key={m} value={m}>:{m}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Day of week — shown for Weekly */}
                    {scheduleFreq === 'Weekly' && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Day of week</label>
                        <div className="flex gap-1.5 flex-wrap">
                          {DAY_OPTIONS.map(d => (
                            <button
                              key={d.value}
                              type="button"
                              onClick={() => setScheduleDow(d.value)}
                              className={`w-10 h-10 rounded-lg text-xs font-bold border transition-all ${scheduleDow === d.value ? 'bg-blue-500 text-white border-blue-600' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                            >{d.label}</button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Custom cron */}
                    {scheduleFreq === 'Custom' && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Cron expression</label>
                        <input
                          type="text"
                          placeholder="e.g. 0 9 * * 1-5"
                          className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                          value={customCron}
                          onChange={e => setCustomCron(e.target.value)}
                        />
                        <p className="text-xs text-slate-400 mt-1">Format: minute hour day month day-of-week</p>
                      </div>
                    )}

                    {/* Cron preview */}
                    {derivedCron && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-100 dark:border-blue-800/40">
                        <CalendarClock size={13} className="text-blue-500 shrink-0" />
                        <span className="text-xs font-medium text-blue-700 dark:text-blue-300">{describeCron(derivedCron)}</span>
                        <code className="ml-auto text-[10px] text-slate-400 font-mono">{derivedCron}</code>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3 shrink-0">
              <button onClick={() => setShowCreate(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Cancel</button>
              <button
                onClick={handleCreate}
                disabled={selectedTables.size === 0 || creating}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm shadow-blue-500/20 active:scale-95 flex items-center gap-2"
              >
                {creating ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                    Creating…
                  </>
                ) : (
                  <>Create Check {selectedTables.size > 0 && <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs">{selectedTables.size}</span>}</>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Bulk Edit Drawer ── */}
      {showBulkEdit && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm" onClick={() => setShowBulkEdit(false)} />
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-violet-50 dark:bg-violet-900/30 flex items-center justify-center text-violet-600 dark:text-violet-400">
                  <Sliders size={16} />
                </div>
                Bulk Edit
                <span className="ml-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-xs font-bold">{selectedIds.size} checks</span>
              </h2>
              <button onClick={() => setShowBulkEdit(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl px-3 py-2.5 border border-slate-200 dark:border-slate-700">
                Enable each section to apply those changes to all <strong>{selectedIds.size}</strong> selected checks. Sections left unchecked will not be modified.
              </p>

              {/* ── Section 2: Anomaly Criteria ── */}
              <div className="space-y-4">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <button type="button" onClick={() => setApplyAnomaly(v => !v)} className="shrink-0">
                    {applyAnomaly ? <CheckSquare size={17} className="text-blue-500" /> : <Square size={17} className="text-slate-400" />}
                  </button>
                  <h3 className={`text-sm font-bold border-b pb-1 flex-1 ${applyAnomaly ? 'text-slate-900 dark:text-white border-slate-200 dark:border-slate-700' : 'text-slate-400 dark:text-slate-500 border-transparent'}`}>
                    2. Anomaly Criteria
                  </h3>
                </label>
                {applyAnomaly && (
                  <div className="space-y-4 pl-7 animate-in fade-in duration-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Trend Type</label>
                        <div className="relative">
                          <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <select
                            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                            value={bulkConfig.trend_type}
                            onChange={e => setBulkConfig(p => ({ ...p, trend_type: e.target.value }))}
                          >
                            <option value="daily">Daily Comparison</option>
                            <option value="weekly">Weekly Comparison</option>
                            <option value="monthly">Monthly Comparison</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Lookback Window (Days)</label>
                        <input
                          type="number" min="1"
                          className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                          value={bulkConfig.lookback_days}
                          onChange={e => setBulkConfig(p => ({ ...p, lookback_days: parseInt(e.target.value) || 1 }))}
                        />
                      </div>
                    </div>
                    <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-800/50 rounded-xl p-4 flex items-start gap-3">
                      <TrendingDown className="text-blue-500 shrink-0 mt-0.5" size={16} />
                      <div className="flex-1">
                        <label className="block text-[13px] font-bold text-slate-800 dark:text-slate-200 mb-1">Max Acceptable Drop (%)</label>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Alert when row count drops below historical average by this %.</p>
                        <div className="relative w-1/2">
                          <input
                            type="number" min="0" step="0.1"
                            className="w-full pl-4 pr-8 py-2 bg-white dark:bg-slate-950 border border-blue-200 dark:border-blue-800/50 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono font-medium"
                            value={bulkConfig.max_drop_percent}
                            onChange={e => setBulkConfig(p => ({ ...p, max_drop_percent: parseFloat(e.target.value) || 0 }))}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* ── Section 3: Notifications ── */}
              <div className="space-y-4">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <button type="button" onClick={() => setApplyNotifications(v => !v)} className="shrink-0">
                    {applyNotifications ? <CheckSquare size={17} className="text-blue-500" /> : <Square size={17} className="text-slate-400" />}
                  </button>
                  <h3 className={`text-sm font-bold border-b pb-1 flex-1 ${applyNotifications ? 'text-slate-900 dark:text-white border-slate-200 dark:border-slate-700' : 'text-slate-400 dark:text-slate-500 border-transparent'}`}>
                    3. Notifications
                  </h3>
                </label>
                {applyNotifications && (
                  <div className="pl-7 animate-in fade-in duration-200">
                    <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alert Emails (comma-separated)</label>
                    <div className="relative">
                      <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                        placeholder="alerts@company.com, ops@company.com"
                        value={bulkConfig.email_recipients}
                        onChange={e => setBulkConfig(p => ({ ...p, email_recipients: e.target.value }))}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* ── Section 4: Schedule ── */}
              <div className="space-y-4">
                <label className="flex items-center gap-3 cursor-pointer select-none">
                  <button type="button" onClick={() => setApplySchedule(v => !v)} className="shrink-0">
                    {applySchedule ? <CheckSquare size={17} className="text-blue-500" /> : <Square size={17} className="text-slate-400" />}
                  </button>
                  <h3 className={`text-sm font-bold border-b pb-1 flex-1 flex items-center gap-2 ${applySchedule ? 'text-slate-900 dark:text-white border-slate-200 dark:border-slate-700' : 'text-slate-400 dark:text-slate-500 border-transparent'}`}>
                    <CalendarClock size={13} className={applySchedule ? 'text-blue-500' : 'text-slate-400'} /> 4. Schedule
                  </h3>
                </label>
                {applySchedule && (
                  <div className="space-y-4 pl-7 animate-in fade-in duration-200">
                    <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                      <div>
                        <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">Enable automatic schedule</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run on a recurring basis</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBulkScheduleEnabled(v => !v)}
                        className={`w-11 h-6 rounded-full relative shrink-0 transition-all duration-300 border ${bulkScheduleEnabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}
                      >
                        <span className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full shadow transition-transform duration-300 ${bulkScheduleEnabled ? 'translate-x-[18px]' : ''}`} />
                      </button>
                    </label>
                    {bulkScheduleEnabled && (
                      <div className="space-y-4 animate-in fade-in duration-200">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Frequency</label>
                          <div className="flex gap-2 flex-wrap">
                            {FREQ_PRESETS.map(p => (
                              <button key={p.label} type="button" onClick={() => setBulkScheduleFreq(p.label as any)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${bulkScheduleFreq === p.label ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                              >{p.label}</button>
                            ))}
                          </div>
                        </div>
                        {(bulkScheduleFreq === 'Daily' || bulkScheduleFreq === 'Weekly') && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Hour (UTC)</label>
                              <select className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                value={bulkScheduleHour} onChange={e => setBulkScheduleHour(e.target.value)}>
                                {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(h => <option key={h} value={h}>{h}:00</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Minute</label>
                              <select className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                                value={bulkScheduleMinute} onChange={e => setBulkScheduleMinute(e.target.value)}>
                                {['00', '15', '30', '45'].map(m => <option key={m} value={m}>:{m}</option>)}
                              </select>
                            </div>
                          </div>
                        )}
                        {bulkScheduleFreq === 'Weekly' && (
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Day of week</label>
                            <div className="flex gap-1.5 flex-wrap">
                              {DAY_OPTIONS.map(d => (
                                <button key={d.value} type="button" onClick={() => setBulkScheduleDow(d.value)}
                                  className={`w-10 h-10 rounded-lg text-xs font-bold border transition-all ${bulkScheduleDow === d.value ? 'bg-blue-500 text-white border-blue-600' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                                >{d.label}</button>
                              ))}
                            </div>
                          </div>
                        )}
                        {bulkScheduleFreq === 'Custom' && (
                          <div>
                            <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Cron expression</label>
                            <input type="text" placeholder="e.g. 0 9 * * 1-5"
                              className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                              value={bulkCustomCron} onChange={e => setBulkCustomCron(e.target.value)} />
                            <p className="text-xs text-slate-400 mt-1">Format: minute hour day month day-of-week</p>
                          </div>
                        )}
                        {bulkDerivedCron && (
                          <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-100 dark:border-blue-800/40">
                            <CalendarClock size={13} className="text-blue-500 shrink-0" />
                            <span className="text-xs font-medium text-blue-700 dark:text-blue-300">{describeCron(bulkDerivedCron)}</span>
                            <code className="ml-auto text-[10px] text-slate-400 font-mono">{bulkDerivedCron}</code>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3 shrink-0">
              <button onClick={() => setShowBulkEdit(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Cancel</button>
              <button
                onClick={handleBulkEdit}
                disabled={bulkSaving || (!applyAnomaly && !applyNotifications && !applySchedule)}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm shadow-blue-500/20 active:scale-95 flex items-center gap-2"
              >
                {bulkSaving ? (
                  <><svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg> Saving…</>
                ) : (
                  <><Sliders size={14} /> Apply to {selectedIds.size} check{selectedIds.size !== 1 ? 's' : ''}</>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Main Content Grid */}
      {activeTab === 'volume' ? (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* ── Left: Checks list ── */}
        <div className="col-span-1 flex flex-col" style={{ height: 'calc(100vh - 220px)' }}>
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col h-full overflow-hidden">
            {/* Column header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                {/* Select All checkbox */}
                <button
                  onClick={handleSelectAll}
                  title={allFilteredSelected ? 'Deselect all' : 'Select all'}
                  className="shrink-0 text-slate-400 hover:text-blue-500 transition-colors"
                >
                  {allFilteredSelected
                    ? <CheckSquare size={14} className="text-blue-500" />
                    : someFilteredSelected
                      ? <CheckSquare size={14} className="text-blue-300" />
                      : <Square size={14} />}
                </button>
                <h2 className="font-bold text-slate-700 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-blue-500" /> Checks
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-[10px] font-bold">{configs.length}</span>
                </h2>
              </div>
              <div className="relative">
                <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search…"
                  className="w-32 pl-7 pr-3 py-1.5 text-[11px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-blue-500 outline-none placeholder-slate-400"
                  value={configSearchQuery}
                  onChange={(e) => setConfigSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Bulk action bar */}
            {selectedIds.size > 0 && (
              <div className="flex items-center justify-between px-3 py-2 bg-blue-600 shrink-0">
                <span className="text-xs font-semibold text-white">{selectedIds.size} selected</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSelectedIds(new Set())}
                    className="text-xs text-blue-200 hover:text-white transition-colors"
                  >
                    Clear
                  </button>
                  <button
                    onClick={openBulkEdit}
                    className="flex items-center gap-1.5 px-3 py-1 bg-white/20 hover:bg-white/30 text-white rounded-lg text-xs font-bold transition-all active:scale-95 border border-white/30"
                  >
                    <Sliders size={12} />
                    Bulk Edit
                  </button>
                  <button
                    onClick={handleRunSelected}
                    disabled={runningAll}
                    className="flex items-center gap-1.5 px-3 py-1 bg-white text-blue-700 rounded-lg text-xs font-bold hover:bg-blue-50 transition-all disabled:opacity-60 active:scale-95"
                  >
                    {runningAll ? <Activity size={12} className="animate-pulse" /> : <Play size={12} />}
                    Run Selected
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {configs.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 py-12 text-center">
                  <div className="h-12 w-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    <Activity className="text-slate-400" size={20} />
                  </div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">No trend checks yet.</p>
                  <button onClick={() => setShowCreate(true)} className="text-xs text-blue-600 hover:underline font-semibold">+ Create one</button>
                </div>
              ) : (() => {
                if (filteredConfigs.length === 0) return (
                  <div className="text-center py-10"><p className="text-sm text-slate-400">No results.</p></div>
                );
                return filteredConfigs.map(c => {
                  const connName = connections.find(cn => cn.id === c.connection_id)?.name ?? `Connection #${c.connection_id}`;
                  return (
                    <div
                      key={c.id}
                      onClick={() => viewLogs(c.id)}
                      className={`group relative rounded-xl cursor-pointer transition-all duration-200 border p-3.5 ${
                        runningNow === c.id
                          ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-400 dark:border-blue-600 ring-1 ring-blue-400/40 animate-pulse'
                          : selectedIds.has(c.id)
                            ? 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600 ring-1 ring-blue-400/30'
                            : activeConfigId === c.id
                              ? 'bg-slate-50/80 dark:bg-slate-800/60 border-blue-400 dark:border-blue-600 shadow-sm shadow-blue-500/10 ring-1 ring-blue-400/20'
                              : 'bg-white/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/60 hover:border-blue-300 dark:hover:border-blue-700/60 hover:bg-white/90 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        {/* Checkbox */}
                        <button
                          onClick={(e) => toggleSelect(e, c.id)}
                          className="shrink-0 mt-0.5 text-slate-300 dark:text-slate-600 hover:text-blue-500 dark:hover:text-blue-400 transition-colors"
                          title="Select for batch run"
                        >
                          {selectedIds.has(c.id)
                            ? <CheckSquare size={15} className="text-blue-500" />
                            : <Square size={15} className="opacity-0 group-hover:opacity-100 transition-opacity" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate leading-tight" title={c.table_name}>{c.table_name}</h3>
                            {runningNow === c.id && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-[9px] font-bold uppercase tracking-wide border border-blue-200 dark:border-blue-700/50 animate-pulse shrink-0">
                                <Activity size={8} className="animate-spin" /> Running
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <Database size={10} className="text-slate-400 shrink-0" />
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{connName}</span>
                          </div>
                        </div>
                        {/* Hover actions + toggle */}
                        <div className="flex items-center gap-1 shrink-0 mt-0.5">
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={(e) => handleRunNow(e, c.id)}
                              disabled={runningNow === c.id}
                              className="p-1 rounded-md text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors disabled:opacity-50"
                              title="Run now"
                            >
                              {runningNow === c.id ? <Activity size={12} className="animate-pulse" /> : <Play size={12} />}
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); openEditDrawer(c); }}
                              className="p-1 rounded-md text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
                              title="Edit"
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDelete(c.id); }}
                              className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                          {/* Enable/disable toggle */}
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleEnabled(c); }}
                            className={`w-9 h-5 rounded-full relative transition-all duration-300 shrink-0 border ${c.enabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600'}`}
                          >
                            <span className={`absolute top-[2px] left-[2px] bg-white w-3.5 h-3.5 rounded-full shadow-sm transition-transform duration-300 ${c.enabled ? 'translate-x-[14px]' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Tags row */}
                      <div className="flex flex-wrap gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium border border-slate-200 dark:border-slate-700">
                          <Clock size={9} /> {c.lookback_days}d
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 text-[10px] font-medium border border-rose-100 dark:border-rose-800/30">
                          <TrendingDown size={9} /> &gt;{c.max_drop_percent}%
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-medium border border-slate-200 dark:border-slate-700 capitalize">
                          {c.trend_type}
                        </span>
                        {c.schedule_cron && (
                          <span
                            onClick={(e) => handleToggleSchedule(e, c)}
                            title={c.schedule_enabled ? 'Click to pause' : 'Click to enable'}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                              c.schedule_enabled
                                ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40 hover:bg-emerald-100'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 line-through'
                            }`}
                          >
                            {c.schedule_enabled ? <CalendarClock size={9} /> : <Pause size={9} />}
                            {describeCron(c.schedule_cron)}
                          </span>
                        )}
                      </div>

                      {/* Next / Last run */}
                      {(c.next_run_at || c.last_run_at) && (
                        <div className="flex gap-3 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                          {c.next_run_at && (
                            <p className="text-[10px] text-slate-400 flex items-center gap-1">
                              <Zap size={8} className="text-amber-400" /> {relativeTime(c.next_run_at)}
                            </p>
                          )}
                          {c.last_run_at && (
                            <p className="text-[10px] text-slate-400 flex items-center gap-1">
                              <Check size={8} className="text-emerald-400" /> {relativeTime(c.last_run_at)}
                            </p>
                          )}
                        </div>
                      )}

                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>

        {/* ── Right: Volume History ── */}
        <div className="col-span-1 lg:col-span-2 flex flex-col" style={{ height: 'calc(100vh - 220px)' }}>
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col h-full overflow-hidden">

            {/* Panel header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                {/* Home button */}
                <button
                  onClick={() => { setActiveConfigId(null); setSelectedLogs([]); }}
                  title="All Checks Overview"
                  className={`h-7 w-7 flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                    !activeConfigId
                      ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400'
                      : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 dark:hover:text-blue-400'
                  }`}
                >
                  <Home size={14} />
                </button>

                {activeConfigId && (
                  <>
                    {/* Breadcrumb separator */}
                    <ChevronRight size={12} className="text-slate-300 dark:text-slate-600 shrink-0" />

                    {/* Back arrow */}
                    <button
                      onClick={() => {
                        const idx = configs.findIndex(c => c.id === activeConfigId);
                        if (idx > 0) viewLogs(configs[idx - 1].id);
                      }}
                      disabled={configs.findIndex(c => c.id === activeConfigId) === 0}
                      title="Previous check"
                      className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 dark:hover:text-blue-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    {/* Forward arrow */}
                    <button
                      onClick={() => {
                        const idx = configs.findIndex(c => c.id === activeConfigId);
                        if (idx < configs.length - 1) viewLogs(configs[idx + 1].id);
                      }}
                      disabled={configs.findIndex(c => c.id === activeConfigId) === configs.length - 1}
                      title="Next check"
                      className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 dark:hover:text-blue-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                    >
                      <ChevronRight size={14} />
                    </button>

                    {/* Breadcrumb label */}
                    <span className="text-[10px] text-slate-400 mx-1 shrink-0">
                      {configs.findIndex(c => c.id === activeConfigId) + 1} / {configs.length}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide truncate">
                      {configs.find(c => c.id === activeConfigId)?.table_name ?? ''}
                    </span>
                  </>
                )}

                {!activeConfigId && (
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide ml-1">
                    All Checks Overview
                  </span>
                )}
              </div>

              {/* Right side: connection name or table count */}
              {activeConfigId ? (
                <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
                  {connections.find(cn => cn.id === configs.find(c => c.id === activeConfigId)?.connection_id)?.name ?? ''}
                </span>
              ) : (
                <span className="text-[10px] text-slate-400 font-medium">{filteredSummary.length} tables</span>
              )}
            </div>

            <div className="flex-1 relative overflow-hidden p-6">
              <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

              {!activeConfigId ? (
                /* ── All Checks Overview ─────────────────────────────── */
                <div className="h-full flex flex-col overflow-hidden">
                  {/* Summary stats strip */}
                  {(() => {
                    const total = filteredSummary.length;
                    const enabled = filteredSummary.filter(s => s.enabled).length;
                    const withData = filteredSummary.filter(s => s.latest_count !== null).length;
                    const anomalies = filteredSummary.filter(s => {
                      if (s.change_pct === null) return false;
                      if (s.change_pct < -s.max_drop_percent) return true;
                      if (s.max_increase_percent !== null && s.change_pct > s.max_increase_percent) return true;
                      return false;
                    }).length;
                    return (
                      <div className="flex items-center gap-6 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Total Checks</p>
                          <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{total}</p>
                        </div>
                        <div className="w-px h-8 bg-slate-200 dark:bg-slate-700" />
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Enabled</p>
                          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{enabled}</p>
                        </div>
                        <div className="w-px h-8 bg-slate-200 dark:bg-slate-700" />
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">With Data</p>
                          <p className="text-2xl font-extrabold text-blue-600 dark:text-blue-400">{withData}</p>
                        </div>
                        <div className="w-px h-8 bg-slate-200 dark:bg-slate-700" />
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Anomalies</p>
                          <p className={`text-2xl font-extrabold ${anomalies > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>{anomalies}</p>
                        </div>
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            onClick={() => loadSummary()}
                            disabled={summaryLoading}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-blue-300 hover:text-blue-600 transition-all disabled:opacity-50"
                          >
                            <RefreshCw size={12} className={summaryLoading ? 'animate-spin' : ''} /> Refresh
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Table */}
                  <div className="flex-1 overflow-y-auto">
                    {summaryLoading && filteredSummary.length === 0 ? (
                      <div className="flex items-center justify-center h-32 text-slate-400 text-sm gap-2">
                        <Activity size={16} className="animate-pulse" /> Loading overview…
                      </div>
                    ) : filteredSummary.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400">
                        <BarChart2 size={32} className="opacity-30" />
                        <p className="text-sm font-medium">No checks yet — create one to get started</p>
                      </div>
                    ) : (
                      <>
                        <div className="overflow-x-auto w-full">
                        <table className="w-full min-w-[640px] text-sm border-separate border-spacing-y-1">
                        <thead>
                          <tr className="select-none">
                            <th className="text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">
                              <button type="button" onClick={() => handleTrendSort('table_name')} className="flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                                <span>Table</span>
                                <ArrowUpDown size={10} className={trendSortField === 'table_name' ? 'text-blue-600' : 'text-slate-400'} />
                              </button>
                            </th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">
                              <button type="button" onClick={() => handleTrendSort('latest_count')} className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                                <span>Latest Count</span>
                                <ArrowUpDown size={10} className={trendSortField === 'latest_count' ? 'text-blue-600' : 'text-slate-400'} />
                              </button>
                            </th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">
                              <button type="button" onClick={() => handleTrendSort('change_pct')} className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                                <span>vs Avg</span>
                                <ArrowUpDown size={10} className={trendSortField === 'change_pct' ? 'text-blue-600' : 'text-slate-400'} />
                              </button>
                            </th>
                            <th className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Trend</th>
                            <th className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Status</th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Last Run</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedSummary.map((row: any) => {
                            const connName = connections.find(c => c.id === row.connection_id)?.name ?? `#${row.connection_id}`;
                            const isAnomaly = row.change_pct !== null && (
                              row.change_pct < -row.max_drop_percent ||
                              (row.max_increase_percent !== null && row.change_pct > row.max_increase_percent)
                            );
                            const isUp = row.change_pct !== null && row.change_pct > 0;
                            const isDown = row.change_pct !== null && row.change_pct < 0;
                            const sparkMax = row.sparkline?.length ? Math.max(...row.sparkline, 1) : 1;
                            const cfg = configs.find(c => c.id === row.config_id);

                            return (
                              <tr
                                key={row.config_id}
                                onClick={() => cfg && viewLogs(cfg.id)}
                                className="group cursor-pointer"
                              >
                                <td className="px-3 py-2 bg-white/60 dark:bg-slate-800/40 rounded-l-lg group-hover:bg-blue-50/60 dark:group-hover:bg-blue-900/20 transition-colors">
                                  <div className="font-semibold text-slate-800 dark:text-slate-200 text-[13px] truncate max-w-[180px]" title={row.table_name}>{row.table_name}</div>
                                  <div className="flex items-center gap-1 mt-0.5">
                                    <Database size={9} className="text-slate-400 shrink-0" />
                                    <span className="text-[10px] text-slate-400 truncate">{connName}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-2 bg-white/60 dark:bg-slate-800/40 group-hover:bg-blue-50/60 dark:group-hover:bg-blue-900/20 transition-colors text-right">
                                  <span className="font-mono font-bold text-slate-900 dark:text-white text-[13px]">
                                    {row.latest_count !== null ? row.latest_count.toLocaleString() : '—'}
                                  </span>
                                </td>
                                <td className="px-3 py-2 bg-white/60 dark:bg-slate-800/40 group-hover:bg-blue-50/60 dark:group-hover:bg-blue-900/20 transition-colors text-right">
                                  {row.change_pct !== null ? (
                                    <span className={`inline-flex items-center gap-0.5 text-[12px] font-bold ${isAnomaly ? 'text-rose-600 dark:text-rose-400' : isUp ? 'text-emerald-600 dark:text-emerald-400' : isDown ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                                      {isUp ? <ArrowUpRight size={11} /> : isDown ? <ArrowDownRight size={11} /> : <Minus size={11} />}
                                      {Math.abs(row.change_pct).toFixed(1)}%
                                    </span>
                                  ) : <span className="text-slate-300 dark:text-slate-600 text-[12px]">—</span>}
                                </td>
                                <td className="px-3 py-2 bg-white/60 dark:bg-slate-800/40 group-hover:bg-blue-50/60 dark:group-hover:bg-blue-900/20 transition-colors">
                                  {/* Mini sparkline */}
                                  <div className="flex items-end gap-[2px] h-6 justify-center">
                                    {row.sparkline?.length ? row.sparkline.map((v: number, i: number) => {
                                      const h = Math.max(Math.round((v / sparkMax) * 20), 2);
                                      return (
                                        <div key={i} className={`w-1.5 rounded-sm ${isAnomaly && i === row.sparkline.length - 1 ? 'bg-rose-400' : 'bg-blue-400 dark:bg-blue-500'}`} style={{ height: h }} />
                                      );
                                    }) : <span className="text-[10px] text-slate-300 dark:text-slate-600">no data</span>}
                                  </div>
                                </td>
                                <td className="px-3 py-2 bg-white/60 dark:bg-slate-800/40 group-hover:bg-blue-50/60 dark:group-hover:bg-blue-900/20 transition-colors text-center">
                                  {!row.enabled ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-400 text-[10px] font-medium border border-slate-200 dark:border-slate-700">
                                      <Pause size={8} /> Off
                                    </span>
                                  ) : row.latest_count === null ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 text-[10px] font-medium border border-amber-200 dark:border-amber-800/40">
                                      <Clock size={8} /> No data
                                    </span>
                                  ) : isAnomaly ? (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 text-[10px] font-bold border border-rose-200 dark:border-rose-800/40 animate-pulse">
                                      <AlertTriangle size={8} /> Alert
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-medium border border-emerald-200 dark:border-emerald-800/40">
                                      <Check size={8} /> OK
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 bg-white/60 dark:bg-slate-800/40 rounded-r-lg group-hover:bg-blue-50/60 dark:group-hover:bg-blue-900/20 transition-colors text-right">
                                  <span className="text-[11px] text-slate-400">
                                    {row.last_measured_at ? relativeTime(row.last_measured_at) : '—'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      </div>

                      {/* Trend Validation Pagination Toolbar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3 py-2.5 mt-2 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none text-xs text-slate-500 dark:text-slate-400 rounded-lg">
                        <div className="flex items-center gap-2 font-medium">
                          <span>Rows per page:</span>
                          <div className="relative">
                            <select
                              value={trendPageSize}
                              onChange={e => {
                                setTrendPageSize(Number(e.target.value));
                                setTrendPage(1);
                              }}
                              className="pl-2 pr-6 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer"
                            >
                              <option value={5}>5</option>
                              <option value={10}>10</option>
                              <option value={25}>25</option>
                              <option value={50}>50</option>
                            </select>
                            <ChevronDown size={10} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          </div>
                          <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>
                          <span>{(trendPage - 1) * trendPageSize + 1}–{Math.min(trendPage * trendPageSize, filteredSummary.length)} of {filteredSummary.length} checks</span>
                        </div>
                        <div className="flex items-center gap-1 select-none">
                          <button
                            type="button"
                            onClick={() => setTrendPage(p => Math.max(1, p - 1))}
                            disabled={trendPage === 1}
                            className="p-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                          >
                            <ChevronLeft size={12} />
                          </button>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-1.5">
                            Page {trendPage} of {Math.max(1, Math.ceil(filteredSummary.length / trendPageSize))}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTrendPage(p => Math.min(Math.ceil(filteredSummary.length / trendPageSize), p + 1))}
                            disabled={trendPage >= Math.ceil(filteredSummary.length / trendPageSize)}
                            className="p-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                          >
                            <ChevronRight size={12} />
                          </button>
                        </div>
                      </div>
                      </>
                    )}
                  </div>
                </div>
              ) : selectedLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-3 text-center px-4">
                  <div className="h-16 w-16 rounded-full bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center text-amber-500 border border-amber-100 dark:border-amber-900/30">
                    <Clock size={28} />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">No historical data yet.</p>
                  <p className="text-xs text-slate-500">Run this check manually or wait for its next scheduled run.</p>
                  <button
                    onClick={(e) => handleRunNow(e, activeConfigId)}
                    disabled={runningNow === activeConfigId}
                    className="mt-2 flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-all active:scale-95 disabled:opacity-50"
                  >
                    {runningNow === activeConfigId ? <Activity size={13} className="animate-pulse" /> : <Play size={13} />}
                    Run Now
                  </button>
                </div>
              ) : (
                <div className="h-full flex flex-col relative z-10">
                  {/* Stat strip */}
                  <div className="flex items-center gap-8 mb-6 pb-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                        <TrendingDown size={11} className="text-blue-500" /> Peak
                      </p>
                      <p className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight">{maxLogValue.toLocaleString()}</p>
                    </div>
                    <div className="w-px h-8 bg-slate-200 dark:bg-slate-800" />
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                        <Activity size={11} className="text-violet-500" /> Points
                      </p>
                      <p className="text-2xl font-extrabold text-slate-900 dark:text-white">{selectedLogs.length}</p>
                    </div>
                    <div className="w-px h-8 bg-slate-200 dark:bg-slate-800" />
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                        <BarChart2 size={11} className="text-blue-400" /> Latest
                      </p>
                      <p className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono">{selectedLogs[selectedLogs.length - 1]?.row_count?.toLocaleString() ?? '—'}</p>
                    </div>
                    <div className="ml-auto">
                      <button
                        onClick={(e) => handleRunNow(e, activeConfigId)}
                        disabled={runningNow === activeConfigId}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-700/50 rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
                      >
                        {runningNow === activeConfigId ? <Activity size={12} className="animate-pulse" /> : <Play size={12} />}
                        Run Now
                      </button>
                    </div>
                  </div>

                  {/* Bar Chart */}
                  <div className="flex-1 flex items-end gap-1.5 sm:gap-3 min-h-[160px] pt-2 pb-8">
                    {selectedLogs.map((log, idx) => {
                      const heightPct = Math.max((log.row_count / maxLogValue) * 100, 2);
                      const date = new Date(log.measured_at + 'Z');
                      return (
                        <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                          <div className="absolute bottom-full mb-2 bg-slate-900/95 backdrop-blur text-white text-xs px-2.5 py-2 rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-150 whitespace-nowrap z-20 pointer-events-none shadow-xl -translate-x-1/2 left-1/2 border border-slate-700">
                            <div className="font-bold text-blue-300">{log.row_count.toLocaleString()} rows</div>
                            <div className="text-slate-400 text-[10px] mt-1">{date.toLocaleDateString()} {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900/95" />
                          </div>
                          <div
                            className="w-full bg-gradient-to-t from-blue-600 to-blue-400 hover:from-blue-500 hover:to-blue-300 rounded-t-sm transition-all duration-500 ease-out"
                            style={{ height: `${heightPct}%` }}
                          />
                          <div className="mt-3 text-[9px] text-slate-400 font-medium rotate-[-40deg] origin-top-right whitespace-nowrap group-hover:text-blue-500 transition-colors">
                            {date.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      ) : (
        /* Schema drift UI */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5" style={{ height: 'calc(100vh - 220px)' }}>
          {/* Left pane: Connection selector list styled as premium checks cards */}
          <div className="col-span-1 flex flex-col h-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-950/20">
              <h2 className="font-bold text-slate-700 dark:text-slate-200 text-xs uppercase tracking-wider flex items-center gap-2">
                <Database size={13} className="text-blue-500" /> Data Connections
              </h2>
            </div>
            
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {connections.map(conn => {
                const isSelected = selectedConnectionId === conn.id;
                const config = schemaConfigs.find(c => c.connection_id === conn.id);
                const isEnabled = config ? config.enabled : false;
                const hasSchedule = config ? config.schedule_enabled : false;
                const cron = config ? config.schedule_cron : null;

                return (
                  <div
                    key={conn.id}
                    onClick={() => { setSelectedConnectionId(conn.id); loadSchemaData(conn.id); }}
                    className={`group p-3 rounded-xl border transition-all duration-350 cursor-pointer select-none space-y-2.5 ${
                      isSelected
                        ? 'bg-blue-50/70 border-blue-200 dark:bg-blue-950/20 dark:border-blue-900/40 shadow-sm shadow-blue-500/[0.02]'
                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{conn.name}</h4>
                        <div className="flex items-center gap-1.5 mt-1.5 min-w-0">
                          <Database size={10} className="text-slate-400 shrink-0" />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">{conn.db_type} Connection</span>
                        </div>
                      </div>
                      
                      {/* Hover actions + toggle */}
                      <div className="flex items-center gap-1 shrink-0 mt-0.5">
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          {config && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleRunSchemaNowWithConfig(config); }}
                              disabled={schemaRunning && selectedConnectionId === conn.id}
                              className="p-1 rounded-md text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors disabled:opacity-50"
                              title="Run scan now"
                            >
                              {schemaRunning && selectedConnectionId === conn.id ? <Activity size={12} className="animate-pulse" /> : <Play size={12} />}
                            </button>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); openSchemaEditDrawer(conn); }}
                            className="p-1 rounded-md text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
                            title="Edit"
                          >
                            <Edit3 size={12} />
                          </button>
                        </div>
                        {/* Enable/disable toggle */}
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleSchemaEnabled(conn); }}
                          className={`w-9 h-5 rounded-full relative transition-all duration-300 shrink-0 border ${isEnabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600'}`}
                        >
                          <span className={`absolute top-[2px] left-[2px] bg-white w-3.5 h-3.5 rounded-full shadow-sm transition-transform duration-300 ${isEnabled ? 'translate-x-[14px]' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* Tags row */}
                    <div className="flex flex-wrap gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                        isEnabled
                          ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-800/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
                      }`}>
                        <Sliders size={9} /> {isEnabled ? 'Drift Active' : 'Inactive'}
                      </span>
                      {hasSchedule && cron && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 text-[10px] font-medium"
                        >
                          <CalendarClock size={9} />
                          {describeCron(cron)}
                        </span>
                      )}
                    </div>

                    {/* Last run */}
                    {config?.last_run_at && (
                      <div className="flex gap-3 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Check size={8} className="text-emerald-400" /> {relativeTime(config.last_run_at)}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right pane: Config details & alerts */}
          <div className="col-span-2 flex flex-col h-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
            {!selectedConnectionId ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8">
                <Database size={32} className="text-slate-300 mb-3" />
                <p className="text-sm font-semibold">Select a database connection to view its Schema Drift scan history and drift timeline.</p>
              </div>
            ) : schemaLoading ? (
              <div className="flex-1 flex items-center justify-center">
                <RefreshCw className="animate-spin text-blue-500" size={24} />
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-h-0 p-6 space-y-6">
                {/* Header info */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Schema Monitoring: {connections.find(c => c.id === selectedConnectionId)?.name}
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5 uppercase tracking-wide font-semibold">
                      DB Engine: {connections.find(c => c.id === selectedConnectionId)?.db_type}
                    </p>
                  </div>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={handleRunSchemaNow}
                      disabled={schemaRunning || !schemaConfig}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                    >
                      {schemaRunning ? <RefreshCw size={12} className="animate-spin" /> : <Play size={12} />}
                      Run Check Now
                    </button>
                    <button
                      onClick={() => {
                        const conn = connections.find(c => c.id === selectedConnectionId);
                        if (conn) openSchemaEditDrawer(conn);
                      }}
                      disabled={!schemaConfig}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-blue-500/10 flex items-center gap-1.5"
                    >
                      <Sliders size={12} />
                      Configure Monitor
                    </button>
                  </div>
                </div>

                {/* Scan History & Drift Timeline */}
                <div className="flex-1 flex flex-col min-h-0">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2 shrink-0">
                    <Clock size={12} /> Scan History & Drift Timeline
                  </h3>
                  
                  <div className="flex-1 bg-slate-50 dark:bg-slate-800/20 border border-slate-200/50 dark:border-slate-700/50 rounded-xl p-4 overflow-y-auto space-y-3">
                    {schemaAlerts.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs py-12">
                        <AlertTriangle size={20} className="text-slate-300 mb-2" />
                        <p className="font-semibold">No schema changes or scans logged yet</p>
                      </div>
                    ) : (
                      schemaAlerts.map(alert => {
                        const isWarning = alert.severity === 'warning';
                        const isInfo = alert.severity === 'info';
                        return (
                          <div
                            key={alert.id}
                            className={`p-3 rounded-lg border text-xs space-y-1.5 transition-all ${
                              isWarning
                                ? 'bg-rose-500/5 border-rose-500/10 text-rose-700 dark:text-rose-400'
                                : isInfo
                                  ? 'bg-blue-500/5 border-blue-500/10 text-blue-700 dark:text-rose-400' // Fixed color for warning vs info
                                  : 'bg-slate-100/50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-[10px] uppercase tracking-wide">
                              <span>{alert.severity} • {alert.channel_type}</span>
                              <span>{relativeTime(alert.created_at)}</span>
                            </div>
                            <p className="font-medium whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-300">
                              {alert.message}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Slide-over Drawer for Schema Editing */}
      {editingSchemaConn && createPortal(
        <div className="fixed inset-0 z-[100] flex justify-end pointer-events-auto">
          <div className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm transition-opacity" onClick={() => setEditingSchemaConn(null)} />
          <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 border-l border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Database size={18} />
                </div>
                <div>
                  <span className="block">Configure Schema Drift Protection</span>
                  <span className="block text-xs font-normal text-slate-500 dark:text-slate-400 mt-0.5 font-mono">{editingSchemaConn.conn.name}</span>
                </div>
              </h2>
              <button onClick={() => setEditingSchemaConn(null)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Settings Group 1 */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">1. Monitor Enablement</h3>
                
                <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">Schema Drift Protection</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Scan database metadata and identify new tables, columns, or data type changes automatically</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSchemaEditForm(p => ({ ...p, enabled: !p.enabled }))}
                    className={`w-11 h-6 rounded-full relative shrink-0 self-center transition-all duration-300 border ${schemaEditForm.enabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}
                  >
                    <span className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full shadow transition-transform duration-300 ${schemaEditForm.enabled ? 'translate-x-[18px]' : ''}`} />
                  </button>
                </label>
              </div>

              {/* Settings Group 2: Notifications */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">2. Notifications</h3>

                <div>
                  <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Alert Emails (comma-separated)</label>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      placeholder="alerts@company.com"
                      value={schemaEditForm.email_recipients}
                      onChange={(e) => setSchemaEditForm({...schemaEditForm, email_recipients: e.target.value})}
                    />
                  </div>
                </div>
              </div>

              {/* Settings Group 3: Schedule */}
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2 flex items-center gap-2">
                  <CalendarClock size={14} className="text-blue-500" /> 3. Schedule
                </h3>

                {/* Enable toggle */}
                <label className="flex items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">Enable automatic schedule</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Run schema drift checks on a recurring basis</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSchemaEditForm(p => ({ ...p, schedule_enabled: !p.schedule_enabled }))}
                    className={`w-11 h-6 rounded-full relative shrink-0 self-center transition-all duration-300 border ${schemaEditForm.schedule_enabled ? 'bg-blue-500 border-blue-600' : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'}`}
                  >
                    <span className={`absolute top-[2px] left-[2px] bg-white w-5 h-5 rounded-full shadow transition-transform duration-300 ${schemaEditForm.schedule_enabled ? 'translate-x-[18px]' : ''}`} />
                  </button>
                </label>

                {schemaEditForm.schedule_enabled && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Frequency presets */}
                    <div>
                      <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Frequency</label>
                      <div className="flex gap-2 flex-wrap">
                        {FREQ_PRESETS.map(p => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setSchemaEditForm(prev => ({ ...prev, schedule_freq: p.label as any }))}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${schemaEditForm.schedule_freq === p.label ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                          >{p.label}</button>
                        ))}
                      </div>
                    </div>

                    {/* Time picker — shown for Daily & Weekly */}
                    {(schemaEditForm.schedule_freq === 'Daily' || schemaEditForm.schedule_freq === 'Weekly') && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Hour (UTC)</label>
                          <select
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            value={schemaEditForm.schedule_hour}
                            onChange={e => setSchemaEditForm(p => ({ ...p, schedule_hour: e.target.value }))}
                          >
                            {Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')).map(h => (
                              <option key={h} value={h}>{h}:00</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Minute</label>
                          <select
                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            value={schemaEditForm.schedule_minute}
                            onChange={e => setSchemaEditForm(p => ({ ...p, schedule_minute: e.target.value }))}
                          >
                            {['00', '15', '30', '45'].map(m => (
                              <option key={m} value={m}>:{m}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Day of week — shown for Weekly */}
                    {schemaEditForm.schedule_freq === 'Weekly' && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-2">Day of week</label>
                        <div className="flex gap-1.5 flex-wrap">
                          {DAY_OPTIONS.map(d => (
                            <button
                              key={d.value}
                              type="button"
                              onClick={() => setSchemaEditForm(p => ({ ...p, schedule_dow: d.value }))}
                              className={`w-10 h-10 rounded-lg text-xs font-bold border transition-all ${schemaEditForm.schedule_dow === d.value ? 'bg-blue-500 text-white border-blue-600' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-blue-300'}`}
                            >{d.label}</button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Custom cron */}
                    {schemaEditForm.schedule_freq === 'Custom' && (
                      <div>
                        <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">Cron expression</label>
                        <input
                          type="text"
                          placeholder="e.g. 0 9 * * 1-5"
                          className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                          value={schemaEditForm.custom_cron}
                          onChange={e => setSchemaEditForm(p => ({ ...p, custom_cron: e.target.value }))}
                        />
                        <p className="text-xs text-slate-400 mt-1">Format: minute hour day month day-of-week</p>
                      </div>
                    )}

                    {/* Cron preview */}
                    {schemaEditDerivedCron && (
                      <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-100 dark:border-blue-800/40">
                        <CalendarClock size={13} className="text-blue-500 shrink-0" />
                        <span className="text-xs font-medium text-blue-700 dark:text-blue-300">{describeCron(schemaEditDerivedCron)}</span>
                        <code className="ml-auto text-[10px] text-slate-400 font-mono">{schemaEditDerivedCron}</code>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex justify-end gap-3 shrink-0">
              <button onClick={() => setEditingSchemaConn(null)} className="px-5 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors">Cancel</button>
              <button
                onClick={handleSaveSchemaEdit}
                disabled={savingSchemaEdit || !canModify}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm shadow-blue-500/20 active:scale-95 flex items-center gap-2"
              >
                {savingSchemaEdit ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                    Saving…
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
