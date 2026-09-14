import React, { useState, useEffect } from 'react';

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

  // New Data Product Form
  const [newName, setNewName] = useState<string>('Customer Lifetime Value (LTV)');
  const [newDomain, setNewDomain] = useState<string>('dom_customer');
  const [newOwner, setNewOwner] = useState<string>('Analytics Core');
  const [newFormat, setNewFormat] = useState<string>('Apache Iceberg');
  const [newFreshness, setNewFreshness] = useState<number>(30);
  const [newTier, setNewTier] = useState<string>('INTERNAL_OPEN');
  const [newDesc, setNewDesc] = useState<string>('Predictive and historical customer lifetime value scores updated daily.');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` };
      const [domRes, prodRes] = await Promise.all([
        fetch('/api/v1/data-mesh/domains', { headers }),
        fetch('/api/v1/data-mesh/products', { headers })
      ]);
      if (domRes.ok) setDomains(await domRes.json());
      if (prodRes.ok) setProducts(await prodRes.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/v1/data-mesh/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          domain_id: newDomain,
          name: newName,
          owner_team: newOwner,
          description: newDesc,
          format: newFormat,
          slo_freshness_min: newFreshness,
          access_tier: newTier
        })
      });
      if (res.ok) {
        setShowPublishModal(false);
        loadData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const filteredProducts = selectedDomainId === 'all'
    ? products
    : products.filter(p => p.domain_id === selectedDomainId);

  return (
    <div className="p-6 max-w-auto mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">🕸️</span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                Automated Data Mesh & Domain Governance
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  Federated Architecture
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Decentralized domain ownership, self-serve data product publishing, cross-domain consumer contracts, and SLO scoring.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowPublishModal(true)}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span>+</span> Publish Data Product
          </button>
        </div>
      </div>

      {/* Domain Topologies Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {domains.map(dom => (
          <div
            key={dom.id}
            onClick={() => setSelectedDomainId(selectedDomainId === dom.id ? 'all' : dom.id)}
            className={`p-5 rounded-xl border transition-all cursor-pointer ${selectedDomainId === dom.id
                ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-500 shadow-md'
                : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
              }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white text-sm">{dom.name}</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Lead: {dom.lead_name} ({dom.lead})</p>
              </div>
              <span className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full ${dom.status === 'HEALTHY' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' :
                  'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300'
                }`}>
                {dom.status}
              </span>
            </div>

            <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 line-clamp-2">{dom.description}</p>

            <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 text-xs">
              <div>
                <span className="text-gray-400">Products:</span>
                <p className="font-bold text-gray-900 dark:text-white">{dom.data_products_count}</p>
              </div>
              <div>
                <span className="text-gray-400">SLO Score:</span>
                <p className="font-bold text-emerald-600 dark:text-emerald-400">{dom.slo_score}%</p>
              </div>
              <div>
                <span className="text-gray-400">Consumers:</span>
                <p className="font-bold text-indigo-600 dark:text-indigo-400">{dom.active_consumers_count}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Published Data Products Catalog */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">
            Published Data Products ({filteredProducts.length})
          </h2>
          {selectedDomainId !== 'all' && (
            <button
              onClick={() => setSelectedDomainId('all')}
              className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Show all domains &times;
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filteredProducts.map(prod => (
            <div
              key={prod.id}
              className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm hover:border-indigo-300 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-gray-900 dark:text-white text-sm">{prod.name}</h3>
                    <span className="text-[10px] text-gray-400 font-mono">{prod.version}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Owner: {prod.owner_team}</p>
                </div>
                <span className="px-2 py-0.5 text-xs font-black rounded bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                  Grade {prod.quality_grade}
                </span>
              </div>

              <p className="text-xs text-gray-600 dark:text-gray-300">{prod.description}</p>

              <div className="flex flex-wrap gap-1.5 pt-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                  📦 {prod.format}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300">
                  ⏱️ SLA {prod.slo_freshness_min}m
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                  👥 {prod.subscribers} Consumers
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-3 border-t border-gray-100 dark:border-gray-800 text-gray-400">
                <span>Access: <strong className="text-gray-700 dark:text-gray-300">{prod.access_tier}</strong></span>
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓ {prod.contract_status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Publish Data Product */}
      {showPublishModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-900 rounded-2xl max-w-md w-full p-6 border border-gray-200 dark:border-gray-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Publish Domain Data Product</h2>
              <button onClick={() => setShowPublishModal(false)} className="text-gray-400 hover:text-gray-600 text-lg">&times;</button>
            </div>

            <form onSubmit={handlePublish} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Product Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Target Domain</label>
                  <select
                    value={newDomain}
                    onChange={e => setNewDomain(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  >
                    {domains.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Owner Team</label>
                  <input
                    type="text"
                    value={newOwner}
                    onChange={e => setNewOwner(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Format</label>
                  <select
                    value={newFormat}
                    onChange={e => setNewFormat(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                  >
                    <option>Apache Iceberg</option>
                    <option>Delta Lake</option>
                    <option>Snowflake Table</option>
                    <option>PostgreSQL</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">SLO Max Lag (mins)</label>
                  <input
                    type="number"
                    value={newFreshness}
                    onChange={e => setNewFreshness(parseInt(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-gray-700 dark:text-gray-300 block mb-1">Description</label>
                <textarea
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPublishModal(false)}
                  className="px-3.5 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-medium"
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
