import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let engine = readFileSync(join(root, "lib", "engine.js"), "utf8");
engine = engine
  .replace(/^export const/gm, "const")
  .replace(/^export function/gm, "function");

let html = readFileSync(join(root, "index.html"), "utf8");
const importBlock = /import \{[\s\S]*?\} from "\.\/lib\/engine\.js";\s*/;
html = html.replace(importBlock, "");
html = html.replace('<script type="module">', `<script>\n${engine}\n`);
html = html.replace("</script>", "</script>");

writeFileSync(join(root, "SilkMandala.html"), html, "utf8");
console.log("Wrote SilkMandala.html", html.length, "chars");