import React, { useState, useEffect, useCallback } from 'react';
import { LayoutDashboard, MessageSquare, ShieldCheck, Database, RefreshCw, Users, LogOut, Layers, Sun, Moon, Bell, Activity, GitBranch, AlertTriangle, Search, Menu, X, CalendarClock, ChevronLeft, ChevronRight, FileCheck } from 'lucide-react';
import { Dashboard } from './components/Dashboard';
import { AIChatPlayground } from './components/AIChatPlayground';
import { PipelineWizard } from './components/PipelineWizard';
import { UserManagement } from './components/UserManagement';
import { Login } from './components/Login';
import { apiService } from './services/api';
import { DataConnections } from './components/DataConnections';
import { AlertSettings } from './components/AlertSettings';
import { SystemHealth } from './components/SystemHealth';
import { DataLineage } from './components/DataLineage';
import { GlobalSearch } from './components/GlobalSearch';
import { OnboardingWizard } from './components/OnboardingWizard';
import { ScheduledReports } from './components/ScheduledReports';
import { ValidationHistory } from './components/ValidationHistory';

type Tab = 'dashboard' | 'history' | 'playground' | 'pipelines' | 'management' | 'connections' | 'alerts' | 'health' | 'lineage' | 'reports';
type Environment = 'dev' | 'staging' | 'prod';

