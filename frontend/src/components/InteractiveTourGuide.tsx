import React, { useState} from 'react';
import { createPortal } from 'react-dom';

interface TourStep {
  title: string;
  tab: string;
  badge: string;
  description: string;
  actionText: string;
  keyFeature: string;
}

interface TourJourney {
  id: string;
  title: string;
  icon: string;
  tagline: string;
  steps: TourStep[];
}

interface InteractiveTourGuideProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: string) => void;
}

export const InteractiveTourGuide: React.FC<InteractiveTourGuideProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const JOURNEYS: TourJourney[] = [
    {
      id: 'journey-ingestion',
      title: 'Data Ingestion & Validation Pipeline',
      icon: '🚀',
      tagline: 'Connect databases, drag-and-drop DAG pipelines, and run visual data diffs.',
      steps: [
        {
          title: '1. Connect Sources & Virtual Warehouses',
          tab: 'connections',
          badge: 'Connections Hub',
          description: 'Establish live connections with PostgreSQL, Snowflake, S3 Lakehouses, or Kafka streaming brokers.',
          actionText: 'Open Connections',
          keyFeature: 'Multi-engine connection manager with SSL and health probes'
        },
        {
          title: '2. Design Visual DAG Pipeline Canvas',
          tab: 'visual-canvas',
          badge: 'Pipelines Hub',
          description: 'Drag & drop source tables, validation quality gates, anomaly filters, and target sinks in an interactive visual DAG.',
          actionText: 'Open Visual Canvas',
          keyFeature: 'Interactive React Flow DAG with real-time execution telemetry'
        },
        {
          title: '3. Cell-Level Tabular Data Diff Explorer',
          tab: 'data-diff',
          badge: 'Pipelines Hub',
          description: 'Inspect exact cell-by-cell row mutations, schema shifts, and numerical variances between source and target tables.',
          actionText: 'Open Data Diff Explorer',
          keyFeature: 'Visual Git-like cell diffing with mutation filters'
        }
      ]
    },
    {
      id: 'journey-self-healing',
      title: 'Autonomous Self-Healing & Anomaly RCA',
      icon: '🩹',
      tagline: 'Detect schema spikes, isolate root cause dimensions, and auto-fix corrupted records.',
      steps: [
        {
          title: '1. Multi-Dimensional Anomaly RCA',
          tab: 'anomaly-rca',
          badge: 'Monitor Hub',
          description: 'Automatically isolate which app version, cloud region, or client OS drove the quality breach using dimensional entropy.',
          actionText: 'Open Anomaly RCA',
          keyFeature: 'Entropy-based dimension isolation and Git/Schema event timeline'
        },
        {
          title: '2. AI Autonomous Self-Healing & SQL Patching',
          tab: 'self-healing',
          badge: 'Pipelines Hub',
          description: 'AI generates idempotent SQL remediation patches to cleanse nulls and repair quarantined rows with 1-click rollback.',
          actionText: 'Open Self-Healing Studio',
          keyFeature: 'Dry-run preview, SQL patch synthesis, and audit rollback'
        },
        {
          title: '3. Data SLA & Freshness Scorecards',
          tab: 'data-sla',
          badge: 'Monitor Hub',
          description: 'Track Mean Time to Resolution (MTTR), Data Downtime, and contractual SLO error budgets.',
          actionText: 'Open Data SLA Scorecard',
          keyFeature: 'Real-time downtime metrics and reliability tiers'
        }
      ]
    },
    {
      id: 'journey-governance',
      title: 'Data Mesh, ABAC & Privacy Governance',
      icon: '🛡️',
      tagline: 'Organize domain products, mask PII data, and enforce row/column access control.',
      steps: [
        {
          title: '1. Global Data Catalog & Glossary',
          tab: 'catalog',
          badge: 'Explorer Hub',
          description: 'Search enterprise data assets, data quality grades, and corporate glossary mappings.',
          actionText: 'Open Data Catalog',
          keyFeature: 'Full-text asset search with upstream lineage links'
        },
        {
          title: '2. AI PII Discovery & Compliance',
          tab: 'pii-governance',
          badge: 'Explorer Hub',
          description: 'Automatically detect GDPR/HIPAA sensitive fields (SSN, Email, Credit Cards) across all datasets.',
          actionText: 'Open PII Governance',
          keyFeature: 'Automated privacy scoring and compliance audit logs'
        },
        {
          title: '3. Enterprise ABAC & Dynamic Masking Sandbox',
          tab: 'access-control',
          badge: 'Settings Hub',
          description: 'Define Attribute-Based Access Control policies with live row-level filtering and column-level SHA256/Redaction.',
          actionText: 'Open Access Control',
          keyFeature: 'Live policy simulation sandbox with role previews'
        },
        {
          title: '4. Automated Data Mesh & Domain Products',
          tab: 'data-mesh',
          badge: 'Explorer Hub',
          description: 'Decentralize domain ownership, publish self-serve Iceberg/Delta data products, and register consumer contracts.',
          actionText: 'Open Data Mesh Studio',
          keyFeature: 'Domain topology map and consumer contract agreements'
        }
      ]
    }
  ];

  const [selectedJourneyId, setSelectedJourneyId] = useState<string>('journey-ingestion');
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const currentJourney = JOURNEYS.find(j => j.id === selectedJourneyId) || JOURNEYS[0];
  const step = currentJourney.steps[currentStepIdx] || currentJourney.steps[0];

  const handleStepJump = (tab: string) => {
    onNavigateTab(tab);
    onClose();
  };

  return createPortal(
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[300] animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Guided Workflow Tour"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-50/50 to-indigo-50/50 dark:from-slate-800/40 dark:to-slate-900/40">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>🧭</span> Interactive Guided Workflow Tour
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a business workflow journey below to explore the exact steps and features.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Tour"
            data-testid="close-tour-btn"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-lg"
          >
            &times;
          </button>
        </div>

        {/* Journey Selector Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 p-3 gap-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
          {JOURNEYS.map(j => (
            <button
              key={j.id}
              onClick={() => {
                setSelectedJourneyId(j.id);
                setCurrentStepIdx(0);
              }}
              className={`p-3 rounded-xl text-left transition-all ${
                selectedJourneyId === j.id
                  ? 'bg-white dark:bg-slate-900 border-2 border-blue-500 shadow-sm'
                  : 'border border-transparent hover:bg-white/50 dark:hover:bg-slate-900/50 opacity-70 hover:opacity-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">{j.icon}</span>
                <div className="overflow-hidden">
                  <div className="font-bold text-xs text-slate-900 dark:text-white truncate">{j.title}</div>
                  <div className="text-[10px] text-slate-500 truncate">{j.steps.length} Steps</div>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Step Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Progress Indicators */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {currentJourney.steps.map((s, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentStepIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === currentStepIdx
                      ? 'w-8 bg-blue-600 dark:bg-blue-400'
                      : idx < currentStepIdx
                      ? 'w-4 bg-emerald-500'
                      : 'w-4 bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs text-slate-400 font-medium">
              Step {currentStepIdx + 1} of {currentJourney.steps.length}
            </span>
          </div>

          {/* Current Step Card */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                {step.badge}
              </span>
              <span className="text-xs font-mono text-slate-400">#tab={step.tab}</span>
            </div>

            <h3 className="text-base font-bold text-slate-900 dark:text-white">{step.title}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{step.description}</p>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs">
              <span className="text-slate-400">✨ Key Capability: </span>
              <strong className="text-slate-800 dark:text-slate-200">{step.keyFeature}</strong>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
          <div className="flex gap-2">
            <button
              disabled={currentStepIdx === 0}
              onClick={() => setCurrentStepIdx(p => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 disabled:opacity-30"
            >
              Previous Step
            </button>
            <button
              disabled={currentStepIdx === currentJourney.steps.length - 1}
              onClick={() => setCurrentStepIdx(p => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 disabled:opacity-30"
            >
              Next Step
            </button>
          </div>

          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-2 text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              Close
            </button>
            <button
              onClick={() => handleStepJump(step.tab)}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5"
            >
              <span>{step.actionText}</span>
              <span>&rarr;</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
export default InteractiveTourGuide;
