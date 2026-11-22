import React, { useState } from 'react';
import {
  Shield, CheckCircle2, Activity, Compass, Database, Bot,
  ChevronRight, ChevronLeft, X, Sparkles, Check, Play, RefreshCw, Zap
} from 'lucide-react';

interface GuidedDemoTourProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: string) => void;
}

interface TourStep {
  stepNumber: number;
  hub: string;
  tab: string;
  title: string;
  subtitle: string;
  description: string;
  keyHighlight: string;
  icon: React.ElementType;
  badgeColor: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    stepNumber: 1,
    hub: "Executive Trust",
    tab: "executive-trust",
    title: "Executive Data Trust Center",
    subtitle: "Board-Ready Reliability & SLA Scorecards",
    description: "Welcome to Dequa! Start by reviewing the macro Data Quality Score (DQS: 98.6%), enterprise SLA compliance (99.7%), and the cross-departmental Domain League leaderboard ranking.",
    keyHighlight: "Notice how Core Banking and Risk domains are graded with Platinum & Gold trust ratings.",
    icon: Shield,
    badgeColor: "bg-purple-500/20 text-purple-300 border-purple-500/30"
  },
  {
    stepNumber: 2,
    hub: "Quality Studio",
    tab: "quality-studio",
    title: "Quality Studio & Vectorized Diff",
    subtitle: "200+ Column Reconciliations in Sub-Seconds",
    description: "Here data engineers build, test, and schedule reconciliation pipelines between source OLTP engines (Postgres, Oracle) and target warehouses (Snowflake, Databricks) using vectorized DuckDB.",
    keyHighlight: "Vectorized diffs run in-VPC at 50M rows/sec with zero cloud data egress fees.",
    icon: CheckCircle2,
    badgeColor: "bg-blue-500/20 text-blue-300 border-blue-500/30"
  },
  {
    stepNumber: 3,
    hub: "Observability Hub",
    tab: "incidents",
    title: "Observability & AI Diagnostics",
    subtitle: "Noise-Suppressed Alerts & Root-Cause Analysis",
    description: "Inspect pipeline incidents grouped into intelligent clusters. Dequa automatically flags anomalous NULL spikes and schema drifts with AI root-cause analysis and suggested SQL fix scripts.",
    keyHighlight: "Reduces Mean Time to Resolution (MTTR) by 95% — from 4.5 hours down to 15 minutes.",
    icon: Activity,
    badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/30"
  },
  {
    stepNumber: 4,
    hub: "Data Intelligence",
    tab: "column-lineage",
    title: "Unified Lineage & Blast Radius",
    subtitle: "Column-Level Dependency & Impact Simulation",
    description: "Trace data flow from raw operational CDC extraction through intermediate staging marts up to Tableau / PowerBI dashboards. Simulate the impact of schema changes before migration.",
    keyHighlight: "Run blast radius simulations to pinpoint which reports will break before dropping a column.",
    icon: Compass,
    badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30"
  },
  {
    stepNumber: 5,
    hub: "Data Platform",
    tab: "data-contracts",
    title: "Governance & Data Contracts",
    subtitle: "Cryptographic Guarantees at the Ingestion Gate",
    description: "Prevent breaking changes before they enter your warehouse. Define versioned data contracts in YAML and enforce compatibility rules across Schema Registry entries and CDC streams.",
    keyHighlight: "Autonomous gatekeepers block unannounced schema changes in CI/CD before deployment.",
    icon: Database,
    badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
  },
  {
    stepNumber: 6,
    hub: "Developer & Agents",
    tab: "developer",
    title: "Developer SDK & MCP Agent Tools",
    subtitle: "One Platform, Multiple Interfaces (UI, SDK, MCP)",
    description: "Automate quality assurance in your CI/CD pipelines via `pip install dequa_sdk` or connect autonomous LLM agents (Claude, Cursor, Gemini) via our standardized Model Context Protocol (`dequa-mcp`).",
    keyHighlight: "Full cross-interface parity ensures 100% of platform capabilities can be automated by code or AI.",
    icon: Bot,
    badgeColor: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30"
  }
];

export const GuidedDemoTour: React.FC<GuidedDemoTourProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  if (!isOpen) return null;

  const currentStep = TOUR_STEPS[currentStepIndex];
  const Icon = currentStep.icon;
  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (!isLast) {
      const nextIndex = currentStepIndex + 1;
      setCurrentStepIndex(nextIndex);
      onNavigateTab(TOUR_STEPS[nextIndex].tab);
    } else {
      onClose();
    }
  };

  const handleBack = () => {
    if (!isFirst) {
      const prevIndex = currentStepIndex - 1;
      setCurrentStepIndex(prevIndex);
      onNavigateTab(TOUR_STEPS[prevIndex].tab);
    }
  };

  const handleJumpToStep = (index: number) => {
    setCurrentStepIndex(index);
    onNavigateTab(TOUR_STEPS[index].tab);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 w-full max-w-md animate-in slide-in-from-bottom-5 duration-300">
      <div className="rounded-2xl border border-slate-700/90 bg-slate-900/95 p-6 backdrop-blur-xl shadow-2xl shadow-black/60 text-slate-100 relative">
        {/* Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Interactive Enterprise Tour
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Close Tour"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress Bar & Indicators */}
        <div className="my-4">
          <div className="flex justify-between items-center text-[11px] text-slate-400 mb-1.5 font-medium">
            <span>Step {currentStep.stepNumber} of {TOUR_STEPS.length}</span>
            <span className="text-blue-400 font-semibold">{currentStep.hub}</span>
          </div>
          <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden flex">
            {TOUR_STEPS.map((_, i) => (
              <div
                key={i}
                onClick={() => handleJumpToStep(i)}
                className={`h-full flex-1 cursor-pointer transition-all ${
                  i < currentStepIndex
                    ? 'bg-blue-600'
                    : i === currentStepIndex
                    ? 'bg-gradient-to-r from-blue-500 to-indigo-500'
                    : 'bg-slate-800 hover:bg-slate-700'
                } ${i > 0 ? 'border-l border-slate-900' : ''}`}
              />
            ))}
          </div>
        </div>

        {/* Step Body */}
        <div className="space-y-3 pt-1">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 shrink-0 text-blue-400">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border mb-1 ${currentStep.badgeColor}`}>
                {currentStep.subtitle}
              </span>
              <h4 className="text-base font-bold text-white tracking-tight">
                {currentStep.title}
              </h4>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {currentStep.description}
          </p>

          <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-500/25 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <p className="text-[11px] text-blue-200 leading-normal">
              <strong>Enterprise Value:</strong> {currentStep.keyHighlight}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            onClick={() => onNavigateTab(currentStep.tab)}
            className="text-xs text-slate-400 hover:text-slate-200 underline font-medium flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> Focus View
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                onClick={handleBack}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
            <button
              onClick={handleNext}
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-blue-500/25 flex items-center gap-1.5 transition-all"
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Finish Tour
                </>
              ) : (
                <>
                  Next Hub <ChevronRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GuidedDemoTour;
