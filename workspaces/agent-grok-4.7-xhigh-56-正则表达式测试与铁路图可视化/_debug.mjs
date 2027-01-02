import { chromium } from "file:///D:/source/test-md/workspaces/agent-composer-2.5-43-SVG蒸汽机车与蝴蝶/node_modules/playwright/index.mjs";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
await page.goto("http://127.0.0.1:18080/index.html", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(300);

const pwd = await page.evaluate(() => {
  document.querySelector('.chip[data-id="password"]').click();
  const pattern = document.getElementById("regexInput").value;
  const text = document.getElementById("testInput").value;
  const flags = [...document.querySelectorAll('.flag[aria-pressed="true"]')].map((b) => b.dataset.flag).join("");
  const re = new RegExp(pattern, flags);
  const hits = [];
  let m;
  while ((m = re.exec(text))) hits.push(m[0]);
  return { pattern, flags, text, hits, meta: document.getElementById("matchMeta").textContent };
});
console.log("PASSWORD", JSON.stringify(pwd, null, 2));

await page.click('.chip[data-id="url"]');
await page.waitForTimeout(200);
const boxes = await page.evaluate(() => {
  const groups = [...document.querySelectorAll("#railSvg .gbox")].map((r) => {
    const b = r.getBBox();
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  });
  const texts = [...document.querySelectorAll("#railSvg text")].map((t) => {
    const b = t.getBBox();
    return { t: t.textContent, x: b.x, y: b.y, w: b.width, h: b.height };
  });
  return { groups, texts: texts.filter((t) => /local|Group #2|h$|t$/.test(t.t) || t.t.length === 1).slice(0, 30) };
});
console.log("BOXES", JSON.stringify(boxes, null, 2));
await browser.close();
