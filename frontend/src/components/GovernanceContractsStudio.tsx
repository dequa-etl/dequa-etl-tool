import React, { useState, useEffect } from 'react';
import { FileCheck, FileJson, Shield, GitBranch, Sparkles, CheckCircle2, Layers, AlertCircle, RefreshCw } from 'lucide-react';
import { DataContractManager } from './DataContractManager';
import { SchemaRegistryExplorer } from './SchemaRegistryExplorer';
import { trackAnalytics } from '../utils/featureFlags';

interface GovernanceContractsStudioProps {
  initialSubTab?: 'contracts' | 'registry';
}

export const GovernanceContractsStudio: React.FC<GovernanceContractsStudioProps> = ({
  initialSubTab = 'contracts'
}) => {
  const [activeTab, setActiveTab] = useState<'contracts' | 'registry'>(initialSubTab);

  useEffect(() => {
    if (initialSubTab) {
      setActiveTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleTabChange = (tab: 'contracts' | 'registry') => {
    setActiveTab(tab);
    trackAnalytics('contracts_studio_tab_switched', { tab });
  };

  const handleOpenCopilot = () => {
    window.dispatchEvent(new CustomEvent('dequa:open-copilot', {
      detail: {
        prompt: activeTab === 'contracts'
          ? 'Help me author an enterprise YAML data contract with 99.9% freshness SLA and strict column type enforcement.'
          : 'Explain how Avro schema BACKWARD compatibility validation prevents breaking downstream Apache Spark consumer jobs.'
      }
    }));
  };

  return (
    <div className="space-y-4">
      {/* Studio Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
                <FileCheck className="w-5 h-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Data Contracts & Schema Registry
                  </h2>
                  <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    Governance
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Versioned schema agreements, breaking-change enforcement, and cross-team SLAs
                </p>
              </div>
            </div>
          </div>

          {/* Switcher & Copilot Button */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => handleTabChange('contracts')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeTab === 'contracts'
                    ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileCheck className="w-3.5 h-3.5" />
                Data Contracts & SLAs
              </button>
              <button
                type="button"
                onClick={() => handleTabChange('registry')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                  activeTab === 'registry'
                    ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileJson className="w-3.5 h-3.5" />
                Schema Registry & Versions
              </button>
            </div>

            <button
              type="button"
              onClick={handleOpenCopilot}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/50 transition-colors"
              title="Open AI Contract Assistant (Cmd+J)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Contract Copilot</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.2 bg-purple-200/50 dark:bg-purple-900/80 rounded text-[10px] font-mono">⌘J</kbd>
            </button>
          </div>
        </div>

        {/* Informational Sub-Bar */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
              <Shield className="w-3.5 h-3.5 text-emerald-500" />
              Enforcement: <strong className="text-emerald-600 dark:text-emerald-400">Active CI/CD Gate</strong>
            </span>
            <span className="hidden md:inline-flex items-center gap-1">
              <GitBranch className="w-3.5 h-3.5 text-blue-500" />
              Supported Formats: <strong>Avro, JSON Schema, Protobuf</strong>
            </span>
          </div>

          <div className="text-xs text-slate-400 dark:text-slate-500">
            {activeTab === 'contracts'
              ? 'Enforcing column nullability, ranges, and producer-consumer guarantees'
              : 'Validating backward/forward schema compatibility before warehouse ingestion'}
          </div>
        </div>
      </div>

      {/* Main Tab Content */}
      <div className="min-h-[500px]">
        {activeTab === 'contracts' ? (
          <DataContractManager />
        ) : (
          <SchemaRegistryExplorer />
        )}
      </div>
    </div>
  );
};
