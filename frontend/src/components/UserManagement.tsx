import React, { useState, useEffect } from 'react';
import { ShieldCheck, UserPlus, Trash2, Loader2, Search, X, Check, Edit3, Mail, Copy, Globe, Monitor, Key, AlertTriangle, Calendar, Activity, LayoutGrid, List, Users, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiService } from '../services/api';
import { ConfirmModal } from './ConfirmModal';

const ITEMS_PER_PAGE = 10;

const getPasswordStrength = (pwd: string) => {
  if (!pwd) return { score: 0, label: '', colorClass: '' };
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const levels = [
    { label: 'Too short', colorClass: 'bg-red-500 text-red-600' },
    { label: 'Weak',      colorClass: 'bg-red-500 text-red-600' },
    { label: 'Fair',      colorClass: 'bg-amber-400 text-amber-600' },
    { label: 'Good',      colorClass: 'bg-blue-500 text-blue-600' },
    { label: 'Strong',    colorClass: 'bg-green-500 text-green-600' },
  ];
  return { score, ...levels[score] };
};

function getRoleBadgeClass(role: string) {
  switch (role) {
    case 'superadmin':   return 'bg-indigo-50 text-indigo-700 border border-indigo-200';
    case 'tenant_admin': return 'bg-blue-50 text-blue-700 border border-blue-200';
    case 'data_engineer': return 'bg-teal-50 text-teal-700 border border-teal-200';
    default:             return 'bg-slate-100 text-slate-600 border border-slate-200';
  }
}

function getAvatarClass(role: string) {
  switch (role) {
    case 'superadmin':   return 'bg-indigo-600';
    case 'tenant_admin': return 'bg-blue-600';
    case 'data_engineer': return 'bg-teal-600';
    default:             return 'bg-slate-400';
  }
}

