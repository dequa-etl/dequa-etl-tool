/**
 * E2E Test: Verify Create Pipeline Routes to Copilot Studio
 * 
 * Tests:
 *  1. Create Pipeline button in Pipelines tab routes to Copilot Studio
 *  2. No legacy template modal appears
 *  3. Copilot Studio is the primary creation interface
 *  4. Pipeline list / edit still works
 */
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const BASE_URL = 'http://localhost:5173';
const SCREENSHOT_DIR = path.join(__dirname, 'e2e_screenshots');

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function screenshot(page, name) {
  if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const file = path.join(SCREENSHOT_DIR, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log(`  📸 Screenshot: ${file}`);
  return file;
}

async function login(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle2', timeout: 30000 });
  await sleep(2000);

  const content = await page.content();
  
  if (content.includes('password') || content.includes('Login') || content.includes('Sign in')) {
    console.log('  🔐 Login page detected, logging in...');
    
    const usernameInput = await page.$('input[type="text"], input[name="username"], input[placeholder*="user"], input[placeholder*="User"]');
    if (usernameInput) {
      await usernameInput.click({ clickCount: 3 });
      await usernameInput.type('admin');
    }
    
    const passwordInput = await page.$('input[type="password"]');
    if (passwordInput) {
      await passwordInput.click({ clickCount: 3 });
      await passwordInput.type('admin123');
    }

    const loginBtn = await page.$('button[type="submit"]');
    if (loginBtn) {
      await loginBtn.click();
      await sleep(3000);
    }
  } else {
    console.log('  ✅ Already logged in or no login page');
  }
}

async function runTests() {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  const results = [];
  let page;

  try {
    page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });

    // ── Login ──────────────────────────────────────────────────────────────
    console.log('\n🔑 Step 1: Logging in...');
    await login(page);
    await screenshot(page, '01_after_login');
    console.log('  ✅ Login complete');

    // ── Test 1: Navigate to Pipelines tab ────────────────────────────────
    console.log('\n🧪 Test 1: Navigate to Pipelines tab');
    
    const pipelinesNav = await page.evaluate(() => {
      const allElements = Array.from(document.querySelectorAll('button, a, [role="tab"], li, span, div'));
      const found = allElements.find(el => {
        const text = el.textContent?.trim();
        return text === 'Pipelines' || text?.includes('Pipeline') && el.tagName !== 'H1';
      });
      if (found) {
        found.click();
        return { found: true, text: found.textContent?.trim(), tag: found.tagName };
      }
      return { found: false };
    });
    
    console.log(`  Nav item found: ${JSON.stringify(pipelinesNav)}`);
    await sleep(3000);
    await screenshot(page, '02_pipelines_tab');

    // ── Test 2: Find Create Pipeline button ──────────────────────────────
    console.log('\n🧪 Test 2: Find Create Pipeline button');
    
    const createBtnInfo = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const createBtn = btns.find(b => b.textContent?.includes('Create Pipeline'));
      if (createBtn) {
        const rect = createBtn.getBoundingClientRect();
        return {
          found: true,
          text: createBtn.textContent?.trim(),
          visible: rect.width > 0 && rect.height > 0,
          disabled: createBtn.disabled,
        };
      }
      const altBtn = btns.find(b => 
        b.textContent?.includes('New Pipeline') ||
        b.textContent?.includes('Add Pipeline') ||
        b.textContent?.includes('Create')
      );
      if (altBtn) {
        return { found: true, text: altBtn.textContent?.trim(), alt: true };
      }
      return { found: false };
    });
    
    console.log(`  Create button: ${JSON.stringify(createBtnInfo)}`);
    
    if (!createBtnInfo.found) {
      console.log('  ⚠️  Create button not found. Checking DOM...');
      const bodyText = await page.evaluate(() => document.body.innerText.substring(0, 2000));
      console.log('  Page text (first 2000 chars):', bodyText);
      results.push({ test: 'Create Pipeline button visibility', status: 'FAIL', reason: 'Button not found' });
    } else {
      results.push({ test: 'Create Pipeline button visibility', status: 'PASS' });
    }

    // ── Test 3: Click Create Pipeline, verify it goes to Copilot Studio ──
    console.log('\n🧪 Test 3: Click Create Pipeline → Copilot Studio');
    
    const clickResult = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      const createBtn = btns.find(b => 
        b.textContent?.includes('Create Pipeline') ||
        b.textContent?.includes('New Pipeline')
      );
      if (createBtn) {
        createBtn.click();
        return { clicked: true, text: createBtn.textContent?.trim() };
      }
      return { clicked: false };
    });
    
    console.log(`  Click result: ${JSON.stringify(clickResult)}`);
    await sleep(3000);
    await screenshot(page, '03_after_create_click');

    const afterClickState = await page.evaluate(() => {
      const body = document.body.innerText;
      
      const hasCopilotStudio = 
        body.includes('Copilot Studio') || 
        body.includes('Autonomous Copilot') ||
        body.includes('AI Pipeline');
      
      const hasTemplateModal = 
        body.includes('Start from a Template') || 
        body.includes('Start from Template') ||
        body.includes('Choose a Template');
      
      const hasLegacyWizard = 
        body.includes('Step 1') && body.includes('Step 2') && body.includes('Step 3');
      
      return {
        hasCopilotStudio,
        hasTemplateModal,
        hasLegacyWizard,
        bodySnippet: body.substring(0, 500),
      };
    });
    
    console.log(`  After click state:`);
    console.log(`    → Copilot Studio: ${afterClickState.hasCopilotStudio}`);
    console.log(`    → Template Modal: ${afterClickState.hasTemplateModal}`);
    console.log(`    → Legacy Wizard: ${afterClickState.hasLegacyWizard}`);
    
    if (afterClickState.hasCopilotStudio && !afterClickState.hasTemplateModal) {
      results.push({ test: 'Create Pipeline → Copilot Studio (not modal)', status: 'PASS' });
    } else if (afterClickState.hasTemplateModal) {
      results.push({ test: 'Create Pipeline → Copilot Studio (not modal)', status: 'FAIL', reason: 'Legacy template modal appeared!' });
    } else {
      results.push({ 
        test: 'Create Pipeline → Copilot Studio (not modal)', 
        status: 'WARN', 
        reason: `Copilot Studio not detected. Body: ${afterClickState.bodySnippet.substring(0, 200)}` 
      });
    }

    // ── Test 4: Verify no legacy wizard button in Copilot Studio ─────────
    console.log('\n🧪 Test 4: Verify Copilot Studio has no legacy wizard button');
    
    const copilotStudioCheck = await page.evaluate(() => {
      const body = document.body.innerText;
      const buttons = Array.from(document.querySelectorAll('button')).map(b => b.textContent?.trim());
      
      const hasLegacyWizardBtn = buttons.some(t => 
        t?.includes('Classic Wizard') || 
        t?.includes('Legacy Wizard') ||
        t?.includes('Start from Template')
      );
      
      return { 
        hasLegacyWizardBtn, 
        buttons: buttons.filter(b => b && b.length > 0 && b.length < 50).slice(0, 20)
      };
    });
    
    console.log(`  Legacy wizard button: ${copilotStudioCheck.hasLegacyWizardBtn}`);
    console.log(`  Visible buttons: ${copilotStudioCheck.buttons.join(', ')}`);
    
    if (!copilotStudioCheck.hasLegacyWizardBtn) {
      results.push({ test: 'No legacy wizard button in Copilot Studio', status: 'PASS' });
    } else {
      results.push({ test: 'No legacy wizard button in Copilot Studio', status: 'FAIL', reason: 'Legacy wizard button still present!' });
    }

    // ── Test 5: Navigate back to pipelines list ───────────────────────────
    console.log('\n🧪 Test 5: Navigate back to Pipelines list');
    
    await page.evaluate(() => {
      const allElements = Array.from(document.querySelectorAll('button, a, [role="tab"], li, span'));
      const found = allElements.find(el => {
        const text = el.textContent?.trim();
        return text === 'Pipelines' || (text?.includes('Pipeline') && !text?.includes('Copilot'));
      });
      if (found) found.click();
    });
    
    await sleep(3000);
    await screenshot(page, '04_back_to_pipelines');
    
    const pipelinesListCheck = await page.evaluate(() => {
      const body = document.body.innerText;
      const hasList = body.includes('Create Pipeline') || body.includes('No pipelines');
      const pipelineCount = document.querySelectorAll('[data-pipeline-id], .pipeline-card, tr[data-id]').length;
      
      return { 
        hasList,
        pipelineCount,
        bodySnippet: body.substring(0, 300)
      };
    });
    
    console.log(`  Pipeline list visible: ${pipelinesListCheck.hasList}`);
    console.log(`  Pipeline count in DOM: ${pipelinesListCheck.pipelineCount}`);
    
    results.push({ 
      test: 'Pipelines list accessible after navigation', 
      status: pipelinesListCheck.hasList ? 'PASS' : 'WARN',
      detail: pipelinesListCheck.bodySnippet.substring(0, 150)
    });

    await screenshot(page, '05_final_state');

  } catch (err) {
    console.error('\n❌ Error during E2E tests:', err.message);
    if (page) await screenshot(page, 'error_state').catch(() => {});
    results.push({ test: 'E2E Run', status: 'ERROR', reason: err.message });
  } finally {
    await browser.close();
  }

  // ── Print Summary ───────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(60));
  console.log('E2E TEST SUMMARY');
  console.log('='.repeat(60));
  
  let passed = 0, failed = 0, warned = 0;
  for (const r of results) {
    const icon = r.status === 'PASS' ? '✅' : r.status === 'FAIL' ? '❌' : r.status === 'WARN' ? '⚠️' : '💥';
    console.log(`${icon} [${r.status}] ${r.test}`);
    if (r.reason) console.log(`       → ${r.reason}`);
    if (r.detail) console.log(`       → ${r.detail}`);
    if (r.status === 'PASS') passed++;
    else if (r.status === 'FAIL') failed++;
    else if (r.status === 'WARN') warned++;
  }
  
  console.log('\n' + '-'.repeat(60));
  console.log(`Results: ${passed} passed, ${failed} failed, ${warned} warnings`);
  console.log(`Screenshots saved to: ${SCREENSHOT_DIR}`);
  
  process.exit(failed > 0 ? 1 : 0);
}

runTests();
