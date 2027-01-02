import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const srcDir = path.join(root, "src");

const ORDER = [
  "constants.js",
  "prng.js",
  "shapes.js",
  "bag.js",
  "tetris-engine.js",
  "ai-evaluator.js",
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

let bundle = ORDER.map((f) => stripEsm(fs.readFileSync(path.join(srcDir, f), "utf8"))).join("\n\n");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TetriEvo AI · 俄罗斯方块基因进化竞技场</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #060a12;
      color: #e4edf8;
      font-family: "Segoe UI", "Microsoft YaHei", system-ui, sans-serif;
      min-height: 100vh;
    }
    .mono { font-family: "Cascadia Mono", Consolas, monospace; font-variant-numeric: tabular-nums; }
  header {
      padding: 12px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 1px solid rgba(80,120,200,0.2);
      background: linear-gradient(180deg, #0c1424, #080c14);
    }
    h1 { font-size: 1.1rem; font-weight: 700; letter-spacing: 0.04em; }
    h1 span { color: #4fc3f7; }
    .tabs { display: flex; gap: 6px; }
    .tabs button {
      border: 1px solid rgba(90,130,200,0.35);
      background: rgba(12,20,36,0.9);
      color: #9fb4d0;
      padding: 8px 14px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 0.82rem;
    }
    .tabs button.active {
      color: #fff;
      border-color: #4fc3f7;
      box-shadow: 0 0 16px rgba(79,195,247,0.25);
    }
    main { padding: 14px 18px 24px; max-width: 1400px; margin: 0 auto; }
    .hidden { display: none !important; }
    .panel-master {
      display: grid;
      grid-template-columns: minmax(260px, 1fr) minmax(200px, 280px);
      gap: 16px;
      align-items: start;
    }
    @media (min-width: 960px) {
      .panel-master { grid-template-columns: 280px 1fr 300px; }
    }
    .card {
      background: #0e1628;
      border: 1px solid rgba(70,110,180,0.22);
      border-radius: 10px;
      padding: 12px;
    }
    .card h2 {
      font-size: 0.72rem;
      letter-spacing: 0.14em;
      color: #6f8fb8;
      margin-bottom: 8px;
    }
    canvas { display: block; max-width: 100%; border-radius: 6px; }
    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.78rem; }
    .stats div { background: rgba(8,12,22,0.8); padding: 6px 8px; border-radius: 6px; }
    .stats b { display: block; font-size: 1.05rem; color: #fff; margin-top: 2px; }
    .mini-row { display: flex; gap: 6px; margin-top: 8px; }
    .weights label {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.75rem;
      margin: 8px 0;
      color: #8fa8c8;
    }
    .weights input[type=range] { flex: 1; }
    .weights .actions { display: flex; gap: 8px; margin-top: 10px; }
    .weights button {
      flex: 1;
      padding: 8px;
      border-radius: 6px;
      border: 1px solid rgba(80,120,200,0.4);
      background: #1a2848;
      color: #dce8ff;
      cursor: pointer;
      font-size: 0.75rem;
    }
    .panel-evolution .grid9 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .evo-cell {
      cursor: pointer;
      border: 1px solid transparent;
      border-radius: 8px;
      padding: 4px;
      transition: border-color 0.15s;
    }
    .evo-cell:hover { border-color: rgba(79,195,247,0.5); }
    .evo-meta { font-size: 0.65rem; color: #7a92b0; margin-top: 4px; display: flex; justify-content: space-between; }
    .panel-versus { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .toolbar {
      margin-top: 12px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      font-size: 0.8rem;
      color: #8fa8c8;
    }
    select { background: #121c32; color: #e4edf8; border: 1px solid rgba(80,120,200,0.4); padding: 4px 8px; border-radius: 4px; }
  </style>
</head>
<body>
  <header>
    <h1><span>TetriEvo</span> AI · 基因权重进化竞技场</h1>
    <nav class="tabs" id="tabs">
      <button type="button" data-mode="master" class="active">单盘大师透视</button>
      <button type="button" data-mode="evolution">9 盘进化竞技场</button>
      <button type="button" data-mode="versus">人机同台</button>
    </nav>
  </header>
  <main>
    <section class="panel-master" data-panel="master">
      <div class="side">
        <div class="card"><h2>HOLD · C</h2><canvas id="hold" width="96" height="72"></canvas></div>
        <div class="card" style="margin-top:10px"><h2>NEXT ×3</h2>
          <div class="mini-row">
            <canvas class="next" width="72" height="56"></canvas>
            <canvas class="next" width="72" height="56"></canvas>
            <canvas class="next" width="72" height="56"></canvas>
          </div>
        </div>
        <div class="card stats" style="margin-top:10px">
          <div>得分<b class="mono" id="score">000000</b></div>
          <div>消行<b class="mono" id="lines">0000</b></div>
          <div>等级<b class="mono" id="level">01</b></div>
          <div>Combo<b class="mono" id="combo">0</b></div>
          <div>Tetris率<b class="mono" id="tetris">0%</b></div>
          <div>PPS<b class="mono" id="pps">0.0</b></div>
          <div style="grid-column:1/-1">历史最高<b class="mono" id="best">000000</b></div>
        </div>
      </div>
      <div class="card" style="justify-self:center">
        <canvas id="master" width="240" height="480"></canvas>
        <div class="toolbar">
          <label>速度 <select id="speed"><option value="1">1x</option><option value="10">10x</option><option value="100">100x</option></select></label>
        </div>
      </div>
      <div class="side">
        <div class="card weights">
          <h2>启发式权重滑块</h2>
          <label>高度惩罚 <span class="mono" id="wl-height">0</span><input type="range" id="w-height" min="-2" max="2" step="0.01" /></label>
          <label>消行奖励 <span class="mono" id="wl-lines">0</span><input type="range" id="w-lines" min="-2" max="2" step="0.01" /></label>
          <label>空洞重罚 <span class="mono" id="wl-holes">0</span><input type="range" id="w-holes" min="-2" max="2" step="0.01" /></label>
          <label>凹凸惩罚 <span class="mono" id="wl-bumpiness">0</span><input type="range" id="w-bumpiness" min="-2" max="2" step="0.01" /></label>
          <div class="actions">
            <button type="button" id="resetWeights">冠军默认</button>
            <button type="button" id="randomWeights">随机打乱</button>
          </div>
        </div>
        <div class="card" style="margin-top:10px"><h2>最优落点特征贡献</h2><canvas id="features" width="280" height="160"></canvas></div>
      </div>
    </section>
    <section class="panel-evolution hidden" data-panel="evolution">
      <motionless class="toolbar" style="margin-bottom:10px">
        <label><input type="checkbox" id="evoTurbo" /> Turbo 加速进化</label>
        <span>第 <b class="mono" id="evoGen">1</b> 代</span>
        <button type="button" id="loadGenome" style="padding:6px 12px;border-radius:6px;border:1px solid #4fc3f7;background:#142238;color:#cfe8ff;cursor:pointer">装载选中基因到大师模式</button>
        <span id="evoDetail" class="mono" style="font-size:0.72rem"></span>
      </motionless>
      <div class="grid9" id="evoGrid"></div>
      <div class="card" style="margin-top:12px"><h2>进化曲线</h2><canvas id="evoChart" width="900" height="140"></canvas></div>
    </section>
    <section class="panel-versus hidden" data-panel="versus">
      <p style="font-size:0.8rem;color:#8fa8c8;margin-bottom:10px">方向键移动 · ↑/X 顺时针 · Z 逆时针 · 空格硬降 · C Hold · 与冠军 AI 共用同一 7-Bag 序列</p>
      <div class="panel-versus">
        <div class="card"><h2>玩家</h2><canvas id="human" width="180" height="360"></canvas>
          <div class="stats" style="margin-top:8px">
            <div>得分<b class="mono" id="humanscore">0</b></div><div>消行<b class="mono" id="humanlines">0</b></div>
            <div>等级<b class="mono" id="humanlevel">1</b></div><div>Combo<b class="mono" id="humancombo">0</b></div>
          </div>
        </div>
        <div class="card"><h2>冠军 AI</h2><canvas id="ai" width="180" height="360"></canvas>
          <div class="stats" style="margin-top:8px">
            <div>得分<b class="mono" id="aiscore">0</b></div><div>消行<b class="mono" id="ailines">0</b></div>
            <div>等级<b class="mono" id="ailevel">1</b></div><div>Combo<b class="mono" id="aicombo">0</b></div>
          </div>
        </div>
      </div>
    </section>
  </main>
  <script>
${bundle}

document.addEventListener("DOMContentLoaded", () => {
  const nextCanvases = [...document.querySelectorAll(".next")];
  const evoGrid = document.getElementById("evoGrid");
  const evoBoards = [];
  const evoMetas = [];
  const evoBars = [];
  const evoBoardWraps = [];
  for (let i = 0; i < 9; i++) {
    const wrap = document.createElement("div");
    wrap.className = "evo-cell card";
    wrap.innerHTML = '<canvas width="80" height="160"></canvas><canvas class="bar" width="80" height="10" style="margin-top:4px"></canvas><div class="evo-meta"><span>#' + (i+1) + '</span><span data-alive></span></div><div class="evo-meta mono"><span data-score></span><span data-lines></span> 行</div>';
    evoGrid.appendChild(wrap);
    evoBoardWraps.push(wrap);
    evoBoards.push(wrap.querySelector("canvas"));
    evoBars.push(wrap.querySelector("canvas.bar"));
    evoMetas.push(wrap);
  }

  const dom = {
    tabs: [...document.querySelectorAll(".tabs button")],
    panels: [...document.querySelectorAll("[data-panel]")],
    masterCanvas: document.getElementById("master"),
    holdCanvas: document.getElementById("hold"),
    nextCanvases,
    featureCanvas: document.getElementById("features"),
    score: document.getElementById("score"),
    lines: document.getElementById("lines"),
    level: document.getElementById("level"),
    combo: document.getElementById("combo"),
    tetris: document.getElementById("tetris"),
    pps: document.getElementById("pps"),
    best: document.getElementById("best"),
    speedSelect: document.getElementById("speed"),
    weightSliders: {
      height: document.getElementById("w-height"),
      lines: document.getElementById("w-lines"),
      holes: document.getElementById("w-holes"),
      bumpiness: document.getElementById("w-bumpiness"),
    },
    weightLabels: {
      height: document.getElementById("wl-height"),
      lines: document.getElementById("wl-lines"),
      holes: document.getElementById("wl-holes"),
      bumpiness: document.getElementById("wl-bumpiness"),
    },
    resetWeights: document.getElementById("resetWeights"),
    randomWeights: document.getElementById("randomWeights"),
    evoTurbo: document.getElementById("evoTurbo"),
    evoGen: document.getElementById("evoGen"),
    evoChart: document.getElementById("evoChart"),
    evoBoards,
    evoMetas,
    evoBars,
    evoBoardWraps,
    evoDetail: document.getElementById("evoDetail"),
    loadGenomeToMaster: document.getElementById("loadGenome"),
    humanCanvas: document.getElementById("human"),
    aiCanvas: document.getElementById("ai"),
    humanscore: document.getElementById("humanscore"),
    humanlines: document.getElementById("humanlines"),
    humanlevel: document.getElementById("humanlevel"),
    humancombo: document.getElementById("humancombo"),
    aiscore: document.getElementById("aiscore"),
    ailines: document.getElementById("ailines"),
    ailevel: document.getElementById("ailevel"),
    aicombo: document.getElementById("aicombo"),
  };
  bootstrapTetriEvo(dom);
});
  </script>
</body>
</html>`;

const fixedHtml = html.replace("<motionless", "<div").replace("</motionless>", "</div>");
fs.writeFileSync(path.join(root, "index.html"), fixedHtml, "utf8");
console.log("Wrote index.html (" + Buffer.byteLength(fixedHtml) + " bytes)");