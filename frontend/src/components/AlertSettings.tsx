import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Send, Bell, Plus, Trash2, Loader2, Play, AlertTriangle, Check, ShieldCheck, ToggleLeft, ToggleRight, CheckCircle, Eye, EyeOff, Inbox, Edit3, RefreshCw, Code2, ArrowLeft, ArrowRight, LayoutGrid, List, Copy, Search, ChevronLeft, ChevronRight, ChevronDown, X, Sparkles, Layers, ArrowUpDown } from 'lucide-react';
import { apiService, phase11Service } from '../services/api';
import { ConfirmModal } from './ConfirmModal';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

interface NotificationChannel {
  id: number;
  tenant_id: number;
  name: string;
  channel_type: string;
  destination: string;
  is_active: boolean;
  cc_addresses?: string[] | null;
  bcc_addresses?: string[] | null;
  smtp_host?: string | null;
  smtp_port?: number | null;
  smtp_username?: string | null;
  smtp_password?: string | null;
  smtp_use_tls?: boolean | null;
  notify_on_severities?: string[] | null;
  pipeline_filter?: number[] | null;
  last_ping_at?: string | null;
  last_ping_status?: string | null;
  max_retries?: number | null;
  retry_delay_ms?: number | null;
  payload_template?: string | null;
  digest_mode?: string | null;
  rate_limit_max?: number | null;
  rate_limit_window_hours?: number | null;
}

interface AlertSettingsProps {
  currentUser: any;
  environment: string;
}

