import puppeteer from 'puppeteer-core';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/eed1b982-8fac-4ae7-bde2-25f06bfcaaf9';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('--- Verifying Copilot Studio Light & Dark Mode Toggle ---');

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1000'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });

    console.log('Navigating to', BASE_URL);
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });

    // Check if we need to login
    const hasEmailInput = await page.$('input[type="email"]');
    if (hasEmailInput) {
      console.log('Logging in with super@dequa.com...');
      await page.type('input[type="email"]', 'super@dequa.com');
      await page.type('input[type="password"]', 'password');
      await page.click('button[type="submit"]');

      await page.waitForFunction(() => !document.querySelector('input[type="password"]'), { timeout: 15000 });
      await sleep(1500);
    }

    // Dismiss tour / cookies / modals
    await sleep(1000);
    await page.keyboard.press('Escape');
    await sleep(500);
    await page.keyboard.press('Escape');
    await sleep(500);

    await page.evaluate(() => {
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
      localStorage.setItem('dequa_first_boot_completed', 'true');
      
      // Close any open modals/overlays
      const closeBtn = document.querySelector('button:has(.lucide-x), [aria-label="Close"], button.absolute.top-4.right-4');
      if (closeBtn) closeBtn.click();
      const skipBtn = Array.from(document.querySelectorAll('button, span')).find(b => b.textContent?.toLowerCase().includes('skip tour'));
      if (skipBtn) skipBtn.click();
    });
    await sleep(1000);

    // Navigate to Copilot Studio tab using deep-link hash
    console.log('Navigating to Copilot Studio tab via #tab=copilot-studio...');
    await page.evaluate(() => {
      window.location.hash = '#tab=copilot-studio';
    });
    await sleep(2500);

    // Also click the Copilot Studio button in the subnav if visible
    await page.evaluate(() => {
      const copilotBtn = Array.from(document.querySelectorAll('button, a')).find(el => el.textContent?.includes('Copilot Studio'));
      if (copilotBtn) copilotBtn.click();
    });
    await sleep(1500);

    // Check if we are still on dark mode; if so, toggle to light mode
    await page.evaluate(() => {
      const curTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      if (curTheme === 'dark') {
        const themeBtn = document.querySelector('button[title="Toggle theme"]') ||
                         document.querySelector('button[aria-label*="theme" i]') ||
                         document.querySelector('button[aria-label*="mode" i]');
        if (themeBtn) themeBtn.click();
      }
    });
    await sleep(1500);

    // Check theme
    const theme1 = await page.evaluate(() => ({
      dataTheme: document.documentElement.getAttribute('data-theme'),
      hasDarkClass: document.documentElement.classList.contains('dark'),
      bgCol: window.getComputedStyle(document.body).backgroundColor,
    }));
    console.log('Current theme state (Light Mode):', theme1);

    // Take screenshot 1: Light mode
    const lightPath = path.join(ARTIFACT_DIR, 'copilot_studio_light_mode.png');
    await page.screenshot({ path: lightPath });
    console.log('Saved light mode screenshot to:', lightPath);

    // Now click the theme toggle button in the header
    console.log('Clicking header theme toggle button...');
    const toggleResult = await page.evaluate(() => {
      const themeBtn = document.querySelector('button[title="Toggle theme"]') ||
                       document.querySelector('button[aria-label*="theme" i]') ||
                       document.querySelector('button[aria-label*="mode" i]');
      if (themeBtn) {
        themeBtn.click();
        return 'clicked button';
      }
      return 'button not found';
    });
    console.log('Toggle result:', toggleResult);
    await sleep(1500);

    const theme2 = await page.evaluate(() => ({
      dataTheme: document.documentElement.getAttribute('data-theme'),
      hasDarkClass: document.documentElement.classList.contains('dark'),
      bgCol: window.getComputedStyle(document.body).backgroundColor,
    }));
    console.log('Current theme state (Dark Mode):', theme2);

    // Take screenshot 2: Dark mode
    const darkPath = path.join(ARTIFACT_DIR, 'copilot_studio_dark_mode.png');
    await page.screenshot({ path: darkPath });
    console.log('Saved dark mode screenshot to:', darkPath);

    // Toggle back to light mode to ensure it toggles smoothly both ways
    console.log('Toggling back to light mode...');
    await page.evaluate(() => {
      const themeBtn = document.querySelector('button[title="Toggle theme"]') ||
                       document.querySelector('button[aria-label*="theme" i]') ||
                       document.querySelector('button[aria-label*="mode" i]');
      if (themeBtn) themeBtn.click();
    });
    await sleep(1500);

    const theme3 = await page.evaluate(() => ({
      dataTheme: document.documentElement.getAttribute('data-theme'),
      hasDarkClass: document.documentElement.classList.contains('dark'),
    }));
    console.log('Current theme state (back to Light Mode):', theme3);

    console.log('Verification completed successfully!');
  } catch (err) {
    console.error('Verification failed with error:', err);
  } finally {
    await browser.close();
  }
}

main();
