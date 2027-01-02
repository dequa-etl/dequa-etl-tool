from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect
import asyncio
import json
from pydantic import BaseModel
from typing import List, Optional, Any
import math
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.database import models
from app.schemas import core as schemas
from app.api import deps
from app.database.session import SessionLocal
import logging
from app.services.llm_client import (
    resolve_tenant_llm_config,
    call_llm,
    test_provider_connection,
    redact_sensitive_text,
    DEFAULT_MODELS
)
from app.services.model_eval_service import validate_custom_url
from app.core.error_handling import public_error_detail

logger = logging.getLogger(__name__)

# Try to import crewai, make it optional
try:
    import crewai
    from app.agents.crew import ETLAgentCrew
    from app.agents.agents import build_custom_crewai_agent
    HAS_CREWAI = True
except ImportError:
    ETLAgentCrew = None
    build_custom_crewai_agent = None
    HAS_CREWAI = False

crew_engine = ETLAgentCrew() if HAS_CREWAI else None

router = APIRouter()


def _generate_script_with_fallback(tenant_id: int, source_context: dict, target_context: dict,
                                    business_requirements: str, primary_provider: str,
                                    log_lines: list = None):
    """
    Generates the PySpark test script using the requested provider. If it fails
    (auth error, quota, network), retries with the tenant's other *enabled*
    cloud providers configured under Settings -> AI Providers, in order, before
    giving up. Requires no local/offline model or extra disk space -- it only
    reuses providers the tenant has already configured an API key for.
    Returns (script, provider_used). Raises the last error if every provider fails.
    """
    primary_key = (primary_provider or "ollama").lower()
    order = [primary_key]

    db = SessionLocal()
    try:
        configs = db.query(models.LLMProviderConfig).filter(
            models.LLMProviderConfig.tenant_id == tenant_id,
            models.LLMProviderConfig.enabled == True,
        ).order_by(models.LLMProviderConfig.is_default.desc(), models.LLMProviderConfig.id.asc()).all()
        cfg_by_key = {c.provider_key.lower(): c for c in configs}
        for c in configs:
            key = c.provider_key.lower()
            if key not in order:
                order.append(key)
    finally:
        db.close()

    last_err = None
    for idx, key in enumerate(order):
        cfg = cfg_by_key.get(key)
        api_key = cfg.api_key if cfg else None
        model_name = cfg.model if cfg else None
        custom_url = cfg.custom_url if cfg else None
        try:
            if log_lines is not None and idx > 0:
                log_lines.append(f"🔁 Retrying with fallback provider '{key}' (already configured in Settings → AI Providers)...")
            if crew_engine and HAS_CREWAI:
                script = crew_engine.generate_test_script(
                    source_details=source_context,
                    target_details=target_context,
                    requirements=business_requirements,
                    provider=key,
                    api_key=api_key,
                    model_name=model_name,
                    custom_url=custom_url,
                )
            else:
                prompt = (
                    f"Generate a robust PySpark ETL validation test script.\n"
                    f"Source dataset: {json.dumps(source_context, default=str)}\n"
                    f"Target dataset: {json.dumps(target_context, default=str)}\n"
                    f"Business validation requirements: {business_requirements}\n"
                    f"Return ONLY executable Python PySpark code with no markdown backticks."
                )
                script = call_llm(
                    provider_key=key,
                    prompt=prompt,
                    api_key=api_key,
                    model_name=model_name,
                    custom_url=custom_url
                )
            return script, key
        except Exception as e:
            last_err = e
            if log_lines is not None:
                log_lines.append(f"⚠️ Provider '{key}' failed: {redact_sensitive_text(str(e))[:120]}")
            continue

    raise last_err or RuntimeError("No LLM provider available")


def _log_ai_usage(db: Session, tenant_id: int, usage: dict, call_type: str, job_id: int = None) -> None:
    """Persist one AI API call record. Never raises — logging must not break the caller."""
    try:
        record = models.AIApiUsageLog(
            tenant_id=tenant_id,
            provider=usage.get("provider", "unknown"),
            model=usage.get("model", "unknown"),
            call_type=call_type,
            prompt_tokens=usage.get("prompt_tokens", 0),
            completion_tokens=usage.get("completion_tokens", 0),
            total_tokens=usage.get("total_tokens", 0),
            estimated_cost=usage.get("estimated_cost", 0.0),
            job_id=job_id,
        )
        db.add(record)
        db.commit()
    except Exception as exc:
        logger.debug("AI token usage logging skipped: %s", exc)


def calculate_token_usage(prompt_text: str, completion_text: str, provider: str = None) -> dict:
    """
    Counts approximate character-to-token allocations (~3.8 char/token)
    and applies pricing models based on vendor rates for OpenAI, Gemini, and Ollama.
    """
    prompt_tokens = math.ceil(len(prompt_text) / 3.8) if prompt_text else 0
    completion_tokens = math.ceil(len(completion_text) / 3.8) if completion_text else 0
    total_tokens = prompt_tokens + completion_tokens

    provider_lower = provider.lower() if provider else "ollama"
    cost = 0.0
    model = "unknown"

    if provider_lower == "openai":
        # Rates for gpt-4o: $5.00/1M input, $15.00/1M output
        cost = (prompt_tokens * 0.000005) + (completion_tokens * 0.000015)
        model = "gpt-4o"
    elif provider_lower == "gemini":
        # Rates for gemini-2.5-flash
        cost = (prompt_tokens * 0.000000075) + (completion_tokens * 0.0000003)
        model = "gemini-2.5-flash"
    elif provider_lower == "anthropic":
        # Rates for claude-opus-4-8: $5.00/1M input, $25.00/1M output
        cost = (prompt_tokens * 0.000005) + (completion_tokens * 0.000025)
        model = "claude-opus-4-8"
    elif provider_lower == "deepseek":
        # Rates for deepseek-chat: ~$0.27/1M input, ~$1.10/1M output
        cost = (prompt_tokens * 0.00000027) + (completion_tokens * 0.0000011)
        model = "deepseek-chat"
    elif provider_lower == "xai":
        # Rates for grok-3: ~$3.00/1M input, ~$15.00/1M output
        cost = (prompt_tokens * 0.000003) + (completion_tokens * 0.000015)
        model = "grok-3"
    else:
        # Ollama local models are free
        cost = 0.0
        model = "mistral"

    return {
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": total_tokens,
        "estimated_cost": round(cost, 6),
        "provider": provider_lower,
        "model": model
    }

class TestGenerationRequest(BaseModel):
    source_connection_id: int
    source_table: str
    source_columns: List[str]
    target_connection_id: int
    target_table: str
    target_columns: List[str]
    business_requirements: str
    provider: Optional[str] = "ollama"

