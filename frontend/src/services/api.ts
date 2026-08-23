export const apiOrigin = (
  import.meta.env.VITE_API_URL || 
  (['5173', '5174'].includes(window.location.port) 
    ? 'http://localhost:8000' 
    : `${window.location.protocol}//${window.location.host}`)
) as string;
const _apiOrigin = apiOrigin;
const BASE_API_URL = `${_apiOrigin}/api/v1`;
const BASE_WS_URL = `${_apiOrigin.replace(/^http/, 'ws')}/api/v1`;

// High-fidelity local state for simulated mode fallback
let mockPipelines = [
  {
    id: 1,
    name: "Sales Source to Destination Reconciliation",
    description: "Validates sales figures between Source landing and Destination aggregations",
    source_conn_id: 1,
    target_conn_id: 2,
    source_table: "BRONZE_SALES",
    target_table: "GOLD_SALES_AGG",
    key_columns: ["id"],
    compare_columns: [{"source": "amount", "target": "total_amount"}, "date"],
    tenant_id: 1,
    status: "active",
    is_scheduled: false,
    schedule_interval: null,
    folder: "Finance"
  },
  {
    id: 2,
    name: "Customer Silver Master Sync",
    description: "Reconciles Oracle ERP customers against BigQuery marketing logs",
    source_conn_id: 3,
    target_conn_id: 4,
    source_table: "ERP_CUSTOMERS",
    target_table: "BQ_MARKETING_USERS",
    key_columns: ["email"],
    compare_columns: ["first_name", "last_name", "country"],
    tenant_id: 1,
    status: "active",
    is_scheduled: false,
    schedule_interval: null,
    folder: "Marketing"
  }
];

let mockConnections = [
  { id: 1, name: "SQLite Source", db_type: "sqlite", connection_details: { host: "localhost" }, tenant_id: 1 },
  { id: 2, name: "SQLite Destination", db_type: "sqlite", connection_details: { host: "localhost" }, tenant_id: 1 },
  { id: 3, name: "Oracle Ingestion ERP", db_type: "oracle", connection_details: { host: "oracle-db.internal" }, tenant_id: 1 },
  { id: 4, name: "Snowflake Marketing Lake", db_type: "snowflake", connection_details: { host: "snowflake.com" }, tenant_id: 1 },
  { id: 5, name: "MySQL Customer Relational", db_type: "mysql", connection_details: { host: "mysql-prod.internal", username: "read_only" }, tenant_id: 1 },
  { id: 6, name: "BigQuery AdTech Analytics", db_type: "bigquery", connection_details: { database: "bq-analytics-prod" }, tenant_id: 1 },
  { id: 7, name: "Databricks Spark Cluster", db_type: "databricks", connection_details: { host: "adb-12345.databricks.com", database: "hive_metastore" }, tenant_id: 1 },
  { id: 8, name: "Azure Synapse Data Warehouse", db_type: "azure_synapse", connection_details: { host: "synapse-workspace.database.windows.net", database: "dw_prod" }, tenant_id: 1 },
  { id: 9, name: "dbt Core local models", db_type: "dbt", connection_details: { database: "dbt_project.db" }, tenant_id: 1 }
];

const getRelativeISOString = (daysAgo: number, hourOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(d.getHours() - hourOffset);
  return d.toISOString();
};

let mockJobs = [
  {
    id: 101,
    pipeline_id: 1,
    status: "failed",
    started_at: getRelativeISOString(2, 3),
    completed_at: getRelativeISOString(2, 2.9),
    tenant_id: 1,
    ai_root_cause_analysis: `### 🔍 AI Root Cause Diagnosis
Based on an automated review of the ETL execution logs and data discrepancies, the AI Agent has isolated the root cause.

#### 1. Orphan Rows / Dropped Inserts
The reconciliation run identifies that rows exist in the Source table but are entirely missing from the Target table.
- **Probable Cause:** The downstream ingestion pipeline is using an inner join filter or experiencing silently handled write timeouts, causing a subset of source writes to be aborted.
- **Recommendation:** Verify the ETL task logic responsible for inserting into the Target table. Inspect database transaction timeouts and look for dropped rows in the pipeline's dead-letter queue.

#### 2. Value Inconsistencies / Precision Mismatch
Detailed row-level analysis detected specific data mismatches on compared columns (e.g. Sales amounts do not align between Bronze and Gold layers).
- **Probable Cause:** A downstream aggregation query or calculation step is applying an incorrect multiplication factor, rounding precision threshold, or currency exchange formula.
- **Recommendation:** Inspect the PySpark SQL aggregate logic. Ensure that double-precision decimals are used instead of floats, and confirm that timezone alignments or timestamp casting isn't filtering row aggregates differently.

#### 🛠️ AI Remediation Action Plan
1. Run \`SELECT id, amount FROM BRONZE_SALES EXCEPT SELECT id, total_amount FROM GOLD_SALES_AGG;\` to pinpoint exact mismatched records.
2. Adjust downstream Spark job partitioning size to prevent parallel thread write collisions.
3. Validate the ETL trigger scheduling sequence to ensure upstream Bronze pipelines complete before Gold aggregations start.`,
    results: [
      { metric_name: "schema_columns_count", source_value: "3", target_value: "3", is_anomaly: false },
      { metric_name: "row_count", source_value: "4", target_value: "3", is_anomaly: true },
      { metric_name: "missing_in_target_row_count", source_value: "1", target_value: "0", is_anomaly: true },
      { metric_name: "mismatch_amount_vs_total_amount", source_value: "Matches", target_value: "1 mismatches", is_anomaly: true },
      { metric_name: "source_col_amount_min", source_value: "1200", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_max", source_value: "9500", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_distinct", source_value: "5", target_value: "N/A", is_anomaly: false },
      { metric_name: "target_col_total_amount_min", source_value: "N/A", target_value: "1200", is_anomaly: false },
      { metric_name: "target_col_total_amount_max", source_value: "N/A", target_value: "9500", is_anomaly: false },
      { metric_name: "target_col_total_amount_distinct", source_value: "N/A", target_value: "4", is_anomaly: false },
    ],
    step_log: [
      { step: "Initializing connection & schema check", timestamp: getRelativeISOString(2, 3) },
      { step: "Executing schema validation", timestamp: getRelativeISOString(2, 2.98) },
      { step: "Executing row count reconciliation", timestamp: getRelativeISOString(2, 2.96) },
      { step: "Performing key column quality checks", timestamp: getRelativeISOString(2, 2.94) },
      { step: "Reconciling column aggregates", timestamp: getRelativeISOString(2, 2.92) },
      { step: "Running row-level comparison & diagnostics", timestamp: getRelativeISOString(2, 2.91) },
      { step: "Failed", timestamp: getRelativeISOString(2, 2.9) }
    ]
  },
  {
    id: 103,
    pipeline_id: 1,
    status: "passed",
    started_at: getRelativeISOString(3, 1),
    completed_at: getRelativeISOString(3, 0.9),
    tenant_id: 1,
    ai_root_cause_analysis: null,
    results: [
      { metric_name: "schema_columns_count", source_value: "3", target_value: "3", is_anomaly: false },
      { metric_name: "row_count", source_value: "5", target_value: "5", is_anomaly: false },
      { metric_name: "source_col_amount_min", source_value: "1000", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_max", source_value: "8000", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_distinct", source_value: "5", target_value: "N/A", is_anomaly: false },
      { metric_name: "target_col_total_amount_min", source_value: "N/A", target_value: "1000", is_anomaly: false },
      { metric_name: "target_col_total_amount_max", source_value: "N/A", target_value: "8000", is_anomaly: false },
      { metric_name: "target_col_total_amount_distinct", source_value: "N/A", target_value: "5", is_anomaly: false },
    ],
    step_log: [
      { step: "Initializing connection & schema check", timestamp: getRelativeISOString(3, 1) },
      { step: "Executing schema validation", timestamp: getRelativeISOString(3, 0.98) },
      { step: "Executing row count reconciliation", timestamp: getRelativeISOString(3, 0.96) },
      { step: "Performing key column quality checks", timestamp: getRelativeISOString(3, 0.94) },
      { step: "Reconciling column aggregates", timestamp: getRelativeISOString(3, 0.92) },
      { step: "Running row-level comparison & diagnostics", timestamp: getRelativeISOString(3, 0.91) },
      { step: "Completed", timestamp: getRelativeISOString(3, 0.9) }
    ]
  },
  {
    id: 104,
    pipeline_id: 1,
    status: "passed",
    started_at: getRelativeISOString(4, 2),
    completed_at: getRelativeISOString(4, 1.9),
    tenant_id: 1,
    ai_root_cause_analysis: null,
    results: [
      { metric_name: "schema_columns_count", source_value: "3", target_value: "3", is_anomaly: false },
      { metric_name: "row_count", source_value: "6", target_value: "6", is_anomaly: false },
      { metric_name: "source_col_amount_min", source_value: "950", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_max", source_value: "7500", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_distinct", source_value: "6", target_value: "N/A", is_anomaly: false },
      { metric_name: "target_col_total_amount_min", source_value: "N/A", target_value: "950", is_anomaly: false },
      { metric_name: "target_col_total_amount_max", source_value: "N/A", target_value: "7500", is_anomaly: false },
      { metric_name: "target_col_total_amount_distinct", source_value: "N/A", target_value: "6", is_anomaly: false },
    ],
    step_log: [
      { step: "Initializing connection & schema check", timestamp: getRelativeISOString(4, 2) },
      { step: "Executing schema validation", timestamp: getRelativeISOString(4, 1.98) },
      { step: "Executing row count reconciliation", timestamp: getRelativeISOString(4, 1.96) },
      { step: "Performing key column quality checks", timestamp: getRelativeISOString(4, 1.94) },
      { step: "Reconciling column aggregates", timestamp: getRelativeISOString(4, 1.92) },
      { step: "Running row-level comparison & diagnostics", timestamp: getRelativeISOString(4, 1.91) },
      { step: "Completed", timestamp: getRelativeISOString(4, 1.9) }
    ]
  },
  {
    id: 105,
    pipeline_id: 1,
    status: "passed",
    started_at: getRelativeISOString(5, 4),
    completed_at: getRelativeISOString(5, 3.9),
    tenant_id: 1,
    ai_root_cause_analysis: null,
    results: [
      { metric_name: "schema_columns_count", source_value: "3", target_value: "3", is_anomaly: false },
      { metric_name: "row_count", source_value: "6", target_value: "6", is_anomaly: false },
      { metric_name: "source_col_amount_min", source_value: "900", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_max", source_value: "7000", target_value: "N/A", is_anomaly: false },
      { metric_name: "source_col_amount_distinct", source_value: "6", target_value: "N/A", is_anomaly: false },
      { metric_name: "target_col_total_amount_min", source_value: "N/A", target_value: "900", is_anomaly: false },
      { metric_name: "target_col_total_amount_max", source_value: "N/A", target_value: "7000", is_anomaly: false },
      { metric_name: "target_col_total_amount_distinct", source_value: "N/A", target_value: "6", is_anomaly: false },
    ],
    step_log: [
      { step: "Initializing connection & schema check", timestamp: getRelativeISOString(5, 4) },
      { step: "Executing schema validation", timestamp: getRelativeISOString(5, 3.98) },
      { step: "Executing row count reconciliation", timestamp: getRelativeISOString(5, 3.96) },
      { step: "Performing key column quality checks", timestamp: getRelativeISOString(5, 3.94) },
      { step: "Reconciling column aggregates", timestamp: getRelativeISOString(5, 3.92) },
      { step: "Running row-level comparison & diagnostics", timestamp: getRelativeISOString(5, 3.91) },
      { step: "Completed", timestamp: getRelativeISOString(5, 3.9) }
    ]
  },
  {
    id: 102,
    pipeline_id: 2,
    status: "passed",
    started_at: getRelativeISOString(4, 5),
    completed_at: getRelativeISOString(4, 4.9),
    tenant_id: 1,
    ai_root_cause_analysis: null,
    results: [
      { metric_name: "schema_columns_count", source_value: "6", target_value: "6", is_anomaly: false },
      { metric_name: "row_count", source_value: "10500", target_value: "10500", is_anomaly: false },
      { metric_name: "mismatch_first_name", source_value: "Matches", target_value: "Matches", is_anomaly: false },
      { metric_name: "mismatch_last_name", source_value: "Matches", target_value: "Matches", is_anomaly: false },
      { metric_name: "source_col_first_name_distinct", source_value: "1500", target_value: "N/A", is_anomaly: false },
      { metric_name: "target_col_first_name_distinct", source_value: "N/A", target_value: "1500", is_anomaly: false }
    ],
    step_log: [
      { step: "Initializing connection & schema check", timestamp: getRelativeISOString(4, 5) },
      { step: "Executing schema validation", timestamp: getRelativeISOString(4, 4.98) },
      { step: "Executing row count reconciliation", timestamp: getRelativeISOString(4, 4.96) },
      { step: "Performing key column quality checks", timestamp: getRelativeISOString(4, 4.94) },
      { step: "Reconciling column aggregates", timestamp: getRelativeISOString(4, 4.92) },
      { step: "Running row-level comparison & diagnostics", timestamp: getRelativeISOString(4, 4.91) },
      { step: "Completed", timestamp: getRelativeISOString(4, 4.9) }
    ]
  }
];

let mockIncidents = [
  {
    id: 1,
    pipeline_id: 1,
    job_id: 101,
    title: "Anomaly alert in pipeline: Sales Source to Destination Reconciliation",
    description: "ETL Pipeline validation failed for job run #101. Detected 1 anomalous row(s) during checks.\n\nRoot Cause Analysis:\nFound 1 source record missing from target. Check downstream insert statements and transaction write timeouts.",
    status: "open",
    severity: "critical",
    assigned_to: "engineer@dequa.com",
    jira_ticket_id: "DEQUA-101",
    servicenow_ticket_id: "INC1001",
    created_at: getRelativeISOString(2, 3),
    updated_at: getRelativeISOString(2, 3)
  },
  {
    id: 2,
    pipeline_id: 2,
    job_id: 102,
    title: "Anomaly alert in pipeline: Customer Silver Master Sync",
    description: "ETL Pipeline validation failed for job run #102. Value mismatch on email field for 2 rows.",
    status: "resolved",
    severity: "warning",
    assigned_to: "admin@dequa.com",
    jira_ticket_id: "DEQUA-102",
    servicenow_ticket_id: "INC1002",
    created_at: getRelativeISOString(4, 5),
    updated_at: getRelativeISOString(4, 4.9)
  }
];

let mockUsers = [
  { id: 1, email: "super@dequa.com", role: "superadmin", is_active: true, tenant_id: 1, created_at: "2026-05-22T12:00:00Z", last_login_at: "2026-05-25T11:45:00Z", last_action: "Authorized SSH Tunnel DB Tunnel" },
  { id: 2, email: "admin@dequa.com", role: "tenant_admin", is_active: true, tenant_id: 1, created_at: "2026-05-22T12:00:00Z", last_login_at: "2026-05-25T12:15:00Z", last_action: "Updated PagerDuty Webhook Severity" },
  { id: 3, email: "engineer@dequa.com", role: "data_engineer", is_active: true, tenant_id: 1, created_at: "2026-05-22T12:00:00Z", last_login_at: "2026-05-25T09:30:00Z", last_action: "Validated Column Rule Uniqueness" },
  { id: 4, email: "viewer@dequa.com", role: "viewer", is_active: true, tenant_id: 1, created_at: "2026-05-22T12:00:00Z", last_login_at: "2026-05-24T17:10:00Z", last_action: "Exported Lineage SVG Graphic" }
];

let mockNotificationChannels: any[] = [
  {
    id: 1, name: "Engineering Slack Feed", channel_type: "slack",
    destination: "https://hooks.slack.com/services/T000000/B00000/xxxxxxxxxxxxxxxxxxxxxxxx",
    is_active: true, tenant_id: 1,
    cc_addresses: null, bcc_addresses: null,
    smtp_host: null, smtp_port: null, smtp_username: null, smtp_password: null, smtp_use_tls: null,
    notify_on_severities: ['error', 'warning', 'info'],
    pipeline_filter: null,
    last_ping_at: null, last_ping_status: null
  },
  {
    id: 2, name: "Microsoft Teams Operations", channel_type: "teams",
    destination: "https://outlook.office.com/webhook/xxxxxxxx-xxxx-xxxx-xxxx/IncomingWebhook/xxxxxxx",
    is_active: false, tenant_id: 1,
    cc_addresses: null, bcc_addresses: null,
    smtp_host: null, smtp_port: null, smtp_username: null, smtp_password: null, smtp_use_tls: null,
    notify_on_severities: ['error', 'warning', 'info'],
    pipeline_filter: null,
    last_ping_at: null, last_ping_status: null
  }
];

let mockAlertFeeds: any[] = [
  {
    id: 1,
    tenant_id: 1,
    pipeline_name: "Sales Source to Destination Reconciliation",
    job_id: 101,
    severity: "error",
    status: "failed",
    channel_type: "slack",
    message: "Reconciliation failure: 1 row count mismatch and 1 value discrepancy in sales amount.",
    is_read: false,
    created_at: new Date(Date.now() - 5 * 60000).toISOString() // 5 min ago
  },
  {
    id: 2,
    tenant_id: 1,
    pipeline_name: "Customer Silver Master Sync",
    job_id: 102,
    severity: "warning",
    status: "drifted",
    channel_type: "teams",
    message: "Schema drift detected on Oracle ERP customer source table: 2 new columns added.",
    is_read: false,
    created_at: new Date(Date.now() - 120 * 60000).toISOString() // 2 hours ago
  },
  {
    id: 3,
    tenant_id: 1,
    pipeline_name: "Sales Source to Destination Reconciliation",
    job_id: 99,
    severity: "info",
    status: "success",
    channel_type: "email",
    message: "Reconciliation pipeline completed successfully. All metrics are fully aligned.",
    is_read: true,
    created_at: new Date(Date.now() - 1440 * 60000).toISOString() // 24 hours ago
  }
];

let mockAuditLogs: Record<number, any[]> = {
  1: [
    {
      id: 1,
      pipeline_id: 1,
      tenant_id: 1,
      action: "create",
      changed_by: "engineer@dequa.com",
      changes: { name: "Sales Source to Destination Reconciliation" },
      created_at: "2026-05-20T12:00:00Z"
    },
    {
      id: 2,
      pipeline_id: 1,
      tenant_id: 1,
      action: "update",
      changed_by: "admin@dequa.com",
      changes: {
        alert_threshold_percent: { old: 0.0, new: 5.0 },
        is_scheduled: { old: false, new: true }
      },
      created_at: "2026-05-21T10:30:00Z"
    }
  ],
  2: [
    {
      id: 3,
      pipeline_id: 2,
      tenant_id: 1,
      action: "create",
      changed_by: "engineer@dequa.com",
      changes: { name: "Customer Master Sync" },
      created_at: "2026-05-18T09:00:00Z"
    }
  ]
};

let mockAcknowledgedAnomalies: any[] = [];

// Helper to determine if we should fallback to simulation
const API_VERSION = 2; // bump to force cache invalidation
let isSimulated = false;

// ---------------------------------------------------------------------------
// Simulated AI response helpers (used when API is offline / isSimulated=true)
// ---------------------------------------------------------------------------

function getSimulatedChatResponse(query: string, context: any, provider = 'ollama') {
  const q = (query || '').toLowerCase();
  const srcTable = context?.sourceTable || context?.source_table || 'your source table';
  const tgtTable = context?.targetTable || context?.target_table || 'your target table';
  const srcConn = context?.sourceConnectionName || 'Source Connection';
  const tgtConn = context?.targetConnectionName || 'Target Connection';
  const srcCols: string[] = Array.isArray(context?.sourceColumns) ? context.sourceColumns : [];
  const tgtCols: string[] = Array.isArray(context?.targetColumns) ? context.targetColumns : [];
  const mappings: any[] = Array.isArray(context?.mappings) ? context.mappings : [];

  let text = '';

  if (/who are you|your name|what are you|about you|introduce yourself/.test(q)) {
    text = `I am **Dequa AI Assistant**, your intelligent data operations companion inside the Dequa ETL SaaS platform.\n\nI can help you:\n- **Understand** your data connections, schemas, and pipelines\n- **Generate** PySpark reconciliation scripts\n- **Diagnose** pipeline failures and data anomalies\n- **Validate** data quality between source and target systems\n\nJust ask me anything about your ETL workflows!`;
  } else if (/hello|hi |hey |greet|good morning|good afternoon/.test(q)) {
    text = `Hello! I'm Dequa AI Assistant, ready to help you with your ETL data operations.\n\nCurrently monitoring:\n- **Source:** ${srcConn} → \`${srcTable}\`\n- **Target:** ${tgtConn} → \`${tgtTable}\`\n\nWhat can I help you with today?`;
  } else if (/etl|what is an etl|explain etl|etl pipeline/.test(q)) {
    text = `An **ETL pipeline** (Extract, Transform, Load) is a data integration process that:\n\n1. **Extracts** raw data from source systems (databases, APIs, files)\n2. **Transforms** the data (cleaning, validation, aggregation, enrichment)\n3. **Loads** the result into a target destination (data warehouse, analytics layer)\n\nIn Dequa, you configure pipelines to reconcile data between your **${srcConn}** (source) and **${tgtConn}** (target), automatically detecting row count discrepancies, schema drift, and value mismatches.`;
  } else if (/schema|column|table|data|active|mapping|connection/.test(q)) {
    const mappingsStr = mappings.length > 0
      ? mappings.map((m: any) => `- \`${m.source}\` ${m.isKey ? '🔑 (Join Key)' : '➡️'} \`${m.target || m.source}\``).join('\n')
      : '- No active column mappings defined yet.';
    text = `Based on your current workspace configuration:\n\n` +
      `### 📥 Source Endpoint: \`${srcConn}\`\n` +
      `* **Table:** \`${srcTable}\`\n` +
      `* **Columns:** ${srcCols.length > 0 ? srcCols.map((c: string) => `\`${c}\``).join(', ') : 'None loaded'}\n\n` +
      `### 📤 Target Endpoint: \`${tgtConn}\`\n` +
      `* **Table:** \`${tgtTable}\`\n` +
      `* **Columns:** ${tgtCols.length > 0 ? tgtCols.map((c: string) => `\`${c}\``).join(', ') : 'None loaded'}\n\n` +
      `### 🔀 Active Mappings:\n${mappingsStr}`;
  } else {
    text = `I'm here to help you with your ETL data operations.\n\nCurrently configured:\n- **Source:** \`${srcTable}\` on ${srcConn}\n- **Target:** \`${tgtTable}\` on ${tgtConn}\n\nFeel free to ask about your schemas, tables, pipeline status, or ask me to generate a reconciliation script!`;
  }

  const prompt_tokens = Math.ceil((query || '').length / 3.8);
  const completion_tokens = Math.ceil(text.length / 3.8);
  return {
    status: 'success',
    text,
    token_usage: {
      prompt_tokens,
      completion_tokens,
      total_tokens: prompt_tokens + completion_tokens,
      estimated_cost: 0,
      provider: provider || 'ollama',
      model: 'mistral (simulated)'
    }
  };
}

