const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testLoginAndDismiss() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1920,1080']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });

  // Type credentials
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', 'super@dequa.com');
  await page.type('input[type="password"]', 'password');
  await page.click('button[type="submit"]');

  await page.waitForFunction(() => {
    return !document.querySelector('input[type="password"]');
  }, { timeout: 15000 });

  await new Promise(r => setTimeout(r, 2000));

  // Dismiss onboarding modal & cookie banner by pressing Escape and clicking buttons if present
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    // click accept cookies if present
    const cookieBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Accept Cookies'));
    if (cookieBtn) cookieBtn.click();
    
    // close tour/modal
    const closeBtn = document.querySelector('button:has(.lucide-x), [aria-label="Close"], button.absolute.top-4.right-4');
    if (closeBtn) closeBtn.click();

    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_tour_completed', 'true');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
  });

  await new Promise(r => setTimeout(r, 1500));

  await page.screenshot({ path: path.join(__dirname, 'test_dashboard_unblurred.png') });
  console.log('Saved test_dashboard_unblurred.png successfully!');

  await browser.close();
}

testLoginAndDismiss().catch(e => {
  console.error('Failed:', e);
  process.exit(1);
});
