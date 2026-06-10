import os

file_path = "frontend/src/components/Dashboard.tsx"

with open(file_path, "r", encoding="utf-8") as f:
    content = f.read()

# Locate indices:
kpis_start = content.find("{/* ── KPI Cards ── */}")
executions_start = content.find("{/* ── Recent Executions Table ── */}")
charts_start = content.find("{/* ── Charts ── */}")
trends_start = content.find("{/* Execution Trends — Stacked Bar */}")
accuracy_start = content.find("{/* Data Accuracy — Smooth Bézier with thresholds */}")
health_start = content.find("{/* ── Pipeline Health — Horizontal Stacked Progress Bars ── */}")
bottom_grid_start = content.find("{/* ── Bottom Analytics Grid (Heatmap, Funnel, Gauge) ── */}")
heatmap_start = content.find("{/* Heatmap Card */}")
funnel_start = content.find("{/* Comparison Flow (Records Funnel) */}")
gauge_start = content.find("{/* Data Accuracy Gauge */}")
end_bottom_grid = content.find("{/* ── Anomaly Heatmap Calendar (A2) ── */}")

kpis_block = content[kpis_start:executions_start].strip()
executions_block = content[executions_start:charts_start].strip()
trends_block = content[trends_start:accuracy_start].strip()
accuracy_block = content[accuracy_start:health_start].strip()
health_block = content[health_start:bottom_grid_start].strip()
heatmap_block = content[heatmap_start:funnel_start].strip()
funnel_block = content[funnel_start:gauge_start].strip()
gauge_block = content[gauge_start:end_bottom_grid].strip()

# Extract inner contents:
kpi_cards_content = kpis_block[kpis_block.find("<KpiCard"):kpis_block.rfind("</div>")].strip()

div_start = executions_block.find("<div")
inner_start = executions_block.find(">", div_start) + 1
inner_end = executions_block.rfind("</div>")
executions_inner = executions_block[inner_start:inner_end].strip()

div_start = trends_block.find("<div")
inner_start = trends_block.find(">", div_start) + 1
inner_end = trends_block.rfind("</div>")
trends_inner = trends_block[inner_start:inner_end].strip()

div_start = accuracy_block.find("<div")
inner_start = accuracy_block.find(">", div_start) + 1
outer_grid_div_end = accuracy_block.rfind("</div>")
card_div_end = accuracy_block.rfind("</div>", 0, outer_grid_div_end)
accuracy_inner = accuracy_block[inner_start:card_div_end].strip()

div_start = health_block.find("<div", health_block.find("&&"))
inner_start = health_block.find(">", div_start) + 1
inner_end = health_block.rfind("</div>")
health_inner = health_block[inner_start:inner_end].strip()

div_start = heatmap_block.find("<div")
inner_start = heatmap_block.find(">", div_start) + 1
inner_end = heatmap_block.rfind("</div>")
heatmap_inner = heatmap_block[inner_start:inner_end].strip()

div_start = funnel_block.find("<div")
inner_start = funnel_block.find(">", div_start) + 1
inner_end = funnel_block.rfind("</div>")
funnel_inner = funnel_block[inner_start:inner_end].strip()

div_start = gauge_block.find("<div")
inner_start = gauge_block.find(">", div_start) + 1
outer_grid_div_end = gauge_block.rfind("</div>")
card_div_end = gauge_block.rfind("</div>", 0, outer_grid_div_end)
gauge_inner = gauge_block[inner_start:card_div_end].strip()

