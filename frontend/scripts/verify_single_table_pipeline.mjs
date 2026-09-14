import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE_URL = 'http://localhost:5173';
const ARTIFACT_DIR = 'C:/Users/velmo/.gemini/antigravity-ide/brain/61b2c772-5405-47fe-8d7d-adba32d922e7';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('--- Verifying Single-Table Quality Validation Pipeline ---');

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

    // Dismiss cookies & pre-configure local storage to open directly in pipelines
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem('dequa_onboarded', 'true');
      localStorage.setItem('dequa_tour_completed', 'true');
      localStorage.setItem('dequa_first_boot_completed', 'true');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
      localStorage.setItem('dequa_theme', 'light');
      localStorage.setItem('dequa_active_tab', 'pipelines');
    });

    // Check login
    const hasEmailInput = await page.$('input[type="email"]');
    if (hasEmailInput) {
      console.log('Logging in as super@dequa.com...');
      await page.type('input[type="email"]', 'super@dequa.com');
      await page.type('input[type="password"]', 'password');
      await page.click('button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector('input[type="password"]'), { timeout: 15000 });
      await sleep(1500);
    }

    // Ensure dequa_active_tab is set to 'pipelines' and reload
    await page.evaluate(() => {
      localStorage.setItem('dequa_active_tab', 'pipelines');
      localStorage.setItem('dequa_cookie_consent', 'accepted');
    });
    await page.goto(BASE_URL, { waitUntil: 'networkidle2' });
    await sleep(2500);

    // Capture Pipeline List page
    const listPath = path.join(ARTIFACT_DIR, 'pipeline_list_single_table.png');
    await page.screenshot({ path: listPath, fullPage: false });
    console.log('Saved screenshot:', listPath);

    // Look for Create Pipeline button in PipelineWizard
    console.log('Clicking Create Pipeline button...');
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const createBtn = btns.find(b => b.textContent && b.textContent.includes('Create Pipeline'));
      if (createBtn) createBtn.click();
    });

    await sleep(1500);

    // Screenshot template modal if visible
    const templateModalVisible = await page.evaluate(() => {
      return !!document.body.innerText.includes('Start from a Template');
    });
    console.log('Template modal visible:', templateModalVisible);

    if (templateModalVisible) {
      const templatePath = path.join(ARTIFACT_DIR, 'pipeline_template_modal.png');
      await page.screenshot({ path: templatePath, fullPage: false });
      console.log('Saved template modal screenshot:', templatePath);

      // Click on Single-Table Quality template card with full event dispatch
      console.log('Clicking Single-Table Quality template card...');
      await page.evaluate(() => {
        const headings = Array.from(document.querySelectorAll('h3'));
        const singleCardHeading = headings.find(h => h.textContent && h.textContent.includes('Single-Table Quality'));
        if (singleCardHeading) {
          const card = singleCardHeading.closest('.cursor-pointer');
          if (card) {
            card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
          }
        }
      });
      await sleep(2000);
    }

    // Capture Create Pipeline Canvas
    const canvasPath = path.join(ARTIFACT_DIR, 'pipeline_canvas_single_table.png');
    await page.screenshot({ path: canvasPath, fullPage: false });
    console.log('Saved canvas screenshot:', canvasPath);

    // Open Audited Table drawer by clicking the header chip or node
    console.log('Opening Audited Table node drawer...');
    await page.evaluate(() => {
      const chip = document.querySelector('button[title="Configure Audited Table"]');
      if (chip) {
        chip.click();
        return;
      }
      const btns = Array.from(document.querySelectorAll('button'));
      const auditedBtn = btns.find(b => b.textContent && b.textContent.includes('Audited Table'));
      if (auditedBtn) {
        auditedBtn.click();
      }
    });
    await sleep(2000);

    const drawerPath = path.join(ARTIFACT_DIR, 'pipeline_drawer_audited_table.png');
    await page.screenshot({ path: drawerPath, fullPage: false });
    console.log('Saved drawer screenshot:', drawerPath);

    console.log('--- Verification successfully completed! ---');
  } catch (err) {
    console.error('Error during verification:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main();
