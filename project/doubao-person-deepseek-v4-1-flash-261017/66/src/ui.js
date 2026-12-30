/* ==========================================================================
 * 国粹弈林 · 界面交互、SVG 棋盘渲染与 Web Audio 音效
 * --------------------------------------------------------------------------
 * 依赖（全局，按序加载）：XQEngine、XQNotation、XQGame、XQAI
 * 暴露：window.XQApp（调试 / 集成测试钩子）
 * ========================================================================== */
(function () {
  'use strict';

  const E = window.XQEngine;
  const G = window.XQGame;
  const AI = window.XQAI;
  const RED = E.RED;
  const BLACK = E.BLACK;

  /* ------------------------------ 几何与文案常量 ------------------------------ */
  const SVG_W = 900;
  const SVG_H = 1000;
  const GRID = { x0: 114, y0: 122, cell: 84 };
  const CX = function (c) { return GRID.x0 + c * GRID.cell; };
  const CY = function (r) { return GRID.y0 + r * GRID.cell; };

  const GLYPHS = {
    1: { 1: '帅', '-1': '将' },
    2: { 1: '仕', '-1': '士' },
    3: { 1: '相', '-1': '象' },
    4: { 1: '马', '-1': '马' },
    5: { 1: '车', '-1': '车' },
    6: { 1: '炮', '-1': '炮' },
    7: { 1: '兵', '-1': '卒' }
  };
  const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const AI_MIN_THINK_MS = 460;

  /* ------------------------------ Web Audio 音效 ------------------------------ */
  const Sound = (function () {
    let ctx = null;
    let master = null;
    let noiseBuf = null;
    let enabled = true;
    const log = [];
    const counts = { move: 0, capture: 0, check: 0, select: 0, win: 0, lose: 0 };

    function ensure() {
      if (ctx) {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          try { ctx.resume(); } catch (e) { /* ignore */ }
        }
        return ctx;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
        const len = Math.max(1, Math.floor(ctx.sampleRate * 0.4));
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        return ctx;
      } catch (e) {
        ctx = null;
        return null;
      }
    }

    function record(kind) {
      if (!enabled) return;
      counts[kind] = (counts[kind] || 0) + 1;
      log.push(kind);
      try { window.__xqAudioLog = log; } catch (e) { /* ignore */ }
    }

    function envelope(g, t, peak, attack, decay) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    }

    function knockAt(c, t, strong) {
      // 1) 木质表面“啪”的瞬态噪声
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = strong ? 1450 : 2050;
      bp.Q.value = 1.1;
      const ng = c.createGain();
      envelope(ng, t, strong ? 0.5 : 0.32, 0.0015, strong ? 0.055 : 0.04);
      src.connect(bp); bp.connect(ng); ng.connect(master);
      src.start(t); src.stop(t + 0.12);
      // 2) 木腔共鸣（音高快速下坠）
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(strong ? 360 : 460, t);
      osc.frequency.exponentialRampToValueAtTime(strong ? 120 : 160, t + 0.065);
      const og = c.createGain();
      envelope(og, t, strong ? 0.44 : 0.3, 0.002, strong ? 0.12 : 0.085);
      osc.connect(og); og.connect(master);
      osc.start(t); osc.stop(t + 0.22);
    }

    function woodKnock(strong) {
      record(strong ? 'capture' : 'move');
      if (!enabled) return;
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + 0.008;
      knockAt(c, t, strong);
      if (strong) knockAt(c, t + 0.062, false); // 吃子双响，更沉稳
    }

    function select() {
      record('select');
      if (!enabled) return;
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + 0.004;
      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, t);
      osc.frequency.exponentialRampToValueAtTime(560, t + 0.03);
      const g = c.createGain();
      envelope(g, t, 0.09, 0.002, 0.035);
      osc.connect(g); g.connect(master);
      osc.start(t); osc.stop(t + 0.08);
    }

    function checkGong() {
      record('check');
      if (!enabled) return;
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + 0.012;
      const partials = [
        [523.25, 0.3, 1.15],
        [783.99, 0.2, 0.95],
        [1046.5, 0.12, 0.75],
        [1567.98, 0.07, 0.5],
        [2093.0, 0.04, 0.35]
      ];
      for (let i = 0; i < partials.length; i++) {
        const p = partials[i];
        const osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p[0], t);
        osc.frequency.exponentialRampToValueAtTime(p[0] * 0.986, t + p[2]);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(p[1], t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
        osc.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + p[2] + 0.06);
      }
      // 金属余韵
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const ng = c.createGain();
      envelope(ng, t, 0.06, 0.004, 0.35);
      src.connect(hp); hp.connect(ng); ng.connect(master);
      src.start(t); src.stop(t + 0.5);
    }

    function end(won) {
      record(won ? 'win' : 'lose');
      if (!enabled) return;
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + 0.02;
      const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [440, 392, 329.63, 261.63];
      for (let i = 0; i < notes.length; i++) {
        const osc = c.createOscillator();
        osc.type = 'triangle';
        const st = t + i * 0.13;
        osc.frequency.setValueAtTime(notes[i], st);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(won ? 0.16 : 0.13, st + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.55);
        osc.connect(g); g.connect(master);
        osc.start(st); osc.stop(st + 0.62);
      }
    }

    return {
      ensure: ensure,
      woodKnock: woodKnock,
      select: select,
      checkGong: checkGong,
      end: end,
      isEnabled: function () { return enabled; },
      setEnabled: function (v) {
        enabled = !!v;
        if (enabled && ctx && ctx.state === 'suspended') {
          try { ctx.resume(); } catch (e) { /* ignore */ }
        }
      },
      log: log,
      stats: function () {
        const out = { enabled: enabled, context: ctx ? ctx.state : 'none', log: log.slice(), counts: {} };
        for (const k in counts) out.counts[k] = counts[k];
        return out;
      }
    };
  })();

  /* ------------------------------ 应用状态 ------------------------------ */
  const app = {
    game: new G.XQGame({ mode: 'ai', humanSide: RED, difficulty: 'medium' }),
    flipped: false,
    selected: null,
    selectedTargets: [],
    aiThinking: false,
    aiEpoch: 0,
    aiSignal: null,
    checkOverlay: false,
    checkTimer: null,
    resultOpen: false,
    resultTimer: null,
    resultEpoch: 0,
    pendingResult: null,
    lastResult: null,
    landedSq: null,
    soundEnabled: true,
    toastTimer: null
  };

  let board = null;
  let marksLayer = null;
  let piecesLayer = null;
  let staticLayer = null;

  function $(id) { return document.getElementById(id); }

  /* ------------------------------ SVG 资源（defs 与静态木纹底层） ------------------------------ */
  const DEFS_HTML = [
    '<defs>',
    '  <linearGradient id="frameGrad" x1="0%" y1="0%" x2="100%" y2="100%">',
    '    <stop offset="0%" stop-color="#7d4826"/>',
    '    <stop offset="28%" stop-color="#5a2f15"/>',
    '    <stop offset="62%" stop-color="#3c1c0b"/>',
    '    <stop offset="100%" stop-color="#5f3318"/>',
    '  </linearGradient>',
    '  <linearGradient id="goldInlay" x1="0%" y1="0%" x2="100%" y2="0%">',
    '    <stop offset="0%" stop-color="#8f6630"/>',
    '    <stop offset="25%" stop-color="#f0d298"/>',
    '    <stop offset="50%" stop-color="#a87b40"/>',
    '    <stop offset="75%" stop-color="#f0d298"/>',
    '    <stop offset="100%" stop-color="#8f6630"/>',
    '  </linearGradient>',
    '  <linearGradient id="woodBase" x1="0%" y1="0%" x2="100%" y2="100%">',
    '    <stop offset="0%" stop-color="#eecf96"/>',
    '    <stop offset="30%" stop-color="#e6ba78"/>',
    '    <stop offset="62%" stop-color="#dba862"/>',
    '    <stop offset="100%" stop-color="#cf9852"/>',
    '  </linearGradient>',
    '  <radialGradient id="boardVignette" cx="50%" cy="46%" r="72%">',
    '    <stop offset="0%" stop-color="#fff2d4" stop-opacity="0.16"/>',
    '    <stop offset="52%" stop-color="#8a5a2a" stop-opacity="0"/>',
    '    <stop offset="100%" stop-color="#3a1e08" stop-opacity="0.42"/>',
    '  </radialGradient>',
    '  <clipPath id="playClip"><rect x="40" y="64" width="820" height="872" rx="10"/></clipPath>',
    '  <filter id="grainFilter" x="0" y="0" width="100%" height="100%">',
    '    <feTurbulence type="fractalNoise" baseFrequency="0.004 0.09" numOctaves="4" seed="17" result="n"/>',
    '    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.38  0 0 0 0 0.2  0 0 0 0 0.06  0.85 0 0 0 -0.34" result="g"/>',
    '    <feComposite in="g" in2="SourceGraphic" operator="over"/>',
    '  </filter>',
    '  <filter id="grainFine" x="0" y="0" width="100%" height="100%">',
    '    <feTurbulence type="fractalNoise" baseFrequency="0.012 0.55" numOctaves="2" seed="5" result="n"/>',
    '    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.26  0 0 0 0 0.1  0.4 0 0 0 -0.17" result="g"/>',
    '    <feComposite in="g" in2="SourceGraphic" operator="over"/>',
    '  </filter>',
    '  <radialGradient id="pieceWood" cx="35%" cy="30%" r="82%">',
    '    <stop offset="0%" stop-color="#fceac4"/>',
    '    <stop offset="34%" stop-color="#f1d298"/>',
    '    <stop offset="64%" stop-color="#dfb374"/>',
    '    <stop offset="88%" stop-color="#c8934f"/>',
    '    <stop offset="100%" stop-color="#b27c3b"/>',
    '  </radialGradient>',
    '  <radialGradient id="dotGrad" cx="40%" cy="35%" r="75%">',
    '    <stop offset="0%" stop-color="#fff6dc" stop-opacity="0.95"/>',
    '    <stop offset="45%" stop-color="#e8bd78" stop-opacity="0.88"/>',
    '    <stop offset="100%" stop-color="#7a4a20" stop-opacity="0.3"/>',
    '  </radialGradient>',
    '  <filter id="pieceShadow" x="-30%" y="-30%" width="160%" height="170%">',
    '    <feDropShadow dx="0" dy="4.5" stdDeviation="3" flood-color="#1e0d04" flood-opacity="0.58"/>',
    '  </filter>',
    '</defs>'
  ].join('\n');

  const WOOD_LAYER_HTML = [
    '<g id="layer-wood">',
    '  <rect x="8" y="8" width="884" height="984" rx="30" fill="url(#frameGrad)" stroke="#1c0d06" stroke-width="2"/>',
    '  <rect x="20" y="20" width="860" height="960" rx="22" fill="none" stroke="url(#goldInlay)" stroke-width="3" opacity="0.85"/>',
    '  <rect x="26" y="26" width="848" height="948" rx="18" fill="none" stroke="#2a1308" stroke-width="1.2" opacity="0.8"/>',
    '  <rect x="40" y="64" width="820" height="872" rx="10" fill="url(#woodBase)"/>',
    '  <g clip-path="url(#playClip)">',
    '    <rect x="40" y="64" width="820" height="872" fill="#c98d4a" filter="url(#grainFilter)" opacity="0.92"/>',
    '    <rect x="40" y="64" width="820" height="872" fill="#c98d4a" filter="url(#grainFine)" opacity="0.5"/>',
    '    <rect x="40" y="64" width="820" height="872" fill="url(#boardVignette)"/>',
    '  </g>',
    '  <rect x="40" y="64" width="820" height="872" rx="10" fill="none" stroke="#7a4a22" stroke-width="2" opacity="0.6"/>',
    '</g>'
  ].join('\n');

  /* ------------------------------ 坐标换算 ------------------------------ */
  function logicalToDisplay(row, col) {
    return app.flipped ? { r: 9 - row, c: 8 - col } : { r: row, c: col };
  }

  function displayToLogical(dr, dc) {
    return app.flipped ? { r: 9 - dr, c: 8 - dc } : { r: dr, c: dc };
  }

  /* ------------------------------ 静态棋盘（网格、九宫、星位、楚河汉界、纵线数字） ------------------------------ */
  function starTicks(r, c) {
    const x = CX(c), y = CY(r);
    const off = 7, len = 11;
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    let d = '';
    for (let i = 0; i < corners.length; i++) {
      const sx = corners[i][0], sy = corners[i][1];
      if (c === 0 && sx < 0) continue;
      if (c === 8 && sx > 0) continue;
      d += 'M' + (x + sx * off) + ' ' + (y + sy * (off + len))
        + ' L' + (x + sx * off) + ' ' + (y + sy * off)
        + ' L' + (x + sx * (off + len)) + ' ' + (y + sy * off) + ' ';
    }
    if (!d) return '';
    return '<path class="star-mark" d="' + d.trim() + '" fill="none" stroke="#5a3418" stroke-width="2" stroke-linecap="round" opacity="0.85"/>';
  }

  function renderStaticLayer() {
    const xL = CX(0), xR = CX(8), yT = CY(0), yB = CY(9);
    let lines = '';
    for (let r = 0; r < 10; r++) {
      lines += '<line class="grid-line" x1="' + xL + '" y1="' + CY(r) + '" x2="' + xR + '" y2="' + CY(r) + '"/>';
    }
    for (let c = 0; c < 9; c++) {
      if (c === 0 || c === 8) {
        lines += '<line class="grid-line" x1="' + CX(c) + '" y1="' + yT + '" x2="' + CX(c) + '" y2="' + yB + '"/>';
      } else {
        lines += '<line class="grid-line" x1="' + CX(c) + '" y1="' + yT + '" x2="' + CX(c) + '" y2="' + CY(4) + '"/>';
        lines += '<line class="grid-line" x1="' + CX(c) + '" y1="' + CY(5) + '" x2="' + CX(c) + '" y2="' + yB + '"/>';
      }
    }
    const pad = 7;
    const frame = '<rect class="grid-frame" x="' + (xL - pad) + '" y="' + (yT - pad) + '" width="' + (xR - xL + pad * 2)
      + '" height="' + (yB - yT + pad * 2) + '" rx="2"/>';
    const palace = '<path class="palace-line" d="'
      + 'M' + CX(3) + ' ' + CY(0) + ' L' + CX(5) + ' ' + CY(2) + ' '
      + 'M' + CX(5) + ' ' + CY(0) + ' L' + CX(3) + ' ' + CY(2) + ' '
      + 'M' + CX(3) + ' ' + CY(7) + ' L' + CX(5) + ' ' + CY(9) + ' '
      + 'M' + CX(5) + ' ' + CY(7) + ' L' + CX(3) + ' ' + CY(9) + '"/>';
    const starPos = [[2, 1], [2, 7], [7, 1], [7, 7], [3, 0], [3, 2], [3, 4], [3, 6], [3, 8], [6, 0], [6, 2], [6, 4], [6, 6], [6, 8]];
    let stars = '';
    for (let i = 0; i < starPos.length; i++) stars += starTicks(starPos[i][0], starPos[i][1]);

    const leftText = app.flipped ? '汉界' : '楚河';
    const rightText = app.flipped ? '楚河' : '汉界';
    const river = [
      '<g id="river-group">',
      '  <text class="river-text" x="260" y="517" text-anchor="middle">' + leftText + '</text>',
      '  <text class="river-text" x="640" y="517" text-anchor="middle">' + rightText + '</text>',
      '  <g transform="translate(450 500) rotate(-3)">',
      '    <rect x="-17" y="-17" width="34" height="34" rx="6" fill="#9c2418" stroke="#f1d7a6" stroke-width="1.5" opacity="0.92"/>',
      '    <text class="river-seal-text" x="0" y="8" text-anchor="middle">弈</text>',
      '  </g>',
      '</g>'
    ].join('\n');

    let labels = '';
    for (let dc = 0; dc < 9; dc++) {
      const logicalCol = app.flipped ? 8 - dc : dc;
      const topSide = app.flipped ? RED : BLACK;
      const bottomSide = -topSide;
      const topText = topSide === RED ? CN_NUM[8 - logicalCol] : String(logicalCol + 1);
      const bottomText = bottomSide === RED ? CN_NUM[8 - logicalCol] : String(logicalCol + 1);
      labels += '<text class="file-label file-label-top ' + (topSide === RED ? 'lab-red' : 'lab-black')
        + '" x="' + CX(dc) + '" y="52" text-anchor="middle">' + topText + '</text>';
      labels += '<text class="file-label file-label-bottom ' + (bottomSide === RED ? 'lab-red' : 'lab-black')
        + '" x="' + CX(dc) + '" y="964" text-anchor="middle">' + bottomText + '</text>';
    }

    staticLayer.innerHTML = lines + frame + palace + stars + river + labels;
  }

  /* ------------------------------ 标记层（上一步、选中、合法落点、可吃瞄准圈、将军光环） ------------------------------ */
  function bracketsPath(cx, cy, h, len) {
    return 'M' + (cx - h) + ' ' + (cy - h + len) + ' L' + (cx - h) + ' ' + (cy - h) + ' L' + (cx - h + len) + ' ' + (cy - h) + ' '
      + 'M' + (cx + h - len) + ' ' + (cy - h) + ' L' + (cx + h) + ' ' + (cy - h) + ' L' + (cx + h) + ' ' + (cy - h + len) + ' '
      + 'M' + (cx + h) + ' ' + (cy + h - len) + ' L' + (cx + h) + ' ' + (cy + h) + ' L' + (cx + h - len) + ' ' + (cy + h) + ' '
      + 'M' + (cx - h + len) + ' ' + (cy + h) + ' L' + (cx - h) + ' ' + (cy + h) + ' L' + (cx - h) + ' ' + (cy + h - len);
  }

  function renderMarks() {
    const g = app.game;
    let html = '';

    // 上一步起止框
    const lm = g.lastMove;
    if (lm) {
      const a = logicalToDisplay(E.rowOf(lm.from), E.colOf(lm.from));
      const ax = CX(a.c), ay = CY(a.r);
      html += '<g class="mark-last-from-group">'
        + '<rect x="' + (ax - 35) + '" y="' + (ay - 35) + '" width="70" height="70" rx="10" fill="rgba(58,118,88,0.16)"/>'
        + '<path class="mark-last-from" d="' + bracketsPath(ax, ay, 34, 12) + '" fill="none" stroke="#3f7d5c" stroke-width="3.2" stroke-linecap="round" opacity="0.92"/>'
        + '</g>';
      const b = logicalToDisplay(E.rowOf(lm.to), E.colOf(lm.to));
      const bx = CX(b.c), by = CY(b.r);
      html += '<g class="mark-last-to-group">'
        + '<rect x="' + (bx - 35) + '" y="' + (by - 35) + '" width="70" height="70" rx="10" fill="rgba(244,190,90,0.22)"/>'
        + '<path class="mark-last-to" d="' + bracketsPath(bx, by, 35, 13) + '" fill="none" stroke="#f0b94b" stroke-width="4" stroke-linecap="round"/>'
        + '</g>';
    }

    // 将军光环
    if (g.inCheck) {
      const kSq = E.findKing(g.board, g.turn);
      if (kSq >= 0) {
        const dp = logicalToDisplay(E.rowOf(kSq), E.colOf(kSq));
        html += '<g class="check-halo-wrap" transform="translate(' + CX(dp.c) + ' ' + CY(dp.r) + ')">'
          + '<circle class="check-halo" r="41" fill="none" stroke="#e2402c" stroke-width="4"/>'
          + '<circle class="check-halo2" r="45" fill="none" stroke="#ff8360" stroke-width="1.6" opacity="0.75"/>'
          + '</g>';
      }
    }

    // 选中棋子高亮框
    if (app.selected != null) {
      const dp = logicalToDisplay(E.rowOf(app.selected), E.colOf(app.selected));
      const sx = CX(dp.c), sy = CY(dp.r);
      html += '<g class="mark-selected-group">'
        + '<circle class="mark-selected-ring" cx="' + sx + '" cy="' + sy + '" r="40" fill="rgba(255,226,150,0.15)" stroke="#ffe09a" stroke-width="2.8"/>'
        + '<path class="mark-selected" d="' + bracketsPath(sx, sy, 42, 14) + '" fill="none" stroke="#ffe8b0" stroke-width="3.6" stroke-linecap="round"/>'
        + '</g>';
    }

    // 合法落点：空位温润小圆点 / 可吃敌子朱红瞄准圈
    for (let i = 0; i < app.selectedTargets.length; i++) {
      const m = app.selectedTargets[i];
      const to = E.moveTo(m);
      const dp = logicalToDisplay(E.rowOf(to), E.colOf(to));
      const x = CX(dp.c), y = CY(dp.r);
      if (g.board[to] !== 0) {
        html += '<g class="mark-capture" transform="translate(' + x + ' ' + y + ')">'
          + '<circle r="39" fill="none" stroke="#c93a2b" stroke-width="4.2" stroke-dasharray="10 5.5" class="capture-ring"/>'
          + '<circle r="33" fill="none" stroke="#ff6a50" stroke-width="1.4" opacity="0.6"/>'
          + '<path d="M-48 0 L-42 0 M48 0 L42 0 M0 -48 L0 -42 M0 48 L0 42" stroke="#c93a2b" stroke-width="3.6" stroke-linecap="round"/>'
          + '</g>';
      } else {
        html += '<g class="mark-empty-target">'
          + '<circle class="mark-dot-outer" cx="' + x + '" cy="' + y + '" r="14.5" fill="none" stroke="rgba(255,235,190,0.34)" stroke-width="1.2"/>'
          + '<circle class="mark-dot" cx="' + x + '" cy="' + y + '" r="10.5" fill="url(#dotGrad)" stroke="#7a4a20" stroke-opacity="0.42" stroke-width="1.4"/>'
          + '</g>';
      }
    }

    marksLayer.innerHTML = html;
  }

  /* ------------------------------ 棋子层（32 枚立体圆木棋子） ------------------------------ */
  function renderPieces() {
    const g = app.game;
    const boardArr = g.board;
    let html = '';
    const canPick = !g.over && !app.aiThinking && g.isHumanTurn();
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = boardArr[r * 9 + c];
        if (!p) continue;
        const side = E.sideOf(p);
        const type = E.typeOf(p);
        const dp = logicalToDisplay(r, c);
        const x = CX(dp.c), y = CY(dp.r);
        const glyph = GLYPHS[type][side];
        const isRed = side === RED;
        const classes = ['piece', isRed ? 'piece-red' : 'piece-black'];
        if (app.selected === r * 9 + c) classes.push('selected');
        if (canPick && side === g.turn) classes.push('selectable');
        if (app.landedSq === r * 9 + c) classes.push('land');
        const ring = isRed ? '#a5221a' : '#2f231a';
        html += '<g class="' + classes.join(' ') + '" transform="translate(' + x + ' ' + y + ')" data-sq="' + r + ',' + c
          + '" data-side="' + side + '" data-type="' + type + '">'
          + '<g class="piece-body">'
          + '<circle r="37" fill="url(#pieceWood)" filter="url(#pieceShadow)"/>'
          + '<circle r="37" fill="none" stroke="#6a3c1b" stroke-width="2.1"/>'
          + '<circle r="33.2" fill="none" stroke="' + ring + '" stroke-width="2.3"/>'
          + '<circle r="35.4" fill="none" stroke="' + ring + '" stroke-width="1" opacity="0.5"/>'
          + '<ellipse cx="-12" cy="-17" rx="15" ry="7.5" fill="#fff7e2" opacity="0.28" transform="rotate(-28 -12 -17)"/>'
          + '<text class="piece-glyph emboss" y="15" text-anchor="middle" font-size="38.5">' + glyph + '</text>'
          + '<text class="piece-glyph ' + (isRed ? 'glyph-red' : 'glyph-black') + '" y="13.5" text-anchor="middle" font-size="38.5">' + glyph + '</text>'
          + '</g></g>';
      }
    }
    piecesLayer.innerHTML = html;
  }

  /* ------------------------------ 面板渲染 ------------------------------ */
  function reasonSentence(reason) {
    if (reason === 'checkmate') return '绝杀 · 将死对方，无子可解';
    if (reason === 'stalemate') return '困毙 · 对方无子可动，依规判负';
    return '对局结束';
  }

  function renderNotation() {
    const list = $('move-list');
    const hist = app.game.history;
    const rows = [];
    let cur = null;
    let lastEntry = null;
    for (let i = 0; i < hist.length; i++) {
      const e = hist[i];
      if (!cur || (e.side === RED && cur.red) || (cur.red && cur.black)) {
        cur = { red: null, black: null };
        rows.push(cur);
      }
      if (e.side === RED) cur.red = e; else cur.black = e;
      lastEntry = e;
    }
    let html = '';
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      html += '<li class="move-row"><span class="mv-no">' + (i + 1) + '.</span>';
      if (row.red) {
        html += '<span class="mv cell red' + (row.red === lastEntry ? ' current' : '') + '">' + row.red.notation + '</span>';
      } else {
        html += '<span class="mv cell empty">&nbsp;</span>';
      }
      if (row.black) {
        html += '<span class="mv cell black' + (row.black === lastEntry ? ' current' : '') + '">' + row.black.notation + '</span>';
      } else {
        html += '<span class="mv cell empty">&nbsp;</span>';
      }
      html += '</li>';
    }
    list.innerHTML = html;
    $('notation-empty').hidden = hist.length > 0;
    list.scrollTop = list.scrollHeight;
  }

  function renderPanel() {
    const g = app.game;
    const side = g.turn;
    const histLen = g.history.length;
    const round = Math.floor(histLen / 2) + 1;
    const diffInfo = AI.DIFFICULTIES[g.difficulty] || AI.DIFFICULTIES.medium;

    // 轮次徽章
    const badge = $('turn-badge');
    let badgeText = side === RED ? '帅' : '将';
    let badgeSide = side;
    if (g.over && g.winner) { badgeText = g.winner === RED ? '帅' : '将'; badgeSide = g.winner; }
    badge.textContent = badgeText;
    badge.classList.toggle('black', badgeSide === BLACK);
    badge.classList.toggle('thinking', app.aiThinking);

    // 主状态文字
    const label = $('turn-label');
    const sub = $('turn-sub');
    if (g.over) {
      label.textContent = g.winner ? G.sideName(g.winner) + '胜' : '和棋';
      const reasonName = g.reason === 'checkmate' ? '将死' : (g.reason === 'stalemate' ? '困毙' : '终局');
      sub.textContent = reasonName + ' · 共 ' + histLen + ' 步 · 可悔棋复盘或重开新局';
    } else if (app.aiThinking) {
      label.innerHTML = G.sideName(side) + '思考中<span class="dots"><i>.</i><i>.</i><i>.</i></span>';
      sub.textContent = 'AI 推演中 · ' + diffInfo.label + '（' + diffInfo.depth + ' 层）';
    } else {
      label.textContent = G.sideName(side) + '行棋';
      if (g.mode === 'ai') {
        sub.textContent = '第 ' + round + ' 回合 · 轮到你落子';
      } else {
        sub.textContent = '第 ' + round + ' 回合 · 双人对弈 · ' + G.sideName(side) + '落子';
      }
    }

    // 思考徽标
    const tb = $('thinking-badge');
    tb.hidden = !app.aiThinking;
    if (app.aiThinking) $('thinking-text').textContent = G.sideName(side) + '思考中';

    // 将军标签 / 模式标签
    $('check-tag').hidden = !(g.inCheck && !g.over);
    $('mode-tag').textContent = g.mode === 'ai'
      ? '人机对战 · ' + (g.humanSide === RED ? '执红先行' : '执黑后行')
      : '双人对弈';

    // 连续将军提示
    const hint = g.getPerpetualHint();
    const hb = $('hint-banner');
    hb.hidden = !hint.active;
    hb.textContent = hint.active ? hint.message : '';

    // 分段按钮选中态
    function setPressed(action, on) {
      const b = document.querySelector('[data-action="' + action + '"]');
      if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    setPressed('mode-ai', g.mode === 'ai');
    setPressed('mode-local', g.mode === 'local');
    setPressed('side-red', g.humanSide === RED);
    setPressed('side-black', g.humanSide === BLACK);
    setPressed('diff-easy', g.difficulty === 'easy');
    setPressed('diff-medium', g.difficulty === 'medium');
    setPressed('diff-hard', g.difficulty === 'hard');

    const localMode = g.mode === 'local';
    const sideWrap = $('side-group-wrap');
    sideWrap.classList.toggle('disabled', localMode);
    sideWrap.setAttribute('aria-disabled', localMode ? 'true' : 'false');
    const diffWrap = $('diff-group-wrap');
    diffWrap.classList.toggle('disabled', localMode);
    diffWrap.setAttribute('aria-disabled', localMode ? 'true' : 'false');
    $('diff-desc').textContent = localMode ? '双人模式不适用' : diffInfo.label + ' · ' + diffInfo.depth + ' 层搜索';

    const undoBtn = $('btn-undo');
    undoBtn.disabled = !g.canUndo();
    undoBtn.title = g.mode === 'ai' ? '人机悔棋：退回你上一次落子前' : '双人悔棋：回退一步';

    // 音效开关
    const sbtn = $('btn-sound');
    sbtn.setAttribute('aria-pressed', app.soundEnabled ? 'true' : 'false');
    sbtn.textContent = app.soundEnabled ? '♪ 音效开启' : '♪ 音效关闭';

    // 记谱
    renderNotation();

    // 棋盘状态类
    $('board-wrap').classList.toggle('thinking', app.aiThinking);
    board.classList.toggle('locked', app.aiThinking || g.over || !g.isHumanTurn());
    document.body.dataset.turn = side === RED ? 'red' : 'black';
    document.body.dataset.mode = g.mode;
  }

  function renderAll() {
    renderMarks();
    renderPieces();
    renderPanel();
  }

  /* ------------------------------ 提示与弹层 ------------------------------ */
  function showToast(msg) {
    const t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1500);
  }

  function showCheckOverlay() {
    const el = $('check-calligraphy');
    if (!el) return;
    el.classList.remove('show');
    // 强制重排以重启动画
    void el.offsetWidth;
    el.classList.add('show');
    app.checkOverlay = true;
    clearTimeout(app.checkTimer);
    app.checkTimer = setTimeout(function () {
      app.checkOverlay = false;
      el.classList.remove('show');
    }, 1260);
  }

  function clearResultTimer() {
    if (app.resultTimer) {
      clearTimeout(app.resultTimer);
      app.resultTimer = null;
    }
  }

  function hideResult() {
    clearResultTimer();
    app.resultEpoch++;
    app.resultOpen = false;
    app.pendingResult = null;
    app.lastResult = null;
    const ov = $('result-overlay');
    if (ov) ov.hidden = true;
  }

  function queueResult(res) {
    clearResultTimer();
    const epoch = ++app.resultEpoch;
    app.resultOpen = false;
    app.lastResult = null;
    app.pendingResult = {
      title: (res.winner === RED ? '红方' : '黑方') + '胜',
      subtitle: reasonSentence(res.reason),
      reason: res.reason,
      winner: res.winner,
      seal: res.reason === 'stalemate' ? '困' : '胜'
    };
    app.resultTimer = setTimeout(function () {
      app.resultTimer = null;
      if (epoch !== app.resultEpoch || !app.pendingResult) return;
      const r = app.pendingResult;
      $('result-seal').textContent = r.seal;
      $('result-title').textContent = r.title;
      $('result-sub').textContent = r.subtitle;
      $('result-overlay').hidden = false;
      app.lastResult = r;
      app.resultOpen = true;
    }, 580);
  }

  /* ------------------------------ 悔棋 / 设置 / 重开 / 翻转 ------------------------------ */
  function clearTransient() {
    app.selected = null;
    app.selectedTargets = [];
    app.landedSq = null;
  }

  function cancelAI() {
    app.aiEpoch++;
    if (app.aiSignal) app.aiSignal.cancelled = true;
    app.aiSignal = null;
    app.aiThinking = false;
  }

  function handleUndo() {
    if (!app.game.canUndo()) {
      showToast(app.game.mode === 'ai' && app.game.history.length > 0 ? '请待你落子之后再行悔棋' : '当前无可悔之棋');
      return;
    }
    cancelAI();
    hideResult();
    clearTransient();
    const n = app.game.undoForHuman();
    if (n > 0) {
      Sound.ensure();
      Sound.select();
    }
    renderAll();
  }

  function restartGame(fen) {
    cancelAI();
    hideResult();
    clearTransient();
    app.game.reset(fen);
    renderAll();
    maybeTriggerAI();
  }

  function handleMode(mode) {
    const next = mode === 'local' ? 'local' : 'ai';
    if (app.game.mode === next) return; // 点击当前模式不重开棋局
    cancelAI();
    hideResult();
    clearTransient();
    app.game.setup({ mode: next, humanSide: app.game.humanSide, difficulty: app.game.difficulty });
    renderAll();
    maybeTriggerAI();
  }

  function handleSide(side) {
    if (app.game.mode !== 'ai') return;
    if (app.game.humanSide === side) return; // 点击当前执子不重开棋局
    cancelAI();
    hideResult();
    clearTransient();
    app.game.setup({ mode: 'ai', humanSide: side === BLACK ? BLACK : RED, difficulty: app.game.difficulty });
    renderAll();
    maybeTriggerAI();
  }

  function handleDifficulty(key) {
    if (app.game.mode !== 'ai') return;
    if (AI.DIFFICULTIES[key] === undefined) return;
    if (app.game.difficulty === key) return;
    app.game.setDifficulty(key);
    if (app.aiThinking) {
      cancelAI();
      renderAll();
      maybeTriggerAI();
    } else {
      renderAll();
    }
    showToast('棋力已调为「' + AI.DIFFICULTIES[key].label + '」（' + AI.DIFFICULTIES[key].depth + ' 层）');
  }

  function handleFlip() {
    app.flipped = !app.flipped;
    renderStaticLayer();
    renderAll();
  }

  function handleSoundToggle() {
    app.soundEnabled = !app.soundEnabled;
    Sound.setEnabled(app.soundEnabled);
    if (app.soundEnabled) {
      Sound.ensure();
      Sound.select();
    }
    renderPanel();
    showToast(app.soundEnabled ? '音效已开启' : '音效已静音');
  }

  /* ------------------------------ 异步 AI 调度 ------------------------------ */
  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function startAI() {
    if (app.aiThinking) return;
    const g = app.game;
    if (g.mode !== 'ai' || g.over || !g.isAIControlled(g.turn)) return;
    Sound.ensure();
    const epoch = ++app.aiEpoch;
    const signal = { cancelled: false };
    app.aiSignal = signal;
    app.aiThinking = true;
    renderAll();
    const startedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());

    await wait(180);
    if (epoch !== app.aiEpoch || signal.cancelled) return;

    const depth = (AI.DIFFICULTIES[g.difficulty] || AI.DIFFICULTIES.medium).depth;
    let res;
    try {
      res = await AI.searchAsync(E.clonePosition(g.pos), { depth: depth, sliceMs: 10, signal: signal });
    } catch (err) {
      if (epoch === app.aiEpoch) {
        app.aiThinking = false;
        app.aiSignal = null;
        renderAll();
      }
      return;
    }
    if (epoch !== app.aiEpoch || signal.cancelled || !res || res.cancelled) return;

    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const elapsed = now - startedAt;
    if (elapsed < AI_MIN_THINK_MS) await wait(AI_MIN_THINK_MS - elapsed);
    if (epoch !== app.aiEpoch || signal.cancelled) return;

    app.aiThinking = false;
    app.aiSignal = null;
    if (g.over || !g.isAIControlled(g.turn) || res.move == null) {
      renderAll();
      return;
    }
    const result = g.playMove(res.move);
    if (!result.ok) {
      renderAll();
      return;
    }
    clearTransient();
    handleMoveOutcome(result);
  }

  function maybeTriggerAI() {
    const g = app.game;
    if (g.mode === 'ai' && !g.over && g.isAIControlled(g.turn)) startAI();
  }

  function handleMoveOutcome(res) {
    clearTransient();
    app.landedSq = res.to;
    const landed = res.to;
    setTimeout(function () {
      if (app.landedSq === landed) app.landedSq = null;
    }, 360);

    if (res.captured !== 0) Sound.woodKnock(true);
    else Sound.woodKnock(false);

    if (res.check) {
      showCheckOverlay();
      Sound.checkGong();
    }

    if (res.over) {
      // 本地双人：无论哪方取胜都奏庆祝动机；人机对战：我方胜奏凯歌，负则低回收束
      const celebratory = app.game.mode === 'ai' ? res.winner === app.game.humanSide : true;
      Sound.end(celebratory);
      queueResult(res);
    }

    renderAll();
    if (!res.over) maybeTriggerAI();
  }

  /* ------------------------------ 落子交互 ------------------------------ */
  function handleLogicalClick(r, c) {
    if (r < 0 || r > 9 || c < 0 || c > 8) return;
    if (app.resultOpen) return;
    if (app.aiThinking) {
      showToast(G.sideName(app.game.turn) + '正在思考，请稍候…');
      return;
    }
    const g = app.game;
    if (g.over) {
      showToast('本局已终，可悔棋复盘或重开新局');
      return;
    }
    if (!g.isHumanTurn()) return;

    const sqIdx = r * 9 + c;
    if (app.selected != null) {
      let move = -1;
      for (let i = 0; i < app.selectedTargets.length; i++) {
        if (E.moveTo(app.selectedTargets[i]) === sqIdx) { move = app.selectedTargets[i]; break; }
      }
      if (move !== -1) {
        const res = g.playMove(move);
        if (res.ok) {
          handleMoveOutcome(res);
          return;
        }
      }
    }

    const piece = g.board[sqIdx];
    if (piece !== 0 && E.sideOf(piece) === g.turn) {
      if (app.selected === sqIdx) {
        app.selected = null;
        app.selectedTargets = [];
      } else {
        app.selected = sqIdx;
        app.selectedTargets = g.legalMovesFrom(sqIdx);
        Sound.ensure();
        Sound.select();
      }
      renderAll();
    } else if (app.selected != null) {
      app.selected = null;
      app.selectedTargets = [];
      renderAll();
    }
  }

  function squareToClient(row, col) {
    const dp = logicalToDisplay(row, col);
    const rect = board.getBoundingClientRect();
    return {
      x: rect.left + (CX(dp.c) / SVG_W) * rect.width,
      y: rect.top + (CY(dp.r) / SVG_H) * rect.height
    };
  }

  function onBoardClick(evt) {
    const rect = board.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const vx = (evt.clientX - rect.left) / rect.width * SVG_W;
    const vy = (evt.clientY - rect.top) / rect.height * SVG_H;
    const dc = Math.round((vx - GRID.x0) / GRID.cell);
    const dr = Math.round((vy - GRID.y0) / GRID.cell);
    if (dc < 0 || dc > 8 || dr < 0 || dr > 9) return;
    const px = GRID.x0 + dc * GRID.cell;
    const py = GRID.y0 + dr * GRID.cell;
    const dist = Math.sqrt((vx - px) * (vx - px) + (vy - py) * (vy - py));
    if (dist > GRID.cell * 0.56) return;
    const logical = displayToLogical(dr, dc);
    handleLogicalClick(logical.r, logical.c);
  }

  /* ------------------------------ 事件绑定 ------------------------------ */
  function bindEvents() {
    board.addEventListener('click', onBoardClick);

    document.addEventListener('pointerdown', function () {
      if (app.soundEnabled) Sound.ensure();
    }, { passive: true });

    document.addEventListener('click', function (ev) {
      const target = ev.target && ev.target.closest ? ev.target.closest('[data-action]') : null;
      if (!target || target.disabled) return;
      const action = target.getAttribute('data-action');
      if (app.soundEnabled) Sound.ensure();
      switch (action) {
        case 'mode-ai': handleMode('ai'); break;
        case 'mode-local': handleMode('local'); break;
        case 'side-red': handleSide(RED); break;
        case 'side-black': handleSide(BLACK); break;
        case 'diff-easy': handleDifficulty('easy'); break;
        case 'diff-medium': handleDifficulty('medium'); break;
        case 'diff-hard': handleDifficulty('hard'); break;
        case 'undo': handleUndo(); break;
        case 'flip': handleFlip(); break;
        case 'restart': restartGame(); break;
        case 'modal-restart': restartGame(); break;
        case 'modal-close': hideResult(); renderAll(); break;
        case 'sound': handleSoundToggle(); break;
        default: break;
      }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && app.resultOpen) {
        hideResult();
        renderAll();
      }
    });
  }

  /* ------------------------------ 调试 / 集成测试钩子 ------------------------------ */
  function waitIdle(timeoutMs) {
    const limit = timeoutMs || 10000;
    return new Promise(function (resolve) {
      const deadline = Date.now() + limit;
      (function check() {
        if (!app.aiThinking) return resolve(true);
        if (Date.now() > deadline) return resolve(false);
        setTimeout(check, 20);
      })();
    });
  }

  function getStateSnapshot() {
    const gs = app.game.getState();
    let selected = null;
    if (app.selected != null) {
      selected = { sq: app.selected, row: E.rowOf(app.selected), col: E.colOf(app.selected) };
    }
    const legalTargets = app.selectedTargets.map(function (m) {
      const to = E.moveTo(m);
      return { move: m, from: E.moveFrom(m), to: to, row: E.rowOf(to), col: E.colOf(to) };
    });
    const diffInfo = AI.DIFFICULTIES[app.game.difficulty] || AI.DIFFICULTIES.medium;
    return Object.assign({}, gs, {
      aiSide: app.game.aiSide,
      depth: diffInfo.depth,
      diffLabel: diffInfo.label,
      flipped: app.flipped,
      selected: selected,
      legalTargets: legalTargets,
      aiThinking: app.aiThinking,
      checkOverlay: app.checkOverlay,
      resultOpen: app.resultOpen,
      result: app.lastResult ? Object.assign({}, app.lastResult) : null,
      pendingResult: app.pendingResult ? Object.assign({}, app.pendingResult) : null,
      soundEnabled: app.soundEnabled,
      soundLog: Sound.log.slice(),
      soundStats: Sound.stats(),
      pieceCount: document.querySelectorAll('#layer-pieces .piece').length,
      notationRows: document.querySelectorAll('#move-list .move-row').length,
      bannerText: $('hint-banner').hidden ? '' : $('hint-banner').textContent,
      turnLabel: $('turn-label').textContent,
      turnSub: $('turn-sub').textContent
    });
  }

  function setPosition(fen, opts) {
    opts = opts || {};
    cancelAI();
    hideResult();
    clearTransient();
    const patch = { fen: fen };
    if (opts.mode) patch.mode = opts.mode;
    if (opts.humanSide) patch.humanSide = opts.humanSide;
    if (opts.difficulty) patch.difficulty = opts.difficulty;
    app.game.setup(patch);
    renderAll();
    maybeTriggerAI();
  }

  /* ------------------------------ 初始化 ------------------------------ */
  function init() {
    board = $('board');
    board.innerHTML = DEFS_HTML + WOOD_LAYER_HTML
      + '<g id="layer-static"></g><g id="layer-marks"></g><g id="layer-pieces"></g>';
    staticLayer = $('layer-static');
    marksLayer = $('layer-marks');
    piecesLayer = $('layer-pieces');

    renderStaticLayer();
    bindEvents();
    renderAll();

    window.__xqAudioLog = Sound.log;
    window.XQApp = {
      version: '1.0.0',
      get game() { return app.game; },
      state: getStateSnapshot,
      clickSquare: function (row, col) { handleLogicalClick(row, col); },
      squareToClient: squareToClient,
      setPosition: setPosition,
      waitIdle: waitIdle,
      undo: handleUndo,
      restart: function () { restartGame(); },
      isThinking: function () { return app.aiThinking; },
      sound: Sound
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();