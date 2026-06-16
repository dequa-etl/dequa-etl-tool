import React, { useState, useEffect } from 'react';
import { Shield, Settings, Play, Save, CheckCircle2, XCircle, AlertTriangle, Activity, Bell, Mail, Webhook, Loader2 } from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from '../utils/toast';

interface TableObservabilityPanelProps {
  connectionId: number;
  tableName: string;
}

export const TableObservabilityPanel: React.FC<TableObservabilityPanelProps> = ({ connectionId, tableName }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [config, setConfig] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    fetchObservability();
  }, [connectionId, tableName]);

  const fetchObservability = async () => {
    setLoading(true);
    try {
      const data = await apiService.getTableObservability(connectionId, tableName);
      if (data.config) {
        setConfig(data.config);
        setEnabled(data.config.enabled);
      } else {
        setConfig({
          enabled: false,
          count_frequency: 'daily',
          expectation_type: 'incremental',
          lookback_days: 1,
          max_allowed_drift: 0,
          notification_channels: ''
        });
        setEnabled(false);
      }
      setLogs(data.logs || []);
    } catch (err: any) {
      toast.error('Failed to load observability', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await apiService.configureTableObservability(connectionId, tableName, {
        ...config,
        enabled
      });
      setConfig(saved);
      toast.success('Configuration Saved', 'Observability settings updated.');
    } catch (err: any) {
      toast.error('Save failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRunCheck = async () => {
    if (!enabled) {
      toast.error('Observability is disabled', 'Please enable and save configuration first.');
      return;
    }
    setRunning(true);
    try {
      await apiService.runTableObservabilityCheck(connectionId, tableName);
      toast.success('Check Completed', 'Row count observability check finished.');
      await fetchObservability(); // refresh logs
    } catch (err: any) {
      toast.error('Check failed', err.message);
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-500" size={24} />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col md:flex-row mt-4">
      
      {/* Configuration Section */}
      <div className="w-full md:w-1/2 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Activity size={14} className="text-blue-500" />
              Row Count Observability
            </h3>
            <p className="text-[10px] text-slate-400 mt-1">Monitor dataset volumes and detect anomalies over time.</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input 
              type="checkbox" 
              className="sr-only peer" 
              checked={enabled} 
              onChange={e => setEnabled(e.target.checked)} 
            />
            <div className="w-8 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-500"></div>
          </label>
        </div>

        <div className={`space-y-4 ${!enabled ? 'opacity-50 pointer-events-none' : ''}`}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Check Frequency</label>
              <select 
                value={config.count_frequency}
                onChange={e => setConfig({ ...config, count_frequency: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="daily">Daily</option>
                <option value="hourly">Hourly</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Expectation</label>
              <select 
                value={config.expectation_type}
                onChange={e => setConfig({ ...config, expectation_type: e.target.value })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="incremental">Incremental (Always Grows)</option>
                <option value="static">Static (Always Same)</option>
                <option value="dynamic">Dynamic (Variable)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Lookback (Days)</label>
              <input 
                type="number" 
                min={1}
                value={config.lookback_days}
                onChange={e => setConfig({ ...config, lookback_days: parseInt(e.target.value) || 1 })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">Allowed Drift (Rows)</label>
              <input 
                type="number" 
                min={0}
                value={config.max_allowed_drift}
                onChange={e => setConfig({ ...config, max_allowed_drift: parseInt(e.target.value) || 0 })}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                placeholder="e.g. 30"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 mb-1 flex items-center gap-1">
              <Bell size={10} /> Notification Channels
            </label>
            <input 
              type="text" 
              value={config.notification_channels}
              onChange={e => setConfig({ ...config, notification_channels: e.target.value })}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
              placeholder="e.g. alerts@company.com, slack_channel_id"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={handleRunCheck}
              disabled={running || !enabled}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              {running ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Run Now
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save Config
            </button>
          </div>
        </div>
      </div>

      {/* History Section */}
      <div className="w-full md:w-1/2 p-5 bg-slate-50/50 dark:bg-slate-950/20">
        <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
          History & Anomalies
        </h3>
        
        {logs.length === 0 ? (
          <div className="h-[200px] flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <Activity size={24} className="mb-2 opacity-50" />
            <p className="text-[10px]">No observability logs yet.</p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[250px] overflow-y-auto pr-2 custom-scrollbar">
            {logs.map((log) => (
              <div key={log.id} className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{log.row_count.toLocaleString()} rows</span>
                    {log.is_anomaly ? (
                      <span className="text-[9px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/30 px-1.5 rounded border border-rose-200 dark:border-rose-900/40 flex items-center gap-0.5">
                        <AlertTriangle size={8} /> Anomaly
                      </span>
                    ) : (
                      <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-1.5 rounded border border-emerald-200 dark:border-emerald-900/40 flex items-center gap-0.5">
                        <CheckCircle2 size={8} /> OK
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    {new Date(log.measured_at).toLocaleString()}
                  </div>
                </div>
                {log.anomaly_reason && (
                  <div className="text-[9px] text-rose-500 max-w-[120px] text-right">
                    {log.anomaly_reason}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};
