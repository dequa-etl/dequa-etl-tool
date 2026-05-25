import React, { useState, useEffect } from 'react';
import { Bell, Plus, Trash2, Loader2, Play, AlertTriangle, Check, ShieldCheck, ToggleLeft, ToggleRight, CheckCircle, Eye, EyeOff, Inbox, Edit3, RefreshCw, Code2, ArrowLeft, ArrowRight, LayoutGrid, List } from 'lucide-react';
import { apiService } from '../services/api';

interface NotificationChannel {
  id: number;
  tenant_id: number;
  name: string;
  channel_type: string; // slack, teams, email, pagerduty, opsgenie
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
}

export const AlertSettings: React.FC<AlertSettingsProps> = ({ currentUser }) => {
  const [channels, setChannels] = useState<NotificationChannel[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingChannel, setEditingChannel] = useState<NotificationChannel | null>(null);

  // Pipeline filter state
  const [pipelines, setPipelines] = useState<{ id: number; name: string }[]>([]);

  // SMTP panel state
  const [showSmtpPanel, setShowSmtpPanel] = useState(false);
  const [smtpConfig, setSmtpConfig] = useState<any>(null);
  const [smtpPassword, setSmtpPassword] = useState('');
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [smtpConfigSaving, setSmtpConfigSaving] = useState(false);

  // Modal-level SMTP password visibility (separate from panel)
  const [showModalSmtpPassword, setShowModalSmtpPassword] = useState(false);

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
    notify_on_severities: ['error', 'warning', 'info'] as string[],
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
  const [feedViewMode, setFeedViewMode] = useState<'card' | 'table'>('card');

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
    }
  };

  const loadSmtpConfig = async () => {
    try {
      setSmtpConfig(await apiService.getSmtpConfig());
    } catch (e) {
      console.error("Failed to load SMTP config", e);
    }
  };

  useEffect(() => {
    loadChannels();
    loadFeeds();
    loadPipelines();
    loadSmtpConfig();
  }, []);

  const resetModal = () => {
    setIsModalOpen(false);
    setEditingChannel(null);
    setShowModalSmtpPassword(false);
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
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiService.markAllAlertFeedsAsRead(currentUser?.tenant_id ?? 1);
      setFeeds(prev => prev.map(f => ({ ...f, is_read: true })));
      setSuccessMsg("All alert feeds marked as read.");
    } catch (e) {
      console.error("Failed to mark all as read: ", e);
    }
  };

  const handleDeleteFeed = async (feedId: number) => {
    try {
      await apiService.deleteAlertFeed(feedId);
      setFeeds(prev => prev.filter(f => f.id !== feedId));
    } catch (e) {
      console.error("Failed to delete alert feed: ", e);
    }
  };

  const getRelativeTimeString = (dateStr: string) => {
    const now = new Date();
    const date = new Date(dateStr);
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
    const matchesStatus = filterStatus === 'all'
      ? true
      : filterStatus === 'unread'
        ? !feed.is_read
        : feed.is_read;

    const matchesSeverity = filterSeverity === 'all'
      ? true
      : feed.severity === filterSeverity;

    return matchesStatus && matchesSeverity;
  });

  // Reset to page 1 whenever filters change
  useEffect(() => { setFeedPage(1); }, [filterStatus, filterSeverity, feeds]);

  const FEEDS_PER_PAGE = 10;
  const totalFeedPages = Math.ceil(filteredFeeds.length / FEEDS_PER_PAGE);
  const pagedFeeds = filteredFeeds.slice((feedPage - 1) * FEEDS_PER_PAGE, feedPage * FEEDS_PER_PAGE);

  const handleToggleActive = async (channel: NotificationChannel) => {
    if (isViewer) return;
    setActionLoadingId(channel.id);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await apiService.updateNotificationChannel(channel.id, {
        is_active: !channel.is_active
      });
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
    try {
      const res = await apiService.testNotificationChannel(channelId);
      setSuccessMsg(res.message || "Verification webhook ping completed successfully!");
      // Refresh channels to reflect updated last_ping_at / last_ping_status
      await loadChannels();
      await loadFeeds();
    } catch (e: any) {
      setError(e.message || "Test alert delivery failed.");
      await loadChannels();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteChannel = async () => {
    if (deletingId === null || isViewer) return;
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      await apiService.deleteNotificationChannel(deletingId);
      setChannels(prev => prev.filter(c => c.id !== deletingId));
      setSuccessMsg("Notification channel deleted successfully.");
      setDeletingId(null);
    } catch (e: any) {
      setError(e.message || "Failed to delete channel.");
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

    // Quick validation
    if (!newChannel.name || !newChannel.destination) {
      setError("Please fill in all required fields.");
      setLoading(false);
      return;
    }

    if (newChannel.channel_type !== 'email' && newChannel.channel_type !== 'pagerduty' && newChannel.channel_type !== 'opsgenie' && !newChannel.destination.startsWith('http')) {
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
        smtp_host: newChannel.use_custom_smtp ? newChannel.smtp_host || null : null,
        smtp_port: newChannel.use_custom_smtp ? parseInt(newChannel.smtp_port) || 587 : null,
        smtp_username: newChannel.use_custom_smtp ? newChannel.smtp_username || null : null,
        smtp_password: newChannel.use_custom_smtp && newChannel.smtp_password ? newChannel.smtp_password : null,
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

  const handleSaveSmtpConfig = async () => {
    setSmtpConfigSaving(true);
    try {
      const payload: any = { ...smtpConfig };
      if (smtpPassword) payload.smtp_password = smtpPassword;
      delete payload.has_password;
      await apiService.updateSmtpConfig(payload);
      setSuccessMsg("Global SMTP configuration saved.");
      setSmtpPassword('');
      await loadSmtpConfig();
    } catch (e: any) {
      setError(e.message || "Failed to save SMTP config.");
    } finally {
      setSmtpConfigSaving(false);
    }
  };

  // Sleek Slack SVG Helper with drop shadow filters
  const SlackLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} drop-shadow-[0_0_6px_rgba(224,30,90,0.2)] shrink-0`} viewBox="0 0 120 120" fill="none">
      <path d="M25 42.5a7.5 7.5 0 11-7.5-7.5H25v7.5zm0 5v20a7.5 7.5 0 01-15 0v-20a7.5 7.5 0 0115 0z" fill="#E01E5A"/>
      <path d="M42.5 25a7.5 7.5 0 117.5-7.5V25h-7.5zm5 0h20a7.5 7.5 0 010 15h-20a7.5 7.5 0 010-15z" fill="#36C5F0"/>
      <path d="M95 77.5a7.5 7.5 0 117.5 7.5H95v-7.5zm0-5v-20a7.5 7.5 0 0115 0v20a7.5 7.5 0 01-15 0z" fill="#2EB67D"/>
      <path d="M77.5 95a7.5 7.5 0 11-7.5 7.5V95h7.5zm-5 0h-20a7.5 7.5 0 010-15h20a7.5 7.5 0 010 15z" fill="#ECB22E"/>
    </svg>
  );

  // Teams SVG logo
  const TeamsLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} drop-shadow-[0_0_6px_rgba(98,100,167,0.3)] shrink-0`} viewBox="0 0 120 120" fill="none">
      <rect x="20" y="20" width="80" height="80" rx="16" fill="#6264A7"/>
      <path d="M45 40v30h10V40H45zm20 0v30h10V40H65z" fill="#FFFFFF"/>
      <circle cx="55" cy="40" r="4" fill="#FFFFFF"/>
      <circle cx="75" cy="40" r="4" fill="#FFFFFF"/>
    </svg>
  );

  // Email/Mail SVG Icon
  const EmailLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} drop-shadow-[0_0_6px_rgba(99,102,241,0.2)] shrink-0`} viewBox="0 0 120 120" fill="none">
      <rect x="15" y="25" width="90" height="70" rx="14" fill="#6366F1" fillOpacity="0.2" stroke="#6366F1" strokeWidth="6"/>
      <path d="M20 30l40 32.5L100 30" stroke="#6366F1" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );

  // PagerDuty SVG Logo
  const PagerDutyLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} drop-shadow-[0_0_6px_rgba(0,166,81,0.2)] shrink-0`} viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="50" fill="#00A651" fillOpacity="0.1" stroke="#00A651" strokeWidth="6" />
      <path d="M40 35h25c12 0 20 6 20 17s-8 17-20 17H48v16h-8V35zm8 26h17c7 0 12-3 12-9s-5-9-12-9H48v18z" fill="#00A651" />
    </svg>
  );

  // OpsGenie SVG Logo
  const OpsGenieLogo = ({ className = "w-8 h-8" }: { className?: string }) => (
    <svg className={`${className} drop-shadow-[0_0_6px_rgba(0,191,255,0.2)] shrink-0`} viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="60" r="50" fill="#00BFFF" fillOpacity="0.1" stroke="#00BFFF" strokeWidth="6" />
      <path d="M60 25c-5 10-15 15-15 25 0 8 7 15 15 15s15-7 15-15c0-10-10-15-15-25z" fill="#00BFFF" />
      <path d="M60 40c-3 6-9 9-9 15 0 5 4 9 9 9s9-4 9-9c0-6-6-9-9-15z" fill="#FFFFFF" />
    </svg>
  );

  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors";
  const labelCls = "block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5";

  return (
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">

      {/* 1. Modal Overlay for Adding / Editing Notification Channel */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-brand-deep/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmit}
            className="glass-panel p-6 max-w-lg w-full rounded-3xl border border-white/10 shadow-2xl space-y-4 bg-brand-dark/95 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center gap-3 text-indigo-400">
              <Bell size={24} />
              <h3 className="text-lg font-bold text-white">
                {editingChannel ? 'Edit Alert Channel' : 'Register Alert Webhook'}
              </h3>
            </div>

            <p className="text-xs text-slate-400">
              Configure external messaging interfaces to capture and broadcast real-time data drifts.
            </p>

            <div className="space-y-4 pt-2">
              {/* Basic Info */}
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
                  className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  required
                >
                  <option value="slack">Slack Webhook integration</option>
                  <option value="teams">Microsoft Teams Webhook integration</option>
                  <option value="pagerduty">PagerDuty Incident trigger</option>
                  <option value="opsgenie">OpsGenie Alert integration</option>
                  <option value="email">Email Broadcast SMTP direction</option>
                </select>
              </div>

              {/* Destination */}
              <div>
                <label htmlFor="modal-channel-destination" className={labelCls}>
                  {newChannel.channel_type === 'email'
                    ? 'To Addresses (comma-separated) *'
                    : newChannel.channel_type === 'pagerduty'
                      ? 'PagerDuty Integration/Routing Key *'
                      : newChannel.channel_type === 'opsgenie'
                        ? 'OpsGenie API Key or Webhook URL *'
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
                <div className="space-y-3 p-4 rounded-2xl bg-white/5 border border-white/5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Recipients</span>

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

                  {/* Custom SMTP toggle */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <div>
                      <span className="text-xs font-bold text-slate-300">Use Custom SMTP Server</span>
                      <p className="text-[10px] text-slate-500">Override global SMTP settings for this channel</p>
                    </div>
                    <button
                      type="button"
                      aria-label={newChannel.use_custom_smtp ? 'Disable custom SMTP server' : 'Enable custom SMTP server'}
                      onClick={() => setNewChannel(prev => ({ ...prev, use_custom_smtp: !prev.use_custom_smtp }))}
                      className={`relative inline-flex h-5 w-9 rounded-full border-2 border-transparent transition-colors ${newChannel.use_custom_smtp ? 'bg-indigo-500' : 'bg-white/10'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${newChannel.use_custom_smtp ? 'translate-x-4' : 'translate-x-0'}`} />
                    </button>
                  </div>

                  {newChannel.use_custom_smtp && (
                    <div className="grid grid-cols-2 gap-3 pt-1">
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
                            className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-200 transition-colors"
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
                          className="rounded"
                        />
                        <label htmlFor="modal-smtp-tls" className="text-xs text-slate-300">Use TLS / STARTTLS</label>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Email Cadence Selector */}
              {newChannel.channel_type === 'email' && (
                <div className="space-y-3 p-4 rounded-2xl bg-white/5 border border-white/5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Delivery Cadence</span>
                  <select
                    id="digest-mode-select"
                    value={newChannel.digest_mode}
                    onChange={(e) => setNewChannel(prev => ({ ...prev, digest_mode: e.target.value }))}
                    className="w-full bg-brand-dark border border-white/10 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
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
                <div className="space-y-3 p-4 rounded-2xl bg-white/5 border border-white/5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <RefreshCw size={11} /> Webhook Retry on Failure
                  </span>
                  <div className="grid grid-cols-2 gap-3">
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
                <div className="space-y-3 p-4 rounded-2xl bg-white/5 border border-white/5">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Code2 size={11} /> Custom Webhook Payload Template
                    </span>
                    <p className="text-[9px] text-slate-500 mt-1">Leave blank to use the default integration payload format.</p>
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
                        className="px-2 py-0.5 rounded text-[9px] font-mono bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 hover:bg-indigo-500/20 transition-all"
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rate Limiting Configuration */}
              <div className="space-y-3 p-4 rounded-2xl bg-white/5 border border-white/5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck size={11} /> Rate Storm Protection
                </span>
                <div className="grid grid-cols-2 gap-3">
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
                <p className="text-[9px] text-slate-500 mt-1">Limits dispatch count to prevent high-volume alert fatigue during pipeline failures. Leave blank to disable limit.</p>
              </div>

              {/* Routing Rules */}
              <div className="space-y-3 p-4 rounded-2xl bg-white/5 border border-white/5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Routing Rules</span>

                {/* Severity checkboxes */}
                <div>
                  <span className={`${labelCls} mb-1.5 block`}>Notify On Severity</span>
                  <div className="flex items-center gap-3">
                    {['error', 'warning', 'info'].map(sev => (
                      <label key={sev} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newChannel.notify_on_severities.includes(sev)}
                          onChange={e => {
                            const updated = e.target.checked
                              ? [...newChannel.notify_on_severities, sev]
                              : newChannel.notify_on_severities.filter(s => s !== sev);
                            setNewChannel(prev => ({ ...prev, notify_on_severities: updated }));
                          }}
                          className="rounded"
                        />
                        <span className={`text-[10px] font-bold uppercase ${
                          sev === 'error' ? 'text-brand-rose' : sev === 'warning' ? 'text-amber-400' : 'text-indigo-400'
                        }`}>{sev}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Pipeline filter */}
                <div>
                  <span className={`${labelCls} mb-1.5 block`}>Monitor Pipelines</span>
                  <div className="flex items-center gap-2 mb-2">
                    <input
                      id="modal-all-pipelines"
                      type="checkbox"
                      checked={newChannel.all_pipelines}
                      onChange={e => setNewChannel(prev => ({ ...prev, all_pipelines: e.target.checked, pipeline_filter: [] }))}
                      className="rounded"
                    />
                    <label htmlFor="modal-all-pipelines" className="text-xs text-slate-300">All pipelines</label>
                  </div>
                  {!newChannel.all_pipelines && (
                    <div className="flex flex-wrap gap-1.5">
                      {pipelines.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            const updated = newChannel.pipeline_filter.includes(p.id)
                              ? newChannel.pipeline_filter.filter(id => id !== p.id)
                              : [...newChannel.pipeline_filter, p.id];
                            setNewChannel(prev => ({ ...prev, pipeline_filter: updated }));
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all border ${
                            newChannel.pipeline_filter.includes(p.id)
                              ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                              : 'bg-white/5 text-slate-400 border-white/10 hover:border-slate-500'
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                      {pipelines.length === 0 && (
                        <span className="text-[10px] text-slate-500 italic">No pipelines configured yet.</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/5">
              <button
                type="button"
                onClick={resetModal}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition-all shadow-lg shadow-indigo-500/20 flex items-center gap-1.5"
                disabled={loading}
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : null}
                {editingChannel ? 'Save Changes' : 'Connect Feed'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. Modal Overlay for Deletion Confirmation */}
      {deletingId !== null && (
        <div className="fixed inset-0 bg-brand-deep/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel p-6 max-w-md w-full rounded-3xl border border-white/10 shadow-2xl space-y-4 bg-brand-dark/95">
            <div className="flex items-center gap-3 text-brand-rose">
              <AlertTriangle size={24} />
              <h3 className="text-lg font-bold text-white">Delete Alert Connection?</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Are you sure you want to disconnect this alert integration? You will stop receiving automatic pipeline failures and diagnostics.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all"
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteChannel}
                className="px-4 py-2 rounded-xl bg-brand-rose hover:bg-rose-600 text-brand-light text-xs font-semibold transition-all shadow-lg shadow-rose-500/20 flex items-center gap-1.5"
                disabled={loading}
              >
                {loading ? <Loader2 size={12} className="animate-spin" /> : null}
                Disconnect permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white font-sans tracking-tight">Alerts & Webhooks</h1>
          <p className="text-xs text-slate-400 mt-1">
            Configure Slack, Microsoft Teams, PagerDuty, OpsGenie or Email integrations to receive instant telemetry and root cause diagnostics when validation pipelines fail.
          </p>
        </div>
        {!isViewer && (
          <button
            type="button"
            onClick={() => { resetModal(); setIsModalOpen(true); }}
            className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold transition-all shadow-lg shadow-indigo-500/20"
          >
            <Plus size={15} />
            Register Webhook
          </button>
        )}
      </div>

      {/* Toasts / Alerts message block */}
      {error && (
        <div className="p-3.5 rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-xs font-medium animate-fade-in flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-brand-emerald/10 border border-brand-emerald/20 text-brand-emerald text-xs font-medium animate-fade-in flex items-center gap-2">
          <Check size={14} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 4. Active Connections Grid */}
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white uppercase tracking-wider">Configured Integration Channels</h3>
          <p className="text-[10px] text-slate-400 mt-0.5">Integrations connected to validation job triggers</p>
        </div>

        {loading && channels.length === 0 ? (
          <div className="glass-panel p-12 rounded-3xl text-center text-slate-500 flex flex-col items-center justify-center space-y-3 bg-brand-dark/20 border border-white/5">
            <Loader2 size={30} className="animate-spin text-indigo-400" />
            <p className="text-xs italic">Syncing active alerts integrations...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {channels.map(channel => (
              <div
                key={channel.id}
                className={`glass-panel p-5 rounded-3xl border border-white/10 shadow-xl relative overflow-hidden flex flex-col justify-between transition-all duration-300 ${
                  channel.is_active ? "bg-brand-dark/30" : "opacity-60 bg-white/[0.01]"
                }`}
              >
                <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full blur-xl pointer-events-none" />

                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {channel.channel_type === 'slack' && <SlackLogo />}
                      {channel.channel_type === 'teams' && <TeamsLogo />}
                      {channel.channel_type === 'email' && <EmailLogo />}
                      {channel.channel_type === 'pagerduty' && <PagerDutyLogo />}
                      {channel.channel_type === 'opsgenie' && <OpsGenieLogo />}
                      <div>
                        <h4 className="text-sm font-bold text-white truncate max-w-40" title={channel.name}>{channel.name}</h4>
                        <span className="text-[9px] uppercase tracking-wider font-mono text-slate-500 block mt-0.5">
                          {channel.channel_type} integration
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-wider ${
                        channel.is_active
                          ? 'bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/20'
                          : 'bg-white/5 text-slate-500 border border-white/5'
                      }`}>
                        {channel.is_active ? 'Active' : 'Suspended'}
                      </span>

                      {!isViewer && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditClick(channel)}
                            title="Edit Channel"
                            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all"
                            disabled={actionLoadingId === channel.id}
                          >
                            <Edit3 size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingId(channel.id)}
                            title="Disconnect Integration"
                            className="p-1.5 rounded bg-white/5 hover:bg-brand-rose/10 text-slate-400 hover:text-brand-rose transition-all shrink-0"
                            disabled={actionLoadingId === channel.id}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold block">
                      {channel.channel_type === 'email'
                        ? 'Recipients Address'
                        : channel.channel_type === 'pagerduty'
                          ? 'PagerDuty Routing Key'
                          : channel.channel_type === 'opsgenie'
                            ? 'OpsGenie Integration Secret'
                            : 'Webhook Endpoint'}
                    </span>
                    <span className="text-xs text-slate-300 truncate block font-mono bg-white/5 rounded-lg px-2.5 py-1.5 mt-1 border border-white/5" title={channel.destination}>
                      {channel.destination}
                    </span>
                  </div>

                  {/* Last ping status + severity chips */}
                  <div className="flex items-center gap-2 mt-2">
                    {channel.last_ping_at ? (
                      <span className={`text-[9px] font-mono flex items-center gap-1 ${channel.last_ping_status === 'success' ? 'text-brand-emerald' : 'text-brand-rose'}`}>
                        {channel.last_ping_status === 'success' ? <Check size={9} /> : <AlertTriangle size={9} />}
                        Last tested: {getRelativeTimeString(channel.last_ping_at)}
                      </span>
                    ) : (
                      <span className="text-[9px] text-slate-600 italic">Never tested</span>
                    )}
                    {/* Severity chips — only shown when not all severities are active */}
                    {channel.notify_on_severities && channel.notify_on_severities.length < 3 && (
                      <div className="flex gap-1 ml-auto">
                        {channel.notify_on_severities.map(s => (
                          <span key={s} className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${
                            s === 'error' ? 'bg-brand-rose/10 text-brand-rose' : s === 'warning' ? 'bg-amber-500/10 text-amber-400' : 'bg-indigo-500/10 text-indigo-400'
                          }`}>{s}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Retry / template / digest / rate limit badges */}
                  <div className="flex gap-1.5 flex-wrap mt-1.5">
                    {channel.channel_type !== 'email' && channel.max_retries !== undefined && channel.max_retries !== null && channel.max_retries > 0 && (
                      <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                        <RefreshCw size={7} />
                        {channel.max_retries}x retry
                      </span>
                    )}
                    {channel.channel_type !== 'email' && channel.payload_template && (
                      <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                        <Code2 size={7} />
                        custom payload
                      </span>
                    )}
                    {channel.channel_type === 'email' && channel.digest_mode && channel.digest_mode !== 'instant' && (
                      <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                        <Bell size={7} />
                        {channel.digest_mode} digest
                      </span>
                    )}
                    {channel.rate_limit_max && channel.rate_limit_window_hours && (
                      <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        <ShieldCheck size={7} />
                        rate limit: {channel.rate_limit_max}/{channel.rate_limit_window_hours}h
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/5 pt-3.5 mt-4">
                  {/* Test Ping trigger */}
                  <button
                    type="button"
                    onClick={() => handleTestChannel(channel.id)}
                    disabled={actionLoadingId === channel.id || !channel.is_active}
                    className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors shrink-0 ${
                      !channel.is_active
                        ? 'text-slate-600 cursor-not-allowed'
                        : 'text-indigo-400 hover:text-indigo-300'
                    }`}
                  >
                    {actionLoadingId === channel.id ? (
                      <Loader2 size={11} className="animate-spin text-indigo-400" />
                    ) : (
                      <Play size={11} fill="currentColor" />
                    )}
                    Send Test Ping
                  </button>

                  {/* Toggle Active Switch */}
                  {!isViewer && (
                    <button
                      type="button"
                      onClick={() => handleToggleActive(channel)}
                      disabled={actionLoadingId === channel.id}
                      className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-white font-bold transition-all"
                    >
                      {channel.is_active ? (
                        <>
                          <ToggleRight size={18} className="text-brand-emerald" />
                          <span>Active</span>
                        </>
                      ) : (
                        <>
                          <ToggleLeft size={18} className="text-slate-600" />
                          <span>Suspended</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}

            {channels.length === 0 && (
              <div className="col-span-full glass-panel p-12 rounded-3xl text-center text-slate-500 flex flex-col items-center justify-center space-y-3 bg-brand-dark/20 border border-white/5">
                <Bell size={36} className="opacity-30" />
                <p className="text-xs italic">No alerting integrations connected yet.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 5. Global SMTP Configuration Panel */}
      <div className="space-y-3 border-t border-white/5 pt-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck size={15} className="text-indigo-400" />
              Global SMTP Configuration
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Fallback mail server used when no channel-specific SMTP is configured</p>
          </div>
          <button
            type="button"
            onClick={() => setShowSmtpPanel(p => !p)}
            className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold underline transition-all"
          >
            {showSmtpPanel ? 'Hide' : 'Configure'}
          </button>
        </div>

        {showSmtpPanel && smtpConfig && (
          <div className="glass-panel p-5 rounded-2xl border border-white/5 bg-brand-dark/20 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="panel-smtp-host" className={labelCls}>SMTP Host</label>
                <input
                  id="panel-smtp-host"
                  value={smtpConfig.smtp_host || ''}
                  onChange={e => setSmtpConfig((p: any) => ({ ...p, smtp_host: e.target.value }))}
                  placeholder="smtp.gmail.com"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="panel-smtp-port" className={labelCls}>SMTP Port</label>
                <input
                  id="panel-smtp-port"
                  type="number"
                  value={smtpConfig.smtp_port || ''}
                  onChange={e => setSmtpConfig((p: any) => ({ ...p, smtp_port: parseInt(e.target.value) || 587 }))}
                  placeholder="587"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="panel-smtp-username" className={labelCls}>SMTP Username</label>
                <input
                  id="panel-smtp-username"
                  value={smtpConfig.smtp_username || ''}
                  onChange={e => setSmtpConfig((p: any) => ({ ...p, smtp_username: e.target.value }))}
                  placeholder="user@gmail.com"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="panel-smtp-password" className={labelCls}>
                  SMTP Password{' '}
                  {smtpConfig.has_password && (
                    <span className="text-brand-emerald text-[9px] normal-case tracking-normal font-normal">&#9679; configured</span>
                  )}
                </label>
                <div className="relative">
                  <input
                    id="panel-smtp-password"
                    type={showSmtpPassword ? 'text' : 'password'}
                    value={smtpPassword}
                    onChange={e => setSmtpPassword(e.target.value)}
                    placeholder={smtpConfig.has_password ? "••••••••••" : "Enter password"}
                    className={`${inputCls} pr-8`}
                  />
                  <button
                    type="button"
                    aria-label={showSmtpPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowSmtpPassword(p => !p)}
                    className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {showSmtpPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="panel-smtp-from" className={labelCls}>From Email Address</label>
                <input
                  id="panel-smtp-from"
                  value={smtpConfig.smtp_from_email || ''}
                  onChange={e => setSmtpConfig((p: any) => ({ ...p, smtp_from_email: e.target.value }))}
                  placeholder="alerts@yourcompany.com"
                  className={inputCls}
                />
              </div>
              <div className="flex items-center gap-2 self-end pb-3">
                <input
                  id="panel-smtp-tls"
                  type="checkbox"
                  checked={!!smtpConfig.smtp_use_tls}
                  onChange={e => setSmtpConfig((p: any) => ({ ...p, smtp_use_tls: e.target.checked }))}
                  className="rounded"
                />
                <label htmlFor="panel-smtp-tls" className="text-xs text-slate-300">Use TLS / STARTTLS</label>
              </div>
            </div>
            <div className="flex justify-end border-t border-white/5 pt-3">
              <button
                type="button"
                onClick={handleSaveSmtpConfig}
                disabled={smtpConfigSaving}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-semibold transition-all shadow-md shadow-indigo-500/20 disabled:opacity-50"
              >
                {smtpConfigSaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                Save SMTP Config
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 6. Active Alert Feeds Logs & Timeline */}
      <div className="space-y-4 pt-6 border-t border-white/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Inbox size={15} className="text-indigo-400" />
              Active Alert Feeds History
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">Real-time audit log of all system checks and anomalies triggered by validation runs</p>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {feeds.some(f => !f.is_read) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 hover:text-indigo-300 border border-indigo-500/20 transition-all"
              >
                <CheckCircle size={12} />
                Mark all as read
              </button>
            )}
          </div>
        </div>

        {/* Filters Panel */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-dark/40 border border-white/5 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Status Filter */}
            <div className="flex items-center gap-1.5 bg-white/5 rounded-xl p-1 border border-white/5">
              <button
                type="button"
                onClick={() => setFilterStatus('all')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase transition-all ${
                  filterStatus === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('unread')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase transition-all relative ${
                  filterStatus === 'unread' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Unread
                {feeds.some(f => !f.is_read) && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('read')}
                className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase transition-all ${
                  filterStatus === 'read' ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Read
              </button>
            </div>

            {/* Severity Filter */}
            <div className="flex items-center gap-1 bg-white/5 rounded-xl p-1 border border-white/5">
              <button
                type="button"
                onClick={() => setFilterSeverity('all')}
                className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${
                  filterSeverity === 'all' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                All Severity
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('error')}
                className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${
                  filterSeverity === 'error' ? 'bg-brand-rose/20 text-brand-rose border border-brand-rose/30' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Errors
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('warning')}
                className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${
                  filterSeverity === 'warning' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Warnings
              </button>
              <button
                type="button"
                onClick={() => setFilterSeverity('info')}
                className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase transition-all ${
                  filterSeverity === 'info' ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Info
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-[10px] text-slate-500 font-mono">
              Showing {filteredFeeds.length} of {feeds.length} events
              {filteredFeeds.length > 10 && <span className="ml-2 text-slate-600">(page {feedPage} of {Math.ceil(filteredFeeds.length / 10)})</span>}
            </div>
            {/* View toggle */}
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0">
              <button type="button" onClick={() => setFeedViewMode('card')} title="Card view"
                className={`p-1.5 rounded-lg transition-all ${feedViewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                <LayoutGrid size={13} />
              </button>
              <button type="button" onClick={() => setFeedViewMode('table')} title="Table view"
                className={`p-1.5 rounded-lg transition-all ${feedViewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                <List size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Alert Cards Stack */}
        {feedsLoading && feeds.length === 0 ? (
          <div className="glass-panel p-12 rounded-3xl text-center text-slate-500 flex flex-col items-center justify-center space-y-3 bg-brand-dark/20 border border-white/5">
            <Loader2 size={30} className="animate-spin text-indigo-400" />
            <p className="text-xs italic">Loading alert feed history...</p>
          </div>
        ) : feedViewMode === 'card' ? (
          <div className="space-y-3">
            {pagedFeeds.map(feed => (
              <div
                key={feed.id}
                className={`group glass-panel p-4 rounded-2xl border transition-all duration-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative overflow-hidden ${
                  feed.is_read
                    ? 'border-white/5 bg-brand-dark/10 opacity-75'
                    : 'border-white/10 bg-brand-dark/30 hover:border-white/20 shadow-lg'
                }`}
              >
                {/* Visual Unread Highlight bar */}
                {!feed.is_read && (
                  <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                    feed.severity === 'error' ? 'bg-brand-rose' : feed.severity === 'warning' ? 'bg-amber-500' : 'bg-indigo-500'
                  }`} />
                )}

                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  {/* Channel icon badge */}
                  <div className="p-2 bg-white/5 border border-white/5 rounded-xl shrink-0">
                    {feed.channel_type === 'slack' && <SlackLogo className="w-5 h-5" />}
                    {feed.channel_type === 'teams' && <TeamsLogo className="w-5 h-5" />}
                    {feed.channel_type === 'email' && <EmailLogo className="w-5 h-5" />}
                    {feed.channel_type === 'pagerduty' && <PagerDutyLogo className="w-5 h-5" />}
                    {feed.channel_type === 'opsgenie' && <OpsGenieLogo className="w-5 h-5" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        feed.severity === 'error'
                          ? 'bg-brand-rose/10 text-brand-rose border-brand-rose/20'
                          : feed.severity === 'warning'
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                            : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                      }`}>
                        {feed.severity}
                      </span>
                      {feed.pipeline_name && (
                        <span className="text-[10px] font-bold text-slate-300 truncate max-w-[200px]" title={feed.pipeline_name}>
                          {feed.pipeline_name}
                        </span>
                      )}
                      {feed.job_id && (
                        <span className="text-[9px] font-mono text-slate-500">
                          Job #{feed.job_id}
                        </span>
                      )}
                      <span className="text-[9px] text-slate-500 font-mono ml-auto sm:ml-0">
                        {getRelativeTimeString(feed.created_at)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed font-sans pr-4">
                      {feed.message}
                    </p>
                  </div>
                </div>

                {/* Actions Block */}
                <div className="flex items-center gap-2 self-end sm:self-auto border-t border-white/5 sm:border-0 pt-2 sm:pt-0 w-full sm:w-auto justify-end">
                  {/* Mark Read/Unread toggler */}
                  <button
                    type="button"
                    onClick={() => handleToggleFeedRead(feed.id, feed.is_read)}
                    title={feed.is_read ? "Mark as unread" : "Mark as read"}
                    className={`p-2 rounded-xl border transition-all ${
                      feed.is_read
                        ? 'bg-white/5 border-white/5 text-slate-500 hover:text-slate-300'
                        : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400 hover:bg-indigo-500/20 hover:text-indigo-300'
                    }`}
                  >
                    {feed.is_read ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>

                  {/* Dismiss button */}
                  <button
                    type="button"
                    onClick={() => handleDeleteFeed(feed.id)}
                    title="Dismiss alert log"
                    className="p-2 rounded-xl bg-white/5 border border-white/5 text-slate-400 hover:text-brand-rose hover:bg-brand-rose/10 hover:border-brand-rose/20 transition-all"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}

            {filteredFeeds.length === 0 && (
              <div className="glass-panel p-16 rounded-3xl text-center text-slate-500 flex flex-col items-center justify-center space-y-3 bg-brand-dark/20 border border-white/5">
                <Bell size={40} className="opacity-30 text-indigo-400" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">All Clear!</h4>
                <p className="text-[10px] text-slate-500 italic max-w-xs leading-relaxed">No alerts match the active filter criteria. Sleep soundly, your data pipeline is operating as expected.</p>
              </div>
            )}

            {totalFeedPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-white/5 mt-2 px-1">
                <button type="button" onClick={() => setFeedPage(p => Math.max(1, p - 1))} disabled={feedPage === 1}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                  <ArrowLeft size={13} /> Prev
                </button>
                <span className="text-[10px] text-slate-500 font-mono tracking-wider">
                  Page <span className="text-white font-bold">{feedPage}</span> of <span className="text-white font-bold">{totalFeedPages}</span>
                  <span className="ml-2 text-slate-600">({filteredFeeds.length} total)</span>
                </span>
                <button type="button" onClick={() => setFeedPage(p => Math.min(totalFeedPages, p + 1))} disabled={feedPage === totalFeedPages}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                  Next <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden bg-brand-dark/40">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                    <th className="px-5 py-3.5">Severity</th>
                    <th className="px-5 py-3.5">Pipeline</th>
                    <th className="px-5 py-3.5">Channel</th>
                    <th className="px-5 py-3.5">Message</th>
                    <th className="px-5 py-3.5">Time</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {pagedFeeds.map(feed => (
                    <tr key={feed.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3.5">
                        <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                          feed.severity === 'error' ? 'bg-brand-rose/10 text-brand-rose border-brand-rose/20'
                          : feed.severity === 'warning' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                        }`}>{feed.severity}</span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-300 font-bold">{feed.pipeline_name || '—'}</td>
                      <td className="px-5 py-3.5 text-[10px] text-slate-400 capitalize">{feed.channel_type || '—'}</td>
                      <td className="px-5 py-3.5 text-[10px] text-slate-400 max-w-xs truncate">{feed.message}</td>
                      <td className="px-5 py-3.5 text-[10px] font-mono text-slate-500">{new Date(feed.created_at).toLocaleString()}</td>
                      <td className="px-5 py-3.5">
                        <span className={`text-[9px] font-bold uppercase ${feed.is_read ? 'text-slate-500' : 'text-indigo-400'}`}>
                          {feed.is_read ? 'Read' : 'Unread'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5 justify-end">
                          <button type="button" onClick={() => handleToggleFeedRead(feed.id, feed.is_read)}
                            title={feed.is_read ? 'Mark unread' : 'Mark read'}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 border border-white/5 transition-all">
                            {feed.is_read ? <EyeOff size={11} /> : <Eye size={11} />}
                          </button>
                          <button type="button" onClick={() => handleDeleteFeed(feed.id)} title="Dismiss"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-white/5 transition-all">
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredFeeds.length === 0 && (
                    <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-600 italic text-xs">No alerts match the active filter criteria.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {totalFeedPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-white/5">
                <button type="button" onClick={() => setFeedPage(p => Math.max(1, p - 1))} disabled={feedPage === 1}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                  <ArrowLeft size={13} /> Prev
                </button>
                <span className="text-[10px] text-slate-500 font-mono">
                  Page <span className="text-white font-bold">{feedPage}</span> of <span className="text-white font-bold">{totalFeedPages}</span>
                </span>
                <button type="button" onClick={() => setFeedPage(p => Math.min(totalFeedPages, p + 1))} disabled={feedPage === totalFeedPages}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300 disabled:opacity-30 transition-all flex items-center gap-1.5">
                  Next <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
};
