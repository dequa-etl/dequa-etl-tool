/* ═══════════════════════════════════════════════════════════════════════════
   Dequa ETL — Marketing Website Runtime Environment Config
   ═══════════════════════════════════════════════════════════════════════════ */

(function() {
  'use strict';

  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  window.__DEQUA_CONFIG__ = Object.freeze({
    // Backend API endpoint URL
    API_BASE_URL: isLocal ? 'http://localhost:8000/api/v1' : '/api/v1',

    // Main ETL Validation Tool SaaS Application URL
    APP_URL: isLocal ? 'http://localhost:3000' : '/app',

    // Marketing site port
    PORT: 9090,

    // Primary email contact channels
    SALES_EMAIL: 'sales@dequa-etl.io',
    SUPPORT_EMAIL: 'support@dequa-etl.io',
    SECURITY_EMAIL: 'security@dequa-etl.io',

    // Metadata
    SITE_NAME: 'Dequa ETL',
    ENVIRONMENT: isLocal ? 'development' : 'production'
  });
})();
