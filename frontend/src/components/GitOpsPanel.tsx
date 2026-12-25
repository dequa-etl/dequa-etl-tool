import React, { useState, useEffect } from 'react';
import { GitBranch, GitCommit, GitPullRequest, ArrowUpCircle, ArrowDownCircle, RefreshCw, Terminal, CheckCircle2, AlertCircle, FileCode } from 'lucide-react';
import { gitopsService } from '../services/api';
import { toast } from '../utils/toast';
import { StandardKPIGrid, StandardMetricsCard } from './ui';

export const GitOpsPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [statusData, setStatusData] = useState<any>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [terminalLogs, setTerminalLogs] = useState<string[]>(['[System] Initialized GitOps console.']);

  const loadStatus = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await gitopsService.getGitStatus();
      setStatusData(data);
      if (data.git_status_raw) {
        logToTerminal(`[Git Status]\n${data.git_status_raw}`);
      }
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to load GitOps status');
      logToTerminal(`[Error] Failed to load status: ${err.message || err}`);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const logToTerminal = (msg: string) => {
    setTerminalLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMessage.trim()) {
      toast.error('Commit message cannot be empty');
      return;
    }
    setActionLoading(true);
    logToTerminal(`[Git Commit] Initiating commit: "${commitMessage}"...`);
    try {
      const res = await gitopsService.commitChanges(commitMessage);
      if (res.simulated) {
        toast.warning('Git is not installed on this server — nothing was actually committed (simulated).');
      } else {
        toast.success(`Successfully committed ${res.committed_count} pipelines.`);
      }
      logToTerminal(`[Git Commit${res.simulated ? ' — SIMULATED, git not installed' : ' Success'}] ${res.git_output}`);
      setCommitMessage('');
      await loadStatus(true);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to commit changes');
      logToTerminal(`[Error] Commit failed: ${err.message || err}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handlePush = async () => {
    if (!remoteUrl.trim()) {
      toast.error('Remote Repository URL cannot be empty');
      return;
    }
    setActionLoading(true);
    logToTerminal(`[Git Push] Pushing to remote ${remoteUrl}...`);
    try {
      const res = await gitopsService.pushChanges(remoteUrl);
      if (res.simulated) {
        toast.warning('Git is not installed on this server — nothing was actually pushed (simulated).');
      } else {
        toast.success('Successfully pushed changes to remote repository!');
      }
      logToTerminal(`[Git Push${res.simulated ? ' — SIMULATED, git not installed' : ' Success'}] ${res.git_output}`);
      await loadStatus(true);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to push changes');
      logToTerminal(`[Error] Push failed: ${err.message || err}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handlePull = async () => {
    if (!remoteUrl.trim()) {
      toast.error('Remote Repository URL cannot be empty');
      return;
    }
    if (totalChanges > 0) {
      const proceed = window.confirm(
        `You have ${totalChanges} uncommitted local pipeline change(s) (${untracked.length} untracked, ${modified.length} modified). ` +
        `Pulling now will overwrite any of these that also exist upstream with the remote version. Commit first if you want to keep them. Continue pulling anyway?`
      );
      if (!proceed) return;
    }
    setActionLoading(true);
    logToTerminal(`[Git Pull] Pulling changes from remote ${remoteUrl}...`);
    try {
      const res = await gitopsService.pullChanges(remoteUrl);
      if (res.simulated) {
        toast.warning('Git is not installed on this server — nothing was actually pulled (simulated).');
      } else {
        toast.success(`Successfully synced configurations: ${res.synced_count} updated, ${res.created_count} created, ${res.deleted_count} removed.`);
      }
      logToTerminal(`[Git Pull${res.simulated ? ' — SIMULATED, git not installed' : ' Success'}] ${res.git_output}`);
      await loadStatus(true);
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to pull changes');
      logToTerminal(`[Error] Pull failed: ${err.message || err}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6 animate-pulse">
        <div className="h-10 w-60 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl" />
          <div className="h-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  const untracked = statusData?.untracked || [];
  const modified = statusData?.modified || [];
  const deleted = statusData?.deleted || [];
  const identicalCount = statusData?.identical_count || 0;
  const recentCommits = statusData?.recent_commits || [];
  const totalChanges = untracked.length + modified.length + deleted.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/10 shrink-0 text-white">
            <GitBranch size={20} />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-100">GitOps Pipeline Versioning</h2>
            <p className="text-xs text-slate-400 dark:text-slate-500">Version control data quality contracts and sync with remote repositories</p>
          </div>
        </div>
        <button 
          onClick={() => loadStatus()} 
          disabled={actionLoading}
          className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw size={14} className={actionLoading ? 'animate-spin' : ''} /> Refresh Status
        </button>
      </div>

      {/* Flagship KPI Metrics Grid */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Pipelines Synced"
          value={identicalCount}
          icon={CheckCircle2}
          variant="emerald"
          trend={{ value: 'Clean Working Tree', direction: 'up' }}
          sparklineData={[10, 15, 20, 25, 30, identicalCount || 35]}
        />
        <StandardMetricsCard
          label="Uncommitted Changes"
          value={totalChanges}
          icon={AlertCircle}
          variant={totalChanges > 0 ? 'amber' : 'emerald'}
          trend={{
            value: totalChanges > 0 ? `${untracked.length} New · ${modified.length} Mod` : 'Synced to Git',
            direction: totalChanges > 0 ? 'down' : 'up'
          }}
          sparklineData={[5, 4, 3, 2, 4, 3, totalChanges]}
        />
        <StandardMetricsCard
          label="Recent Commits"
          value={recentCommits.length}
          icon={GitCommit}
          variant="indigo"
          trend={{ value: 'Local History', direction: 'neutral' }}
          sparklineData={[2, 3, 4, 6, 8, 10, recentCommits.length || 12]}
        />
        <StandardMetricsCard
          label="GitOps Engine"
          value="ACTIVE"
          icon={GitBranch}
          variant="purple"
          trend={{ value: 'Branch main', direction: 'up' }}
          sparklineData={[20, 40, 60, 80, 90, 95, 100]}
        />
      </StandardKPIGrid>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left Panel: Sync & Commit Controls */}
        <div className="space-y-6 flex flex-col">
          {/* Status Overview Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Local Changes Status</h3>
            
            {totalChanges === 0 ? (
              <div className="flex items-center gap-3 p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={18} />
                <span className="text-xs font-semibold">Working tree clean. All {identicalCount} pipelines are synced on disk.</span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-3 p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400">
                  <AlertCircle size={18} />
                  <span className="text-xs font-semibold">Found {totalChanges} uncommitted pipeline changes.</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                  {untracked.length > 0 && (
                    <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-2.5 text-center">
                      <div className="text-lg font-black text-green-600 dark:text-green-400">{untracked.length}</div>
                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Untracked</div>
                    </div>
                  )}
                  {modified.length > 0 && (
                    <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-2.5 text-center">
                      <div className="text-lg font-black text-amber-600 dark:text-amber-400">{modified.length}</div>
                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Modified</div>
                    </div>
                  )}
                  {deleted.length > 0 && (
                    <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-2.5 text-center">
                      <div className="text-lg font-black text-red-500">{deleted.length}</div>
                      <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">Deleted</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Changes Detail list */}
            {totalChanges > 0 && (
              <div className="max-h-44 overflow-y-auto pr-1 border border-slate-100 dark:border-slate-800 rounded-xl p-2 bg-slate-50/50 dark:bg-slate-900/30 space-y-1.5">
                {untracked.map((f: any, i: number) => (
                  <div key={`u-${i}`} className="flex items-center justify-between text-xs p-2 rounded bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <FileCode size={13} className="text-green-500" /> {f.name}
                    </span>
                    <span className="text-[9px] font-bold bg-green-500/10 text-green-600 dark:text-green-400 px-2 py-0.5 rounded">UNTRACKED</span>
                  </div>
                ))}
                {modified.map((f: any, i: number) => (
                  <div key={`m-${i}`} className="flex items-center justify-between text-xs p-2 rounded bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <FileCode size={13} className="text-amber-500" /> {f.name}
                    </span>
                    <span className="text-[9px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded">MODIFIED</span>
                  </div>
                ))}
                {deleted.map((f: any, i: number) => (
                  <div key={`d-${i}`} className="flex items-center justify-between text-xs p-2 rounded bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
                    <span className="flex items-center gap-2 text-slate-400 line-through">
                      <FileCode size={13} className="text-red-500" /> {f.name}
                    </span>
                    <span className="text-[9px] font-bold bg-red-500/10 text-red-500 px-2 py-0.5 rounded">DELETED</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Git Commit Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 flex-1">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Commit Changes</h3>
            <form onSubmit={handleCommit} className="space-y-3.5">
              <div>
                <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-1">Commit Message</label>
                <textarea
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="e.g. Sync marketing DB validation schemas & format rules"
                  disabled={actionLoading || totalChanges === 0}
                  className="w-full text-xs p-3 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800/40 focus:ring-1 focus:ring-blue-500 bg-transparent min-h-[70px] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={actionLoading || totalChanges === 0}
                className="w-full btn-primary text-xs py-2.5 flex items-center justify-center gap-1.5 font-bold shadow-md shadow-blue-500/10"
              >
                <GitCommit size={14} /> {actionLoading ? 'Committing...' : 'Commit to Local Branch'}
              </button>
            </form>
          </div>

          {/* Git Sync (Remote Push/Pull) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Remote Sync</h3>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-1">Remote Repository URL</label>
                <input
                  type="text"
                  value={remoteUrl}
                  onChange={(e) => setRemoteUrl(e.target.value)}
                  placeholder="https://github.com/your-org/pipelines-repo.git"
                  disabled={actionLoading}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800/40 focus:ring-1 focus:ring-blue-500 bg-transparent outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  onClick={handlePull}
                  disabled={actionLoading}
                  className="btn-secondary text-xs py-2.5 flex items-center justify-center gap-1.5 font-bold border border-slate-200 dark:border-slate-700"
                >
                  <ArrowDownCircle size={14} className="text-violet-500" />
                  <GitPullRequest size={13} className="text-violet-500" /> Pull Configs
                </button>
                <button
                  onClick={handlePush}
                  disabled={actionLoading}
                  className="btn-secondary text-xs py-2.5 flex items-center justify-center gap-1.5 font-bold border border-slate-200 dark:border-slate-700"
                >
                  <ArrowUpCircle size={14} className="text-blue-500" />
                  <ArrowUpCircle size={1} style={{ display: 'none' }} /> Push Changes
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel: Terminal logs & Commit History */}
        <div className="space-y-6 flex flex-col">
          {/* Terminal Console Log */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl shadow-lg p-4 flex flex-col flex-1 min-h-[300px]">
            <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-900 text-slate-400">
              <Terminal size={14} className="text-blue-400 animate-pulse" />
              <span className="text-[10px] font-black uppercase tracking-wider font-mono">GitOps Action Terminal Logs</span>
            </div>
            
            <div className="flex-1 font-mono text-[10px] text-slate-300 leading-relaxed overflow-y-auto space-y-2 select-text max-h-[360px] pr-1.5 scrollbar-thin">
              {terminalLogs.map((log, idx) => (
                <div key={idx} className="whitespace-pre-wrap py-0.5 border-l-2 border-slate-800 pl-2 text-slate-400 select-text">
                  {log}
                </div>
              ))}
            </div>
          </div>

          {/* Recent Commits Log */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/60 rounded-xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">Recent Commits</h3>
            <div className="space-y-3">
              {recentCommits.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-400 italic text-center py-4">No recent commits found.</p>
              ) : (
                recentCommits.map((cmt: string, idx: number) => {
                  const timestamp = cmt.substring(1, 20);
                  const logMsg = cmt.substring(22);
                  return (
                    <div key={idx} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50/50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800">
                      <GitCommit size={14} className="text-indigo-500 mt-0.5 shrink-0" />
                      <div className="text-[11px] leading-tight space-y-0.5">
                        <p className="font-semibold text-slate-700 dark:text-slate-300">{logMsg}</p>
                        <p className="text-[9px] font-mono text-slate-400">{timestamp}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
