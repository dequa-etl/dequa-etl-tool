import os
import re

COMPONENTS_DIR = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components"

# ----------------------------------------------------------------------
# 1. BATCH CLEANUP OF ALL INVALID TAILWIND CLASSES ACROSS ALL COMPONENTS
# ----------------------------------------------------------------------
invalid_map = [
    (r'\bdark:text-slate-850\b', 'dark:text-white'),
    (r'\btext-slate-850\b', 'text-slate-900'),
    (r'\bdark:bg-slate-850\b', 'dark:bg-slate-900'),
    (r'\bborder-slate-850\b', 'border-slate-800'),
    (r'\bdark:border-slate-850\b', 'dark:border-slate-800'),
    (r'\bdark:hover:bg-slate-850/10\b', 'dark:hover:bg-slate-800/20'),
    (r'\bdark:text-blue-450\b', 'dark:text-blue-400'),
    (r'\bdark:text-red-450\b', 'dark:text-red-400'),
    (r'\bdark:text-slate-350\b', 'dark:text-slate-300'),
    (r'\btext-slate-350\b', 'text-slate-400'),
    (r'\bdark:text-slate-355\b', 'dark:text-slate-300'),
    (r'\btext-slate-355\b', 'text-slate-400'),
    (r'\bdark:text-slate-550\b', 'dark:text-slate-400'),
    (r'\btext-slate-550\b', 'text-slate-500'),
    (r'\bdark:text-slate-555\b', 'dark:text-slate-400'),
    (r'\btext-slate-555\b', 'text-slate-500'),
    (r'\bdark:text-amber-405\b', 'dark:text-amber-400'),
    (r'\btext-slate-405\b', 'text-slate-400'),
    (r'\btext-amber-650\b', 'text-amber-600'),
    (r'\btext-red-655\b', 'text-red-600'),
    (r'\bdark:hover:bg-red-955/20\b', 'dark:hover:bg-red-950/20'),
    (r'\bdark:bg-red-955/20\b', 'dark:bg-red-950/20'),
    (r'\bhover:text-red-505\b', 'hover:text-red-500'),
    (r'\bborder-slate-250\b', 'border-slate-200'),
    (r'\bborder-slate-350\b', 'border-slate-300'),
    (r'\bborder-slate-355\b', 'border-slate-300'),
    (r'\bdark:hover:text-slate-350\b', 'dark:hover:text-slate-300'),
]

files = [f for f in os.listdir(COMPONENTS_DIR) if f.endswith(".tsx")]
cleaned_count = 0

for fname in files:
    fpath = os.path.join(COMPONENTS_DIR, fname)
    with open(fpath, "r", encoding="utf-8") as f:
        content = f.read()

    modified = False
    for pat, rep in invalid_map:
        if re.search(pat, content):
            content = re.sub(pat, rep, content)
            modified = True

    if modified:
        with open(fpath, "w", encoding="utf-8") as f:
            f.write(content)
        cleaned_count += 1

print(f"Cleaned invalid tailwind classes across {cleaned_count} component files.")

# ----------------------------------------------------------------------
# 2. UPDATE TrendValidation.tsx TABLE WITH SORTING & PAGINATION
# ----------------------------------------------------------------------
trend_path = os.path.join(COMPONENTS_DIR, "TrendValidation.tsx")
with open(trend_path, "r", encoding="utf-8") as f:
    trend = f.read()

