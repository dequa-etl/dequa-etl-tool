import React, { useState, useEffect } from 'react';

interface ABACPolicy {
  id: string;
  name: string;
  target_table: string;
  role: string;
  row_filter_sql: string;
  column_masking: Record<string, string>;
  status: string;
  created_at: string;
}

interface SimulationResult {
  table_name: string;
  role: string;
  policy_applied: string;
  row_filter_applied: string;
  raw_row_count: number;
  filtered_row_count: number;
  unmasked_preview: Record<string, any>[];
  masked_preview: Record<string, any>[];
  active_column_rules: Record<string, string>;
}

export const ABACSecurityStudio: React.FC = () => {
  const [policies, setPolicies] = useState<ABACPolicy[]>([]);
  const [selectedRole, setSelectedRole] = useState<string>('marketing_analyst');
  const [selectedTable, setSelectedTable] = useState<string>('dim_customers');
  const [simulation, setSimulation] = useState<SimulationResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'policies' | 'simulator'>('policies');
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);

  // New policy form
  const [newPolicyName, setNewPolicyName] = useState<string>('Contractor Restricted Access');
  const [newTable, setNewTable] = useState<string>('dim_customers');
  const [newRole, setNewRole] = useState<string>('contractor');
  const [newRowFilter, setNewRowFilter] = useState<string>("country = 'United States'");
  const [newEmailRule, setNewEmailRule] = useState<string>('HASH_SHA256');
  const [newSsnRule, setNewSsnRule] = useState<string>('REDACT');
  const [newCardRule, setNewCardRule] = useState<string>('PARTIAL_MASK_LAST4');

  useEffect(() => {
    loadPolicies();
  }, []);

  const loadPolicies = async () => {
    setLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` };
      const res = await fetch('/api/v1/abac/policies', { headers });
      if (res.ok) {
        const data = await res.json();
        setPolicies(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runSimulation = async (role = selectedRole, table = selectedTable) => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/abac/simulate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ table_name: table, role: role })
      });
      if (res.ok) {
        setSimulation(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/abac/policies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          name: newPolicyName,
          target_table: newTable,
          role: newRole,
          row_filter_sql: newRowFilter,
          column_masking: {
            email: newEmailRule,
            ssn: newSsnRule,
            credit_card: newCardRule,
            phone: 'REDACT'
          }
        })
      });
      if (res.ok) {
        setShowCreateModal(false);
        loadPolicies();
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
            <span className="text-3xl">🛡️</span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                Enterprise ABAC & Dynamic Data Masking
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Zero-Trust Governance
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Attribute-Based Access Control (ABAC), fine-grained Row-Level Security (RLS), and real-time Column-Level Masking (CLS) simulation.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700 shrink-0">
            <button
              onClick={() => setActiveTab('policies')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'policies'
                  ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-gray-600 dark:text-gray-400'
                }`}
            >
              Access Policies ({policies.length})
            </button>
            <button
              onClick={() => {
                setActiveTab('simulator');
                if (!simulation) runSimulation();
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'simulator'
                  ? 'bg-white dark:bg-gray-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-gray-600 dark:text-gray-400'
                }`}
            >
              Policy Simulator
            </button>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>+</span> New Policy
          </button>
        </div>
      </div>

      {/* Tab 1: Policies Fleet */}
      {activeTab === 'policies' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {policies.map(pol => (
              <div
                key={pol.id}
                className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm hover:border-blue-400 transition-all space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white text-sm">{pol.name}</h3>
                    <p className="text-xs text-gray-400 font-mono mt-0.5">Table: {pol.target_table}</p>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    {pol.status}
                  </span>
                </div>

                <div className="text-xs space-y-1.5 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">Target Role:</span>
                    <span className="font-mono font-semibold text-purple-600 dark:text-purple-400">{pol.role}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">Row Filter (RLS):</span>
                    <span className="font-mono text-gray-700 dark:text-gray-300 truncate max-w-[140px]">{pol.row_filter_sql}</span>
                  </div>
                </div>

                {/* Masking Rules Badges */}
                <div className="pt-2">
                  <span className="text-[11px] text-gray-400 block mb-1.5">Active Column Rules (CLS):</span>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(pol.column_masking).map(([col, rule]) => (
                      <span key={col} className="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                        {col}: <strong className="text-blue-600 dark:text-blue-400">{rule}</strong>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    onClick={() => {
                      setSelectedRole(pol.role);
                      setSelectedTable(pol.target_table);
                      runSimulation(pol.role, pol.target_table);
                      setActiveTab('simulator');
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Simulate Policy &rarr;
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Policy Simulator */}
      {activeTab === 'simulator' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white">Live Policy Execution Sandbox</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">Simulate how queries return data based on active RLS filters and CLS masking transformations.</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-gray-500">Table:</span>
                  <select
                    value={selectedTable}
                    onChange={e => {
                      setSelectedTable(e.target.value);
                      runSimulation(selectedRole, e.target.value);
                    }}
                    className="text-xs px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono"
                  >
                    <option value="dim_customers">dim_customers (PostgreSQL)</option>
                    <option value="raw_orders">raw_orders (PostgreSQL)</option>
                    <option value="staging_orders">staging_orders (PostgreSQL)</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-gray-500">Role:</span>
                  <select
                    value={selectedRole}
                    onChange={e => {
                      setSelectedRole(e.target.value);
                      runSimulation(e.target.value, selectedTable);
                    }}
                    className="text-xs px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono"
                  >
                    <option value="finance_lead">finance_lead</option>
                    <option value="marketing_analyst">marketing_analyst</option>
                    <option value="external_auditor">external_auditor</option>
                    <option value="viewer">viewer (unprivileged)</option>
                  </select>
                </div>

                <button
                  onClick={() => runSimulation()}
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-50 transition-all shadow-sm"
                >
                  {loading ? 'Simulating...' : 'Run Simulation'}
                </button>
              </div>
            </div>

            {simulation && (
              <div className="space-y-4 pt-3">
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800 text-xs flex items-center justify-between">
                  <div>
                    <span className="font-bold text-blue-900 dark:text-blue-200">Applied Policy: </span>
                    <span className="text-blue-700 dark:text-blue-300">{simulation.policy_applied}</span>
                  </div>
                  <div className="font-mono text-gray-600 dark:text-gray-400 text-[11px]">
                    RLS Filter: {simulation.row_filter_applied} • Rows Returned: {simulation.filtered_row_count}/{simulation.raw_row_count}
                  </div>
                </div>

                {/* Side by side preview */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Unmasked Data (Raw Table) */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Raw Unmasked Dataset (Admin View)</h3>
                    <div className="border border-gray-200 dark:border-gray-800 rounded-xl overflow-x-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 font-semibold border-b border-gray-200 dark:border-gray-700">
                          <tr>
                            <th className="p-2">Name</th>
                            <th className="p-2">Email</th>
                            <th className="p-2">SSN</th>
                            <th className="p-2">Credit Card</th>
                            <th className="p-2">Country</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                          {simulation.unmasked_preview.map((row, i) => (
                            <tr key={i}>
                              <td className="p-2 font-medium">{row.full_name}</td>
                              <td className="p-2 text-gray-600 dark:text-gray-400">{row.email}</td>
                              <td className="p-2 font-mono">{row.ssn}</td>
                              <td className="p-2 font-mono">{row.credit_card}</td>
                              <td className="p-2 font-bold">{row.country}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Masked Output */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      Masked Output ({simulation.role} Persona)
                    </h3>
                    <div className="border border-emerald-300 dark:border-emerald-800/60 rounded-xl overflow-x-auto bg-emerald-50/20 dark:bg-emerald-950/10">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold border-b border-emerald-200 dark:border-emerald-800">
                          <tr>
                            <th className="p-2">Name</th>
                            <th className="p-2">Email</th>
                            <th className="p-2">SSN</th>
                            <th className="p-2">Credit Card</th>
                            <th className="p-2">Country</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-emerald-100 dark:divide-emerald-950">
                          {simulation.masked_preview.map((row, i) => (
                            <tr key={i}>
                              <td className="p-2 font-medium">{row.full_name}</td>
                              <td className="p-2 font-mono text-purple-600 dark:text-purple-400">{row.email}</td>
                              <td className="p-2 font-mono font-bold text-rose-600 dark:text-rose-400">{row.ssn}</td>
                              <td className="p-2 font-mono text-gray-600 dark:text-gray-400">{row.credit_card}</td>
                              <td className="p-2 font-bold">{row.country}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Create Policy */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Create ABAC Masking Policy</h2>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-gray-600 text-lg">&times;</button>
            </div>

            <form onSubmit={handleCreatePolicy} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Policy Name</label>
                <input
                  type="text"
                  value={newPolicyName}
                  onChange={e => setNewPolicyName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Target Table</label>
                  <input
                    type="text"
                    value={newTable}
                    onChange={e => setNewTable(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Target Role</label>
                  <input
                    type="text"
                    value={newRole}
                    onChange={e => setNewRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Row Filter SQL (RLS)</label>
                <input
                  type="text"
                  value={newRowFilter}
                  onChange={e => setNewRowFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono"
                />
              </div>

              <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-gray-800">
                <span className="font-semibold text-gray-700 dark:text-gray-300 block">Column Masking Rules (CLS)</span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-0.5">Email:</label>
                    <select
                      value={newEmailRule}
                      onChange={e => setNewEmailRule(e.target.value)}
                      className="w-full p-1.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-[11px]"
                    >
                      <option value="HASH_SHA256">HASH_SHA256</option>
                      <option value="PARTIAL_MASK_EMAIL">PARTIAL_MASK</option>
                      <option value="REDACT">REDACT</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-0.5">SSN:</label>
                    <select
                      value={newSsnRule}
                      onChange={e => setNewSsnRule(e.target.value)}
                      className="w-full p-1.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-[11px]"
                    >
                      <option value="REDACT">REDACT</option>
                      <option value="PARTIAL_MASK_LAST4">LAST4</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-gray-400 block mb-0.5">Credit Card:</label>
                    <select
                      value={newCardRule}
                      onChange={e => setNewCardRule(e.target.value)}
                      className="w-full p-1.5 rounded bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-[11px]"
                    >
                      <option value="PARTIAL_MASK_LAST4">LAST4</option>
                      <option value="REDACT">REDACT</option>
                      <option value="HASH_SHA256">HASH</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white font-bold hover:bg-blue-700 shadow-sm"
                >
                  Save Policy
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default ABACSecurityStudio;
