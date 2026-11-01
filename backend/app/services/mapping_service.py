import json
import logging
from typing import List, Dict, Any, Tuple, Optional
from sqlalchemy.orm import Session

try:
    from crewai import Crew, Process
    HAS_CREWAI = True
except ImportError:
    Crew = Process = None
    HAS_CREWAI = False

from app.core.config import settings
from app.agents.tasks import task_suggest_column_mappings

logger = logging.getLogger(__name__)

# Core semantic synonyms lists for common fields
SYNONYMS = [
    {"id", "uuid", "uid", "pk", "key", "idx"},
    {"sku", "product_sku", "sku_code", "item_code", "item_sku", "barcode", "code"},
    {"amount", "amt", "total", "price", "sum", "cost", "value", "revenue", "gross_amt", "revenue_total", "total_amount", "gross_amount", "net_amount", "qty", "quantity"},
    {"date", "timestamp", "created_at", "created_date", "updated_at", "updated_date", "time", "dt", "tx_dt", "transaction_date", "datetime"},
    {"user", "userid", "user_id", "customer", "customer_id", "cust_id", "client_id", "account_id", "member_id", "identifier", "customer_identifier"},
    {"name", "title", "description", "label", "desc", "txt", "text"},
    {"status", "state", "stage", "code_status", "active", "is_active", "enabled"}
]

def get_bigrams(text: str) -> set:
    """Returns the set of adjacent character bi-grams in text."""
    return set(text[i:i+2] for i in range(len(text)-1))

def jaccard_similarity(s1: str, s2: str) -> float:
    """Calculates character bi-gram Jaccard similarity between two strings."""
    b1 = get_bigrams(s1.lower())
    b2 = get_bigrams(s2.lower())
    if not b1 or not b2:
        return 1.0 if s1.lower() == s2.lower() else 0.0
    return len(b1.intersection(b2)) / len(b1.union(b2))

def find_rule_based_matches(src_cols: List[str], tgt_cols: List[str]) -> List[Dict[str, Any]]:
    """
    Executes Jaccard similarity and synonym/prefix checks to map source columns to target columns.
    Returns confidence on 0-100 percentage scale and list of explanation reasons.
    """
    src_cols = [str(s).strip() for s in src_cols if s and str(s).strip()]
    tgt_cols = [str(t).strip() for t in tgt_cols if t and str(t).strip()]
    suggestions = []
    mapped_targets = set()

    # Identify primary key candidate terms
    key_terms = {"id", "pk", "key", "uuid", "uid"}

    for src in src_cols:
        src_clean = src.lower().replace("_", "").replace("-", "")
        best_tgt = None
        best_score = 0.0
        best_reasons: List[str] = []

        # Quick check for exact case-insensitive match
        exact_match = next((t for t in tgt_cols if t.lower() == src.lower()), None)
        if exact_match:
            best_tgt = exact_match
            best_score = 100.0
            best_reasons = ["exact_match"]
        else:
            for tgt in tgt_cols:
                tgt_clean = tgt.lower().replace("_", "").replace("-", "")
                
                # Base similarity
                jacc = jaccard_similarity(src_clean, tgt_clean)
                score = round(jacc * 100, 1)
                reasons = ["jaccard_similarity"]

                # Synonym set boost
                in_same_set = False
                for s_set in SYNONYMS:
                    has_src = any(s in src.lower() for s in s_set)
                    has_tgt = any(s in tgt.lower() for s in s_set)
                    if has_src and has_tgt:
                        in_same_set = True
                        break
                
                if in_same_set:
                    if score < 85.0:
                        score = 85.0
                    if "semantic_match" not in reasons:
                        reasons.insert(0, "semantic_match")

                # Common prefix/suffix matching (e.g. user_id vs user_uuid)
                if (src_clean.startswith(tgt_clean) or tgt_clean.startswith(src_clean) or
                    src_clean.endswith(tgt_clean) or tgt_clean.endswith(src_clean)):
                    if score < 80.0:
                        score = 80.0
                    if "shared_affix" not in reasons:
                        reasons.append("shared_affix")

                if score > best_score:
                    best_score = score
                    best_tgt = tgt
                    best_reasons = reasons

        # We keep mappings with confidence >= 40.0
        if best_tgt and best_score >= 40.0:
            is_key_candidate = any(k in src.lower() for k in key_terms) and any(k in best_tgt.lower() for k in key_terms)
            suggestions.append({
                "source": src,
                "target": best_tgt,
                "confidence": round(best_score, 1),
                "is_key": is_key_candidate,
                "reason": best_reasons
            })
            mapped_targets.add(best_tgt)

    return suggestions

