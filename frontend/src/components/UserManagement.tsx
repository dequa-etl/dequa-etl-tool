import React, { useState, useEffect } from 'react';
import { usePersistedState } from '../hooks/usePersistedState';
import { createPortal } from 'react-dom';
import { Clock, UserCheck, ShieldCheck, UserPlus, Trash2, Loader2, Search, X, Check, Edit3, Mail, Copy, Globe, Monitor, Key, AlertTriangle, Calendar, Activity, LayoutGrid, List, Users, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, HelpCircle } from 'lucide-react';
import { apiService } from '../services/api';
import { ConfirmModal } from './ConfirmModal';
import { StandardKPIGrid, StandardMetricsCard } from './ui';



const getPasswordStrength = (pwd: string) => {
  if (!pwd) return { score: 0, label: '', colorClass: '' };
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const levels = [
    { label: 'Too short', colorClass: 'bg-red-500 text-red-600' },
    { label: 'Weak', colorClass: 'bg-red-500 text-red-600' },
    { label: 'Fair', colorClass: 'bg-amber-400 text-amber-600' },
    { label: 'Good', colorClass: 'bg-blue-500 text-blue-600' },
    { label: 'Strong', colorClass: 'bg-green-500 text-green-600' },
  ];
  return { score, ...levels[score] };
};

function getRoleBadgeClass(role: string) {
  switch (role) {
    case 'superadmin': return 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800';
    case 'tenant_admin': return 'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800';
    case 'data_engineer': return 'bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800';
    default: return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700';
  }
}

function getAvatarClass(role: string) {
  switch (role) {
    case 'superadmin': return 'bg-indigo-600 dark:bg-indigo-800';
    case 'tenant_admin': return 'bg-blue-600 dark:bg-blue-800';
    case 'data_engineer': return 'bg-teal-600 dark:bg-teal-800';
    default: return 'bg-slate-400 dark:bg-slate-600';
  }
}

