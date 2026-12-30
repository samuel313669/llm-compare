import { chromium } from "file:///D:/source/test-md/workspaces/agent-composer-2.5-06-落沙物理沙盒/node_modules/playwright/index.mjs";
import { createServer } from "http";
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const art = join(__dirname, "artifacts");
mkdirSync(art, { recursive: true });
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
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});

await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: "load" });
await page.waitForTimeout(800);

const boot = await page.evaluate(() => {
  const A = window.SnakeAIArena;
  return {
    hasArena: !!A,
    title: document.title,
    live: A && A.games.L ? {
      algo: A.games.L.algo,
      apples: A.games.L.apples,
      steps: A.games.L.steps,
      status: A.games.L.status,
      len: A.games.L.snake.length,
      paused: A.ui.paused,
      speed: A.ui.speed,
      mode: A.ui.mode
    } : null
  };
});

await page.screenshot({ path: join(art, "verify-boot.png") });

const report = await page.evaluate(() => {
  const A = window.SnakeAIArena;
  const cycles = [[12,10],[20,16],[24,18],[10,12],[16,20],[8,8],[7,8],[9,6],[5,5],[4,4],[6,9]].map(([W,H]) => ({
    W, H, ok: A.validateCycle(W, H)
  }));
  const seeds = [1, 128320, 42, 99, 7];
  const grids = [[12,10],[20,16],[24,18]];
  const algos = ["greedy","safeastar","hamilton","shortcut"];
  const results = [];
  for (const [W,H] of grids) {
    for (const algo of algos) {
      const maxSteps = algo === "hamilton" ? W*H*W*H + 80 : (algo === "shortcut" ? W*H*120 : W*H*50);
      for (const seed of seeds) {
        const t0 = performance.now();
        const r = A.runSilent(algo, W, H, seed, maxSteps);
        r.ms = Math.round(performance.now() - t0);
        results.push(r);
      }
    }
  }
  const summary = {};
  for (const r of results) {
    const k = r.algo + "@" + r.W + "x" + r.H;
    if (!summary[k]) summary[k] = { wins:0, deaths:0, unfinished:0, avgApples:0, avgSteps:0, avgSpa:0, n:0, maxMs:0 };
    const s = summary[k];
    s.n++;
    if (r.won) s.wins++;
    else if (r.dead) s.deaths++;
    else s.unfinished++;
    s.avgApples += r.apples;
    s.avgSteps += r.steps;
    s.avgSpa += r.spa || 0;
    s.maxMs = Math.max(s.maxMs, r.ms);
  }
  for (const k of Object.keys(summary)) {
    const s = summary[k];
    s.avgApples = +(s.avgApples/s.n).toFixed(1);
    s.avgSteps = +(s.avgSteps/s.n).toFixed(1);
    s.avgSpa = +(s.avgSpa/s.n).toFixed(2);
  }
  return {
    cycles,
    summary,
    fails: results.filter(r => (r.algo === "hamilton" || r.algo === "shortcut") && !r.won),
    greedyWins: results.filter(r => r.algo === "greedy" && r.won).length,
    safeWins: results.filter(r => r.algo === "safeastar" && r.won).length
  };
});

await page.click("text=哈密顿底图");
await page.waitForTimeout(200);
await page.screenshot({ path: join(art, "verify-ham.png") });

await page.click("text=双屏同种子竞技");
await page.waitForTimeout(400);
await page.screenshot({ path: join(art, "verify-dual.png") });

await page.click("text=单屏透明大脑");
await page.selectOption("#algoL", "greedy");
await page.click("text=重新开局");
await page.click("text=Turbo");
await page.waitForTimeout(2500);
await page.screenshot({ path: join(art, "verify-greedy.png") });
const greedyLive = await page.evaluate(() => ({
  dead: window.SnakeAIArena.games.L.dead,
  won: window.SnakeAIArena.games.L.won,
  apples: window.SnakeAIArena.games.L.apples,
  steps: window.SnakeAIArena.games.L.steps,
  status: window.SnakeAIArena.games.L.status
}));

await page.selectOption("#algoL", "shortcut");
await page.click("text=12×10");
await page.click("text=Turbo");
await page.waitForTimeout(4000);
await page.screenshot({ path: join(art, "verify-win.png") });
const shortcutLive = await page.evaluate(() => ({
  dead: window.SnakeAIArena.games.L.dead,
  won: window.SnakeAIArena.games.L.won,
  apples: window.SnakeAIArena.games.L.apples,
  steps: window.SnakeAIArena.games.L.steps,
  len: window.SnakeAIArena.games.L.snake.length,
  N: window.SnakeAIArena.games.L.N,
  status: window.SnakeAIArena.games.L.status,
  banner: document.getElementById("banner").className
}));

const out = { boot, errors, report, greedyLive, shortcutLive };
const hamShortFails = report.fails.length > 0;
const cyclesOk = report.cycles.every((c) => {
  const canCycle = c.W % 2 === 0 || c.H % 2 === 0;
  return canCycle ? c.ok : !c.ok;
});
let exitCode = 0;
if (errors.length || !boot.hasArena || hamShortFails || !cyclesOk) exitCode = 2;
if (!shortcutLive.won && shortcutLive.len < 120) exitCode = 3;

writeFileSync(join(art, "verify-report.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ boot, errors: errors.length, hamShortFails, cyclesOk, greedyLive, shortcutLive }, null, 2));

await browser.close();
server.close();
process.exit(exitCode);