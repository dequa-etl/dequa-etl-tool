/**
 * Dequa Enterprise SaaS Design Tokens
 * Standardized across light & dark themes, typography, spacing, elevations, and components.
 * Inspired by enterprise standards: Datadog, Linear, Stripe Dashboard, Vercel, Grafana Cloud.
 */

export const designTokens = {
  // Spacing Scale (rem-based, 4px grid)
  spacing: {
    none: '0',
    xxs: '0.125rem', // 2px
    xs: '0.25rem',   // 4px
    sm: '0.5rem',    // 8px
    md: '0.75rem',   // 12px
    lg: '1rem',      // 16px
    xl: '1.25rem',   // 20px
    '2xl': '1.5rem',  // 24px
    '3xl': '2rem',    // 32px
    '4xl': '2.5rem',  // 40px
    '5xl': '3rem',    // 48px
  },

  // Typography Tokens
  typography: {
    fontFamily: {
      sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      mono: ['JetBrains Mono', 'Fira Code', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
    },
    fontSize: {
      '2xs': ['0.6875rem', { lineHeight: '0.875rem', letterSpacing: '0.01em' }], // 11px
      xs: ['0.75rem', { lineHeight: '1rem', letterSpacing: '0' }],                // 12px
      sm: ['0.8125rem', { lineHeight: '1.25rem', letterSpacing: '-0.005em' }],   // 13px
      base: ['0.875rem', { lineHeight: '1.375rem', letterSpacing: '-0.01em' }],   // 14px
      md: ['1rem', { lineHeight: '1.5rem', letterSpacing: '-0.01em' }],          // 16px
      lg: ['1.125rem', { lineHeight: '1.625rem', letterSpacing: '-0.015em' }],   // 18px
      xl: ['1.25rem', { lineHeight: '1.75rem', letterSpacing: '-0.02em' }],      // 20px
      '2xl': ['1.5rem', { lineHeight: '2rem', letterSpacing: '-0.025em' }],       // 24px
      '3xl': ['1.875rem', { lineHeight: '2.25rem', letterSpacing: '-0.03em' }],   // 30px
    },
    fontWeight: {
      normal: '400',
      medium: '500',
      semibold: '600',
      bold: '700',
      extrabold: '800',
    },
  },

  // Border Radii Tokens
  radius: {
    none: '0',
    sm: '0.25rem',   // 4px
    md: '0.375rem',  // 6px
    lg: '0.5rem',    // 8px
    xl: '0.75rem',   // 12px
    '2xl': '1rem',   // 16px
    full: '9999px',
  },

  // Color Palette Tokens
  colors: {
    brand: {
      50: '#eff6ff',
      100: '#dbeafe',
      200: '#bfdbfe',
      300: '#93c5fd',
      400: '#60a5fa',
      500: '#3b82f6',
      600: '#2563eb', // Primary brand color
      700: '#1d4ed8',
      800: '#1e40af',
      900: '#1e3a8a',
      950: '#172554',
    },
    slate: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#475569',
      700: '#334155',
      800: '#1e293b',
      850: '#172033',
      900: '#0f172a',
      950: '#0a0f1d',
    },
    status: {
      success: {
        bgLight: '#f0fdf4',
        borderLight: '#bbf7d0',
        textLight: '#166534',
        bgDark: 'rgba(20, 83, 45, 0.35)',
        borderDark: 'rgba(34, 197, 94, 0.3)',
        textDark: '#4ade80',
        solid: '#22c55e',
      },
      warning: {
        bgLight: '#fffbeb',
        borderLight: '#fde68a',
        textLight: '#92400e',
        bgDark: 'rgba(120, 53, 15, 0.35)',
        borderDark: 'rgba(245, 158, 11, 0.3)',
        textDark: '#fcd34d',
        solid: '#f59e0b',
      },
      danger: {
        bgLight: '#fef2f2',
        borderLight: '#fecaca',
        textLight: '#991b1b',
        bgDark: 'rgba(127, 29, 29, 0.35)',
        borderDark: 'rgba(239, 68, 68, 0.3)',
        textDark: '#f87171',
        solid: '#ef4444',
      },
      info: {
        bgLight: '#eff6ff',
        borderLight: '#bfdbfe',
        textLight: '#1e40af',
        bgDark: 'rgba(30, 58, 138, 0.35)',
        borderDark: 'rgba(59, 130, 246, 0.3)',
        textDark: '#60a5fa',
        solid: '#3b82f6',
      },
      purple: {
        bgLight: '#faf5ff',
        borderLight: '#e9d5ff',
        textLight: '#6b21a8',
        bgDark: 'rgba(88, 28, 135, 0.35)',
        borderDark: 'rgba(168, 85, 247, 0.3)',
        textDark: '#c084fc',
        solid: '#a855f7',
      },
    },
  },

  // Elevation & Shadows
  shadows: {
    card: '0 1px 3px 0 rgba(0, 0, 0, 0.05), 0 1px 2px -1px rgba(0, 0, 0, 0.05)',
    cardHover: '0 4px 12px 0 rgba(0, 0, 0, 0.08), 0 2px 4px -1px rgba(0, 0, 0, 0.04)',
    elevated: '0 4px 20px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
    dropdown: '0 8px 24px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.06)',
    modal: '0 20px 48px -12px rgba(0, 0, 0, 0.25), 0 8px 20px -6px rgba(0, 0, 0, 0.12)',
    drawer: '-8px 0 32px rgba(0, 0, 0, 0.12), -2px 0 8px rgba(0, 0, 0, 0.06)',
    btnPrimary: '0 1px 2px rgba(0, 0, 0, 0.05), 0 1px 3px rgba(37, 99, 235, 0.2)',
  },

  // Z-index hierarchy
  zIndex: {
    deep: -1,
    base: 0,
    elevated: 10,
    sticky: 20,
    header: 30,
    sidebar: 40,
    backdrop: 50,
    drawer: 60,
    modal: 70,
    popover: 80,
    toast: 90,
    tooltip: 100,
  },

  // Component Standard Presets
  components: {
    card: {
      base: 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-card transition-all',
      hover: 'hover:shadow-card-hover hover:border-slate-300 dark:hover:border-slate-700',
    },
    button: {
      primary: 'bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs md:text-sm px-3.5 py-2 rounded-lg shadow-sm transition-all focus-visible:ring-2 focus-visible:ring-blue-500/50 active:scale-[0.99]',
      secondary: 'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium text-xs md:text-sm px-3.5 py-2 rounded-lg shadow-sm transition-all active:scale-[0.99]',
      danger: 'bg-red-600 hover:bg-red-700 text-white font-semibold text-xs md:text-sm px-3.5 py-2 rounded-lg shadow-sm transition-all active:scale-[0.99]',
      ghost: 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 font-medium text-xs md:text-sm px-2.5 py-1.5 rounded-lg transition-colors',
    },
    badge: {
      success: 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
      warning: 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
      danger: 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
      info: 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60',
      neutral: 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    },
    table: {
      wrapper: 'w-full overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900',
      head: 'bg-slate-50 dark:bg-slate-850/80 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider',
      row: 'border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors',
      cell: 'px-4 py-3 text-xs text-slate-700 dark:text-slate-300',
    },
    input: {
      base: 'w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs md:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all',
    },
  },
} as const;

export type DesignTokens = typeof designTokens;
export { enterpriseColorSystem } from './enterprise_color_system';
export { spacingTokens } from './spacing_tokens';
export { typographyTokens } from './typography_tokens';
export default designTokens;
