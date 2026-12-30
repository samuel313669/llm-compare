import { chromium } from "file:///D:/source/test-md/agent-composer-2.5-22-WebGL彩色流体烟雾模拟/node_modules/playwright/index.mjs";
import { createServer } from "http";
import { readFileSync } from "fs";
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
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e));
page.on("crash", () => console.log("CRASH"));
page.on("close", () => console.log("CLOSE"));
await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: "load" });
console.log("loaded", await page.title());
const boot = await page.evaluate(() => ({
  has: !!window.SnakeAIArena,
  steps: window.SnakeAIArena.games.L.steps,
  status: window.SnakeAIArena.games.L.status
}));
console.log("boot", boot);

for (const algo of ["greedy", "safeastar", "hamilton", "shortcut"]) {
  const t0 = Date.now();
  try {
    const r = await page.evaluate((algo) => {
      return window.SnakeAIArena.runSilent(algo, 12, 10, 128320, 20000);
    }, algo);
    console.log(algo, r, "ms", Date.now() - t0);
  } catch (err) {
    console.log(algo, "FAIL", String(err), "ms", Date.now() - t0);
    break;
  }
}

await browser.close();
server.close();