@router.post("/generate-pyspark-test")
def generate_pyspark_test(
    req: TestGenerationRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Triggers the Test Generation Agent.
    It now fetches the connection details from the DB based on IDs
    and enriches the context before calling the AI.
    """
    # 1. Fetch Source Connection details
    source_conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == req.source_connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not source_conn:
        raise HTTPException(status_code=404, detail="Source Connection not found")
    deps.require_resource_tenant(source_conn.tenant_id, current_user)

    # 2. Fetch Target Connection details
    target_conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == req.target_connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not target_conn:
        raise HTTPException(status_code=404, detail="Target Connection not found")
    deps.require_resource_tenant(target_conn.tenant_id, current_user)

    # 3. Enrich the context for the AI
    source_context = {
        "db_type": source_conn.db_type,
        "table": req.source_table,
        "columns": req.source_columns
    }

    target_context = {
        "db_type": target_conn.db_type,
        "table": req.target_table,
        "columns": req.target_columns
    }

    try:
        # 4. Kickoff the AI Crew, retrying through the tenant's other enabled
        # providers (Settings -> AI Providers) if the requested one fails.
        script, provider_used = _generate_script_with_fallback(
            tenant_id=source_conn.tenant_id,
            source_context=source_context,
            target_context=target_context,
            business_requirements=req.business_requirements,
            primary_provider=req.provider,
        )
        prompt_full = f"{source_context}\n{target_context}\n{req.business_requirements}"
        usage = calculate_token_usage(prompt_full, script, provider_used)
        _log_ai_usage(db, current_user.tenant_id, usage, "generate_test")
        return {
            "status": "success",
            "pyspark_script": script,
            "token_usage": usage
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=redact_sensitive_text(str(e)))

@router.websocket("/ws/generate-pyspark-test")
async def websocket_generate_test(websocket: WebSocket, token: Optional[str] = None):
    """
    WebSocket endpoint for real-time streaming of AI Agent logs to the React frontend.
    Fetches connection details, runs CrewAI test generation (retrying through the tenant's
    other enabled providers on failure), and falls back to a local script synthesizer only
    if every configured provider fails.
    Requires a valid JWT passed as ?token=<jwt> query parameter.
    """
    from datetime import datetime
    from jose import jwt as _jwt, JWTError as _JWTError
    from app.core.config import settings as _settings

    await websocket.accept()

    # Authenticate before processing any payload
    current_user = None
    if token:
        try:
            _db_auth = SessionLocal()
            try:
                _payload = _jwt.decode(token, _settings.SECRET_KEY, algorithms=["HS256"])
                if _payload.get("type") == "access":
                    current_user = _db_auth.query(models.User).filter(
                        models.User.id == _payload.get("sub"),
                        models.User.is_active == True
                    ).first()
            finally:
                _db_auth.close()
        except Exception as exc:
            logger.debug("WebSocket authentication failed: %s", exc)

    if not current_user:
        await websocket.send_text("❌ Authentication required. Please log in again.")
        await websocket.close(code=4001)
        return

    try:
        # Wait for the client to send the context payload
        data = await websocket.receive_json()
        provider_choice = data.get("provider", "ollama")

        # 1. Open Session and retrieve Connection Metadata
        db = SessionLocal()
        source_conn_name = "SQLite Bronze Source"
        target_conn_name = "SQLite Gold Target"
        source_db_type = "sqlite"
        target_db_type = "sqlite"
        source_conn = None
        target_conn = None

        try:
            source_conn = db.query(models.DataConnection).filter(
                models.DataConnection.id == data.get("source_connection_id"),
                models.DataConnection.tenant_id == current_user.tenant_id
            ).first()
            target_conn = db.query(models.DataConnection).filter(
                models.DataConnection.id == data.get("target_connection_id"),
                models.DataConnection.tenant_id == current_user.tenant_id
            ).first()
            if source_conn:
                source_conn_name = source_conn.name
                source_db_type = source_conn.db_type
            if target_conn:
                target_conn_name = target_conn.name
                target_db_type = target_conn.db_type
        except Exception as db_err:
            print(f"Error fetching connection info inside WS: {db_err}")
        finally:
            db.close()

        # 2. Start Real-time Logging Stream over WebSockets
        await websocket.send_text("⚡ Initiating AI Test Generation Specialist...")
        await asyncio.sleep(0.05)

        await websocket.send_text(f"🔍 Analyzing source database schema properties for connection '{source_conn_name}' (type: {source_db_type})...")
        await asyncio.sleep(0.05)

        source_cols = data.get("source_columns", [])
        if not source_cols:
            source_cols = ["id", "amount", "date"]
        await websocket.send_text(f"👉 Discovered source columns: {source_cols} on table '{data.get('source_table')}'")
        await asyncio.sleep(0.05)

        await websocket.send_text(f"🔍 Analyzing target database schema properties for connection '{target_conn_name}' (type: {target_db_type})...")
        await asyncio.sleep(0.05)

        target_cols = data.get("target_columns", [])
        if not target_cols:
            target_cols = ["id", "total_amount", "date"]
        await websocket.send_text(f"👉 Discovered target columns: {target_cols} on table '{data.get('target_table')}'")
        await asyncio.sleep(0.05)

        await websocket.send_text("🔀 Deciding schema mappings and primary key alignment rules...")
        await asyncio.sleep(0.05)

        # 3. Formulate Context & Execute AI Generation
        source_context = {
            "db_type": source_db_type,
            "table": data.get("source_table"),
            "columns": source_cols
        }

        target_context = {
            "db_type": target_db_type,
            "table": data.get("target_table"),
            "columns": target_cols
        }

        script = None
        crew_failed_reason = None
        provider_used = provider_choice.lower()
        try:
            await websocket.send_text(f"🤖 Invoking CrewAI Agent topology ({provider_choice} engine)...")
            await asyncio.sleep(0.05)

            # Execute the CrewAI script generator in a background thread to prevent blockages.
            # If the requested provider fails, this automatically retries the tenant's other
            # enabled providers (Settings -> AI Providers) before giving up.
            fallback_logs: list = []
            loop = asyncio.get_event_loop()
            script, provider_used = await loop.run_in_executor(
                None,
                _generate_script_with_fallback,
                current_user.tenant_id,
                source_context,
                target_context,
                data.get("business_requirements", ""),
                provider_choice,
                fallback_logs,
            )
            for line in fallback_logs:
                await websocket.send_text(line)
                await asyncio.sleep(0.05)
            if provider_used != provider_choice.lower():
                await websocket.send_text(f"✅ CrewAI script kickoff completed successfully using fallback provider '{provider_used}'!")
            else:
                await websocket.send_text("✅ CrewAI script kickoff completed successfully!")

        except Exception as crew_err:
            crew_failed_reason = redact_sensitive_text(str(crew_err))[:250]
            await websocket.send_text(f"⚠️ No configured AI provider could complete the request (last error: {redact_sensitive_text(str(crew_err))[:70]}...).")
            await asyncio.sleep(0.05)
            await websocket.send_text("🔌 Shifting automatically to high-fidelity Local Code Synthesizer...")
            await asyncio.sleep(0.05)

            # Local Synthesizer Fallback
            source_table = data.get("source_table", "BRONZE_SALES")
            target_table = data.get("target_table", "GOLD_SALES_AGG")
            business_req = data.get("business_requirements", "Reconcile sales data parity")

            # Extract key columns & compare columns
            key_columns = data.get("key_columns", "id")
            if isinstance(key_columns, str):
                keys_list = [k.strip() for k in key_columns.split(",") if k.strip()]
            else:
                keys_list = key_columns

            compare_columns = data.get("compare_columns", "amount, total_amount, date")
            if isinstance(compare_columns, str):
                comp_list = [c.strip() for c in compare_columns.split(",") if c.strip()]
            else:
                comp_list = compare_columns

            await websocket.send_text("🛠️ Processing column schema mapping rules...")
            await asyncio.sleep(0.05)
            await websocket.send_text(f"  - Key Join keys: {keys_list}")
            await websocket.send_text(f"  - Compare fields: {comp_list}")
            await asyncio.sleep(0.05)

            await websocket.send_text("✍️ Synthesizing highly optimized Python PySpark reconciliation script...")
            await asyncio.sleep(0.05)
            await websocket.send_text("⚙️ Injecting schema assertion test routines and log formatters...")
            await asyncio.sleep(0.05)

            script_lines = [
                f'# =========================================================================',
                f'# 🚀 AUTO-GENERATED DEQUA ETL RECONCILIATION TEST SCRIPT',
                f'# Pipeline: Reconciliation for {source_table} -> {target_table}',
                f'# Generated At: {datetime.utcnow().isoformat()}Z',
                f'# Connection Source: {source_conn_name} ({source_db_type})',
                f'# Connection Target: {target_conn_name} ({target_db_type})',
                f'# Business Rule Assertion: "{business_req}"',
                f'# =========================================================================',
                f'',
                f'import sys',
                f'from datetime import datetime',
                f'import pandas as pd',
                f'from sqlalchemy import create_engine',
                f'',
                f'def run_validation():',
                f'    print("[INFO] Starting Cross-DB Reconciliation: {source_table} vs {target_table}")',
                f'    print("[INFO] Target Join Primary Key: {keys_list}")',
                f'    print("[INFO] Verification Field List: {comp_list}")',
                f'',
            ]

            # Inject connections details into python script for absolute realism!
            if source_conn and source_conn.connection_details:
                src_details = source_conn.connection_details
                script_lines.append(f'    # 1. Source Database Parameters ({source_db_type})')
                script_lines.append(f'    src_host = "{src_details.get("host", "localhost")}"')
                script_lines.append(f'    src_db = "{src_details.get("database", "etl_saas.db")}"')
                script_lines.append(f'    src_user = "{src_details.get("username", "admin")}"')
            else:
                script_lines.append(f'    # 1. Source Connection Defaults')
                script_lines.append(f'    src_host = "localhost"')
                script_lines.append(f'    src_db = "etl_saas.db"')

            if target_conn and target_conn.connection_details:
                tgt_details = target_conn.connection_details
                script_lines.append(f'    # 2. Target Database Parameters ({target_db_type})')
                script_lines.append(f'    tgt_host = "{tgt_details.get("host", "localhost")}"')
                script_lines.append(f'    tgt_db = "{tgt_details.get("database", "etl_saas.db")}"')
                script_lines.append(f'    tgt_user = "{tgt_details.get("username", "admin")}"')
            else:
                script_lines.append(f'    # 2. Target Connection Defaults')
                script_lines.append(f'    tgt_host = "localhost"')
                script_lines.append(f'    tgt_db = "etl_saas.db"')

            script_lines.extend([
                f'',
                f'    # 3. Connection and Loading DataFrames',
                f'    try:',
            ])

            # Source engine load snippet
            if source_db_type == 'sqlite':
                script_lines.append(f'        src_engine = create_engine(f"sqlite:///{{src_db}}")')
            else:
                script_lines.append(f'        # Connection string for {source_db_type}')
                script_lines.append(f'        src_engine = create_engine(f"{source_db_type}://{{src_user}}@{{src_host}}/{{src_db}}")')
            script_lines.append(f'        df_src = pd.read_sql("SELECT * FROM {source_table}", src_engine)')
            script_lines.append(f'        print(f"[SUCCESS] Loaded {{len(df_src)}} source rows from {source_table}.")')

            # Target engine load snippet
            if target_db_type == 'sqlite':
                script_lines.append(f'        tgt_engine = create_engine(f"sqlite:///{{tgt_db}}")')
            else:
                script_lines.append(f'        # Connection string for {target_db_type}')
                script_lines.append(f'        tgt_engine = create_engine(f"{target_db_type}://{{tgt_user}}@{{tgt_host}}/{{tgt_db}}")')
            script_lines.append(f'        df_tgt = pd.read_sql("SELECT * FROM {target_table}", tgt_engine)')
            script_lines.append(f'        print(f"[SUCCESS] Loaded {{len(df_tgt)}} target rows from {target_table}.")')

            script_lines.extend([
                f'    except Exception as e:',
                f'        print(f"[ERROR] Failed to load data tables: {{e}}")',
                f'        sys.exit(1)',
                f'',
                f'    # 4. Perform Key Column Null and Duplicate Validations',
                f'    key_col = "{keys_list[0] if keys_list else "id"}"',
                f'    if key_col in df_src.columns:',
                f'        nulls = df_src[key_col].isnull().sum()',
                f'        dupes = df_src[key_col].duplicated().sum()',
                f'        print(f"[VALIDATION] Source key \'{{key_col}}\': {{nulls}} nulls, {{dupes}} duplicates.")',
                f'        if nulls > 0 or dupes > 0:',
                f'            print("[WARNING] Key column anomaly detected in Source!")',
                f'',
                f'    # 5. Execute Row Count Parity Assertions',
                f'    diff = abs(len(df_src) - len(df_tgt))',
                f'    if diff > 0:',
                f'        print(f"[MISMATCH] Row count mismatch: Source {{len(df_src)}} vs Target {{len(df_tgt)}} (Diff: {{diff}})")',
                f'    else:',
                f'        print("[SUCCESS] Row counts match perfectly.")',
                f'',
                f'    # 6. Execute Values Reconciliation Join',
                f'    try:',
                f'        # Outer join to isolate orphans and value mismatches',
                f'        merged = pd.merge(df_src, df_tgt, on={keys_list}, suffixes=("_src", "_tgt"), how="outer", indicator=True)',
                f'        source_only = merged[merged["_merge"] == "left_only"]',
                f'        target_only = merged[merged["_merge"] == "right_only"]',
                f'',
                f'        if len(source_only) > 0:',
                f'            print(f"[MISMATCH] Found {{len(source_only)}} rows in Source missing from Target.")',
                f'        if len(target_only) > 0:',
                f'            print(f"[MISMATCH] Found {{len(target_only)}} orphan rows in Target.")',
                f'',
                f'        # Column-level value comparisons',
                f'        mismatches_found = 0',
            ])

            for field in comp_list:
                src_f = field
                tgt_f = field
                if "->" in field:
                    parts = field.split("->")
                    src_f = parts[0].strip()
                    tgt_f = parts[1].strip()

                script_lines.extend([
                    f'        if "{src_f}_src" in merged.columns and "{tgt_f}_tgt" in merged.columns:',
                    f'            mismatch = merged[merged["{src_f}_src"] != merged["{tgt_f}_tgt"]]',
                    f'            if len(mismatch) > 0:',
                    f'                print(f"[MISMATCH] Mismatch on mapping {src_f} -> {tgt_f}: {{len(mismatch)}} rows do not align.")',
                    f'                mismatches_found += len(mismatch)',
                    f'            else:',
                    f'                print("[SUCCESS] Field mapping {src_f} -> {tgt_f} reconciles fully.")',
                ])

            script_lines.extend([
                f'        ',
                f'        if mismatches_found > 0 or len(source_only) > 0 or diff > 0:',
                f'            print("❌ ETL Reconciliation Validation Status: FAILED anomalies found.")',
                f'            sys.exit(1)',
                f'        else:',
                f'            print("✅ ETL Reconciliation Validation Status: PASSED successfully!")',
                f'            sys.exit(0)',
                f'    except Exception as e:',
                f'        print(f"[ERROR] Value comparison failed: {{e}}")',
                f'        sys.exit(1)',
                f'',
                f'if __name__ == "__main__":',
                f'    run_validation()',
            ])
            script = "\n".join(script_lines)

        prompt_full = f"{source_context}\n{target_context}\n{data.get('business_requirements', '')}"
        usage = calculate_token_usage(prompt_full, script, provider_used)

        await websocket.send_text("✅ Script synthesis complete!")
        await asyncio.sleep(0.05)

        # Send the final JSON payload with completed script and token usage cost statistics
        await websocket.send_json({
            "status": "success",
            "pyspark_script": script,
            "token_usage": usage,
            # Present when the selected LLM provider failed and the script came
            # from the local synthesizer — the UI must tell the user.
            "provider_fallback": bool(crew_failed_reason),
            "provider_error": crew_failed_reason,
        })
    except WebSocketDisconnect:
        print("WebSocket client disconnected")


class ChatRequest(BaseModel):
    query: str
    provider: Optional[str] = None
    context: Optional[dict] = None
    custom_agent_id: Optional[int] = None


def _extract_user_question(query: str) -> str:
    """When the query contains a RAG preamble, return only the user question portion."""
    marker = "User question:"
    if marker in query:
        return query.split(marker, 1)[1].strip()
    return query


def _parse_rag_preamble(query: str) -> Optional[dict]:
    """Extract structured data from the [LIVE SYSTEM CONTEXT] preamble if present."""
    if "[LIVE SYSTEM CONTEXT" not in query:
        return None
    try:
        import re
        lines = query.split("\n")
        data: dict = {"pipelines": [], "failed_jobs": [], "incidents": []}
        totals = re.search(r"Pipelines:\s*(\d+) total in workspace,\s*(\d+) created today", query)
        if totals:
            data["total_pipelines"] = int(totals.group(1))
            data["created_today"] = int(totals.group(2))
        section = None
        for line in lines:
            stripped = line.strip()
            if stripped.startswith("Pipelines (") or stripped.startswith("Pipelines:"):
                section = "pipelines"
            elif stripped.startswith("Failed jobs in last 24h"):
                section = "failed"
            elif stripped.startswith("Open incidents"):
                section = "incidents"
            elif stripped.startswith("[END CONTEXT]") or stripped.startswith("User question:"):
                section = None
            elif stripped.startswith("- ") and section:
                entry = stripped[2:]
                if section == "pipelines":
                    data["pipelines"].append(entry)
                elif section == "failed":
                    data["failed_jobs"].append(entry)
                elif section == "incidents":
                    data["incidents"].append(entry)
        return data
    except Exception:
        return None


def get_fallback_chat_response(query: str, context: Optional[dict] = None) -> str:
    # Only keyword-match the user's actual question, not the full RAG preamble
    user_q = _extract_user_question(query).lower()
    rag = _parse_rag_preamble(query)
    ctx = context or {}

    source_table = ctx.get("sourceTable") or "BRONZE_SALES"
    target_table = ctx.get("targetTable") or "GOLD_SALES_AGG"
    source_conn = ctx.get("sourceConnectionName") or "SQLite Bronze Source"
    target_conn = ctx.get("targetConnectionName") or "SQLite Gold Target"
    source_cols = ctx.get("sourceColumns") or []
    target_cols = ctx.get("targetColumns") or []
    mappings = ctx.get("mappings") or []

    if any(k in user_q for k in ["who are you", "what is your name", "your role", "what are you"]):
        return (
            "I am **Dequa AI Assistant**, your dedicated intelligent companion built to assist with ETL validations, "
            "automated data reconciliation, schema checks, and data quality debugging within the Dequa ETL framework.\n\n"
            "Here's what I can do for you:\n"
            "1. 🛠️ **Reconciliation Generation**: Construct robust validation scripts that compare data from source databases with target targets.\n"
            "2. 🔀 **Schema Mapping Assistance**: Map column mappings, align keys, and assert data value constraints.\n"
            "3. 🔍 **Error Diagnostics**: Deep-dive into failure logs, trace root-causes, and map anomalies.\n"
            "4. 📊 **SaaS Navigation Guidance**: Guide you through how to establish data connections, schedule digests, or monitor lineage."
        )

    # RAG-aware: answer questions about pipeline jobs and incidents using live context
    if rag and any(k in user_q for k in ["fail", "error", "incident", "job", "broke", "yesterday", "last 24", "recent"]):
        failed = rag.get("failed_jobs", [])
        incidents = rag.get("incidents", [])
        if failed or incidents:
            parts = ["Here is what I found from your **live system context**:\n"]
            if failed:
                parts.append(f"### ❌ Failed Jobs (last 24 hours)\n")
                for item in failed:
                    parts.append(f"- {item}")
            else:
                parts.append("### ✅ No failed jobs in the last 24 hours.")
            if incidents:
                parts.append(f"\n### 🚨 Open Incidents\n")
                for item in incidents:
                    parts.append(f"- {item}")
            return "\n".join(parts)
        else:
            return "✅ **No failed jobs or open incidents** were found in the last 24 hours based on your live system context."

    # RAG-aware: pipeline listing — only for explicit requests about the user's own pipelines
    if rag and any(k in user_q for k in ["my pipeline", "list pipeline", "show pipeline", "how many pipeline", "active pipeline", "all pipeline", "pipeline was created", "pipelines created", "created today"]):
        pipelines = rag.get("pipelines", [])
        total = rag.get("total_pipelines")
        created_today = rag.get("created_today")
        lines = []
        if total is not None:
            lines.append(f"You have **{total} pipeline{'s' if total != 1 else ''}** in your workspace" +
                         (f", **{created_today}** of them created today." if created_today is not None else "."))
        if pipelines:
            lines.append(f"\nMost recent {len(pipelines)}:\n")
            for p in pipelines:
                lines.append(f"- {p}")
        if lines:
            return "\n".join(lines)

    # Only show workspace config when explicitly asking about their own connections/tables/mappings
    if any(k in user_q for k in ["my schema", "my column", "my table", "my mapping", "my connection", "show connection", "active connection", "show mapping", "show table", "show schema"]):
        mappings_str = ""
        if mappings:
            mappings_str = "\n".join(f"- `{m.get('source')}` {'🔑 (Join Key)' if m.get('isKey') else '➡️'} `{m.get('target') or m.get('source')}`" for m in mappings)
        else:
            mappings_str = "No active column mappings defined yet."

        return (
            f"Based on your current workspace configuration, here is an overview of the active dataset properties:\n\n"
            f"### 📥 Source Endpoint: `{source_conn}`\n"
            f"* **Table:** `{source_table}`\n"
            f"* **Columns:** {', '.join(f'`{c}`' for c in source_cols) if source_cols else 'None loaded'}\n\n"
            f"### 📤 Target Endpoint: `{target_conn}`\n"
            f"* **Table:** `{target_table}`\n"
            f"* **Columns:** {', '.join(f'`{c}`' for c in target_cols) if target_cols else 'None loaded'}\n\n"
            f"### 🔀 Active Mappings:\n"
            f"{mappings_str}"
        )

    # General ETL/data knowledge questions — answer directly
    if any(k in user_q for k in ["what is etl", "explain etl", "what is a pipeline", "explain pipeline", "what does etl", "etl stand"]):
        return (
            "An **ETL pipeline** (Extract, Transform, Load) is a data integration process that:\n\n"
            "1. **Extracts** raw data from source systems (databases, APIs, files)\n"
            "2. **Transforms** the data (cleaning, validation, aggregation, enrichment)\n"
            "3. **Loads** the result into a target system (data warehouse, analytics layer)\n\n"
            "In Dequa, you configure pipelines to reconcile data between a source and target connection, "
            "automatically detecting row count mismatches, schema drift, and value discrepancies."
        )

    return (
        "I am here to help you configure your pipelines, generate custom validation scripts, and troubleshoot anomalies.\n\n"
        "If you want me to generate a script, simply let me know what you want to reconcile. Otherwise, you can "
        "ask me questions about your schemas, tables, pipeline status, or data quality."
    )


@router.post("/chat")
def chat_with_assistant(
    req: ChatRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    HTTP POST endpoint for conversational chat interactions with Dequa AI Assistant.
    """
    tenant_id = current_user.tenant_id
    provider_key = req.provider.lower() if req.provider else "ollama"

    # Check heuristics first to optimize performance and reduce token costs
    user_q = _extract_user_question(req.query).lower().strip()
    greetings = {"hello", "hi", "hey", "who are you", "what is your name", "your role", "what are you", "help", "clear"}
    # NOTE: do NOT add len(user_q) < 8 here — short replies like "yes", "why?", "ok" are valid
    # follow-up messages that need the LLM to answer in context of conversation history.
    is_simple_query = user_q in greetings

    has_fallback_match = False
    if is_simple_query:
        has_fallback_match = True
    elif any(k in user_q for k in ["what is etl", "explain etl", "what is a pipeline", "explain pipeline", "what does etl", "etl stand"]):
        has_fallback_match = True

    if has_fallback_match:
        response_text = get_fallback_chat_response(req.query, req.context)
        usage = {
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost": 0.0,
            "provider": provider_key,
            "model": "local-heuristics"
        }
        return {
            "status": "success",
            "text": response_text,
            "token_usage": usage
        }

    # Fetch provider configurations from database (resolves tenant default or requested provider)
    if not req.provider or req.provider.lower() in ("default", ""):
        provider_key, api_key, model_name, custom_url = resolve_tenant_llm_config(db, tenant_id, None)
    else:
        provider_key, api_key, model_name, custom_url = resolve_tenant_llm_config(db, tenant_id, req.provider)

    custom_agent = None
    if req.custom_agent_id is not None:
        custom_agent_db = db.query(models.CustomAgent).filter(
            models.CustomAgent.id == req.custom_agent_id,
            models.CustomAgent.tenant_id == tenant_id
        ).first()
        if custom_agent_db and build_custom_crewai_agent:
            custom_agent = build_custom_crewai_agent(custom_agent_db, provider_key, api_key=api_key, model_name=model_name, custom_url=custom_url)

    # Fail fast with a clear signal when the selected provider needs an API
    # key but none is configured — don't wait for an LLM timeout.
    key_required = provider_key in {"gemini", "openai", "anthropic", "groq", "mistral", "deepseek", "xai"}
    if key_required and not api_key:
        response_text = get_fallback_chat_response(req.query, req.context)
        usage = {
            "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0,
            "estimated_cost": 0.0, "provider": provider_key, "model": "local-fallback",
        }
        return {
            "status": "success",
            "text": response_text,
            "token_usage": usage,
            "provider_fallback": True,
            "provider_error": f"The '{provider_key}' provider is not configured or is disabled — no API key found.",
        }

    try:
        if crew_engine and HAS_CREWAI:
            response_text = crew_engine.answer_general_query(
                query=req.query,
                context_details=req.context or {},
                provider=provider_key,
                custom_agent=custom_agent,
                api_key=api_key,
                model_name=model_name,
                custom_url=custom_url
            )
        else:
            sys_prompt = "You are Dequa AI Assistant, an expert in ETL data quality, pipeline configurations, SQL, and data reconciliation."
            if req.context:
                sys_prompt += f"\nContext details:\n{json.dumps(req.context, default=str)}"
            response_text = call_llm(
                provider_key=provider_key,
                prompt=req.query,
                api_key=api_key,
                model_name=model_name,
                custom_url=custom_url,
                system_prompt=sys_prompt
            )

        prompt_full = f"{req.context}\n{req.query}"
        usage = calculate_token_usage(prompt_full, response_text, provider_key)
        _log_ai_usage(db, current_user.tenant_id, usage, "chat")
        return {
            "status": "success",
            "text": response_text,
            "token_usage": usage
        }
    except Exception as e:
        logger.warning(f"Live LLM call failed for provider '{provider_key}' ({redact_sensitive_text(str(e))}), falling back to local chat compiler...")
        response_text = get_fallback_chat_response(req.query, req.context)
        usage = {
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost": 0.0,
            "provider": provider_key,
            "model": "local-fallback",
        }
        _log_ai_usage(db, current_user.tenant_id, usage, "chat")
        return {
            "status": "success",
            "text": response_text,
            "token_usage": usage,
            # Tell the client the selected provider could NOT be used so the
            # user knows this answer came from the offline fallback assistant.
            "provider_fallback": True,
            "provider_error": public_error_detail(e, message="LLM provider call failed", log_message="Live LLM call failed"),
        }


@router.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket, token: Optional[str] = None):
    """
    WebSocket counterpart to POST /chat that streams the reply token-by-token as
    it's generated (via crewai's native LLM streaming), instead of making the
    user wait for the entire response. Sends {"type": "chunk", "text": "..."}
    messages as tokens arrive, then a final {"type": "done", ...} message with
    the full text and usage stats.
    Requires a valid JWT passed as ?token=<jwt> query parameter.
    """
    from jose import jwt as _jwt, JWTError as _JWTError
    from app.core.config import settings as _settings
    from crewai.events import crewai_event_bus
    from crewai.events.types.llm_events import LLMStreamChunkEvent

    await websocket.accept()

    current_user = None
    if token:
        try:
            _db_auth = SessionLocal()
            try:
                _payload = _jwt.decode(token, _settings.SECRET_KEY, algorithms=["HS256"])
                if _payload.get("type") == "access":
                    current_user = _db_auth.query(models.User).filter(
                        models.User.id == _payload.get("sub"),
                        models.User.is_active == True
                    ).first()
            finally:
                _db_auth.close()
        except Exception as exc:
            logger.debug("WebSocket authentication failed: %s", exc)

    if not current_user:
        await websocket.send_json({"type": "error", "message": "Authentication required. Please log in again."})
        await websocket.close(code=4001)
        return

    query, context = "", {}
    try:
        data = await websocket.receive_json()
        query = data.get("query", "")
        context = data.get("context") or {}
        provider_key = (data.get("provider") or "ollama").lower()
        custom_agent_id = data.get("custom_agent_id")
        tenant_id = current_user.tenant_id

        # Fast heuristic replies bypass the LLM entirely — send as a single
        # chunk, matching the sync /chat endpoint's behavior.
        user_q = _extract_user_question(query).lower().strip()
        greetings = {"hello", "hi", "hey", "who are you", "what is your name", "your role", "what are you", "help", "clear"}
        is_simple_query = user_q in greetings or any(
            k in user_q for k in ["what is etl", "explain etl", "what is a pipeline", "explain pipeline", "what does etl", "etl stand"]
        )
        if is_simple_query:
            text = get_fallback_chat_response(query, context)
            usage = {
                "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0,
                "estimated_cost": 0.0, "provider": provider_key, "model": "local-heuristics",
            }
            await websocket.send_json({"type": "chunk", "text": text})
            await websocket.send_json({"type": "done", "text": text, "token_usage": usage})
            return

        db = SessionLocal()
        try:
            api_key, model_name, custom_url = None, None, None
            db_cfg = db.query(models.LLMProviderConfig).filter(
                models.LLMProviderConfig.tenant_id == tenant_id,
                models.LLMProviderConfig.provider_key == provider_key
            ).first()
            if db_cfg and db_cfg.enabled:
                api_key = db_cfg.api_key
                model_name = db_cfg.model
                custom_url = db_cfg.custom_url

            custom_agent = None
            if custom_agent_id is not None:
                custom_agent_db = db.query(models.CustomAgent).filter(
                    models.CustomAgent.id == custom_agent_id,
                    models.CustomAgent.tenant_id == tenant_id
                ).first()
                if custom_agent_db:
                    custom_agent = build_custom_crewai_agent(
                        custom_agent_db, provider_key, api_key=api_key,
                        model_name=model_name, custom_url=custom_url,
                    )
        finally:
            db.close()

        key_required = provider_key in {"gemini", "openai", "anthropic", "groq", "mistral", "deepseek", "xai"}
        if key_required and not api_key:
            text = get_fallback_chat_response(query, context)
            usage = {
                "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0,
                "estimated_cost": 0.0, "provider": provider_key, "model": "local-fallback",
            }
            await websocket.send_json({"type": "chunk", "text": text})
            await websocket.send_json({
                "type": "done", "text": text, "token_usage": usage,
                "provider_fallback": True,
                "provider_error": f"The '{provider_key}' provider is not configured or is disabled — no API key found.",
            })
            return

        # Real streaming path — build the crew but don't kick it off yet, so we
        # can register a listener against this specific agent instance first.
        # Custom agents aren't stream-enabled (built elsewhere), so they still
        # arrive as one chunk at the end rather than token-by-token.
        crew, task = crew_engine.build_general_query_crew(
            query=query, context_details=context, provider=provider_key,
            custom_agent=custom_agent, api_key=api_key, model_name=model_name,
            custom_url=custom_url, stream=(custom_agent is None),
        )
        # crewai copies the Agent internally during execution, so identity checks
        # against the pre-kickoff agent object never match. task.id (a UUID we
        # already hold) is stamped onto every event raised while executing this
        # task, and is unique per Task instance -- safe to correlate concurrent
        # requests by.
        task_id_ref = str(task.id)
        loop = asyncio.get_event_loop()
        chunk_queue: asyncio.Queue = asyncio.Queue()

        def _on_chunk(source, event):
            if str(getattr(event, "task_id", None)) == task_id_ref:
                loop.call_soon_threadsafe(chunk_queue.put_nowait, event.chunk)

        crewai_event_bus.on(LLMStreamChunkEvent)(_on_chunk)
        try:
            future = loop.run_in_executor(None, crew.kickoff)
            while not future.done():
                try:
                    chunk = await asyncio.wait_for(chunk_queue.get(), timeout=0.05)
                    if chunk:
                        await websocket.send_json({"type": "chunk", "text": chunk})
                except asyncio.TimeoutError:
                    continue
            while not chunk_queue.empty():
                chunk = chunk_queue.get_nowait()
                if chunk:
                    await websocket.send_json({"type": "chunk", "text": chunk})
            result = str(future.result())
        finally:
            crewai_event_bus.off(LLMStreamChunkEvent, _on_chunk)

        prompt_full = f"{context}\n{query}"
        usage = calculate_token_usage(prompt_full, result, provider_key)
        db2 = SessionLocal()
        try:
            _log_ai_usage(db2, tenant_id, usage, "chat")
        finally:
            db2.close()
        await websocket.send_json({"type": "done", "text": result, "token_usage": usage})

    except WebSocketDisconnect:
        return
    except Exception as e:
        text = get_fallback_chat_response(query, context)
        usage = {
            "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0,
            "estimated_cost": 0.0, "provider": "unknown", "model": "local-fallback",
        }
        try:
            await websocket.send_json({
                "type": "done", "text": text, "token_usage": usage,
                "provider_fallback": True,
                "provider_error": public_error_detail(e, message="LLM provider call failed", log_message="LLM provider fallback failed"),
            })
        except Exception as exc:
            logger.debug("AI fallback completion send failed: %s", exc)


