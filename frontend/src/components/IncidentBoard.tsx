import React, { useState, useEffect, useMemo } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import {
  AlertTriangle, Clock, CheckCircle2, UserPlus, RefreshCw,
  ExternalLink, ShieldAlert, Search, MessageSquare, AlertOctagon,
  User, Check, ChevronRight, X, Sparkles, Loader2, ShieldCheck,
  CheckSquare, Square, Users, CheckCheck, Archive, ArchiveRestore,
} from 'lucide-react';
import { apiService, phase11Service, observabilityIntelligenceService, apiOrigin } from '../services/api';
import { deepLink } from '../utils/deepLink';
import { toast } from '../utils/toast';

interface Incident {
  id: number;
  pipeline_id: number;
  job_id?: number;
  title: string;
  description: string;
  status: 'open' | 'investigating' | 'resolved' | 'false_positive';
  severity: 'critical' | 'warning' | 'info';
  assigned_to?: string;
  jira_ticket_id?: string;
  servicenow_ticket_id?: string;
  created_at: string;
  updated_at: string;
}

interface IncidentBoardProps {
  environment: string;
}

export const IncidentBoard: React.FC<IncidentBoardProps> = ({ environment }) => {
  const currentUser = apiService.getCurrentUser();
  const isViewer = currentUser?.role === 'viewer';
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = usePersistedState<string>('ib_search', '');
  const [selectedSeverity, setSelectedSeverity] = usePersistedState<string>('ib_severity', 'all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [assigneeEmail, setAssigneeEmail] = useState('');
  const [assigneeEmailError, setAssigneeEmailError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [triageResult, setTriageResult] = useState<any>(null);
  const [triaging, setTriaging] = useState(false);
  const [filterUnassigned, setFilterUnassigned] = useState(false);
  const [triageAccuracy, setTriageAccuracy] = useState<number | null>(null);

  // Bulk selection state
  const [selectedIncidentIds, setSelectedIncidentIds] = useState<Set<number>>(new Set());

  // Archive state
  const [showArchive, setShowArchive] = useState(false);
  const [archivedIncidents, setArchivedIncidents] = useState<any[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);

  const fetchIncidents = async () => {
    try {
      setLoading(true);
      const data = await apiService.getIncidents();
      setIncidents(data);
    } catch (err: any) {
      toast.error('Failed to load incidents', err.message || 'Error occurred while fetching incidents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchIncidents();
    (async () => {
      try {
        const metrics = await observabilityIntelligenceService.getDashboardMetrics();
        if (metrics?.ai_performance?.triage_accuracy !== undefined) {
          setTriageAccuracy(metrics.ai_performance.triage_accuracy);
        }
      } catch (e) {
        console.error("Failed to load triage accuracy in IncidentBoard", e);
      }
    })();
  }, [environment]);

  useEffect(() => { setTriageResult(null); }, [selectedIncident?.id]);

  const handleStatusChange = async (incident: Incident, newStatus: Incident['status']) => {
    try {
      setIsUpdating(true);
      
      // Optimistic update for drag and drop to feel snappy
      setIncidents(prev => prev.map(inc => inc.id === incident.id ? { ...inc, status: newStatus } : inc));
      
      const updated = await apiService.updateIncident(incident.id, { status: newStatus });
      setIncidents(prev => prev.map(inc => inc.id === incident.id ? updated : inc));
      if (selectedIncident?.id === incident.id) {
        setSelectedIncident(updated);
      }
      toast.success('Incident Status Updated', `Status changed to ${newStatus}`);
    } catch (err: any) {
      // Revert optimistic update
      fetchIncidents();
      toast.error('Failed to update incident', err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const onDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const newStatus = destination.droppableId as Incident['status'];
    const incidentId = parseInt(draggableId, 10);
    const incident = incidents.find(inc => inc.id === incidentId);
    if (!incident || incident.status === newStatus || (incident.status === 'false_positive' && newStatus === 'resolved')) return;

    // Optimistic update
    const previousIncidents = incidents;
    setIncidents(prev => prev.map(inc => inc.id === incidentId ? { ...inc, status: newStatus } : inc));

    try {
      const updated = await apiService.updateIncident(incidentId, { status: newStatus });
      setIncidents(prev => prev.map(inc => inc.id === incidentId ? updated : inc));
      if (selectedIncident?.id === incidentId) setSelectedIncident(updated);
      toast.success('Incident Status Updated', `Status changed to ${newStatus}`);
    } catch (err: any) {
      // Revert optimistic update
      setIncidents(previousIncidents);
      toast.error('Failed to update incident', err.message);
    }
  };

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validateAssigneeEmail = (value: string) => {
    if (!value) {
      setAssigneeEmailError('');
      return true;
    }
    if (!EMAIL_REGEX.test(value)) {
      setAssigneeEmailError('Please enter a valid email address');
      return false;
    }
    setAssigneeEmailError('');
    return true;
  };

  const handleAssigneeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    const emailToSubmit = assigneeEmail || selectedIncident.assigned_to || '';
    if (!validateAssigneeEmail(emailToSubmit)) return;
    try {
      setIsUpdating(true);
      const updated = await apiService.updateIncident(selectedIncident.id, { assigned_to: assigneeEmail });
      setIncidents(prev => prev.map(inc => inc.id === selectedIncident.id ? updated : inc));
      setSelectedIncident(updated);
      toast.success('Assignee Updated', `Incident assigned to ${assigneeEmail}`);
    } catch (err: any) {
      toast.error('Failed to update assignee', err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRunTriage = async (incident: Incident) => {
    try {
      setTriaging(true);
      setTriageResult(null);
      const res = await phase11Service.triageIncident({
        pipeline_id: incident.pipeline_id,
        pipeline_name: incident.title,
        error_text: incident.description,
      });
      setTriageResult(res.triage);
      // Auto-apply suggested severity if user hasn't set one
      if (res.triage.severity && res.triage.severity !== incident.severity) {
        await apiService.updateIncident(incident.id, { severity: res.triage.severity });
        setIncidents(prev => prev.map(inc => inc.id === incident.id ? { ...inc, severity: res.triage.severity } : inc));
        setSelectedIncident(prev => prev ? { ...prev, severity: res.triage.severity } : prev);
      }
      toast.success('AI Triage Complete', `Severity: ${res.triage.severity} · Confidence: ${Math.round(res.triage.confidence_score * 100)}%`);
    } catch (err: any) {
      toast.error('Triage failed', err.message);
    } finally {
      setTriaging(false);
    }
  };

  const handleSyncTicket = async (incidentId: number) => {
    try {
      setSyncingId(incidentId);
      const updated = await apiService.syncIncident(incidentId);
      setIncidents(prev => prev.map(inc => inc.id === incidentId ? updated : inc));
      if (selectedIncident?.id === incidentId) {
        setSelectedIncident(updated);
      }
      toast.success('Ticket Synced', 'Successfully synced status with external systems');
    } catch (err: any) {
      toast.error('Sync Failed', err.message || 'Failed to sync with external trackers');
    } finally {
      setSyncingId(null);
    }
  };

  const handleBulkResolve = async () => {
    const ids = Array.from(selectedIncidentIds);
    try {
      await Promise.all(ids.map(id => apiService.updateIncident(id, { status: 'resolved' })));
      setIncidents(prev => prev.map(inc => selectedIncidentIds.has(inc.id) ? { ...inc, status: 'resolved' } : inc));
      setSelectedIncidentIds(new Set());
      toast.success('Bulk Resolve', `${ids.length} incident${ids.length !== 1 ? 's' : ''} resolved`);
    } catch (err: any) {
      fetchIncidents();
      toast.error('Bulk Resolve Failed', err.message);
    }
  };

  const handleArchiveIncident = async (inc: Incident) => {
    // Optimistically remove from active list
    setIncidents(prev => prev.filter(i => i.id !== inc.id));
    try {
      if (apiService.isSimulatedMode()) {
        // Simulated: just keep it removed, optionally add to archivedIncidents local state
        setArchivedIncidents(prev => [{ ...inc, archived: true }, ...prev]);
      } else {
        await fetch(`${apiOrigin}/api/v1/incidents/${inc.id}/archive`, {
          method: 'PATCH',
          headers: (() => {
            const token = localStorage.getItem('aegis_token');
            return token ? { Authorization: `Bearer ${token}` } : {};
          })(),
        });
        setArchivedIncidents(prev => [{ ...inc, archived: true }, ...prev]);
      }
      toast.success('Incident Archived', `"${inc.title}" moved to archive`);
    } catch (err: any) {
      // Revert: put it back
      fetchIncidents();
      toast.error('Archive Failed', err.message);
    }
  };

  const fetchArchivedIncidents = async () => {
    setArchiveLoading(true);
    try {
      if (apiService.isSimulatedMode()) {
        // In simulated mode archivedIncidents is maintained locally; nothing extra to fetch
      } else {
        const token = localStorage.getItem('aegis_token');
        const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${apiOrigin}/api/v1/incidents?archived=true`, { headers });
        if (!res.ok) throw new Error(`Failed to fetch archived incidents: ${res.status}`);
        setArchivedIncidents(await res.json());
      }
    } catch (err: any) {
      toast.error('Failed to load archive', err.message);
    } finally {
      setArchiveLoading(false);
    }
  };

  const handleUnarchiveIncident = async (inc: any) => {
    try {
      if (!apiService.isSimulatedMode()) {
        const token = localStorage.getItem('aegis_token');
        const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${apiOrigin}/api/v1/incidents/${inc.id}/unarchive`, {
          method: 'PATCH',
          headers,
        });
        if (!res.ok) throw new Error(`Unarchive failed: ${res.status}`);
      }
      setArchivedIncidents(prev => prev.filter(i => i.id !== inc.id));
      // Add back to active incidents
      setIncidents(prev => [{ ...inc, archived: false }, ...prev]);
      toast.success('Incident Unarchived', `"${inc.title}" restored to board`);
    } catch (err: any) {
      toast.error('Unarchive Failed', err.message);
    }
  };

  // Load archived incidents when switching to archive view
  useEffect(() => {
    if (showArchive) fetchArchivedIncidents();
  }, [showArchive]);

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <span className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">Critical</span>;
      case 'warning':
        return <span className="bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">Warning</span>;
      default:
        return <span className="bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide">Info</span>;
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <AlertOctagon size={16} className="text-red-500" />;
      case 'warning':
        return <AlertTriangle size={16} className="text-amber-500" />;
      default:
        return <Clock size={16} className="text-blue-500" />;
    }
  };

  // Filtering — one pass, recomputed only when inputs change
  const { openIncidents, investigatingIncidents, resolvedIncidents } = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const open: typeof incidents = [], investigating: typeof incidents = [], resolved: typeof incidents = [];
    incidents.forEach(inc => {
      const matchesSearch = inc.title.toLowerCase().includes(term) ||
                            inc.description.toLowerCase().includes(term) ||
                            (inc.jira_ticket_id && inc.jira_ticket_id.toLowerCase().includes(term));
      const matchesSeverity = selectedSeverity === 'all' || inc.severity === selectedSeverity;
      const matchesUnassigned = !filterUnassigned || !inc.assigned_to;
      if (!matchesSearch || !matchesSeverity || !matchesUnassigned) return;
      if (inc.status === 'open') open.push(inc);
      else if (inc.status === 'investigating') investigating.push(inc);
      else if (inc.status === 'resolved' || inc.status === 'false_positive') resolved.push(inc);
    });
    return { openIncidents: open, investigatingIncidents: investigating, resolvedIncidents: resolved };
  }, [incidents, searchTerm, selectedSeverity, filterUnassigned]);

  const criticalCount = incidents.filter(i => i.severity === 'critical').length;

  return (
    <div className="space-y-5 animate-in fade-in duration-300">

      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          {/* Left: icon + title + subtitle */}
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 rounded-xl shrink-0">
              <ShieldAlert size={18} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">Incident Triage Board</h1>
                {triageAccuracy !== null && (
                  <span className="bg-purple-50 dark:bg-purple-950/20 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider">
                    AI Accuracy: {triageAccuracy.toFixed(1)}%
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Drag cards between columns or click to investigate · AI-assisted triage available</p>
            </div>
          </div>

          {/* Right: stats + search + filters */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Stats strip */}
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              <div className="text-center">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{incidents.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Total</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-red-600">{openIncidents.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Open</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-amber-600">{investigatingIncidents.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Active</p>
              </div>
              <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
              <div className="text-center">
                <p className="text-xs font-bold text-emerald-600">{resolvedIncidents.length}</p>
                <p className="text-[10px] text-slate-500 uppercase tracking-wider">Resolved</p>
              </div>
              {criticalCount > 0 && (
                <>
                  <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
                  <div className="text-center">
                    <p className="text-xs font-bold text-red-600 animate-pulse">{criticalCount}</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">Critical</p>
                  </div>
                </>
              )}
            </div>

            {/* Search */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search incidents…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-52 pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {/* Preset filter pills */}
            <div className="flex items-center gap-1.5">
              {[
                { label: 'All', value: 'all' },
                { label: 'Critical', value: 'critical' },
                { label: 'High', value: 'warning' },
                { label: 'Unassigned', value: 'unassigned' },
              ].map(pill => (
                <button
                  key={pill.value}
                  onClick={() => {
                    if (pill.value === 'unassigned') {
                      setSelectedSeverity('all');
                      setSearchTerm('');
                      // We use a dedicated filter handled in the useMemo below via filterUnassigned state
                      setFilterUnassigned(prev => !prev);
                    } else {
                      setFilterUnassigned(false);
                      setSelectedSeverity(pill.value);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    pill.value === 'unassigned'
                      ? filterUnassigned
                        ? 'bg-slate-700 text-white border-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:border-slate-200'
                        : 'bg-white dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/50 hover:border-slate-400'
                      : selectedSeverity === pill.value && !filterUnassigned
                        ? pill.value === 'critical'
                          ? 'bg-red-600 text-white border-red-600'
                          : pill.value === 'warning'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/50 hover:border-slate-400'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Severity filter */}
            <select
              value={selectedSeverity}
              onChange={(e) => { setSelectedSeverity(e.target.value); setFilterUnassigned(false); }}
              className="px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>

            {/* Active / Archive toggle */}
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-700/50 overflow-hidden">
              <button
                onClick={() => setShowArchive(false)}
                className={!showArchive ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium' : 'px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors'}
              >
                Active
              </button>
              <button
                onClick={() => setShowArchive(true)}
                className={showArchive ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium' : 'px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors'}
              >
                Archive{archivedIncidents.length > 0 ? ` (${archivedIncidents.length})` : ''}
              </button>
            </div>

            {/* Refresh */}
            <button
              onClick={fetchIncidents}
              className="p-2 bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-500 dark:text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 hover:border-blue-300 transition-all"
              title="Refresh"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
      </div>

      {showArchive ? (
        /* ── Archive View ── */
        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl border border-slate-200/60 dark:border-slate-700/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden animate-in fade-in duration-300">
          <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800">
            <Archive size={16} className="text-slate-500 dark:text-slate-400" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Archived Incidents</h3>
            <span className="ml-auto px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/50">
              {archivedIncidents.length}
            </span>
          </div>
          {archiveLoading ? (
            <div className="flex items-center justify-center h-40">
              <div className="animate-spin rounded-full h-7 w-7 border-t-2 border-b-2 border-blue-500" />
            </div>
          ) : archivedIncidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3">
              <Archive size={28} className="text-slate-300 dark:text-slate-600" />
              <p className="text-sm text-slate-400 dark:text-slate-500">No archived incidents</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40">
                    <th className="text-left px-5 py-2.5 font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Severity</th>
                    <th className="text-left px-5 py-2.5 font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Title</th>
                    <th className="text-left px-5 py-2.5 font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Pipeline</th>
                    <th className="text-left px-5 py-2.5 font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Assigned To</th>
                    <th className="text-right px-5 py-2.5 font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {archivedIncidents.map((inc, idx) => (
                    <tr
                      key={inc.id}
                      className={`border-b border-slate-100/70 dark:border-slate-800/60 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors ${idx % 2 === 0 ? '' : 'bg-slate-50/30 dark:bg-slate-800/10'}`}
                    >
                      <td className="px-5 py-3">{getSeverityBadge(inc.severity)}</td>
                      <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-200 max-w-xs truncate">{inc.title}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">#{inc.pipeline_id}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{inc.assigned_to || <span className="italic text-slate-300 dark:text-slate-600">Unassigned</span>}</td>
                      <td className="px-5 py-3 text-right">
                        <button
                          onClick={() => handleUnarchiveIncident(inc)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded-lg font-semibold transition-colors"
                        >
                          <ArchiveRestore size={11} />
                          Unarchive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500" />
        </div>
      ) : incidents.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 gap-4 animate-in fade-in duration-300">
          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 rounded-full">
            <ShieldAlert size={36} className="text-emerald-500" />
          </div>
          <div className="text-center space-y-1">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">No incidents</h3>
            <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">All clear! No incidents have been reported.</p>
            <p className="text-xs text-slate-400 dark:text-slate-500">Your pipelines are running smoothly. Check back later.</p>
          </div>
        </div>
      ) : (
        /* Kanban Board */
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* ── Column: Open ── */}
            <Droppable droppableId="open">
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex flex-col rounded-2xl border transition-all duration-200 overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)] ${
                    snapshot.isDraggingOver
                      ? 'border-red-400/60 bg-red-50/60 dark:bg-red-950/20 shadow-inner'
                      : 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200/60 dark:border-slate-700/50'
                  }`}
                  style={{ height: 'calc(100vh - 230px)' }}
                >
                  {/* Column header */}
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-red-500 shadow-sm shadow-red-500/50" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Open</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/40">
                      {openIncidents.length}
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[80px]">
                    {openIncidents.length === 0 && !snapshot.isDraggingOver ? (
                      <div className="text-center py-10 text-xs text-slate-400 dark:text-slate-600">
                        <AlertTriangle size={20} className="mx-auto mb-2 opacity-30" />
                        No open incidents
                      </div>
                    ) : (
                      openIncidents.map((inc, index) => (
                        <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                          {(provided, snapshot) => (
                            <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps} style={provided.draggableProps.style}>
                              <IncidentCard incident={inc} onSelect={setSelectedIncident} onSync={handleSyncTicket} syncingId={syncingId} getSeverityIcon={getSeverityIcon} getSeverityBadge={getSeverityBadge} isDragging={snapshot.isDragging} selectedIncidentIds={selectedIncidentIds} onToggleSelect={setSelectedIncidentIds} />
                            </div>
                          )}
                        </Draggable>
                      ))
                    )}
                    {provided.placeholder}
                  </div>
                </div>
              )}
            </Droppable>

            {/* ── Column: Investigating ── */}
            <Droppable droppableId="investigating">
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex flex-col rounded-2xl border transition-all duration-200 overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)] ${
                    snapshot.isDraggingOver
                      ? 'border-amber-400/60 bg-amber-50/60 dark:bg-amber-950/20 shadow-inner'
                      : 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200/60 dark:border-slate-700/50'
                  }`}
                  style={{ height: 'calc(100vh - 230px)' }}
                >
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Investigating</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40">
                      {investigatingIncidents.length}
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[80px]">
                    {investigatingIncidents.length === 0 && !snapshot.isDraggingOver ? (
                      <div className="text-center py-10 text-xs text-slate-400 dark:text-slate-600">
                        <Clock size={20} className="mx-auto mb-2 opacity-30" />
                        No active investigations
                      </div>
                    ) : (
                      investigatingIncidents.map((inc, index) => (
                        <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                          {(provided, snapshot) => (
                            <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps} style={provided.draggableProps.style}>
                              <IncidentCard incident={inc} onSelect={setSelectedIncident} onSync={handleSyncTicket} syncingId={syncingId} getSeverityIcon={getSeverityIcon} getSeverityBadge={getSeverityBadge} isDragging={snapshot.isDragging} selectedIncidentIds={selectedIncidentIds} onToggleSelect={setSelectedIncidentIds} />
                            </div>
                          )}
                        </Draggable>
                      ))
                    )}
                    {provided.placeholder}
                  </div>
                </div>
              )}
            </Droppable>

            {/* ── Column: Resolved ── */}
            <Droppable droppableId="resolved">
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex flex-col rounded-2xl border transition-all duration-200 overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)] ${
                    snapshot.isDraggingOver
                      ? 'border-emerald-400/60 bg-emerald-50/60 dark:bg-emerald-950/20 shadow-inner'
                      : 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200/60 dark:border-slate-700/50'
                  }`}
                  style={{ height: 'calc(100vh - 230px)' }}
                >
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Resolved</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40">
                      {resolvedIncidents.length}
                    </span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[80px]">
                    {resolvedIncidents.length === 0 && !snapshot.isDraggingOver ? (
                      <div className="text-center py-10 text-xs text-slate-400 dark:text-slate-600">
                        <CheckCircle2 size={20} className="mx-auto mb-2 opacity-30" />
                        No resolved incidents
                      </div>
                    ) : (
                      resolvedIncidents.map((inc, index) => (
                        <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                          {(provided, snapshot) => (
                            <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps} style={provided.draggableProps.style}>
                              <IncidentCard incident={inc} onSelect={setSelectedIncident} onSync={handleSyncTicket} syncingId={syncingId} getSeverityIcon={getSeverityIcon} getSeverityBadge={getSeverityBadge} isDragging={snapshot.isDragging} selectedIncidentIds={selectedIncidentIds} onToggleSelect={setSelectedIncidentIds} onArchive={handleArchiveIncident} />
                            </div>
                          )}
                        </Draggable>
                      ))
                    )}
                    {provided.placeholder}
                  </div>
                </div>
              )}
            </Droppable>
          </div>
        </DragDropContext>
      )}

      {/* ── Bulk Action Floating Bar ── */}
      {!showArchive && selectedIncidentIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-2xl border border-slate-700 animate-in slide-in-from-bottom-4 duration-200">
          <CheckCheck size={15} className="text-blue-400 shrink-0" />
          <span className="text-sm font-medium">{selectedIncidentIds.size} selected</span>
          <div className="w-px h-5 bg-slate-700" />
          <button
            onClick={handleBulkResolve}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors"
          >
            <CheckCircle2 size={13} />
            Move to Resolved
          </button>
          <button
            onClick={() => setSelectedIncidentIds(new Set())}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
          >
            <X size={13} />
            Clear
          </button>
        </div>
      )}

      {/* Incident Detail Drawer / Modal */}
      {selectedIncident && createPortal(
        <div className="fixed inset-0 z-[99] bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl w-full max-w-2xl h-full shadow-[auto_auto_80px_rgba(0,0,0,0.15)] p-8 flex flex-col animate-slide-left border-l border-slate-200/50 dark:border-slate-700/50">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 shrink-0">
              <div className="flex items-center gap-3">
                {getSeverityIcon(selectedIncident.severity)}
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Incident Details</h3>
              </div>
              <button
                onClick={() => { setSelectedIncident(null); setAssigneeEmail(''); setAssigneeEmailError(''); }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto space-y-6 py-6 pr-1">
              {/* Title & Metadata */}
              <div className="space-y-2">
                <h4 className="text-base font-bold text-slate-950 dark:text-slate-100">{selectedIncident.title}</h4>
                <div className="flex flex-wrap items-center gap-2">
                  {getSeverityBadge(selectedIncident.severity)}
                  <span className="capitalize bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded text-[10px] font-semibold">Status: {selectedIncident.status}</span>
                  <span className="text-xs text-slate-400">Created: {new Date(selectedIncident.created_at).toLocaleString()}</span>
                </div>
                {/* Cross-links back to the originating run and pipeline (N10) */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedIncident.job_id && (
                    <button
                      onClick={() => deepLink(`tab=history&jobId=${selectedIncident.job_id}`)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded-lg text-xs font-semibold transition-colors"
                    >
                      <ExternalLink size={12} />
                      View Run #{selectedIncident.job_id}
                    </button>
                  )}
                  {selectedIncident.pipeline_id && (
                    <button
                      onClick={() => deepLink(`tab=pipelines&id=${selectedIncident.pipeline_id}`)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg text-xs font-semibold transition-colors"
                    >
                      <ExternalLink size={12} />
                      View Pipeline
                    </button>
                  )}
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200/50 dark:border-slate-800 space-y-4">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">Triage Actions</h5>
                
                {/* Status Transitions */}
                <div className="flex flex-wrap gap-2">
                  {selectedIncident.status !== 'open' && (
                    <button 
                      onClick={() => handleStatusChange(selectedIncident, 'open')}
                      disabled={isUpdating}
                      className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-red-500 hover:text-white rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      Reopen
                    </button>
                  )}
                  {selectedIncident.status !== 'investigating' && (
                    <button 
                      onClick={() => handleStatusChange(selectedIncident, 'investigating')}
                      disabled={isUpdating}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors"
                    >
                      Investigate
                    </button>
                  )}
                  {selectedIncident.status !== 'resolved' && (
                    <button 
                      onClick={() => handleStatusChange(selectedIncident, 'resolved')}
                      disabled={isUpdating}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors"
                    >
                      Mark Resolved
                    </button>
                  )}
                  {selectedIncident.status !== 'false_positive' && (
                    <button 
                      onClick={() => handleStatusChange(selectedIncident, 'false_positive')}
                      disabled={isUpdating}
                      className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                    >
                      False Positive
                    </button>
                  )}
                </div>

                {/* External Sync */}
                <div className="flex items-center justify-between border-t border-slate-200/50 dark:border-slate-800/80 pt-3">
                  <div className="space-y-1">
                    {selectedIncident.jira_ticket_id && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">Jira Ticket: <span className="font-mono font-bold text-blue-500">{selectedIncident.jira_ticket_id}</span></p>
                    )}
                    {selectedIncident.servicenow_ticket_id && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">ServiceNow Ticket: <span className="font-mono font-bold text-amber-500">{selectedIncident.servicenow_ticket_id}</span></p>
                    )}
                  </div>
                  <button
                    onClick={() => handleSyncTicket(selectedIncident.id)}
                    disabled={syncingId === selectedIncident.id}
                    className="flex items-center gap-1.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  >
                    {syncingId === selectedIncident.id ? (
                      <RefreshCw size={12} className="animate-spin" />
                    ) : (
                      <RefreshCw size={12} />
                    )}
                    Sync Tickets
                  </button>
                </div>
              </div>

              {/* P11-1: AI Auto-Triage Panel */}
              <div className="bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/40 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-blue-500" />
                    <h5 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">AI Auto-Triage</h5>
                  </div>
                  <button
                    onClick={() => handleRunTriage(selectedIncident)}
                    disabled={triaging}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    {triaging ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {triaging ? 'Analysing…' : 'Run Triage'}
                  </button>
                </div>

                {triageResult ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap gap-2">
                      <span className={`px-2 py-1 rounded font-bold uppercase tracking-wide ${triageResult.severity === 'critical' ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400' : triageResult.severity === 'high' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400' : 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400'}`}>
                        {triageResult.severity}
                      </span>
                      <span
                        title="AI triage confidence based on pattern matching and historical incident data"
                        className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 cursor-help"
                      >
                        Confidence: {Math.round((triageResult.confidence_score || 0) * 100)}%
                      </span>
                      <span className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded capitalize">
                        {triageResult.engine}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{triageResult.predicted_impact}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      <span className="font-semibold">Suggested owner:</span> {triageResult.suggested_owner}
                    </p>
                    {triageResult.evidence?.length > 0 && (
                      <ul className="space-y-1">
                        {triageResult.evidence.map((e: string, i: number) => (
                          <li key={i} className="flex items-start gap-1.5 text-slate-500 dark:text-slate-400">
                            <ShieldCheck size={11} className="mt-0.5 text-blue-400 shrink-0" />
                            {e}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-blue-600/70 dark:text-blue-400/70">
                    Click "Run Triage" to let AI analyse this incident's context and suggest severity, business impact, and owner.
                  </p>
                )}
              </div>

              {/* Assignee Form */}
              <form onSubmit={handleAssigneeSubmit} className="space-y-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Assignee Email</label>
                <div className="flex gap-2">
                  <div className="flex-1 space-y-1">
                    <input
                      type="text"
                      placeholder="e.g. engineer@aegis.com"
                      value={assigneeEmail || selectedIncident.assigned_to || ''}
                      onChange={(e) => {
                        setAssigneeEmail(e.target.value);
                        validateAssigneeEmail(e.target.value);
                      }}
                      onBlur={(e) => validateAssigneeEmail(e.target.value)}
                      className={`w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border rounded-xl shadow-inner text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none transition-colors ${
                        assigneeEmailError
                          ? 'border-red-500 focus:border-red-500'
                          : 'border-slate-200 dark:border-slate-700/50 focus:border-blue-500'
                      }`}
                    />
                    {assigneeEmailError && (
                      <p className="text-xs text-red-500">{assigneeEmailError}</p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isUpdating || !!assigneeEmailError}
                    className="self-start px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <UserPlus size={14} />
                    Assign
                  </button>
                </div>
              </form>

              {/* Description & Logs */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Incident Diagnostic Log</label>
                <div className="bg-slate-950 text-slate-300 font-mono text-xs p-4 rounded-xl border border-slate-800 whitespace-pre-wrap break-words leading-relaxed overflow-x-auto">
                  {selectedIncident.description}
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

/* Incident Card Sub-Component */
interface IncidentCardProps {
  incident: Incident;
  onSelect: (inc: Incident) => void;
  onSync: (id: number) => void;
  syncingId: number | null;
  getSeverityIcon: (sev: string) => React.ReactNode;
  getSeverityBadge: (sev: string) => React.ReactNode;
  isDragging?: boolean;
  selectedIncidentIds?: Set<number>;
  onToggleSelect?: React.Dispatch<React.SetStateAction<Set<number>>>;
  onArchive?: (inc: Incident) => void;
}

const IncidentCard: React.FC<IncidentCardProps> = ({
  incident, onSelect, onSync, syncingId, getSeverityIcon, getSeverityBadge, isDragging,
  selectedIncidentIds, onToggleSelect, onArchive,
}) => {
  const isSelected = selectedIncidentIds?.has(incident.id) ?? false;
  const anySelected = (selectedIncidentIds?.size ?? 0) > 0;
  const isResolved = incident.status === 'resolved' || incident.status === 'false_positive';

  return (
    <div
      onClick={() => onSelect(incident)}
      className={`bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl hover:bg-white dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700/50 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] transition-all duration-300 group space-y-3 relative overflow-hidden hover:-translate-y-1 ${
        isDragging
          ? 'opacity-90 scale-[1.02] shadow-floating cursor-grabbing z-50 ring-2 ring-blue-500 rotate-1'
          : isSelected
            ? 'cursor-grab hover:shadow ring-2 ring-blue-500'
            : 'cursor-grab hover:shadow'
      }`}
    >
      {/* Top row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {/* Checkbox — always visible when any selected, otherwise visible on hover */}
          {onToggleSelect && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect(prev => {
                  const n = new Set(prev);
                  n.has(incident.id) ? n.delete(incident.id) : n.add(incident.id);
                  return n;
                });
              }}
              className={`shrink-0 transition-opacity ${anySelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
              title={isSelected ? 'Deselect' : 'Select'}
            >
              {isSelected
                ? <CheckSquare size={15} className="text-blue-500" />
                : <Square size={15} className="text-slate-400 hover:text-blue-400" />
              }
            </button>
          )}
          {getSeverityIcon(incident.severity)}
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">INC-{incident.id}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {getSeverityBadge(incident.severity)}
          {/* Archive button — only for Resolved column cards */}
          {isResolved && onArchive && (
            <button
              onClick={(e) => { e.stopPropagation(); onArchive(incident); }}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
              title="Archive incident"
            >
              <Archive size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="space-y-1">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug group-hover:text-blue-500 transition-colors">
          {incident.title}
        </h4>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {incident.assigned_to ? `Assigned to: ${incident.assigned_to}` : 'Unassigned'}
        </p>
      </div>

      {/* Foot / External status */}
      <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80 pt-2.5 text-[10px] text-slate-400">
        <div className="flex gap-2">
          {incident.jira_ticket_id && (
            <span className="bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 rounded font-mono font-bold text-blue-500 dark:text-blue-400 border border-slate-100 dark:border-slate-800">{incident.jira_ticket_id}</span>
          )}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSync(incident.id);
          }}
          disabled={syncingId === incident.id}
          className="text-slate-400 hover:text-blue-500 p-1 rounded transition-colors"
          title="Force status sync"
        >
          <RefreshCw size={11} className={syncingId === incident.id ? 'animate-spin' : ''} />
        </button>
      </div>
    </div>
  );
};
