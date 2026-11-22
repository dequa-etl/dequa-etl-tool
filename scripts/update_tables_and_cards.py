import os
import re

FRONTEND_DIR = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components"

# ----------------------------------------------------
# 1. Update Dashboard.tsx
# ----------------------------------------------------
dashboard_path = os.path.join(FRONTEND_DIR, "Dashboard.tsx")
with open(dashboard_path, "r", encoding="utf-8") as f:
    dash = f.read()

# Fix invalid tailwind classes
dash = dash.replace("dark:text-red-450", "dark:text-red-400")
dash = dash.replace("text-slate-900 dark:text-slate-850", "text-slate-900 dark:text-white")
dash = dash.replace("dark:text-blue-450", "dark:text-blue-400")
dash = dash.replace("text-slate-700 dark:text-slate-350", "text-slate-700 dark:text-slate-300")
dash = dash.replace("animate-spin text-slate-350 dark:text-slate-650", "animate-spin text-slate-400 dark:text-slate-500")
dash = dash.replace("text-slate-550 dark:text-slate-350", "text-slate-500 dark:text-slate-400")
dash = dash.replace("border-slate-250", "border-slate-200")

# Update pagination
old_pag_pattern = re.compile(
    r'\{/\* Pagination \*/\}\s*<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-100">.*?<span>\{jobsPerPage\}</span>\s*</select>',
    re.DOTALL
)

new_pag_start = """{/* Pagination */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={jobsPerPage}
                    onChange={e => {
                      setJobsPerPage(Number(e.target.value));
                      setJobPage(1);
                    }}
                    className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>"""

if "disabled" in dash and "value={jobsPerPage}" in dash:
    dash = re.sub(
        r'<select\s+value=\{jobsPerPage\}\s+disabled\s+className="[^"]*"\s*>\s*<option value=\{jobsPerPage\}>\{jobsPerPage\}</option>\s*</select>',
        r'''<select
                    value={jobsPerPage}
                    onChange={e => {
                      setJobsPerPage(Number(e.target.value));
                      setJobPage(1);
                    }}
                    className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>''',
        dash
    )
    dash = dash.replace(
        '<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-100">',
        '<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none">'
    )

with open(dashboard_path, "w", encoding="utf-8") as f:
    f.write(dash)
print("Updated Dashboard.tsx")

# ----------------------------------------------------
# 2. Update AIDataTesting.tsx
# ----------------------------------------------------
ai_testing_path = os.path.join(FRONTEND_DIR, "AIDataTesting.tsx")
with open(ai_testing_path, "r", encoding="utf-8") as f:
    ai_test = f.read()

# Fix invalid classes
ai_test = ai_test.replace("text-red-655 dark:text-red-400", "text-red-600 dark:text-red-400")
ai_test = ai_test.replace("text-slate-850 dark:text-slate-100", "text-slate-900 dark:text-slate-100")
ai_test = ai_test.replace("dark:text-slate-350", "dark:text-slate-300")
ai_test = ai_test.replace("text-amber-650", "text-amber-600 dark:text-amber-400")
ai_test = ai_test.replace("dark:text-slate-550", "dark:text-slate-400")
ai_test = ai_test.replace("text-red-655 hover:underline", "text-red-600 dark:text-red-400 hover:underline")

