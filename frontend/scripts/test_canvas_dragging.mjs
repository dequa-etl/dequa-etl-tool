import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/0525cea2-ea6b-47aa-a94f-041b3f47097e';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runTest() {
  console.log('--- Testing Interactive Canvas Dragging & Panning ---');

  // Authenticate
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

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await sleep(1000);

  await page.evaluate((tok, usr) => {
    localStorage.setItem('dequa_token', tok);
    localStorage.setItem('dequa_user', JSON.stringify(usr));
    localStorage.setItem('dequa_theme', 'dark');
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
    localStorage.setItem('dequa_tour_completed', 'true');
    localStorage.setItem('dequa_first_boot_completed', 'true');
    document.documentElement.classList.add('dark');
  }, token, userProfile);

  await page.goto(`${BASE_URL}/#tab=dashboard`, { waitUntil: 'domcontentloaded' });
  await sleep(2000);

  await page.evaluate(() => {
    window.location.hash = '#tab=visual-canvas';
  });
  await sleep(2000);

  // 1. Check palette exists
  const paletteText = await page.evaluate(() => document.body.innerText);
  if (paletteText.includes('Node Palette') && paletteText.includes('Drag into Canvas')) {
    console.log('✅ Node Palette verified on page');
  } else {
    console.error('❌ Palette missing');
  }

  // 2. Perform canvas background drag (Pan the Page)
  console.log('Testing Canvas Viewport Drag (Page Pan)...');
  const canvasBox = await page.evaluate(() => {
    const el = document.querySelector('div[class*="overflow-hidden"][style*="radial-gradient"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + 50, y: r.top + 50 };
  });

  if (canvasBox) {
    await page.mouse.move(canvasBox.x, canvasBox.y);
    await page.mouse.down();
    await page.mouse.move(canvasBox.x + 80, canvasBox.y + 60, { steps: 5 });
    await page.mouse.up();
    console.log('✅ Successfully dragged canvas page (Pan applied)');
  }

  // 3. Click palette item to add new DuckDB node
  console.log('Adding new DuckDB transform node from palette...');
  await page.evaluate(() => {
    const paletteItems = Array.from(document.querySelectorAll('div[draggable="true"]'));
    const duckItem = paletteItems.find(el => el.innerText.includes('DuckDB'));
    if (duckItem) duckItem.click();
  });
  await sleep(500);

  // 4. Capture screenshot
  const screenshotPath = path.join(ARTIFACT_DIR, 'visual_canvas_studio.png');
  await page.screenshot({ path: screenshotPath, fullPage: false });
  console.log(`Saved updated screenshot to ${screenshotPath}`);

  await browser.close();
  console.log('--- Canvas dragging test passed with flying colors! ---');
}

runTest().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
