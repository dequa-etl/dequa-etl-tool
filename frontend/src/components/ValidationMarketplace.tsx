import React, { useEffect, useState } from 'react';
import {
  Store, Sparkles, ChevronRight, X,
  CheckCircle2, Loader2, Tag, Layers,
  ShoppingBag, Search, RefreshCw, Package,
} from 'lucide-react';
import { phase11Service } from '../services/api';
import { toast } from '../utils/toast';

// ── Types ──────────────────────────────────────────────────────────────────

interface MarketplaceRule {
  name: string;
  rule_type: string;
  column_name: string;
  description: string;
}

interface MarketplacePack {
  id: string;
  name: string;
  industry: string;
  description: string;
  rule_count: number;
  tags: string[];
  rules: MarketplaceRule[];
}

interface RecommendedPack {
  pack_id: string;
  pack_name: string;
  score: number;
  matched_columns: string[];
}

// ── Constants ──────────────────────────────────────────────────────────────

const INDUSTRY_META: Record<string, { emoji: string; bar: string; text: string; light: string; border: string }> = {
  banking:    { emoji: '🏦', bar: 'bg-blue-600',    text: 'text-blue-700 dark:text-blue-300',    light: 'bg-blue-50 dark:bg-blue-950/30',    border: 'border-blue-200 dark:border-blue-800' },
  retail:     { emoji: '🛒', bar: 'bg-amber-500',   text: 'text-amber-700 dark:text-amber-300',  light: 'bg-amber-50 dark:bg-amber-950/30',  border: 'border-amber-200 dark:border-amber-800' },
  healthcare: { emoji: '🏥', bar: 'bg-emerald-600', text: 'text-emerald-700 dark:text-emerald-300', light: 'bg-emerald-50 dark:bg-emerald-950/30', border: 'border-emerald-200 dark:border-emerald-800' },
  saas:       { emoji: '📊', bar: 'bg-violet-600',  text: 'text-violet-700 dark:text-violet-300',  light: 'bg-violet-50 dark:bg-violet-950/30',  border: 'border-violet-200 dark:border-violet-800' },
};

const RULE_TYPE_BADGE: Record<string, string> = {
  not_null:              'bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  unique:                'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  range:                 'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  regex:                 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  freshness:             'bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  referential_integrity: 'bg-violet-50 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
};

function industryKey(industry: string) {
  if (/bank|financ/i.test(industry)) return 'banking';
  if (/retail|ecomm/i.test(industry)) return 'retail';
  if (/health/i.test(industry)) return 'healthcare';
  return 'saas';
}

// ── Pack Detail Panel (inline, not overlay) ────────────────────────────────

