import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, XCircle, AlertTriangle, Info } from 'lucide-react';
import type { ToastPayload } from '../utils/toast';

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastPayload[]>([]);

  useEffect(() => {
    const handler = (e: Event) => {
      const payload = (e as CustomEvent<ToastPayload>).detail;
      setToasts(prev => [...prev, payload]);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== payload.id));
      }, payload.duration);
    };
    window.addEventListener('aegis:toast', handler);
    return () => window.removeEventListener('aegis:toast', handler);
  }, []);

  if (toasts.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 w-80 pointer-events-none">
      {toasts.map(t => {
        const isSuccess = t.type === 'success';
        const isError   = t.type === 'error';
        const isWarning = t.type === 'warning';
        const Icon = isSuccess ? CheckCircle : isError ? XCircle : isWarning ? AlertTriangle : Info;
        const border = isSuccess
          ? 'border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900'
          : isError
          ? 'border-red-200 dark:border-red-800 bg-white dark:bg-slate-900'
          : isWarning
          ? 'border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900'
          : 'border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900';
        const accent = isSuccess
          ? 'bg-emerald-500'
          : isError
          ? 'bg-red-500'
          : isWarning
          ? 'bg-amber-500'
          : 'bg-blue-500';
        const iconCls = isSuccess
          ? 'text-emerald-500'
          : isError
          ? 'text-red-500'
          : isWarning
          ? 'text-amber-500'
          : 'text-blue-500';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto relative flex items-start gap-3 pl-4 pr-3 py-3 rounded-xl border shadow-elevated overflow-hidden ${border}`}
          >
            {/* Left accent bar */}
            <div className={`absolute left-0 top-0 bottom-0 w-1 ${accent}`} />
            <Icon className={`${iconCls} mt-0.5 shrink-0`} size={15} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-tight">{t.title}</p>
              {t.message && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{t.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToasts(prev => prev.filter(x => x.id !== t.id))}
              className="text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-300 transition-colors shrink-0 mt-0.5"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>,
    document.body
  );
};
