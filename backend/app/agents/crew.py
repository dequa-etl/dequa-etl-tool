from crewai import Crew, Process
from .tasks import task_generate_pyspark_script, task_analyze_failure, task_general_assistant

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

    def answer_general_query(self, query: str, context_details: dict, provider: str = None) -> str:
        task = task_general_assistant(query, context_details, provider)
        
        crew = Crew(
            agents=[task.agent],
            tasks=[task],
            process=Process.sequential,
            verbose=True
        )
        result = crew.kickoff()
        return str(result)


