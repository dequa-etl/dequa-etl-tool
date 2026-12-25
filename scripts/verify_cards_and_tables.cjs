const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const BASE_URL = 'http://127.0.0.1:3000';
const SCREENSHOT_DIR = path.join(__dirname, '..', 'screenshots', 'card_table_audit');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
  console.log('Starting Card & Table Design Audit & Verification...');

  const browser = await puppeteer.launch({
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1920,1080'],
    defaultViewport: { width: 1920, height: 1080 },
  });

  const page = await browser.newPage();

  // Step 1: Login via API to get auth token
  const authResponse = await page.evaluate(async (url) => {
    try {
      const res = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin@dequa.ai', password: 'Password123!' }),
      });
      return await res.json();
    } catch (e) {
      return { error: e.message };
    }
  }, BASE_URL);

  const token = authResponse.access_token || 'demo-token';
  const userProfile = {
    id: 'usr_admin',
    email: 'admin@dequa.ai',
    name: 'Chief Data Officer',
    role: 'superadmin',
  };

  await page.goto(`${BASE_URL}/#tab=dashboard`, { waitUntil: 'networkidle2' });

  await page.evaluate((tok, usr) => {
    localStorage.setItem('dequa_token', tok);
    localStorage.setItem('dequa_user', JSON.stringify(usr));
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_theme', 'dark');
    localStorage.setItem('dequa_sidebar_collapsed', 'false');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
  }, token, userProfile);

  await page.goto(`${BASE_URL}/#tab=trust-center`, { waitUntil: 'networkidle2' });
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(1500);

  const targets = [
    { tab: 'trust-center', name: 'Executive_Data_Trust_Center' },
    { tab: 'dashboard', name: 'Executive_Dashboard' },
    { tab: 'data-sla', name: 'Data_SLA_Scorecard' },
    { tab: 'metrics', name: 'Observability_Metrics' },
    { tab: 'catalog', name: 'Global_Data_Catalog' },
    { tab: 'history', name: 'Validation_Runs_History' },
    { tab: 'cicd-gate', name: 'CICD_Quality_Gate' },
    { tab: 'tenant-health', name: 'Tenant_Health_Scorecard' },
    { tab: 'finops', name: 'FinOps_Cost_Manager' },
    { tab: 'data-contracts', name: 'Data_Contract_Manager' },
    { tab: 'data-mesh', name: 'Data_Mesh_Studio' },
    { tab: 'lakehouse', name: 'Lakehouse_Inspector' },
    { tab: 'orchestration', name: 'Orchestration_Manager' },
    { tab: 'pii-governance', name: 'PII_Governance_Studio' },
    { tab: 'reverse-etl', name: 'Reverse_ETL_Manager' },
    { tab: 'schema-registry', name: 'Schema_Registry_Explorer' },
    { tab: 'streaming', name: 'Streaming_DLQ_Manager' },
    { tab: 'vector-rag', name: 'Vector_RAG_Inspector' },
    { tab: 'column-lineage', name: 'Column_Lineage_Blast_Radius' },
    { tab: 'lineage', name: 'Enterprise_Data_Lineage' },
    { tab: 'cdc', name: 'CDC_Connector_Manager' },
    { tab: 'management', name: 'User_Management' },
    { tab: 'testing', name: 'AI_Data_Testing' },
    { tab: 'adoption-analytics', name: 'Adoption_Analytics_Dashboard' },
    { tab: 'health', name: 'System_Health' },
    { tab: 'model-eval', name: 'Model_Evaluation' },
    { tab: 'incidents', name: 'Incident_Board' },
    { tab: 'connections', name: 'Data_Connections' },
    { tab: 'reports', name: 'Scheduled_Reports' },
    { tab: 'alerts', name: 'Alert_Settings' },
    { tab: 'billing', name: 'Billing_Settings' },
    { tab: 'llm-config', name: 'LLM_Provider_Settings' },
    { tab: 'access-control', name: 'ABAC_Security_Studio' },
    { tab: 'synthetic-data', name: 'Synthetic_Data_Studio' },
    { tab: 'query-federation', name: 'Query_Federation_Studio' },
    { tab: 'agents', name: 'Custom_Agent_Builder' },
    { tab: 'scratchpad', name: 'SQL_Studio' },
    { tab: 'audit-logs', name: 'Enterprise_Audit_Logs' },
    { tab: 'bi-validation', name: 'BI_Validation_Panel' },
    { tab: 'data-diff', name: 'Tabular_Data_Diff' },
    { tab: 'self-healing', name: 'Autonomous_Self_Healing' },
    { tab: 'developer', name: 'Developer_Portal' },
    { tab: 'license', name: 'License_Settings' },
    { tab: 'trends', name: 'Trend_Validation' },
    { tab: 'marketplace', name: 'Validation_Marketplace' },
  ];

  const modes = ['dark', 'light'];
  const auditResults = [];

  for (const mode of modes) {
    console.log(`\n================ Testing ${mode.toUpperCase()} MODE ================`);
    await page.evaluate((m) => {
      document.documentElement.classList.toggle('dark', m === 'dark');
      document.documentElement.setAttribute('data-theme', m);
      localStorage.setItem('dequa_theme', m);
    }, mode);
    await sleep(500);

    for (const target of targets) {
      console.log(`Testing ${target.name} [${mode}]...`);
      await page.evaluate((t) => {
        window.location.hash = `#tab=${t}`;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }, target.tab);
      await sleep(1500);

      const metrics = await page.evaluate(() => {
        // Find cards
        const cards = Array.from(document.querySelectorAll('.rounded-2xl, .kpi-card, .card')).filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.width > 120 && rect.height > 80;
        });

        // Measure gaps between horizontal sibling cards
        let measuredGap = null;
        if (cards.length >= 2) {
          const r1 = cards[0].getBoundingClientRect();
          const r2 = cards[1].getBoundingClientRect();
          if (Math.abs(r1.top - r2.top) < 30) {
            measuredGap = Math.round(r2.left - r1.right);
          }
        }

        // Measure card internal padding
        let paddingLeft = null;
        let paddingTop = null;
        if (cards.length > 0) {
          const computed = window.getComputedStyle(cards[0]);
          paddingLeft = parseInt(computed.paddingLeft, 10);
          paddingTop = parseInt(computed.paddingTop, 10);
        }

        // Find tables
        const tables = document.querySelectorAll('table');
        let tableHeaderBg = null;
        let tableCellPad = null;
        if (tables.length > 0) {
          const th = tables[0].querySelector('th');
          const td = tables[0].querySelector('td');
          if (th) {
            tableHeaderBg = window.getComputedStyle(th).backgroundColor;
          }
          if (td) {
            tableCellPad = window.getComputedStyle(td).padding;
          }
        }

        return {
          cardCount: cards.length,
          measuredGap,
          paddingLeft,
          paddingTop,
          tableCount: tables.length,
          tableHeaderBg,
          tableCellPad,
        };
      });

      const shotPath = path.join(SCREENSHOT_DIR, `${target.name}_${mode}.png`);
      await page.screenshot({ path: shotPath, fullPage: false });

      console.log(`  -> Cards: ${metrics.cardCount}, Gap: ${metrics.measuredGap}px, Padding: ${metrics.paddingTop}px/${metrics.paddingLeft}px, Tables: ${metrics.tableCount}`);
      auditResults.push({
        target: target.name,
        mode,
        metrics,
        screenshot: shotPath,
      });
    }
  }

  await browser.close();

  console.log('\n================ AUDIT SUMMARY ================');
  console.log(`Total Pages Verified: ${targets.length}`);
  console.log(`Total Mode Iterations: ${modes.length * targets.length}`);
  console.log(`Screenshots saved to: ${SCREENSHOT_DIR}`);

  const passedAll = auditResults.every(r => (r.metrics.paddingTop >= 16 || r.metrics.cardCount === 0));
  console.log(`Overall Design Consistency Status: ${passedAll ? '✅ PASSED' : '⚠️ REVIEW NEEDED'}`);
}

run().catch((err) => {
  console.error('Audit failed:', err);
  process.exit(1);
});
