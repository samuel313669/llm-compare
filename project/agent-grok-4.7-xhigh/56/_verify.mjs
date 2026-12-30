import { chromium } from "file:///D:/source/test-md/workspaces/agent-composer-2.5-43-SVG蒸汽机车与蝴蝶/node_modules/playwright/index.mjs";
import fs from "node:fs";
import path from "node:path";

const outDir = "D:/source/test-md/workspaces/agent-grok-4.7-xhigh-56-正则表达式测试与铁路图可视化/_verify";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push("console: " + msg.text());
});

await page.goto("http://127.0.0.1:18080/index.html", { waitUntil: "domcontentloaded", timeout: 20000 });
await page.waitForTimeout(400);

const initial = await page.evaluate(() => {
  const svg = document.getElementById("railSvg");
  const nodes = svg.querySelectorAll(".rr-node").length;
  const marks = document.querySelectorAll("#backdrop mark").length;
  const matches = document.querySelectorAll(".match-card").length;
  const explains = document.querySelectorAll(".explain-item").length;
  const groups = [...svg.querySelectorAll("text")].map((t) => t.textContent).filter((t) => /Group #/.test(t));
  return {
    title: document.title,
    pattern: document.getElementById("regexInput").value,
    flags: [...document.querySelectorAll(".flag")].map((b) => b.dataset.flag + ":" + b.getAttribute("aria-pressed")),
    matchMeta: document.getElementById("matchMeta").textContent,
    status: document.getElementById("statusLeft").textContent,
    err: document.getElementById("errBar").textContent,
    errShown: document.getElementById("errBar").classList.contains("show"),
    nodes,
    marks,
    matches,
    explains,
    groups,
    svgChildren: svg.childNodes.length,
    presets: [...document.querySelectorAll(".chip")].map((c) => c.textContent),
    textLen: document.getElementById("testInput").value.length
  };
});

await page.screenshot({ path: path.join(outDir, "01-initial.png"), fullPage: true });
const rail = await page.locator("#railStage").screenshot({ path: path.join(outDir, "02-rail.png") });

// invalid regex
await page.fill("#regexInput", "(abc");
await page.waitForTimeout(150);
const invalid = await page.evaluate(() => ({
  err: document.getElementById("errBar").textContent,
  shown: document.getElementById("errBar").classList.contains("show"),
  invalid: document.getElementById("regexWrap").classList.contains("invalid")
}));
await page.screenshot({ path: path.join(outDir, "03-invalid.png"), fullPage: false });

// restore URL preset then ISO named groups
await page.click('.chip[data-id="iso"]');
await page.waitForTimeout(200);
const iso = await page.evaluate(() => ({
  pattern: document.getElementById("regexInput").value,
  matchMeta: document.getElementById("matchMeta").textContent,
  firstCard: document.querySelector(".match-card")?.innerText || "",
  groups: [...document.querySelectorAll("#railSvg text")].map((t) => t.textContent).filter((t) => /Group|year|month/.test(t)),
  explains: document.querySelectorAll(".explain-item").length
}));
await page.screenshot({ path: path.join(outDir, "04-iso.png"), fullPage: true });

// replace tab
await page.click('.tab[data-tab="replace"]');
await page.waitForTimeout(100);
const replace = await page.evaluate(() => document.getElementById("replaceOut").value);
await page.screenshot({ path: path.join(outDir, "05-replace.png"), fullPage: false });

// password lookahead
await page.click('.chip[data-id="password"]');
await page.waitForTimeout(200);
const password = await page.evaluate(() => ({
  matchMeta: document.getElementById("matchMeta").textContent,
  cards: [...document.querySelectorAll(".match-card")].map((c) => c.innerText.split("\n")[0] + " " + (c.innerText.match(/全文[\s\S]*?(?=索引)/) || [""])[0]),
  err: document.getElementById("errBar").textContent
}));

// email
await page.click('.chip[data-id="email"]');
await page.waitForTimeout(150);
const email = await page.evaluate(() => document.getElementById("matchMeta").textContent);

// phone
await page.click('.chip[data-id="phone"]');
await page.waitForTimeout(150);
const phone = await page.evaluate(() => document.getElementById("matchMeta").textContent);

// html
await page.click('.chip[data-id="html"]');
await page.waitForTimeout(150);
const html = await page.evaluate(() => ({
  matchMeta: document.getElementById("matchMeta").textContent,
  marks: document.querySelectorAll("#backdrop mark").length
}));
await page.locator("#railStage").screenshot({ path: path.join(outDir, "06-html-rail.png") });

// hover explain
await page.click('.chip[data-id="url"]');
await page.waitForTimeout(150);
await page.hover(".explain-item");
await page.waitForTimeout(80);
const hover = await page.evaluate(() => ({
  linked: document.querySelectorAll("#regexHl .linked").length,
  hot: document.querySelectorAll("#railSvg .rr-node.hot").length,
  active: document.querySelectorAll(".explain-item.active").length
}));

// hover match
const markBox = await page.locator("#backdrop mark").first().boundingBox();
await page.mouse.move(markBox.x + Math.min(12, markBox.width / 2), markBox.y + markBox.height / 2);
await page.waitForTimeout(120);
const tip = await page.evaluate(() => ({
  show: document.getElementById("tooltip").classList.contains("show"),
  text: document.getElementById("tooltip").innerText
}));

// flags toggle
await page.click('.flag[data-flag="g"]');
const afterFlag = await page.evaluate(() => document.getElementById("matchMeta").textContent);
await page.click('.flag[data-flag="g"]');

// railroad node count after url
const railInfo = await page.evaluate(() => {
  const svg = document.getElementById("railSvg");
  const paths = svg.querySelectorAll("path").length;
  const rects = svg.querySelectorAll("rect.box, rect.gbox").length;
  const texts = [...svg.querySelectorAll("text")].map((t) => t.textContent);
  return { paths, rects, texts: texts.slice(0, 40), nodeCount: svg.querySelectorAll(".rr-node").length };
});

const report = { errors, initial, invalid, iso, replace, password, email, phone, html, hover, tip, afterFlag, railInfo };
fs.writeFileSync(path.join(outDir, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