# Add pagination and sorting state
if "const [trendPage, setTrendPage]" not in trend:
    trend = trend.replace(
        "const [summarySearch, setSummarySearch] = useState('');",
        """const [summarySearch, setSummarySearch] = useState('');
  const [trendPage, setTrendPage] = useState(1);
  const [trendPageSize, setTrendPageSize] = useState(10);
  const [trendSortField, setTrendSortField] = useState<string>('table_name');
  const [trendSortDir, setTrendSortDir] = useState<'asc' | 'desc'>('asc');

  const handleTrendSort = (field: string) => {
    if (trendSortField === field) {
      setTrendSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setTrendSortField(field);
      setTrendSortDir('asc');
    }
    setTrendPage(1);
  };"""
    )

    # Sort and paginate filteredSummary
    old_filtered_summary = "const filteredSummary = useMemo(() => {"
    new_filtered_summary = """const sortedSummary = useMemo(() => {
    return [...filteredSummary].sort((a, b) => {
      const dir = trendSortDir === 'asc' ? 1 : -1;
      if (trendSortField === 'table_name') return (a.table_name || '').localeCompare(b.table_name || '') * dir;
      if (trendSortField === 'latest_count') return ((a.latest_count || 0) - (b.latest_count || 0)) * dir;
      if (trendSortField === 'change_pct') return ((a.change_pct || 0) - (b.change_pct || 0)) * dir;
      return 0;
    });
  }, [filteredSummary, trendSortField, trendSortDir]);

  const pagedSummary = useMemo(() => {
    return sortedSummary.slice((trendPage - 1) * trendPageSize, trendPage * trendPageSize);
  }, [sortedSummary, trendPage, trendPageSize]);

  const filteredSummaryOrig = useMemo(() => {"""
    # Only replace if not already present
    if "const sortedSummary = useMemo" not in trend:
        # replace the filteredSummary definition
        trend = re.sub(
            r'const filteredSummary = useMemo\(\(\) => \{',
            """const rawFilteredSummary = useMemo(() => {""",
            trend
        )
        trend = trend.replace(
            "return list;",
            """return list;
  }, [summary, summarySearch, summaryFilter]);

  const sortedSummary = useMemo(() => {
    return [...rawFilteredSummary].sort((a, b) => {
      const dir = trendSortDir === 'asc' ? 1 : -1;
      if (trendSortField === 'table_name') return (a.table_name || '').localeCompare(b.table_name || '') * dir;
      if (trendSortField === 'latest_count') return ((a.latest_count || 0) - (b.latest_count || 0)) * dir;
      if (trendSortField === 'change_pct') return ((a.change_pct || 0) - (b.change_pct || 0)) * dir;
      return 0;
    });
  }, [rawFilteredSummary, trendSortField, trendSortDir]);

  const pagedSummary = useMemo(() => {
    return sortedSummary.slice((trendPage - 1) * trendPageSize, trendPage * trendPageSize);
  }, [sortedSummary, trendPage, trendPageSize]);

  const filteredSummary = rawFilteredSummary;"""
        )

    # Replace filteredSummary.map with pagedSummary.map in table
    trend = trend.replace(
        "{filteredSummary.map((row: any) => {",
        "{pagedSummary.map((row: any) => {"
    )

    # Make table headers interactive sort buttons
    old_trend_th = """                          <tr>
                            <th className="text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Table</th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Latest Count</th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">vs Avg</th>
                            <th className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Trend</th>
                            <th className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Status</th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Last Run</th>
                          </tr>"""

    new_trend_th = """                          <tr className="select-none">
                            <th className="text-left text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">
                              <button type="button" onClick={() => handleTrendSort('table_name')} className="flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                                <span>Table</span>
                                <ArrowUpDown size={10} className={trendSortField === 'table_name' ? 'text-blue-600' : 'text-slate-400'} />
                              </button>
                            </th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">
                              <button type="button" onClick={() => handleTrendSort('latest_count')} className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                                <span>Latest Count</span>
                                <ArrowUpDown size={10} className={trendSortField === 'latest_count' ? 'text-blue-600' : 'text-slate-400'} />
                              </button>
                            </th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">
                              <button type="button" onClick={() => handleTrendSort('change_pct')} className="inline-flex items-center gap-1 hover:text-slate-600 dark:hover:text-slate-200">
                                <span>vs Avg</span>
                                <ArrowUpDown size={10} className={trendSortField === 'change_pct' ? 'text-blue-600' : 'text-slate-400'} />
                              </button>
                            </th>
                            <th className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Trend</th>
                            <th className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Status</th>
                            <th className="text-right text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pb-2">Last Run</th>
                          </tr>"""

    trend = trend.replace(old_trend_th, new_trend_th)

    # Append pagination toolbar
    old_tbody_end = """                        </tbody>
                      </table>"""

    new_tbody_end = """                        </tbody>
                      </table>

                      {/* Trend Validation Pagination Toolbar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3 py-2.5 mt-2 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none text-xs text-slate-500 dark:text-slate-400 rounded-lg">
                        <div className="flex items-center gap-2 font-medium">
                          <span>Rows per page:</span>
                          <div className="relative">
                            <select
                              value={trendPageSize}
                              onChange={e => {
                                setTrendPageSize(Number(e.target.value));
                                setTrendPage(1);
                              }}
                              className="pl-2 pr-6 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none appearance-none cursor-pointer"
                            >
                              <option value={5}>5</option>
                              <option value={10}>10</option>
                              <option value={25}>25</option>
                              <option value={50}>50</option>
                            </select>
                            <ChevronDown size={10} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          </div>
                          <span className="mx-1 text-slate-300 dark:text-slate-700">|</span>
                          <span>{(trendPage - 1) * trendPageSize + 1}–{Math.min(trendPage * trendPageSize, filteredSummary.length)} of {filteredSummary.length} checks</span>
                        </div>
                        <div className="flex items-center gap-1 select-none">
                          <button
                            type="button"
                            onClick={() => setTrendPage(p => Math.max(1, p - 1))}
                            disabled={trendPage === 1}
                            className="p-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                          >
                            <ChevronLeft size={12} />
                          </button>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-1.5">
                            Page {trendPage} of {Math.max(1, Math.ceil(filteredSummary.length / trendPageSize))}
                          </span>
                          <button
                            type="button"
                            onClick={() => setTrendPage(p => Math.min(Math.ceil(filteredSummary.length / trendPageSize), p + 1))}
                            disabled={trendPage >= Math.ceil(filteredSummary.length / trendPageSize)}
                            className="p-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
                          >
                            <ChevronRight size={12} />
                          </button>
                        </div>
                      </div>"""

    trend = trend.replace(old_tbody_end, new_tbody_end)

    # Ensure ArrowUpDown is in imports
    if "ArrowUpDown" not in trend:
        trend = trend.replace(
            "import {\n  ArrowLeft, ArrowRight, TrendingUp, TrendingDown, Minus, Play,",
            "import {\n  ArrowLeft, ArrowRight, TrendingUp, TrendingDown, Minus, Play, ArrowUpDown,"
        )

    with open(trend_path, "w", encoding="utf-8") as f:
        f.write(trend)
    print("Updated TrendValidation.tsx with sorting and pagination!")

