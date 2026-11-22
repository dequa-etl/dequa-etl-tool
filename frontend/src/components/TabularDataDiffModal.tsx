import React from 'react';
import { createPortal } from 'react-dom';
import { X, GitCompare, ExternalLink } from 'lucide-react';
import { TabularDataDiff } from './TabularDataDiff';

interface TabularDataDiffModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobId?: string | number | null;
  pipelineName?: string;
}

export const TabularDataDiffModal: React.FC<TabularDataDiffModalProps> = ({
  isOpen,
  onClose,
  jobId,
  pipelineName
}) => {
  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              <GitCompare className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Row-by-Row Tabular Data Diff
                </h3>
                {jobId && (
                  <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    Run #{jobId}
                  </span>
                )}
                {pipelineName && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    · {pipelineName}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cell-level delta analysis, schema type mismatches, and column mutation rates
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Diff Body */}
        <div className="flex-1 overflow-y-auto p-6">
          <TabularDataDiff initialJobId={jobId ? String(jobId) : null} />
        </div>
      </div>
    </div>,
    document.body
  );
};
