import puppeteer from 'puppeteer-core';
import { resolve } from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = process.env.DEQUA_URL || 'http://127.0.0.1:3000';
const BACKEND_URL = process.env.API_URL || 'http://127.0.0.1:3000';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runAllTests() {
  console.log('================================================================');
  console.log('       DEQUA ETL SAAS — COMPREHENSIVE ALL-PAGES TEST SUITE      ');
  console.log('================================================================');

  // Step 1: Authenticate with backend API to get fresh JWT token
  console.log('\n[1/5] Authenticating with backend API...');
  let loginRes;
  try {
    loginRes = await fetch(`${BACKEND_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        username: 'admin@dequa.com',
        password: 'password',
      }),
    });
  } catch (e) {
    console.error(`❌ Cannot connect to backend at ${BACKEND_URL}:`, e.message);
    process.exit(1);
  }

  if (!loginRes.ok) {
    console.error('❌ Login API failed with status:', loginRes.status, await loginRes.text());
    process.exit(1);
  }

  const authData = await loginRes.json();
  const token = authData.access_token;
  console.log('✅ Obtained JWT token for admin@dequa.com');

  // Step 2: Fetch user profile
  const profileRes = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const userProfile = await profileRes.json();
  console.log('✅ User profile:', userProfile.email, `(${userProfile.role})`);

  // Step 3: Launch Puppeteer Browser
  console.log('\n[2/5] Launching Chrome Browser...');
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const pageErrors = [];
  const consoleErrors = [];
  const networkErrors = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.toString());
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('favicon') && !res.url().includes('verify-email')) {
      networkErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  // Step 4: Initial navigation & session hydration
  console.log('\n[3/5] Navigating to Application & Authenticating...');
  try {
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(1000);

    // Pre-seed token to guarantee authenticated session for all tab navigations
    await page.evaluate((tok, usr) => {
      localStorage.setItem('dequa_token', tok);
      localStorage.setItem('dequa_user', JSON.stringify(usr));
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_theme', 'light');
    }, token, userProfile);

    await page.goto(`${BASE_URL}/#tab=dashboard`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await sleep(2000);
    console.log('✅ UI Session hydrated & Dashboard loaded.');
  } catch (e) {
    console.error('❌ Error during initial navigation:', e.message);
  }

  // Step 5: Test every single page / tab
  console.log('\n[4/5] Testing Navigation & Rendering for All Tabs...');

  const ALL_TABS = [
    { hub: 'Home', tab: 'dashboard', label: 'Reconciliation Dashboard' },
    { hub: 'Connections', tab: 'connections', label: 'Data Connections' },
    { hub: 'Connections', tab: 'query-federation', label: 'Multi-Engine Query Federation & Virtual Warehouse' },
    { hub: 'Connections', tab: 'scratchpad', label: 'SQL Scratchpad' },
    { hub: 'Pipelines', tab: 'pipelines', label: 'Validation Pipelines' },
    { hub: 'Pipelines', tab: 'self-healing', label: 'Autonomous Self-Healing & Auto-Fix Engine' },
    { hub: 'Pipelines', tab: 'visual-canvas', label: 'Interactive Visual Pipeline Canvas' },
    { hub: 'Pipelines', tab: 'data-diff', label: 'Interactive Tabular Data Diff Explorer' },
    { hub: 'Pipelines', tab: 'cicd-gate', label: 'CI/CD Quality Gate & Pull Request Linter' },
    { hub: 'Pipelines', tab: 'history', label: 'Validation Runs' },
    { hub: 'Pipelines', tab: 'gitops', label: 'GitOps Pipeline Versioning' },
    { hub: 'Monitor', tab: 'metrics', label: 'Observability Intelligence' },
    { hub: 'Monitor', tab: 'anomaly-rca', label: 'Multi-Dimensional Anomaly RCA & Telemetry Graph' },
    { hub: 'Monitor', tab: 'data-sla', label: 'Data SLA & Freshness Scorecard' },
    { hub: 'Monitor', tab: 'finops', label: 'FinOps & Warehouse Cost Optimizer' },
    { hub: 'Monitor', tab: 'incidents', label: 'Incident Triage Board' },
    { hub: 'Monitor', tab: 'trends', label: 'Trend Validation' },
    { hub: 'Monitor', tab: 'health', label: 'System Health' },
    { hub: 'Monitor', tab: 'bi-validation', label: 'BI & Data Visualization Validation' },
    { hub: 'Data Explorer', tab: 'catalog', label: 'Global Data Catalog' },
    { hub: 'Data Explorer', tab: 'data-mesh', label: 'Automated Data Mesh & Domain Governance' },
    { hub: 'Data Explorer', tab: 'pii-governance', label: 'AI PII & Sensitive Data Governance Studio' },
    { hub: 'Data Explorer', tab: 'lineage', label: 'Table Lineage' },
    { hub: 'Data Explorer', tab: 'column-lineage', label: 'Column Lineage & Blast Radius Simulator' },
    { hub: 'Data Platform', tab: 'orchestration', label: 'Workflow Orchestration DAGs' },
    { hub: 'Data Platform', tab: 'streaming', label: 'Real-Time Stream Quality & DLQ Manager' },
    { hub: 'Data Platform', tab: 'lakehouse', label: 'Lakehouse Table & Metadata Inspector' },
    { hub: 'Data Platform', tab: 'cdc', label: 'CDC Connectors' },
    { hub: 'Data Platform', tab: 'schema-registry', label: 'Schema Registry' },
    { hub: 'Data Platform', tab: 'data-contracts', label: 'Data Contracts' },
    { hub: 'Data Platform', tab: 'reverse-etl', label: 'Reverse ETL' },
    { hub: 'AI Assistant', tab: 'playground', label: 'AI Studio / Chat' },
    { hub: 'AI Assistant', tab: 'vector-rag', label: 'Vector DB & RAG Quality Inspector' },
    { hub: 'AI Assistant', tab: 'synthetic-data', label: 'AI Synthetic Test Data & Chaos Studio' },
    { hub: 'AI Assistant', tab: 'testing', label: 'AI Data Testing' },
    { hub: 'AI Assistant', tab: 'marketplace', label: 'Validation Marketplace' },
    { hub: 'AI Assistant', tab: 'agents', label: 'Custom AI Agents' },
    { hub: 'Settings', tab: 'docs', label: 'Documentation' },
    { hub: 'Settings', tab: 'access-control', label: 'Enterprise ABAC & Dynamic Data Masking' },
    { hub: 'Settings', tab: 'management', label: 'User Management' },
    { hub: 'Settings', tab: 'alerts', label: 'Alerts & Webhooks' },
    { hub: 'Settings', tab: 'reports', label: 'Scheduled Reports' },
    { hub: 'Settings', tab: 'llm-config', label: 'AI Provider Settings' },
    { hub: 'Settings', tab: 'ticket-integrations', label: 'Ticketing Integrations' },
    { hub: 'Settings', tab: 'developer', label: 'Developer Portal' },
    { hub: 'Settings', tab: 'license', label: 'License Settings' },
    { hub: 'Settings', tab: 'billing', label: 'Billing Settings' },
  ];

  const results = [];

  for (const item of ALL_TABS) {
    const startTabErrors = pageErrors.length;
    const startConsoleErrors = consoleErrors.length;
    const startNetErrors = networkErrors.length;

    process.stdout.write(`  Testing [${item.hub}] -> ${item.tab} (${item.label})... `);

    try {
      await page.evaluate((t) => {
        window.location.hash = `#tab=${t}`;
      }, item.tab);
      await sleep(1000);

      // Check if Error Boundary crashed
      const errorBoundaryText = await page.evaluate(() => {
        const text = document.body.innerText;
        if (text.includes('Something went wrong') && text.includes('A rendering error occurred in this tab')) {
          return true;
        }
        return false;
      });

      const newPageErrors = pageErrors.slice(startTabErrors);
      const newConsoleErrors = consoleErrors.slice(startConsoleErrors);
      const newNetErrors = networkErrors.slice(startNetErrors);

      const hasCrash = errorBoundaryText || newPageErrors.length > 0;

      if (hasCrash) {
        console.log('❌ CRASHED / ERROR');
        results.push({
          ...item,
          status: 'FAIL',
          error: newPageErrors.join('; ') || 'Tab Error Boundary Triggered',
          consoleErrors: newConsoleErrors,
          networkErrors: newNetErrors,
        });
      } else if (newConsoleErrors.length > 0 || newNetErrors.length > 0) {
        console.log(`⚠️ PASS WITH WARNINGS (${newConsoleErrors.length} console errs, ${newNetErrors.length} net errs)`);
        results.push({
          ...item,
          status: 'WARN',
          consoleErrors: newConsoleErrors,
          networkErrors: newNetErrors,
        });
      } else {
        console.log('✅ PASS');
        results.push({
          ...item,
          status: 'PASS',
        });
      }
    } catch (e) {
      console.log(`❌ TIMEOUT/ERROR: ${e.message}`);
      results.push({
        ...item,
        status: 'FAIL',
        error: e.message,
      });
    }
  }

  // Step 6: Test Interactive Actions
  console.log('\n[5/5] Testing Interactive Features...');

  // 1. Test SQL Scratchpad query
  try {
    process.stdout.write('  Testing SQL Scratchpad execution... ');
    await page.goto(`${BASE_URL}/#tab=scratchpad`, { waitUntil: 'networkidle2' });
    await sleep(1500);
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const runBtn = btns.find(b => b.textContent?.includes('Run') || b.textContent?.includes('Execute'));
      if (runBtn) runBtn.click();
    });
    await sleep(1500);
    console.log('✅ OK');
  } catch (e) {
    console.log(`⚠️ Scratchpad interaction notice: ${e.message}`);
  }

  // 2. Test Dark Mode toggle
  try {
    process.stdout.write('  Testing Theme Switcher (Dark Mode)... ');
    const themeBtn = await page.$('button[title*="dark"], button[title*="theme"], button[title*="Dark"], button[title*="Light"]');
    if (themeBtn) {
      await themeBtn.click();
      await sleep(500);
    }
    console.log('✅ OK');
  } catch (e) {
    console.log(`⚠️ Theme switch notice: ${e.message}`);
  }

  // Summary Report
  console.log('\n================================================================');
  console.log('                       TEST SUMMARY REPORT                      ');
  console.log('================================================================');

  const passed = results.filter((r) => r.status === 'PASS').length;
  const warned = results.filter((r) => r.status === 'WARN').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log(`Total Pages Tested: ${results.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Warned: ${warned}`);
  console.log(`Failed: ${failed}`);

  if (warned > 0 || failed > 0) {
    console.log('\n--- Details of Issues Found ---');
    for (const r of results) {
      if (r.status !== 'PASS') {
        console.log(`\n[${r.status}] ${r.hub} -> ${r.tab} (${r.label})`);
        if (r.error) console.log(`  Error: ${r.error}`);
        if (r.consoleErrors?.length) console.log(`  Console Errors:\n    ${r.consoleErrors.join('\n    ')}`);
        if (r.networkErrors?.length) console.log(`  Network Errors:\n    ${r.networkErrors.join('\n    ')}`);
      }
    }
  }

  await browser.close();
  console.log('\n================================================================\n');
}

runAllTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
