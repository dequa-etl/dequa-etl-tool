const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT_DIR = path.resolve(__dirname, '..');
const DARK_DIR = path.join(ROOT_DIR, 'app_screenshots', 'dark_mode');
const LIGHT_DIR = path.join(ROOT_DIR, 'app_screenshots', 'light_mode');

async function captureRealPipelineDetails() {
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
  console.log('Navigating to #tab=pipelines&id=1 (Sales Source to Destination Reconciliation)...');
  await page.evaluate(() => {
    window.location.hash = '#tab=pipelines&id=1';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

  await new Promise(r => setTimeout(r, 3000));
  await page.keyboard.press('Escape');

  // Dark Mode
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(DARK_DIR, '02b_pipeline_mapping_sales_recon_dark.png') });

  // Light Mode
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(LIGHT_DIR, '02b_pipeline_mapping_sales_recon_light.png') });

  console.log('Saved 02b_pipeline_mapping_sales_recon!');

  await browser.close();
}

captureRealPipelineDetails().catch(console.error);