export const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { }
  });
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [approveRoles, setApproveRoles] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchTerm, setSearchTerm] = usePersistedState<string>('um_search', '');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = usePersistedState<'card' | 'table'>('um_view_mode', 'table');
  const [roleFilter, setRoleFilter] = usePersistedState<string>('um_role_filter', 'all');
  const [sortField, setSortField] = usePersistedState<string>('um_sort_field', 'email');
  const [sortDirection, setSortDirection] = usePersistedState<'asc' | 'desc'>('um_sort_dir', 'asc');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const currentUser = apiService.getCurrentUser();
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditingId, setIsEditingId] = useState<number | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');

  // Enterprise Tab, Provision Modes & Session States
  const [activeTab, setActiveTab] = usePersistedState<'users' | 'sessions'>('um_active_tab', 'users');
  const [provisionMode, setProvisionMode] = useState<'direct' | 'invite'>('direct');
  const [generatedInvite, setGeneratedInvite] = useState<{ email: string; role: string; url: string } | null>(null);
  const [revokeAllLoading, setRevokeAllLoading] = useState(false);

  // Environment Scoped Permissions State
  const [selectedUserForPerms, setSelectedUserForPerms] = useState<any | null>(null);
  const [envPermissions, setEnvPermissions] = useState<{ environment_id: number; environment_name: string; role: string }[]>([]);
  const [permsLoading, setPermsLoading] = useState(false);
  const [permsSaving, setPermsSaving] = useState(false);

  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionPage, setSessionPage] = useState(1);
  const [sessionPageSize, setSessionPageSize] = useState(10);

  const sessionTotalPages = Math.max(1, Math.ceil(activeSessions.length / sessionPageSize));
  const safeSessionPage = Math.min(sessionPage, sessionTotalPages);
  const paginatedSessions = activeSessions.slice(
    (safeSessionPage - 1) * sessionPageSize,
    safeSessionPage * sessionPageSize
  );

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(''), 4000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Load sessions from the API when the sessions tab is active
  const loadSessions = async () => {
    setSessionsLoading(true);
    try {
      const data = await apiService.getSessions();
      setActiveSessions(Array.isArray(data) ? data : []);
    } catch {
      setActiveSessions([]);
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'sessions') {
      loadSessions();
    }
  }, [activeTab]);

  const handleOpenCreateModal = () => {
    setIsEditingId(null);
    setNewEmail('');
    setNewPassword('');
    setNewRole('viewer');
    setProvisionMode('direct');
    setGeneratedInvite(null);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleEditUserClick = (user: any) => {
    setIsEditingId(user.id);
    setNewEmail(user.email);
    setNewPassword('');
    setNewRole(user.role);
    setProvisionMode('direct');
    setGeneratedInvite(null);
    setError('');
    setSuccess('');
    setModalOpen(true);
  };

  const handleManageEnvPermissionsClick = async (user: any) => {
    setSelectedUserForPerms(user);
    setPermsLoading(true);
    setError('');
    try {
      const data = await apiService.getUserEnvironmentPermissions(user.id);
      setEnvPermissions(data || []);
    } catch (err: any) {
      setError(err.message || "Failed to load environment permissions");
    } finally {
      setPermsLoading(false);
    }
  };

  const handleSaveEnvPermissions = async () => {
    if (!selectedUserForPerms) return;
    setPermsSaving(true);
    setError('');
    try {
      const payload = envPermissions.map(p => ({
        environment_id: p.environment_id,
        role: p.role
      }));
      await apiService.updateUserEnvironmentPermissions(selectedUserForPerms.id, payload);
      setSuccess(`Successfully updated environment access for ${selectedUserForPerms.email}.`);
      setSelectedUserForPerms(null);
    } catch (err: any) {
      setError(err.message || "Failed to save environment permissions");
    } finally {
      setPermsSaving(false);
    }
  };

  const handleEnvRoleChange = (envId: number, newRole: string) => {
    setEnvPermissions(prev => prev.map(p => p.environment_id === envId ? { ...p, role: newRole } : p));
  };

  useEffect(() => { loadUsers(); }, []);
  useEffect(() => { setCurrentPage(1); }, [searchTerm]);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getUsers();
      const enriched = (data || []).map((u: any) => {
        const isPendingRequest = !!u.approval_requested_at && u.is_active === false;
        const isInvited = !isPendingRequest && (u.email.includes("INVITE_TEMP_PWD") || u.password?.startsWith("INVITE_TEMP_PWD") || u.is_active === false);
        return {
          ...u,
          last_login_at: (isInvited || isPendingRequest) ? null : u.last_login_at || new Date(Date.now() - 4 * 3600000).toISOString(),
          last_action: isPendingRequest ? "Awaiting Access Approval" : isInvited ? "Pending Invitation Setup" : u.last_action || "Updated Validation Rule Set",
          status: isPendingRequest ? "pending" : isInvited ? "invited" : "active"
        };
      });
      setUsers(enriched);
    } catch (err: any) {
      setError(err.message || 'Failed to retrieve tenant users.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (userId: number, currentStatus: boolean) => {
    setActionLoading(userId);
    setError('');
    setSuccess('');
    try {
      await apiService.updateUser(userId, { is_active: !currentStatus });
      setSuccess(`User status successfully updated!`);
      setTimeout(() => setSuccess(''), 3000);
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Failed to update user status.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleApproveRequest = async (user: any, role: string) => {
    setActionLoading(user.id);
    setError('');
    setSuccess('');
    try {
      await apiService.updateUser(user.id, { is_active: true, role });
      setSuccess(`Access approved — ${user.email} can now sign in as ${role.replace('_', ' ')}.`);
      setTimeout(() => setSuccess(''), 4000);
      loadUsers();
    } catch (err: any) {
      setError(err.message || 'Failed to approve access request.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectRequest = (user: any) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Reject Access Request',
      message: `Reject and remove the access request from ${user.email}? They will not be able to sign in.`,
      confirmText: 'Yes, Reject',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setActionLoading(user.id);
        setError('');
        setSuccess('');
        try {
          await apiService.deleteUser(user.id);
          setSuccess('Access request rejected.');
          setTimeout(() => setSuccess(''), 3000);
          loadUsers();
        } catch (err: any) {
          setError(err.message || 'Failed to reject access request.');
        } finally {
          setActionLoading(null);
        }
      }
    });
  };

  const handleDeleteUser = (userId: number, email: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Delete User Account',
      message: `Are you sure you want to permanently delete the user account for ${email}? This cannot be undone.`,
      confirmText: 'Yes, Delete',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setActionLoading(userId);
        setError('');
        setSuccess('');
        try {
          await apiService.deleteUser(userId);
          setSuccess(`User account deleted successfully!`);
          setSelectedIds(prev => prev.filter(id => id !== userId));
          setTimeout(() => setSuccess(''), 3000);
          loadUsers();
        } catch (err: any) {
          setError(err.message || 'Failed to delete user.');
        } finally {
          setActionLoading(null);
        }
      }
    });
  };

  const toggleSelect = (id: number) => {
    if (id === currentUser?.id) return;
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = (pagedUsers: any[]) => {
    const selectableUsers = pagedUsers.filter(u => u.id !== currentUser?.id);
    const selectableIds = selectableUsers.map(u => u.id);
    const allSelectedOnPage = selectableIds.length > 0 && selectableIds.every(id => selectedIds.includes(id));

    if (allSelectedOnPage) {
      setSelectedIds(prev => prev.filter(id => !selectableIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...selectableIds])));
    }
  };

  const handleBulkDeleteUsers = () => {
    const idsToDelete = selectedIds.filter(id => id !== currentUser?.id);
    if (idsToDelete.length === 0) return;

    setConfirmDialog({
      isOpen: true,
      title: 'Delete Multiple Users',
      message: `Are you sure you want to permanently delete the ${idsToDelete.length} selected user accounts? This cannot be undone.`,
      confirmText: 'Yes, Delete All',
      cancelText: 'Cancel',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setBulkDeleting(true);
        setError('');
        setSuccess('');
        try {
          await Promise.all(idsToDelete.map(id => apiService.deleteUser(id)));
          setSuccess(`Successfully deleted ${idsToDelete.length} user accounts.`);
          setSelectedIds([]);
          loadUsers();
        } catch (err: any) {
          setError(err.message || 'Failed to delete selected users.');
        } finally {
          setBulkDeleting(false);
        }
      }
    });
  };

  const handleRevokeSession = (sessionId: string, email: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Revoke Device Session',
      message: `Are you sure you want to terminate all active credentials and force logout ${email}?`,
      confirmText: 'Yes, Revoke',
      cancelText: 'Cancel',
      variant: 'warning',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setActionLoading(Number(sessionId));
        try {
          await apiService.revokeSession(sessionId);
          setActiveSessions(prev => prev.filter(s => s.id !== sessionId));
          setSuccess(`Active remote session terminated for ${email}!`);
          setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
          setError(err.message || 'Failed to revoke session.');
        } finally {
          setActionLoading(null);
        }
      }
    });
  };

  const handleRevokeAllSessions = () => {
    const nonCurrentSessions = activeSessions.filter(s => !s.isCurrent);
    if (nonCurrentSessions.length === 0) return;
    setConfirmDialog({
      isOpen: true,
      title: 'Revoke All Sessions',
      message: `Are you sure you want to terminate all ${nonCurrentSessions.length} remote session(s)? This will force logout all other users immediately.`,
      confirmText: 'Yes, Revoke All',
      cancelText: 'Cancel',
      variant: 'warning',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setRevokeAllLoading(true);
        try {
          await apiService.revokeAllSessions();
          setActiveSessions(prev => prev.filter(s => s.isCurrent));
          setSuccess(`All ${nonCurrentSessions.length} remote session(s) have been revoked.`);
          setTimeout(() => setSuccess(''), 3000);
        } catch (err: any) {
          setError(err.message || 'Failed to revoke sessions.');
        } finally {
          setRevokeAllLoading(false);
        }
      }
    });
  };

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail) return;
    if (isEditingId === null && provisionMode === 'direct' && !newPassword) return;

    // Email uniqueness check (client-side)
    if (isEditingId === null) {
      const emailExists = users.some(u => u.email.toLowerCase() === newEmail.toLowerCase());
      if (emailExists) {
        setError(`An account with email "${newEmail}" already exists.`);
        return;
      }
    }

    // Prevent editing own role
    if (isEditingId !== null && isEditingId === currentUser?.id) {
      const originalRole = users.find(u => u.id === isEditingId)?.role;
      if (newRole !== originalRole) {
        setError("You cannot change your own role. Ask another admin to do this.");
        return;
      }
    }

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      if (isEditingId !== null) {
        const payload: any = { email: newEmail, role: newRole };
        if (newPassword.trim() !== '') {
          payload.password = newPassword;
        }
        await apiService.updateUser(isEditingId, payload);
        setSuccess(`User account updated for ${newEmail}!`);
        setTimeout(() => setSuccess(''), 4000);
        setModalOpen(false);
        setNewEmail('');
        setNewPassword('');
        setNewRole('viewer');
        setIsEditingId(null);
        loadUsers();
      } else {
        if (provisionMode === 'invite') {
          const setupToken = `dequa_inv_${Math.random().toString(36).substring(2, 8)}${Math.random().toString(36).substring(2, 8)}`;
          const inviteUrl = `http://dequa-etl.io/setup-account?token=${setupToken}`;
          await apiService.createUser({
            email: newEmail,
            password: `INVITE_TEMP_PWD_${setupToken}`,
            role: newRole,
            is_active: false,
            tenant_id: currentUser?.tenant_id ?? 1
          });
          setGeneratedInvite({ email: newEmail, role: newRole, url: inviteUrl });
          setSuccess(`Setup invitation link successfully generated!`);
          loadUsers();
        } else {
          await apiService.createUser({
            email: newEmail,
            password: newPassword,
            role: newRole,
            is_active: true,
            tenant_id: currentUser?.tenant_id ?? 1
          });
          setSuccess(`User account created for ${newEmail}!`);
          setTimeout(() => setSuccess(''), 4000);
          setModalOpen(false);
          setNewEmail('');
          setNewPassword('');
          setNewRole('viewer');
          setIsEditingId(null);
          loadUsers();
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to provision user account.');
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const roleCounts = users.reduce((acc, u) => ({ ...acc, [u.role]: (acc[u.role] || 0) + 1 }), {} as Record<string, number>);

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.role.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && u.is_active && u.status !== 'invited') ||
      (statusFilter === 'invited' && (u.status === 'invited' || u.status === 'pending')) ||
      (statusFilter === 'admin' && (u.role === 'superadmin' || u.role === 'tenant_admin'));
    return matchesSearch && matchesRole && matchesStatus;
  });

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    let valA = a[sortField];
    let valB = b[sortField];
    if (sortField === 'is_active') {
      valA = a.is_active ? 1 : 0;
      valB = b.is_active ? 1 : 0;
    }
    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();
    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  const totalPages = Math.ceil(sortedUsers.length / itemsPerPage);
  const paginatedUsers = sortedUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setSuccess("Invite link copied!");
      setTimeout(() => setSuccess(''), 3000);
    });
  };

  return (
    <div className="space-y-6">


      {/* KPI Stats */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Total Registry"
          value={loading ? '—' : users.length}
          subtext={`${users.filter(u => u.status === 'active').length} active · ${users.filter(u => u.status === 'invited').length} invited`}
          trend={{ value: `${users.filter(u => u.is_active).length} enabled`, direction: 'up', isPositive: true }}
          icon={<Users className="w-5 h-5" />}
          variant="default"
          onClick={() => {
            setStatusFilter(prev => prev === 'all' ? 'all' : 'all');
            setActiveTab('users');
            setCurrentPage(1);
          }}
        />
        <StandardMetricsCard
          label="Active Users"
          value={loading ? '—' : users.filter(u => u.is_active && u.status !== 'invited').length}
          subtext="Authorized active workspace members"
          trend={{ value: 'Active now', direction: 'up', isPositive: true }}
          icon={<Check className="w-5 h-5" />}
          variant="success"
          onClick={() => {
            setStatusFilter(prev => prev === 'active' ? 'all' : 'active');
            setActiveTab('users');
            setCurrentPage(1);
          }}
        />
        <StandardMetricsCard
          label="Pending Approval"
          value={loading ? '—' : users.filter(u => u.status === 'invited' || u.status === 'pending').length}
          subtext="Invites & access requests awaiting action"
          trend={{ value: `${users.filter(u => u.status === 'pending').length} requests`, direction: 'neutral', isPositive: false }}
          icon={<Mail className="w-5 h-5" />}
          variant="warning"
          onClick={() => {
            setStatusFilter(prev => prev === 'invited' ? 'all' : 'invited');
            setActiveTab('users');
            setCurrentPage(1);
          }}
        />
        <StandardMetricsCard
          label="Administrators"
          value={loading ? '—' : users.filter(u => u.role === 'superadmin' || u.role === 'tenant_admin').length}
          subtext="With tenant admin privileges"
          trend={{ value: 'Full access', direction: 'up', isPositive: true }}
          icon={<ShieldCheck className="w-5 h-5" />}
          variant="governance"
          onClick={() => {
            setStatusFilter(prev => prev === 'admin' ? 'all' : 'admin');
            setActiveTab('users');
            setCurrentPage(1);
          }}
        />
      </StandardKPIGrid>

      {/* Premium Floating Bottom-Right Toast Card Stack */}
      {(error || success) && createPortal(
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
          {success && (
            <div className="pointer-events-auto flex items-start gap-3.5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-green-100 dark:border-green-950/60 shadow-[0_8px_30px_rgb(0,0,0,0.12)] text-green-700 dark:text-green-400 text-sm font-medium animate-in slide-in-from-bottom-5 slide-in-from-right-5 fade-in duration-300">
              <div className="h-8 w-8 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-100 dark:border-green-900/40 flex items-center justify-center shrink-0">
                <Check size={16} className="text-green-600 dark:text-green-400" />
              </div>
              <div className="flex-1 min-w-0 pt-0.5">
                <span className="block font-bold text-slate-800 dark:text-slate-100 text-xs uppercase tracking-wider mb-1">Action Complete</span>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-semibold">{success}</p>
              </div>
              <button
                onClick={() => setSuccess('')}
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all active:scale-90"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* Section Tabs */}
      <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 max-w-xs">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${activeTab === 'users'
            ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
        >
          <ShieldCheck size={12} /> Users
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${activeTab === 'sessions'
            ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
        >
          <Monitor size={12} /> Sessions
          {activeSessions.length > 0 && (
            <span className="h-4 px-1.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-bold flex items-center justify-center">
              {activeSessions.length}
            </span>
          )}
        </button>
      </div>

      {/* Pending Access Requests */}
      {activeTab === 'users' && users.some(u => u.status === 'pending') && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-900/50 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-amber-100 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-950/20">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-100 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex items-center justify-center icon-glow-amber shrink-0">
                <UserPlus size={16} className="text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Pending Access Requests</h3>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">People who requested to join this workspace — approve with a role, or reject</p>
              </div>
            </div>
            <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-2 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-[10px] font-black border border-amber-200 dark:border-amber-900/50">
              {users.filter(u => u.status === 'pending').length}
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.filter(u => u.status === 'pending').map((user: any) => (
              <div key={user.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white text-xs font-black shrink-0 uppercase">
                    {user.email.slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{user.email}</p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Requested {user.approval_requested_at ? new Date(user.approval_requested_at).toLocaleString() : 'recently'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={approveRoles[user.id] || 'viewer'}
                    onChange={(e) => setApproveRoles(prev => ({ ...prev, [user.id]: e.target.value }))}
                    className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer shadow-sm"
                  >
                    <option value="viewer">Viewer</option>
                    <option value="data_engineer">Data Engineer</option>
                    <option value="tenant_admin">Tenant Admin</option>
                  </select>
                  <button
                    onClick={() => handleApproveRequest(user, approveRoles[user.id] || 'viewer')}
                    disabled={actionLoading === user.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shadow-sm disabled:opacity-50"
                  >
                    <Check size={13} /> Approve
                  </button>
                  <button
                    onClick={() => handleRejectRequest(user)}
                    disabled={actionLoading === user.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg text-xs font-bold transition-colors shadow-sm disabled:opacity-50"
                  >
                    <X size={13} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'users' ? (
        /* Users Panel */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">

          {/* Toolbar */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 flex items-center justify-center">
                <ShieldCheck size={16} className="text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Tenant Users Registry</h2>
                <p className="text-xs text-slate-500 mt-0.5">Manage user authorization and access tokens</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 w-full lg:w-auto">
              <div className="relative w-full sm:w-52">
                <Search size={13} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-700 dark:text-slate-300 placeholder-slate-400 focus:outline-none transition-all"
                />
              </div>

              {/* Role Filter */}
              <div className="relative w-full sm:w-44 shrink-0">
                <select
                  value={roleFilter}
                  onChange={e => { setRoleFilter(e.target.value); setCurrentPage(1); }}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg pl-3 pr-8 py-2 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-100 transition-all appearance-none cursor-pointer font-medium"
                >
                  <option value="all">All Roles ({users.length})</option>
                  <option value="superadmin">Superadmin ({roleCounts['superadmin'] || 0})</option>
                  <option value="tenant_admin">Tenant Admin ({roleCounts['tenant_admin'] || 0})</option>
                  <option value="data_engineer">Data Engineer ({roleCounts['data_engineer'] || 0})</option>
                  <option value="viewer">Viewer ({roleCounts['viewer'] || 0})</option>
                </select>
                <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>

              {/* View toggle */}
              <div className="flex items-center gap-0.5 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0 w-full sm:w-auto justify-center sm:justify-start">
                <button type="button" onClick={() => setViewMode('card')} title="Card view"
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'card' ? 'bg-blue-600 text-white' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'}`}>
                  <LayoutGrid size={13} />
                </button>
                <button type="button" onClick={() => setViewMode('table')} title="Table view"
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'table' ? 'bg-blue-600 text-white' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'}`}>
                  <List size={13} />
                </button>
              </div>

              {/* Delete Selected Button */}
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleBulkDeleteUsers}
                  disabled={bulkDeleting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-all active:scale-95 hover:shadow-md shrink-0 focus:outline-none disabled:opacity-50"
                >
                  {bulkDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                  Delete Selected ({selectedIds.length})
                </button>
              )}

              {/* Add User Button */}
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-all active:scale-95 hover:shadow-md shrink-0"
              >
                <UserPlus size={13} /> Provision User
              </button>
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="p-16 flex flex-col items-center justify-center text-slate-400 gap-3">
              <Loader2 size={28} className="animate-spin text-blue-500" />
              <p className="text-sm">Loading users...</p>
            </div>
          ) : viewMode === 'card' ? (
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 animate-fade-in">
              {paginatedUsers.length === 0 ? (
                <div className="col-span-full flex flex-col items-center py-16 text-center">
                  <ShieldCheck size={32} className="text-slate-300 mb-3" />
                  <p className="text-sm text-slate-400">No matching users found.</p>
                </div>
              ) : paginatedUsers.map(user => {
                const isAdminSelf = currentUser?.id === user.id;
                return (
                  <div key={user.id} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-3.5 flex flex-col gap-2.5 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`h-8 w-8 rounded-full flex items-center justify-center text-white text-xs font-bold uppercase shrink-0 ${getAvatarClass(user.role)}`}>
                          {user.email.substring(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate" title={user.email}>{user.email}</p>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">ID #{user.id}</p>
                        </div>
                      </div>
                      {!isAdminSelf && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(user.id)}
                          onChange={() => toggleSelect(user.id)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer shrink-0"
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wide uppercase ${getRoleBadgeClass(user.role)}`}>
                        {user.role}
                      </span>
                      {user.status === 'pending' ? (
                        <span className="rounded-full px-2 py-0.5 text-[9px] font-bold bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 border border-orange-200 dark:border-orange-800">
                          Pending Approval
                        </span>
                      ) : user.status === 'invited' ? (
                        <span className="rounded-full px-2 py-0.5 text-[9px] font-bold bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                          Invited
                        </span>
                      ) : (
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${user.is_active
                          ? 'bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}>
                          {user.is_active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </div>

                    <div className="text-[10px] text-slate-400">
                      {user.last_login_at ? (
                        <>Last login: {new Date(user.last_login_at).toLocaleDateString()}</>
                      ) : user.status === 'invited' ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 font-semibold">
                          Awaiting first login
                        </span>
                      ) : (
                        <>Last login: —</>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        onClick={() => handleEditUserClick(user)}
                        disabled={actionLoading === user.id}
                        className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold transition-colors disabled:opacity-50"
                      >
                        <Edit3 size={11} /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteUser(user.id, user.email)}
                        disabled={isAdminSelf || actionLoading === user.id}
                        className={`flex-1 flex items-center justify-center gap-1 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-red-50 dark:hover:bg-red-950/30 hover:border-red-200 text-slate-600 dark:text-slate-300 hover:text-red-600 text-[11px] font-semibold transition-colors ${isAdminSelf ? 'opacity-30 cursor-not-allowed' : ''}`}
                      >
                        {actionLoading === user.id ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Table view */
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm bg-white dark:bg-slate-900">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider select-none bg-slate-50/80 dark:bg-slate-950/80">
                    <th className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={paginatedUsers.length > 0 && paginatedUsers.filter(u => u.id !== currentUser?.id).every(u => selectedIds.includes(u.id))}
                        onChange={() => toggleSelectAll(paginatedUsers)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('email')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>User Registry</span>
                        <ArrowUpDown size={11} className={sortField === 'email' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('role')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Role</span>
                        <ArrowUpDown size={11} className={sortField === 'role' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('is_active')}
                        className="flex items-center gap-1.5 hover:text-slate-700 dark:hover:text-slate-300 transition-colors focus:outline-none font-bold uppercase tracking-wider text-[10px]"
                      >
                        <span>Status</span>
                        <ArrowUpDown size={11} className={sortField === 'is_active' ? 'text-blue-600 font-bold shrink-0' : 'text-slate-400 shrink-0'} />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right text-slate-400 font-bold uppercase tracking-wider text-[10px]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="flex flex-col items-center py-16 text-center">
                          <ShieldCheck size={32} className="text-slate-300 mb-3" />
                          <p className="text-sm text-slate-400 font-medium">No matching users found.</p>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedUsers.map(user => {
                    const isAdminSelf = currentUser?.id === user.id;
                    return (
                      <tr key={user.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 transition-colors">
                        <td className="px-4 py-3.5 w-10">
                          {!isAdminSelf && (
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(user.id)}
                              onChange={() => toggleSelect(user.id)}
                              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                            />
                          )}
                        </td>
                        {/* User info */}
                        <td className="px-4 py-3.5 text-slate-700">
                          <div className="flex items-center gap-3">
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center text-white text-sm font-bold uppercase shrink-0 ${getAvatarClass(user.role)}`}>
                              {user.email.substring(0, 2)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{user.email}</span>
                                {user.status === 'invited' && (
                                  <span className="rounded-full px-2 py-0.5 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 text-[9px] font-bold flex items-center gap-1">
                                    <Mail size={8} /> Invited
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1 flex-wrap font-medium">
                                <span className="text-[10px] text-slate-400 font-mono">ID #{user.id}</span>
                                {user.created_at && (
                                  <span className="text-[10px] text-slate-400">
                                    Joined {new Date(user.created_at).toLocaleDateString()}
                                  </span>
                                )}
                                {user.last_login_at ? (
                                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                    <Calendar size={10} />
                                    {new Date(user.last_login_at).toLocaleDateString()}
                                  </span>
                                ) : user.status === 'invited' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 text-[9px] font-semibold">
                                    Awaiting first login
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                    <Calendar size={10} /> —
                                  </span>
                                )}
                                {user.last_action && (
                                  <span className="text-[10px] text-slate-400 flex items-center gap-1 max-w-48 truncate" title={user.last_action}>
                                    <Activity size={10} /> {user.last_action}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Role badge */}
                        <td className="px-4 py-3.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-[9px] font-bold tracking-wide uppercase ${getRoleBadgeClass(user.role)}`}>
                            {user.role}
                          </span>
                        </td>

                        {/* Status toggle */}
                        <td className="px-4 py-3.5 text-slate-700">
                          {user.status === 'invited' ? (
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                              <span className="text-xs font-semibold text-amber-600">Pending Setup</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => !isAdminSelf && handleToggleStatus(user.id, user.is_active)}
                                disabled={isAdminSelf || actionLoading === user.id}
                                className={`relative inline-flex h-5 w-10 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${user.is_active ? 'bg-green-500' : 'bg-slate-200'
                                  } ${isAdminSelf ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${user.is_active ? 'translate-x-5' : 'translate-x-0'
                                  }`} />
                              </button>
                              <span className={`text-[10px] font-bold uppercase ${user.is_active ? 'text-green-600' : 'text-slate-400'}`}>
                                {user.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Manage Environment Permissions */}
                            <button
                              onClick={() => handleManageEnvPermissionsClick(user)}
                              disabled={actionLoading === user.id}
                              title="Manage Environment Permissions"
                              className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-green-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50"
                            >
                              <ShieldCheck size={12} />
                            </button>

                            {/* Circular Edit Button */}
                            <button
                              onClick={() => handleEditUserClick(user)}
                              disabled={actionLoading === user.id}
                              title="Edit user"
                              className="h-7 w-7 rounded-full bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50"
                            >
                              <Edit3 size={12} />
                            </button>

                            {/* Circular Delete Button */}
                            <button
                              onClick={() => handleDeleteUser(user.id, user.email)}
                              disabled={isAdminSelf || actionLoading === user.id}
                              title={isAdminSelf ? "Cannot delete your own account" : "Delete user"}
                              className={`h-7 w-7 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-400 flex items-center justify-center shrink-0 shadow-sm transition-colors ${isAdminSelf ? 'opacity-30 cursor-not-allowed' : 'hover:bg-red-50 dark:hover:bg-red-950/30 hover:border-red-200 hover:text-red-500'
                                }`}
                            >
                              {actionLoading === user.id
                                ? <Loader2 size={12} className="animate-spin" />
                                : <Trash2 size={12} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {true && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={itemsPerPage}
                    onChange={e => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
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
                <span>{(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, filteredUsers.length)} of {filteredUsers.length} users</span>
              </div>

              <div className="flex items-center gap-1 select-none">
                <button type="button" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8 bg-white dark:bg-slate-900">
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentPage(i + 1)}
                    className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${currentPage === i + 1 ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-900'}`}
                  >
                    {i + 1}
                  </button>
                ))}
                <button type="button" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8 bg-white dark:bg-slate-900">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sessions Panel */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 flex items-center justify-center">
                <Monitor size={16} className="text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Active Device Sessions</h2>
                <p className="text-xs text-slate-500 mt-0.5">Audit logged-in devices, IPs and locations</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {activeSessions.filter(s => !s.isCurrent).length > 0 && (
                <button
                  type="button"
                  onClick={handleRevokeAllSessions}
                  disabled={revokeAllLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500 dark:bg-red-700 hover:bg-red-600 dark:hover:bg-red-600 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {revokeAllLoading ? <Loader2 size={11} className="animate-spin" /> : <X size={11} />}
                  Revoke All
                </button>
              )}
              <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-blue-50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50">
                {sessionsLoading ? <Loader2 size={11} className="animate-spin inline" /> : activeSessions.length} Online
              </span>
            </div>
          </div>


          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm bg-white dark:bg-slate-900">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider select-none bg-slate-50/80 dark:bg-slate-950/80">
                  <th className="px-5 py-4">Device &amp; Browser</th>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">IP Address</th>
                  <th className="px-5 py-4">Location</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedSessions.map(session => (
                  <tr key={session.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 transition-colors">
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <div className={`h-8 w-8 rounded-lg flex items-center justify-center border ${session.isCurrent
                            ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                            }`}>
                            <Monitor size={14} />
                          </div>
                          {session.isCurrent && (
                            <span className="absolute -top-1 -right-1 flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 block">{session.device}</span>
                          <span className="text-xs text-slate-400 block mt-0.5">
                            Active {session.activeSince}{session.isCurrent && ' · Current session'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{session.email}</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                      <span className="text-sm font-mono text-blue-600 dark:text-blue-400">{session.ip}</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                      <span className="text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <Globe size={12} className="text-slate-400 shrink-0" />
                        {session.location}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {session.isCurrent ? (
                        <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800">
                          Current
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(session.id, session.email)}
                          disabled={actionLoading === Number(session.id)}
                          className="bg-red-500 dark:bg-red-700 hover:bg-red-600 dark:hover:bg-red-600 text-white rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                          {actionLoading === Number(session.id)
                            ? <Loader2 size={11} className="animate-spin" />
                            : null}
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Sessions Pagination */}
          {activeSessions.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-b-2xl">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={sessionPageSize}
                    onChange={e => {
                      setSessionPageSize(Number(e.target.value));
                      setSessionPage(1);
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
                <span>
                  {(safeSessionPage - 1) * sessionPageSize + 1}–{Math.min(safeSessionPage * sessionPageSize, activeSessions.length)} of {activeSessions.length} sessions
                </span>
              </div>

              <div className="flex items-center gap-1 select-none">
                <button
                  type="button"
                  onClick={() => setSessionPage(p => Math.max(1, p - 1))}
                  disabled={safeSessionPage === 1}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8 bg-white dark:bg-slate-900"
                >
                  <ChevronLeft size={14} />
                </button>
                {(() => {
                  const maxVisible = 5;
                  let start = Math.max(1, safeSessionPage - Math.floor(maxVisible / 2));
                  let end = Math.min(sessionTotalPages, start + maxVisible - 1);
                  start = Math.max(1, end - maxVisible + 1);
                  const pages: number[] = [];
                  for (let p = start; p <= end; p++) pages.push(p);
                  return pages.map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setSessionPage(p)}
                      className={`h-8 w-8 rounded-full text-xs font-semibold transition-colors border flex items-center justify-center ${
                        safeSessionPage === p
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {p}
                    </button>
                  ));
                })()}
                <button
                  type="button"
                  onClick={() => setSessionPage(p => Math.min(sessionTotalPages, p + 1))}
                  disabled={safeSessionPage === sessionTotalPages}
                  className="p-1.5 rounded-full border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 transition-colors flex items-center justify-center h-8 w-8 bg-white dark:bg-slate-900"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
      />

      {/* Create / Edit Modal */}
      {modalOpen && createPortal(
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-md overflow-hidden">

            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 flex items-center justify-center">
                  <UserPlus size={16} className="text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {isEditingId !== null ? 'Edit User Account' : 'Provision User Account'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isEditingId !== null ? 'Update credentials and access privileges' : 'Establish role permissions'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5">
              {/* Provision Mode Tabs */}
              {isEditingId === null && !generatedInvite && (
                <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 mb-4">
                  <button
                    type="button"
                    onClick={() => setProvisionMode('direct')}
                    className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${provisionMode === 'direct'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                  >
                    Direct Provision
                  </button>
                  <button
                    type="button"
                    onClick={() => setProvisionMode('invite')}
                    className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${provisionMode === 'invite'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-sm border border-slate-200 dark:border-slate-800'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                  >
                    <Mail size={11} /> Invite Link
                  </button>
                </div>
              )}

              {/* Modal error */}
              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle size={13} className="shrink-0" />
                  {error}
                </div>
              )}

              {generatedInvite ? (
                /* Invite link generated state */
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-center space-y-2">
                    <div className="h-10 w-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center mx-auto text-blue-600">
                      <Key size={18} />
                    </div>
                    <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Invitation Link Generated</h4>
                    <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
                      Share the setup link below with{' '}
                      <span className="font-semibold text-blue-600">{generatedInvite.email}</span>{' '}
                      so they can establish their credentials.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-600">Setup URL (One-Time Link)</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={generatedInvite.url}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-blue-600 font-mono focus:outline-none select-all"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyLink(generatedInvite.url)}
                        className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2 flex items-center justify-center transition-colors shrink-0"
                        title="Copy link"
                      >
                        <Copy size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-green-700 text-xs flex items-center gap-2">
                    <Mail size={12} className="shrink-0" />
                    <span>Invite code sent to {generatedInvite.email} via SMTP.</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="w-full py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700 transition-colors"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateUserSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={newEmail}
                      onChange={e => setNewEmail(e.target.value)}
                      placeholder="e.g. engineer@company.com"
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg p-3 text-sm text-slate-800 dark:text-slate-100 focus:outline-none transition-all placeholder:text-slate-400"
                    />
                  </div>

                  {provisionMode === 'direct' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Password {isEditingId !== null && <span className="font-normal text-slate-400">(optional)</span>}
                      </label>
                      <input
                        type="password"
                        required={isEditingId === null}
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        placeholder={isEditingId !== null ? 'Leave blank to keep current password' : '••••••••'}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg p-3 text-sm text-slate-800 dark:text-slate-100 focus:outline-none transition-all placeholder:text-slate-400"
                      />
                      {newPassword && (() => {
                        const s = getPasswordStrength(newPassword);
                        const barColor = s.score <= 1 ? 'bg-red-500' : s.score === 2 ? 'bg-amber-400' : s.score === 3 ? 'bg-blue-500' : 'bg-green-500';
                        const txtColor = s.score <= 1 ? 'text-red-600' : s.score === 2 ? 'text-amber-600' : s.score === 3 ? 'text-blue-600' : 'text-green-600';
                        return (
                          <div className="mt-2 space-y-1.5">
                            <div className="flex gap-1">
                              {[1, 2, 3, 4].map(i => (
                                <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i <= s.score ? barColor : 'bg-slate-200'}`} />
                              ))}
                            </div>
                            <div className="flex items-center gap-1">
                              <p className={`text-xs font-semibold ${txtColor}`}>{s.label}</p>
                              <span title="Min 8 characters · 1 uppercase · 1 number · 1 special character (!@#$%^&*)">
                                <HelpCircle
                                  size={12}
                                  className="text-slate-400 shrink-0 cursor-help"
                                />
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {provisionMode === 'invite' && (
                    <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-xs space-y-1">
                      <span className="font-semibold block">Invite Link Mode</span>
                      <p className="text-slate-500 leading-relaxed">
                        The user will set their password via a unique setup link. No password required now.
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      Security Role
                      {isEditingId === currentUser?.id && (
                        <span className="ml-2 text-amber-600 font-normal">(cannot change own role)</span>
                      )}
                    </label>
                    <select
                      value={newRole}
                      onChange={e => setNewRole(e.target.value)}
                      disabled={isEditingId === currentUser?.id}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg p-3 text-sm text-slate-700 dark:text-slate-200 focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="viewer">Viewer (Read-Only access)</option>
                      <option value="data_engineer">Data Engineer (Create/Edit Validation)</option>
                      <option value="tenant_admin">Tenant Admin (Full tenant privileges)</option>
                      <option value="superadmin">Super Admin (Global orchestration)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg px-4 py-2 text-sm font-semibold flex items-center gap-2 justify-center transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 text-sm font-semibold flex items-center gap-2 justify-center transition-colors disabled:opacity-60"
                    >
                      {loading && <Loader2 size={13} className="animate-spin" />}
                      {isEditingId !== null ? 'Save Changes' : 'Save Credentials'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Manage Environment Permissions Modal */}
      {selectedUserForPerms && createPortal(
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[80] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl w-full max-w-md overflow-hidden">
            
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900/50 flex items-center justify-center">
                  <ShieldCheck size={16} className="text-green-600 dark:text-green-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Environment Access Control
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure environment permissions for <span className="font-semibold text-slate-700 dark:text-slate-300">{selectedUserForPerms.email}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedUserForPerms(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 max-h-[300px] overflow-y-auto">
              {permsLoading ? (
                <div className="flex items-center justify-center py-8 gap-2">
                  <Loader2 size={16} className="animate-spin text-blue-500" />
                  <span className="text-xs text-slate-500">Loading configurations...</span>
                </div>
              ) : (
                <div className="space-y-4">
                  {envPermissions.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4">No environments configured.</p>
                  ) : (
                    envPermissions.map(ep => (
                      <div key={ep.environment_id} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30">
                        <div>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{ep.environment_name}</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500">Environment ID: {ep.environment_id}</p>
                        </div>
                        <select
                          value={ep.role}
                          onChange={(e) => handleEnvRoleChange(ep.environment_id, e.target.value)}
                          className="text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2 py-1 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
                        >
                          <option value="none">No Access</option>
                          <option value="viewer">Viewer (Read-Only)</option>
                          <option value="engineer">Data Engineer</option>
                          <option value="admin">Admin</option>
                        </select>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40">
              <button
                type="button"
                onClick={() => setSelectedUserForPerms(null)}
                className="px-3.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEnvPermissions}
                disabled={permsSaving || permsLoading}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
              >
                {permsSaving && <Loader2 size={12} className="animate-spin" />}
                {permsSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
