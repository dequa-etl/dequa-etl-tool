import re
import json
import logging
from typing import List, Dict, Any, Tuple, Optional
from sqlalchemy.orm import Session

try:
    from crewai import Crew, Process, Agent, Task
    HAS_CREWAI = True
except ImportError:
    Crew = Process = Agent = Task = None
    HAS_CREWAI = False

from app.database import models
from app.core.config import settings
from app.services.schema_extractor import fetch_tables, fetch_columns
from app.agents.agents import get_llm

logger = logging.getLogger(__name__)

def clean_token(token: str) -> str:
    return token.strip(".,;:()[]{}'\"`").lower()

def extract_potential_columns(text: str) -> List[str]:
    """Helper to extract comma-separated or space-separated column names."""
    matches = re.findall(r"(?:joining on|join on|keys?|columns?|compare|checking)\s+([a-zA-Z0-9_, ]+)", text, re.IGNORECASE)
    cols = []
    if matches:
        for match in matches:
            for part in re.split(r"[\s,]+", match):
                part_clean = clean_token(part)
                if part_clean and part_clean not in {"and", "on", "or", "in", "to", "the", "table", "connection"}:
                    cols.append(part_clean)
    return list(dict.fromkeys(cols))

def extract_tables_from_prompt(prompt: str, connections: List[models.DataConnection]) -> Tuple[Optional[str], Optional[str], Optional[int], Optional[int]]:
    prompt_lower = prompt.lower()
    
    # 1. Try to fetch all known tables from the actual connections
    known_tables = []
    for conn in connections:
        try:
            tbls = fetch_tables(conn.db_type, conn.connection_details)
            for t in tbls:
                known_tables.append((t, conn.id))
        except Exception as exc:
            print(f"[NLP] Failed to fetch tables from connection {conn.id}: {exc}")
            
    # Search for known tables in prompt (case-insensitive)
    matched = []
    for t, conn_id in known_tables:
        if re.search(r'\b' + re.escape(t) + r'\b', prompt, re.IGNORECASE):
            matched.append((t, conn_id))
            
    # Deduplicate while preserving order of matching in prompt
    matched_ordered = []
    seen = set()
    for t, conn_id in matched:
        pos = prompt_lower.find(t.lower())
        if t not in seen:
            matched_ordered.append((pos, t, conn_id))
            seen.add(t)
    matched_ordered.sort(key=lambda x: x[0])
    
    if len(matched_ordered) >= 2:
        return matched_ordered[0][1], matched_ordered[1][1], matched_ordered[0][2], matched_ordered[1][2]
    elif len(matched_ordered) == 1:
        return matched_ordered[0][1], matched_ordered[0][1], matched_ordered[0][2], matched_ordered[0][2]
        
    # 2. Heuristics fallback if no known tables matched
    table_match = re.search(r'\btables?\b\s+([a-zA-Z0-9_-]+)(?:\s+(?:and|&)\s+([a-zA-Z0-9_-]+))?', prompt, re.IGNORECASE)
    if table_match:
        t1 = table_match.group(1)
        t2 = table_match.group(2)
        if t1 and t2:
            return t1, t2, None, None
        elif t1:
            return t1, t1, None, None
            
    # Alternative heuristic: find words containing underscores or uppercase or word length > 4
    exclude_words = {"sqlite", "postgres", "postgresql", "oracle", "snowflake", "mysql", "databricks", "dbt", "table", "tables", "pipeline", "validation"}
    words = [clean_token(w) for w in prompt.split()]
    candidates = []
    for w in words:
        if not w:
            continue
        if w in exclude_words:
            continue
        if "_" in w or len(w) > 4:
            if w not in candidates:
                candidates.append(w)
                
    table_candidates = [c for c in candidates if c not in {"id", "amount", "date", "status", "email", "customer_id"}]
    
    final_candidates = []
    for c in table_candidates:
        orig_match = re.search(r'\b' + re.escape(c) + r'\b', prompt, re.IGNORECASE)
        if orig_match:
            final_candidates.append(orig_match.group(0))
        else:
            final_candidates.append(c)
            
    if len(final_candidates) >= 2:
        return final_candidates[0], final_candidates[1], None, None
    elif len(final_candidates) == 1:
        return final_candidates[0], final_candidates[0], None, None
        
    return "BRONZE_SALES", "GOLD_SALES_AGG", None, None