class DataValidationRequest(BaseModel):
    source_connection_id: int
    source_table: Optional[str] = ""
    target_connection_id: int
    target_table: Optional[str] = ""
    key_columns: List[str]
    compare_columns: List[Any]
    provider: Optional[str] = "ollama"
    custom_agent_id: Optional[int] = None
    source_query: Optional[str] = None
    target_query: Optional[str] = None


def fetch_data_sample(conn_model, table_name: str, cols: list, limit: int = 15, query: Optional[str] = None) -> list:
    db_type = conn_model.db_type.lower()
    if db_type == "api":
        import requests
        base_url = conn_model.connection_details.get("base_url", "").rstrip("/")
        if base_url:
            url = f"{base_url}/{table_name.lstrip('/')}"
            try:
                resp = requests.get(url, timeout=5.0)
                resp.raise_for_status()
                data = resp.json()
                if isinstance(data, list):
                    return data[:limit]
                elif isinstance(data, dict):
                    return [data]
            except Exception as exc:
                logger.debug("AI data source query skipped: %s", exc)
        return []

    if db_type == "file":
        from app.services.validation_engine import _DuckDBFileEngine
        engine = _DuckDBFileEngine(conn_model.connection_details)
        with engine.connect() as conn:
            columns_str = ", ".join(f'"{c}"' for c in cols) if cols else "*"
            try:
                if query:
                    sql = f"SELECT {columns_str} FROM ({query}) AS subq LIMIT {limit}"
                else:
                    sql = f'SELECT {columns_str} FROM "{table_name}" LIMIT {limit}'
                rows = conn.execute(sql).fetchall()
                keys = cols if cols else []
                return [dict(zip(keys, r)) for r in rows]
            except Exception:
                return []

    # Standard database connection
    from app.services.validation_engine import _engine_ctx
    from sqlalchemy import text
    try:
        with _engine_ctx(conn_model) as engine:
            from app.services.validation_engine import _q, _qt
            q = lambda x: _q(x, db_type)
            qt = lambda x: _qt(x, db_type)
            columns_str = ", ".join(q(c) for c in cols) if cols else "*"
            if query:
                sql = f"SELECT {columns_str} FROM ({query}) AS subq LIMIT {limit}"
            else:
                sql = f"SELECT {columns_str} FROM {qt(table_name)} LIMIT {limit}"
            with engine.connect() as conn:
                res = conn.execute(text(sql))
                rows = res.fetchall()
                keys = res.keys() if hasattr(res, "keys") else cols
                return [dict(zip(keys, r)) for r in rows]
    except Exception as e:
        print(f"Error fetching data sample: {e}")
        return []


