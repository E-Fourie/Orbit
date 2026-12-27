// Draws icons/icon.svg at every size the extension and Raycast need. Needs Playwright: node tools/make-icons.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
(async () => {
  const browser = await chromium.launch(), svg = fs.readFileSync(path.join(root, 'icons/icon.svg'), 'utf8');
  for (const [size, file] of [[16, 'icons/16.png'], [32, 'icons/32.png'], [48, 'icons/48.png'], [128, 'icons/128.png'], [512, 'raycast/extension/assets/icon.png']]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: path.join(root, file), omitBackground: true });
  }
  // The Mac app icon has a clear margin round it, like every other icon in the Dock
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
  await page.setContent(`<style>body{margin:0}svg{display:block;position:absolute;inset:100px;width:824px;height:824px;filter:drop-shadow(0 10px 12px rgba(0,0,0,.3))}</style>${svg}`);
  await page.screenshot({ path: path.join(root, 'icons/app.png'), omitBackground: true });
  await browser.close();
})();
