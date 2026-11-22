import React, { useState, useEffect } from 'react';
import {
  Layers, Sparkles, Workflow, ListOrdered, Package,
  FlaskConical, ChevronRight, X, ShieldCheck, ArrowRight
} from 'lucide-react';
import { CopilotPipelineStudio } from './CopilotPipelineStudio';
import { PipelineWizard } from './PipelineWizard';
import { VisualPipelineCanvas } from './VisualPipelineCanvas';
import ValidationMarketplace from './ValidationMarketplace';
import { SyntheticDataStudio } from './SyntheticDataStudio';
import { trackAnalytics } from '../utils/featureFlags';

interface QualityStudioProps {
  currentUser: any;
  environment: string;
  initialMode?: 'copilot' | 'wizard' | 'canvas';
  initialPipelineId?: number | null;
  onClose?: () => void;
  onNavigateTab?: (tab: string) => void;
}

export const QualityStudio: React.FC<QualityStudioProps> = ({
  currentUser,
  environment,
  initialMode = 'copilot',
  initialPipelineId,
  onClose,
  onNavigateTab
}) => {
  const [mode, setMode] = useState<'copilot' | 'wizard' | 'canvas'>(initialMode);
  const [showMarketplace, setShowMarketplace] = useState(false);
  const [showSyntheticModal, setShowSyntheticModal] = useState(false);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  const handleModeChange = (newMode: 'copilot' | 'wizard' | 'canvas') => {
    setMode(newMode);
    trackAnalytics('quality_studio_mode_switched', { mode: newMode });
  };

  const handleOpenCopilot = () => {
    window.dispatchEvent(new CustomEvent('dequa:open-copilot', {
      detail: {
        prompt: mode === 'copilot'
          ? 'Recommend validation assertions for high-volume financial reconciliation between PostgreSQL and Snowflake.'
          : mode === 'wizard'
          ? 'Help me choose optimal key columns and tolerance thresholds for this pipeline.'
          : 'Suggest an orchestration DAG topology with automatic retry on upstream delay.'
      }
    }));
  };

  return (
    <div className="space-y-4">
      {/* Studio Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400">
                <Layers className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Quality Studio
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                    Automated
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Build, validate, observe, and test automated data validation pipelines across heterogeneous sources
                </p>
              </div>
            </div>
          </div>

          {/* Controls: Mode Switcher & Tools */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* View Mode Toggle */}
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => handleModeChange('copilot')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  mode === 'copilot'
                    ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Copilot
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('wizard')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  mode === 'wizard'
                    ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                Step Wizard
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('canvas')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  mode === 'canvas'
                    ? 'bg-white dark:bg-slate-900 text-violet-600 dark:text-violet-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Workflow className="w-3.5 h-3.5" />
                Visual DAG
              </button>
            </div>

            {/* Quick Action Drawers */}
            <button
              type="button"
              onClick={() => setShowMarketplace(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Browse Pre-Built Validation Rule Packs"
            >
              <Package className="w-3.5 h-3.5 text-amber-500" />
              <span>Rule Packs</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSyntheticModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Generate Chaos Test Data"
            >
              <FlaskConical className="w-3.5 h-3.5 text-pink-500" />
              <span>Chaos Data</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCopilot}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-colors"
              title="Open AI Studio Copilot (Cmd+J)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <kbd className="hidden sm:inline-block px-1.5 py-0.2 bg-purple-200/50 dark:bg-purple-900/80 rounded text-[10px] font-mono">⌘J</kbd>
            </button>
          </div>
        </div>

        {/* Informational Sub-Bar */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Environment: <strong className="text-slate-700 dark:text-slate-300 capitalize">{localStorage.getItem('dequa_environment_label') || (environment === '1' ? 'Production' : environment) || 'Production'}</strong>
            </span>
            <span className="hidden md:inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Autonomous Self-Healing: <strong>Active</strong>
            </span>
          </div>

          <div className="text-xs text-slate-400 dark:text-slate-500">
            {mode === 'copilot' && 'Natural-language reconciliation and AI schema mapping'}
            {mode === 'wizard' && '5-step deterministic configuration with instant row preview'}
            {mode === 'canvas' && 'Interactive DAG builder with pipeline stage dependencies'}
          </div>
        </div>
      </div>

      {/* Main Studio Body */}
      <div className="relative min-h-[600px]">
        {mode === 'copilot' && (
          <CopilotPipelineStudio
            currentUser={currentUser}
            environment={environment}
            onClose={onClose}
          />
        )}
        {mode === 'wizard' && (
          <PipelineWizard
            currentUser={currentUser}
            environment={environment}
            initialPipelineId={initialPipelineId}
            onClose={onClose}
          />
        )}
        {mode === 'canvas' && (
          <VisualPipelineCanvas />
        )}
      </div>

      {/* Rule Packs Side Drawer (DEQ-303) */}
      {showMarketplace && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl h-full shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Validation Rule Packs Marketplace</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMarketplace(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <ValidationMarketplace />
            </div>
          </div>
        </div>
      )}

      {/* Chaos Test Data Generator Modal (DEQ-304) */}
      {showSyntheticModal && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-pink-500" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Synthetic Chaos Data Generator</h3>
                  <p className="text-xs text-slate-500">Inject edge cases, type mutations, and null spikes into test runs</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSyntheticModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <SyntheticDataStudio />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
