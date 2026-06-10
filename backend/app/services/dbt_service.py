import subprocess
import os
import threading

class DbtService:
    """
    E5: Integrates dbt Core into the ETL pipeline.
    Runs dbt build commands using subprocess wrapper.
    """
    @staticmethod
    def run_dbt_build(project_dir: str, target: str = "dev") -> dict:
        """
        Executes `dbt build` on the specified project directory.
        """
        if not os.path.exists(project_dir):
            return {"status": "error", "message": f"dbt project directory not found: {project_dir}"}

        command = ["dbt", "build", "--target", target]
        try:
            # We run it synchronously here but could be dispatched to background task
            result = subprocess.run(
                command,
                cwd=project_dir,
                capture_output=True,
                text=True,
                check=False
            )

            if result.returncode == 0:
                return {
                    "status": "success",
                    "output": result.stdout,
                    "message": "dbt build completed successfully."
                }
            else:
                return {
                    "status": "failed",
                    "output": result.stdout + "\n" + result.stderr,
                    "message": f"dbt build failed with exit code {result.returncode}."
                }
        except Exception as e:
            return {"status": "error", "message": str(e)}

    @staticmethod
    def run_dbt_build_async(project_dir: str, target: str = "dev", callback=None):
        """
        Executes `dbt build` asynchronously.
        """
        def _run():
            result = DbtService.run_dbt_build(project_dir, target)
            if callback:
                callback(result)
        
        threading.Thread(target=_run, daemon=True).start()
