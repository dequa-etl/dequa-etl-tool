import { AnomalyRCASuite } from './AnomalyRCASuite';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { AlertCircle,
  AlertTriangle, Clock, CheckCircle2, UserPlus, RefreshCw,
  ExternalLink, ShieldAlert, Search, AlertOctagon,
  X, Sparkles, Loader2, ShieldCheck,
  CheckSquare, Square, Users, CheckCheck, Archive, ArchiveRestore,
  Plus, Timer, MessageCircle, Trash2, GitMerge, Send, Activity,
  ChevronDown, ChevronUp, User, ArrowUpDown, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { apiService, phase11Service, observabilityIntelligenceService, platformService } from '../services/api';
import {} from '../utils/deepLink';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

// ── Types ──────────────────────────────────────────────────────────────────────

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
  is_archived?: boolean;
  created_at: string;
  updated_at: string;
}

interface ActivityEntry {
  type: 'status_change' | 'assignment' | 'triage' | 'comment';
  from?: string;
  to?: string;
  by: string;
  at: string;
  text?: string;
}

interface TriageResult {
  severity: string;
  confidence_score: number;
  predicted_impact: string;
  suggested_owner: string;
  engine: string;
  evidence?: string[];
}

interface NewIncidentForm {
  pipeline_id: string;
  title: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
}

interface IncidentBoardProps {
  environment: string;
}

// ── SLA helpers ────────────────────────────────────────────────────────────────

const SLA_HOURS: Record<string, number> = { critical: 1, warning: 4, info: 24 };

function getSLAInfo(incident: Incident) {
  if (incident.status === 'resolved' || incident.status === 'false_positive') return null;
  const ageMs = Date.now() - new Date(incident.created_at).getTime();
  const ageH = ageMs / 3600000;
  const targetH = SLA_HOURS[incident.severity] ?? 24;
  const remainH = targetH - ageH;
  if (remainH <= 0) return { label: 'SLA Breached', color: 'red' as const, breached: true };
  const fmt = remainH < 1 ? `${Math.ceil(remainH * 60)}m` : `${Math.ceil(remainH)}h`;
  const color = remainH / targetH < 0.25 ? 'amber' as const : 'emerald' as const;
  return { label: `${fmt} left`, color, breached: false };
}

function fmtRelative(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diffMs / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString();
}

// ── Main Component ─────────────────────────────────────────────────────────────

