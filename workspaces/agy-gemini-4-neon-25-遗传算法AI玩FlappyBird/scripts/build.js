'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT_HTML = path.join(ROOT, 'index.html');

const JS_MODULES = [
  'nn.js',
  'game.js',
  'ga.js',
  'gameRenderer.js',
  'labRenderer.js',
  'app.js',
];

function escapeInlineScript(code) {
  return code.replace(/<\/script>/gi, '<\\/script>');
}

function build() {
  const css = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  const jsBundle = JS_MODULES.map((file) => {
    const content = fs.readFileSync(path.join(SRC, file), 'utf8');
    return `/* === Module: ${file} === */\n${escapeInlineScript(content)}`;
  }).join('\n\n');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>神经进化实验室 · AI 群鸟自主学会玩 Flappy Bird</title>
  <style>
${css}
  </style>
</head>
<body>
  <div class="lab-shell">
    <header class="lab-header">
      <div class="brand-group">
        <span class="brand-badge">NEURO-EVO LAB</span>
        <h1 class="brand-title">神经进化实验室 · AI 群鸟玩 Flappy Bird</h1>
        <span class="brand-sub">纯原生 MLP 5→6→1 · 遗传进化 · 零外部依赖</span>
      </div>
      <div class="telemetry-strip">
        <div class="stat-chip">
          <span class="chip-label">世代</span>
          <strong class="chip-val chip-cyan" id="stat-gen">第 1 代</strong>
        </div>
        <div class="stat-chip">
          <span class="chip-label">存活群鸟</span>
          <strong class="chip-val chip-emerald" id="stat-alive">90 / 90</strong>
        </div>
        <div class="stat-chip">
          <span class="chip-label">历史最高</span>
          <strong class="chip-val chip-gold" id="stat-best">0 管</strong>
        </div>
        <div class="stat-chip">
          <span class="chip-label">上代均存活</span>
          <strong class="chip-val" id="stat-avg">0.0s</strong>
        </div>
        <div class="stat-chip chip-arch" id="stat-arch">
          <span class="chip-label">拓扑</span>
          <strong class="chip-val">5→6→1</strong>
        </div>
      </div>
    </header>

    <main class="lab-main">
      <section class="lab-card viewport-pane" aria-label="Flappy Bird 游戏主画面">
        <div class="canvas-stage" id="game-stage">
          <canvas id="game-canvas" width="540" height="620" aria-label="AI 群鸟 Flappy Bird 仿真画布"></canvas>
        </div>
        <footer class="viewport-footer">
          <span class="footer-hint" id="viewport-hint">百鸟齐飞训练中 · 金红光环为当前 #1 领头冠军 · 淘汰小鸟化作羽毛飘散</span>
          <span class="footer-keys">快捷键：<code>Space</code>/<code>↑</code> 挑战起跳 · <code>P</code> 暂停</span>
        </footer>
      </section>

      <section class="xray-pane" aria-label="AI 透视实验室">
        <div class="lab-card brain-card">
          <canvas id="brain-canvas" class="canvas-fill" aria-label="冠军大脑 5-6-1 神经网络实时拓扑图"></canvas>
        </div>

        <div class="lab-card chart-card">
          <canvas id="chart-canvas" class="canvas-fill" aria-label="每代最高得分与平均存活时长进化折线图"></canvas>
        </div>

        <div class="lab-card control-deck" aria-label="实验室控制台">
          <div class="control-row speed-row">
            <label class="control-label" for="speed-slider">训练倍速</label>
            <input id="speed-slider" class="lab-slider" type="range" min="1" max="20" step="1" value="1" />
            <span class="value-pill" id="speed-value">1x</span>
            <div class="speed-presets" role="group" aria-label="快捷倍速">
              <button type="button" class="preset-btn is-active" data-speed="1">1x</button>
              <button type="button" class="preset-btn" data-speed="5">5x</button>
              <button type="button" class="preset-btn" data-speed="20">20x</button>
            </div>
            <button type="button" class="skip-btn" id="btn-skip-gen" title="极速在后台完成当前代并立刻进化到下一代">⚡ 极速跳过当前代</button>
          </div>

          <div class="control-row mutation-row">
            <label class="control-label" for="mutation-slider">基因变异率</label>
            <input id="mutation-slider" class="lab-slider slider-mutation" type="range" min="0" max="40" step="1" value="14" />
            <span class="value-pill pill-mutation" id="mutation-value">14%</span>
            <span class="control-note">保留前 8% 精英零变异 · 其余加权交叉 + 高斯微幅变异</span>
          </div>

          <div class="action-grid">
            <button type="button" class="action-btn btn-solo" id="btn-solo">👑 只看冠军鸟 (Solo Best)</button>
            <button type="button" class="action-btn btn-challenge" id="btn-challenge">⚔️ 亲自上手挑战 AI</button>
            <button type="button" class="action-btn btn-pause" id="btn-pause">⏸ 暂停</button>
            <button type="button" class="action-btn btn-reset" id="btn-reset">🔄 重置第 1 代</button>
          </div>
        </div>
      </section>
    </main>
  </div>

  <script>
${jsBundle}
  </script>
</body>
</html>
`;

  fs.writeFileSync(OUT_HTML, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built self-contained single-file HTML: ${OUT_HTML} (${kb} KB)`);
}

if (require.main === module) {
  build();
}

module.exports = { build };
