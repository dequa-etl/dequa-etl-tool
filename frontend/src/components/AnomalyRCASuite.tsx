import React, { useState, useEffect } from 'react';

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
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'clustering' | 'timeline'>('clustering');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}` };
      const [incRes, timeRes] = await Promise.all([
        fetch('/api/v1/anomaly-rca/incidents', { headers }),
        fetch('/api/v1/anomaly-rca/timeline', { headers })
      ]);

      if (incRes.ok) {
        const data = await incRes.json();
        setIncidents(data);
        if (data.length > 0) {
          setSelectedIncident(data[0]);
          runClustering(data[0].id);
        }
      }

      if (timeRes.ok) {
        setTimeline(await timeRes.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const runClustering = async (incidentId: string) => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/anomaly-rca/cluster', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('dequa_token') || ''}`
        },
        body: JSON.stringify({ incident_id: incidentId })
      });
      if (res.ok) {
        setClusterData(await res.json());
      }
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
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="p-6 max-w-auto mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-3xl">🔍</span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                Multi-Dimensional Anomaly RCA & Telemetry Graph
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                  AI Root Cause Engine
                </span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Automatically isolates contributing dimension combinations (App version, OS, Region) and correlates Git/Schema events with failure bursts.
              </p>
            </div>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700 shrink-0">
          <button
            onClick={() => setActiveTab('clustering')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'clustering'
                ? 'bg-white dark:bg-gray-900 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400'
              }`}
          >
            Dimensional Breakdown
          </button>
          <button
            onClick={() => setActiveTab('timeline')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${activeTab === 'timeline'
                ? 'bg-white dark:bg-gray-900 text-rose-600 dark:text-rose-400 shadow-sm'
                : 'text-gray-600 dark:text-gray-400'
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
            <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Active Quality Incidents</h2>
            {incidents.map(inc => (
              <div
                key={inc.id}
                onClick={() => {
                  setSelectedIncident(inc);
                  runClustering(inc.id);
                }}
                className={`p-4 rounded-xl border transition-all cursor-pointer space-y-2 ${selectedIncident?.id === inc.id
                    ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-500 shadow-sm'
                    : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 hover:border-gray-300'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900 dark:text-white text-xs">{inc.table_name}</span>
                  <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${inc.severity === 'CRITICAL' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' :
                      'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}>
                    {inc.severity}
                  </span>
                </div>

                <p className="text-xs text-gray-600 dark:text-gray-300">{inc.metric_name}</p>

                <div className="flex items-center justify-between text-[11px] text-gray-400 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <span>{inc.impacted_records} impacted rows</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400">{inc.error_rate_percent}% error rate</span>
                </div>
              </div>
            ))}
          </div>

          {/* RCA Details (Right Column) */}
          <div className="lg:col-span-8">
            {clusterData && selectedIncident ? (
              <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <span>🎯 Primary Driver Dimension: </span>
                      <code className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200 font-mono text-xs">
                        {clusterData.primary_driver_dimension}
                      </code>
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">Information Gain / Entropy Score: <strong>{clusterData.entropy_score}</strong> (High Confidence)</p>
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
                  <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300">Failure Contribution by Dimension Value</h3>
                  <div className="space-y-2.5">
                    {clusterData.dimensional_breakdown.map((item, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-gray-800 dark:text-gray-200">{item.value}</span>
                          <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">{item.failure_contribution_pct}% ({item.sample_count} rows)</span>
                        </div>
                        <div className="w-full bg-gray-100 dark:bg-gray-800 rounded-full h-2.5 overflow-hidden">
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
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Secondary Correlated Factors</h4>
                  <div className="flex flex-wrap gap-2">
                    {clusterData.secondary_correlations.map((sec, i) => (
                      <span key={i} className="px-3 py-1 rounded-lg text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300">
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
              <div className="h-full flex items-center justify-center p-12 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-dashed border-gray-300 dark:border-gray-800 text-xs text-gray-400">
                Select an incident on the left to review its multi-dimensional root cause breakdown
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Event Correlation Timeline */
        <div className="bg-white dark:bg-gray-900 rounded-xl p-6 border border-gray-200 dark:border-gray-800 shadow-sm space-y-6">
          <div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Multi-Layer Event Correlation Timeline</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">Overlays Git pull requests, database schema migrations, and CI/CD releases against pipeline failure bursts.</p>
          </div>

          <div className="relative pl-6 space-y-6 border-l-2 border-gray-200 dark:border-gray-800 ml-2">
            {timeline.map((evt, idx) => (
              <div key={idx} className="relative group">
                {/* Dot */}
                <div className="absolute -left-[31px] top-1.5 h-4 w-4 rounded-full border-2 border-white dark:border-gray-900 bg-rose-500" />

                <div className="p-4 rounded-xl bg-gray-50/70 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-700 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getEventBadge(evt.event_type)}`}>
                      {evt.event_type}
                    </span>
                    <span className="font-mono text-[11px] text-gray-400">{evt.timestamp}</span>
                  </div>

                  <h3 className="font-bold text-gray-900 dark:text-white text-sm pt-1">{evt.title}</h3>
                  <p className="text-gray-600 dark:text-gray-300">{evt.details}</p>
                  <div className="text-[11px] text-gray-400 pt-1">Triggered by: {evt.author}</div>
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
