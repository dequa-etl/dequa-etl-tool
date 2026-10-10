import React, { useState, useEffect } from 'react';
import {
  Database,
  Sparkles,
  Activity,
  CheckCircle2,
  Gauge,
  Cpu,
  Layers,
  TrendingDown,
  Target,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { apiService } from '../services/api';

interface VectorCollection {
  id: string;
  name: string;
  provider: string;
  dimensions: number;
  metric: string;
  total_vectors: number;
  orphan_chunks: number;
  drift_score: number;
  avg_latency_ms: number;
  index_freshness: string;
  status: 'healthy' | 'warning' | 'critical';
  model: string;
}

interface DriftTrendPoint {
  date: string;
  drift_score: number;
  cosine_sim_baseline: number;
  norm_divergence: number;
}

interface SimilarityBin {
  similarity_bin: string;
  count: number;
}

interface DriftResult {
  collection_name: string;
  provider: string;
  current_drift_score: number;
  drift_severity: string;
  drift_trend_14d: DriftTrendPoint[];
  cosine_similarity_distribution: SimilarityBin[];
  recommendation: string;
}

interface ChunkResult {
  chunk_id: string;
  score: number;
  text: string;
  source_doc: string;
  relevance_verdict: string;
  token_count: number;
}

interface QueryResult {
  query: string;
  collection: string;
  chunks_retrieved: number;
  top_similarity_score: number;
  mrr: number;
  ndcg_score: number;
  retrieval_chunks: ChunkResult[];
  query_latency_ms: number;
}

export const VectorRAGInspector: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'collections' | 'drift' | 'evaluator' | 'guardrails'>('collections');
  const [collections, setCollections] = useState<VectorCollection[]>([]);
  const [selectedCol, setSelectedCol] = useState<string>('dequa_postgresql_knowledge_base');
  const [driftData, setDriftData] = useState<DriftResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('How does multi-database reconciliation work?');
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);

  // Guardrail state
  const [contextText, setContextText] = useState<string>(
    'Dequa ETL executes autonomous reconciliation across distributed databases using vector-accelerated DuckDB engines.'
  );
  const [generatedAnswer, setGeneratedAnswer] = useState<string>(
    'Dequa ETL performs automated multi-database reconciliation with DuckDB.'
  );
  const [guardResult, setGuardResult] = useState<any>(null);

  useEffect(() => {
    loadCollections();
  }, []);

  const loadCollections = async () => {
    setLoading(true);
    try {
      const data = await apiService.get('/vector-rag/collections').catch(() => []);
      setCollections(data);
      if (data && data.length > 0) {
        setSelectedCol(data[0].name);
        loadDrift(data[0].name);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadDrift = async (colName: string) => {
    setLoading(true);
    try {
      const res = await apiService.post('/vector-rag/inspect-drift', {
        collection_name: colName,
        baseline_window_days: 30,
      });
      setDriftData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runSemanticEvaluation = async () => {
    setLoading(true);
    try {
      const res = await apiService.post('/vector-rag/test-query', {
        query: searchQuery,
        collection_name: selectedCol,
        top_k: 5,
      });
      setQueryResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runHallucinationGuard = async () => {
    setLoading(true);
    try {
      const res = await apiService.post('/vector-rag/hallucination-guard', {
        context_chunks: [contextText],
        generated_answer: generatedAnswer,
      });
      setGuardResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const totalVectors = collections.reduce((acc, c) => acc + c.total_vectors, 0);

  const subTabs = [
    { id: 'collections', label: 'Collections Fleet', icon: Layers },
    { id: 'drift', label: 'Embedding Drift', icon: TrendingDown },
    { id: 'evaluator', label: 'RAG Evaluator', icon: Target },
    { id: 'guardrails', label: 'Hallucination Guard', icon: ShieldCheck },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Studio Action Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
            <Sparkles size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Vector DB & RAG Quality Inspector
              </h2>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                AI Quality Guard
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Audit vector embedding drift, orphan chunks, semantic retrieval relevance (MRR/NDCG), and LLM hallucination guardrails.
            </p>
          </div>
        </div>

        {/* Subtab Navigation */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 overflow-x-auto">
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                  activeSubTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-sm border border-slate-200 dark:border-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Flagship KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-teal hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Active Collections</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">{collections.length} Indexes</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="text-teal-600 font-bold">4 providers</span>
                <span>•</span>
                <span>Pinecone, Qdrant, pgvector</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center icon-glow-teal">
              <Database size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Vectors Monitored</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">{totalVectors.toLocaleString()}</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-purple-600 dark:text-purple-400 font-semibold">
                <Cpu size={12} />
                <span>High-dimensional embeddings</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Sparkles size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Mean Drift Score</p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 leading-none">0.082</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <Activity size={12} />
                <span>Within 0.15 drift tolerance</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <Activity size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Mean Retrieval NDCG</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">0.965</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle2 size={12} />
                <span>High semantic alignment</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <Gauge size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* Subtab 1: Collections Fleet */}
      {activeSubTab === 'collections' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {collections.map((col) => (
              <div
                key={col.id}
                className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-purple-300 dark:hover:border-purple-700 transition-all"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{col.name}</span>
                      <span className="px-2 py-0.5 text-xs font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {col.provider}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Model: {col.model} ({col.dimensions} dims, {col.metric})
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                      col.status === 'healthy'
                        ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                        : col.status === 'warning'
                        ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    }`}
                  >
                    {col.status.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-500">Vectors:</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{col.total_vectors.toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Drift Index:</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{col.drift_score}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Avg Latency:</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">{col.avg_latency_ms} ms</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-slate-400">Orphan Chunks: {col.orphan_chunks}</span>
                  <button
                    onClick={() => {
                      setSelectedCol(col.name);
                      loadDrift(col.name);
                      setActiveSubTab('drift');
                    }}
                    className="text-xs font-medium text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                  >
                    Inspect Vector Drift &rarr;
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subtab 2: Embedding Drift */}
      {activeSubTab === 'drift' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Temporal Embedding Vector Drift</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tracks cosine similarity divergence from baseline reference vectors over the past 14 days.</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={selectedCol}
                  onChange={(e) => {
                    setSelectedCol(e.target.value);
                    loadDrift(e.target.value);
                  }}
                  className="text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  {collections.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} ({c.provider})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => loadDrift(selectedCol)}
                  disabled={loading}
                  className="text-xs px-3 py-2 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-700 disabled:opacity-50 transition-colors"
                >
                  {loading ? 'Analyzing...' : 'Refresh Drift'}
                </button>
              </div>
            </div>

            {driftData && (
              <div className="space-y-5 pt-2">
                {/* 14-day trend visual bars */}
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center justify-between">
                    <span>14-Day Drift Score Trend</span>
                    <span className="text-xs text-purple-600 dark:text-purple-400 font-normal">{driftData.recommendation}</span>
                  </div>

                  {/* Horizontal Bar Chart with 15 time columns */}
                  <div className="flex items-end gap-1.5 sm:gap-2 h-44 pt-6 px-1">
                    {driftData.drift_trend_14d.map((pt, idx) => {
                      const heightPercent = Math.min(100, Math.max(12, Math.round(pt.drift_score * 350)));
                      const isHigh = pt.drift_score > 0.15;
                      return (
                        <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group relative min-w-0">
                          {/* Drift score label on hover */}
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {pt.drift_score}
                          </span>

                          {/* Bar wrapper */}
                          <div className="w-full flex-1 flex items-end justify-center">
                            <div
                              style={{ height: `${heightPercent}%` }}
                              className={`w-full max-w-[28px] rounded-t-md transition-all duration-200 group-hover:brightness-110 shadow-sm ${
                                isHigh ? 'bg-rose-500 dark:bg-rose-400' : 'bg-purple-500 dark:bg-purple-400'
                              }`}
                            />
                          </div>

                          {/* Date label */}
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate mt-1">
                            {pt.date.slice(5)}
                          </span>

                          {/* Tooltip */}
                          <div className="absolute bottom-full mb-2 hidden group-hover:block bg-slate-900 text-white text-[11px] p-2.5 rounded-lg shadow-xl z-30 whitespace-nowrap pointer-events-none border border-slate-700">
                            <div className="font-bold text-purple-300">Date: {pt.date}</div>
                            <div className="text-slate-200 mt-0.5">
                              Drift Score: <span className="font-semibold text-white">{pt.drift_score}</span>
                            </div>
                            <div className="text-slate-300">
                              Sim to Baseline: <span className="font-semibold text-white">{pt.cosine_sim_baseline}</span>
                            </div>
                            <div className="text-slate-300">
                              Divergence: <span className="font-semibold text-white">{pt.norm_divergence}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Similarity Histogram */}
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Cosine Similarity Distribution</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    {driftData.cosine_similarity_distribution.map((bin, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                        <span className="text-slate-500 text-[11px]">{bin.similarity_bin}</span>
                        <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">{bin.count.toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtab 3: RAG Evaluator */}
      {activeSubTab === 'evaluator' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">RAG Retrieval Semantic Evaluator</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Test query retrieval performance, semantic relevance, and ranking metrics (MRR & NDCG).</p>

            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter evaluation query..."
                className="flex-1 text-xs px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400"
              />
              <button
                onClick={runSemanticEvaluation}
                disabled={loading}
                className="text-xs px-4 py-2.5 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-700 disabled:opacity-50 transition-colors"
              >
                {loading ? 'Evaluating...' : 'Run Query Evaluation'}
              </button>
            </div>

            {queryResult && (
              <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-purple-50 dark:bg-purple-950/40 rounded-lg border border-purple-200 dark:border-purple-800">
                    <span className="text-xs text-purple-700 dark:text-purple-300">NDCG Score</span>
                    <p className="text-xl font-bold text-purple-900 dark:text-purple-100">{queryResult.ndcg_score}</p>
                  </div>
                  <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800">
                    <span className="text-xs text-blue-700 dark:text-blue-300">MRR (Mean Reciprocal Rank)</span>
                    <p className="text-xl font-bold text-blue-900 dark:text-blue-100">{queryResult.mrr}</p>
                  </div>
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800">
                    <span className="text-xs text-emerald-700 dark:text-emerald-300">Top Similarity</span>
                    <p className="text-xl font-bold text-emerald-900 dark:text-emerald-100">{queryResult.top_similarity_score}</p>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                    <span className="text-xs text-slate-500">Latency</span>
                    <p className="text-xl font-bold text-slate-900 dark:text-white">{queryResult.query_latency_ms} ms</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Retrieved Chunks</h3>
                  {queryResult.retrieval_chunks.map((chk, i) => (
                    <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-purple-600 dark:text-purple-400">
                          {chk.chunk_id} • {chk.source_doc}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200 text-[10px] font-bold">
                          Similarity: {chk.score}
                        </span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200">{chk.text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtab 4: Hallucination Guard */}
      {activeSubTab === 'guardrails' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">LLM Output Grounding & Hallucination Guard</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ensure LLM generation strictly adheres to retrieved context chunks without fabricating unsourced claims.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Retrieved Context Chunk</label>
                <textarea
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  rows={4}
                  className="w-full text-xs p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">Generated LLM Answer</label>
                <textarea
                  value={generatedAnswer}
                  onChange={(e) => setGeneratedAnswer(e.target.value)}
                  rows={4}
                  className="w-full text-xs p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <button
              onClick={runHallucinationGuard}
              disabled={loading}
              className="text-xs px-4 py-2.5 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-700 disabled:opacity-50 transition-colors"
            >
              {loading ? 'Verifying Grounding...' : 'Verify Grounding & Hallucination Risk'}
            </button>

            {guardResult && (
              <div className="p-4 rounded-xl border bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Guardrail Verdict</span>
                  <span
                    className={`flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full ${
                      guardResult.is_grounded
                        ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                        : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    }`}
                  >
                    {guardResult.is_grounded ? (
                      <>
                        <CheckCircle2 size={13} />
                        <span>FACTUALLY GROUNDED</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle size={13} />
                        <span>POTENTIAL HALLUCINATION</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-2 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-500">Faithfulness Score:</span>
                    <p className="font-bold text-slate-900 dark:text-white">{guardResult.faithfulness_score * 100}%</p>
                  </div>
                  <div className="p-2 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-500">Context Coverage:</span>
                    <p className="font-bold text-slate-900 dark:text-white">{Math.round(guardResult.context_coverage_ratio * 100)}%</p>
                  </div>
                  <div className="p-2 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-500">Risk Level:</span>
                    <p className="font-bold text-slate-900 dark:text-white">{guardResult.hallucination_risk}</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400">{guardResult.recommendation}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default VectorRAGInspector;
