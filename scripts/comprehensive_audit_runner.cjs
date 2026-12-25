const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = process.env.DEQUA_URL || 'http://127.0.0.1:3000';
const BACKEND_URL = process.env.API_URL || 'http://127.0.0.1:3000';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SCREENSHOT_DIR = path.resolve(__dirname, '../screenshots/audit');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

// 51 active tabs across all 7 hubs
const ALL_TABS = [
  // Home
  { hub: 'home', tab: 'dashboard', label: 'Overview Dashboard' },
  { hub: 'home', tab: 'adoption-analytics', label: 'Product Adoption' },
  { hub: 'home', tab: 'reports', label: 'Scheduled Reports' },
  // Quality Studio
  { hub: 'quality', tab: 'copilot-studio', label: 'Pipeline Copilot' },
  { hub: 'quality', tab: 'pipelines', label: 'Validation Pipelines' },
  { hub: 'quality', tab: 'self-healing', label: 'Autonomous Self-Healing' },
  { hub: 'quality', tab: 'visual-canvas', label: 'Interactive DAG Canvas' },
  { hub: 'quality', tab: 'data-diff', label: 'Tabular Data Diff' },
  { hub: 'quality', tab: 'cicd-gate', label: 'CI/CD Quality Gate' },
  { hub: 'quality', tab: 'history', label: 'Validation Runs' },
  { hub: 'quality', tab: 'gitops', label: 'GitOps Pipeline Versioning' },
  // Observability
  { hub: 'observability', tab: 'incidents', label: 'Incident Triage Board' },
  { hub: 'observability', tab: 'metrics', label: 'Observability Intelligence' },
  { hub: 'observability', tab: 'tenant-health', label: 'Tenant Health' },
  { hub: 'observability', tab: 'anomaly-rca', label: 'Multi-Dim Anomaly RCA' },
  { hub: 'observability', tab: 'data-sla', label: 'Data SLA Scorecard' },
  { hub: 'observability', tab: 'finops', label: 'FinOps Cost Manager' },
  { hub: 'observability', tab: 'trends', label: 'Trend Validation' },
  { hub: 'observability', tab: 'health', label: 'System Health' },
  { hub: 'observability', tab: 'bi-validation', label: 'BI & Viz Validation' },
  // Data Intelligence
  { hub: 'intelligence', tab: 'catalog', label: 'Global Data Catalog' },
  { hub: 'intelligence', tab: 'data-mesh', label: 'Data Mesh Governance' },
  { hub: 'intelligence', tab: 'pii-governance', label: 'PII Governance Studio' },
  { hub: 'intelligence', tab: 'lineage', label: 'Table Lineage' },
  { hub: 'intelligence', tab: 'column-lineage', label: 'Column Lineage & Blast Radius' },
  { hub: 'intelligence', tab: 'schema-registry', label: 'Schema Registry' },
  { hub: 'intelligence', tab: 'data-contracts', label: 'Data Contracts' },
  // Data Platform
  { hub: 'platform', tab: 'connections', label: 'Data Connections' },
  { hub: 'platform', tab: 'query-federation', label: 'Virtual Warehouse' },
  { hub: 'platform', tab: 'scratchpad', label: 'SQL Studio Pushdown' },
  { hub: 'platform', tab: 'cdc', label: 'Change Data Capture' },
  { hub: 'platform', tab: 'streaming', label: 'Streaming & DLQ Manager' },
  { hub: 'platform', tab: 'orchestration', label: 'Workflow Orchestration' },
  { hub: 'platform', tab: 'lakehouse', label: 'Lakehouse Tables' },
  { hub: 'platform', tab: 'reverse-etl', label: 'Reverse ETL' },
  // AI Engineering Hub
  { hub: 'ai', tab: 'agents', label: 'Custom AI Agents' },
  { hub: 'ai', tab: 'model-eval', label: 'LLM Benchmark & Model Eval' },
  { hub: 'ai', tab: 'vector-rag', label: 'Vector DB & RAG Inspector' },
  { hub: 'ai', tab: 'synthetic-data', label: 'Synthetic Data & Chaos' },
  { hub: 'ai', tab: 'testing', label: 'AI Data Testing & Profiler' },
  { hub: 'ai', tab: 'playground', label: 'Prompt Lab & Testbed' },
  { hub: 'ai', tab: 'marketplace', label: 'Validation Marketplace' },
  // Settings
  { hub: 'settings', tab: 'docs', label: 'Documentation' },
  { hub: 'settings', tab: 'audit-logs', label: 'Enterprise Audit Logs' },
  { hub: 'settings', tab: 'access-control', label: 'Enterprise ABAC' },
  { hub: 'settings', tab: 'management', label: 'User Management' },
  { hub: 'settings', tab: 'alerts', label: 'Alerts & Webhooks' },
  { hub: 'settings', tab: 'llm-config', label: 'AI Provider Settings' },
  { hub: 'settings', tab: 'ticket-integrations', label: 'Ticketing Integrations' },
  { hub: 'settings', tab: 'developer', label: 'Developer Portal' },
  { hub: 'settings', tab: 'license', label: 'License Settings' },
  { hub: 'settings', tab: 'billing', label: 'Billing Settings' },
];

