import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/0525cea2-ea6b-47aa-a94f-041b3f47097e';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  console.log('Authenticating...');
  const loginRes = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      username: 'admin@dequa.com',
      password: 'password',
    }),
  });
  const authData = await loginRes.json();
  const token = authData.access_token;

  const userProfileRes = await fetch(`${BASE_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const userProfile = await userProfileRes.json();

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1540, height: 960 });

  await page.evaluateOnNewDocument((tok, usr) => {
    localStorage.setItem('dequa_token', tok);
    localStorage.setItem('dequa_user', JSON.stringify(usr));
    localStorage.setItem('dequa_theme', 'dark');
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
    localStorage.setItem('dequa_tour_completed', 'true');
    localStorage.setItem('dequa_first_boot_completed', 'true');
    document.documentElement.classList.add('dark');
  }, token, userProfile);

  await page.goto(`${BASE_URL}/#tab=visual-canvas`, { waitUntil: 'networkidle2' });
  await sleep(3000);

  // Click on the first node card to open Node Inspector
  const clicked = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.canvas-node-card'));
    if (cards.length > 0) {
      cards[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      return true;
    }
    return false;
  });
  console.log(`Node card clicked: ${clicked}`);
  await sleep(1000);

  // Select an option from the downstream select
  await page.evaluate(() => {
    const selects = Array.from(document.querySelectorAll('select'));
    const targetSelect = selects.find(s => Array.from(s.options).some(o => o.text.includes('Select target node')));
    if (targetSelect && targetSelect.options.length > 1) {
      targetSelect.selectedIndex = 1;
      targetSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await sleep(600);

  // Test invalid JSON feedback
  await page.evaluate(() => {
    const textarea = document.querySelector('textarea');
    if (textarea) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, '{\n  "table": "raw_orders",\n  invalid_json\n}');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await sleep(600);

  const errorDest = path.join(ARTIFACT_DIR, 'json_editor_error_state.png');
  await page.screenshot({ path: errorDest, fullPage: false });
  console.log(`Saved error screenshot to ${errorDest}`);

  // Restore valid JSON
  await page.evaluate(() => {
    const textarea = document.querySelector('textarea');
    if (textarea) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      setter.call(textarea, JSON.stringify({
        connection: "Primary PostgreSQL",
        table: "raw_orders",
        batch_size: 5000,
        sync_mode: "INCREMENTAL"
      }, null, 2));
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await sleep(600);

  const dest = path.join(ARTIFACT_DIR, 'visual_canvas_studio.png');
  await page.screenshot({ path: dest, fullPage: false });
  console.log(`Saved screenshot to ${dest}`);

  await browser.close();
}

run().catch(console.error);

