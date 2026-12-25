from fastapi import APIRouter
from app.api.v1.endpoints import (
    connections, ai, pipelines, auth, tenants, users, notifications, system, api_keys, reports,
    scheduler, custom_agents, incidents, format_profiles, ai_testing, observability, marketplace,
    setup, license as license_router, observability_intelligence, billing, support as support_router,
    feedback as feedback_router, catalog, chat_sessions, admin_ops, environments, gitops, contracts,
    agent_ws, self_healing, bi_validation, integrations, cdc, schema_registry, data_contracts,
    reverse_etl, orchestration, sessions, finops, data_diff, synthetic_data, pii_governance, lakehouse,
    cicd_gate, column_lineage, streaming, vector_rag, visual_canvas, data_sla,
    abac_security, data_mesh, query_federation, anomaly_rca, model_eval, query, analytics,
    pilots, customer_success
)
from app.api.v1.graphql_router import graphql_app

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(tenants.router, prefix="/tenants", tags=["Tenants"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(connections.router, prefix="/connections", tags=["Data Connections"])
api_router.include_router(ai.router, prefix="/ai", tags=["AI Agents"])
api_router.include_router(pipelines.router, prefix="/pipelines", tags=["Pipelines"])
api_router.include_router(scheduler.router, prefix="/scheduler", tags=["Scheduler"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["Alerts & Webhooks"])
api_router.include_router(system.router, prefix="/system", tags=["System Health"])
api_router.include_router(api_keys.router, prefix="/api-keys", tags=["API Keys"])
api_router.include_router(reports.router, prefix="/reports", tags=["Scheduled Reports"])
api_router.include_router(custom_agents.router, prefix="/custom-agents", tags=["Custom AI Agents"])
api_router.include_router(incidents.router, prefix="/incidents", tags=["Incidents & Observability"])
api_router.include_router(incidents.status_router, prefix="/status-pages", tags=["Status Pages"])
api_router.include_router(pipelines.docs_router, prefix="/docs", tags=["Data Contracts Documentation"])
api_router.include_router(contracts.router, prefix="/contracts", tags=["Data Contracts Engine"])
api_router.include_router(agent_ws.router, prefix="/agent", tags=["Hybrid VPC Agent Handshake"])
api_router.include_router(self_healing.router, prefix="/self-healing", tags=["Autonomous Self-Healing"])
api_router.include_router(graphql_app, prefix="/graphql", tags=["GraphQL"])
api_router.include_router(format_profiles.router, prefix="/format-profiles", tags=["Format Profiles"])
api_router.include_router(ai_testing.router, prefix="/ai-testing", tags=["AI Data Testing"])
api_router.include_router(observability.router, prefix="/observability", tags=["Trend Validation"])
api_router.include_router(marketplace.router, prefix="/marketplace", tags=["Validation Marketplace"])
api_router.include_router(setup.router, prefix="/setup", tags=["Setup"])
api_router.include_router(license_router.router, prefix="/license", tags=["License"])
api_router.include_router(observability_intelligence.router, prefix="/observability-intelligence", tags=["Observability Intelligence"])
api_router.include_router(billing.router, prefix="/billing", tags=["Billing & Subscriptions"])
api_router.include_router(support_router.router, prefix="/support", tags=["Support & Ticketing"])
api_router.include_router(feedback_router.router, prefix="/feedback", tags=["Product Feedback & Voting"])
api_router.include_router(catalog.router, prefix="/catalog", tags=["Data Catalog"])
api_router.include_router(chat_sessions.router, prefix="/chat-sessions", tags=["Chat Sessions"])
api_router.include_router(admin_ops.router, prefix="/admin", tags=["Admin Operations"])
api_router.include_router(environments.router, prefix="/environments", tags=["Environments"])
api_router.include_router(gitops.router, prefix="/gitops", tags=["GitOps Integration"])
api_router.include_router(bi_validation.router, prefix="/bi-validation", tags=["BI Validation & Data Visualization Comparison"])
api_router.include_router(integrations.router, prefix="/integrations/tickets", tags=["Ticket Integrations"])
api_router.include_router(cdc.router, prefix="/cdc", tags=["Change Data Capture (CDC)"])
api_router.include_router(schema_registry.router, prefix="/schema-registry", tags=["Schema Registry"])
api_router.include_router(data_contracts.router, prefix="/data-contracts", tags=["Data Contracts"])
api_router.include_router(reverse_etl.router, prefix="/reverse-etl", tags=["Reverse ETL"])
api_router.include_router(orchestration.router, prefix="/orchestration", tags=["Workflow Orchestration"])
api_router.include_router(sessions.router, prefix="/users", tags=["Session Management"])
api_router.include_router(finops.router, prefix="/finops", tags=["FinOps Cost Analytics"])
api_router.include_router(data_diff.router, prefix="/data-diff", tags=["Tabular Data Diff & Reconciliation"])
api_router.include_router(synthetic_data.router, prefix="/synthetic-data", tags=["AI Synthetic Test Data & Chaos"])
api_router.include_router(pii_governance.router, prefix="/pii-governance", tags=["AI PII & Sensitive Data Governance"])
api_router.include_router(lakehouse.router, prefix="/lakehouse", tags=["Lakehouse & Open Table Format"])
api_router.include_router(cicd_gate.router, prefix="/cicd-gate", tags=["CI/CD Quality Gate & GitHub Bot"])
api_router.include_router(column_lineage.router, prefix="/column-lineage", tags=["Column Lineage & Blast Radius"])
api_router.include_router(streaming.router, prefix="/streaming", tags=["Real-Time Stream Quality & DLQ"])
api_router.include_router(vector_rag.router, prefix="/vector-rag", tags=["Vector DB & RAG Quality Inspector"])
api_router.include_router(visual_canvas.router, prefix="/visual-canvas", tags=["Visual Pipeline Canvas"])
api_router.include_router(data_sla.router, prefix="/data-sla", tags=["Data SLA & Freshness Scorecard"])
api_router.include_router(abac_security.router, prefix="/abac", tags=["Enterprise ABAC & Dynamic Masking"])
api_router.include_router(data_mesh.router, prefix="/data-mesh", tags=["Data Mesh & Domain Governance"])
api_router.include_router(query_federation.router, prefix="/query-federation", tags=["Multi-Engine Query Federation"])
api_router.include_router(anomaly_rca.router, prefix="/anomaly-rca", tags=["Multi-Dimensional Anomaly RCA"])
api_router.include_router(model_eval.router, prefix="/model-eval", tags=["Model Validation"])
api_router.include_router(query.router, prefix="/query", tags=["Unified Query Engine"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["Product Adoption Analytics"])
api_router.include_router(pilots.router, prefix="/pilots", tags=["First Customer Program & Pilots"])
api_router.include_router(customer_success.router, prefix="/customer-success", tags=["Customer Success & Health Telemetry"])













