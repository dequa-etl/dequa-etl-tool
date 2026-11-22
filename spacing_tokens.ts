/**
 * Dequa Enterprise Spacing Scale
 * 4px-aligned geometric spacing tokens for consistent margins, padding, grids, and layouts.
 */

export const spacingTokens = {
  // Base 4px scale
  scale: {
    none: '0px',
    xxs: '2px',
    xs: '4px',
    sm: '8px',
    md: '12px',
    lg: '16px',
    xl: '20px',
    '2xl': '24px',
    '3xl': '32px',
    '4xl': '40px',
    '5xl': '48px',
    '6xl': '64px',
  },

  // Component-specific Layout Padding & Gaps
  components: {
    // Page Shell
    pagePadding: 'p-6 space-y-6',
    pageHeaderGap: 'gap-4',
    
    // Cards
    cardPadding: 'p-5',
    cardPaddingDense: 'p-4',
    cardHeaderGap: 'mb-4',
    
    // Tables
    tableCellPadding: 'px-4 py-3',
    tableCellPaddingDense: 'px-3 py-2',
    tableHeaderPadding: 'px-4 py-3',
    
    // KPI Metrics Grids
    kpiGrid: 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4',
    kpiCardPadding: 'p-4',
    
    // Forms
    formFieldGap: 'space-y-4',
    formInputPadding: 'px-3.5 py-2',
    
    // Modals
    modalPadding: 'p-6',
    modalFooterGap: 'gap-3 pt-5 mt-5',
    
    // Drawers
    drawerHeaderPadding: 'px-5 py-4',
    drawerBodyPadding: 'p-5 space-y-5',
    drawerFooterPadding: 'px-5 py-4',
    
    // Badges & Tags
    badgePadding: 'px-2.5 py-0.5 text-xs',
    badgePaddingSmall: 'px-2 py-0.5 text-[10px]',
  },
};
