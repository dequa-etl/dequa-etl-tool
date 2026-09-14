import React, { useState, useEffect } from 'react';

interface SLADashboard {
  overall_compliance_percent: number;
  total_sla_contracts: number;
  active_breaches: number;
  data_downtime_hours_mtd: number;
  mttd_minutes: number;
  mttr_minutes: number;
  total_cost_saved_usd: number;
  reliability_tier: string;
  weekly_compliance_trend: { day: string; score: number }[];
}

interface SLAContract {
  id: string;
  table_name: string;
  tier: string;
  freshness_threshold_minutes: number;
  current_freshness_minutes: number;
  min_accuracy_percent: number;
  current_accuracy_percent: number;
  compliance_status: 'COMPLIANT' | 'BREACHED' | 'WARNING';
  owner: string;
  business_impact_usd_per_hour: number;
}

interface SLABreach {
  id: string;
  table_name: string;
  breach_type: string;
  threshold: string;
  actual_value: string;
  breached_at: string;
  duration_minutes: number;
  estimated_cost_usd: number;
  resolution_status: string;
  rca: string;
}

export const DataSLAScorecard: React.FC = () => {
  const [dashboard, setDashboard] = useState<SLADashboard | null>(null);
  const [contracts, setContracts] = useState<SLAContract[]>([]);
  const [breaches, setBreaches] = useState<SLABreach[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'contracts' | 'breaches'>('contracts');
  const [showAddModal, setShowAddModal] = useState<boolean>(false);

  // New SLA form state
  const [newTable, setNewTable] = useState<string>('orders_realtime');
  const [newTier, setNewTier] = useState<string>('Tier-1 (Mission Critical)');
  const [newFreshness, setNewFreshness] = useState<number>(30);
  const [newAccuracy, setNewAccuracy] = useState<number>(99.9);
  const [newOwner, setNewOwner] = useState<string>('data-eng@dequa.io');
  const [newImpact, setNewImpact] = useState<number>(6000);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` };
      const [dashRes, contractsRes, breachesRes] = await Promise.all([
        fetch('/api/v1/data-sla/dashboard', { headers }),
        fetch('/api/v1/data-sla/contracts', { headers }),
        fetch('/api/v1/data-sla/breaches', { headers })
      ]);

      if (dashRes.ok) setDashboard(await dashRes.json());
      if (contractsRes.ok) setContracts(await contractsRes.json());
      if (breachesRes.ok) setBreaches(await breachesRes.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/data-sla/contracts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          table_name: newTable,
          tier: newTier,
          freshness_threshold_minutes: newFreshness,
          min_accuracy_percent: newAccuracy,
          owner: newOwner,
          business_impact_usd_per_hour: newImpact
        })
      });

      if (res.ok) {
        setShowAddModal(false);
        loadData();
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
            <span className="text-3xl">⏱️</span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                Data SLA & Freshness Scorecard
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Reliability Governance
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Monitor Data Downtime, Mean Time to Resolution (MTTR), freshness lag thresholds, and contract breaches.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>+</span> New SLA Contract
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      {dashboard && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-gray-900 p-5 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Overall SLA Compliance</div>
            <div className="text-3xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
              {dashboard.overall_compliance_percent}%
            </div>
            <div className="text-xs text-green-600 dark:text-green-400 mt-1 flex items-center gap-1 font-medium">
              <span>●</span> {dashboard.reliability_tier}
            </div>
          </div>

          <div className="bg-white dark:bg-gray-900 p-5 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Data Downtime (MTD)</div>
            <div className="text-3xl font-black text-gray-900 dark:text-white mt-1">
              {dashboard.data_downtime_hours_mtd} hrs
            </div>
            <div className="text-xs text-gray-500 mt-1">Across {dashboard.total_sla_contracts} Contracted Tables</div>
          </div>

          <div className="bg-white dark:bg-gray-900 p-5 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Mean Time to Detection (MTTD)</div>
            <div className="text-3xl font-black text-blue-600 dark:text-blue-400 mt-1">
              {dashboard.mttd_minutes} min
            </div>
            <div className="text-xs text-blue-600 dark:text-blue-400 mt-1">Automated anomaly alerts</div>
          </div>

          <div className="bg-white dark:bg-gray-900 p-5 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Mean Time to Resolution (MTTR)</div>
            <div className="text-3xl font-black text-purple-600 dark:text-purple-400 mt-1">
              {dashboard.mttr_minutes} min
            </div>
            <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
              +${dashboard.total_cost_saved_usd.toLocaleString()} saved
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800">
        <button
          onClick={() => setActiveTab('contracts')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeTab === 'contracts'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
        >
          Active SLA Contracts ({contracts.length})
        </button>
        <button
          onClick={() => setActiveTab('breaches')}
          className={`pb-2.5 text-xs font-bold border-b-2 transition-all ${activeTab === 'breaches'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
        >
          Breach Incident Log ({breaches.length})
        </button>
      </div>

      {/* Tab 1: Contracts Table */}
      {activeTab === 'contracts' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 font-semibold border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="p-3.5">Table Name</th>
                <th className="p-3.5">Tier</th>
                <th className="p-3.5">Freshness SLA</th>
                <th className="p-3.5">Accuracy SLA</th>
                <th className="p-3.5">Compliance</th>
                <th className="p-3.5">Owner</th>
                <th className="p-3.5 text-right">Downtime Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {contracts.map(c => (
                <tr key={c.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/40">
                  <td className="p-3.5 font-bold font-mono text-purple-600 dark:text-purple-400">{c.table_name}</td>
                  <td className="p-3.5 text-gray-600 dark:text-gray-300">{c.tier}</td>
                  <td className="p-3.5">
                    <span className="font-semibold text-gray-900 dark:text-white">{c.current_freshness_minutes}m</span>
                    <span className="text-gray-400 text-[11px]"> / {c.freshness_threshold_minutes}m max</span>
                  </td>
                  <td className="p-3.5">
                    <span className="font-semibold text-gray-900 dark:text-white">{c.current_accuracy_percent}%</span>
                    <span className="text-gray-400 text-[11px]"> / {c.min_accuracy_percent}% min</span>
                  </td>
                  <td className="p-3.5">
                    <span className={`px-2.5 py-1 text-[10px] font-bold rounded-full ${c.compliance_status === 'COMPLIANT'
                        ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                      }`}>
                      {c.compliance_status}
                    </span>
                  </td>
                  <td className="p-3.5 text-gray-500">{c.owner}</td>
                  <td className="p-3.5 text-right font-mono font-bold text-gray-800 dark:text-gray-200">
                    ${c.business_impact_usd_per_hour.toLocaleString()}/hr
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Breaches Log */}
      {activeTab === 'breaches' && (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 font-semibold border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="p-3.5">Breach ID</th>
                <th className="p-3.5">Table</th>
                <th className="p-3.5">Breach Type</th>
                <th className="p-3.5">Threshold vs Actual</th>
                <th className="p-3.5">Duration</th>
                <th className="p-3.5">Cost Impact</th>
                <th className="p-3.5">Root Cause (RCA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {breaches.map(b => (
                <tr key={b.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/40">
                  <td className="p-3.5 font-mono text-rose-600 dark:text-rose-400 font-bold">{b.id}</td>
                  <td className="p-3.5 font-semibold text-gray-900 dark:text-white">{b.table_name}</td>
                  <td className="p-3.5 text-gray-600 dark:text-gray-300">{b.breach_type}</td>
                  <td className="p-3.5">
                    <span className="text-gray-400 line-through">{b.threshold}</span> &rarr;{' '}
                    <span className="font-bold text-rose-600 dark:text-rose-400">{b.actual_value}</span>
                  </td>
                  <td className="p-3.5">{b.duration_minutes} mins</td>
                  <td className="p-3.5 font-mono font-bold text-gray-900 dark:text-white">${b.estimated_cost_usd}</td>
                  <td className="p-3.5 text-gray-500 max-w-xs truncate">{b.rca}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: Add SLA Contract */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Register Data SLA Contract</h2>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-gray-600 text-lg">&times;</button>
            </div>

            <form onSubmit={handleCreateContract} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Target Table Name</label>
                <input
                  type="text"
                  value={newTable}
                  onChange={e => setNewTable(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Reliability Tier</label>
                <select
                  value={newTier}
                  onChange={e => setNewTier(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                >
                  <option>Tier-1 (Mission Critical)</option>
                  <option>Tier-2 (High Priority)</option>
                  <option>Tier-3 (Standard)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Max Freshness (mins)</label>
                  <input
                    type="number"
                    value={newFreshness}
                    onChange={e => setNewFreshness(parseInt(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Min Accuracy (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newAccuracy}
                    onChange={e => setNewAccuracy(parseFloat(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Contract Owner Email</label>
                <input
                  type="email"
                  value={newOwner}
                  onChange={e => setNewOwner(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Downtime Cost Impact ($/hr)</label>
                <input
                  type="number"
                  value={newImpact}
                  onChange={e => setNewImpact(parseFloat(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-sm"
                >
                  Save Contract
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default DataSLAScorecard;
