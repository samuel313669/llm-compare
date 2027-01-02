import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const files = [
  "src/wave-engine.js",
  "src/wave-renderer.js",
  "src/presets.js",
  "src/wave-app.js",
];

function stripExportsImports(src) {
  return src
    .replace(/^export\s+class\b/gm, "class")
    .replace(/^export\s+function\b/gm, "function")
    .replace(/^export\s+const\b/gm, "const")
    .replace(/^export\s+\{[^}]+\};?\s*$/gm, "")
    .replace(/import\s+\{[\s\S]*?\}\s+from\s+['"][^'"]+['"];?/g, "")
    .replace(/import\s+.+?\s+from\s+['"][^'"]+['"];?/g, "");
}

let bundle = files
  .map((f) => stripExportsImports(fs.readFileSync(path.join(root, f), "utf8")))
  .join("\n\n");

bundle += `
document.addEventListener("DOMContentLoaded", () => {
  const mount = document.getElementById("app");
  createWaveTankApp(mount);
});
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>WaveTank Lab — 水波干涉与双缝衍射实验台</title>
</head>
<body>
<div id="app"></div>
<script type="module">
${bundle}
</script>
</body>
</html>
`;

const out = path.join(root, "wave-tank-lab.html");
fs.writeFileSync(out, html, "utf8");
console.log("Wrote", out, "(" + (html.length / 1024).toFixed(1) + " KB)");