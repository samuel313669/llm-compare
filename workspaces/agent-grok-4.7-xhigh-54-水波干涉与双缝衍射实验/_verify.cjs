const { chromium } = require("D:/source/test-md/workspaces/agent-composer-2.5-12-多层电梯调度模拟器/node_modules/playwright");
const { writeFileSync } = require("fs");

const dir = "D:/source/test-md/workspaces/agent-grok-4.7-xhigh-54-水波干涉与双缝衍射实验";

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  const t0 = Date.now();
  await page.goto("http://127.0.0.1:18054/index.html?v=4", { waitUntil: "load", timeout: 60000 });
  const loadMs = Date.now() - t0;

  async function sample(label) {
    return page.evaluate((label) => {
      const wt = window.WaveTank;
      const W = wt.W, H = wt.H, curr = wt.curr;
      let left = 0, mid = 0, right = 0, nan = 0, maxAbs = 0;
      for (let i = 0; i < curr.length; i++) {
        const v = curr[i];
        if (!Number.isFinite(v)) nan++;
        const a = Math.abs(v);
        if (a > maxAbs) maxAbs = a;
      }
      for (let y = 16; y < H - 16; y++) {
        for (let x = 24; x < 80; x++) left += curr[y * W + x] ** 2;
        for (let x = 130; x < 220; x++) mid += curr[y * W + x] ** 2;
        for (let x = 250; x < 300; x++) right += curr[y * W + x] ** 2;
      }
      let imax = 0, peaks = 0;
      for (let y = 0; y < H; y++) if (wt.intensity[y] > imax) imax = wt.intensity[y];
      for (let y = 2; y < H - 2; y++) {
        const v = wt.intensity[y];
        if (v > wt.intensity[y - 1] && v > wt.intensity[y + 1] && v > imax * 0.4) peaks++;
      }
      return {
        label,
        preset: wt.state.preset,
        map: wt.state.map,
        time: wt.state.time,
        fps: Number(document.getElementById("fps").textContent) || wt.state.fps,
        sources: wt.state.sources.length,
        mach: wt.state.mach,
        left, mid, right, nan, maxAbs, imax, peaks
      };
    }, label);
  }

  const results = [];
  results.push(await sample("double-load"));
  await page.screenshot({ path: dir + "/verify-double.png" });
  await page.click('button[data-map="phase"]');
  await page.waitForTimeout(300);
  results.push(await sample("double-phase"));
  await page.screenshot({ path: dir + "/verify-double-phase.png" });
  await page.click('button[data-map="energy"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: dir + "/verify-double-energy.png" });

  await page.click('button[data-map="water"]');
  await page.click('button[data-preset="twosource"]');
  await page.waitForTimeout(400);
  results.push(await sample("twosource"));
  await page.screenshot({ path: dir + "/verify-twosource.png" });

  await page.click('button[data-preset="single"]');
  await page.waitForTimeout(400);
  results.push(await sample("single"));
  await page.screenshot({ path: dir + "/verify-single.png" });
  await page.click('button[data-map="phase"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: dir + "/verify-single-phase.png" });

  await page.click('button[data-map="water"]');
  await page.click('button[data-preset="doppler"]');
  await page.waitForTimeout(800);
  results.push(await sample("doppler"));
  await page.screenshot({ path: dir + "/verify-doppler.png" });
  await page.click('button[data-map="energy"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: dir + "/verify-doppler-energy.png" });

  await page.click('button[data-map="water"]');
  await page.click('button[data-preset="ellipse"]');
  await page.waitForTimeout(200);
  results.push(await sample("ellipse"));
  await page.screenshot({ path: dir + "/verify-ellipse.png" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: dir + "/verify-ellipse-later.png" });

  await page.click('button[data-preset="double"]');
  await page.click("#btnPause");
  const paused = await page.evaluate(() => window.WaveTank.state.paused);
  await page.click("#btnStep");
  await page.click("#btnClear");
  const cleared = await page.evaluate(() => {
    let e = 0;
    const c = window.WaveTank.curr;
    for (let i = 0; i < c.length; i++) e += c[i] * c[i];
    return e;
  });

  await page.waitForTimeout(1200);
  const fpsLater = await page.evaluate(() => Number(document.getElementById("fps").textContent));

  const out = { errors, loadMs, paused, cleared, fpsLater, results };
  writeFileSync(dir + "/verify-result.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