function getSimulatedValidationResponse(payload: {
  source_table: string;
  target_table: string;
  key_columns: string[];
  compare_columns: any[];
  provider?: string;
  source_query?: string;
  target_query?: string;
}) {
  const pk = payload.key_columns?.[0] || 'id';
  const compareCols = payload.compare_columns || [];
  const provider = payload.provider || 'ollama';

  const reportLines = [
    '### AI Data Validation Report (Simulated Mode)',
    '',
    '> **Note:** This report was generated in simulated mode. Connect to the backend for live AI analysis.',
    '',
    '#### Summary Metrics',
    payload.source_query ? `- **Source Query:** \`${payload.source_query}\`` : `- **Source Table:** \`${payload.source_table}\``,
    payload.target_query ? `- **Target Query:** \`${payload.target_query}\`` : `- **Target Table:** \`${payload.target_table}\``,
    `- **Join Key:** \`${pk}\``,
    `- **Compare Columns:** ${compareCols.length > 0 ? compareCols.map((c: any) => `\`${typeof c === 'string' ? c : `${c.source} -> ${c.target}`}\``).join(', ') : 'None'}`,
    '',
    '### Sample Reconciliation Table',
    '',
    '| Match Key | Attribute | Source Value | Target Value | Status |',
    '|---|---|---|---|---|',
    '| `1001` | Row Existence | Present | Present | ✅ Match |',
    '| `1002` | Row Existence | Present | Present | ✅ Match |',
    '| `1003` | Row Existence | Present | (Missing) | ❌ Orphan in Source |',
    '',
    '#### Findings & Recommendations',
    '- ⚠️ 1 source record has no matching target record. Inspect downstream load filters.',
    '- ✅ All other sampled rows reconciled successfully.',
  ];
  const text = reportLines.join('\n');
  const prompt_tokens = 120;
  const completion_tokens = Math.ceil(text.length / 3.8);
  return {
    status: 'success',
    text,
    token_usage: {
      prompt_tokens,
      completion_tokens,
      total_tokens: prompt_tokens + completion_tokens,
      estimated_cost: 0,
      provider,
      model: 'mistral (simulated)'
    }
  };
}

async function checkApiConnection(): Promise<boolean> {
  try {
    const rootUrl = BASE_API_URL.replace('/api/v1', '');
    const res = await fetch(`${rootUrl}/health`, { signal: AbortSignal.timeout(5000) });
    isSimulated = !res.ok;
    return res.ok;
  } catch (e) {
    isSimulated = true;
    return false;
  }
}

function getAuthHeaders(headers: Record<string, string> = {}) {
  const token = localStorage.getItem("dequa_token");
  const authHeaders: Record<string, string> = { ...headers };
  if (token) {
    authHeaders["Authorization"] = `Bearer ${token}`;
  }
  // Only forward a numeric backend environment id — legacy/placeholder values
  // (e.g. 'dev' from the old client-only scheme) are omitted so the backend
  // falls back to the tenant's default environment instead of erroring.
  const envId = localStorage.getItem("dequa_environment");
  if (envId && /^\d+$/.test(envId)) {
    authHeaders["X-Environment-Id"] = envId;
  }
  return authHeaders;
}

export function getActiveEnvironmentId(): number {
  const envId = localStorage.getItem("dequa_environment");
  return envId ? Number(envId) : 0;
}

export function handleAuthError(res: Response): void {
  if (res.status === 401 || res.status === 403) {
    localStorage.removeItem("dequa_token");
    localStorage.removeItem("dequa_user");
    window.dispatchEvent(new CustomEvent("dequa:auth-expired"));
  }
}

export interface EnvironmentConfig {
  id: string;
  name: string;
  label: string;
  color: string;
  badge: string;
  dot: string;
  isProd?: boolean;
  isDefault?: boolean;
  description?: string;
}

export const ENVIRONMENT_COLORS = ['indigo', 'emerald', 'amber', 'cyan', 'fuchsia', 'red'] as const;
export type EnvironmentColor = typeof ENVIRONMENT_COLORS[number];

export function environmentColorClasses(color: string): { badge: string; dot: string; bg: string; iconBg: string; border: string } {
  const c = (ENVIRONMENT_COLORS as readonly string[]).includes(color) ? color : 'indigo';
  
  const mapping: Record<string, { badge: string; dot: string; bg: string; iconBg: string; border: string }> = {
    indigo: {
      badge: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
      dot: 'bg-indigo-500',
      bg: 'bg-indigo-500',
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400',
      border: 'border-indigo-150 dark:border-indigo-950/40',
    },
    emerald: {
      badge: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      dot: 'bg-emerald-500',
      bg: 'bg-emerald-500',
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400',
      border: 'border-emerald-150 dark:border-emerald-950/40',
    },
    amber: {
      badge: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      dot: 'bg-amber-500',
      bg: 'bg-amber-500',
      iconBg: 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400',
      border: 'border-amber-150 dark:border-amber-950/40',
    },
    cyan: {
      badge: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800',
      dot: 'bg-cyan-500',
      bg: 'bg-cyan-500',
      iconBg: 'bg-cyan-50 dark:bg-cyan-950/30 text-cyan-600 dark:text-cyan-400',
      border: 'border-cyan-150 dark:border-cyan-950/40',
    },
    fuchsia: {
      badge: 'bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-700 dark:text-fuchsia-400 border-fuchsia-200 dark:border-fuchsia-800',
      dot: 'bg-fuchsia-500',
      bg: 'bg-fuchsia-500',
      iconBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/30 text-fuchsia-600 dark:text-fuchsia-400',
      border: 'border-fuchsia-150 dark:border-fuchsia-950/40',
    },
    red: {
      badge: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800',
      dot: 'bg-red-500',
      bg: 'bg-red-500',
      iconBg: 'bg-red-50 dark:bg-red-950/30 text-red-650 dark:text-red-400',
      border: 'border-red-150 dark:border-red-950/40',
    }
  };

  return mapping[c];
}

function toEnvironmentConfig(env: { id: number; name: string; label: string; color?: string; is_prod?: boolean; is_default?: boolean; description?: string }): EnvironmentConfig {
  const classes = environmentColorClasses(env.color || 'indigo');
  return {
    id: String(env.id),
    name: env.name,
    label: env.label,
    color: env.color || 'indigo',
    badge: classes.badge,
    dot: classes.dot,
    isProd: !!env.is_prod,
    isDefault: !!env.is_default,
    description: env.description,
  };
}

export const DEFAULT_ENVIRONMENTS: EnvironmentConfig[] = [
  { id: '0', name: 'production', label: 'Production', color: 'indigo', badge: environmentColorClasses('indigo').badge, dot: environmentColorClasses('indigo').dot, isProd: true, isDefault: true, description: 'Live environment for end users' },
];

export const apiService = {
  isSimulatedMode: () => isSimulated,
  apiVersion: () => 2 as const,

  get: async (path: string) => {
    if (isSimulated) {
      if (path === '/billing/status') {
        return { plan: 'Enterprise', status: 'active', renewal_date: '2026-12-31' };
      }
      if (path === '/billing/invoices') {
        return [];
      }
      if (path === '/support/tickets') {
        return [];
      }
      if (path === '/license/status') {
        return { tier: 'trial' };
      }
      if (path === '/feedback/features') {
        return [];
      }
      return {};
    }
    const res = await fetch(`${BASE_API_URL}${path}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Request failed: ${res.status}`);
    }
    return res.json();
  },

  post: async (path: string, body?: any) => {
    if (isSimulated) {
      return { status: 'success' };
    }
    const res = await fetch(`${BASE_API_URL}${path}`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Request failed: ${res.status}`);
    }
    return res.json();
  },
  
  initialize: async () => {
    await checkApiConnection();
    console.log(isSimulated ? "🔌 API Offline: Running in high-fidelity Simulated Mode." : "⚡ API Online: Running in Live FastAPI Mode.");
  },

  // --- Authentication ---
  login: async (email: string, password: string, rememberMe = false) => {
    if (isSimulated) {
      const user = mockUsers.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (!user) throw new Error("Incorrect email or password");
      if (!user.is_active) throw new Error("Inactive user");
      // Simulated mode accepts any non-empty password — no hardcoded credentials
      if (!password) throw new Error("Incorrect email or password");
      const mockToken = `mock-jwt-token-for-${user.role}`;
      localStorage.setItem("dequa_token", mockToken);
      localStorage.setItem("dequa_user", JSON.stringify(user));
      return { access_token: mockToken, token_type: "bearer", requires_2fa: false, partial_token: "", user };
    }

    const params = new URLSearchParams();
    params.append("username", email);
    params.append("password", password);
    if (rememberMe) params.append("scope", "remember_me");

    const res = await fetch(`${BASE_API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params,
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Authentication failed");
    }
    const data = await res.json();

    if (data.requires_2fa) {
      return { ...data, user: null };
    }

    localStorage.setItem("dequa_token", data.access_token);
    const profileRes = await fetch(`${BASE_API_URL}/users/me`, { headers: getAuthHeaders() });
    if (profileRes.ok) {
      const userProfile = await profileRes.json();
      localStorage.setItem("dequa_user", JSON.stringify(userProfile));
      return { ...data, user: userProfile };
    }
    return data;
  },

  signup: async (payload: { email: string; password_plain: string }) => {
    if (isSimulated) {
      return {
        status: "pending_approval",
        message: "Access request submitted (simulated). An administrator must approve your account before you can sign in.",
      };
    }

    const res = await fetch(`${BASE_API_URL}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: payload.email,
        password: payload.password_plain,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Access request failed");
    }
    return await res.json();
  },

  verifyEmail: async (token: string) => {
    if (isSimulated) {
      return { status: "success", message: "Email verified successfully (simulated)!" };
    }
    const res = await fetch(`${BASE_API_URL}/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Email verification failed");
    }
    return res.json();
  },

  complete2FALogin: async (partialToken: string, code: string) => {
    if (isSimulated) {
      throw new Error("2FA is not available in simulated mode");
    }
    const res = await fetch(`${BASE_API_URL}/auth/2fa/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partial_token: partialToken, code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Invalid 2FA code");
    }
    const data = await res.json();
    localStorage.setItem("dequa_token", data.access_token);
    const profileRes = await fetch(`${BASE_API_URL}/users/me`, { headers: getAuthHeaders() });
    if (profileRes.ok) {
      const userProfile = await profileRes.json();
      localStorage.setItem("dequa_user", JSON.stringify(userProfile));
      return { ...data, user: userProfile };
    }
    return data;
  },

  forgotPassword: async (email: string) => {
    if (isSimulated) return { detail: "Reset link sent (simulated)" };
    const res = await fetch(`${BASE_API_URL}/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Request failed");
    }
    return res.json();
  },

  resetPassword: async (token: string, newPassword: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Reset failed");
    }
    return res.json();
  },

  setup2FA: async () => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/setup`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to set up 2FA");
    return res.json();
  },

  enable2FA: async (code: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/enable`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to enable 2FA");
    }
    return res.json();
  },

  disable2FA: async (code: string) => {
    const res = await fetch(`${BASE_API_URL}/auth/2fa/disable`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ code }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to disable 2FA");
    }
    return res.json();
  },

  // --- API Keys ---
  getApiKeys: async () => {
    if (isSimulated) return [];
    const res = await fetch(`${BASE_API_URL}/api-keys/`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error("Failed to fetch API keys");
    return res.json();
  },

  createApiKey: async (name: string, expiresDays?: number) => {
    const res = await fetch(`${BASE_API_URL}/api-keys/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ name, expires_days: expiresDays }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to create API key");
    }
    return res.json();
  },

  revokeApiKey: async (keyId: number) => {
    const res = await fetch(`${BASE_API_URL}/api-keys/${keyId}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to revoke API key");
  },

  getCurrentUser: () => {
    const userStr = localStorage.getItem("dequa_user");
    return userStr ? JSON.parse(userStr) : null;
  },

  logout: async () => {
    localStorage.removeItem("dequa_token");
    localStorage.removeItem("dequa_user");
  },

  // --- Users Management ---
  getUsers: async () => {
    if (isSimulated) return mockUsers;
    
    const res = await fetch(`${BASE_API_URL}/users/`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch users");
    }
    return res.json();
  },

  createUser: async (payload: any) => {
    if (isSimulated) {
      const newUser = {
        id: mockUsers.length + 1,
        email: payload.email,
        role: payload.role,
        is_active: payload.is_active !== undefined ? payload.is_active : true,
        tenant_id: 1,
        created_at: new Date().toISOString(),
        last_login_at: "",
        last_action: "",
      };
      mockUsers.push(newUser);
      return newUser;
    }

    const res = await fetch(`${BASE_API_URL}/users/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to create user");
    }
    return res.json();
  },

  updateUser: async (userId: number, payload: any) => {
    if (isSimulated) {
      const user = mockUsers.find(u => u.id === userId);
      if (!user) throw new Error("User not found");
      if (payload.email !== undefined) user.email = payload.email;
      if (payload.role !== undefined) user.role = payload.role;
      if (payload.is_active !== undefined) user.is_active = payload.is_active;
      return user;
    }

    const res = await fetch(`${BASE_API_URL}/users/${userId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update user");
    }
    return res.json();
  },

  deleteUser: async (userId: number) => {
    if (isSimulated) {
      mockUsers = mockUsers.filter(u => u.id !== userId);
      return;
    }

    const res = await fetch(`${BASE_API_URL}/users/${userId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete user");
    }
  },

  getUserEnvironmentPermissions: async (userId: number) => {
    if (isSimulated) {
      return DEFAULT_ENVIRONMENTS.map((env: EnvironmentConfig) => ({
        environment_id: Number(env.id),
        environment_name: env.label,
        role: "viewer"
      }));
    }
    const res = await fetch(`${BASE_API_URL}/users/${userId}/environment-permissions`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to fetch user environment permissions");
    }
    return res.json();
  },

  updateUserEnvironmentPermissions: async (userId: number, permissions: { environment_id: number; role: string }[]) => {
    if (isSimulated) return { detail: "Success" };
    const res = await fetch(`${BASE_API_URL}/users/${userId}/environment-permissions`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ permissions })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to update user environment permissions");
    }
    return res.json();
  },

  // --- Tenants ---
  getTenants: async () => {
    if (isSimulated) return [{ id: 1, name: "Dequa Enterprise" }];
    const res = await fetch(`${BASE_API_URL}/tenants/`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch tenants: ${res.status}`); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  // --- Connections ---
  getConnections: async (tenantId: number = 1) => {
    if (isSimulated) return mockConnections;
    const res = await fetch(`${BASE_API_URL}/connections/tenant/${tenantId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch connections: ${res.status}`); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  createConnection: async (payload: any) => {
    if (isSimulated) {
      const newConn = { ...payload, id: mockConnections.length + 1 };
      mockConnections.push(newConn);
      return newConn;
    }
    const res = await fetch(`${BASE_API_URL}/connections/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || `Failed to create connection: ${res.status}`); }
    return res.json();
  },

  importConnections: async (payload: any[]) => {
    let result;
    if (isSimulated) {
      const newConns = payload.map((conn, idx) => ({
        id: mockConnections.length + idx + 1,
        ...conn
      }));
      mockConnections.push(...newConns);
      result = newConns;
    } else {
      const res = await fetch(`${BASE_API_URL}/connections/import`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Bulk import failed");
      }
      result = await res.json();
    }
    return result;
  },

  updateConnection: async (connectionId: number, payload: any) => {
    if (isSimulated) {
      const idx = mockConnections.findIndex(c => c.id === connectionId);
      if (idx === -1) throw new Error("Connection not found");
      mockConnections[idx] = { 
        ...mockConnections[idx], 
        name: payload.name !== undefined ? payload.name : mockConnections[idx].name,
        db_type: payload.db_type !== undefined ? payload.db_type : mockConnections[idx].db_type,
        connection_details: {
          ...mockConnections[idx].connection_details,
          ...payload.connection_details
        }
      };
      return mockConnections[idx];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update connection");
    }
    return res.json();
  },

  deleteConnection: async (connectionId: number) => {
    let result;
    if (isSimulated) {
      const referenced = mockPipelines.find(p => p.source_conn_id === connectionId || p.target_conn_id === connectionId);
      if (referenced) {
        throw new Error(`Cannot delete connection because it is currently referenced by pipeline '${referenced.name}'`);
      }
      mockConnections = mockConnections.filter(c => c.id !== connectionId);
      result = { detail: "Connection deleted successfully" };
    } else {
      const res = await fetch(`${BASE_API_URL}/connections/${connectionId}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to delete connection");
      }
      result = await res.json().catch(() => ({}));
    }
    return result;
  },

  cloneConnection: async (connectionId: number, targetEnvId: number) => {
    if (isSimulated) {
      const orig = mockConnections.find(c => c.id === connectionId);
      if (!orig) throw new Error("Connection not found");
      const cloned = {
        ...orig,
        id: mockConnections.length + 1,
        name: `${orig.name} (Shared)`,
        environment_id: targetEnvId
      };
      mockConnections.push(cloned);
      return cloned;
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/clone?target_env_id=${targetEnvId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to clone connection");
    }
    return res.json();
  },

  testConnection: async (connectionId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const conn = mockConnections.find(c => c.id === connectionId);
      if (conn) {
        const isFail = conn.name.toLowerCase().includes("fail");
        const lastTest = {
          at: new Date().toISOString(),
          status: isFail ? 'error' as const : 'success' as const,
          message: isFail ? `Connection test failed: Unable to reach host ${conn.connection_details?.host || 'localhost'}` : `Successfully connected to ${conn.name || 'database'}!`
        };
        conn.connection_details = {
          ...conn.connection_details,
          last_test: lastTest
        } as any;
        if (isFail) {
          throw new Error(lastTest.message);
        }
        return { status: "success", message: lastTest.message };
      }
      throw new Error("Connection not found");
    }
    const res = await fetch(`${BASE_API_URL}/connections/test/${connectionId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Connection test failed");
    }
    return res.json();
  },

  uploadFileToConnection: async (connectionId: number, file: File) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 800));
      return { status: "success", message: `Successfully uploaded '${file.name}' in simulated mode!` };
    }
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/upload`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to upload file to connection.");
    }
    return res.json();
  },

  runConnectionQuery: async (connectionId: number, query: string, signal?: AbortSignal) => {
    if (isSimulated) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(resolve, 800);
        if (signal) {
          signal.addEventListener('abort', () => {
            clearTimeout(timeout);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }
      });
      const sqlLower = query.trim().toLowerCase();
      if (!sqlLower.startsWith("select") && !sqlLower.startsWith("with")) {
        throw new Error("Only read-only SELECT or WITH queries are permitted for safety.");
      }
      
      // Determine mock data based on query tables
      let columns = ["id", "name", "status", "created_at"];
      let rows: any[] = [
        { id: 1, name: "Sample Record A", status: "active", created_at: "2026-05-20T12:00:00Z" },
        { id: 2, name: "Sample Record B", status: "degraded", created_at: "2026-05-21T14:30:00Z" },
        { id: 3, name: "Sample Record C", status: "inactive", created_at: "2026-05-22T09:15:00Z" }
      ];
      
      if (sqlLower.includes("bronze_sales") || sqlLower.includes("sales")) {
        columns = ["id", "amount", "date"];
        rows = [
          { id: 1, amount: 2500, date: "2026-05-20" },
          { id: 2, amount: 4800, date: "2026-05-21" },
          { id: 3, amount: 1200, date: "2026-05-22" },
          { id: 4, amount: 9500, date: "2026-05-23" },
          { id: 5, amount: 6200, date: "2026-05-24" }
        ];
      } else if (sqlLower.includes("gold_sales") || sqlLower.includes("agg")) {
        columns = ["id", "total_amount", "date"];
        rows = [
          { id: 1, total_amount: 2500, date: "2026-05-20" },
          { id: 2, total_amount: 4800, date: "2026-05-21" },
          { id: 3, total_amount: 1200, date: "2026-05-22" },
          { id: 4, total_amount: 9500, date: "2026-05-23" }
        ];
      } else if (sqlLower.includes("customers") || sqlLower.includes("user")) {
        columns = ["email", "first_name", "last_name", "country"];
        rows = [
          { email: "john.doe@gmail.com", first_name: "John", last_name: "Doe", country: "US" },
          { email: "jane.smith@yahoo.com", first_name: "Jane", last_name: "Smith", country: "CA" },
          { email: "bob.ross@outlook.com", first_name: "Bob", last_name: "Ross", country: "UK" }
        ];
      }
      
      return {
        status: "success",
        columns,
        rows,
        execution_time_ms: 15 + Math.floor(Math.random() * 45)
      };
    }
    
    const res = await fetch(`${BASE_API_URL}/connections/test/${connectionId}/query`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ query }),
      signal
    });
    
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Query execution failed.");
    }
    
    return res.json();
  },

  getConnectionSchemas: async (connectionId: number) => {
    if (isSimulated) {
      return ["public", "bronze", "gold", "sales"];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/schemas`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch schemas");
    }
    return res.json();
  },

  getConnectionTables: async (connectionId: number, schema?: string) => {
    if (isSimulated) {
      if (schema === "bronze") return ["BRONZE_SALES"];
      if (schema === "gold") return ["GOLD_SALES_AGG"];
      return ["BRONZE_SALES", "GOLD_SALES_AGG", "MOCK_CUSTOMERS", "MOCK_MARKETING"];
    }
    const url = schema 
      ? `${BASE_API_URL}/connections/${connectionId}/tables?schema=${encodeURIComponent(schema)}`
      : `${BASE_API_URL}/connections/${connectionId}/tables`;
      
    const res = await fetch(url, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch tables");
    }
    return res.json();
  },

  getConnectionFiles: async (connectionId: number) => {
    if (isSimulated) {
      return ["customers.csv", "orders.json"];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/files`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch files");
    }
    return res.json();
  },

  deleteConnectionFile: async (connectionId: number, filename: string) => {
    if (isSimulated) {
      return { status: "success", message: `Successfully deleted '${filename}' (simulated)` };
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/files/${encodeURIComponent(filename)}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete file");
    }
    return res.json();
  },
 
  getTableColumns: async (connectionId: number, tableName: string) => {
    if (isSimulated) {
      if (tableName === "BRONZE_SALES") return ["id", "amount", "date"];
      if (tableName === "GOLD_SALES_AGG") return ["id", "total_amount", "date"];
      return ["id", "name", "email", "created_at"];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch columns");
    }
    return res.json();
  },

  getTableColumnsWithTypes: async (connectionId: number, tableName: string): Promise<{name: string; data_type: string}[]> => {
    if (isSimulated) {
      return [
        { name: "id", data_type: "INTEGER" },
        { name: "created_at", data_type: "TIMESTAMP" },
        { name: "updated_at", data_type: "TIMESTAMP" },
        { name: "name", data_type: "VARCHAR" },
        { name: "amount", data_type: "FLOAT" },
      ];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns-with-types`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch column types");
    }
    return res.json();
  },

  getTableColumnsMetadata: async (connectionId: number, tableName: string) => {
    if (isSimulated) {
      const isSales = tableName.includes("SALES") || tableName.includes("orders");
      const isCustomers = tableName.includes("CUSTOMERS") || tableName.includes("users") || tableName.includes("customers");
      if (isCustomers) {
        return [
          { name: "id", pii_tag: null, has_pii: false },
          { name: "name", pii_tag: "DEMOGRAPHIC", has_pii: true },
          { name: "email", pii_tag: "EMAIL", has_pii: true },
          { name: "status", pii_tag: null, has_pii: false }
        ];
      }
      if (isSales) {
        return [
          { name: "id", pii_tag: null, has_pii: false },
          { name: "amount", pii_tag: null, has_pii: false },
          { name: "date", pii_tag: null, has_pii: false }
        ];
      }
      return [
        { name: "id", pii_tag: null, has_pii: false },
        { name: "ssn", pii_tag: "SSN", has_pii: true },
        { name: "credit_card", pii_tag: "CREDIT_CARD", has_pii: true },
        { name: "phone", pii_tag: "PHONE", has_pii: true }
      ];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns-metadata`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch columns metadata");
    }
    return res.json();
  },

  // --- Table Observability ---
  getTableObservability: async (connectionId: number, tableName: string) => {
    if (isSimulated) {
      return { config: null, logs: [] };
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/observability`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to fetch observability config");
    }
    return res.json();
  },

  configureTableObservability: async (connectionId: number, tableName: string, config: any) => {
    if (isSimulated) {
      return config;
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/observability`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(config)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to configure observability");
    }
    return res.json();
  },

  runTableObservabilityCheck: async (connectionId: number, tableName: string) => {
    if (isSimulated) {
      return { status: "success" };
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/observability/run`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to run observability check");
    }
    return res.json();
  },

  // --- Notification Channels ---
  getNotificationChannels: async (tenantId: number = 1) => {
    if (isSimulated) return mockNotificationChannels;
    const res = await fetch(`${BASE_API_URL}/notifications/tenant/${tenantId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); const err = await res.json(); throw new Error(err.detail || "Failed to fetch notification channels"); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  createNotificationChannel: async (payload: any) => {
    if (isSimulated) {
      const newChannel = {
        ...payload,
        id: mockNotificationChannels.length + 1,
        is_active: payload.is_active !== undefined ? payload.is_active : true,
        cc_addresses: payload.cc_addresses ?? null,
        bcc_addresses: payload.bcc_addresses ?? null,
        smtp_host: payload.smtp_host ?? null,
        smtp_port: payload.smtp_port ?? null,
        smtp_username: payload.smtp_username ?? null,
        smtp_password: payload.smtp_password ?? null,
        smtp_use_tls: payload.smtp_use_tls ?? null,
        notify_on_severities: payload.notify_on_severities ?? ['error', 'warning', 'info'],
        pipeline_filter: payload.pipeline_filter ?? null,
        last_ping_at: null,
        last_ping_status: null
      };
      mockNotificationChannels.push(newChannel);
      return newChannel;
    }
    const res = await fetch(`${BASE_API_URL}/notifications/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to register notification channel");
    }
    return res.json();
  },

  updateNotificationChannel: async (channelId: number, payload: any) => {
    if (isSimulated) {
      const idx = mockNotificationChannels.findIndex(c => c.id === channelId);
      if (idx === -1) throw new Error("Notification channel not found");
      mockNotificationChannels[idx] = {
        ...mockNotificationChannels[idx],
        ...payload,
        cc_addresses: payload.cc_addresses !== undefined ? payload.cc_addresses : mockNotificationChannels[idx].cc_addresses,
        bcc_addresses: payload.bcc_addresses !== undefined ? payload.bcc_addresses : mockNotificationChannels[idx].bcc_addresses,
        smtp_host: payload.smtp_host !== undefined ? payload.smtp_host : mockNotificationChannels[idx].smtp_host,
        smtp_port: payload.smtp_port !== undefined ? payload.smtp_port : mockNotificationChannels[idx].smtp_port,
        smtp_username: payload.smtp_username !== undefined ? payload.smtp_username : mockNotificationChannels[idx].smtp_username,
        smtp_password: payload.smtp_password !== undefined ? payload.smtp_password : mockNotificationChannels[idx].smtp_password,
        smtp_use_tls: payload.smtp_use_tls !== undefined ? payload.smtp_use_tls : mockNotificationChannels[idx].smtp_use_tls,
        notify_on_severities: payload.notify_on_severities !== undefined ? payload.notify_on_severities : mockNotificationChannels[idx].notify_on_severities,
        pipeline_filter: payload.pipeline_filter !== undefined ? payload.pipeline_filter : mockNotificationChannels[idx].pipeline_filter,
      };
      return mockNotificationChannels[idx];
    }
    const res = await fetch(`${BASE_API_URL}/notifications/${channelId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update notification channel");
    }
    return res.json();
  },

  deleteNotificationChannel: async (channelId: number) => {
    if (isSimulated) {
      mockNotificationChannels = mockNotificationChannels.filter(c => c.id !== channelId);
      return { detail: "Notification channel deleted successfully" };
    }
    const res = await fetch(`${BASE_API_URL}/notifications/${channelId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete notification channel");
    }
    return res.json();
  },

  testNotificationChannel: async (channelId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 800));
      const idx = mockNotificationChannels.findIndex(c => c.id === channelId);
      const channel = idx !== -1 ? mockNotificationChannels[idx] : null;
      if (channel && channel.name.toLowerCase().includes("fail")) {
        if (idx !== -1) {
          mockNotificationChannels[idx] = { ...channel, last_ping_at: new Date().toISOString(), last_ping_status: "error" };
        }
        throw new Error("Verification webhook ping failed: Connection timeout");
      }
      if (idx !== -1) {
        mockNotificationChannels[idx] = { ...channel, last_ping_at: new Date().toISOString(), last_ping_status: "success" };
      }
      return { status: "success", message: "Test alert dispatched successfully to Slack simulated webhook endpoint!" };
    }
    const res = await fetch(`${BASE_API_URL}/notifications/test/${channelId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Test webhook ping failed");
    }
    return res.json();
  },

  // --- Alert Feeds ---
  getAlertFeeds: async (tenantId: number = 1) => {
    if (isSimulated) {
      const currentUser = apiService.getCurrentUser();
      return [...mockAlertFeeds]
        .filter(f => !f.recipient_email || f.recipient_email === currentUser?.email)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    try {
      const res = await fetch(`${BASE_API_URL}/notifications/feeds/tenant/${tenantId}`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch alert feeds: ${res.status}`); }
      const data = await res.json();
      return Array.isArray(data) ? data : (data.items ?? []);
    } catch (e) {
      console.warn("Failed to fetch live alert feeds: ", e);
      return [];
    }
  },

  markAlertFeedAsRead: async (feedId: number, isRead: boolean = true) => {
    if (isSimulated) {
      const idx = mockAlertFeeds.findIndex(f => f.id === feedId);
      if (idx !== -1) {
        mockAlertFeeds[idx] = { ...mockAlertFeeds[idx], is_read: isRead };
        return mockAlertFeeds[idx];
      }
      throw new Error("Alert feed item not found");
    }
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/${feedId}/read`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ is_read: isRead })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update alert feed status");
    }
    return res.json();
  },

  markAllAlertFeedsAsRead: async (tenantId: number = 1) => {
    if (isSimulated) {
      const currentUser = apiService.getCurrentUser();
      mockAlertFeeds = mockAlertFeeds.map(f => {
        if (!f.recipient_email || f.recipient_email === currentUser?.email) {
          return { ...f, is_read: true };
        }
        return f;
      });
      return { detail: "All alert feed items marked as read" };
    }
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/tenant/${tenantId}/read-all`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to mark all alerts as read");
    }
    return res.json();
  },

  clearReadAlertFeeds: async (tenantId: number = 1) => {
    if (isSimulated) {
      const currentUser = apiService.getCurrentUser();
      mockAlertFeeds = mockAlertFeeds.filter(f => {
        const isRead = f.is_read;
        const matchesUser = !f.recipient_email || f.recipient_email === currentUser?.email;
        // Keep it if it is not read, OR if it doesn't belong to this user (so we don't clear other users' notifications)
        return !isRead || !matchesUser;
      });
      return { detail: "Read alert feed items cleared" };
    }
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/tenant/${tenantId}/clear-read`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to clear read alerts");
    }
    return res.json();
  },

  deleteAlertFeed: async (feedId: number) => {
    if (isSimulated) {
      mockAlertFeeds = mockAlertFeeds.filter(f => f.id !== feedId);
      return { detail: "Alert feed item deleted successfully" };
    }
    const res = await fetch(`${BASE_API_URL}/notifications/feeds/${feedId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete alert feed item");
    }
    return res.json();
  },

  retryAlertDispatch: async (feedId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 800));
      const idx = mockAlertFeeds.findIndex(f => f.id === feedId);
      if (idx === -1) throw new Error("Alert feed item not found");
      mockAlertFeeds[idx] = { ...mockAlertFeeds[idx], status: "passed", message: `${mockAlertFeeds[idx].message} (retried)` };
      return mockAlertFeeds[idx];
    }
    const res = await fetch(`${BASE_API_URL}/notifications/alert-feeds/${feedId}/retry`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to retry alert dispatch");
    }
    return res.json();
  },



  getPipelines: async (tenantId: number = 1) => {
    if (isSimulated) return mockPipelines;
    const res = await fetch(`${BASE_API_URL}/pipelines/?tenant_id=${tenantId}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch pipelines: ${res.status}`); }
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items ?? []);
  },

  suggestPipelineName: async (params: {
    source_table: string;
    target_table: string;
    source_conn_name?: string;
    target_conn_name?: string;
    source_db_type?: string;
    target_db_type?: string;
    key_columns?: string[];
    compare_columns?: string[];
  }): Promise<{ name: string; description: string; source: 'ai' | 'fallback' }> => {
    if (isSimulated) {
      return { name: '', description: '', source: 'fallback' };
    }
    const res = await fetch(`${BASE_API_URL}/ai/suggest-pipeline-name`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`suggest-pipeline-name failed: ${res.status}`);
    return res.json();
  },

  suggestMapping: async (sourceCols: string[], targetCols: string[], provider?: string) => {
    if (isSimulated) {
      const keyTerms = ['id', 'pk', 'key', 'uuid', 'uid', 'code'];
      const synonyms = [
        ["id", "uuid", "uid", "pk", "key", "code"],
        ["amount", "total", "price", "sum", "cost", "value", "total_amount", "gross_amount", "net_amount"],
        ["date", "timestamp", "created_at", "created_date", "updated_at", "updated_date", "time"]
      ];

      const mappings = sourceCols.map(src => {
        const exact = targetCols.find(t => t.toLowerCase() === src.toLowerCase());
        if (exact) {
          return {
            source: src,
            target: exact,
            confidence: 1.0,
            is_key: keyTerms.includes(src.toLowerCase()),
            reason: "Exact case-insensitive match (Simulated)"
          };
        }

        let bestTgt = targetCols[0] || "";
        let bestConf = 0.5;
        let bestReason = "Fuzzy match (Simulated)";
        for (const tgt of targetCols) {
          const inSameSet = synonyms.some(set => 
            set.some(s => src.toLowerCase().includes(s)) && 
            set.some(s => tgt.toLowerCase().includes(s))
          );
          if (inSameSet) {
            bestTgt = tgt;
            bestConf = 0.85;
            bestReason = "Semantic synonyms match (Simulated)";
            break;
          }
        }
        return {
          source: src,
          target: bestTgt,
          confidence: bestConf,
          is_key: keyTerms.includes(src.toLowerCase()) || keyTerms.includes(bestTgt.toLowerCase()),
          reason: bestReason
        };
      });
      return { mappings };
    }

    const res = await fetch(`${BASE_API_URL}/pipelines/suggest-mapping`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        source_columns: sourceCols,
        target_columns: targetCols,
        provider: provider
      })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || `Failed to get mapping suggestions: ${res.status}`);
    }
    return res.json();
  },

  nlpSuggestPipeline: async (prompt: string, tenantId: number = 1, provider?: string) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      const pLower = prompt.toLowerCase();
      
      let source_conn_id = 1;
      let target_conn_id = 2;
      
      if (pLower.includes("oracle")) source_conn_id = 3;
      if (pLower.includes("snowflake")) target_conn_id = 4;
      
      let source_table = "BRONZE_SALES";
      let target_table = "GOLD_SALES_AGG";
      
      if (pLower.includes("customer")) {
        source_table = "MOCK_CUSTOMERS";
        target_table = "MOCK_CUSTOMERS";
      } else if (pLower.includes("marketing")) {
        source_table = "MOCK_MARKETING";
        target_table = "MOCK_MARKETING";
      }
      
      const key_columns = pLower.includes("customer_id") ? ["customer_id"] : ["id"];
      const compare_columns = pLower.includes("customer_id") ? ["email", "status"] : ["amount", "date"];
      
      const validation_rules = [];
      if (pLower.includes("row count") || pLower.includes("rowcount") || pLower.includes("count")) {
        validation_rules.push({ rule_type: "row_count", threshold: 0.0 });
      }
      if (pLower.includes("null") || pLower.includes("not null")) {
        validation_rules.push({ rule_type: "not_null", columns: [...key_columns, ...compare_columns] });
      }
      if (pLower.includes("unique") || pLower.includes("uniqueness")) {
        validation_rules.push({ rule_type: "unique", columns: key_columns });
      }
      
      if (validation_rules.length === 0) {
        validation_rules.push({ rule_type: "row_count", threshold: 0.0 });
      }
      
      const is_scheduled = pLower.includes("schedule") || pLower.includes("hourly") || pLower.includes("every") || pLower.includes("cron");
      let schedule_interval = "0 0 * * *";
      if (is_scheduled) {
        if (pLower.includes("hourly")) schedule_interval = "0 * * * *";
        else if (pLower.includes("weekly")) schedule_interval = "0 0 * * 1";
      }
      
      return {
        name: `NLP Pipeline: ${source_table} to ${target_table}`,
        description: `Auto-generated from prompt: "${prompt}"`,
        source_conn_id,
        target_conn_id,
        source_table,
        target_table,
        key_columns,
        compare_columns,
        is_scheduled,
        schedule_interval,
        validation_rules,
        is_incremental: pLower.includes("incremental") || pLower.includes("delta"),
        watermark_column: pLower.includes("incremental") || pLower.includes("delta") ? "date" : null,
        checksum_mode: pLower.includes("checksum") || pLower.includes("fast")
      };
    }
    
    const res = await fetch(`${BASE_API_URL}/pipelines/nlp-suggest`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        prompt: prompt,
        tenant_id: tenantId,
        provider: provider
      })
    });
    
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || `Failed to parse prompt with AI: ${res.status}`);
    }
    return res.json();
  },


  createPipeline: async (payload: any) => {
    if (isSimulated) {
      const newPipe = { ...payload, id: mockPipelines.length + 1, status: "active" };
      mockPipelines.push(newPipe);
      return newPipe;
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || `Failed to create pipeline: ${res.status}`); }
    return res.json();
  },

  updatePipeline: async (pipelineId: number, payload: any) => {
    if (isSimulated) {
      const idx = mockPipelines.findIndex(p => p.id === pipelineId);
      if (idx === -1) throw new Error("Pipeline not found");
      mockPipelines[idx] = { ...mockPipelines[idx], ...payload };
      return mockPipelines[idx];
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to update pipeline");
    }
    return res.json();
  },

  deletePipeline: async (pipelineId: number) => {
    let result;
    if (isSimulated) {
      mockPipelines = mockPipelines.filter(p => p.id !== pipelineId);
      mockJobs = mockJobs.filter(j => j.pipeline_id !== pipelineId);
      result = { detail: "Pipeline deleted successfully" };
    } else {
      const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}`, {
        method: "DELETE",
        headers: getAuthHeaders()
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to delete pipeline");
      }
      result = await res.json();
    }
    return result;
  },

  getPipelineAuditLogs: async (pipelineId: number) => {
    if (isSimulated) {
      return mockAuditLogs[pipelineId] || [];
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/audit-logs`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      throw new Error("Failed to fetch pipeline audit logs");
    }
    return res.json();
  },

  // --- Validation Jobs ---
  runPipeline: async (pipelineId: number, tenantId: number = 1) => {
    if (isSimulated) {
      const job_id = mockJobs.length + 101;
      const baseTime = new Date();
      const formatTime = (offsetMs: number) => new Date(baseTime.getTime() + offsetMs).toISOString();

      const newJob: any = {
        id: job_id,
        pipeline_id: pipelineId,
        status: "pending",
        started_at: baseTime.toISOString(),
        completed_at: null,
        tenant_id: tenantId,
        ai_root_cause_analysis: null,
        results: [] as any[],
        step_log: [
          { step: "Initializing connection & schema check", timestamp: baseTime.toISOString() }
        ]
      };
      
      mockJobs.unshift(newJob);

      // Async mock execution
      setTimeout(() => {
        const job = mockJobs.find(j => j.id === job_id);
        if (job) {
          job.status = pipelineId === 1 ? "failed" : "passed";
          job.completed_at = new Date().toISOString();
          
          job.step_log = [
            { step: "Initializing connection & schema check", timestamp: formatTime(0) },
            { step: "Executing schema validation", timestamp: formatTime(300) },
            { step: "Executing row count reconciliation", timestamp: formatTime(600) },
            { step: "Performing key column quality checks", timestamp: formatTime(900) },
            { step: "Reconciling column aggregates", timestamp: formatTime(1200) },
            { step: "Running row-level comparison & diagnostics", timestamp: formatTime(1500) },
            { step: job.status === "failed" ? "Failed" : "Completed", timestamp: job.completed_at }
          ];
          
          if (pipelineId === 1) {
            job.ai_root_cause_analysis = mockJobs[1].ai_root_cause_analysis; // Reuse diagnostic
            job.results = [
              { metric_name: "schema_columns_count", source_value: "3", target_value: "3", is_anomaly: false },
              { metric_name: "row_count", source_value: "4", target_value: "3", is_anomaly: true },
              { metric_name: "missing_in_target_row_count", source_value: "1", target_value: "0", is_anomaly: true },
              { metric_name: "mismatch_amount_vs_total_amount", source_value: "Matches", target_value: "1 mismatches", is_anomaly: true }
            ];
          } else {
            job.results = [
              { metric_name: "schema_columns_count", source_value: "6", target_value: "6", is_anomaly: false },
              { metric_name: "row_count", source_value: "10500", target_value: "10500", is_anomaly: false }
            ];
          }
        }
      }, 3000);

      return newJob;
    }

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/run?tenant_id=${tenantId}`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || `Failed to run pipeline: ${res.status}`); }
    return res.json();
  },

  cancelJob: async (jobId: number) => {
    if (isSimulated) {
      const job = mockJobs.find((j: any) => j.id === jobId);
      if (job && (job.status === 'pending' || job.status === 'running')) {
        job.status = 'cancelled';
        job.completed_at = new Date().toISOString();
      }
      return { message: `Cancellation requested for job ${jobId}`, job_id: jobId };
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/${jobId}/cancel`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `Failed to cancel job ${jobId}`); }
    return res.json();
  },

  rerunJob: async (jobId: number, tenantId: number = 1) => {
    if (isSimulated) {
      const original = mockJobs.find((j: any) => j.id === jobId);
      if (!original) throw new Error(`Job ${jobId} not found`);
      return apiService.runPipeline(original.pipeline_id, tenantId);
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/${jobId}/rerun`, {
      method: "POST",
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || `Failed to re-run job ${jobId}`); }
    return res.json();
  },

  // --- W7: Acknowledged / Ignore Anomalies ---
  acknowledgeAnomaly: async (pipelineId: number, anomaly: { key_value: string; column_name?: string; reason?: string }) => {
    if (isSimulated) {
      const existing = mockAcknowledgedAnomalies.find(
        a => a.pipeline_id === pipelineId && a.key_value === anomaly.key_value && a.column_name === (anomaly.column_name || null)
      );
      if (existing) return existing;

      const newAnomaly = {
        id: mockAcknowledgedAnomalies.length + 1,
        pipeline_id: pipelineId,
        key_value: anomaly.key_value,
        column_name: anomaly.column_name || null,
        reason: anomaly.reason || null,
        acknowledged_by: "super@dequa.com",
        created_at: new Date().toISOString(),
        tenant_id: 1
      };
      mockAcknowledgedAnomalies.push(newAnomaly);
      return newAnomaly;
    }

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/anomalies/acknowledge`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(anomaly)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Failed to acknowledge anomaly: ${res.status}`);
    }
    return res.json();
  },

  getAcknowledgedAnomalies: async (pipelineId: number) => {
    if (isSimulated) {
      return mockAcknowledgedAnomalies.filter(a => a.pipeline_id === pipelineId);
    }

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/anomalies/acknowledged`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Failed to fetch acknowledged anomalies: ${res.status}`);
    }
    return res.json();
  },

  revokeAcknowledgedAnomaly: async (pipelineId: number, anomalyId: number) => {
    if (isSimulated) {
      mockAcknowledgedAnomalies = mockAcknowledgedAnomalies.filter(
        a => !(a.id === anomalyId && a.pipeline_id === pipelineId)
      );
      return { detail: "Ignored anomaly revoked successfully" };
    }

    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/anomalies/acknowledged/${anomalyId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Failed to revoke acknowledged anomaly: ${res.status}`);
    }
    return res.json();
  },

  getJobs: async (pipelineId?: number, tenantId: number = 1) => {
    if (isSimulated) {
      return pipelineId ? mockJobs.filter(j => j.pipeline_id === pipelineId) : mockJobs;
    }
    try {
      const res = await fetch(`${BASE_API_URL}/pipelines/jobs/?tenant_id=${tenantId}`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        const items: any[] = Array.isArray(data) ? data : (data.items ?? []);
        return pipelineId ? items.filter((j: any) => j.pipeline_id === pipelineId) : items;
      }
      return mockJobs;
    } catch (e) {
      console.error("Failed to fetch live validation jobs: ", e);
      return mockJobs;
    }
  },

  deleteJob: async (jobId: number) => {
    if (isSimulated) {
      mockJobs = mockJobs.filter(j => j.id !== jobId);
      return { detail: "Job deleted successfully" };
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/${jobId}`, {
      method: "DELETE",
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete validation run");
    }
  },

  bulkDeleteJobs: async (jobIds: number[]) => {
    if (isSimulated) {
      mockJobs = mockJobs.filter(j => !jobIds.includes(j.id));
      return { detail: `Successfully deleted ${jobIds.length} validation runs.` };
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/bulk-delete`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ job_ids: jobIds })
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "Failed to delete validation runs");
    }
    return res.json();
  },


  // --- PIP-002: Clone pipeline ---
  clonePipeline: async (pipelineId: number, targetEnvId?: number, targetSourceConnId?: number, targetTargetConnId?: number) => {
    let url = `${BASE_API_URL}/pipelines/${pipelineId}/clone`;
    const params = new URLSearchParams();
    if (targetEnvId) params.append("target_env_id", targetEnvId.toString());
    if (targetSourceConnId) params.append("target_source_conn_id", targetSourceConnId.toString());
    if (targetTargetConnId) params.append("target_target_conn_id", targetTargetConnId.toString());
    if (params.toString()) {
      url += `?${params.toString()}`;
    }
    const res = await fetch(url, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to clone pipeline");
    }
    return res.json();
  },

  // --- PIP-003: Bulk run ---
  bulkRunPipelines: async (pipelineIds: number[], tenantId: number = 1) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/bulk-run`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ pipeline_ids: pipelineIds, tenant_id: tenantId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to start bulk run");
    }
    return res.json();
  },

  // --- PIP-004: Export / Import pipeline config ---
  exportPipeline: (pipelineId: number) => {
    const token = localStorage.getItem("token");
    const url = `${BASE_API_URL}/pipelines/${pipelineId}/export`;
    const a = document.createElement("a");
    a.href = url;
    a.download = `pipeline-${pipelineId}.json`;
    // Fetch with auth then trigger download
    fetch(url, { headers: getAuthHeaders() })
      .then(r => r.blob())
      .then(blob => {
        const blobUrl = URL.createObjectURL(blob);
        a.href = blobUrl;
        a.click();
        URL.revokeObjectURL(blobUrl);
      });
  },

  importPipeline: async (tenantId: number, sourceConnId: number, targetConnId: number, config: object) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/import`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ tenant_id: tenantId, source_conn_id: sourceConnId, target_conn_id: targetConnId, config }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Failed to import pipeline");
    }
    return res.json();
  },

  // --- REP-002: Export job results ---
  exportJobResults: (jobId: number, format: "csv" | "json" = "csv") => {
    const url = `${BASE_API_URL}/pipelines/jobs/${jobId}/export?format=${format}`;
    fetch(url, { headers: getAuthHeaders() })
      .then(r => r.blob())
      .then(blob => {
        const ext = format === "json" ? "json" : "csv";
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `job-${jobId}-results.${ext}`;
        a.click();
        URL.revokeObjectURL(blobUrl);
      });
  },

  downloadMismatchExport: (jobId: number, category: "combined" | "value_mismatches" | "not_in_target" | "not_in_source"): Promise<void> => {
    const url = `${BASE_API_URL}/pipelines/jobs/${jobId}/download-mismatches?category=${category}`;
    const filename = category === "combined" ? `job-${jobId}-exceptions.csv` : `job-${jobId}-${category}.csv`;
    return fetch(url, { headers: getAuthHeaders() })
      .then(r => {
        if (!r.ok) return r.json().then(e => { throw new Error(e.detail || "Download failed"); });
        return r.blob();
      })
      .then(blob => {
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(blobUrl);
      });
  },

  // --- MON-004: Quality score history ---
  getQualityHistory: async (pipelineId: number, limit = 30) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/${pipelineId}/quality-history?limit=${limit}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to fetch quality history");
    return res.json() as Promise<{
      pipeline_id: number;
      current_score: number | null;
      history: { job_id: number; run_at: string | null; status: string; score: number; total_checks: number; anomalies: number }[];
    }>;
  },

  // --- MON-005: Compare two runs ---
  compareJobs: async (jobA: number, jobB: number) => {
    const res = await fetch(`${BASE_API_URL}/pipelines/jobs/compare?job_a=${jobA}&job_b=${jobB}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to compare jobs");
    return res.json();
  },

  // --- REP-003: Column Profiling ---
  profileTableColumns: async (connId: number, table: string, columns: string[] = []) => {
    const params = new URLSearchParams({ table });
    if (columns.length > 0) params.set("columns", columns.join(","));
    const res = await fetch(`${BASE_API_URL}/pipelines/connections/${connId}/profile?${params}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error("Failed to profile table columns");
    return res.json();
  },

  // --- WebSocket Streaming ---
  getWSUrl: (_pipelineId: number) => {
    return `${BASE_WS_URL}/ai/ws/generate-pyspark-test`;
  },

  // --- System Health & Metrics ---
  getSystemHealth: async () => {
    if (isSimulated) {
      // Return rich simulated health data
      return {
        overall_status: "healthy",
        checked_at: new Date().toISOString(),
        services: [
          { name: "FastAPI Backend", key: "backend", status: "healthy", latency_ms: 12, description: "Core REST API & WebSocket server", version: "1.0.0" },
          { name: "PostgreSQL Database", key: "postgres", status: "healthy", latency_ms: 4, description: "Primary relational data store" },
          { name: "Ollama AI Inference", key: "ollama", status: "unreachable", latency_ms: null, description: "Local LLM inference engine for CrewAI agents", error: "Connection refused (simulated)" }
        ]
      };
    }
    try {
      const res = await fetch(`${BASE_API_URL}/system/health`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return null;
    } catch {
      return null;
    }
  },

  getSystemMetrics: async () => {
    if (isSimulated) {
      return {
        cpu: { usage_percent: Math.round(20 + Math.random() * 40), core_count: 8 },
        memory: { usage_percent: Math.round(45 + Math.random() * 20), used_gb: 7.2, total_gb: 16 },
        disk: { usage_percent: 62, used_gb: 248, total_gb: 400 }
      };
    }
    try {
      const res = await fetch(`${BASE_API_URL}/system/metrics`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return null;
    } catch {
      return null;
    }
  },

  getBackendLogs: async (limit: number = 50) => {
    if (isSimulated) {
      const services = ['FastAPI', 'Scheduler', 'ValidationEngine', 'CrewAI', 'DB'];
      const levels = ['INFO', 'INFO', 'INFO', 'WARN', 'ERROR'];
      const msgs: Record<string, string[]> = {
        FastAPI: ['GET /api/v1/pipelines/ 200 4ms', 'POST /api/v1/pipelines/1/run 200 12ms', 'WebSocket /ai/ws connected'],
        Scheduler: ['Checking scheduled pipelines...', 'Pipeline #2 scheduled for next run', 'No overdue pipelines found'],
        ValidationEngine: ['Job #14 started — bronze_sales vs gold_sales_agg', 'Schema check passed (12 columns each)', 'Row count: src=4821 tgt=4820 — 1 mismatch'],
        CrewAI: ['LLM provider: ollama (mistral:7b)', 'Agent inference timeout after 30s', 'Falling back to rule-based analysis'],
        DB: ['SQLite pool: 3/5 connections active', 'Query executed in 2ms', 'Vacuum scheduled for off-peak hours'],
      };
      const now = Date.now();
      return Array.from({ length: limit }, (_, i) => {
        const svc = services[Math.floor(Math.random() * services.length)];
        const lvl = levels[Math.floor(Math.random() * levels.length)];
        const msg = msgs[svc][Math.floor(Math.random() * msgs[svc].length)];
        const ts = new Date(now - (limit - i) * 3200).toISOString();
        return { ts, level: lvl, service: svc, message: msg };
      });
    }
    try {
      const res = await fetch(`${BASE_API_URL}/system/logs?limit=${limit}`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return [];
    } catch { return []; }
  },

  getDbTableStats: async () => {
    if (isSimulated) {
      return [
        { table: 'pipelines', rows: mockPipelines.length, size_kb: 48 },
        { table: 'validation_jobs', rows: mockJobs.length, size_kb: 312 },
        { table: 'validation_results', rows: mockJobs.length * 6, size_kb: 1840 },
        { table: 'data_connections', rows: mockConnections.length, size_kb: 24 },
        { table: 'users', rows: 4, size_kb: 8 },
        { table: 'tenants', rows: 1, size_kb: 4 },
        { table: 'alert_channels', rows: 3, size_kb: 16 },
        { table: 'alert_logs', rows: 12, size_kb: 64 },
      ];
    }
    try {
      const res = await fetch(`${BASE_API_URL}/system/db-stats`, { headers: getAuthHeaders() });
      if (res.ok) return res.json();
      return [];
    } catch { return []; }
  },

  // --- SMTP Configuration ---
  getSmtpConfig: async () => {
    if (isSimulated) return {
      smtp_host: "smtp.gmail.com", smtp_port: 587, smtp_username: "",
      smtp_from_email: "alerts@dequa-etl.io", smtp_use_tls: true, has_password: false
    };
    const res = await fetch(`${BASE_API_URL}/notifications/smtp-config`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error("Failed to fetch SMTP config");
    return res.json();
  },

  updateSmtpConfig: async (payload: any) => {
    if (isSimulated) return { detail: "SMTP configuration saved" };
    const res = await fetch(`${BASE_API_URL}/notifications/smtp-config`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to save SMTP config"); }
    return res.json();
  },

  // --- Data Lineage ---
  getPipelineLineage: async (tenantId: number = 1) => {
    let rawPipelines: any[] = [];
    let connsList: any[] = [];
    let jobsList: any[] = [];

    if (isSimulated) {
      rawPipelines = mockPipelines;
      connsList = mockConnections;
      jobsList = mockJobs;
    } else {
      try {
        const [pipes, conns, jobs] = await Promise.all([
          fetch(`${BASE_API_URL}/pipelines/?tenant_id=${tenantId}`, { headers: getAuthHeaders() }).then(r => r.json()),
          fetch(`${BASE_API_URL}/connections/tenant/${tenantId}`, { headers: getAuthHeaders() }).then(r => r.json()),
          fetch(`${BASE_API_URL}/pipelines/jobs/?tenant_id=${tenantId}`, { headers: getAuthHeaders() }).then(r => r.json()),
        ]);
        rawPipelines = Array.isArray(pipes) ? pipes : (pipes?.items ?? []);
        connsList = Array.isArray(conns) ? conns : (conns?.items ?? []);
        jobsList = Array.isArray(jobs) ? jobs : (jobs?.items ?? []);
      } catch (e) {
        console.error("Failed to load getPipelineLineage:", e);
        return [];
      }
    }

    return rawPipelines.map((p: any) => ({
      pipeline: p,
      sourceConnection: connsList.find((c: any) => c.id === p.source_conn_id) || null,
      targetConnection: connsList.find((c: any) => c.id === p.target_conn_id) || null,
      lastJob: jobsList.filter((j: any) => j.pipeline_id === p.id).slice(-1)[0] || null,
    }));
  },

  // ── AI API Usage Statistics ───────────────────────────────────────────────
  getAiUsage: async () => {
    if (isSimulated) {
      return {
        all_time:   { calls: 42, tokens: 86400, cost: 0.025 },
        today:      { calls: 3,  tokens: 6200,  cost: 0.002 },
        this_month: { calls: 28, tokens: 57300, cost: 0.018 },
        daily_series: Array.from({ length: 14 }, (_, i) => ({
          date: new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10),
          calls: Math.floor(Math.random() * 6),
          tokens: Math.floor(Math.random() * 12000),
          cost: +(Math.random() * 0.004).toFixed(6),
        })),
        by_provider: [
          { provider: 'gemini', calls: 25, tokens: 51000, cost: 0.015 },
          { provider: 'ollama', calls: 17, tokens: 35400, cost: 0.0 },
        ],
        by_call_type: [
          { call_type: 'diagnose',      calls: 18, tokens: 36000, cost: 0.011 },
          { call_type: 'chat',          calls: 12, tokens: 24600, cost: 0.008 },
          { call_type: 'generate_test', calls: 7,  tokens: 14300, cost: 0.004 },
          { call_type: 'auto_document', calls: 5,  tokens: 11500, cost: 0.002 },
        ],
      };
    }
    const res = await fetch(`${BASE_API_URL}/system/ai-usage`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch AI usage stats');
    return res.json();
  },

  // ── #104 — Weekly Digest Trigger ──────────────────────────────────────────
  triggerWeeklyDigest: async () => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 900));
      return {
        message: "Digest triggered — email delivery in progress",
        summary: {
          total_pipelines: mockPipelines.length,
          total_jobs: mockJobs.length,
          passed_jobs: mockJobs.filter(j => j.status === 'passed').length,
          failed_jobs: mockJobs.filter(j => j.status === 'failed').length,
          pass_rate: mockJobs.length > 0 ? Math.round(mockJobs.filter(j => j.status === 'passed').length / mockJobs.length * 1000) / 10 : 100,
          top_failing: mockPipelines
            .filter(p => mockJobs.some(j => j.pipeline_id === p.id && j.status === 'failed'))
            .map(p => `${p.name} (${mockJobs.filter(j => j.pipeline_id === p.id && j.status === 'failed').length} failures)`)
            .slice(0, 3),
        }
      };
    }
    const res = await fetch(`${BASE_API_URL}/system/digest/trigger`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Digest trigger failed'); }
    return res.json();
  },

  // ── #105 — Column Profiling ───────────────────────────────────────────────
  getColumnProfile: async (connectionId: number, tableName: string, columnName: string) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 600));
      const numericCols = ['amount', 'total_amount', 'id', 'price', 'revenue', 'count'];
      const isNumeric = numericCols.some(n => columnName.toLowerCase().includes(n));
      return {
        column: columnName,
        table: tableName,
        data_type: isNumeric ? 'INTEGER' : 'VARCHAR',
        row_count: 10500,
        null_count: Math.floor(Math.random() * 50),
        null_pct: +(Math.random() * 2).toFixed(1),
        distinct_count: isNumeric ? Math.floor(Math.random() * 5000 + 1000) : Math.floor(Math.random() * 200 + 20),
        min_value: isNumeric ? String(Math.floor(Math.random() * 100)) : null,
        max_value: isNumeric ? String(Math.floor(Math.random() * 9000 + 1000)) : null,
        avg_value: isNumeric ? String(+(Math.random() * 4500 + 200).toFixed(2)) : null,
        top_values: isNumeric
          ? null
          : ['active', 'inactive', 'pending', 'archived', 'deleted'].slice(0, 4).map((v, i) => ({ value: v, count: 1200 - i * 200 })),
      };
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/tables/${encodeURIComponent(tableName)}/columns/${encodeURIComponent(columnName)}/profile`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to fetch column profile'); }
    return res.json();
  },

  // ── #108 — dbt Model Discovery ────────────────────────────────────────────
  getDbtModels: async (connectionId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 700));
      return [
        { name: 'dim_customers', schema: 'marts', description: 'Customer dimension table with SCD Type 2 history', tags: ['dimension', 'core'], row_estimate: 48200 },
        { name: 'fct_orders', schema: 'marts', description: 'Fact table of all customer orders post-fulfillment', tags: ['fact', 'orders'], row_estimate: 2100000 },
        { name: 'fct_revenue', schema: 'marts', description: 'Revenue aggregated by product, region and month', tags: ['fact', 'finance'], row_estimate: 84000 },
        { name: 'stg_payments', schema: 'staging', description: 'Staging layer from Stripe payment events', tags: ['staging', 'stripe'], row_estimate: 312000 },
        { name: 'stg_crm_leads', schema: 'staging', description: 'Raw CRM leads from Salesforce sync', tags: ['staging', 'salesforce'], row_estimate: 18700 },
        { name: 'int_order_items', schema: 'intermediate', description: 'Denormalized order items with product enrichment', tags: ['intermediate'], row_estimate: 8900000 },
        { name: 'dim_products', schema: 'marts', description: 'Product catalog with categories and pricing tiers', tags: ['dimension', 'catalog'], row_estimate: 3200 },
        { name: 'mart_marketing', schema: 'marts', description: 'Marketing attribution and campaign performance', tags: ['marketing', 'analytics'], row_estimate: 92000 },
      ];
    }
    const res = await fetch(`${BASE_API_URL}/connections/${connectionId}/dbt-models`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to fetch dbt models'); }
    return res.json();
  },

  // ── #109 — Environment Management (backend-enforced) ───────────────────────
  getEnvironments: async (): Promise<EnvironmentConfig[]> => {
    if (isSimulated) return DEFAULT_ENVIRONMENTS;
    const res = await fetch(`${BASE_API_URL}/environments/`, { headers: getAuthHeaders() });
    if (!res.ok) { handleAuthError(res); return DEFAULT_ENVIRONMENTS; }
    const data = await res.json();
    return (data as any[]).map(toEnvironmentConfig);
  },

  createEnvironment: async (payload: { name: string; label: string; color?: string; description?: string; is_prod?: boolean; is_default?: boolean }): Promise<EnvironmentConfig> => {
    const res = await fetch(`${BASE_API_URL}/environments/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Failed to create environment'); }
    return toEnvironmentConfig(await res.json());
  },

  updateEnvironment: async (id: string, payload: { label?: string; color?: string; description?: string; is_prod?: boolean; is_default?: boolean }): Promise<EnvironmentConfig> => {
    const res = await fetch(`${BASE_API_URL}/environments/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Failed to update environment'); }
    return toEnvironmentConfig(await res.json());
  },

  deleteEnvironment: async (id: string): Promise<void> => {
    const res = await fetch(`${BASE_API_URL}/environments/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok && res.status !== 204) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Failed to delete environment'); }
  },

  getEnvironment: (): string => {
    return localStorage.getItem('dequa_environment') || '';
  },

  setEnvironment: (env: string) => {
    localStorage.setItem('dequa_environment', env);
  },

  // ── #104 — Scheduled Reports CRUD ────────────────────────────────────────
  getScheduledReports: async (tenantId: number = 1) => {
    if (isSimulated) {
      return [
        { id: 1, name: "Weekly Pipeline Digest", frequency: "weekly", recipients: ["admin@dequa.com"], is_active: true, include_failed_only: false, created_at: "2026-05-20T08:00:00Z", last_sent_at: null, next_send_at: "2026-06-01T08:00:00Z" },
        { id: 2, name: "Daily Failure Alert", frequency: "daily", recipients: ["oncall@dequa.com", "admin@dequa.com"], is_active: false, include_failed_only: true, created_at: "2026-05-22T10:00:00Z", last_sent_at: "2026-05-24T08:00:00Z", next_send_at: "2026-05-25T08:00:00Z" },
      ];
    }
    const res = await fetch(`${BASE_API_URL}/reports/tenant/${tenantId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to fetch scheduled reports"); }
    return res.json();
  },

  createScheduledReport: async (payload: { name: string; frequency: string; recipients: string[]; include_failed_only: boolean; tenant_id: number; environment_id?: number }) => {
    if (isSimulated) {
      return { id: Date.now(), ...payload, is_active: true, created_at: new Date().toISOString(), last_sent_at: null, next_send_at: new Date(Date.now() + 86400000).toISOString() };
    }
    const res = await fetch(`${BASE_API_URL}/reports/`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to create scheduled report"); }
    return res.json();
  },

  updateScheduledReport: async (reportId: number, payload: Partial<{ name: string; frequency: string; recipients: string[]; include_failed_only: boolean; is_active: boolean; environment_id: number }>) => {
    if (isSimulated) return { id: reportId, ...payload };
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}`, {
      method: "PUT",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to update scheduled report"); }
    return res.json();
  },

  deleteScheduledReport: async (reportId: number) => {
    if (isSimulated) return;
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}`, { method: "DELETE", headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to delete scheduled report"); }
  },

  sendReportNow: async (reportId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 800));
      return { detail: "Report dispatched to 1 recipient(s) (simulated)" };
    }
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}/send-now`, { method: "POST", headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to send report"); }
    return res.json();
  },

  cloneScheduledReport: async (reportId: number, targetEnvId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 500));
      return { id: Math.floor(Math.random() * 1000) };
    }
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}/clone?target_env_id=${targetEnvId}`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to clone scheduled report"); }
    return res.json();
  },

  downloadScheduledReportHTML: async (reportId: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 400));
      return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Weekly Data Quality Summary - Dequa Quality Report</title>
        <style>
          body { font-family: sans-serif; padding: 40px; color: #1e293b; }
          h1 { color: #0f172a; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
          .badge { background: #dcfce7; color: #15803d; padding: 3px 8px; border-radius: 99px; font-size: 10px; font-weight: bold; }
        </style>
      </head>
      <body>
        <h1>Weekly Data Quality Summary</h1>
        <p>This is a simulated high-fidelity print-ready data quality report summary digest.</p>
        <p>Status: <span class="badge">98.4% Composite DQS</span></p>
        <p>Generated: ${new Date().toLocaleDateString()}</p>
      </body>
      </html>
      `;
    }
    const res = await fetch(`${BASE_API_URL}/reports/${reportId}/download`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "Failed to download scheduled report HTML"); }
    return res.text();
  },

  // ── #107 — Great Expectations suite import ────────────────────────────────
  importGESuite: async (suite: any, tenantId: number, pipelineId?: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 600));
      const expectations = suite.expectations || [];
      const rules = expectations.slice(0, 8).map((e: any) => ({
        type: e.expectation_type?.replace("expect_column_values_to_", "").replace("expect_", "") || "custom",
        column: e.kwargs?.column,
        min: e.kwargs?.min_value,
        max: e.kwargs?.max_value,
      })).filter((r: any) => r.column || r.type);
      return { detail: `Parsed ${rules.length} rules from '${suite.expectation_suite_name || "suite"}' (simulated)`, rules };
    }
    const res = await fetch(`${BASE_API_URL}/pipelines/import-ge-suite`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ suite, tenant_id: tenantId, pipeline_id: pipelineId ?? null }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || "GE suite import failed"); }
    return res.json();
  },

  // ── #111 — Global Search ─────────────────────────────────────────────────
  globalSearch: async (query: string) => {
    const q = query.toLowerCase().trim();
    if (!q) return { pipelines: [], connections: [], jobs: [], alerts: [] };

    if (isSimulated) {
      const pipelines = mockPipelines.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.source_table.toLowerCase().includes(q) ||
        p.target_table.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
      const connections = mockConnections.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.db_type.toLowerCase().includes(q)
      );
      const jobs = mockJobs.filter(j =>
        String(j.id).includes(q) ||
        j.status.toLowerCase().includes(q) ||
        mockPipelines.find(p => p.id === j.pipeline_id)?.name.toLowerCase().includes(q)
      );
      const alerts = mockAlertFeeds.filter(a =>
        a.message.toLowerCase().includes(q) ||
        a.pipeline_name.toLowerCase().includes(q) ||
        a.severity.toLowerCase().includes(q)
      );
      return { pipelines, connections, jobs, alerts };
    }

    // Live mode — fetch real data in parallel and filter client-side
    const userStr = localStorage.getItem('dequa_user');
    const tenantId = userStr ? (JSON.parse(userStr).tenant_id || 1) : 1;
    try {
      const [pRes, cRes, jRes] = await Promise.allSettled([
        fetch(`${BASE_API_URL}/pipelines/tenant/${tenantId}`, { headers: getAuthHeaders() }),
        fetch(`${BASE_API_URL}/connections/tenant/${tenantId}`, { headers: getAuthHeaders() }),
        fetch(`${BASE_API_URL}/jobs/?tenant_id=${tenantId}&limit=500`, { headers: getAuthHeaders() }),
      ]);

      const rawP = pRes.status === 'fulfilled' && pRes.value.ok ? await pRes.value.json() : [];
      const rawC = cRes.status === 'fulfilled' && cRes.value.ok ? await cRes.value.json() : [];
      const rawJ = jRes.status === 'fulfilled' && jRes.value.ok ? await jRes.value.json() : [];

      const allPipelines: any[] = Array.isArray(rawP) ? rawP : (rawP.items ?? []);
      const allConnections: any[] = Array.isArray(rawC) ? rawC : (rawC.items ?? []);
      const allJobs: any[] = Array.isArray(rawJ) ? rawJ : (rawJ.items ?? []);

      const pipelines = allPipelines.filter(p =>
        p.name?.toLowerCase().includes(q) ||
        p.source_table?.toLowerCase().includes(q) ||
        p.target_table?.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
      const connections = allConnections.filter(c =>
        c.name?.toLowerCase().includes(q) ||
        c.db_type?.toLowerCase().includes(q)
      );
      const jobs = allJobs.filter(j =>
        String(j.id).includes(q) ||
        j.status?.toLowerCase().includes(q) ||
        allPipelines.find(p => p.id === j.pipeline_id)?.name?.toLowerCase().includes(q)
      );

      return { pipelines, connections, jobs, alerts: [] };
    } catch {
      return { pipelines: [], connections: [], jobs: [], alerts: [] };
    }
  },

  // ── Scheduler (APScheduler) ──────────────────────────────────────────────
  getSchedulerStatus: async () => {
    if (isSimulated) return { running: true, job_count: 2, engine: 'apscheduler' };
    const res = await fetch(`${BASE_API_URL}/scheduler/status`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch scheduler status');
    return res.json();
  },

  getSchedulerJobs: async () => {
    if (isSimulated) {
      return {
        jobs: [
          { pipeline_id: 1, job_id: 'pipeline_1', name: 'Dequa | Bronze Sales Reconciliation', next_run_time: new Date(Date.now() + 3600000).toISOString(), paused: false, trigger: 'cron[hour=\'0\', minute=\'0\']' },
          { pipeline_id: 2, job_id: 'pipeline_2', name: 'Dequa | Gold Aggregation Check', next_run_time: new Date(Date.now() + 7200000).toISOString(), paused: false, trigger: 'cron[hour=\'12\', minute=\'0\']' },
        ]
      };
    }
    const res = await fetch(`${BASE_API_URL}/scheduler/jobs`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch scheduled jobs');
    return res.json();
  },

  getPipelineNextRun: async (pipelineId: number) => {
    if (isSimulated) return { pipeline_id: pipelineId, next_run_time: new Date(Date.now() + 3600000).toISOString(), paused: false };
    try {
      const res = await fetch(`${BASE_API_URL}/scheduler/jobs/${pipelineId}`, { headers: getAuthHeaders() });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      return res.json();
    } catch { return null; }
  },

  pausePipelineSchedule: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/scheduler/jobs/${pipelineId}/pause`, {
      method: 'POST', headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to pause schedule'); }
    return res.json();
  },

  resumePipelineSchedule: async (pipelineId: number) => {
    const res = await fetch(`${BASE_API_URL}/scheduler/jobs/${pipelineId}/resume`, {
      method: 'POST', headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to resume schedule'); }
    return res.json();
  },

  syncSchedules: async () => {
    const res = await fetch(`${BASE_API_URL}/scheduler/sync`, { method: 'POST', headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to sync schedules');
    return res.json();
  },

  chat: async (query: string, context: any, provider = 'ollama', customAgentId?: number) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 800));
      return getSimulatedChatResponse(query, context, provider);
    }
    const res = await fetch(`${BASE_API_URL}/ai/chat`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ query, context, provider, custom_agent_id: customAgentId })
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Chat request failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  validateData: async (payload: {
    source_connection_id: number;
    source_table?: string;
    target_connection_id: number;
    target_table?: string;
    key_columns: string[];
    compare_columns: any[];
    provider?: string;
    custom_agent_id?: number;
    source_query?: string;
    target_query?: string;
  }) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      return getSimulatedValidationResponse(payload as any);
    }
    const res = await fetch(`${BASE_API_URL}/ai/validate-data`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Data validation request failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  autoDocument: async (payload: {
    connection_id: number;
    table_name: string;
    columns: string[];
    provider?: string;
  }) => {
    if ((apiService as any).isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 800));
      return {
        status: 'success',
        data: payload.columns.map(col => ({
          column: col,
          description: `${col.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())} — AI-generated description for data quality documentation.`
        })),
        token_usage: { prompt_tokens: 120, completion_tokens: 200, total_tokens: 320, estimated_cost: 0, provider: 'ollama', model: 'mistral' }
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai/auto-document`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Auto-document request failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  liveCheck: async (payload: {
    check: string;
    source_connection_id: number;
    source_table: string;
    target_connection_id?: number | null;
    target_table?: string | null;
    key_columns?: string[];
    columns?: string[];
  }) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 600));
      const src = { connection: 'Simulated Source', table: payload.source_table, row_count: 1000 };
      const tgt = payload.target_table ? { connection: 'Simulated Target', table: payload.target_table, row_count: 998 } : null;
      return {
        status: 'success',
        data: {
          check: payload.check,
          source: src,
          target: tgt,
          comparison: payload.check === 'row_count' && tgt ? { match: false, difference: 2 } : null,
        },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai/live-check`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Live check failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  dryRunScript: async (payload: {
    pyspark_code: string;
    source_connection_id: number;
    source_table: string;
    target_connection_id?: number | null;
    target_table?: string | null;
  }) => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      return {
        status: 'success',
        logs: [
          "⚡ Initializing PySpark local dry-run worker...",
          "⚙️ Checking script syntax and structure... [PASSED]",
          "🔌 Establishing connection to Simulated Source...",
          "🔌 Establishing connection to Simulated Target...",
          `📊 Table count (Simulated Source.${payload.source_table}): 1000 rows`,
          `📊 Table count (Simulated Target.${payload.target_table || 'N/A'}): 998 rows`,
          "🧪 Running data reconciliation checks...",
          "✅ Dry run completed successfully! No issues found."
        ]
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai/dry-run`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.detail || `Dry run execution failed (HTTP ${res.status})`);
    }
    return res.json();
  },

  // ── AI Provider Configurations ─────────────────────────────────────────────
  getProviderConfigs: async () => {
    if (isSimulated) {
      try {
        const raw = localStorage.getItem('dequa_llm_provider_configs');
        if (raw) {
          const stored = JSON.parse(raw);
          const defaultKey = localStorage.getItem('dequa_llm_default_provider') || 'ollama';
          return Object.entries(stored).map(([k, v]: [string, any]) => ({
            provider_key: k,
            enabled: v.enabled,
            model: v.model,
            custom_url: v.customUrl,
            is_default: k === defaultKey,
            has_api_key: !!v.apiKey
          }));
        }
      } catch (e) { /* ignore */ }
      const supported = ["ollama", "gemini", "openai", "groq", "mistral", "custom"];
      return supported.map(pk => ({
        provider_key: pk,
        enabled: pk === "ollama",
        model: pk === "ollama" ? "mistral" : (pk === "gemini" ? "gemini-2.5-flash" : (pk === "openai" ? "gpt-4o" : (pk === "groq" ? "llama3-70b-8192" : (pk === "mistral" ? "mistral-large-latest" : "")))),
        custom_url: "",
        is_default: pk === "ollama",
        has_api_key: false
      }));
    }
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch AI provider configurations');
    return res.json();
  },

  saveProviderConfig: async (providerKey: string, payload: { enabled?: boolean; apiKey?: string; model?: string; customUrl?: string; is_default?: boolean }) => {
    if (isSimulated) {
      try {
        const raw = localStorage.getItem('dequa_llm_provider_configs');
        const configs = raw ? JSON.parse(raw) : {};
        configs[providerKey] = {
          enabled: payload.enabled !== undefined ? payload.enabled : (configs[providerKey]?.enabled || false),
          apiKey: payload.apiKey !== undefined ? payload.apiKey : (configs[providerKey]?.apiKey || ""),
          model: payload.model !== undefined ? payload.model : (configs[providerKey]?.model || ""),
          customUrl: payload.customUrl !== undefined ? payload.customUrl : (configs[providerKey]?.customUrl || ""),
        };
        localStorage.setItem('dequa_llm_provider_configs', JSON.stringify(configs));
        if (payload.is_default) {
          localStorage.setItem('dequa_llm_default_provider', providerKey);
        }
        return {
          provider_key: providerKey,
          enabled: configs[providerKey].enabled,
          model: configs[providerKey].model,
          custom_url: configs[providerKey].customUrl,
          is_default: payload.is_default || false,
          has_api_key: !!configs[providerKey].apiKey
        };
      } catch (e) {
        throw new Error('Simulated update failed');
      }
    }
    const apiPayload = {
      enabled: payload.enabled,
      api_key: payload.apiKey,
      model: payload.model,
      custom_url: payload.customUrl,
      is_default: payload.is_default
    };
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers/${providerKey}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(apiPayload)
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Failed to save AI provider configuration');
    }
    return res.json();
  },

  setDefaultProvider: async (providerKey: string) => {
    if (isSimulated) {
      localStorage.setItem('dequa_llm_default_provider', providerKey);
      return { status: "success", default_provider: providerKey };
    }
    const res = await fetch(`${BASE_API_URL}/ai/llm-providers/default/${providerKey}`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'Failed to set default AI provider');
    }
    return res.json();
  },

  // ── Custom Agents ─────────────────────────────────────────────────────────
  getCustomAgents: async () => {
    if (isSimulated) return mockCustomAgents;
    const res = await fetch(`${BASE_API_URL}/custom-agents/`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch custom agents');
    return res.json();
  },

  createCustomAgent: async (agent: any) => {
    if (isSimulated) {
      const newAgent = { ...agent, id: mockCustomAgents.length + 1, created_at: new Date().toISOString() };
      mockCustomAgents.push(newAgent);
      return newAgent;
    }
    const res = await fetch(`${BASE_API_URL}/custom-agents/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(agent)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to create custom agent'); }
    return res.json();
  },

  updateCustomAgent: async (id: number, agent: any) => {
    if (isSimulated) {
      const idx = mockCustomAgents.findIndex(a => a.id === id);
      if (idx !== -1) {
        mockCustomAgents[idx] = { ...mockCustomAgents[idx], ...agent };
        return mockCustomAgents[idx];
      }
      throw new Error('Custom agent not found');
    }
    const res = await fetch(`${BASE_API_URL}/custom-agents/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(agent)
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to update custom agent'); }
    return res.json();
  },

  deleteCustomAgent: async (id: number) => {
    if (isSimulated) {
      mockCustomAgents = mockCustomAgents.filter(a => a.id !== id);
      return;
    }
    const res = await fetch(`${BASE_API_URL}/custom-agents/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to delete custom agent'); }
  },

  getRagContext: async () => {
    if (isSimulated) {
      return {
        status: 'success',
        generated_at: new Date().toISOString(),
        pipelines: [
          { id: 1, name: 'Bronze → Gold Sales', source_table: 'BRONZE_SALES', target_table: 'GOLD_SALES_AGG', status: 'active', schedule: '0 2 * * *' },
          { id: 2, name: 'Retail Inventory Sync', source_table: 'RAW_INVENTORY', target_table: 'CLEAN_INVENTORY', status: 'active', schedule: 'manual' },
        ],
        recent_jobs: [
          { id: 101, pipeline_id: 1, status: 'passed', started_at: new Date(Date.now() - 3600000).toISOString(), completed_at: new Date(Date.now() - 3400000).toISOString(), error_message: null, row_count_source: 48200, row_count_target: 48198 },
          { id: 100, pipeline_id: 2, status: 'failed', started_at: new Date(Date.now() - 7200000).toISOString(), completed_at: new Date(Date.now() - 7100000).toISOString(), root_cause: 'Null values in non-nullable column: customer_id' },
        ],
        failed_jobs_last_24h: [
          { id: 100, pipeline_id: 2, root_cause: 'Null values in non-nullable column: customer_id', started_at: new Date(Date.now() - 7200000).toISOString() },
        ],
        open_incidents: [
          { id: 5, title: 'Null key column in Inventory Sync', severity: 'high', status: 'open', pipeline_name: 'Retail Inventory Sync', created_at: new Date(Date.now() - 7200000).toISOString() },
        ],
        recent_alerts: [
          { id: 11, pipeline_name: 'Bronze → Gold Sales', severity: 'info', status: 'passed', message: 'Validation passed: 48200 rows reconciled', created_at: new Date(Date.now() - 3400000).toISOString() },
          { id: 10, pipeline_name: 'Retail Inventory Sync', severity: 'high', status: 'failed', message: 'Null values in non-nullable column: customer_id', created_at: new Date(Date.now() - 7100000).toISOString() },
        ],
        connections: [
          { id: 1, name: 'SQLite Bronze Source', db_type: 'sqlite' },
          { id: 2, name: 'SQLite Gold Target', db_type: 'sqlite' },
        ],
        summary: { total_pipelines: 2, total_recent_jobs: 2, failed_jobs_24h: 1, open_incidents: 1 },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai/context`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to fetch RAG context');
    return res.json();
  },

  // --- Observability & Incidents (Phase 7) ---
  getIncidents: async () => {
    if (isSimulated) return mockIncidents;
    const res = await fetch(`${BASE_API_URL}/incidents/`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch incidents: ${res.status}`); }
    return res.json();
  },

  createIncident: async (data: {
    pipeline_id: number;
    job_id?: number | null;
    title: string;
    description: string;
    severity?: string;
    status?: string;
  }) => {
    if (isSimulated) {
      const newIncident = {
        id: mockIncidents.length + 1,
        pipeline_id: data.pipeline_id,
        job_id: data.job_id ?? null,
        title: data.title,
        description: data.description,
        status: data.status || 'open',
        severity: data.severity || 'critical',
        assigned_to: null,
        jira_ticket_id: `DEQUA-${100 + mockIncidents.length}`,
        servicenow_ticket_id: `INC${1000 + mockIncidents.length}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      mockIncidents.unshift(newIncident as any);
      return newIncident;
    }
    const res = await fetch(`${BASE_API_URL}/incidents/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to create incident: ${res.status}`); }
    return res.json();
  },

  updateIncident: async (id: number, data: any) => {
    if (isSimulated) {
      const idx = mockIncidents.findIndex(inc => inc.id === id);
      if (idx === -1) throw new Error("Incident not found");
      const oldIncident = mockIncidents[idx];
      const newIncident = { ...oldIncident, ...data, updated_at: new Date().toISOString() };
      mockIncidents[idx] = newIncident as any;

      if (data.assigned_to !== undefined && data.assigned_to !== oldIncident.assigned_to) {
        if (data.assigned_to) {
          const emailAlert = {
            id: mockAlertFeeds.length + 1,
            tenant_id: 1,
            pipeline_name: mockPipelines.find(p => p.id === newIncident.pipeline_id)?.name || "",
            job_id: newIncident.job_id,
            severity: newIncident.severity,
            status: newIncident.status,
            channel_type: "email",
            message: `Incident INC-${newIncident.id} assigned to ${data.assigned_to}: '${newIncident.title}'`,
            is_read: false,
            recipient_email: data.assigned_to,
            created_at: new Date().toISOString()
          };
          mockAlertFeeds.unshift(emailAlert);

          mockNotificationChannels.forEach(chan => {
            if (chan.is_active) {
              const integrationAlert = {
                id: mockAlertFeeds.length + 1,
                tenant_id: 1,
                pipeline_name: mockPipelines.find(p => p.id === newIncident.pipeline_id)?.name || "",
                job_id: newIncident.job_id,
                severity: newIncident.severity,
                status: newIncident.status,
                channel_type: chan.channel_type,
                message: `[${chan.name}] Incident INC-${newIncident.id} assigned to ${data.assigned_to}: '${newIncident.title}'`,
                is_read: false,
                recipient_email: data.assigned_to,
                created_at: new Date().toISOString()
              };
              mockAlertFeeds.unshift(integrationAlert);
            }
          });

          window.dispatchEvent(new CustomEvent('dequa:new-alert'));
        }
      }
      return newIncident;
    }
    const res = await fetch(`${BASE_API_URL}/incidents/${id}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to update incident: ${res.status}`); }
    return res.json();
  },

  syncIncident: async (id: number) => {
    if (isSimulated) {
      const idx = mockIncidents.findIndex(inc => inc.id === id);
      if (idx !== -1) {
        const inc = mockIncidents[idx];
        // Simulated sync: refresh ticket metadata only — status is not changed automatically
        // (in production, status updates only if the external ticket is actually closed)
        const synced = {
          ...inc,
          jira_ticket_id: inc.jira_ticket_id || `DEQUA-${100 + idx}`,
          servicenow_ticket_id: inc.servicenow_ticket_id || `INC${1000 + idx}`,
          updated_at: new Date().toISOString(),
        };
        mockIncidents[idx] = synced as any;
        return mockIncidents[idx];
      }
      throw new Error("Incident not found");
    }
    const res = await fetch(`${BASE_API_URL}/incidents/${id}/sync`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to sync incident: ${res.status}`); }
    return res.json();
  },

  archiveIncident: async (id: number) => {
    if (isSimulated) {
      const idx = mockIncidents.findIndex((inc: any) => inc.id === id);
      if (idx !== -1) mockIncidents[idx] = { ...mockIncidents[idx], is_archived: true, updated_at: new Date().toISOString() } as any;
      return mockIncidents[idx] ?? null;
    }
    const res = await fetch(`${BASE_API_URL}/incidents/${id}/archive`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to archive incident: ${res.status}`); }
    return res.json();
  },

  unarchiveIncident: async (id: number) => {
    if (isSimulated) {
      const idx = mockIncidents.findIndex((inc: any) => inc.id === id);
      if (idx !== -1) mockIncidents[idx] = { ...mockIncidents[idx], is_archived: false, updated_at: new Date().toISOString() } as any;
      return mockIncidents[idx] ?? null;
    }
    const res = await fetch(`${BASE_API_URL}/incidents/${id}/unarchive`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to unarchive incident: ${res.status}`); }
    return res.json();
  },

  getArchivedIncidents: async () => {
    if (isSimulated) {
      return mockIncidents.filter((inc: any) => inc.is_archived === true);
    }
    const res = await fetch(`${BASE_API_URL}/incidents/?archived=true`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to fetch archived incidents: ${res.status}`); }
    return res.json();
  },

  deleteIncident: async (id: number) => {
    if (isSimulated) {
      const idx = mockIncidents.findIndex((inc: any) => inc.id === id);
      if (idx !== -1) mockIncidents.splice(idx, 1);
      return;
    }
    const res = await fetch(`${BASE_API_URL}/incidents/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (!res.ok) { handleAuthError(res); throw new Error(`Failed to delete incident: ${res.status}`); }
  },

  commentMention: async (incidentId: number, commentText: string, mentionedEmails: string[], commenter: string) => {
    if (isSimulated) {
      console.log(`[Simulated] Mention notification: ${mentionedEmails.join(', ')} in INC-${incidentId}`);
      const currentUser = apiService.getCurrentUser();
      const incident = mockIncidents.find(inc => inc.id === incidentId);
      const pipelineName = incident ? (mockPipelines.find(p => p.id === incident.pipeline_id)?.name || "N/A") : "N/A";
      
      mentionedEmails.forEach(email => {
        mockAlertFeeds.unshift({
          id: mockAlertFeeds.length + 1,
          tenant_id: currentUser?.tenant_id ?? 1,
          pipeline_name: pipelineName,
          job_id: incident?.job_id || null,
          severity: incident?.severity || "info",
          status: incident?.status || "open",
          channel_type: "email",
          message: `@mention notification sent to ${email} for INC-${incidentId}`,
          is_read: false,
          recipient_email: email,
          created_at: new Date().toISOString()
        });
      });
      window.dispatchEvent(new CustomEvent('dequa:new-alert'));
      return { status: 'success', notified: mentionedEmails };
    }
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/comment-mention`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ comment_text: commentText, mentioned_emails: mentionedEmails, commenter }),
    });
    if (!res.ok) {
      handleAuthError(res);
      let detail = `Failed to send mention notifications: ${res.status}`;
      try { const e = await res.json(); detail = e.detail || detail; } catch {}
      throw new Error(detail);
    }
    return res.json();
  },

  deduplicateAlerts: async () => {
    if (isSimulated) {
      return { merged: 0, groups: 0, message: 'Deduplication complete (simulated)' };
    }
    const res = await fetch(`${BASE_API_URL}/incidents/deduplicate-alerts`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    if (!res.ok) {
      handleAuthError(res);
      let detail = `Failed to deduplicate alerts: ${res.status}`;
      try { const e = await res.json(); detail = e.detail || detail; } catch {}
      throw new Error(detail);
    }
    return res.json();
  },

  getStatusPageData: async (tenantId: number = 1) => {
    if (isSimulated) {
      const pipelineSummaries = mockPipelines.map(p => {
        const jobs = mockJobs.filter(j => j.pipeline_id === p.id);
        const lastJob = jobs.length > 0 ? jobs[0] : null;
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          status: p.status,
          last_run_status: lastJob ? lastJob.status : "none",
          last_run_at: lastJob ? lastJob.started_at : null
        };
      });
      const passedCount = pipelineSummaries.filter(ps => ps.last_run_status === "passed").length;
      const totalChecked = pipelineSummaries.filter(ps => ps.last_run_status !== "none").length;
      const score = totalChecked > 0 ? Number(((passedCount / totalChecked) * 100).toFixed(1)) : 100.0;
      const status = score >= 95 ? "healthy" : score >= 80 ? "degraded" : "major_outage";

      return {
        overall_status: status,
        overall_score: score,
        pipelines: pipelineSummaries,
        incidents: mockIncidents.filter(inc => inc.created_at >= getRelativeISOString(7) || inc.status === "open"),
        checked_at: new Date().toISOString()
      };
    }
    const res = await fetch(`${BASE_API_URL}/status-pages/?tenant_id=${tenantId}`);
    if (!res.ok) throw new Error(`Failed to fetch status page data: ${res.status}`);
    return res.json();
  },

  diagnoseJob: async (jobId: number, provider: string = "ollama") => {
    if (isSimulated) {
      await new Promise(resolve => setTimeout(resolve, 1500));
      const job = mockJobs.find(j => j.id === jobId);
      if (job) {
        job.ai_root_cause_analysis = `### 🔍 AI Root Cause Diagnosis (Manual Trigger)
Based on an on-demand audit of execution anomalies:
1. **Anomaly Category:** Row Count Drift.
2. **Details:** Source table has 4 records, Target has 3 records.
3. **Probable Cause:** Out-of-sync ETL transaction sequence or write execution timeout.
4. **Remediation:** Rerun validation after triggering upstream extraction task.`;
        return { status: "success", text: job.ai_root_cause_analysis };
      }
      throw new Error("Job not found");
    }
    const res = await fetch(`${BASE_API_URL}/ai/diagnose`, {
      method: "POST",
      headers: getAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ job_id: jobId, provider })
    });
    if (!res.ok) throw new Error(`Diagnosis trigger failed: ${res.status}`);
    return res.json();
  },

  // ── Phase 8 F14: Format Profile CRUD ─────────────────────────────────────

  getFormatProfiles: async (tenantId: number) => {
    if (isSimulated) return { total: 0, items: [] };
    const res = await fetch(`${BASE_API_URL}/format-profiles/?tenant_id=${tenantId}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to fetch format profiles');
    return res.json();
  },

  createFormatProfile: async (payload: { name: string; description?: string; config: any; tenant_id: number }) => {
    if (isSimulated) return { ...payload, id: Date.now() };
    const res = await fetch(`${BASE_API_URL}/format-profiles/`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to create format profile'); }
    return res.json();
  },

  updateFormatProfile: async (profileId: number, payload: { name?: string; description?: string; config?: any }) => {
    if (isSimulated) return { id: profileId, ...payload };
    const res = await fetch(`${BASE_API_URL}/format-profiles/${profileId}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Failed to update format profile'); }
    return res.json();
  },

  deleteFormatProfile: async (profileId: number) => {
    if (isSimulated) return;
    const res = await fetch(`${BASE_API_URL}/format-profiles/${profileId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to delete format profile');
  },

  // ═══ Phase 10 — AI-Powered Data Testing (AT1–AT14) ═══════════════════════

  // AT1 — full-table statistical profile
  profileTable: async (connectionId: number, tableName: string, sampleLimit = 5000) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 800));
      return { status: 'success', profile: mockTableProfile(tableName, connectionId) };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/profile`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, sample_limit: sampleLimit }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Profiling failed'); }
    return res.json();
  },

  // AT2 — profile → suggested validation rules
  suggestValidationRules: async (connectionId: number, tableName: string, provider = 'ollama') => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 1100));
      const profile = mockTableProfile(tableName, connectionId);
      return {
        status: 'success', engine: 'heuristic', profile,
        rules: [
          { column: 'id', rule: 'not_null', value: null, target: 'Source', confidence: 0.9, reason: '0 of 5000 sampled rows are NULL — column appears mandatory.', source: 'heuristic' },
          { column: 'id', rule: 'unique', value: null, target: 'Source', confidence: 0.85, reason: 'All sampled values are distinct — likely a key.', source: 'heuristic' },
          { column: 'amount', rule: 'min_value', value: 0, target: 'Source', confidence: 0.8, reason: 'No negative values observed — guard against sign-flip regressions.', source: 'heuristic' },
          { column: 'amount', rule: 'max_value', value: 10450.5, target: 'Source', confidence: 0.6, reason: 'Observed maximum 9500.45 — alert if values exceed +10% headroom.', source: 'heuristic' },
          { column: 'status', rule: 'regex', value: '^(active|inactive|pending|archived)$', target: 'Source', confidence: 0.7, reason: 'Only 4 distinct values observed: active, inactive, pending, archived.', source: 'heuristic' },
          { column: 'email', rule: 'regex', value: '^[\\w.+-]+@[\\w-]+\\.[\\w.-]+$', target: 'Source', confidence: 0.75, reason: 'Values match the email format — enforce it going forward.', source: 'heuristic' },
        ],
        token_usage: { prompt_tokens: 410, completion_tokens: 220, total_tokens: 630, estimated_cost: 0, provider, model: 'mistral' },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/suggest-rules`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, provider }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Rule suggestion failed'); }
    return res.json();
  },

  // AT2 — merge accepted rules into a pipeline
  applySuggestedRules: async (pipelineId: number, rules: any[], replace = false) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 400));
      return { status: 'success', pipeline_id: pipelineId, rules_added: rules.length, total_rules: rules.length };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/apply-rules`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pipeline_id: pipelineId, rules, replace }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Applying rules failed'); }
    return res.json();
  },

  // AT3 — natural language → validation rule
  compileNlRule: async (text: string, columns: string[] = [], tableName = '', connectionId?: number, provider = 'ollama') => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 900));
      const t = text.toLowerCase();
      const col = columns.find(c => t.includes(c.toLowerCase())) || columns[0] || 'amount';
      let rule: any = { column: col, rule: 'custom_sql', sql: `SELECT COUNT(*) FROM ${tableName || '{table}'} WHERE /* ${text} */ 1=0`, threshold: 0, confidence: 0.3 };
      if (/(never|not|no).{0,20}negative|positive/.test(t)) rule = { column: col, rule: 'min_value', value: 0, confidence: 0.85 };
      else if (/null|empty|missing|required|mandatory/.test(t)) rule = { column: col, rule: 'not_null', value: null, confidence: 0.9 };
      else if (/unique|duplicate/.test(t)) rule = { column: col, rule: 'unique', value: null, confidence: 0.9 };
      return { status: 'success', engine: 'deterministic', rule: { ...rule, target: 'Source', reason: `Compiled from: "${text}"`, source: 'nl_compiler' }, token_usage: { prompt_tokens: 60, completion_tokens: 40, total_tokens: 100, estimated_cost: 0, provider, model: 'mistral' } };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/nl-rule`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ text, columns, table_name: tableName, connection_id: connectionId ?? null, provider }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Rule compilation failed'); }
    return res.json();
  },

  // AT4 — dbt schema.yml test generation
  generateDbtTests: async (connectionId: number, tableName: string) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 900));
      return {
        status: 'success', profile_rows: 5000,
        schema_yml: `version: 2\n\nmodels:\n  - name: ${tableName.toLowerCase()}\n    description: "Auto-generated by Dequa AI Data Testing from a profile of 5000 sampled rows."\n    columns:\n      - name: id\n        description: "numeric"\n        tests:\n          - not_null\n          - unique\n      - name: amount\n        description: "numeric"\n        tests:\n          - not_null\n          - dbt_utils.accepted_range:\n              min_value: 0\n              max_value: 10450.5\n              config: {severity: warn}\n      - name: status\n        description: "string"\n        tests:\n          - accepted_values:\n              values: ["active", "inactive", "pending", "archived"]\n`,
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/dbt-tests`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'dbt test generation failed'); }
    return res.json();
  },

  // AT5 — SLA data contract drafting
  draftDataContract: async (connectionId: number, tableName: string, pipelineId?: number, applyToPipeline = false) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 900));
      return {
        status: 'success', applied_to_pipeline: applyToPipeline,
        contract_yaml: `# Dequa Data Quality SLA Contract — drafted by AI Data Testing (Phase 10)\n# Review thresholds before enabling enforcement.\ncontract:\n  name: ${tableName}-contract\n  dataset: ${tableName}\n  version: 1\n  sla:\n    freshness_hours: 24\n    max_row_count_drop_percent: 20\n  required_columns:\n    - name: id\n      type: numeric\n      nullable: false\n      unique: true\n    - name: amount\n      type: numeric\n      nullable: false\n      range: [0, 10450.5]\n    - name: status\n      type: string\n      nullable: true\n      max_null_percent: 5\n    - name: email\n      type: string\n      nullable: true\n      max_null_percent: 5\n      format: email\n`,
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/draft-contract`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, pipeline_id: pipelineId ?? null, apply_to_pipeline: applyToPipeline }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Contract drafting failed'); }
    return res.json();
  },

  // AT7 — distribution drift (PSI + KS)
  detectDrift: async (sourceConnectionId: number, sourceTable: string, targetConnectionId: number, targetTable: string, columns?: string[]) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 1200));
      return {
        status: 'success',
        drift: {
          source_table: sourceTable, target_table: targetTable,
          sampled_rows: { source: 5000, target: 5000 },
          columns_compared: 4, drifted_columns: 1, overall_verdict: 'moderate_drift',
          results: [
            { column: 'amount', kind: 'numeric', psi: 0.182, ks_statistic: 0.09, verdict: 'moderate_drift', source_nulls_pct: 0.2, target_nulls_pct: 0.2 },
            { column: 'id', kind: 'numeric', psi: 0.01, ks_statistic: 0.01, verdict: 'stable', source_nulls_pct: 0, target_nulls_pct: 0 },
            { column: 'status', kind: 'categorical', psi: 0.04, ks_statistic: null, verdict: 'stable', source_nulls_pct: 1.1, target_nulls_pct: 1.0 },
            { column: 'date', kind: 'categorical', psi: 0.06, ks_statistic: null, verdict: 'stable', source_nulls_pct: 0, target_nulls_pct: 0 },
          ],
        },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/drift`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ source_connection_id: sourceConnectionId, source_table: sourceTable, target_connection_id: targetConnectionId, target_table: targetTable, columns: columns ?? null }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Drift analysis failed'); }
    return res.json();
  },

  // AT9 + AT10 — mismatch clustering & false-positive scoring
  analyzeMismatches: async (jobId: number, applyFormatPatch = false) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 1000));
      return {
        status: 'success', job_id: jobId, pipeline_id: 1, format_patch_applied: applyFormatPatch,
        analysis: {
          total_samples_analyzed: 10, formatting_fixable: 7, genuine_differences: 3, fixable_percent: 70,
          clusters: [
            { cause: 'date_format', label: 'Same instant, different date format', column: 'date', f_rule: 'F1', count: 4, suggested_format_rule: { date_format_src: 'auto', date_format_tgt: 'auto' }, examples: [{ key: '1001', source_value: '01/15/2024', target_value: '2024-01-15' }] },
            { cause: 'case', label: 'Case-only difference', column: 'status', f_rule: 'F7', count: 3, suggested_format_rule: { case_insensitive: true, trim_whitespace: true }, examples: [{ key: '1002', source_value: 'Active', target_value: 'ACTIVE' }] },
            { cause: 'numeric_value', label: 'Genuinely different numeric values', column: 'amount', f_rule: null, count: 3, suggested_format_rule: null, examples: [{ key: '1003', source_value: '120.50', target_value: '98.10' }] },
          ],
          format_config_patch: { columns: { date: { date_format_src: 'auto', date_format_tgt: 'auto' }, status: { case_insensitive: true, trim_whitespace: true } } },
          summary: 'Analyzed 10 mismatched value samples across 3 cluster(s). 70% look like formatting differences that a Format Rule (Phase 8) can normalize away. Largest cluster: 4× "Same instant, different date format" on column \'date\' — suggested fix: F1.',
        },
        false_positive_scores: {
          acknowledged_history: 5, likely_known: 2,
          scored: [{ key: '1002', column: 'status', match_type: 'exact', confidence: 1.0, explanation: 'This exact key/column pair was previously acknowledged.' }],
          summary: '2 of 10 mismatches match previously acknowledged anomalies and are likely known issues.',
        },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/analyze-mismatches`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ job_id: jobId, apply_format_patch: applyFormatPatch }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Mismatch analysis failed'); }
    return res.json();
  },

  // AT11 — synthetic edge-case test data
  generateSyntheticData: async (connectionId: number, tableName: string, rowCount = 25) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 900));
      const rows = Array.from({ length: Math.min(rowCount, 25) }, (_, i) => ({
        id: 900000 + i,
        amount: [0, -9500, 9.99e15, 0.000001, 10450.5][i % 5],
        status: ['active', '__UNKNOWN_CATEGORY__', '', 'N/A', 'très_höße_ünïcode'][i % 5],
        date: ['2024-02-29', '1970-01-01', '2099-12-31', '1900-01-01', '2000-02-29'][i % 5],
      }));
      const csv = ['id,amount,status,date', ...rows.map(r => `${r.id},${r.amount},${r.status},${r.date}`)].join('\n');
      return {
        status: 'success', table: tableName, row_count: rows.length, rows, csv,
        insert_sql: rows.map(r => `INSERT INTO ${tableName} (id, amount, status, date) VALUES (${r.id}, ${r.amount}, '${r.status}', '${r.date}');`).join('\n'),
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/synthetic-data`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ connection_id: connectionId, table_name: tableName, row_count: rowCount }),
    });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Synthetic data generation failed'); }
    return res.json();
  },

  // AT12 — freshness breach forecast
  getFreshnessForecast: async (pipelineId: number) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 500));
      return {
        status: 'success',
        forecast: {
          pipeline_id: pipelineId, pipeline_name: mockPipelines.find(p => p.id === pipelineId)?.name || 'Pipeline',
          status: 'on_schedule', breach_risk: 0.12, runs_analyzed: 24,
          median_interval_seconds: 86400, median_interval_human: '1.0 d',
          last_run_at: getRelativeISOString(0, 5), expected_next_run_at: getRelativeISOString(-1, 5),
          breach_threshold_at: getRelativeISOString(-1, 0), overdue_seconds: 0, recent_failure_rate: 0.1,
          message: 'On schedule. Next run expected in about 19 hours (cadence: every 1.0 d).',
        },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/freshness-forecast/${pipelineId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Freshness forecast failed'); }
    return res.json();
  },

  getFreshnessForecasts: async (tenantId: number = 1) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 700));
      return {
        status: 'success',
        forecasts: mockPipelines.map((p, i) => ({
          pipeline_id: p.id, pipeline_name: p.name,
          status: i === 0 ? 'on_schedule' : 'at_risk', breach_risk: i === 0 ? 0.12 : 0.68,
          runs_analyzed: 24 - i * 6, median_interval_seconds: 86400, median_interval_human: '1.0 d',
          last_run_at: getRelativeISOString(i, 5), expected_next_run_at: getRelativeISOString(i - 1, 5),
          breach_threshold_at: getRelativeISOString(i - 1, 0), overdue_seconds: i === 0 ? 0 : 7200,
          recent_failure_rate: 0.1 * (i + 1),
          message: i === 0
            ? 'On schedule. Next run expected in about 19 hours (cadence: every 1.0 d).'
            : 'Expected run has not arrived yet. Breach threshold approaching — keep an eye on it.',
        })),
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/freshness-forecast?tenant_id=${tenantId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const err = await res.json(); throw new Error(err.detail || 'Freshness forecasts failed'); }
    return res.json();
  },

  // --- Data Preview ---
  // Rows are column-name-keyed objects (e.g. {cord_uid: "...", sha: "..."}),
  // matching the shape the backend actually returns for every connection type
  // (DB, file/DuckDB, cloud storage) -- NOT positional arrays.
  previewTableData: async (connectionId: number, tableOrQuery: string, isQuery = false, limit = 50): Promise<{ columns: string[]; rows: Record<string, any>[] }> => {
    if (isSimulated) {
      const cols = ['id', 'name', 'amount', 'date', 'status'];
      const rows = Array.from({ length: 5 }, (_, i) => ({
        id: 1000 + i, name: `Record_${i}`, amount: (Math.random() * 1000).toFixed(2),
        date: new Date(Date.now() - i * 86400000).toISOString().split('T')[0],
        status: ['active', 'pending', 'completed'][i % 3],
      }));
      return { columns: cols, rows };
    }
    const sql = isQuery ? `${tableOrQuery.trim()}` : `SELECT * FROM ${tableOrQuery} LIMIT ${limit}`;
    const res = await fetch(`${BASE_API_URL}/connections/test/${connectionId}/query`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ query: isQuery ? `${sql.replace(/;?\s*$/, '')} LIMIT ${limit}` : sql }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Preview query failed');
    }
    return res.json();
  },
};