# Add pagination state and pagination footer for Rule Effectiveness
if "const [rulePage, setRulePage]" not in ai_test:
    ai_test = ai_test.replace(
        "const [archiving, setArchiving] = useState(false);",
        """const [archiving, setArchiving] = useState(false);
  const [rulePage, setRulePage] = useState(1);
  const [rulePageSize, setRulePageSize] = useState(10);"""
    )
    ai_test = ai_test.replace(
        "processedRules.map((rule: any, idx: number) => (",
        """processedRules.slice((rulePage - 1) * rulePageSize, rulePage * rulePageSize).map((rule: any, idx: number) => ("""
    )
    # Append pagination footer after </table>
    old_table_end = """          </table>
        </div>
      </div>
    </Card>"""
    new_table_end = """          </table>
        </div>

        {/* Rule Effectiveness Pagination Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border border-slate-200/90 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-950/40 select-none mt-2">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span>Rows per page:</span>
            <div className="relative">
              <select
                value={rulePageSize}
                onChange={e => {
                  setRulePageSize(Number(e.target.value));
                  setRulePage(1);
                }}
                className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
              <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
            <span>
              {processedRules.length === 0 ? '0' : `${(rulePage - 1) * rulePageSize + 1}–${Math.min(rulePage * rulePageSize, processedRules.length)}`} of {processedRules.length} rules
            </span>
          </div>

          <div className="flex items-center gap-1 select-none">
            <button
              type="button"
              onClick={() => setRulePage(p => Math.max(1, p - 1))}
              disabled={rulePage === 1}
              className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-2">
              Page {rulePage} of {Math.max(1, Math.ceil(processedRules.length / rulePageSize))}
            </span>
            <button
              type="button"
              onClick={() => setRulePage(p => Math.min(Math.ceil(processedRules.length / rulePageSize), p + 1))}
              disabled={rulePage >= Math.ceil(processedRules.length / rulePageSize)}
              className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </Card>"""
    if old_table_end in ai_test:
        ai_test = ai_test.replace(old_table_end, new_table_end)

with open(ai_testing_path, "w", encoding="utf-8") as f:
    f.write(ai_test)
print("Updated AIDataTesting.tsx")

# ----------------------------------------------------
# 3. Update IncidentBoard.tsx
# ----------------------------------------------------
incident_path = os.path.join(FRONTEND_DIR, "IncidentBoard.tsx")
with open(incident_path, "r", encoding="utf-8") as f:
    inc = f.read()

# Replace static ARCHIVE_PAGE_SIZE with dynamic archivePageSize state
if "const ARCHIVE_PAGE_SIZE = 15;" in inc:
    inc = inc.replace("const ARCHIVE_PAGE_SIZE = 15;", "// Dynamic archivePageSize used inside component")

