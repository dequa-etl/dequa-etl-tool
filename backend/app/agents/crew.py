from crewai import Crew, Process
from .tasks import task_generate_pyspark_script, task_analyze_failure, task_general_assistant, task_validate_data_samples

class ETLAgentCrew:
    """
    Orchestrates the CrewAI agents to perform specific ETL validation workflows.
    """
    def __init__(self):
        pass

    def generate_test_script(self, source_details: dict, target_details: dict, requirements: str, provider: str = None) -> str:
        task = task_generate_pyspark_script(source_details, target_details, requirements, provider)
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        # Execute the AI generation
        result = crew.kickoff()
        return result

    def analyze_root_cause(self, error_logs: str, pipeline_context: str, provider: str = None) -> str:
        task = task_analyze_failure(error_logs, pipeline_context, provider)
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return result

    def answer_general_query(self, query: str, context_details: dict, provider: str = None, custom_agent = None) -> str:
        task = task_general_assistant(query, context_details, provider, custom_agent)
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)

    def validate_data(self, source_sample: list, target_sample: list, key_cols: list, compare_cols: list, provider: str = None, custom_agent = None) -> str:
        task = task_validate_data_samples(source_sample, target_sample, key_cols, compare_cols, provider, custom_agent)
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)



