import os

def update_app_for_sprint3():
    path = "frontend/src/App.tsx"
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # 1. Imports
    imports_to_add = """import { PersonaSwitcher } from './components/PersonaSwitcher';
const QualityStudio = lazyWithRetry(() => import('./components/QualityStudio').then(m => ({ default: m.QualityStudio })));
const ExecutiveDataTrustCenter = lazyWithRetry(() => import('./components/ExecutiveDataTrustCenter').then(m => ({ default: m.ExecutiveDataTrustCenter })));
"""
    if "PersonaSwitcher" not in content:
        content = imports_to_add + content

    # 2. Add PersonaSwitcher in Header
    target_header_btn = """            {/* OmniPresent AI Assistant toggle (Cmd+J / DEQ-101) */}"""
    new_header_btn = """            {/* Persona Switcher (DEQ-306) */}
            <PersonaSwitcher
              onSwitchPersona={(persona) => {
                setActiveTab(persona.defaultTab as Tab);
                toast.success(`Switched to ${persona.label}`, `Navigated to default workspace: ${persona.role}`);
              }}
            />

            {/* OmniPresent AI Assistant toggle (Cmd+J / DEQ-101) */}"""
    if "PersonaSwitcher" not in content[content.find("header"):content.find("header") + 2000]:
        content = content.replace(target_header_btn, new_header_btn, 1)

    # 3. Mount ExecutiveDataTrustCenter on Dashboard
    target_dashboard = """          {visitedTabs.has('dashboard') && (
            <div style={{ display: activeTab === 'dashboard' ? 'block' : 'none' }} aria-hidden={activeTab !== 'dashboard'}>
              <TabErrorBoundary tabKey="dashboard"><Suspense fallback={<TabFallback />}>
                <Dashboard onCreatePipelineClick={() => setActiveTab('copilot-studio')} onViewHistoryClick={() => setActiveTab('history')} currentUser={currentUser} environment={environment} environmentLabel={envCfg.label} />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""

    new_dashboard = """          {visitedTabs.has('dashboard') && (
            <div style={{ display: activeTab === 'dashboard' ? 'block' : 'none' }} aria-hidden={activeTab !== 'dashboard'}>
              <TabErrorBoundary tabKey="dashboard"><Suspense fallback={<TabFallback />}>
                <div className="space-y-6">
                  <ExecutiveDataTrustCenter onNavigateTab={(tab) => setActiveTab(tab as Tab)} />
                  <Dashboard onCreatePipelineClick={() => setActiveTab('copilot-studio')} onViewHistoryClick={() => setActiveTab('history')} currentUser={currentUser} environment={environment} environmentLabel={envCfg.label} />
                </div>
              </Suspense></TabErrorBoundary>
            </div>
          )}"""
    if target_dashboard in content:
        content = content.replace(target_dashboard, new_dashboard, 1)

    # 4. Mount QualityStudio for copilot-studio and pipelines
    target_copilot = """          {visitedTabs.has('copilot-studio') && (
            <div style={{ display: activeTab === 'copilot-studio' ? 'block' : 'none' }} aria-hidden={activeTab !== 'copilot-studio'}>
              <TabErrorBoundary tabKey="copilot-studio"><Suspense fallback={<TabFallback />}>
                <CopilotPipelineStudio
                  currentUser={currentUser}
                  environment={environment}
                  onClose={() => { setActiveTab(returnToTab || 'pipelines'); setReturnToTab(null); }}
                  onSwitchToClassic={() => setActiveTab('pipelines')}
                  onViewPipeline={(id: any) => { setInitialPipelineId(id); setActiveTab('pipelines'); }}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""

    new_copilot = """          {visitedTabs.has('copilot-studio') && (
            <div style={{ display: activeTab === 'copilot-studio' ? 'block' : 'none' }} aria-hidden={activeTab !== 'copilot-studio'}>
              <TabErrorBoundary tabKey="copilot-studio"><Suspense fallback={<TabFallback />}>
                <QualityStudio
                  currentUser={currentUser}
                  environment={environment}
                  initialMode="copilot"
                  onClose={() => { setActiveTab(returnToTab || 'pipelines'); setReturnToTab(null); }}
                  onNavigateTab={(t) => setActiveTab(t as Tab)}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""
    if target_copilot in content:
        content = content.replace(target_copilot, new_copilot, 1)

    target_pipelines = """          {visitedTabs.has('pipelines') && (
            <div style={{ display: activeTab === 'pipelines' ? 'block' : 'none' }} aria-hidden={activeTab !== 'pipelines'}>
              <TabErrorBoundary tabKey="pipelines"><Suspense fallback={<TabFallback />}>
                <PipelineWizard
                  currentUser={currentUser}
                  onClose={() => { setActiveTab(returnToTab || 'dashboard'); setReturnToTab(null); }}
                  initialPipelineId={initialPipelineId}
                  onClearInitialPipeline={() => setInitialPipelineId(null)}
                  environment={environment}
                  onNavigateToCopilotStudio={() => setActiveTab('copilot-studio')}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""

    new_pipelines = """          {visitedTabs.has('pipelines') && (
            <div style={{ display: activeTab === 'pipelines' ? 'block' : 'none' }} aria-hidden={activeTab !== 'pipelines'}>
              <TabErrorBoundary tabKey="pipelines"><Suspense fallback={<TabFallback />}>
                <QualityStudio
                  currentUser={currentUser}
                  environment={environment}
                  initialMode="wizard"
                  initialPipelineId={initialPipelineId}
                  onClose={() => { setActiveTab(returnToTab || 'dashboard'); setReturnToTab(null); }}
                  onNavigateTab={(t) => setActiveTab(t as Tab)}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""
    if target_pipelines in content:
        content = content.replace(target_pipelines, new_pipelines, 1)

    target_canvas = """          {visitedTabs.has('visual-canvas') && (
            <div style={{ display: activeTab === 'visual-canvas' ? 'block' : 'none' }} aria-hidden={activeTab !== 'visual-canvas'}>
              <TabErrorBoundary tabKey="visual-canvas"><Suspense fallback={<TabFallback />}>
                <VisualPipelineCanvas />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""

    new_canvas = """          {visitedTabs.has('visual-canvas') && (
            <div style={{ display: activeTab === 'visual-canvas' ? 'block' : 'none' }} aria-hidden={activeTab !== 'visual-canvas'}>
              <TabErrorBoundary tabKey="visual-canvas"><Suspense fallback={<TabFallback />}>
                <QualityStudio
                  currentUser={currentUser}
                  environment={environment}
                  initialMode="canvas"
                  onNavigateTab={(t) => setActiveTab(t as Tab)}
                />
              </Suspense></TabErrorBoundary>
            </div>
          )}"""
    if target_canvas in content:
        content = content.replace(target_canvas, new_canvas, 1)

    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Updated App.tsx with Sprint 3 & 4 foundations.")

if __name__ == "__main__":
    update_app_for_sprint3()
