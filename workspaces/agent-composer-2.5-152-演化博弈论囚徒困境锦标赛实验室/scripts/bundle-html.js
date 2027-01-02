import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const srcDir = path.join(root, "src");

const ORDER = [
  "constants.js",
  "prng.js",
  "payoff.js",
  "strategies.js",
  "match.js",
  "tournament.js",
  "evolution.js",
  "badges.js",
  "charts.js",
  "main.js",
];

function stripEsm(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, "")
    .replace(/^export\s+(class|function|const|let|var)\s/gm, "$1 ")
    .replace(/^export\s+default\s+/gm, "");
}

const bundle = ORDER.map((f) =>
  stripEsm(fs.readFileSync(path.join(srcDir, f), "utf8"))
).join("\n\n");

const css = fs.readFileSync(path.join(root, "assets", "lab.css"), "utf8");

const body = fs.readFileSync(path.join(root, "assets", "body.html"), "utf8");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GameTheory Lab · 演化博弈论囚徒困境锦标赛实验室</title>
  <style>${css}</style>
</head>
<body>
${body}
<script>
${bundle}
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, "index.html"), html, "utf8");
console.log("Wrote index.html (" + Math.round(html.length / 1024) + " KB)");