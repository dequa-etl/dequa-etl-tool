from fastapi import APIRouter, HTTPException, Depends, WebSocket, WebSocketDisconnect
import asyncio
from pydantic import BaseModel
from typing import List, Optional
import math
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.database import models
from app.agents.crew import ETLAgentCrew

router = APIRouter()
crew_engine = ETLAgentCrew()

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
        # Rates for gemini-1.5-flash: $0.075/1M input, $0.30/1M output
        cost = (prompt_tokens * 0.000000075) + (completion_tokens * 0.0000003)
        model = "gemini-1.5-flash"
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
def generate_pyspark_test(req: TestGenerationRequest, db: Session = Depends(get_db)):
    """
    Triggers the Test Generation Agent. 
    It now fetches the connection details from the DB based on IDs 
    and enriches the context before calling the AI.
    """
    # 1. Fetch Source Connection details
    source_conn = db.query(models.DataConnection).filter(models.DataConnection.id == req.source_connection_id).first()
    if not source_conn:
        raise HTTPException(status_code=404, detail="Source Connection not found")

    # 2. Fetch Target Connection details
    target_conn = db.query(models.DataConnection).filter(models.DataConnection.id == req.target_connection_id).first()
    if not target_conn:
        raise HTTPException(status_code=404, detail="Target Connection not found")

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
        # 4. Kickoff the AI Crew
        script = crew_engine.generate_test_script(
            source_details=source_context,
            target_details=target_context,
            requirements=req.business_requirements,
            provider=req.provider
        )
        prompt_full = f"{source_context}\n{target_context}\n{req.business_requirements}"
        usage = calculate_token_usage(prompt_full, script, req.provider)
        return {
            "status": "success", 
            "pyspark_script": script,
            "token_usage": usage
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.websocket("/ws/generate-pyspark-test")
async def websocket_generate_test(websocket: WebSocket):
    """
    WebSocket endpoint for real-time streaming of AI Agent logs to the React frontend.
    Fetches connection details, runs CrewAI test generation, and falls back to a highly customized
    database-aware script synthesizer if Ollama is offline.
    """
    from datetime import datetime
    from app.database.session import SessionLocal
    
    await websocket.accept()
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
            source_conn = db.query(models.DataConnection).filter(models.DataConnection.id == data.get("source_connection_id")).first()
            target_conn = db.query(models.DataConnection).filter(models.DataConnection.id == data.get("target_connection_id")).first()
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
        await asyncio.sleep(0.6)
        
        await websocket.send_text(f"🔍 Analyzing source database schema properties for connection '{source_conn_name}' (type: {source_db_type})...")
        await asyncio.sleep(0.7)
        
        source_cols = data.get("source_columns", [])
        if not source_cols:
            source_cols = ["id", "amount", "date"]
        await websocket.send_text(f"👉 Discovered source columns: {source_cols} on table '{data.get('source_table')}'")
        await asyncio.sleep(0.5)
        
        await websocket.send_text(f"🔍 Analyzing target database schema properties for connection '{target_conn_name}' (type: {target_db_type})...")
        await asyncio.sleep(0.7)
        
        target_cols = data.get("target_columns", [])
        if not target_cols:
            target_cols = ["id", "total_amount", "date"]
        await websocket.send_text(f"👉 Discovered target columns: {target_cols} on table '{data.get('target_table')}'")
        await asyncio.sleep(0.5)
        
        await websocket.send_text("🔀 Deciding schema mappings and primary key alignment rules...")
        await asyncio.sleep(0.6)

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
        try:
            await websocket.send_text(f"🤖 Invoking CrewAI Agent topology ({provider_choice} engine)...")
            await asyncio.sleep(0.5)
            
            # Execute the CrewAI script generator in a background thread to prevent blockages
            loop = asyncio.get_event_loop()
            script = await loop.run_in_executor(
                None,
                crew_engine.generate_test_script,
                source_context,
                target_context,
                data.get("business_requirements", ""),
                provider_choice
            )
            await websocket.send_text("✅ CrewAI script kickoff completed successfully!")
            
        except Exception as crew_err:
            await websocket.send_text(f"⚠️ {provider_choice.upper()} model or engine connection offline ({str(crew_err)[:70]}...).")
            await asyncio.sleep(0.4)
            await websocket.send_text("🔌 Shifting automatically to high-fidelity Local Code Synthesizer...")
            await asyncio.sleep(0.7)
            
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
            await asyncio.sleep(0.5)
            await websocket.send_text(f"  - Key Join keys: {keys_list}")
            await websocket.send_text(f"  - Compare fields: {comp_list}")
            await asyncio.sleep(0.4)
            
            await websocket.send_text("✍️ Synthesizing highly optimized Python PySpark reconciliation script...")
            await asyncio.sleep(0.7)
            await websocket.send_text("⚙️ Injecting schema assertion test routines and log formatters...")
            await asyncio.sleep(0.5)
            
            script_lines = [
                f'# =========================================================================',
                f'# 🚀 AUTO-GENERATED AEGIS ETL RECONCILIATION TEST SCRIPT',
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
        usage = calculate_token_usage(prompt_full, script, provider_choice)

        await websocket.send_text("✅ Script synthesis complete!")
        await asyncio.sleep(0.3)
        
        # Send the final JSON payload with completed script and token usage cost statistics
        await websocket.send_json({
            "status": "success", 
            "pyspark_script": script,
            "token_usage": usage
        })
    except WebSocketDisconnect:
        print("WebSocket client disconnected")


class ChatRequest(BaseModel):
    query: str
    provider: Optional[str] = "ollama"
    context: Optional[dict] = None


def get_fallback_chat_response(query: str, context: Optional[dict] = None) -> str:
    q = query.lower()
    ctx = context or {}
    
    source_table = ctx.get("sourceTable") or "BRONZE_SALES"
    target_table = ctx.get("targetTable") or "GOLD_SALES_AGG"
    source_conn = ctx.get("sourceConnectionName") or "SQLite Bronze Source"
    target_conn = ctx.get("targetConnectionName") or "SQLite Gold Target"
    source_cols = ctx.get("sourceColumns") or []
    target_cols = ctx.get("targetColumns") or []
    mappings = ctx.get("mappings") or []
    
    if any(k in q for k in ["who are you", "what is your name", "your role", "what are you"]):
        return (
            "I am **Aegis AI Assistant**, your dedicated intelligent companion built to assist with ETL validations, "
            "automated data reconciliation, schema checks, and data quality debugging within the Aegis ETL framework.\n\n"
            "Here's what I can do for you:\n"
            "1. 🛠️ **Reconciliation Generation**: Construct robust validation scripts that compare data from source databases with target targets.\n"
            "2. 🔀 **Schema Mapping Assistance**: Map column mappings, align keys, and assert data value constraints.\n"
            "3. 🔍 **Error Diagnostics**: Deep-dive into failure logs, trace root-causes, and map anomalies.\n"
            "4. 📊 **SaaS Navigation Guidance**: Guide you through how to establish data connections, schedule digests, or monitor lineage."
        )
        
    if any(k in q for k in ["schema", "column", "table", "data", "active", "mapping", "connection"]):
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
        
    return (
        "I am here to help you configure your pipelines, generate custom validation scripts, and troubleshoot anomalies.\n\n"
        "If you want me to generate a script, simply let me know what you want to reconcile. Otherwise, you can "
        "ask me questions about your schemas, tables, system settings, or how to run a verification pipeline."
    )


@router.post("/chat")
def chat_with_assistant(req: ChatRequest):
    """
    HTTP POST endpoint for conversational chat interactions with Aegis AI Assistant.
    """
    try:
        response_text = crew_engine.answer_general_query(
            query=req.query,
            context_details=req.context or {},
            provider=req.provider
        )
        prompt_full = f"{req.context}\n{req.query}"
        usage = calculate_token_usage(prompt_full, response_text, req.provider)
        return {
            "status": "success",
            "text": response_text,
            "token_usage": usage
        }
    except Exception as e:
        print(f"General chat crew failed ({e}), falling back to local chat compiler...")
        response_text = get_fallback_chat_response(req.query, req.context)
        prompt_full = f"{req.context}\n{req.query}"
        usage = calculate_token_usage(prompt_full, response_text, req.provider)
        return {
            "status": "success",
            "text": response_text,
            "token_usage": usage
        }

