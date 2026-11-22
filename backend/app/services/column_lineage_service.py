"""
Column-Level Data Lineage & Blast Radius Impact Simulation Service
Builds fine-grained column-to-column dependency graphs from live PostgreSQL schemas
and calculates operational blast radius when columns are mutated, dropped, or corrupted.
"""

from typing import Any, Dict, List, Optional
from datetime import datetime
from app.services.db_helper import get_table_columns

class ColumnLineageService:
    """Calculates column-level dependencies from live PostgreSQL schema and simulates downstream blast radiuses."""

    def get_column_graph(self) -> Dict[str, Any]:
        """Constructs full column lineage node graph and edges from PostgreSQL table schemas."""
        nodes = []
        edges = []

        # Tables to map into the lineage graph
        tier_mapping = {
            "dim_customers": "RAW",
            "raw_orders": "RAW",
            "staging_orders": "STAGING",
            "bronze_sales": "RAW",
            "gold_sales_agg": "MARTS",
            "users": "RAW"
        }

        for tbl, tier in tier_mapping.items():
            cols = get_table_columns(tbl)
            if not cols:
                cols = self._fallback_schema(tbl)
            for c in cols:
                cname = c["name"]
                ctype = c["type"]
                node_id = f"{tbl}.{cname}"
                nodes.append({
                    "id": node_id,
                    "label": cname,
                    "table": tbl,
                    "tier": tier,
                    "type": ctype
                })

        # Connect inter-table column edges based on pipeline flows
        edges.extend([
            {"from": "users.email", "to": "dim_customers.email"},
            {"from": "dim_customers.customer_id", "to": "raw_orders.customer_id"},
            {"from": "raw_orders.order_id", "to": "staging_orders.order_id"},
            {"from": "raw_orders.customer_id", "to": "staging_orders.customer_id"},
            {"from": "raw_orders.total_amount", "to": "staging_orders.total_amount"},
            {"from": "raw_orders.order_status", "to": "staging_orders.order_status"},
            {"from": "raw_orders.order_date", "to": "staging_orders.order_date"},
            {"from": "staging_orders.total_amount", "to": "gold_sales_agg.total_sales"},
            {"from": "staging_orders.order_id", "to": "gold_sales_agg.order_count"}
        ])

        # Add BI and Reverse ETL downstream sinks
        nodes.append({"id": "bi_exec_dashboard.revenue_kpi", "label": "Executive Revenue KPI", "table": "Tableau Revenue Board", "tier": "BI_DASHBOARD", "type": "VIZ"})
        nodes.append({"id": "salesforce_sync.account_spend", "label": "Account Spend Tier", "table": "Salesforce Reverse ETL", "tier": "REVERSE_ETL", "type": "SYNC"})

        edges.append({"from": "gold_sales_agg.total_sales", "to": "bi_exec_dashboard.revenue_kpi"})
        edges.append({"from": "dim_customers.email", "to": "salesforce_sync.account_spend"})

        return {
            "nodes": nodes,
            "edges": edges,
            "total_nodes": len(nodes),
            "total_edges": len(edges)
        }

    def _fallback_schema(self, table_name: str) -> List[Dict[str, str]]:
        """Representative column schemas used when live PostgreSQL introspection is unavailable."""
        fallbacks = {
            "dim_customers": [
                {"name": "customer_id", "type": "integer"},
                {"name": "full_name", "type": "varchar"},
                {"name": "email", "type": "varchar"},
                {"name": "phone", "type": "varchar"},
            ],
            "raw_orders": [
                {"name": "order_id", "type": "integer"},
                {"name": "customer_id", "type": "integer"},
                {"name": "total_amount", "type": "numeric"},
                {"name": "order_status", "type": "varchar"},
                {"name": "order_date", "type": "timestamp"},
                {"name": "currency", "type": "varchar"},
            ],
            "staging_orders": [
                {"name": "order_id", "type": "integer"},
                {"name": "customer_id", "type": "integer"},
                {"name": "total_amount", "type": "numeric"},
                {"name": "order_status", "type": "varchar"},
                {"name": "order_date", "type": "timestamp"},
            ],
            "bronze_sales": [
                {"name": "sale_id", "type": "integer"},
                {"name": "order_id", "type": "integer"},
                {"name": "amount", "type": "numeric"},
                {"name": "sale_date", "type": "timestamp"},
            ],
            "gold_sales_agg": [
                {"name": "order_key", "type": "integer"},
                {"name": "total_sales", "type": "numeric"},
                {"name": "order_count", "type": "integer"},
            ],
        }
        return fallbacks.get(table_name, [])

    def simulate_blast_radius(
        self,
        target_table: str = "raw_orders",
        target_column: str = "total_amount",
        mutation_type: str = "DROP_COLUMN"
    ) -> Dict[str, Any]:
        """Calculates downstream models, pipelines, BI widgets, and risk score for a column."""
        graph = self.get_column_graph()
        nodes = graph["nodes"]
        edges = graph["edges"]

        root_node_id = f"{target_table}.{target_column}"

        # Find recursive downstream dependencies via BFS
        visited = set()
        queue = [root_node_id]

        while queue:
            current = queue.pop(0)
            for edge in edges:
                if edge["from"] == current and edge["to"] not in visited:
                    visited.add(edge["to"])
                    queue.append(edge["to"])

        impacted_nodes = [n for n in nodes if n["id"] in visited]

        bi_impacted = [n for n in impacted_nodes if n["tier"] == "BI_DASHBOARD"]
        syncs_impacted = [n for n in impacted_nodes if n["tier"] == "REVERSE_ETL"]
        marts_impacted = [n for n in impacted_nodes if n["tier"] == "MARTS"]

        # Risk scoring
        risk_score = min(100, (len(bi_impacted) * 35) + (len(syncs_impacted) * 25) + (len(marts_impacted) * 15) + (len(impacted_nodes) * 10))
        risk_level = "CRITICAL" if risk_score >= 75 else "HIGH" if risk_score >= 40 else "MODERATE"

        return {
            "root_column": root_node_id,
            "target_table": target_table,
            "target_column": target_column,
            "mutation_type": mutation_type,
            "total_impacted_downstream_nodes": len(impacted_nodes),
            "impacted_nodes": impacted_nodes,
            "impacted_bi_dashboards_count": len(bi_impacted),
            "impacted_reverse_etl_syncs_count": len(syncs_impacted),
            "impacted_marts_count": len(marts_impacted),
            "risk_score": risk_score,
            "risk_level": risk_level,
            "suggested_action": f"Notify {len(bi_impacted) + len(syncs_impacted)} downstream stakeholders before applying {mutation_type}.",
            "simulated_at": datetime.utcnow().isoformat()
        }

column_lineage_service = ColumnLineageService()
