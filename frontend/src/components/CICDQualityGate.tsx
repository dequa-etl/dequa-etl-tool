import React, { useState, useEffect, useCallback } from 'react';
import {
  GitPullRequest, ShieldAlert, CheckCircle, XCircle,
  Copy, Check, RefreshCw, Terminal, Play, FileCode, Code
} from 'lucide-react';
import { apiService, apiOrigin } from '../services/api';
import { toast } from '../utils/toast';
import { StandardPageHeader } from './ui/StandardPageHeader';
import { StandardKPIGrid } from './ui/StandardKPIGrid';
import { StandardMetricsCard } from './ui/StandardMetricsCard';
import { StandardBadge } from './ui/StandardBadge';
import { StandardTable, ColumnDef } from './ui/StandardTable';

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
      <StandardPageHeader
        title="CI/CD Quality Gate & GitHub PR Bot"
        subtitle="Automate pre-merge data quality verification, detect contract violations in dbt/SQL PRs, and post review comments."
        breadcrumbs={[
          { label: 'Quality Studio' },
          { label: 'CI/CD Gate', active: true }
        ]}
        badge={{ text: 'GitOps Ready', variant: 'success' }}
        primaryAction={{
          label: 'Refresh Gate Runs',
          icon: <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />,
          onClick: fetchRunsAndYaml
        }}
      />

      {/* ── 4 Flagship KPI Stat Cards ── */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="Evaluated PRs"
          value="184"
          subtext="Pre-merge pull request runs"
          icon={<GitPullRequest size={20} />}
          variant="info"
        />
        <StandardMetricsCard
          label="Pre-Merge Pass Rate"
          value="92.4%"
          subtext="Passed strict CI quality gate"
          icon={<CheckCircle size={20} />}
          variant="success"
        />
        <StandardMetricsCard
          label="Breaking Catches"
          value="14"
          subtext="Blocked pre-production"
          icon={<ShieldAlert size={20} />}
          variant="failure"
        />
        <StandardMetricsCard
          label="Avg Check Latency"
          value="4.2s"
          subtext="Zero CI runner bottleneck"
          icon={<Terminal size={20} />}
          variant="neutral"
        />
      </StandardKPIGrid>

      {/* Recent PR Quality Gate Runs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <GitPullRequest size={18} className="text-emerald-500" />
          Recent Pull Request Verification Logs
        </h3>

        <StandardTable
          columns={[
            {
              key: 'pr_number',
              header: 'PR #',
              render: (r: PRRun) => <span className="font-mono font-bold text-slate-900 dark:text-white">#{r.pr_number}</span>
            },
            {
              key: 'pr_title',
              header: 'Pull Request Title',
              render: (r: PRRun) => (
                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-200">{r.pr_title}</div>
                  {r.block_reason && (
                    <div className="text-xs text-rose-600 dark:text-rose-400 mt-0.5">{r.block_reason}</div>
                  )}
                </div>
              )
            },
            {
              key: 'author',
              header: 'Author / Branch',
              render: (r: PRRun) => (
                <div className="text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{r.author}</span> · <span className="font-mono text-xs">{r.branch}</span>
                </div>
              )
            },
            {
              key: 'dqs_score',
              header: 'DQS Quality Score',
              render: (r: PRRun) => <span className="font-bold text-slate-900 dark:text-white">{r.dqs_score}%</span>
            },
            {
              key: 'duration_sec',
              header: 'Execution Time',
              render: (r: PRRun) => <span className="text-slate-500">{r.duration_sec}s</span>
            },
            {
              key: 'status',
              header: 'Verdict',
              align: 'right',
              render: (r: PRRun) => r.status === 'PASSED' ? (
                <StandardBadge variant="success" dot>
                  PASSED
                </StandardBadge>
              ) : (
                <StandardBadge variant="failure" dot>
                  BLOCKED
                </StandardBadge>
              )
            }
          ]}
          data={runs}
          keyExtractor={(r: PRRun) => r.pr_number}
          searchable
          searchPlaceholder="Search pull requests…"
        />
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