# ----------------------------------------------------------------------
# 3. UPDATE AlertSettings.tsx FEED TABLE WITH SORTING
# ----------------------------------------------------------------------
alert_path = os.path.join(COMPONENTS_DIR, "AlertSettings.tsx")
with open(alert_path, "r", encoding="utf-8") as f:
    alert = f.read()

if "const [feedSortField, setFeedSortField]" not in alert:
    alert = alert.replace(
        "const [feedPage, setFeedPage] = useState(1);",
        """const [feedPage, setFeedPage] = useState(1);
  const [feedSortField, setFeedSortField] = useState<string>('created_at');
  const [feedSortDir, setFeedSortDir] = useState<'asc' | 'desc'>('desc');

  const handleFeedSort = (field: string) => {
    if (feedSortField === field) {
      setFeedSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setFeedSortField(field);
      setFeedSortDir('asc');
    }
    setFeedPage(1);
  };"""
    )

    # Sort pagedFeeds
    old_paged_feeds = "const pagedFeeds = filteredFeeds.slice((feedPage - 1) * feedLogsPerPage, feedPage * feedLogsPerPage);"
    new_paged_feeds = """const sortedFeeds = useMemo(() => {
    return [...filteredFeeds].sort((a, b) => {
      const dir = feedSortDir === 'asc' ? 1 : -1;
      if (feedSortField === 'severity') return (a.severity || '').localeCompare(b.severity || '') * dir;
      if (feedSortField === 'pipeline') return (a.pipeline_name || '').localeCompare(b.pipeline_name || '') * dir;
      if (feedSortField === 'channel') return (a.channel_type || '').localeCompare(b.channel_type || '') * dir;
      if (feedSortField === 'created_at') return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      return 0;
    });
  }, [filteredFeeds, feedSortField, feedSortDir]);

  const pagedFeeds = sortedFeeds.slice((feedPage - 1) * feedLogsPerPage, feedPage * feedLogsPerPage);"""
    alert = alert.replace(old_paged_feeds, new_paged_feeds)

    # Add sort headers
    old_feed_th = """                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                      <th className="px-5 py-4">Severity</th>
                      <th className="px-5 py-4">Pipeline</th>
                      <th className="px-5 py-4">Channel</th>
                      <th className="px-5 py-4">Message</th>
                      <th className="px-5 py-4">Time</th>
                      <th className="px-5 py-4">Read Status</th>
                      <th className="px-5 py-4">Delivery</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>"""

    new_feed_th = """                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('severity')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Severity</span>
                          <ArrowUpDown size={11} className={feedSortField === 'severity' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('pipeline')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Pipeline</span>
                          <ArrowUpDown size={11} className={feedSortField === 'pipeline' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('channel')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Channel</span>
                          <ArrowUpDown size={11} className={feedSortField === 'channel' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">Message</th>
                      <th className="px-5 py-4">
                        <button type="button" onClick={() => handleFeedSort('created_at')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                          <span>Time</span>
                          <ArrowUpDown size={11} className={feedSortField === 'created_at' ? 'text-blue-600' : 'text-slate-400'} />
                        </button>
                      </th>
                      <th className="px-5 py-4">Read Status</th>
                      <th className="px-5 py-4">Delivery</th>
                      <th className="px-5 py-4 text-right">Actions</th>
                    </tr>"""

    alert = alert.replace(old_feed_th, new_feed_th)

    if "ArrowUpDown" not in alert:
        alert = alert.replace(
            "import {\n  Bell, Plus, Trash2, Edit3, CheckCircle, XCircle, AlertTriangle,",
            "import {\n  Bell, Plus, Trash2, Edit3, CheckCircle, XCircle, AlertTriangle, ArrowUpDown,"
        )

    with open(alert_path, "w", encoding="utf-8") as f:
        f.write(alert)
    print("Updated AlertSettings.tsx feed table with sorting!")

