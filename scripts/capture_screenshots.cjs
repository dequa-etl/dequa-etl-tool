const path = require('path');
const puppeteer = require(path.resolve(__dirname, '../frontend/node_modules/puppeteer-core'));
const fs = require('fs');
const http = require('http');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUTPUT_DIR = path.join(__dirname, 'app_screenshots');
const DARK_DIR = path.join(OUTPUT_DIR, 'dark_mode');
const LIGHT_DIR = path.join(OUTPUT_DIR, 'light_mode');

[OUTPUT_DIR, DARK_DIR, LIGHT_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const TABS = [
  { id: 'dashboard', name: '01_dashboard' },
  { id: 'pipelines', name: '02_pipeline_studio' },
  { id: 'visual-canvas', name: '03_visual_canvas' },
  { id: 'connections', name: '04_data_connections' },
  { id: 'catalog', name: '05_data_catalog' },
  { id: 'lineage', name: '06_data_lineage' },
  { id: 'column-lineage', name: '07_column_blast_radius' },
  { id: 'incidents', name: '08_incident_board' },
  { id: 'playground', name: '09_ai_copilot' },
  { id: 'access-control', name: '10_abac_security' },
  { id: 'pii-governance', name: '11_pii_governance' },
  { id: 'metrics', name: '12_metrics_observability' },
  { id: 'finops', name: '13_finops_spend' },
  { id: 'orchestration', name: '14_orchestration' },
  { id: 'lakehouse', name: '15_lakehouse' },
  { id: 'cdc', name: '16_cdc_manager' },
  { id: 'health', name: '17_system_health' }
];

// Helper to get JWT token from backend
function getAuthToken() {
  return new Promise((resolve, reject) => {
    const postData = 'username=admin%40dequa.com&password=password';
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/v1/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.access_token);
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function run() {
  console.log('🚀 Starting Automated Screenshot Capture for Dequa ETL Tool...');
  let token = null;
  try {
    token = await getAuthToken();
    console.log('✅ Obtained JWT auth token for admin@dequa.com');
  } catch (e) {
    console.warn('⚠️ Could not obtain JWT token from port 3000, proceeding with mock auth session:', e.message);
    token = 'mock_jwt_token_for_preview';
  }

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

  // 1. Capture Login Screen (Before setting auth)
  console.log('\n📸 Capturing Login Screen...');
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle2', timeout: 30000 });
  await page.waitForTimeout ? page.waitForTimeout(1500) : new Promise(r => setTimeout(r, 1500));

  // Login Dark
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('dequa_theme', 'dark');
  });
  await new Promise(r => setTimeout(r, 800));
  await page.screenshot({ path: path.join(DARK_DIR, '00_login_dark.png'), fullPage: true });

  // Login Light
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.setItem('dequa_theme', 'light');
  });
  await new Promise(r => setTimeout(r, 800));
  await page.screenshot({ path: path.join(LIGHT_DIR, '00_login_light.png'), fullPage: true });
  console.log('  -> Captured 00_login in Dark & Light mode');

  // 2. Inject Authentication Session into localStorage
  await page.evaluate((jwt) => {
    localStorage.setItem('dequa_token', jwt);
    localStorage.setItem('dequa_user', JSON.stringify({
      id: 2,
      email: 'admin@dequa.com',
      full_name: 'Admin User',
      role: 'tenant_admin',
      tenant_id: 1,
      is_active: true
    }));
    localStorage.setItem('dequa_cookie_consent', 'accepted');
  }, token);

  // 3. Loop through all pages and capture in Dark and Light mode
  for (const tab of TABS) {
    console.log(`\n📸 Capturing: ${tab.name} (#tab=${tab.id})...`);
    const url = `http://localhost:5173/#tab=${tab.id}`;
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
    await new Promise(r => setTimeout(r, 2000)); // wait for dynamic chunk & data loading

    // Dark Mode Capture
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('dequa_theme', 'dark');
    });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({ path: path.join(DARK_DIR, `${tab.name}_dark.png`), fullPage: false });
    console.log(`  -> Saved dark/${tab.name}_dark.png`);

    // Light Mode Capture
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('dequa_theme', 'light');
    });
    await new Promise(r => setTimeout(r, 800));
    await page.screenshot({ path: path.join(LIGHT_DIR, `${tab.name}_light.png`), fullPage: false });
    console.log(`  -> Saved light/${tab.name}_light.png`);
  }

  await browser.close();
  console.log('\n🎉 ALL SCREENSHOTS CAPTURED SUCCESSFULLY!');
  console.log(`📁 Saved to: ${OUTPUT_DIR}`);
}

run().catch(err => {
  console.error('❌ Error during capture:', err);
  process.exit(1);
});