let mockCustomAgents = [
  {
    id: 1,
    name: "Customer Data Auditor",
    role: "Senior CRM Schema Auditor",
    goal: "Verify CRM contacts and profiles for consistency across systems.",
    backstory: "You are an audit agent built to verify name spelling, telephone format drift, and invalid email addresses in CRM sync runs.",
    llm_provider: "gemini",
    model_name: "gemini-2.5-flash",
    is_active: true,
    tenant_id: 1,
    created_at: new Date().toISOString()
  },
  {
    id: 2,
    name: "Financial Transaction Reconciliation Agent",
    role: "Financial Auditor",
    goal: "Verify currency values and ensure precision decimals align between databases.",
    backstory: "You are a financial validation expert. You specialize in checking currency codes, rounding errors, and micro-transaction drift.",
    llm_provider: "ollama",
    model_name: "mistral",
    is_active: true,
    tenant_id: 1,
    created_at: new Date().toISOString()
  }
];

// ── Phase 10 simulated-mode helper: realistic AT1 table profile ─────────────
function mockTableProfile(tableName: string, connectionId: number) {
  return {
    table: tableName,
    connection_id: connectionId,
    db_type: 'sqlite',
    total_rows: 10500,
    sampled_rows: 5000,
    is_sampled: true,
    columns: [
      { name: 'id', dtype: 'int64', inferred_type: 'numeric', null_count: 0, null_percent: 0, distinct_count: 5000, distinct_percent: 100, is_unique: true, pii_suspect: false, min: 1, max: 10500, mean: 5250, std_dev: 3031.1, negative_count: 0, zero_count: 0, is_low_cardinality: false },
      { name: 'amount', dtype: 'float64', inferred_type: 'numeric', null_count: 12, null_percent: 0.24, distinct_count: 4710, distinct_percent: 94.2, is_unique: false, pii_suspect: false, min: 0.5, max: 9500.45, mean: 1240.8, std_dev: 980.4, negative_count: 0, zero_count: 3, is_low_cardinality: false },
      { name: 'status', dtype: 'object', inferred_type: 'string', null_count: 55, null_percent: 1.1, distinct_count: 4, distinct_percent: 0.08, is_unique: false, pii_suspect: false, min_length: 6, max_length: 8, blank_count: 0, is_low_cardinality: true, top_values: [{ value: 'active', count: 2900 }, { value: 'inactive', count: 1200 }, { value: 'pending', count: 600 }, { value: 'archived', count: 245 }] },
      { name: 'email', dtype: 'object', inferred_type: 'string', semantic_type: 'email', null_count: 80, null_percent: 1.6, distinct_count: 4880, distinct_percent: 97.6, is_unique: false, pii_suspect: true, min_length: 9, max_length: 42, blank_count: 0, is_low_cardinality: false },
      { name: 'date', dtype: 'object', inferred_type: 'string', semantic_type: 'date', null_count: 0, null_percent: 0, distinct_count: 365, distinct_percent: 7.3, is_unique: false, pii_suspect: false, min_length: 10, max_length: 10, blank_count: 0, is_low_cardinality: false },
    ],
  };
}

