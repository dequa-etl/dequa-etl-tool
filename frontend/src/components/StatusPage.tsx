import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, ShieldAlert, AlertTriangle, AlertOctagon, 
  Activity, Clock, RefreshCw, Layers, Database, Calendar
} from 'lucide-react';
import { apiService } from '../services/api';
import DequaLogo from './DequaLogo';

interface PipelineStatus {
  id: number;
  name: string;
  description?: string;
  status: string;
  last_run_status?: 'passed' | 'failed' | 'running' | 'pending' | 'none';
  last_run_at?: string;
}

interface Incident {
  id: number;
  pipeline_id: number;
  title: string;
  description: string;
  status: string;
  severity: string;
  created_at: string;
}

interface StatusData {
  overall_status: 'healthy' | 'degraded' | 'major_outage';
  overall_score: number;
  pipelines: PipelineStatus[];
  incidents: Incident[];
  checked_at: string;
}

export const StatusPage: React.FC = () => {
  const [data, setData] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Parse tenant_id from query params or default to 1
  const queryParams = new URLSearchParams(window.location.search);
  const tenantId = Number(queryParams.get('tenant_id') || '1');

  const loadStatusData = async (showRefreshIndicator = false) => {
    try {
      if (showRefreshIndicator) setRefreshing(true);
      else setLoading(true);
      
      const res = await apiService.getStatusPageData(tenantId);
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load status data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadStatusData();
    // Auto refresh every 60 seconds
    const interval = setInterval(() => loadStatusData(true), 60000);
    return () => clearInterval(interval);
  }, [tenantId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500 mx-auto" />
          <p className="text-slate-400 text-sm">Loading system operational health...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-red-900/50 rounded-2xl p-8 max-w-md w-full text-center space-y-4">
          <ShieldAlert className="text-red-500 h-16 w-16 mx-auto" />
          <h2 className="text-lg font-bold text-slate-100">Status Page Offline</h2>
          <p className="text-slate-450 text-sm">{error || 'Unable to connect to health monitors.'}</p>
          <button 
            onClick={() => loadStatusData()}
            className="w-full bg-red-600 hover:bg-red-700 text-white rounded-lg py-2.5 text-sm font-semibold transition-colors"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const getStatusColor = (status: StatusData['overall_status']) => {
    switch (status) {
      case 'healthy': return 'from-emerald-500/20 to-teal-500/10 border-emerald-500/30 text-emerald-400';
      case 'degraded': return 'from-amber-500/20 to-orange-500/10 border-amber-500/30 text-amber-400';
      default: return 'from-red-500/20 to-rose-500/10 border-red-500/30 text-red-400';
    }
  };

  const getStatusTitle = (status: StatusData['overall_status']) => {
    switch (status) {
      case 'healthy': return 'All Data Pipelines Operational';
      case 'degraded': return 'Degraded Data Performance';
      default: return 'Active Validation Outage';
    }
  };

  const getPipelineStatusBadge = (status?: string) => {
    switch (status) {
      case 'passed':
        return <span className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 px-2 py-0.5 rounded text-3xs font-bold uppercase tracking-wide">Passing</span>;
      case 'failed':
        return <span className="bg-red-500/15 border border-red-500/30 text-red-400 px-2 py-0.5 rounded text-3xs font-bold uppercase tracking-wide">Anomaly</span>;
      case 'running':
        return <span className="bg-blue-500/15 border border-blue-500/30 text-blue-400 px-2 py-0.5 rounded text-3xs font-bold uppercase tracking-wide animate-pulse">Running</span>;
      case 'pending':
        return <span className="bg-slate-500/15 border border-slate-500/30 text-slate-400 px-2 py-0.5 rounded text-3xs font-bold uppercase tracking-wide">Pending</span>;
      default:
        return <span className="bg-slate-500/10 border border-slate-550/20 text-slate-500 px-2 py-0.5 rounded text-3xs font-bold uppercase tracking-wide">No Runs</span>;
    }
  };

  const activeIncidents = data.incidents.filter(inc => inc.status !== 'resolved');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans pb-12">
      {/* Top Banner Gradient */}
      <div className="h-1.5 w-full bg-gradient-to-r from-blue-550 via-indigo-650 to-purple-600" />

      {/* Main Container */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 mt-10 space-y-8">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-6">
          <div className="flex items-center gap-3.5">
            <DequaLogo className="h-14 w-14 text-blue-550 shrink-0" />
            <div>
              <h1 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                DEQUA <span className="text-xs font-semibold px-2 py-0.5 bg-slate-900 border border-slate-800 rounded-full text-slate-450 uppercase tracking-widest">STATUS</span>
              </h1>
              <p className="text-xs text-slate-450">Public Data Pipeline Quality & Health Monitoring</p>
            </div>
          </div>
          
          <button 
            onClick={() => loadStatusData(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-800 hover:border-slate-750 bg-slate-900/60 hover:bg-slate-900 text-xs text-slate-400 transition-colors"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Status Hero Card */}
        <div className={`bg-gradient-to-br border rounded-2xl p-6 md:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6 shadow-glow ${getStatusColor(data.overall_status)}`}>
          <div className="space-y-2">
            <h2 className="text-xl md:text-2xl font-black text-white">{getStatusTitle(data.overall_status)}</h2>
            <p className="text-sm text-slate-300">
              {data.overall_status === 'healthy' 
                ? 'All upstream and downstream validation tasks are passing successfully without anomalies.' 
                : 'One or more database synchronization pipelines have active data drift alerts.'}
            </p>
            <div className="text-2xs text-slate-400 flex items-center gap-1.5 mt-2">
              <Clock size={12} />
              Last checked: {new Date(data.checked_at).toLocaleTimeString()} (Updates automatically)
            </div>
          </div>
          
          <div className="shrink-0 flex items-center gap-4 border-l border-white/10 pl-0 md:pl-8">
            <div className="text-right">
              <span className="text-3xs uppercase tracking-wider text-slate-400 font-bold block">Health Score</span>
              <span className="text-3xl md:text-4xl font-black text-white">{data.overall_score}%</span>
            </div>
            {data.overall_status === 'healthy' ? (
              <ShieldCheck className="h-12 w-12 text-emerald-450 shrink-0" />
            ) : (
              <ShieldAlert className="h-12 w-12 text-amber-500 shrink-0" />
            )}
          </div>
        </div>

        {/* Pipelines Operational Grid */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-slate-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Pipeline Operational Metrics</h3>
          </div>
          
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl overflow-hidden divide-y divide-slate-800/60">
            {data.pipelines.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No active validation pipelines configured</div>
            ) : (
              data.pipelines.map(pipe => (
                <div key={pipe.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-slate-900/20 transition-colors">
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">{pipe.name}</h4>
                    {pipe.description && (
                      <p className="text-xs text-slate-450 line-clamp-1">{pipe.description}</p>
                    )}
                    {pipe.last_run_at && (
                      <span className="text-3xs text-slate-500 flex items-center gap-1">
                        <Clock size={10} />
                        Last Run: {new Date(pipe.last_run_at).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 justify-between sm:justify-end">
                    <span className="text-3xs font-semibold text-slate-500 capitalize px-2 py-0.5 bg-slate-950 rounded border border-slate-850">
                      ID: {pipe.id}
                    </span>
                    {getPipelineStatusBadge(pipe.last_run_status)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active Incidents and Log */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-slate-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Recent Incidents (Last 7 Days)</h3>
          </div>

          {activeIncidents.length === 0 ? (
            <div className="bg-emerald-950/15 border border-emerald-900/30 rounded-2xl p-6 text-center space-y-2 flex flex-col items-center">
              <ShieldCheck className="text-emerald-450 h-8 w-8" />
              <h4 className="text-xs font-bold text-emerald-400">All checks passing</h4>
              <p className="text-2xs text-slate-450">No incidents reported or active in the last 7 days.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {activeIncidents.map(inc => (
                <div key={inc.id} className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5 space-y-3 relative overflow-hidden">
                  {/* Left Accent indicator */}
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${inc.severity === 'critical' ? 'bg-red-500' : 'bg-amber-500'}`} />
                  
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 rounded-full ${inc.severity === 'critical' ? 'bg-red-500' : 'bg-amber-500'}`} />
                        <h4 className="text-xs font-bold text-white">{inc.title}</h4>
                      </div>
                      <span className="text-3xs text-slate-500 flex items-center gap-1">
                        <Calendar size={10} />
                        Reported: {new Date(inc.created_at).toLocaleString()}
                      </span>
                    </div>
                    
                    <span className={`px-2 py-0.5 rounded text-3xs font-bold uppercase tracking-wide border ${
                      inc.severity === 'critical' 
                        ? 'bg-red-500/10 border-red-500/30 text-red-400' 
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                    }`}>
                      {inc.severity}
                    </span>
                  </div>
                  
                  <p className="text-2xs text-slate-400 font-mono leading-relaxed bg-slate-950/60 p-3 rounded-lg border border-slate-900 whitespace-pre-wrap">
                    {inc.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-center pt-8 border-t border-slate-900 text-3xs text-slate-600 flex flex-col items-center gap-1">
          <p>Powered by Dequa ETL Observability Engine &copy; 2026</p>
          <p>Security audit certified. Row-level tenant isolation enforced.</p>
        </div>

      </div>
    </div>
  );
};
export default StatusPage;