def suggest_column_mappings(
    source_columns: List[str],
    target_columns: List[str],
    provider: str = None,
    db: Session = None,
    tenant_id: int = None
) -> List[Dict[str, Any]]:
    """
    Suggests column mapping pairs between source and target lists.
    Uses rule-based heuristics as the base and tries CrewAI LLM as an upgrade.
    """
    source_columns = [str(s).strip() for s in (source_columns or []) if s and str(s).strip()]
    target_columns = [str(t).strip() for t in (target_columns or []) if t and str(t).strip()]
    if not source_columns or not target_columns:
        return []

    # 1. Generate local rule-based mappings
    rule_mappings = find_rule_based_matches(source_columns, target_columns)

    # 2. If LLM provider is available, try CrewAI upgrade
    llm_provider = provider or settings.LLM_PROVIDER
    if not llm_provider or llm_provider.lower() == "none" or settings.OPENAI_API_KEY == "NA" and llm_provider.lower() == "openai":
        logger.info("Using local rules for column mapping (LLM skipped/unconfigured).")
        return rule_mappings

    # Fetch provider overrides from DB if database session and tenant ID are supplied
    api_key, model_name, custom_url = None, None, None
    if db and tenant_id:
        from app.database import models
        db_cfg = db.query(models.LLMProviderConfig).filter(
            models.LLMProviderConfig.tenant_id == tenant_id,
            models.LLMProviderConfig.provider_key == llm_provider.lower()
        ).first()
        if db_cfg and db_cfg.enabled:
            api_key = db_cfg.api_key
            model_name = db_cfg.model
            custom_url = db_cfg.custom_url

    try:
        logger.info(f"Triggering CrewAI column mapping suggestion (Provider: {llm_provider})...")
        task = task_suggest_column_mappings(
            source_columns,
            target_columns,
            provider=llm_provider,
            api_key=api_key,
            model_name=model_name,
            custom_url=custom_url
        )
        
        if not HAS_CREWAI:
            raise RuntimeError("crewai not installed - cannot run AI mapping")
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=False
        )
        raw_result = crew.kickoff()
        result_str = str(raw_result).strip()

        # Clean markdown code block wraps if LLM outputted them
        if result_str.startswith("```"):
            # strip leading/trailing code block blocks
            lines = result_str.split("\n")
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].startswith("```"):
                lines = lines[:-1]
            result_str = "\n".join(lines).strip()

        # Parse suggestions JSON list
        llm_mappings = json.loads(result_str)
        if not isinstance(llm_mappings, list):
            raise ValueError("LLM response is not a JSON list")

        # Validate and filter LLM suggestion pairings
        validated = []
        for mapping in llm_mappings:
            src = mapping.get("source")
            tgt = mapping.get("target")
            
            # Ensure suggests exist in lists
            if src in source_columns and tgt in target_columns:
                validated.append({
                    "source": src,
                    "target": tgt,
                    "confidence": round(float(mapping.get("confidence", 0.85)), 2),
                    "is_key": bool(mapping.get("is_key", False)),
                    "reason": mapping.get("reason", "AI semantic pairing")
                })
        
        if validated:
            logger.info("Successfully merged LLM suggestions.")
            # Merge LLM mappings: any source column mapped by LLM overrides the rule-based one.
            # For source columns missed by LLM, keep the rule-based mapping.
            final_mappings = {m["source"]: m for m in rule_mappings}
            for m in validated:
                final_mappings[m["source"]] = m
            return list(final_mappings.values())

    except Exception as e:
        logger.warning(f"CrewAI mapping suggestion failed ({e}). Falling back to local rules.", exc_info=True)

    return rule_mappings