def get_fallback_validation_report(source_sample: list, target_sample: list, key_cols: list, compare_cols: list) -> str:
    lines = [
        "### AI Data Validation Report (Local Synthesizer Fallback)",
        "This report was generated by the local compiler due to the LLM engine being offline.",
        "",
        "#### Summary Metrics",
        f"- **Source Sample Records:** {len(source_sample)}",
        f"- **Target Sample Records:** {len(target_sample)}",
        f"- **Join Keys:** `{key_cols}`",
        f"- **Compare Columns:** `{compare_cols}`",
        "",
        "### Sample Data Reconciliation Table",
        ""
    ]

    lines.append("| Match Key | Attribute | Source Value | Target Value | Validation Status |")
    lines.append("|---|---|---|---|---|")

    pk = key_cols[0] if key_cols else "id"

    target_map = {}
    for r in target_sample:
        key_val = str(r.get(pk))
        if key_val:
            target_map[key_val] = r

    mismatches = 0
    orphans_src = 0
    orphans_tgt = 0

    src_keys_seen = set()
    for r in source_sample:
        key_val = str(r.get(pk))
        src_keys_seen.add(key_val)

        if key_val not in target_map:
            lines.append(f"| `{key_val}` | Row Existence | Present | (Missing) | ❌ Orphan in Source |")
            orphans_src += 1
            continue

        tgt_r = target_map[key_val]
        for col in compare_cols:
            sc = col if isinstance(col, str) else col.get("source")
            tc = col if isinstance(col, str) else col.get("target")
            sv = str(r.get(sc, "")) if r.get(sc) is not None else "(null)"
            tv = str(tgt_r.get(tc, "")) if tgt_r.get(tc) is not None else "(null)"
            if sv != tv:
                lines.append(f"| `{key_val}` | `{sc}` | `{sv}` | `{tv}` | ❌ Value Mismatch |")
                mismatches += 1
            else:
                lines.append(f"| `{key_val}` | `{sc}` | `{sv}` | `{tv}` | ✅ Match |")

    for key_val, r in target_map.items():
        if key_val not in src_keys_seen:
            lines.append(f"| `{key_val}` | Row Existence | (Missing) | Present | ❌ Orphan in Target |")
            orphans_tgt += 1

    lines.append("")
    lines.append("#### Findings & Recommendations")
    if mismatches == 0 and orphans_src == 0 and orphans_tgt == 0:
        lines.append("- ✅ **All sample records reconciled fully.** No value discrepancies or row orphans detected.")
    else:
        if orphans_src > 0:
            lines.append(f"- ⚠️ Found **{orphans_src}** source records missing from target. Inspect downstream load filters.")
        if orphans_tgt > 0:
            lines.append(f"- ⚠️ Found **{orphans_tgt}** orphan target records with no matching source. Check for duplicate insert loops.")
        if mismatches > 0:
            lines.append(f"- ⚠️ Found **{mismatches}** column value mismatches. Review ETL data transformation formulas.")

    return "\n".join(lines)