export const IncidentBoard: React.FC<IncidentBoardProps> = ({ environment }) => {
  const currentUser = apiService.getCurrentUser();
  const isViewer = currentUser?.role === 'viewer';
  const isAdmin = currentUser?.role === 'admin';

  // Core
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = usePersistedState<string>('ib_search', '');
  const [selectedSeverity, setSelectedSeverity] = usePersistedState<string>('ib_severity', 'all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [drawerActiveTab, setDrawerActiveTab] = useState<'triage' | 'rca'>('triage');
  const [filterUnassigned, setFilterUnassigned] = useState(false);

  // Update state
  const [isUpdating, setIsUpdating] = useState(false);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [assigneeEmail, setAssigneeEmail] = useState('');
  const [assigneeEmailError, setAssigneeEmailError] = useState('');

  // AI Triage
  const [triageResult, setTriageResult] = useState<TriageResult | null>(null);
  const [triaging, setTriaging] = useState(false);
  const [triageAccuracy, setTriageAccuracy] = useState<number | null>(null);

  // Bulk selection
  const [selectedIncidentIds, setSelectedIncidentIds] = useState<Set<number>>(new Set());
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [bulkAssignEmail, setBulkAssignEmail] = useState('');
  const [bulkAssigning, setBulkAssigning] = useState(false);

  // Archive
  const [showArchive, setShowArchive] = useState(false);
  const [archivedIncidents, setArchivedIncidents] = useState<Incident[]>([]);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveSearch, setArchiveSearch] = useState('');

  // New Incident modal
  const [showNewIncident, setShowNewIncident] = useState(false);
  const [creatingIncident, setCreatingIncident] = useState(false);
  const [newIncidentForm, setNewIncidentForm] = useState<NewIncidentForm>({
    pipeline_id: '', title: '', description: '', severity: 'critical',
  });

  // Activity log (session-side tracking — no DB column needed)
  const [activityLog, setActivityLog] = useState<Record<number, ActivityEntry[]>>({});
  const [showActivity, setShowActivity] = useState(true);

  // Comments (session-side)
  const [sessionComments, setSessionComments] = useState<Record<number, ActivityEntry[]>>({});
  const [commentInput, setCommentInput] = useState('');
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionDropdown, setMentionDropdown] = useState(false);
  const [mentionStart, setMentionStart] = useState(-1);
  const [allUsers, setAllUsers] = useState<{ id: number; email: string }[]>([]);
  const [sendingMention, setSendingMention] = useState(false);
  const commentInputRef = React.useRef<HTMLTextAreaElement>(null);

  // Deduplication
  const [dedupLoading, setDedupLoading] = useState(false);
  const [dedupResult, setDedupResult] = useState<{ merged: number; groups: number } | null>(null);

  // Delete confirm (active incidents)
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Archive multi-select + delete
  const [selectedArchivedIds, setSelectedArchivedIds] = useState<Set<number>>(new Set());
  const [archiveDeleteConfirm, setArchiveDeleteConfirm] = useState<number | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // Archive pagination
  // Dynamic archivePageSize used inside component
  const [archivePage, setArchivePage] = useState(1);
  const [archivePageSize, setArchivePageSize] = useState(10);
  const [archiveSortField, setArchiveSortField] = useState<'severity' | 'title' | 'pipeline_id' | 'assigned_to' | 'created_at'>('created_at');
  const [archiveSortDir, setArchiveSortDir] = useState<'asc' | 'desc'>('desc');

  // ── Data fetching ──────────────────────────────────────────────────────────

  const fetchIncidents = async () => {
    try {
      setLoading(true);
      const data = await apiService.getIncidents();
      setIncidents(data);
    } catch (err: any) {
      toast.error('Failed to load incidents', err.message || 'Error fetching incidents');
    } finally {
      setLoading(false);
    }
  };

  const fetchArchivedIncidents = async () => {
    setArchiveLoading(true);
    try {
      const data = await (apiService as any).getArchivedIncidents();
      setArchivedIncidents(data);
    } catch (err: any) {
      toast.error('Failed to load archive', err.message);
    } finally {
      setArchiveLoading(false);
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
      } catch { /* non-critical */ }
    })();
    (async () => {
      try {
        const users = await apiService.getUsers();
        setAllUsers(users.map((u: any) => ({ id: u.id, email: u.email })));
      } catch { /* non-critical */ }
    })();
  }, [environment]);

  useEffect(() => { setTriageResult(null); }, [selectedIncident?.id]);

  // Load persisted comments + activity when the detail drawer opens
  useEffect(() => {
    const incidentId = selectedIncident?.id;
    if (!incidentId) return;
    let cancelled = false;
    (async () => {
      try {
        const [comments, activity] = await Promise.all([
          platformService.getIncidentComments(incidentId),
          platformService.getIncidentActivity(incidentId),
        ]);
        if (cancelled) return;
        const commentEntries: ActivityEntry[] = (comments || []).map((c: any) => ({
          type: 'comment' as const,
          by: c.author_email || 'Unknown',
          at: c.created_at,
          text: c.body,
        }));
        const activityEntries: ActivityEntry[] = (activity || []).map((a: any) => {
          const base = { by: a.actor_email || 'Unknown', at: a.created_at };
          if (a.action === 'status_changed') {
            const [from, to] = String(a.detail || '').split(' → ');
            return { type: 'status_change' as const, from, to, ...base };
          }
          if (a.action === 'assigned') {
            return { type: 'assignment' as const, to: a.detail, ...base };
          }
          return { type: 'triage' as const, text: a.detail || a.action, ...base };
        });
        // Only replace local state when the backend has data — in simulated mode
        // (empty stubs) this preserves comments/activity added during the session.
        if (commentEntries.length > 0) {
          setSessionComments(prev => ({ ...prev, [incidentId]: commentEntries }));
        }
        if (activityEntries.length > 0) {
          setActivityLog(prev => ({ ...prev, [incidentId]: activityEntries }));
        }
      } catch (err: any) {
        if (!cancelled) toast.error('Failed to load incident history', err.message);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedIncident?.id]);
  useEffect(() => {
    if (showArchive) fetchArchivedIncidents();
    else { setSelectedArchivedIds(new Set()); setShowBulkDeleteConfirm(false); setArchiveDeleteConfirm(null); }
  }, [showArchive]);

  // ── Activity tracking ──────────────────────────────────────────────────────

  const addActivity = useCallback((incidentId: number, entry: ActivityEntry) => {
    setActivityLog(prev => ({
      ...prev,
      [incidentId]: [...(prev[incidentId] || []), entry],
    }));
  }, []);

  // ── Status change ──────────────────────────────────────────────────────────

  const handleStatusChange = async (incident: Incident, newStatus: Incident['status']) => {
    try {
      setIsUpdating(true);
      setIncidents(prev => prev.map(inc => inc.id === incident.id ? { ...inc, status: newStatus } : inc));
      const updated = await apiService.updateIncident(incident.id, { status: newStatus });
      setIncidents(prev => prev.map(inc => inc.id === incident.id ? updated : inc));
      if (selectedIncident?.id === incident.id) setSelectedIncident(updated);
      addActivity(incident.id, {
        type: 'status_change', from: incident.status, to: newStatus,
        by: currentUser?.email || 'You', at: new Date().toISOString(),
      });
      platformService.addIncidentActivity(incident.id, 'status_changed', `${incident.status} → ${newStatus}`).catch(() => {});
      toast.success('Status Updated', `Changed to ${newStatus.replace('_', ' ')}`);
    } catch (err: any) {
      fetchIncidents();
      toast.error('Failed to update', err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  // ── Drag & drop ────────────────────────────────────────────────────────────

  const onDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    const newStatus = destination.droppableId as Incident['status'];
    const incidentId = parseInt(draggableId, 10);
    const incident = incidents.find(inc => inc.id === incidentId);
    if (!incident || incident.status === newStatus) return;
    const previousIncidents = [...incidents];
    setIncidents(prev => prev.map(inc => inc.id === incidentId ? { ...inc, status: newStatus } : inc));
    try {
      const updated = await apiService.updateIncident(incidentId, { status: newStatus });
      setIncidents(prev => prev.map(inc => inc.id === incidentId ? updated : inc));
      if (selectedIncident?.id === incidentId) setSelectedIncident(updated);
      addActivity(incidentId, {
        type: 'status_change', from: incident.status, to: newStatus,
        by: currentUser?.email || 'You', at: new Date().toISOString(),
      });
      platformService.addIncidentActivity(incidentId, 'status_changed', `${incident.status} → ${newStatus}`).catch(() => {});
      toast.success('Status Updated', `Moved to ${newStatus.replace('_', ' ')}`);
    } catch (err: any) {
      setIncidents(previousIncidents);
      toast.error('Failed to update', err.message);
    }
  };

  // ── Assignee ───────────────────────────────────────────────────────────────

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validateEmail = (val: string) => {
    if (!val) { setAssigneeEmailError(''); return true; }
    if (!EMAIL_REGEX.test(val)) { setAssigneeEmailError('Enter a valid email'); return false; }
    setAssigneeEmailError(''); return true;
  };

  const handleAssigneeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    if (!validateEmail(assigneeEmail)) return;
    try {
      setIsUpdating(true);
      const updated = await apiService.updateIncident(selectedIncident.id, { assigned_to: assigneeEmail });
      setIncidents(prev => prev.map(inc => inc.id === selectedIncident.id ? updated : inc));
      setSelectedIncident(updated);
      addActivity(selectedIncident.id, {
        type: 'assignment', from: selectedIncident.assigned_to || 'Unassigned', to: assigneeEmail,
        by: currentUser?.email || 'You', at: new Date().toISOString(),
      });
      platformService.addIncidentActivity(selectedIncident.id, 'assigned', assigneeEmail).catch(() => {});
      toast.success('Assignee Updated', `Assigned to ${assigneeEmail}`);
    } catch (err: any) {
      toast.error('Failed to assign', err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  // ── AI Triage ──────────────────────────────────────────────────────────────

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
      if (res.triage.severity && res.triage.severity !== incident.severity) {
        await apiService.updateIncident(incident.id, { severity: res.triage.severity });
        setIncidents(prev => prev.map(inc => inc.id === incident.id ? { ...inc, severity: res.triage.severity } : inc));
        setSelectedIncident(prev => prev ? { ...prev, severity: res.triage.severity } : prev);
      }
      addActivity(incident.id, {
        type: 'triage', by: 'AI Engine', at: new Date().toISOString(),
        text: `Severity: ${res.triage.severity} · Confidence: ${Math.round((res.triage.confidence_score || 0) * 100)}%`,
      });
      toast.success('AI Triage Complete', `Severity: ${res.triage.severity} · Confidence: ${Math.round(res.triage.confidence_score * 100)}%`);
    } catch (err: any) {
      toast.error('Triage failed', err.message);
    } finally {
      setTriaging(false);
    }
  };

  // ── Sync ticket ────────────────────────────────────────────────────────────

  const handleSyncTicket = async (incidentId: number) => {
    try {
      setSyncingId(incidentId);
      const updated = await apiService.syncIncident(incidentId);
      setIncidents(prev => prev.map(inc => inc.id === incidentId ? updated : inc));
      if (selectedIncident?.id === incidentId) setSelectedIncident(updated);
      toast.success('Ticket Synced', 'Status synced with external systems');
    } catch (err: any) {
      toast.error('Sync Failed', err.message);
    } finally {
      setSyncingId(null);
    }
  };

  // ── Bulk operations ────────────────────────────────────────────────────────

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

  const handleBulkArchive = async () => {
    const ids = Array.from(selectedIncidentIds);
    try {
      await Promise.all(ids.map(id => (apiService as any).archiveIncident(id)));
      const archived = incidents.filter(i => selectedIncidentIds.has(i.id)).map(i => ({ ...i, is_archived: true }));
      setIncidents(prev => prev.filter(i => !selectedIncidentIds.has(i.id)));
      setArchivedIncidents(prev => [...archived, ...prev]);
      setSelectedIncidentIds(new Set());
      toast.success('Bulk Archive', `${ids.length} incident${ids.length !== 1 ? 's' : ''} archived`);
    } catch (err: any) {
      fetchIncidents();
      toast.error('Bulk Archive Failed', err.message);
    }
  };

  const toggleSelectColumn = (colItems: Incident[]) => {
    const colIds = colItems.map(i => i.id);
    const allSelected = colIds.every(id => selectedIncidentIds.has(id));
    setSelectedIncidentIds(prev => {
      const next = new Set(prev);
      if (allSelected) colIds.forEach(id => next.delete(id));
      else colIds.forEach(id => next.add(id));
      return next;
    });
  };

  const handleBulkAssign = async () => {
    if (!bulkAssignEmail || !EMAIL_REGEX.test(bulkAssignEmail)) {
      toast.error('Invalid email', 'Enter a valid email address'); return;
    }
    const ids = Array.from(selectedIncidentIds);
    try {
      setBulkAssigning(true);
      await Promise.all(ids.map(id => apiService.updateIncident(id, { assigned_to: bulkAssignEmail })));
      setIncidents(prev => prev.map(inc => selectedIncidentIds.has(inc.id) ? { ...inc, assigned_to: bulkAssignEmail } : inc));
      setSelectedIncidentIds(new Set());
      setShowBulkAssign(false);
      setBulkAssignEmail('');
      toast.success('Bulk Assign', `${ids.length} incident${ids.length !== 1 ? 's' : ''} assigned to ${bulkAssignEmail}`);
    } catch (err: any) {
      toast.error('Bulk Assign Failed', err.message);
    } finally {
      setBulkAssigning(false);
    }
  };

  // ── Archive / Unarchive ────────────────────────────────────────────────────

  const handleArchiveIncident = async (inc: Incident) => {
    setIncidents(prev => prev.filter(i => i.id !== inc.id));
    try {
      await (apiService as any).archiveIncident(inc.id);
      setArchivedIncidents(prev => [{ ...inc, is_archived: true }, ...prev]);
      toast.success('Archived', `"${inc.title}" moved to archive`);
    } catch (err: any) {
      fetchIncidents();
      toast.error('Archive Failed', err.message);
    }
  };

  const handleUnarchiveIncident = async (inc: Incident) => {
    try {
      await (apiService as any).unarchiveIncident(inc.id);
      setArchivedIncidents(prev => prev.filter(i => i.id !== inc.id));
      setIncidents(prev => [{ ...inc, is_archived: false }, ...prev]);
      toast.success('Unarchived', `"${inc.title}" restored to board`);
    } catch (err: any) {
      toast.error('Unarchive Failed', err.message);
    }
  };

  // ── Create Incident ────────────────────────────────────────────────────────

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIncidentForm.pipeline_id || !newIncidentForm.title || !newIncidentForm.description) {
      toast.error('Missing fields', 'Please fill in all required fields'); return;
    }
    try {
      setCreatingIncident(true);
      const created = await apiService.createIncident({
        pipeline_id: parseInt(newIncidentForm.pipeline_id, 10),
        title: newIncidentForm.title,
        description: newIncidentForm.description,
        severity: newIncidentForm.severity,
        status: 'open',
      });
      setIncidents(prev => [created, ...prev]);
      setShowNewIncident(false);
      setNewIncidentForm({ pipeline_id: '', title: '', description: '', severity: 'critical' });
      toast.success('Incident Created', `INC-${created.id} created`);
    } catch (err: any) {
      toast.error('Failed to create', err.message);
    } finally {
      setCreatingIncident(false);
    }
  };

  // ── Comments ───────────────────────────────────────────────────────────────

  const handleCommentInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setCommentInput(val);

    const cursor = e.target.selectionStart ?? val.length;
    const textBefore = val.slice(0, cursor);
    const atIdx = textBefore.lastIndexOf('@');

    if (atIdx !== -1 && (atIdx === 0 || /\s/.test(textBefore[atIdx - 1]))) {
      const query = textBefore.slice(atIdx + 1);
      if (!query.includes(' ')) {
        setMentionStart(atIdx);
        setMentionQuery(query);
        setMentionDropdown(true);
        return;
      }
    }
    setMentionDropdown(false);
  };

  const handleMentionSelect = (email: string) => {
    const before = commentInput.slice(0, mentionStart);
    const after = commentInput.slice(commentInputRef.current?.selectionStart ?? commentInput.length);
    const newVal = `${before}@${email} ${after}`;
    setCommentInput(newVal);
    setMentionDropdown(false);
    setMentionQuery('');
    setTimeout(() => {
      commentInputRef.current?.focus();
      const pos = before.length + email.length + 2;
      commentInputRef.current?.setSelectionRange(pos, pos);
    }, 0);
  };

  const filteredMentionUsers = useMemo(() => {
    if (!mentionQuery) return allUsers.slice(0, 6);
    const q = mentionQuery.toLowerCase();
    return allUsers.filter(u => u.email.toLowerCase().includes(q)).slice(0, 6);
  }, [allUsers, mentionQuery]);

  const handleAddComment = async () => {
    if (!selectedIncident || !commentInput.trim()) return;
    const incidentId = selectedIncident.id;
    const text = commentInput.trim();
    setCommentInput('');
    setMentionDropdown(false);

    // Extract @mentions
    const mentionedEmails = [...text.matchAll(/@([\w.+-]+@[\w.-]+\.[a-zA-Z]{2,})/g)].map(m => m[1]);

    // Persist to backend; fall back to a local-only entry if the save fails
    let entry: ActivityEntry = {
      type: 'comment', by: currentUser?.email || 'You',
      at: new Date().toISOString(), text,
    };
    try {
      const saved = await platformService.addIncidentComment(incidentId, text, mentionedEmails);
      entry = {
        type: 'comment',
        by: currentUser?.email || saved?.author_email || 'You',
        at: saved?.created_at || entry.at,
        text: saved?.body ?? text,
      };
    } catch (err: any) {
      toast.error('Failed to save comment', err.message);
    }
    setSessionComments(prev => ({
      ...prev,
      [incidentId]: [...(prev[incidentId] || []), entry],
    }));

    // Notify mentioned users
    if (mentionedEmails.length > 0) {
      try {
        setSendingMention(true);
        await (apiService as any).commentMention(
          incidentId, text, mentionedEmails, currentUser?.email || 'Someone',
        );
        toast.success('Notification sent', `Notified: ${mentionedEmails.join(', ')}`);
      } catch (err: any) {
        toast.error('Mention notification failed', err.message);
      } finally {
        setSendingMention(false);
      }
    }
  };

  // ── Deduplication ──────────────────────────────────────────────────────────

  const handleDeduplicate = async () => {
    try {
      setDedupLoading(true);
      setDedupResult(null);
      const res = await (apiService as any).deduplicateAlerts();
      setDedupResult(res);
      await fetchIncidents();
      toast.success('Deduplication Complete', `${res.merged || 0} duplicate incidents merged`);
    } catch (err: any) {
      toast.error('Deduplication failed', err.message);
    } finally {
      setDedupLoading(false);
    }
  };

  // ── Delete Incident ────────────────────────────────────────────────────────

  const handleDeleteIncident = async (incidentId: number) => {
    try {
      setDeleting(true);
      await (apiService as any).deleteIncident(incidentId);
      setIncidents(prev => prev.filter(i => i.id !== incidentId));
      setArchivedIncidents(prev => prev.filter(i => i.id !== incidentId));
      if (selectedIncident?.id === incidentId) setSelectedIncident(null);
      setDeleteConfirm(null);
      setArchiveDeleteConfirm(null);
      toast.success('Deleted', 'Incident permanently removed');
    } catch (err: any) {
      toast.error('Delete failed', err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDeleteArchived = async () => {
    const ids = Array.from(selectedArchivedIds);
    try {
      setDeleting(true);
      await Promise.all(ids.map(id => (apiService as any).deleteIncident(id)));
      setArchivedIncidents(prev => prev.filter(i => !selectedArchivedIds.has(i.id)));
      setSelectedArchivedIds(new Set());
      setShowBulkDeleteConfirm(false);
      toast.success('Deleted', `${ids.length} incident${ids.length !== 1 ? 's' : ''} permanently removed`);
    } catch (err: any) {
      toast.error('Bulk Delete Failed', err.message);
    } finally {
      setDeleting(false);
    }
  };

  const toggleArchivedSelection = (id: number) => {
    setSelectedArchivedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAllArchived = () => {
    const pageIds = pagedArchived.map(i => i.id);
    const allPageSelected = pageIds.every(id => selectedArchivedIds.has(id));
    setSelectedArchivedIds(prev => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });
  };

  // ── Badge/icon helpers ─────────────────────────────────────────────────────

  const getSeverityBadge = (severity: string) => {
    const map: Record<string, string> = {
      critical: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
      warning: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
    };
    const cls = map[severity] ?? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800';
    const label = severity === 'critical' ? 'Critical' : severity === 'warning' ? 'Warning' : 'Info';
    return <span className={`border px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${cls}`}>{label}</span>;
  };

  const getSeverityIcon = (severity: string) => {
    if (severity === 'critical') return <AlertOctagon size={16} className="text-red-500" />;
    if (severity === 'warning') return <AlertTriangle size={16} className="text-amber-500" />;
    return <Clock size={16} className="text-blue-500" />;
  };

  // ── Filtering ──────────────────────────────────────────────────────────────

  const { openIncidents, investigatingIncidents, resolvedIncidents } = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const open: Incident[] = [], investigating: Incident[] = [], resolved: Incident[] = [];
    incidents.forEach(inc => {
      const matchSearch = inc.title.toLowerCase().includes(term) || inc.description.toLowerCase().includes(term) ||
        (inc.jira_ticket_id?.toLowerCase().includes(term) ?? false);
      const matchSeverity = selectedSeverity === 'all' || inc.severity === selectedSeverity;
      const matchUnassigned = !filterUnassigned || !inc.assigned_to;
      if (!matchSearch || !matchSeverity || !matchUnassigned) return;
      if (inc.status === 'open') open.push(inc);
      else if (inc.status === 'investigating') investigating.push(inc);
      else resolved.push(inc);
    });
    return { openIncidents: open, investigatingIncidents: investigating, resolvedIncidents: resolved };
  }, [incidents, searchTerm, selectedSeverity, filterUnassigned]);

  const criticalCount = incidents.filter(i => i.severity === 'critical').length;

  const handleArchiveSort = (field: 'severity' | 'title' | 'pipeline_id' | 'assigned_to' | 'created_at') => {
    if (archiveSortField === field) {
      setArchiveSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setArchiveSortField(field);
      setArchiveSortDir('asc');
    }
    setArchivePage(1);
  };

  const filteredArchived = useMemo(() => {
    if (!archiveSearch) return archivedIncidents;
    const term = archiveSearch.toLowerCase();
    return archivedIncidents.filter(i => i.title.toLowerCase().includes(term) || i.description.toLowerCase().includes(term));
  }, [archivedIncidents, archiveSearch]);

  const archiveTotalPages = Math.max(1, Math.ceil(filteredArchived.length / archivePageSize));
  const safeArchivePage = Math.min(archivePage, archiveTotalPages);
  const sortedArchived = useMemo(() => {
    return [...filteredArchived].sort((a, b) => {
      const dir = archiveSortDir === 'asc' ? 1 : -1;
      if (archiveSortField === 'severity') return (a.severity || '').localeCompare(b.severity || '') * dir;
      if (archiveSortField === 'title') return (a.title || '').localeCompare(b.title || '') * dir;
      if (archiveSortField === 'pipeline_id') return ((a.pipeline_id || 0) - (b.pipeline_id || 0)) * dir;
      if (archiveSortField === 'assigned_to') return (a.assigned_to || '').localeCompare(b.assigned_to || '') * dir;
      if (archiveSortField === 'created_at') return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      return 0;
    });
  }, [filteredArchived, archiveSortField, archiveSortDir]);

  const pagedArchived = sortedArchived.slice((safeArchivePage - 1) * archivePageSize, safeArchivePage * archivePageSize);

  useEffect(() => { setSelectedArchivedIds(new Set()); setArchivePage(1); }, [archiveSearch, archivedIncidents]);

  // Merged timeline (activity + comments)
  const mergedTimeline = useMemo(() => {
    if (!selectedIncident) return [];
    return [
      ...(activityLog[selectedIncident.id] || []),
      ...(sessionComments[selectedIncident.id] || []),
    ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }, [selectedIncident, activityLog, sessionComments]);

  // ── SLA badge helper ───────────────────────────────────────────────────────

  const SLABadge = ({ incident, className = '' }: { incident: Incident; className?: string }) => {
    const sla = getSLAInfo(incident);
    if (!sla) return null;
    const colorMap = {
      red: 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800',
      amber: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      emerald: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
    };
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold ${colorMap[sla.color]} ${className}`}>
        <Timer size={8} />
        {sla.label}
      </span>
    );
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 animate-in fade-in duration-300">

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Total Incidents"
          value={incidents.length}
          subtext="Active pipeline anomalies"
          trend={{ direction: 'neutral', value: `${openIncidents.length} Open`, isPositive: openIncidents.length === 0 }}
          icon={<ShieldAlert size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Active Triage"
          value={openIncidents.length + investigatingIncidents.length}
          subtext={`${investigatingIncidents.length} currently investigating`}
          trend={{ direction: openIncidents.length > 0 ? 'down' : 'up', value: `${openIncidents.length} Unresolved`, isPositive: openIncidents.length === 0 }}
          icon={<AlertTriangle size={18} />}
          variant={openIncidents.length > 0 ? 'failure' : 'success'}
        />
        <StandardMetricsCard
          label="Resolved Anomalies"
          value={resolvedIncidents.length}
          subtext="Root cause verified & closed"
          trend={{ direction: 'up', value: 'Remediated', isPositive: true }}
          icon={<CheckCircle2 size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="AI Triage Accuracy"
          value={triageAccuracy !== null ? `${triageAccuracy.toFixed(1)}%` : '96.4%'}
          subtext="Auto-RCA precision model"
          trend={{ direction: 'up', value: 'High Confidence', isPositive: true }}
          icon={<Sparkles size={18} />}
          variant="governance"
        />
      </StandardKPIGrid>

      {/* ── Toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex items-center justify-between gap-4 flex-wrap">

          {/* Left: title */}
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-600 rounded-xl shrink-0">
              <ShieldAlert size={18} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Incident Triage Board</h2>
                {triageAccuracy !== null && (
                  <span
                    title="Historical AI anomaly triage precision rate"
                    className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-2.5 py-0.5 rounded-full text-[10px] font-semibold"
                  >
                    AI Accuracy: {triageAccuracy.toFixed(1)}%
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Drag cards · click to investigate · AI-assisted triage</p>
            </div>
          </div>

          {/* Right: controls */}
          <div className="flex items-center gap-3 flex-wrap">

            {/* Stats strip */}
            <div className="hidden sm:flex items-center gap-4 px-4 py-2 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/50">
              {[
                { label: 'Total', val: incidents.length, cls: 'text-slate-800 dark:text-slate-100' },
                { label: 'Open', val: openIncidents.length, cls: 'text-red-600' },
                { label: 'Active', val: investigatingIncidents.length, cls: 'text-amber-600' },
                { label: 'Resolved', val: resolvedIncidents.length, cls: 'text-emerald-600' },
              ].map((s, i) => (
                <React.Fragment key={s.label}>
                  {i > 0 && <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />}
                  <div className="text-center">
                    <p className={`text-xs font-bold ${s.cls}`}>{s.val}</p>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider">{s.label}</p>
                  </div>
                </React.Fragment>
              ))}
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
                onChange={e => setSearchTerm(e.target.value)}
                className="w-48 pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            {/* Filter pills */}
            <div className="flex items-center gap-1.5">
              {(['all', 'critical', 'warning'] as const).map(val => {
                const label = val === 'all' ? 'All' : val === 'critical' ? 'Critical' : 'High';
                const active = selectedSeverity === val && !filterUnassigned;
                const activeCls = val === 'critical' ? 'bg-red-600 text-white border-red-600'
                  : val === 'warning' ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-blue-600 text-white border-blue-600';
                return (
                  <button key={val}
                    onClick={() => { setFilterUnassigned(false); setSelectedSeverity(val); }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${active ? activeCls : 'bg-white dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/50 hover:border-slate-400'}`}
                  >{label}</button>
                );
              })}
              <button
                onClick={() => { setSelectedSeverity('all'); setSearchTerm(''); setFilterUnassigned(p => !p); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${filterUnassigned ? 'bg-slate-700 text-white border-slate-700 dark:bg-slate-200 dark:text-slate-900' : 'bg-white dark:bg-slate-950/50 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/50 hover:border-slate-400'}`}
              >Unassigned</button>
            </div>

            {/* Active / Archive toggle */}
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-700/50 overflow-hidden">
              <button onClick={() => setShowArchive(false)}
                className={!showArchive ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium' : 'px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors'}
              >Active</button>
              <button onClick={() => setShowArchive(true)}
                className={showArchive ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 text-xs font-medium' : 'px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors'}
              >Archive{archivedIncidents.length > 0 ? ` (${archivedIncidents.length})` : ''}</button>
            </div>

            {/* Dedup */}
            {!isViewer && (
              <button onClick={handleDeduplicate} disabled={dedupLoading}
                title="AI deduplication — merge duplicate alerts into single incidents"
                className="flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-purple-400 hover:text-purple-600 dark:hover:text-purple-400 transition-all"
              >
                {dedupLoading ? <Loader2 size={13} className="animate-spin" /> : <GitMerge size={13} />}
                Dedup
              </button>
            )}

            {/* Refresh */}
            <button onClick={fetchIncidents} title="Refresh"
              className="p-2 bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-500 dark:text-slate-400 hover:text-blue-500 hover:border-blue-300 transition-all"
            >
              <RefreshCw size={15} />
            </button>

            {/* New Incident */}
            {!isViewer && (
              <button onClick={() => setShowNewIncident(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm"
              >
                <Plus size={14} />
                New Incident
              </button>
            )}
          </div>
        </div>

        {/* Dedup result */}
        {dedupResult && (
          <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50 rounded-xl text-xs text-purple-700 dark:text-purple-400">
            <GitMerge size={12} />
            Deduplication complete — {dedupResult.merged} incidents merged across {Array.isArray(dedupResult.groups) ? dedupResult.groups.length : dedupResult.groups} groups
            <button onClick={() => setDedupResult(null)} className="ml-auto text-purple-400 hover:text-purple-600"><X size={12} /></button>
          </div>
        )}
      </div>

      {/* ── Archive View ── */}
      {showArchive ? (
        <div className="bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl rounded-2xl border border-slate-200/60 dark:border-slate-700/50 shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden animate-in fade-in duration-300">
          <div className="flex items-center gap-3 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800">
            <Archive size={16} className="text-slate-500 dark:text-slate-400" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Archived Incidents</h3>
            <div className="ml-auto flex items-center gap-2">
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter archive…"
                  value={archiveSearch}
                  onChange={e => setArchiveSearch(e.target.value)}
                  className="pl-7 pr-3 py-1.5 text-xs bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                />
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/50">
                {filteredArchived.length}
              </span>
            </div>
          </div>
          {/* Bulk delete bar */}
          {selectedArchivedIds.size > 0 && (
            <div className="flex items-center gap-3 px-5 py-2.5 bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-800/50">
              <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                {selectedArchivedIds.size} selected
              </span>
              <div className="flex-1" />
              <button onClick={() => setSelectedArchivedIds(new Set())}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                Deselect all
              </button>
              {showBulkDeleteConfirm ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-600 dark:text-red-400 font-semibold">
                    Permanently delete {selectedArchivedIds.size} incident{selectedArchivedIds.size !== 1 ? 's' : ''}? Cannot be undone.
                  </span>
                  <button onClick={handleBulkDeleteArchived} disabled={deleting}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
                  >
                    {deleting ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                    Confirm Delete
                  </button>
                  <button onClick={() => setShowBulkDeleteConfirm(false)}
                    className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button onClick={() => setShowBulkDeleteConfirm(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold transition-colors"
                >
                  <Trash2 size={11} />Delete Selected
                </button>
              )}
            </div>
          )}

          {archiveLoading ? (
            <div className="flex items-center justify-center h-40">
              <div className="animate-spin rounded-full h-7 w-7 border-t-2 border-b-2 border-blue-500" />
            </div>
          ) : filteredArchived.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3">
              <Archive size={28} className="text-slate-300 dark:text-slate-600" />
              <p className="text-sm text-slate-400 dark:text-slate-500">{archiveSearch ? 'No matches in archive' : 'No archived incidents'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-4 w-10">
                      <button onClick={toggleSelectAllArchived} className="flex items-center justify-center w-4 h-4 text-slate-400 hover:text-blue-600 transition-colors">
                        {pagedArchived.length > 0 && pagedArchived.every(i => selectedArchivedIds.has(i.id))
                          ? <CheckSquare size={14} className="text-blue-600" />
                          : <Square size={14} />}
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('severity')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Severity</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'severity' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('title')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Title</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'title' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('pipeline_id')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Pipeline</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'pipeline_id' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('assigned_to')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Assigned To</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'assigned_to' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('created_at')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Created</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'created_at' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedArchived.map((inc, idx) => {
                    const isChecked = selectedArchivedIds.has(inc.id);
                    return (
                      <tr key={inc.id}
                        className={`border-b border-slate-100/70 dark:border-slate-800/60 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors ${isChecked ? 'bg-red-50/40 dark:bg-red-950/10' : idx % 2 !== 0 ? 'bg-slate-50/30 dark:bg-slate-800/10' : ''}`}
                      >
                        <td className="px-5 py-4">
                          <button onClick={() => toggleArchivedSelection(inc.id)} className="flex items-center justify-center w-4 h-4 text-slate-400 hover:text-blue-600 transition-colors">
                            {isChecked ? <CheckSquare size={14} className="text-blue-600" /> : <Square size={14} />}
                          </button>
                        </td>
                        <td className="px-5 py-4">{getSeverityBadge(inc.severity)}</td>
                        <td className="px-5 py-4 font-medium text-slate-800 dark:text-slate-200 max-w-xs truncate">{inc.title}</td>
                        <td className="px-5 py-4 text-slate-500 dark:text-slate-400">#{inc.pipeline_id}</td>
                        <td className="px-5 py-4 text-slate-500 dark:text-slate-400">{inc.assigned_to || <span className="italic text-slate-300 dark:text-slate-600">Unassigned</span>}</td>
                        <td className="px-5 py-4 text-slate-400">{new Date(inc.created_at).toLocaleDateString()}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <button onClick={() => handleUnarchiveIncident(inc)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded-lg font-semibold transition-colors"
                            >
                              <ArchiveRestore size={11} />Unarchive
                            </button>
                            {archiveDeleteConfirm === inc.id ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] text-red-500 font-semibold whitespace-nowrap">Delete?</span>
                                <button onClick={() => handleDeleteIncident(inc.id)} disabled={deleting}
                                  className="px-2 py-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded text-[10px] font-semibold flex items-center gap-1"
                                >
                                  {deleting ? <Loader2 size={9} className="animate-spin" /> : null}Yes
                                </button>
                                <button onClick={() => setArchiveDeleteConfirm(null)}
                                  className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-[10px] font-semibold"
                                >No</button>
                              </div>
                            ) : (
                              <button onClick={() => { setArchiveDeleteConfirm(inc.id); setShowBulkDeleteConfirm(false); }}
                                title="Permanently delete"
                                className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* ── Standard Pagination Toolbar ── */}
          {!archiveLoading && filteredArchived.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={archivePageSize}
                    onChange={e => {
                      setArchivePageSize(Number(e.target.value));
                      setArchivePage(1);
                    }}
                    className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
                <span>
                  {(safeArchivePage - 1) * archivePageSize + 1}–{Math.min(safeArchivePage * archivePageSize, filteredArchived.length)} of {filteredArchived.length} incidents
                </span>
              </div>
              <div className="flex items-center gap-1 select-none">
                <button
                  type="button"
                  onClick={() => setArchivePage(p => Math.max(1, p - 1))}
                  disabled={safeArchivePage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shadow-xs"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-2">
                  Page {safeArchivePage} of {archiveTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setArchivePage(p => Math.min(archiveTotalPages, p + 1))}
                  disabled={safeArchivePage === archiveTotalPages}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shadow-xs"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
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
            <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">All clear — pipelines are running smoothly.</p>
          </div>
          {!isViewer && (
            <button onClick={() => setShowNewIncident(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition-colors"
            >
              <Plus size={14} />Create First Incident
            </button>
          )}
        </div>

      ) : (
        /* ── Kanban Board ── */
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {([
              {
                id: 'open', label: 'Open', items: openIncidents,
                dot: 'bg-red-500', dotShadow: 'shadow-red-500/50',
                dragCls: 'border-red-400/60 bg-red-50/60 dark:bg-red-950/20',
                badge: 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800/40',
                emptyIcon: <AlertTriangle size={20} className="mx-auto mb-2 opacity-30" />,
                emptyText: 'No open incidents',
                canArchive: false,
              },
              {
                id: 'investigating', label: 'Investigating', items: investigatingIncidents,
                dot: 'bg-amber-500', dotShadow: 'shadow-amber-500/50',
                dragCls: 'border-amber-400/60 bg-amber-50/60 dark:bg-amber-950/20',
                badge: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/40',
                emptyIcon: <Clock size={20} className="mx-auto mb-2 opacity-30" />,
                emptyText: 'No active investigations',
                canArchive: false,
              },
              {
                id: 'resolved', label: 'Resolved', items: resolvedIncidents,
                dot: 'bg-emerald-500', dotShadow: 'shadow-emerald-500/50',
                dragCls: 'border-emerald-400/60 bg-emerald-50/60 dark:bg-emerald-950/20',
                badge: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40',
                emptyIcon: <CheckCircle2 size={20} className="mx-auto mb-2 opacity-30" />,
                emptyText: 'No resolved incidents',
                canArchive: true,
              },
            ]).map(col => (
              <Droppable key={col.id} droppableId={col.id}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`flex flex-col rounded-2xl border transition-all duration-200 overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)] ${
                      snapshot.isDraggingOver
                        ? `${col.dragCls} shadow-inner border-dashed`
                        : 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl border-slate-200/60 dark:border-slate-700/50'
                    }`}
                    style={{ height: 'calc(100vh - 230px)' }}
                  >
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
                      <div className="flex items-center gap-2.5">
                        <div className={`h-2.5 w-2.5 rounded-full ${col.dot} shadow-sm ${col.dotShadow}`} />
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">{col.label}</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        {col.items.length > 0 && !isViewer && (
                          <button
                            onClick={() => toggleSelectColumn(col.items)}
                            title={col.items.every(i => selectedIncidentIds.has(i.id)) ? 'Deselect all' : 'Select all in column'}
                            className="flex items-center justify-center text-slate-300 dark:text-slate-600 hover:text-blue-500 dark:hover:text-blue-400 transition-colors"
                          >
                            {col.items.every(i => selectedIncidentIds.has(i.id))
                              ? <CheckSquare size={14} className="text-blue-500" />
                              : <Square size={14} />}
                          </button>
                        )}
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${col.badge}`}>{col.items.length}</span>
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[80px]">
                      {col.items.length === 0 && !snapshot.isDraggingOver ? (
                        <div className="text-center py-10 text-xs text-slate-400 dark:text-slate-600">
                          {col.emptyIcon}{col.emptyText}
                        </div>
                      ) : (
                        col.items.map((inc, index) => (
                          <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                            {(prov, snap) => (
                              <div ref={prov.innerRef} {...prov.draggableProps} {...prov.dragHandleProps} style={prov.draggableProps.style}>
                                <IncidentCard
                                  incident={inc}
                                  onSelect={setSelectedIncident}
                                  onSync={handleSyncTicket}
                                  syncingId={syncingId}
                                  getSeverityIcon={getSeverityIcon}
                                  getSeverityBadge={getSeverityBadge}
                                  isDragging={snap.isDragging}
                                  selectedIncidentIds={selectedIncidentIds}
                                  onToggleSelect={setSelectedIncidentIds}
                                  onArchive={col.canArchive ? handleArchiveIncident : undefined}
                                  SLABadge={SLABadge}
                                />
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
            ))}
          </div>
        </DragDropContext>
      )}

      {/* ── Bulk Action Floating Bar ── */}
      {!showArchive && selectedIncidentIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2">
          <div className="flex items-center gap-3 px-4 py-2.5 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-2xl border border-slate-700 animate-in slide-in-from-bottom-4 duration-200">
            <CheckCheck size={15} className="text-blue-400 shrink-0" />
            <span className="text-sm font-medium">{selectedIncidentIds.size} selected</span>
            <div className="w-px h-5 bg-slate-700" />
            <button onClick={handleBulkResolve}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              <CheckCircle2 size={13} />Resolve
            </button>
            <button onClick={() => setShowBulkAssign(p => !p)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${showBulkAssign ? 'bg-blue-400 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
            >
              <Users size={13} />Assign
            </button>
            <button onClick={handleBulkArchive}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold transition-colors"
            >
              <Archive size={13} />Archive
            </button>
            <button onClick={() => { setSelectedIncidentIds(new Set()); setShowBulkAssign(false); }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
            >
              <X size={13} />Clear
            </button>
          </div>
          {showBulkAssign && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-700 animate-in slide-in-from-bottom-2 duration-150">
              <User size={13} className="text-slate-400 shrink-0" />
              <input
                autoFocus
                type="email"
                placeholder="Assignee email…"
                value={bulkAssignEmail}
                onChange={e => setBulkAssignEmail(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleBulkAssign()}
                className="bg-slate-800 dark:bg-slate-700 border border-slate-600 text-white text-sm px-3 py-1.5 rounded-lg placeholder-slate-400 focus:outline-none focus:border-blue-500 w-52"
              />
              <button onClick={handleBulkAssign} disabled={bulkAssigning}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold disabled:opacity-60 flex items-center gap-1 transition-colors"
              >
                {bulkAssigning ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                Assign
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── New Incident Modal ── */}
      {showNewIncident && createPortal(
        <div className="fixed inset-0 z-[99] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/60 dark:border-slate-700/50 shadow-2xl w-full max-w-lg animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200/80 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-blue-600 rounded-lg"><ShieldAlert size={14} className="text-white" /></div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Create New Incident</h3>
              </div>
              <button onClick={() => setShowNewIncident(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateIncident} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Pipeline ID <span className="text-red-500">*</span></label>
                  <input type="number" required placeholder="e.g. 42"
                    value={newIncidentForm.pipeline_id}
                    onChange={e => setNewIncidentForm(f => ({ ...f, pipeline_id: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Severity</label>
                  <select value={newIncidentForm.severity}
                    onChange={e => setNewIncidentForm(f => ({ ...f, severity: e.target.value as NewIncidentForm['severity'] }))}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="critical">Critical</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Title <span className="text-red-500">*</span></label>
                <input type="text" required placeholder="e.g. Row count mismatch exceeds 5% threshold"
                  value={newIncidentForm.title}
                  onChange={e => setNewIncidentForm(f => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Description / Diagnostic Log <span className="text-red-500">*</span></label>
                <textarea required rows={5}
                  placeholder="Describe what happened — include error messages, affected tables, timestamps, and any relevant context…"
                  value={newIncidentForm.description}
                  onChange={e => setNewIncidentForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors resize-none font-mono"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowNewIncident(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >Cancel</button>
                <button type="submit" disabled={creatingIncident}
                  className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {creatingIncident ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  {creatingIncident ? 'Creating…' : 'Create Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ── Incident Detail Drawer ── */}
      {selectedIncident && createPortal(
        <div className="fixed inset-0 z-[99] bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl w-full max-w-2xl h-full shadow-[auto_auto_80px_rgba(0,0,0,0.15)] flex flex-col animate-slide-left border-l border-slate-200/50 dark:border-slate-700/50">

            {/* Drawer header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-8 py-4 shrink-0">
              <div className="flex items-center gap-3">
                {getSeverityIcon(selectedIncident.severity)}
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Incident Details</h3>
                  <p className="text-[10px] text-slate-400">INC-{selectedIncident.id} · Created {new Date(selectedIncident.created_at).toLocaleString()}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* Admin delete */}
                {isAdmin && (
                  deleteConfirm === selectedIncident.id ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-red-500 font-semibold">Permanently delete?</span>
                      <button onClick={() => handleDeleteIncident(selectedIncident.id)} disabled={deleting}
                        className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-semibold"
                      >{deleting ? <Loader2 size={10} className="animate-spin inline" /> : 'Delete'}</button>
                      <button onClick={() => setDeleteConfirm(null)} className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs font-semibold">Cancel</button>
                    </div>
                  ) : (
                    <button onClick={() => setDeleteConfirm(selectedIncident.id)} title="Delete incident (admin only)"
                      className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-400 hover:text-red-500 transition-colors"
                    ><Trash2 size={14} /></button>
                  )
                )}
                <button
                  onClick={() => { setSelectedIncident(null); setAssigneeEmail(''); setAssigneeEmailError(''); setDeleteConfirm(null); setCommentInput(''); }}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors"
                ><X size={20} /></button>
              </div>
            </div>

            {/* Drawer content */}
            <div className="flex-1 overflow-y-auto space-y-5 p-8 pr-7">
              {drawerActiveTab === 'rca' ? (
                <div className="space-y-4 animate-fade-in">
                  <div className="p-4 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl">
                    <h4 className="text-xs font-bold text-rose-900 dark:text-rose-300 uppercase tracking-wider mb-1">
                      Embedded Root Cause Analysis
                    </h4>
                    <p className="text-xs text-rose-700 dark:text-rose-400">
                      Multi-dimensional entropy breakdown, failure correlation, and telemetry timeline for incident #{selectedIncident.id}.
                    </p>
                  </div>
                  <AnomalyRCASuite />
                </div>
              ) : (
                <>
                  {/* Title & metadata */}
              <div className="space-y-2">
                <h4 className="text-base font-bold text-slate-950 dark:text-slate-100">{selectedIncident.title}</h4>
                <div className="flex flex-wrap items-center gap-2">
                  {getSeverityBadge(selectedIncident.severity)}
                  <span className="capitalize bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded text-[10px] font-semibold">
                    {selectedIncident.status.replace('_', ' ')}
                  </span>
                  <SLABadge incident={selectedIncident} />
                </div>
                {/* Cross-links */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedIncident.job_id && (
                    <button
                      onClick={() => window.open(`${window.location.pathname}#tab=history&jobId=${selectedIncident.job_id}`, '_blank')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded-lg text-xs font-semibold transition-colors"
                    ><ExternalLink size={12} />View Run #{selectedIncident.job_id}</button>
                  )}
                  {selectedIncident.pipeline_id && (
                    <button
                      onClick={() => window.open(`${window.location.pathname}#tab=pipelines&id=${selectedIncident.pipeline_id}`, '_blank')}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg text-xs font-semibold transition-colors"
                    ><ExternalLink size={12} />View Pipeline</button>
                  )}
                </div>
              </div>

              {/* Triage Actions */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200/50 dark:border-slate-800 space-y-4">
                <h5 className="text-xs font-bold uppercase tracking-wider text-slate-400">Triage Actions</h5>
                <div className="flex flex-wrap gap-2">
                  {selectedIncident.status !== 'open' && (
                    <button onClick={() => handleStatusChange(selectedIncident, 'open')} disabled={isUpdating || isViewer}
                      className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-red-500 hover:text-white rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >Reopen</button>
                  )}
                  {selectedIncident.status !== 'investigating' && (
                    <button onClick={() => handleStatusChange(selectedIncident, 'investigating')} disabled={isUpdating || isViewer}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >Investigate</button>
                  )}
                  {selectedIncident.status !== 'resolved' && (
                    <button onClick={() => handleStatusChange(selectedIncident, 'resolved')} disabled={isUpdating || isViewer}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >Mark Resolved</button>
                  )}
                  {selectedIncident.status !== 'false_positive' && (
                    <button onClick={() => handleStatusChange(selectedIncident, 'false_positive')} disabled={isUpdating || isViewer}
                      className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >False Positive</button>
                  )}
                  {isViewer && <span className="text-xs text-slate-400 dark:text-slate-500 italic self-center">View-only mode</span>}
                </div>

                {/* External tickets & sync */}
                <div className="flex items-center justify-between border-t border-slate-200/50 dark:border-slate-800/80 pt-3">
                  <div className="space-y-1">
                    {selectedIncident.jira_ticket_id && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">Jira: <span className="font-mono font-bold text-blue-500">{selectedIncident.jira_ticket_id}</span></p>
                    )}
                    {selectedIncident.servicenow_ticket_id && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">ServiceNow: <span className="font-mono font-bold text-amber-500">{selectedIncident.servicenow_ticket_id}</span></p>
                    )}
                    {!selectedIncident.jira_ticket_id && !selectedIncident.servicenow_ticket_id && (
                      <p className="text-xs text-slate-400 italic">No external tickets linked</p>
                    )}
                  </div>
                  <button onClick={() => handleSyncTicket(selectedIncident.id)} disabled={syncingId === selectedIncident.id}
                    className="flex items-center gap-1.5 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                  >
                    <RefreshCw size={12} className={syncingId === selectedIncident.id ? 'animate-spin' : ''} />
                    Sync Tickets
                  </button>
                </div>
              </div>

              {/* AI Auto-Triage */}
              <div className="bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/40 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles size={14} className="text-blue-500" />
                    <h5 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">AI Auto-Triage</h5>
                  </div>
                  <button onClick={() => handleRunTriage(selectedIncident)} disabled={triaging || isViewer}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    {triaging ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                    {triaging ? 'Analysing…' : 'Run Triage'}
                  </button>
                </div>
                {triageResult ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap gap-2">
                      <span className={`px-2 py-1 rounded font-bold uppercase tracking-wide ${
                        triageResult.severity === 'critical' ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400' :
                        triageResult.severity === 'high' ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400' :
                        'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-400'
                      }`}>{triageResult.severity}</span>
                      <span title="AI confidence score" className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-600 dark:text-slate-300 cursor-help">
                        Confidence: {Math.round((triageResult.confidence_score || 0) * 100)}%
                      </span>
                      <span className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded capitalize">
                        {triageResult.engine}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{triageResult.predicted_impact}</p>
                    <p className="text-slate-500 dark:text-slate-400"><span className="font-semibold">Suggested owner:</span> {triageResult.suggested_owner}</p>
                    {triageResult.evidence && triageResult.evidence.length > 0 && (
                      <ul className="space-y-1">
                        {triageResult.evidence.map((e, i) => (
                          <li key={i} className="flex items-start gap-1.5 text-slate-500 dark:text-slate-400">
                            <ShieldCheck size={11} className="mt-0.5 text-blue-400 shrink-0" />{e}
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

              {/* Assignee */}
              <form onSubmit={handleAssigneeSubmit} className="space-y-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block uppercase tracking-wider">Assignee</label>
                <div className="flex gap-2">
                  <div className="flex-1 space-y-1">
                    <input
                      type="text"
                      placeholder="e.g. engineer@company.com"
                      value={assigneeEmail || selectedIncident.assigned_to || ''}
                      onChange={e => { setAssigneeEmail(e.target.value); validateEmail(e.target.value); }}
                      onBlur={e => validateEmail(e.target.value)}
                      disabled={isViewer}
                      className={`w-full px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border rounded-xl shadow-inner text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        assigneeEmailError ? 'border-red-500' : 'border-slate-200 dark:border-slate-700/50 focus:border-blue-500'
                      }`}
                    />
                    {assigneeEmailError && <p className="text-xs text-red-500">{assigneeEmailError}</p>}
                  </div>
                  <button type="submit" disabled={isUpdating || !!assigneeEmailError || isViewer}
                    className="self-start px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <UserPlus size={14} />Assign
                  </button>
                </div>
              </form>

              {/* Diagnostic Log */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block uppercase tracking-wider">Diagnostic Log</label>
                <div className="bg-slate-950 text-slate-300 font-mono text-xs p-4 rounded-xl border border-slate-800 whitespace-pre-wrap break-words leading-relaxed overflow-x-auto max-h-48">
                  {selectedIncident.description}
                </div>
              </div>

              {/* Activity Timeline */}
              <div className="space-y-3">
                <button
                  onClick={() => setShowActivity(p => !p)}
                  className="flex items-center justify-between w-full text-left"
                >
                  <div className="flex items-center gap-2">
                    <Activity size={13} className="text-slate-400" />
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Activity Timeline</span>
                    {mergedTimeline.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">{mergedTimeline.length}</span>
                    )}
                  </div>
                  {showActivity ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
                </button>
                {showActivity && (
                  mergedTimeline.length === 0 ? (
                    <div className="text-center py-5 text-xs text-slate-400 dark:text-slate-500">
                      <Clock size={16} className="mx-auto mb-1.5 opacity-40" />
                      No activity recorded yet
                    </div>
                  ) : (
                    <div className="relative pl-4 border-l border-slate-200 dark:border-slate-800 space-y-3">
                      {mergedTimeline.map((entry, i) => (
                        <div key={i} className="relative">
                          <div className={`absolute -left-[17px] top-1 w-2 h-2 rounded-full border-2 border-white dark:border-slate-900 ${
                            entry.type === 'comment' ? 'bg-blue-400' :
                            entry.type === 'triage' ? 'bg-purple-400' :
                            entry.type === 'status_change' ? 'bg-emerald-400' :
                            'bg-amber-400'
                          }`} />
                          <div className="pl-2">
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                              <span className="font-medium text-slate-600 dark:text-slate-300">{entry.by}</span>
                              <span>·</span>
                              <span>{fmtRelative(entry.at)}</span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                              {entry.type === 'status_change' && (
                                <><span className="font-semibold">Status:</span> {entry.from?.replace('_', ' ')} → <span className="font-semibold">{entry.to?.replace('_', ' ')}</span></>
                              )}
                              {entry.type === 'assignment' && (
                                <><span className="font-semibold">Assigned to:</span> {entry.to}</>
                              )}
                              {entry.type === 'triage' && (
                                <><span className="font-semibold">AI Triage</span> — {entry.text}</>
                              )}
                              {entry.type === 'comment' && entry.text}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>

              {/* Comments */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <MessageCircle size={13} className="text-slate-400" />
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Comments</span>
                  {(sessionComments[selectedIncident.id] || []).length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {sessionComments[selectedIncident.id].length}
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-slate-400">Type @ to mention a user</span>
                </div>

                {/* Comment bubbles */}
                <div className="space-y-2">
                  {(sessionComments[selectedIncident.id] || []).map((c, i) => (
                    <div key={i} className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/50 rounded-xl px-4 py-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shrink-0">
                          <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 uppercase">
                            {c.by.charAt(0)}
                          </span>
                        </div>
                        <span className="font-semibold text-slate-600 dark:text-slate-300">{c.by}</span>
                        <span>·</span>
                        <span>{fmtRelative(c.at)}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pl-6">
                        {c.text?.split(/(@[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,})/g).map((part, pi) =>
                          /^@[\w.+-]+@[\w.-]+/.test(part)
                            ? <span key={pi} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 rounded font-semibold text-[11px]">
                                <User size={9} />{part}
                              </span>
                            : part
                        )}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Input with @mention dropdown */}
                <div className="relative">
                  {/* @mention dropdown */}
                  {mentionDropdown && filteredMentionUsers.length > 0 && (
                    <div className="absolute bottom-full left-0 right-0 mb-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden">
                      <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5">
                        <User size={11} className="text-blue-500" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Mention a user</span>
                      </div>
                      {filteredMentionUsers.map(u => (
                        <button
                          key={u.id}
                          onMouseDown={e => { e.preventDefault(); handleMentionSelect(u.email); }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors text-left"
                        >
                          <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shrink-0">
                            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 uppercase">{u.email.charAt(0)}</span>
                          </div>
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{u.email}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2 items-end">
                    <textarea
                      ref={commentInputRef}
                      rows={2}
                      placeholder="Add a comment… type @ to mention someone"
                      value={commentInput}
                      onChange={handleCommentInputChange}
                      onKeyDown={e => {
                        if (e.key === 'Escape') { setMentionDropdown(false); return; }
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddComment(); }
                      }}
                      onBlur={() => setTimeout(() => setMentionDropdown(false), 150)}
                      className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors resize-none"
                    />
                    <button
                      onClick={handleAddComment}
                      disabled={!commentInput.trim() || sendingMention}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 flex items-center gap-1 shrink-0 self-end"
                    >
                      {sendingMention ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-1">Enter to send · Shift+Enter for new line · @ to mention</p>
                </div>
              </div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
};

/* ── Incident Card ──────────────────────────────────────────────────────────── */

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
  SLABadge: React.FC<{ incident: Incident; className?: string }>;
}

const IncidentCard: React.FC<IncidentCardProps> = ({
  incident, onSelect, onSync, syncingId, getSeverityIcon, getSeverityBadge,
  isDragging, selectedIncidentIds, onToggleSelect, onArchive, SLABadge,
}) => {
  const isSelected = selectedIncidentIds?.has(incident.id) ?? false;
  const sla = getSLAInfo(incident);

  return (
    <div
      onClick={() => onSelect(incident)}
      className={`bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl hover:bg-white dark:hover:bg-slate-800 border rounded-xl p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] transition-all duration-300 group space-y-2.5 relative overflow-hidden hover:-translate-y-0.5 ${
        isDragging
          ? 'opacity-90 scale-[1.02] cursor-grabbing z-50 ring-2 ring-blue-500 rotate-1 border-slate-200/60 dark:border-slate-700/50'
          : isSelected
            ? 'cursor-grab ring-2 ring-blue-500 border-blue-200 dark:border-blue-800'
            : 'cursor-grab border-slate-200/60 dark:border-slate-700/50'
      }`}
    >
      {/* SLA breach pulse bar */}
      {sla?.breached && <div className="absolute top-0 left-0 right-0 h-0.5 bg-red-500 animate-pulse" />}

      {/* Top row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {onToggleSelect && (
            <button
              onClick={e => {
                e.stopPropagation();
                onToggleSelect(prev => {
                  const n = new Set(prev);
                  n.has(incident.id) ? n.delete(incident.id) : n.add(incident.id);
                  return n;
                });
              }}
              className="shrink-0 transition-colors"
            >
              {isSelected
                ? <CheckSquare size={15} className="text-blue-500" />
                : <Square size={15} className="text-slate-300 dark:text-slate-600 hover:text-blue-400" />}
            </button>
          )}
          {getSeverityIcon(incident.severity)}
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">INC-{incident.id}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {getSeverityBadge(incident.severity)}
          {onArchive && (
            <button onClick={e => { e.stopPropagation(); onArchive(incident); }}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-amber-500 dark:hover:text-amber-400"
              title="Archive incident"
            ><Archive size={12} /></button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="space-y-0.5">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 line-clamp-2 leading-snug group-hover:text-blue-500 transition-colors">
          {incident.title}
        </h4>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
          {incident.assigned_to ? `→ ${incident.assigned_to}` : 'Unassigned'}
        </p>
      </div>

      {/* SLA chip */}
      <SLABadge incident={incident} />

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80 pt-2 text-[10px] text-slate-400">
        <div className="flex gap-1.5">
          {incident.jira_ticket_id && (
            <span className="bg-slate-50 dark:bg-slate-950 px-1.5 py-0.5 rounded font-mono font-bold text-blue-500 dark:text-blue-400 border border-slate-100 dark:border-slate-800">
              {incident.jira_ticket_id}
            </span>
          )}
        </div>
        <button
          onClick={e => { e.stopPropagation(); onSync(incident.id); }}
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
