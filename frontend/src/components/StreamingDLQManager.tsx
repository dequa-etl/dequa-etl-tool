import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity, Radio, AlertTriangle, RefreshCw, Play, Trash2,
  CheckCircle, Zap, Server
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface StreamingTopic {
  topic: string;
  cluster: string;
  consumer_group: string;
  throughput_msg_sec: number;
  consumer_lag_records: number;
  lag_latency_ms: number;
  error_rate_pct: number;
  status: 'HEALTHY' | 'DEGRADED' | 'FAILED';
  dlq_quarantined_count: number;
}

interface DLQMessage {
  id: string;
  source_topic: string;
  partition: number;
  offset: number;
  error_type: string;
  error_detail: string;
  raw_payload: string;
  quarantined_at: string;
  status: 'QUARANTINED' | 'REPLAYED' | 'PURGED';
}

export const StreamingDLQManager: React.FC = () => {
  const [topics, setTopics] = useState<StreamingTopic[]>([]);
  const [dlqMessages, setDlqMessages] = useState<DLQMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const token = apiService.getToken();
      const [topicsRes, dlqRes] = await Promise.all([
        fetch(`${apiOrigin}/api/v1/streaming/topics`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${apiOrigin}/api/v1/streaming/dlq/messages`, { headers: { Authorization: `Bearer ${token}` } })
      ]);

      if (topicsRes.ok) {
        const data = await topicsRes.json();
        setTopics(data.topics || []);
      }
      if (dlqRes.ok) {
        const data = await dlqRes.json();
        setDlqMessages(data.messages || []);
      }
    } catch (err) {
      console.error('Error fetching streaming metrics:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleReplay = async (messageId: string) => {
    try {
      setProcessingId(messageId);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/streaming/dlq/replay`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ message_ids: [messageId] })
      });
      if (res.ok) {
        toast.success(`Message ${messageId} replayed to source topic`);
        setDlqMessages(prev => prev.filter(m => m.id !== messageId));
      }
    } catch (err) {
      toast.error('Failed to replay message');
    } finally {
      setProcessingId(null);
    }
  };

  const handlePurge = async (messageId: string) => {
    try {
      setProcessingId(messageId);
      const token = apiService.getToken();
      const res = await fetch(`${apiOrigin}/api/v1/streaming/dlq/purge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ message_ids: [messageId] })
      });
      if (res.ok) {
        toast.success(`Message ${messageId} purged from DLQ`);
        setDlqMessages(prev => prev.filter(m => m.id !== messageId));
      }
    } catch (err) {
      toast.error('Failed to purge message');
    } finally {
      setProcessingId(null);
    }
  };

  const totalThroughput = topics.reduce((acc, t) => acc + t.throughput_msg_sec, 0);
  const maxLagMs = Math.max(...topics.map(t => t.lag_latency_ms), 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Studio Action Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-500/20 shrink-0">
            <Radio size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Real-Time Stream Quality & Dead-Letter Queue (DLQ) Manager
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Real-time Kafka/Redpanda lag & SLA monitoring, stream validation, and 1-click poison-pill DLQ message triage.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shadow-xs transition whitespace-nowrap shrink-0"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-violet-500' : ''} />
            Refresh Stream Pulse
          </button>
        </div>
      </div>

      {/* Stream Health Pulse Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Fleet Ingestion Rate</span>
            <Zap size={18} className="text-amber-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {totalThroughput.toLocaleString()} <span className="text-xs font-semibold text-slate-400">msg / sec</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Max Consumer Lag Latency</span>
            <Activity size={18} className="text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {maxLagMs} <span className="text-xs font-semibold text-slate-400">ms</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>Active Stream Topics</span>
            <Server size={18} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {topics.length} <span className="text-xs font-semibold text-slate-400">topics</span>
          </div>
        </div>

        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>DLQ Poison Pills</span>
            <AlertTriangle size={18} className={dlqMessages.length > 0 ? 'text-rose-500' : 'text-slate-400'} />
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
            {dlqMessages.length} <span className="text-xs font-semibold text-slate-400">quarantined</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {dlqMessages.length > 0 ? 'Requires operator review' : 'All streams operational'}
          </div>
        </div>
      </div>

      {/* Monitored Real-Time Topics Table */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Radio size={18} className="text-violet-500" />
          Monitored Real-Time Topics & Lag Offsets
        </h3>

        <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">Topic / Cluster</th>
                <th className="py-3 px-4">Consumer Group</th>
                <th className="py-3 px-4">Throughput</th>
                <th className="py-3 px-4">Consumer Lag</th>
                <th className="py-3 px-4">Error Rate</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {topics.map((t) => (
                <tr key={t.topic} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-slate-900 dark:text-white">{t.topic}</div>
                    <div className="text-[11px] text-slate-500">{t.cluster}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                    {t.consumer_group}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                    {t.throughput_msg_sec.toLocaleString()} msg/s
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{t.consumer_lag_records.toLocaleString()} records</div>
                    <div className="text-[10px] text-slate-500">{t.lag_latency_ms} ms delay</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`font-bold ${t.error_rate_pct > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {t.error_rate_pct}%
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {t.status === 'HEALTHY' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle size={10} /> HEALTHY
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        <AlertTriangle size={10} /> DEGRADED
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dead-Letter Queue (DLQ) Quarantine Inspector */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle size={18} className="text-rose-500" />
              Dead-Letter Queue (DLQ) Poison-Pill Quarantine
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Malformed JSON, schema contract violations, or type corruptions quarantined from breaking downstream stream processors.
            </p>
          </div>
        </div>

        {dlqMessages.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <CheckCircle size={24} className="mx-auto text-emerald-500 mb-2" />
            Zero poison-pill messages in Dead-Letter Queue. Stream pipelines are completely healthy.
          </div>
        ) : (
          <div className="space-y-4">
            {dlqMessages.map((msg) => (
              <div
                key={msg.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{msg.id}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300">
                      {msg.error_type}
                    </span>
                    <span className="text-slate-500 text-[11px]">
                      Topic: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">{msg.source_topic}</span> [P{msg.partition}:Offset {msg.offset}]
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleReplay(msg.id)}
                      disabled={processingId === msg.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition"
                    >
                      <Play size={12} />
                      Replay to Topic
                    </button>
                    <button
                      onClick={() => handlePurge(msg.id)}
                      disabled={processingId === msg.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition"
                    >
                      <Trash2 size={12} />
                      Purge
                    </button>
                  </div>
                </div>

                <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold">
                  Exception: {msg.error_detail}
                </div>

                <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto border border-slate-800">
                  {msg.raw_payload}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
