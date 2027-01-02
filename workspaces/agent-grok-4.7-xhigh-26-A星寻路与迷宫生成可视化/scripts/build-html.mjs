import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

function readSrc(name) {
  return fs.readFileSync(path.join(root, "src", name), "utf8").trim();
}

function extractCore(source) {
  const match = source.match(/<script id="lab-core">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("index.html is missing lab-core");
  return match[1].trim();
}

const core = extractCore(html);
const algorithms = readSrc("algorithms.js");
const mazes = readSrc("mazes.js");
const logic = readSrc("lab-logic.js");
const ui = readSrc("lab-ui.js");

const assembled = html.replace(
  /<script id="lab-core">[\s\S]*<\/script>\s*(<script id="lab-ui">[\s\S]*?<\/script>)?/m,
  [
    `<script id="lab-core">\n${core}\n  </script>`,
    `<script id="lab-algorithms">\n${algorithms}\n  </script>`,
    `<script id="lab-mazes">\n${mazes}\n  </script>`,
    `<script id="lab-logic">\n${logic}\n  </script>`,
    `<script id="lab-ui">\n${ui}\n  </script>`,
  ].join("\n\n  ")
);

if (assembled === html && !html.includes('id="lab-algorithms"')) {
  throw new Error("Failed to assemble scripts into index.html");
}

fs.writeFileSync(htmlPath, assembled);
console.log("Assembled single-file index.html");
