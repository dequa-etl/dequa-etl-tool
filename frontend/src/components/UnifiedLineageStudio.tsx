import React, { useState, useEffect } from 'react';
import { GitBranch, GitFork, AlertOctagon, Sparkles, Layers, ArrowRight, ShieldCheck, Database, BarChart3, HelpCircle } from 'lucide-react';
import { DataLineage } from './DataLineage';
import { ColumnLineageBlastRadius } from './ColumnLineageBlastRadius';
import { trackAnalytics } from '../utils/featureFlags';

interface UnifiedLineageStudioProps {
  environment?: string;
  initialView?: 'table' | 'column';
  onNavigateTab?: (tab: string) => void;
}

export const UnifiedLineageStudio: React.FC<UnifiedLineageStudioProps> = ({
  environment,
  initialView = 'table',
  onNavigateTab
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'column'>(initialView);

  useEffect(() => {
    if (initialView) {
      setViewMode(initialView);
    }
  }, [initialView]);

  const handleModeChange = (mode: 'table' | 'column') => {
    setViewMode(mode);
    if (onNavigateTab) {
      onNavigateTab(mode === 'column' ? 'column-lineage' : 'lineage');
    } else {
      window.location.hash = mode === 'column' ? '#tab=column-lineage' : '#tab=lineage';
    }
    trackAnalytics('lineage_view_switched', { mode });
  };

  const handleOpenCopilot = () => {
    window.dispatchEvent(new CustomEvent('dequa:open-copilot', {
      detail: {
        prompt: viewMode === 'table'
          ? 'Analyze our end-to-end data lineage DAG for unverified source-to-target dependencies and orphaned tables.'
          : 'Explain how to simulate column dropping risk and protect downstream Tableau dashboards from schema breakage.'
      }
    }));
  };

  return (
    <div className="space-y-4">
      {/* Studio Header & Mode Navigation Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
                <GitBranch className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Unified Lineage Studio
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    Provenance
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Interactive dataset graph, cross-database pipeline flows, and downstream column mutation blast radius
                </p>
              </div>
            </div>
          </div>

          {/* Mode Switcher & Actions */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => handleModeChange('table')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Table Flow DAG
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('column')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  viewMode === 'column'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                Column Blast Radius
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenCopilot}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-colors"
              title="Open AI Lineage Assistant (Cmd+J)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Lineage Copilot</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.2 bg-purple-200/50 dark:bg-purple-900/80 rounded text-[10px] font-mono">⌘J</kbd>
            </button>
          </div>
        </div>

        {/* Informational Sub-Bar */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Environment: <strong className="text-slate-700 dark:text-slate-300 capitalize">{environment || 'Production'}</strong>
            </span>
            <span className="hidden md:inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Automated Impact Detection: <strong>Active</strong>
            </span>
          </div>

          {viewMode === 'table' ? (
            <button
              type="button"
              onClick={() => handleModeChange('column')}
              className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
            >
              <span>Need to simulate schema drift impact? Switch to Blast Radius</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleModeChange('table')}
              className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-medium"
            >
              <span>Return to Table DAG topology</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Main Studio View Body */}
      <div className="relative min-h-[600px]">
        {viewMode === 'table' ? (
          <div className="space-y-4">
            <DataLineage environment={environment} />
          </div>
        ) : (
          <div className="space-y-4">
            <ColumnLineageBlastRadius />
          </div>
        )}
      </div>
    </div>
  );
};
