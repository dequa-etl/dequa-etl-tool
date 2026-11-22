/**
 * Dequa Enterprise Feature Flags & Telemetry Service
 * Governs progressive rollout, safe rollbacks, and product analytics.
 */

export interface FeatureFlags {
  FEATURE_SQL_STUDIO: boolean;
  FEATURE_UNIFIED_LINEAGE: boolean;
  FEATURE_CONTRACTS_V2: boolean;
  FEATURE_AI_DRAWER: boolean;
  FEATURE_EXECUTIVE_TRUST_CENTER: boolean;
}

const DEFAULT_FLAGS: FeatureFlags = {
  FEATURE_SQL_STUDIO: true,
  FEATURE_UNIFIED_LINEAGE: true,
  FEATURE_CONTRACTS_V2: true,
  FEATURE_AI_DRAWER: true,
  FEATURE_EXECUTIVE_TRUST_CENTER: true, // Delivered in Sprint 4
};

export const getFeatureFlags = (): FeatureFlags => {
  try {
    const saved = localStorage.getItem('dequa_feature_flags');
    if (saved) {
      return { ...DEFAULT_FLAGS, ...JSON.parse(saved) };
    }
  } catch {
    /* fallback to defaults */
  }
  return DEFAULT_FLAGS;
};

export const setFeatureFlag = (key: keyof FeatureFlags, enabled: boolean): void => {
  try {
    const current = getFeatureFlags();
    current[key] = enabled;
    localStorage.setItem('dequa_feature_flags', JSON.stringify(current));
  } catch {
    /* ignore */
  }
};

export interface AnalyticsEvent {
  event: string;
  timestamp: number;
  properties?: Record<string, any>;
}

export const trackAnalytics = (event: string, properties?: Record<string, any>): void => {
  try {
    const raw = localStorage.getItem('dequa_analytics_events');
    const events: AnalyticsEvent[] = raw ? JSON.parse(raw) : [];
    events.push({
      event,
      timestamp: Date.now(),
      properties
    });
    // Keep last 100 events
    localStorage.setItem('dequa_analytics_events', JSON.stringify(events.slice(-100)));
  } catch {
    /* ignore */
  }
};

export interface AnalyticsSummary {
  totalEvents: number;
  activePersona: string;
  topEvents: Record<string, number>;
  recentEvents: AnalyticsEvent[];
}

export const getAnalyticsSummary = (): AnalyticsSummary => {
  try {
    const raw = localStorage.getItem('dequa_analytics_events');
    const events: AnalyticsEvent[] = raw ? JSON.parse(raw) : [];
    const activePersona = localStorage.getItem('dequa_active_persona') || 'data_engineer';
    const topEvents: Record<string, number> = {};
    for (const e of events) {
      topEvents[e.event] = (topEvents[e.event] || 0) + 1;
    }
    return {
      totalEvents: events.length,
      activePersona,
      topEvents,
      recentEvents: events.slice(-10).reverse()
    };
  } catch {
    return {
      totalEvents: 0,
      activePersona: 'data_engineer',
      topEvents: {},
      recentEvents: []
    };
  }
};
