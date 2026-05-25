import React, { useState, useEffect } from 'react';
import { ShieldCheck, Database, Layers, Bell, Sparkles, ChevronRight, ChevronLeft, X, CheckCircle, Zap, ArrowRight } from 'lucide-react';

interface OnboardingWizardProps {
  onComplete: () => void;
  onNavigate: (tab: string) => void;
}

const STEPS = [
  {
    id: 'welcome',
    icon: ShieldCheck,
    iconColor: 'text-indigo-400',
    iconBg: 'bg-indigo-500/15 border-indigo-500/25',
    accentColor: 'from-indigo-500/20 via-transparent',
    title: 'Welcome to Aegis ETL',
    subtitle: 'Your AI-powered data quality & reconciliation platform',
    description: 'Aegis automatically validates data pipelines, detects anomalies, and generates AI root-cause diagnostics — so your data is always trustworthy.',
    bullets: [
      { icon: '🔍', text: 'Automated reconciliation across source and target tables' },
      { icon: '🤖', text: 'CrewAI-powered root-cause analysis for every failure' },
      { icon: '📊', text: 'Real-time dashboards, heatmaps, and lineage graphs' },
      { icon: '🔔', text: 'Instant Slack, email, and Teams alerts on anomalies' },
    ],
    cta: null,
    tab: null,
  },
  {
    id: 'connections',
    icon: Database,
    iconColor: 'text-emerald-400',
    iconBg: 'bg-emerald-500/15 border-emerald-500/25',
    accentColor: 'from-emerald-500/20 via-transparent',
    title: 'Connect Your Databases',
    subtitle: 'Step 1 of 4 — Data Connections',
    description: 'Start by registering your source and target database connections. Aegis supports PostgreSQL, MySQL, Snowflake, BigQuery, Databricks, Oracle, dbt, and more.',
    bullets: [
      { icon: '🔗', text: 'Register up to 50 connections per tenant workspace' },
      { icon: '🧪', text: 'Test connectivity before saving each connection' },
      { icon: '📋', text: 'Browse schemas, tables, and column types visually' },
      { icon: '🗄️', text: 'dbt model auto-discovery for dbt Core connections' },
    ],
    cta: 'Go to Data Connections',
    tab: 'connections',
  },
  {
    id: 'pipelines',
    icon: Layers,
    iconColor: 'text-violet-400',
    iconBg: 'bg-violet-500/15 border-violet-500/25',
    accentColor: 'from-violet-500/20 via-transparent',
    title: 'Build Validation Pipelines',
    subtitle: 'Step 2 of 4 — Validation Pipelines',
    description: 'Create reconciliation pipelines in our guided 4-step wizard. Pick source and target tables, define key columns, add validation rules, and set a schedule.',
    bullets: [
      { icon: '🏗️', text: '4-step wizard with real-time connection previews' },
      { icon: '📐', text: 'Import Great Expectations suites as validation rules' },
      { icon: '📊', text: 'Column profiling — min, max, avg, null%, distinct count' },
      { icon: '⏱️', text: 'Schedule runs: hourly, daily, weekly, or on-demand' },
    ],
    cta: 'Build My First Pipeline',
    tab: 'pipelines',
  },
  {
    id: 'alerts',
    icon: Bell,
    iconColor: 'text-amber-400',
    iconBg: 'bg-amber-500/15 border-amber-500/25',
    accentColor: 'from-amber-500/20 via-transparent',
    title: 'Configure Alerts',
    subtitle: 'Step 3 of 4 — Alerts & Webhooks',
    description: 'Never miss a data quality issue. Set up Slack, Microsoft Teams, or email alerts with custom severity filters and per-pipeline notification rules.',
    bullets: [
      { icon: '🚨', text: 'Severity filters: error / warning / info' },
      { icon: '📧', text: 'HTML email digests via SMTP with weekly summaries' },
      { icon: '💬', text: 'Slack slash-commands: /aegis status and /aegis run' },
      { icon: '🔔', text: 'Per-pipeline alert rules with pipeline_filter targeting' },
    ],
    cta: 'Set Up Alerts',
    tab: 'alerts',
  },
  {
    id: 'done',
    icon: Sparkles,
    iconColor: 'text-brand-emerald',
    iconBg: 'bg-emerald-500/15 border-emerald-500/25',
    accentColor: 'from-emerald-500/20 via-transparent',
    title: "You're Ready to Go! 🎉",
    subtitle: 'Setup complete — start exploring',
    description: 'Your Aegis workspace is fully configured. Use the sidebar to explore all features — from the AI Agent Playground to Data Lineage graphs.',
    bullets: [
      { icon: '✅', text: 'Global search with Ctrl+K across all entities' },
      { icon: '✅', text: 'Dev / Staging / Prod environment switcher' },
      { icon: '✅', text: 'Mobile-responsive layout on all screen sizes' },
      { icon: '✅', text: 'Dark / light theme toggle in the top navbar' },
    ],
    cta: 'Start Exploring',
    tab: 'dashboard',
  },
] as const;

const ConfettiPiece: React.FC<{ delay: number; x: number; color: string }> = ({ delay, x, color }) => (
  <div
    className="absolute w-2 h-2 rounded-sm animate-bounce"
    style={{
      left: `${x}%`,
      top: '-8px',
      backgroundColor: color,
      animationDelay: `${delay}s`,
      animationDuration: `${1.2 + Math.random() * 0.8}s`,
    }}
  />
);

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ onComplete, onNavigate }) => {
  const [step, setStep] = useState(0);
  const [closing, setClosing] = useState(false);
  const currentStep = STEPS[step];
  const Icon = currentStep.icon;
  const isLast = step === STEPS.length - 1;
  const progress = ((step + 1) / STEPS.length) * 100;

  const confettiColors = ['#6366f1', '#10b981', '#f43f5e', '#f59e0b', '#8b5cf6', '#06b6d4'];
  const confettiPieces = isLast
    ? Array.from({ length: 20 }, (_, i) => ({
        x: Math.round(Math.random() * 90 + 5),
        delay: +(Math.random() * 0.8).toFixed(2),
        color: confettiColors[i % confettiColors.length],
      }))
    : [];

  const handleNext = () => {
    if (isLast) {
      handleComplete();
    } else {
      setStep(s => s + 1);
    }
  };

  const handleNavigate = () => {
    if (currentStep.tab && currentStep.tab !== 'dashboard') {
      onNavigate(currentStep.tab);
    }
  };

  const handleComplete = () => {
    setClosing(true);
    localStorage.setItem('aegis_onboarded', 'true');
    setTimeout(() => {
      onComplete();
    }, 300);
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') handleNext();
      if (e.key === 'ArrowLeft' && step > 0) setStep(s => s - 1);
      if (e.key === 'Escape') handleComplete();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [step, isLast]);

  return (
    <div className={`fixed inset-0 z-[300] flex items-center justify-center p-4 transition-opacity duration-300 ${closing ? 'opacity-0' : 'opacity-100'}`}>
      <div className="absolute inset-0 bg-brand-deep/85 backdrop-blur-md" />

      <div className="relative w-full max-w-lg glass-panel rounded-3xl border border-white/10 shadow-2xl overflow-hidden">
        {/* Ambient glow */}
        <div className={`absolute top-0 left-0 right-0 h-32 bg-gradient-to-b ${currentStep.accentColor} to-transparent pointer-events-none opacity-60 transition-all duration-500`} />

        {/* Confetti on last step */}
        {isLast && (
          <div className="absolute top-0 left-0 right-0 overflow-hidden h-8 pointer-events-none">
            {confettiPieces.map((p, i) => (
              <ConfettiPiece key={i} x={p.x} delay={p.delay} color={p.color} />
            ))}
          </div>
        )}

        {/* Header with close */}
        <div className="relative flex items-center justify-between px-6 pt-6 pb-2">
          {/* Progress dots */}
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={`rounded-full transition-all duration-300 ${
                  i === step
                    ? 'w-5 h-2 bg-indigo-400'
                    : i < step
                    ? 'w-2 h-2 bg-indigo-400/50'
                    : 'w-2 h-2 bg-white/10'
                }`}
              />
            ))}
          </div>
          <button
            onClick={handleComplete}
            title="Skip onboarding"
            className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/10 transition-all text-[10px] flex items-center gap-1.5"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="relative px-8 pt-4 pb-8 space-y-5">
          {/* Icon */}
          <div className={`w-14 h-14 rounded-2xl ${currentStep.iconBg} border flex items-center justify-center`}>
            <Icon size={26} className={currentStep.iconColor} />
          </div>

          {/* Title */}
          <div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-bold mb-1.5">{currentStep.subtitle}</p>
            <h2 className="text-2xl font-extrabold text-white tracking-tight">{currentStep.title}</h2>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed">{currentStep.description}</p>
          </div>

          {/* Bullet points */}
          <div className="space-y-2.5">
            {currentStep.bullets.map((bullet, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-white/3 border border-white/5">
                <span className="text-lg shrink-0">{bullet.icon}</span>
                <span className="text-sm text-slate-300">{bullet.text}</span>
              </div>
            ))}
          </div>

          {/* Progress bar */}
          <div className="h-1 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep(s => s - 1)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white text-xs font-semibold transition-all border border-white/5"
              >
                <ChevronLeft size={14} />
                Back
              </button>
            )}

            {currentStep.cta && currentStep.tab !== 'dashboard' && (
              <button
                onClick={handleNavigate}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-semibold transition-all border border-white/5"
              >
                <ArrowRight size={13} />
                {currentStep.cta}
              </button>
            )}

            <button
              onClick={handleNext}
              className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold transition-all shadow-lg shadow-indigo-500/25 active:scale-[0.98]"
            >
              {isLast ? (
                <>
                  <CheckCircle size={14} />
                  Start Exploring
                </>
              ) : (
                <>
                  Continue
                  <ChevronRight size={14} />
                </>
              )}
            </button>
          </div>

          {/* Skip hint */}
          <p className="text-center text-[10px] text-slate-600">
            Press{' '}
            <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10 text-slate-500 font-mono text-[9px]">ESC</kbd>{' '}
            or{' '}
            <kbd className="px-1 py-0.5 rounded bg-white/5 border border-white/10 text-slate-500 font-mono text-[9px]">→</kbd>{' '}
            to navigate • <button onClick={handleComplete} className="text-slate-500 hover:text-slate-300 underline-offset-2 hover:underline">skip tour</button>
          </p>
        </div>
      </div>
    </div>
  );
};
