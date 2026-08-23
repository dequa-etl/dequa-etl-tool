import React, { useState, useEffect } from 'react';
import { ShieldCheck, Database, Layers, Bell, Sparkles, ChevronRight, ChevronLeft, X, CheckCircle, Zap, ArrowRight } from 'lucide-react';

interface OnboardingWizardProps {
  onComplete: () => void;
  onNavigate: (tab: string) => void;
}

/* The tour tells the workflow story behind the 7-hub sidebar (N13):
   connect → build & run → monitor & fix → explore. */
const STEPS = [
  {
    id: 'welcome',
    icon: ShieldCheck,
    iconColor: 'text-indigo-400',
    iconBg: 'bg-indigo-500/15 border-indigo-500/25',
    accentColor: 'from-indigo-500/20 via-transparent',
    title: 'Welcome to Dequa ETL',
    subtitle: 'Your AI-powered data quality & reconciliation platform',
    description: 'Everything in Dequa follows one simple workflow: connect your data, build a validation, then monitor the results. The sidebar mirrors that journey — 7 hubs, each named for what you want to do.',
    bullets: [
      { icon: '🏠', text: 'Home — your overview: KPIs, quick actions, recent activity' },
      { icon: '🔗', text: 'Connections & Pipelines — connect data, then validate it' },
      { icon: '🚨', text: 'Monitor — incidents and system health in one place' },
      { icon: '🤖', text: 'AI Assistant & Data Explorer — chat, catalog, and lineage' },
    ],
    cta: null,
    tab: null,
  },
  {
    id: 'plan',
    icon: Sparkles,
    iconColor: 'text-indigo-400',
    iconBg: 'bg-indigo-500/15 border-indigo-500/25',
    accentColor: 'from-indigo-500/20 via-transparent',
    title: 'Select Your Subscription Plan',
    subtitle: 'Step 1 of 5 — Billing tier choice',
    description: 'Dequa ETL grows with your organization. Select a subscription plan to match your team\'s validation runs, connections budget, and support needs.',
    bullets: [
      { icon: '🌱', text: 'Starter Plan ($299/mo): 5 connections, 10 active pipelines' },
      { icon: '🚀', text: 'Professional Plan ($999/mo): 25 connections, unlimited pipelines' },
      { icon: '🏢', text: 'Enterprise Plan (Custom): Unlimited resources + Spark serverless' },
    ],
    cta: 'Choose Plan in Settings',
    tab: 'billing',
  },
  {
    id: 'connections',
    icon: Database,
    iconColor: 'text-emerald-400',
    iconBg: 'bg-emerald-500/15 border-emerald-500/25',
    accentColor: 'from-emerald-500/20 via-transparent',
    title: 'First, Connect Your Data',
    subtitle: 'Step 2 of 5 — the Connections hub',
    description: 'Everything starts with a data source. Register your source and target databases — Dequa supports PostgreSQL, MySQL, Snowflake, BigQuery, Databricks, Oracle, dbt, and local file uploads.',
    bullets: [
      { icon: '🔗', text: 'Register up to 50 connections per tenant workspace' },
      { icon: '🧪', text: 'Test connectivity before saving each connection' },
      { icon: '📋', text: 'Browse schemas, tables, and column types visually' },
      { icon: '🗄️', text: 'dbt model auto-discovery for dbt Core connections' },
    ],
    cta: 'Go to Connections',
    tab: 'connections',
  },
  {
    id: 'pipelines',
    icon: Layers,
    iconColor: 'text-violet-400',
    iconBg: 'bg-violet-500/15 border-violet-500/25',
    accentColor: 'from-violet-500/20 via-transparent',
    title: 'Then, Build & Run Validations',
    subtitle: 'Step 3 of 5 — the Pipelines hub',
    description: 'A pipeline compares two tables and reports every mismatch. Build one in the guided 5-step wizard, run it on demand or on a schedule, and review every run in the All Runs tab right next door.',
    bullets: [
      { icon: '🏗️', text: '5-step wizard: tables → mapping → rules → schedule → format rules' },
      { icon: '🔄', text: 'Format Rules normalize dates, decimals & casing before comparing' },
      { icon: '⏱️', text: 'Schedule runs hourly, daily, weekly, or trigger on demand' },
      { icon: '📜', text: 'Every execution lands in the All Runs tab with full diagnostics' },
    ],
    cta: 'Build My First Pipeline',
    tab: 'pipelines',
  },
  {
    id: 'monitor',
    icon: Bell,
    iconColor: 'text-amber-400',
    iconBg: 'bg-amber-500/15 border-amber-500/25',
    accentColor: 'from-amber-500/20 via-transparent',
    title: 'Finally, Monitor & Get Alerted',
    subtitle: 'Step 4 of 5 — the Monitor hub & Settings',
    description: 'When a validation fails, Dequa tells you immediately. Alerts (email, Slack, Teams, webhooks) live under Settings → Notifications; failures can be promoted to the Incident Board for triage.',
    bullets: [
      { icon: '🔔', text: 'Email, Slack, Teams & webhook alerts with severity filters' },
      { icon: '🚨', text: 'One click turns a failed run into a triaged incident' },
      { icon: '🤖', text: 'AI root-cause analysis attached to every failure' },
      { icon: '💓', text: 'System Health tab watches your connections & services' },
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
    subtitle: 'Step 5 of 5 — start exploring',
    description: 'That\'s the whole loop: connect → build → monitor. When you need more, the AI Assistant answers questions and generates test scripts, and Data Explorer maps your catalog and lineage.',
    bullets: [
      { icon: '✅', text: 'Lost? Press Ctrl+K and type what you want to do' },
      { icon: '✅', text: 'Quick-start cards on Home walk you through each task' },
      { icon: '✅', text: 'Hover any sidebar hub for a one-line description' },
      { icon: '✅', text: 'Replay this tour anytime from the Help menu (?)' },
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
    localStorage.setItem('dequa_onboarded', 'true');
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
