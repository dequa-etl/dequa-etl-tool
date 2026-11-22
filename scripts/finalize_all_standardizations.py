import os
import re

COMPONENTS_DIR = r"c:\Users\velmo\Application\Dequa-ETL-Tool\frontend\src\components"

# 1. Update IncidentBoard.tsx pagination
inc_path = os.path.join(COMPONENTS_DIR, "IncidentBoard.tsx")
with open(inc_path, "r", encoding="utf-8") as f:
    inc_lines = f.readlines()

new_inc_lines = []
skip = False
for i, line in enumerate(inc_lines):
    if '{/* ── Pagination footer ── */}' in line:
        skip = True
        new_inc_lines.append("""          {/* ── Standard Pagination Toolbar ── */}
          {!archiveLoading && filteredArchived.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 select-none text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2 font-medium">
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
                  type="button"
                  onClick={() => setArchivePage(p => Math.max(1, p - 1))}
                  disabled={safeArchivePage === 1}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shadow-xs"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-2">
                  Page {safeArchivePage} of {archiveTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setArchivePage(p => Math.min(archiveTotalPages, p + 1))}
                  disabled={safeArchivePage === archiveTotalPages}
                  className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shadow-xs"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}\n""")
    elif skip:
        if '</div>' in line and i + 1 < len(inc_lines) and ') : loading ? (' in inc_lines[i + 2]:
            skip = False
    else:
        new_inc_lines.append(line)

with open(inc_path, "w", encoding="utf-8") as f:
    f.writelines(new_inc_lines)
print("Updated IncidentBoard.tsx pagination toolbar!")

# 2. Fix invalid classes in specific files
files_to_fix = [
    ("Login.tsx", [("slate-550", "slate-500")]),
    ("ManageEnvironmentsModal.tsx", [("slate-850", "slate-900")]),
    ("PipelineWizard.tsx", [("slate-850", "slate-900"), ("red-955", "red-950"), ("slate-355", "slate-300")]),
    ("SqlScratchpad.tsx", [("blue-450", "blue-400")]),
    ("StatusPage.tsx", [("slate-550", "slate-500")]),
    ("Dashboard.tsx", [("slate-355", "slate-300")]),
]

for fname, pairs in files_to_fix:
    fpath = os.path.join(COMPONENTS_DIR, fname)
    if os.path.exists(fpath):
        with open(fpath, "r", encoding="utf-8") as f:
            t = f.read()
        for o, n in pairs:
            t = t.replace(o, n)
        with open(fpath, "w", encoding="utf-8") as f:
            f.write(t)
        print(f"Fixed {fname}")

print("Final cleanup completed!")
