import tailwindcssAnimate from 'tailwindcss-animate';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  // Use data-theme attribute to drive dark: variants — matches App.tsx's
  // document.documentElement.setAttribute('data-theme', theme) approach.
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Legacy tokens still used in code (OnboardingWizard, AIDiagnosticsDrawer, GlobalSearch)
        brand: {
          deep: '#030712',   // used in GlobalSearch + OnboardingWizard bg overlay
          emerald: '#10b981',   // used in AIDiagnosticsDrawer status + copy icon
          rose: '#f43f5e',   // used in AIDiagnosticsDrawer status
        },
        // Professional light/dark theme tokens
        app: {
          bg: '#f1f5f9',
          surface: '#ffffff',
          sidebar: '#ffffff',
          border: '#e2e8f0',
          'border-strong': '#cbd5e1',
          text: '#0f172a',
          'text-secondary': '#64748b',
          'text-muted': '#94a3b8',
          primary: '#3b82f6',
          'primary-hover': '#2563eb',
          'primary-light': '#eff6ff',
          success: '#22c55e',
          'success-light': '#f0fdf4',
          warning: '#f59e0b',
          'warning-light': '#fffbeb',
          danger: '#ef4444',
          'danger-light': '#fef2f2',
          purple: '#8b5cf6',
          'purple-light': '#f5f3ff',
          orange: '#f97316',
          'orange-light': '#fff7ed',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        /* Surface shadows */
        'card': '0 1px 3px 0 rgba(0,0,0,0.06), 0 1px 2px -1px rgba(0,0,0,0.06)',
        'card-hover': '0 4px 12px 0 rgba(0,0,0,0.08)',
        'elevated': '0 4px 20px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.05)',
        'floating': '0 16px 48px rgba(0,0,0,0.16), 0 4px 12px rgba(0,0,0,0.08)',
        'dropdown': '0 8px 24px rgba(0,0,0,0.12), 0 2px 6px rgba(0,0,0,0.06)',
        'drawer': '-8px 0 32px rgba(0,0,0,0.12), -2px 0 8px rgba(0,0,0,0.06)',
        /* Button shadows */
        'btn': '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.08)',
        'btn-primary': '0 2px 8px rgba(59,130,246,0.35), 0 1px 2px rgba(59,130,246,0.2)',
        'btn-primary-hover': '0 6px 16px rgba(59,130,246,0.4), 0 2px 4px rgba(59,130,246,0.25)',
        'btn-danger': '0 2px 8px rgba(239,68,68,0.3)',
        /* Colored icon glow */
        'icon-blue': '0 4px 14px rgba(59,130,246,0.35)',
        'icon-green': '0 4px 14px rgba(34,197,94,0.35)',
        'icon-purple': '0 4px 14px rgba(139,92,246,0.35)',
        'icon-amber': '0 4px 14px rgba(245,158,11,0.35)',
        'icon-red': '0 4px 14px rgba(239,68,68,0.35)',
        'icon-teal': '0 4px 14px rgba(20,184,166,0.35)',
        /* Nav active glow */
        'nav-active': '0 2px 10px rgba(59,130,246,0.4)',
        /* Input inset */
        'inset-sm': 'inset 0 1px 3px rgba(0,0,0,0.06)',
        'inset-focus': 'inset 0 1px 2px rgba(0,0,0,0.04), 0 0 0 3px rgba(59,130,246,0.12)',
      },
      animation: {
        'shimmer': 'shimmer 1.6s infinite',
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
    },
  },
  // tailwindcss-animate powers the `animate-in fade-in zoom-in-95 …` entrance
  // classes already used by toasts, modals, and drawers across the app.
  plugins: [tailwindcssAnimate],
}
