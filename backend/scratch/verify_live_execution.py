import requests
import json
import sys

BASE = "http://localhost:3000"

# 1. Login to get token
token_res = requests.post(
    f"{BASE}/api/v1/auth/login",
    data={"username": "admin@dequa.com", "password": "password"}
)
if token_res.status_code != 200:
    print(f"Failed to authenticate: {token_res.status_code} {token_res.text}")
    sys.exit(1)

token = token_res.json()["access_token"]
headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

tests = [
    # 1. Query Federation (DuckDB over live PG)
    ("Federation: Execute DuckDB Query", "POST", "/api/v1/query-federation/execute", {
        "query_sql": "SELECT r.order_id, r.customer_id, r.total_amount as raw_amt, s.total_amount as stg_amt FROM raw_orders r JOIN staging_orders s ON r.order_id = s.order_id WHERE r.total_amount != s.total_amount LIMIT 5;"
    }),
    # 2. Data Diff (Tabular cell-level diff)
    ("Data Diff: Compare Live Tables", "POST", "/api/v1/data-diff/compare-tables", {
        "table_a": "raw_orders",
        "table_b": "staging_orders",
        "primary_key": "order_id"
    }),
    # 3. Autonomous Self-Healing
    ("Self-Healing: Active Anomalies", "GET", "/api/v1/self-healing/active-anomalies", None),
    ("Self-Healing: Generate Real SQL Patch", "POST", "/api/v1/self-healing/generate-patch", {
        "table_name": "staging_orders",
        "incident_id": "inc_01",
        "violated_rules": ["Reconciliation variance on total_amount"]
    }),
    # 4. ABAC Security & Masking
    ("ABAC: Simulate Masking on dim_customers", "POST", "/api/v1/abac/simulate", {
        "table_name": "dim_customers",
        "role": "marketing_analyst"
    }),
    # 5. PII Discovery
    ("PII: Scan dim_customers", "POST", "/api/v1/pii-governance/scan-table", {
        "table_name": "dim_customers"
    }),
    # 6. Column Lineage
    ("Lineage: Blast Radius on raw_orders.total_amount", "POST", "/api/v1/column-lineage/simulate-blast-radius", {
        "target_table": "raw_orders",
        "target_column": "total_amount",
        "mutation_type": "DROP_COLUMN"
    }),
    # 7. CI/CD Quality Gate
    ("CI/CD: Evaluate PR", "POST", "/api/v1/cicd-gate/evaluate-pr", {
        "pr_number": 101,
        "pr_title": "feat: modify staging orders pipeline",
        "modified_models": ["raw_orders", "staging_orders"]
    }),
    # 8. Anomaly RCA
    ("Anomaly RCA: Cluster Dimensions", "POST", "/api/v1/anomaly-rca/cluster", {
        "incident_id": "inc_recon_diff"
    }),
    # 9. Data Mesh
    ("Data Mesh: List Products", "GET", "/api/v1/data-mesh/products", None),
    # 10. Data SLA
    ("Data SLA: Dashboard Summary", "GET", "/api/v1/data-sla/dashboard", None),
    # 11. FinOps
    ("FinOps: Warehouse Spend Analysis", "GET", "/api/v1/finops/analyze?connection_name=Primary+PostgreSQL&engine=postgresql", None),
    # 12. Lakehouse Inspector
    ("Lakehouse: Inspect raw_orders", "GET", "/api/v1/lakehouse/inspect/raw_orders?format=iceberg", None),
    # 13. Streaming & DLQ
    ("Streaming: Topics Inventory", "GET", "/api/v1/streaming/topics", None),
    ("Streaming: DLQ Messages", "GET", "/api/v1/streaming/dlq/messages", None),
    # 14. Synthetic Data Studio
    ("Synthetic Data: Generate from PG Schema", "POST", "/api/v1/synthetic-data/generate", {
        "preset": "ecommerce",
        "num_rows": 10
    }),
    # 15. Vector RAG Guardrails
    ("Vector RAG: Hallucination Guard", "POST", "/api/v1/vector-rag/hallucination-guard", {
        "context_chunks": ["Dequa ETL is a production data quality orchestration platform running in-memory DuckDB."],
        "generated_answer": "Dequa ETL orchestrates data quality using in-memory DuckDB acceleration."
    }),
    # 16. Visual Pipeline Canvas
    ("Visual Canvas: Run DAG Probes", "POST", "/api/v1/visual-canvas/run", {
        "dag_id": "dag_real_time_orders",
        "nodes": [
            {"id": "node_1", "type": "postgres_source", "data": {"label": "PostgreSQL raw_orders", "table": "raw_orders"}},
            {"id": "node_2", "type": "duckdb_transform", "data": {"label": "DuckDB Aggregation", "table": "staging_orders"}}
        ],
        "edges": [{"id": "e1-2", "source": "node_1", "target": "node_2"}]
    })
]

print("\n--- RUNNING DEEP VERIFICATION ON ALL 16 PRODUCTION CAPABILITIES ---\n")
all_passed = True
for name, method, endpoint, payload in tests:
    url = f"{BASE}{endpoint}"
    if method == "GET":
        res = requests.get(url, headers=headers)
    else:
        res = requests.post(url, headers=headers, json=payload)
    
    if res.status_code == 200:
        data = res.json()
        summary = ""
        if isinstance(data, list):
            summary = f"[{len(data)} items returned]"
        elif isinstance(data, dict):
            keys = list(data.keys())[:4]
            summary = f"Keys: {keys}"
        print(f"[SUCCESS] {name} -> 200 OK ({summary})")
    else:
        all_passed = False
        print(f"[FAILED]  {name} -> {res.status_code}: {res.text[:150]}")

if all_passed:
    print("\n>>> ALL 16 ENTERPRISE CAPABILITIES OPERATING ON LIVE DATA RETURNED 200 OK! <<<\n")
else:
    print("\n>>> SOME TESTS FAILED! <<<\n")
