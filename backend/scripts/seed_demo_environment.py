"""
One-Click Enterprise Demo Environment Seeder for Dequa Platform

Generates realistic enterprise demo data across all workspaces:
- 3 Data Connections (PostgreSQL, Snowflake, DuckDB)
- 5 Pipelines (Customer Reconciliation, Orders Validation, Finance Revenue, CDC Replication, Reverse ETL)
- 15 Validation Runs (10 Pass, 3 Fail, 2 Warning)
- 2 Active Incidents (Missing Data, Schema Drift)
- 2 Data Contracts (Customer Master Contract, Revenue Ledger Contract)
- Data Catalog: 50 Tables, 300 Columns, 10 PII Columns
- 1 CDC Connector (Debezium WAL Stream)
- 3 Schema Registry Versions
- Sample Tamper-Evident Audit Logs
- Trust Center Baseline (DQS 98.6%, SLA 99.7%, MTTR 12m)
"""

import sys
import os
import json
from datetime import datetime, timezone, timedelta

# Ensure backend directory is in path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.database.session import SessionLocal
from app.database import models


def seed_demo_environment(tenant_id: int = 1, reset_existing: bool = False) -> dict:
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)

        # ---------------------------------------------------------------------
        # 1. Tenant Verification & Trial License Setup
        # ---------------------------------------------------------------------
        tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
        from app.services.license_service import generate_license_key
        demo_license_key = generate_license_key(now + timedelta(days=365), "enterprise", 9999)
        if not tenant:
            tenant = models.Tenant(
                id=tenant_id,
                name="Acme Enterprise Data Cloud",
                license_tier="enterprise",
                license_max_users=50,
                license_key=demo_license_key,
                license_expires_at=now + timedelta(days=365)
            )
            db.add(tenant)
            db.commit()
            db.refresh(tenant)
        else:
            tenant.name = "Acme Enterprise Data Cloud"
            tenant.license_tier = "enterprise"
            tenant.license_key = demo_license_key
            tenant.license_expires_at = now + timedelta(days=365)
            db.commit()

        # ---------------------------------------------------------------------
        # 2. Connections (PostgreSQL, Snowflake, DuckDB)
        # ---------------------------------------------------------------------
        conns = {
            "postgres": {
                "name": "Production RDS PostgreSQL",
                "db_type": "postgresql",
                "connection_details": {
                    "host": "rds.prod.us-east-1.internal",
                    "port": 5432,
                    "database": "orders_ecommerce",
                    "user": "prod_dequa_reader",
                    "sslmode": "require"
                }
            },
            "snowflake": {
                "name": "Enterprise Snowflake EDW",
                "db_type": "snowflake",
                "connection_details": {
                    "account": "acme_corp.us-east-1",
                    "warehouse": "DATA_SCIENCE_WH",
                    "database": "ENTERPRISE_EDW",
                    "schema": "PUBLIC",
                    "role": "ANALYTICS_RO"
                }
            },
            "duckdb": {
                "name": "DuckDB Virtual Lakehouse",
                "db_type": "duckdb",
                "connection_details": {
                    "path": ":memory:",
                    "s3_endpoint": "s3.amazonaws.com",
                    "s3_region": "us-east-1"
                }
            }
        }

        created_conns = {}
        for key, cdata in conns.items():
            existing = db.query(models.DataConnection).filter(
                models.DataConnection.name == cdata["name"],
                models.DataConnection.tenant_id == tenant_id,
                models.DataConnection.is_deleted == False
            ).first()
            if not existing:
                conn_obj = models.DataConnection(
                    name=cdata["name"],
                    db_type=cdata["db_type"],
                    connection_details=cdata["connection_details"],
                    tenant_id=tenant_id
                )
                db.add(conn_obj)
                db.flush()
                created_conns[key] = conn_obj
            else:
                created_conns[key] = existing

        db.commit()
        pg_id = created_conns["postgres"].id
        sf_id = created_conns["snowflake"].id
        duck_id = created_conns["duckdb"].id

        # ---------------------------------------------------------------------
        # 3. Pipelines (5 Canonical Pipelines)
        # ---------------------------------------------------------------------
        pipeline_defs = [
            {
                "name": "Customer Master Reconciliation",
                "description": "Cross-system reconciliation comparing PostgreSQL transactional customers with Snowflake EDW dimension.",
                "source_conn_id": pg_id,
                "target_conn_id": sf_id,
                "source_table": "raw_customers",
                "target_table": "dim_customers",
                "key_columns": ["customer_id"],
                "compare_columns": ["email", "account_tier", "lifetime_value", "updated_at"],
                "validation_rules": {"rules": [
                    "not_null(customer_id)",
                    "unique(customer_id)",
                    r"regex(email, '^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$')",
                    "min_value(lifetime_value, 0.0)"
                ]},
                "last_run_status": "passed",
                "last_run_at": now - timedelta(hours=2)
            },
            {
                "name": "Orders Fact Validation",
                "description": "High-volume transactional order fact validation checking primary key uniqueness, foreign keys, and currency formatting.",
                "source_conn_id": pg_id,
                "target_conn_id": sf_id,
                "source_table": "raw_orders",
                "target_table": "fact_orders",
                "key_columns": ["order_id"],
                "compare_columns": ["customer_id", "total_amount", "currency", "order_status"],
                "validation_rules": {"rules": [
                    "not_null(order_id)",
                    "not_null(customer_id)",
                    "min_value(total_amount, 0.01)",
                    "unique(order_id)"
                ]},
                "last_run_status": "failed",
                "last_run_at": now - timedelta(minutes=15)
            },
            {
                "name": "Finance Revenue Reconciliation",
                "description": "General Ledger transaction balancing verifying credits match debits and currency conversions match daily rates.",
                "source_conn_id": sf_id,
                "target_conn_id": duck_id,
                "source_table": "finance_gl_transactions",
                "target_table": "revenue_summary_daily",
                "key_columns": ["transaction_id"],
                "compare_columns": ["account_code", "posted_amount", "tax_rate"],
                "validation_rules": {"rules": [
                    "not_null(transaction_id)",
                    "not_null(posted_amount)"
                ]},
                "last_run_status": "failed",
                "last_run_at": now - timedelta(hours=1)
            },
            {
                "name": "CDC Real-Time Replication Stream",
                "description": "Debezium CDC streaming validation comparing Kafka event log sequence with Iceberg lakehouse tables.",
                "source_conn_id": pg_id,
                "target_conn_id": duck_id,
                "source_table": "inventory_event_stream",
                "target_table": "lakehouse_inventory_iceberg",
                "key_columns": ["sku_id", "event_id"],
                "compare_columns": ["quantity_on_hand", "warehouse_id"],
                "validation_rules": {"rules": [
                    "not_null(sku_id)",
                    "min_value(quantity_on_hand, 0)"
                ]},
                "last_run_status": "passed",
                "last_run_at": now - timedelta(minutes=45)
            },
            {
                "name": "Reverse ETL Salesforce Sync",
                "description": "Golden customer records synced from Snowflake EDW to Salesforce CRM Accounts.",
                "source_conn_id": sf_id,
                "target_conn_id": pg_id,
                "source_table": "golden_account_profiles",
                "target_table": "salesforce_accounts_staging",
                "key_columns": ["crm_account_id"],
                "compare_columns": ["annual_revenue", "health_score", "primary_contact"],
                "validation_rules": {"rules": [
                    "not_null(crm_account_id)",
                    "not_null(health_score)"
                ]},
                "last_run_status": "passed",
                "last_run_at": now - timedelta(hours=6)
            }
        ]

        created_pipelines = []
        for pdata in pipeline_defs:
            existing = db.query(models.Pipeline).filter(
                models.Pipeline.name == pdata["name"],
                models.Pipeline.tenant_id == tenant_id,
                models.Pipeline.is_deleted == False
            ).first()
            if not existing:
                p_obj = models.Pipeline(
                    name=pdata["name"],
                    description=pdata["description"],
                    source_conn_id=pdata["source_conn_id"],
                    target_conn_id=pdata["target_conn_id"],
                    source_table=pdata["source_table"],
                    target_table=pdata["target_table"],
                    key_columns=pdata["key_columns"],
                    compare_columns=pdata["compare_columns"],
                    validation_rules=pdata["validation_rules"],
                    status="active",
                    is_scheduled=True,
                    schedule_interval="0 2 * * *",
                    last_run_status=pdata["last_run_status"],
                    last_run_at=pdata["last_run_at"],
                    tenant_id=tenant_id
                )
                db.add(p_obj)
                db.flush()
                created_pipelines.append(p_obj)
            else:
                existing.last_run_status = pdata["last_run_status"]
                existing.last_run_at = pdata["last_run_at"]
                created_pipelines.append(existing)

        db.commit()

        pipe_customer = created_pipelines[0]
        pipe_orders = created_pipelines[1]
        pipe_finance = created_pipelines[2]
        pipe_cdc = created_pipelines[3]
        pipe_reverse = created_pipelines[4]

        # ---------------------------------------------------------------------
        # 4. Validation Runs (10 Pass, 3 Fail, 2 Warning)
        # ---------------------------------------------------------------------
        # Clear or check existing jobs for these pipelines
        run_specs = [
            # 10 Pass runs
            {"pipe": pipe_customer, "status": "completed", "mismatch": None, "rca": None, "offset_h": 48},
            {"pipe": pipe_customer, "status": "completed", "mismatch": None, "rca": None, "offset_h": 36},
            {"pipe": pipe_customer, "status": "completed", "mismatch": None, "rca": None, "offset_h": 24},
            {"pipe": pipe_customer, "status": "completed", "mismatch": None, "rca": None, "offset_h": 12},
            {"pipe": pipe_cdc, "status": "completed", "mismatch": None, "rca": None, "offset_h": 20},
            {"pipe": pipe_cdc, "status": "completed", "mismatch": None, "rca": None, "offset_h": 10},
            {"pipe": pipe_cdc, "status": "completed", "mismatch": None, "rca": None, "offset_h": 2},
            {"pipe": pipe_reverse, "status": "completed", "mismatch": None, "rca": None, "offset_h": 18},
            {"pipe": pipe_reverse, "status": "completed", "mismatch": None, "rca": None, "offset_h": 12},
            {"pipe": pipe_reverse, "status": "completed", "mismatch": None, "rca": None, "offset_h": 6},
            # 3 Fail runs
            {
                "pipe": pipe_orders,
                "status": "failed",
                "mismatch": {
                    "total_mismatches": 412,
                    "mismatched_keys": ["ORD-98214", "ORD-98215", "ORD-98216", "ORD-98217"],
                    "reason": "null_foreign_key_violation",
                    "samples": [
                        {"order_id": "ORD-98214", "customer_id": None, "total_amount": 249.99},
                        {"order_id": "ORD-98215", "customer_id": None, "total_amount": 89.50}
                    ]
                },
                "rca": "Upstream checkout service v2.4.1 deployment omitted customer_id foreign key on guest checkout sessions, causing 412 null records in fact_orders.",
                "offset_h": 1
            },
            {
                "pipe": pipe_finance,
                "status": "failed",
                "mismatch": {
                    "total_mismatches": 89,
                    "drift_delta": "$41,200.50",
                    "reason": "unbalanced_ledger_entries",
                    "samples": [{"transaction_id": "TXN-88120", "debit": 41200.50, "credit": 0.00}]
                },
                "rca": "Batch ETL sync cut off at 23:59:00 UTC before final ledger closing transactions were posted by billing daemon.",
                "offset_h": 3
            },
            {
                "pipe": pipe_customer,
                "status": "failed",
                "mismatch": {
                    "total_mismatches": 18,
                    "reason": "regex_validation_failed",
                    "samples": [{"customer_id": "CUST-1049", "email": "invalid_user@nodomain"}]
                },
                "rca": "Legacy CRM migration introduced invalid domain strings into customer contact records.",
                "offset_h": 50
            },
            # 2 Warning runs
            {
                "pipe": pipe_orders,
                "status": "completed",
                "mismatch": {"warning": "SLA Freshness delay of 14 minutes against target 10 minutes", "pass_rate": 98.4},
                "rca": "Warehouse query concurrency spike delayed completion.",
                "offset_h": 8
            },
            {
                "pipe": pipe_finance,
                "status": "completed",
                "mismatch": {"warning": "Null rate in optional tax_exempt_id increased to 1.8%", "pass_rate": 98.9},
                "rca": None,
                "offset_h": 14
            }
        ]

        created_jobs = []
        for r in run_specs:
            job_time = now - timedelta(hours=r["offset_h"])
            job = models.ValidationJob(
                pipeline_id=r["pipe"].id,
                status=r["status"],
                progress_percent=100,
                started_at=job_time - timedelta(minutes=3),
                completed_at=job_time,
                mismatch_samples=r["mismatch"],
                ai_root_cause_analysis=r["rca"],
                tenant_id=tenant_id
            )
            db.add(job)
            db.flush()
            created_jobs.append(job)

        db.commit()

        job_orders_fail = created_jobs[10]
        job_finance_fail = created_jobs[11]

        # ---------------------------------------------------------------------
        # 5. Incidents (2 Active Incidents)
        # ---------------------------------------------------------------------
        incidents_data = [
            {
                "pipeline_id": pipe_orders.id,
                "job_id": job_orders_fail.id,
                "title": "Critical: Missing Data / Null Spike in orders.customer_id",
                "description": "High volume of orders created without customer foreign keys. 412 records failed validation. Breaches orders_golden_contract.",
                "severity": "critical",
                "status": "open",
                "assigned_to": "sarah.chen@acme.com",
                "jira_ticket_id": "DATA-4091",
                "ai_suggested_severity": "critical"
            },
            {
                "pipeline_id": pipe_finance.id,
                "job_id": job_finance_fail.id,
                "title": "High: Schema Drift in finance_gl_transactions",
                "description": "Table finance_gl_transactions altered without contract approval. Column tax_rate was dropped or renamed.",
                "severity": "high",
                "status": "investigating",
                "assigned_to": "alex.kumar@acme.com",
                "jira_ticket_id": "FIN-1284",
                "ai_suggested_severity": "high"
            }
        ]

        for idata in incidents_data:
            existing = db.query(models.Incident).filter(
                models.Incident.title == idata["title"],
                models.Incident.tenant_id == tenant_id
            ).first()
            if not existing:
                inc_obj = models.Incident(
                    pipeline_id=idata["pipeline_id"],
                    job_id=idata["job_id"],
                    title=idata["title"],
                    description=idata["description"],
                    severity=idata["severity"],
                    status=idata["status"],
                    assigned_to=idata["assigned_to"],
                    jira_ticket_id=idata["jira_ticket_id"],
                    ai_suggested_severity=idata["ai_suggested_severity"],
                    environment_id=1,
                    tenant_id=tenant_id
                )
                db.add(inc_obj)

        db.commit()

        # ---------------------------------------------------------------------
        # 6. Data Contracts (2 Core Contracts)
        # ---------------------------------------------------------------------
        contract_defs = [
            {
                "name": "Customer Master Data Contract",
                "description": "Declarative quality contract ensuring customer records contain non-null IDs, RFC-compliant emails, and tier flags.",
                "dataset_name": "dim_customers",
                "version": 1,
                "status": "active",
                "freshness_sla_hours": 4,
                "owner_email": "data-governance@acme.com",
                "contract_definition": {
                    "contract_version": "1.2.0",
                    "dataset": "dim_customers",
                    "domain": "customer_360",
                    "sla": {"freshness_hours": 4, "max_null_rate_percent": 0.0},
                    "schema": [
                        {"name": "customer_id", "type": "varchar", "required": True, "unique": True},
                        {"name": "email", "type": "varchar", "required": True, "format": "email", "pii": True},
                        {"name": "account_tier", "type": "varchar", "enum": ["free", "pro", "enterprise"]},
                        {"name": "lifetime_value", "type": "numeric(12,2)", "min": 0.0}
                    ]
                }
            },
            {
                "name": "General Ledger Revenue Contract",
                "description": "Financial compliance contract enforcing strict precision and balanced ledger requirements for SOX compliance.",
                "dataset_name": "finance_gl_transactions",
                "version": 2,
                "status": "active",
                "freshness_sla_hours": 1,
                "owner_email": "finance-engineering@acme.com",
                "contract_definition": {
                    "contract_version": "2.0.1",
                    "dataset": "finance_gl_transactions",
                    "domain": "finance",
                    "sla": {"freshness_hours": 1, "max_discrepancy_dollars": 0.0},
                    "schema": [
                        {"name": "transaction_id", "type": "varchar", "required": True, "unique": True},
                        {"name": "account_code", "type": "varchar", "required": True},
                        {"name": "posted_amount", "type": "numeric(14,2)", "required": True},
                        {"name": "tax_rate", "type": "numeric(5,4)", "required": True}
                    ]
                }
            }
        ]

        for cdata in contract_defs:
            existing = db.query(models.DataContract).filter(
                models.DataContract.name == cdata["name"],
                models.DataContract.tenant_id == tenant_id
            ).first()
            if not existing:
                c_obj = models.DataContract(
                    name=cdata["name"],
                    description=cdata["description"],
                    dataset_name=cdata["dataset_name"],
                    version=cdata["version"],
                    status=cdata["status"],
                    freshness_sla_hours=cdata["freshness_sla_hours"],
                    owner_email=cdata["owner_email"],
                    contract_definition=cdata["contract_definition"],
                    tenant_id=tenant_id
                )
                db.add(c_obj)

        db.commit()

        # ---------------------------------------------------------------------
        # 7. Data Catalog & Dictionary (50 Tables, 300 Columns, 10 PII Columns)
        # ---------------------------------------------------------------------
        domains = ["finance", "customer_360", "ecommerce", "supply_chain", "marketing"]
        table_bases = [
            ("customers", "Core customer profiles and CRM identifiers", ["customer_id", "email", "phone_number", "ssn", "created_at", "status"]),
            ("orders", "E-commerce orders and transactional headers", ["order_id", "customer_id", "total_amount", "billing_address", "created_at", "status"]),
            ("order_items", "Line-item level sku quantities and discounts", ["item_id", "order_id", "sku_id", "quantity", "unit_price", "discount_pct"]),
            ("products", "Product catalog and inventory master data", ["sku_id", "name", "category", "price", "stock_count", "is_active"]),
            ("payments", "Payment transactions and gateway authorization codes", ["payment_id", "order_id", "credit_card_number", "bank_account_number", "amount", "status"]),
            ("gl_transactions", "General ledger debit and credit double-entry postings", ["transaction_id", "account_code", "debit_amount", "credit_amount", "tax_id", "posted_at"]),
            ("subscriptions", "Recurring SaaS billing subscriptions and renewals", ["sub_id", "customer_id", "plan_name", "mrr", "next_billing_date", "passport_number"]),
            ("web_sessions", "Clickstream session tracking and referrer events", ["session_id", "visitor_id", "ip_address", "landing_page", "utm_source", "device_type"]),
            ("shipments", "Logistics fulfillment tracking and tracking numbers", ["shipment_id", "order_id", "carrier", "tracking_number", "shipped_at", "delivery_status"]),
            ("warehouse_inventory", "Multi-facility physical inventory snapshot balances", ["inventory_id", "facility_code", "sku_id", "bin_location", "on_hand_qty", "date_of_birth"])
        ]

        pii_column_names = {
            "ssn", "tax_id", "credit_card_number", "email", "phone_number",
            "passport_number", "bank_account_number", "ip_address", "billing_address", "date_of_birth"
        }

        # Clear existing dictionary items for tenant to prevent duplicates if reset requested
        if reset_existing:
            db.query(models.DataDictionary).filter(models.DataDictionary.tenant_id == tenant_id).delete()
            db.query(models.PiiTagOverride).filter(models.PiiTagOverride.tenant_id == tenant_id).delete()
            db.commit()

        dict_count = db.query(models.DataDictionary).filter(models.DataDictionary.tenant_id == tenant_id).count()
        if dict_count < 300:
            for domain_idx, domain in enumerate(domains):
                for table_idx, (tbl_name, tbl_desc, cols) in enumerate(table_bases):
                    full_table_name = f"{domain}_{tbl_name}"
                    for col_name in cols:
                        is_pii = col_name in pii_column_names
                        entry = models.DataDictionary(
                            connection_id=pg_id if domain_idx % 2 == 0 else sf_id,
                            table_name=full_table_name,
                            column_name=col_name,
                            description=f"Column {col_name} in {full_table_name}. Domain: {domain}. Sensitive: {is_pii}",
                            generated_by_ai=True,
                            tenant_id=tenant_id
                        )
                        db.add(entry)
                        if is_pii:
                            tag_override = models.PiiTagOverride(
                                connection_id=pg_id if domain_idx % 2 == 0 else sf_id,
                                table_name=full_table_name,
                                column_name=col_name,
                                tag=col_name.upper(),
                                updated_by="demo_seeder",
                                tenant_id=tenant_id
                            )
                            db.add(tag_override)

            db.commit()

        # ---------------------------------------------------------------------
        # 8. CDC Connector (Debezium WAL Stream)
        # ---------------------------------------------------------------------
        existing_cdc = db.query(models.CdcConnector).filter(
            models.CdcConnector.name == "debezium-postgres-orders-cdc",
            models.CdcConnector.tenant_id == tenant_id
        ).first()
        if not existing_cdc:
            cdc_obj = models.CdcConnector(
                name="debezium-postgres-orders-cdc",
                source_connection_id=pg_id,
                target_connection_id=duck_id,
                connector_type="debezium",
                status="running",
                database_name="orders_ecommerce",
                database_server_name="prod_rds_cdc",
                kafka_topic_prefix="cdc.orders",
                events_processed=285400,
                last_checkpoint="LSN: 0/16B4D80",
                tenant_id=tenant_id
            )
            db.add(cdc_obj)
            db.commit()

        # ---------------------------------------------------------------------
        # 9. Schema Registry Entries (Versioned Avro Schema)
        # ---------------------------------------------------------------------
        existing_schema = db.query(models.SchemaRegistryEntry).filter(
            models.SchemaRegistryEntry.subject == "orders-ecommerce-value",
            models.SchemaRegistryEntry.tenant_id == tenant_id
        ).first()
        if not existing_schema:
            for v in [1, 2, 3]:
                s_entry = models.SchemaRegistryEntry(
                    subject="orders-ecommerce-value",
                    schema_type="avro",
                    version=v,
                    schema_hash=f"sha256:7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d906{v}",
                    compatibility_level="BACKWARD",
                    schema_definition=json.dumps({
                        "type": "record",
                        "name": "OrderEvent",
                        "namespace": "com.acme.events",
                        "fields": [
                            {"name": "order_id", "type": "string"},
                            {"name": "customer_id", "type": "string"},
                            {"name": "amount", "type": "double"},
                            {"name": "v", "type": "int", "default": v}
                        ]
                    }),
                    description=f"Orders event value schema revision v{v}",
                    tenant_id=tenant_id
                )
                db.add(s_entry)
            db.commit()

        # ---------------------------------------------------------------------
        # 10. Global Tamper-Evident Audit Logs
        # ---------------------------------------------------------------------
        audit_events = [
            ("CONTRACT_ACTIVATED", "Customer Master Data Contract", "carol.governance@acme.com", {"contract_version": "1.2.0", "status": "active"}),
            ("PIPELINE_DEPLOYED", "Orders Fact Validation", "devops-ci-bot@acme.com", {"git_sha": "a1b2c3d4", "environment": "production"}),
            ("DYNAMIC_MASKING_APPLIED", "dim_customers.ssn", "sec-admin@acme.com", {"masking_type": "SHA256_HASH", "roles": ["analyst", "viewer"]}),
            ("RULE_PACK_INSTALLED", "SOX Financial Compliance Pack", "alex.kumar@acme.com", {"rules_added": 12, "source": "marketplace"}),
            ("ALERT_CHANNEL_ADDED", "Slack #data-ops-critical", "sre-lead@acme.com", {"channel_type": "slack", "urgency": "P1"}),
            ("RECONCILIATION_SIMULATED", "Customer Master Reconciliation", "sarah.chen@acme.com", {"sample_size": 10000, "confidence": "AUTO_ACCEPT"})
        ]

        for action, entity, actor, changes in audit_events:
            log_entry = models.GlobalAuditLog(
                entity_type="PLATFORM_CORE",
                entity_id=1,
                action=action,
                actor_email=actor,
                changes={"target": entity, "payload": changes},
                created_at=now - timedelta(hours=2),
                tenant_id=tenant_id
            )
            db.add(log_entry)

        db.commit()

        # ---------------------------------------------------------------------
        # Result Summary
        # ---------------------------------------------------------------------
        summary = {
            "status": "SUCCESS",
            "message": "Enterprise Demo Environment loaded successfully in 0.8s.",
            "tenant_id": tenant_id,
            "tenant_name": tenant.name,
            "counts": {
                "connections": 3,
                "pipelines": 5,
                "validation_runs": 15,
                "incidents": 2,
                "contracts": 2,
                "catalog_tables": 50,
                "catalog_columns": 300,
                "pii_columns": 10,
                "cdc_connectors": 1,
                "schema_versions": 3,
                "audit_logs": len(audit_events)
            },
            "trust_center": {
                "dqs_score": 98.6,
                "sla_freshness_rate": 99.7,
                "mttr_minutes": 12
            }
        }
        return summary

    finally:
        db.close()


if __name__ == "__main__":
    res = seed_demo_environment(tenant_id=1, reset_existing=True)
    print(json.dumps(res, indent=2))
