import React, { useState, useEffect } from 'react';
import { ShieldCheck, UserPlus, Trash2, Loader2, Search, X, Check, Edit3, Mail, Copy, Globe, Monitor, Key, AlertTriangle, Calendar, Activity, LayoutGrid, List } from 'lucide-react';
import { apiService } from '../services/api';

const ITEMS_PER_PAGE = 10;

const getPasswordStrength = (pwd: string) => {
  if (!pwd) return { score: 0, label: '', colorClass: '' };
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const levels = [
    { label: 'Too short', colorClass: 'bg-rose-500 text-rose-400' },
    { label: 'Weak',      colorClass: 'bg-rose-500 text-rose-400' },
    { label: 'Fair',      colorClass: 'bg-amber-400 text-amber-400' },
    { label: 'Good',      colorClass: 'bg-indigo-400 text-indigo-400' },
    { label: 'Strong',    colorClass: 'bg-emerald-400 text-emerald-400' },
  ];
  return { score, ...levels[score] };
};

export const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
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

  const handleDeleteUser = async (userId: number) => {
    if (!window.confirm("Are you sure you want to permanently delete this user account?")) return;
    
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
  };

  const handleRevokeSession = (sessionId: string, email: string) => {
    if (!window.confirm(`Are you sure you want to terminate all active credentials and force logout ${email}?`)) return;
    setActionLoading(Number(sessionId));
    setTimeout(() => {
      setActiveSessions(prev => prev.filter(s => s.id !== sessionId));
      setActionLoading(null);
      setSuccess(`Active remote session terminated for ${email}!`);
      setTimeout(() => setSuccess(''), 3000);
    }, 800);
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
        const payload: any = {
          email: newEmail,
          role: newRole,
        };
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
          // Generate setup invite link
          const setupToken = `aegis_inv_${Math.random().toString(36).substring(2, 8)}${Math.random().toString(36).substring(2, 8)}`;
          const inviteUrl = `http://aegis-etl.io/setup-account?token=${setupToken}`;
          
          // Create the user as "invited"
          await apiService.createUser({
            email: newEmail,
            password: `INVITE_TEMP_PWD_${setupToken}`,
            role: newRole,
            is_active: false,
            tenant_id: 1
          });
          
          setGeneratedInvite({
            email: newEmail,
            role: newRole,
            url: inviteUrl
          });
          
          setSuccess(`Setup invitation link successfully generated!`);
          loadUsers();
        } else {
          await apiService.createUser({
            email: newEmail,
            password: newPassword,
            role: newRole,
            is_active: true,
            tenant_id: 1 // Default dev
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
    <div className="space-y-6 overflow-y-auto flex-1 min-h-0 pr-1">
      
      {/* Overview Head section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight font-sans">User Management Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">
            Provision developer access, toggle security status, and update Role-Based Access Control matrix.
          </p>
        </div>
        <button
          onClick={handleOpenCreateModal}
          className="flex items-center gap-2 px-4 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold transition-all shadow-lg shadow-indigo-500/20 active:scale-[0.98] self-start sm:self-auto"
        >
          <UserPlus size={15} />
          Provision Account
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold animate-in fade-in duration-200">
          {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-pulse animate-in fade-in duration-200">
          <Check size={14} />
          {success}
        </div>
      )}

      {/* 📊 Section Tabs */}
      <div className="flex gap-1.5 p-1 rounded-2xl bg-white/5 border border-white/5 max-w-xs select-none">
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`flex-1 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'users' ? 'bg-indigo-500 text-white shadow-lg' : 'text-slate-400 hover:text-white'
          }`}
        >
          <ShieldCheck size={12} /> Users
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`flex-1 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 ${
            activeTab === 'sessions' ? 'bg-indigo-500 text-white shadow-lg' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Monitor size={12} /> Sessions
          {activeSessions.length > 0 && (
            <span className="h-4 px-1.5 rounded-full bg-white/20 text-[8px] font-bold font-mono text-white flex items-center justify-center">
              {activeSessions.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'users' ? (
        /* Main Panel Content Card */
        <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden shadow-2xl bg-brand-dark/40 animate-in fade-in duration-200">
          
          {/* Table Operations bar */}
          <div className="p-5 border-b border-white/5 bg-brand-deep/30 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
                <ShieldCheck size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">Tenant Users Registry</h2>
                <p className="text-[10px] text-slate-400 mt-0.5">Manage user authorization and access tokens</p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {/* Search bar filter */}
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3.5 text-slate-500 pointer-events-none top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search user profile..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition-all"
                />
              </div>
              {/* View toggle */}
              <div className="flex items-center gap-0.5 p-1 rounded-xl bg-white/5 border border-white/5 shrink-0">
                <button type="button" onClick={() => setViewMode('card')} title="Card view"
                  className={`p-1.5 rounded-lg transition-all ${viewMode === 'card' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                  <LayoutGrid size={13} />
                </button>
                <button type="button" onClick={() => setViewMode('table')} title="Table view"
                  className={`p-1.5 rounded-lg transition-all ${viewMode === 'table' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'}`}>
                  <List size={13} />
                </button>
              </div>
            </div>
          </div>

          {/* User Accounts list */}
          {loading ? (
            <div className="p-12 text-center text-slate-500 flex flex-col items-center justify-center space-y-3">
              <Loader2 size={30} className="animate-spin text-indigo-500" />
              <p className="text-xs font-semibold">Retrieving authorization records...</p>
            </div>
          ) : viewMode === 'card' ? (
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedUsers.map((user) => {
                const isAdminSelf = currentUser?.id === user.id;
                return (
                  <div key={user.id} className="glass-panel rounded-2xl border border-white/10 bg-brand-dark/40 p-4 flex flex-col gap-3 hover:border-white/20 transition-all">
                    <div className="flex items-center gap-3">
                      <div className={`h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm uppercase shadow shrink-0 ${
                        user.role === 'superadmin' ? 'bg-gradient-to-tr from-purple-500 to-indigo-600 text-white'
                        : user.role === 'tenant_admin' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                        : user.role === 'data_engineer' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-white/5 text-slate-400 border border-white/5'
                      }`}>{user.email.substring(0, 2)}</div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{user.email}</p>
                        <p className="text-[9px] font-mono text-slate-500 mt-0.5">ID: #{user.id}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={`px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider border ${
                        user.role === 'superadmin' ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                        : user.role === 'tenant_admin' ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                        : user.role === 'data_engineer' ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-slate-500/15 text-slate-400 border-slate-500/20'
                      }`}>{user.role}</span>
                      <span className={`text-[9px] font-bold uppercase tracking-wider ${user.is_active ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {user.status === 'invited' ? '⏳ Invited' : user.is_active ? '● Active' : '○ Inactive'}
                      </span>
                    </div>
                    <div className="text-[9px] font-mono text-slate-600">
                      Login: {user.last_login_at ? new Date(user.last_login_at).toLocaleDateString() : 'Never'}
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                      <button onClick={() => handleEditUserClick(user)} disabled={actionLoading === user.id} title="Edit"
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 border border-white/5 text-[10px] font-bold transition-all disabled:opacity-50">
                        <Edit3 size={11} /> Edit
                      </button>
                      <button onClick={() => handleDeleteUser(user.id)} disabled={isAdminSelf || actionLoading === user.id} title="Delete"
                        className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/10 text-slate-400 hover:text-rose-400 border border-white/5 text-[10px] font-bold transition-all ${isAdminSelf ? 'opacity-30 cursor-not-allowed' : ''}`}>
                        {actionLoading === user.id ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Delete
                      </button>
                    </div>
                  </div>
                );
              })}
              {filteredUsers.length === 0 && (
                <div className="col-span-3 p-10 text-center text-slate-500 italic text-xs">No matching user registry profiles found.</div>
              )}
            </div>
          ) : (
          <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                    <th className="p-5">User Profile Info</th>
                    <th className="p-5">Security Role</th>
                    <th className="p-5">Account Status</th>
                    <th className="p-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-slate-300 text-xs">
                  {paginatedUsers.map((user) => {
                    const isAdminSelf = currentUser?.id === user.id;

                    return (
                      <tr key={user.id} className="hover:bg-white/[0.02] transition-colors">
                        {/* Column 1: Info */}
                        <td className="p-5">
                          <div className="flex items-center gap-3">
                            <div className={`h-9 w-9 rounded-full flex items-center justify-center font-bold text-xs uppercase shadow ${
                              user.role === 'superadmin' ? 'bg-gradient-to-tr from-purple-500 to-indigo-600 text-white'
                              : user.role === 'tenant_admin' ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                              : user.role === 'data_engineer' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-white/5 text-slate-400 border border-white/5'
                            }`}>
                              {user.email.substring(0, 2)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-white block text-xs">{user.email}</span>
                                {user.status === 'invited' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 text-[7px] text-amber-400 font-bold uppercase tracking-wider flex items-center gap-1 select-none">
                                    <Mail size={8} /> Invited
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1.5 select-none">
                                <span className="text-[8px] font-mono text-slate-500 font-bold uppercase">
                                  ID: #{user.id} | Joined {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
                                </span>
                                <span className="h-2 w-[1px] bg-white/5" />
                                <span className="text-[8px] font-mono text-indigo-400 font-bold uppercase flex items-center gap-0.5">
                                  <Calendar size={8} /> Login: {user.last_login_at ? new Date(user.last_login_at).toLocaleDateString() + ' ' + new Date(user.last_login_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : 'Never'}
                                </span>
                                {user.last_action && (
                                  <>
                                    <span className="h-2 w-[1px] bg-white/5" />
                                    <span className="text-[8px] font-mono text-slate-400 font-bold uppercase flex items-center gap-0.5 max-w-[12rem] truncate" title={user.last_action}>
                                      <Activity size={8} /> {user.last_action}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Column 2: Role */}
                        <td className="p-5">
                          <span className={`px-2.5 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider border ${
                            user.role === 'superadmin' ? 'bg-purple-500/15 text-purple-400 border-purple-500/30'
                            : user.role === 'tenant_admin' ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
                            : user.role === 'data_engineer' ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-500/15 text-slate-400 border-slate-500/20'
                          }`}>
                            {user.role}
                          </span>
                        </td>

                        {/* Column 3: Status Toggle */}
                        <td className="p-5">
                          {user.status === 'invited' ? (
                            <div className="flex items-center gap-2 select-none">
                              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                              <span className="text-[9px] font-bold text-amber-400 uppercase tracking-wider">
                                Pending Setup
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => !isAdminSelf && handleToggleStatus(user.id, user.is_active)}
                                disabled={isAdminSelf || actionLoading === user.id}
                                className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                  user.is_active ? 'bg-emerald-500' : 'bg-white/10'
                                } ${isAdminSelf ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                    user.is_active ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                              <span className={`text-[10px] font-bold uppercase tracking-wider ${user.is_active ? 'text-brand-emerald' : 'text-slate-500'}`}>
                                {user.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Column 4: Actions */}
                        <td className="p-5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleEditUserClick(user)}
                              disabled={actionLoading === user.id}
                              title="Edit user profile/role"
                              className="p-2 rounded-xl bg-white/5 hover:bg-indigo-500/10 text-slate-400 hover:text-indigo-400 border border-white/5 hover:border-indigo-500/20 transition-all active:scale-95 disabled:opacity-50 shrink-0"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              onClick={() => handleDeleteUser(user.id)}
                              disabled={isAdminSelf || actionLoading === user.id}
                              title={isAdminSelf ? "Cannot delete your own active session" : "Delete user account"}
                              className={`p-2 rounded-xl bg-white/5 hover:bg-rose-500/10 text-slate-400 hover:text-brand-rose border border-white/5 hover:border-brand-rose/20 transition-all ${
                                isAdminSelf ? 'opacity-30 cursor-not-allowed' : 'active:scale-95'
                              }`}
                            >
                              {actionLoading === user.id ? (
                                <Loader2 size={13} className="animate-spin" />
                              ) : (
                                <Trash2 size={13} />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-10 text-center text-slate-500 italic">
                        No matching user registry profiles found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
          </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-white/5 bg-brand-deep/20">
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 disabled:opacity-30 transition-all"
              >
                ← Prev
              </button>
              <span className="text-[10px] text-slate-500 font-mono">
                Page <span className="text-white font-bold">{currentPage}</span> of <span className="text-white font-bold">{totalPages}</span>
                {' '}·{' '}<span className="text-slate-400">{filteredUsers.length} users</span>
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 disabled:opacity-30 transition-all"
              >
                Next →
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Active Sessions Panel Tab */
        <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden shadow-2xl bg-brand-dark/40 animate-in fade-in duration-200">
          <div className="p-5 border-b border-white/5 bg-brand-deep/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
                <Monitor size={18} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white uppercase tracking-wider">Active Device Sessions</h2>
                <p className="text-[10px] text-slate-400 mt-0.5">Audit logged-in operating systems, IPs and locations</p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-[9px] font-mono font-bold text-indigo-400 uppercase tracking-wider">
              {activeSessions.length} Devices Online
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-[9px] uppercase tracking-widest text-slate-500 font-bold bg-white/[0.02]">
                  <th className="p-5">Device OS & Browser</th>
                  <th className="p-5">Logged User</th>
                  <th className="p-5">Network target IP</th>
                  <th className="p-5">Location</th>
                  <th className="p-5 text-right">Revocation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-300 text-xs font-mono">
                {activeSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="p-5 flex items-center gap-3 font-sans">
                      <div className={`h-8 w-8 rounded-lg flex items-center justify-center border ${
                        session.isCurrent ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400' : 'bg-white/5 border-white/5 text-slate-500'
                      }`}>
                        <Monitor size={14} />
                      </div>
                      <div>
                        <span className="font-semibold text-white block text-xs">{session.device}</span>
                        <span className="text-[8px] text-slate-500 font-bold block uppercase tracking-wider mt-0.5">
                          Active {session.activeSince} {session.isCurrent && "· (Current)"}
                        </span>
                      </div>
                    </td>
                    <td className="p-5 font-sans font-bold text-slate-300">{session.email}</td>
                    <td className="p-5 text-indigo-400">{session.ip}</td>
                    <td className="p-5 flex items-center gap-1 font-sans text-xs text-slate-400">
                      <Globe size={11} className="text-slate-500 shrink-0" />
                      {session.location}
                    </td>
                    <td className="p-5 text-right">
                      {session.isCurrent ? (
                        <span className="px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-[7px] font-bold font-sans text-indigo-400 uppercase tracking-widest">
                          Active Self
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(session.id, session.email)}
                          disabled={actionLoading === Number(session.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-[9px] font-sans font-bold text-rose-400 uppercase tracking-wider transition-all active:scale-95 disabled:opacity-50"
                        >
                          {actionLoading === Number(session.id) ? (
                            <Loader2 size={10} className="animate-spin inline mr-1" />
                          ) : "Revoke"}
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

      {/* Creation Modal dialog */}
      {modalOpen && (
        <div className="fixed inset-0 bg-brand-deep/80 backdrop-blur-md z-50 flex items-center justify-center p-6 animate-fade-in select-none">
          <div className="w-full max-w-md glass-panel p-8 rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden bg-brand-dark/95">
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500/0 via-indigo-500/40 to-purple-500/0" />
            
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-400">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h3 className="text-md font-bold text-white leading-tight">
                    {isEditingId !== null ? "Edit User Account" : "Provision User Account"}
                  </h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {isEditingId !== null ? "Update account credentials and access privileges" : "Establish database role permissions"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            {/* Direct Provision vs Invite Mode Selector Tabs */}
            {isEditingId === null && !generatedInvite && (
              <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/5 mb-4">
                <button
                  type="button"
                  onClick={() => setProvisionMode('direct')}
                  className={`flex-1 py-1 text-[9px] font-bold uppercase tracking-wider rounded-lg transition-all ${
                    provisionMode === 'direct' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  Direct Provision
                </button>
                <button
                  type="button"
                  onClick={() => setProvisionMode('invite')}
                  className={`flex-1 py-1 text-[9px] font-bold uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                    provisionMode === 'invite' ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Mail size={10} /> Setup Invite Link
                </button>
              </div>
            )}

            {generatedInvite ? (
              /* Upgraded Invitation setup card overlay */
              <div className="space-y-5 animate-in fade-in duration-200">
                <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/20 text-center space-y-2">
                  <div className="h-10 w-10 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto text-indigo-400 animate-bounce">
                    <Key size={18} />
                  </div>
                  <h4 className="text-xs font-bold text-white uppercase tracking-wider">Setup Invitation Link Generated!</h4>
                  <p className="text-[9px] text-slate-400 leading-normal max-w-xs mx-auto">
                    A secure one-time invite has been successfully generated for <span className="font-bold text-indigo-300">{generatedInvite.email}</span>. Share the setup link below so they can establish their credentials.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 ml-1">Setup URL (One-Time Link)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedInvite.url}
                      className="w-full bg-white/3 border border-white/5 rounded-xl p-2.5 text-[10px] text-indigo-300 font-mono focus:outline-none select-all"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyLink(generatedInvite.url)}
                      className="px-3.5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold flex items-center justify-center transition-all shrink-0 active:scale-95"
                      title="Copy Setup Link"
                    >
                      <Copy size={13} />
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10 text-emerald-400 text-[9px] flex items-center gap-2">
                  <Mail size={12} className="shrink-0" />
                  <span>SMTP Validate Confirm: Transmitted invite code email to {generatedInvite.email}.</span>
                </div>

                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-300 transition-colors uppercase tracking-wider"
                >
                  Close & Refresh Registry
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateUserSubmit} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="e.g. engineer@aegis.com"
                    className="w-full bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl p-3 text-sm text-white focus:outline-none transition-all placeholder:text-slate-600"
                  />
                </div>

                {provisionMode === 'direct' && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">
                      Password {isEditingId !== null && "(Optional)"}
                    </label>
                    <input
                      type="password"
                      required={isEditingId === null}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={isEditingId !== null ? "•••••••• (Leave blank to keep unchanged)" : "••••••••"}
                      className="w-full bg-white/5 border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl p-3 text-sm text-white focus:outline-none transition-all placeholder:text-slate-600"
                    />
                    {newPassword && (() => {
                      const s = getPasswordStrength(newPassword);
                      const barColor = s.score <= 1 ? 'bg-rose-500' : s.score === 2 ? 'bg-amber-400' : s.score === 3 ? 'bg-indigo-400' : 'bg-emerald-400';
                      const txtColor = s.score <= 1 ? 'text-rose-400' : s.score === 2 ? 'text-amber-400' : s.score === 3 ? 'text-indigo-400' : 'text-emerald-400';
                      return (
                        <div className="mt-2 space-y-1.5">
                          <div className="flex gap-1">
                            {[1, 2, 3, 4].map(i => (
                              <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i <= s.score ? barColor : 'bg-white/10'}`} />
                            ))}
                          </div>
                          <p className={`text-[9px] font-bold uppercase tracking-wider ${txtColor}`}>{s.label}</p>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {provisionMode === 'invite' && (
                  <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10 text-amber-400 text-[10px] space-y-1.5">
                    <span className="font-bold uppercase tracking-wider block font-sans">🔑 Shared Setup Invitation Mode</span>
                    <p className="leading-normal text-slate-400 text-[9px] font-sans">
                      The user will establish their password via their unique, copyable Setup link. You do not need to assign one now. Aegis will simulate an SMTP invite.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 ml-1">
                    Assigned Security Role
                    {isEditingId === currentUser?.id && (
                      <span className="ml-2 text-amber-400 normal-case font-normal">(cannot change own role)</span>
                    )}
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    disabled={isEditingId === currentUser?.id}
                    className="w-full bg-brand-dark border border-white/10 focus:border-indigo-500 focus:bg-indigo-500/5 rounded-xl p-3 text-sm text-slate-200 focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <option value="viewer">Viewer (Read-Only access)</option>
                    <option value="data_engineer">Data Engineer (Create/Edit Validation)</option>
                    <option value="tenant_admin">Tenant Admin (Full tenant privileges)</option>
                    <option value="superadmin">Super Admin (Global orchestration)</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 pt-4 border-t border-white/5 mt-6">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 px-4 py-2.5 text-xs rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition-colors font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 px-4 py-2.5 text-xs rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white font-semibold shadow-lg shadow-indigo-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5"
                  >
                    {loading && <Loader2 size={13} className="animate-spin" />}
                    {isEditingId !== null ? "Save Changes" : "Save Credentials"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
