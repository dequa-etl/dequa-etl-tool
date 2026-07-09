"""
P11-2: Documentation Copilot (RAG) Service

Builds a simple keyword-inverted-index over bundled knowledge documents
(product docs, runbook snippets, incident resolution patterns) and uses an
LLM to generate a grounded answer.  Falls back to top-k retrieval excerpts
when no LLM is available.

No external vector DB required — the index is built in memory at import time
from text files in backend/app/rag_docs/.
"""

from __future__ import annotations

import os
import re
import math
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple

# ---------------------------------------------------------------------------
# Built-in knowledge base (inline, no file I/O required)
# ---------------------------------------------------------------------------

BUILTIN_DOCS: List[Dict[str, str]] = [
    {
        "id": "connection-setup",
        "title": "Setting Up a Data Connection",
        "body": (
            "To add a data source, go to Connections in the sidebar and click '+ New Connection'. "
            "Select your database type (PostgreSQL, Snowflake, BigQuery, Oracle, Databricks, MySQL). "
            "Enter the host, port, database name, username, and password. "
            "All credentials are encrypted at rest with AES-256-GCM. "
            "Click 'Test Connection' to verify connectivity before saving. "
            "You can also import connections in bulk via JSON config file."
        ),
    },
    {
        "id": "pipeline-creation",
        "title": "Creating a Validation Pipeline",
        "body": (
            "A pipeline reconciles a source table against a target table. "
            "Click 'New Pipeline' in the Pipelines hub and follow the 5-step wizard: "
            "1) Basic info (name, description, tags). "
            "2) Source & target connection and table selection. "
            "3) Column mapping — drag source columns to target columns or use AI suggestions. "
            "4) Validation rules — add not-null, uniqueness, range, regex, or custom SQL checks. "
            "5) Format rules — normalize dates, currencies, case, whitespace before comparison. "
            "Save and run the pipeline using the 'Run' button or schedule it with a cron expression."
        ),
    },
    {
        "id": "validation-rules",
        "title": "Validation Rule Types",
        "body": (
            "Dequa supports the following built-in rule types: "
            "not_null — column must have no NULL values. "
            "unique — all values in the column must be distinct. "
            "min_value / max_value — numeric column must be within bounds. "
            "regex — column values must match a regular expression. "
            "accepted_values — column values must be in a predefined list. "
            "custom_sql — arbitrary SQL SELECT COUNT(*) assertion evaluated against source or target. "
            "freshness — data must have arrived within N hours. "
            "referential_integrity — foreign key check across tables. "
            "Use the AI Rule Recommendation engine to auto-suggest rules from column statistics."
        ),
    },
    {
        "id": "incident-management",
        "title": "Incident Management & Triage",
        "body": (
            "Incidents are created automatically when a pipeline fails or manually from the Incident Board. "
            "Each incident has a severity (critical, high, medium, low), status (open, investigating, resolved, false_positive), "
            "and can be assigned to a team member by email. "
            "Use the 'AI Triage' button to let the system analyze the failure context and suggest severity and owner. "
            "Incidents sync with Jira and ServiceNow automatically. "
            "Drag incident cards between columns (Open / Investigating / Resolved) on the Kanban board to update status."
        ),
    },
    {
        "id": "alert-setup",
        "title": "Setting Up Alerts & Notifications",
        "body": (
            "Go to Settings → Notifications to add alert channels. "
            "Supported channels: Email (SMTP), Slack webhook, Jira, ServiceNow, PagerDuty, OpsGenie, Microsoft Teams, custom webhooks. "
            "Each channel can be filtered by severity (critical, warning, info) and scoped to specific pipelines. "
            "Enable alert digest mode to batch failures into hourly or daily summaries. "
            "Rate limiting prevents alert storms — configure max alerts per hour per channel. "
            "Test any channel with the 'Send Test Alert' button before enabling it."
        ),
    },
    {
        "id": "anomaly-detection",
        "title": "Anomaly Detection & Trend Validation",
        "body": (
            "Dequa uses seasonality-aware statistical anomaly detection. "
            "Baselines are computed per day-of-week so Monday volume spikes are not compared against Tuesday baselines. "
            "Enable trend validation for a pipeline under Monitor → System Health → Table Observability. "
            "Supported anomaly types: row count deviation, null rate inflation, duplicate row detection, distribution drift. "
            "Distribution drift is measured with PSI (Population Stability Index) and Kolmogorov-Smirnov tests. "
            "Acknowledge known anomalies to suppress future false-positive alerts for that pattern."
        ),
    },
    {
        "id": "rca-diagnostics",
        "title": "Root Cause Analysis (RCA)",
        "body": (
            "When a pipeline fails, click 'AI Diagnostics' to open the RCA drawer. "
            "The system analyzes job logs, mismatch samples, schema diff, and row count changes. "
            "Common root causes detected: schema changes (added/dropped columns), format mismatches (date/currency), "
            "source connection failure, incremental watermark drift, row count anomaly. "
            "The AI produces a confidence score and recommended fix. "
            "You can re-run the failed pipeline directly from the diagnostics drawer."
        ),
    },
    {
        "id": "format-normalization",
        "title": "Format Normalization Rules",
        "body": (
            "Format rules prevent false mismatches when source and target store identical data differently. "
            "Available normalizations: "
            "Date format conversion (e.g. MM/DD/YYYY → YYYY-MM-DD). "
            "Timezone normalization (convert all timestamps to UTC). "
            "Decimal separator (European comma vs US period). "
            "Currency symbol stripping ($, €, USD). "
            "Case-insensitive comparison. "
            "Whitespace normalization (trim + collapse). "
            "Null synonym mapping (N/A, null, empty string → NULL). "
            "Type coercion ('123' string == 123 integer). "
            "Save named format profiles (e.g. 'European Locale') and reuse across pipelines."
        ),
    },
    {
        "id": "ai-data-testing",
        "title": "AI-Powered Data Testing (Phase 10)",
        "body": (
            "The AI Data Testing hub (AI Assistant → Data Testing) provides: "
            "Table Profiler — statistical analysis of column distributions. "
            "Rule Suggestion — AI generates validation rules from profile. "
            "NL Rule Builder — describe a check in plain English to generate a rule. "
            "Drift Check — PSI and KS distribution comparison. "
            "dbt Test Generator — produce schema.yml test blocks. "
            "SLA Contract Drafter — auto-generate YAML data contracts. "
            "Mismatch Advisor — cluster mismatches by root cause and suggest format rules. "
            "Synthetic Data — generate edge-case boundary test rows. "
            "Freshness Forecast — predict SLA breach probability."
        ),
    },
    {
        "id": "scheduled-reports",
        "title": "Scheduled Reports",
        "body": (
            "Scheduled reports send pipeline health digests by email. "
            "Go to Settings → Scheduled Reports and click 'New Report'. "
            "Set frequency (daily or weekly), recipient emails, and whether to include all pipelines or failed-only. "
            "Enable 'AI Narrative' to generate an LLM summary of the weekly metrics. "
            "Use 'Send Now' to immediately dispatch a report for testing. "
            "SMTP credentials are shared with the global Settings → SMTP panel."
        ),
    },
    {
        "id": "coverage-score",
        "title": "Validation Coverage Score",
        "body": (
            "The Coverage Score shows what percentage of important check categories are applied to a pipeline. "
            "Categories: null checks, uniqueness checks, range/value checks, freshness checks, schema checks, volume checks. "
            "A score of 100% means all six categories have at least one rule configured. "
            "Missing categories are listed with a one-click 'Add Rule' shortcut. "
            "Find the coverage panel in AI Assistant → Data Testing → Coverage Score."
        ),
    },
    {
        "id": "sql-optimization",
        "title": "SQL Optimization Advisor",
        "body": (
            "The SQL Optimization Advisor detects performance anti-patterns in your custom SQL rules. "
            "Detected patterns: SELECT * (full table scan), CAST/function in WHERE clause (index bypass), "
            "missing partition filter on partitioned tables, unbounded date ranges, non-SARGable predicates. "
            "Each finding includes a recommended rewrite with explanation. "
            "Find it in AI Assistant → Data Testing → SQL Advisor."
        ),
    },
    {
        "id": "marketplace",
        "title": "Validation Marketplace",
        "body": (
            "The Validation Marketplace offers industry-specific rule packs. "
            "Available packs: Banking & Finance (account balances, transaction integrity, AML checks), "
            "Retail & E-commerce (inventory, order totals, customer deduplication), "
            "Healthcare (HL7 fields, patient IDs, date of birth validation), "
            "E-commerce (SKU uniqueness, price ranges, stock levels). "
            "Browse packs in AI Assistant → Marketplace. "
            "AI recommends the best-fit pack based on your table column names. "
            "Apply a pack to any pipeline with one click."
        ),
    },
    {
        "id": "error-schema-drift",
        "title": "Runbook: Schema Drift Failure",
        "body": (
            "Symptom: Pipeline fails with 'Column count mismatch' or 'Unknown column X'. "
            "Cause: Source or target schema changed (column added, dropped, or renamed). "
            "Resolution steps: "
            "1. Open the pipeline diagnostics drawer and review the Schema Diff tab. "
            "2. Check if the new column was intentional — confirm with the upstream team. "
            "3. If intentional: update the column mapping in the pipeline wizard to include the new column. "
            "4. If unintentional: roll back the source schema change. "
            "5. Re-run the pipeline after updating. "
            "Prevention: Enable schema drift alerting per pipeline in validation rules."
        ),
    },
    {
        "id": "error-connection-failed",
        "title": "Runbook: Connection Failure",
        "body": (
            "Symptom: Pipeline fails with 'Connection refused' or 'Authentication failed'. "
            "Cause: Database is unreachable, credentials changed, or firewall blocks the connection. "
            "Resolution steps: "
            "1. Go to Connections and click 'Test' on the affected connection. "
            "2. Check if the host/port is reachable from the Dequa server. "
            "3. Verify the username and password have not been rotated — update in Connections if needed. "
            "4. If behind a firewall, check the SSH tunnel configuration. "
            "5. After fixing: re-test the connection, then re-run the pipeline."
        ),
    },
    {
        "id": "error-high-mismatch",
        "title": "Runbook: High Mismatch Rate",
        "body": (
            "Symptom: Pipeline passes but reports >5% row mismatches. "
            "Cause: Format differences (dates, currencies, case), incremental load overlap, or data quality issue. "
            "Resolution steps: "
            "1. Open the AI Diagnostics drawer and review the Mismatch Samples tab. "
            "2. Run the Mismatch Advisor (AI Assistant → Data Testing) to cluster mismatches by root cause. "
            "3. If format-related: add the suggested F1–F13 format rules to the pipeline. "
            "4. If incremental overlap: check the watermark column and last_watermark_value. "
            "5. If genuine data issue: escalate to the source system team."
        ),
    },
]


# ---------------------------------------------------------------------------
# In-memory inverted index
# ---------------------------------------------------------------------------

class RAGIndex:
    def __init__(self, docs: List[Dict[str, str]]) -> None:
        self.docs = docs
        self._index: Dict[str, List[int]] = defaultdict(list)
        self._build()

    def _tokenize(self, text: str) -> List[str]:
        return re.findall(r"[a-z0-9]+", text.lower())

    def _build(self) -> None:
        for idx, doc in enumerate(self.docs):
            tokens = set(self._tokenize(doc["title"] + " " + doc["body"]))
            for tok in tokens:
                self._index[tok].append(idx)

    def search(self, query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        tokens = self._tokenize(query)
        scores: Dict[int, float] = defaultdict(float)
        for tok in tokens:
            hits = self._index.get(tok, [])
            idf = math.log((len(self.docs) + 1) / (len(hits) + 1)) + 1.0
            for doc_idx in hits:
                scores[doc_idx] += idf
        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_k]
        return [
            {
                "id": self.docs[i]["id"],
                "title": self.docs[i]["title"],
                "excerpt": self.docs[i]["body"][:300] + ("…" if len(self.docs[i]["body"]) > 300 else ""),
                "full_body": self.docs[i]["body"],
                "score": round(s, 3),
            }
            for i, s in ranked
            if s > 0
        ]


