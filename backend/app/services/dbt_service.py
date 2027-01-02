import subprocess
import os
import re
import threading

_SAFE_DBT_TARGET_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
_ALLOWED_DBT_TARGETS = {
    "dev": "dev",
    "staging": "staging",
    "prod": "prod",
}
_DBT_PROJECTS_ROOT = os.path.realpath(os.getenv("DBT_PROJECTS_ROOT", "/app/dbt_projects"))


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
        normalized_target = (target or "").strip().lower()
        if (
            not normalized_target
            or not _SAFE_DBT_TARGET_RE.fullmatch(normalized_target)
            or normalized_target not in _ALLOWED_DBT_TARGETS
        ):
            return {"status": "error", "message": "Invalid dbt target name."}

        safe_target = _ALLOWED_DBT_TARGETS[normalized_target]

        resolved_dir = os.path.realpath(os.path.join(_DBT_PROJECTS_ROOT, project_dir))
        if not resolved_dir.startswith(_DBT_PROJECTS_ROOT + os.sep):
            return {"status": "error", "message": "Project directory is outside the allowed root."}

        if not os.path.isdir(resolved_dir):
            return {"status": "error", "message": "dbt project directory not found."}

        command = ["dbt", "build", "--target", safe_target]
        try:
            # We run it synchronously here but could be dispatched to background task
            result = subprocess.run(
                command,
                cwd=resolved_dir,
                capture_output=True,
                text=True,
                check=False,
                shell=False,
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
