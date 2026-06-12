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


def create_data_validator_agent(provider: str = None) -> Agent:
    """
    Agent responsible for analyzing data anomalies and validating data samples.
    """
    model = get_llm(provider)
    return Agent(
        role="AI Data Quality and Validation Specialist",
        goal="Analyze source and target datasets to identify data mismatches, format drift, null values, and anomalies.",
        backstory=(
            "You are a meticulous Data Quality QA Specialist. Your job is to look at sample records "
            "from a source data table and a target data table and write a detailed audit report "
            "identifying value mismatches, duplicate keys, null values, or formatting anomalies."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )


def build_custom_crewai_agent(custom_agent_model, provider: str = None) -> Agent:
    """
    Build a dynamic CrewAI Agent on-the-fly using properties from a custom agent model instance.
    """
    llm_provider = provider or custom_agent_model.llm_provider
    
    if custom_agent_model.model_name:
        llm_provider_lower = llm_provider.lower()
        if llm_provider_lower == "openai":
            model = LLM(
                model=custom_agent_model.model_name,
                api_key=settings.OPENAI_API_KEY,
            )
        elif llm_provider_lower == "gemini":
            model = LLM(
                model=f"gemini/{custom_agent_model.model_name}",
                api_key=settings.GEMINI_API_KEY,
            )
        else:
            model = LLM(
                model=f"ollama/{custom_agent_model.model_name}",
                api_base=f"{settings.OLLAMA_BASE_URL}/v1",
                api_key="NA",
            )
    else:
        model = get_llm(llm_provider)

    return Agent(
        role=custom_agent_model.role,
        goal=custom_agent_model.goal,
        backstory=custom_agent_model.backstory,
        verbose=True,
        allow_delegation=False,
        llm=model
    )


def create_data_test_advisor_agent(provider: str = None) -> Agent:
    """
    Phase 10 (AT2/AT3): Agent that proposes data quality validation rules —
    either from a statistical table profile or from a natural-language request.
    """
    model = get_llm(provider)
    return Agent(
        role="Data Quality Test Advisor",
        goal="Propose precise, high-signal data validation rules (not_null, unique, min/max, regex, freshness, custom SQL) from table profiles or natural-language requirements.",
        backstory=(
            "You are a veteran data reliability engineer. Given column statistics or a plain-English "
            "requirement, you produce machine-readable validation rules that catch real data quality "
            "regressions without flooding teams with noisy false positives."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )


def create_schema_mapper_agent(provider: str = None) -> Agent:
    """
    Agent responsible for analyzing source and target columns to suggest optimal mappings.
    """
    model = get_llm(provider)
    return Agent(
        role="Database Schema Mapping Analyst",
        goal="Identify semantic pairings between source and target table columns to auto-map fields.",
        backstory=(
            "You are an expert database administrator and data warehouse analyst. "
            "You look at column names from a source system and a target system (like Snowflake, Postgres, Redshift, etc.) "
            "and suggest how they should be mapped, finding abbreviations, keys, and synonyms."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )






