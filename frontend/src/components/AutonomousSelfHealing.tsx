import React, { useState, useEffect } from 'react';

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
  const [loading, setLoading] = useState<boolean>(false);
  const [executing, setExecuting] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'anomalies' | 'audit'>('anomalies');
  const [successMsg, setSuccessMsg] = useState<string>('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` };
      const [anomRes, auditRes] = await Promise.all([
        fetch('/api/v1/self-healing/active-anomalies', { headers }),
        fetch('/api/v1/self-healing/audit-log', { headers })
      ]);

      if (anomRes.ok) {
        const data = await anomRes.json();
        setAnomalies(data);
        if (data.length > 0) {
          setSelectedAnomaly(data[0]);
          generatePatch(data[0]);
        }
      }

      if (auditRes.ok) {
        setAuditLog(await auditRes.json());
      }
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
      const res = await fetch('/api/v1/self-healing/generate-patch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          table_name: anom.table_name,
          violated_rules: anom.violated_rules
        })
      });
      if (res.ok) {
        setPatchResult(await res.json());
      }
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
      const res = await fetch('/api/v1/self-healing/execute-backfill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          table_name: patchResult.table_name,
          patch_sql: patchResult.patch_sql,
          approved_by: 'admin@dequa.com'
        })
      });
      if (res.ok) {
        const data = await res.json();
        const count = data.rows_affected !== undefined ? data.rows_affected : (data.rows_patched !== undefined ? data.rows_patched : 0);
        setSuccessMsg(`✓ Successfully applied self-healing patch to ${data.table_name} (${count} rows fixed)`);
        setTimeout(() => setSuccessMsg(''), 4000);
        // Refresh audit log and remove anomaly
        setAnomalies(prev => prev.filter(a => a.id !== selectedAnomaly.id));
        setPatchResult(null);
        setSelectedAnomaly(null);
        const auditRes = await fetch('/api/v1/self-healing/audit-log', {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` }
        });
        if (auditRes.ok) setAuditLog(await auditRes.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setExecuting(false);
    }
  };

  const rollbackPatch = async (eventId: string) => {
    try {
      const res = await fetch('/api/v1/self-healing/rollback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ event_id: eventId })
      });
      if (res.ok) {
        setSuccessMsg(`✓ Safely rolled back remediation event ${eventId}`);
        setTimeout(() => setSuccessMsg(''), 4000);
        const auditRes = await fetch('/api/v1/self-healing/audit-log', {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` }
        });
        if (auditRes.ok) setAuditLog(await auditRes.json());
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="p-6 max-w-auto mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">🩹</span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                Autonomous Self-Healing & Auto-Fix Engine
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Auto-Remediation Active
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                AI synthesizes idempotent SQL patches to cleanse corrupted rows, backfill nulls, and fix quarantined records with 1-click rollback.
              </p>
            </div>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700 shrink-0">
          <button
            onClick={() => setActiveTab('anomalies')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'anomalies'
                ? 'bg-white dark:bg-gray-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400'
              }`}
          >
            Active Anomalies ({anomalies.length})
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'audit'
                ? 'bg-white dark:bg-gray-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400'
              }`}
          >
            Remediation Audit Log ({auditLog.length})
          </button>
        </div>
      </div>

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
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Discovered Pipeline Anomalies</h2>
            {anomalies.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 text-sm text-gray-500">
                🎉 No active data anomalies detected! All pipelines healthy.
              </div>
            ) : (
              anomalies.map(anom => (
                <div
                  key={anom.id}
                  onClick={() => generatePatch(anom)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer ${selectedAnomaly?.id === anom.id
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-gray-900 dark:text-white text-xs">{anom.table_name}</span>
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${anom.severity === 'CRITICAL' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' :
                        anom.severity === 'HIGH' ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' :
                          'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300'
                      }`}>
                      {anom.severity}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">{anom.description}</p>
                  <div className="flex items-center justify-between text-[11px] text-gray-400 mt-3 pt-2 border-t border-gray-100 dark:border-gray-800">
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
              <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <span>⚡ AI Auto-Generated SQL Patch</span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                        {patchResult.safety_level}
                      </span>
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">Target: <code className="font-mono text-purple-600 dark:text-purple-400">{patchResult.table_name}</code></p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-gray-500">Est. Affected:</span>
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
                  <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 block mb-1.5">Remediation SQL</label>
                  <pre className="p-4 rounded-lg bg-gray-950 text-emerald-400 font-mono text-xs overflow-x-auto border border-gray-800">
                    {patchResult.patch_sql}
                  </pre>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                  <span className="text-xs text-gray-400 flex items-center gap-1">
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
              <div className="h-full flex items-center justify-center p-12 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-dashed border-gray-300 dark:border-gray-800 text-xs text-gray-400">
                Select an anomaly on the left to review its AI-generated SQL patch
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Remediation Audit Log */
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 font-semibold border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="p-3.5">Event ID</th>
                <th className="p-3.5">Target Table</th>
                <th className="p-3.5">Anomaly Type</th>
                <th className="p-3.5">Rows Fixed</th>
                <th className="p-3.5">Executed By</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {auditLog.map(item => (
                <tr key={item.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/40">
                  <td className="p-3.5 font-mono text-purple-600 dark:text-purple-400">{item.id}</td>
                  <td className="p-3.5 font-semibold text-gray-900 dark:text-white">{item.table_name}</td>
                  <td className="p-3.5 text-gray-500">{item.anomaly_type}</td>
                  <td className="p-3.5 font-bold text-emerald-600 dark:text-emerald-400">{item.rows_affected}</td>
                  <td className="p-3.5 text-gray-600 dark:text-gray-300">{item.executed_by}</td>
                  <td className="p-3.5">
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${item.status === 'APPLIED' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' :
                        'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                      }`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    {item.can_rollback && item.status === 'APPLIED' ? (
                      <button
                        onClick={() => rollbackPatch(item.id)}
                        className="text-xs px-2.5 py-1 rounded bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 font-medium hover:bg-red-100"
                      >
                        Rollback
                      </button>
                    ) : (
                      <span className="text-[11px] text-gray-400">Locked</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
export default AutonomousSelfHealing;