export const observabilityApi = {
  getConfigs: async () => {
    const res = await fetch(`${BASE_API_URL}/observability/`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  createConfig: async (data: any) => {
    const res = await fetch(`${BASE_API_URL}/observability/`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  createConfigBatch: async (data: {
    connection_id: number;
    table_names: string[];
    enabled?: boolean;
    trend_type?: string;
    lookback_days?: number;
    max_drop_percent?: number;
    max_increase_percent?: number | null;
    email_recipients?: string[] | null;
  }) => {
    const res = await fetch(`${BASE_API_URL}/observability/batch`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Batch create failed: ${res.status}`);
    }
    return res.json();
  },
  updateConfig: async (id: number, data: any) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  deleteConfig: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders()
    });
    return res.json();
  },
  getLogs: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}/logs`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  scheduleConfig: async (id: number, data: { schedule_cron: string | null; schedule_enabled: boolean }) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}/schedule`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  runNow: async (id: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/${id}/run-now`, {
        method: "POST",
        headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Run failed: ${res.status}`);
    }
    return res.json();
  },
  getSummary: async () => {
    const res = await fetch(`${BASE_API_URL}/observability/summary`, {
        headers: getAuthHeaders()
    });
    if (!res.ok) return [];
    return res.json();
  },
  getSchemaConfigs: async () => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-configs`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  getSchemaConfig: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${connectionId}`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
  updateSchemaConfig: async (configId: number, data: any) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${configId}`, {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  scheduleSchemaConfig: async (configId: number, data: { schedule_cron: string | null; schedule_enabled: boolean }) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${configId}/schedule`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(data)
    });
    return res.json();
  },
  runSchemaNow: async (configId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${configId}/run-now`, {
        method: "POST",
        headers: getAuthHeaders()
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Run failed: ${res.status}`);
    }
    return res.json();
  },
  getSchemaAlerts: async (connectionId: number) => {
    const res = await fetch(`${BASE_API_URL}/observability/schema-config/${connectionId}/alerts`, {
        headers: getAuthHeaders()
    });
    return res.json();
  },
};

// ── Phase 11: AI Platform & Product Gaps ───────────────────────────────────

export const phase11Service = {

  // P11-1: Incident Auto-Triage
  triageIncident: async (payload: {
    pipeline_id?: number;
    pipeline_name: string;
    source_table?: string;
    target_table?: string;
    error_text?: string;
    mismatch_count?: number;
    schema_drift?: boolean;
    row_count_delta?: number;
    created_by?: string;
    tags?: string[];
    provider?: string;
  }) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 900));
      const name = payload.pipeline_name.toLowerCase();
      const severity =
        ['revenue','payment','finance','billing'].some(k => name.includes(k)) ? 'critical' :
        ['report','analytics','dashboard'].some(k => name.includes(k)) ? 'high' : 'medium';
      return {
        status: 'success',
        triage: {
          severity,
          predicted_impact: `Pipeline '${payload.pipeline_name}' failed. ${severity === 'critical' ? 'Revenue-sensitive data may be stale. Finance dashboards are likely delayed.' : 'Reporting layers may show inconsistent data.'}`,
          suggested_owner: payload.created_by || 'data-engineering@company.com',
          confidence_score: severity === 'critical' ? 0.85 : 0.70,
          evidence: [
            payload.error_text ? `Error: ${payload.error_text.slice(0, 100)}` : 'Pipeline reported a failure status',
            payload.mismatch_count ? `${payload.mismatch_count.toLocaleString()} row mismatches detected` : null,
            payload.schema_drift ? 'Schema drift detected — column structure changed' : null,
          ].filter(Boolean),
          engine: 'deterministic',
        },
      };
    }
    const res = await fetch(`${BASE_API_URL}/incidents/triage`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Triage failed'); }
    return res.json();
  },

  // P11-2: Documentation Copilot (RAG)
  ragQuery: async (question: string, topK = 3, provider = 'ollama') => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 700));
      return {
        status: 'success',
        sources: [
          { id: 'pipeline-creation', title: 'Creating a Validation Pipeline', excerpt: 'A pipeline reconciles a source table against a target table. Click \'New Pipeline\' in the Pipelines hub and follow the 5-step wizard…', score: 0.95 },
          { id: 'validation-rules', title: 'Validation Rule Types', excerpt: 'Dequa supports: not_null, unique, min_value, max_value, regex, accepted_values, custom_sql, freshness, referential_integrity…', score: 0.82 },
        ],
        answer: `Based on the Dequa documentation: ${question.includes('pipeline') ? 'To create a pipeline, go to the Pipelines hub and click New Pipeline. Follow the 5-step wizard to configure source, target, column mapping, validation rules, and format normalization.' : 'Please check the relevant documentation section for more details on this topic.'}`,
        engine: 'retrieval',
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/rag-query`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ question, top_k: topK, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'RAG query failed'); }
    return res.json();
  },

  // P11-3: Alert Deduplication
  deduplicateAlerts: async (alertItems: any[], windowMinutes = 60, minGroupSize = 3, provider = 'ollama') => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 800));
      return {
        status: 'success',
        groups: alertItems.length >= minGroupSize ? [{
          category: 'connection_failure',
          headline: 'Shared database connection failure across multiple pipelines',
          pipeline_ids: alertItems.slice(0, 3).map((a: any) => a.pipeline_id),
          pipeline_names: alertItems.slice(0, 3).map((a: any) => a.pipeline_name || `Pipeline ${a.pipeline_id}`),
          alert_count: alertItems.length,
          recommendation: 'Fix the shared connection failure to resolve all alerts at once.',
          consolidated_title: '[GROUPED] Shared database connection failure across multiple pipelines',
          consolidated_description: `**Root Cause:** Shared database connection failure\n\n**Affected Pipelines (${alertItems.length}):** Multiple pipelines\n\n**Alert Count:** ${alertItems.length} alerts in the last ${windowMinutes} minutes`,
        }] : [],
        total_alerts: alertItems.length,
        deduplication_ratio: alertItems.length >= minGroupSize ? 0.8 : 0,
      };
    }
    const res = await fetch(`${BASE_API_URL}/incidents/deduplicate-alerts`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ alert_items: alertItems, window_minutes: windowMinutes, min_group_size: minGroupSize, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Deduplication failed'); }
    return res.json();
  },

  // P11-4: AI Executive Summary
  generateExecutiveSummary: async (tenantId: number, periodLabel = 'This week', provider = 'ollama') => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 1100));
      return {
        status: 'success',
        summary: `${periodLabel} saw strong data quality performance with a 97.2% pipeline success rate across 142 total runs. Seven incidents were raised — down 22% from the prior period — with zero critical failures impacting production consumers. Three schema changes were detected and handled gracefully through automated drift detection. Recommendation: Continue monitoring the Retail pipeline cluster, which accounted for 4 of 7 incidents this period.`,
        engine: 'deterministic',
        stats_used: { success_rate: 97.2, total_runs: 142, failed_runs: 4, incident_count: 7, incident_delta_pct: -22, schema_changes: 3, critical_failures: 0 },
      };
    }
    const res = await fetch(`${BASE_API_URL}/reports/generate-summary`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ tenant_id: tenantId, period_label: periodLabel, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Summary generation failed'); }
    return res.json();
  },

  // P11-5: Validation Coverage Score
  getCoverageScore: async (pipelineId: number) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 500));
      return {
        status: 'success',
        coverage: {
          pipeline_id: pipelineId,
          pipeline_name: 'Sample Pipeline',
          coverage_score: 50,
          grade: 'C',
          covered_count: 3,
          total_categories: 6,
          total_rules: 5,
          covered_categories: [
            { category: 'null_checks', label: 'Null Checks', covered: true },
            { category: 'uniqueness', label: 'Uniqueness Checks', covered: true },
            { category: 'range_checks', label: 'Range & Value Checks', covered: true },
            { category: 'freshness', label: 'Freshness Checks', covered: false },
            { category: 'schema_checks', label: 'Schema / Referential Integrity', covered: false },
            { category: 'volume_checks', label: 'Volume / Row Count Checks', covered: false },
          ],
          missing_categories: [
            { category: 'freshness', label: 'Freshness Checks', description: 'Verifies data arrived within the expected time window.', rule: 'freshness', hint: 'Add a freshness rule specifying the max hours since last data arrival.' },
            { category: 'schema_checks', label: 'Schema / Referential Integrity', description: 'Checks column structure and foreign key relationships.', rule: 'referential_integrity', hint: 'Add a referential_integrity rule to validate foreign key relationships.' },
            { category: 'volume_checks', label: 'Volume / Row Count Checks', description: 'Row count assertions that detect empty or truncated loads.', rule: 'custom_sql', hint: 'Add a custom_sql rule: SELECT COUNT(*) FROM {table} — assert count > 0.' },
          ],
          summary: 'Pipeline covers 3 of 6 check categories (50%). Add 3 more check types to reach full coverage.',
        },
      };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/coverage/${pipelineId}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Coverage score failed'); }
    return res.json();
  },

  // P11-6: SQL Optimization Advisor
  optimizeSQL: async (sql: string, provider = 'ollama') => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 800));
      const hasSelectStar = /SELECT\s+\*/i.test(sql);
      const hasCastInWhere = /WHERE.*CAST\(/i.test(sql);
      const findings: any[] = [];
      if (hasSelectStar) findings.push({ pattern: 'select_star', severity: 'warning', title: 'SELECT * — Full Column Scan', detail: 'SELECT * fetches all columns including large or unused ones.', recommendation: 'Specify only the columns you need.', example_fix: sql.replace(/SELECT\s+\*/i, 'SELECT <list specific columns>') });
      if (hasCastInWhere) findings.push({ pattern: 'function_in_where', severity: 'high', title: 'CAST in WHERE Clause — Index Bypass', detail: 'Wrapping a column in CAST() prevents index usage.', recommendation: 'Move the transformation to the right-hand side.', example_fix: null });
      return { status: 'success', findings, optimized_sql: findings.length > 0 ? sql.replace(/SELECT\s+\*/i, 'SELECT id, name, status') : null, finding_count: findings.length, has_critical: hasCastInWhere, engine: 'pattern' };
    }
    const res = await fetch(`${BASE_API_URL}/ai-testing/optimize-sql`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ sql, provider }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'SQL analysis failed'); }
    return res.json();
  },

  // P11-7: Validation Marketplace
  getMarketplacePacks: async () => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 400));
      return {
        status: 'success',
        packs: [
          { id: 'banking-finance', name: 'Banking & Finance', description: 'Enterprise-grade rules for financial data pipelines covering account balances, transaction integrity, AML thresholds.', industry: 'Banking', icon: '🏦', rule_count: 12, tags: ['finance', 'banking', 'aml', 'compliance'] },
          { id: 'retail-ecommerce', name: 'Retail & E-commerce', description: 'Validation rules for order management, inventory, customer data, and product catalog pipelines.', industry: 'Retail', icon: '🛒', rule_count: 11, tags: ['retail', 'ecommerce', 'orders', 'inventory'] },
          { id: 'healthcare', name: 'Healthcare & Life Sciences', description: 'HIPAA-aligned validation rules for patient records, clinical trials, HL7/FHIR pipelines.', industry: 'Healthcare', icon: '🏥', rule_count: 13, tags: ['healthcare', 'hipaa', 'patient', 'clinical'] },
          { id: 'saas-product-analytics', name: 'SaaS & Product Analytics', description: 'Validation rules for user event streams, feature usage, subscription billing, and cohort analytics.', industry: 'SaaS / Tech', icon: '📊', rule_count: 10, tags: ['saas', 'analytics', 'events', 'users'] },
        ],
      };
    }
    const res = await fetch(`${BASE_API_URL}/marketplace/packs`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to load packs'); }
    return res.json();
  },

  getMarketplacePack: async (packId: string) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 300));
      const packs: Record<string, any> = {
        'banking-finance': {
          id: 'banking-finance', name: 'Banking & Finance', industry: 'Banking',
          description: 'Enterprise-grade rules for financial data pipelines covering account balances, transaction integrity, AML thresholds, and regulatory compliance checks.',
          rule_count: 12, tags: ['finance', 'banking', 'aml', 'compliance'],
          rules: [
            { name: 'Transaction ID Required',      rule_type: 'not_null',              column_name: 'transaction_id', description: 'Every transaction must have a non-null identifier.' },
            { name: 'Transaction ID Unique',         rule_type: 'unique',                column_name: 'transaction_id', description: 'Duplicate transaction IDs indicate data integrity issues.' },
            { name: 'Amount Non-Negative',           rule_type: 'range',                 column_name: 'amount',         description: 'Transaction amounts must be ≥ 0 to prevent invalid debits.' },
            { name: 'Account ID Required',           rule_type: 'not_null',              column_name: 'account_id',     description: 'All transactions must be linked to a valid account.' },
            { name: 'Account Referential Integrity', rule_type: 'referential_integrity',  column_name: 'account_id',     description: 'Account ID must exist in the accounts master table.' },
            { name: 'Currency Code Required',        rule_type: 'not_null',              column_name: 'currency_code',  description: 'Currency code is mandatory for all monetary transactions.' },
            { name: 'Currency Code Format',          rule_type: 'regex',                 column_name: 'currency_code',  description: 'Currency code must follow ISO 4217 3-letter format (e.g. USD, EUR).' },
            { name: 'Transaction Date Required',     rule_type: 'not_null',              column_name: 'transaction_date', description: 'All transactions must have a recorded date.' },
            { name: 'Transaction Date Freshness',    rule_type: 'freshness',             column_name: 'transaction_date', description: 'Transaction data must not be older than 24 hours.' },
            { name: 'Balance Not Null',              rule_type: 'not_null',              column_name: 'balance',        description: 'Account balance must always be present after each transaction.' },
            { name: 'Status Required',               rule_type: 'not_null',              column_name: 'status',         description: 'Transaction status (pending/settled/failed) must be populated.' },
            { name: 'AML Risk Score Range',          rule_type: 'range',                 column_name: 'aml_risk_score', description: 'AML risk score must be between 0 and 100.' },
          ],
        },
        'retail-ecommerce': {
          id: 'retail-ecommerce', name: 'Retail & E-commerce', industry: 'Retail',
          description: 'Validation rules for order management, inventory, customer data, and product catalog pipelines in retail environments.',
          rule_count: 11, tags: ['retail', 'ecommerce', 'orders', 'inventory', 'customers'],
          rules: [
            { name: 'Order ID Required',         rule_type: 'not_null',  column_name: 'order_id',          description: 'Every order must have a unique identifier.' },
            { name: 'Order ID Unique',            rule_type: 'unique',    column_name: 'order_id',          description: 'Duplicate order IDs indicate a processing error.' },
            { name: 'Product ID Required',        rule_type: 'not_null',  column_name: 'product_id',        description: 'Each order line must reference a product.' },
            { name: 'Customer ID Required',       rule_type: 'not_null',  column_name: 'customer_id',       description: 'Orders must be linked to a registered customer.' },
            { name: 'Quantity Positive',          rule_type: 'range',     column_name: 'quantity',          description: 'Order quantity must be greater than 0.' },
            { name: 'Unit Price Positive',        rule_type: 'range',     column_name: 'unit_price',        description: 'Unit price must be a positive value.' },
            { name: 'Order Date Required',        rule_type: 'not_null',  column_name: 'order_date',        description: 'All orders must have a placed-at timestamp.' },
            { name: 'Order Date Freshness',       rule_type: 'freshness', column_name: 'order_date',        description: 'Order feed must not be stale beyond 6 hours.' },
            { name: 'Shipping Address Required',  rule_type: 'not_null',  column_name: 'shipping_address',  description: 'Shipping address is required for physical goods orders.' },
            { name: 'Customer Email Format',      rule_type: 'regex',     column_name: 'email',             description: 'Customer email must match a valid email pattern.' },
            { name: 'Inventory Count Non-Negative', rule_type: 'range',   column_name: 'inventory_count',   description: 'Inventory cannot be negative; alerts on oversell conditions.' },
          ],
        },
        'healthcare': {
          id: 'healthcare', name: 'Healthcare & Life Sciences', industry: 'Healthcare',
          description: 'HIPAA-aligned validation rules for patient records, clinical trials, HL7/FHIR pipelines, and lab result feeds.',
          rule_count: 13, tags: ['healthcare', 'hipaa', 'patient', 'clinical'],
          rules: [
            { name: 'Patient ID Required',         rule_type: 'not_null',              column_name: 'patient_id',       description: 'Every record must have a patient identifier.' },
            { name: 'Patient ID Unique',            rule_type: 'unique',                column_name: 'patient_id',       description: 'Duplicate patient IDs risk mixing health records.' },
            { name: 'MRN Required',                 rule_type: 'not_null',              column_name: 'mrn',              description: 'Medical Record Number must be present for all patient records.' },
            { name: 'MRN Unique',                   rule_type: 'unique',                column_name: 'mrn',              description: 'Each MRN must uniquely identify one patient.' },
            { name: 'Admission Date Required',      rule_type: 'not_null',              column_name: 'admission_date',   description: 'Admission date is required for all inpatient records.' },
            { name: 'Admission Date Freshness',     rule_type: 'freshness',             column_name: 'admission_date',   description: 'Admission feed must refresh within 12 hours.' },
            { name: 'Diagnosis Code Required',      rule_type: 'not_null',              column_name: 'diagnosis_code',   description: 'ICD-10 diagnosis code must be present on all encounters.' },
            { name: 'Diagnosis Code Format',        rule_type: 'regex',                 column_name: 'diagnosis_code',   description: 'Must follow ICD-10 format (e.g. A01.0, Z00.00).' },
            { name: 'Provider ID Required',         rule_type: 'not_null',              column_name: 'provider_id',      description: 'Encounter must reference a licensed provider.' },
            { name: 'Provider Referential Integrity', rule_type: 'referential_integrity', column_name: 'provider_id',    description: 'Provider ID must exist in the provider master registry.' },
            { name: 'Date of Birth Required',       rule_type: 'not_null',              column_name: 'date_of_birth',    description: 'Patient date of birth is required for age-based rules.' },
            { name: 'Insurance ID Required',        rule_type: 'not_null',              column_name: 'insurance_id',     description: 'Insurance/payer ID required for billing pipelines.' },
            { name: 'Lab Result Range',             rule_type: 'range',                 column_name: 'lab_value',        description: 'Numeric lab results must fall within clinically valid ranges.' },
          ],
        },
        'saas-product-analytics': {
          id: 'saas-product-analytics', name: 'SaaS & Product Analytics', industry: 'SaaS / Tech',
          description: 'Validation rules for user event streams, feature usage, subscription billing, and cohort analytics pipelines.',
          rule_count: 10, tags: ['saas', 'analytics', 'events', 'users'],
          rules: [
            { name: 'User ID Required',          rule_type: 'not_null',              column_name: 'user_id',         description: 'All events must be tied to an authenticated user.' },
            { name: 'Event Name Required',        rule_type: 'not_null',              column_name: 'event_name',      description: 'Event type must always be specified.' },
            { name: 'Session ID Required',        rule_type: 'not_null',              column_name: 'session_id',      description: 'Events without a session ID cannot be attributed to a funnel.' },
            { name: 'Event Timestamp Required',   rule_type: 'not_null',              column_name: 'event_timestamp', description: 'All events must carry an ISO timestamp.' },
            { name: 'Event Feed Freshness',       rule_type: 'freshness',             column_name: 'event_timestamp', description: 'Event feed must not lag more than 1 hour behind real time.' },
            { name: 'Revenue Non-Negative',       rule_type: 'range',                 column_name: 'revenue',         description: 'Revenue values must be ≥ 0 (refunds tracked separately).' },
            { name: 'Tenant ID Required',         rule_type: 'not_null',              column_name: 'tenant_id',       description: 'Multi-tenant events must always carry a tenant identifier.' },
            { name: 'Tenant Referential Integrity', rule_type: 'referential_integrity', column_name: 'tenant_id',     description: 'Tenant ID must exist in the subscriptions table.' },
            { name: 'Email Format',               rule_type: 'regex',                 column_name: 'email',           description: 'User email must match RFC 5322 pattern.' },
            { name: 'Plan Type Required',         rule_type: 'not_null',              column_name: 'plan_type',       description: 'Subscription plan must be set for billing analytics.' },
          ],
        },
      };
      return { status: 'success', pack: packs[packId] || null };
    }
    const res = await fetch(`${BASE_API_URL}/marketplace/packs/${packId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Pack not found'); }
    return res.json();
  },

  recommendMarketplacePack: async (columnNames: string[]) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 400));
      const cols = columnNames.map(c => c.toLowerCase());
      const scores: Array<{ pack_id: string; pack_name: string; score: number; matched_columns: string[] }> = [];
      const banking = ['account_id','transaction_id','balance','iban','currency_code','aml_risk_score'];
      const retail  = ['order_id','product_id','sku','inventory','inventory_count','unit_price','shipping_address'];
      const health  = ['patient_id','mrn','diagnosis_code','npi','admission_date','insurance_id','lab_value'];
      const saas    = ['user_id','event_name','session_id','tenant_id','plan_type','event_timestamp'];
      [
        { pack_id: 'banking-finance',        pack_name: 'Banking & Finance',           keywords: banking },
        { pack_id: 'retail-ecommerce',        pack_name: 'Retail & E-commerce',         keywords: retail },
        { pack_id: 'healthcare',              pack_name: 'Healthcare & Life Sciences',  keywords: health },
        { pack_id: 'saas-product-analytics',  pack_name: 'SaaS & Product Analytics',   keywords: saas },
      ].forEach(({ pack_id, pack_name, keywords }) => {
        const matched = cols.filter(c => keywords.some(k => c.includes(k)));
        if (matched.length > 0) scores.push({ pack_id, pack_name, score: matched.length / keywords.length, matched_columns: matched });
      });
      scores.sort((a, b) => b.score - a.score);
      return { status: 'success', recommendations: scores.length ? scores : [{ pack_id: 'saas-product-analytics', pack_name: 'SaaS & Product Analytics', score: 0.3, matched_columns: cols.slice(0, 2) }] };
    }
    const res = await fetch(`${BASE_API_URL}/marketplace/recommend?column_names=${encodeURIComponent(columnNames.join(','))}`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Recommendation failed'); }
    return res.json();
  },

  applyMarketplacePack: async (packId: string, pipelineId: number, replace = false) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 600));
      return { status: 'success', pipeline_id: pipelineId, pack_name: packId, added_count: 8, skipped_count: 2, total_rules: 10 };
    }
    const res = await fetch(`${BASE_API_URL}/marketplace/packs/${packId}/apply`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pipeline_id: pipelineId, replace }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Apply failed'); }
    return res.json();
  },
};

export const observabilityIntelligenceService = {
  getDashboardMetrics: async () => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 600));
      return {
        status: 'success',
        dqs: {
          composite: 93.5,
          dimensions: { completeness: 95.0, uniqueness: 98.0, consistency: 100.0, validity: 94.0, timeliness: 85.0, accuracy: 89.0 },
          pipeline_scores: [
            { pipeline_id: 1, pipeline_name: 'Sales Ingestion', composite: 95.2, dimensions: { completeness: 98, uniqueness: 100, consistency: 100, validity: 96, timeliness: 100, accuracy: 94 } },
            { pipeline_id: 2, pipeline_name: 'Reporting Mart', composite: 88.4, dimensions: { completeness: 92, uniqueness: 96, consistency: 100, validity: 92, timeliness: 50, accuracy: 82 } }
          ]
        },
        sre: {
          mttd_minutes: 4.2,
          mttr_hours: 2.8,
          alert_fatigue_score: 14.5,
          sla_compliance_rate: 85.7,
          sla_details: [
            { pipeline_id: 1, pipeline_name: 'Sales Ingestion', status: 'on_schedule', compliance_rate: 100, expected_interval: '24h' },
            { pipeline_id: 2, pipeline_name: 'Reporting Mart', status: 'at_risk', compliance_rate: 100, expected_interval: '12h' }
          ]
        },
        business_impact: {
          issues_prevented_count: 28,
          cost_saved_dollars: 4200,
          protected_systems_count: 3,
          protected_systems: ['Gold Warehouse', 'Reporting Mart', 'Finance Dashboard'],
          compliance_coverage_percent: 75.0
        },
        ai_performance: {
          acceptance_rate: 82.5,
          triage_accuracy: 87.5,
          grade_distribution: { A: 2, B: 3, C: 1, D: 0 }
        },
        predictions: {
          row_count_z_scores: [
            { pipeline_id: 1, pipeline_name: 'Sales Ingestion', z_score: 0.45, current_count: 5200, historical_mean: 5100 },
            { pipeline_id: 2, pipeline_name: 'Reporting Mart', z_score: 3.42, current_count: 9800, historical_mean: 5200 }
          ],
          schema_change_velocity: 2,
          dqs_history_14d: [91.2, 92.4, 91.8, 93.1, 92.7, 93.5, 94.0, 93.8, 94.2, 93.9, 94.5, 94.8, 95.1, 95.0],
          dqs_forecast_7d: [95.2, 95.4, 95.6, 95.7, 95.9, 96.1, 96.3],
          forecast_trend: 'up'
        }
      };
    }
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/dashboard`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch dashboard metrics'); }
    return res.json();
  },

  getPipelineObservability: async (pipelineId: number) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 400));
      return {
        status: 'success',
        dqs: {
          pipeline_id: pipelineId,
          pipeline_name: 'Sample Pipeline',
          composite: 92.5,
          dimensions: { completeness: 95.0, uniqueness: 98.0, consistency: 100.0, validity: 94.0, timeliness: 85.0, accuracy: 89.0 }
        },
        row_count_z_score: 0.45
      };
    }
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/pipelines/${pipelineId}`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch pipeline metrics'); }
    return res.json();
  },

  getRuleEffectiveness: async () => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 500));
      return {
        status: 'success',
        rules: [
          { pipeline_id: 1, pipeline_name: 'Sales Ingestion', column: 'amount', rule_type: 'min_value', total_runs: 30, failures_caught: 2, fire_rate_percent: 6.7, classification: 'effective', recommendation: 'Rule is working as expected, capturing anomalies occasionally.', is_dead: false },
          { pipeline_id: 1, pipeline_name: 'Sales Ingestion', column: 'email', rule_type: 'regex', total_runs: 30, failures_caught: 0, fire_rate_percent: 0.0, classification: 'idle', recommendation: 'Rule has not fired in recent runs. Consider reviewing or archiving if redundant.', is_dead: true },
          { pipeline_id: 2, pipeline_name: 'Reporting Mart', column: 'id', rule_type: 'unique', total_runs: 24, failures_caught: 18, fire_rate_percent: 75.0, classification: 'brittle', recommendation: 'Rule fires in >50% of runs. Consider adjusting thresholds to prevent alert fatigue.', is_dead: false }
        ],
        flaky_pipelines: [
          { pipeline_id: 2, pipeline_name: 'Reporting Mart', transitions: 4, status_history: ['passed', 'failed', 'passed', 'failed', 'passed'], explanation: 'Pipeline oscillated 4 times in its last 10 runs, suggesting brittle thresholds.' }
        ],
        acceptance_rate: 82.5
      };
    }
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/rules`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch rule effectiveness'); }
    return res.json();
  },

  archiveDeadRules: async (pipelineId: number, columns: string[], ruleTypes: string[]) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 400));
      return { status: 'success', archived_count: columns.length, total_rules: 5 };
    }
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/rules/archive-dead`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ pipeline_id: pipelineId, columns, rule_types: ruleTypes }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to archive dead rules'); }
    return res.json();
  },

  getComplianceMetrics: async () => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 300));
      return { status: 'success', compliance_coverage_percent: 75.0 };
    }
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/compliance`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch compliance'); }
    return res.json();
  },

  getPipelinePerformance: async (pipelineId: number) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 450));
      return {
        history: [
          { job_id: 101, timestamp: '10:00', duration_seconds: 12.5, row_count: 5000 },
          { job_id: 102, timestamp: '11:00', duration_seconds: 14.2, row_count: 5100 },
          { job_id: 103, timestamp: '12:00', duration_seconds: 13.8, row_count: 5150 },
          { job_id: 104, timestamp: '13:00', duration_seconds: 22.4, row_count: 5200 }
        ],
        avg_duration_seconds: 15.7,
        query_overhead_percent: 45.0,
        growth_velocity_rows_per_day: 200.0,
        performance_drift_warning: true,
        warning_reason: 'Latest run duration of 22.4s is 42.6% slower than the previous runs moving average (13.5s).'
      };
    }
    const res = await fetch(`${BASE_API_URL}/observability-intelligence/pipelines/${pipelineId}/performance`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch pipeline performance'); }
    return res.json();
  }
};

