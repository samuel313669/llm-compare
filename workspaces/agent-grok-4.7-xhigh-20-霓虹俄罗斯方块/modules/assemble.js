'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const engineMatch = html.match(/<script id="engine">([\s\S]*?)<\/script>/);
if (!engineMatch) throw new Error('engine script missing');

const renderer = fs.readFileSync(path.join(__dirname, 'renderer.js'), 'utf8');
const audio = fs.readFileSync(path.join(__dirname, 'audio.js'), 'utf8');
const boot = fs.readFileSync(path.join(__dirname, 'boot.js'), 'utf8');

const out = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <title>Neon Tetris</title>
  <style>
    :root {
      --bg: #050510;
      --cyan: #00f6ff;
      --magenta: #d400ff;
      --gold: #ffe600;
      --text: #e8f7ff;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body {
      margin: 0;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: "Segoe UI", "Trebuchet MS", sans-serif;
      overflow: hidden;
      touch-action: none;
    }
    #app {
      position: relative;
      width: 100%;
      height: 100%;
    }
    #game {
      display: block;
      width: 100%;
      height: 100%;
    }
    #btn-mute {
      position: absolute;
      top: 12px;
      right: 12px;
      z-index: 5;
      border: 1px solid rgba(0, 246, 255, 0.55);
      background: rgba(6, 10, 24, 0.72);
      color: var(--cyan);
      letter-spacing: 0.16em;
      font-weight: 700;
      padding: 8px 12px;
      border-radius: 999px;
      cursor: pointer;
      box-shadow: 0 0 16px rgba(0, 246, 255, 0.25);
    }
    #btn-mute.is-muted {
      color: #8aa;
      border-color: rgba(140, 160, 180, 0.4);
      box-shadow: none;
    }
    .overlay {
      position: absolute;
      inset: 0;
      display: none;
      place-items: center;
      background: radial-gradient(circle at 50% 30%, rgba(8, 12, 32, 0.28), rgba(2, 4, 12, 0.72));
      z-index: 4;
      padding: 24px;
    }
    .overlay.is-open, .overlay:not([hidden]) { display: grid; }
    .overlay[hidden] { display: none !important; }
    .card {
      width: min(420px, 92vw);
      padding: 28px 24px 22px;
      border-radius: 18px;
      border: 1px solid rgba(0, 246, 255, 0.45);
      background: linear-gradient(180deg, rgba(12, 16, 40, 0.92), rgba(6, 8, 20, 0.94));
      box-shadow: 0 0 40px rgba(0, 246, 255, 0.18), inset 0 0 24px rgba(212, 0, 255, 0.08);
      text-align: center;
    }
    .card h1, .card h2 {
      margin: 0 0 8px;
      letter-spacing: 0.22em;
      font-size: clamp(28px, 6vw, 42px);
      text-shadow: 0 0 18px var(--cyan);
    }
    .card h2 { font-size: clamp(24px, 5vw, 34px); }
    .eyebrow {
      margin: 0 0 10px;
      color: var(--magenta);
      letter-spacing: 0.28em;
      font-size: 12px;
    }
    .best, .scoreline {
      margin: 8px 0 18px;
      color: var(--gold);
      letter-spacing: 0.12em;
      text-shadow: 0 0 12px rgba(255, 230, 0, 0.45);
    }
    .card button, .touch button {
      border: 1px solid rgba(0, 246, 255, 0.6);
      background: rgba(0, 246, 255, 0.08);
      color: var(--text);
      font-weight: 800;
      letter-spacing: 0.16em;
      border-radius: 12px;
      cursor: pointer;
    }
    .card button {
      min-width: 180px;
      padding: 12px 18px;
      box-shadow: 0 0 18px rgba(0, 246, 255, 0.25);
    }
    .hint {
      margin: 16px 0 0;
      color: rgba(190, 220, 255, 0.72);
      font-size: 12px;
      line-height: 1.6;
    }
    #touch {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 8px;
      z-index: 3;
      display: none;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      padding: 0 10px 8px;
    }
    #touch button {
      min-height: 48px;
      font-size: 13px;
    }
    #touch button.is-hot {
      background: rgba(0, 246, 255, 0.28);
      box-shadow: 0 0 16px rgba(0, 246, 255, 0.4);
    }
    #touch[hidden] { display: none !important; }
    @media (max-width: 820px), (pointer: coarse) {
      #touch { display: grid; }
      #app { padding-bottom: 136px; }
    }
  </style>
</head>
<body>
  <div id="app">
    <canvas id="game" width="960" height="720"></canvas>
    <button id="btn-mute" type="button" aria-pressed="false">SOUND</button>

    <div id="overlay-start" class="overlay is-open">
      <div class="card">
        <p class="eyebrow">CYBER ARCADE</p>
        <h1>NEON TETRIS</h1>
        <p class="best">BEST <span id="best-start">000000</span></p>
        <button id="btn-start" type="button">START</button>
        <p class="hint">方向键移动 · ↑ / X 旋转 · Z 逆旋转<br />空格硬降 · C / Shift 暂存 · P / Esc 暂停 · M 静音</p>
      </div>
    </div>

    <div id="overlay-pause" class="overlay" hidden>
      <div class="card">
        <p class="eyebrow">SYSTEM HOLD</p>
        <h2>PAUSED</h2>
        <button id="btn-resume" type="button">RESUME</button>
        <p class="hint">P / Esc 继续</p>
      </div>
    </div>

    <div id="overlay-over" class="overlay" hidden>
      <div class="card">
        <p class="eyebrow">SIGNAL LOST</p>
        <h2>GAME OVER</h2>
        <p class="scoreline">SCORE <span id="over-score">000000</span></p>
        <p class="best">BEST <span id="over-best">000000</span></p>
        <button id="btn-restart" type="button">RETRY</button>
      </div>
    </div>

    <div id="touch">
      <button id="t-hold" type="button">HOLD</button>
      <button id="t-ccw" type="button">ROT L</button>
      <button id="t-rotate" type="button">ROT R</button>
      <button id="t-pause" type="button">PAUSE</button>
      <button id="t-left" type="button">LEFT</button>
      <button id="t-down" type="button">SOFT</button>
      <button id="t-right" type="button">RIGHT</button>
      <button id="t-drop" type="button">DROP</button>
    </div>
  </div>

  <script id="engine">${engineMatch[1]}</script>
  <script id="renderer">
${renderer}
  </script>
  <script id="audio">
${audio}
  </script>
  <script id="boot">
${boot}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'index.html'), out);
console.log('assembled index.html', out.length, 'chars');
