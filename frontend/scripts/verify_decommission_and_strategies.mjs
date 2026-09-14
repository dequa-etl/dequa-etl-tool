import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/61b2c772-5405-47fe-8d7d-adba32d922e7';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('--- Verifying Decommission of Legacy Create Page & Direct Copilot Studio Routing ---');

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1000'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });

    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });

    // Set local storage flags
    await page.evaluate(() => {
      localStorage.setItem('has_completed_onboarding', 'true');
      localStorage.setItem('has_completed_dequa_tour', 'true');
      localStorage.setItem('dequa_onboarding_completed', 'true');
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
      localStorage.setItem('dequa_theme', 'light');
      localStorage.removeItem('dequa_wizard_mode');
    });

    const hasEmailInput = await page.$('input[type="email"]');
    if (hasEmailInput) {
      console.log('Logging in as super@dequa.com...');
      await page.type('input[type="email"]', 'super@dequa.com');
      await page.type('input[type="password"]', 'password');
      await page.click('button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('input[type="password"]'), { timeout: 15000 });
      await sleep(2000);
    }

    // Dismiss tour or modals if any
    await page.evaluate(() => {
      const skip = Array.from(document.querySelectorAll('button, a, span')).find(b => b.textContent?.toLowerCase().includes('skip'));
      if (skip) skip.click();
    });
    await sleep(1000);

    // Click on Pipelines tab in left sidebar
    console.log('Navigating to Pipelines tab...');
    await page.evaluate(() => {
      const navButtons = Array.from(document.querySelectorAll('button, a'));
      const pipeNav = navButtons.find(el => el.textContent && el.textContent.trim() === 'Pipelines');
      if (pipeNav) pipeNav.click();
    });
    await sleep(2000);

    // Screenshot 1: Pipelines List View
    const listPath = path.join(ARTIFACT_DIR, 'pipeline_list_view_consolidated.png');
    await page.screenshot({ path: listPath });
    console.log('Captured Pipelines list:', listPath);

    // Click "Create Pipeline"
    console.log('Clicking "Create Pipeline" button...');
    const clicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const createBtn = buttons.find(b => b.textContent && b.textContent.includes('Create Pipeline'));
      if (createBtn) {
        createBtn.click();
        return true;
      }
      return false;
    });
    console.log('Clicked Create Pipeline button:', clicked);
    await sleep(2500);

    // Evaluate current state
    const state = await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        hasCopilotStudio: text.includes('Copilot Pipeline Studio') || text.includes('Prompt Copilot to build'),
        hasComparisonStrategy: text.includes('COMPARISON TYPE') || text.includes('Strategy') || text.includes('Row Count Only'),
        hasLegacyCanvas: !!document.getElementById('pipeline-canvas-area'),
        hasClassicWizardText: text.includes('Classic Wizard'),
        hasTemplateModal: text.includes('Start from a Template')
      };
    });
    console.log('Studio state evaluation:', state);

    // Screenshot 2: Copilot Studio direct view
    const copilotPath = path.join(ARTIFACT_DIR, 'copilot_studio_direct_from_pipeline_tab.png');
    await page.screenshot({ path: copilotPath });
    console.log('Captured Copilot Studio:', copilotPath);

    console.log('--- Verification Complete ---');
  } finally {
    await browser.close();
  }
}

main().catch(console.error);
