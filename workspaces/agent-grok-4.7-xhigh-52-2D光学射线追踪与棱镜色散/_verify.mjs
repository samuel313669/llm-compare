import { chromium } from "file:///D:/source/test-md/workspaces/agent-composer-2.5-19-WebAudio%E5%90%88%E6%88%90%E5%99%A8%E4%B8%8E%E9%BC%93%E6%9C%BA/node_modules/playwright/index.js";
import fs from "fs";

const outDir = "D:/source/test-md/workspaces/agent-grok-4.7-xhigh-52-2D光学射线追踪与棱镜色散";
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

const report = { errors, boot, presetInfo, afterAdd, afterDrag, afterDelete, pointSegs };
fs.writeFileSync(`${outDir}/verify-report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
