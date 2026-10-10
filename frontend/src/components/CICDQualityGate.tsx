import React, { useState, useEffect, useCallback } from 'react';
import {
  GitPullRequest, ShieldAlert, CheckCircle, XCircle,
  Copy, Check, RefreshCw, Terminal, Play, FileCode, Code
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';

interface PRRun {
  pr_number: number;
  pr_title: string;
  author: string;
  branch: string;
  status: 'PASSED' | 'BLOCKED' | 'WARNING';
  dqs_score: number;
  breaking_changes_count: number;
  assertions_evaluated: number;
  duration_sec: number;
  timestamp: string;
  block_reason?: string;
}

export const CICDQualityGate: React.FC = () => {
  const [runs, setRuns] = useState<PRRun[]>([]);
  const [yamlSnippet, setYamlSnippet] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [copiedYaml, setCopiedYaml] = useState(false);
  const [copiedComment, setCopiedComment] = useState(false);

  // PR Simulator Form
  const [simPRNumber, setSimPRNumber] = useState<number>(145);
  const [simPRTitle, setSimPRTitle] = useState('refactor: drop legacy user_fax_number');
  const [simAuthor, setSimAuthor] = useState('dev_sarah');
  const [simModel, setSimModel] = useState('mart_customers');
  const [simChange, setSimChange] = useState<'ADD_COLUMN' | 'DROP_COLUMN' | 'TYPE_CHANGE'>('DROP_COLUMN');
  const [simColumn, setSimColumn] = useState('user_fax_number');
  const [simResult, setSimResult] = useState<any | null>(null);
  const [simEvaluating, setSimEvaluating] = useState(false);

  const fetchRunsAndYaml = useCallback(async () => {
    try {
      setLoading(true);
      const token = apiService.getToken();
      const [runsRes, yamlRes] = await Promise.all([
        fetch(`${apiOrigin}/api/v1/cicd-gate/sample-runs`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${apiOrigin}/api/v1/cicd-gate/github-action-yaml`, { headers: { Authorization: `Bearer ${token}` } })
      ]);

      if (runsRes.ok) {
        const data = await runsRes.json();
        setRuns(data.runs || []);
      }
      if (yamlRes.ok) {
        const data = await yamlRes.json();
        setYamlSnippet(data.yaml_content || '');
      }
    } catch (err) {
      console.error('Error fetching CI/CD gate data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRunsAndYaml();
  }, [fetchRunsAndYaml]);

  const handleSimulatePR = async () => {
    try {
      setSimEvaluating(true);
      const token = apiService.getToken();
      const isBreaking = simChange === 'DROP_COLUMN' || simChange === 'TYPE_CHANGE';

      const res = await fetch(`${apiOrigin}/api/v1/cicd-gate/evaluate-pr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          pr_number: simPRNumber,
          pr_title: simPRTitle,
          author: simAuthor,
          modified_models: [simModel],
          schema_diffs: [
            {
              model: simModel,
              change: simChange,
              column: simColumn,
              type: 'VARCHAR',
              is_breaking: isBreaking
            }
          ],
          min_pass_score: 85.0
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSimResult(data);
        if (data.verdict === 'PASSED') {
          toast.success('PR Quality Gate Passed!');
        } else {
          toast.error('PR Quality Gate Blocked (Contract Violation)');
        }
      }
    } catch (err) {
      toast.error('Simulation failed');
    } finally {
      setSimEvaluating(false);
    }
  };

  const handleCopyYaml = () => {
    navigator.clipboard.writeText(yamlSnippet);
    setCopiedYaml(true);
    toast.success('GitHub Action YAML copied to clipboard');
    setTimeout(() => setCopiedYaml(false), 2000);
  };

  const handleCopyComment = () => {
    if (simResult?.github_markdown_comment) {
      navigator.clipboard.writeText(simResult.github_markdown_comment);
      setCopiedComment(true);
      toast.success('GitHub Markdown PR Comment copied');
      setTimeout(() => setCopiedComment(false), 2000);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* ── Glassmorphism toolbar ── */}
      <div className="bg-white/60 dark:bg-slate-900/60 backdrop-blur-lg rounded-2xl border border-slate-200/60 dark:border-slate-700/50 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/20 shrink-0">
              <GitPullRequest size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                CI/CD Quality Gate &amp; GitHub PR Bot
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automate pre-merge data quality verification, detect contract violations in dbt/SQL PRs, and post review comments.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={fetchRunsAndYaml}
              disabled={loading}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 shadow-sm transition whitespace-nowrap active:scale-95"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-emerald-500' : ''} />
              Refresh Gate Runs
            </button>
          </div>
        </div>
      </div>

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="kpi-card kpi-card-blue hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Evaluated PRs</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1 leading-none">184</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <GitPullRequest size={12} />
                <span>Pre-merge pull request runs</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center icon-glow-blue">
              <GitPullRequest size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-green hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Pre-Merge Pass Rate</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1 leading-none">92.4%</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 font-semibold">
                <CheckCircle size={12} />
                <span>Passed strict CI quality gate</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center icon-glow-green">
              <CheckCircle size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-red hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Breaking Catches</p>
              <p className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1 leading-none">14</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-rose-600 dark:text-rose-400 font-semibold">
                <ShieldAlert size={12} />
                <span>Blocked pre-production</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center icon-glow-red">
              <ShieldAlert size={18} />
            </div>
          </div>
        </div>

        <div className="kpi-card kpi-card-purple hover:shadow-md transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Avg Check Latency</p>
              <p className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1 leading-none">4.2s</p>
              <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <Terminal size={12} className="text-purple-500" />
                <span>Zero CI runner bottleneck</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center icon-glow-purple">
              <Terminal size={18} />
            </div>
          </div>
        </div>
      </div>

      {/* Recent PR Quality Gate Runs */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <GitPullRequest size={18} className="text-emerald-500" />
          Recent Pull Request Verification Logs
        </h3>

        <div className="overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">PR #</th>
                <th className="py-3 px-4">Pull Request Title</th>
                <th className="py-3 px-4">Author / Branch</th>
                <th className="py-3 px-4">DQS Quality Score</th>
                <th className="py-3 px-4">Execution Time</th>
                <th className="py-3 px-4 text-right">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {runs.map((r) => (
                <tr key={r.pr_number} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                    #{r.pr_number}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800 dark:text-slate-200">
                    <div>{r.pr_title}</div>
                    {r.block_reason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">{r.block_reason}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{r.author}</span> · <span className="font-mono text-[11px]">{r.branch}</span>
                  </td>
                  <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                    {r.dqs_score}%
                  </td>
                  <td className="py-3 px-4 text-slate-500">
                    {r.duration_sec}s
                  </td>
                  <td className="py-3 px-4 text-right">
                    {r.status === 'PASSED' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle size={10} /> PASSED
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                        <XCircle size={10} /> BLOCKED
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive PR Linter Simulator & GitHub Comment Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: PR Linter Simulator */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Play size={18} className="text-emerald-500" />
            Interactive PR Linter Simulator
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulate a developer opening a Pull Request with schema changes to test gate evaluation.
          </p>

          <div className="space-y-3 pt-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">PR Number</label>
                <input
                  type="number"
                  value={simPRNumber}
                  onChange={(e) => setSimPRNumber(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Author</label>
                <input
                  type="text"
                  value={simAuthor}
                  onChange={(e) => setSimAuthor(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">PR Title</label>
              <input
                type="text"
                value={simPRTitle}
                onChange={(e) => setSimPRTitle(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Model</label>
                <input
                  type="text"
                  value={simModel}
                  onChange={(e) => setSimModel(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Action</label>
                <select
                  value={simChange}
                  onChange={(e) => setSimChange(e.target.value as any)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="ADD_COLUMN">ADD_COLUMN (Safe)</option>
                  <option value="DROP_COLUMN">DROP_COLUMN (Breaking)</option>
                  <option value="TYPE_CHANGE">TYPE_CHANGE (Breaking)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Column</label>
                <input
                  type="text"
                  value={simColumn}
                  onChange={(e) => setSimColumn(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>

            <button
              onClick={handleSimulatePR}
              disabled={simEvaluating}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition flex items-center justify-center gap-2 mt-2"
            >
              <Play size={13} />
              {simEvaluating ? 'Evaluating Quality Gate...' : 'Run Pre-Merge Check'}
            </button>
          </div>
        </div>

        {/* Right: GitHub PR Comment Live Preview */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCode size={18} className="text-blue-500" />
              GitHub PR Markdown Comment Preview
            </h3>
            {simResult && (
              <button
                onClick={handleCopyComment}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 text-xs font-semibold"
              >
                {copiedComment ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                Copy Markdown
              </button>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-y-auto max-h-80 whitespace-pre-wrap leading-relaxed border border-slate-800">
            {simResult?.github_markdown_comment || (
              <div className="text-slate-500 py-12 text-center font-sans">
                Run the PR Linter Simulator to preview the synthesized GitHub review comment.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* GitHub Actions YAML Config */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/60 dark:border-slate-800/80 rounded-xl p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Code size={18} className="text-purple-500" />
            GitHub Actions Workflow Snippet (.github/workflows/dequa_ci.yml)
          </h3>
          <button
            onClick={handleCopyYaml}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition"
          >
            {copiedYaml ? <Check size={13} /> : <Copy size={13} />}
            Copy Workflow YAML
          </button>
        </div>

        <pre className="p-4 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto border border-slate-800">
          {yamlSnippet}
        </pre>
      </div>
    </div>
  );
};