const ENV_CONFIG: Record<Environment, { label: string; color: string; dot: string; banner: string }> = {
  dev:     { label: 'Dev',     color: 'text-indigo-400',  dot: 'bg-indigo-400',  banner: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300' },
  staging: { label: 'Staging', color: 'text-amber-400',   dot: 'bg-amber-400',   banner: 'bg-amber-500/10 border-amber-500/20 text-amber-300' },
  prod:    { label: 'Prod',    color: 'text-rose-400',    dot: 'bg-rose-400',    banner: 'bg-rose-500/10 border-rose-500/20 text-rose-300' },
};

const App: React.FC = () => {
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('aegis_sidebar_collapsed') === 'true';
  });

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('aegis_sidebar_collapsed', String(next));
      return next;
    });
  };

  useEffect(() => {
    const handleError = (e: ErrorEvent) => {
      console.error("Captured global error:", e.error);
      setGlobalError(e.error?.stack || e.error?.message || e.message || "Unknown global runtime crash");
    };
    const handleRejection = (e: PromiseRejectionEvent) => {
      console.error("Captured unhandled rejection:", e.reason);
      setGlobalError(e.reason?.stack || e.reason?.message || String(e.reason) || "Unhandled Promise Rejection");
    };
    const handleAuthExpired = () => setCurrentUser(null);
    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);
    window.addEventListener('aegis:auth-expired', handleAuthExpired);
    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
      window.removeEventListener('aegis:auth-expired', handleAuthExpired);
    };
  }, []);

  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const saved = localStorage.getItem('aegis_active_tab');
    return (saved as Tab) || 'dashboard';
  });
  const [currentUser, setCurrentUser] = useState<any | null>(() => {
    try {
      const savedUser = localStorage.getItem("aegis_user");
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('aegis_theme');
    return (saved === 'light' || saved === 'dark') ? saved : 'dark';
  });

  // ── #109 — Environment switcher ──
  const [environment, setEnvironmentState] = useState<Environment>(() => apiService.getEnvironment());
  const envCfg = ENV_CONFIG[environment];

  const switchEnvironment = (env: Environment) => {
    apiService.setEnvironment(env);
    setEnvironmentState(env);
  };

  // ── #115 — Mobile sidebar ──
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // ── #111 — Global search ──
  const [searchOpen, setSearchOpen] = useState(false);

  // ── #112 — Onboarding wizard ──
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    localStorage.setItem('aegis_active_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem('aegis_theme', theme);
    if (theme === 'light') {
      document.body.classList.add('light');
    } else {
      document.body.classList.remove('light');
    }
  }, [theme]);

  const [isSimulated, setIsSimulated] = useState(false);
  const [checkingConnection, setCheckingConnection] = useState(false);

  useEffect(() => {
    const initAPI = async () => {
      setCheckingConnection(true);
      await apiService.initialize();
      setIsSimulated(apiService.isSimulatedMode());
      setCheckingConnection(false);

      // Load user session — but only if the stored token is valid for the current mode
      const savedUser = apiService.getCurrentUser();
      if (savedUser) {
        const token = localStorage.getItem("aegis_token");
        const isRealJwt = !!token && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);
        const liveMode = !apiService.isSimulatedMode();
        if (liveMode && !isRealJwt) {
          // Mock token from a simulated session — clear and force re-login
          localStorage.removeItem("aegis_token");
          localStorage.removeItem("aegis_user");
        } else {
          setCurrentUser(savedUser);
          // Show onboarding for first-time users
          if (!localStorage.getItem('aegis_onboarded')) {
            setTimeout(() => setShowOnboarding(true), 500);
          }
        }
      }
    };
    initAPI();
  }, []);

  // ── Ctrl+K global search shortcut ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleRetryConnection = async () => {
    setCheckingConnection(true);
    await apiService.initialize();
    setIsSimulated(apiService.isSimulatedMode());
    setCheckingConnection(false);
  };

  const handleLogout = async () => {
    await apiService.logout();
    setCurrentUser(null);
    setActiveTab('dashboard');
  };

  const handleNavClick = (tab: Tab) => {
    setActiveTab(tab);
    setSidebarOpen(false); // close sidebar on mobile after click
  };

  // 1. Unauthenticated State: Render Glassmorphic Login
  if (!currentUser) {
    return (
      <div className="h-full w-full bg-brand-deep text-slate-100 flex relative overflow-hidden font-sans">
        <Login onLoginSuccess={(user) => {
          setCurrentUser(user);
          if (!localStorage.getItem('aegis_onboarded')) {
            setTimeout(() => setShowOnboarding(true), 600);
          }
        }} />
      </div>
    );
  }

  const isAdmin = currentUser.role === 'superadmin' || currentUser.role === 'tenant_admin';

  const navItems: Array<{ tab: Tab; icon: React.ElementType; label: string; adminOnly?: boolean }> = [
    { tab: 'dashboard', icon: LayoutDashboard, label: 'Reconciliation Dashboard' },
    { tab: 'playground', icon: MessageSquare, label: 'AI Agent Playground' },
    { tab: 'connections', icon: Database, label: 'Data Connections' },
    { tab: 'pipelines', icon: Layers, label: 'Validation Pipelines' },
    { tab: 'alerts', icon: Bell, label: 'Alerts & Webhooks' },
    { tab: 'reports', icon: CalendarClock, label: 'Scheduled Reports' },
    { tab: 'health', icon: Activity, label: 'System Health' },
    { tab: 'lineage', icon: GitBranch, label: 'Data Lineage' },
    { tab: 'history', icon: FileCheck, label: 'Validation History' },
    { tab: 'management', icon: Users, label: 'User Management', adminOnly: true },
  ];

  const tabBreadcrumbs: Record<Tab, string> = {
    dashboard: 'SYSTEM / OVERVIEW / RECONCILIATION',
    history: 'SYSTEM / HISTORY / ASSERTION_LOGS',
    playground: 'AI_AGENT / PLAYGROUND / SCRIPTS',
    connections: 'DATABASES / METADATA / CONNECTIONS',
    pipelines: 'PIPELINES / CONFIGURATION / REGISTRY',
    management: 'ADMIN / PRIVILEGES / USER_MANAGEMENT',
    alerts: 'ALERTS / WEBHOOKS / NOTIFICATIONS',
    health: 'INFRASTRUCTURE / HEALTH / MONITORING',
    lineage: 'DATA / LINEAGE / PROVENANCE_GRAPH',
    reports: 'REPORTS / SCHEDULED / EMAIL_DIGESTS',
  };

  return (
    <div className="h-full w-full text-slate-100 flex relative overflow-hidden font-sans selection:bg-indigo-500/30 selection:text-white">
      {/* Background Decorative Fluid Glowing Blobs (Lava Lamp Effect) */}
      <div className={`absolute top-[-15%] left-[-15%] w-[55%] h-[55%] bg-gradient-to-tr from-indigo-500/12 to-purple-500/4 blur-[100px] pointer-events-none animate-fluid-blob-1 ${theme === 'light' ? 'opacity-40' : 'opacity-100'}`} />
      <div className={`absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-gradient-to-tr from-emerald-500/8 to-teal-500/2 blur-[120px] pointer-events-none animate-fluid-blob-2 ${theme === 'light' ? 'opacity-35' : 'opacity-100'}`} />
      <div className={`absolute top-[30%] left-[35%] w-[35%] h-[35%] bg-gradient-to-br from-rose-500/8 to-amber-500/2 blur-[130px] pointer-events-none animate-fluid-blob-3 ${theme === 'light' ? 'opacity-30' : 'opacity-100'}`} />

      {/* ── #115 Mobile overlay backdrop ── */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-brand-deep/70 backdrop-blur-sm md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* 1. Sidebar Panel */}
      <aside className={`
        fixed md:relative inset-y-0 left-0 z-40
        border-r border-white/5 bg-brand-dark/95 backdrop-blur-xl
        flex flex-col justify-between shrink-0
        ${sidebarCollapsed ? 'md:w-20 w-64' : 'w-64'}
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        {/* Floating Border Toggle Button */}
        <button
          onClick={toggleSidebarCollapse}
          title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          className="absolute top-[24px] -right-3 h-6 w-6 rounded-full bg-brand-dark/90 hover:bg-indigo-500 text-slate-400 hover:text-white flex items-center justify-center border border-white/10 hover:border-indigo-500/30 shadow-md backdrop-blur-md active:scale-95 transition-all duration-300 z-50 hover:scale-110 cursor-pointer hidden md:flex animate-fade-in"
        >
          <ChevronLeft size={13} className={`transition-transform duration-500 ${sidebarCollapsed ? 'rotate-180' : ''}`} />
        </button>

        {/* Top Segment: Brand Logo + Scrollable Nav */}
        <div className="flex flex-col flex-1 min-h-0">
          {/* Logo Brand Header */}
          <div className={`flex items-center justify-between border-b border-white/5 shrink-0 sidebar-padding-transition ${sidebarCollapsed ? 'p-5' : 'py-4 px-5'}`}>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400 glow-indigo shrink-0">
                <ShieldCheck size={22} className="glow-text-indigo" />
              </div>
              <div className={`sidebar-text-transition ${sidebarCollapsed ? 'sidebar-text-collapsed' : 'sidebar-text-expanded'}`}>
                <h1 className="font-extrabold text-sm text-white tracking-wider uppercase font-sans leading-none">Aegis ETL</h1>
                <span className="text-[10px] text-indigo-400 font-semibold tracking-widest uppercase block mt-1">AI SaaS Agent</span>
              </div>
            </div>
            {/* Close button (mobile) */}
            {!sidebarCollapsed && (
              <button
                className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/10 transition-all animate-fade-in"
                onClick={() => setSidebarOpen(false)}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Navigation Links — Scrollable */}
          <nav className={`space-y-1 overflow-y-auto flex-1 min-h-0 sidebar-padding-transition ${sidebarCollapsed ? 'p-3' : 'p-4'}`}>
            {navItems.map(({ tab, icon: Icon, label, adminOnly }) => {
              if (adminOnly && !isAdmin) return null;
              return (
                <button
                  key={tab}
                  onClick={() => handleNavClick(tab)}
                  title={sidebarCollapsed ? label : undefined}
                  className={`flex items-center rounded-xl text-xs font-bold sidebar-btn-transition ${
                    sidebarCollapsed ? 'w-10 h-10 pl-[12px] pr-0 gap-0 mx-auto justify-start' : 'w-full h-10 px-4 gap-3 justify-start'
                  } ${
                    activeTab === tab
                      ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/20 glow-indigo font-extrabold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon size={16} className="shrink-0" />
                  <span className={`sidebar-text-transition truncate ${sidebarCollapsed ? 'sidebar-text-collapsed' : 'sidebar-text-expanded'}`}>
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer: Environment + Connection Status — Locked at the bottom */}
        <div className={`border-t border-white/5 bg-brand-deep/30 shrink-0 sidebar-padding-transition ${
          sidebarCollapsed ? 'p-3 space-y-2' : 'p-4 space-y-2.5'
        }`}>
          {/* ── Environment switcher morph panel ── */}
          <div className={`relative sidebar-panel-container ${
            sidebarCollapsed 
              ? 'h-auto w-10 p-0 bg-transparent border-transparent mx-auto' 
              : 'h-auto w-full p-3 rounded-xl bg-white/5 border border-white/5'
          }`}>
            {/* Collapsed mini view */}
            <button
              id="env-switch-collapsed"
              onClick={() => {
                const envs: Environment[] = ['dev', 'staging', 'prod'];
                const nextIndex = (envs.indexOf(environment) + 1) % envs.length;
                switchEnvironment(envs[nextIndex]);
              }}
              title={`Active Environment: ${envCfg.label} (Click to switch)`}
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center hover:bg-white/10 transition-all duration-500 select-none ${
                sidebarCollapsed ? 'opacity-100 pointer-events-auto scale-100' : 'opacity-0 pointer-events-none scale-90'
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${envCfg.dot} animate-pulse`} />
            </button>

            {/* Expanded full view */}
            <div className={`transition-all duration-500 space-y-2 ${sidebarCollapsed ? 'opacity-0 pointer-events-none scale-95' : 'opacity-100 scale-100'}`}>
              <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold block">Environment</span>
              <div className="flex items-center gap-1">
                {(['dev', 'staging', 'prod'] as Environment[]).map(env => (
                  <button
                    key={env}
                    id={`env-switch-${env}`}
                    onClick={() => switchEnvironment(env)}
                    className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                      environment === env
                        ? `${ENV_CONFIG[env].color} bg-white/10 border border-white/10`
                        : 'text-slate-600 hover:text-slate-400 border border-transparent'
                    }`}
                  >
                    {ENV_CONFIG[env].label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ── System Connection Status morph panel ── */}
          <div className={`relative sidebar-panel-container ${
            sidebarCollapsed 
              ? 'h-10 w-10 p-0 bg-transparent border-transparent mx-auto' 
              : 'h-auto w-full p-3 rounded-xl bg-white/5 border border-white/5'
          }`}>
            {/* Collapsed mini view */}
            <button
              onClick={handleRetryConnection}
              disabled={checkingConnection}
              title={checkingConnection ? 'Checking connection...' : isSimulated ? 'Simulated Sandbox (Click to retry)' : 'FastAPI Connected (Click to refresh)'}
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 flex items-center justify-center hover:scale-105 transition-all duration-500 ${
                sidebarCollapsed ? 'opacity-100 pointer-events-auto scale-100' : 'opacity-0 pointer-events-none scale-90'
              }`}
            >
              <RefreshCw size={14} className={checkingConnection ? 'text-amber-400 animate-spin' : isSimulated ? 'text-amber-500' : 'text-emerald-400'} />
              <span className={`absolute top-1 right-1 h-2 w-2 rounded-full border border-brand-dark ${
                checkingConnection ? 'bg-amber-400 animate-ping' : isSimulated ? 'bg-amber-500' : 'bg-emerald-500'
              }`} />
            </button>

            {/* Expanded full view */}
            <div className={`flex items-center justify-between gap-2 transition-all duration-500 ${
              sidebarCollapsed ? 'opacity-0 pointer-events-none scale-95' : 'opacity-100 scale-100'
            }`}>
              <div className="flex items-center gap-2 truncate">
                <span className={`h-2 w-2 rounded-full shrink-0 ${
                  checkingConnection ? 'bg-amber-400 animate-ping' : isSimulated ? 'bg-amber-500 glow-rose' : 'bg-emerald-500 glow-emerald'
                }`} />
                <div className="truncate">
                  <span className="text-[9px] uppercase tracking-wider block text-slate-500 font-bold">System Status</span>
                  <span className="text-[10px] text-slate-300 font-semibold truncate block">
                    {checkingConnection ? 'Checking status...' : isSimulated ? 'Simulated Sandbox' : 'FastAPI Connected'}
                  </span>
                </div>
              </div>

              <button
                onClick={handleRetryConnection}
                disabled={checkingConnection}
                title="Refresh Connection"
                className={`p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all shrink-0 ${checkingConnection ? 'animate-spin' : ''}`}
              >
                <RefreshCw size={11} />
              </button>
            </div>
          </div>

          {/* Restart tour button */}
          <button
            id="restart-onboarding-tour"
            onClick={() => setShowOnboarding(true)}
            className={`w-full text-[10px] text-slate-600 hover:text-slate-400 transition-all text-left px-1 py-0.5 sidebar-text-transition ${
              sidebarCollapsed ? 'sidebar-text-collapsed' : 'sidebar-text-expanded'
            }`}
          >
            ✨ Restart Setup Tour
          </button>
        </div>
      </aside>

      {/* 2. Main Content Frame */}
      <div className="flex-1 flex flex-col min-w-0 z-10">

        {/* Top Navbar */}
        <header className="h-16 border-b border-white/5 bg-brand-dark/40 backdrop-blur-md px-4 md:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            {/* ── #115 Mobile hamburger ── */}
            <button
              id="mobile-sidebar-toggle"
              onClick={() => setSidebarOpen(prev => !prev)}
              className="md:hidden p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/5 transition-all"
            >
              <Menu size={16} />
            </button>

            <span className="h-2 w-2 rounded-full bg-indigo-500 glow-indigo hidden sm:block" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono hidden sm:block">
              {tabBreadcrumbs[activeTab]}
            </span>
          </div>

          <div className="flex items-center gap-2 md:gap-4">
            {/* ── #111 Global search button ── */}
            <button
              id="global-search-trigger"
              onClick={() => setSearchOpen(true)}
              title="Global Search (Ctrl+K)"
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/5 transition-all"
            >
              <Search size={13} />
              <span className="text-[10px] font-mono hidden md:block">Ctrl+K</span>
            </button>

            {/* Theme Toggle Switcher */}
            <button
              onClick={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
              className="theme-toggle-btn p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white border border-white/5 transition-all active:scale-95 flex items-center justify-center shrink-0"
            >
              {theme === 'dark' ? (
                <Sun size={14} className="text-amber-400" />
              ) : (
                <Moon size={14} className="text-indigo-500" />
              )}
            </button>

            {/* Environment badge */}
            <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-bold uppercase tracking-wider ${envCfg.banner}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${envCfg.dot}`} />
              {envCfg.label}
            </div>

            {/* Profile Avatar and Logout */}
            <div className="flex items-center gap-3">
              <div className="text-right hidden md:block">
                <span className="text-[10px] font-bold text-white block truncate max-w-28 leading-none">{currentUser.email}</span>
                <span className="text-[8px] font-mono text-indigo-400 font-bold uppercase tracking-wider block mt-0.5">{currentUser.role}</span>
              </div>

              <div className="h-8 w-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 border border-white/10 flex items-center justify-center text-xs font-bold text-white shadow-md uppercase">
                {currentUser.email.substring(0, 2)}
              </div>

              <button
                onClick={handleLogout}
                title="Log Out Session"
                className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/10 text-slate-400 hover:text-brand-rose border border-white/5 hover:border-brand-rose/25 transition-all active:scale-95"
              >
                <LogOut size={14} />
              </button>
            </div>
          </div>
        </header>

        {/* ── #109 — Environment banner (non-dev only) ── */}
        {environment !== 'dev' && (
          <div className={`px-6 py-2 flex items-center gap-2 border-b text-xs font-semibold ${envCfg.banner}`}>
            <AlertTriangle size={13} />
            <span>
              You are in <strong>{envCfg.label.toUpperCase()}</strong> environment.
              {environment === 'prod' && ' ⚠️ Changes here affect live production data.'}
            </span>
          </div>
        )}

        {/* Content Viewer viewport */}
        <main className="flex-1 p-4 md:p-6 overflow-hidden flex flex-col min-h-0" style={{ scrollbarGutter: 'stable' }}>

          {/* ── Standard tabs (mount/unmount normally) ────────────────────── */}
          {activeTab === 'dashboard' && (
            <Dashboard
              onCreatePipelineClick={() => setActiveTab('pipelines')}
              onViewHistoryClick={() => setActiveTab('history')}
              currentUser={currentUser}
            />
          )}

          {activeTab === 'history' && (
            <ValidationHistory currentUser={currentUser} />
          )}

          {activeTab === 'connections' && (
            <DataConnections currentUser={currentUser} />
          )}

          {activeTab === 'pipelines' && (
            <PipelineWizard currentUser={currentUser} />
          )}

          {activeTab === 'alerts' && (
            <AlertSettings currentUser={currentUser} />
          )}

          {activeTab === 'reports' && (
            <ScheduledReports currentUser={currentUser} />
          )}

          {activeTab === 'health' && (
            <SystemHealth />
          )}

          {activeTab === 'lineage' && (
            <DataLineage />
          )}

          {activeTab === 'management' && isAdmin && (
            <UserManagement />
          )}

          {/* ── AI Agent Playground — always mounted, hidden when inactive ── */}
          {/*    This preserves all state: messages, schema selectors,        */}
          {/*    column mappings, streaming logs, and generated code.          */}
          <div
            style={{ display: activeTab === 'playground' ? 'contents' : 'none' }}
            aria-hidden={activeTab !== 'playground'}
          >
            <AIChatPlayground currentUser={currentUser} />
          </div>

        </main>
      </div>

      {/* ── #111 — Global Search Overlay ── */}
      <GlobalSearch
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={(tab) => {
          setActiveTab(tab as Tab);
          setSearchOpen(false);
        }}
      />

      {/* ── #112 — Onboarding Wizard ── */}
      {showOnboarding && (
        <OnboardingWizard
          onComplete={() => setShowOnboarding(false)}
          onNavigate={(tab) => {
            setActiveTab(tab as Tab);
            setSidebarOpen(false);
          }}
        />
      )}

      {globalError && (
        <div className="fixed inset-0 bg-brand-deep/90 backdrop-blur-md z-[9999] flex items-center justify-center p-4">
          <div className="glass-panel p-8 max-w-xl w-full rounded-3xl border border-brand-rose/30 bg-brand-dark/95 space-y-4 shadow-2xl relative text-left">
            <div className="flex items-center gap-3 text-brand-rose">
              <AlertTriangle size={26} className="animate-pulse shrink-0" />
              <h3 className="text-lg font-bold text-white font-sans uppercase tracking-wider">Uncaught System Exception</h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed font-sans">
              Aegis ETL has captured an uncaught system exception. Please copy the logs below to share with support:
            </p>
            <div className="p-4 rounded-xl bg-brand-rose/10 border border-brand-rose/20 text-brand-rose text-xs font-mono whitespace-pre-wrap break-all max-h-60 overflow-y-auto leading-normal select-text shadow-inner">
              {globalError}
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/5 font-sans">
              <button
                onClick={() => { localStorage.clear(); window.location.reload(); }}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-semibold transition-all active:scale-[0.98]"
              >
                Clear Cache & Reload
              </button>
              <button
                onClick={() => setGlobalError(null)}
                className="px-4 py-2.5 rounded-xl bg-brand-rose hover:bg-rose-600 text-brand-light text-xs font-semibold transition-all shadow-md shadow-rose-500/15 active:scale-[0.98]"
              >
                Dismiss Dialog
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default App;
