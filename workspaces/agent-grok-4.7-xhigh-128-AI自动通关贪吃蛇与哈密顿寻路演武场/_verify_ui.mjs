import { chromium } from "file:///D:/source/test-md/agent-composer-2.5-22-WebGL彩色流体烟雾模拟/node_modules/playwright/index.mjs";
import { createServer } from "http";
import { readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dirname, "index.html"));
const server = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { port } = server.address();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: "load" });
await page.waitForTimeout(300);

const layout = await page.evaluate(() => {
  const wrap = document.querySelector("#cvL").parentElement.getBoundingClientRect();
  const cv = document.querySelector("#cvL").getBoundingClientRect();
  const side = document.querySelector(".side").getBoundingClientRect();
  return {
    wrap: { w: wrap.width, h: wrap.height },
    canvas: { w: cv.width, h: cv.height },
    side: { w: side.width, h: side.height, scroll: document.querySelector(".side").scrollHeight },
    inner: { w: innerWidth, h: innerHeight }
  };
});

await page.click("text=双屏同种子竞技");
await page.waitForTimeout(500);
const dual = await page.evaluate(() => {
  const L = window.SnakeAIArena.games.L;
  const R = window.SnakeAIArena.games.R;
  const wrapL = document.querySelector("#cvL").parentElement.getBoundingClientRect();
  const wrapR = document.querySelector("#cvR").parentElement.getBoundingClientRect();
  return {
    sameSeed: L.seed === R.seed,
    samePermHead: JSON.stringify(L.perm.slice(0, 8)) === JSON.stringify(R.perm.slice(0, 8)),
    appleL: L.apple,
    appleR: R.apple,
    applesMatch: L.apple && R.apple && L.apple.x === R.apple.x && L.apple.y === R.apple.y,
    algoL: L.algo,
    algoR: R.algo,
    wrapL: { w: wrapL.width, h: wrapL.height },
    wrapR: { w: wrapR.width, h: wrapR.height },
    stepsL: L.steps,
    stepsR: R.steps
  };
});
await page.screenshot({ path: join(__dirname, "verify-dual2.png") });

await page.click("text=单屏透明大脑");
await page.click("#pauseBtn");
const pausedSteps = await page.evaluate(() => window.SnakeAIArena.games.L.steps);
await page.waitForTimeout(400);
const pausedSteps2 = await page.evaluate(() => window.SnakeAIArena.games.L.steps);
await page.click("#stepBtn");
const afterStep = await page.evaluate(() => window.SnakeAIArena.games.L.steps);

await page.click("#manualBtn");
await page.keyboard.press("ArrowUp");
await page.click("#stepBtn");
const manual = await page.evaluate(() => ({
  manual: window.SnakeAIArena.ui.manual,
  dir: window.SnakeAIArena.games.L.dir,
  status: window.SnakeAIArena.games.L.status,
  steps: window.SnakeAIArena.games.L.steps
}));

await page.click("#restartBtn");
await page.selectOption("#algoL", "hamilton");
await page.waitForTimeout(200);
const hot = await page.evaluate(() => ({
  algo: window.SnakeAIArena.games.L.algo,
  status: window.SnakeAIArena.games.L.status
}));

await page.click("text=12×10");
await page.selectOption("#algoL", "safeastar");
await page.click("#restartBtn");
await page.click("text=Turbo");
await page.waitForTimeout(3500);
const safe = await page.evaluate(() => ({
  algo: window.SnakeAIArena.games.L.algo,
  apples: window.SnakeAIArena.games.L.apples,
  dead: window.SnakeAIArena.games.L.dead,
  won: window.SnakeAIArena.games.L.won,
  steps: window.SnakeAIArena.games.L.steps,
  safety: window.SnakeAIArena.games.L.safetyChecks,
  status: window.SnakeAIArena.games.L.status
}));
await page.screenshot({ path: join(__dirname, "verify-safe.png") });

const out = {
  errors,
  layout,
  dual,
  pause: { pausedSteps, pausedSteps2, stayed: pausedSteps === pausedSteps2, afterStep, stepped: afterStep === pausedSteps2 + 1 },
  manual,
  hot,
  safe
};
writeFileSync(join(__dirname, "verify-ui.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
server.close();
