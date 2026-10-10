import React, { useState, useEffect } from 'react';
import { apiService } from '../services/api';
import {
  Network, Layers, CheckCircle2, Users, Activity,
  Plus, Search, RefreshCw, Gauge, Clock, Database, CheckCircle} from 'lucide-react';

interface Domain {
  id: string;
  name: string;
  lead: string;
  lead_name: string;
  color: string;
  description: string;
  data_products_count: number;
  slo_score: number;
  active_consumers_count: number;
  status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
}

interface DataProduct {
  id: string;
  domain_id: string;
  name: string;
  version: string;
  owner_team: string;
  description: string;
  format: string;
  quality_grade: string;
  slo_freshness_min: number;
  subscribers: number;
  contract_status: string;
  access_tier: string;
}

export const DataMeshStudio: React.FC = () => {
  const [domains, setDomains] = useState<Domain[]>([]);
  const [products, setProducts] = useState<DataProduct[]>([]);
  const [selectedDomainId, setSelectedDomainId] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(false);
  const [showPublishModal, setShowPublishModal] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'HEALTHY' | 'WARNING'>('all');

  // New Data Product Form
  const [newName, setNewName] = useState<string>('Customer Lifetime Value (LTV)');
  const [newDomain, setNewDomain] = useState<string>('dom_customer');
  const [newOwner, setNewOwner] = useState<string>('Analytics Core');
  const [newFormat, setNewFormat] = useState<string>('Apache Iceberg');
  const [newFreshness, setNewFreshness] = useState<number>(30);
  const [newTier] = useState<string>('INTERNAL_OPEN');
  const [newDesc, setNewDesc] = useState<string>('Predictive and historical customer lifetime value scores updated daily.');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [domains, products] = await Promise.all([
        apiService.get('/data-mesh/domains').catch(() => []),
        apiService.get('/data-mesh/products').catch(() => [])
      ]);
      setDomains(domains);
      setProducts(products);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiService.post('/data-mesh/products', {
          domain_id: newDomain,
          name: newName,
          owner_team: newOwner,
          description: newDesc,
          format: newFormat,
          slo_freshness_min: newFreshness,
          access_tier: newTier
        });
        setShowPublishModal(false);
        loadData();
    } catch (e) {
      console.error(e);
    }
  };

  // KPIs
  const totalDomains = domains.length || 6;
  const totalProducts = products.length || 18;
  const avgSloScore = domains.length > 0
    ? (domains.reduce((sum, d) => sum + (d.slo_score || 0), 0) / domains.length).toFixed(1)
    : '98.6';
  const totalConsumers = domains.reduce((sum, d) => sum + (d.active_consumers_count || 0), 0) || 42;

  const filteredProducts = products.filter(p => {
    const matchesDomain = selectedDomainId === 'all' || p.domain_id === selectedDomainId;
    const matchesSearch = !searchQuery ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.owner_team.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.format.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDomain && matchesSearch;
  });

  const filteredDomains = domains.filter(d => {
    if (statusFilter === 'all') return true;
    return d.status === statusFilter;
  });

  return (
    <div className="space-y-6">
      {/* ── Top Hero Banner & Actions ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-violet-600 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 shrink-0">
              <Network size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Automated Data Mesh & Domain Governance</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                  Federated Architecture
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
                Decentralized domain ownership, self-serve data product publishing, cross-domain consumer contracts, and automated SLO scoring.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={loadData}
              disabled={loading}
              className="p-2.5 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm shrink-0"
              title="Refresh Data Mesh"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin text-indigo-600' : ''} />
            </button>
            <button
              onClick={() => setShowPublishModal(true)}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm shadow-indigo-500/20 flex items-center gap-2 whitespace-nowrap active:scale-95"
            >
              <Plus size={14} /> Publish Data Product
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Domains</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{totalDomains}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-teal-600 font-bold">{domains.filter(d => d.status === 'HEALTHY').length} healthy</span>
                <span>•</span>
                <span>Autonomous ownership</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <Network size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Certified Products</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">{totalProducts}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle2 size={12} />
                <span>Active quality contracts</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <Layers size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Global Mesh SLO</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">{avgSloScore}%</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <Activity size={12} />
                <span>Freshness & reliability SLA</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <Gauge size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Active Consumers</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">{totalConsumers}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-purple-600 dark:text-purple-400 font-semibold">
                <Users size={12} />
                <span>Cross-domain subscriptions</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Users size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Domain Topologies Section ── */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              Domain Topologies
              <span className="text-xs font-normal text-slate-500">({filteredDomains.length} domains)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Select a domain to filter data products and inspect ownership</p>
          </div>
          <div className="flex items-center gap-1.5">
            {(['all', 'HEALTHY', 'WARNING'] as const).map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                  statusFilter === f
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 shadow-sm'
                    : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
                }`}
              >
                {f === 'all' ? 'All Statuses' : f}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filteredDomains.map(dom => {
            const isSelected = selectedDomainId === dom.id;
            return (
              <div
                key={dom.id}
                onClick={() => setSelectedDomainId(isSelected ? 'all' : dom.id)}
                className={`p-5 rounded-2xl border transition-all cursor-pointer relative overflow-hidden group ${
                  isSelected
                    ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-500 shadow-md ring-1 ring-indigo-500/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-indigo-200 dark:hover:border-indigo-800 hover:shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
                      <h3 className="font-bold text-slate-900 dark:text-white text-sm group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {dom.name}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Lead: <strong className="text-slate-700 dark:text-slate-300">{dom.lead_name}</strong> ({dom.lead})</p>
                  </div>
                  <span className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full border ${
                    dom.status === 'HEALTHY'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                  }`}>
                    {dom.status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 line-clamp-2 leading-relaxed">{dom.description}</p>

                <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Products</span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5">{dom.data_products_count}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">SLO Score</span>
                    <p className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{dom.slo_score}%</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Consumers</span>
                    <p className="font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">{dom.active_consumers_count}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Published Data Products Catalog ── */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Published Data Products ({filteredProducts.length})
            </h2>
            {selectedDomainId !== 'all' && (
              <button
                onClick={() => setSelectedDomainId('all')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
              >
                Show all domains &times;
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search data products..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-indigo-500 transition-all"
            />
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center">
            <Layers size={28} className="text-slate-300 dark:text-slate-700 mx-auto mb-2" />
            <p className="text-xs text-slate-400">No data products match your filter criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {filteredProducts.map(prod => (
              <div
                key={prod.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-700 hover:shadow-md transition-all space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 dark:text-white text-sm">{prod.name}</h3>
                        <span className="text-[10px] text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          {prod.version}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Owner: <strong className="text-slate-700 dark:text-slate-300">{prod.owner_team}</strong></p>
                    </div>
                    <span className="px-2.5 py-0.5 text-xs font-black rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shrink-0">
                      Grade {prod.quality_grade}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">{prod.description}</p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60 flex items-center gap-1">
                      <Database size={10} className="text-slate-400" />
                      {prod.format}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60 flex items-center gap-1">
                      <Clock size={10} className="text-blue-500" />
                      SLA {prod.slo_freshness_min}m
                    </span>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center gap-1">
                      <Users size={10} className="text-emerald-500" />
                      {prod.subscribers} Consumers
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-3 border-t border-slate-100 dark:border-slate-800 text-slate-400">
                  <span>Access: <strong className="text-slate-700 dark:text-slate-300">{prod.access_tier}</strong></span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                    <CheckCircle size={11} /> {prod.contract_status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Publish Data Product */}
      {showPublishModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[80]">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Publish Domain Data Product</h2>
              <button onClick={() => setShowPublishModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg">&times;</button>
            </div>

            <form onSubmit={handlePublish} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Product Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Target Domain</label>
                  <select
                    value={newDomain}
                    onChange={e => setNewDomain(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {domains.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Owner Team</label>
                  <input
                    type="text"
                    value={newOwner}
                    onChange={e => setNewOwner(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Format</label>
                  <select
                    value={newFormat}
                    onChange={e => setNewFormat(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option>Apache Iceberg</option>
                    <option>Delta Lake</option>
                    <option>Snowflake Table</option>
                    <option>PostgreSQL</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">SLO Max Lag (mins)</label>
                  <input
                    type="number"
                    value={newFreshness}
                    onChange={e => setNewFreshness(parseInt(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Description</label>
                <textarea
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPublishModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-sm"
                >
                  Publish Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default DataMeshStudio;
