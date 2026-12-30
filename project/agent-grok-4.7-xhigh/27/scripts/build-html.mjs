import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

function readSrc(name) {
  const file = path.join(root, "src", name);
  if (!fs.existsSync(file)) return "";
  return fs.readFileSync(file, "utf8").trim();
}

function upsertScript(source, id, body) {
  const block = `<script id="${id}">\n${body}\n  </script>`;
  const re = new RegExp(`<script id="${id}">[\\s\\S]*?<\\/script>`);
  if (re.test(source)) return source.replace(re, block);
  return source.replace("</body>", `  ${block}\n</body>`);
}

let assembled = html;
const core = readSrc("attention.js");
const ui = readSrc("lab-ui.js");
if (core) assembled = upsertScript(assembled, "lab-core", core);
if (ui) assembled = upsertScript(assembled, "lab-ui", ui);

fs.writeFileSync(htmlPath, assembled);
console.log("Assembled single-file index.html");
