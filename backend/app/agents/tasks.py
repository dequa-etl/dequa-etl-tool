try:
    from crewai import Task
    HAS_CREWAI = True
except ImportError:
    Task = None
    HAS_CREWAI = False

from .agents import (
    create_test_generation_agent,
    create_root_cause_analyzer_agent,
    create_general_assistant_agent,
    create_data_validator_agent,
    create_schema_mapper_agent,
    create_data_test_advisor_agent
)

def task_generate_pyspark_script(source_details: dict, target_details: dict, requirements: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Task:
    if not HAS_CREWAI:
        raise RuntimeError("crewai not installed - cannot create task")

    agent = create_test_generation_agent(provider, api_key, model_name, custom_url)
    return Task(
        description=(
            f"Generate a PySpark script to validate data between these two sources.\n\n"
            f"Source Connection:\n{source_details}\n\n"
            f"Target Connection:\n{target_details}\n\n"
            f"Business Requirements:\n{requirements}\n\n"
            "The output must be ONLY a valid, runnable PySpark script. Do not include excessive chatter."
        ),
        expected_output="A clean, optimized PySpark python script.",
        agent=agent
    )

def task_analyze_failure(error_logs: str, pipeline_context: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Task:
    agent = create_root_cause_analyzer_agent(provider, api_key, model_name, custom_url)
    return Task(
        description=(
            f"Analyze the following failed ETL validation run.\n\n"
            f"Context:\n{pipeline_context}\n\n"
            f"Error Logs:\n{error_logs}\n\n"
            "You MUST structure your analysis into exactly four sections with the following markdown headers:\n\n"
            "1. ### AI Root Cause Diagnosis\n"
            "A technical breakdown of the infrastructure, schema, or value level issues that caused the failure.\n\n"
            "2. ### Plain English Explanation\n"
            "A clear, user-friendly summary explaining what went wrong in non-technical terms, explaining the anomaly counts, columns, and why they matter.\n\n"
            "3. ### Isolated Mismatched Data Records\n"
            "If the logs indicate any 'Mismatch ID' or specific row/column mismatches and missing values, extract them and display them in a clear markdown table here. Otherwise, state 'No specific records were isolated.'\n\n"
            "4. ### AI-Suggested Fix Actions\n"
            "Suggest actionable steps to fix or investigate the issue. You MUST provide exact, copyable SQL query templates (wrapped in ```sql code blocks) targeting the specific tables, keys, and drifted columns identified in the Context to help the developer query or repair the database."
        ),
        expected_output="A structured markdown report with sections: AI Root Cause Diagnosis, Plain English Explanation, Isolated Mismatched Data Records, and AI-Suggested Fix Actions containing copyable SQL code blocks.",
        agent=agent
    )


def task_general_assistant(query: str, context_details: dict, provider: str = None, custom_agent = None, api_key: str = None, model_name: str = None, custom_url: str = None, stream: bool = False) -> Task:
    agent = custom_agent or create_general_assistant_agent(provider, api_key, model_name, custom_url, stream=stream)

    # Extract the actual user question from the enriched query (which may contain [LIVE SYSTEM CONTEXT] preamble)
    import re as _re
    user_question_match = _re.search(r'User question:\s*(.*)', query, _re.DOTALL)
    actual_question = user_question_match.group(1).strip() if user_question_match else query.strip()

    # Separate the live context block from the actual question for the prompt
    context_block = ""
    context_start = "[LIVE SYSTEM CONTEXT"
    context_end = "[END CONTEXT]"
    context_start_index = query.find(context_start)
    if context_start_index >= 0:
        context_end_index = query.find(context_end, context_start_index + len(context_start))
        if context_end_index >= 0:
            context_text = query[context_start_index:context_end_index + len(context_end)]
            context_block = f"\nLive workspace context (use ONLY if the question asks about their specific pipelines, jobs, or incidents):\n{context_text}\n"

    # Build conversation history block if the frontend passed it in context_details
    history_block = ""
    conv_history = context_details.get('conversation_history') if context_details else None
    if conv_history and isinstance(conv_history, list) and len(conv_history) > 0:
        formatted_lines = []
        for turn in conv_history:
            role_label = "User" if turn.get('role') == 'user' else "Dequa AI"
            formatted_lines.append(f"  {role_label}: {turn.get('content', '')}")
        history_block = (
            "\nConversation history (use this to understand short follow-up replies like 'yes', 'why?', 'elaborate'):\n"
            + "\n".join(formatted_lines)
            + "\n"
        )
    # Strip conversation_history from context_details to avoid noise in the workspace state printout
    clean_context = {k: v for k, v in (context_details or {}).items() if k != 'conversation_history'}

    return Task(
        description=(
            "You are Dequa ETL AI Assistant, a friendly and helpful virtual companion inside the Dequa ETL SaaS platform. "
            "Your job is to answer questions about the system, explain how things work, and help users understand their "
            "data connections, tables, and validation history.\n\n"
            f"Workspace state (connections, tables, columns):\n{clean_context}\n"
            f"{history_block}"
            f"{context_block}\n"
            "IMPORTANT RULES:\n"
            "1. Answer the user's ACTUAL QUESTION directly and concisely — use conversation history for context if needed.\n"
            "2. For general knowledge questions (e.g. 'What is ETL?', 'Explain X', 'How does Y work?'), "
            "answer them directly — do NOT recite or dump the live context data in your response.\n"
            "3. Only reference pipelines, jobs, or incidents from the live context when the user "
            "explicitly asks about THEIR specific data (e.g. 'show my pipelines', 'what failed?').\n"
            "4. If they ask 'who are you', introduce yourself as Dequa AI Assistant.\n"
            "5. Do NOT output Python code blocks unless the user explicitly asks for code.\n"
            "6. CRITICAL — You are a CHAT assistant only. You CANNOT generate scripts, run validations, "
            "deploy pipelines, add checks to any plan, or execute any action. If the user asks you to "
            "run/generate/check/validate/deploy something, do NOT claim you have done it. Instead, "
            "tell them to use the prompt box to trigger code generation (e.g. 'Type your request in "
            "the chat input and the Code Generator agent will create the script for you.').\n"
            "7. Never say phrases like 'I have added', 'I have generated', 'I have created', "
            "'I have deployed', 'check has been added to your plan', or any similar claim of taking action.\n\n"
            f"User Active Query: '{actual_question}'"
        ),
        expected_output="A helpful, conversational markdown-formatted response that directly answers the user's question.",
        agent=agent
    )


def task_validate_data_samples(
    source_sample: list,
    target_sample: list,
    key_cols: list,
    compare_cols: list,
    provider: str = None,
    custom_agent = None,
    api_key: str = None,
    model_name: str = None,
    custom_url: str = None
) -> Task:
    agent = custom_agent or create_data_validator_agent(provider, api_key, model_name, custom_url)
    return Task(
        description=(
            f"Analyze and reconcile the following two datasets side-by-side to identify anomalies, value discrepancies, nulls, duplicates, or formatting issues.\n\n"
            f"Source Dataset Sample:\n{source_sample}\n\n"
            f"Target Dataset Sample:\n{target_sample}\n\n"
            f"Join/Key Columns: {key_cols}\n"
            f"Compared Columns: {compare_cols}\n\n"
            "Steps:\n"
            "1. Match records between Source and Target using the Join Keys.\n"
            "2. Identify orphan records (exist in Source but not Target, or Target but not Source).\n"
            "3. For matched records, compare values in all Compared Columns and note any value mismatches or format discrepancies.\n"
            "4. Analyze the anomalies and write a structured markdown report. "
            "Highlight discrepancies in a clear markdown comparison table under the section '### AI Data Validation Report'."
        ),
        expected_output="A markdown-formatted comparative analysis report with a clear comparison table and summary of anomalies.",
        agent=agent
    )


def task_suggest_column_mappings(source_columns: list, target_columns: list, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Task:
    """
    Task to analyze source and target columns and output a paired JSON mapping array.
    """
    agent = create_schema_mapper_agent(provider, api_key, model_name, custom_url)
    return Task(
        description=(
            f"Analyze the following lists of Source Columns and Target Columns.\n\n"
            f"Source Columns:\n{source_columns}\n\n"
            f"Target Columns:\n{target_columns}\n\n"
            "Pair them semantically to facilitate database replication/validation.\n"
            "Identify which columns are primary keys (or unique identifiers) and set them as is_key=True.\n"
            "Output your response strictly as a raw JSON list containing mapping objects, with NO surrounding chat or code block delimiters. "
            "Expected format:\n"
            "[\n"
            "  {\n"
            "    \"source\": \"source_col_name\",\n"
            "    \"target\": \"target_col_name\",\n"
            "    \"confidence\": 0.95,\n"
            "    \"is_key\": false,\n"
            "    \"reason\": \"Explanation of the semantic match\"\n"
            "  }\n"
            "]\n"
        ),
        expected_output="A raw JSON array of column mapping objects.",
        agent=agent
    )


def task_suggest_validation_rules(profile_json: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Task:
    """
    Phase 10 (AT2): Task to propose validation rules from a table profile.
    """
    agent = create_data_test_advisor_agent(provider, api_key, model_name, custom_url)
    return Task(
        description=(
            f"You are given a statistical profile of a database table as JSON:\n\n{profile_json}\n\n"
            "Propose data quality validation rules for this table. Only propose rules the statistics "
            "clearly support (e.g. not_null only when the column has 0% nulls over a meaningful sample).\n"
            "Allowed rule types: not_null, unique, min_value, max_value, regex, freshness.\n"
            "Output your response strictly as a raw JSON list with NO surrounding chat or code block "
            "delimiters. Expected format:\n"
            "[\n"
            "  {\n"
            "    \"column\": \"col_name\",\n"
            "    \"rule\": \"not_null\",\n"
            "    \"value\": null,\n"
            "    \"reason\": \"Why this rule is justified by the profile\",\n"
            "    \"confidence\": 0.9\n"
            "  }\n"
            "]\n"
            "For min_value/max_value the value is a number; for regex the value is the pattern string; "
            "for freshness the value is the max age in hours."
        ),
        expected_output="A raw JSON array of validation rule objects.",
        agent=agent
    )


def task_compile_nl_rule(requirement: str, columns: list, table_name: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Task:
    """
    Phase 10 (AT3): Task to compile a natural-language requirement into one validation rule.
    """
    agent = create_data_test_advisor_agent(provider, api_key, model_name, custom_url)
    return Task(
        description=(
            f"Convert this plain-English data quality requirement into exactly ONE machine-readable "
            f"validation rule.\n\n"
            f"Requirement: \"{requirement}\"\n"
            f"Table: {table_name}\n"
            f"Available columns: {columns}\n\n"
            "Allowed rule types: not_null, unique, min_value, max_value, regex, freshness, custom_sql.\n"
            "Prefer the simplest rule type that satisfies the requirement; use custom_sql only when no "
            "simple type fits. For custom_sql, the SQL must be a SELECT COUNT(1) of VIOLATING rows and "
            "may use {table} as a placeholder for the table name.\n"
            "Output strictly ONE raw JSON object with NO surrounding chat or code block delimiters:\n"
            "{\n"
            "  \"column\": \"col_name\",\n"
            "  \"rule\": \"min_value\",\n"
            "  \"value\": 0,\n"
            "  \"sql\": null,\n"
            "  \"threshold\": 0,\n"
            "  \"reason\": \"How this rule maps to the requirement\",\n"
            "  \"confidence\": 0.9\n"
            "}\n"
        ),
        expected_output="A single raw JSON validation rule object.",
        agent=agent
    )
