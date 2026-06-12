import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { 
  AlertTriangle, Clock, CheckCircle2, UserPlus, RefreshCw, 
  ExternalLink, ShieldAlert, Search, MessageSquare, AlertOctagon,
  User, Check, ChevronRight, X
} from 'lucide-react';
import { apiService } from '../services/api';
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
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [assigneeEmail, setAssigneeEmail] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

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
  }, [environment]);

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

  const onDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    
    const newStatus = destination.droppableId as Incident['status'];
    const incidentId = parseInt(draggableId, 10);
    const incident = incidents.find(inc => inc.id === incidentId);
    if (!incident || incident.status === newStatus || (incident.status === 'false_positive' && newStatus === 'resolved')) return;
    
    handleStatusChange(incident, newStatus);
  };

  const handleAssigneeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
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
      if (!matchesSearch || !matchesSeverity) return;
      if (inc.status === 'open') open.push(inc);
      else if (inc.status === 'investigating') investigating.push(inc);
      else if (inc.status === 'resolved' || inc.status === 'false_positive') resolved.push(inc);
    });
    return { openIncidents: open, investigatingIncidents: investigating, resolvedIncidents: resolved };
  }, [incidents, searchTerm, selectedSeverity]);

  return (
    <div className="space-y-6">
      {/* Search & Filter Header */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search incidents or tickets..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl shadow-inner text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
          />
        </div>
        <div className="flex gap-2 w-full md:w-auto">
          <select
            value={selectedSeverity}
            onChange={(e) => setSelectedSeverity(e.target.value)}
            className="w-full md:w-40 px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl shadow-inner text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical Only</option>
            <option value="warning">Warning Only</option>
            <option value="info">Info Only</option>
          </select>
          <button 
            onClick={fetchIncidents}
            className="p-2 bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl shadow-inner text-slate-600 dark:text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 transition-colors"
            title="Refresh board"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500" />
        </div>
      ) : (
        /* Kanban Columns */
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: Open */}
            <Droppable droppableId="open">
              {(provided, snapshot) => (
                <div 
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`bg-white/40 dark:bg-slate-900/40 backdrop-blur-md rounded-2xl p-5 border flex flex-col h-[calc(100vh-250px)] overflow-hidden transition-colors shadow-sm ${snapshot.isDraggingOver ? 'border-blue-400/50 bg-blue-50/50 dark:bg-blue-900/20 shadow-inner' : 'border-slate-200/50 dark:border-slate-800/40'}`}
                >
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Open</h3>
                    </div>
                    <span className="bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400">{openIncidents.length}</span>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[100px]">
                    {openIncidents.length === 0 && !snapshot.isDraggingOver ? (
                      <div className="text-center py-8 text-xs text-slate-400">No open incidents</div>
                    ) : (
                      openIncidents.map((inc, index) => (
                        <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              style={provided.draggableProps.style}
                            >
                              <IncidentCard incident={inc} onSelect={setSelectedIncident} onSync={handleSyncTicket} syncingId={syncingId} getSeverityIcon={getSeverityIcon} getSeverityBadge={getSeverityBadge} isDragging={snapshot.isDragging} />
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

            {/* Column 2: Investigating */}
            <Droppable droppableId="investigating">
              {(provided, snapshot) => (
                <div 
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`bg-white/40 dark:bg-slate-900/40 backdrop-blur-md rounded-2xl p-5 border flex flex-col h-[calc(100vh-250px)] overflow-hidden transition-colors shadow-sm ${snapshot.isDraggingOver ? 'border-amber-400/50 bg-amber-50/50 dark:bg-amber-900/20 shadow-inner' : 'border-slate-200/50 dark:border-slate-800/40'}`}
                >
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Investigating</h3>
                    </div>
                    <span className="bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400">{investigatingIncidents.length}</span>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[100px]">
                    {investigatingIncidents.length === 0 && !snapshot.isDraggingOver ? (
                      <div className="text-center py-8 text-xs text-slate-400">No active investigations</div>
                    ) : (
                      investigatingIncidents.map((inc, index) => (
                        <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              style={provided.draggableProps.style}
                            >
                              <IncidentCard incident={inc} onSelect={setSelectedIncident} onSync={handleSyncTicket} syncingId={syncingId} getSeverityIcon={getSeverityIcon} getSeverityBadge={getSeverityBadge} isDragging={snapshot.isDragging} />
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

            {/* Column 3: Resolved */}
            <Droppable droppableId="resolved">
              {(provided, snapshot) => (
                <div 
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`bg-white/40 dark:bg-slate-900/40 backdrop-blur-md rounded-2xl p-5 border flex flex-col h-[calc(100vh-250px)] overflow-hidden transition-colors shadow-sm ${snapshot.isDraggingOver ? 'border-emerald-400/50 bg-emerald-50/50 dark:bg-emerald-900/20 shadow-inner' : 'border-slate-200/50 dark:border-slate-800/40'}`}
                >
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Resolved</h3>
                    </div>
                    <span className="bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full text-xs font-semibold text-slate-600 dark:text-slate-400">{resolvedIncidents.length}</span>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[100px]">
                    {resolvedIncidents.length === 0 && !snapshot.isDraggingOver ? (
                      <div className="text-center py-8 text-xs text-slate-400">No resolved incidents</div>
                    ) : (
                      resolvedIncidents.map((inc, index) => (
                        <Draggable key={inc.id} draggableId={inc.id.toString()} index={index} isDragDisabled={isViewer}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              style={provided.draggableProps.style}
                            >
                              <IncidentCard incident={inc} onSelect={setSelectedIncident} onSync={handleSyncTicket} syncingId={syncingId} getSeverityIcon={getSeverityIcon} getSeverityBadge={getSeverityBadge} isDragging={snapshot.isDragging} />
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
                onClick={() => { setSelectedIncident(null); setAssigneeEmail(''); }}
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

              {/* Assignee Form */}
              <form onSubmit={handleAssigneeSubmit} className="space-y-2">
                <label className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Assignee Email</label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    placeholder="e.g. engineer@aegis.com"
                    value={assigneeEmail || selectedIncident.assigned_to || ''}
                    onChange={(e) => setAssigneeEmail(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700/50 rounded-xl shadow-inner text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                  <button 
                    type="submit"
                    disabled={isUpdating}
                    className="px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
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
}

const IncidentCard: React.FC<IncidentCardProps> = ({ 
  incident, onSelect, onSync, syncingId, getSeverityIcon, getSeverityBadge, isDragging 
}) => {
  return (
    <div 
      onClick={() => onSelect(incident)}
      className={`bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl hover:bg-white dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700/50 rounded-xl p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.1)] transition-all duration-300 group space-y-3 relative overflow-hidden hover:-translate-y-1 ${isDragging ? 'opacity-90 scale-[1.02] shadow-floating cursor-grabbing z-50 ring-2 ring-blue-500 rotate-1' : 'cursor-grab hover:shadow'}`}
    >
      {/* Top row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {getSeverityIcon(incident.severity)}
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">INC-{incident.id}</span>
        </div>
        {getSeverityBadge(incident.severity)}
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
