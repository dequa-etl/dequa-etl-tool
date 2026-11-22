import os

def update_app():
    path = "frontend/src/App.tsx"
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # 1. Imports
    new_imports = """const AdoptionAnalyticsDashboard = lazyWithRetry(() => import('./components/AdoptionAnalyticsDashboard').then(m => ({ default: m.AdoptionAnalyticsDashboard })));
const EnterpriseAuditLogs = lazyWithRetry(() => import('./components/EnterpriseAuditLogs').then(m => ({ default: m.EnterpriseAuditLogs })));
const TenantHealthScorecard = lazyWithRetry(() => import('./components/TenantHealthScorecard').then(m => ({ default: m.TenantHealthScorecard })));
import { trackAnalytics } from './utils/featureFlags';
"""
    if "AdoptionAnalyticsDashboard" not in content:
        content = new_imports + content

    # 2. type Tab
    old_tab = "| 'access-control' | 'data-mesh' | 'query-federation' | 'anomaly-rca';"
    new_tab = "| 'access-control' | 'data-mesh' | 'query-federation' | 'anomaly-rca' | 'adoption-analytics' | 'audit-logs' | 'tenant-health';"
    if old_tab in content:
        content = content.replace(old_tab, new_tab, 1)

    # 3. HUBS array: add adoption-analytics to Home, tenant-health to Observability, audit-logs to Settings
    old_home = "tabs: ['dashboard', 'reports'],"
    new_home = "tabs: ['dashboard', 'adoption-analytics', 'reports'],"
    if old_home in content:
        content = content.replace(old_home, new_home, 1)

    old_obs = "tabs: ['incidents', 'metrics', 'anomaly-rca', 'data-sla', 'finops', 'trends', 'health', 'bi-validation'],"
    new_obs = "tabs: ['incidents', 'metrics', 'tenant-health', 'anomaly-rca', 'data-sla', 'finops', 'trends', 'health', 'bi-validation'],"
    if old_obs in content:
        content = content.replace(old_obs, new_obs, 1)

    old_settings = "tabs: ['management', 'access-control', 'alerts', 'ticket-integrations', 'developer', 'license', 'billing'],"
    new_settings = "tabs: ['management', 'audit-logs', 'access-control', 'alerts', 'ticket-integrations', 'developer', 'license', 'billing'],"
    if old_settings in content:
        content = content.replace(old_settings, new_settings, 1)

    # 4. TAB_LABELS
    old_label = "dashboard: 'Executive Dashboard',"
    new_label = """dashboard: 'Executive Dashboard',
  'adoption-analytics': 'Adoption Analytics',
  'audit-logs': 'Global Audit Trail',
  'tenant-health': 'Tenant Health',"""
    if old_label in content:
        content = content.replace(old_label, new_label, 1)

    # 5. PAGE_TITLES
    old_titles = "dashboard: { title: 'Executive Overview', subtitle: 'Data quality metrics, pipelines, and alert feeds' },"
    new_titles = """dashboard: { title: 'Executive Overview', subtitle: 'Data quality metrics, pipelines, and alert feeds' },
  'adoption-analytics': { title: 'Platform Adoption & Usage Telemetry', subtitle: 'Customer engagement, active personas, funnels, and AI usage velocity' },
  'audit-logs': { title: 'Global Audit Trail & Compliance', subtitle: 'Tamper-evident record of all security policies, schema mutations, and role changes' },
  'tenant-health': { title: 'Tenant Infrastructure Health', subtitle: 'Real-time compute latency, worker pools, storage quotas, and license health' },"""
    if old_titles in content:
        content = content.replace(old_titles, new_titles, 1)

    # 6. Mounted components
    target_mount = """          {visitedTabs.has('dashboard') && ("""
    new_mount = """          {visitedTabs.has('adoption-analytics') && (
            <div style={{ display: activeTab === 'adoption-analytics' ? 'block' : 'none' }} aria-hidden={activeTab !== 'adoption-analytics'}>
              <TabErrorBoundary tabKey="adoption-analytics"><Suspense fallback={<TabFallback />}>
                <AdoptionAnalyticsDashboard />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('audit-logs') && (
            <div style={{ display: activeTab === 'audit-logs' ? 'block' : 'none' }} aria-hidden={activeTab !== 'audit-logs'}>
              <TabErrorBoundary tabKey="audit-logs"><Suspense fallback={<TabFallback />}>
                <EnterpriseAuditLogs />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('tenant-health') && (
            <div style={{ display: activeTab === 'tenant-health' ? 'block' : 'none' }} aria-hidden={activeTab !== 'tenant-health'}>
              <TabErrorBoundary tabKey="tenant-health"><Suspense fallback={<TabFallback />}>
                <TenantHealthScorecard />
              </Suspense></TabErrorBoundary>
            </div>
          )}
          {visitedTabs.has('dashboard') && ("""
    if target_mount in content and "adoption-analytics" not in content[content.find("visitedTabs.has('dashboard')") - 200:content.find("visitedTabs.has('dashboard')")]:
        content = content.replace(target_mount, new_mount, 1)

    # 7. Add page_view telemetry hook on tab switch
    if "trackAnalytics('page_view'" not in content:
        old_set_tab = "setActiveTab(targetTab);"
        new_set_tab = """setActiveTab(targetTab);
    trackAnalytics('page_view', { tab: targetTab, persona: localStorage.getItem('dequa_active_persona') });"""
        content = content.replace(old_set_tab, new_set_tab)

    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Updated App.tsx with Adoption Analytics, Audit Logs, and Tenant Health.")

if __name__ == "__main__":
    update_app()
