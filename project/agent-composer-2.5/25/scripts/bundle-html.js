import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const srcDir = path.join(root, "src");

const ORDER = [
  "constants.js",
  "neural-network.js",
  "flappy-engine.js",
  "evolution.js",
  "render.js",
  "main.js",
];

function stripEsm(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, "")
    .replace(/^export\s+(class|function|const|let|var)\s/gm, "$1 ")
    .replace(/^export\s+default\s+/gm, "");
}

let bundle = ORDER.map((f) => stripEsm(fs.readFileSync(path.join(srcDir, f), "utf8")))
  .join("\n\n");

bundle += `
document.addEventListener("DOMContentLoaded", () => {
  const dom = {
    gameCanvas: document.getElementById("game"),
    labCanvas: document.getElementById("lab"),
    speed: document.getElementById("speed"),
    mutation: document.getElementById("mutation"),
    soloBtn: document.getElementById("solo"),
    humanBtn: document.getElementById("human"),
    resetBtn: document.getElementById("reset"),
    skipBtn: document.getElementById("skip"),
  };
  const app = bootstrapNeuroEvolution(dom);
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      app.flapHuman();
    }
  });
  dom.gameCanvas.addEventListener("pointerdown", () => app.flapHuman());
});
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>神经进化实验室 · Flappy Bird</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #0a0e12;
      color: #e8eef5;
      font-family: system-ui, "Segoe UI", sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px;
    }
    h1 { font-size: 1.25rem; margin-bottom: 8px; font-weight: 600; }
    .layout {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: center;
    }
    canvas {
      border-radius: 8px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.45);
      max-width: 100%;
      height: auto;
    }
    .panel {
      margin-top: 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px 20px;
      align-items: center;
      justify-content: center;
      background: #151b24;
      padding: 12px 16px;
      border-radius: 8px;
      max-width: 1020px;
    }
    label { font-size: 0.85rem; color: #9ab; display: flex; align-items: center; gap: 8px; }
    input[type="range"] { width: 120px; }
    button {
      background: #2d6cdf;
      border: none;
      color: #fff;
      padding: 8px 14px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 0.85rem;
    }
    button:hover { background: #3d7cf0; }
    button#skip { background: #c62828; }
    button#skip:hover { background: #e53935; }
  </style>
</head>
<body>
  <h1>神经进化实验室：AI 群鸟自主学会玩 Flappy Bird</h1>
  <div class="layout">
    <canvas id="game" width="480" height="640"></canvas>
    <canvas id="lab" width="520" height="640"></canvas>
  </div>
  <div class="panel">
    <label>训练倍速 <input id="speed" type="range" min="1" max="20" value="1" /> <span id="speedVal">1x</span></label>
    <label>变异率 <input id="mutation" type="range" min="5" max="40" value="15" /> %</label>
    <button type="button" id="solo">只看冠军 (Solo)</button>
    <button type="button" id="human">亲自挑战 AI</button>
    <button type="button" id="reset">重置进化</button>
    <button type="button" id="skip">极速跳过当代</button>
  </div>
  <script>
    const speedEl = document.getElementById("speed");
    const speedVal = document.getElementById("speedVal");
    speedEl.addEventListener("input", () => {
      const labels = { 1: "1x", 5: "5x", 20: "20x" };
      const v = Number(speedEl.value);
      speedVal.textContent = labels[v] || v + "x";
    });
  </script>
  <script>
${bundle}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, "index.html"), html, "utf8");
console.log("Wrote index.html (" + Buffer.byteLength(html) + " bytes)");