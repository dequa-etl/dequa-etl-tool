"""
AI Synthetic Test Data & Chaos Data Engineering Service
Generates schema-aware, referentially integral synthetic datasets from live database schemas,
and applies chaos engineering recipes (null spikes, drift, outlier fuzzing) for pipeline stress testing.
"""

from typing import Any, Dict, List, Optional
import random
import uuid
from datetime import datetime, timedelta, timezone
from app.services.db_helper import get_db_session, get_table_columns, execute_raw_sql

class SyntheticDataService:
    """Generates realistic synthetic datasets and simulates chaos engineering mutations."""

    FIRST_NAMES = ["James", "Emma", "Liam", "Olivia", "Noah", "Sophia", "Lucas", "Mia", "Alexander", "Isabella"]
    LAST_NAMES = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez"]
    DOMAINS = ["gmail.com", "yahoo.com", "outlook.com", "enterprise.org", "acme.corp", "dequa.io"]
    COMPANIES = ["Acme Corp", "Globex Inc", "Soylent Corp", "Initech", "Umbrella Corp", "Hooli", "Massive Dynamic", "Cyberdyne"]
    COUNTRIES = ["United States", "Canada", "United Kingdom", "Germany", "France", "Australia", "Japan", "Spain"]
    STATUSES = ["COMPLETED", "PROCESSING", "PENDING", "CANCELLED", "REFUNDED"]

    PRESETS = {
        "ecommerce": [
            {"name": "order_id", "type": "integer", "min": 2000, "max": 99999, "is_key": True},
            {"name": "customer_id", "type": "integer", "min": 1, "max": 100},
            {"name": "total_amount", "type": "float", "min": 15.0, "max": 2500.0},
            {"name": "currency", "type": "enum", "values": ["USD", "EUR", "GBP"]},
            {"name": "order_status", "type": "enum", "values": ["COMPLETED", "PROCESSING", "PENDING", "CANCELLED"]},
            {"name": "order_date", "type": "datetime", "days_ago": 15}
        ],
        "customers": [
            {"name": "customer_id", "type": "integer", "min": 100, "max": 9999, "is_key": True},
            {"name": "full_name", "type": "name"},
            {"name": "email", "type": "email"},
            {"name": "phone", "type": "phone"},
            {"name": "country", "type": "country"},
            {"name": "created_at", "type": "datetime", "days_ago": 90}
        ],
        "banking": [
            {"name": "transaction_id", "type": "uuid", "is_key": True},
            {"name": "account_number", "type": "string", "pattern": "ACC_####"},
            {"name": "customer_name", "type": "name"},
            {"name": "amount", "type": "float", "min": 5.0, "max": 50000.0},
            {"name": "transaction_type", "type": "enum", "values": ["DEPOSIT", "WITHDRAWAL", "WIRE_TRANSFER", "CARD_PAYMENT"]},
            {"name": "is_flagged_fraud", "type": "boolean", "true_prob": 0.02},
            {"name": "created_at", "type": "datetime", "days_ago": 7}
        ]
    }

    def get_presets(self) -> Dict[str, Any]:
        return self.PRESETS

    def get_schema_from_table(self, table_name: str = "raw_orders") -> List[Dict[str, Any]]:
        """Introspects live PostgreSQL table schema and maps columns to synthetic data generator fields."""
        cols = get_table_columns(table_name)
        schema = []

        for c in cols:
            name = c["name"]
            ctype = c["type"].lower()

            if "id" in name and ("int" in ctype or "serial" in ctype):
                schema.append({"name": name, "type": "integer", "min": 3000, "max": 99999, "is_key": True})
            elif "email" in name:
                schema.append({"name": name, "type": "email"})
            elif "phone" in name:
                schema.append({"name": name, "type": "phone"})
            elif "country" in name:
                schema.append({"name": name, "type": "country"})
            elif "status" in name:
                schema.append({"name": name, "type": "enum", "values": self.STATUSES})
            elif "amount" in name or "price" in name or "numeric" in ctype or "float" in ctype or "decimal" in ctype:
                schema.append({"name": name, "type": "float", "min": 10.0, "max": 1500.0})
            elif "date" in name or "time" in name or "timestamp" in ctype:
                schema.append({"name": name, "type": "datetime", "days_ago": 30})
            elif "bool" in ctype:
                schema.append({"name": name, "type": "boolean", "true_prob": 0.5})
            else:
                schema.append({"name": name, "type": "string", "pattern": f"{name.upper()}_####"})

        return schema

    def generate_dataset(
        self,
        schema: Optional[List[Dict[str, Any]]] = None,
        preset: Optional[str] = None,
        num_rows: int = 50,
        seed: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """Generates realistic rows according to field definitions."""
        if seed is not None:
            random.seed(seed)

        fields = schema or self.PRESETS.get(preset or "ecommerce", self.PRESETS["ecommerce"])
        rows = []
        now = datetime.now(timezone.utc)

        for i in range(num_rows):
            row = {}
            first = random.choice(self.FIRST_NAMES)
            last = random.choice(self.LAST_NAMES)

            for col in fields:
                col_name = col.get("name", "field")
                col_type = str(col.get("type", "string")).lower()

                if col.get("is_key") and col_type == "integer":
                    row[col_name] = col.get("min", 2000) + i
                elif col_type == "uuid":
                    row[col_name] = str(uuid.uuid4())
                elif col_type == "integer":
                    row[col_name] = random.randint(col.get("min", 1), col.get("max", 1000))
                elif col_type == "float":
                    row[col_name] = round(random.uniform(col.get("min", 1.0), col.get("max", 1000.0)), 2)
                elif col_type == "name":
                    row[col_name] = f"{first} {last}"
                elif col_type == "email":
                    row[col_name] = f"{first.lower()}.{last.lower()}{random.randint(1, 99)}@{random.choice(self.DOMAINS)}"
                elif col_type == "phone":
                    row[col_name] = f"+1-555-01{random.randint(10, 99)}"
                elif col_type == "country":
                    row[col_name] = random.choice(self.COUNTRIES)
                elif col_type == "enum":
                    row[col_name] = random.choice(col.get("values", self.STATUSES))
                elif col_type == "boolean":
                    row[col_name] = random.random() < col.get("true_prob", 0.5)
                elif col_type == "datetime":
                    days = col.get("days_ago", 30)
                    dt = now - timedelta(days=random.uniform(0, days))
                    row[col_name] = dt.strftime("%Y-%m-%d %H:%M:%S")
                else:
                    row[col_name] = f"VAL_{random.randint(100, 999)}"

            rows.append(row)

        return rows

    def inject_chaos(
        self,
        dataset: List[Dict[str, Any]],
        recipe: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Injects controlled data corruptions (null spikes, outlier fuzzing, date corruption)."""
        mutated = [dict(r) for r in dataset]
        logs = []

        inject_nulls = recipe.get("inject_null_spikes", False)
        null_rate = recipe.get("null_spike_rate_pct", 15) / 100.0
        inject_outliers = recipe.get("inject_outliers", False)
        inject_malformed_dates = recipe.get("inject_malformed_dates", False)
        inject_schema_drift = recipe.get("inject_schema_drift", False)

        null_count = 0
        outlier_count = 0
        date_corrupt_count = 0
        drift_count = 0

        for row_idx, row in enumerate(mutated):
            # Schema drift: attach an unexpected rogue column to a deterministic subset of rows
            if inject_schema_drift and row_idx % 5 == 0:
                row["_unexpected_rogue_column"] = f"DRIFT_{random.randint(1000, 9999)}"
                drift_count += 1

            for k, v in row.items():
                if "id" in k.lower() or k == "_unexpected_rogue_column":
                    continue

                # Null injection
                if inject_nulls and random.random() < null_rate:
                    row[k] = None
                    null_count += 1

                # Outlier injection
                elif inject_outliers and isinstance(v, (int, float)) and random.random() < 0.10:
                    row[k] = round(v * random.choice([50.0, -1.0]), 2)
                    outlier_count += 1

                # Date corruption
                elif inject_malformed_dates and isinstance(v, str) and ("-" in v and ":" in v) and random.random() < 0.15:
                    row[k] = "INVALID_DATE_FORMAT_2026/99/99"
                    date_corrupt_count += 1

        if null_count:
            logs.append(f"Injected {null_count} unexpected NULL values across fields.")
        if outlier_count:
            logs.append(f"Injected {outlier_count} numeric outliers/negative values.")
        if date_corrupt_count:
            logs.append(f"Corrupted {date_corrupt_count} timestamp strings to malformed format.")
        if drift_count:
            logs.append(f"Attached {drift_count} unexpected rogue columns (_unexpected_rogue_column).")

        mutations_applied_count = null_count + outlier_count + date_corrupt_count + drift_count

        return {
            "mutated_dataset": mutated,
            "mutations_applied": len(logs),
            "mutations_applied_count": mutations_applied_count,
            "mutation_logs": logs or ["No chaos mutations triggered with current configuration."]
        }

    apply_chaos_mutations = inject_chaos

synthetic_data_service = SyntheticDataService()
