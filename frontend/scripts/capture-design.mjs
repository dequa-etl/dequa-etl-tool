/**
 * Capture full-page UI screenshots of every Aegis ETL page for design work
 * (e.g. importing into Figma as reference frames).
 *
 * Usage:
 *   AEGIS_TOKEN=<jwt> node scripts/capture-design.mjs
 *
 * Outputs 2x-resolution PNGs to ../design-exports/.
 * Requires: the app running at http://localhost:3000, Chrome installed.
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = process.env.AEGIS_URL || 'http://localhost:3000';
const TOKEN = process.env.AEGIS_TOKEN;
const OUT_DIR = resolve(import.meta.dirname, '../../design-exports');

if (!TOKEN) {
  console.error('Set AEGIS_TOKEN to a valid JWT (see capture instructions).');
  process.exit(1);
}

// Tab id → output name. Order matches the sidebar hub structure.
const PAGES = [
  ['dashboard', '01-home-dashboard'],
  ['pipelines', '02-pipelines'],
  ['history', '03-validation-runs'],
  ['connections', '04-connections'],
  ['incidents', '05-monitor-incidents'],
  ['health', '06-monitor-system-health'],
  ['catalog', '07-explorer-data-catalog'],
  ['lineage', '08-explorer-data-lineage'],
  ['playground', '09-ai-assistant-chat'],
  ['agents', '10-ai-agent-builder'],
  ['alerts', '11-settings-notifications'],
  ['reports', '12-settings-scheduled-reports'],
  ['management', '13-settings-users'],
  ['docs', '14-settings-documentation'],
];

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

mkdirSync(OUT_DIR, { recursive: true });

const userProfile = await (await fetch('http://localhost:8000/api/v1/users/me', {
  headers: { Authorization: `Bearer ${TOKEN}` },
})).json();

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=2'],
});

const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 });

// Pre-authenticate: seed localStorage before any app script runs.
await page.evaluateOnNewDocument((token, user) => {
  localStorage.setItem('aegis_token', token);
  localStorage.setItem('aegis_user', JSON.stringify(user));
  localStorage.setItem('aegis_onboarded', 'true');
  localStorage.setItem('aegis_theme', 'light');
}, TOKEN, userProfile);

for (const [tab, name] of PAGES) {
  const url = `${BASE_URL}/#tab=${tab}`;
  process.stdout.write(`Capturing ${name} … `);
  try {
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
    await sleep(3000); // entrance animations, charts, websocket data
    await page.screenshot({ path: `${OUT_DIR}/${name}.png` });
    console.log('OK');
  } catch (e) {
    console.log(`FAILED — ${e.message}`);
  }
}

// Bonus frames: dark-mode dashboard + the login screen
await page.evaluateOnNewDocument(() => localStorage.setItem('aegis_theme', 'dark'));
await page.goto(`${BASE_URL}/#tab=dashboard`, { waitUntil: 'networkidle2' });
await sleep(3000);
await page.screenshot({ path: `${OUT_DIR}/15-home-dashboard-dark.png` });
console.log('Capturing dark-mode dashboard … OK');

const loginPage = await browser.newPage(); // fresh page: no seeded auth
await loginPage.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 });
await loginPage.goto(BASE_URL, { waitUntil: 'networkidle2' });
await sleep(2000);
await loginPage.screenshot({ path: `${OUT_DIR}/00-login.png` });
console.log('Capturing login … OK');

await browser.close();
console.log(`\nDone — screenshots in ${OUT_DIR}`);
