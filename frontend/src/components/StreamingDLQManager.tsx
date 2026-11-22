import React, { useState, useEffect, useCallback } from 'react';
import { AlertOctagon,
  Activity, Radio, AlertTriangle, RefreshCw, Play, Trash2,
  CheckCircle, Zap, Server
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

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
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Fleet Ingestion Rate"
          value={`${totalThroughput.toLocaleString()} msg/s`}
          subtext="Active streaming topics"
          trend={{ value: 'Real-Time Ingestion', direction: 'up', isPositive: true }}
          icon={<Zap className="w-5 h-5" />}
          variant="warning"
        />
        <StandardMetricsCard
          label="Max Consumer Lag Latency"
          value={`${maxLagMs} ms`}
          subtext="Consumer offset latency"
          trend={{ value: `${maxLagMs}ms Lag`, direction: 'neutral', isPositive: maxLagMs < 200 }}
          icon={<Activity className="w-5 h-5" />}
          variant="info"
        />
        <StandardMetricsCard
          label="Active Stream Topics"
          value={topics.length}
          subtext="Kafka, Kinesis, PubSub"
          trend={{ value: `${topics.length} Streams`, direction: 'up', isPositive: true }}
          icon={<Server className="w-5 h-5" />}
          variant="default"
        />
        <StandardMetricsCard
          label="DLQ Poison Pills"
          value={dlqMessages.length}
          subtext={dlqMessages.length > 0 ? 'Requires operator review' : 'All streams operational'}
          trend={{ value: dlqMessages.length === 0 ? 'Zero DLQ' : `${dlqMessages.length} quarantined`, direction: dlqMessages.length === 0 ? 'up' : 'down', isPositive: dlqMessages.length === 0 }}
          icon={<AlertTriangle className="w-5 h-5" />}
          variant={dlqMessages.length > 0 ? 'failure' : 'success'}
        />
      </StandardKPIGrid>

      {/* Monitored Real-Time Topics Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Radio size={18} className="text-violet-500" />
          Monitored Real-Time Topics & Lag Offsets
        </h3>

        <StandardTable
          columns={[
            {
              key: 'topic',
              header: 'Topic / Cluster',
              render: (t: StreamingTopic) => (
                <div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white">{t.topic}</div>
                  <div className="text-[11px] text-slate-500">{t.cluster}</div>
                </div>
              )
            },
            {
              key: 'consumer_group',
              header: 'Consumer Group',
              render: (t: StreamingTopic) => (
                <span className="font-mono text-slate-700 dark:text-slate-300">{t.consumer_group}</span>
              )
            },
            {
              key: 'throughput_msg_sec',
              header: 'Throughput',
              render: (t: StreamingTopic) => (
                <span className="font-semibold text-slate-900 dark:text-white">
                  {t.throughput_msg_sec.toLocaleString()} msg/s
                </span>
              )
            },
            {
              key: 'consumer_lag_records',
              header: 'Consumer Lag',
              render: (t: StreamingTopic) => (
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">{t.consumer_lag_records.toLocaleString()} records</div>
                  <div className="text-[10px] text-slate-500">{t.lag_latency_ms} ms delay</div>
                </div>
              )
            },
            {
              key: 'error_rate_pct',
              header: 'Error Rate',
              render: (t: StreamingTopic) => (
                <span className={`font-bold ${t.error_rate_pct > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {t.error_rate_pct}%
                </span>
              )
            },
            {
              key: 'status',
              header: 'Status',
              align: 'right',
              render: (t: StreamingTopic) => t.status === 'HEALTHY' ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  <CheckCircle size={10} /> HEALTHY
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <AlertTriangle size={10} /> DEGRADED
                </span>
              )
            }
          ]}
          data={topics}
          keyExtractor={(t: StreamingTopic) => t.topic}
          searchable
          searchPlaceholder="Search streaming topics…"
        />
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
