from crewai import Task
from .agents import (
    create_test_generation_agent,
    create_root_cause_analyzer_agent,
    create_general_assistant_agent,
    create_data_validator_agent
)

def task_generate_pyspark_script(source_details: dict, target_details: dict, requirements: str, provider: str = None) -> Task:
    agent = create_test_generation_agent(provider)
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

def task_analyze_failure(error_logs: str, pipeline_context: str, provider: str = None) -> Task:
    agent = create_root_cause_analyzer_agent(provider)
    return Task(
        description=(
            f"Analyze the following failed ETL validation run.\n\n"
            f"Context:\n{pipeline_context}\n\n"
            f"Error Logs:\n{error_logs}\n\n"
            "Identify the root cause of the failure and suggest an actionable fix.\n"
            "CRITICAL: If the logs indicate any 'Mismatch ID' or specific row/column mismatches and missing values, "
            "you MUST extract them and display them in a clear markdown table under a '### Isolated Mismatched Data Records' section "
            "so the developer knows exactly which records broke."
        ),
        expected_output="A markdown-formatted Root Cause Analysis report including a structured table of specific mismatched and orphan rows.",
        agent=agent
    )


def task_general_assistant(query: str, context_details: dict, provider: str = None, custom_agent = None) -> Task:
    agent = custom_agent or create_general_assistant_agent(provider)
    return Task(
        description=(
            f"The user has asked a general or conversational question: '{query}'.\n\n"
            f"Here is the context of their current workspace state (connections, tables, columns, etc.):\n{context_details}\n\n"
            "Formulate a helpful, friendly, and precise markdown response. "
            "If they ask about active connections, tables, or columns, summarize the provided context contextually. "
            "If they ask generic questions (e.g. 'who are you'), introduce yourself as Aegis AI Assistant and explain what you do. "
            "Do NOT output code blocks of python script unless they explicitly asked you to write code."
        ),
        expected_output="A helpful, conversational markdown-formatted response.",
        agent=agent
    )


def task_validate_data_samples(
    source_sample: list,
    target_sample: list,
    key_cols: list,
    compare_cols: list,
    provider: str = None,
    custom_agent = None
) -> Task:
    agent = custom_agent or create_data_validator_agent(provider)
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
