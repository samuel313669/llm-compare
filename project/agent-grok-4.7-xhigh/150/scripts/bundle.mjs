import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const libOrder = [
  "constants.js",
  "geometry.js",
  "occupancy.js",
  "raycast.js",
  "presets.js",
  "heap.js",
  "costmap.js",
  "astar.js",
  "planner.js",
  "sim.js",
];

function stripModule(src) {
  return src
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^export\s+\{[^}]+\};?\s*$/gm, "")
    .replace(/^export\s+/gm, "")
    .trim();
}

const parts = libOrder.map((name) => {
  const src = fs.readFileSync(path.join(root, "lib", name), "utf8");
  return `/* ---- ${name} ---- */\n${stripModule(src)}`;
});
parts.push(`/* ---- app.js ---- */\n${fs.readFileSync(path.join(root, "src", "app.js"), "utf8").trim()}`);

const bundle = parts.join("\n\n");
const template = fs.readFileSync(path.join(root, "src", "index.template.html"), "utf8");
if (!template.includes("/*__BUNDLE__*/")) {
  console.error("template missing bundle placeholder");
  process.exit(1);
}
const html = template.replace("/*__BUNDLE__*/", bundle);
fs.writeFileSync(path.join(root, "index.html"), html, "utf8");
console.log("wrote index.html (" + (html.length / 1024).toFixed(1) + " KB)");
