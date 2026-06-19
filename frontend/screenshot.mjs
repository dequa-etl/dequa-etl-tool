import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'fs';

const OUT_DIR = 'D:/AI-Agent/etl_agent_saas/design-exports';
mkdirSync(OUT_DIR, { recursive: true });

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://localhost:5174';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900'],
  defaultViewport: { width: 1440, height: 900 },
});

// ── Capture login screen (no auth) ──────────────────────────────────────────
const loginPage = await browser.newPage();
await loginPage.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise(r => setTimeout(r, 3000));
await loginPage.screenshot({ path: `${OUT_DIR}/00-login.png` });
console.log('Saved 00-login.png');
await loginPage.close();

// ── Authenticated pages via localStorage token injection ─────────────────────
// JWT signed with dev-secret-key-change-in-prod-abc123xyz, sub=1 (super@aegis.com)
const JWT_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwidHlwZSI6ImFjY2VzcyIsImV4cCI6MTc4NDQ0NjEzNX0.Q_-E1E_tcdLvvjzsCpJbrXB6lROUA4QDyJNp0BGLOQ4';
const USER_OBJ = JSON.stringify({
  id: 1,
  email: 'super@aegis.com',
  role: 'superadmin',
  is_active: true,
  tenant_id: 1,
  created_at: '2026-06-05T06:52:23.840008',
});

const page = await browser.newPage();

// Navigate to app first so localStorage domain is set
await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise(r => setTimeout(r, 2000));

// Inject auth + skip onboarding into localStorage, then reload
await page.evaluate((token, user) => {
  localStorage.setItem('aegis_token', token);
  localStorage.setItem('aegis_user', user);
  localStorage.setItem('aegis_onboarded', 'true');
  localStorage.setItem('aegis_task_cards_hidden', 'false');
}, JWT_TOKEN, USER_OBJ);

// Reload so App.tsx picks up the new localStorage values
await page.goto(BASE, { waitUntil: 'networkidle2', timeout: 30000 });
await new Promise(r => setTimeout(r, 4000));

const bodyText = await page.evaluate(() => document.body.innerText.substring(0, 300));
console.log('After auth body:', bodyText.replace(/\n/g, ' ').substring(0, 200));

async function goTab(tab, waitMs = 3000) {
  await page.evaluate((t) => {
    window.location.hash = '#tab=' + t;
  }, tab);
  await new Promise(r => setTimeout(r, waitMs));
}

async function shot(filename, tab, waitMs = 3000) {
  console.log(`Capturing ${filename} (tab=${tab})…`);
  await goTab(tab, waitMs);
  await page.screenshot({ path: `${OUT_DIR}/${filename}.png` });
  console.log(`  → saved`);
}

await shot('01-dashboard',         'dashboard',   4000);
await shot('02-pipelines',         'pipelines',   2500);
await shot('03-validation-runs',   'history',     2500);
await shot('04-connections',       'connections', 2500);
await shot('05-incidents',         'incidents',   2500);
await shot('06-system-health',     'health',      2500);
await shot('07-data-catalog',      'catalog',     2500);
await shot('08-data-lineage',      'lineage',     2500);
await shot('09-ai-chat',           'playground',  3000);
await shot('10-ai-data-testing',   'testing',     2500);
await shot('11-custom-agents',     'agents',      2500);
await shot('12-alert-settings',    'alerts',      2500);
await shot('13-scheduled-reports', 'reports',     2500);
await shot('14-user-management',   'management',  2500);
await shot('15-ai-providers',      'llm-config',  2500);
await shot('16-license',           'license',     2500);

// Dark mode dashboard
await page.evaluate(() => {
  localStorage.setItem('aegis_theme', 'dark');
  document.documentElement.setAttribute('data-theme', 'dark');
  document.body.style.backgroundColor = '#0b0f19';
  document.body.style.color = '#f9fafb';
  window.location.hash = '#tab=dashboard';
});
await new Promise(r => setTimeout(r, 4000));
await page.screenshot({ path: `${OUT_DIR}/17-dashboard-dark.png` });
console.log('Saved 17-dashboard-dark.png');

await browser.close();
console.log('\nDone. All screenshots saved to', OUT_DIR);