const PackDetail: React.FC<{
  pack: MarketplacePack;
  onClose: () => void;
  onApply: (packId: string, replace: boolean) => Promise<void>;
  applying: boolean;
}> = ({ pack, onClose, onApply, applying }) => {
  const [replace, setReplace] = useState(false);
  const key = industryKey(pack.industry);
  const meta = INDUSTRY_META[key] || INDUSTRY_META.saas;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
      {/* Coloured top accent */}
      <div className={`h-1 w-full shrink-0 ${meta.bar}`} />

      {/* Header */}
      <div className="flex items-start gap-3 p-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <span className="text-3xl leading-none mt-0.5">{meta.emoji}</span>
        <div className="flex-1 min-w-0">
          <p className={`text-[10px] font-bold uppercase tracking-wider ${meta.text}`}>{pack.industry}</p>
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 leading-snug">{pack.name}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{pack.description}</p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <span className="flex items-center gap-1 text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full">
              <Layers size={9} /> {pack.rule_count} rules
            </span>
            {pack.tags?.map(t => (
              <span key={t} className="flex items-center gap-1 text-[10px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full text-slate-500 dark:text-slate-400">
                <Tag size={9} /> {t}
              </span>
            ))}
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors shrink-0"
        >
          <X size={16} />
        </button>
      </div>

      {/* Rules list — scrollable */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3">
          Included validation rules
          <span className="ml-2 text-slate-300 dark:text-slate-600 font-normal normal-case tracking-normal">({pack.rules?.length ?? 0})</span>
        </p>

        {!pack.rules?.length ? (
          <div className="flex flex-col items-center justify-center py-10 gap-2 text-center">
            <Layers size={24} className="text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-semibold text-slate-400">No rules loaded</p>
            <p className="text-[11px] text-slate-400">Rule details were not returned by the server.</p>
          </div>
        ) : pack.rules.map((r, i) => (
          <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/50 hover:bg-white dark:hover:bg-slate-800 transition-colors">
            <CheckCircle2 size={13} className="text-emerald-500 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-0.5">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{r.name || r.rule_type}</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${RULE_TYPE_BADGE[r.rule_type] || 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600'}`}>
                  {r.rule_type}
                </span>
              </div>
              {r.description && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{r.description}</p>
              )}
              {r.column_name && (
                <code className="text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded text-blue-600 dark:text-blue-400 mt-1 inline-block">
                  col: {r.column_name}
                </code>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Footer — always visible */}
      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-3">
        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} className="rounded border-slate-300" />
          Replace existing pipeline rules with this pack
        </label>
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-all"
          >
            Cancel
          </button>
          <button
            onClick={() => onApply(pack.id, replace)}
            disabled={applying}
            className="flex-1 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm"
          >
            {applying ? <Loader2 size={14} className="animate-spin" /> : <ShoppingBag size={14} />}
            Apply Pack
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Main Component ─────────────────────────────────────────────────────────

const ValidationMarketplace: React.FC<{ pipelineId?: number }> = ({ pipelineId }) => {
  const [packs, setPacks]               = useState<MarketplacePack[]>([]);
  const [loading, setLoading]           = useState(true);
  const [selected, setSelected]         = useState<MarketplacePack | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [applying, setApplying]         = useState(false);
  const [recommendations, setRecommendations] = useState<RecommendedPack[]>([]);
  const [columnInput, setColumnInput]   = useState('');
  const [recommending, setRecommending] = useState(false);
  const [search, setSearch]             = useState('');
  const [filterIndustry, setFilterIndustry] = useState('all');

  const fetchPacks = () => {
    setLoading(true);
    phase11Service.getMarketplacePacks()
      .then(res => setPacks(res.packs || []))
      .catch(() => toast.error('Failed to load marketplace packs'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchPacks(); }, []);

  const openPack = async (packId: string) => {
    setLoadingDetail(true);
    try {
      const res = await phase11Service.getMarketplacePack(packId);
      setSelected(res.pack);
    } catch {
      toast.error('Failed to load pack details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const applyPack = async (packId: string, replace: boolean) => {
    setApplying(true);
    try {
      const res = await phase11Service.applyMarketplacePack(packId, pipelineId, replace);
      toast.success(`Applied ${res.rules_added} rules from pack`);
      setSelected(null);
    } catch (e: any) {
      toast.error(e.message || 'Failed to apply pack');
    } finally {
      setApplying(false);
    }
  };

  const getRecommendations = async () => {
    const cols = columnInput.split(',').map(c => c.trim()).filter(Boolean);
    if (!cols.length) return;
    setRecommending(true);
    try {
      const res = await phase11Service.recommendMarketplacePack(cols);
      setRecommendations(res.recommendations || []);
    } catch {
      toast.error('Recommendation failed');
    } finally {
      setRecommending(false);
    }
  };

  const filteredPacks = packs.filter(p => {
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.description.toLowerCase().includes(search.toLowerCase());
    const matchIndustry = filterIndustry === 'all' || industryKey(p.industry) === filterIndustry;
    return matchSearch && matchIndustry;
  });

  const industries = ['all', ...Array.from(new Set(packs.map(p => industryKey(p.industry))))];

  return (
    /* Outer wrapper fills available height — uses flex-row when a pack is selected */
    <div className={`flex gap-5 min-h-0 ${selected ? 'items-start' : ''}`}>

      {/* ── LEFT: list column ── */}
      <div className={`flex flex-col gap-5 min-w-0 transition-all duration-300 ${selected ? 'w-[55%]' : 'w-full'}`}>

        {/* Filter / search toolbar */}
        <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl shrink-0">
              <Store size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Validation Marketplace</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Industry-curated rule packs — apply in one click</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-52">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search packs…"
                className="w-full pl-8 pr-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <select
              value={filterIndustry}
              onChange={e => setFilterIndustry(e.target.value)}
              className="px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {industries.map(i => (
                <option key={i} value={i}>{i === 'all' ? 'All Industries' : i.charAt(0).toUpperCase() + i.slice(1)}</option>
              ))}
            </select>
            <button
              onClick={fetchPacks}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700/50 bg-white dark:bg-slate-950/50 text-slate-400 hover:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              title="Refresh"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* AI Recommender */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/50 rounded-2xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-blue-500" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">AI Pack Recommender</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 ml-1">AI</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Enter column names (comma-separated) to get an industry pack suggestion</p>
          <div className="flex gap-2">
            <input
              value={columnInput}
              onChange={e => setColumnInput(e.target.value)}
              placeholder="e.g. patient_id, diagnosis_code, admission_date"
              onKeyDown={e => e.key === 'Enter' && getRecommendations()}
              className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
            />
            <button
              onClick={getRecommendations}
              disabled={!columnInput.trim() || recommending}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
            >
              {recommending ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              Recommend
            </button>
          </div>

          {recommendations.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Recommended packs</p>
              {recommendations.map(r => {
                const rec = packs.find(p => p.id === r.pack_id);
                const key = rec ? industryKey(rec.industry) : 'saas';
                const meta = INDUSTRY_META[key] || INDUSTRY_META.saas;
                return (
                  <div
                    key={r.pack_id}
                    onClick={() => openPack(r.pack_id)}
                    className="flex items-center gap-3 p-3.5 bg-blue-50/60 dark:bg-blue-950/20 rounded-xl border border-blue-200 dark:border-blue-800 cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors group"
                  >
                    <span className="text-xl">{meta.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{r.pack_name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.matched_columns?.length} column{r.matched_columns?.length !== 1 ? 's' : ''} matched · {(r.score * 100).toFixed(0)}% confidence
                      </p>
                    </div>
                    <span className="text-[10px] bg-blue-600 text-white font-bold px-2 py-0.5 rounded-full shrink-0">Best Match</span>
                    <ChevronRight size={14} className="text-slate-400 group-hover:text-blue-500 transition-colors shrink-0" />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pack grid */}
        {loading ? (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-16 flex flex-col items-center justify-center gap-3">
            <Loader2 size={32} className="animate-spin text-blue-500" />
            <p className="text-sm text-slate-400">Loading packs…</p>
          </div>
        ) : filteredPacks.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-16 flex flex-col items-center justify-center gap-3">
            <Package size={32} className="text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-500">{search || filterIndustry !== 'all' ? 'No packs match your filter' : 'No packs available'}</p>
            {(search || filterIndustry !== 'all') && (
              <button onClick={() => { setSearch(''); setFilterIndustry('all'); }} className="text-xs text-blue-500 hover:underline">Clear filters</button>
            )}
          </div>
        ) : (
          <div className={`grid gap-4 ${selected ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
            {filteredPacks.map(pack => {
              const key = industryKey(pack.industry);
              const meta = INDUSTRY_META[key] || INDUSTRY_META.saas;
              const isActive = selected?.id === pack.id;
              return (
                <div
                  key={pack.id}
                  onClick={() => openPack(pack.id)}
                  className={`relative bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] transition-all duration-200 group cursor-pointer overflow-hidden hover:-translate-y-0.5 hover:shadow-md ${
                    isActive
                      ? 'border-blue-400 dark:border-blue-600 ring-2 ring-blue-200 dark:ring-blue-800'
                      : 'border-slate-200/60 dark:border-slate-700/50 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {/* Top accent bar */}
                  <div className={`absolute top-0 left-0 right-0 h-1 ${meta.bar}`} />

                  <div className="flex items-start gap-3 pt-1">
                    <span className="text-2xl shrink-0">{meta.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className={`text-[10px] font-bold uppercase tracking-wider ${meta.text}`}>{pack.industry}</p>
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 leading-snug">{pack.name}</h3>
                        </div>
                        {loadingDetail && isActive
                          ? <Loader2 size={14} className="animate-spin text-blue-500 shrink-0 mt-1" />
                          : <ChevronRight size={15} className="text-slate-300 dark:text-slate-600 group-hover:text-blue-500 transition-colors shrink-0 mt-1" />
                        }
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">{pack.description}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 mt-3 flex-wrap">
                    <span className="flex items-center gap-1 text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full text-slate-600 dark:text-slate-300">
                      <Layers size={9} /> {pack.rule_count} rules
                    </span>
                    {pack.tags?.slice(0, 2).map(t => (
                      <span key={t} className="flex items-center gap-1 text-[10px] bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full text-slate-500 dark:text-slate-400">
                        <Tag size={9} /> {t}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── RIGHT: detail panel (inline, same height as list) ── */}
      {selected && (
        <div className="w-[45%] shrink-0 sticky top-0" style={{ height: 'calc(100vh - 180px)' }}>
          <PackDetail
            pack={selected}
            onClose={() => setSelected(null)}
            onApply={applyPack}
            applying={applying}
          />
        </div>
      )}
    </div>
  );
};

export default ValidationMarketplace;
