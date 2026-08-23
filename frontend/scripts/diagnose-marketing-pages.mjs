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
  '.jpeg': 'image/jpeg',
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

async function diagnose() {
  console.log('================================================================');
  console.log('     DEEP DIAGNOSTIC INSPECTION OF ALL MARKETING PAGES          ');
  console.log('================================================================\n');

  const server = await startServer(8899);
  const BASE_URL = 'http://localhost:8899';

  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const pages = [
    'index.html',
    'features.html',
    'pricing.html',
    'comparison.html',
    'about.html',
    'demo.html',
    'blog.html',
    'contact.html',
    '404.html',
    '50x.html',
  ];

  const report = {};

  for (const pageName of pages) {
    console.log(`\n----------------------------------------------------------------`);
    console.log(`🔍 Inspecting: ${pageName}`);
    console.log(`----------------------------------------------------------------`);

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const pageErrors = [];
    const consoleErrors = [];
    const consoleWarnings = [];
    const failedRequests = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
      if (msg.type() === 'warning') consoleWarnings.push(msg.text());
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !pageName.includes('404')) {
        failedRequests.push(`HTTP ${res.status()} on ${res.url()}`);
      }
    });

    await page.goto(`${BASE_URL}/${pageName}`, { waitUntil: 'networkidle2' });
    await sleep(500);

    // 1. Check for horizontal overflow (broken responsive layout)
    const layoutIssues = await page.evaluate(() => {
      const issues = [];
      const docWidth = document.documentElement.offsetWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      if (scrollWidth > docWidth) {
        issues.push(`Horizontal scroll detected: scrollWidth (${scrollWidth}px) > docWidth (${docWidth}px)`);
      }

      // Check for broken images (naturalWidth === 0)
      const imgs = Array.from(document.querySelectorAll('img'));
      imgs.forEach((img) => {
        if (img.src && !img.complete || (img.complete && img.naturalWidth === 0)) {
          issues.push(`Broken image: ${img.src} (alt: "${img.alt}")`);
        }
      });

      // Check for links with 404 or undefined href
      const links = Array.from(document.querySelectorAll('a'));
      links.forEach((a) => {
        const href = a.getAttribute('href');
        if (href === '#' || href === '' || href === 'undefined' || href === 'null') {
          issues.push(`Empty/placeholder link: "${a.innerText.trim().slice(0, 30)}" (href="${href}")`);
        }
      });

      // Check for duplicate element IDs
      const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
      const seen = new Set();
      const duplicates = new Set();
      ids.forEach((id) => {
        if (seen.has(id)) duplicates.add(id);
        seen.add(id);
      });
      if (duplicates.size > 0) {
        issues.push(`Duplicate IDs found: ${Array.from(duplicates).join(', ')}`);
      }

      return issues;
    });

    // 2. Interactive sanity check per page
    const interactiveIssues = await page.evaluate((currPage) => {
      const issues = [];
      if (currPage === 'pricing.html') {
        const toggle = document.getElementById('billing-toggle');
        if (!toggle) issues.push('Missing billing-toggle element');
        const cards = document.querySelectorAll('.pricing-card');
        if (cards.length < 4) issues.push(`Expected 4 pricing cards, found ${cards.length}`);
        const faqItems = document.querySelectorAll('.faq-item');
        if (faqItems.length === 0) issues.push('No FAQ items found');
      }
      if (currPage === 'demo.html') {
        const steps = document.querySelectorAll('.demo-step, .tour-step, [data-step]');
        if (steps.length === 0) issues.push('No demo tour steps found');
      }
      if (currPage === 'contact.html') {
        const form = document.getElementById('contact-form');
        if (!form) issues.push('Missing contact form');
      }
      return issues;
    }, pageName);

    report[pageName] = {
      pageErrors,
      consoleErrors,
      consoleWarnings,
      failedRequests,
      layoutIssues,
      interactiveIssues,
    };

    console.log(`Page Errors: ${pageErrors.length}`);
    console.log(`Console Errors: ${consoleErrors.length}`);
    console.log(`Failed Requests: ${failedRequests.length}`);
    console.log(`Layout/Markup Issues: ${layoutIssues.length}`);
    console.log(`Interactive Issues: ${interactiveIssues.length}`);

    if (pageErrors.length > 0) console.log('  ❌ Page Errors:', pageErrors);
    if (consoleErrors.length > 0) console.log('  ❌ Console Errors:', consoleErrors);
    if (failedRequests.length > 0) console.log('  ❌ Failed Requests:', failedRequests);
    if (layoutIssues.length > 0) console.log('  ⚠️ Layout/Markup Issues:\n   -', layoutIssues.join('\n   - '));
    if (interactiveIssues.length > 0) console.log('  ⚠️ Interactive Issues:\n   -', interactiveIssues.join('\n   - '));

    await page.close();
  }

  await browser.close();
  server.close();

  console.log('\n================================================================');
  console.log('                    DIAGNOSTIC COMPLETE                         ');
  console.log('================================================================\n');
}

diagnose().catch((e) => {
  console.error('Diagnostic failed:', e);
  process.exit(1);
});
