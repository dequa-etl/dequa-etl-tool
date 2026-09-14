const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT_DIR = path.resolve(__dirname, '..');
const DARK_DIR = path.join(ROOT_DIR, 'app_screenshots', 'dark_mode');
const LIGHT_DIR = path.join(ROOT_DIR, 'app_screenshots', 'light_mode');

async function captureActiveColumnMapping() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1920,1080']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });

  // Login
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', 'super@dequa.com');
  await page.type('input[type="password"]', 'password');
  await page.click('button[type="submit"]');

  await page.waitForFunction(() => !document.querySelector('input[type="password"]'));
  await new Promise(r => setTimeout(r, 2000));
  await page.keyboard.press('Escape');

  // Navigate to #tab=pipelines&id=1
  await page.evaluate(() => {
    window.location.hash = '#tab=pipelines&id=1';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await new Promise(r => setTimeout(r, 3000));
  await page.keyboard.press('Escape');

  // Find the button with text "Column Mapping" and click it
  console.log('Clicking Column Mapping chip...');
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const btn = buttons.find(b => b.textContent.includes('Column Mapping'));
    if (btn) btn.click();
  });

  // Wait for NodeDrawer to appear
  await new Promise(r => setTimeout(r, 2000));

  // Toggle Live Preview button inside NodeDrawer if present
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const previewBtn = buttons.find(b => b.textContent.includes('Live Preview') || b.textContent.includes('Preview Data'));
    if (previewBtn) previewBtn.click();
  });
  await new Promise(r => setTimeout(r, 2500));

  // Dark Mode Screenshot
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('dequa_theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 800));
  await page.screenshot({ path: path.join(DARK_DIR, '02c_column_mapping_drawer_dark.png') });

  // Light Mode Screenshot
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.setItem('dequa_theme', 'light');
  });
  await new Promise(r => setTimeout(r, 800));
  await page.screenshot({ path: path.join(LIGHT_DIR, '02c_column_mapping_drawer_light.png') });

  console.log('✅ Column Mapping Drawer Captured!');
  await browser.close();
}

captureActiveColumnMapping().catch(console.error);
