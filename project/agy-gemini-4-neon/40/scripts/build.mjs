import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readSrc(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function stripNodeRegions(code) {
  return code
    .replace(/\/\/ #region node-imports[\s\S]*?\/\/ #endregion node-imports\s*/g, '')
    .replace(/\/\/ #region node-exports[\s\S]*?\/\/ #endregion node-exports\s*/g, '')
    .trim();
}

const css = readSrc('src/styles.css').trim();
const jsModules = [
  { name: 'src/engine.js', code: stripNodeRegions(readSrc('src/engine.js')) },
  { name: 'src/ai.js', code: stripNodeRegions(readSrc('src/ai.js')) },
  { name: 'src/pieces.js', code: stripNodeRegions(readSrc('src/pieces.js')) },
  { name: 'src/audio.js', code: stripNodeRegions(readSrc('src/audio.js')) },
  { name: 'src/ui.js', code: stripNodeRegions(readSrc('src/ui.js')) },
];

const combinedJs =
  `(function () {\n'use strict';\n\n` +
  jsModules
    .map((m) => `// ---- Module: ${m.name} ----\n${m.code}`)
    .join('\n\n') +
  `\n\n})();`;

if (/<\/script/i.test(combinedJs)) {
  throw new Error('Bundled JS contains a closing </script sequence, which would break HTML embedding.');
}

const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="wood">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>国际象棋与 Alpha-Beta 智能对战</title>
  <style>
${css}
  </style>
</head>
<body>
  <div id="app-shell" class="app-shell">
    <header class="app-header">
      <div class="brand">
        <div id="brand-emblem" class="brand-emblem" aria-hidden="true"></div>
        <div class="brand-title-wrap">
          <h1 class="brand-title">
            国际象棋智能对战
            <span class="brand-badge">Alpha-Beta AI</span>
          </h1>
          <p class="brand-subtitle">纯原生 FIDE 完整规则引擎 · Minimax + Alpha-Beta 剪枝与位置价值评估</p>
        </div>
      </div>

      <div class="header-tools">
        <div class="segmented" role="group" aria-label="棋盘主题">
          <button type="button" id="btn-theme-wood" class="segmented-btn active">经典实木</button>
          <button type="button" id="btn-theme-green" class="segmented-btn">绿白锦标赛</button>
        </div>
        <button type="button" id="btn-sound" class="icon-toggle-btn" aria-pressed="true"></button>
      </div>
    </header>

    <main class="workspace">
      <section class="board-column" aria-label="棋盘区域">
        <div id="player-strip-top" class="player-strip"></div>

        <div id="board-frame" class="board-frame">
          <div id="coord-top" class="coord-files coord-top" aria-hidden="true"></div>
          <div id="coord-left" class="coord-ranks coord-left" aria-hidden="true"></div>

          <div class="board-stage">
            <div id="chess-board" class="chess-board" role="grid" aria-label="国际象棋棋盘"></div>

            <!-- Pawn Promotion Floating Modal -->
            <div id="promo-modal" class="promo-modal hidden" role="dialog" aria-modal="true" aria-labelledby="promo-title">
              <div class="promo-card">
                <h2 id="promo-title" class="promo-title">兵底线升变</h2>
                <p class="promo-subtitle">请选择要升变的棋子</p>
                <div id="promo-choices" class="promo-choices"></div>
                <button type="button" id="btn-promo-cancel" class="promo-cancel-btn">取消着法 (Esc)</button>
              </div>
            </div>

            <!-- Game Over Overlay -->
            <div id="gameover-overlay" class="gameover-overlay hidden" role="dialog" aria-modal="true" aria-labelledby="gameover-title">
              <div class="gameover-card">
                <div id="gameover-icon" class="gameover-icon" aria-hidden="true"></div>
                <h2 id="gameover-title" class="gameover-title"></h2>
                <p id="gameover-subtitle" class="gameover-subtitle"></p>
                <div class="gameover-actions">
                  <button type="button" id="btn-gameover-new" class="btn btn-primary">再来一局</button>
                  <button type="button" id="btn-gameover-undo" class="btn">悔棋一步</button>
                  <button type="button" id="btn-gameover-dismiss" class="btn btn-ghost">查看终局</button>
                </div>
              </div>
            </div>
          </div>

          <div id="coord-right" class="coord-ranks coord-right" aria-hidden="true"></div>
          <div id="coord-bottom" class="coord-files coord-bottom" aria-hidden="true"></div>
        </div>

        <div id="player-strip-bottom" class="player-strip"></div>
      </section>

      <aside class="control-panel" aria-label="对局控制与记录">
        <!-- Live Status -->
        <section class="panel-card status-card">
          <div class="status-main-row">
            <div class="status-indicator">
              <span id="status-dot" class="status-dot"></span>
              <span id="status-text">白方走棋</span>
            </div>
            <span id="thinking-pill" class="thinking-pill hidden">
              <span class="thinking-dot"></span>
              AI 思考中
            </span>
          </div>
          <div id="status-subtext" class="status-subtext">
            <span id="status-message">轮到您落子（支持点击或拖拽）</span>
            <span id="ai-telemetry" class="ai-telemetry"></span>
          </div>
        </section>

        <!-- Game Mode, Player Color & AI Difficulty -->
        <section class="panel-card settings-card">
          <div class="setting-row">
            <span class="setting-label">对战模式</span>
            <div class="segmented" role="group" aria-label="对战模式">
              <button type="button" id="btn-mode-pve" class="segmented-btn active">人机对战</button>
              <button type="button" id="btn-mode-pvp" class="segmented-btn">双人对战</button>
            </div>
          </div>

          <div id="row-player-side" class="setting-row">
            <span class="setting-label">选择执子</span>
            <div class="segmented" role="group" aria-label="选择执子">
              <button type="button" id="btn-side-white" class="segmented-btn active">执白先手</button>
              <button type="button" id="btn-side-black" class="segmented-btn">执黑后手</button>
            </div>
          </div>

          <div id="row-difficulty" class="setting-row">
            <span class="setting-label">AI 难度</span>
            <div class="segmented" role="group" aria-label="AI 难度">
              <button type="button" id="btn-diff-beginner" class="segmented-btn">入门</button>
              <button type="button" id="btn-diff-intermediate" class="segmented-btn active">进阶</button>
              <button type="button" id="btn-diff-master" class="segmented-btn">大师</button>
            </div>
          </div>
        </section>

        <!-- Captured Pieces & Real-time Material Balance -->
        <section class="panel-card captures-card">
          <div class="card-title-row">
            <h2 class="card-title">被吃子力与优势差</h2>
          </div>
          <div class="captures-grid">
            <div class="capture-row">
              <span class="capture-side-label">白方吃子</span>
              <div id="captured-white" class="capture-pieces"></div>
              <span id="mat-adv-white" class="material-badge"></span>
            </div>
            <div class="capture-row">
              <span class="capture-side-label">黑方吃子</span>
              <div id="captured-black" class="capture-pieces"></div>
              <span id="mat-adv-black" class="material-badge"></span>
            </div>
          </div>
        </section>

        <!-- SAN Move History -->
        <section class="panel-card history-card">
          <div class="card-title-row">
            <h2 class="card-title">标准代数记谱 (SAN)</h2>
            <span id="move-count-badge" class="move-count-badge">0 步</span>
          </div>
          <div id="move-list" class="move-list" aria-live="polite"></div>
        </section>

        <!-- Primary Actions -->
        <div class="action-bar">
          <button type="button" id="btn-undo" class="btn" disabled>悔棋</button>
          <button type="button" id="btn-flip" class="btn">翻转棋盘</button>
          <button type="button" id="btn-new-game" class="btn btn-primary">新对局</button>
        </div>
      </aside>
    </main>
  </div>

  <!-- Floating Drag Ghost -->
  <div id="drag-ghost" class="drag-ghost hidden" aria-hidden="true"></div>

  <script>
${combinedJs}
  </script>
</body>
</html>
`;

const outPath = path.join(ROOT, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built self-contained single-file HTML: ${outPath} (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB)`);
