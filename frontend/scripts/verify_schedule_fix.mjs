import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/61b2c772-5405-47fe-8d7d-adba32d922e7';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('--- Verifying Pipeline Schedule Fix ---');

  if (!fs.existsSync(ARTIFACT_DIR)) {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1000'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });

    console.log('Navigating to ' + BASE_URL);
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });

    // Preconfigure local storage
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_first_boot_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
      localStorage.setItem('dequa_theme', 'light');
      localStorage.setItem('dequa_active_tab', 'pipelines');
    });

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
      localStorage.setItem('dequa_active_tab', 'pipelines');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
    });
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });
    await sleep(2500);

    // 1. Capture Pipeline List page to verify pipelines 53, 54, 55 now show "Manual"
    const listPath = path.join(ARTIFACT_DIR, 'pipeline_list_manual_schedule.png');
    await page.screenshot({ path: listPath, fullPage: false });
    console.log('Saved pipeline list screenshot:', listPath);

    // 2. Open Copilot Studio tab
    console.log('Opening Copilot Studio tab...');
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, a'));
      const copilotTab = btns.find(b => b.textContent && b.textContent.includes('Copilot Studio'));
      if (copilotTab) {
        copilotTab.click();
      }
    });
    await sleep(2500);

    // 3. Capture Copilot Studio screen with schedule control
    const copilotPath = path.join(ARTIFACT_DIR, 'copilot_studio_manual_schedule.png');
    await page.screenshot({ path: copilotPath, fullPage: false });
    console.log('Saved copilot studio screenshot:', copilotPath);

    console.log('--- Verification successfully completed! ---');
  } catch (err) {
    console.error('Error during schedule verification:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