export const AlertSettings: React.FC<AlertSettingsProps> = ({ currentUser, environment }) => {
  const [channels, setChannels] = useState<NotificationChannel[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => setSuccessMsg(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [editingChannel, setEditingChannel] = useState<NotificationChannel | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  // Bulk delete confirm modal
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);

  // Undo delete toast
  const [undoToast, setUndoToast] = useState<{ channel: NotificationChannel; label: string } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const [pipelines, setPipelines] = useState<{ id: number; name: string }[]>([]);

  const [showModalSmtpPassword, setShowModalSmtpPassword] = useState(false);
  const [pipelineSearch, setPipelineSearch] = useState('');
  const [pipelineDropdownOpen, setPipelineDropdownOpen] = useState(false);

  const [newChannel, setNewChannel] = useState({
    name: '',
    channel_type: 'slack',
    destination: '',
    is_active: true,
    cc_input: '',
    bcc_input: '',
    use_custom_smtp: false,
    smtp_host: '',
    smtp_port: '587',
    smtp_username: '',
    smtp_password: '',
    smtp_use_tls: true,
    notify_on_severities: ['failed', 'passed'] as string[],
    all_pipelines: true,
    pipeline_filter: [] as number[],
    max_retries: 3,
    retry_delay_ms: 5000,
    payload_template: '',
    digest_mode: 'instant',
    rate_limit_max: '',
    rate_limit_window_hours: ''
  });

  const isViewer = currentUser?.role === 'viewer';

  const [feeds, setFeeds] = useState<any[]>([]);
  const [feedsLoading, setFeedsLoading] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'unread' | 'read'>('all');
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [feedPage, setFeedPage] = useState(1);
  const [feedSortField, setFeedSortField] = useState<string>('created_at');
  const [feedSortDir, setFeedSortDir] = useState<'asc' | 'desc'>('desc');

  const handleFeedSort = (field: string) => {
    if (feedSortField === field) {
      setFeedSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setFeedSortField(field);
      setFeedSortDir('asc');
    }
    setFeedPage(1);
  };
  const [dedupResult, setDedupResult] = useState<any>(null);
  const [deduping, setDeduping] = useState(false);
  const [feedLogsPerPage, setFeedLogsPerPage] = useState(10);
  const [feedViewMode, setFeedViewMode] = useState<'card' | 'table'>('table');
  const [channelsViewMode, setChannelsViewMode] = useState<'card' | 'table'>('card');
  const [searchTerm, setSearchTerm] = useState('');
  const [channelsPage, setChannelsPage] = useState(1);
  const [channelsItemsPerPage, setChannelsItemsPerPage] = useState(10);

  const [retryingFeedId, setRetryingFeedId] = useState<number | null>(null);

  const handleRetryFeedDispatch = async (feedId: number) => {
    setRetryingFeedId(feedId);
    try {
      const updated = await apiService.retryAlertDispatch(feedId);
      setFeeds(prev => [updated, ...prev]);
      toast.success('Alert successfully re-dispatched!');
    } catch (e: any) {
      console.error('Failed to retry alert dispatch: ', e);
      toast.error(e.message || 'Failed to retry alert dispatch.');
    } finally {
      setRetryingFeedId(null);
    }
  };

  const loadChannels = async () => {
    setLoading(true);
    try {
      const data = await apiService.getNotificationChannels(currentUser?.tenant_id ?? 1);
      setChannels(data);
    } catch (e) {
      console.error("Failed to load notification channels: ", e);
      setError("Failed to load alerting configurations.");
    } finally {
      setLoading(false);
    }
  };

  const loadFeeds = async () => {
    setFeedsLoading(true);
    try {
      const data = await apiService.getAlertFeeds(currentUser?.tenant_id ?? 1);
      setFeeds(data);
    } catch (e) {
      console.error("Failed to load alert feeds: ", e);
      toast.error("Failed to load alert feeds.");
    } finally {
      setFeedsLoading(false);
    }
  };

  const loadPipelines = async () => {
    try {
      const data = await apiService.getPipelines(currentUser?.tenant_id ?? 1);
      setPipelines(data.map((p: any) => ({ id: p.id, name: p.name })));
    } catch (e) {
      console.error("Failed to load pipelines", e);
      toast.error("Failed to load pipelines.");
    }
  };

  useEffect(() => {
    loadChannels();
    loadFeeds();
    loadPipelines();
  }, [environment]);

  const resetModal = () => {
    setIsModalOpen(false);
    setEditingChannel(null);
    setShowModalSmtpPassword(false);
    setPipelineSearch('');
    setPipelineDropdownOpen(false);
    setNewChannel({
      name: '',
      channel_type: 'slack',
      destination: '',
      is_active: true,
      cc_input: '',
      bcc_input: '',
      use_custom_smtp: false,
      smtp_host: '',
      smtp_port: '587',
      smtp_username: '',
      smtp_password: '',
      smtp_use_tls: true,
      notify_on_severities: ['error', 'warning', 'info'],
      all_pipelines: true,
      pipeline_filter: [],
      max_retries: 3,
      retry_delay_ms: 5000,
      payload_template: '',
      digest_mode: 'instant',
      rate_limit_max: '',
      rate_limit_window_hours: ''
    });
  };

  const handleEditClick = (channel: NotificationChannel) => {
    if (isViewer) return;
    setEditingChannel(channel);
    setNewChannel({
      name: channel.name,
      channel_type: channel.channel_type,
      destination: channel.destination,
      is_active: channel.is_active,
      cc_input: (channel.cc_addresses || []).join(', '),
      bcc_input: (channel.bcc_addresses || []).join(', '),
      use_custom_smtp: !!(channel.smtp_host && channel.smtp_password),
      smtp_host: channel.smtp_host || '',
      smtp_port: channel.smtp_port ? String(channel.smtp_port) : '587',
      smtp_username: channel.smtp_username || '',
      smtp_password: '',
      smtp_use_tls: channel.smtp_use_tls !== false,
      notify_on_severities: channel.notify_on_severities || ['error', 'warning', 'info'],
      all_pipelines: !channel.pipeline_filter || channel.pipeline_filter.length === 0,
      pipeline_filter: channel.pipeline_filter || [],
      max_retries: channel.max_retries !== undefined && channel.max_retries !== null ? channel.max_retries : 3,
      retry_delay_ms: channel.retry_delay_ms !== undefined && channel.retry_delay_ms !== null ? channel.retry_delay_ms : 5000,
      payload_template: channel.payload_template || '',
      digest_mode: channel.digest_mode || 'instant',
      rate_limit_max: channel.rate_limit_max !== undefined && channel.rate_limit_max !== null ? String(channel.rate_limit_max) : '',
      rate_limit_window_hours: channel.rate_limit_window_hours !== undefined && channel.rate_limit_window_hours !== null ? String(channel.rate_limit_window_hours) : ''
    });
    setShowModalSmtpPassword(false);
    setIsModalOpen(true);
  };

  const handleToggleFeedRead = async (feedId: number, currentRead: boolean) => {
    try {
      const updated = await apiService.markAlertFeedAsRead(feedId, !currentRead);
      setFeeds(prev => prev.map(f => f.id === feedId ? updated : f));
    } catch (e) {
      console.error("Failed to toggle alert read state: ", e);
      toast.error("Failed to update alert.");
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiService.markAllAlertFeedsAsRead(currentUser?.tenant_id ?? 1);
      setFeeds(prev => prev.map(f => ({ ...f, is_read: true })));
      setSuccessMsg("All alert feeds marked as read.");
    } catch (e) {
      console.error("Failed to mark all as read: ", e);
      toast.error("Failed to mark all as read.");
    }
  };

  const handleDeleteFeed = async (feedId: number) => {
    try {
      await apiService.deleteAlertFeed(feedId);
      setFeeds(prev => prev.filter(f => f.id !== feedId));
    } catch (e) {
      console.error("Failed to delete alert feed: ", e);
      toast.error("Failed to delete alert.");
    }
  };

  const getRelativeTimeString = (dateStr: string) => {
    const now = new Date();
    // Backend returns naive UTC datetimes without 'Z' — append it so JS treats them as UTC
    const utcStr = /[Z+]/.test(dateStr.slice(-6)) ? dateStr : dateStr + 'Z';
    const date = new Date(utcStr);
    const diffMs = now.getTime() - date.getTime();
    if (isNaN(diffMs)) return "Recent";
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    if (diffSecs < 60) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const filteredFeeds = feeds.filter(feed => {
    const matchesStatus = filterStatus === 'all' ? true : filterStatus === 'unread' ? !feed.is_read : feed.is_read;
    const matchesSeverity = filterSeverity === 'all' ? true : feed.severity === filterSeverity;
    const matchesSearch = searchTerm.trim() === ''
      ? true
      : (feed.pipeline_name && feed.pipeline_name.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (feed.message && feed.message.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (feed.job_id && String(feed.job_id).includes(searchTerm));
    return matchesStatus && matchesSeverity && matchesSearch;
  });

  useEffect(() => { setFeedPage(1); }, [filterStatus, filterSeverity, feeds, searchTerm, feedLogsPerPage]);

  const totalFeedPages = Math.ceil(filteredFeeds.length / feedLogsPerPage);
  const sortedFeeds = useMemo(() => {
    return [...filteredFeeds].sort((a, b) => {
      const dir = feedSortDir === 'asc' ? 1 : -1;
      if (feedSortField === 'severity') return (a.severity || '').localeCompare(b.severity || '') * dir;
      if (feedSortField === 'pipeline') return (a.pipeline_name || '').localeCompare(b.pipeline_name || '') * dir;
      if (feedSortField === 'channel') return (a.channel_type || '').localeCompare(b.channel_type || '') * dir;
      if (feedSortField === 'created_at') return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      return 0;
    });
  }, [filteredFeeds, feedSortField, feedSortDir]);

  const pagedFeeds = sortedFeeds.slice((feedPage - 1) * feedLogsPerPage, feedPage * feedLogsPerPage);

  const filteredChannels = channels.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.destination.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.channel_type.toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  const totalChannelPages = Math.ceil(filteredChannels.length / channelsItemsPerPage);
  const paginatedChannels = filteredChannels.slice((channelsPage - 1) * channelsItemsPerPage, channelsPage * channelsItemsPerPage);
  
  useEffect(() => { setChannelsPage(1); }, [filteredChannels.length, channelsItemsPerPage]);

  const handleToggleActive = async (channel: NotificationChannel) => {
    if (isViewer) return;
    setActionLoadingId(channel.id);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await apiService.updateNotificationChannel(channel.id, { is_active: !channel.is_active });
      setChannels(prev => prev.map(c => c.id === channel.id ? updated : c));
      setSuccessMsg(`Channel '${channel.name}' ${!channel.is_active ? 'activated' : 'deactivated'} successfully.`);
    } catch (e: any) {
      setError(e.message || "Failed to update channel status.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleTestChannel = async (channelId: number) => {
    setActionLoadingId(channelId);
    setError('');
    setSuccessMsg('');
    const testTime = new Date().toISOString();
    try {
      const res = await apiService.testNotificationChannel(channelId);
      // Optimistically stamp the card immediately — no round-trip needed
      setChannels(prev => prev.map(c =>
        c.id === channelId ? { ...c, last_ping_at: testTime, last_ping_status: 'success' } : c
      ));
      setSuccessMsg(res.message || "Verification webhook ping completed successfully!");
      loadFeeds();
    } catch (e: any) {
      // Still stamp even on failure so the card shows when it last tried
      setChannels(prev => prev.map(c =>
        c.id === channelId ? { ...c, last_ping_at: testTime, last_ping_status: 'error' } : c
      ));
      const rawMsg: string = e.message || '';
      let friendlyError: string;
      if (/401|unauthorized/i.test(rawMsg)) {
        friendlyError = '401 Unauthorized — check webhook token';
      } else if (/timeout|timed out|ECONNABORTED|ETIMEDOUT/i.test(rawMsg)) {
        friendlyError = 'Connection timeout — verify the webhook URL is reachable';
      } else {
        friendlyError = rawMsg || 'Test alert delivery failed.';
      }
      setError(friendlyError);
    } finally {
      setActionLoadingId(null);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (pagedChanns: NotificationChannel[]) => {
    const pagedIds = pagedChanns.map(c => c.id);
    const allSelectedOnPage = pagedIds.every(id => selectedIds.includes(id));
    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !pagedIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...pagedIds])));
    }
  };

  const handleDeleteChannel = () => {
    if (deletingId === null || isViewer) return;
    const channel = channels.find(c => c.id === deletingId);
    if (!channel) return;

    // Optimistically remove from list and show undo toast
    setChannels(prev => prev.filter(c => c.id !== deletingId));
    setSelectedIds(prev => prev.filter(id => id !== deletingId));
    setDeletingId(null);

    // Cancel any existing undo timer
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }

    setUndoToast({ channel, label: channel.name });

    undoTimerRef.current = setTimeout(async () => {
      setUndoToast(null);
      undoTimerRef.current = null;
      try {
        await apiService.deleteNotificationChannel(channel.id);
      } catch (e: any) {
        // Restore on failure
        setChannels(prev => [...prev, channel]);
        setError(e.message || "Failed to delete channel.");
      }
    }, 5000);
  };

  const handleUndoDelete = () => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (undoToast) {
      setChannels(prev => [...prev, undoToast.channel]);
    }
    setUndoToast(null);
  };

  const handleBulkDeleteChannels = async () => {
    if (selectedIds.length === 0 || isViewer) return;
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      await Promise.all(selectedIds.map(id => apiService.deleteNotificationChannel(id)));
      setChannels(prev => prev.filter(c => !selectedIds.includes(c.id)));
      setSuccessMsg(`Successfully deleted ${selectedIds.length} alert channels.`);
      setSelectedIds([]);
      setBulkDeleteModalOpen(false);
    } catch (e: any) {
      setError(e.message || "Failed to delete selected channels.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    setLoading(true);
    setError('');
    setSuccessMsg('');

    if (!newChannel.name || !newChannel.destination) {
      setError("Please fill in all required fields.");
      setLoading(false);
      return;
    }

    if (newChannel.channel_type !== 'email' && newChannel.channel_type !== 'pagerduty' && newChannel.channel_type !== 'opsgenie' && newChannel.channel_type !== 'jira' && !newChannel.destination.startsWith('http')) {
      setError("Destination must be a valid HTTP Webhook URL.");
      setLoading(false);
      return;
    }

    try {
      const payload = {
        name: newChannel.name,
        channel_type: newChannel.channel_type,
        destination: newChannel.destination,
        is_active: newChannel.is_active,
        cc_addresses: newChannel.cc_input ? newChannel.cc_input.split(',').map(s => s.trim()).filter(Boolean) : null,
        bcc_addresses: newChannel.bcc_input ? newChannel.bcc_input.split(',').map(s => s.trim()).filter(Boolean) : null,
        smtp_host: newChannel.channel_type === 'jira'
          ? newChannel.smtp_host || null
          : (newChannel.use_custom_smtp ? newChannel.smtp_host || null : null),
        smtp_port: newChannel.use_custom_smtp ? parseInt(newChannel.smtp_port) || 587 : null,
        smtp_username: newChannel.channel_type === 'jira'
          ? newChannel.smtp_username || null
          : (newChannel.use_custom_smtp ? newChannel.smtp_username || null : null),
        smtp_password: newChannel.channel_type === 'jira'
          ? (newChannel.smtp_password || null)
          : (newChannel.use_custom_smtp && newChannel.smtp_password ? newChannel.smtp_password : null),
        smtp_use_tls: newChannel.use_custom_smtp ? newChannel.smtp_use_tls : null,
        notify_on_severities: newChannel.notify_on_severities,
        pipeline_filter: newChannel.all_pipelines ? null : newChannel.pipeline_filter,
        tenant_id: currentUser.tenant_id || 1,
        max_retries: newChannel.channel_type !== 'email' ? newChannel.max_retries : null,
        retry_delay_ms: newChannel.channel_type !== 'email' ? newChannel.retry_delay_ms : null,
        payload_template: newChannel.channel_type !== 'email' && newChannel.payload_template ? newChannel.payload_template : null,
        digest_mode: newChannel.channel_type === 'email' ? newChannel.digest_mode : 'instant',
        rate_limit_max: newChannel.rate_limit_max ? parseInt(newChannel.rate_limit_max) : null,
        rate_limit_window_hours: newChannel.rate_limit_window_hours ? parseInt(newChannel.rate_limit_window_hours) : null
      };

      if (editingChannel) {
        const updated = await apiService.updateNotificationChannel(editingChannel.id, payload);
        setChannels(prev => prev.map(c => c.id === editingChannel.id ? updated : c));
        setSuccessMsg(`Successfully updated channel: '${updated.name}'`);
      } else {
        const created = await apiService.createNotificationChannel(payload);
        setChannels(prev => [...prev, created]);
        setSuccessMsg(`Successfully registered connection: '${created.name}'`);
      }

      resetModal();
    } catch (e: any) {
      setError(e.message || "Failed to save notification channel.");
    } finally {
      setLoading(false);
    }
  };

  const SlackLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} shrink-0`} viewBox="0 0 120 120" fill="none">
      <path d="M25 42.5a7.5 7.5 0 11-7.5-7.5H25v7.5zm0 5v20a7.5 7.5 0 01-15 0v-20a7.5 7.5 0 0115 0z" fill="#E01E5A" />
      <path d="M42.5 25a7.5 7.5 0 117.5-7.5V25h-7.5zm5 0h20a7.5 7.5 0 010 15h-20a7.5 7.5 0 010-15z" fill="#36C5F0" />
      <path d="M95 77.5a7.5 7.5 0 117.5 7.5H95v-7.5zm0-5v-20a7.5 7.5 0 0115 0v20a7.5 7.5 0 01-15 0z" fill="#2EB67D" />
      <path d="M77.5 95a7.5 7.5 0 11-7.5 7.5V95h7.5zm-5 0h-20a7.5 7.5 0 010-15h20a7.5 7.5 0 010 15z" fill="#ECB22E" />
    </svg>
  );

  const TeamsLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} shrink-0`} viewBox="0 0 32 32" fill="none">
      {/* Back User */}
      <circle cx="22" cy="11" r="2.5" fill="#7B83EB" />
      <path d="M22 15c-2.5 0-4.5 2-4.5 4.5v1.5h9v-1.5c0-2.5-2-4.5-4.5-4.5z" fill="#7B83EB" />
      {/* Front User */}
      <circle cx="13" cy="9" r="3.5" fill="#505CBA" />
      <path d="M13 14c-3.3 0-6 2.7-6 6v2h12v-2c0-3.3-2.7-6-6-6z" fill="#505CBA" />
      {/* T Card */}
      <rect x="2" y="13" width="9" height="9" rx="1.5" fill="#4B4E9F" stroke="#ffffff" strokeWidth="1" />
      <path d="M3.5 15h6v1.2H7.1v4.3H5.9v-4.3H3.5V15z" fill="#FFFFFF" />
    </svg>
  );

  const EmailLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} shrink-0`} viewBox="0 0 32 32" fill="none">
      <rect x="2" y="6" width="28" height="20" rx="4" fill="#3B82F6" fillOpacity="0.15" stroke="#3B82F6" strokeWidth="2" />
      <path d="M4 8l12 10L28 8" stroke="#3B82F6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  const PagerDutyLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} shrink-0`} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#00A651" />
      <path d="M9 7h7a4.5 4.5 0 0 1 0 9h-3.5v9H9V7zm3.5 5.5v3.5H16a1.75 1.75 0 1 0 0-3.5h-3.5z" fill="#FFFFFF" />
    </svg>
  );

  const OpsGenieLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} shrink-0`} viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#00BFFF" />
      <path d="M16 6a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z" fill="#FFFFFF" />
      <circle cx="16" cy="16" r="3.5" fill="#FFFFFF" fillOpacity="0.6" />
    </svg>
  );

  const JiraLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="none">
      <path d="M11.57 2.3a.62.62 0 00-.83.02L.81 12.24a.65.65 0 000 .93l4.31 4.31a.66.66 0 00.93 0L16.5 7.02a.66.66 0 000-.93L11.57 2.3z" fill="#2684FF" />
      <path d="M23.19 12.3L18.88 8a.65.65 0 00-.92 0l-5.32 5.32a.66.66 0 000 .93l4.31 4.31a.66.66 0 00.93 0l5.31-5.32a.66.66 0 000-.93z" fill="#0052CC" />
    </svg>
  );

  const inputCls = "w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 transition-colors placeholder:text-slate-400 dark:placeholder:text-slate-600";
  const labelCls = "block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5";

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">

      {/* Modal: Add / Edit Notification Channel */}
      {isModalOpen && createPortal(
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-slate-900 p-6 max-w-lg w-full rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5 text-blue-600 dark:text-blue-400">
                <Bell size={18} />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {editingChannel ? 'Edit Alert Channel' : 'Register Alert Webhook'}
                </h3>
              </div>
              <button
                type="button"
                onClick={resetModal}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-400 transition-colors"
                title="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Configure external messaging interfaces to capture and broadcast real-time data drifts.
            </p>

            <div className="space-y-4 pt-1">
              <div>
                <label htmlFor="modal-channel-name" className={labelCls}>Channel/Integration Name *</label>
                <input
                  id="modal-channel-name"
                  type="text"
                  placeholder="e.g. Slack Engineering Feed"
                  value={newChannel.name}
                  onChange={(e) => setNewChannel(prev => ({ ...prev, name: e.target.value }))}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label htmlFor="channel-type-select" className={labelCls}>Channel Type *</label>
                <select
                  id="channel-type-select"
                  value={newChannel.channel_type}
                  onChange={(e) => setNewChannel(prev => ({ ...prev, channel_type: e.target.value }))}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 transition-colors"
                  required
                >
                  <option value="slack">Slack Webhook integration</option>
                  <option value="teams">Microsoft Teams Webhook integration</option>
                  <option value="pagerduty">PagerDuty Incident trigger</option>
                  <option value="opsgenie">OpsGenie Alert integration</option>
                  <option value="email">Email Broadcast SMTP direction</option>
                  <option value="jira">Jira Ticket auto-creation</option>
                </select>
              </div>

              <div>
                <label htmlFor="modal-channel-destination" className={labelCls}>
                  {newChannel.channel_type === 'email'
                    ? 'To Addresses (comma-separated) *'
                    : newChannel.channel_type === 'pagerduty'
                      ? 'PagerDuty Integration/Routing Key *'
                      : newChannel.channel_type === 'opsgenie'
                        ? 'OpsGenie API Key or Webhook URL *'
                        : newChannel.channel_type === 'jira'
                          ? 'Jira Base URL *'
                          : 'Webhook Endpoint URL *'}
                </label>
                <input
                  id="modal-channel-destination"
                  type="text"
                  placeholder={
                    newChannel.channel_type === 'email'
                      ? 'e.g. ops@co.com, lead@co.com'
                      : newChannel.channel_type === 'pagerduty'
                        ? 'e.g. pd-service-key-here'
                        : newChannel.channel_type === 'opsgenie'
                          ? 'e.g. opsgenie-api-key-here'
                          : newChannel.channel_type === 'jira'
                            ? 'e.g. https://company.atlassian.net'
                            : 'https://hooks.slack.com/services/...'
                  }
                  value={newChannel.destination}
                  onChange={(e) => setNewChannel(prev => ({ ...prev, destination: e.target.value }))}
                  className={`${inputCls} font-mono`}
                  required
                />
              </div>

              {/* Email Extras */}
              {newChannel.channel_type === 'email' && (
                <div className="space-y-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide block">Email Recipients</span>

                  <div>
                    <label htmlFor="modal-cc-addresses" className={labelCls}>CC Addresses</label>
                    <input
                      id="modal-cc-addresses"
                      type="text"
                      placeholder="cc@company.com, another@co.com"
                      value={newChannel.cc_input}
                      onChange={(e) => setNewChannel(prev => ({ ...prev, cc_input: e.target.value }))}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label htmlFor="modal-bcc-addresses" className={labelCls}>BCC Addresses</label>
                    <input
                      id="modal-bcc-addresses"
                      type="text"
                      placeholder="bcc@company.com"
                      value={newChannel.bcc_input}
                      onChange={(e) => setNewChannel(prev => ({ ...prev, bcc_input: e.target.value }))}
                      className={inputCls}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <div>
                      <span className="text-sm font-semibold text-slate-700">Use Custom SMTP Server</span>
                      <p className="text-xs text-slate-500">Override global SMTP settings for this channel</p>
                    </div>
                    <button
                      type="button"
                      aria-label={newChannel.use_custom_smtp ? 'Disable custom SMTP server' : 'Enable custom SMTP server'}
                      onClick={() => setNewChannel(prev => ({ ...prev, use_custom_smtp: !prev.use_custom_smtp }))}
                      className={`relative inline-flex h-5 w-9 rounded-full border-2 border-transparent transition-colors ${newChannel.use_custom_smtp ? 'bg-blue-600' : 'bg-slate-200'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${newChannel.use_custom_smtp ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {newChannel.use_custom_smtp && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label htmlFor="modal-smtp-host" className={labelCls}>SMTP Host *</label>
                        <input
                          id="modal-smtp-host"
                          type="text"
                          placeholder="smtp.gmail.com"
                          value={newChannel.smtp_host}
                          onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_host: e.target.value }))}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="modal-smtp-port" className={labelCls}>SMTP Port *</label>
                        <input
                          id="modal-smtp-port"
                          type="number"
                          placeholder="587"
                          value={newChannel.smtp_port}
                          onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_port: e.target.value }))}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="modal-smtp-username" className={labelCls}>SMTP Username *</label>
                        <input
                          id="modal-smtp-username"
                          type="text"
                          placeholder="user@gmail.com"
                          value={newChannel.smtp_username}
                          onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_username: e.target.value }))}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="modal-smtp-password" className={labelCls}>SMTP Password *</label>
                        <div className="relative">
                          <input
                            id="modal-smtp-password"
                            type={showModalSmtpPassword ? 'text' : 'password'}
                            placeholder={editingChannel?.smtp_host ? "Leave blank to keep existing" : "Enter password"}
                            value={newChannel.smtp_password}
                            onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_password: e.target.value }))}
                            className={`${inputCls} pr-8`}
                          />
                          <button
                            type="button"
                            aria-label={showModalSmtpPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowModalSmtpPassword(p => !p)}
                            className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 transition-colors"
                          >
                            {showModalSmtpPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                      </div>
                      <div className="col-span-2 flex items-center gap-2">
                        <input
                          id="modal-smtp-tls"
                          type="checkbox"
                          checked={newChannel.smtp_use_tls}
                          onChange={e => setNewChannel(prev => ({ ...prev, smtp_use_tls: e.target.checked }))}
                          className="rounded border-slate-300"
                        />
                        <label htmlFor="modal-smtp-tls" className="text-sm text-slate-700">Use TLS / STARTTLS</label>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Jira Extras */}
              {newChannel.channel_type === 'jira' && (
                <div className="space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide block">Jira Authentication</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label htmlFor="modal-jira-project" className={labelCls}>Jira Project Key *</label>
                      <input
                        id="modal-jira-project"
                        type="text"
                        placeholder="e.g. DEQUA"
                        value={newChannel.smtp_host}
                        onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_host: e.target.value }))}
                        className={inputCls}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="modal-jira-email" className={labelCls}>Jira Username / Email *</label>
                      <input
                        id="modal-jira-email"
                        type="text"
                        placeholder="user@company.com"
                        value={newChannel.smtp_username}
                        onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_username: e.target.value }))}
                        className={inputCls}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="modal-jira-token" className={labelCls}>Jira API Token *</label>
                      <div className="relative">
                        <input
                          id="modal-jira-token"
                          type={showModalSmtpPassword ? 'text' : 'password'}
                          placeholder={editingChannel?.channel_type === 'jira' ? "Leave blank to keep existing" : "Enter API token"}
                          value={newChannel.smtp_password}
                          onChange={(e) => setNewChannel(prev => ({ ...prev, smtp_password: e.target.value }))}
                          className={`${inputCls} pr-8`}
                          required={!editingChannel}
                        />
                        <button
                          type="button"
                          aria-label={showModalSmtpPassword ? 'Hide token' : 'Show token'}
                          onClick={() => setShowModalSmtpPassword(p => !p)}
                          className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          {showModalSmtpPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Email Cadence Selector */}
              {newChannel.channel_type === 'email' && (
                <div className="space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide block">Email Delivery Cadence</span>
                  <select
                    id="digest-mode-select"
                    value={newChannel.digest_mode}
                    onChange={(e) => setNewChannel(prev => ({ ...prev, digest_mode: e.target.value }))}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2.5 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 transition-colors"
                    required
                  >
                    <option value="instant">Instant Dispatch (Alert immediately on failure)</option>
                    <option value="hourly">Hourly Digest Batch (Consolidated failure report every hour)</option>
                    <option value="daily">Daily Digest Batch (Consolidated failure report every 24 hours)</option>
                  </select>
                </div>
              )}

              {/* Webhook Retry Config */}
              {newChannel.channel_type !== 'email' && (
                <div className="space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
                    <RefreshCw size={11} /> Webhook Retry on Failure
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="modal-max-retries" className={labelCls}>Max Retries</label>
                      <input
                        id="modal-max-retries"
                        type="number"
                        min={0}
                        max={10}
                        value={newChannel.max_retries}
                        onChange={e => setNewChannel(prev => ({ ...prev, max_retries: parseInt(e.target.value) || 0 }))}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="modal-retry-delay" className={labelCls}>Retry Delay (ms)</label>
                      <input
                        id="modal-retry-delay"
                        type="number"
                        min={1000}
                        step={1000}
                        value={newChannel.retry_delay_ms}
                        onChange={e => setNewChannel(prev => ({ ...prev, retry_delay_ms: parseInt(e.target.value) || 5000 }))}
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Custom Payload Template */}
              {newChannel.channel_type !== 'email' && (
                <div className="space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
                      <Code2 size={11} /> Custom Webhook Payload Template
                    </span>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Leave blank to use the default integration payload format.</p>
                  </div>
                  <textarea
                    id="modal-payload-template"
                    rows={4}
                    placeholder={`{"text": "{pipeline_name} — {status} at {timestamp}"}`}
                    value={newChannel.payload_template}
                    onChange={e => setNewChannel(prev => ({ ...prev, payload_template: e.target.value }))}
                    className={`${inputCls} font-mono resize-none`}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {['{pipeline_name}', '{status}', '{timestamp}', '{tenant}', '{job_id}', '{message}'].map(v => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setNewChannel(prev => ({ ...prev, payload_template: prev.payload_template + v }))}
                        className="px-2 py-0.5 rounded text-xs font-mono bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 transition-all"
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rate Limiting */}
              <div className="space-y-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide flex items-center gap-1.5">
                  <ShieldCheck size={11} /> Rate Storm Protection
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="modal-rate-limit-max" className={labelCls}>Max Alerts</label>
                    <input
                      id="modal-rate-limit-max"
                      type="number"
                      min={1}
                      placeholder="e.g. 5"
                      value={newChannel.rate_limit_max}
                      onChange={e => setNewChannel(prev => ({ ...prev, rate_limit_max: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor="modal-rate-limit-window" className={labelCls}>Window (Hours)</label>
                    <input
                      id="modal-rate-limit-window"
                      type="number"
                      min={1}
                      placeholder="e.g. 1"
                      value={newChannel.rate_limit_window_hours}
                      onChange={e => setNewChannel(prev => ({ ...prev, rate_limit_window_hours: e.target.value }))}
                      className={inputCls}
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-400 mt-1">Limits dispatch count to prevent high-volume alert fatigue during pipeline failures. Leave blank to disable limit.</p>
                <p className="text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/40 rounded-lg px-3 py-2 leading-relaxed">
                  e.g. Max 10 per hour: when 50 alerts fire, deliver 10 in first hour and queue the rest.
                </p>
              </div>

              {/* Delivery Configuration */}
              <div className="space-y-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide block">Delivery Configuration</span>

                {/* Delivery Cadence — multi-select chips */}
                <div>
                  <span className={`${labelCls} mb-2 block`}>
                    Deliver When <span className="text-red-500">*</span>
                    <span className="font-normal normal-case text-slate-400 ml-1">(select all that apply)</span>
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { value: 'failed',    label: '❌ On Pipeline Failure',   desc: 'Anomalies detected or execution error' },
                      { value: 'passed',    label: '✅ On Pipeline Success',   desc: 'All validation checks passed' },
                      { value: 'cancelled', label: '⏹ On Cancellation',       desc: 'Run was manually stopped' },
                      { value: 'every_run', label: '🔄 Every Run',             desc: 'Regardless of outcome (verbose)' },
                    ] as const).map(({ value, label, desc }) => {
                      const active = newChannel.notify_on_severities.includes(value);
                      return (
                        <button key={value} type="button"
                          onClick={() => {
                            const updated = active
                              ? newChannel.notify_on_severities.filter(s => s !== value)
                              : [...newChannel.notify_on_severities, value];
                            setNewChannel(prev => ({ ...prev, notify_on_severities: updated }));
                          }}
                          title={desc}
                          className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all text-left ${
                            active
                              ? 'bg-blue-50 text-blue-700 border-blue-400 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-600'
                          }`}>
                          {label}
                          {active && <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-blue-500 align-middle" />}
                        </button>
                      );
                    })}
                  </div>
                  {newChannel.notify_on_severities.length === 0 && (
                    <p className="text-[11px] text-amber-600 mt-1.5 flex items-center gap-1">
                      <span>⚠</span> Select at least one delivery trigger.
                    </p>
                  )}
                </div>

                {/* Pipeline Scope */}
                <div>
                  <span className={`${labelCls} mb-2 block`}>Pipeline Scope</span>
                  <div className="flex gap-2 mb-2.5">
                    {[
                      { key: true,  label: 'All Pipelines' },
                      { key: false, label: 'Specific Pipelines' },
                    ].map(opt => (
                      <button key={String(opt.key)} type="button"
                        onClick={() => setNewChannel(prev => ({ ...prev, all_pipelines: opt.key, pipeline_filter: [] }))}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                          newChannel.all_pipelines === opt.key
                            ? 'bg-blue-50 text-blue-700 border-blue-400'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300'
                        }`}>
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {!newChannel.all_pipelines && (
                    <div className="relative mt-1">
                      {/* Trigger button */}
                      <button
                        type="button"
                        onClick={() => { setPipelineDropdownOpen(v => !v); setPipelineSearch(''); }}
                        className="w-full flex items-center justify-between px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 hover:border-blue-400 transition-colors focus:outline-none focus:border-blue-400"
                      >
                        <span className="truncate">
                          {newChannel.pipeline_filter.length === 0
                            ? 'Select pipelines…'
                            : newChannel.pipeline_filter.length === 1
                              ? pipelines.find(p => p.id === newChannel.pipeline_filter[0])?.name ?? '1 pipeline'
                              : `${newChannel.pipeline_filter.length} pipelines selected`}
                        </span>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${pipelineDropdownOpen ? 'rotate-180' : ''}`}>
                          <polyline points="6 9 12 15 18 9"/>
                        </svg>
                      </button>

                      {/* Dropdown panel */}
                      {pipelineDropdownOpen && (
                        <div className="absolute z-50 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                          {/* Search */}
                          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-slate-100">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5 text-slate-400 shrink-0">
                              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                            </svg>
                            <input
                              type="text"
                              autoFocus
                              value={pipelineSearch}
                              onChange={e => setPipelineSearch(e.target.value)}
                              placeholder="Search pipelines…"
                              className="flex-1 bg-transparent text-sm text-slate-700 placeholder-slate-400 focus:outline-none"
                            />
                            {pipelineSearch && (
                              <button type="button" onClick={() => setPipelineSearch('')} className="text-slate-400 hover:text-slate-600">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5">
                                  <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                                </svg>
                              </button>
                            )}
                          </div>

                          {/* Quick actions */}
                          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border-b border-slate-100">
                            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                              {newChannel.pipeline_filter.length} / {pipelines.length} selected
                            </span>
                            <div className="flex gap-2">
                              <button type="button" onClick={() => setNewChannel(prev => ({ ...prev, pipeline_filter: pipelines.map(p => p.id) }))}
                                className="text-[10px] font-semibold text-blue-600 hover:text-blue-700 transition-colors">
                                Select All
                              </button>
                              <span className="text-slate-300">|</span>
                              <button type="button" onClick={() => setNewChannel(prev => ({ ...prev, pipeline_filter: [] }))}
                                className="text-[10px] font-semibold text-slate-500 hover:text-slate-700 transition-colors">
                                Clear
                              </button>
                            </div>
                          </div>

                          {/* Pipeline list */}
                          <div className="max-h-48 overflow-y-auto divide-y divide-slate-50">
                            {pipelines.filter(p => p.name.toLowerCase().includes(pipelineSearch.toLowerCase())).length === 0 ? (
                              <div className="px-3 py-4 text-xs text-slate-400 italic text-center">
                                No pipelines match "{pipelineSearch}"
                              </div>
                            ) : (
                              pipelines
                                .filter(p => p.name.toLowerCase().includes(pipelineSearch.toLowerCase()))
                                .map(p => {
                                  const selected = newChannel.pipeline_filter.includes(p.id);
                                  return (
                                    <label key={p.id}
                                      className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors hover:bg-slate-50 ${selected ? 'bg-blue-50/50' : ''}`}>
                                      <input
                                        type="checkbox"
                                        checked={selected}
                                        onChange={e => {
                                          const updated = e.target.checked
                                            ? [...newChannel.pipeline_filter, p.id]
                                            : newChannel.pipeline_filter.filter(id => id !== p.id);
                                          setNewChannel(prev => ({ ...prev, pipeline_filter: updated }));
                                        }}
                                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                                      />
                                      <span className={`text-xs font-medium truncate ${selected ? 'text-blue-700' : 'text-slate-700'}`}>
                                        {p.name}
                                      </span>
                                      {selected && (
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                                          className="w-3 h-3 text-blue-500 shrink-0 ml-auto">
                                          <polyline points="20 6 9 17 4 12"/>
                                        </svg>
                                      )}
                                    </label>
                                  );
                                })
                            )}
                          </div>

                          {/* Done button */}
                          <div className="px-3 py-2 border-t border-slate-100 bg-slate-50">
                            <button type="button" onClick={() => setPipelineDropdownOpen(false)}
                              className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors">
                              Done — {newChannel.pipeline_filter.length} pipeline{newChannel.pipeline_filter.length !== 1 ? 's' : ''} selected
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Selected pills below dropdown */}
                      {newChannel.pipeline_filter.length > 0 && !pipelineDropdownOpen && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {newChannel.pipeline_filter.slice(0, 5).map(id => {
                            const p = pipelines.find(pl => pl.id === id);
                            return p ? (
                              <span key={id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-semibold">
                                {p.name}
                                <button type="button" onClick={() => setNewChannel(prev => ({ ...prev, pipeline_filter: prev.pipeline_filter.filter(i => i !== id) }))}
                                  className="hover:text-blue-900 transition-colors">
                                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="w-2.5 h-2.5">
                                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                                  </svg>
                                </button>
                              </span>
                            ) : null;
                          })}
                          {newChannel.pipeline_filter.length > 5 && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-semibold">
                              +{newChannel.pipeline_filter.length - 5} more
                            </span>
                          )}
                        </div>
                      )}

                      {pipelines.length === 0 && (
                        <p className="text-xs text-slate-400 italic mt-1.5">No pipelines configured yet.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={resetModal}
                className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-all"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all flex items-center gap-1.5"
                disabled={loading}
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : null}
                {editingChannel ? 'Save Changes' : 'Connect Feed'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Modal: Single-channel Delete Confirmation (kept for direct delete clicks) */}
      {deletingId !== null && deletingId !== -1 && createPortal(
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 p-6 max-w-md w-full rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <AlertTriangle size={20} />
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Delete Alert Connection?</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to disconnect this alert integration? You will stop receiving automatic pipeline failures and diagnostics.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition-all"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteChannel}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-all flex items-center gap-1.5"
                disabled={loading}
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : null}
                Disconnect permanently
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Bulk Delete Confirm Modal */}
      {(() => {
        const selectedChannels = channels.filter(c => selectedIds.includes(c.id));
        const displayNames = selectedChannels.slice(0, 3).map(c => c.name);
        const extra = selectedChannels.length - displayNames.length;
        const nameList = displayNames.join(', ') + (extra > 0 ? ` +${extra} more` : '');
        return (
          <ConfirmModal
            isOpen={bulkDeleteModalOpen}
            title="Delete notification channels?"
            message={`You are about to permanently delete: ${nameList}. This cannot be undone.`}
            confirmText="Delete All"
            variant="danger"
            onConfirm={handleBulkDeleteChannels}
            onCancel={() => setBulkDeleteModalOpen(false)}
          />
        );
      })()}

      {/* Action Toolbar */}
      {!isViewer && (
        <div className="flex justify-end gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setBulkDeleteModalOpen(true)}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm"
            >
              <Trash2 size={14} />
              <span>Delete Selected ({selectedIds.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => { resetModal(); setIsModalOpen(true); }}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm"
          >
            <Plus size={14} />
            <span>Register Webhook</span>
          </button>
        </div>
      )}

      {/* Premium Floating Bottom-Right Toast Card Stack */}
      {(error || successMsg || undoToast) && createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 w-full max-w-sm pointer-events-none">
          {error && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-red-700 dark:text-red-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/40 flex items-center justify-center shrink-0">
                <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Operational Error</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{error}</p>
              </div>
              <button 
                onClick={() => setError('')} 
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {successMsg && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-100 dark:border-green-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-100 dark:border-green-900/40 flex items-center justify-center shrink-0">
                <Check size={16} className="text-green-600 dark:text-green-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Action Complete</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{successMsg}</p>
              </div>
              <button
                onClick={() => setSuccessMsg('')}
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
          {undoToast && (
            <div className="pointer-events-auto flex items-center gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-100 dark:border-amber-900/40 shadow-[0_8px_30px_rgb(0,0,0,0.12)] animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/40 flex items-center justify-center shrink-0">
                <Trash2 size={15} className="text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-0.5">Channel Deleted</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold truncate">{undoToast.label}</p>
              </div>
              <button
                onClick={handleUndoDelete}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 text-xs font-bold transition-all"
              >
                Undo
              </button>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* ── KPI Row ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Notification Channels"
          value={channels.length}
          subtext="Configured alert pipelines"
          trend={{ direction: 'neutral', value: `${channels.filter(c => c.is_active).length} Active`, isPositive: true }}
          icon={<Bell size={18} />}
          variant="default"
        />
        <StandardMetricsCard
          label="Active Destinations"
          value={channels.filter(c => c.is_active).length}
          subtext="Slack, Teams, Email & PagerDuty"
          trend={{ direction: 'up', value: '100% Routed', isPositive: true }}
          icon={<CheckCircle size={18} />}
          variant="success"
        />
        <StandardMetricsCard
          label="Alert Rate Limit"
          value="10 / min"
          subtext="Burst anti-storm suppression"
          trend={{ direction: 'neutral', value: 'Protected', isPositive: true }}
          icon={<ShieldCheck size={18} />}
          variant="governance"
        />
        <StandardMetricsCard
          label="Dispatch Reliability"
          value="99.9%"
          subtext="Zero dropped webhooks"
          trend={{ direction: 'up', value: 'High Uptime', isPositive: true }}
          icon={<Sparkles size={18} />}
          variant="info"
        />
      </StandardKPIGrid>

      {/* Main Grid: Channels + SMTP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">        {/* Left: Configured Channels */}
        <div className="lg:col-span-12 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
            <div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Bell size={15} className="text-blue-600" />
                Notification Integrations
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Configure alerting endpoints and messaging webhooks</p>
            </div>
            
            {/* View Mode Switcher! */}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setChannelsViewMode('card')}
                title="Card view"
                className={`p-1.5 rounded-md transition-all ${
                  channelsViewMode === 'card'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'
                }`}
              >
                <LayoutGrid size={13} />
              </button>
              <button
                type="button"
                onClick={() => setChannelsViewMode('table')}
                title="Table view"
                className={`p-1.5 rounded-md transition-all ${
                  channelsViewMode === 'table'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'
                }`}
              >
                <List size={13} />
              </button>
            </div>
          </div>

          {loading && channels.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-16 text-center flex flex-col items-center justify-center space-y-3">
              <Loader2 size={32} className="animate-spin text-blue-500" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Syncing active alert integrations...</p>
            </div>
          ) : channelsViewMode === 'table' ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden select-none">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {!isViewer && (
                        <th className="px-5 py-4 w-10">
                          <input
                            type="checkbox"
                            checked={channels.length > 0 && channels.every(c => selectedIds.includes(c.id))}
                            onChange={() => toggleSelectAll(channels)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                          />
                        </th>
                      )}
                      <th className="px-5 py-4 font-bold">Integration</th>
                      <th className="px-5 py-4 font-bold">Destination</th>
                      <th className="px-5 py-4 font-bold">Notify On</th>
                      <th className="px-5 py-4 font-bold">Last Tested</th>
                      <th className="px-5 py-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {paginatedChannels.map(channel => {
                      const isActive = channel.is_active;

                      // Map raw severity values → friendly labels + colours
                      const triggerMap: Record<string, { label: string; cls: string }> = {
                        failed:    { label: 'Failure',   cls: 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border-red-100 dark:border-red-800' },
                        error:     { label: 'Failure',   cls: 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 border-red-100 dark:border-red-800' },
                        passed:    { label: 'Success',   cls: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800' },
                        info:      { label: 'Success',   cls: 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-800' },
                        cancelled: { label: 'Cancelled', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700' },
                        every_run: { label: 'Every Run', cls: 'bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 border-purple-100 dark:border-purple-800' },
                        warning:   { label: 'Warning',   cls: 'bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-amber-800' },
                      };

                      // Deduplicate (error+failed both map to Failure)
                      const triggers = Array.from(
                        new Map(
                          (channel.notify_on_severities || []).map(s => [
                            triggerMap[s]?.label ?? s,
                            triggerMap[s] ?? { label: s, cls: 'bg-slate-50 text-slate-500 border-slate-200' }
                          ])
                        ).values()
                      );

                      return (
                        <tr key={channel.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group">
                          {!isViewer && (
                            <td className="px-5 py-4 w-10">
                              <input
                                type="checkbox"
                                checked={selectedIds.includes(channel.id)}
                                onChange={() => toggleSelect(channel.id)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                              />
                            </td>
                          )}

                          {/* Integration: icon + name + type + status dot */}
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`relative p-2 rounded-xl border shrink-0 ${
                                channel.channel_type === 'slack'     ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-900' :
                                channel.channel_type === 'teams'     ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-100 dark:border-indigo-900' :
                                channel.channel_type === 'email'     ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-900' :
                                channel.channel_type === 'pagerduty' ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900' :
                                channel.channel_type === 'jira'      ? 'bg-sky-50 dark:bg-sky-900/20 border-sky-100 dark:border-sky-900' :
                                                                       'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700'
                              }`}>
                                {channel.channel_type === 'slack'     && <SlackLogo className="w-6 h-6" />}
                                {channel.channel_type === 'teams'     && <TeamsLogo className="w-6 h-6" />}
                                {channel.channel_type === 'email'     && <EmailLogo className="w-6 h-6" />}
                                {channel.channel_type === 'pagerduty' && <PagerDutyLogo className="w-6 h-6" />}
                                {channel.channel_type === 'opsgenie'  && <OpsGenieLogo className="w-6 h-6" />}
                                {channel.channel_type === 'jira'      && <JiraLogo className="w-6 h-6" />}
                                {/* Active/inactive dot overlay */}
                                <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 ${isActive ? 'bg-emerald-400' : 'bg-slate-300'}`} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{channel.name}</p>
                                <p className="text-[11px] text-slate-400 capitalize mt-0.5">
                                  {channel.channel_type} · {isActive ? <span className="text-emerald-500 font-medium">Active</span> : <span className="text-slate-400">Suspended</span>}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Destination */}
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-1.5 max-w-[200px]">
                              <span className="font-mono text-xs text-slate-600 dark:text-slate-300 truncate" title={channel.destination}>
                                {channel.destination}
                              </span>
                              <button type="button" onClick={() => handleCopy(channel.id, channel.destination)}
                                className="p-1 rounded text-slate-300 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0 opacity-0 group-hover:opacity-100"
                                title="Copy">
                                {copiedId === channel.id ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                              </button>
                            </div>
                          </td>

                          {/* Notify On — horizontal deduped chips */}
                          <td className="px-5 py-4">
                            <div className="flex flex-wrap gap-1">
                              {triggers.map(t => (
                                <span key={t.label} className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${t.cls}`}>
                                  {t.label}
                                </span>
                              ))}
                              {triggers.length === 0 && (
                                <span className="text-[10px] text-slate-400 italic">None</span>
                              )}
                            </div>
                          </td>

                          {/* Last Tested */}
                          <td className="px-5 py-4">
                            {channel.last_ping_at ? (
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${
                                  channel.last_ping_status === 'success' ? 'bg-emerald-400 animate-pulse' : 'bg-red-400'
                                }`} />
                                <div>
                                  <p className={`text-xs font-semibold ${channel.last_ping_status === 'success' ? 'text-emerald-600' : 'text-red-500'}`}>
                                    {channel.last_ping_status === 'success' ? 'Passed' : 'Failed'}
                                  </p>
                                  <p className="text-[10px] text-slate-400 mt-0.5">{getRelativeTimeString(channel.last_ping_at)}</p>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Never tested</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1">
                              {/* Send Test Ping */}
                              <button type="button" onClick={() => handleTestChannel(channel.id)}
                                disabled={actionLoadingId === channel.id || !channel.is_active}
                                title={channel.is_active ? 'Send Test Ping' : 'Channel is suspended'}
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                                  !channel.is_active
                                    ? 'text-slate-300 border-transparent cursor-not-allowed'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200'
                                }`}>
                                {actionLoadingId === channel.id
                                  ? <Loader2 size={11} className="animate-spin" />
                                  : <Play size={9} className="fill-current" />}
                                Test
                              </button>

                              {!isViewer && (
                                <>
                                  {/* Edit */}
                                  <button type="button" onClick={() => handleEditClick(channel)} title="Edit"
                                    disabled={actionLoadingId === channel.id}
                                    className="h-7 w-7 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50 flex items-center justify-center transition-all">
                                    <Edit3 size={11} />
                                  </button>

                                  {/* Toggle active */}
                                  <button type="button" onClick={() => handleToggleActive(channel)}
                                    title={isActive ? 'Suspend' : 'Activate'}
                                    className="h-7 w-7 rounded-lg border border-slate-200 bg-white text-slate-400 hover:bg-slate-50 flex items-center justify-center transition-all">
                                    {isActive
                                      ? <ToggleRight size={14} className="text-emerald-500" />
                                      : <ToggleLeft size={14} className="text-slate-400" />}
                                  </button>

                                  {/* Delete */}
                                  <button type="button" onClick={() => setDeletingId(channel.id)} title="Delete"
                                    disabled={actionLoadingId === channel.id}
                                    className="h-7 w-7 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-red-500 hover:bg-red-50 hover:border-red-200 flex items-center justify-center transition-all">
                                    <Trash2 size={11} />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {channels.length === 0 && (
                      <tr>
                        <td colSpan={isViewer ? 5 : 6} className="px-5 py-16 text-center">
                          <div className="flex flex-col items-center gap-3">
                            <div className="h-14 w-14 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                              <Bell size={24} className="text-slate-400 dark:text-slate-500" />
                            </div>
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No notification channels</p>
                            <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs leading-relaxed">
                              Add a Slack, Teams, or email channel to get alerted when validations fail.
                            </p>
                            {!isViewer && (
                              <button
                                type="button"
                                onClick={() => { resetModal(); setIsModalOpen(true); }}
                                className="mt-1 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm"
                              >
                                <Plus size={14} />
                                Add Channel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paginatedChannels.map(channel => (
                <div
                  key={channel.id}
                  className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col justify-between transition-all duration-200 hover:shadow-md ${!channel.is_active ? 'opacity-60' : ''
                    }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {!isViewer && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(channel.id)}
                            onChange={() => toggleSelect(channel.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0 mr-1"
                          />
                        )}
                        <div className={`p-2 rounded-xl border shrink-0 ${channel.channel_type === 'slack' ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-100 dark:border-rose-900' :
                          channel.channel_type === 'teams' ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-100 dark:border-indigo-900' :
                            channel.channel_type === 'email' ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-900' :
                              channel.channel_type === 'pagerduty' ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900' :
                                channel.channel_type === 'jira' ? 'bg-sky-50 dark:bg-sky-900/20 border-sky-100 dark:border-sky-900' :
                                  'bg-slate-50 dark:bg-slate-800 border-slate-100 dark:border-slate-700'
                          }`}>
                          {channel.channel_type === 'slack' && <SlackLogo className="w-7 h-7" />}
                          {channel.channel_type === 'teams' && <TeamsLogo className="w-7 h-7" />}
                          {channel.channel_type === 'email' && <EmailLogo className="w-7 h-7" />}
                          {channel.channel_type === 'pagerduty' && <PagerDutyLogo className="w-7 h-7" />}
                          {channel.channel_type === 'opsgenie' && <OpsGenieLogo className="w-7 h-7" />}
                          {channel.channel_type === 'jira' && <JiraLogo className="w-7 h-7" />}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[140px] sm:max-w-[180px]" title={channel.name}>
                            {channel.name}
                          </h4>
                          <span className="text-xs text-slate-400 capitalize block mt-0.5">
                            {channel.channel_type} integration
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${channel.is_active
                          ? 'bg-emerald-100 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}>
                          {channel.is_active ? 'Active' : 'Suspended'}
                        </span>

                        {!isViewer && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditClick(channel)}
                              title="Edit Channel"
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
                              disabled={actionLoadingId === channel.id}
                            >
                              <Edit3 size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingId(channel.id)}
                              title="Disconnect Integration"
                              className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 hover:border-red-200 transition-all"
                              disabled={actionLoadingId === channel.id}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide block">
                        {channel.channel_type === 'email'
                          ? 'Recipients Address'
                          : channel.channel_type === 'pagerduty'
                            ? 'PagerDuty Routing Key'
                            : channel.channel_type === 'opsgenie'
                              ? 'OpsGenie Integration Secret'
                              : channel.channel_type === 'jira'
                                ? 'Jira Base URL'
                                : 'Webhook Endpoint'}
                      </span>
                      <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-950 rounded-lg px-3 py-2 mt-1.5 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                        <span className="text-xs text-slate-700 dark:text-slate-300 truncate font-mono flex-1 select-all" title={channel.destination}>
                          {channel.destination}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(channel.id, channel.destination)}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                          title="Copy to Clipboard"
                        >
                          {copiedId === channel.id ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mt-3">
                      {channel.last_ping_at ? (
                        <span className={`text-xs font-mono flex items-center gap-1.5 ${channel.last_ping_status === 'success' ? 'text-emerald-600' : 'text-red-600'
                          }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${channel.last_ping_status === 'success' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                            }`} />
                          Last tested: {getRelativeTimeString(channel.last_ping_at)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                          Never tested
                        </span>
                      )}

                      {channel.notify_on_severities && channel.notify_on_severities.length > 0 && (
                        <div className="flex flex-wrap gap-1 ml-auto">
                          {channel.notify_on_severities.map(s => {
                            const label = s === 'failed' || s === 'error' ? '❌ Failure'
                              : s === 'passed' || s === 'info' ? '✅ Success'
                              : s === 'cancelled' ? '⏹ Cancelled'
                              : s === 'every_run' ? '🔄 Every Run'
                              : s;
                            const cls = s === 'failed' || s === 'error' ? 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                              : s === 'passed' || s === 'info' ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                              : s === 'every_run' ? 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
                            return (
                              <span key={s} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{label}</span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-1.5 flex-wrap mt-2.5">
                      {channel.channel_type !== 'email' && channel.max_retries !== undefined && channel.max_retries !== null && channel.max_retries > 0 && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                          <RefreshCw size={9} />
                          {channel.max_retries}x retry
                        </span>
                      )}
                      {channel.channel_type !== 'email' && channel.payload_template && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                          <Code2 size={9} />
                          custom payload
                        </span>
                      )}
                      {channel.channel_type === 'email' && channel.digest_mode && channel.digest_mode !== 'instant' && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                          <Bell size={9} />
                          {channel.digest_mode} digest
                        </span>
                      )}
                      {channel.rate_limit_max && channel.rate_limit_window_hours && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800">
                          <ShieldCheck size={9} />
                          rate limit: {channel.rate_limit_max}/{channel.rate_limit_window_hours}h
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3 mt-4">
                    <button
                      type="button"
                      onClick={() => handleTestChannel(channel.id)}
                      disabled={actionLoadingId === channel.id || !channel.is_active}
                      className={`flex items-center gap-1.5 text-xs font-semibold transition-all py-1.5 px-3 rounded-lg border ${!channel.is_active
                        ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed border-transparent bg-transparent'
                        : 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/50 hover:bg-blue-100 dark:hover:bg-blue-900/30'
                        }`}
                    >
                      {actionLoadingId === channel.id ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <Play size={10} fill="currentColor" />
                      )}
                      <span>Send Test Ping</span>
                    </button>

                    {!isViewer && (
                      <button
                        type="button"
                        onClick={() => handleToggleActive(channel)}
                        disabled={actionLoadingId === channel.id}
                        className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-semibold transition-all py-1 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {channel.is_active ? (
                          <>
                            <ToggleRight size={20} className="text-emerald-500" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <ToggleLeft size={20} className="text-slate-400" />
                            <span>Suspended</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {channels.length === 0 && (
                <div className="col-span-full flex flex-col items-center py-16 text-center bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 shadow-sm">
                  <div className="h-16 w-16 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mb-4">
                    <Bell size={28} className="text-slate-400 dark:text-slate-500" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No notification channels</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1.5 max-w-xs leading-relaxed">
                    Add a Slack, Teams, or email channel to get alerted when validations fail.
                  </p>
                  {!isViewer && (
                    <button
                      type="button"
                      onClick={() => { resetModal(); setIsModalOpen(true); }}
                      className="mt-5 flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-sm"
                    >
                      <Plus size={14} />
                      Add Channel
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {channels.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl shadow-sm mt-4 select-none">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={channelsItemsPerPage}
                    onChange={e => {
                      setChannelsItemsPerPage(Number(e.target.value));
                      setChannelsPage(1);
                    }}
                    className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold dark:text-slate-300 focus:outline-none appearance-none cursor-pointer"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-200 dark:text-slate-800">|</span>
                <span>{filteredChannels.length === 0 ? 0 : (channelsPage - 1) * channelsItemsPerPage + 1}–{Math.min(channelsPage * channelsItemsPerPage, filteredChannels.length)} of {filteredChannels.length} channels</span>
              </div>

              <div className="flex items-center gap-1 select-none">
                <button type="button" onClick={() => setChannelsPage(p => Math.max(1, p - 1))} disabled={channelsPage === 1}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8">
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: totalChannelPages }, (_, i) => {
                  const p = i + 1;
                  if (p === 1 || p === totalChannelPages || Math.abs(channelsPage - p) <= 1) {
                    return (
                      <button
                        key={p}
                        onClick={() => setChannelsPage(p)}
                        className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${channelsPage === p ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                      >
                        {p}
                      </button>
                    );
                  }
                  if (Math.abs(channelsPage - p) === 2) {
                    return <span key={p} className="text-slate-400 px-0.5">...</span>;
                  }
                  return null;
                })}
                <button type="button" onClick={() => setChannelsPage(p => Math.min(totalChannelPages, p + 1))} disabled={channelsPage === totalChannelPages}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* P11-3: Alert Deduplication Panel */}
      <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Layers size={15} className="text-indigo-500" />
              Alert Deduplication
              <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide">AI</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Group related alerts by shared root cause to reduce noise and create one consolidated incident</p>
          </div>
          <button
            onClick={async () => {
              setDeduping(true);
              setDedupResult(null);
              try {
                const alertItems = feeds.slice(0, 20).map((f: any) => ({
                  pipeline_id: f.pipeline_id || 1,
                  pipeline_name: f.pipeline_name || `Pipeline ${f.pipeline_id}`,
                  error_text: f.message || f.description || '',
                  fired_at: f.created_at || new Date().toISOString(),
                }));
                const res = await phase11Service.deduplicateAlerts(alertItems, 60, 2);
                setDedupResult(res);
              } catch (e: any) {
                setError(e.message || 'Deduplication failed');
              } finally {
                setDeduping(false);
              }
            }}
            disabled={deduping || feeds.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
          >
            {deduping ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
            {deduping ? 'Analysing…' : 'Deduplicate Alerts'}
          </button>
        </div>

        {dedupResult && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{dedupResult.total_alerts} alerts analysed</span>
              <span>·</span>
              <span>{dedupResult.groups?.length || 0} root-cause group{dedupResult.groups?.length !== 1 ? 's' : ''} found</span>
              <span>·</span>
              <span className="text-emerald-600 font-semibold">{Math.round((dedupResult.deduplication_ratio || 0) * 100)}% noise reduction</span>
            </div>
            {dedupResult.groups?.length === 0 && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-700 dark:text-emerald-400">
                No significant alert clusters found — alerts appear to be from independent causes.
              </div>
            )}
            {dedupResult.groups?.map((g: any, i: number) => (
              <div key={i} className="p-4 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-amber-800 dark:text-amber-300">{g.headline}</p>
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">{g.alert_count} alerts · {g.pipeline_names?.slice(0, 3).join(', ')}{g.pipeline_names?.length > 3 ? ` +${g.pipeline_names.length - 3} more` : ''}</p>
                  </div>
                  <span className="shrink-0 text-[10px] bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-300 px-2 py-0.5 rounded font-bold uppercase">{g.category?.replace(/_/g, ' ')}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">{g.recommendation}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Alert Feed Log */}
      <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
        {/* Title row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Inbox size={15} className="text-blue-600" />
              Active Feed Log
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Real-time audit log of all system checks and anomalies triggered by validation runs</p>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {feeds.some(f => !f.is_read) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50 transition-all"
              >
                <CheckCircle size={12} />
                Mark all as read
              </button>
            )}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
              <button type="button" onClick={() => setFeedViewMode('card')} title="Card view"
                className={`p-1.5 rounded-md transition-all ${feedViewMode === 'card' ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'}`}>
                <LayoutGrid size={13} />
              </button>
              <button type="button" onClick={() => setFeedViewMode('table')} title="Table view"
                className={`p-1.5 rounded-md transition-all ${feedViewMode === 'table' ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'}`}>
                <List size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Filters + Search bar */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 rounded-lg p-1 border border-slate-200 dark:border-slate-800">
              {(['all', 'unread', 'read'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFilterStatus(s)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all capitalize relative ${filterStatus === s
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                >
                  {s}
                  {s === 'unread' && feeds.some(f => !f.is_read) && (
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-red-500 rounded-full" />
                  )}
                </button>
              ))}
            </div>

            {/* Severity Filter */}
            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 rounded-lg p-1 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFilterSeverity('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${filterSeverity === 'all' ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('error')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${filterSeverity === 'error' ? 'bg-red-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
              >
                Errors
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('warning')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${filterSeverity === 'warning' ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
              >
                Warnings
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('info')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${filterSeverity === 'info' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
              >
                Info
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {filteredFeeds.length} of {feeds.length} events
              {filteredFeeds.length > feedLogsPerPage && <span className="ml-1 text-slate-400 dark:text-slate-500">(pg {feedPage}/{Math.ceil(filteredFeeds.length / feedLogsPerPage)})</span>}
            </span>
            <div className="relative w-56 shrink-0">
              <Search size={12} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter logs by pipeline, message..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-lg text-sm focus:border-blue-500 focus:outline-none transition-all pl-8 placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>

          {/* Feed Content */}
          {feedsLoading && feeds.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-16 text-center flex flex-col items-center justify-center space-y-3">
              <Loader2 size={32} className="animate-spin text-blue-500" />
              <p className="text-sm text-slate-500 dark:text-slate-400">Loading alert feed history...</p>
            </div>
          ) : feedViewMode === 'card' ? (
            <div className="space-y-3">
              {pagedFeeds.map(feed => (
                <div
                  key={feed.id}
                  className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative overflow-hidden transition-all hover:shadow-md ${feed.is_read ? 'opacity-70' : ''
                    }`}
                >
                  {/* Severity accent bar */}
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${feed.severity === 'error' ? 'bg-red-500' : feed.severity === 'warning' ? 'bg-amber-500' : 'bg-blue-500'
                    }`} />

                  <div className="flex items-start gap-4 flex-1 min-w-0 pl-2">
                    <div className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shrink-0">
                      {feed.channel_type === 'slack' && <SlackLogo className="w-5 h-5" />}
                      {feed.channel_type === 'teams' && <TeamsLogo className="w-5 h-5" />}
                      {feed.channel_type === 'email' && <EmailLogo className="w-5 h-5" />}
                      {feed.channel_type === 'pagerduty' && <PagerDutyLogo className="w-5 h-5" />}
                      {feed.channel_type === 'opsgenie' && <OpsGenieLogo className="w-5 h-5" />}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${feed.severity === 'error'
                          ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800'
                          : feed.severity === 'warning'
                            ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                            : 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                          }`}>
                          {feed.severity}
                        </span>
                        {feed.pipeline_name && (
                          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate max-w-[200px]" title={feed.pipeline_name}>
                            {feed.pipeline_name}
                          </span>
                        )}
                        {feed.job_id && (
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            Job #{feed.job_id}
                          </span>
                        )}
                        <span className="text-xs text-slate-400 font-mono ml-auto sm:ml-0 flex items-center gap-1">
                          <span className="w-1 h-1 rounded-full bg-slate-300" />
                          {getRelativeTimeString(feed.created_at)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed pr-4">
                        {feed.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-auto border-t border-slate-100 sm:border-0 pt-2.5 sm:pt-0 w-full sm:w-auto justify-end shrink-0">
                    {feed.status === 'failed' && feed.job_id && feed.channel_id && (
                      <button
                        type="button"
                        onClick={() => handleRetryFeedDispatch(feed.id)}
                        disabled={retryingFeedId === feed.id}
                        title="Retry dispatch"
                        className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition-all shadow-sm"
                      >
                        {retryingFeedId === feed.id ? 'Retrying...' : 'Retry'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleFeedRead(feed.id, feed.is_read)}
                      title={feed.is_read ? "Mark as unread" : "Mark as read"}
                      className={`p-2 rounded-lg border transition-all ${feed.is_read
                        ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        : 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40'
                        }`}
                    >
                      {feed.is_read ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFeed(feed.id)}
                      title="Dismiss alert log"
                      className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 hover:border-red-200 transition-all"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}

              {filteredFeeds.length === 0 && (
                <div className="flex flex-col items-center py-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                  <Bell size={40} className="text-slate-300 dark:text-slate-600 mb-3" />
                  <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">All Clear!</h4>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-xs leading-relaxed">No alerts match the active filter criteria. Your data pipeline is operating as expected.</p>
                </div>
              )}

              {totalFeedPages > 1 && (
                <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800 mt-2">
                  <button type="button" onClick={() => setFeedPage(p => Math.max(1, p - 1))} disabled={feedPage === 1}
                    className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                    <ArrowLeft size={13} /> Prev
                  </button>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Page <span className="font-semibold text-slate-800 dark:text-slate-200">{feedPage}</span> of <span className="font-semibold text-slate-800 dark:text-slate-200">{totalFeedPages}</span>
                    <span className="ml-2 text-slate-400 dark:text-slate-500">({filteredFeeds.length} total)</span>
                  </span>
                  <button type="button" onClick={() => setFeedPage(p => Math.min(totalFeedPages, p + 1))} disabled={feedPage === totalFeedPages}
                    className="px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold disabled:opacity-30 transition-all flex items-center gap-1.5">
                    Next <ArrowRight size={13} />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('severity')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Severity</span>
                          <ArrowUpDown size={11} className={feedSortField === 'severity' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('pipeline')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Pipeline</span>
                          <ArrowUpDown size={11} className={feedSortField === 'pipeline' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('channel')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Channel</span>
                          <ArrowUpDown size={11} className={feedSortField === 'channel' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">Message</th>
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('created_at')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Time</span>
                          <ArrowUpDown size={11} className={feedSortField === 'created_at' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">Read Status</th>
                      <th className="px-5 py-4">Delivery</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {pagedFeeds.map(feed => (
                      <tr key={feed.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 transition-colors duration-150">
                        <td className="px-5 py-4">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border flex items-center gap-1 w-fit ${feed.severity === 'error'
                              ? 'bg-rose-50 dark:bg-rose-900/30 border-rose-100 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                              : feed.severity === 'warning'
                                ? 'bg-amber-50 dark:bg-amber-900/30 border-amber-100 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                                : 'bg-emerald-50 dark:bg-emerald-900/30 border-emerald-100 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400'
                            }`}>
                            {feed.severity === 'info' && <Check size={9} className="text-emerald-500 shrink-0" />}
                            {feed.severity}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-semibold">{feed.pipeline_name || '—'}</span>
                            {feed.job_id && <span className="text-xs font-mono text-slate-400 font-normal">Job #{feed.job_id}</span>}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 capitalize">{feed.channel_type || '—'}</td>
                        <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs truncate" title={feed.message}>{feed.message}</td>
                        <td className="px-5 py-3.5 text-xs font-mono text-slate-500">{new Date(feed.created_at).toLocaleString()}</td>
                        <td className="px-5 py-3.5">
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${feed.is_read ? 'text-slate-400' : 'text-blue-600'
                            }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${feed.is_read ? 'bg-slate-300' : 'bg-blue-500 animate-pulse'}`} />
                            {feed.is_read ? 'Read' : 'Unread'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`badge ${feed.status === 'failed' ? 'badge-danger' : feed.status === 'throttled' || feed.status === 'queued' ? 'badge-warning' : 'badge-success'}`}>
                            {feed.status || '—'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5 justify-end">
                            {feed.status === 'failed' && feed.job_id && feed.channel_id && (
                              <button type="button" onClick={() => handleRetryFeedDispatch(feed.id)}
                                disabled={retryingFeedId === feed.id}
                                title="Retry dispatch"
                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition-all shadow-sm shrink-0">
                                {retryingFeedId === feed.id ? 'Retrying...' : 'Retry'}
                              </button>
                            )}
                            <button type="button" onClick={() => handleToggleFeedRead(feed.id, feed.is_read)}
                              title={feed.is_read ? 'Mark unread' : 'Mark read'}
                              className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shadow-sm transition-colors shrink-0">
                              {feed.is_read ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>
                            <button type="button" onClick={() => handleDeleteFeed(feed.id)} title="Dismiss"
                              className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50/50 flex items-center justify-center shadow-sm transition-colors shrink-0">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredFeeds.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-5 py-12 text-center text-sm text-slate-400 dark:text-slate-400 bg-white dark:bg-slate-900">No alerts match the active filter criteria.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 select-none">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  <span>Rows per page:</span>
                  <div className="relative">
                    <select
                      value={feedLogsPerPage}
                      onChange={e => {
                        setFeedLogsPerPage(Number(e.target.value));
                        setFeedPage(1);
                      }}
                      className="pl-2 pr-6 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold focus:outline-none appearance-none cursor-pointer text-slate-700 dark:text-slate-300"
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                    <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                  <span className="mx-2 text-slate-200 dark:text-slate-700">|</span>
                  <span>{(feedPage - 1) * feedLogsPerPage + 1}–{Math.min(feedPage * feedLogsPerPage, filteredFeeds.length)} of {filteredFeeds.length} logs</span>
                </div>

                {totalFeedPages > 1 && (
                  <div className="flex items-center gap-1 select-none">
                    <button
                      type="button"
                      onClick={() => setFeedPage(p => Math.max(1, p - 1))}
                      disabled={feedPage === 1}
                      className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    {Array.from({ length: totalFeedPages }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setFeedPage(i + 1)}
                        className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${feedPage === i + 1
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                      >
                        {i + 1}
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setFeedPage(p => Math.min(totalFeedPages, p + 1))}
                      disabled={feedPage === totalFeedPages}
                      className="h-8 w-8 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

      </div>
      );
};
