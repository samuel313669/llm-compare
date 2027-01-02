import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const files = [
  "lib/rng.mjs",
  "lib/tiles.mjs",
  "lib/connectivity.mjs",
  "lib/dungeon-gen.mjs",
  "lib/fov.mjs",
  "lib/lighting.mjs",
  "lib/pathfind.mjs",
  "lib/elements.mjs",
  "lib/enemies.mjs",
  "lib/items.mjs",
  "lib/combat.mjs",
  "lib/game-engine.mjs",
  "src/client/audio.js",
  "src/client/render.js",
  "src/client/main.js",
];

function stripModule(code) {
  let src = code.replace(/^\uFEFF/, "");
  src = src.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, "");
  src = src.replace(/^export\s*\{[^}]*\}\s*;?\s*$/gm, "");
  src = src.replace(/^export\s+default\s+/gm, "");
  src = src.replace(/^export\s+/gm, "");
  return src.trim() + "\n";
}

const css = fs.readFileSync(path.join(root, "src/client/styles.css"), "utf8");
const js = files
  .map((rel) => `/* ---- ${rel} ---- */\n${stripModule(fs.readFileSync(path.join(root, rel), "utf8"))}`)
  .join("\n");

let html = fs.readFileSync(path.join(root, "src/client/index.template.html"), "utf8");
html = html.replace("/*__CSS__*/", css);
html = html.replace("/*__JS__*/", `(() => {\n${js}\n})();`);

const out = path.join(root, "index.html");
fs.writeFileSync(out, html);
console.log(`built ${out} (${html.length} bytes)`);
