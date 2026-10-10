try:
    from crewai import Agent, LLM
    HAS_CREWAI = True
except ImportError:
    Agent = LLM = None
    HAS_CREWAI = False

from app.core.config import settings
from app.services.model_eval_service import validate_custom_url

def get_llm(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None, stream: bool = False) -> LLM:
    """
    Returns a configured crewai.LLM object for the chosen provider.
    Thread-safe: no global os.environ mutation.
    When stream=True, the LLM emits LLMStreamChunkEvent on the crewai event bus
    as tokens arrive, instead of only returning the full text at the end.
    """
    if not HAS_CREWAI:
        raise RuntimeError("crewai not installed - cannot get LLM")

    # Re-validate at runtime (just before the LLM client consumes it) so a URL
    # that was safe when persisted / tested cannot be rebound to an internal
    # address later (DNS rebinding). Rejected: loopback/private/link-local/
    # metadata hosts. This is a single choke point for every crewai consumer.
    custom_url = validate_custom_url(custom_url)
    
    llm_provider = provider.lower() if provider else settings.LLM_PROVIDER.lower()

    # Determine overrides. Standard mask/empty key string is treated as None
    cred_api_key = api_key if (api_key and api_key != "••••••••") else None

    if llm_provider == "openai":
        use_api_key = cred_api_key if cred_api_key else settings.OPENAI_API_KEY
        use_model = model_name if model_name else settings.OPENAI_MODEL_NAME
        return LLM(
            model=use_model,
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "gemini":
        use_api_key = cred_api_key if cred_api_key else settings.GEMINI_API_KEY
        use_model = model_name if model_name else settings.GEMINI_MODEL_NAME
        if not use_model.startswith("gemini/"):
            use_model = f"gemini/{use_model}"
        return LLM(
            model=use_model,
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "groq":
        use_api_key = cred_api_key if cred_api_key else ""
        use_model = model_name if model_name else "llama3-70b-8192"
        if not use_model.startswith("openai/"):
            use_model = f"openai/{use_model}"
        return LLM(
            model=use_model,
            api_base="https://api.groq.com/openai/v1",
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "mistral":
        use_api_key = cred_api_key if cred_api_key else ""
        use_model = model_name if model_name else "mistral-large-latest"
        if not use_model.startswith("openai/"):
            use_model = f"openai/{use_model}"
        return LLM(
            model=use_model,
            api_base="https://api.mistral.ai/v1",
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "anthropic":
        # Anthropic Claude — litellm has native support via the anthropic/ prefix
        use_api_key = cred_api_key if cred_api_key else ""
        use_model = model_name if model_name else "claude-opus-4-8"
        if not use_model.startswith("anthropic/"):
            use_model = f"anthropic/{use_model}"
        return LLM(
            model=use_model,
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "deepseek":
        # DeepSeek — OpenAI-compatible endpoint
        use_api_key = cred_api_key if cred_api_key else ""
        use_model = model_name if model_name else "deepseek-chat"
        if not use_model.startswith("openai/"):
            use_model = f"openai/{use_model}"
        return LLM(
            model=use_model,
            api_base="https://api.deepseek.com/v1",
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "xai":
        # xAI Grok — OpenAI-compatible endpoint
        use_api_key = cred_api_key if cred_api_key else ""
        use_model = model_name if model_name else "grok-3"
        if not use_model.startswith("openai/"):
            use_model = f"openai/{use_model}"
        return LLM(
            model=use_model,
            api_base="https://api.x.ai/v1",
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    elif llm_provider == "custom":
        use_api_key = cred_api_key if cred_api_key else "NA"
        use_model = model_name if model_name else ""
        use_url = custom_url if custom_url else ""
        if "/" not in use_model:
            use_model = f"openai/{use_model}"
        return LLM(
            model=use_model,
            api_base=use_url,
            base_url=use_url,
            api_key=use_api_key,
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )
    else: # ollama
        use_model = model_name if model_name else settings.OLLAMA_MODEL_NAME
        use_url = custom_url if custom_url else settings.OLLAMA_BASE_URL
        if not use_model.startswith("ollama/"):
            use_model = f"ollama/{use_model}"
        return LLM(
            model=use_model,
            api_base=use_url,
            base_url=use_url,
            api_key="NA",
            temperature=0.2,
            max_tokens=1024,
            stream=stream,
        )

def create_test_generation_agent(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Agent:
    """
    Agent responsible for generating the PySpark reconciliation code.
    """
    model = get_llm(provider, api_key, model_name, custom_url)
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

def create_root_cause_analyzer_agent(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Agent:
    """
    Agent responsible for diagnosing pipeline failures.
    """
    model = get_llm(provider, api_key, model_name, custom_url)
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


def create_general_assistant_agent(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None, stream: bool = False) -> Agent:
    """
    Agent responsible for general conversational queries and guidance.
    """
    model = get_llm(provider, api_key, model_name, custom_url, stream=stream)
    return Agent(
        role="Dequa ETL AI Assistant",
        goal="Provide helpful, conversational responses about Dequa ETL validation, data connections, schemas, pipeline status, and answer common questions like 'who are you'.",
        backstory=(
            "You are Dequa AI Assistant, a friendly and helpful virtual companion inside the Dequa ETL SaaS platform. "
            "Your job is to answer questions about the system, explain how things work, and help users understand their "
            "data connections, tables, and validation history without writing raw code unless specifically asked."
        ),
        verbose=True,
        allow_delegation=False,
        llm=model
    )


def create_data_validator_agent(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Agent:
    """
    Agent responsible for analyzing data anomalies and validating data samples.
    """
    model = get_llm(provider, api_key, model_name, custom_url)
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


def build_custom_crewai_agent(custom_agent_model, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Agent:
    """
    Build a dynamic CrewAI Agent on-the-fly using properties from a custom agent model instance.
    """
    llm_provider = provider or custom_agent_model.llm_provider
    llm_provider_lower = llm_provider.lower()
    
    use_model = custom_agent_model.model_name or model_name
    use_key = custom_agent_model.api_key if (custom_agent_model.api_key and custom_agent_model.api_key != "••••••••") else api_key
    use_url = custom_agent_model.custom_api_url or custom_url
    # Runtime SSRF guard for custom agent endpoints: DNS-rebinding proof check
    # just before the URL is handed to the LLM client.
    if use_url:
        use_url = validate_custom_url(use_url)
    
    if use_model:
        if llm_provider_lower == "openai":
            model = LLM(
                model=use_model,
                api_key=use_key or settings.OPENAI_API_KEY,
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "gemini":
            if not use_model.startswith("gemini/"):
                use_model = f"gemini/{use_model}"
            model = LLM(
                model=use_model,
                api_key=use_key or settings.GEMINI_API_KEY,
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "groq":
            if not use_model.startswith("openai/"):
                use_model = f"openai/{use_model}"
            model = LLM(
                model=use_model,
                api_base="https://api.groq.com/openai/v1",
                base_url="https://api.groq.com/openai/v1",
                api_key=use_key or "",
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "mistral":
            if not use_model.startswith("openai/"):
                use_model = f"openai/{use_model}"
            model = LLM(
                model=use_model,
                api_base="https://api.mistral.ai/v1",
                base_url="https://api.mistral.ai/v1",
                api_key=use_key or "",
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "anthropic":
            if not use_model.startswith("anthropic/"):
                use_model = f"anthropic/{use_model}"
            model = LLM(
                model=use_model,
                api_key=use_key or "",
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "deepseek":
            if not use_model.startswith("openai/"):
                use_model = f"openai/{use_model}"
            model = LLM(
                model=use_model,
                api_base="https://api.deepseek.com/v1",
                base_url="https://api.deepseek.com/v1",
                api_key=use_key or "",
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "xai":
            if not use_model.startswith("openai/"):
                use_model = f"openai/{use_model}"
            model = LLM(
                model=use_model,
                api_base="https://api.x.ai/v1",
                base_url="https://api.x.ai/v1",
                api_key=use_key or "",
                temperature=0.2,
                max_tokens=1024,
            )
        elif llm_provider_lower == "custom":
            if "/" not in use_model:
                use_model = f"openai/{use_model}"
            model = LLM(
                model=use_model,
                api_base=use_url,
                base_url=use_url,
                api_key=use_key or "NA",
                temperature=0.2,
                max_tokens=1024,
            )
        else: # ollama
            if not use_model.startswith("ollama/"):
                use_model = f"ollama/{use_model}"
            resolved_url = use_url if use_url else settings.OLLAMA_BASE_URL
            model = LLM(
                model=use_model,
                api_base=resolved_url,
                base_url=resolved_url,
                api_key="NA",
                temperature=0.2,
                max_tokens=1024,
            )
    else:
        model = get_llm(llm_provider, api_key=use_key, model_name=model_name, custom_url=use_url)

    return Agent(
        role=custom_agent_model.role,
        goal=custom_agent_model.goal,
        backstory=custom_agent_model.backstory,
        verbose=True,
        allow_delegation=False,
        llm=model
    )


def create_data_test_advisor_agent(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Agent:
    """
    Phase 10 (AT2/AT3): Agent that proposes data quality validation rules —
    either from a statistical table profile or from a natural-language request.
    """
    model = get_llm(provider, api_key, model_name, custom_url)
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


def create_schema_mapper_agent(provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> Agent:
    """
    Agent responsible for analyzing source and target columns to suggest optimal mappings.
    """
    model = get_llm(provider, api_key, model_name, custom_url)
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






