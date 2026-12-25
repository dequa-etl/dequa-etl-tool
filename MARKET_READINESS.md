# Dequa ETL — Market Readiness: One-Line Pitch per Page

**54 screens total — 49 in-app pages (8 workflow hubs) + 5 standalone screens.**

Demo rule: lead with the **hero flow** (Connections → Copilot Studio → Pipelines → Data Diff → Incidents → Reports),
use this list as your breadth story when the client asks "what else do you have?"

> 📖 **Deep Dive Analysis:** For the unfiltered evaluation of target personas, market competition (vs Monte Carlo / Datafold / Great Expectations), technical scale bottlenecks, and GTM strategy, read the [Market Strategy & End-User Analysis](docs/MARKET_AND_USER_ANALYSIS.md).

---

## Workflow Hub: Home

| # | Page | One-line pitch |
|---|------|----------------|
| 1 | Overview | Real-time reconciliation KPIs, data quality score, and recent run activity the moment you log in. |

## Workflow Hub: Connections

| # | Page | One-line pitch |
|---|------|----------------|
| 2 | Connections | One place to manage every database and local dataset (PostgreSQL, Snowflake, Iceberg, Kafka and more) with a single login. |
| 3 | Query Federation | Zero-copy cross-source SQL — join PostgreSQL, Snowflake, Iceberg, and Kafka streams in one virtual warehouse, no data movement. |
| 4 | SQL Scratchpad | A safe SQL playground to query any connection and test assertions in seconds, before you build a pipeline. |

## Workflow Hub: Pipelines

| # | Page | One-line pitch |
|---|------|----------------|
| 5 | Copilot Studio ✨ | Your autonomous data guardian: AI builds reconciliation pipelines, smart-maps columns, and simulates the DAG live before you commit. |
| 6 | Pipelines | Declarative validation pipelines with scheduling and repeatable execution — the workhorse of the platform. |
| 7 | Self-Healing | AI synthesizes idempotent SQL to cleanse corrupt rows, backfill nulls, and fix quarantined data — with 1-click rollback. |
| 8 | Visual Canvas | Drag-and-drop DAG canvas wiring sources, transformations, quality gates, and target warehouses visually. |
| 9 | Data Diff | Git-style, cell-level diff between Source and Target datasets so you can see exactly what changed on every run. |
| 10 | CI/CD Gate | Automate pre-merge data quality on dbt/SQL PRs — the bot posts review comments before bad data ships. |
| 11 | All Runs | Complete audit trail of every validation run and assertion result, searchable by pipeline. |
| 12 | Git Versioning | Version-control your pipeline configs and sync them through Git — repeatable, auditable, diffable. |

## Workflow Hub: Monitor

| # | Page | One-line pitch |
|---|------|----------------|
| 13 | Observability Intelligence | One global Data Quality Score with SRE metrics, business impact, and forecasted risk. |
| 14 | Anomaly RCA | Multi-dimensional root-cause analysis that isolates exactly which combination (version, OS, region…) caused the failure. |
| 15 | Data SLA | Downtime, MTTR, and freshness-lag tracking against your data contracts — with breach alerts. |
| 16 | FinOps Cost | Watch warehouse credits, TB scanned, and get AI cost-reduction recommendations. |
| 17 | Incidents | A triage board to assign, track, and resolve pipeline anomalies like a real ops runbook. |
| 18 | Trend Validation | Row-count trend monitoring that flags volume anomalies and alerts before users notice. |
| 19 | System Health | Live infrastructure and service health so you can prove uptime during reviews. |
| 20 | BI Validation | Reconcile BI dashboard metrics against warehouse baselines and visualize series diffs. |

## Workflow Hub: Data Explorer

| # | Page | One-line pitch |
|---|------|----------------|
| 21 | Catalog | Searchable global data catalog with glossary, mapped schemas, and compliance tags. |
| 22 | Data Mesh | Federated domain ownership and self-serve data product publishing with consumer contracts. |
| 23 | PII Privacy | Automated GDPR/HIPAA sensitive-field discovery, column-level masking policies, and audit reports. |
| 24 | Table Lineage | End-to-end table provenance to show where every number came from. |
| 25 | Column Lineage | Column-level provenance plus a blast-radius simulator before you touch any schema. |

## Workflow Hub: Data Platform

| # | Page | One-line pitch |
|---|------|----------------|
| 26 | Orchestration | Declarative DAG pipelines chaining CDC, validation, reverse ETL into one schedule. |
| 27 | Streaming & DLQ | Real-time Kafka/Redpanda lag & SLA monitoring with 1-click poison-pill DLQ triage. |
| 28 | Lakehouse | Iceberg/Delta inspection, snapshot commits, time-travel diffs, and compaction monitoring. |
| 29 | CDC | Real-time replication from databases via Debezium & Kafka Connect. |
| 30 | Schema Registry | Register, version, and enforce compatibility for Avro, JSON Schema, and Protobuf. |
| 31 | Data Contracts | Versioned schema agreements with SLA enforcement and breaking-change policies. |
| 32 | Reverse ETL | Activate warehouse data by syncing it back into operational systems. |

## Workflow Hub: AI Assistant

| # | Page | One-line pitch |
|---|------|----------------|
| 33 | Chat | AI studio that generates test scripts and answers questions about your runs. |
| 34 | Vector & RAG | Audit embedding drift, orphan chunks, retrieval relevance (MRR/NDCG), and LLM hallucination guardrails. |
| 35 | Synthetic & Chaos | Generate referentially-integral mock data and inject controlled anomalies to stress-test pipelines. |
| 36 | Data Testing | AI profiles tables, generates tests, detects drift, and triages mismatches automatically. |
| 37 | Model Validation | Evaluate LLM accuracy, latency, and cost against built-in golden test cases. |
| 38 | Marketplace | Apply industry-curated validation rule packs in one click. |
| 39 | Custom Agents | Define your own AI agent personas to operationalize company-specific workflows. |

## Workflow Hub: Settings

| # | Page | One-line pitch |
|---|------|----------------|
| 40 | Documentation | In-app documentation copilot so users self-serve instead of opening tickets. |
| 41 | Access Control | Enterprise ABAC with row-level security and dynamic column masking. |
| 42 | Users | Team and role management with granular permissions. |
| 43 | Notifications | Alerts & webhooks to the channels your team actually monitors. |
| 44 | Scheduled Reports | Automated report delivery to inboxes on a schedule. |
| 45 | AI Providers | Bring your own LLM provider, keys, and default models. |
| 46 | Ticketing | Two-way Jira / Azure DevOps / ServiceNow sync for real incident tickets. |
| 47 | Developer Portal | API keys and integration scripts for embedding Dequa into your stack. |
| 48 | License | Enterprise license activation and management. |
| 49 | Billing | SaaS subscription plans, limits, and invoice history. |

## Standalone Screens (5)

| # | Screen | One-line pitch |
|---|--------|----------------|
| 50 | Login | Enterprise auth: SSO-ready, 2FA, self-serve access requests, forgot/reset password, email verification. |
| 51 | First-Boot Setup | 4-step repeatable instance setup (org + admin → license → SMTP) that makes consulting deploys effortless. |
| 52 | Status Page (`/status`) | Public status page with overall health and live incidents — trust signal for your customers. |
| 53 | Docs Page (`/docs`) | Full-screen documentation view for immersive onboarding. |
| 54 | Shared Chat (`/share/chat/:id`) | Shareable, read-only AI chat sessions so stakeholders can inspect AI decisions without an account. |

---

## Demo Script (what to actually show)

1. **Connections** → add a connection (30s) — establishes "real product, real data."
2. **Copilot Studio** → build a pipeline with AI, watch the DAG simulate (2 min) — the wow moment.
3. **Pipelines / Visual Canvas** → show the declarative + drag-drop paths (1 min).
4. **Run it** → **All Runs** shows execution, then **Data Diff** shows cell-level results (1 min).
5. **Incidents + Anomaly RCA** → show triage and root-cause isolation (1 min).
6. **Reports / Access Control / Docs** → enterprise controls that close the deal with IT (1 min).
7. Close with "…and 46 more capabilities in the same platform" → hand over this list.

## Responsible claims ⚠️

- Only demo pages that are verified working (see verification report).
- Don't claim "54 features" — say "**54 integrated capabilities** in one platform".
- Lead with depth on 3–4 hero pages; use the list for breadth.