(function (root) {
  'use strict';

  const COLS = 10;
  const ROWS = 20;
  const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  const FALLBACK_COLORS = {
    I: '#00f6ff',
    O: '#ffe600',
    T: '#d400ff',
    S: '#39ff14',
    Z: '#ff2d55',
    J: '#3d7bff',
    L: '#ff9a1f',
  };

  const FALLBACK_SHAPES = {
    I: [
      [[0, 1], [1, 1], [2, 1], [3, 1]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[1, 0], [1, 1], [1, 2], [1, 3]],
    ],
    O: [
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
    ],
    T: [
      [[1, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [1, 2]],
      [[1, 0], [0, 1], [1, 1], [1, 2]],
    ],
    S: [
      [[1, 0], [2, 0], [0, 1], [1, 1]],
      [[1, 0], [1, 1], [2, 1], [2, 2]],
      [[1, 1], [2, 1], [0, 2], [1, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2]],
    ],
    Z: [
      [[0, 0], [1, 0], [1, 1], [2, 1]],
      [[2, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 0], [0, 1], [1, 1], [0, 2]],
    ],
    J: [
      [[0, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [0, 2], [1, 2]],
    ],
    L: [
      [[2, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1], [1, 2]],
    ],
  };

  const FONT = '"Segoe UI", "Trebuchet MS", sans-serif';
  const MONO = 'Consolas, "Courier New", monospace';

  function engine() {
    return root.NeonTetris || null;
  }

  function colors() {
    const nt = engine();
    return (nt && nt.COLORS) || FALLBACK_COLORS;
  }

  function shapes() {
    const nt = engine();
    return (nt && nt.SHAPES) || FALLBACK_SHAPES;
  }

  function colorOf(type) {
    const map = colors();
    return (type && map[type]) || '#9ad7ff';
  }

  function cellsOf(piece) {
    const nt = engine();
    if (nt && typeof nt.cellsOf === 'function') return nt.cellsOf(piece);
    const table = shapes();
    const rots = table[piece.type];
    if (!rots) return [];
    const cells = rots[piece.rot] || rots[0];
    const out = [];
    for (let i = 0; i < cells.length; i++) {
      out.push([piece.x + cells[i][0], piece.y + cells[i][1]]);
    }
    return out;
  }

  function parseHex(hex) {
    if (!hex || typeof hex !== 'string') return { r: 180, g: 220, b: 255 };
    let h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    const n = parseInt(h, 16);
    if (!Number.isFinite(n)) return { r: 180, g: 220, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgba(hex, a) {
    const c = parseHex(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }

  function mixHex(hex, other, t) {
    const a = parseHex(hex);
    const b = parseHex(other);
    const r = Math.round(a.r + (b.r - a.r) * t);
    const g = Math.round(a.g + (b.g - a.g) * t);
    const bl = Math.round(a.b + (b.b - a.b) * t);
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function pathRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rr);
      return;
    }
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function padNum(n, width) {
    let s = String(Math.max(0, n | 0));
    while (s.length < width) s = '0' + s;
    return s;
  }

  function createRenderer(canvas, options) {
    if (!canvas || typeof canvas.getContext !== 'function') {
      throw new Error('createRenderer requires a canvas element');
    }

    const opts = options || {};
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');

    const view = {
      cssW: 960,
      cssH: 720,
      dpr: 1,
      layout: null,
    };

    function readCssSize() {
      let w = 0;
      let h = 0;
      if (typeof canvas.getBoundingClientRect === 'function') {
        const rect = canvas.getBoundingClientRect();
        w = rect.width;
        h = rect.height;
      }
      if (w < 2) w = canvas.clientWidth || 0;
      if (h < 2) h = canvas.clientHeight || 0;
      if (w < 2 || h < 2) {
        const parent = canvas.parentElement;
        if (parent) {
          if (w < 2) w = parent.clientWidth || 0;
          if (h < 2) h = parent.clientHeight || 0;
        }
      }
      if (w < 2) w = (typeof window !== 'undefined' && window.innerWidth) || canvas.width || 960;
      if (h < 2) h = (typeof window !== 'undefined' && window.innerHeight) || canvas.height || 720;
      return { w: Math.max(1, w), h: Math.max(1, h) };
    }

    function currentDpr() {
      if (opts.pixelRatio) return Math.max(1, opts.pixelRatio);
      if (typeof window !== 'undefined' && window.devicePixelRatio) {
        return Math.max(1, window.devicePixelRatio);
      }
      return 1;
    }

    function computeLayout(cssW, cssH) {
      const compact = cssW < 640;
      const pad = Math.max(8, Math.min(cssW, cssH) * (compact ? 0.018 : 0.028));
      const hudH = Math.max(compact ? 42 : 52, Math.min(78, cssH * 0.1));
      const footerH = Math.max(compact ? 8 : 18, cssH * 0.02);
      const availW = Math.max(80, cssW - pad * 2);
      const availH = Math.max(120, cssH - pad * 2 - hudH - footerH);

      const sideUnits = compact ? 4.15 : 4.35;
      const gapUnits = 0.42;
      const totalUnitsW = COLS + sideUnits * 2 + gapUnits * 2;
      const cellFromW = availW / totalUnitsW;
      const cellFromH = availH / (ROWS + 0.15);
      const cell = Math.max(8, Math.floor(Math.min(cellFromW, cellFromH)));

      const boardW = cell * COLS;
      const boardH = cell * ROWS;
      const sideW = Math.round(cell * sideUnits);
      const gap = Math.round(cell * gapUnits);
      const totalW = sideW * 2 + gap * 2 + boardW;
      const originX = Math.round((cssW - totalW) / 2);
      const boardY = Math.round(pad + hudH + Math.max(0, (availH - boardH) / 2));
      const boardX = originX + sideW + gap;

      const holdH = Math.round(cell * 4.6);
      const nextH = Math.round(cell * 12.4);

      return {
        pad: pad,
        hudH: hudH,
        cell: cell,
        boardX: boardX,
        boardY: boardY,
        boardW: boardW,
        boardH: boardH,
        holdX: originX,
        holdY: boardY,
        holdW: sideW,
        holdH: holdH,
        nextX: boardX + boardW + gap,
        nextY: boardY,
        nextW: sideW,
        nextH: nextH,
        statsX: originX,
        statsY: boardY + holdH + Math.round(cell * 0.45),
        statsW: sideW,
        statsH: Math.max(cell * 3.2, boardH - holdH - cell * 0.45),
        showSideStats: !compact && boardH - holdH > cell * 3.4,
      };
    }

    function resize() {
      if (canvas.style) {
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        canvas.style.maxWidth = '100%';
        canvas.style.maxHeight = '100%';
      }
      const size = readCssSize();
      const dpr = currentDpr();
      const pixelW = Math.max(1, Math.round(size.w * dpr));
      const pixelH = Math.max(1, Math.round(size.h * dpr));
      if (canvas.width !== pixelW) canvas.width = pixelW;
      if (canvas.height !== pixelH) canvas.height = pixelH;
      view.cssW = size.w;
      view.cssH = size.h;
      view.dpr = dpr;
      view.layout = computeLayout(size.w, size.h);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    function ensureReady() {
      if (!view.layout || canvas.width < 2 || canvas.height < 2) resize();
    }

    function drawBackground(nowMs) {
      const w = view.cssW;
      const h = view.cssH;
      const t = (nowMs || 0) * 0.001;

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#07061a');
      sky.addColorStop(0.45, '#050510');
      sky.addColorStop(1, '#020208');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const bloomA = ctx.createRadialGradient(w * 0.5, h * 0.18, 10, w * 0.5, h * 0.2, w * 0.55);
      bloomA.addColorStop(0, 'rgba(0, 246, 255, 0.10)');
      bloomA.addColorStop(1, 'rgba(0, 246, 255, 0)');
      ctx.fillStyle = bloomA;
      ctx.fillRect(0, 0, w, h);

      const bloomB = ctx.createRadialGradient(w * 0.18, h * 0.82, 8, w * 0.2, h * 0.85, w * 0.4);
      bloomB.addColorStop(0, 'rgba(212, 0, 255, 0.08)');
      bloomB.addColorStop(1, 'rgba(212, 0, 255, 0)');
      ctx.fillStyle = bloomB;
      ctx.fillRect(0, 0, w, h);

      const bloomC = ctx.createRadialGradient(w * 0.86, h * 0.7, 8, w * 0.88, h * 0.72, w * 0.38);
      bloomC.addColorStop(0, 'rgba(255, 45, 85, 0.06)');
      bloomC.addColorStop(1, 'rgba(255, 45, 85, 0)');
      ctx.fillStyle = bloomC;
      ctx.fillRect(0, 0, w, h);

      drawPerspectiveGrid(w, h, t);
      drawStarfield(w, h, t);

      const vignette = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vignette.addColorStop(0.72, 'rgba(0, 0, 0, 0.28)');
      vignette.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = '#000000';
      const scanOff = ((nowMs || 0) * 0.035) % 4;
      for (let y = -4 + scanOff; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1.15);
      }
      ctx.restore();
    }

    function drawPerspectiveGrid(w, h, t) {
      const horizon = h * 0.16;
      const vanishX = w * 0.5;
      const scroll = (t * 0.18) % 1;

      ctx.save();
      ctx.lineWidth = 1;

      for (let i = 0; i < 18; i++) {
        const p = (i + scroll) / 18;
        const y = horizon + Math.pow(p, 1.55) * (h - horizon + 20);
        const alpha = 0.04 + p * 0.12;
        ctx.strokeStyle = 'rgba(0, 246, 255, ' + alpha + ')';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const cols = 16;
      for (let i = -cols; i <= cols; i++) {
        const xBottom = vanishX + i * (w / 10);
        const alpha = 0.05 + (1 - Math.min(1, Math.abs(i) / cols)) * 0.1;
        ctx.strokeStyle = 'rgba(80, 140, 255, ' + alpha + ')';
        ctx.beginPath();
        ctx.moveTo(vanishX, horizon);
        ctx.lineTo(xBottom, h + 8);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(0, 246, 255, 0.18)';
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      ctx.lineTo(w, horizon);
      ctx.stroke();
      ctx.restore();
    }

    function drawStarfield(w, h, t) {
      ctx.save();
      for (let i = 0; i < 42; i++) {
        const seed = i * 97.13;
        const x = ((seed * 13.7) % 1) * w;
        const y = ((seed * 7.3) % 1) * h * 0.7;
        const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (0.8 + (i % 5) * 0.3) + i));
        ctx.fillStyle = 'rgba(190, 240, 255, ' + (0.08 + tw * 0.22) + ')';
        ctx.fillRect(x, y, 1.4, 1.4);
      }
      ctx.restore();
    }

    function drawPanel(x, y, w, h, accent, dim) {
      ctx.save();
      ctx.globalAlpha = dim ? 0.42 : 1;
      pathRoundRect(ctx, x, y, w, h, 12);
      const fill = ctx.createLinearGradient(x, y, x, y + h);
      fill.addColorStop(0, 'rgba(12, 16, 36, 0.82)');
      fill.addColorStop(1, 'rgba(6, 8, 20, 0.9)');
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.shadowColor = accent;
      ctx.shadowBlur = dim ? 6 : 14;
      ctx.strokeStyle = rgba(accent, dim ? 0.28 : 0.7);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      pathRoundRect(ctx, x + 3, y + 3, w - 6, h - 6, 10);
      ctx.stroke();
      ctx.restore();
    }

    function drawLabel(text, x, y, color, size, align) {
      ctx.save();
      ctx.font = '700 ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    function drawCell(px, py, size, type, mode, alpha) {
      const color = colorOf(type);
      const inset = Math.max(1.2, size * 0.08);
      const x = px + inset;
      const y = py + inset;
      const s = size - inset * 2;
      const radius = Math.max(2.5, size * 0.18);
      const a = alpha == null ? 1 : alpha;

      ctx.save();
      ctx.globalAlpha = a;

      if (mode === 'ghost') {
        ctx.shadowColor = color;
        ctx.shadowBlur = size * 0.28;
        pathRoundRect(ctx, x, y, s, s, radius);
        ctx.fillStyle = rgba(color, 0.22);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = rgba(color, 0.9);
        ctx.lineWidth = Math.max(1.4, size * 0.07);
        ctx.stroke();
        ctx.restore();
        return;
      }

      ctx.shadowColor = color;
      ctx.shadowBlur = mode === 'locked' ? size * 0.42 : size * 0.55;

      const grad = ctx.createLinearGradient(x, y, x + s * 0.15, y + s);
      grad.addColorStop(0, mixHex(color, '#ffffff', 0.42));
      grad.addColorStop(0.38, color);
      grad.addColorStop(1, mixHex(color, '#050510', 0.38));
      pathRoundRect(ctx, x, y, s, s, radius);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = rgba('#ffffff', 0.28);
      ctx.lineWidth = Math.max(1, size * 0.045);
      ctx.stroke();

      pathRoundRect(ctx, x + s * 0.12, y + s * 0.1, s * 0.52, s * 0.22, radius * 0.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(x + s * 0.16, y + s * 0.62, s * 0.68, Math.max(1, s * 0.06));
      ctx.restore();
    }

    function drawBoardFrame(layout, nowMs) {
      const { boardX, boardY, boardW, boardH, cell } = layout;
      const pulse = 0.55 + 0.45 * Math.sin((nowMs || 0) * 0.003);

      ctx.save();
      pathRoundRect(ctx, boardX - 8, boardY - 8, boardW + 16, boardH + 16, 14);
      ctx.fillStyle = 'rgba(4, 6, 16, 0.88)';
      ctx.fill();

      ctx.shadowColor = '#00f6ff';
      ctx.shadowBlur = 18 + pulse * 8;
      ctx.strokeStyle = 'rgba(0, 246, 255, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = 'rgba(212, 0, 255, 0.28)';
      ctx.lineWidth = 1;
      pathRoundRect(ctx, boardX - 4, boardY - 4, boardW + 8, boardH + 8, 11);
      ctx.stroke();

      ctx.beginPath();
      ctx.rect(boardX, boardY, boardW, boardH);
      ctx.clip();

      ctx.fillStyle = 'rgba(3, 5, 14, 0.92)';
      ctx.fillRect(boardX, boardY, boardW, boardH);

      ctx.strokeStyle = 'rgba(0, 246, 255, 0.07)';
      ctx.lineWidth = 1;
      for (let x = 1; x < COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(boardX + x * cell + 0.5, boardY);
        ctx.lineTo(boardX + x * cell + 0.5, boardY + boardH);
        ctx.stroke();
      }
      for (let y = 1; y < ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(boardX, boardY + y * cell + 0.5);
        ctx.lineTo(boardX + boardW, boardY + y * cell + 0.5);
        ctx.stroke();
      }
      ctx.restore();

      const corner = Math.max(8, cell * 0.38);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 230, 0, 0.7)';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ffe600';
      ctx.shadowBlur = 8;
      const corners = [
        [boardX - 8, boardY - 8, 1, 1],
        [boardX + boardW + 8, boardY - 8, -1, 1],
        [boardX - 8, boardY + boardH + 8, 1, -1],
        [boardX + boardW + 8, boardY + boardH + 8, -1, -1],
      ];
      for (let i = 0; i < corners.length; i++) {
        const c = corners[i];
        ctx.beginPath();
        ctx.moveTo(c[0], c[1] + c[3] * corner);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(c[0] + c[2] * corner, c[1]);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawLockedBoard(state, layout) {
      const board = state.board;
      if (!board) return;
      const cell = layout.cell;
      for (let y = 0; y < ROWS; y++) {
        const row = board[y];
        if (!row) continue;
        for (let x = 0; x < COLS; x++) {
          const type = row[x];
          if (!type) continue;
          drawCell(layout.boardX + x * cell, layout.boardY + y * cell, cell, type, 'locked', 1);
        }
      }
    }

    function drawPieceCells(piece, layout, mode, alpha, yOverride) {
      if (!piece) return;
      const drawPiece = yOverride == null ? piece : { type: piece.type, rot: piece.rot, x: piece.x, y: yOverride };
      const cells = cellsOf(drawPiece);
      const cell = layout.cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.boardX, layout.boardY, layout.boardW, layout.boardH);
      ctx.clip();
      for (let i = 0; i < cells.length; i++) {
        const cx = cells[i][0];
        const cy = cells[i][1];
        if (cx < 0 || cx >= COLS || cy >= ROWS) continue;
        if (cy < 0) continue;
        drawCell(layout.boardX + cx * cell, layout.boardY + cy * cell, cell, piece.type, mode, alpha);
      }
      ctx.restore();
    }

    function drawClearingRows(state, layout, nowMs) {
      const rows = state.clearingRows;
      if (!rows || !rows.length) return;
      const pulse = 0.5 + 0.5 * Math.sin((nowMs || 0) * 0.045);
      const cell = layout.cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.boardX, layout.boardY, layout.boardW, layout.boardH);
      ctx.clip();
      for (let i = 0; i < rows.length; i++) {
        const y = rows[i];
        if (y < 0 || y >= ROWS) continue;
        const py = layout.boardY + y * cell;
        const g = ctx.createLinearGradient(layout.boardX, py, layout.boardX + layout.boardW, py);
        g.addColorStop(0, 'rgba(0, 246, 255, ' + (0.18 + pulse * 0.25) + ')');
        g.addColorStop(0.5, 'rgba(255, 255, 255, ' + (0.42 + pulse * 0.4) + ')');
        g.addColorStop(1, 'rgba(0, 246, 255, ' + (0.18 + pulse * 0.25) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(layout.boardX, py, layout.boardW, cell);
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 16;
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.18 + pulse * 0.22) + ')';
        ctx.fillRect(layout.boardX, py + cell * 0.35, layout.boardW, cell * 0.3);
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }

    function drawTrails(fx, layout) {
      const trail = fx && fx.trail;
      if (!trail || !trail.length) return;
      const cell = layout.cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.boardX - 2, layout.boardY - 2, layout.boardW + 4, layout.boardH + 4);
      ctx.clip();
      ctx.lineCap = 'round';
      for (let i = 0; i < trail.length; i++) {
        const t = trail[i];
        const life = t.life == null ? 0 : t.life;
        const alpha = clamp(life / 0.18, 0, 1);
        if (alpha <= 0) continue;
        const x = layout.boardX + (t.x + 0.5) * cell;
        const y0 = layout.boardY + t.y0 * cell;
        const y1 = layout.boardY + (t.y1 + 1) * cell;
        const color = t.color || '#00f6ff';
        const grad = ctx.createLinearGradient(x, y0, x, y1);
        grad.addColorStop(0, rgba(color, 0));
        grad.addColorStop(0.55, rgba(color, 0.18 * alpha));
        grad.addColorStop(1, rgba(color, 0.7 * alpha));
        ctx.strokeStyle = grad;
        ctx.lineWidth = cell * 0.42;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14 * alpha;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawParticles(fx, layout) {
      const particles = fx && fx.particles;
      if (!particles || !particles.length) return;
      const cell = layout.cell;
      const sizeScale = cell / 28;
      ctx.save();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const maxLife = p.maxLife || 1;
        const a = clamp((p.life || 0) / maxLife, 0, 1);
        if (a <= 0) continue;
        const px = layout.boardX + p.x * cell;
        const py = layout.boardY + p.y * cell;
        const r = Math.max(1.1, (p.size || 2.4) * sizeScale * (0.55 + a * 0.45));
        const color = p.color || '#00f6ff';
        ctx.globalAlpha = a;
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawFlash(fx, layout) {
      const flash = fx && fx.flash ? fx.flash : 0;
      if (flash <= 0) return;
      const a = clamp(flash, 0, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(180, 255, 255, ' + a * 0.28 + ')';
      ctx.fillRect(0, 0, view.cssW, view.cssH);
      ctx.fillStyle = 'rgba(255, 255, 255, ' + a * 0.42 + ')';
      ctx.fillRect(layout.boardX, layout.boardY, layout.boardW, layout.boardH);
      ctx.restore();
    }

    function drawFloats(fx, layout) {
      const floats = fx && fx.floats;
      if (!floats || !floats.length) return;
      const cx = layout.boardX + layout.boardW / 2;
      const baseY = layout.boardY + layout.boardH * 0.38;
      const size = Math.max(22, layout.cell * 0.92);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + size + 'px ' + FONT;
      ctx.lineJoin = 'round';
      for (let i = 0; i < floats.length; i++) {
        const f = floats[i];
        const maxLife = f.maxLife || 1;
        const a = clamp((f.life || 0) / maxLife, 0, 1);
        if (a <= 0) continue;
        const y = baseY + (f.y || 0) + i * (size * 0.95);
        const color = f.color || '#ffffff';
        ctx.globalAlpha = a;
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = Math.max(4, size * 0.16);
        ctx.strokeStyle = 'rgba(2, 6, 16, 0.92)';
        ctx.strokeText(f.text || '', cx, y);
        ctx.fillStyle = color;
        ctx.fillText(f.text || '', cx, y);
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.strokeText(f.text || '', cx, y);
      }
      ctx.restore();
    }

    function previewBounds(type) {
      const table = shapes();
      const cells = (table[type] && table[type][0]) || [];
      let minX = 4;
      let minY = 4;
      let maxX = 0;
      let maxY = 0;
      for (let i = 0; i < cells.length; i++) {
        const x = cells[i][0];
        const y = cells[i][1];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      return { cells: cells, minX: minX, minY: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    }

    function drawPreview(type, cx, cy, cell, alpha) {
      if (!type) return;
      const b = previewBounds(type);
      const ox = cx - (b.w * cell) / 2;
      const oy = cy - (b.h * cell) / 2;
      for (let i = 0; i < b.cells.length; i++) {
        const x = b.cells[i][0] - b.minX;
        const y = b.cells[i][1] - b.minY;
        drawCell(ox + x * cell, oy + y * cell, cell, type, 'active', alpha);
      }
    }

    function drawHold(state, layout) {
      const dim = state.canHold === false;
      drawPanel(layout.holdX, layout.holdY, layout.holdW, layout.holdH, '#00f6ff', dim);
      drawLabel('HOLD', layout.holdX + layout.holdW / 2, layout.holdY + layout.cell * 0.55, dim ? '#6f8aa0' : '#00f6ff', Math.max(11, layout.cell * 0.38));
      const previewCell = layout.cell * (layout.cell < 22 ? 0.86 : 0.72);
      drawPreview(state.hold, layout.holdX + layout.holdW / 2, layout.holdY + layout.holdH * 0.58, previewCell, dim ? 0.38 : 1);
    }

    function drawNext(state, layout) {
      drawPanel(layout.nextX, layout.nextY, layout.nextW, layout.nextH, '#d400ff', false);
      drawLabel('NEXT', layout.nextX + layout.nextW / 2, layout.nextY + layout.cell * 0.55, '#d400ff', Math.max(11, layout.cell * 0.38));
      const next = state.next || [];
      const slotH = (layout.nextH - layout.cell * 1.1) / 3;
      const previewCell = layout.cell * (layout.cell < 22 ? 0.78 : 0.62);
      for (let i = 0; i < 3; i++) {
        const cy = layout.nextY + layout.cell * 1.15 + slotH * i + slotH * 0.5;
        if (i > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(212, 0, 255, 0.18)';
          ctx.beginPath();
          ctx.moveTo(layout.nextX + 12, cy - slotH * 0.5);
          ctx.lineTo(layout.nextX + layout.nextW - 12, cy - slotH * 0.5);
          ctx.stroke();
          ctx.restore();
        }
        drawPreview(next[i], layout.nextX + layout.nextW / 2, cy, previewCell * (i === 0 ? 1.08 : 0.92), i === 0 ? 1 : 0.78);
      }
    }

    function drawSideStats(state, layout) {
      if (!layout.showSideStats) return;
      drawPanel(layout.statsX, layout.statsY, layout.statsW, layout.statsH, '#3d7bff', false);
      const x = layout.statsX + layout.statsW / 2;
      let y = layout.statsY + layout.cell * 0.7;
      const gap = Math.max(28, layout.cell * 1.15);
      const items = [
        ['SCORE', padNum(state.score, 6), '#ffe600'],
        ['LINES', padNum(state.lines, 3), '#00f6ff'],
        ['LEVEL', padNum(state.level, 2), '#39ff14'],
        ['BEST', padNum(state.highScore, 6), '#ff9a1f'],
      ];
      for (let i = 0; i < items.length; i++) {
        drawLabel(items[i][0], x, y, 'rgba(190, 220, 255, 0.7)', Math.max(10, layout.cell * 0.3));
        ctx.save();
        ctx.font = '700 ' + Math.max(13, layout.cell * 0.48) + 'px ' + MONO;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = items[i][2];
        ctx.shadowColor = items[i][2];
        ctx.shadowBlur = 10;
        ctx.fillText(items[i][1], x, y + layout.cell * 0.48);
        ctx.restore();
        y += gap;
        if (y > layout.statsY + layout.statsH - layout.cell * 0.4) break;
      }
    }

    function drawHud(state, layout) {
      const w = view.cssW;
      const y = layout.pad + layout.hudH * 0.38;
      ctx.save();
      ctx.font = '800 ' + Math.max(16, layout.cell * 0.62) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8f7ff';
      ctx.shadowColor = '#00f6ff';
      ctx.shadowBlur = 16;
      ctx.fillText('NEON TETRIS', w / 2, y);
      ctx.restore();

      const hudY = layout.pad + layout.hudH * 0.78;
      const labels = [
        ['SCORE', padNum(state.score, 6)],
        ['LINES', padNum(state.lines, 3)],
        ['LEVEL', padNum(state.level, 2)],
        ['BEST', padNum(state.highScore, 6)],
      ];
      const span = Math.min(view.cssW - layout.pad * 2, layout.boardW + layout.holdW + layout.nextW);
      const start = (view.cssW - span) / 2;
      const slot = span / 4;
      for (let i = 0; i < labels.length; i++) {
        const x = start + slot * i + slot / 2;
        drawLabel(labels[i][0] + '  ' + labels[i][1], x, hudY, i === 0 ? '#ffe600' : '#9ad7ff', Math.max(10, layout.cell * 0.32));
      }

      if (state.combo > 0 && (state.status === 'playing' || state.status === 'clearing')) {
        drawLabel('COMBO x' + (state.combo + 1), w / 2, layout.boardY + layout.boardH + layout.cell * 0.55, '#ff2d55', Math.max(12, layout.cell * 0.4));
      }

      if (state.muted) {
        drawLabel('MUTED', view.cssW - layout.pad, layout.pad + 10, '#6f8aa0', 11, 'right');
      }
    }

    function drawAttract(layout, nowMs) {
      const t = (nowMs || 0) * 0.001;
      const cell = layout.cell;
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.boardX, layout.boardY, layout.boardW, layout.boardH);
      ctx.clip();
      for (let i = 0; i < 7; i++) {
        const type = TYPES[i];
        const fall = ((t * (0.35 + i * 0.07) + i * 0.37) % 1.35) * (ROWS + 4) - 3;
        const col = (i * 3 + 1) % 7;
        const piece = { type: type, rot: Math.floor(t * 0.6 + i) % 4, x: col, y: Math.floor(fall) };
        const cells = cellsOf(piece);
        for (let c = 0; c < cells.length; c++) {
          const cx = cells[c][0];
          const cy = cells[c][1];
          if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) continue;
          drawCell(layout.boardX + cx * cell, layout.boardY + cy * cell, cell, type, 'locked', 0.28);
        }
      }
      ctx.restore();

      const titleY = layout.boardY + layout.boardH * 0.42;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.max(20, layout.cell * 0.95) + 'px ' + FONT;
      ctx.shadowColor = '#00f6ff';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#e8f7ff';
      ctx.fillText('NEON TETRIS', layout.boardX + layout.boardW / 2, titleY);
      ctx.shadowBlur = 8;
      ctx.font = '600 ' + Math.max(11, layout.cell * 0.38) + 'px ' + FONT;
      ctx.fillStyle = 'rgba(180, 230, 255, 0.8)';
      ctx.fillText('PRESS START', layout.boardX + layout.boardW / 2, titleY + layout.cell * 1.15);
      ctx.restore();
    }

    function drawStatusOverlay(state, layout) {
      if (state.status === 'paused' || state.status === 'gameover') {
        ctx.save();
        ctx.fillStyle = 'rgba(2, 4, 12, 0.55)';
        ctx.fillRect(layout.boardX, layout.boardY, layout.boardW, layout.boardH);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const title = state.status === 'paused' ? 'PAUSED' : 'GAME OVER';
        const color = state.status === 'paused' ? '#00f6ff' : '#ff2d55';
        ctx.font = '800 ' + Math.max(20, layout.cell * 0.9) + 'px ' + FONT;
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = color;
        ctx.fillText(title, layout.boardX + layout.boardW / 2, layout.boardY + layout.boardH * 0.46);
        ctx.restore();
      }
    }

    function emptyState() {
      return {
        status: 'menu',
        board: [],
        active: null,
        ghostY: null,
        hold: null,
        canHold: true,
        next: [],
        score: 0,
        lines: 0,
        level: 1,
        combo: -1,
        highScore: 0,
        muted: false,
        clearingRows: [],
        fx: { shake: 0, flash: 0, floats: [], particles: [], trail: [] },
      };
    }

    function draw(state, nowMs) {
      ensureReady();
      const s = state || emptyState();
      const fx = s.fx || emptyState().fx;
      const layout = view.layout;
      const t = nowMs || 0;

      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.clearRect(0, 0, view.cssW, view.cssH);

      ctx.save();
      const shake = fx.shake || 0;
      if (shake > 0) {
        const sx = Math.sin(t * 0.073) * shake + Math.sin(t * 0.131) * shake * 0.35;
        const sy = Math.cos(t * 0.091) * shake * 0.75;
        ctx.translate(sx, sy);
      }

      drawBackground(t);
      drawHud(s, layout);
      drawHold(s, layout);
      drawNext(s, layout);
      drawSideStats(s, layout);
      drawBoardFrame(layout, t);

      if (s.status === 'menu') {
        drawAttract(layout, t);
      } else {
        drawLockedBoard(s, layout);
        drawTrails(fx, layout);
        if (s.active && s.ghostY != null) {
          drawPieceCells(s.active, layout, 'ghost', 1, s.ghostY);
        }
        if (s.active) {
          const lockPulse = s.locking ? 0.82 + 0.18 * Math.sin(t * 0.02) : 1;
          drawPieceCells(s.active, layout, 'active', lockPulse, null);
        }
        drawClearingRows(s, layout, t);
        drawStatusOverlay(s, layout);
      }

      drawParticles(fx, layout);
      drawFlash(fx, layout);
      drawFloats(fx, layout);
      ctx.restore();
    }

    resize();

    return {
      resize: resize,
      draw: draw,
    };
  }

  if (root.NeonTetris) {
    root.NeonTetris.createRenderer = createRenderer;
  }
  root.NeonTetrisRenderer = { createRenderer: createRenderer };
})(typeof globalThis !== 'undefined' ? globalThis : this);
