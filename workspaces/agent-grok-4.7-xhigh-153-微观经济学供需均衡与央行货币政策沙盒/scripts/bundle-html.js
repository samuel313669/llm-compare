import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const ORDER = [
  "constants.js",
  "utils.js",
  "micro.js",
  "macro.js",
  "render-micro.js",
  "render-flow.js",
  "render-charts.js",
  "app-ui.js",
  "main.js",
];

function stripEsm(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^export\s+\{[\s\S]*?\}\s+from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, "")
    .replace(/^export\s+(class|function|const|let|var)\s/gm, "$1 ")
    .replace(/^export\s+default\s+/gm, "");
}

const bundle = ORDER.map((f) => `/* ${f} */\n${stripEsm(fs.readFileSync(path.join(root, "src", f), "utf8"))}`).join(
  "\n\n"
);

const css = fs.readFileSync(path.join(root, "assets", "lab.css"), "utf8");
const body = fs.readFileSync(path.join(root, "assets", "body.html"), "utf8");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%231e3a8a'/><path d='M6 24L26 8' stroke='%2393c5fd' stroke-width='2.4' stroke-linecap='round'/><path d='M6 8L26 24' stroke='%23fca5a5' stroke-width='2.4' stroke-linecap='round'/><circle cx='16' cy='16' r='3' fill='%23ffffff'/></svg>" />
  <title>MacroEcon Sim · 微观经济学供需均衡与央行货币政策沙盒</title>
  <style>
${css}
  </style>
</head>
<body>
${body}
<script>
${bundle}
bootstrapMacroEconSim(document);
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, "index.html"), html, "utf8");
console.log("Wrote index.html (" + Math.round(html.length / 1024) + " KB)");
