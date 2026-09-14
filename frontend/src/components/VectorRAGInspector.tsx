import React, { useState, useEffect } from 'react';
import { api } from '../services/api';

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
  const [selectedCol, setSelectedCol] = useState<string>('enterprise_docs_v3');
  const [driftData, setDriftData] = useState<DriftResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('How does multi-database reconciliation work?');
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);

  // Guardrail state
  const [contextText, setContextText] = useState<string>('Dequa ETL executes autonomous reconciliation across distributed databases using vector-accelerated DuckDB engines.');
  const [generatedAnswer, setGeneratedAnswer] = useState<string>('Dequa ETL performs automated multi-database reconciliation with DuckDB.');
  const [guardResult, setGuardResult] = useState<any>(null);

  useEffect(() => {
    loadCollections();
  }, []);

  const loadCollections = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/vector-rag/collections', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        setCollections(data);
        if (data.length > 0) {
          setSelectedCol(data[0].name);
          loadDrift(data[0].name);
        }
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
      const res = await fetch('/api/v1/vector-rag/inspect-drift', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ collection_name: colName, baseline_window_days: 30 })
      });
      if (res.ok) {
        const data = await res.json();
        setDriftData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runSemanticEvaluation = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/vector-rag/test-query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ query: searchQuery, collection_name: selectedCol, top_k: 5 })
      });
      if (res.ok) {
        const data = await res.json();
        setQueryResult(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runHallucinationGuard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/vector-rag/hallucination-guard', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({
          context_chunks: [contextText],
          generated_answer: generatedAnswer
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGuardResult(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const totalVectors = collections.reduce((acc, c) => acc + c.total_vectors, 0);

  return (
    <div className="p-6 max-w-auto mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">🔮</span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                Vector DB & RAG Quality Inspector
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                  AI Quality Guard
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Audit vector embedding drift, orphan chunks, semantic retrieval relevance (MRR/NDCG), and LLM hallucination guardrails.
              </p>
            </div>
          </div>
        </div>

        {/* Subtab Navigation */}
        <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700 shrink-0 overflow-x-auto">
          {[
            { id: 'collections', label: 'Collections Fleet', icon: '🗄️' },
            { id: 'drift', label: 'Embedding Drift', icon: '📉' },
            { id: 'evaluator', label: 'RAG Evaluator', icon: '🎯' },
            { id: 'guardrails', label: 'Hallucination Guard', icon: '🛡️' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeSubTab === tab.id
                  ? 'bg-white dark:bg-gray-900 text-purple-600 dark:text-purple-400 shadow-sm border border-gray-200 dark:border-gray-700'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                }`}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Active Collections</div>
          <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1">{collections.length} Indexes</div>
          <div className="text-xs text-green-600 dark:text-green-400 mt-1 flex items-center gap-1">
            <span>●</span> Pinecone, Qdrant, pgvector, Milvus
          </div>
        </div>

        <div className="bg-white dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Total Vectors Monitored</div>
          <div className="text-2xl font-bold text-purple-600 dark:text-purple-400 mt-1">{totalVectors.toLocaleString()}</div>
          <div className="text-xs text-gray-500 mt-1">Across 4 Vector Providers</div>
        </div>

        <div className="bg-white dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Mean Drift Score</div>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">0.082</div>
          <div className="text-xs text-green-600 dark:text-green-400 mt-1">✓ Within 0.15 threshold</div>
        </div>

        <div className="bg-white dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
          <div className="text-xs text-gray-500 dark:text-gray-400 font-medium">Mean Retrieval NDCG</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">0.965</div>
          <div className="text-xs text-gray-500 mt-1">High semantic alignment</div>
        </div>
      </div>

      {/* Subtab 1: Collections Fleet */}
      {activeSubTab === 'collections' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {collections.map(col => (
              <div
                key={col.id}
                className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm hover:border-purple-300 dark:hover:border-purple-700 transition-all"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-gray-900 dark:text-white">{col.name}</span>
                      <span className="px-2 py-0.5 text-xs font-medium rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                        {col.provider}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Model: {col.model} ({col.dimensions} dims, {col.metric})</p>
                  </div>
                  <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${col.status === 'healthy' ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' :
                      col.status === 'warning' ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300' :
                        'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    }`}>
                    {col.status.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 text-xs">
                  <div>
                    <span className="text-gray-500">Vectors:</span>
                    <p className="font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{col.total_vectors.toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Drift Index:</span>
                    <p className="font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{col.drift_score}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Avg Latency:</span>
                    <p className="font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{col.avg_latency_ms} ms</p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-gray-400">Orphan Chunks: {col.orphan_chunks}</span>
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
          <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Temporal Embedding Vector Drift</h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">Tracks cosine similarity divergence from baseline reference vectors over the past 14 days.</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={selectedCol}
                  onChange={(e) => {
                    setSelectedCol(e.target.value);
                    loadDrift(e.target.value);
                  }}
                  className="text-xs px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
                >
                  {collections.map(c => <option key={c.id} value={c.name}>{c.name} ({c.provider})</option>)}
                </select>
                <button
                  onClick={() => loadDrift(selectedCol)}
                  disabled={loading}
                  className="text-xs px-3 py-2 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-700 disabled:opacity-50"
                >
                  {loading ? 'Analyzing...' : 'Refresh Drift'}
                </button>
              </div>
            </div>

            {driftData && (
              <div className="space-y-5 pt-2">
                {/* 14-day trend visual bars */}
                <div className="bg-gray-50 dark:bg-gray-800/60 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                  <div className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center justify-between">
                    <span>14-Day Drift Score Trend</span>
                    <span className="text-xs text-purple-600 dark:text-purple-400 font-normal">{driftData.recommendation}</span>
                  </div>
                  <div className="grid grid-cols-15 gap-1 items-end h-32 pt-4">
                    {driftData.drift_trend_14d.map((pt, idx) => {
                      const heightPercent = Math.min(100, Math.max(10, pt.drift_score * 350));
                      const isHigh = pt.drift_score > 0.15;
                      return (
                        <div key={idx} className="flex flex-col items-center gap-1 group relative">
                          <div
                            style={{ height: `${heightPercent}%` }}
                            className={`w-full rounded-t transition-all ${isHigh ? 'bg-red-500 dark:bg-red-400' : 'bg-purple-500 dark:bg-purple-400'
                              }`}
                          />
                          <span className="text-[9px] text-gray-400 truncate max-w-[28px]">{pt.date.slice(5)}</span>

                          {/* Tooltip */}
                          <div className="absolute bottom-full mb-2 hidden group-hover:block bg-gray-900 text-white text-[10px] p-2 rounded shadow-lg z-10 whitespace-nowrap">
                            Date: {pt.date}<br />
                            Drift: {pt.drift_score}<br />
                            Sim to Baseline: {pt.cosine_sim_baseline}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Similarity Histogram */}
                <div>
                  <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">Cosine Similarity Distribution</h3>
                  <div className="grid grid-cols-5 gap-2 text-xs">
                    {driftData.cosine_similarity_distribution.map((bin, idx) => (
                      <div key={idx} className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                        <span className="text-gray-500 text-[11px]">{bin.similarity_bin}</span>
                        <p className="text-sm font-bold text-gray-900 dark:text-white mt-1">{bin.count.toLocaleString()}</p>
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
          <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">RAG Retrieval Semantic Evaluator</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Test query retrieval performance, semantic relevance, and ranking metrics (MRR & NDCG).</p>

            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter evaluation query..."
                className="flex-1 text-xs px-3.5 py-2.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white"
              />
              <button
                onClick={runSemanticEvaluation}
                disabled={loading}
                className="text-xs px-4 py-2.5 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-700 disabled:opacity-50"
              >
                {loading ? 'Evaluating...' : 'Run Query Evaluation'}
              </button>
            </div>

            {queryResult && (
              <div className="space-y-4 pt-3 border-t border-gray-100 dark:border-gray-800">
                <div className="grid grid-cols-4 gap-3">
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
                  <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
                    <span className="text-xs text-gray-500">Latency</span>
                    <p className="text-xl font-bold text-gray-900 dark:text-white">{queryResult.query_latency_ms} ms</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300">Retrieved Chunks</h3>
                  {queryResult.retrieval_chunks.map((chk, i) => (
                    <div key={i} className="p-3 bg-gray-50 dark:bg-gray-800/60 rounded-lg border border-gray-200 dark:border-gray-700 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-purple-600 dark:text-purple-400">{chk.chunk_id} • {chk.source_doc}</span>
                        <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200 text-[10px] font-bold">
                          Similarity: {chk.score}
                        </span>
                      </div>
                      <p className="text-xs text-gray-800 dark:text-gray-200">{chk.text}</p>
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
          <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">LLM Output Grounding & Hallucination Guard</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Ensure LLM generation strictly adheres to retrieved context chunks without fabricating unsourced claims.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 block mb-1">Retrieved Context Chunk</label>
                <textarea
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  rows={4}
                  className="w-full text-xs p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 block mb-1">Generated LLM Answer</label>
                <textarea
                  value={generatedAnswer}
                  onChange={(e) => setGeneratedAnswer(e.target.value)}
                  rows={4}
                  className="w-full text-xs p-3 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <button
              onClick={runHallucinationGuard}
              disabled={loading}
              className="text-xs px-4 py-2.5 rounded-lg bg-purple-600 text-white font-medium hover:bg-purple-700 disabled:opacity-50"
            >
              {loading ? 'Verifying Grounding...' : 'Verify Grounding & Hallucination Risk'}
            </button>

            {guardResult && (
              <div className="p-4 rounded-xl border bg-gray-50 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-800 dark:text-gray-200">Guardrail Verdict</span>
                  <span className={`px-3 py-1 text-xs font-bold rounded-full ${guardResult.is_grounded ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300' :
                      'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300'
                    }`}>
                    {guardResult.is_grounded ? '✓ FACTUALLY GROUNDED' : '⚠️ POTENTIAL HALLUCINATION'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-2 bg-white dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-800">
                    <span className="text-gray-500">Faithfulness Score:</span>
                    <p className="font-bold text-gray-900 dark:text-white">{guardResult.faithfulness_score * 100}%</p>
                  </div>
                  <div className="p-2 bg-white dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-800">
                    <span className="text-gray-500">Context Coverage:</span>
                    <p className="font-bold text-gray-900 dark:text-white">{Math.round(guardResult.context_coverage_ratio * 100)}%</p>
                  </div>
                  <div className="p-2 bg-white dark:bg-gray-900 rounded border border-gray-200 dark:border-gray-800">
                    <span className="text-gray-500">Risk Level:</span>
                    <p className="font-bold text-gray-900 dark:text-white">{guardResult.hallucination_risk}</p>
                  </div>
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-400">{guardResult.recommendation}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default VectorRAGInspector;