def run_rule_based_nlp(prompt: str, connections: List[models.DataConnection]) -> Dict[str, Any]:
    """
    Local rule-based heuristic parser to translate natural language into pipeline fields.
    """
    prompt_lower = prompt.lower()
    
    # 1. Match connections from prompt text first (direct naming / type)
    conn_matches = []
    for conn in connections:
        conn_name_lower = conn.name.lower()
        db_type_lower = conn.db_type.lower()
        if db_type_lower in prompt_lower or conn_name_lower in prompt_lower:
            conn_matches.append(conn)
            
    source_conn = None
    target_conn = None
    
    if conn_matches:
        if len(conn_matches) == 1:
            source_conn = conn_matches[0]
            target_conn = conn_matches[0]
        else:
            positions = []
            for conn in conn_matches:
                pos_name = prompt_lower.find(conn.name.lower())
                pos_type = prompt_lower.find(conn.db_type.lower())
                pos = min(p for p in (pos_name, pos_type) if p >= 0)
                positions.append((pos, conn))
            positions.sort(key=lambda x: x[0])
            source_conn = positions[0][1]
            target_conn = positions[1][1]
            
    # 2. Extract tables
    src_table, tgt_table, src_conn_id, tgt_conn_id = extract_tables_from_prompt(prompt, connections)
    
    # 3. Only use table connection IDs if prompt-based connection match failed
    if not source_conn and src_conn_id:
        source_conn = next((c for c in connections if c.id == src_conn_id), None)
    if not target_conn and tgt_conn_id:
        target_conn = next((c for c in connections if c.id == tgt_conn_id), None)
        
    # Final default fallbacks
    if not source_conn and connections:
        source_conn = connections[0]
    if not target_conn and connections:
        target_conn = connections[1] if len(connections) > 1 else connections[0]
        
    # 4. Extract key columns and compare columns
    key_columns = []
    compare_columns = []
    
    extracted_cols = extract_potential_columns(prompt)
    if extracted_cols:
        key_candidates = [c for c in extracted_cols if "id" in c or "key" in c or "code" in c]
        if key_candidates:
            key_columns = [key_candidates[0]]
            compare_columns = [c for c in extracted_cols if c != key_candidates[0]]
        else:
            key_columns = [extracted_cols[0]]
            compare_columns = extracted_cols[1:]
            
    if not key_columns:
        key_columns = ["customer_id"] if "customer" in prompt_lower else ["id"]
    if not compare_columns:
        compare_columns = ["email", "status"] if "customer" in prompt_lower else ["amount", "date"]
        
    # 5. Extract validation rules
    validation_rules = []
    if any(k in prompt_lower for k in {"row count", "rowcount", "count"}):
        validation_rules.append({"rule_type": "row_count", "threshold": 0.0})
    if any(k in prompt_lower for k in {"null", "not null", "missing"}):
        validation_rules.append({"rule_type": "not_null", "columns": key_columns + compare_columns})
    if any(k in prompt_lower for k in {"unique", "uniqueness", "duplicate"}):
        validation_rules.append({"rule_type": "unique", "columns": key_columns})
        
    if not validation_rules:
        validation_rules = [{"rule_type": "row_count", "threshold": 0.0}]
        
    # 6. Extract scheduling and flags
    is_scheduled = False
    schedule_interval = "0 0 * * *"
    if "schedule" in prompt_lower or "every" in prompt_lower or "cron" in prompt_lower or "hourly" in prompt_lower or "daily" in prompt_lower or "weekly" in prompt_lower:
        is_scheduled = True
        if "hourly" in prompt_lower or "every hour" in prompt_lower:
            schedule_interval = "0 * * * *"
        elif "weekly" in prompt_lower:
            schedule_interval = "0 0 * * 1"
        elif "monthly" in prompt_lower:
            schedule_interval = "0 0 1 * *"
            
    is_incremental = "incremental" in prompt_lower or "delta" in prompt_lower
    watermark_column = None
    if is_incremental:
        date_cols = [c for c in key_columns + compare_columns if "date" in c or "time" in c or "created" in c or "updated" in c]
        watermark_column = date_cols[0] if date_cols else "date"
        
    name = f"NLP Pipeline: {src_table} to {tgt_table}"
    description = f"Auto-generated from prompt: \"{prompt}\""
    
    return {
        "name": name,
        "description": description,
        "source_conn_id": source_conn.id if source_conn else 1,
        "target_conn_id": target_conn.id if target_conn else 2,
        "source_table": src_table,
        "target_table": tgt_table,
        "key_columns": key_columns,
        "compare_columns": compare_columns,
        "is_scheduled": is_scheduled,
        "schedule_interval": schedule_interval,
        "validation_rules": validation_rules,
        "is_incremental": is_incremental,
        "watermark_column": watermark_column if is_incremental else None,
        "checksum_mode": "checksum" in prompt_lower or "fast" in prompt_lower
    }

