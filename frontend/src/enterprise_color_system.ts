/**
 * Dequa Enterprise Color System
 * Unified design token palette enforcing strict semantic color mapping across light and dark themes.
 * Zero random colors, zero rogue gradients, 100% WCAG AA contrast compliance.
 */

export interface ColorRole {
  bgLight: string;
  bgDark: string;
  borderLight: string;
  borderDark: string;
  textLight: string;
  textDark: string;
  solid: string;
  solidHover: string;
  dot: string;
}

export const enterpriseColorSystem = {
  // Brand Primary (Enterprise Royal Blue)
  primary: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#2563eb', // Core Primary
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
    950: '#172554',
  },

  // Slate Neutral Scales
  neutral: {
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

  // Semantic Status Color Roles
  status: {
    // Green = Success, Passed, Healthy, Active, Verified
    success: {
      bgLight: '#f0fdf4',
      bgDark: 'rgba(20, 83, 45, 0.35)',
      borderLight: '#bbf7d0',
      borderDark: 'rgba(34, 197, 94, 0.3)',
      textLight: '#166534',
      textDark: '#4ade80',
      solid: '#22c55e',
      solidHover: '#16a34a',
      dot: 'bg-emerald-500',
    } as ColorRole,

    // Red = Critical Failure, Breach, Outage, Error, Deleted
    failure: {
      bgLight: '#fef2f2',
      bgDark: 'rgba(127, 29, 29, 0.35)',
      borderLight: '#fecaca',
      borderDark: 'rgba(239, 68, 68, 0.3)',
      textLight: '#991b1b',
      textDark: '#f87171',
      solid: '#ef4444',
      solidHover: '#dc2626',
      dot: 'bg-red-500',
    } as ColorRole,

    // Amber / Yellow = Warning, Degraded, Drift Detected, Pending Review
    warning: {
      bgLight: '#fffbeb',
      bgDark: 'rgba(120, 53, 15, 0.35)',
      borderLight: '#fde68a',
      borderDark: 'rgba(245, 158, 11, 0.3)',
      textLight: '#92400e',
      textDark: '#fbbf24',
      solid: '#f59e0b',
      solidHover: '#d97706',
      dot: 'bg-amber-500',
    } as ColorRole,

    // Blue / Cyan = Informational, Running, In Progress, Syncing
    info: {
      bgLight: '#eff6ff',
      bgDark: 'rgba(30, 58, 138, 0.35)',
      borderLight: '#bfdbfe',
      borderDark: 'rgba(59, 130, 246, 0.3)',
      textLight: '#1e40af',
      textDark: '#60a5fa',
      solid: '#3b82f6',
      solidHover: '#2563eb',
      dot: 'bg-blue-500',
    } as ColorRole,

    // Purple / Indigo = Governance, Policy, Contract, Schema, PII
    governance: {
      bgLight: '#faf5ff',
      bgDark: 'rgba(88, 28, 135, 0.35)',
      borderLight: '#e9d5ff',
      borderDark: 'rgba(168, 85, 247, 0.3)',
      textLight: '#6b21a8',
      textDark: '#c084fc',
      solid: '#a855f7',
      solidHover: '#9333ea',
      dot: 'bg-purple-500',
    } as ColorRole,

    // Neutral / Slate = Draft, Archived, Idle, Skipped
    neutral: {
      bgLight: '#f1f5f9',
      bgDark: 'rgba(30, 41, 59, 0.5)',
      borderLight: '#e2e8f0',
      borderDark: 'rgba(100, 116, 139, 0.3)',
      textLight: '#475569',
      textDark: '#94a3b8',
      solid: '#64748b',
      solidHover: '#475569',
      dot: 'bg-slate-400',
    } as ColorRole,
  },

  // Surface Elevations (Light vs Dark)
  surfaces: {
    appBackground: {
      light: '#f8fafc',
      dark: '#0a0f1d',
    },
    cardBackground: {
      light: '#ffffff',
      dark: '#0f172a',
    },
    subtleBackground: {
      light: '#f1f5f9',
      dark: '#172033',
    },
    drawerBackground: {
      light: '#ffffff',
      dark: '#0f172a',
    },
    modalBackground: {
      light: '#ffffff',
      dark: '#0f172a',
    },
    border: {
      light: '#e2e8f0',
      dark: '#1e293b',
      subtle: '#cbd5e1',
    },
  },
};
