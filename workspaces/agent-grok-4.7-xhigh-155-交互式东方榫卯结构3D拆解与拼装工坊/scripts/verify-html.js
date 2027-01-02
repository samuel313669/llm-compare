import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JOINT_IDS, WOOD_IDS } from "../src/constants.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

const checks = [
  ["importmap three 0.170.0", /three@0\.170\.0\/build\/three\.module\.js/.test(html)],
  ["OrbitControls", /OrbitControls\.js/.test(html)],
  ["inspection API", /window\.__mortiseCraft/.test(html)],
  ["no TODO placeholders", !/\bTODO\b/i.test(html)],
  ["explode slider", /id="explode-slider"/.test(html)],
  ["x-ray toggle", /id="btn-xray"/.test(html)],
  ["puzzle mode", /id="btn-mode-puzzle"/.test(html)],
  ["ich card", /id="ich-details"/.test(html)],
  ["hint button", /id="btn-hint"/.test(html)],
  ["auto assemble", /id="btn-auto-explode"/.test(html)],
  ["guide toggle", /id="btn-guides"/.test(html)],
  ["no external models", !/(?:src|href|url)\s*[=:(]\s*['"][^'"]+\.(glb|obj|hdr|png|jpe?g|webp|woff2?)/i.test(html) && !/['"][^'"]+\.(glb|obj|hdr)['"]/i.test(html)],
];

for (const id of JOINT_IDS) {
  checks.push([`joint ${id}`, html.includes(`"${id}"`) || html.includes(`'${id}'`)]);
}
for (const w of WOOD_IDS) {
  checks.push([`wood ${w}`, html.includes(w)]);
}

let failed = 0;
for (const [name, ok] of checks) {
  if (!ok) {
    console.error("FAIL:", name);
    failed++;
  }
}

if (html.length < 80000) {
  console.error("FAIL: index.html too small", html.length);
  failed++;
}

if (failed) process.exit(1);
console.log(`verify-html OK (${Math.round(html.length / 1024)} KB, ${checks.length} checks)`);
