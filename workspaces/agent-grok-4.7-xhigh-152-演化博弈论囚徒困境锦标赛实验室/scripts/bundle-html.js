import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const jsFiles = [
  "src/prng.js",
  "src/constants.js",
  "src/payoff.js",
  "src/strategies.js",
  "src/match.js",
  "src/tournament.js",
  "src/evolution.js",
  "src/badges.js",
  "src/charts.js",
  "src/main.js",
];

function stripModuleSyntax(source) {
  return source
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^\s*export\s+\{[\s\S]*?\};?\s*$/gm, "")
    .replace(/^export\s+/gm, "");
}

const css = fs.readFileSync(path.join(root, "assets/lab.css"), "utf8");
const body = fs.readFileSync(path.join(root, "assets/body.html"), "utf8");
const js = jsFiles
  .map((rel) => `/* ${rel} */\n${stripModuleSyntax(fs.readFileSync(path.join(root, rel), "utf8"))}`)
  .join("\n\n");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%231f2933'/><circle cx='12' cy='16' r='6' fill='%230f766e'/><circle cx='20' cy='16' r='6' fill='%23c2410c'/></svg>" />
  <title>GameTheory Lab · 演化博弈论囚徒困境锦标赛实验室</title>
  <style>
${css}
  </style>
</head>
<body>
${body}
  <script>
${js}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, "index.html"), html, "utf8");
console.log(`bundled index.html (${html.length} chars)`);