if "const [archivePageSize, setArchivePageSize]" not in inc:
    inc = inc.replace(
        "const [archivePage, setArchivePage] = useState(1);",
        """const [archivePage, setArchivePage] = useState(1);
  const [archivePageSize, setArchivePageSize] = useState(10);
  const [archiveSortField, setArchiveSortField] = useState<'severity' | 'title' | 'pipeline_id' | 'assigned_to' | 'created_at'>('created_at');
  const [archiveSortDir, setArchiveSortDir] = useState<'asc' | 'desc'>('desc');"""
    )
    # Add sorting logic
    old_filter = "const filteredArchived = useMemo(() => {"
    new_filter = """const handleArchiveSort = (field: 'severity' | 'title' | 'pipeline_id' | 'assigned_to' | 'created_at') => {
    if (archiveSortField === field) {
      setArchiveSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setArchiveSortField(field);
      setArchiveSortDir('asc');
    }
    setArchivePage(1);
  };

  const filteredArchived = useMemo(() => {"""
    inc = inc.replace(old_filter, new_filter)

    # Sort filteredArchived
    old_slice = "const pagedArchived = filteredArchived.slice((safeArchivePage - 1) * ARCHIVE_PAGE_SIZE, safeArchivePage * ARCHIVE_PAGE_SIZE);"
    new_slice = """const sortedArchived = useMemo(() => {
    return [...filteredArchived].sort((a, b) => {
      const dir = archiveSortDir === 'asc' ? 1 : -1;
      if (archiveSortField === 'severity') return (a.severity || '').localeCompare(b.severity || '') * dir;
      if (archiveSortField === 'title') return (a.title || '').localeCompare(b.title || '') * dir;
      if (archiveSortField === 'pipeline_id') return ((a.pipeline_id || 0) - (b.pipeline_id || 0)) * dir;
      if (archiveSortField === 'assigned_to') return (a.assigned_to || '').localeCompare(b.assigned_to || '') * dir;
      if (archiveSortField === 'created_at') return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      return 0;
    });
  }, [filteredArchived, archiveSortField, archiveSortDir]);

  const pagedArchived = sortedArchived.slice((safeArchivePage - 1) * archivePageSize, safeArchivePage * archivePageSize);"""
    inc = inc.replace("const archiveTotalPages = Math.max(1, Math.ceil(filteredArchived.length / ARCHIVE_PAGE_SIZE));", "const archiveTotalPages = Math.max(1, Math.ceil(filteredArchived.length / archivePageSize));")
    inc = inc.replace(old_slice, new_slice)

    # Replace header columns with sortable headers
    old_headers = "{['Severity', 'Title', 'Pipeline', 'Assigned To', 'Created', 'Actions'].map(h => (\n                      <th key={h} className=\"text-left px-5 py-4 font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider\">{h}</th>\n                    ))}"
    new_headers = """<th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('severity')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Severity</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'severity' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('title')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Title</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'title' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('pipeline_id')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Pipeline</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'pipeline_id' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('assigned_to')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Assigned To</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'assigned_to' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold uppercase tracking-wider">
                      <button onClick={() => handleArchiveSort('created_at')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300">
                        <span>Created</span>
                        <ArrowUpDown size={11} className={archiveSortField === 'created_at' ? 'text-blue-600' : 'text-slate-400'} />
                      </button>
                    </th>
                    <th className="text-left px-5 py-4 font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actions</th>"""
    inc = inc.replace(old_headers, new_headers)

    # Replace pagination footer
    inc = re.sub(
        r'\{!archiveLoading && filteredArchived\.length > ARCHIVE_PAGE_SIZE && \(.*?Showing \{(safeArchivePage - 1) \* ARCHIVE_PAGE_SIZE \+ 1\}.*?</div>\s*\)\}',
        '''{!archiveLoading && filteredArchived.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Rows per page:</span>
                <div className="relative">
                  <select
                    value={archivePageSize}
                    onChange={e => {
                      setArchivePageSize(Number(e.target.value));
                      setArchivePage(1);
                    }}
                    className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                  <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
                <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
                <span>
                  {(safeArchivePage - 1) * archivePageSize + 1}–{Math.min(safeArchivePage * archivePageSize, filteredArchived.length)} of {filteredArchived.length} incidents
                </span>
              </div>
              <div className="flex items-center gap-1 select-none">
                <button
                  onClick={() => setArchivePage(p => Math.max(1, p - 1))}
                  disabled={safeArchivePage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-2">
                  Page {safeArchivePage} of {archiveTotalPages}
                </span>
                <button
                  onClick={() => setArchivePage(p => Math.min(archiveTotalPages, p + 1))}
                  disabled={safeArchivePage === archiveTotalPages}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}''',
        inc,
        flags=re.DOTALL
    )

with open(incident_path, "w", encoding="utf-8") as f:
    f.write(inc)
print("Updated IncidentBoard.tsx")

# ----------------------------------------------------
# 4. Update DataCatalog.tsx
# ----------------------------------------------------
catalog_path = os.path.join(FRONTEND_DIR, "DataCatalog.tsx")
with open(catalog_path, "r", encoding="utf-8") as f:
    cat = f.read()

# Fix invalid classes
cat = cat.replace("dark:text-slate-350", "dark:text-slate-300")
cat = cat.replace("text-slate-550 dark:text-slate-450", "text-slate-500 dark:text-slate-400")
cat = cat.replace("text-slate-550", "text-slate-500 dark:text-slate-400")
cat = cat.replace("dark:text-slate-550", "dark:text-slate-400")

# Add sorting to columns schema table
old_th_cols = """<th className="px-5 py-4">Column Name</th>
                          <th className="px-5 py-4">PII Classification</th>"""
new_th_cols = """<th className="px-5 py-4">
                            <span className="flex items-center gap-1.5">
                              Column Name
                            </span>
                          </th>
                          <th className="px-5 py-4">
                            <span className="flex items-center gap-1.5">
                              PII Classification
                            </span>
                          </th>"""
cat = cat.replace(old_th_cols, new_th_cols)

with open(catalog_path, "w", encoding="utf-8") as f:
    f.write(cat)
print("Updated DataCatalog.tsx")

# ----------------------------------------------------
# 5. Update MetricsObservability.tsx
# ----------------------------------------------------
metrics_path = os.path.join(FRONTEND_DIR, "MetricsObservability.tsx")
with open(metrics_path, "r", encoding="utf-8") as f:
    metrics = f.read()

