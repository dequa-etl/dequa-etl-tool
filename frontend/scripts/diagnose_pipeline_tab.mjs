import puppeteer from 'puppeteer-core';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1600,1000'],
  });

  try {
    const page = await browser.newPage();
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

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

    // Switch to pipelines
    console.log('Navigating to Pipelines tab...');
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('div.flex.flex-wrap.items-center button'));
      const pipePill = buttons.find(b => b.textContent?.trim() === 'Pipelines');
      if (pipePill) pipePill.click();
    });

    await sleep(5000);

    const checkDom = await page.evaluate(() => {
      const text = document.body.innerText;
      const btns = Array.from(document.querySelectorAll('button')).map(b => b.textContent?.trim());
      return {
        hasSpinner: !!document.querySelector('.animate-spin'),
        buttonsFound: btns.filter(Boolean).slice(0, 20),
        textSnippet: text.slice(0, 300)
      };
    });
    console.log('DOM check after 5s:', checkDom);

  } finally {
    await browser.close();
  }
}

main().catch(console.error);
