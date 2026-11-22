import React, { useState, useEffect } from 'react';
import {
  Key, Copy, Check, ExternalLink, Code2,
  Terminal, Shield, Database, BookOpen, Cpu, Server, ShieldCheck, Activity
} from 'lucide-react';
import { toast } from '../utils/toast';
import { apiOrigin } from '../services/api';
import { StandardPageHeader } from './ui/StandardPageHeader';
import { StandardKPIGrid, StandardMetricsCard, StandardTable, ColumnDef } from './ui';

interface DeveloperPortalProps {
  currentUser?: any;
}

export const DeveloperPortal: React.FC<DeveloperPortalProps> = () => {
  const [token, setToken] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);
  const [activeCodeTab, setActiveCodeTab] = useState<'databricks' | 'snowflake' | 'boomi'>('databricks');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    const activeToken = localStorage.getItem('dequa_token') || '';
    setToken(activeToken);
  }, []);

  const handleCopyToken = () => {
    if (!token) return;
    navigator.clipboard.writeText(token);
    setCopiedToken(true);
    toast.success('Token Copied', 'Dequa JWT token has been copied to your clipboard.');
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleCopyCode = (codeText: string) => {
    navigator.clipboard.writeText(codeText);
    setCopiedCode(true);
    toast.success('Snippet Copied', 'Integration snippet copied to your clipboard.');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const CODE_TEMPLATES = {
    databricks: `import requests
import json

# Configuration
DEQUA_API_URL = "${apiOrigin}/api/v1"
PIPELINE_ID = 1  # Replace with your Dequa Pipeline ID
JWT_TOKEN = "${token ? token.substring(0, 15) + '...' : '<your-jwt-token>'}"

# Trigger Dequa Validation Check
headers = {
    "Authorization": f"Bearer {JWT_TOKEN}",
    "Content-Type": "application/json"
}

print(f"Triggering Dequa validation pipeline {PIPELINE_ID}...")
response = requests.post(f"{DEQUA_API_URL}/pipelines/{PIPELINE_ID}/run", headers=headers)

if response.status_code == 200:
    run_details = response.json()
    print("Dequa validation started successfully!")
    print(f"Run ID: {run_details.get('run_id')}")
else:
    raise RuntimeError(f"Dequa validation failed to trigger: {response.text}")`,

    snowflake: `-- 1. Define External Function calling the Dequa Gateway
CREATE OR REPLACE SECURE EXTERNAL FUNCTION dequa_validate_pipeline(pipeline_id INT)
RETURNS VARIANT
API_INTEGRATION = dequa_api_integration
AS 'https://your-dequa-gateway/api/v1/pipelines/run';

-- 2. Define Snowflake Task to trigger validation after loading data
CREATE OR REPLACE TASK trigger_dequa_validation
WAREHOUSE = my_warehouse
SCHEDULE = 'USING CRON 0 2 * * * UTC' -- Daily at 2 AM
AS
SELECT dequa_validate_pipeline(1); -- Execute Dequa pipeline ID 1`,

    boomi: `HTTP Method: POST
Endpoint: ${apiOrigin}/api/v1/pipelines/{pipeline_id}/run

Headers:
  Authorization: Bearer <your-jwt-token>
  Content-Type: application/json

Request Body:
  {}  (Empty JSON Object)`
  };

  return (
    <div className="space-y-8 font-sans pb-12">
      <StandardPageHeader
        title="Developer & API Portal"
        subtitle="Manage programmatic credentials, copy SDK snippets, and explore REST endpoints for enterprise orchestration."
        breadcrumbs={[
          { label: 'Platform Settings' },
          { label: 'Developer Portal', active: true }
        ]}
        badge={{ text: 'v1.4 Enterprise API', variant: 'info' }}
        primaryAction={{
          label: 'API Swagger Reference',
          icon: <ExternalLink size={15} />,
          onClick: () => window.open(`${apiOrigin}/docs`, '_blank')
        }}
      />

      {/* Flagship KPI Metrics Grid */}
      <StandardKPIGrid columns={4}>
        <StandardMetricsCard
          label="API Status"
          value="ONLINE"
          icon={Server}
          variant="emerald"
          trend={{ value: 'HTTP 200 OK', direction: 'up' }}
          sparklineData={[98, 99, 99.5, 99.9, 100, 100, 100]}
        />
        <StandardMetricsCard
          label="Active Session"
          value="24h JWT"
          icon={ShieldCheck}
          variant="indigo"
          trend={{ value: 'Cryptographic Valid', direction: 'up' }}
          sparklineData={[18, 20, 22, 23, 24, 24, 24]}
        />
        <StandardMetricsCard
          label="SDK Formats"
          value="4 Runtimes"
          icon={Terminal}
          variant="cyan"
          trend={{ value: 'cURL, Python, SQL, Boomi', direction: 'neutral' }}
          sparklineData={[1, 2, 3, 3, 4, 4, 4]}
        />
        <StandardMetricsCard
          label="Gateway Latency"
          value="14ms"
          icon={Activity}
          variant="purple"
          trend={{ value: 'Global Edge', direction: 'up' }}
          sparklineData={[22, 19, 17, 16, 15, 14, 14]}
        />
      </StandardKPIGrid>

      {/* 1. Token Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
          <Key className="text-indigo-500" size={18} />
          Active Session Authentication Token
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
          Use this temporary JWT Bearer token to authorize HTTP API requests from Databricks, Boomi, or local scripts.
        </p>

        <div className="space-y-4">
          <div className="relative">
            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide block mb-1.5">
              JWT Bearer Token (Expires in 24 hours)
            </label>
            <div className="flex gap-2">
              <textarea
                readOnly
                value={token || 'No active session token found. Please sign in.'}
                rows={3}
                className="w-full text-xs font-mono bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-slate-600 dark:text-slate-300 focus:outline-none resize-none"
              />
              <button
                type="button"
                onClick={handleCopyToken}
                disabled={!token}
                className="flex flex-col items-center justify-center gap-1.5 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300 transition-colors shrink-0 disabled:opacity-50"
              >
                {copiedToken ? <Check className="text-emerald-500" size={16} /> : <Copy size={16} />}
                <span className="text-[10px] font-bold">{copiedToken ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 rounded-xl p-3 flex gap-2.5 text-xs text-blue-700 dark:text-blue-400">
            <Shield size={14} className="shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block mb-0.5">Persistent API Keys:</span>
              Alternative: You can set a secure persistent key in your environment file (<code className="font-mono bg-blue-100/50 dark:bg-blue-900/40 px-1 rounded">DEQUA_API_KEY</code>) and authenticate using the HTTP header <code className="font-mono bg-blue-100/50 dark:bg-blue-900/40 px-1 rounded">X-API-Key</code>.
            </div>
          </div>
        </div>
      </div>

      {/* 2. Integration Templates */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
          <Code2 className="text-emerald-500" size={18} />
          Workflow Integration Code Templates
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
          Copy templates to execute Dequa validation runs inside your existing scheduled ETL jobs.
        </p>

        {/* Tab Selection */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 mb-4 gap-1.5">
          {[
            { id: 'databricks', label: 'Databricks (Python)', icon: Cpu },
            { id: 'snowflake', label: 'Snowflake (Tasks)', icon: Database },
            { id: 'boomi', label: 'Dell Boomi (REST API)', icon: Terminal }
          ].map(t => {
            const Icon = t.icon;
            const active = activeCodeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveCodeTab(t.id as any)}
                className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold border-b-2 transition-all -mb-px ${active ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-bold' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
              >
                <Icon size={13} />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Code display */}
        <div className="relative">
          <pre className="text-[11px] font-mono bg-slate-900 text-slate-200 rounded-xl p-4 overflow-x-auto leading-relaxed max-h-[320px] whitespace-pre-wrap">
            {CODE_TEMPLATES[activeCodeTab]}
          </pre>
          <button
            onClick={() => handleCopyCode(CODE_TEMPLATES[activeCodeTab])}
            className="absolute top-2.5 right-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg p-2 transition-colors border border-slate-700 flex items-center gap-1.5 text-[10px] font-bold"
          >
            {copiedCode ? <Check className="text-emerald-400" size={12} /> : <Copy size={12} />}
            {copiedCode ? 'Copied!' : 'Copy Code'}
          </button>
        </div>
      </div>

      {/* 3. API Registry Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-1.5">
              <BookOpen className="text-blue-500" size={18} />
              Core REST Endpoints
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Query or trigger pipelines using standard HTTP REST requests.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={`${apiOrigin}/docs`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              Interactive Swagger docs
              <ExternalLink size={12} />
            </a>
            <span className="w-1.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700" />
            <a
              href={`${apiOrigin}/redoc`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              ReDoc documentation
              <ExternalLink size={12} />
            </a>
          </div>
        </div>

        <StandardTable
          columns={[
            {
              key: 'method',
              header: 'Method',
              width: '120px',
              render: (ep: any) => <span className={`font-mono font-bold ${ep.color}`}>{ep.method}</span>
            },
            {
              key: 'path',
              header: 'Path',
              render: (ep: any) => <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">{ep.path}</span>
            },
            {
              key: 'desc',
              header: 'Description',
              render: (ep: any) => <span className="text-slate-600 dark:text-slate-300 leading-normal">{ep.desc}</span>
            }
          ]}
          data={[
            { method: 'POST', color: 'text-emerald-600 dark:text-emerald-400', path: '/auth/login', desc: 'Authenticate user and retrieve temporary JWT bearer token.' },
            { method: 'POST', color: 'text-emerald-600 dark:text-emerald-400', path: '/pipelines/{pipeline_id}/run', desc: 'Run validation pipeline immediately as a background task.' },
            { method: 'GET', color: 'text-blue-600 dark:text-blue-400', path: '/pipelines/{pipeline_id}/history', desc: 'Fetch run logs, assertion outputs, and Z-score status for a specific pipeline.' },
            { method: 'GET', color: 'text-blue-600 dark:text-blue-400', path: '/system/health', desc: 'Retrieve local service health, database status, and system capacity indicators.' }
          ]}
          keyExtractor={(_, i) => i}
          searchable
          searchPlaceholder="Search endpoints by path or method…"
        />
      </div>
    </div>
  );
};
