/**
 * Dequa Enterprise Typography System
 * Standardized font scale, line heights, letter spacing, and weights for enterprise data density.
 */

export const typographyTokens = {
  fontFamilies: {
    sans: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    mono: '"JetBrains Mono", "Fira Code", Menlo, Monaco, Consolas, monospace',
  },

  // Font Sizes with Line Heights & Tracking
  sizes: {
    '2xs': {
      fontSize: '0.6875rem', // 11px
      lineHeight: '0.875rem',
      letterSpacing: '0.02em',
      tailwind: 'text-[11px] leading-tight tracking-wider',
    },
    xs: {
      fontSize: '0.75rem',   // 12px
      lineHeight: '1rem',
      letterSpacing: '0',
      tailwind: 'text-xs leading-4',
    },
    sm: {
      fontSize: '0.8125rem', // 13px
      lineHeight: '1.25rem',
      letterSpacing: '-0.005em',
      tailwind: 'text-[13px] leading-5',
    },
    base: {
      fontSize: '0.875rem',  // 14px
      lineHeight: '1.375rem',
      letterSpacing: '-0.01em',
      tailwind: 'text-sm leading-relaxed',
    },
    md: {
      fontSize: '1rem',      // 16px
      lineHeight: '1.5rem',
      letterSpacing: '-0.01em',
      tailwind: 'text-base leading-6',
    },
    lg: {
      fontSize: '1.125rem',  // 18px
      lineHeight: '1.625rem',
      letterSpacing: '-0.015em',
      tailwind: 'text-lg leading-7 font-bold',
    },
    xl: {
      fontSize: '1.25rem',   // 20px
      lineHeight: '1.75rem',
      letterSpacing: '-0.02em',
      tailwind: 'text-xl leading-7 font-bold',
    },
    '2xl': {
      fontSize: '1.5rem',    // 24px
      lineHeight: '2rem',
      letterSpacing: '-0.025em',
      tailwind: 'text-2xl leading-8 font-bold tracking-tight',
    },
    '3xl': {
      fontSize: '1.875rem',  // 30px
      lineHeight: '2.25rem',
      letterSpacing: '-0.03em',
      tailwind: 'text-3xl leading-9 font-extrabold tracking-tight',
    },
  },

  // Semantic Typography Roles
  roles: {
    pageTitle: 'text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight',
    pageSubtitle: 'text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed max-w-2xl',
    sectionTitle: 'text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight',
    sectionSubtitle: 'text-xs text-slate-500 dark:text-slate-400 mt-0.5',
    cardHeader: 'text-xs font-bold text-slate-900 dark:text-slate-100',
    tableHeader: 'text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500',
    tableBody: 'text-xs text-slate-700 dark:text-slate-300 font-medium',
    kpiValue: 'text-2xl font-bold text-slate-900 dark:text-white tracking-tight',
    kpiLabel: 'text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block',
    formLabel: 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5',
    formHint: 'text-[11px] text-slate-400 dark:text-slate-500 mt-1',
    codeBlock: 'font-mono text-xs leading-relaxed text-slate-200',
  },
};
