import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PRESET_KEYS, BG_LINEN } from "../src/constants.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

const checks = [
  ["linen background token", html.includes(BG_LINEN)],
  ["inspection API", /window\.__LOOMWEAVER__/.test(html)],
  ["no external script assets", !/<script[^>]+src=["']https?:/i.test(html)],
  ["no TODO placeholders", !/\bTODO\b/i.test(html)],
  ["draft quadrant canvas", /id="draft-canvas"/.test(html)],
  ["fabric stage canvas", /id="fabric-canvas"/.test(html)],
  ["shuttle play control", /id="btn-shuttle-play"/.test(html)],
  ["export tile PNG", /id="btn-export-tile"/.test(html)],
  ["export spec SVG", /id="btn-export-svg"/.test(html)],
  ["export JSON", /id="btn-export-json"/.test(html)],
  ["float safety toggle", /浮长安全/.test(html)],
  ["mirror brush", /镜像对称/.test(html)],
];

for (const key of PRESET_KEYS) {
  checks.push([`preset label ${key}`, html.includes(`'${key}'`) || html.includes(`"${key}"`)]);
}

let failed = 0;
for (const [name, ok] of checks) {
  if (!ok) {
    console.error("FAIL:", name);
    failed++;
  }
}

if (failed) {
  process.exit(1);
}
console.log(`verify-html OK (${Math.round(html.length / 1024)} KB, ${checks.length} checks)`);