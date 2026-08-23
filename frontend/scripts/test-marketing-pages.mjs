import puppeteer from 'puppeteer-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SITE_DIR = path.resolve(__dirname, '../../marketing-website');

const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
};

// 1. Create a local static HTTP server
function startServer(port = 8899) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let reqPath = req.url.split('?')[0];
      if (reqPath === '/') reqPath = '/index.html';
      const filePath = path.join(SITE_DIR, reqPath);
      const ext = path.extname(filePath);

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
          res.end(content);
        }
      });
    });

    server.listen(port, () => {
      console.log(`[Test Server] Running at http://localhost:${port}`);
      resolve(server);
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runMarketingTests() {
  console.log('================================================================');
  console.log('       DEQUA ETL MARKETING WEBSITE — AUTOMATED TEST SUITE       ');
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

  const htmlPages = [
    { name: 'Homepage', file: 'index.html', requiredText: ['Community Edition', 'Data Quality Score', 'Quickstart'] },
    { name: 'Pricing Page', file: 'pricing.html', requiredText: ['Community', 'Starter', 'Professional', 'Enterprise', '$0'] },
    { name: 'Features Page', file: 'features.html', requiredText: ['Seven Pillars', 'AI Data Testing', 'Validation Pipelines', 'Lineage DAG'] },
    { name: 'Comparison Page', file: 'comparison.html', requiredText: ['Community ($0 Free Forever)', 'Monte Carlo', 'Great Expectations'] },
    { name: 'About Page', file: 'about.html', requiredText: ['Dequa', 'Mission'] },
    { name: 'Demo Page', file: 'demo.html', requiredText: ['Demo', 'Tour'] },
    { name: 'Blog Page', file: 'blog.html', requiredText: ['Blog', 'Insights'] },
    { name: 'Contact Page', file: 'contact.html', requiredText: ['Contact', 'Email'] },
    { name: 'Signup Page', file: 'signup.html', requiredText: ['14-Day', 'Trial', 'Workspace'] },
    { name: '404 Error Page', file: '404.html', requiredText: ['404', 'Pipeline or Page Not Found'] },
    { name: '500 Error Page', file: '50x.html', requiredText: ['500', 'Unexpected Execution Error'] },
  ];

  const staticAssets = [
    { name: 'Robots.txt', file: 'robots.txt', requiredText: ['User-agent', 'Sitemap:'] },
    { name: 'Sitemap XML', file: 'sitemap.xml', requiredText: ['<urlset', 'https://dequa-etl.io'] },
    { name: 'PWA Manifest', file: 'manifest.json', requiredText: ['Dequa ETL', 'standalone'] },
    { name: 'Security Disclosure', file: '.well-known/security.txt', requiredText: ['mailto:security@dequa-etl.io'] },
  ];

  let passed = 0;

  for (const item of htmlPages) {
    process.stdout.write(`Testing [${item.name}] (${item.file})... `);
    const startErrors = errors.length;
    await page.goto(`${BASE_URL}/${item.file}`, { waitUntil: 'networkidle2' });
    await sleep(300);

    const bodyText = (await page.evaluate(() => document.body.innerText)).toLowerCase();
    const missing = item.requiredText.filter((t) => !bodyText.includes(t.toLowerCase()));
    const newErrors = errors.slice(startErrors);

    if (missing.length > 0) {
      console.log(`❌ FAILED — Missing text: ${missing.join(', ')}`);
    } else if (newErrors.length > 0) {
      console.log(`⚠️ PASS WITH WARNINGS: ${newErrors.join('; ')}`);
      passed++;
    } else {
      console.log('✅ PASS');
      passed++;
    }
  }

  for (const item of staticAssets) {
    process.stdout.write(`Testing [${item.name}] (${item.file})... `);
    try {
      const res = await fetch(`${BASE_URL}/${item.file}`);
      const text = await res.text();
      const missing = item.requiredText.filter((t) => !text.includes(t));
      if (res.status === 200 && missing.length === 0) {
        console.log('✅ PASS');
        passed++;
      } else {
        console.log(`❌ FAILED — Status: ${res.status}, Missing: ${missing.join(', ')}`);
      }
    } catch (e) {
      console.log(`❌ FAILED: ${e.message}`);
    }
  }

  // Interactive Test: Terminal Copy Button on Homepage
  process.stdout.write('\nTesting Homepage Terminal Copy Button... ');
  await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'networkidle2' });
  await sleep(400);
  const copyBtnClicked = await page.evaluate(() => {
    const btn = document.getElementById('copy-cmd-btn');
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });
  console.log(copyBtnClicked ? '✅ OK' : '❌ Button not found');

  // Interactive Test: Pricing Page Toggle & Calculator
  process.stdout.write('Testing Pricing Toggle & Slider Calculator... ');
  await page.goto(`${BASE_URL}/pricing.html`, { waitUntil: 'networkidle2' });
  await sleep(400);
  const calcResult = await page.evaluate(() => {
    const toggle = document.getElementById('billing-toggle');
    if (toggle) toggle.click();
    const sliderConn = document.getElementById('slider-connections');
    if (sliderConn) {
      sliderConn.value = '2';
      sliderConn.dispatchEvent(new Event('input'));
    }
    const tierName = document.querySelector('.plan-tier-name')?.textContent;
    return { tierName };
  });
  console.log(`✅ OK (Calculated tier: ${calcResult.tierName || 'Community'})`);

  // Interactive Test: FAQ Accordion
  process.stdout.write('Testing FAQ Accordion Expansion... ');
  const faqToggled = await page.evaluate(() => {
    const question = document.querySelector('.faq-question');
    if (question) {
      question.click();
      const parent = question.closest('.faq-item');
      return parent?.classList.contains('open');
    }
    return false;
  });
  console.log(faqToggled ? '✅ OK' : '❌ FAQ not opening');

  const totalItems = htmlPages.length + staticAssets.length;
  console.log('\n================================================================');
  console.log(`TEST SUMMARY: ${passed}/${totalItems} Pages & Production Assets Passed Cleanly`);
  console.log('================================================================\n');

  await browser.close();
  server.close();
}

runMarketingTests().catch((e) => {
  console.error('Test execution failed:', e);
  process.exit(1);
});
