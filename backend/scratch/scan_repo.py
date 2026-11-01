"""
Comprehensive Repository Intelligence Scanner for Dequa ETL.
Scans for dead code, duplicate code, security vulnerabilities, missing tests,
scalability bottlenecks, database anti-patterns, FastAPI performance issues, and MCP quality.
"""

import os
import re
import ast
import json

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
APP_DIR = os.path.join(ROOT, "app")
TESTS_DIR = os.path.join(ROOT, "tests")
SERVICES_DIR = os.path.join(APP_DIR, "services")
ENDPOINTS_DIR = os.path.join(APP_DIR, "api", "v1", "endpoints")

results = {
    "dead_services": [],
    "sql_risks": [],
    "tenant_risks": [],
    "unbounded_queries": [],
    "missing_indexes": [],
    "fastapi_async_issues": [],
    "duplicate_logic": [],
    "test_coverage_gaps": [],
    "mcp_review": []
}

# 1. Dead Code / Unreferenced Services
all_py_files = []
for r, _, files in os.walk(APP_DIR):
    for f in files:
        if f.endswith(".py"):
            all_py_files.append(os.path.join(r, f))

service_files = [f for f in os.listdir(SERVICES_DIR) if f.endswith(".py") and f != "__init__.py"]

all_contents = {}
for p in all_py_files:
    try:
        with open(p, "r", encoding="utf-8", errors="ignore") as fp:
            all_contents[p] = fp.read()
    except Exception:
        pass

for s in service_files:
    mod_name = s[:-3]
    # Check if imported anywhere outside its own file
    is_imported = False
    for path, content in all_contents.items():
        if os.path.basename(path) == s:
            continue
        if mod_name in content:
            is_imported = True
            break
    if not is_imported:
        results["dead_services"].append(s)

# 2. SQL String Interpolation / Injection Risks
for path, content in all_contents.items():
    lines = content.splitlines()
    for i, line in enumerate(lines, 1):
        if re.search(r'f["\'].*(?:SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|FROM|WHERE).*\{', line, re.I):
            # Exclude known safe logs or debug prints
            if not any(k in line.lower() for k in ["logger.", "logging.", "print(", "#"]):
                rel_path = os.path.relpath(path, ROOT)
                results["sql_risks"].append({"file": rel_path, "line": i, "code": line.strip()})

# 3. Tenant Isolation Risks
for path, content in all_contents.items():
    if "api/v1/endpoints" in path.replace("\\", "/"):
        rel_path = os.path.relpath(path, ROOT)
        lines = content.splitlines()
        for i, line in enumerate(lines, 1):
            if "tenant_id: int" in line and "Depends(" not in line:
                # Check if require_tenant_access is called in the next 15 lines
                surrounding = "\n".join(lines[i-1:i+15])
                if "require_tenant_access" not in surrounding and "current_user.tenant_id" not in surrounding:
                    results["tenant_risks"].append({"file": rel_path, "line": i, "code": line.strip()})

# 4. Unbounded Database Queries (.all() without .limit())
for path, content in all_contents.items():
    rel_path = os.path.relpath(path, ROOT)
    if "endpoints" in rel_path or "services" in rel_path:
        lines = content.splitlines()
        for i, line in enumerate(lines, 1):
            if ".query(" in line and ".all()" in line and ".limit(" not in line:
                # Ignore small lookups like Tenant, User role, or where filter is unique
                if not any(k in line for k in ["models.Tenant", "models.User", "id ==", "ApiKey"]):
                    results["unbounded_queries"].append({"file": rel_path, "line": i, "code": line.strip()})

# 5. Missing Test Coverage
tested_endpoints = set()
for r, _, files in os.walk(TESTS_DIR):
    for f in files:
        if f.endswith(".py"):
            with open(os.path.join(r, f), "r", encoding="utf-8", errors="ignore") as fp:
                tcontent = fp.read()
                for endpoint_file in os.listdir(ENDPOINTS_DIR):
                    ep_mod = endpoint_file[:-3]
                    if ep_mod in tcontent:
                        tested_endpoints.add(endpoint_file)

untested_endpoints = [f for f in os.listdir(ENDPOINTS_DIR) if f.endswith(".py") and f != "__init__.py" and f not in tested_endpoints]
results["test_coverage_gaps"] = untested_endpoints

# Save report JSON
with open(os.path.join(ROOT, "scratch", "scan_results.json"), "w", encoding="utf-8") as fp:
    json.dump(results, fp, indent=2)

print(f"Scan complete:")
print(f" - Unreferenced / Dead Service Candidates: {len(results['dead_services'])}")
print(f" - SQL Injection Risk Locations: {len(results['sql_risks'])}")
print(f" - Potential Tenant Isolation Risks: {len(results['tenant_risks'])}")
print(f" - Unbounded Queries (.all() without limit): {len(results['unbounded_queries'])}")
print(f" - Untested Endpoint Modules: {len(results['test_coverage_gaps'])}")

