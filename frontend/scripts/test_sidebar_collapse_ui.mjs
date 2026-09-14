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
  await page.setViewport({ width: 1400, height: 900 });

  await page.evaluateOnNewDocument((tok, usr) => {
    localStorage.setItem('dequa_token', tok);
    localStorage.setItem('dequa_user', JSON.stringify(usr));
    localStorage.setItem('dequa_theme', 'dark');
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
    localStorage.setItem('dequa_tour_completed', 'true');
    localStorage.setItem('dequa_first_boot_completed', 'true');
    localStorage.setItem('dequa_sidebar_collapsed', 'false');
    document.documentElement.classList.add('dark');
  }, token, userProfile);

  const tabsToTest = [
    'visual-canvas',
    'self-healing',
    'data-diff',
    'query-federation',
    'access-control'
  ];

  for (const tab of tabsToTest) {
    console.log(`Checking tab: ${tab}...`);
    await page.goto(`${BASE_URL}/#tab=${tab}`, { waitUntil: 'networkidle2' });
    await sleep(1500);

    // If visual-canvas, select a node so inspector is open
    if (tab === 'visual-canvas') {
      await page.evaluate(() => {
        const cards = Array.from(document.querySelectorAll('.canvas-node-card'));
        if (cards.length > 0) cards[0].click();
      });
      await sleep(600);
    }

    // Capture expanded
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `expanded_${tab}.png`) });

    // Toggle sidebar to collapsed
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const toggle = btns.find(b => b.title === 'Collapse sidebar' || b.title === 'Expand sidebar');
      if (toggle) toggle.click();
    });
    await sleep(800);

    // Capture collapsed
    await page.screenshot({ path: path.join(ARTIFACT_DIR, `collapsed_${tab}.png`) });

    // Toggle back to expanded for next iteration
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const toggle = btns.find(b => b.title === 'Collapse sidebar' || b.title === 'Expand sidebar');
      if (toggle) toggle.click();
    });
    await sleep(600);
  }

  await browser.close();
  console.log('Done capturing expanded vs collapsed states.');
}

run().catch(console.error);
