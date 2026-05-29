import subprocess
import os
import sys

def main():
    frontend_dir = r"d:\AI-Agent\etl_agent_saas\frontend"
    print(f"Running npm run build inside {frontend_dir}...")
    try:
        # Run npm run build using shell=True so it resolves npm correctly on Windows
        res = subprocess.run(
            "npm run build",
            shell=True,
            cwd=frontend_dir,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=180
        )
        print("--- STDOUT ---")
        print(res.stdout)
        print("--- STDERR ---")
        print(res.stderr)
        print(f"Exit code: {res.returncode}")
        
        # Write output to a file so we can view it easily
        with open("build_diag.log", "w", encoding="utf-8") as f:
            f.write("=== STDOUT ===\n")
            f.write(res.stdout)
            f.write("\n=== STDERR ===\n")
            f.write(res.stderr)
            f.write(f"\nExit Code: {res.returncode}\n")
            
    except Exception as e:
        print(f"Failed to run build diagnostics: {e}", file=sys.stderr)

if __name__ == "__main__":
    main()
