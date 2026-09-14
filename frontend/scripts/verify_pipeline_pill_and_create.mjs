import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/61b2c772-5405-47fe-8d7d-adba32d922e7';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1000'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });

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
      await page.type('input[type="email"]', 'super@dequa.com');
      await page.type('input[type="password"]', 'password');
      await page.click('button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('input[type="password"]'), { timeout: 15000 });
      await sleep(2000);
    }

    // Dismiss cookies
    await page.evaluate(() => {
      const cookieBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Accept Cookies'));
      if (cookieBtn) cookieBtn.click();
    });
    await sleep(500);

    // Switch to pipelines
    console.log('Navigating to Pipelines tab...');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('div.flex.flex-wrap.items-center button'));
      const pipePill = buttons.find(b => b.textContent?.trim() === 'Pipelines');
      if (pipePill) pipePill.click();
    });

    // Wait for TabFallback spinner to vanish and the Create Pipeline button to appear
    console.log('Waiting for PipelineWizard list to render...');
    await page.waitForFunction(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns.some(b => b.textContent && b.textContent.includes('Create Pipeline'));
    }, { timeout: 15000 });
    await sleep(1000);

    // Capture screenshot of Pipelines List
    const listPath = path.join(ARTIFACT_DIR, 'pipeline_list_tab_view.png');
    await page.screenshot({ path: listPath });
    console.log('Captured Pipelines list tab:', listPath);

    // Click "Create Pipeline"
    console.log('Clicking "Create Pipeline" button...');
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const createBtn = btns.find(b => b.textContent && b.textContent.includes('Create Pipeline'));
      if (createBtn) createBtn.click();
    });

    // Wait for Copilot Studio to render
    console.log('Waiting for Copilot Studio to render...');
    await page.waitForFunction(() => {
      const text = document.body.innerText;
      return text.includes('Autonomous Copilot Studio') && (text.includes('COMPARISON TYPE') || text.includes('Single-Table Quality'));
    }, { timeout: 15000 });
    await sleep(1000);

    // Capture screenshot after clicking Create Pipeline
    const afterClickPath = path.join(ARTIFACT_DIR, 'after_click_create_pipeline_routes_to_copilot.png');
    await page.screenshot({ path: afterClickPath });
    console.log('Captured view after clicking Create Pipeline:', afterClickPath);

    // Final evaluation
    const evaluation = await page.evaluate(() => {
      const text = document.body.innerText;
      return {
        activeBreadcrumb: document.querySelector('.text-slate-700.dark\\:text-slate-300.font-semibold')?.textContent,
        isOnCopilotStudio: text.includes('Autonomous Copilot Studio'),
        hasComparisonStrategyBar: text.includes('COMPARISON TYPE') || text.includes('Single-Table Quality Guard'),
        hasPresets: text.includes('Row Count Only') && text.includes('Schema Validation') && text.includes('Full Comparison'),
        hasLegacyCanvas: !!document.getElementById('pipeline-canvas-area'),
        hasClassicWizardLink: text.includes('Classic Wizard'),
        hasTemplateModal: text.includes('Start from a Template')
      };
    });
    console.log('Evaluation Results:', evaluation);

  } finally {
    await browser.close();
  }
}

main().catch(console.error);
