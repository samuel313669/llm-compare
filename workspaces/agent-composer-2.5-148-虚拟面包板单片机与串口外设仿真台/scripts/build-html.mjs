import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const strip = (src) => src
  .replace(/^export default .*;\s*$/gm, "")
  .replace(/^export /gm, "")
  .replace(/^import[\s\S]*?;\s*$/gm, "");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <title>Breadboard MCU — 虚拟面包板单片机与串口外设仿真台</title>
  <style>
${read("src/ui-shell.css")}
    #gutter .err { color: #fecaca; background: #7f1d1d; border-radius: 3px; }
    .lib-item .nm { font-size: 11px; color: var(--muted); }
  </style>
</head>
<body>
  <div class="app">
    <header class="topbar">
      <div class="brand"><b>Breadboard MCU</b><span>虚拟面包板单片机与串口外设仿真台</span></div>
      <label>预设
        <select id="presetSel">
          <option value="traffic">智能交通灯与倒计时</option>
          <option value="breath">PWM 呼吸灯与电位器调频</option>
          <option value="radar">超声波雷达扫描仪</option>
          <option value="fan">温控智能散热风扇</option>
        </select>
      </label>
      <button id="btnPower" class="ok">电源：开</button>
      <button id="btnUndo">撤销</button>
      <button id="btnResetWires">重置布线</button>
      <button id="btnRepair" class="danger">修复故障/更换新件</button>
      <div class="sep"></div>
      <span style="color:var(--muted);font-size:12px">导线色</span>
      <button class="wire-swatch active" data-color="#ef4444" style="background:#ef4444" title="红"></button>
      <button class="wire-swatch" data-color="#111827" style="background:#111827" title="黑"></button>
      <button class="wire-swatch" data-color="#eab308" style="background:#eab308" title="黄"></button>
      <button class="wire-swatch" data-color="#22c55e" style="background:#22c55e" title="绿"></button>
      <button class="wire-swatch" data-color="#3b82f6" style="background:#3b82f6" title="蓝"></button>
      <button class="wire-swatch" data-color="#f97316" style="background:#f97316" title="橙"></button>
      <button class="wire-swatch" data-color="#e5e7eb" style="background:#e5e7eb" title="白"></button>
    </header>
    <div class="workspace">
      <aside class="left">
        <div class="panel-h">元件库 · 拖到面包板</div>
        <div class="lib" id="lib"></div>
        <div class="hint">点选 MCU 引脚或插孔开始连线，再点目标完成。双击导线删除。悬停插孔高亮等电位组并显示电压、电流与 PWM 等效值。按键可点按；电位器、温度与超声波挡板可拖动。</div>
      </aside>
      <main class="bench-wrap" id="bench">
        <svg id="scene" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="probe" id="probe"></div>
      </main>
      <aside class="right">
        <div class="panel-h">Arduino 脚本</div>
        <div class="code-toolbar">
          <button id="btnRun" class="primary">运行</button>
          <button id="btnPause">暂停</button>
          <button id="btnStep">单步</button>
          <button id="btnFlash" class="ok">烧录重启</button>
          <label>倍速 <input id="speed" type="range" min="0.25" max="4" step="0.25" value="1"></label>
          <span id="speedLbl">1.00x</span>
        </div>
        <div class="editor-wrap">
          <div id="gutter"></div>
          <textarea id="code" spellcheck="false"></textarea>
        </div>
      </aside>
    </div>
    <section class="bottom">
      <div class="serial">
        <div class="pane-h">Serial Monitor
          <button id="btnClearSerial">清空</button>
          <label><input id="autoScroll" type="checkbox" checked> 滚屏</label>
        </div>
        <pre id="serialOut"></pre>
        <div class="serial-in">
          <input id="serialCmd" type="text" placeholder="发送命令到 MCU，例如 PED / AUTO / MAN">
          <button id="btnSerialSend" class="primary">发送</button>
        </div>
      </div>
      <div class="plot">
        <div class="pane-h">Serial Plotter <span id="plotLegend"></span></div>
        <canvas id="plotCanvas"></canvas>
      </div>
      <div class="radar-pane">
        <div class="pane-h">极坐标雷达</div>
        <canvas id="radarCanvas"></canvas>
      </div>
    </section>
    <footer class="statusbar">
      <span class="pwr-dot" id="pwrDot"></span>
      <span id="statusText">就绪</span>
      <span id="simClock" style="margin-left:auto;font-family:var(--mono)">t=0 ms</span>
    </footer>
  </div>
  <script>
${strip(read("src/circuit.js"))}
${strip(read("src/interpreter.js"))}
${strip(read("src/presets.js"))}
${read("src/app.js")}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, "index.html"), html);
console.log("wrote index.html", html.length);
