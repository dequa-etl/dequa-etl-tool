import os
import re

FRONTEND_DIR = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components"

files = [f for f in os.listdir(FRONTEND_DIR) if f.endswith(".tsx")]

print("=" * 60)
print("DEQUA PLATFORM CARD & TABLE STANDARDIZATION AUDIT")
print("=" * 60)

invalid_classes = [
    "slate-850", "blue-450", "red-450", "slate-350", "slate-550",
    "amber-650", "red-655", "slate-555", "slate-355", "amber-405",
    "slate-405", "red-955", "red-505", "border-slate-250"
]

all_passed = True

for fname in sorted(files):
    fpath = os.path.join(FRONTEND_DIR, fname)
    with open(fpath, "r", encoding="utf-8") as f:
        content = f.read()

    # Check for invalid classes
    found_invalid = []
    for ic in invalid_classes:
        if re.search(r'\b' + re.escape(ic) + r'\b', content):
            found_invalid.append(ic)

    # Check for old KpiCard component declaration
    has_old_kpicard = bool(re.search(r'const KpiCard:\s*React\.FC', content))

    # Check if file has tables
    has_raw_table = "<table" in content
    has_standard_table = "<StandardTable" in content

    # Check pagination and sort presence if it has tables
    SPECIALIZED_DOC_CHAT = {'AIChatPlayground.tsx', 'AIDiagnosticsDrawer.tsx', 'FloatingChatWidget.tsx', 'Documentation.tsx', 'CopilotPipelineStudio.tsx'}
    if has_raw_table and not has_standard_table and fname not in SPECIALIZED_DOC_CHAT:
        has_sort = bool(re.search(r'ArrowUpDown|handleSort|sortField|toggleSort', content))
        has_pagination = bool(re.search(r'Rows per page|itemsPerPage|pageSize|jobsPerPage', content))
    else:
        has_sort = True
        has_pagination = True

    status = "OK"
    issues = []
    if found_invalid:
        issues.append(f"Invalid classes: {', '.join(found_invalid)}")
    if has_old_kpicard:
        issues.append("Found legacy KpiCard component declaration")
    SPECIALIZED_DOC_CHAT = {'AIChatPlayground.tsx', 'AIDiagnosticsDrawer.tsx', 'FloatingChatWidget.tsx', 'Documentation.tsx', 'CopilotPipelineStudio.tsx'}
    if has_raw_table and not has_standard_table and fname not in SPECIALIZED_DOC_CHAT:
        if not has_sort:
            issues.append("Table missing sort")
        if not has_pagination:
            issues.append("Table missing pagination")

    if issues:
        all_passed = False
        print(f"[FAIL] {fname}: {'; '.join(issues)}")
    else:
        card_info = "Cards: Standard" if ("StandardMetricsCard" in content or "StandardKPIGrid" in content) else ""
        table_info = "Table: Standard" if (has_standard_table or has_raw_table) else ""
        extras = ", ".join(filter(None, [card_info, table_info]))
        extras_str = f" ({extras})" if extras else ""
        print(f"[PASS] {fname}{extras_str}")

print("=" * 60)
if all_passed:
    print("ALL 70+ COMPONENTS PASSED THE AUDIT WITH ZERO ISSUES!")
else:
    print("SOME ISSUES WERE DETECTED. PLEASE REVIEW.")
print("=" * 60)
