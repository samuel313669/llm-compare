const { chromium } = require('D:/source/test-md/workspaces/agent-composer-2.5-69-经典视觉错觉互动揭秘实验室/node_modules/playwright');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '_shots');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  const res = await page.goto('http://127.0.0.1:18669/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(200);

  await page.locator('#canvas-adelson').screenshot({ path: path.join(outDir, '01-adelson-canvas.png') });
  await page.locator('#adelson-bridge').fill('100');
  await page.locator('#canvas-adelson').screenshot({ path: path.join(outDir, '01-adelson-bridge-canvas.png') });
  await page.click('#adelson-reveal');
  await page.locator('#canvas-adelson').screenshot({ path: path.join(outDir, '01-adelson-fade-canvas.png') });

  const sampleAB = await page.evaluate(() => {
    const c = document.getElementById('canvas-adelson');
    const ctx = c.getContext('2d');
    function pix(col, row) {
      const x = 90 + col * 46 + 8;
      const y = 28 + row * 46 + 8;
      const d = ctx.getImageData(x, y, 1, 1).data;
      return [d[0], d[1], d[2]];
    }
    return { A: pix(2, 5), B: pix(6, 2), readout: document.getElementById('adelson-readout').textContent };
  });

  await page.click('.nav-btn[data-exhibit="2"]');
  await page.locator('#canvas-cafe').screenshot({ path: path.join(outDir, '02-cafe-canvas.png') });

  await page.click('.nav-btn[data-exhibit="4"]');
  await page.locator('#canvas-muller').screenshot({ path: path.join(outDir, '04-muller-canvas.png') });
  const fins = await page.evaluate(() => {
    const c = document.getElementById('canvas-muller');
    const ctx = c.getContext('2d');
    const x0 = (c.width - 200) / 2;
    function dark(x, y) {
      const d = ctx.getImageData(x, y, 1, 1).data;
      return d[0] < 80;
    }
    return {
      topLeftOut: dark(Math.round(x0 - 18), 88 - 12),
      topLeftIn: dark(Math.round(x0 + 18), 88 - 12),
      botLeftOut: dark(Math.round(x0 - 18), 196 - 12),
      botLeftIn: dark(Math.round(x0 + 18), 196 - 12)
    };
  });

  await page.click('.nav-btn[data-exhibit="6"]');
  await page.locator('#canvas-motion').screenshot({ path: path.join(outDir, '06-snakes-canvas.png') });
  await page.click('#motion-mode');
  await page.waitForTimeout(180);
  await page.locator('#canvas-motion').screenshot({ path: path.join(outDir, '06-lilac-canvas.png') });

  const report = { status: res.status(), errors, sampleAB, fins };
  fs.writeFileSync(path.join(outDir, 'report2.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