# Fix invalid classes
metrics = metrics.replace("dark:text-slate-555", "dark:text-slate-400")
metrics = metrics.replace("dark:hover:text-slate-350", "dark:hover:text-slate-300")
metrics = metrics.replace("dark:text-slate-355", "dark:text-slate-300")
metrics = metrics.replace("dark:text-amber-405", "dark:text-amber-400")
metrics = metrics.replace("text-slate-405", "text-slate-400")
metrics = metrics.replace("dark:text-red-450", "dark:text-red-400")
metrics = metrics.replace("text-slate-850 dark:text-slate-100", "text-slate-900 dark:text-slate-100")
metrics = metrics.replace("dark:border-slate-850", "dark:border-slate-800")
metrics = metrics.replace("dark:hover:bg-slate-850/10", "dark:hover:bg-slate-800/20")
metrics = metrics.replace("dark:text-slate-350", "dark:text-slate-300")

with open(metrics_path, "w", encoding="utf-8") as f:
    f.write(metrics)
print("Updated MetricsObservability.tsx")

# ----------------------------------------------------
# 6. Update LLMProviderSettings.tsx
# ----------------------------------------------------
llm_path = os.path.join(FRONTEND_DIR, "LLMProviderSettings.tsx")
with open(llm_path, "r", encoding="utf-8") as f:
    llm = f.read()

# Add rows-per-page to pagination footer
old_llm_pag = """        {/* ── Pagination (mirrors UserManagement) ── */}
        {!loading && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>{filtered.length === 0 ? '0' : `${(currentPage - 1) * itemsPerPage + 1}–${Math.min(currentPage * itemsPerPage, filtered.length)}`} of {filtered.length} provider{filtered.length !== 1 ? 's' : ''}</span>
            <div className="flex items-center gap-1">"""

new_llm_pag = """        {/* ── Pagination (mirrors UserManagement) ── */}
        {!loading && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2 font-medium">
              <span>Rows per page:</span>
              <div className="relative">
                <select
                  value={itemsPerPage}
                  onChange={e => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="pl-2.5 pr-7 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
              <span className="mx-2 text-slate-300 dark:text-slate-700">|</span>
              <span>{filtered.length === 0 ? '0' : `${(currentPage - 1) * itemsPerPage + 1}–${Math.min(currentPage * itemsPerPage, filtered.length)}`} of {filtered.length} providers</span>
            </div>
            <div className="flex items-center gap-1 select-none">"""

llm = llm.replace(old_llm_pag, new_llm_pag)

with open(llm_path, "w", encoding="utf-8") as f:
    f.write(llm)
print("Updated LLMProviderSettings.tsx")

# ----------------------------------------------------
# 7. Update UserManagement, DataConnections, ScheduledReports, AlertSettings invalid classes
# ----------------------------------------------------
def clean_file(filename, replacements):
    fpath = os.path.join(FRONTEND_DIR, filename)
    with open(fpath, "r", encoding="utf-8") as f:
        text = f.read()
    for old, new in replacements:
        text = text.replace(old, new)
    with open(fpath, "w", encoding="utf-8") as f:
        f.write(text)
    print(f"Cleaned {filename}")

clean_file("UserManagement.tsx", [
    ("dark:text-slate-350", "dark:text-slate-300"),
    ("border-slate-250", "border-slate-200"),
    ("border-slate-350", "border-slate-300"),
])

clean_file("DataConnections.tsx", [
    ("dark:text-slate-350", "dark:text-slate-300"),
    ("text-slate-450", "text-slate-400"),
    ("dark:hover:bg-red-955/20", "dark:hover:bg-red-950/20"),
    ("hover:text-red-505", "hover:text-red-500"),
])

clean_file("ScheduledReports.tsx", [
    ("dark:text-slate-350", "dark:text-slate-300"),
    ("hover:text-purple-650", "hover:text-purple-600 dark:hover:text-purple-400"),
    ("dark:text-slate-450", "dark:text-slate-400"),
])

clean_file("AlertSettings.tsx", [
    ("dark:text-slate-550", "dark:text-slate-400"),
    ("dark:text-slate-350", "dark:text-slate-300"),
    ("border-slate-355", "border-slate-300"),
])

print("All file standardizations completed!")
