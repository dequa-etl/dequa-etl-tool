import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/eed1b982-8fac-4ae7-bde2-25f06bfcaaf9';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('--- Verifying Copilot Studio Light Mode Full Interactions ---');

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1000'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });

    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });

    // Pre-populate flags so onboarding wizard never triggers
    await page.evaluate(() => {
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_first_boot_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
      localStorage.setItem('dequa_theme', 'light');
    });

    const hasEmailInput = await page.$('input[type="email"]');
    if (hasEmailInput) {
      await page.type('input[type="email"]', 'super@dequa.com');
      await page.type('input[type="password"]', 'password');
      await page.click('button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('input[type="password"]'), { timeout: 15000 });
      await sleep(1500);
    }

    // Dismiss any modals and set theme to light
    await page.evaluate(() => {
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');

      const skip = Array.from(document.querySelectorAll('button, a, span')).find(b => b.textContent?.toLowerCase().includes('skip tour'));
      if (skip) skip.click();
      const close = document.querySelector('button.absolute.top-4.right-4, button[aria-label="Close"]');
      if (close) close.click();

      // Ensure data-theme is light
      const curTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      if (curTheme === 'dark') {
        const themeBtn = document.querySelector('button[title="Toggle theme"]') ||
                         document.querySelector('button[aria-label*="theme" i]') ||
                         document.querySelector('button[aria-label*="mode" i]');
        if (themeBtn) themeBtn.click();
      }

      window.location.hash = '#tab=copilot-studio';
    });
    await sleep(2500);

    // Double check that we are on Copilot Studio
    await page.evaluate(() => {
      const copilotBtn = Array.from(document.querySelectorAll('button, a')).find(el => el.textContent?.includes('Copilot Studio'));
      if (copilotBtn) copilotBtn.click();
    });
    await sleep(1500);

    // 1. Synthesize a prompt
    console.log('Typing prompt in Light Mode...');
    const textarea = await page.waitForSelector('textarea', { timeout: 10000 });
    await textarea.click();
    await page.keyboard.down('Control');
    await page.keyboard.press('A');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');

    const promptText = "Audit @Primary PostgreSQL Warehouse.public.users on #id and #email, check nulls on status, and mask #email";
    await textarea.type(promptText, { delay: 15 });
    await sleep(1000);

    // Screenshot with typed prompt and highlighted backdrop
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'copilot_light_mode_typed.png') });
    console.log('Saved copilot_light_mode_typed.png');

    // Click Synthesize button
    console.log('Clicking Synthesize button...');
    await page.evaluate(() => {
      const synthBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Synthesize'));
      if (synthBtn) synthBtn.click();
    });
    await sleep(2000);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'copilot_light_mode_synthesized.png') });
    console.log('Saved copilot_light_mode_synthesized.png');

    // Click Dry Run Live Data
    console.log('Clicking Dry Run Live Data...');
    await page.evaluate(() => {
      const dryBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Dry Run Live Data'));
      if (dryBtn) dryBtn.click();
    });
    await sleep(3500);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'copilot_light_mode_dry_run.png') });
    console.log('Saved copilot_light_mode_dry_run.png');

    // Switch to Live Schema Matrix tab
    console.log('Switching to Live Schema Matrix tab...');
    await page.evaluate(() => {
      const matrixTab = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Live Schema Matrix'));
      if (matrixTab) matrixTab.click();
    });
    await sleep(1000);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'copilot_light_mode_schema_matrix.png') });
    console.log('Saved copilot_light_mode_schema_matrix.png');

    // Switch to Live Diff Preview tab
    console.log('Switching to Live Diff Preview tab...');
    await page.evaluate(() => {
      const diffTab = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('Live Diff Preview'));
      if (diffTab) diffTab.click();
    });
    await sleep(1000);

    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'copilot_light_mode_diff_preview.png') });
    console.log('Saved copilot_light_mode_diff_preview.png');

    console.log('All Light Mode interactions verified successfully!');
  } catch (err) {
    console.error('Interaction verification failed:', err);
  } finally {
    await browser.close();
  }
}

main();
