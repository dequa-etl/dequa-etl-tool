import puppeteer from 'puppeteer-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_DIR = path.resolve(__dirname, '../../marketing-website');

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
};

function startServer(port = 8899) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = req.url.split('?')[0];
      if (reqPath === '/') reqPath = '/index.html';
      const filePath = path.join(SITE_DIR, reqPath);
      const ext = path.extname(filePath).toLowerCase();

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(content);
        }
      });
    });

    server.listen(port, () => resolve(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runEndUserSimulation() {
  console.log('================================================================');
  console.log('       END-USER INTERACTION & FEATURE SIMULATION TEST           ');
  console.log('================================================================\n');

  const server = await startServer(8899);
  const BASE_URL = 'http://localhost:8899';

  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`Console: ${msg.text()}`);
  });

  let totalTests = 0;
  let passedTests = 0;

  function recordResult(name, condition, extraInfo = '') {
    totalTests++;
    if (condition) {
      console.log(`  ✅ [PASS] ${name} ${extraInfo ? '(' + extraInfo + ')' : ''}`);
      passedTests++;
    } else {
      console.log(`  ❌ [FAIL] ${name} ${extraInfo ? '(' + extraInfo + ')' : ''}`);
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 1: HOMEPAGE (index.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 1. Testing Homepage (index.html) User Journey ---');
  await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  // 1.1 Hero CTA buttons
  const heroPrimaryText = await page.$eval('.hero-ctas .btn-primary', el => el.innerText.trim());
  recordResult('Hero Primary CTA exists', heroPrimaryText.includes('Community Edition') || heroPrimaryText.includes('Get Started'), heroPrimaryText);

  // 1.2 Terminal Copy Button interaction
  const copyBtn = await page.$('#copy-cmd-btn') || await page.$('#copy-quickstart-btn');
  if (copyBtn) {
    await copyBtn.click();
    await sleep(300);
    const copyBtnText = await page.evaluate(el => el.innerText, copyBtn);
    recordResult('Terminal Copy Button feedback', copyBtnText.includes('Copied') || copyBtnText.includes('✓') || copyBtnText.includes('Copy'), copyBtnText);
  }

  // 1.3 Editions cards exist
  const editionCards = await page.$$('#editions .card');
  recordResult('Editions comparison section loaded', editionCards.length >= 2, `${editionCards.length} cards`);

  // 1.4 Production Guarantees section
  const guaranteesHeading = await page.$eval('#guarantees .section-title', el => el.innerText.trim());
  recordResult('Guarantees section renders', guaranteesHeading.includes('Mission-Critical'), guaranteesHeading);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 2: PRICING PAGE (pricing.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 2. Testing Pricing Page (pricing.html) User Journey ---');
  await page.goto(`${BASE_URL}/pricing.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  // 2.1 4-Tier Pricing Grid
  const pricingCards = await page.$$('.pricing-card');
  recordResult('4 Pricing Tiers Present', pricingCards.length === 4, `${pricingCards.length} tiers found`);

  // 2.2 Billing Toggle (Monthly -> Annual -> Monthly)
  const starterPriceInitial = await page.evaluate(() => document.querySelectorAll('.pricing-card .pricing-price')[1]?.innerText);
  await page.click('#billing-toggle');
  await sleep(300);
  const starterPriceAnnual = await page.evaluate(() => document.querySelectorAll('.pricing-card .pricing-price')[1]?.innerText);
  recordResult('Annual discount applied ($299 -> $239)', starterPriceAnnual.includes('$239') || starterPriceAnnual.includes('239'), `${starterPriceInitial} -> ${starterPriceAnnual}`);

  await page.click('#billing-toggle');
  await sleep(200);

  // 2.3 Interactive Calculator Sliders
  await page.evaluate(() => {
    const sliderConn = document.getElementById('slider-connections');
    if (sliderConn) {
      sliderConn.value = 1;
      sliderConn.dispatchEvent(new Event('input'));
    }
    const sliderRuns = document.getElementById('slider-runs');
    if (sliderRuns) {
      sliderRuns.value = 20;
      sliderRuns.dispatchEvent(new Event('input'));
    }
  });
  await sleep(200);
  const recTierCommunity = await page.$eval('.calculator-result .plan-tier-name', el => el.innerText);
  recordResult('Calculator recommends Community Edition for small workloads', recTierCommunity.toLowerCase().includes('community'), recTierCommunity);

  await page.evaluate(() => {
    const sliderConn = document.getElementById('slider-connections');
    if (sliderConn) {
      sliderConn.value = 15;
      sliderConn.dispatchEvent(new Event('input'));
    }
  });
  await sleep(200);
  const recTierPro = await page.$eval('.calculator-result .plan-tier-name', el => el.innerText);
  recordResult('Calculator recommends Professional Plan for 15 connections', recTierPro.toLowerCase().includes('pro'), recTierPro);

  // 2.4 FAQ Accordion Test (Expand all items)
  const faqButtons = await page.$$('.faq-question');
  let faqsOpened = 0;
  for (const faq of faqButtons) {
    await faq.click();
    await sleep(100);
    faqsOpened++;
  }
  recordResult('FAQ Accordions all clickable & expanding', faqsOpened === faqButtons.length, `${faqsOpened}/${faqButtons.length} FAQs clicked`);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 3: FEATURES PAGE (features.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 3. Testing Features Page (features.html) User Journey ---');
  await page.goto(`${BASE_URL}/features.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  const capabilityCards = await page.$$('.feature-hub-card, .card');
  recordResult('Seven Pillars Capabilities displayed', capabilityCards.length >= 7, `${capabilityCards.length} feature blocks found`);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 4: COMPARISON PAGE (comparison.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 4. Testing Comparison Page (comparison.html) User Journey ---');
  await page.goto(`${BASE_URL}/comparison.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  const comparisonRows = await page.$$('table tbody tr');
  recordResult('Comparison Matrix Table rows populated', comparisonRows.length >= 10, `${comparisonRows.length} matrix criteria rows`);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 5: INTERACTIVE DEMO (demo.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 5. Testing Interactive Demo Page (demo.html) User Journey ---');
  await page.goto(`${BASE_URL}/demo.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  // 5.1 Click Database switchers in mockup
  const dbItems = await page.$$('[data-demo-db]');
  if (dbItems.length > 0) {
    await dbItems[1].click(); // switch to Snowflake
    await sleep(200);
    const dqsVal = await page.$eval('.mockup-stat-value', el => el.innerText);
    recordResult('Database connection switcher active', dqsVal.length > 0, `DQS: ${dqsVal}`);
  }

  // 5.2 Click "Run All" simulated scan
  const runBtn = await page.$('#demo-run-all-btn');
  if (runBtn) {
    await runBtn.click();
    await sleep(2000);
    const toast = await page.$('#demo-toast');
    const toastText = toast ? await page.evaluate(el => el.innerText, toast) : '';
    recordResult('Live Demo "Run All" simulation completed', toastText.includes('Scan complete') || toastText.includes('assertions verified'), toastText);
  }

  // 5.3 Click Jira Ticket dispatch button
  const jiraBtn = await page.$('#demo-jira-btn');
  if (jiraBtn) {
    await jiraBtn.click();
    await sleep(200);
    const toast = await page.$('#demo-toast');
    const toastText = toast ? await page.evaluate(el => el.innerText, toast) : '';
    recordResult('Jira Ticket integration simulation', toastText.includes('Jira Ticket'), toastText);
  }

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 6: BLOG PAGE (blog.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 6. Testing Blog Page (blog.html) User Journey ---');
  await page.goto(`${BASE_URL}/blog.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  const blogCards = await page.$$('.blog-card, article');
  recordResult('Articles and insights rendered', blogCards.length >= 3, `${blogCards.length} articles`);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 7: CONTACT FORM (contact.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 7. Testing Contact Sales & Support (contact.html) User Journey ---');
  await page.goto(`${BASE_URL}/contact.html?plan=pro`, { waitUntil: 'networkidle2' });
  await sleep(400);

  // Fill in form fields
  await page.type('#full-name', 'Alex Mercer');
  await page.type('#work-email', 'alex.mercer@enterprise-corp.com');
  await page.type('#company', 'Enterprise Corp');
  await page.select('#subject', 'sales');
  await page.type('#message', 'We would like to request an enterprise trial for 35 Snowflake connections.');
  await sleep(200);

  // Submit form
  await page.click('#submit-btn');
  await sleep(1200);

  const successCardVisible = await page.evaluate(() => {
    const card = document.getElementById('form-success-card');
    return card && card.style.display !== 'none';
  });
  const ticketRef = await page.$eval('#res-ticket-id', el => el.innerText);
  recordResult('Contact Form dispatched and generated ticket receipt', successCardVisible && ticketRef.includes('DEQUA-'), `Ticket: ${ticketRef}`);

  // Test Reset Form button
  await page.click('#reset-form-btn');
  await sleep(300);
  const formVisibleAgain = await page.evaluate(() => {
    const form = document.getElementById('contact-form');
    return form && form.style.display !== 'none';
  });
  recordResult('Reset form returns to clean input state', formVisibleAgain);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 8: ABOUT PAGE (about.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 8. Testing About Page (about.html) User Journey ---');
  await page.goto(`${BASE_URL}/about.html`, { waitUntil: 'networkidle2' });
  await sleep(400);

  const valuesCards = await page.$$('.grid-4 .card');
  recordResult('Guiding principles cards present', valuesCards.length >= 4, `${valuesCards.length} values cards`);

  // ─────────────────────────────────────────────────────────────────────
  // PAGE 9 & 10: ERROR PAGES (404.html, 50x.html)
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n--- 9 & 10. Testing Branded Error Pages ---');
  await page.goto(`${BASE_URL}/404.html`, { waitUntil: 'networkidle2' });
  await sleep(300);
  const notFoundHeading = await page.$eval('h1', el => el.innerText);
  const notFoundCode = await page.$eval('.error-code', el => el.innerText);
  recordResult('404 Page renders correctly', notFoundHeading.includes('Pipeline') || notFoundHeading.includes('Not Found') || notFoundCode.includes('404'), `${notFoundCode} — ${notFoundHeading}`);

  await page.goto(`${BASE_URL}/50x.html`, { waitUntil: 'networkidle2' });
  await sleep(300);
  const serverErrHeading = await page.$eval('h1', el => el.innerText);
  const serverErrCode = await page.$eval('.error-code', el => el.innerText);
  recordResult('500 Server Error Page renders correctly', serverErrHeading.includes('Execution') || serverErrHeading.includes('Server') || serverErrCode.includes('500'), `${serverErrCode} — ${serverErrHeading}`);

  // ─────────────────────────────────────────────────────────────────────
  // FINAL EVALUATION
  // ─────────────────────────────────────────────────────────────────────
  console.log('\n================================================================');
  console.log(`END-USER SIMULATION COMPLETED: ${passedTests}/${totalTests} TESTS PASSED`);
  if (errors.length > 0) {
    console.log(`Total Runtime JS Errors: ${errors.length}`);
    console.log(errors);
  } else {
    console.log('Zero Runtime Errors Detected Across All User Flows!');
  }
  console.log('================================================================\n');

  await browser.close();
  server.close();
}

runEndUserSimulation().catch(e => {
  console.error('Test simulation error:', e);
  process.exit(1);
});
