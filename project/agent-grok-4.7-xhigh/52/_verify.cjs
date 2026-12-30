const { chromium } = require("D:/source/test-md/workspaces/agent-composer-2.5-19-WebAudio合成器与鼓机/node_modules/playwright");
const fs = require("fs");

const outDir = "D:/source/test-md/workspaces/agent-grok-4.7-xhigh-52-2D光学射线追踪与棱镜色散";

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("http://127.0.0.1:18000/index.html", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(300);

  const boot = await page.evaluate(() => {
    const lab = window.RayOpticsLab;
    if (!lab) return { missing: true };
    return {
      test: lab.physicsSelfTest(),
      segs: lab.getSegmentCount(),
      preset: lab.state.preset,
      lightMode: lab.state.lightMode,
      elements: lab.state.elements.map((e) => e.type),
      colors: [...new Set(lab.state.segments.map((s) => s.color.join(",")))],
      size: [lab.state.width, lab.state.height],
    };
  });

  await page.screenshot({ path: `${outDir}/shot-newton.png` });

  const presets = ["lens", "fiber", "periscope", "rgb"];
  const presetInfo = {};
  for (const name of presets) {
    await page.click(`[data-preset="${name}"]`);
    await page.waitForTimeout(150);
    presetInfo[name] = await page.evaluate(() => ({
      segs: window.RayOpticsLab.getSegmentCount(),
      elements: window.RayOpticsLab.state.elements.map((e) => e.type),
      colors: [...new Set(window.RayOpticsLab.state.segments.map((s) => s.color.join(",")))],
    }));
    await page.screenshot({ path: `${outDir}/shot-${name}.png` });
  }

  await page.click('[data-preset="newton"]');
  await page.click("#toggle-anno");
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${outDir}/shot-anno.png` });

  await page.click('[data-add="convex-lens"]');
  await page.waitForTimeout(80);
  const afterAdd = await page.evaluate(() => window.RayOpticsLab.state.elements.map((e) => e.type));

  const canvas = await page.locator("#lab").boundingBox();
  await page.mouse.click(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.5);
  await page.mouse.move(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width * 0.55, canvas.y + canvas.height * 0.55, { steps: 8 });
  await page.mouse.up();
  const afterDrag = await page.evaluate(() => {
    const sel = window.RayOpticsLab.state.elements.find((e) => e.id === window.RayOpticsLab.state.selectedId);
    return sel ? { type: sel.type, x: Math.round(sel.x), y: Math.round(sel.y) } : null;
  });

  await page.keyboard.press("Delete");
  const afterDelete = await page.evaluate(() => window.RayOpticsLab.state.elements.map((e) => e.type));

  await page.click('[data-mode="white"]');
  await page.click('[data-add="point"]');
  await page.waitForTimeout(80);
  const pointSegs = await page.evaluate(() => window.RayOpticsLab.getSegmentCount());

  await page.click("#btn-clear");
  await page.click('[data-mode="mono"]');
  await page.click('[data-add="parallel"]');
  await page.click('[data-add="concave-lens"]');
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${outDir}/shot-concave-lens.png` });
  const concaveSegs = await page.evaluate(() => window.RayOpticsLab.getSegmentCount());

  await page.click("#btn-clear");
  await page.click('[data-add="laser"]');
  await page.click('[data-add="concave-mirror"]');
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${outDir}/shot-concave-mirror.png` });

  await page.click("#btn-clear");
  await page.click('[data-add="laser"]');
  await page.click('[data-add="convex-mirror"]');
  await page.waitForTimeout(80);
  await page.screenshot({ path: `${outDir}/shot-convex-mirror.png` });

  await page.click('[data-preset="lens"]');
  const lensFocus = await page.evaluate(() => {
    const segs = window.RayOpticsLab.state.segments;
    const lens = window.RayOpticsLab.state.elements.find((e) => e.type === "convex-lens");
    const after = segs.filter((s) => s.a.x > lens.x + 20);
    const ys = after.map((s) => s.b.y);
    return { count: after.length, ySpread: ys.length ? Math.max(...ys) - Math.min(...ys) : null, lensX: lens.x };
  });

  const report = { errors, boot, presetInfo, afterAdd, afterDrag, afterDelete, pointSegs, concaveSegs, lensFocus };
  fs.writeFileSync(`${outDir}/verify-report.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