# ----------------------------------------------------------------------
# 4. UPDATE LLMProviderSettings.tsx WITH SORTING
# ----------------------------------------------------------------------
llm_path = os.path.join(COMPONENTS_DIR, "LLMProviderSettings.tsx")
with open(llm_path, "r", encoding="utf-8") as f:
    llm = f.read()

if "const [llmSortField, setLlmSortField]" not in llm:
    llm = llm.replace(
        "const [filter, setFilter] = useState<'all' | 'enabled' | 'free'>('all');",
        """const [filter, setFilter] = useState<'all' | 'enabled' | 'free'>('all');
  const [llmSortField, setLlmSortField] = useState<string>('label');
  const [llmSortDir, setLlmSortDir] = useState<'asc' | 'desc'>('asc');

  const handleLlmSort = (field: string) => {
    if (llmSortField === field) {
      setLlmSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setLlmSortField(field);
      setLlmSortDir('asc');
    }
    setCurrentPage(1);
  };"""
    )

    old_paginated = "const paginated = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);"
    new_paginated = """const sortedProviders = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const dir = llmSortDir === 'asc' ? 1 : -1;
      if (llmSortField === 'label') return a.label.localeCompare(b.label) * dir;
      if (llmSortField === 'model') {
        const modA = configs[a.key]?.model || a.defaultModel || '';
        const modB = configs[b.key]?.model || b.defaultModel || '';
        return modA.localeCompare(modB) * dir;
      }
      if (llmSortField === 'status') {
        const enA = configs[a.key]?.enabled ? 1 : 0;
        const enB = configs[b.key]?.enabled ? 1 : 0;
        return (enA - enB) * dir;
      }
      return 0;
    });
  }, [filtered, configs, llmSortField, llmSortDir]);

  const paginated = sortedProviders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);"""

    llm = llm.replace(old_paginated, new_paginated)

    # Sortable headers
    old_llm_th = """                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                  <th className="px-5 py-4">Provider</th>
                  <th className="px-5 py-4">Model</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">API Key</th>
                  <th className="px-5 py-4">Default</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>"""

    new_llm_th = """                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                  <th className="px-5 py-4">
                    <button type="button" onClick={() => handleLlmSort('label')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                      <span>Provider</span>
                      <ArrowUpDown size={11} className={llmSortField === 'label' ? 'text-blue-600' : 'text-slate-400'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button type="button" onClick={() => handleLlmSort('model')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                      <span>Model</span>
                      <ArrowUpDown size={11} className={llmSortField === 'model' ? 'text-blue-600' : 'text-slate-400'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">
                    <button type="button" onClick={() => handleLlmSort('status')} className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200">
                      <span>Status</span>
                      <ArrowUpDown size={11} className={llmSortField === 'status' ? 'text-blue-600' : 'text-slate-400'} />
                    </button>
                  </th>
                  <th className="px-5 py-4">API Key</th>
                  <th className="px-5 py-4">Default</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>"""

    llm = llm.replace(old_llm_th, new_llm_th)

    if "ArrowUpDown" not in llm:
        llm = llm.replace(
            "import {\n  Zap, Globe, Key, Star, ExternalLink, X,",
            "import {\n  Zap, Globe, Key, Star, ExternalLink, X, ArrowUpDown,"
        )

    with open(llm_path, "w", encoding="utf-8") as f:
        f.write(llm)
    print("Updated LLMProviderSettings.tsx with sorting!")