export const gitopsService = {
  getGitStatus: async () => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 500));
      return {
        status: 'success',
        untracked: [
          { name: 'Core Accounts Sync', file: 'Core Accounts Sync.json', description: 'Reconcile ledger accounts across systems.' }
        ],
        modified: [
          { name: 'Billing Ingestion Monitor', file: 'Billing Ingestion Monitor.json', description: 'Validates raw billing database entries.' }
        ],
        deleted: [
          { name: 'Legacy Customers Export', file: 'Legacy Customers Export.json' }
        ],
        identical_count: 8,
        git_status_raw: 'On branch main\nYour branch is up to date with \'origin/main\'.\n\nChanges not staged for commit:\n  (use "git add <file>..." to update what will be committed)\n  (use "git restore <file>..." to discard changes in working directory)\n\tmodified:   Billing Ingestion Monitor.json\n\nUntracked files:\n  (use "git add <file>..." to include in what will be committed)\n\tCore Accounts Sync.json\n\nDeleted files:\n\tLegacy Customers Export.json',
        recent_commits: [
          '[2026-07-13T18:22:10] COMMIT by admin@dequa.com: Updated schema drift rules for checkout pipeline',
          '[2026-07-10T11:45:00] COMMIT by engineer@dequa.com: Initial setup of GitOps configs'
        ]
      };
    }
    const res = await fetch(`${BASE_API_URL}/gitops/status`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to fetch git status'); }
    return res.json();
  },

  commitChanges: async (message: string) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 600));
      return {
        status: 'success',
        committed_count: 10,
        removed_count: 1,
        git_output: `[main a23d4e2] ${message}\n 2 files changed, 24 insertions(+), 1 deletion(-)`
      };
    }
    const res = await fetch(`${BASE_API_URL}/gitops/commit`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ message }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to commit changes'); }
    return res.json();
  },

  pushChanges: async (remoteUrl: string) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 700));
      return {
        status: 'success',
        remote_url: remoteUrl,
        git_output: 'Enumerating objects: 5, done.\nCounting objects: 100% (5/5), done.\nDelta compression using up to 8 threads\nCompressing objects: 100% (3/3), done.\nWriting objects: 100% (3/3), 382 bytes | 382.00 KiB/s, done.\nTo github.com/mohan/dequa-pipelines.git\n   a23d4e2..e8f4a1b  main -> main'
      };
    }
    const res = await fetch(`${BASE_API_URL}/gitops/push`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ remote_url: remoteUrl }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to push changes'); }
    return res.json();
  },

  pullChanges: async (remoteUrl: string) => {
    if (isSimulated) {
      await new Promise(r => setTimeout(r, 700));
      return {
        status: 'success',
        synced_count: 8,
        created_count: 1,
        deleted_count: 1,
        git_output: 'Updating a23d4e2..e8f4a1b\nFast-forward\n Core Accounts Sync.json | 14 ++++++++++++++\n Legacy Customers Export.json | 10 ----------\n 2 files changed, 14 insertions(+), 10 deletions(-)'
      };
    }
    const res = await fetch(`${BASE_API_URL}/gitops/pull`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ remote_url: remoteUrl }),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to pull changes'); }
    return res.json();
  }
};



