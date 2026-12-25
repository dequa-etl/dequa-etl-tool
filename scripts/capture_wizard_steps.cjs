const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'app_screenshots');
const DARK_DIR = path.join(OUTPUT_DIR, 'dark_mode');
const LIGHT_DIR = path.join(OUTPUT_DIR, 'light_mode');

async function captureWizardScreens() {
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

  // Navigate to Pipelines
  await page.evaluate(() => {
    window.location.hash = '#tab=pipelines';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await new Promise(r => setTimeout(r, 2000));

  // Click "+ Create Pipeline" button
  console.log('Opening Create Pipeline Wizard...');
  await page.evaluate(() => {
    const createBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Create Pipeline'));
    if (createBtn) createBtn.click();
  });

  await new Promise(r => setTimeout(r, 2000));

  // Capture Step 1 (Source / Target Selector)
  // Dark
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(DARK_DIR, '02b_wizard_step1_source_target_dark.png') });

  // Light
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(LIGHT_DIR, '02b_wizard_step1_source_target_light.png') });
  console.log('Saved Step 1 screens.');

  // Click "Next: Column Mapping" or step 2 if available
  await page.evaluate(() => {
    const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next') || b.textContent.includes('Column Mapping'));
    if (nextBtn) nextBtn.click();
  });
  await new Promise(r => setTimeout(r, 1500));

  // Dark Step 2
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(DARK_DIR, '02c_wizard_step2_column_mapping_dark.png') });

  // Light Step 2
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(LIGHT_DIR, '02c_wizard_step2_column_mapping_light.png') });
  console.log('Saved Step 2 column mapping screens.');

  // Try to toggle "Live Preview" button inside Step 2
  await page.evaluate(() => {
    const previewBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Live Preview') || b.textContent.includes('Preview Data'));
    if (previewBtn) previewBtn.click();
  });
  await new Promise(r => setTimeout(r, 2000));

  // Dark Live Preview
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(DARK_DIR, '02d_wizard_live_preview_sample_dark.png') });

  // Light Live Preview
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: path.join(LIGHT_DIR, '02d_wizard_live_preview_sample_light.png') });
  console.log('Saved Step 2 live preview screens.');

  await browser.close();
}

captureWizardScreens().catch(e => {
  console.error('Error capturing wizard:', e);
});
