try:
    from crewai import Crew, Process
    HAS_CREWAI = True
except ImportError:
    Crew = None
    Process = None
    HAS_CREWAI = False

from .tasks import (
    task_generate_pyspark_script, task_analyze_failure, task_general_assistant,
    task_validate_data_samples, task_suggest_validation_rules, task_compile_nl_rule
)

class ETLAgentCrew:
    """
    Orchestrates the CrewAI agents to perform specific ETL validation workflows.
    """
    def __init__(self):
        if not HAS_CREWAI:
            raise RuntimeError("crewai not installed. Install with: pip install crewai")
        pass

    def generate_test_script(self, source_details: dict, target_details: dict, requirements: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> str:
        if not HAS_CREWAI:
            return "crewai not installed - cannot generate test script. Install with: pip install crewai"
        
        task = task_generate_pyspark_script(source_details, target_details, requirements, provider, api_key, model_name, custom_url)
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        # Execute the AI generation
        result = crew.kickoff()
        return str(result)

    def analyze_root_cause(self, error_logs: str, pipeline_context: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> str:
        if not HAS_CREWAI:
            return "crewai not installed - cannot analyze root cause. Install with: pip install crewai"
        
        task = task_analyze_failure(error_logs, pipeline_context, provider, api_key, model_name, custom_url)

        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)

    def answer_general_query(self, query: str, context_details: dict, provider: str = None, custom_agent = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> str:
        task = task_general_assistant(query, context_details, provider, custom_agent, api_key, model_name, custom_url)

        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)

    def build_general_query_crew(self, query: str, context_details: dict, provider: str = None, custom_agent = None, api_key: str = None, model_name: str = None, custom_url: str = None, stream: bool = False):
        """
        Builds (but does not kick off) the crew for a general query. Callers that
        want to stream tokens can grab the returned task's `.agent` and register a
        crewai LLMStreamChunkEvent listener filtered by that agent's identity
        *before* calling `crew.kickoff()`. Returns (crew, task).
        """
        task = task_general_assistant(query, context_details, provider, custom_agent, api_key, model_name, custom_url, stream=stream)
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        return crew, task

    def validate_data(self, source_sample: list, target_sample: list, key_cols: list, compare_cols: list, provider: str = None, custom_agent = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> str:
        task = task_validate_data_samples(source_sample, target_sample, key_cols, compare_cols, provider, custom_agent, api_key, model_name, custom_url)

        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)

    def suggest_validation_rules(self, profile_json: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> str:
        """Phase 10 (AT2): propose validation rules from a table profile."""
        task = task_suggest_validation_rules(profile_json, provider, api_key, model_name, custom_url)

        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)

    def compile_nl_rule(self, requirement: str, columns: list, table_name: str, provider: str = None, api_key: str = None, model_name: str = None, custom_url: str = None) -> str:
        """Phase 10 (AT3): compile a natural-language requirement into one rule."""
        task = task_compile_nl_rule(requirement, columns, table_name, provider, api_key, model_name, custom_url)

        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)



