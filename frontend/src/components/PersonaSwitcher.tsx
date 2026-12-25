import React, { useState, useEffect, useRef } from 'react';
import {
  UserCheck, Shield, ChevronDown, Check,
  Wrench, Bug, BarChart3, Activity, Crown
} from 'lucide-react';
import { trackAnalytics } from '../utils/featureFlags';

export interface Persona {
  id: string;
  label: string;
  role: string;
  defaultTab: string;
  defaultHub: string;
  icon: React.ElementType;
  badgeColor: string;
  description: string;
}

export const PERSONAS: Persona[] = [
  {
    id: 'data_engineer',
    label: 'Data Engineer',
    role: 'Pipelines & Engines',
    defaultTab: 'pipelines',
    defaultHub: 'quality',
    icon: Wrench,
    badgeColor: 'text-violet-600 bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800',
    description: 'Pipeline authoring, SQL pushdown, schema migrations & CDC'
  },
  {
    id: 'qa_tester',
    label: 'QA Tester',
    role: 'Quality & Test Suites',
    defaultTab: 'history',
    defaultHub: 'quality',
    icon: Bug,
    badgeColor: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
    description: 'Validation history, row-by-row diffs & chaos test data'
  },
  {
    id: 'data_analyst',
    label: 'Data Analyst',
    role: 'Catalog & Lineage',
    defaultTab: 'catalog',
    defaultHub: 'intelligence',
    icon: BarChart3,
    badgeColor: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800',
    description: 'Business glossary, column provenance & BI reconciliation'
  },
  {
    id: 'sre_ops',
    label: 'SRE / Platform Ops',
    role: 'Incidents & Telemetry',
    defaultTab: 'incidents',
    defaultHub: 'observability',
    icon: Activity,
    badgeColor: 'text-rose-600 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
    description: 'Incident triage, anomaly RCA, downtime MTTR & health'
  },
  {
    id: 'executive_cdo',
    label: 'Executive / CDO',
    role: 'Trust & Governance',
    defaultTab: 'dashboard',
    defaultHub: 'home',
    icon: Crown,
    badgeColor: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
    description: 'Executive Data Trust Score (DQS), SLA attainment & board reports'
  }
];

interface PersonaSwitcherProps {
  onSwitchPersona: (persona: Persona) => void;
  activePersonaId?: string;
}

export const PersonaSwitcher: React.FC<PersonaSwitcherProps> = ({
  onSwitchPersona,
  activePersonaId
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>(() => {
    return activePersonaId || localStorage.getItem('dequa_active_persona') || 'data_engineer';
  });

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activePersonaId) {
      setSelectedId(activePersonaId);
    }
  }, [activePersonaId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activePersona = PERSONAS.find(p => p.id === selectedId) || PERSONAS[0];

  const handleSelect = (persona: Persona) => {
    setSelectedId(persona.id);
    localStorage.setItem('dequa_active_persona', persona.id);
    trackAnalytics('persona_switched', { personaId: persona.id, defaultTab: persona.defaultTab });
    setIsOpen(false);
    onSwitchPersona(persona);
  };

  const Icon = activePersona.icon;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(p => !p)}
        className="h-8 flex items-center gap-1.5 px-2.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-all shadow-sm whitespace-nowrap shrink-0"
        title="Switch persona view & default landing route"
      >
        <span className="p-0.5 rounded bg-white dark:bg-slate-900 shadow-xs shrink-0">
          <Icon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
        </span>
        <span className="hidden md:inline font-medium">{activePersona.label}</span>
        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Persona-Tailored Navigation
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Adapts default landing hub and quick workflows
            </p>
          </div>

          <div className="py-1">
            {PERSONAS.map(p => {
              const ItemIcon = p.icon;
              const isSelected = p.id === activePersona.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelect(p)}
                  className={`w-full text-left px-3 py-2 flex items-start gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                    isSelected ? 'bg-indigo-50/50 dark:bg-indigo-950/20' : ''
                  }`}
                >
                  <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 mt-0.5">
                    <ItemIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {p.label}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {p.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
