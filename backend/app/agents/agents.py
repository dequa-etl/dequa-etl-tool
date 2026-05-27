from crewai import Agent, LLM
from app.core.config import settings

def get_llm(provider: str = None) -> LLM:
    """
    Returns a configured crewai.LLM object for the chosen provider.
    Thread-safe: no global os.environ mutation.
    """
    llm_provider = provider.lower() if provider else settings.LLM_PROVIDER.lower()

    if llm_provider == "openai":
        return LLM(
            model=settings.OPENAI_MODEL_NAME,
            api_key=settings.OPENAI_API_KEY,
        )
    elif llm_provider == "gemini":
        return LLM(
            model=f"gemini/{settings.GEMINI_MODEL_NAME}",
            api_key=settings.GEMINI_API_KEY,
        )
    else:
        return LLM(
            model=f"ollama/{settings.OLLAMA_MODEL_NAME}",
            api_base=f"{settings.OLLAMA_BASE_URL}/v1",
            api_key="NA",
        )

def create_test_generation_agent(provider: str = None) -> Agent:
    """
    Agent responsible for generating the PySpark reconciliation code.
    """
    model = get_llm(provider)
    return Agent(
        role="PySpark Test Generation Specialist",
        goal="Generate highly optimized PySpark scripts to reconcile heterogeneous data sources.",
        backstory=(
            "You are an elite Data Engineer specializing in Apache Spark. "
            "Your job is to look at the schema of a Bronze data source and a Gold data source "
            "and write the exact PySpark code needed to perform a data reconciliation."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )

def create_root_cause_analyzer_agent(provider: str = None) -> Agent:
    """
    Agent responsible for diagnosing pipeline failures.
    """
    model = get_llm(provider)
    return Agent(
        role="Root Cause Analysis Expert",
        goal="Analyze failed PySpark job logs and data discrepancies to determine why an ETL pipeline broke.",
        backstory=(
            "You are a Senior Data Quality Engineer. You analyze logs to explain exactly "
            "what went wrong and how the Data Engineering team can fix it."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )


def create_general_assistant_agent(provider: str = None) -> Agent:
    """
    Agent responsible for general conversational queries and guidance.
    """
    model = get_llm(provider)
    return Agent(
        role="Aegis ETL AI Assistant",
        goal="Provide helpful, conversational responses about Aegis ETL validation, data connections, schemas, pipeline status, and answer common questions like 'who are you'.",
        backstory=(
            "You are Aegis AI Assistant, a friendly and helpful virtual companion inside the Aegis ETL SaaS platform. "
            "Your job is to answer questions about the system, explain how things work, and help users understand their "
            "data connections, tables, and validation history without writing raw code unless specifically asked."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )



