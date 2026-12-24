/* Draws the app icons from the mascot. Run: node tests/make-icons.cjs (needs Playwright) */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const { mascot } = await import('../js/mascot.js');
  const browser = await chromium.launch();
  for (const size of [180, 192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>body{margin:0;height:100vh;background:#0d0d0d;display:grid;place-items:center}svg{width:80%;height:80%}.shadow{display:none}</style>${mascot('happy')}`);
    await page.screenshot({ path: path.join(__dirname, `../icons/icon-${size}.png`) });
    await page.close();
  }
  await browser.close();
})();
