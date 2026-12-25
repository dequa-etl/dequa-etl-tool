const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'app_screenshots');
const DARK_DIR = path.join(OUTPUT_DIR, 'dark_mode');
const LIGHT_DIR = path.join(OUTPUT_DIR, 'light_mode');

[OUTPUT_DIR, DARK_DIR, LIGHT_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const TABS = [
  { id: 'dashboard', name: '01_dashboard_reconciliation' },
  { id: 'pipelines', name: '02_pipeline_studio_wizard' },
  { id: 'visual-canvas', name: '03_visual_dag_canvas' },
  { id: 'connections', name: '04_data_connections' },
  { id: 'catalog', name: '05_data_catalog' },
  { id: 'lineage', name: '06_data_lineage' },
  { id: 'column-lineage', name: '07_column_blast_radius' },
  { id: 'incidents', name: '08_incident_board_rca' },
  { id: 'metrics', name: '09_metrics_observability' },
  { id: 'data-sla', name: '10_data_sla_scorecard' },
  { id: 'finops', name: '11_finops_cloud_spend' },
  { id: 'orchestration', name: '12_orchestration_manager' },
  { id: 'playground', name: '13_ai_chat_playground' },
  { id: 'access-control', name: '14_abac_security_studio' },
  { id: 'pii-governance', name: '15_pii_governance_studio' },
  { id: 'streaming', name: '16_streaming_dlq_manager' },
  { id: 'history', name: '17_validation_history' },
  { id: 'health', name: '18_system_health' }
];

async function captureAllRealScreens() {
  console.log('🚀 Starting Exact App Screenshot Capture...');

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-web-security',
      '--window-size=1920,1080'
    ]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

  // 1. Capture Login Screen first in both themes
  console.log('📸 1/3: Capturing Login Screen (Dark & Light)...');
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1200));

  // Login Dark
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(DARK_DIR, '00_login_dark.png') });

  // Login Light
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: path.join(LIGHT_DIR, '00_login_light.png') });
  console.log('  -> Login screenshots saved.');

  // 2. Perform Authentic Login
  console.log('\n🔐 2/3: Logging in with super@dequa.com...');
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', 'super@dequa.com');
  await page.type('input[type="password"]', 'password');
  await page.click('button[type="submit"]');

  // Wait for login to complete and dashboard layout to mount
  await page.waitForFunction(() => {
    return !document.querySelector('input[type="password"]') && document.querySelector('header, aside');
  }, { timeout: 20000 });

  await new Promise(r => setTimeout(r, 2000));

  // Dismiss onboarding tour, cookie preferences, and license banner
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    localStorage.setItem('dequa_onboarded', 'true');
    localStorage.setItem('dequa_tour_completed', 'true');
    localStorage.setItem('dequa_cookie_consent', 'accepted');
    
    // Click Accept Cookies if visible
    const cookieBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Accept Cookies'));
    if (cookieBtn) cookieBtn.click();

    // Close any tour modal or license banner
    const closeBtns = document.querySelectorAll('button:has(.lucide-x), [aria-label="Close"], button.absolute.top-4.right-4');
    closeBtns.forEach(b => b.click());
  });

  await new Promise(r => setTimeout(r, 1200));

  // 3. Loop through all authenticated tabs and capture both Light and Dark mode
  console.log('\n📸 3/3: Capturing Authenticated Pages (Light & Dark)...');

  for (const tab of TABS) {
    console.log(`\nCapturing tab: ${tab.name} (#tab=${tab.id})...`);

    // Navigate to the tab via hash
    await page.evaluate((tabId) => {
      window.location.hash = `#tab=${tabId}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }, tab.id);

    // Wait for chunk download and API data to render
    await new Promise(r => setTimeout(r, 2200));

    // Ensure any popover is dismissed
    await page.keyboard.press('Escape');

    // --- LIGHT MODE CAPTURE ---
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('dequa_theme', 'light');
    });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({ path: path.join(LIGHT_DIR, `${tab.name}_light.png`) });
    console.log(`  -> Saved light_mode/${tab.name}_light.png`);

    // --- DARK MODE CAPTURE ---
    await page.evaluate(() => {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('dequa_theme', 'dark');
    });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({ path: path.join(DARK_DIR, `${tab.name}_dark.png`) });
    console.log(`  -> Saved dark_mode/${tab.name}_dark.png`);
  }

  await browser.close();
  console.log('\n🎉 ALL REAL APPLICATION SCREENSHOTS CAPTURED SUCCESSFULLY!');
}

captureAllRealScreens().catch(e => {
  console.error('Fatal error capturing screenshots:', e);
  process.exit(1);
});