def suggest_pipeline_from_nlp(
    db: Session,
    tenant_id: int,
    prompt: str,
    provider: Optional[str] = None
) -> Dict[str, Any]:
    """
    Parses a natural language prompt to suggest pipeline configurations.
    Uses rule-based heuristics as the base and tries CrewAI LLM as an upgrade if enabled.
    """
    connections = db.query(models.DataConnection).filter(
        models.DataConnection.tenant_id == tenant_id,
        models.DataConnection.is_deleted == False
    ).all()
    
    rule_suggestion = run_rule_based_nlp(prompt, connections)
    
    llm_provider = provider or settings.LLM_PROVIDER
    if not llm_provider or llm_provider.lower() == "none" or settings.OPENAI_API_KEY == "NA" and llm_provider.lower() == "openai":
        logger.info("Using local rule-based parsing for NLP Pipeline creation (LLM skipped/unconfigured).")
        return rule_suggestion

    # Fetch provider configurations from database
    api_key, model_name, custom_url = None, None, None
    db_cfg = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key == llm_provider.lower()
    ).first()
    if db_cfg and db_cfg.enabled:
        api_key = db_cfg.api_key
        model_name = db_cfg.model
        custom_url = db_cfg.custom_url
        
    try:
        logger.info(f"Triggering CrewAI NLP Pipeline Creation (Provider: {llm_provider})...")
        
        conn_metadata = []
        for conn in connections:
            conn_metadata.append({
                "id": conn.id,
                "name": conn.name,
                "db_type": conn.db_type
            })
            
        model = get_llm(llm_provider, api_key, model_name, custom_url)
        
        nlp_agent = Agent(
            role="ETL Pipeline Architect",
            goal="Translate natural language prompts into structured ETL validation pipeline configuration JSON objects.",
            backstory=(
                "You are an expert ETL architect. You analyze the user's intent, identify the source and target "
                "connections that match the request, extract table names, primary/join keys, compared columns, "
                "schedules, and validation rules."
            ),
            verbose=False,
            allow_delegation=False,
            llm=model
        )
        
        nlp_task = Task(
            description=(
                f"Translate the user's natural language request into a structured pipeline configuration.\n\n"
                f"User Prompt: '{prompt}'\n\n"
                f"Available Connections:\n{json.dumps(conn_metadata, indent=2)}\n\n"
                "Task instructions:\n"
                "1. Select the source and target connection IDs that best match the database types or names in the prompt.\n"
                "2. Extract the source and target table names mentioned.\n"
                "3. Extract the join keys and columns to compare. Ensure they are arrays of strings.\n"
                "4. Identify any validation rules requested (e.g. row count mismatch check, null check, uniqueness).\n"
                "5. Determine if it is scheduled and parse the schedule interval (cron expression).\n"
                "6. Suggest a concise, descriptive name and brief description.\n\n"
                "Output your response strictly as a raw JSON object with NO surrounding chat or markdown code block delimiters. "
                "Format requirement:\n"
                "{\n"
                "  \"name\": \"Pipeline Name\",\n"
                "  \"description\": \"Pipeline Description\",\n"
                "  \"source_conn_id\": 1,\n"
                "  \"target_conn_id\": 2,\n"
                "  \"source_table\": \"BRONZE_TABLE\",\n"
                "  \"target_table\": \"GOLD_TABLE\",\n"
                "  \"key_columns\": [\"id\"],\n"
                "  \"compare_columns\": [\"col1\", \"col2\"],\n"
                "  \"is_scheduled\": true,\n"
                "  \"schedule_interval\": \"0 0 * * *\",\n"
                "  \"validation_rules\": [\n"
                "    {\"rule_type\": \"row_count\", \"threshold\": 0.0},\n"
                "    {\"rule_type\": \"not_null\", \"columns\": [\"id\"]}\n"
                "  ],\n"
                "  \"is_incremental\": false,\n"
                "  \"watermark_column\": null,\n"
                "  \"checksum_mode\": false\n"
                "}"
            ),
            expected_output="A raw JSON object matching the requested pipeline configuration format.",
            agent=nlp_agent
        )
        
        crew = Crew(
            agents=[nlp_agent],
            tasks=[nlp_task],
            process=Process.sequential,
            verbose=False
        )
        
        raw_result = crew.kickoff()
        result_str = str(raw_result).strip()
        
        if result_str.startswith("```"):
            lines = result_str.split("\n")
            if lines[0].startswith("```"):
                lines = lines[1:]
            if lines and lines[-1].startswith("```"):
                lines = lines[:-1]
            result_str = "\n".join(lines).strip()
            
        llm_suggestion = json.loads(result_str)
        
        if isinstance(llm_suggestion, dict):
            valid_ids = {conn.id for conn in connections}
            src_id = llm_suggestion.get("source_conn_id")
            tgt_id = llm_suggestion.get("target_conn_id")
            
            if src_id not in valid_ids and connections:
                llm_suggestion["source_conn_id"] = connections[0].id
            if tgt_id not in valid_ids and connections:
                llm_suggestion["target_conn_id"] = connections[0].id
                
            logger.info("Successfully parsed pipeline suggestions using LLM.")
            return llm_suggestion
            
    except Exception as e:
        logger.warning(f"CrewAI NLP Pipeline Suggestion failed ({e}). Falling back to local rules.", exc_info=True)
        
    return rule_suggestion


