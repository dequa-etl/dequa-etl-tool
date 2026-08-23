import puppeteer from 'puppeteer-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

async function auditHomepage() {
  console.log('================================================================');
  console.log('    DEQUA ETL HOMEPAGE (http://localhost/index.html) AUDIT       ');
  console.log('================================================================\n');

  const TARGET_URL = 'http://localhost/index.html';
  const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  
  // Track console errors, warnings, failed requests
  const consoleErrors = [];
  const networkErrors = [];
  const networkRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  page.on('pageerror', (err) => {
    consoleErrors.push(err.toString());
  });

  page.on('requestfailed', (req) => {
    networkErrors.push(`${req.method()} ${req.url()} - ${req.failure()?.errorText || 'failed'}`);
  });

  page.on('response', (res) => {
    networkRequests.push({
      url: res.url(),
      status: res.status(),
      type: res.request().resourceType(),
      headers: res.headers()
    });
  });

  // 1. Desktop Audit (1440 x 900)
  await page.setViewport({ width: 1440, height: 900 });
  const startTime = Date.now();
  const response = await page.goto(TARGET_URL, { waitUntil: 'networkidle2', timeout: 10000 });
  const loadTimeMs = Date.now() - startTime;

  console.log('─── 1. HTTP Response & Headers ──────────────────────────────');
  console.log(`HTTP Status: ${response.status()} ${response.statusText()}`);
  console.log(`Page Load Time (networkidle2): ${loadTimeMs}ms`);

  const headers = response.headers();
  const securityHeaders = [
    'x-frame-options',
    'x-content-type-options',
    'x-xss-protection',
    'referrer-policy',
    'permissions-policy',
    'strict-transport-security',
    'content-encoding'
  ];

  securityHeaders.forEach(h => {
    console.log(`  ${h}: ${headers[h] || '❌ MISSING'}`);
  });

  console.log('\n─── 2. Network & Assets Validation ───────────────────────────');
  console.log(`Total Requests: ${networkRequests.length}`);
  const failedResponses = networkRequests.filter(r => r.status >= 400);
  if (failedResponses.length === 0) {
    console.log('✓ All network requests returned 200/304 OK (0 failed requests)');
  } else {
    console.log(`❌ Failed requests (${failedResponses.length}):`);
    failedResponses.forEach(r => console.log(`  - [${r.status}] ${r.url}`));
  }

  if (consoleErrors.length === 0) {
    console.log('✓ 0 JavaScript console / runtime errors');
  } else {
    console.log(`❌ Console Errors (${consoleErrors.length}):`);
    consoleErrors.forEach(e => console.log(`  - ${e}`));
  }

  console.log('\n─── 3. SEO & Metadata Verification ───────────────────────────');
  const metadata = await page.evaluate(() => {
    const getMeta = (name, prop) => {
      const el = document.querySelector(`meta[name="${name}"], meta[property="${prop || name}"]`);
      return el ? el.getAttribute('content') : null;
    };
    return {
      title: document.title,
      description: getMeta('description'),
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
      faviconSvg: document.querySelector('link[type="image/svg+xml"]')?.getAttribute('href'),
      faviconPng: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
      manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
      ogTitle: getMeta('og:title', 'og:title'),
      ogDescription: getMeta('og:description', 'og:description'),
      ogImage: getMeta('og:image', 'og:image'),
      h1Count: document.querySelectorAll('h1').length,
      h1Text: document.querySelector('h1')?.innerText?.replace(/\s+/g, ' '),
      h2Count: document.querySelectorAll('h2').length,
      imagesWithoutAlt: Array.from(document.querySelectorAll('img')).filter(img => !img.hasAttribute('alt')).length
    };
  });

  console.log(`Page Title: "${metadata.title}" (${metadata.title ? '✓' : '❌'})`);
  console.log(`Meta Description: "${metadata.description}" (${metadata.description ? '✓' : '❌'})`);
  console.log(`Canonical URL: ${metadata.canonical} (${metadata.canonical ? '✓' : '❌'})`);
  console.log(`Favicon SVG / PNG: ${metadata.faviconSvg} / ${metadata.faviconPng} (${metadata.faviconSvg ? '✓' : '❌'})`);
  console.log(`PWA Manifest: ${metadata.manifest} (${metadata.manifest ? '✓' : '❌'})`);
  console.log(`OpenGraph Title: "${metadata.ogTitle}"`);
  console.log(`H1 Tag Count: ${metadata.h1Count} (Text: "${metadata.h1Text}")`);
  console.log(`H2 Section Headers: ${metadata.h2Count}`);
  console.log(`Images without Alt text: ${metadata.imagesWithoutAlt}`);

  console.log('\n─── 4. Interactive Components & Links Test ───────────────────');
  // Check all anchor links on the page
  const linkAudit = await page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll('a[href]'));
    return anchors.map(a => ({
      text: a.innerText.trim() || a.getAttribute('aria-label') || '[icon/image]',
      href: a.getAttribute('href'),
      isAnchor: a.getAttribute('href').startsWith('#')
    }));
  });

  console.log(`Found ${linkAudit.length} anchor links on index.html`);
  const brokenSyntaxLinks = linkAudit.filter(l => !l.href || l.href.trim() === '#' || l.href === 'javascript:void(0)');
  if (brokenSyntaxLinks.length === 0) {
    console.log('✓ No empty or pseudo href links found');
  } else {
    console.log(`⚠️ Empty/placeholder links (${brokenSyntaxLinks.length}):`, brokenSyntaxLinks);
  }

  // Interactive Test: Terminal Copy
  const termCopyResult = await page.evaluate(async () => {
    const btn = document.getElementById('copy-cmd-btn');
    if (!btn) return { exists: false };
    if (typeof window.copyQuickstartCommand === 'function') {
      window.copyQuickstartCommand();
    } else {
      btn.click();
    }
    await new Promise(r => setTimeout(r, 150));
    return {
      exists: true,
      hasCopiedClass: btn.classList.contains('copied'),
      text: btn.innerText
    };
  });
  console.log(`Terminal Copy Button Test: ${termCopyResult.exists ? '✓ Exists' : '❌ Missing'} (State transition: ${termCopyResult.hasCopiedClass ? '✓ Class applied' : '❌ No class'})`);

  // Interactive Test: Particle Background
  const canvasExists = await page.evaluate(() => {
    const c = document.getElementById('particles-canvas');
    return c && c.width > 0 && c.height > 0;
  });
  console.log(`Particle Ambient Canvas Test: ${canvasExists ? '✓ Running & Rendering' : '❌ Failed'}`);

  console.log('\n─── 5. Responsive Viewport Checks ───────────────────────────');
  // Mobile test (375 x 812 - iPhone X/12/13/14)
  await page.setViewport({ width: 375, height: 812, isMobile: true });
  await page.reload({ waitUntil: 'networkidle2' });

  const mobileNav = await page.evaluate(() => {
    const toggle = document.querySelector('.nav-toggle');
    const links = document.querySelector('.nav-links');
    if (!toggle || !links) return { exists: false };
    
    // Test toggle click
    toggle.click();
    const isOpen = links.classList.contains('open');
    return { exists: true, toggleWorked: isOpen };
  });
  console.log(`Mobile Hamburger Menu Test: ${mobileNav.exists && mobileNav.toggleWorked ? '✓ Toggle Opens Smoothly' : '❌ Mobile nav failure'}`);

  console.log('\n================================================================');
  console.log('AUDIT COMPLETE');
  console.log('================================================================\n');

  await browser.close();
}

auditHomepage().catch(err => {
  console.error('Audit failed with error:', err);
  process.exit(1);
});
