const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'app_screenshots');
const DARK_DIR = path.join(OUTPUT_DIR, 'dark_mode');
const LIGHT_DIR = path.join(OUTPUT_DIR, 'light_mode');

async function captureDeepWizard() {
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

  // Go to Pipelines
  await page.evaluate(() => {
    window.location.hash = '#tab=pipelines';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  await new Promise(r => setTimeout(r, 2000));

  // Click Create Pipeline
  await page.evaluate(() => {
    const createBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Create Pipeline'));
    if (createBtn) createBtn.click();
  });
  await new Promise(r => setTimeout(r, 1500));

  // Click "Skip & Start from Scratch" or "Full Data Comparison"
  await page.evaluate(() => {
    const skipBtn = Array.from(document.querySelectorAll('button, span, div')).find(el => el.textContent.includes('Skip & Start from Scratch') || el.textContent.includes('Full Data Comparison'));
    if (skipBtn) skipBtn.click();
  });
  await new Promise(r => setTimeout(r, 2500));

  // Now we are in Step 1 of the Wizard!
  // Select Source Connection (e.g. Amazon Sales File) if dropdown is present
  await page.evaluate(() => {
    // try to select source connection from any select/dropdown
    const selects = document.querySelectorAll('select');
    selects.forEach(s => {
      for (let i = 0; i < s.options.length; i++) {
        if (s.options[i].text.includes('Amazon') || s.options[i].text.includes('sales')) {
          s.selectedIndex = i;
          s.dispatchEvent(new Event('change', { bubbles: true }));
          break;
        }
      }
    });
  });
  await new Promise(r => setTimeout(r, 1500));

  // Screenshot Step 1 Source Selection
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await page.screenshot({ path: path.join(DARK_DIR, '02b_wizard_step1_sources_dark.png') });

  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await page.screenshot({ path: path.join(LIGHT_DIR, '02b_wizard_step1_sources_light.png') });

  // Click Next step
  await page.evaluate(() => {
    const nextBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next') || b.textContent.includes('Continue'));
    if (nextBtn) nextBtn.click();
  });
  await new Promise(r => setTimeout(r, 2500));

  // Screenshot Step 2 Column Mapping
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await page.screenshot({ path: path.join(DARK_DIR, '02c_wizard_step2_mapping_dark.png') });

  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await page.screenshot({ path: path.join(LIGHT_DIR, '02c_wizard_step2_mapping_light.png') });

  // Click Live Preview button if visible
  await page.evaluate(() => {
    const previewBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Live Preview') || b.textContent.includes('Preview'));
    if (previewBtn) previewBtn.click();
  });
  await new Promise(r => setTimeout(r, 3000));

  // Screenshot Step 2 with Live Preview Data
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await page.screenshot({ path: path.join(DARK_DIR, '02d_wizard_step2_live_preview_dark.png') });

  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await page.screenshot({ path: path.join(LIGHT_DIR, '02d_wizard_step2_live_preview_light.png') });

  await browser.close();
  console.log('✅ Deep Wizard Steps Captured!');
}

captureDeepWizard().catch(e => console.error(e));