# ----------------------------------------------------------------------
# 5. UPDATE SqlScratchpad.tsx RESULT TABLE WITH StandardTable
# ----------------------------------------------------------------------
scratchpad_path = os.path.join(COMPONENTS_DIR, "SqlScratchpad.tsx")
with open(scratchpad_path, "r", encoding="utf-8") as f:
    sp = f.read()

if "import { StandardTable } from './ui/StandardTable';" not in sp:
    sp = "import { StandardTable, ColumnDef } from './ui/StandardTable';\n" + sp

# Add scratchpad dynamic columns definition
if "const scratchpadColumns: ColumnDef<any>[] =" not in sp:
    sp = sp.replace(
        "const [queryResult, setQueryResult] = useState<{ columns: string[]; rows: any[]; rowCount: number; executionTimeMs: number } | null>(null);",
        """const [queryResult, setQueryResult] = useState<{ columns: string[]; rows: any[]; rowCount: number; executionTimeMs: number } | null>(null);

  const scratchpadColumns: ColumnDef<any>[] = useMemo(() => {
    if (!queryResult) return [];
    return queryResult.columns.map(col => ({
      key: col,
      header: col,
      sortable: true,
      render: (item: any) => {
        const val = item[col];
        if (val === null || val === undefined) return <span className="text-slate-400 italic font-mono text-xs">NULL</span>;
        if (typeof val === 'boolean') return <span className="font-mono font-bold text-xs">{val ? 'TRUE' : 'FALSE'}</span>;
        return <span className="font-mono text-xs">{typeof val === 'object' ? JSON.stringify(val) : String(val)}</span>;
      }
    }));
  }, [queryResult]);"""
    )

    old_sp_table = re.search(r'<table className="w-full text-left text-xs border-collapse font-sans min-w-max">.*?</table>', sp, re.DOTALL)
    if old_sp_table:
        sp = sp.replace(
            old_sp_table.group(0),
            """<StandardTable
                    columns={scratchpadColumns}
                    data={queryResult.rows}
                    pagination={true}
                    defaultPageSize={10}
                    pageSizeOptions={[5, 10, 25, 50]}
                  />"""
        )

    with open(scratchpad_path, "w", encoding="utf-8") as f:
        f.write(sp)
    print("Updated SqlScratchpad.tsx with StandardTable!")

print("Comprehensive polish completed successfully!")
