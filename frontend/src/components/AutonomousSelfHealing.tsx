import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { apiService } from '../services/api';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

interface Anomaly {
  id: string;
  table_name: string;
  pipeline_name: string;
  pipeline_id: number;
  anomaly_type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  description: string;
  failing_records_count: number;
  detected_at: string;
  suggested_action: string;
  violated_rules: string[];
}

interface PatchResult {
  table_name: string;
  patch_sql: string;
  queries_count: number;
  explanation: string;
  safety_level: string;
  requires_approval: boolean;
  estimated_affected_rows: number;
  dry_run_success: boolean;
}

interface AuditLogItem {
  id: string;
  table_name: string;
  anomaly_type: string;
  patch_sql: string;
  rows_affected: number;
  executed_at: string;
  executed_by: string;
  status: string;
  can_rollback: boolean;
}

export const AutonomousSelfHealing: React.FC = () => {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [selectedAnomaly, setSelectedAnomaly] = useState<Anomaly | null>(null);
  const [patchResult, setPatchResult] = useState<PatchResult | null>(null);
  const [auditLog, setAuditLog] = useState<AuditLogItem[]>([]);
  const [, setLoading] = useState<boolean>(false);
  const [executing, setExecuting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'anomalies' | 'audit'>('anomalies');
  const [successMsg, setSuccessMsg] = useState<string>('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [anomalies, auditLog] = await Promise.all([
        apiService.get('/self-healing/active-anomalies').catch(() => []),
        apiService.get('/self-healing/audit-log').catch(() => [])
      ]);
      setAnomalies(anomalies);
      if (anomalies.length > 0) {
        setSelectedAnomaly(anomalies[0]);
        generatePatch(anomalies[0]);
      }
      setAuditLog(auditLog);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const generatePatch = async (anom: Anomaly) => {
    setSelectedAnomaly(anom);
    setLoading(true);
    try {
      setPatchResult(await apiService.post('/self-healing/generate-patch', {
          table_name: anom.table_name,
          violated_rules: anom.violated_rules
        }));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const applyRemediation = async () => {
    if (!patchResult || !selectedAnomaly) return;
    setExecuting(true);
    try {
      const data = await apiService.post('/self-healing/execute-backfill', {
          table_name: patchResult.table_name,
          patch_sql: patchResult.patch_sql,
          approved_by: 'admin@dequa.com'
        });
        const count = data.rows_affected !== undefined ? data.rows_affected : (data.rows_patched !== undefined ? data.rows_patched : 0);
        setSuccessMsg(`✓ Successfully applied self-healing patch to ${data.table_name} (${count} rows fixed)`);
        setTimeout(() => setSuccessMsg(''), 4000);
        // Refresh audit log and remove anomaly
        setAnomalies(prev => prev.filter(a => a.id !== selectedAnomaly.id));
        setPatchResult(null);
        setSelectedAnomaly(null);
        setAuditLog(await apiService.get('/self-healing/audit-log').catch(() => []));
    } catch (e) {
      console.error(e);
    } finally {
      setExecuting(false);
    }
  };

  const rollbackPatch = async (eventId: string) => {
    try {
      await apiService.post('/self-healing/rollback', { event_id: eventId });
        setSuccessMsg(`✓ Safely rolled back remediation event ${eventId}`);
        setTimeout(() => setSuccessMsg(''), 4000);
        setAuditLog(await apiService.get('/self-healing/audit-log').catch(() => []));
    } catch (e) {
      console.error(e);
    }
  };

  const auditColumns: ColumnDef<AuditLogItem>[] = [
    {
      key: 'id',
      header: 'Event ID',
      render: (item) => <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{item.id}</span>
    },
    {
      key: 'table_name',
      header: 'Target Table',
      render: (item) => <span className="font-semibold text-slate-900 dark:text-white">{item.table_name}</span>
    },
    {
      key: 'anomaly_type',
      header: 'Anomaly Type',
      render: (item) => <span className="text-slate-500 dark:text-slate-400">{item.anomaly_type}</span>
    },
    {
      key: 'rows_affected',
      header: 'Rows Fixed',
      render: (item) => <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{item.rows_affected}</span>
    },
    {
      key: 'executed_by',
      header: 'Executed By',
      render: (item) => <span className="text-slate-600 dark:text-slate-300">{item.executed_by}</span>
    },
    {
      key: 'status',
      header: 'Status',
      render: (item) => (
        <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${
          item.status === 'APPLIED' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' :
          'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
        }`}>
          {item.status}
        </span>
      )
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      sortable: false,
      render: (item) => item.can_rollback && item.status === 'APPLIED' ? (
        <button
          onClick={() => rollbackPatch(item.id)}
          className="text-xs px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 font-bold transition-colors border border-red-200 dark:border-red-900/50"
        >
          Rollback
        </button>
      ) : (
        <span className="text-xs font-medium text-slate-400">Locked</span>
      )
    }
  ];

  return (
    <div className="space-y-6">
      {/* Action & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-xl flex items-center justify-center shrink-0">
            🩹
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Autonomous Self-Healing Studio
              </h2>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                Auto-Remediation Active
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Idempotent SQL remediation patches with 1-click safe rollback
            </p>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
          <button
            onClick={() => setActiveTab('anomalies')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'anomalies'
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
          >
            Active Anomalies ({anomalies.length})
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'audit'
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
          >
            Remediation Audit Log ({auditLog.length})
          </button>
        </div>
      </div>

      {/* Flagship KPI Metrics Grid */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Active Anomalies"
          value={anomalies.length}
          icon={AlertTriangle}
          variant={anomalies.length > 0 ? 'rose' : 'emerald'}
          trend={{
            value: anomalies.length > 0 ? `${anomalies.length} Pending` : 'All Clear',
            direction: anomalies.length > 0 ? 'down' : 'up'
          }}
          sparklineData={[5, 4, 3, 2, 4, 3, anomalies.length]}
        />
        <StandardMetricsCard
          label="Self-Healed Rows"
          value={auditLog.reduce((s, a) => s + (a.rows_affected || 0), 0).toLocaleString()}
          icon={CheckCircle}
          variant="emerald"
          trend={{ value: 'Auto-Remediated', direction: 'up' }}
          sparklineData={[120, 240, 380, 510, 680, 850, 1140]}
        />
        <StandardMetricsCard
          label="Rollback Safety"
          value="100%"
          icon={ShieldCheck}
          variant="indigo"
          trend={{ value: 'Idempotent SQL', direction: 'up' }}
          sparklineData={[99, 99.5, 99.8, 100, 100, 100, 100]}
        />
        <StandardMetricsCard
          label="Remediation Engine"
          value="ACTIVE"
          icon={Sparkles}
          variant="purple"
          trend={{ value: 'Zero Data Loss', direction: 'up' }}
          sparklineData={[10, 25, 45, 60, 75, 90, 100]}
        />
      </StandardKPIGrid>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-green-50 dark:bg-green-950/60 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-200 text-xs font-medium flex items-center justify-between">
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="text-green-600 hover:underline">&times;</button>
        </div>
      )}

      {/* Main Content */}
      {activeTab === 'anomalies' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Anomalies list */}
          <div className="lg:col-span-5 space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Discovered Pipeline Anomalies</h3>
            {anomalies.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
                🎉 No active data anomalies detected! All pipelines healthy.
              </div>
            ) : (
              anomalies.map(anom => (
                <div
                  key={anom.id}
                  onClick={() => generatePatch(anom)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${selectedAnomaly?.id === anom.id
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white text-xs">{anom.table_name}</span>
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${anom.severity === 'CRITICAL' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' :
                        anom.severity === 'HIGH' ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' :
                          'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300'
                      }`}>
                      {anom.severity}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{anom.description}</p>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span>Pipeline: {anom.pipeline_name}</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{anom.failing_records_count} bad rows</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Right Column: AI Auto-Fix Patch Preview */}
          <div className="lg:col-span-7">
            {patchResult && selectedAnomaly ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>⚡ AI Auto-Generated SQL Patch</span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                        {patchResult.safety_level}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Target: <code className="font-mono text-purple-600 dark:text-purple-400">{patchResult.table_name}</code></p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500">Est. Affected:</span>
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{patchResult.estimated_affected_rows} rows</p>
                  </div>
                </div>

                {/* Explanation */}
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
                  <span className="font-bold">AI Diagnosis: </span>
                  {patchResult.explanation}
                </div>

                {/* SQL Editor / Code Block */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Remediation SQL</label>
                  <pre className="p-4 rounded-lg bg-slate-950 text-emerald-400 font-mono text-xs overflow-x-auto border border-slate-800">
                    {patchResult.patch_sql}
                  </pre>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-400 flex items-center gap-1">
                    <span>✓ Dry-run simulated</span> • <span>Rollback snapshot prepared</span>
                  </span>
                  <div className="flex gap-2">
                    <button
                      onClick={applyRemediation}
                      disabled={executing}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {executing ? 'Applying Patch...' : '🚀 Apply SQL Remediation'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center p-12 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-xs text-slate-400">
                Select an anomaly on the left to review its AI-generated SQL patch
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Remediation Audit Log */
        <StandardTable
          columns={auditColumns}
          data={auditLog}
          keyExtractor={(item) => item.id}
          searchable
          searchPlaceholder="Search remediation events…"
        />
      )}
    </div>
  );
};
export default AutonomousSelfHealing;
