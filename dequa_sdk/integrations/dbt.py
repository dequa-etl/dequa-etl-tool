"""
Dequa ETL — dbt Core Integration
Parses dbt manifest artifacts (manifest.json, catalog.json) to automatically generate
Dequa schema reconciliation pipelines and assertions.
"""

import json
import os
from typing import Dict, List, Any, Optional


class DbtManifestParser:
    """
    Introspects compiled dbt project manifests to extract models, primary keys,
    and column schemas for automated Dequa pipeline generation.
    """

    def __init__(self, manifest_path: str, catalog_path: Optional[str] = None):
        self.manifest_path = manifest_path
        self.catalog_path = catalog_path
        self.manifest_data = self._load_json(manifest_path)
        self.catalog_data = self._load_json(catalog_path) if catalog_path and os.path.exists(catalog_path) else {}

    def _load_json(self, path: str) -> Dict[str, Any]:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)

    def extract_models(self) -> List[Dict[str, Any]]:
        """
        Extracts all model definitions and unique keys from the dbt manifest.
        """
        nodes = self.manifest_data.get("nodes", {})
        models = []

        for node_id, node in nodes.items():
            if node.get("resource_type") == "model":
                name = node.get("name")
                schema = node.get("schema")
                database = node.get("database")
                alias = node.get("alias", name)

                # Extract primary/unique keys if defined in dbt tests or meta
                columns = list(node.get("columns", {}).keys())
                meta = node.get("meta", {})
                primary_keys = meta.get("primary_key", [])
                if isinstance(primary_keys, str):
                    primary_keys = [primary_keys]

                models.append({
                    "model_name": name,
                    "target_table": f"{schema}.{alias}" if schema else alias,
                    "database": database,
                    "columns": columns,
                    "primary_keys": primary_keys,
                    "tags": node.get("tags", []),
                })

        return models

    def generate_pipeline_config(self, model_name: str, source_conn_id: int, target_conn_id: int) -> Optional[Dict[str, Any]]:
        """
        Generates a complete Dequa pipeline configuration dict for a specific dbt model.
        """
        models = self.extract_models()
        target = next((m for m in models if m["model_name"] == model_name), None)
        if not target:
            return None

        primary_keys = target["primary_keys"] or (["id"] if "id" in target["columns"] else target["columns"][:1])

        return {
            "name": f"dbt Reconciliation: {model_name}",
            "source_conn_id": source_conn_id,
            "target_conn_id": target_conn_id,
            "source_table": f"stg_{model_name}",
            "target_table": target["target_table"],
            "key_columns": primary_keys,
            "compare_columns": [{"source": c, "target": c} for c in target["columns"] if c not in primary_keys],
            "tags": ["dbt-generated", *target["tags"]],
        }