# Define the helper functions code to insert before return statement
helpers_code = f"""
  const DragHandle = ({{ title }}: {{ title: string }}) => (
    isGridMode ? (
      <div className="drag-handle cursor-move bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700/80 px-4 py-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-widest border-b border-slate-150 dark:border-slate-800/80 rounded-t-2xl select-none shrink-0">
        <span>{{title}}</span>
        <span>⋮⋮</span>
      </div>
    ) : null
  );

  const renderKpis = () => (
    <div className={{`w-full h-full flex flex-col ${{isGridMode ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden' : ''}}`}} style={{fadeIn(80)}}>
      <DragHandle title="KPI Metrics" />
      <div className={{`flex-1 grid grid-cols-2 lg:grid-cols-4 gap-4 ${{isGridMode ? 'p-4' : ''}}`}}>
        {kpi_cards_content}
      </div>
    </div>
  );

  const renderExecutions = () => (
    <div className={{`w-full h-full flex flex-col ${{isGridMode ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden' : 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 transition-all duration-200'}}`}} style={{fadeIn(150)}}>
      <DragHandle title="Recent Executions" />
      <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-5' : ''}}`}}>
        {executions_inner}
      </div>
    </div>
  );

  const renderTrends = () => (
    <div className={{`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${{isGridMode ? 'overflow-hidden' : 'p-5'}}`}}>
      <DragHandle title="Execution Trends" />
      <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-5' : ''}}`}}>
        {trends_inner}
      </div>
    </div>
  );

  const renderAccuracy = () => (
    <div className={{`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${{isGridMode ? 'overflow-hidden' : 'p-6'}}`}}>
      <DragHandle title="Data Accuracy" />
      <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-6' : ''}}`}}>
        {accuracy_inner}
      </div>
    </div>
  );

  const renderHealth = () => (
    heatmapData.length > 0 ? (
      <div className={{`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${{isGridMode ? 'overflow-hidden' : 'p-5'}}`}} style={{fadeIn(380)}}>
        <DragHandle title="Pipeline Health" />
        <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-5' : ''}}`}}>
          {health_inner}
        </div>
      </div>
    ) : null
  );

  const renderHeatmap = () => (
    <div className={{`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${{isGridMode ? 'overflow-hidden' : 'p-5'}}`}}>
      <DragHandle title="Execution Heatmap" />
      <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-5' : ''}}`}}>
        {heatmap_inner}
      </div>
    </div>
  );

  const renderFunnel = () => (
    <div className={{`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${{isGridMode ? 'overflow-hidden' : 'p-5'}}`}}>
      <DragHandle title="Comparison Flow" />
      <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-5' : ''}}`}}>
        {funnel_inner}
      </div>
    </div>
  );

  const renderGauge = () => (
    <div className={{`w-full h-full flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl transition-all duration-200 card-hover shadow-sm ${{isGridMode ? 'overflow-hidden' : 'p-5'}}`}}>
      <DragHandle title="Data Accuracy Gauge" />
      <div className={{`flex-1 flex flex-col min-h-0 overflow-auto ${{isGridMode ? 'p-5' : ''}}`}}>
        {gauge_inner}
      </div>
    </div>
  );
"""

# Reconstruct return block:
new_return_content = """
      {isGridMode ? (
        <ResponsiveGridLayout
          className="layout"
          layouts={layouts}
          breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
          cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
          rowHeight={50}
          onLayoutChange={onLayoutChange}
          draggableHandle=".drag-handle"
        >
          <div key="kpis">{renderKpis()}</div>
          <div key="executions">{renderExecutions()}</div>
          <div key="trends">{renderTrends()}</div>
          <div key="accuracy">{renderAccuracy()}</div>
          <div key="health">{renderHealth()}</div>
          <div key="heatmap">{renderHeatmap()}</div>
          <div key="funnel">{renderFunnel()}</div>
          <div key="gauge">{renderGauge()}</div>
        </ResponsiveGridLayout>
      ) : (
        <>
          {renderKpis()}
          {renderExecutions()}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch" style={fadeIn(220)}>
            {renderTrends()}
            {renderAccuracy()}
          </div>
          {renderHealth()}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {renderHeatmap()}
            {renderFunnel()}
            {renderGauge()}
          </div>
        </>
      )}
"""

# Now build the full new file content.
# We will insert helpers_code right before the line:
#   // Reusable animation style helper — each section gets a staggered delay
# and we will replace the block from kpis_start to end_bottom_grid with new_return_content.

target_fade_in = "// Reusable animation style helper"
fade_in_idx = content.find(target_fade_in)

if fade_in_idx == -1:
    print("Error: Target fade in comment not found!")
    exit(1)

# Write the replacement
patched_content = (
    content[:fade_in_idx] +
    helpers_code + "\n" +
    content[fade_in_idx:kpis_start] +
    new_return_content + "\n" +
    content[end_bottom_grid:]
)

with open(file_path, "w", encoding="utf-8") as f:
    f.write(patched_content)

print("Successfully patched Dashboard.tsx!")
