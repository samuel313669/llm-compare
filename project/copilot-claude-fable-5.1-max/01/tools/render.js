// Usage: node tools/render.js <input.html> <output.png> [width] [height] [timeSeconds]
// Renders an HTML file with headless Chrome and saves a screenshot.
// If the page exposes window.__rig.setTime(t), the rig is paused and posed at `timeSeconds`.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchBrowser, openPage } from './browser.js';

const [, , input, output, w = '1200', h = '700', t = '0'] = process.argv;
if (!input || !output) {
  console.error('Usage: node tools/render.js <input.html> <output.png> [width] [height] [timeSeconds]');
  process.exit(1);
}

const browser = await launchBrowser();
try {
  const { page, errors } = await openPage(browser, input, { width: Number(w), height: Number(h) });
  await page.evaluate((time) => {
    if (window.__rig?.pause) {
      window.__rig.pause();
      window.__rig.setTime(time);
    }
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = time * 1000;
    }
  }, Number(t));
  mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
  await page.screenshot({ path: output });
  if (errors.length) console.error('Page reported errors:\n' + errors.join('\n'));
  console.log(`Saved ${output} (${w}x${h}, t=${t}s)`);
} finally {
  await browser.close();
}
