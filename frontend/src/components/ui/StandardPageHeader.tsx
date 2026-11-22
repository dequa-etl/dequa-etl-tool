import React from 'react';
import { StandardBadge, StandardBadgeVariant } from './StandardBadge';

export interface ActionConfig {
  label: string;
  onClick?: () => void;
  icon?: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  disabled?: boolean;
}

export interface BadgeConfig {
  text: string;
  variant?: StandardBadgeVariant;
  dot?: boolean;
}

export interface StandardPageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode | BadgeConfig;
  breadcrumbs?: { label: string; onClick?: () => void; active?: boolean }[];
  primaryAction?: React.ReactNode | ActionConfig;
  secondaryActions?: React.ReactNode | ActionConfig[];
  children?: React.ReactNode;
  className?: string;
}

export const StandardPageHeader: React.FC<StandardPageHeaderProps> = ({
  title,
  subtitle,
  badge,
  breadcrumbs,
  primaryAction,
  secondaryActions,
  children,
  className = '',
}) => {
  const renderBadge = () => {
    if (!badge) return null;
    if (React.isValidElement(badge)) return badge;
    if (typeof badge === 'object' && 'text' in badge) {
      return (
        <StandardBadge variant={badge.variant || 'neutral'} dot={badge.dot}>
          {badge.text}
        </StandardBadge>
      );
    }
    return null;
  };

  const renderAction = (action: React.ReactNode | ActionConfig, isPrimary = false) => {
    if (!action) return null;
    if (React.isValidElement(action)) return action;
    if (typeof action === 'object' && 'label' in action) {
      const isPri = isPrimary || action.variant === 'primary';
      const baseClasses = isPri
        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-500/20'
        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700';
      return (
        <button
          key={action.label}
          type="button"
          onClick={action.onClick}
          disabled={action.disabled}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${baseClasses}`}
        >
          {action.icon}
          <span>{action.label}</span>
        </button>
      );
    }
    return null;
  };

  return (
    <div className={`space-y-4 mb-6 ${className}`}>
      {/* Optional Breadcrumb Trail */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-slate-400 dark:text-slate-600">/</span>}
              {crumb.onClick ? (
                <button
                  type="button"
                  onClick={crumb.onClick}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors font-medium cursor-pointer"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className={crumb.active || idx === breadcrumbs.length - 1 ? 'text-slate-900 dark:text-slate-100 font-semibold' : ''}>
                  {crumb.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      {/* Main Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h1>
            {renderBadge()}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {/* Action Controls */}
        {(primaryAction || secondaryActions) && (
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            {Array.isArray(secondaryActions)
              ? secondaryActions.map(act => renderAction(act, false))
              : renderAction(secondaryActions, false)}
            {renderAction(primaryAction, true)}
          </div>
        )}
      </div>

      {/* Optional Sub-toolbar / Filter slot */}
      {children && (
        <div className="pt-2">
          {children}
        </div>
      )}
    </div>
  );
};
