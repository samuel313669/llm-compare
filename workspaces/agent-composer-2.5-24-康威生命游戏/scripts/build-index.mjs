import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

const modules = [
  "lib/rle.js",
  "lib/life-core.js",
  "lib/patterns.js",
  "lib/life-render.js",
];

function stripImportsExports(src) {
  return src
    .replace(/^import\s+.+?from\s+['"].+?['"];?\s*$/gm, "")
    .replace(/^export\s+/gm, "");
}

const bundled = modules
  .map((f) => stripImportsExports(fs.readFileSync(path.join(root, f), "utf8")))
  .join("\n");

const appSrc = fs
  .readFileSync(path.join(root, "lib/app.js"), "utf8")
  .replace(/^import\s+.+?from\s+['"].+?['"];?\s*$/gm, "")
  .replace(/^export\s+function\s+initApp/, "function initApp")
  .replace(
    /if \(typeof document !== "undefined"\) \{[\s\S]*$/,
    'document.addEventListener("DOMContentLoaded", () => initApp());'
  );

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>康威生命游戏 · 交互实验室</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; height: 100%; background: #06080c; color: #c8d6e5; font-family: "Segoe UI", system-ui, sans-serif; }
    .app { display: flex; flex-direction: column; height: 100%; }
    .toolbar {
      display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center;
      padding: 10px 14px; background: linear-gradient(180deg, #121820, #0c1016);
      border-bottom: 1px solid #1e2a38; box-shadow: 0 4px 24px rgba(0,0,0,.35);
    }
    .toolbar button, .toolbar select {
      background: #1a2430; border: 1px solid #2d3d52; color: #e8f4ff;
      padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 13px;
    }
    .toolbar button:hover { border-color: #3ee9d6; color: #3ee9d6; }
    .toolbar label { font-size: 12px; color: #8aa0b8; display: flex; align-items: center; gap: 6px; }
    .stat { font-variant-numeric: tabular-nums; color: #3ee9d6; font-size: 13px; margin-left: auto; }
    .stat span { color: #8aa0b8; margin-right: 4px; }
    .canvas-wrap { flex: 1; position: relative; overflow: hidden; }
    #world { display: block; width: 100%; height: 100%; cursor: crosshair; }
    .hint { font-size: 11px; color: #5c7088; padding: 4px 14px 8px; }
  </style>
</head>
<body>
  <div class="app">
    <motion class="toolbar">
      <button type="button" id="btnPlay">播放</button>
      <button type="button" id="btnStep">单步</button>
      <button type="button" id="btnRandom">随机</button>
      <button type="button" id="btnClear">清空</button>
      <label>速度 <input type="range" id="speed" min="1" max="60" value="15" /> <span id="speedLabel">15 代/秒</span></label>
      <label><input type="checkbox" id="wrapToggle" checked /> 环面边界</label>
      <label><input type="checkbox" id="ageHeatToggle" checked /> 年龄染色</label>
      <select id="stampSelect" title="印章图样"></select>
      <button type="button" id="btnStamp">印章到视野中心</button>
      <div class="stat"><span>代数</span><strong id="genStat">0</strong> · <span>存活</span><strong id="popStat">0</strong></div>
    </motion>
    <div class="canvas-wrap"><canvas id="world"></canvas></div>
    <p class="hint">左键绘制 · 右键擦除 · Shift+点击或「印章」放置图样 · 滚轮缩放 · 空格/中键/Alt+拖曳平移</p>
  </div>
  <script type="module">
${bundled}
${appSrc}
  </script>
</body>
</html>`;

fs.writeFileSync(path.join(root, "index.html"), html.replace("<motion", "<div").replace("</motion>", "</div>"));
console.log("Wrote index.html");