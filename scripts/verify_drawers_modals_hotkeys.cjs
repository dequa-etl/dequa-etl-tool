const puppeteer = require('puppeteer-core');

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = process.env.DEQUA_URL || 'http://127.0.0.1:3000';
const BACKEND_URL = process.env.API_URL || 'http://127.0.0.1:3000';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function verifyDrawersModals() {
  console.log('--- VERIFYING DRAWERS, MODALS, AND A11Y DIALOGS ---');

  const loginRes = await fetch(`${BACKEND_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'admin@dequa.com', password: 'Admin123!' }),
  });
  const { access_token: token } = await loginRes.json();
  const profileRes = await fetch(`${BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const user = await profileRes.json();

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.evaluate((tok, usr) => {
    localStorage.setItem('dequa_token', tok);
    localStorage.setItem('dequa_user', JSON.stringify(usr));
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_theme', 'light');
    localStorage.setItem('dequa_sidebar_collapsed', 'false');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
  }, token, user);

  // Hard reload so React initializes with currentUser present and showLandingPage = false
  await page.goto(`${BASE_URL}/#tab=dashboard`, { waitUntil: 'networkidle2' });
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(1500);

  const results = {};

  // Check current rendered title
  const title = await page.evaluate(() => document.title);
  const textSample = await page.evaluate(() => document.body.innerText.slice(0, 100));
  console.log('Page Title:', title, '| Sample:', textSample.replace(/\n/g, ' '));

  // 1. OmniPresent AI Drawer (Cmd+J / Hotkey or Button)
  console.log('Testing OmniPresent AI Drawer trigger...');
  await page.evaluate(() => {
    const aiBtn = document.querySelector('button[aria-label*="AI Copilot"], button[title*="AI Copilot"]');
    if (aiBtn) aiBtn.click();
  });
  await sleep(600);
  const aiDrawer = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="ai-copilot-drawer"], [aria-label="OmniPresent AI Copilot Drawer"]');
    return {
      found: !!el,
      role: el ? el.getAttribute('role') : null,
      ariaModal: el ? el.getAttribute('aria-modal') : null,
      ariaLabel: el ? el.getAttribute('aria-label') : null,
    };
  });
  results.aiDrawer = aiDrawer;
  console.log('AI Drawer:', aiDrawer);

  await page.keyboard.press('Escape');
  await sleep(400);

  // 2. Pilot Feedback Drawer
  console.log('Testing Pilot Feedback Drawer trigger...');
  await page.evaluate(() => {
    const fbBtn = document.querySelector('button[aria-label="Give Pilot Feedback"]');
    if (fbBtn) fbBtn.click();
  });
  await sleep(600);
  const fbDrawer = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="pilot-feedback-drawer"], [aria-label="Pilot Feedback Drawer"]');
    return {
      found: !!el,
      role: el ? el.getAttribute('role') : null,
      ariaModal: el ? el.getAttribute('aria-modal') : null,
      ariaLabel: el ? el.getAttribute('aria-label') : null,
    };
  });
  results.feedbackDrawer = fbDrawer;
  console.log('Feedback Drawer:', fbDrawer);

  await page.keyboard.press('Escape');
  await sleep(400);

  // 3. Manage Environments Modal
  console.log('Testing Manage Environments Modal...');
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
  const envModal = await page.evaluate(() => {
    const el = document.querySelector('[aria-label="Environment Management Dialog"]');
    return {
      found: !!el,
      role: el ? el.getAttribute('role') : null,
      ariaModal: el ? el.getAttribute('aria-modal') : null,
    };
  });
  results.envModal = envModal;
  console.log('Environment Modal:', envModal);

  // Test Escape key dismissal
  await page.keyboard.press('Escape');
  await sleep(400);
  const envModalClosed = await page.evaluate(() => {
    return !document.querySelector('[aria-label="Environment Management Dialog"]');
  });
  results.envModalEscapeWorks = envModalClosed;
  console.log('Environment Modal Escape Dismissal:', envModalClosed ? '✅ PASS' : '❌ FAIL');

  // 4. Global Search Omnibar (Ctrl+K)
  console.log('Testing Global Search Omnibar (Ctrl+K)...');
  await page.keyboard.down('Control');
  await page.keyboard.press('k');
  await page.keyboard.up('Control');
  await sleep(600);
  const searchOmnibar = await page.evaluate(() => {
    const searchInput = document.querySelector('input[placeholder*="Search"], input[type="search"]');
    return {
      found: !!searchInput,
      placeholder: searchInput ? searchInput.getAttribute('placeholder') : null,
    };
  });
  results.searchOmnibar = searchOmnibar;
  console.log('Global Search Omnibar:', searchOmnibar);

  await page.keyboard.press('Escape');
  await sleep(400);

  // 5. Changelog Modal
  console.log('Testing Changelog Modal...');
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('dequa:show-changelog'));
  });
  await sleep(600);
  const changelogModal = await page.evaluate(() => {
    const el = document.querySelector('[aria-label="Release Changelog"]');
    return {
      found: !!el,
      role: el ? el.getAttribute('role') : null,
      ariaModal: el ? el.getAttribute('aria-modal') : null,
    };
  });
  results.changelogModal = changelogModal;
  console.log('Changelog Modal:', changelogModal);

  await page.keyboard.press('Escape');
  await sleep(400);

  await browser.close();
  console.log('\n--- ALL VERIFICATIONS COMPLETE ---');
}

verifyDrawersModals().catch(err => {
  console.error(err);
  process.exit(1);
});