// ═══ Platform services — catalog, chat sessions, admin ops, incidents extras ═══
// Backs the persistence work: glossary/PII, incident comments, agent deploy
// state, chat history, diagnostics, backup, SMTP test, and the global audit log.

export const platformService = {
  // ── Data Catalog: glossary ────────────────────────────────────────────────
  getGlossary: async () => {
    if (isSimulated) return JSON.parse(localStorage.getItem('dequa_glossary') || '[]');
    const res = await fetch(`${BASE_API_URL}/catalog/glossary`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load glossary');
    return res.json();
  },
  createGlossaryTerm: async (term: { term: string; definition: string; category?: string; owner?: string; status?: string }) => {
    if (isSimulated) {
      const list = JSON.parse(localStorage.getItem('dequa_glossary') || '[]');
      const item = { id: Date.now(), ...term, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      list.push(item); localStorage.setItem('dequa_glossary', JSON.stringify(list));
      return item;
    }
    const res = await fetch(`${BASE_API_URL}/catalog/glossary`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(term),
    });
    if (!res.ok) throw new Error('Failed to create glossary term');
    return res.json();
  },
  updateGlossaryTerm: async (id: number, patch: any) => {
    if (isSimulated) {
      const list = JSON.parse(localStorage.getItem('dequa_glossary') || '[]');
      const idx = list.findIndex((t: any) => t.id === id);
      if (idx >= 0) { list[idx] = { ...list[idx], ...patch }; localStorage.setItem('dequa_glossary', JSON.stringify(list)); return list[idx]; }
      throw new Error('Term not found');
    }
    const res = await fetch(`${BASE_API_URL}/catalog/glossary/${id}`, {
      method: 'PUT', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update glossary term');
    return res.json();
  },
  deleteGlossaryTerm: async (id: number) => {
    if (isSimulated) {
      const list = JSON.parse(localStorage.getItem('dequa_glossary') || '[]').filter((t: any) => t.id !== id);
      localStorage.setItem('dequa_glossary', JSON.stringify(list));
      return;
    }
    const res = await fetch(`${BASE_API_URL}/catalog/glossary/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete glossary term');
  },

  // ── Data Catalog: PII tag overrides ───────────────────────────────────────
  getPiiOverrides: async (connectionId: number, tableName: string): Promise<Record<string, string>> => {
    if (isSimulated) {
      try { return JSON.parse(localStorage.getItem(`dequa_pii_${connectionId}_${tableName}`) || '{}'); } catch { return {}; }
    }
    const res = await fetch(`${BASE_API_URL}/catalog/pii-overrides/${connectionId}/${encodeURIComponent(tableName)}`, { headers: getAuthHeaders() });
    if (!res.ok) return {};
    const data = await res.json();
    return data.overrides || {};
  },
  savePiiOverrides: async (connectionId: number, tableName: string, overrides: Record<string, string>) => {
    if (isSimulated) {
      localStorage.setItem(`dequa_pii_${connectionId}_${tableName}`, JSON.stringify(overrides));
      return { overrides };
    }
    const res = await fetch(`${BASE_API_URL}/catalog/pii-overrides/${connectionId}/${encodeURIComponent(tableName)}`, {
      method: 'PUT', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ overrides }),
    });
    if (!res.ok) throw new Error('Failed to save PII overrides');
    return res.json();
  },

  // ── Incident comments & activity ──────────────────────────────────────────
  getIncidentComments: async (incidentId: number) => {
    if (isSimulated) return [];
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/comments`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load comments');
    return res.json();
  },
  addIncidentComment: async (incidentId: number, body: string, mentions: string[] = []) => {
    if (isSimulated) return { id: Date.now(), incident_id: incidentId, author_email: 'you@local', body, mentions, created_at: new Date().toISOString() };
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/comments`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ body, mentions }),
    });
    if (!res.ok) throw new Error('Failed to post comment');
    return res.json();
  },
  getIncidentActivity: async (incidentId: number) => {
    if (isSimulated) return [];
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/activity`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load activity');
    return res.json();
  },
  addIncidentActivity: async (incidentId: number, action: string, detail?: string) => {
    if (isSimulated) return { id: Date.now(), incident_id: incidentId, actor_email: 'you@local', action, detail, created_at: new Date().toISOString() };
    const res = await fetch(`${BASE_API_URL}/incidents/${incidentId}/activity`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ action, detail }),
    });
    if (!res.ok) throw new Error('Failed to record activity');
    return res.json();
  },

  // ── Custom agent deploy state ─────────────────────────────────────────────
  setAgentDeployed: async (agentId: number, deployed: boolean) => {
    if (isSimulated) {
      const deployedIds: number[] = JSON.parse(localStorage.getItem('dequa_deployed_agents') || '[]');
      const next = deployed ? Array.from(new Set([...deployedIds, agentId])) : deployedIds.filter(id => id !== agentId);
      localStorage.setItem('dequa_deployed_agents', JSON.stringify(next));
      return { id: agentId, is_deployed: deployed };
    }
    const res = await fetch(`${BASE_API_URL}/custom-agents/${agentId}/deploy?deployed=${deployed}`, {
      method: 'PATCH', headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to update deploy state');
    return res.json();
  },

  // ── Chat sessions ─────────────────────────────────────────────────────────
  listChatSessions: async () => {
    if (isSimulated) return [];
    const res = await fetch(`${BASE_API_URL}/chat-sessions/`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load chat sessions');
    return res.json();
  },
  createChatSession: async (title: string, messages: any[] = []) => {
    if (isSimulated) return { id: Date.now(), title, messages, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    const res = await fetch(`${BASE_API_URL}/chat-sessions/`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ title, messages }),
    });
    if (!res.ok) throw new Error('Failed to create chat session');
    return res.json();
  },
  updateChatSession: async (id: number, patch: { title?: string; messages?: any[] }) => {
    if (isSimulated) return { id, ...patch, updated_at: new Date().toISOString() };
    const res = await fetch(`${BASE_API_URL}/chat-sessions/${id}`, {
      method: 'PUT', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update chat session');
    return res.json();
  },
  deleteChatSession: async (id: number) => {
    if (isSimulated) return;
    const res = await fetch(`${BASE_API_URL}/chat-sessions/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
    if (!res.ok && res.status !== 204) throw new Error('Failed to delete chat session');
  },
  shareChatSession: async (id: number) => {
    if (isSimulated) return { id, is_shared: true };
    const res = await fetch(`${BASE_API_URL}/chat-sessions/${id}/share`, {
      method: 'POST', headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to toggle chat sharing');
    return res.json();
  },
  getPublicChatSession: async (id: number) => {
    if (isSimulated) return { id, title: 'Simulated Public Chat', messages: [], is_shared: true };
    const res = await fetch(`${BASE_API_URL}/chat-sessions/public/${id}`);
    if (!res.ok) throw new Error('Failed to fetch public chat session');
    return res.json();
  },

  // ── Admin ops ─────────────────────────────────────────────────────────────
  getDiagnostics: async () => {
    if (isSimulated) {
      return {
        generated_at: new Date().toISOString(),
        db_size_bytes: 48 * 1024 * 1024,
        disk: { total_bytes: 512e9, used_bytes: 210e9, free_bytes: 302e9 },
        job_queue: { pending: 0, running: 1, total: 190 },
        table_counts: { pipelines: 22, connections: 10, users: 5, incidents: 3, audit_entries: 12 },
      };
    }
    const res = await fetch(`${BASE_API_URL}/admin/diagnostics`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'Failed to load diagnostics'); }
    return res.json();
  },
  downloadBackup: async () => {
    if (isSimulated) throw new Error('Backup requires a live backend');
    const res = await fetch(`${BASE_API_URL}/admin/backup`, { headers: getAuthHeaders() });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'Backup failed'); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dequa-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  },
  sendTestEmail: async (toAddress: string) => {
    if (isSimulated) { await new Promise(r => setTimeout(r, 600)); return { status: 'sent', to: toAddress }; }
    const res = await fetch(`${BASE_API_URL}/admin/smtp-test`, {
      method: 'POST', headers: getAuthHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ to_address: toAddress }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'SMTP test failed'); }
    return res.json();
  },
  getAuditLogs: async (limit: number = 200) => {
    if (isSimulated) return [];
    const res = await fetch(`${BASE_API_URL}/admin/audit-logs?limit=${limit}`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load audit logs');
    return res.json();
  },

  // ── BI Validation & Data Visualization Reconciliation ─────────────────────
  getBIValidationConfigs: async () => {
    if (isSimulated) {
      try {
        const saved = localStorage.getItem('dequa_bi_configs');
        if (saved) return JSON.parse(saved);
      } catch { }
      return [];
    }
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load BI validation configurations');
    return res.json();
  },

  createBIValidationConfig: async (payload: any) => {
    if (isSimulated) {
      const existing = await apiService.getBIValidationConfigs();
      const newCfg = { id: Date.now(), ...payload, enabled: true, last_run_at: 'Just now' };
      const next = [newCfg, ...existing];
      localStorage.setItem('dequa_bi_configs', JSON.stringify(next));
      const comparison_details = {
        status: 'WARN',
        total_metrics: 3,
        passed_metrics: 2,
        failed_metrics: 1,
        max_variance_percent: 3.8,
        summary: 'Initial validation run. 2 Passed, 1 Mismatch detected.',
        kpis: [
          { metric_name: 'Total Revenue ($)', warehouse_col: 'revenue', bi_col: 'revenue', warehouse_value: 87750.00, bi_value: 86460.50, delta: -1289.50, variance_pct: 1.47, tolerance_pct: 1.0, status: 'FAIL' },
          { metric_name: 'Order Volume', warehouse_col: 'orders', bi_col: 'orders', warehouse_value: 2310.00, bi_value: 2310.00, delta: 0.00, variance_pct: 0.0, tolerance_pct: 0.5, status: 'PASS' },
          { metric_name: 'Active Users', warehouse_col: 'active_users', bi_col: 'active_users', warehouse_value: 7950.00, bi_value: 7982.00, delta: 32.00, variance_pct: 0.40, tolerance_pct: 2.0, status: 'PASS' }
        ],
        series_comparison: [
          { dimension_key: '2026-07-18', date: '2026-07-18', revenue_wh: 12500, revenue_bi: 12500, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 340, orders_bi: 340, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1200, active_users_bi: 1200, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-19', date: '2026-07-19', revenue_wh: 13350, revenue_bi: 13350, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 358, orders_bi: 358, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1250, active_users_bi: 1250, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-20', date: '2026-07-20', revenue_wh: 14200, revenue_bi: 14200, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 376, orders_bi: 376, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1300, active_users_bi: 1300, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-21', date: '2026-07-21', revenue_wh: 15050, revenue_bi: 15050, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 394, orders_bi: 394, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1350, active_users_bi: 1383.75, active_users_delta: 33.75, active_users_variance_pct: 2.5, has_mismatch: false },
          { dimension_key: '2026-07-22', date: '2026-07-22', revenue_wh: 15900, revenue_bi: 15300, revenue_delta: -600, revenue_variance_pct: 3.77, orders_wh: 412, orders_bi: 412, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1400, active_users_bi: 1400, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: true },
          { dimension_key: '2026-07-23', date: '2026-07-23', revenue_wh: 16750, revenue_bi: 16110.50, revenue_delta: -639.50, revenue_variance_pct: 3.82, orders_wh: 430, orders_bi: 430, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1450, active_users_bi: 1450, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: true },
        ]
      };
      return { config: newCfg, latest_result: { comparison_details } };
    }
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to create BI validation configuration');
    return res.json();
  },

  updateBIValidationConfig: async (configId: number, payload: any) => {
    if (isSimulated) {
      const existing = await apiService.getBIValidationConfigs();
      const updated = existing.map((c: any) => c.id === configId ? { ...c, ...payload } : c);
      localStorage.setItem('dequa_bi_configs', JSON.stringify(updated));
      return updated.find((c: any) => c.id === configId);
    }
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs/${configId}`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to update BI validation configuration');
    return res.json();
  },

  deleteBIValidationConfig: async (configId: number) => {
    if (isSimulated) {
      const existing = await apiService.getBIValidationConfigs();
      const filtered = existing.filter((c: any) => c.id !== configId);
      localStorage.setItem('dequa_bi_configs', JSON.stringify(filtered));
      return { message: 'Deleted' };
    }
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs/${configId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to delete BI validation configuration');
    return res.json();
  },

  runBIValidationConfig: async (configId: number) => {
    if (isSimulated) {
      const comparison_details = {
        status: 'WARN',
        total_metrics: 3,
        passed_metrics: 2,
        failed_metrics: 1,
        max_variance_percent: 3.8,
        summary: 'Simulated BI run completed. 2 Passed, 1 Mismatch detected.',
        kpis: [
          { metric_name: 'Total Revenue ($)', warehouse_col: 'revenue', bi_col: 'revenue', warehouse_value: 87750.00, bi_value: 86460.50, delta: -1289.50, variance_pct: 1.47, tolerance_pct: 1.0, status: 'FAIL' },
          { metric_name: 'Order Volume', warehouse_col: 'orders', bi_col: 'orders', warehouse_value: 2310.00, bi_value: 2310.00, delta: 0.00, variance_pct: 0.0, tolerance_pct: 0.5, status: 'PASS' },
          { metric_name: 'Active Users', warehouse_col: 'active_users', bi_col: 'active_users', warehouse_value: 7950.00, bi_value: 7982.00, delta: 32.00, variance_pct: 0.40, tolerance_pct: 2.0, status: 'PASS' }
        ],
        series_comparison: [
          { dimension_key: '2026-07-18', date: '2026-07-18', revenue_wh: 12500, revenue_bi: 12500, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 340, orders_bi: 340, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1200, active_users_bi: 1200, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-19', date: '2026-07-19', revenue_wh: 13350, revenue_bi: 13350, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 358, orders_bi: 358, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1250, active_users_bi: 1250, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-20', date: '2026-07-20', revenue_wh: 14200, revenue_bi: 14200, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 376, orders_bi: 376, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1300, active_users_bi: 1300, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-21', date: '2026-07-21', revenue_wh: 15050, revenue_bi: 15050, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 394, orders_bi: 394, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1350, active_users_bi: 1383.75, active_users_delta: 33.75, active_users_variance_pct: 2.5, has_mismatch: false },
          { dimension_key: '2026-07-22', date: '2026-07-22', revenue_wh: 15900, revenue_bi: 15300, revenue_delta: -600, revenue_variance_pct: 3.77, orders_wh: 412, orders_bi: 412, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1400, active_users_bi: 1400, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: true },
          { dimension_key: '2026-07-23', date: '2026-07-23', revenue_wh: 16750, revenue_bi: 16110.50, revenue_delta: -639.50, revenue_variance_pct: 3.82, orders_wh: 430, orders_bi: 430, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1450, active_users_bi: 1450, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: true },
        ]
      };
      return {
        status: 'WARN',
        total_metrics: 3,
        passed_metrics: 2,
        failed_metrics: 1,
        max_variance_percent: 3.8,
        summary: 'Simulated BI run completed. 2 Passed, 1 Mismatch detected.',
        comparison_details,
      };
    }
    const res = await fetch(`${BASE_API_URL}/bi-validation/configs/${configId}/run`, {
      method: 'POST',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Failed to run BI validation');
    return res.json();
  },

  compareLiveBIValidation: async (payload: any) => {
    if (isSimulated) {
      return {
        status: 'WARN',
        total_metrics: 3,
        passed_metrics: 2,
        failed_metrics: 1,
        max_variance_percent: 3.8,
        summary: 'Live BI vs Warehouse metric reconciliation complete.',
        kpis: [
          { metric_name: 'Total Revenue ($)', warehouse_col: 'revenue', bi_col: 'revenue', warehouse_value: 87750.00, bi_value: 86460.50, delta: -1289.50, variance_pct: 1.47, tolerance_pct: payload?.default_tolerance_pct || 1.0, status: 'FAIL' },
          { metric_name: 'Order Volume', warehouse_col: 'orders', bi_col: 'orders', warehouse_value: 2310.00, bi_value: 2310.00, delta: 0.00, variance_pct: 0.0, tolerance_pct: 0.5, status: 'PASS' },
          { metric_name: 'Active Users', warehouse_col: 'active_users', bi_col: 'active_users', warehouse_value: 7950.00, bi_value: 7982.00, delta: 32.00, variance_pct: 0.40, tolerance_pct: 2.0, status: 'PASS' }
        ],
        series_comparison: [
          { dimension_key: '2026-07-18', date: '2026-07-18', revenue_wh: 12500, revenue_bi: 12500, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 340, orders_bi: 340, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1200, active_users_bi: 1200, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-19', date: '2026-07-19', revenue_wh: 13350, revenue_bi: 13350, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 358, orders_bi: 358, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1250, active_users_bi: 1250, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-20', date: '2026-07-20', revenue_wh: 14200, revenue_bi: 14200, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 376, orders_bi: 376, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1300, active_users_bi: 1300, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: false },
          { dimension_key: '2026-07-21', date: '2026-07-21', revenue_wh: 15050, revenue_bi: 15050, revenue_delta: 0, revenue_variance_pct: 0, orders_wh: 394, orders_bi: 394, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1350, active_users_bi: 1383.75, active_users_delta: 33.75, active_users_variance_pct: 2.5, has_mismatch: false },
          { dimension_key: '2026-07-22', date: '2026-07-22', revenue_wh: 15900, revenue_bi: 15300, revenue_delta: -600, revenue_variance_pct: 3.77, orders_wh: 412, orders_bi: 412, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1400, active_users_bi: 1400, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: true },
          { dimension_key: '2026-07-23', date: '2026-07-23', revenue_wh: 16750, revenue_bi: 16110.50, revenue_delta: -639.50, revenue_variance_pct: 3.82, orders_wh: 430, orders_bi: 430, orders_delta: 0, orders_variance_pct: 0, active_users_wh: 1450, active_users_bi: 1450, active_users_delta: 0, active_users_variance_pct: 0, has_mismatch: true },
        ]
      };
    }
    const res = await fetch(`${BASE_API_URL}/bi-validation/compare-live`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to perform live BI comparison');
    return res.json();
  },

  getBIValidationResults: async (configId: number) => {
    if (isSimulated) return [];
    const res = await fetch(`${BASE_API_URL}/bi-validation/results/${configId}`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Failed to load BI validation history');
    return res.json();
  },
};