async function runComprehensiveAudit() {
  console.log('================================================================');
  console.log('       DEQUA PLATFORM — COMPLETE VISUAL, UX & RESPONSIVENESS AUDIT');
  console.log('================================================================');

  // Authenticate
  console.log('\n[1/7] Authenticating with backend API...');
  const loginRes = await fetch(`${BACKEND_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      username: 'admin@dequa.com',
      password: 'Admin123!',
    }),
  });

  if (!loginRes.ok) {
    throw new Error(`Login failed with status ${loginRes.status}: ${await loginRes.text()}`);
  }
  const authData = await loginRes.json();
  const token = authData.access_token;
  console.log('✅ Authenticated successfully as admin@dequa.com');

  const profileRes = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const userProfile = await profileRes.json();
  console.log('✅ User profile:', userProfile.email, `(${userProfile.role})`);

  // Launch Chrome
  console.log('\n[2/7] Launching Headless Chrome Browser...');
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--window-size=1920,1080'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const pageErrors = [];
  const consoleErrors = [];

  page.on('pageerror', (err) => pageErrors.push(err.toString()));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // Navigate & hydrate session
  console.log('\n[3/7] Hydrating UI session at', BASE_URL);
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.evaluate((tok, usr) => {
    localStorage.setItem('dequa_token', tok);
    localStorage.setItem('dequa_user', JSON.stringify(usr));
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_theme', 'light');
    localStorage.setItem('dequa_sidebar_collapsed', 'false');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
  }, token, userProfile);

  await page.goto(`${BASE_URL}/#tab=dashboard`, { waitUntil: 'networkidle2', timeout: 30000 });
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(1500);

  // Verification helper
  async function evaluatePageState() {
    return await page.evaluate(() => {
      const text = document.body.innerText;
      const hasCrash = text.includes('Something went wrong') && text.includes('A rendering error occurred in this tab');
      const docWidth = document.documentElement.scrollWidth;
      const winWidth = window.innerWidth;
      const hasHorizontalOverflow = docWidth > winWidth + 5; // tolerance
      const kpis = document.querySelectorAll('.kpi-card, [class*="StandardMetricsCard"], [data-testid*="kpi"]');
      const tables = document.querySelectorAll('table');
      const charts = document.querySelectorAll('svg, canvas, [class*="recharts"]');

      return {
        hasCrash,
        hasHorizontalOverflow,
        docWidth,
        winWidth,
        kpiCount: kpis.length,
        tableCount: tables.length,
        chartCount: charts.length,
      };
    });
  }

  // -------------------------------------------------------------
  // PHASE 2, 3, 4: 4-Way Layout Matrix Test on ALL 51 Pages
  // 1. Light Mode + Sidebar Expanded
  // 2. Light Mode + Sidebar Collapsed
  // 3. Dark Mode + Sidebar Expanded
  // 4. Dark Mode + Sidebar Collapsed
  // -------------------------------------------------------------
  console.log('\n[4/7] Testing 4-Way Layout Matrix across all 51 pages...');
  const matrixConfigs = [
    { mode: 'light', collapsed: false, name: 'Light_Expanded' },
    { mode: 'light', collapsed: true, name: 'Light_Collapsed' },
    { mode: 'dark', collapsed: false, name: 'Dark_Expanded' },
    { mode: 'dark', collapsed: true, name: 'Dark_Collapsed' },
  ];

  const pageMatrixResults = {};

  for (const item of ALL_TABS) {
    pageMatrixResults[item.tab] = {
      label: item.label,
      hub: item.hub,
      matrix: {},
    };

    // Navigate to tab
    await page.evaluate((t) => {
      window.location.hash = `#tab=${t}`;
    }, item.tab);
    await sleep(600);

    for (const cfg of matrixConfigs) {
      // Set theme & collapsed state
      await page.evaluate((mode, collapsed) => {
        document.documentElement.setAttribute('data-theme', mode);
        if (mode === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        localStorage.setItem('dequa_theme', mode);

        // Sidebar collapse trigger
        const isCurrentlyCollapsed = localStorage.getItem('dequa_sidebar_collapsed') === 'true';
        if (isCurrentlyCollapsed !== collapsed) {
          const btn = document.querySelector('button[title*="sidebar"], button[aria-label*="sidebar"]');
          if (btn) btn.click();
          localStorage.setItem('dequa_sidebar_collapsed', String(collapsed));
        }
      }, cfg.mode, cfg.collapsed);

      await sleep(300);
      const state = await evaluatePageState();

      const pass = !state.hasCrash && !state.hasHorizontalOverflow;
      pageMatrixResults[item.tab].matrix[cfg.name] = {
        pass,
        hasCrash: state.hasCrash,
        hasHorizontalOverflow: state.hasHorizontalOverflow,
        docWidth: state.docWidth,
        winWidth: state.winWidth,
      };

      if (!pass) {
        console.log(`  ❌ [${item.tab}] failed in ${cfg.name}: crash=${state.hasCrash}, overflow=${state.hasHorizontalOverflow} (${state.docWidth}px vs ${state.winWidth}px)`);
      }
    }

    // Capture visual regression screenshots for landmark pages in all 4 modes
    const keyScreenshots = ['dashboard', 'copilot-studio', 'incidents', 'metrics', 'catalog', 'connections', 'agents', 'data-contracts', 'data-sla', 'data-diff'];
    if (keyScreenshots.includes(item.tab)) {
      for (const cfg of matrixConfigs) {
        await page.evaluate((mode, collapsed) => {
          document.documentElement.setAttribute('data-theme', mode);
          if (mode === 'dark') document.documentElement.classList.add('dark');
          else document.documentElement.classList.remove('dark');
        }, cfg.mode, cfg.collapsed);
        const screenshotPath = path.join(SCREENSHOT_DIR, `${item.tab}_${cfg.name}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: false });
      }
    }

    process.stdout.write(`  Audited ${item.tab} (4 matrix states) - OK\n`);
  }

  // -------------------------------------------------------------
  // PHASE 5: Responsive Breakpoints Testing
  // -------------------------------------------------------------
  console.log('\n[5/7] Testing 6 Responsive Breakpoints...');
  const BREAKPOINTS = [
    { name: 'Mobile_390x844', width: 390, height: 844 },
    { name: 'SmallLaptop_1366x768', width: 1366, height: 768 },
    { name: 'StandardLaptop_1440x900', width: 1440, height: 900 },
    { name: 'Desktop_1920x1080', width: 1920, height: 1080 },
    { name: 'Ultrawide_3440x1440', width: 3440, height: 1440 },
    { name: '4K_3840x2160', width: 3840, height: 2160 },
  ];

  const responsiveResults = [];
  const testTabsForBreakpoints = ['dashboard', 'copilot-studio', 'incidents', 'metrics', 'catalog', 'connections', 'pipelines', 'data-diff'];

  for (const bp of BREAKPOINTS) {
    await page.setViewport({ width: bp.width, height: bp.height });
    await sleep(400);

    for (const tab of testTabsForBreakpoints) {
      await page.evaluate((t) => { window.location.hash = `#tab=${t}`; }, tab);
      await sleep(600);
      const state = await evaluatePageState();

      const itemRes = {
        breakpoint: bp.name,
        tab,
        width: bp.width,
        height: bp.height,
        hasCrash: state.hasCrash,
        hasHorizontalOverflow: state.hasHorizontalOverflow,
        docWidth: state.docWidth,
        winWidth: state.winWidth,
      };
      responsiveResults.push(itemRes);

      if (state.hasHorizontalOverflow || state.hasCrash) {
        console.log(`  ⚠️ Overflow/Crash at ${bp.name} on ${tab}: docWidth=${state.docWidth} vs winWidth=${state.winWidth}`);
      }
    }

    // Capture screenshot of dashboard at each breakpoint
    await page.evaluate(() => { window.location.hash = '#tab=dashboard'; });
    await sleep(600);
    const bpScreenshotPath = path.join(SCREENSHOT_DIR, `dashboard_${bp.name}.png`);
    await page.screenshot({ path: bpScreenshotPath, fullPage: false });
  }

  // -------------------------------------------------------------
  // PHASE 8 & 9: Drawers & Modals Testing
  // -------------------------------------------------------------
  console.log('\n[6/7] Testing Drawers & Modals...');
  await page.setViewport({ width: 1440, height: 900 });

  // 1. OmniPresent AI Drawer (Cmd+J)
  console.log('  Testing OmniPresent AI Drawer...');
  await page.evaluate(() => {
    const aiBtn = document.querySelector('button[aria-label*="AI Copilot"], button[title*="AI Copilot"]');
    if (aiBtn) aiBtn.click();
  });
  await sleep(600);
  const aiDrawerState = await page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="ai-copilot-drawer"], [aria-label="OmniPresent AI Copilot Drawer"]');
    return {
      isOpen: !!drawer,
      role: drawer ? drawer.getAttribute('role') : null,
      ariaModal: drawer ? drawer.getAttribute('aria-modal') : null,
      text: drawer ? drawer.innerText.slice(0, 100) : '',
    };
  });
  console.log('  AI Drawer Open Result:', aiDrawerState.isOpen ? '✅ PASS' : '❌ FAIL');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'drawer_ai_copilot.png') });

  // Close AI Drawer
  await page.keyboard.press('Escape');
  await sleep(400);

  // 2. Pilot Feedback Drawer
  console.log('  Testing Pilot Feedback Drawer...');
  await page.evaluate(() => {
    const fbBtn = document.querySelector('button[aria-label*="Feedback"], button[title*="Feedback"], [data-testid="feedback-trigger"]');
    if (fbBtn) fbBtn.click();
  });
  await sleep(600);
  const fbDrawerState = await page.evaluate(() => {
    const drawer = document.querySelector('[data-testid="pilot-feedback-drawer"], [aria-label="Pilot Feedback Drawer"]');
    return {
      isOpen: !!drawer,
      role: drawer ? drawer.getAttribute('role') : null,
      ariaModal: drawer ? drawer.getAttribute('aria-modal') : null,
    };
  });
  console.log('  Pilot Feedback Drawer Result:', fbDrawerState.isOpen ? '✅ PASS' : '❌ FAIL');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'drawer_pilot_feedback.png') });
  await page.keyboard.press('Escape');
  await sleep(400);

  // 3. Manage Environments Modal
  console.log('  Testing Manage Environments Modal...');
  await page.evaluate(() => {
    const envBtn = document.querySelector('[data-testid="environment-switcher"]');
    if (envBtn) envBtn.click();
  });
  await sleep(400);
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const manageBtn = btns.find(b => b.textContent && b.textContent.includes('Manage Environments'));
    if (manageBtn) manageBtn.click();
  });
  await sleep(1000);
  const envModalState = await page.evaluate(() => {
    const modal = document.querySelector('[aria-label="Environment Management Dialog"]');
    return {
      isOpen: !!modal,
      role: modal ? modal.getAttribute('role') : null,
      ariaModal: modal ? modal.getAttribute('aria-modal') : null,
    };
  });
  console.log('  Manage Environments Modal Result:', envModalState.isOpen ? '✅ PASS' : '❌ FAIL');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'modal_manage_environments.png') });
  await page.keyboard.press('Escape');
  await sleep(400);

  // 4. Global Search Modal (Ctrl+K)
  console.log('  Testing Global Search Omnibar (Ctrl+K)...');
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await sleep(600);
  const searchOmnibarState = await page.evaluate(() => {
    const input = document.querySelector('input[placeholder*="Search"], input[type="search"]');
    return {
      isOpen: !!input,
      placeholder: input ? input.getAttribute('placeholder') : null,
    };
  });
  console.log('  Global Search Omnibar Result:', searchOmnibarState.isOpen ? '✅ PASS' : '❌ FAIL');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'modal_global_search.png') });
  await page.keyboard.press('Escape');
  await sleep(400);

  // 5. Changelog Modal
  console.log('  Testing Changelog Modal...');
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('dequa:show-changelog'));
  });
  await sleep(600);
  const changelogState = await page.evaluate(() => {
    const modal = document.querySelector('[aria-label="Release Changelog"]');
    return {
      isOpen: !!modal,
      role: modal ? modal.getAttribute('role') : null,
      ariaModal: modal ? modal.getAttribute('aria-modal') : null,
    };
  });
  console.log('  Changelog Modal Result:', changelogState.isOpen ? '✅ PASS' : '❌ FAIL');
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'modal_changelog.png') });
  await page.keyboard.press('Escape');
  await sleep(400);

  // -------------------------------------------------------------
  // Summary & Report Generation
  // -------------------------------------------------------------
  console.log('\n[7/7] Compiling Full Audit Report Data...');
  const totalChecks = Object.keys(pageMatrixResults).length * 4;
  let passedMatrixChecks = 0;
  const matrixFailures = [];

  for (const [tabKey, tabData] of Object.entries(pageMatrixResults)) {
    for (const [matrixKey, res] of Object.entries(tabData.matrix)) {
      if (res.pass) {
        passedMatrixChecks++;
      } else {
        matrixFailures.push({ tab: tabKey, matrix: matrixKey, details: res });
      }
    }
  }

  const matrixPassRate = ((passedMatrixChecks / totalChecks) * 100).toFixed(1);
  console.log(`\n================================================================`);
  console.log(`4-WAY MATRIX PASS RATE: ${passedMatrixChecks}/${totalChecks} (${matrixPassRate}%)`);
  console.log(`TOTAL RESPONSIVE BREAKPOINT CHECKS: ${responsiveResults.length}`);
  console.log(`CONSOLE ERRORS CAUGHT: ${consoleErrors.length}`);
  console.log(`PAGE / CRASH ERRORS: ${pageErrors.length}`);
  console.log(`================================================================\n`);

  const reportOutput = {
    summary: {
      totalTabsAudited: Object.keys(pageMatrixResults).length,
      totalMatrixChecks: totalChecks,
      passedMatrixChecks,
      matrixPassRate: `${matrixPassRate}%`,
      consoleErrorsCount: consoleErrors.length,
      pageErrorsCount: pageErrors.length,
    },
    pageMatrixResults,
    matrixFailures,
    responsiveResults,
    consoleErrors: consoleErrors.slice(0, 30),
  };

  fs.writeFileSync(path.resolve(__dirname, '../audit_results.json'), JSON.stringify(reportOutput, null, 2));
  console.log('✅ Audit results saved to audit_results.json');

  await browser.close();
}

runComprehensiveAudit().catch(err => {
  console.error('Audit execution error:', err);
  process.exit(1);
});
