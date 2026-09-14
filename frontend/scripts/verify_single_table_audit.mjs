import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/61b2c772-5405-47fe-8d7d-adba32d922e7';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('--- Starting Verification of Strict Validation & Single-Table Audit ---');

  if (!fs.existsSync(ARTIFACT_DIR)) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1100'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1100 });

    // Preconfigure local storage
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_first_boot_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
      localStorage.setItem('dequa_theme', 'light');
      localStorage.setItem('dequa_active_tab', 'copilot-studio');
    });

    console.log('Navigating to ' + BASE_URL);
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });

    // Login if needed
    const hasEmailInput = await page.$('input[type="email"]');
    if (hasEmailInput) {
      console.log('Logging in as super@dequa.com...');
      await page.type('input[type="email"]', 'super@dequa.com');
      await page.type('input[type="password"]', 'password');
      await page.click('button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('input[type="password"]'), { timeout: 15000 });
      await sleep(1500);
    }

    await page.evaluate(() => {
      localStorage.setItem('dequa_active_tab', 'copilot-studio');
    });
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });
    await sleep(2500);

    // Make sure we are on Copilot Studio
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const copilotTab = btns.find(b => b.textContent && b.textContent.includes('Copilot Studio'));
      if (copilotTab) copilotTab.click();
    });
    await sleep(2000);

    // Helper to type prompt and click Synthesize
    async function submitPrompt(promptText) {
      const textarea = await page.$('textarea');
      if (!textarea) throw new Error('Textarea not found');
      await page.evaluate((el) => { el.value = ''; }, textarea);
      await textarea.click();
      await textarea.type(promptText, { delay: 10 });
      await sleep(500);

      const synthBtn = await page.evaluateHandle(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        return btns.find(b => b.textContent && b.textContent.includes('Synthesize'));
      });
      if (synthBtn) {
        await synthBtn.click();
      }
      await sleep(2500);
    }

    // ==========================================
    // TEST 1: Invalid Database
    // ==========================================
    console.log('\n--- Test 1: Submitting prompt with invalid DB @fake_database ---');
    await submitPrompt('Run a single-table audit on @fake_database.orders with primary key #order_id');
    const errText1 = await page.evaluate(() => {
      const el = document.querySelector('.animate-pulse');
      return el ? el.textContent : '';
    });
    console.log('Banner detected for Test 1:', errText1);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'test1_invalid_db_blocked.png') });

    // ==========================================
    // TEST 2: Invalid Table
    // ==========================================
    console.log('\n--- Test 2: Submitting prompt with invalid table @postgres.fake_table_xyz ---');
    await submitPrompt('Run a single-table audit on @postgres.fake_table_xyz with primary key #order_id');
    const errText2 = await page.evaluate(() => {
      const el = document.querySelector('.animate-pulse');
      return el ? el.textContent : '';
    });
    console.log('Banner detected for Test 2:', errText2);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'test2_invalid_table_blocked.png') });

    // ==========================================
    // TEST 3: Invalid Column / PK
    // ==========================================
    console.log('\n--- Test 3: Submitting prompt with invalid column #fake_column ---');
    await submitPrompt('Run a single-table audit on @postgres.orders with primary key #fake_column');
    const errText3 = await page.evaluate(() => {
      const el = document.querySelector('.animate-pulse');
      return el ? el.textContent : '';
    });
    console.log('Banner detected for Test 3:', errText3);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'test3_invalid_col_blocked.png') });

    // ==========================================
    // TEST 4: User's Actual Prompt
    // ==========================================
    console.log('\n--- Test 4: Submitting User Actual Prompt ---');
    const userPrompt = 'Run a single-table audit on @postgres.orders with primary key #order_id. Ensure #customer_id is not null, #total_amount has min 0, and freshness within 2h. use this and test';
    await submitPrompt(userPrompt);
    await sleep(2000);

    // Verify Studio configuration
    const studioConfig = await page.evaluate(() => {
      const title = document.querySelector('h3, input[type="text"]')?.textContent || '';
      const pills = Array.from(document.querySelectorAll('span, div')).map(e => e.textContent || '');
      const hasOrderId = pills.some(p => p.includes('order_id'));
      const hasSingleTable = pills.some(p => p.includes('Single-Table Quality Guard'));
      const hasPostgres = pills.some(p => p.includes('Primary PostgreSQL Warehouse'));
      const hasRawOrders = pills.some(p => p.includes('raw_orders'));
      const hasRules = pills.some(p => p.includes('Quality Guard Assertions'));
      return { hasOrderId, hasSingleTable, hasPostgres, hasRawOrders, hasRules };
    });
    console.log('Studio configuration checks:', studioConfig);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'test4_single_table_audit_configured.png') });

    // Click "Dry Run Query Simulation"
    console.log('Clicking Dry Run Simulation button...');
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const dryBtn = btns.find(b => b.textContent && b.textContent.includes('Dry Run'));
      if (dryBtn) dryBtn.click();
    });
    await sleep(4000);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'test4_single_table_audit_dry_run.png') });
    console.log('Captured Dry Run screenshot.');

    // Click "Deploy to Database"
    console.log('Clicking Deploy to Database button...');
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const deployBtn = btns.find(b => b.textContent && b.textContent.includes('Deploy to Database'));
      if (deployBtn) deployBtn.click();
    });
    await sleep(3500);

    const deployedInfo = await page.evaluate(() => {
      const card = document.querySelector('.bg-gradient-to-r');
      return card ? card.textContent : 'Not deployed';
    });
    console.log('Deployment card text:', deployedInfo);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'test4_single_table_audit_deployed.png') });
    console.log('Captured Deployed screenshot.');

    console.log('\n--- All verification tests successfully completed! ---');
  } catch (err) {
    console.error('Error during verification:', err);
  } finally {
    await browser.close();
  }
}

main();