def diagnose_root_cause(db: Session, job_id: int, provider: Optional[str] = None) -> str:
    """
    E19: Automated Root Cause Analysis.
    Extracts lineage, changes, and anomalies, then runs an AI diagnostic via LLM.
    """
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
    if not job:
        raise ValueError("Job not found")
        
    pipeline = job.pipeline
    tenant_id = job.tenant_id
    
    anomalies = [r.metric_name + ": " + (r.source_value or "") + " vs " + (r.target_value or "")
                 for r in job.results if r.is_anomaly]
                 
    audit_logs = db.query(models.PipelineAuditLog).filter(
        models.PipelineAuditLog.pipeline_id == pipeline.id
    ).order_by(models.PipelineAuditLog.created_at.desc()).limit(5).all()
    change_history = []
    for log in audit_logs:
        change_history.append(f"[{log.created_at}] Action: {log.action} by {log.changed_by}. Changes: {log.changes}")
        
    lineage_context = []
    if pipeline.parent_pipeline_id:
        parent = db.query(models.Pipeline).filter(models.Pipeline.id == pipeline.parent_pipeline_id).first()
        if parent:
            lineage_context.append(f"Parent Pipeline: {parent.name} (ID: {parent.id})")
    children = db.query(models.Pipeline).filter(models.Pipeline.parent_pipeline_id == pipeline.id).all()
    for child in children:
        lineage_context.append(f"Child Pipeline: {child.name} (ID: {child.id})")
        
    context_prompt = (
        f"Pipeline Name: {pipeline.name}\n"
        f"Source Table: {pipeline.source_table}\n"
        f"Target Table: {pipeline.target_table}\n"
        f"Lineage: {', '.join(lineage_context) if lineage_context else 'No linked parent/child pipelines'}\n"
        f"Recent Changes (Audit Log):\n" + "\n".join(change_history) + "\n"
        f"Validation Anomalies:\n" + "\n".join(f"- {a}" for a in anomalies)
    )
    
    llm_provider = provider or settings.LLM_PROVIDER
    if not llm_provider or llm_provider.lower() == "none" or settings.OPENAI_API_KEY == "NA" and llm_provider.lower() == "openai":
        return f"### AI Diagnostic Report (Fallback)\n\nAnomalies:\n" + "\n".join(f"- {a}" for a in anomalies) + f"\n\nLineage Context:\n{context_prompt}"

    # Fetch provider configurations from database
    api_key, model_name, custom_url = None, None, None
    db_cfg = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key == llm_provider.lower()
    ).first()
    if db_cfg and db_cfg.enabled:
        api_key = db_cfg.api_key
        model_name = db_cfg.model
        custom_url = db_cfg.custom_url
        
    try:
        model = get_llm(llm_provider, api_key, model_name, custom_url)
        agent = Agent(
            role="ETL Root Cause Analyst",
            goal="Analyze anomalies, lineage pathways, and recent configuration changes to identify the exact cause of ETL validation failure.",
            backstory="You are a senior data engineer specializing in ETL debugging, data drift analysis, and root cause diagnostics.",
            verbose=False,
            allow_delegation=False,
            llm=model
        )
        task = Task(
            description=(
                f"Analyze the following ETL validation failure and generate a concise root cause analysis report.\n\n"
                f"Context Details:\n{context_prompt}\n\n"
                "Report Structure:\n"
                "1. Summary of findings\n"
                "2. Probable root cause (highlighting if configuration changes or upstream/parent pipeline failures contributed)\n"
                "3. Step-by-step remediation actions"
            ),
            expected_output="A markdown-formatted root cause analysis report.",
            agent=agent
        )
        crew = Crew(agents=[agent], tasks=[task], process=Process.sequential, verbose=False)
        analysis = crew.kickoff()
        return str(analysis).strip()
    except Exception as e:
        return f"### AI Diagnostic Report (Fallback - Error: {str(e)})\n\nAnomalies:\n" + "\n".join(f"- {a}" for a in anomalies)

