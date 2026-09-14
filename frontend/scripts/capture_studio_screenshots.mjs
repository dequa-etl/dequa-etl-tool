import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://127.0.0.1:3000';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/0525cea2-ea6b-47aa-a94f-041b3f47097e';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function capture() {
  console.log('--- Capturing UI Verification Screenshots ---');
  
  // Login via API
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

  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle2' });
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

  await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle2' });
  await sleep(1500);

  const studios = [
    { tab: 'query-federation', filename: 'query_federation_studio.png' },
    { tab: 'data-diff', filename: 'data_diff_studio.png' },
    { tab: 'self-healing', filename: 'self_healing_studio.png' },
    { tab: 'visual-canvas', filename: 'visual_canvas_studio.png' },
    { tab: 'access-control', filename: 'abac_security_studio.png' },
    { tab: 'finops', filename: 'finops_studio.png' },
    { tab: 'lakehouse', filename: 'lakehouse_studio.png' },
    { tab: 'streaming', filename: 'streaming_studio.png' },
  ];

  for (const s of studios) {
    console.log(`Capturing ${s.tab}...`);
    await page.evaluate((t) => {
      window.location.hash = `#tab=${t}`;
    }, s.tab);
    await sleep(1500);

    const dest = path.join(ARTIFACT_DIR, s.filename);
    await page.screenshot({ path: dest, fullPage: false });
    console.log(`Saved screenshot -> ${dest}`);
  }

  await browser.close();
  console.log('--- All UI screenshots captured successfully! ---');
}

capture().catch(err => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});
