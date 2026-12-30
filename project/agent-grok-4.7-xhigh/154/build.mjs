import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, "src");
const jsDir = path.join(src, "js");

const css = fs.readFileSync(path.join(src, "style.css"), "utf8");
const body = fs.readFileSync(path.join(src, "body.html"), "utf8");
const jsFiles = fs
  .readdirSync(jsDir)
  .filter((name) => name.endsWith(".js"))
  .sort();
const js = jsFiles
  .map((name) => fs.readFileSync(path.join(jsDir, name), "utf8"))
  .join("\n\n");

const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" href="data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><rect width='16' height='16' fill='#f6f4ef'/><path fill='#1a1814' d='M3 2h6.2c2.4 0 4 1.5 4 3.6 0 1.6-.9 2.8-2.3 3.3L14 14h-2.4L8.8 9.2H5.2V14H3V2zm2.2 1.8v3.6h3.6c1.2 0 2-.7 2-1.8s-.8-1.8-2-1.8H5.2z'/></svg>")}">
  <title>GlyphForge Type · 可变字体设计与贝塞尔字形编辑器</title>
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

const out = path.join(root, "glyphforge.html");
fs.writeFileSync(out, html, "utf8");
console.log(`built ${out} (${html.length} bytes, ${jsFiles.length} js modules)`);
