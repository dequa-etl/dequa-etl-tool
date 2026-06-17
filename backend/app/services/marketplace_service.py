"""
P11-7: Validation Marketplace Service

Provides a catalog of industry-specific validation template packs.
Each pack contains a set of ready-to-apply validation_rules that can be
merged into any pipeline in one click.

AI recommends the best-fit pack based on column names in the pipeline's schema.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional


# ---------------------------------------------------------------------------
# Pack catalog
# ---------------------------------------------------------------------------

PACKS: List[Dict[str, Any]] = [
    {
        "id": "banking-finance",
        "name": "Banking & Finance",
        "description": (
            "Enterprise-grade rules for financial data pipelines covering account balances, "
            "transaction integrity, AML thresholds, and regulatory compliance checks."
        ),
        "industry": "Banking",
        "icon": "🏦",
        "rule_count": 12,
        "tags": ["finance", "banking", "aml", "compliance", "transactions"],
        "trigger_columns": [
            "account_id", "account_number", "balance", "transaction_id", "amount",
            "debit", "credit", "currency", "iban", "swift", "routing_number",
        ],
        "rules": [
            {"rule": "not_null",   "column": "transaction_id", "target": "Source", "reason": "Every transaction must have an ID"},
            {"rule": "unique",     "column": "transaction_id", "target": "Source", "reason": "Transaction IDs must be globally unique"},
            {"rule": "not_null",   "column": "amount",         "target": "Source", "reason": "Amount must be present for all transactions"},
            {"rule": "min_value",  "column": "amount",  "value": 0,  "target": "Source", "reason": "Debit amounts must be non-negative"},
            {"rule": "not_null",   "column": "account_id",     "target": "Source", "reason": "Every transaction must reference an account"},
            {"rule": "not_null",   "column": "currency",       "target": "Source", "reason": "Currency code required for all amounts"},
            {"rule": "accepted_values", "column": "currency", "value": ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD"], "target": "Source", "reason": "Only ISO 4217 major currencies accepted"},
            {"rule": "not_null",   "column": "transaction_date", "target": "Source", "reason": "All transactions must have a timestamp"},
            {"rule": "min_value",  "column": "balance", "value": -1000000, "target": "Source", "reason": "Balance floor check — extreme negatives indicate data error"},
            {"rule": "not_null",   "column": "account_number", "target": "Source", "reason": "Account number required"},
            {"rule": "regex",      "column": "account_number", "value": r"^\d{8,20}$", "target": "Source", "reason": "Account numbers must be 8-20 digits"},
            {"rule": "freshness",  "column": "transaction_date", "value": 24, "target": "Source", "reason": "Transaction data must arrive within 24 hours"},
        ],
    },
    {
        "id": "retail-ecommerce",
        "name": "Retail & E-commerce",
        "description": (
            "Validation rules for order management, inventory, customer data, "
            "and product catalog pipelines in retail environments."
        ),
        "industry": "Retail",
        "icon": "🛒",
        "rule_count": 11,
        "tags": ["retail", "ecommerce", "orders", "inventory", "customers"],
        "trigger_columns": [
            "order_id", "product_id", "sku", "quantity", "price", "customer_id",
            "inventory", "stock", "cart", "checkout", "unit_price",
        ],
        "rules": [
            {"rule": "not_null",   "column": "order_id",      "target": "Source", "reason": "Every order must have an ID"},
            {"rule": "unique",     "column": "order_id",      "target": "Source", "reason": "Order IDs must be unique"},
            {"rule": "not_null",   "column": "customer_id",   "target": "Source", "reason": "All orders must be linked to a customer"},
            {"rule": "not_null",   "column": "product_id",    "target": "Source", "reason": "Order lines must reference a product"},
            {"rule": "min_value",  "column": "quantity",      "value": 1, "target": "Source", "reason": "Ordered quantity must be at least 1"},
            {"rule": "min_value",  "column": "unit_price",    "value": 0, "target": "Source", "reason": "Price cannot be negative"},
            {"rule": "not_null",   "column": "sku",           "target": "Source", "reason": "SKU required on all product lines"},
            {"rule": "unique",     "column": "sku",           "target": "Source", "reason": "SKUs must be globally unique in the product catalog"},
            {"rule": "min_value",  "column": "stock",         "value": 0, "target": "Source", "reason": "Stock levels must be non-negative"},
            {"rule": "not_null",   "column": "order_date",    "target": "Source", "reason": "Order timestamp required"},
            {"rule": "accepted_values", "column": "order_status", "value": ["pending", "confirmed", "shipped", "delivered", "cancelled", "refunded"], "target": "Source", "reason": "Status must be a known order lifecycle value"},
        ],
    },
    {
        "id": "healthcare",
        "name": "Healthcare & Life Sciences",
        "description": (
            "HIPAA-aligned validation rules for patient records, clinical trials, "
            "HL7/FHIR pipelines, and pharmacy data."
        ),
        "industry": "Healthcare",
        "icon": "🏥",
        "rule_count": 13,
        "tags": ["healthcare", "hipaa", "patient", "clinical", "hl7", "fhir"],
        "trigger_columns": [
            "patient_id", "mrn", "dob", "date_of_birth", "diagnosis_code",
            "icd_code", "npi", "drug_code", "ndc", "encounter_id",
        ],
        "rules": [
            {"rule": "not_null",   "column": "patient_id",     "target": "Source", "reason": "Patient ID required on all clinical records"},
            {"rule": "unique",     "column": "patient_id",     "target": "Source", "reason": "Patient IDs must be globally unique"},
            {"rule": "not_null",   "column": "dob",            "target": "Source", "reason": "Date of birth required for patient identification"},
            {"rule": "not_null",   "column": "encounter_id",   "target": "Source", "reason": "All events must reference a clinical encounter"},
            {"rule": "unique",     "column": "encounter_id",   "target": "Source", "reason": "Encounter IDs must be unique"},
            {"rule": "not_null",   "column": "diagnosis_code", "target": "Source", "reason": "ICD code required on encounter records"},
            {"rule": "regex",      "column": "diagnosis_code", "value": r"^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$", "target": "Source", "reason": "Must match ICD-10 format"},
            {"rule": "not_null",   "column": "npi",            "target": "Source", "reason": "Provider NPI required"},
            {"rule": "regex",      "column": "npi",            "value": r"^\d{10}$", "target": "Source", "reason": "NPI must be exactly 10 digits"},
            {"rule": "not_null",   "column": "mrn",            "target": "Source", "reason": "Medical Record Number required"},
            {"rule": "not_null",   "column": "ndc",            "target": "Source", "reason": "NDC drug code required on pharmacy records"},
            {"rule": "regex",      "column": "ndc",            "value": r"^\d{5}-\d{4}-\d{2}$", "target": "Source", "reason": "NDC must match format NNNNN-NNNN-NN"},
            {"rule": "freshness",  "column": "encounter_date", "value": 48, "target": "Source", "reason": "Clinical data must be loaded within 48 hours"},
        ],
    },
    {
        "id": "saas-product-analytics",
        "name": "SaaS & Product Analytics",
        "description": (
            "Validation rules for user event streams, feature usage, subscription billing, "
            "and cohort analytics in SaaS products."
        ),
        "industry": "SaaS / Tech",
        "icon": "📊",
        "rule_count": 10,
        "tags": ["saas", "analytics", "events", "users", "subscriptions"],
        "trigger_columns": [
            "user_id", "event_name", "event_type", "session_id", "tenant_id",
            "plan", "subscription_id", "mrr", "churn", "feature_flag",
        ],
        "rules": [
            {"rule": "not_null",   "column": "user_id",        "target": "Source", "reason": "All events must be tied to a user"},
            {"rule": "not_null",   "column": "event_name",     "target": "Source", "reason": "Event type required"},
            {"rule": "not_null",   "column": "session_id",     "target": "Source", "reason": "Session ID required for funnel analysis"},
            {"rule": "not_null",   "column": "tenant_id",      "target": "Source", "reason": "Multi-tenant isolation requires tenant ID"},
            {"rule": "not_null",   "column": "event_time",     "target": "Source", "reason": "Timestamp required for all events"},
            {"rule": "freshness",  "column": "event_time",     "value": 6,  "target": "Source", "reason": "Event data should arrive within 6 hours"},
            {"rule": "not_null",   "column": "plan",           "target": "Source", "reason": "Subscription plan required"},
            {"rule": "accepted_values", "column": "plan", "value": ["free", "starter", "pro", "enterprise"], "target": "Source", "reason": "Plan must be a valid tier"},
            {"rule": "min_value",  "column": "mrr",            "value": 0,  "target": "Source", "reason": "Monthly Recurring Revenue must be non-negative"},
            {"rule": "not_null",   "column": "subscription_id","target": "Source", "reason": "Subscription ID required on billing records"},
        ],
    },
]

_PACK_INDEX: Dict[str, Dict[str, Any]] = {p["id"]: p for p in PACKS}


# ---------------------------------------------------------------------------
# AI recommendation
# ---------------------------------------------------------------------------

def _score_pack(pack: Dict[str, Any], column_names: List[str]) -> float:
    col_lower = {c.lower() for c in column_names}
    trigger = pack.get("trigger_columns", [])
    if not trigger:
        return 0.0
    hits = sum(1 for tc in trigger if tc.lower() in col_lower)
    return hits / len(trigger)


def recommend_pack(column_names: List[str]) -> Optional[str]:
    if not column_names:
        return None
    scored = [(pack["id"], _score_pack(pack, column_names)) for pack in PACKS]
    scored.sort(key=lambda x: x[1], reverse=True)
    best_id, best_score = scored[0]
    return best_id if best_score > 0.1 else None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def list_packs() -> List[Dict[str, Any]]:
    return [
        {k: v for k, v in p.items() if k != "rules"}
        for p in PACKS
    ]


def get_pack(pack_id: str) -> Optional[Dict[str, Any]]:
    pack = _PACK_INDEX.get(pack_id)
    if not pack:
        return None
    # Normalize rules to the display schema expected by the frontend
    normalized_rules = []
    for r in pack.get("rules", []):
        rule_key = r.get("rule_type") or r.get("rule") or ""
        col = r.get("column_name") or r.get("column") or ""
        normalized_rules.append({
            **r,
            "name": r.get("name") or f"{rule_key.replace('_', ' ').title()} — {col}",
            "rule_type": rule_key,
            "column_name": col,
            "description": r.get("description") or r.get("reason") or "",
        })
    return {**pack, "rules": normalized_rules}


def apply_pack_to_pipeline(
    pack_id: str,
    existing_rules: Optional[List[Dict[str, Any]]],
    replace: bool = False,
) -> Dict[str, Any]:
    """
    Merge pack rules into a pipeline's existing validation_rules.

    Returns:
      {
        merged_rules: list,
        added_count: int,
        skipped_count: int,   (duplicates by column+rule key)
        pack_name: str,
      }
    """
    pack = _PACK_INDEX.get(pack_id)
    if not pack:
        return {"error": f"Pack '{pack_id}' not found"}

    pack_rules = pack["rules"]
    if replace:
        return {
            "merged_rules": pack_rules,
            "added_count": len(pack_rules),
            "skipped_count": 0,
            "pack_name": pack["name"],
        }

    existing = list(existing_rules or [])
    existing_keys = {
        (r.get("rule") or r.get("type"), r.get("column", ""))
        for r in existing
    }

    added = 0
    skipped = 0
    for rule in pack_rules:
        key = (rule.get("rule"), rule.get("column", ""))
        if key in existing_keys:
            skipped += 1
        else:
            existing.append(rule)
            existing_keys.add(key)
            added += 1

    return {
        "merged_rules": existing,
        "added_count": added,
        "skipped_count": skipped,
        "pack_name": pack["name"],
    }