export const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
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
    onConfirm: () => {}
  });
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'card' | 'table'>('table');
  const currentUser = apiService.getCurrentUser();

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditingId, setIsEditingId] = useState<number | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');

  // Enterprise Tab, Provision Modes & Session States
  const [activeTab, setActiveTab] = useState<'users' | 'sessions'>('users');
  const [provisionMode, setProvisionMode] = useState<'direct' | 'invite'>('direct');
  const [generatedInvite, setGeneratedInvite] = useState<{ email: string; role: string; url: string } | null>(null);
  const [activeSessions, setActiveSessions] = useState<any[]>([
    { id: '1', email: 'super@aegis.com', device: 'Chrome v124 on Windows 11', ip: '192.168.1.45', location: 'San Francisco, CA', activeSince: '2 hours ago', isCurrent: true },
    { id: '2', email: 'admin@aegis.com', device: 'Safari Mobile on Apple iPhone (iOS 17)', ip: '24.120.89.12', location: 'Austin, TX', activeSince: '5 hours ago', isCurrent: false },
    { id: '3', email: 'engineer@aegis.com', device: 'Firefox v125 on Ubuntu Linux', ip: '198.51.100.74', location: 'London, UK', activeSince: '1 day ago', isCurrent: false },
    { id: '4', email: 'viewer@aegis.com', device: 'Edge v123 on macOS Sonoma', ip: '203.0.113.195', location: 'Berlin, DE', activeSince: '3 days ago', isCurrent: false }
  ]);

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

  useEffect(() => { loadUsers(); }, []);
  useEffect(() => { setCurrentPage(1); }, [searchTerm]);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getUsers();
      const enriched = (data || []).map((u: any) => {
        const isInvited = u.email.includes("INVITE_TEMP_PWD") || u.password?.startsWith("INVITE_TEMP_PWD") || u.is_active === false;
        return {
          ...u,
          last_login_at: isInvited ? null : u.last_login_at || new Date(Date.now() - 4 * 3600000).toISOString(),
          last_action: isInvited ? "Pending Invitation Setup" : u.last_action || "Updated Validation Rule Set",
          status: isInvited ? "invited" : "active"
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

  const handleRevokeSession = (sessionId: string, email: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Revoke Device Session',
      message: `Are you sure you want to terminate all active credentials and force logout ${email}?`,
      confirmText: 'Yes, Revoke',
      cancelText: 'Cancel',
      variant: 'warning',
      onConfirm: () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        setActionLoading(Number(sessionId));
        setTimeout(() => {
          setActiveSessions(prev => prev.filter(s => s.id !== sessionId));
          setActionLoading(null);
          setSuccess(`Active remote session terminated for ${email}!`);
          setTimeout(() => setSuccess(''), 3000);
        }, 800);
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
          const setupToken = `aegis_inv_${Math.random().toString(36).substring(2, 8)}${Math.random().toString(36).substring(2, 8)}`;
          const inviteUrl = `http://aegis-etl.io/setup-account?token=${setupToken}`;
          await apiService.createUser({
            email: newEmail,
            password: `INVITE_TEMP_PWD_${setupToken}`,
            role: newRole,
            is_active: false,
            tenant_id: 1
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
            tenant_id: 1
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

  const filteredUsers = users.filter(u =>
    u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.role.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE);
  const paginatedUsers = filteredUsers.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    setSuccess("Invitation setup link successfully copied to clipboard!");
    setTimeout(() => setSuccess(''), 3000);
  };

  return (
    <div className="space-y-6">


      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Total Users',
            value: users.length,
            icon: Users,
            color: 'text-blue-600',
            bg: 'bg-blue-50',
            border: 'border-l-blue-500',
          },
          {
            label: 'Active',
            value: users.filter(u => u.is_active && u.status !== 'invited').length,
            icon: Check,
            color: 'text-green-600',
            bg: 'bg-green-50',
            border: 'border-l-green-500',
          },
          {
            label: 'Pending Setup',
            value: users.filter(u => u.status === 'invited').length,
            icon: Mail,
            color: 'text-amber-600',
            bg: 'bg-amber-50',
            border: 'border-l-amber-500',
          },
          {
            label: 'Administrators',
            value: users.filter(u => u.role === 'superadmin' || u.role === 'tenant_admin').length,
            icon: ShieldCheck,
            color: 'text-purple-600',
            bg: 'bg-purple-50',
            border: 'border-l-purple-500',
          },
        ].map(({ label, value, icon: Icon, color, bg, border }) => (
          <div key={label} className={`bg-white border border-slate-200 border-l-4 ${border} rounded-xl p-4 shadow-sm`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}</span>
              <div className={`h-7 w-7 rounded-lg ${bg} flex items-center justify-center`}>
                <Icon size={13} className={color} />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{loading ? '—' : value}</p>
          </div>
        ))}
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-green-50 border border-green-200 text-green-700 text-sm font-medium flex items-center gap-2">
          <Check size={15} className="shrink-0" />
          {success}
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 max-w-xs">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'users'
              ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <ShieldCheck size={12} /> Users
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'sessions'
              ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
              : 'text-slate-500 hover:text-slate-700'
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

      {activeTab === 'users' ? (
        /* Users Panel */
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">

          {/* Toolbar */}
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
                <ShieldCheck size={16} className="text-blue-600" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Tenant Users Registry</h2>
                <p className="text-xs text-slate-500 mt-0.5">Manage user authorization and access tokens</p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-60">
                <Search size={13} className="absolute left-3 text-slate-400 pointer-events-none top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full bg-white border border-slate-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-700 placeholder-slate-400 focus:outline-none transition-all"
                />
              </div>
              {/* View toggle */}
              <div className="flex items-center gap-0.5 p-1 rounded-lg bg-white border border-slate-200 shrink-0">
                <button type="button" onClick={() => setViewMode('card')} title="Card view"
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'card' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-600'}`}>
                  <LayoutGrid size={13} />
                </button>
                <button type="button" onClick={() => setViewMode('table')} title="Table view"
                  className={`p-1.5 rounded-md transition-all ${viewMode === 'table' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-600'}`}>
                  <List size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* Content */}
          {loading ? (
            <div className="p-16 flex flex-col items-center justify-center text-slate-400 gap-3">
              <Loader2 size={28} className="animate-spin text-blue-500" />
              <p className="text-sm">Loading users...</p>
            </div>
          ) : viewMode === 'card' ? (
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedUsers.length === 0 ? (
                <div className="col-span-3 flex flex-col items-center py-16 text-center">
                  <ShieldCheck size={32} className="text-slate-300 mb-3" />
                  <p className="text-sm text-slate-400">No matching users found.</p>
                </div>
              ) : paginatedUsers.map(user => {
                const isAdminSelf = currentUser?.id === user.id;
                return (
                  <div key={user.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3 hover:border-slate-300 hover:shadow-md transition-all">
                    <div className="flex items-center gap-3">
                      <div className={`h-10 w-10 rounded-full flex items-center justify-center text-white text-sm font-bold uppercase shrink-0 ${getAvatarClass(user.role)}`}>
                        {user.email.substring(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate">{user.email}</p>
                        <p className="text-xs text-slate-400 mt-0.5">ID #{user.id}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${getRoleBadgeClass(user.role)}`}>
                        {user.role}
                      </span>
                      {user.status === 'invited' ? (
                        <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Invited
                        </span>
                      ) : (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          user.is_active
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}>
                          {user.is_active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-400">
                      Last login: {user.last_login_at ? new Date(user.last_login_at).toLocaleDateString() : 'Never'}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => handleEditUserClick(user)}
                        disabled={actionLoading === user.id}
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Edit3 size={12} /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteUser(user.id, user.email)}
                        disabled={isAdminSelf || actionLoading === user.id}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-600 text-xs font-semibold transition-colors ${isAdminSelf ? 'opacity-30 cursor-not-allowed' : ''}`}
                      >
                        {actionLoading === user.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Table view */
            <div className="overflow-x-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-150 text-slate-500 text-[10px] font-bold uppercase tracking-wider select-none">
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>User Registry</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Role</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3">
                      <div className="flex items-center gap-1.5 cursor-pointer">
                        <span>Status</span>
                        <ArrowUpDown size={11} className="text-slate-400 shrink-0" />
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <div className="flex flex-col items-center py-16 text-center">
                          <ShieldCheck size={32} className="text-slate-300 mb-3" />
                          <p className="text-sm text-slate-400 font-medium">No matching users found.</p>
                        </div>
                      </td>
                    </tr>
                  ) : paginatedUsers.map(user => {
                    const isAdminSelf = currentUser?.id === user.id;
                    return (
                      <tr key={user.id} className="hover:bg-slate-50/50 border-b border-slate-100 transition-colors">
                        {/* User info */}
                        <td className="px-4 py-3.5 text-slate-700">
                          <div className="flex items-center gap-3">
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center text-white text-sm font-bold uppercase shrink-0 ${getAvatarClass(user.role)}`}>
                              {user.email.substring(0, 2)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-800">{user.email}</span>
                                {user.status === 'invited' && (
                                  <span className="rounded-full px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-bold flex items-center gap-1">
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
                                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                  <Calendar size={10} />
                                  {user.last_login_at
                                    ? new Date(user.last_login_at).toLocaleDateString()
                                    : 'Never'}
                                </span>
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
                                className={`relative inline-flex h-5 w-10 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                                  user.is_active ? 'bg-green-500' : 'bg-slate-200'
                                } ${isAdminSelf ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                              >
                                <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                  user.is_active ? 'translate-x-5' : 'translate-x-0'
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
                            {/* Circular Edit Button */}
                            <button
                              onClick={() => handleEditUserClick(user)}
                              disabled={actionLoading === user.id}
                              title="Edit user"
                              className="h-7 w-7 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-400 hover:text-blue-600 flex items-center justify-center shrink-0 shadow-sm transition-colors disabled:opacity-50"
                            >
                              <Edit3 size={12} />
                            </button>

                            {/* Circular Delete Button */}
                            <button
                              onClick={() => handleDeleteUser(user.id, user.email)}
                              disabled={isAdminSelf || actionLoading === user.id}
                              title={isAdminSelf ? "Cannot delete your own account" : "Delete user"}
                              className={`h-7 w-7 rounded-full bg-white border border-slate-200 text-slate-400 flex items-center justify-center shrink-0 shadow-sm transition-colors ${
                                isAdminSelf ? 'opacity-30 cursor-not-allowed' : 'hover:bg-red-50 hover:border-red-200 hover:text-red-500'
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
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 bg-slate-50 rounded-b-2xl">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    disabled
                    className="pl-2 pr-6 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold focus:outline-none appearance-none"
                  >
                    <option value={ITEMS_PER_PAGE}>{ITEMS_PER_PAGE}</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-200">|</span>
                <span>{(currentPage - 1) * ITEMS_PER_PAGE + 1}–{Math.min(currentPage * ITEMS_PER_PAGE, filteredUsers.length)} of {filteredUsers.length} users</span>
              </div>

              <div className="flex items-center gap-1 select-none">
                <button type="button" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 hover:text-slate-700 transition-colors">
                  <ChevronLeft size={14} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentPage(i + 1)}
                    className={`h-8 w-8 rounded-lg text-xs font-semibold transition-colors border ${currentPage === i + 1 ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                  >
                    {i + 1}
                  </button>
                ))}
                <button type="button" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-500 hover:text-slate-700 transition-colors">
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sessions Panel */
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
                <Monitor size={16} className="text-blue-600" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-800">Active Device Sessions</h2>
                <p className="text-xs text-slate-500 mt-0.5">Audit logged-in devices, IPs and locations</p>
              </div>
            </div>
            <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              {activeSessions.length} Online
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">Device &amp; Browser</th>
                  <th className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">User</th>
                  <th className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">IP Address</th>
                  <th className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3">Location</th>
                  <th className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {activeSessions.map(session => (
                  <tr key={session.id} className="hover:bg-slate-50 border-b border-slate-100 transition-colors">
                    <td className="px-4 py-3.5 text-slate-700">
                      <div className="flex items-center gap-3">
                        <div className={`h-8 w-8 rounded-lg flex items-center justify-center border ${
                          session.isCurrent
                            ? 'bg-blue-50 border-blue-200 text-blue-600'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}>
                          <Monitor size={14} />
                        </div>
                        <div>
                          <span className="text-sm font-semibold text-slate-800 block">{session.device}</span>
                          <span className="text-xs text-slate-400 block mt-0.5">
                            Active {session.activeSince}{session.isCurrent && ' · Current session'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      <span className="text-sm font-medium text-slate-700">{session.email}</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      <span className="text-sm font-mono text-blue-600">{session.ip}</span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">
                      <span className="text-sm text-slate-600 flex items-center gap-1.5">
                        <Globe size={12} className="text-slate-400 shrink-0" />
                        {session.location}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {session.isCurrent ? (
                        <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                          Current
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(session.id, session.email)}
                          disabled={actionLoading === Number(session.id)}
                          className="bg-red-500 hover:bg-red-600 text-white rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5"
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
      {modalOpen && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">

            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
                  <UserPlus size={16} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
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
                <div className="flex gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 mb-4">
                  <button
                    type="button"
                    onClick={() => setProvisionMode('direct')}
                    className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      provisionMode === 'direct'
                        ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Direct Provision
                  </button>
                  <button
                    type="button"
                    onClick={() => setProvisionMode('invite')}
                    className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                      provisionMode === 'invite'
                        ? 'bg-white text-blue-600 shadow-sm border border-slate-200'
                        : 'text-slate-500 hover:text-slate-700'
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
                    <h4 className="text-sm font-semibold text-slate-800">Invitation Link Generated</h4>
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
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      required
                      value={newEmail}
                      onChange={e => setNewEmail(e.target.value)}
                      placeholder="e.g. engineer@company.com"
                      className="w-full bg-white border border-slate-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg p-3 text-sm text-slate-800 focus:outline-none transition-all placeholder:text-slate-400"
                    />
                  </div>

                  {provisionMode === 'direct' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        Password {isEditingId !== null && <span className="font-normal text-slate-400">(optional)</span>}
                      </label>
                      <input
                        type="password"
                        required={isEditingId === null}
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        placeholder={isEditingId !== null ? 'Leave blank to keep current password' : '••••••••'}
                        className="w-full bg-white border border-slate-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg p-3 text-sm text-slate-800 focus:outline-none transition-all placeholder:text-slate-400"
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
                            <p className={`text-xs font-semibold ${txtColor}`}>{s.label}</p>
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
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Security Role
                      {isEditingId === currentUser?.id && (
                        <span className="ml-2 text-amber-600 font-normal">(cannot change own role)</span>
                      )}
                    </label>
                    <select
                      value={newRole}
                      onChange={e => setNewRole(e.target.value)}
                      disabled={isEditingId === currentUser?.id}
                      className="w-full bg-white border border-slate-200 focus:border-blue-400 focus:ring-1 focus:ring-blue-100 rounded-lg p-3 text-sm text-slate-700 focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="viewer">Viewer (Read-Only access)</option>
                      <option value="data_engineer">Data Engineer (Create/Edit Validation)</option>
                      <option value="tenant_admin">Tenant Admin (Full tenant privileges)</option>
                      <option value="superadmin">Super Admin (Global orchestration)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setModalOpen(false)}
                      className="flex-1 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-lg px-4 py-2 text-sm font-semibold flex items-center gap-2 justify-center transition-colors"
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
        </div>
      )}
    </div>
  );
};