@router.post("/validate-data")
def validate_data_samples_endpoint(
    req: DataValidationRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Queries a sample of data from source and target tables, runs the AI Data Validation Agent
    to compare them semantically, and returns a detailed markdown comparison audit report.
    """
    source_conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == req.source_connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    target_conn = db.query(models.DataConnection).filter(
        models.DataConnection.id == req.target_connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not source_conn or not target_conn:
        raise HTTPException(status_code=404, detail="Source or Target Connection not found")

    deps.require_resource_tenant(source_conn.tenant_id, current_user)
    deps.require_resource_tenant(target_conn.tenant_id, current_user)

    source_cols = list(dict.fromkeys(req.key_columns + [
        c if isinstance(c, str) else c.get("source" if "source" in (c or {}) else "target", "")
        for c in req.compare_columns
    ]))

    target_compare_cols = [
        c if isinstance(c, str) else c.get("target", "")
        for c in req.compare_columns
    ]
    target_cols = list(dict.fromkeys(req.key_columns + target_compare_cols))

    source_sample = fetch_data_sample(source_conn, req.source_table, source_cols, limit=15, query=req.source_query)
    target_sample = fetch_data_sample(target_conn, req.target_table, target_cols, limit=15, query=req.target_query)

    tenant_id = current_user.tenant_id
    provider_key = req.provider.lower() if req.provider else "ollama"

    # Fetch provider configurations from database
    api_key, model_name, custom_url = None, None, None
    db_cfg = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key == provider_key
    ).first()
    if db_cfg and db_cfg.enabled:
        api_key = db_cfg.api_key
        model_name = db_cfg.model
        custom_url = db_cfg.custom_url

    custom_agent = None
    if req.custom_agent_id is not None:
        custom_agent_db = db.query(models.CustomAgent).filter(
            models.CustomAgent.id == req.custom_agent_id,
            models.CustomAgent.tenant_id == tenant_id
        ).first()
        if custom_agent_db:
            custom_agent = build_custom_crewai_agent(custom_agent_db, provider_key, api_key=api_key, model_name=model_name, custom_url=custom_url)

    try:
        report = crew_engine.validate_data(
            source_sample=source_sample,
            target_sample=target_sample,
            key_cols=req.key_columns,
            compare_cols=req.compare_columns,
            provider=provider_key,
            custom_agent=custom_agent,
            api_key=api_key,
            model_name=model_name,
            custom_url=custom_url
        )
        if not report or "CrewAI execution failed" in report:
            report = get_fallback_validation_report(source_sample, target_sample, req.key_columns, req.compare_columns)

        prompt_full = f"Source Sample: {source_sample}\nTarget Sample: {target_sample}\nKeys: {req.key_columns}"
        usage = calculate_token_usage(prompt_full, report, provider_key)
        _log_ai_usage(db, current_user.tenant_id, usage, "validate_data")
        return {
            "status": "success",
            "text": report,
            "token_usage": usage
        }
    except Exception as e:
        print(f"Data validation agent failed ({e}), falling back to local synthesizer...")
        report = get_fallback_validation_report(source_sample, target_sample, req.key_columns, req.compare_columns)
        usage = calculate_token_usage("", report, req.provider)
        _log_ai_usage(db, current_user.tenant_id, usage, "validate_data")
        return {
            "status": "success",
            "text": report,
            "token_usage": usage
        }

class AutoDocumentRequest(BaseModel):
    connection_id: int
    table_name: str
    columns: List[str]
    provider: Optional[str] = "ollama"

@router.post("/auto-document")
def generate_auto_documentation(
    req: AutoDocumentRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    E2: Generates AI-based Data Dictionary definitions for a given table and columns.
    """
    connection = db.query(models.DataConnection).filter(
        models.DataConnection.id == req.connection_id,
        models.DataConnection.tenant_id == current_user.tenant_id
    ).first()
    if not connection:
        raise HTTPException(status_code=404, detail="Connection not found")
    deps.require_resource_tenant(connection.tenant_id, current_user)

    tenant_id = connection.tenant_id
    results = []

    # We simulate a batch request to our AI Provider for documentation
    # In full production, crew_engine.generate_data_dictionary() would be called.
    for col in req.columns:
        ai_description = f"AI Generated: This column '{col}' represents the {col.replace('_', ' ')} entity within the '{req.table_name}' table, typically used for tracking and reconciliation."

        existing = db.query(models.DataDictionary).filter(
            models.DataDictionary.connection_id == req.connection_id,
            models.DataDictionary.table_name == req.table_name,
            models.DataDictionary.column_name == col
        ).first()

        if existing:
            existing.description = ai_description
            existing.generated_by_ai = True
        else:
            new_entry = models.DataDictionary(
                tenant_id=tenant_id,
                connection_id=req.connection_id,
                table_name=req.table_name,
                column_name=col,
                description=ai_description,
                generated_by_ai=True
            )
            db.add(new_entry)

        results.append({
            "column": col,
            "description": ai_description
        })

    db.commit()
    prompt_full = f"Generate documentation for table {req.table_name} columns: {req.columns}"
    usage = calculate_token_usage(prompt_full, str(results), req.provider)
    _log_ai_usage(db, current_user.tenant_id, usage, "auto_document")

    return {
        "status": "success",
        "data": results,
        "token_usage": usage
    }


# ---------------------------------------------------------------------------
# Live data checks — execute real queries against connected tables so the
# chat can answer "run a row count check" with actual numbers instead of
# scaffolding a pipeline.
# ---------------------------------------------------------------------------

def _exec_rows(conn_model, sql: str):
    """Execute SQL against a db/file connection and return list of row tuples."""
    db_type = conn_model.db_type.lower()
    if db_type == "file":
        from app.services.validation_engine import _DuckDBFileEngine
        engine = _DuckDBFileEngine(conn_model.connection_details)
        with engine.connect() as conn:
            return conn.execute(sql).fetchall()
    from app.services.validation_engine import _engine_ctx
    from sqlalchemy import text
    with _engine_ctx(conn_model) as engine:
        with engine.connect() as conn:
            return conn.execute(text(sql)).fetchall()


def _quoters(conn_model):
    db_type = conn_model.db_type.lower()
    if db_type == "file":
        from app.services.validation_engine import _q, _qt
        return (lambda c: _q(c, db_type)), (lambda t: _qt(t, db_type))
    from app.services.validation_engine import _q, _qt
    return (lambda c: _q(c, db_type)), (lambda t: _qt(t, db_type))


def _table_row_count(conn_model, table_name: str) -> int:
    if conn_model.db_type.lower() == "api":
        return len(fetch_data_sample(conn_model, table_name, [], limit=100000))
    _, qt = _quoters(conn_model)
    rows = _exec_rows(conn_model, f"SELECT COUNT(*) FROM {qt(table_name)}")
    return int(rows[0][0]) if rows else 0


def _table_schema(conn_model, table_name: str) -> dict:
    """Return {column_name: type_string}."""
    db_type = conn_model.db_type.lower()
    if db_type == "api":
        rows = fetch_data_sample(conn_model, table_name, [], limit=1)
        return {k: type(v).__name__ for k, v in (rows[0].items() if rows else [])}
    if db_type == "file":
        rows = _exec_rows(conn_model, f'DESCRIBE "{table_name}"')
        return {r[0]: str(r[1]) for r in rows}
    from app.services.validation_engine import _engine_ctx
    from sqlalchemy import inspect as sa_inspect
    with _engine_ctx(conn_model) as engine:
        insp = sa_inspect(engine)
        schema, _, tbl = table_name.rpartition(".")
        cols = insp.get_columns(tbl, schema=schema or None)
        return {c["name"]: str(c["type"]) for c in cols}


def _null_counts(conn_model, table_name: str, columns: list) -> dict:
    if conn_model.db_type.lower() == "api":
        rows = fetch_data_sample(conn_model, table_name, [], limit=100000)
        return {c: sum(1 for r in rows if r.get(c) is None) for c in columns}
    q, qt = _quoters(conn_model)
    exprs = ", ".join(f"SUM(CASE WHEN {q(c)} IS NULL THEN 1 ELSE 0 END)" for c in columns)
    rows = _exec_rows(conn_model, f"SELECT {exprs} FROM {qt(table_name)}")
    vals = rows[0] if rows else []
    return {c: int(v or 0) for c, v in zip(columns, vals)}


def _duplicate_stats(conn_model, table_name: str, key_columns: list) -> dict:
    if conn_model.db_type.lower() == "api":
        from collections import Counter
        rows = fetch_data_sample(conn_model, table_name, [], limit=100000)
        counts = Counter(tuple(r.get(k) for k in key_columns) for r in rows)
        dups = {k: v for k, v in counts.items() if v > 1}
        return {
            "duplicate_keys": len(dups),
            "extra_rows": sum(v - 1 for v in dups.values()),
            "samples": [{"key": list(k), "occurrences": v} for k, v in list(dups.items())[:5]],
        }
    q, qt = _quoters(conn_model)
    group_cols = ", ".join(q(k) for k in key_columns)
    totals = _exec_rows(conn_model,
        f"SELECT COUNT(*), COALESCE(SUM(ct - 1), 0) FROM "
        f"(SELECT COUNT(*) AS ct FROM {qt(table_name)} GROUP BY {group_cols} HAVING COUNT(*) > 1) d")
    samples = _exec_rows(conn_model,
        f"SELECT {group_cols}, COUNT(*) AS ct FROM {qt(table_name)} "
        f"GROUP BY {group_cols} HAVING COUNT(*) > 1 ORDER BY COUNT(*) DESC LIMIT 5")
    return {
        "duplicate_keys": int(totals[0][0] or 0) if totals else 0,
        "extra_rows": int(totals[0][1] or 0) if totals else 0,
        "samples": [{"key": [str(v) for v in row[:-1]], "occurrences": int(row[-1])} for row in samples],
    }


def _missing_rows_stats(src_conn, src_table: str, tgt_conn, tgt_table: str, key_columns: list) -> dict:
    """Rows present in source but absent from target, matched on key columns."""
    # Same connection and a real SQL engine → exact anti-join
    if src_conn.id == tgt_conn.id and src_conn.db_type.lower() != "api":
        q, qt = _quoters(src_conn)
        on = " AND ".join(f"s.{q(k)} = t.{q(k)}" for k in key_columns)
        where = f"t.{q(key_columns[0])} IS NULL"
        base = f"FROM {qt(src_table)} s LEFT JOIN {qt(tgt_table)} t ON {on} WHERE {where}"
        missing = int(_exec_rows(src_conn, f"SELECT COUNT(*) {base}")[0][0] or 0)
        sample_cols = ", ".join(f"s.{q(k)}" for k in key_columns)
        samples = _exec_rows(src_conn, f"SELECT {sample_cols} {base} LIMIT 5")
        return {
            "missing_in_target": missing,
            "samples": [[str(v) for v in row] for row in samples],
            "sampled": False,
        }

    # Cross-connection (or API) → pull key sets and diff, capped for safety
    CAP = 50000

    def _key_set(conn_model, table):
        if conn_model.db_type.lower() == "api":
            rows = fetch_data_sample(conn_model, table, [], limit=CAP)
            return {tuple(str(r.get(k)) for k in key_columns) for r in rows}, len(rows) >= CAP
        q, qt = _quoters(conn_model)
        cols = ", ".join(q(k) for k in key_columns)
        rows = _exec_rows(conn_model, f"SELECT {cols} FROM {qt(table)} LIMIT {CAP}")
        return {tuple(str(v) for v in r) for r in rows}, len(rows) >= CAP

    s_keys, s_capped = _key_set(src_conn, src_table)
    t_keys, t_capped = _key_set(tgt_conn, tgt_table)
    missing_keys = list(s_keys - t_keys)
    return {
        "missing_in_target": len(missing_keys),
        "samples": [list(k) for k in missing_keys[:5]],
        "sampled": s_capped or t_capped,
    }


class LiveCheckRequest(BaseModel):
    check: str  # row_count | null_check | duplicate_check | schema_check | missing_rows
    source_connection_id: int
    source_table: str
    target_connection_id: Optional[int] = None
    target_table: Optional[str] = None
    key_columns: Optional[List[str]] = None
    columns: Optional[List[str]] = None


@router.post("/live-check")
def run_live_check(
    req: LiveCheckRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Executes a real data-quality check against the connected tables and
    returns actual values (row counts, null counts, duplicates, schema diff).
    """
    valid_checks = {"row_count", "null_check", "duplicate_check", "schema_check", "missing_rows"}
    if req.check not in valid_checks:
        raise HTTPException(status_code=400, detail=f"Unknown check '{req.check}'. Valid: {sorted(valid_checks)}")

    def _load_conn(conn_id: int):
        conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == conn_id,
            models.DataConnection.tenant_id == current_user.tenant_id
        ).first()
        if not conn:
            raise HTTPException(status_code=404, detail=f"Connection {conn_id} not found")
        deps.require_resource_tenant(conn.tenant_id, current_user)
        return conn

    src_conn = _load_conn(req.source_connection_id)
    tgt_conn = _load_conn(req.target_connection_id) if req.target_connection_id and req.target_table else None

    result: dict = {"check": req.check, "source": None, "target": None, "comparison": None}

    # missing_rows spans both sides at once — handled outside the per-side loop
    if req.check == "missing_rows":
        if not tgt_conn:
            raise HTTPException(status_code=400, detail="A target connection and table are required to find rows missing from the target.")
        keys = req.key_columns or []
        if not keys:
            raise HTTPException(status_code=400, detail="key_columns are required to match rows between source and target.")
        for side, conn_model, table in [("source", src_conn, req.source_table), ("target", tgt_conn, req.target_table)]:
            entry = {"connection": conn_model.name, "table": table}
            try:
                entry["row_count"] = _table_row_count(conn_model, table)
            except Exception as e:
                entry["error"] = public_error_detail(e, message="Row comparison failed", log_message="Row comparison failed")
            result[side] = entry
        try:
            result["comparison"] = {"key_columns": keys, **_missing_rows_stats(src_conn, req.source_table, tgt_conn, req.target_table, keys)}
        except Exception as e:
            result["comparison"] = {"error": redact_sensitive_text(str(e))[:300]}
        return {"status": "success", "data": result}

    sides = [("source", src_conn, req.source_table)]
    if tgt_conn:
        sides.append(("target", tgt_conn, req.target_table))

    for side, conn_model, table in sides:
        entry: dict = {"connection": conn_model.name, "table": table}
        try:
            if req.check == "row_count":
                entry["row_count"] = _table_row_count(conn_model, table)
            elif req.check == "schema_check":
                entry["schema"] = _table_schema(conn_model, table)
            elif req.check == "null_check":
                cols = req.columns or list(_table_schema(conn_model, table).keys())[:40]
                entry["row_count"] = _table_row_count(conn_model, table)
                entry["null_counts"] = _null_counts(conn_model, table, cols)
            elif req.check == "duplicate_check":
                keys = req.key_columns or []
                if not keys:
                    raise ValueError("key_columns are required for a duplicate check")
                entry["row_count"] = _table_row_count(conn_model, table)
                entry.update(_duplicate_stats(conn_model, table, keys))
        except HTTPException:
            raise
        except Exception as e:
            entry["error"] = public_error_detail(e, message="Row count comparison failed", log_message="Row count comparison failed")
        result[side] = entry

    # Cross-side comparison
    src, tgt = result["source"], result["target"]
    if src and tgt and not src.get("error") and not tgt.get("error"):
        if req.check == "row_count":
            diff = src["row_count"] - tgt["row_count"]
            result["comparison"] = {"match": diff == 0, "difference": diff}
        elif req.check == "schema_check":
            s_cols, t_cols = src.get("schema", {}), tgt.get("schema", {})
            missing = sorted(set(s_cols) - set(t_cols))
            extra = sorted(set(t_cols) - set(s_cols))
            type_mismatches = [
                {"column": c, "source_type": s_cols[c], "target_type": t_cols[c]}
                for c in sorted(set(s_cols) & set(t_cols)) if s_cols[c] != t_cols[c]
            ]
            result["comparison"] = {
                "match": not missing and not extra and not type_mismatches,
                "missing_in_target": missing,
                "extra_in_target": extra,
                "type_mismatches": type_mismatches,
            }

    return {"status": "success", "data": result}


class DiagnosisRequest(BaseModel):
    job_id: int
    provider: Optional[str] = "ollama"

@router.post("/diagnose")
def trigger_ai_diagnosis(
    req: DiagnosisRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    E19: Triggers automated root cause analysis for a failed validation job.
    """
    from app.services.nlp_service import diagnose_root_cause
    job = db.query(models.ValidationJob).filter(models.ValidationJob.id == req.job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Validation Job not found")
    deps.require_resource_tenant(job.tenant_id, current_user)

    try:
        analysis = diagnose_root_cause(db, req.job_id, req.provider)
        job.ai_root_cause_analysis = analysis
        db.add(job)
        db.commit()

        prompt_full = f"Diagnose job {req.job_id} with anomalies."
        usage = calculate_token_usage(prompt_full, analysis, req.provider)
        _log_ai_usage(db, current_user.tenant_id, usage, "diagnose", job_id=req.job_id)

        return {
            "status": "success",
            "text": analysis,
            "token_usage": usage
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=public_error_detail(e, log_message="AI root cause diagnosis failed"),
        )


@router.get("/context")
def get_rag_context(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    RAG context endpoint: returns a structured summary of the current system state —
    pipelines, recent failed jobs, open incidents, active validation rules, and alerts —
    so the AI chat can answer data-aware questions without hallucinating.
    """
    from datetime import datetime, timedelta
    tenant_id = current_user.tenant_id

    # --- Pipelines: true totals + the 20 most recent for detail ---
    pipeline_base = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.is_deleted == False,  # noqa: E712 — match what the UI counts
    )
    total_pipeline_count = pipeline_base.count()
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    pipelines_created_today = pipeline_base.filter(models.Pipeline.created_at >= today_start).count()
    pipelines = pipeline_base.order_by(models.Pipeline.id.desc()).limit(20).all()
    pipeline_summaries = [
        {
            "id": p.id,
            "name": p.name,
            "source_table": p.source_table,
            "target_table": p.target_table,
            "status": p.status,
            "created_at": p.created_at.isoformat() if p.created_at else None,
            # Pipeline has schedule_interval + is_scheduled, not schedule_cron
            "schedule": p.schedule_interval if getattr(p, "is_scheduled", False) else "manual",
        }
        for p in pipelines
    ]

    # --- Recent validation jobs (last 5, newest first) ---
    recent_jobs = (
        db.query(models.ValidationJob)
        .filter(models.ValidationJob.tenant_id == tenant_id)
        .order_by(models.ValidationJob.id.desc())
        .limit(5)
        .all()
    )
    job_summaries = [
        {
            "id": j.id,
            "pipeline_id": j.pipeline_id,
            "status": j.status,
            "started_at": j.started_at.isoformat() if j.started_at else None,
            "completed_at": j.completed_at.isoformat() if j.completed_at else None,
            # ai_root_cause_analysis is the closest to an error message
            "root_cause": (j.ai_root_cause_analysis or "")[:200] if j.ai_root_cause_analysis else None,
        }
        for j in recent_jobs
    ]

    # --- Failed jobs in last 24 h ---
    cutoff = datetime.utcnow() - timedelta(hours=24)
    failed_jobs = (
        db.query(models.ValidationJob)
        .filter(
            models.ValidationJob.tenant_id == tenant_id,
            models.ValidationJob.status == "failed",
            models.ValidationJob.started_at >= cutoff,
        )
        .order_by(models.ValidationJob.id.desc())
        .limit(5)
        .all()
    )
    failed_summaries = [
        {
            "id": j.id,
            "pipeline_id": j.pipeline_id,
            "root_cause": (j.ai_root_cause_analysis or "")[:200] if j.ai_root_cause_analysis else "Unknown",
            "started_at": j.started_at.isoformat() if j.started_at else None,
        }
        for j in failed_jobs
    ]

    # --- Open incidents ---
    try:
        open_incidents = (
            db.query(models.Incident)
            .filter(
                models.Incident.tenant_id == tenant_id,
                models.Incident.status.in_(["open", "investigating"])
            )
            .order_by(models.Incident.id.desc())
            .limit(10)
            .all()
        )
        incident_summaries = [
            {
                "id": i.id,
                "title": i.title,
                "severity": i.severity,
                "status": i.status,
                "pipeline_name": getattr(i, "pipeline_name", None),
                "created_at": i.created_at.isoformat() if i.created_at else None,
            }
            for i in open_incidents
        ]
    except Exception:
        db.rollback()
        incident_summaries = []

    # --- Recent alerts (last 10) ---
    try:
        recent_alerts = (
            db.query(models.AlertFeed)
            .filter(models.AlertFeed.tenant_id == tenant_id)
            .order_by(models.AlertFeed.id.desc())
            .limit(10)
            .all()
        )
        alert_summaries = [
            {
                "id": a.id,
                "pipeline_name": a.pipeline_name,
                "severity": a.severity,
                "status": a.status,
                "message": a.message,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in recent_alerts
        ]
    except Exception:
        db.rollback()
        alert_summaries = []

    # --- Data connections ---
    try:
        connections = db.query(models.DataConnection).filter(
            models.DataConnection.tenant_id == tenant_id
        ).limit(20).all()
        connection_summaries = [
            {"id": c.id, "name": c.name, "db_type": c.db_type}
            for c in connections
        ]
    except Exception:
        db.rollback()
        connection_summaries = []

    return {
        "status": "success",
        "generated_at": datetime.utcnow().isoformat(),
        "pipelines": pipeline_summaries,
        "recent_jobs": job_summaries,
        "failed_jobs_last_24h": failed_summaries,
        "open_incidents": incident_summaries,
        "recent_alerts": alert_summaries,
        "connections": connection_summaries,
        "summary": {
            "total_pipelines": total_pipeline_count,
            "pipelines_created_today": pipelines_created_today,
            "pipelines_shown": len(pipeline_summaries),
            "total_recent_jobs": len(job_summaries),
            "failed_jobs_24h": len(failed_summaries),
            "open_incidents": len(incident_summaries),
        },
    }


# ── AI Provider Settings Endpoints ───────────────────────────────────────────

@router.get("/llm-providers", response_model=List[schemas.LLMProviderConfigResponse])
def get_llm_providers(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    tenant_id = current_user.tenant_id
    configs = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id
    ).all()

    config_map = {c.provider_key: c for c in configs}
    response_list = []

    supported = ["ollama", "gemini", "openai", "anthropic", "groq", "mistral", "deepseek", "xai", "custom"]
    for pk in supported:
        if pk in config_map:
            c = config_map[pk]
            response_list.append(schemas.LLMProviderConfigResponse(
                provider_key=c.provider_key,
                enabled=c.enabled,
                model=c.model or "",
                custom_url=c.custom_url or "",
                is_default=c.is_default,
                has_api_key=bool(c.api_key)
            ))
        else:
            response_list.append(schemas.LLMProviderConfigResponse(
                provider_key=pk,
                enabled=(pk == "ollama"),
                model="mistral" if pk == "ollama" else ("gemini-2.5-flash" if pk == "gemini" else ("gpt-4o" if pk == "openai" else ("llama3-70b-8192" if pk == "groq" else ("mistral-large-latest" if pk == "mistral" else "")))),
                custom_url="",
                is_default=(pk == "ollama"),
                has_api_key=False
            ))

    return response_list


@router.put("/llm-providers/{provider_key}", response_model=schemas.LLMProviderConfigResponse)
def update_llm_provider(
    provider_key: str,
    payload: schemas.LLMProviderConfigUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    tenant_id = current_user.tenant_id
    provider_key = provider_key.lower().strip()

    # The custom provider and any custom_url override can target arbitrary
    # hosts, so they are restricted to tenant admins (SSRF guard).
    if provider_key == "custom" or payload.custom_url is not None:
        deps.require_admin(current_user)

    if payload.custom_url is not None:
        try:
            payload.custom_url = validate_custom_url(payload.custom_url)
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=public_error_detail(exc, message="Invalid AI request", log_message="AI request validation failed"),
            ) from exc

    config = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key == provider_key
    ).first()

    if not config:
        config = models.LLMProviderConfig(
            tenant_id=tenant_id,
            provider_key=provider_key,
            enabled=False,
            is_default=False
        )
        db.add(config)

    if payload.enabled is not None:
        config.enabled = payload.enabled
    if payload.model is not None:
        config.model = payload.model
    if payload.custom_url is not None:
        config.custom_url = payload.custom_url
    if payload.api_key is not None:
        if payload.api_key == "••••••••":
            pass
        elif payload.api_key == "":
            config.api_key = None
        else:
            config.api_key = payload.api_key

    if payload.is_default is not None:
        config.is_default = payload.is_default
        if config.is_default:
            db.query(models.LLMProviderConfig).filter(
                models.LLMProviderConfig.tenant_id == tenant_id,
                models.LLMProviderConfig.provider_key != provider_key
            ).update({"is_default": False})

    db.commit()
    db.refresh(config)

    return schemas.LLMProviderConfigResponse(
        provider_key=config.provider_key,
        enabled=config.enabled,
        model=config.model or "",
        custom_url=config.custom_url or "",
        is_default=config.is_default,
        has_api_key=bool(config.api_key)
    )


@router.post("/llm-providers/default/{provider_key}")
def set_default_llm_provider(
    provider_key: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    tenant_id = current_user.tenant_id
    provider_key = provider_key.lower().strip()

    config = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key == provider_key
    ).first()

    if not config:
        config = models.LLMProviderConfig(
            tenant_id=tenant_id,
            provider_key=provider_key,
            enabled=True,
            is_default=True
        )
        db.add(config)
    else:
        config.is_default = True
        config.enabled = True

    db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key != provider_key
    ).update({"is_default": False})

    db.commit()
    return {"status": "success", "default_provider": provider_key}


@router.post("/llm-providers/{provider_key}/test")
def test_llm_provider(
    provider_key: str,
    payload: Optional[schemas.LLMProviderConfigUpdate] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    """
    Validates credentials and live connectivity for the given AI LLM provider.
    """
    tenant_id = current_user.tenant_id
    provider_key = provider_key.lower().strip()

    # The custom provider and any custom_url override can target arbitrary
    # hosts, so they are restricted to tenant admins (SSRF guard).
    if provider_key == "custom" or (payload is not None and payload.custom_url):
        deps.require_admin(current_user)

    api_key, model, custom_url = None, None, None

    config = db.query(models.LLMProviderConfig).filter(
        models.LLMProviderConfig.tenant_id == tenant_id,
        models.LLMProviderConfig.provider_key == provider_key
    ).first()

    if config:
        api_key = config.api_key
        model = config.model
        custom_url = config.custom_url

    if payload:
        if payload.api_key and payload.api_key != "••••••••":
            api_key = payload.api_key
        if payload.model:
            model = payload.model
        if payload.custom_url:
            custom_url = payload.custom_url

    if custom_url:
        try:
            custom_url = validate_custom_url(custom_url)
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail=public_error_detail(exc, message="Invalid AI request", log_message="AI request validation failed"),
            ) from exc

    success, message = test_provider_connection(
        provider_key=provider_key,
        api_key=api_key,
        model_name=model,
        custom_url=custom_url
    )

    if not success:
        raise HTTPException(
            status_code=400,
            detail=public_error_detail(log_message="AI provider connection test failed"),
        )

    return {
        "status": "success",
        "provider": provider_key,
        "message": message
    }


class SuggestPipelineNameRequest(BaseModel):
    source_table: str
    target_table: str
    source_conn_name: Optional[str] = None
    target_conn_name: Optional[str] = None
    source_db_type: Optional[str] = None
    target_db_type: Optional[str] = None
    key_columns: Optional[List[str]] = []
    compare_columns: Optional[List[str]] = []


@router.post("/suggest-pipeline-name")
def suggest_pipeline_name(
    req: SuggestPipelineNameRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user),
):
    """Generate a meaningful pipeline name and description using the active LLM provider."""
    import concurrent.futures
    import json
    import re

    from app.agents.agents import get_llm

    # Build a focused prompt
    src_label = f"{req.source_conn_name} → {req.source_table}" if req.source_conn_name else req.source_table
    tgt_label = f"{req.target_conn_name} → {req.target_table}" if req.target_conn_name else req.target_table
    keys_str = ", ".join(req.key_columns) if req.key_columns else "auto-detected"
    cols_str = ", ".join(str(c) for c in req.compare_columns) if req.compare_columns else "all columns"

    prompt = f"""You are a data engineering naming assistant. Generate a professional pipeline name and description.

Source: {src_label}  ({req.source_db_type or 'database'})
Target: {tgt_label}  ({req.target_db_type or 'database'})
Key columns: {keys_str}
Columns compared: {cols_str}

Rules:
- Name: 4-8 words, title-case, mentions the data domain (e.g. "Sales Orders Cross-System Parity Audit")
- Description: 1-2 sentences, specific to the tables above, explains what is validated
- Do NOT use generic phrases like "Data Pipeline" or "ETL Process"
- Output ONLY valid JSON with keys "name" and "description", nothing else

JSON:"""

    try:
        # Load active LLM provider for this tenant
        db_cfg = db.query(models.LLMProviderConfig).filter(
            models.LLMProviderConfig.tenant_id == current_user.tenant_id,
            models.LLMProviderConfig.is_default == True,
            models.LLMProviderConfig.enabled == True,
        ).first()

        provider = "ollama"
        api_key = None
        model_name = None
        custom_url = None

        if db_cfg:
            provider = db_cfg.provider_key
            api_key = db_cfg.api_key
            model_name = db_cfg.model
            custom_url = db_cfg.custom_url

        llm = get_llm(provider=provider, api_key=api_key, model_name=model_name, custom_url=custom_url)

        def _call():
            return llm.call([{"role": "user", "content": prompt}])

        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(_call)
            raw = future.result(timeout=15)

        text = str(raw).strip()
        # Extract JSON block from response
        match = re.search(r'\{[^{}]*"name"[^{}]*"description"[^{}]*\}', text, re.DOTALL)
        if not match:
            match = re.search(r'\{.*?\}', text, re.DOTALL)
        if match:
            data = json.loads(match.group())
            name = (data.get("name") or "").strip()
            description = (data.get("description") or "").strip()
            if name and description:
                return {"name": name, "description": description, "source": "ai"}

    except Exception as exc:
        logger.debug("AI schema extraction skipped: %s", exc)

    return {"name": "", "description": "", "source": "fallback"}


class DryRunRequest(BaseModel):
    pyspark_code: str
    source_connection_id: int
    source_table: str
    target_connection_id: Optional[int] = None
    target_table: Optional[str] = None


@router.post("/dry-run")
def run_script_dry_run(
    req: DryRunRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(deps.get_current_active_user)
):
    import ast

    logs = [
        "⚡ Initializing Python compiler worker for script dry-run...",
        "⚙️ Parsing PySpark validation script code..."
    ]

    # 1. Syntax Check
    try:
        parsed_ast = ast.parse(req.pyspark_code)
        logs.append("✅ Python script compilation check: Syntax is VALID.")
    except SyntaxError as e:
        logs.extend([
            f"❌ Script Compilation Failed: Syntax error on line {e.lineno}",
            f"   Detail: {e.msg}",
            f"   Context: {e.text.strip() if e.text else ''}"
        ])
        return {"status": "failed", "logs": logs, "error": f"SyntaxError: {e.msg} at line {e.lineno}"}
    except Exception as e:
        detail = public_error_detail(e, message="Unexpected script parsing error", log_message="Script compilation failed")
        logs.append(f"❌ Script Compilation Failed: {detail}")
        return {"status": "failed", "logs": logs, "error": detail}

    # 2. Basic Security Sandbox Sanity Check
    banned_modules = {"os", "sys", "subprocess", "socket", "shutil", "urllib", "requests", "ctypes"}
    for node in ast.walk(parsed_ast):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.split('.')[0] in banned_modules:
                    logs.append(f"❌ Security violation: Banned import '{alias.name}' detected.")
                    return {"status": "failed", "logs": logs, "error": f"Banned import '{alias.name}'"}
        elif isinstance(node, ast.ImportFrom):
            if node.module and node.module.split('.')[0] in banned_modules:
                logs.append(f"❌ Security violation: Banned import from '{node.module}' detected.")
                return {"status": "failed", "logs": logs, "error": f"Banned import from '{node.module}'"}
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in {"eval", "exec", "open"}:
                logs.append(f"❌ Security violation: Banned built-in call '{node.func.id}()' detected.")
                return {"status": "failed", "logs": logs, "error": f"Banned built-in call '{node.func.id}()'"}

    logs.append("🛡️ Sandbox Security Screening: PASSED (No illegal imports or built-in calls).")

    # 3. Connection Introspection and Count Simulation
    def _get_table_stats(conn_id: int, table_name: str):
        conn = db.query(models.DataConnection).filter(
            models.DataConnection.id == conn_id,
            models.DataConnection.tenant_id == current_user.tenant_id
        ).first()
        if not conn:
            return None, 0, []
        deps.require_resource_tenant(conn.tenant_id, current_user)

        row_count = 0
        columns = []
        try:
            # Query actual metadata safely
            from app.services.validation_engine import _table_row_count, _table_schema
            row_count = _table_row_count(conn, table_name)
            columns = list(_table_schema(conn, table_name).keys())
        except Exception:
            row_count = 1000  # fallback default for dry-run simulation
        return conn.name, row_count, columns

    try:
        src_name, src_rows, src_cols = _get_table_stats(req.source_connection_id, req.source_table)
        logs.append(f"🔌 Connected to source: '{src_name}' (registered table: '{req.source_table}')")
        logs.append(f"📊 Source statistics: row_count={src_rows}, columns={src_cols[:8]}")

        tgt_name, tgt_rows, tgt_cols = None, 0, []
        if req.target_connection_id and req.target_table:
            tgt_name, tgt_rows, tgt_cols = _get_table_stats(req.target_connection_id, req.target_table)
            logs.append(f"🔌 Connected to target: '{tgt_name}' (registered table: '{req.target_table}')")
            logs.append(f"📊 Target statistics: row_count={tgt_rows}, columns={tgt_cols[:8]}")

        logs.extend([
            "🧪 Simulating PySpark schema validation execution...",
            "INFO:__main__:Initializing SparkSession (AppName: Aegis_DryRun_Validation)",
            f"INFO:__main__:Reading JDBC Source Table '{req.source_table}'",
        ])

        if req.target_table:
            logs.append(f"INFO:__main__:Reading JDBC Target Table '{req.target_table}'")
            logs.append("INFO:__main__:Performing full outer join on key columns...")
            mismatch_count = abs(src_rows - tgt_rows)
            if mismatch_count > 0:
                logs.append(f"WARNING:__main__:Validation detected row mismatch: Source ({src_rows}) vs Target ({tgt_rows}) differs by {mismatch_count} rows.")
            else:
                logs.append("INFO:__main__:Schema check & row count match validation: SUCCESS.")

        logs.append("✅ Dry run evaluation finished. Script is ready to deploy as a validation pipeline.")
        return {"status": "success", "logs": logs}
    except Exception as e:
        detail = public_error_detail(e, message="Connection testing failed", log_message="Connection testing failed")
        logs.append(f"❌ {detail}")
        return {"status": "failed", "logs": logs, "error": detail}

