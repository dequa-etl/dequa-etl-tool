import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const logoDir = path.join(rootDir, 'Dequa-Logo');

async function generatePngLogos() {
  const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const svgPath = path.join(logoDir, 'dequa-mark.svg');
  const svgContent = fs.readFileSync(svgPath, 'utf8');

  // 1. Transparent 512x512 PNG
  const page = await browser.newPage();
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 2 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;background:transparent;display:flex;align-items:center;justify-content:center;height:100vh;width:100vw;">
        ${svgContent.replace('width="512" height="512"', 'width="440" height="440"')}
      </body>
    </html>
  `);
  const png512 = path.join(logoDir, 'dequa-mark-512.png');
  await page.screenshot({ path: png512, omitBackground: true });
  console.log(`✓ Saved: ${png512}`);

  // 2. Transparent High-Res 1024x1024 PNG
  await page.setViewport({ width: 1024, height: 1024, deviceScaleFactor: 2 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;background:transparent;display:flex;align-items:center;justify-content:center;height:100vh;width:100vw;">
        ${svgContent.replace('width="512" height="512"', 'width="880" height="880"')}
      </body>
    </html>
  `);
  const png1024 = path.join(logoDir, 'dequa-mark-1024.png');
  await page.screenshot({ path: png1024, omitBackground: true });
  console.log(`✓ Saved: ${png1024}`);

  // 3. GitHub Organization Avatar (Dark Theme - 512x512 with sleek dark background)
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 2 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body {
            margin: 0;
            padding: 0;
            background: linear-gradient(135deg, #0d1117 0%, #161b22 100%);
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            width: 100vw;
          }
        </style>
      </head>
      <body>
        ${svgContent.replace('width="512" height="512"', 'width="340" height="340"')}
      </body>
    </html>
  `);
  const avatarDark = path.join(logoDir, 'dequa-avatar-dark.png');
  await page.screenshot({ path: avatarDark });
  console.log(`✓ Saved: ${avatarDark}`);

  // 4. GitHub Organization Avatar (Light Theme - 512x512)
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            width: 100vw;
          }
        </style>
      </head>
      <body>
        ${svgContent.replace('width="512" height="512"', 'width="340" height="340"')}
      </body>
    </html>
  `);
  const avatarLight = path.join(logoDir, 'dequa-avatar-light.png');
  await page.screenshot({ path: avatarLight });
  console.log(`✓ Saved: ${avatarLight}`);

  await browser.close();
  console.log('\nAll PNG logos generated successfully!');
}

generatePngLogos().catch(err => {
  console.error(err);
  process.exit(1);
});
