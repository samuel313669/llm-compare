import { createRequire } from "module";
import { pathToFileURL } from "url";
import path from "path";

const require = createRequire("D:/source/test-md/workspaces/agent-composer-2.5-19-WebAudio合成器与鼓机/package.json");
const { chromium } = require("playwright");

const root = "D:/source/test-md/workspaces/agent-grok-4.7-xhigh-57-Git分支时间线交互演练场";
const file = pathToFileURL(path.resolve(root, "index.html")).href;
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (msg) => {
  if (msg.type() === "error" && !msg.text().includes("favicon")) errors.push(msg.text());
});

await page.goto(file, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(300);

async function typeCmd(cmd) {
  await page.fill("#cmd", cmd);
  await page.press("#cmd", "Enter");
}

await typeCmd("git merge feature");
const merge = await page.evaluate(() => {
  const repo = window.GitGraph.repo;
  const tip = repo.commits[repo.branches.main];
  return {
    parents: tip.parents.length,
    message: tip.message,
    log: document.getElementById("term-log").innerText
  };
});

await typeCmd("git tag v1");
await typeCmd("git branch -f feature HEAD~1");
await typeCmd("git branch extra");
await typeCmd("git branch -d extra");
await typeCmd("git checkout HEAD~1");
await typeCmd('git commit -m "detached work"');
const detachedCommit = await page.evaluate(() => ({
  head: window.GitGraph.repo.head,
  prompt: document.getElementById("prompt").textContent
}));
await typeCmd("git switch -c rescue");
await typeCmd("git revert HEAD");
await typeCmd("git reset --hard HEAD~1");

const cmds = await page.evaluate(() => ({
  tags: window.GitGraph.repo.tags,
  branches: window.GitGraph.repo.branches,
  head: window.GitGraph.repo.head,
  log: document.getElementById("term-log").innerText
}));

await page.evaluate(() => window.GitGraph.loadMode("sandbox"));
await page.hover(".node-g");
const tipVisible = await page.evaluate(() => document.getElementById("tip").style.display);
const beforeZoom = await page.evaluate(() => document.getElementById("viewport").getAttribute("transform"));
await page.click("#zoom-in");
const afterZoom = await page.evaluate(() => document.getElementById("viewport").getAttribute("transform"));

await page.click("button:text('提交')");
await page.fill("#dialog-input", "button commit");
await page.click("#dialog-ok");
const afterButton = await page.evaluate(() => window.GitGraph.repo.commits[window.GitGraph.repo.branches.main].message);

await page.screenshot({ path: root + "/verify-sandbox.png" });
await page.evaluate(() => window.GitGraph.loadMode("sandbox"));
await page.evaluate(() => window.GitGraph.execute("git merge feature"));
await page.screenshot({ path: root + "/verify-merge.png" });

await browser.close();
console.log(JSON.stringify({
  errors,
  merge,
  detachedCommit,
  cmds,
  tipVisible,
  zoomChanged: beforeZoom !== afterZoom,
  afterButton
}, null, 2));
