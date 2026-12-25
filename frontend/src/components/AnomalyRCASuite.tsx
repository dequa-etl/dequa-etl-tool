import React, { useState, useEffect } from 'react';
import { apiService } from '../services/api';

interface RCAIncident {
  id: string;
  pipeline_name: string;
  table_name: string;
  metric_name: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  detected_at: string;
  status: string;
  impacted_records: number;
  error_rate_percent: number;
  top_root_cause: string;
}

interface DimensionItem {
  dimension: string;
  value: string;
  failure_contribution_pct: number;
  sample_count: number;
}

interface ClusterResult {
  incident_id: string;
  entropy_score: number;
  primary_driver_dimension: string;
  dimensional_breakdown: DimensionItem[];
  secondary_correlations: { dimension: string; value: string; correlation_score: number }[];
  ai_diagnosis_summary: string;
  remediation_action: string;
}

interface TimelineEvent {
  timestamp: string;
  event_type: 'DEPLOYMENT' | 'SCHEMA_CHANGE' | 'ANOMALY_SPIKE' | 'RCA_ALERT';
  title: string;
  author: string;
  details: string;
}

export const AnomalyRCASuite: React.FC = () => {
  const [incidents, setIncidents] = useState<RCAIncident[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<RCAIncident | null>(null);
  const [clusterData, setClusterData] = useState<ClusterResult | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'clustering' | 'timeline'>('clustering');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [incidents, timeline] = await Promise.all([
        apiService.get('/anomaly-rca/incidents').catch(() => []),
        apiService.get('/anomaly-rca/timeline').catch(() => [])
      ]);
      setIncidents(incidents);
      if (incidents.length > 0) {
        setSelectedIncident(incidents[0]);
        runClustering(incidents[0].id);
      }
      setTimeline(timeline);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runClustering = async (incidentId: string) => {
    setLoading(true);
    try {
      setClusterData(await apiService.post('/anomaly-rca/cluster', { incident_id: incidentId }));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const getEventBadge = (type: string) => {
    switch (type) {
      case 'DEPLOYMENT': return 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-300';
      case 'SCHEMA_CHANGE': return 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300';
      case 'ANOMALY_SPIKE': return 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 border-red-300';
      case 'RCA_ALERT': return 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 border-purple-300';
      default: return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Action & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-xl flex items-center justify-center shrink-0">
            🔍
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Multi-Dimensional Anomaly RCA
              </h2>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                AI Root Cause Engine
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Isolate contributing dimension combinations and correlate schema events with failure bursts
            </p>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
          <button
            onClick={() => setActiveTab('clustering')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'clustering'
                ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
          >
            Dimensional Breakdown
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'timeline'
                ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
          >
            Event Correlation Timeline ({timeline.length})
          </button>
        </div>
      </div>

      {/* Main Content */}
      {activeTab === 'clustering' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Incidents List (Left Column) */}
          <div className="lg:col-span-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Active Quality Incidents</h3>
            {incidents.map(inc => (
              <div
                key={inc.id}
                onClick={() => {
                  setSelectedIncident(inc);
                  runClustering(inc.id);
                }}
                className={`p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${selectedIncident?.id === inc.id
                    ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-500 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white text-xs">{inc.table_name}</span>
                  <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${inc.severity === 'CRITICAL' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' :
                      'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}>
                    {inc.severity}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">{inc.metric_name}</p>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>{inc.impacted_records} impacted rows</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400">{inc.error_rate_percent}% error rate</span>
                </div>
              </div>
            ))}
          </div>

          {/* RCA Details (Right Column) */}
          <div className="lg:col-span-8">
            {clusterData && selectedIncident ? (
              <div className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>🎯 Primary Driver Dimension: </span>
                      <code className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 font-mono text-xs">
                        {clusterData.primary_driver_dimension}
                      </code>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Information Gain / Entropy Score: <strong>{clusterData.entropy_score}</strong> (High Confidence)</p>
                  </div>
                </div>

                {/* AI Diagnosis Summary Card */}
                <div className="p-4 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-xs space-y-2">
                  <div className="font-bold text-purple-900 dark:text-purple-100 flex items-center gap-1.5">
                    <span>💡 AI Root Cause Verdict</span>
                  </div>
                  <p className="text-purple-800 dark:text-purple-200 leading-relaxed">{clusterData.ai_diagnosis_summary}</p>
                </div>

                {/* Dimensional Breakdown Bars */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">Failure Contribution by Dimension Value</h4>
                  <div className="space-y-2.5">
                    {clusterData.dimensional_breakdown.map((item, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{item.value}</span>
                          <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">{item.failure_contribution_pct}% ({item.sample_count} rows)</span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2.5 overflow-hidden">
                          <div
                            style={{ width: `${item.failure_contribution_pct}%` }}
                            className="bg-rose-500 dark:bg-rose-400 h-full rounded-full transition-all"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Secondary Correlation Tags */}
                <div className="pt-2">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Secondary Correlated Factors</h4>
                  <div className="flex flex-wrap gap-2">
                    {clusterData.secondary_correlations.map((sec, i) => (
                      <span key={i} className="px-3 py-1 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        {sec.dimension}: <strong>{sec.value}</strong> ({Math.round(sec.correlation_score * 100)}% corr)
                      </span>
                    ))}
                  </div>
                </div>

                {/* Remediation */}
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">Recommended Action: </span>
                  <span className="text-emerald-800 dark:text-emerald-300">{clusterData.remediation_action}</span>
                </div>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center p-12 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-xs text-slate-400">
                Select an incident on the left to review its multi-dimensional root cause breakdown
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Event Correlation Timeline */
        <div className="bg-white dark:bg-slate-900 rounded-xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Multi-Layer Event Correlation Timeline</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Overlays Git pull requests, database schema migrations, and CI/CD releases against pipeline failure bursts.</p>
          </div>

          <div className="relative pl-6 space-y-6 border-l-2 border-slate-200 dark:border-slate-800 ml-2">
            {timeline.map((evt, idx) => (
              <div key={idx} className="relative group">
                {/* Dot */}
                <div className="absolute -left-[31px] top-1.5 h-4 w-4 rounded-full border-2 border-white dark:border-slate-900 bg-rose-500" />

                <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getEventBadge(evt.event_type)}`}>
                      {evt.event_type}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{evt.timestamp}</span>
                  </div>

                  <h4 className="font-bold text-slate-900 dark:text-white text-sm pt-1">{evt.title}</h4>
                  <p className="text-slate-600 dark:text-slate-300">{evt.details}</p>
                  <div className="text-[11px] text-slate-400 pt-1">Triggered by: {evt.author}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
export default AnomalyRCASuite;