# Singleton index built at module load
_INDEX = RAGIndex(BUILTIN_DOCS)


# ---------------------------------------------------------------------------
# LLM answer generation
# ---------------------------------------------------------------------------

def _try_llm_answer(question: str, context_chunks: List[str]) -> Optional[str]:
    try:
        from crewai import Agent, Crew, Task, LLM

        llm = LLM(model="ollama/mistral", base_url="http://localhost:11434")

        agent = Agent(
            role="Documentation Assistant",
            goal="Answer user questions about the Dequa ETL platform using only the provided context.",
            backstory=(
                "You are a helpful support engineer for Dequa ETL. "
                "You answer questions concisely and accurately based on the documentation excerpts provided. "
                "If the answer is not in the context, say so."
            ),
            verbose=False,
            llm=llm,
        )

        context_text = "\n\n---\n\n".join(context_chunks)
        prompt = (
            f"Context documents:\n{context_text}\n\n"
            f"User question: {question}\n\n"
            "Answer concisely in 2–4 sentences using only information from the context above."
        )

        task = Task(description=prompt, agent=agent, expected_output="Plain text answer")
        crew = Crew(agents=[agent], tasks=[task], verbose=False)
        return str(crew.kickoff()).strip()
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def query(question: str, top_k: int = 3, provider: str = "ollama") -> Dict[str, Any]:
    """
    Answer a question about the Dequa platform.

    Returns:
      {
        sources: [{id, title, excerpt, score}],
        answer: str,
        engine: "llm" | "retrieval"
      }
    """
    results = _INDEX.search(question, top_k=top_k)

    if not results:
        return {
            "sources": [],
            "answer": "I couldn't find relevant documentation for that question. Please check the Dequa docs or contact support.",
            "engine": "retrieval",
        }

    context_chunks = [r["full_body"] for r in results]

    if provider != "none":
        llm_answer = _try_llm_answer(question, context_chunks)
        if llm_answer:
            return {
                "sources": [{"id": r["id"], "title": r["title"], "excerpt": r["excerpt"], "score": r["score"]} for r in results],
                "answer": llm_answer,
                "engine": "llm",
            }

    # Fallback: combine top excerpts
    answer = " ".join(r["excerpt"] for r in results[:2])
    return {
        "sources": [{"id": r["id"], "title": r["title"], "excerpt": r["excerpt"], "score": r["score"]} for r in results],
        "answer": answer,
        "engine": "retrieval",
    }
