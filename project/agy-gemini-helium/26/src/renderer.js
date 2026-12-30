(function (global) {
  'use strict';

  const MazeLab = (global.MazeLab = global.MazeLab || {});
  const CELL_WALL = MazeLab.CELL_WALL !== undefined ? MazeLab.CELL_WALL : 1;
  const CELL_MUD = MazeLab.CELL_MUD !== undefined ? MazeLab.CELL_MUD : 2;
  const MUD_COST = MazeLab.MUD_COST !== undefined ? MazeLab.MUD_COST : 5;

  const CLOSED_ANIM_MS = 280;
  const OPEN_ANIM_MS = 180;
  const WALL_POP_MS = 190;
  const PATH_REVEAL_MIN_MS = 260;
  const PATH_REVEAL_MAX_MS = 780;
  const GRID_PADDING = 10;

  const STATE_NONE = 0;
  const STATE_OPEN = 1;
  const STATE_CLOSED = 2;
  const STATE_PATH = 3;

  // Color palette (dark blueprint obsidian lab)
  const COL_BG = '#0a101d';
  const COL_FLOOR = '#0f172a';
  const COL_GRID_LINE = '#1b2740';
  const COL_FRAME_BORDER = '#233350';
  const COL_FRAME_INNER = 'rgba(148, 163, 184, 0.08)';
  const COL_FRAME_SHADOW = 'rgba(2, 6, 23, 0.65)';

  const COL_WALL_SHADOW = '#1e293b';
  const COL_WALL_FACE = '#334155';
  const COL_WALL_HIGHLIGHT = '#475569';

  const COL_MUD_BASE = '#6b2f0e';
  const COL_MUD_INNER = '#78350f';
  const COL_MUD_SPECK = '#92400e';
  const COL_MUD_DARK = 'rgba(67, 20, 7, 0.52)';
  const COL_MUD_LIGHT = 'rgba(217, 119, 6, 0.36)';
  const COL_MUD_RIM = 'rgba(180, 83, 9, 0.65)';

  const COL_OPEN_BORDER = '#22d3ee';
  const COL_START = '#10b981';
  const COL_START_TOP = '#34d399';
  const COL_START_LIP = '#047857';
  const COL_END = '#f43f5e';
  const COL_END_TOP = '#fb7185';
  const COL_END_LIP = '#be123c';

  const COL_PATH_GOLD = '#fbbf24';
  const COL_PATH_CORE = '#fef08a';

  // Closed set interpolation stops: deep indigo -> electric blue -> luminous sky cyan
  const CLOSED_STOP_0 = [30, 58, 138]; // #1e3a8a
  const CLOSED_STOP_1 = [2, 132, 199]; // #0284c7
  const CLOSED_STOP_2 = [56, 189, 248]; // #38bdf8

  const LUT_SIZE = 256;
  const CLOSED_FILL_LUT = new Array(LUT_SIZE);
  const CLOSED_MUD_LUT = new Array(LUT_SIZE);
  const CLOSED_EDGE_LUT = new Array(LUT_SIZE);

  (function buildColorLUTs() {
    for (let i = 0; i < LUT_SIZE; i++) {
      const t = i / (LUT_SIZE - 1);
      let r;
      let g;
      let b;
      if (t <= 0.5) {
        const k = t * 2;
        r = Math.round(CLOSED_STOP_0[0] + (CLOSED_STOP_1[0] - CLOSED_STOP_0[0]) * k);
        g = Math.round(CLOSED_STOP_0[1] + (CLOSED_STOP_1[1] - CLOSED_STOP_0[1]) * k);
        b = Math.round(CLOSED_STOP_0[2] + (CLOSED_STOP_1[2] - CLOSED_STOP_0[2]) * k);
      } else {
        const k = (t - 0.5) * 2;
        r = Math.round(CLOSED_STOP_1[0] + (CLOSED_STOP_2[0] - CLOSED_STOP_1[0]) * k);
        g = Math.round(CLOSED_STOP_1[1] + (CLOSED_STOP_2[1] - CLOSED_STOP_1[1]) * k);
        b = Math.round(CLOSED_STOP_1[2] + (CLOSED_STOP_2[2] - CLOSED_STOP_1[2]) * k);
      }
      CLOSED_FILL_LUT[i] = `rgba(${r},${g},${b},0.88)`;
      CLOSED_MUD_LUT[i] = `rgba(${r},${g},${b},0.26)`;
      const er = Math.min(255, r + 42);
      const eg = Math.min(255, g + 46);
      const eb = Math.min(255, b + 36);
      CLOSED_EDGE_LUT[i] = `rgba(${er},${eg},${eb},0.34)`;
    }
  })();

  function getNow() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function easeOutBack(t, overshoot) {
    const c1 = overshoot !== undefined ? overshoot : 1.35;
    const c3 = c1 + 1;
    const u = t - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  }

  function easeOutCubic(t) {
    const u = 1 - t;
    return 1 - u * u * u;
  }

  function deterministicHash(n) {
    let x = (n + 0x9e3779b9) | 0;
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return (x ^ (x >>> 16)) >>> 0;
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (radius <= 0.1) {
      ctx.rect(x, y, w, h);
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function fillRoundedRect(ctx, x, y, w, h, r) {
    traceRoundedRect(ctx, x, y, w, h, r);
    ctx.fill();
  }

  function strokeRoundedRect(ctx, x, y, w, h, r) {
    traceRoundedRect(ctx, x, y, w, h, r);
    ctx.stroke();
  }

  class MazeRenderer {
    constructor(canvas, grid) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext('2d') : null;

      this.grid = null;
      this.stateArr = new Uint8Array(0);
      this.openBirth = new Float64Array(0);
      this.closedBirth = new Float64Array(0);
      this.closedOrder = new Int32Array(0);
      this.wallPopBirth = new Float64Array(0);
      this._pathSet = new Uint8Array(0);

      this.maxClosedOrder = 0;
      this._closedCursor = 0;
      this._openCount = 0;

      this.pathIndices = [];
      this.pathRevealStart = 0;
      this.pathRevealDuration = 0;
      this.pathRevealComplete = false;

      // Scratch arrays for zero-allocation path polyline rendering
      this._ptX = new Float32Array(0);
      this._ptY = new Float32Array(0);
      this._segLen = new Float32Array(0);

      this.hoverIdx = -1;
      this.draggingEndpoint = null;

      this.cellSize = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      this.width = 0;
      this.height = 0;
      this.dpr = 1;

      if (grid) {
        this.setGrid(grid);
      }
    }

    setGrid(grid) {
      this.grid = grid || null;
      const size = this.grid ? this.grid.size : 0;

      this.stateArr = new Uint8Array(size);
      this.openBirth = new Float64Array(size);
      this.closedBirth = new Float64Array(size);
      this.closedOrder = new Int32Array(size);
      this.closedOrder.fill(-1);
      this.wallPopBirth = new Float64Array(size);
      this._pathSet = new Uint8Array(size);

      this.maxClosedOrder = 0;
      this._closedCursor = 0;
      this._openCount = 0;

      this.pathIndices = [];
      this.pathRevealStart = 0;
      this.pathRevealDuration = 0;
      this.pathRevealComplete = false;
      this.hoverIdx = -1;

      if (size > this._ptX.length) {
        this._ptX = new Float32Array(size + 1);
        this._ptY = new Float32Array(size + 1);
        this._segLen = new Float32Array(size + 1);
      }
    }

    resize() {
      if (!this.canvas) return this.getMetrics();
      const parent = this.canvas.parentElement;
      let width = 0;
      let height = 0;
      if (parent) {
        const cs = typeof window !== 'undefined' && window.getComputedStyle
          ? window.getComputedStyle(parent)
          : null;
        const padL = cs ? parseFloat(cs.paddingLeft) || 0 : 0;
        const padR = cs ? parseFloat(cs.paddingRight) || 0 : 0;
        const padT = cs ? parseFloat(cs.paddingTop) || 0 : 0;
        const padB = cs ? parseFloat(cs.paddingBottom) || 0 : 0;
        width = Math.max(0, Math.floor(parent.clientWidth - padL - padR));
        height = Math.max(0, Math.floor(parent.clientHeight - padT - padB));
      } else {
        const rect = this.canvas.getBoundingClientRect();
        width = Math.max(0, Math.floor(rect.width));
        height = Math.max(0, Math.floor(rect.height));
      }
      const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);

      let cellSize = 0;
      let offsetX = 0;
      let offsetY = 0;

      if (this.grid && width > 0 && height > 0) {
        const availW = Math.max(0, width - GRID_PADDING * 2);
        const availH = Math.max(0, height - GRID_PADDING * 2);
        const raw = Math.min(availW / this.grid.cols, availH / this.grid.rows);
        if (raw > 0) {
          cellSize = raw >= 12 ? Math.floor(raw) : raw;
          offsetX = Math.floor((width - cellSize * this.grid.cols) * 0.5);
          offsetY = Math.floor((height - cellSize * this.grid.rows) * 0.5);
        }
      }

      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.cellSize = cellSize;
      this.offsetX = offsetX;
      this.offsetY = offsetY;

      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      const targetW = Math.max(1, Math.round(width * dpr));
      const targetH = Math.max(1, Math.round(height * dpr));
      if (this.canvas.width !== targetW) {
        this.canvas.width = targetW;
      }
      if (this.canvas.height !== targetH) {
        this.canvas.height = targetH;
      }
      if (this.ctx) {
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      return this.getMetrics();
    }

    getMetrics() {
      return {
        cellSize: this.cellSize,
        offsetX: this.offsetX,
        offsetY: this.offsetY,
        width: this.width,
        height: this.height,
        dpr: this.dpr,
      };
    }

    hitTest(clientX, clientY) {
      if (!this.canvas || !this.grid || this.cellSize <= 0) return -1;
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? this.width / rect.width : 1;
      const scaleY = rect.height > 0 ? this.height / rect.height : 1;
      const x = (clientX - rect.left) * scaleX - this.offsetX;
      const y = (clientY - rect.top) * scaleY - this.offsetY;
      if (x < 0 || y < 0) return -1;

      const col = Math.floor(x / this.cellSize);
      const row = Math.floor(y / this.cellSize);
      if (col < 0 || col >= this.grid.cols || row < 0 || row >= this.grid.rows) {
        return -1;
      }
      return row * this.grid.cols + col;
    }

    clearSearchState() {
      this.stateArr.fill(STATE_NONE);
      this.openBirth.fill(0);
      this.closedBirth.fill(0);
      this.closedOrder.fill(-1);
      this._pathSet.fill(0);
      this.maxClosedOrder = 0;
      this._closedCursor = 0;
      this._openCount = 0;
      this.pathIndices = [];
      this.pathRevealStart = 0;
      this.pathRevealDuration = 0;
      this.pathRevealComplete = false;
    }

    markWallPop(idx, now) {
      if (idx < 0 || idx >= this.wallPopBirth.length) return;
      this.wallPopBirth[idx] = now !== undefined ? now : getNow();
    }

    clearWallPops() {
      this.wallPopBirth.fill(0);
    }

    applySearchEvent(event, closedRank, maxRankHint, now) {
      if (!event || !this.grid) return;
      const idx = event.idx;
      if (idx < 0 || idx >= this.grid.size) return;
      const ts = now !== undefined ? now : getNow();

      if (event.type === 'open') {
        if (this.stateArr[idx] === STATE_NONE) {
          this.stateArr[idx] = STATE_OPEN;
          this.openBirth[idx] = ts;
          this._openCount++;
        }
      } else if (event.type === 'close') {
        if (this.stateArr[idx] === STATE_OPEN && this._openCount > 0) {
          this._openCount--;
        }
        this.stateArr[idx] = STATE_CLOSED;
        this.openBirth[idx] = 0;
        this.closedBirth[idx] = ts;

        const rank = typeof closedRank === 'number' && closedRank >= 0 ? closedRank : this._closedCursor++;
        if (rank >= this._closedCursor) {
          this._closedCursor = rank + 1;
        }
        this.closedOrder[idx] = rank;
        if (rank > this.maxClosedOrder) {
          this.maxClosedOrder = rank;
        }
        if (typeof maxRankHint === 'number' && maxRankHint > this.maxClosedOrder) {
          this.maxClosedOrder = maxRankHint;
        }
      }
    }

    applyInstantSearchResult(result, now) {
      this.clearSearchState();
      if (!result || !this.grid) return;
      void now;

      const size = this.grid.size;
      const closed = result.closedSet || [];
      const closedLen = closed.length;
      for (let i = 0; i < closedLen; i++) {
        const idx = closed[i];
        if (idx < 0 || idx >= size) continue;
        this.stateArr[idx] = STATE_CLOSED;
        this.closedOrder[idx] = i;
        this.closedBirth[idx] = 0;
        this.openBirth[idx] = 0;
      }
      this.maxClosedOrder = closedLen > 1 ? closedLen - 1 : 0;
      this._closedCursor = closedLen;

      const open = result.openSet || [];
      let openCount = 0;
      for (let i = 0; i < open.length; i++) {
        const idx = open[i];
        if (idx < 0 || idx >= size) continue;
        if (this.stateArr[idx] === STATE_CLOSED) continue;
        this.stateArr[idx] = STATE_OPEN;
        this.openBirth[idx] = 0;
        openCount++;
      }
      this._openCount = openCount;

      const path = result.path || [];
      this.pathIndices = path.slice();
      this.pathRevealStart = 0;
      this.pathRevealDuration = 0;
      this.pathRevealComplete = path.length > 0;
      for (let i = 0; i < path.length; i++) {
        const idx = path[i];
        if (idx < 0 || idx >= size) continue;
        this.stateArr[idx] = STATE_PATH;
        this._pathSet[idx] = 1;
      }
    }

    startPathReveal(path, now) {
      if (!this.grid) return;
      const size = this.grid.size;

      // Clean any previous path flags cleanly back to closed/none
      for (let i = 0; i < this.pathIndices.length; i++) {
        const oldIdx = this.pathIndices[i];
        if (oldIdx >= 0 && oldIdx < size) {
          this._pathSet[oldIdx] = 0;
          if (this.stateArr[oldIdx] === STATE_PATH) {
            this.stateArr[oldIdx] = this.closedOrder[oldIdx] >= 0 ? STATE_CLOSED : STATE_NONE;
          }
        }
      }

      if (!path || path.length === 0) {
        this.pathIndices = [];
        this.pathRevealStart = 0;
        this.pathRevealDuration = 0;
        this.pathRevealComplete = false;
        return;
      }

      this.pathIndices = path.slice();
      for (let i = 0; i < this.pathIndices.length; i++) {
        const idx = this.pathIndices[i];
        if (idx >= 0 && idx < size) {
          this._pathSet[idx] = 1;
          this.stateArr[idx] = STATE_PATH;
        }
      }

      if (this.pathIndices.length === 1) {
        this.pathRevealStart = 0;
        this.pathRevealDuration = 0;
        this.pathRevealComplete = true;
        return;
      }

      this.pathRevealStart = now !== undefined ? now : getNow();
      this.pathRevealDuration = Math.min(
        PATH_REVEAL_MAX_MS,
        Math.max(PATH_REVEAL_MIN_MS, this.pathIndices.length * 14)
      );
      this.pathRevealComplete = false;
    }

    setHoverIdx(idx) {
      if (this.grid && typeof idx === 'number' && idx >= 0 && idx < this.grid.size) {
        this.hoverIdx = idx;
      } else {
        this.hoverIdx = -1;
      }
    }

    setDraggingEndpoint(kind) {
      this.draggingEndpoint = kind === 'start' || kind === 'end' ? kind : null;
    }

    render(now) {
      const ctx = this.ctx;
      const grid = this.grid;
      if (!ctx || !grid || this.cellSize <= 0 || this.width <= 0 || this.height <= 0) {
        return false;
      }

      const ts = now !== undefined ? now : getNow();
      const dpr = this.dpr;
      const cs = this.cellSize;
      const ox = this.offsetX;
      const oy = this.offsetY;
      const cols = grid.cols;
      const rows = grid.rows;
      const size = grid.size;
      const cells = grid.cells;
      const gridW = cols * cs;
      const gridH = rows * cs;
      const outerRadius = Math.min(10, Math.max(4, cs * 0.34));
      const tileRadius = Math.min(4.2, Math.max(1.2, cs * 0.16));
      const tileGap = cs >= 14 ? 0.85 : cs >= 8 ? 0.45 : 0.2;

      let needsNextFrame = true; // Start/End halos breathe smoothly

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Canvas backdrop
      ctx.fillStyle = COL_BG;
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle dark lift under grid panel
      ctx.save();
      traceRoundedRect(ctx, ox - 1, oy - 1, gridW + 2, gridH + 3, outerRadius + 1);
      ctx.fillStyle = COL_FRAME_SHADOW;
      ctx.fill();
      ctx.restore();

      // 2. Clip inside rounded outer frame for floor, grid lines, and cell layers
      ctx.save();
      traceRoundedRect(ctx, ox, oy, gridW, gridH, outerRadius);
      ctx.clip();

      // Floor fill
      ctx.fillStyle = COL_FLOOR;
      ctx.fillRect(ox, oy, gridW, gridH);

      // Subtle batched blueprint grid lines
      ctx.beginPath();
      const gridLineWidth = Math.max(0.75, Math.min(1, 1 / dpr));
      for (let c = 1; c < cols; c++) {
        const x = ox + c * cs;
        const sx = cs >= 12 ? Math.round(x) + 0.5 : x;
        ctx.moveTo(sx, oy);
        ctx.lineTo(sx, oy + gridH);
      }
      for (let r = 1; r < rows; r++) {
        const y = oy + r * cs;
        const sy = cs >= 12 ? Math.round(y) + 0.5 : y;
        ctx.moveTo(ox, sy);
        ctx.lineTo(ox + gridW, sy);
      }
      ctx.strokeStyle = COL_GRID_LINE;
      ctx.lineWidth = gridLineWidth;
      ctx.stroke();

      const stateArr = this.stateArr;
      const openBirth = this.openBirth;
      const closedBirth = this.closedBirth;
      const closedOrder = this.closedOrder;
      const wallPopBirth = this.wallPopBirth;
      const maxOrder = Math.max(1, this.maxClosedOrder);

      // 3. Mud base tiles + deterministic organic speckles
      const mudPad = Math.max(0.5, tileGap);
      const mudRadius = Math.max(1, tileRadius * 0.9);
      const mudLineW = Math.max(0.75, Math.min(1.2, cs * 0.05));
      for (let idx = 0; idx < size; idx++) {
        if (cells[idx] !== CELL_MUD || grid.isEndpoint(idx)) continue;
        const c = idx % cols;
        const r = (idx / cols) | 0;
        const x = ox + c * cs + mudPad;
        const y = oy + r * cs + mudPad;
        const w = cs - mudPad * 2;
        const h = cs - mudPad * 2;
        if (w <= 0 || h <= 0) continue;

        ctx.fillStyle = COL_MUD_BASE;
        fillRoundedRect(ctx, x, y, w, h, mudRadius);

        if (cs >= 10) {
          ctx.fillStyle = COL_MUD_INNER;
          fillRoundedRect(ctx, x + 1, y + 1, w - 2, Math.max(1, h - 2.4), Math.max(0.8, mudRadius - 0.8));

          // Deterministic organic soil speckles
          const h0 = deterministicHash(idx * 3 + 1);
          const h1 = deterministicHash(idx * 3 + 7);
          const speckCount = cs >= 18 ? 5 : 3;
          for (let s = 0; s < speckCount; s++) {
            const shift = (s * 5) % 24;
            const src = s < 3 ? h0 : h1;
            const fx = 0.16 + (((src >>> shift) & 0xff) / 255) * 0.68;
            const fy = 0.16 + (((src >>> ((shift + 7) % 24)) & 0xff) / 255) * 0.68;
            const rad = Math.max(0.8, cs * (0.045 + ((src >>> ((shift + 3) % 24)) & 0x7) * 0.008));
            ctx.fillStyle = s === 0 ? COL_MUD_DARK : s === speckCount - 1 ? COL_MUD_LIGHT : COL_MUD_SPECK;
            ctx.beginPath();
            ctx.arc(x + w * fx, y + h * fy, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.strokeStyle = COL_MUD_RIM;
        ctx.lineWidth = mudLineW;
        strokeRoundedRect(ctx, x + 0.35, y + 0.35, w - 0.7, h - 0.7, mudRadius);
      }

      // 4. Closed set (visited wave ripple)
      for (let idx = 0; idx < size; idx++) {
        const st = stateArr[idx];
        if (st !== STATE_CLOSED && st !== STATE_PATH) continue;
        const order = closedOrder[idx];
        if (order < 0) continue;
        if (cells[idx] === CELL_WALL && !grid.isEndpoint(idx)) continue;

        const isMud = cells[idx] === CELL_MUD && !grid.isEndpoint(idx);
        const birth = closedBirth[idx];
        let scale = 1;
        let crest = 0;

        if (birth > 0) {
          const raw = (ts - birth) / CLOSED_ANIM_MS;
          if (raw >= 1) {
            closedBirth[idx] = 0;
          } else {
            needsNextFrame = true;
            const p = raw < 0 ? 0 : raw;
            scale = 0.24 + 0.76 * easeOutBack(p, 1.25);
            if (scale > 1.06) scale = 1.06;
            if (p < 0.55) {
              const cp = 1 - p / 0.55;
              crest = cp * cp * (isMud ? 0.32 : 0.5);
            }
          }
        }

        const c = idx % cols;
        const r = (idx / cols) | 0;
        const baseW = cs - tileGap * 2;
        const baseH = cs - tileGap * 2;
        const drawW = baseW * scale;
        const drawH = baseH * scale;
        if (drawW <= 0 || drawH <= 0) continue;
        const cx = ox + (c + 0.5) * cs;
        const cy = oy + (r + 0.5) * cs;
        const x = cx - drawW * 0.5;
        const y = cy - drawH * 0.5;

        const tNorm = Math.max(0, Math.min(1, order / maxOrder));
        const bucket = Math.min(LUT_SIZE - 1, Math.max(0, Math.round(tNorm * (LUT_SIZE - 1))));

        ctx.fillStyle = isMud ? CLOSED_MUD_LUT[bucket] : CLOSED_FILL_LUT[bucket];
        fillRoundedRect(ctx, x, y, drawW, drawH, tileRadius * scale);

        if (cs >= 12) {
          ctx.strokeStyle = isMud ? 'rgba(245,158,11,0.72)' : CLOSED_EDGE_LUT[bucket];
          ctx.lineWidth = isMud ? 1.15 : 0.8;
          strokeRoundedRect(ctx, x + 0.4, y + 0.4, drawW - 0.8, drawH - 0.8, tileRadius * scale);
        }

        if (crest > 0.01) {
          ctx.fillStyle = `rgba(186,230,253,${crest.toFixed(3)})`;
          fillRoundedRect(ctx, x, y, drawW, drawH, tileRadius * scale);
        }
      }

      // 5. Open set (waiting frontier)
      if (this._openCount > 0) {
        const openBorderW = Math.max(0.9, Math.min(1.65, cs * 0.08));
        const openPad = tileGap + openBorderW * 0.4;
        for (let idx = 0; idx < size; idx++) {
          if (stateArr[idx] !== STATE_OPEN) continue;
          if (cells[idx] === CELL_WALL && !grid.isEndpoint(idx)) continue;

          const isMud = cells[idx] === CELL_MUD && !grid.isEndpoint(idx);
          const birth = openBirth[idx];
          let scale = 1;
          if (birth > 0) {
            const raw = (ts - birth) / OPEN_ANIM_MS;
            if (raw >= 1) {
              openBirth[idx] = 0;
            } else {
              needsNextFrame = true;
              const p = raw < 0 ? 0 : raw;
              scale = 0.42 + 0.58 * easeOutCubic(p);
            }
          }

          const c = idx % cols;
          const r = (idx / cols) | 0;
          const pulse = 0.5 + 0.5 * Math.sin(ts * 0.0052 + (c + r) * 0.16);
          const fillAlpha = isMud ? 0.24 + pulse * 0.14 : 0.32 + pulse * 0.18;

          const baseW = cs - openPad * 2;
          const baseH = cs - openPad * 2;
          const drawW = baseW * scale;
          const drawH = baseH * scale;
          if (drawW <= 0 || drawH <= 0) continue;
          const cx = ox + (c + 0.5) * cs;
          const cy = oy + (r + 0.5) * cs;
          const x = cx - drawW * 0.5;
          const y = cy - drawH * 0.5;

          ctx.fillStyle = `rgba(8,145,178,${fillAlpha.toFixed(3)})`;
          fillRoundedRect(ctx, x, y, drawW, drawH, tileRadius * scale);

          ctx.strokeStyle = COL_OPEN_BORDER;
          ctx.lineWidth = openBorderW;
          strokeRoundedRect(ctx, x, y, drawW, drawH, tileRadius * scale);

          if (cs >= 16 && scale > 0.7) {
            ctx.fillStyle = `rgba(165,243,252,${(0.38 + pulse * 0.34).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.max(1.2, cs * 0.1), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 6. Beveled raised slate wall tiles
      const wallPad = Math.max(0.45, tileGap);
      const wallRadius = Math.min(4.2, Math.max(1, cs * 0.15));
      const bevelLip = Math.max(1.2, Math.min(2.8, cs * 0.13));
      for (let idx = 0; idx < size; idx++) {
        if (cells[idx] !== CELL_WALL || grid.isEndpoint(idx)) continue;

        const birth = wallPopBirth[idx];
        let scale = 1;
        let popFlash = 0;
        if (birth > 0) {
          const raw = (ts - birth) / WALL_POP_MS;
          if (raw >= 1) {
            wallPopBirth[idx] = 0;
          } else {
            needsNextFrame = true;
            const p = raw < 0 ? 0 : raw;
            scale = 0.36 + 0.64 * easeOutBack(p, 1.55);
            if (scale > 1.07) scale = 1.07;
            if (p < 0.6) {
              popFlash = (1 - p / 0.6) * 0.35;
            }
          }
        }

        const c = idx % cols;
        const r = (idx / cols) | 0;
        const baseW = cs - wallPad * 2;
        const baseH = cs - wallPad * 2;
        const drawW = baseW * scale;
        const drawH = baseH * scale;
        if (drawW <= 0 || drawH <= 0) continue;
        const cx = ox + (c + 0.5) * cs;
        const cy = oy + (r + 0.5) * cs;
        const x = cx - drawW * 0.5;
        const y = cy - drawH * 0.5;
        const rad = wallRadius * scale;

        // Lower shadow base
        ctx.fillStyle = COL_WALL_SHADOW;
        fillRoundedRect(ctx, x, y, drawW, drawH, rad);

        // Raised slate face
        const faceH = Math.max(1, drawH - bevelLip * scale);
        ctx.fillStyle = COL_WALL_FACE;
        fillRoundedRect(ctx, x, y, drawW, faceH, rad);

        // Top inner highlight bevel
        if (cs >= 8 && faceH > 2.5) {
          const hiInset = Math.max(0.9, drawW * 0.1);
          const hiH = Math.max(1, Math.min(2.2, faceH * 0.22));
          ctx.fillStyle = COL_WALL_HIGHLIGHT;
          fillRoundedRect(ctx, x + hiInset, y + 0.9, Math.max(1, drawW - hiInset * 2), hiH, Math.min(1.4, hiH * 0.5));
        }

        if (popFlash > 0.01) {
          ctx.fillStyle = `rgba(203,213,225,${popFlash.toFixed(3)})`;
          fillRoundedRect(ctx, x, y, drawW, drawH, rad);
        }
      }

      // 7. Mud weight badges (`5`) when cellSize >= 15
      if (cs >= 15) {
        const fontSize = Math.max(8, Math.floor(cs * 0.44));
        ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const badgeText = String(MUD_COST);

        for (let idx = 0; idx < size; idx++) {
          if (cells[idx] !== CELL_MUD || grid.isEndpoint(idx)) continue;
          const st = stateArr[idx];
          const c = idx % cols;
          const r = (idx / cols) | 0;
          const cx = ox + (c + 0.5) * cs;
          const cy = oy + (r + 0.5) * cs + 0.5;

          if (st === STATE_PATH) {
            ctx.fillStyle = 'rgba(254, 243, 199, 0.58)';
          } else if (st === STATE_CLOSED || st === STATE_OPEN) {
            ctx.fillStyle = 'rgba(254, 243, 199, 0.80)';
          } else {
            ctx.fillStyle = 'rgba(253, 230, 138, 0.90)';
          }
          ctx.fillText(badgeText, cx, cy);
        }
      }

      // 8. Final radiant golden shortest path (wash + multi-layer polyline + flowing dashes/beads)
      const pathLen = this.pathIndices.length;
      if (pathLen > 0) {
        this._renderPath(ctx, ts, cs, ox, oy, cols, grid, tileGap, tileRadius);
      }

      ctx.restore(); // End rounded frame clip

      // Crisp outer rounded blueprint border
      ctx.strokeStyle = COL_FRAME_BORDER;
      ctx.lineWidth = 1.5;
      strokeRoundedRect(ctx, ox - 0.25, oy - 0.25, gridW + 0.5, gridH + 0.5, outerRadius);

      if (cs >= 10) {
        ctx.strokeStyle = COL_FRAME_INNER;
        ctx.lineWidth = 1;
        strokeRoundedRect(ctx, ox + 1, oy + 1, gridW - 2, gridH - 2, Math.max(2, outerRadius - 1));
      }

      // 9. Hover reticle
      if (this.hoverIdx >= 0 && this.hoverIdx < size && !this.draggingEndpoint) {
        this._renderHoverReticle(ctx, this.hoverIdx, grid, cs, ox, oy, tileRadius);
      }

      // 10. Start & End beacons (always sharp on top, halos breathe smoothly)
      this._renderEndpointBeacon(ctx, grid.startIdx, 'start', ts, cs, ox, oy, cols);
      this._renderEndpointBeacon(ctx, grid.endIdx, 'end', ts, cs, ox, oy, cols);

      return needsNextFrame;
    }

    _renderPath(ctx, ts, cs, ox, oy, cols, grid, tileGap, tileRadius) {
      const path = this.pathIndices;
      const len = path.length;
      const cells = grid.cells;

      if (len === 1) {
        const idx = path[0];
        if (cells[idx] !== CELL_WALL || grid.isEndpoint(idx)) {
          const c = idx % cols;
          const r = (idx / cols) | 0;
          ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
          fillRoundedRect(
            ctx,
            ox + c * cs + tileGap,
            oy + r * cs + tileGap,
            cs - tileGap * 2,
            cs - tileGap * 2,
            tileRadius
          );
        }
        return;
      }

      // Compute reveal progress
      let revealRatio = 1;
      if (!this.pathRevealComplete) {
        const dur = this.pathRevealDuration > 0 ? this.pathRevealDuration : 400;
        const raw = (ts - this.pathRevealStart) / dur;
        if (raw >= 1) {
          this.pathRevealComplete = true;
          revealRatio = 1;
        } else {
          const clamped = raw < 0 ? 0 : raw;
          revealRatio = 1 - Math.pow(1 - clamped, 1.55);
        }
      }

      const segFloat = revealRatio * (len - 1);
      const fullSegs = Math.min(len - 1, Math.floor(segFloat));
      const frac = this.pathRevealComplete ? 0 : segFloat - fullSegs;
      const washLimit = this.pathRevealComplete ? len : Math.min(len, fullSegs + (frac > 0.35 ? 2 : 1));

      // Warm golden translucent wash beneath revealed path tiles
      for (let i = 0; i < washLimit; i++) {
        const idx = path[i];
        if (cells[idx] === CELL_WALL && !grid.isEndpoint(idx)) continue;
        const c = idx % cols;
        const r = (idx / cols) | 0;
        const isMud = cells[idx] === CELL_MUD && !grid.isEndpoint(idx);
        const x = ox + c * cs + tileGap;
        const y = oy + r * cs + tileGap;
        const w = cs - tileGap * 2;
        const h = cs - tileGap * 2;

        ctx.fillStyle = isMud ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 191, 36, 0.14)';
        fillRoundedRect(ctx, x, y, w, h, tileRadius);
        if (cs >= 12) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
          ctx.lineWidth = 0.85;
          strokeRoundedRect(ctx, x + 0.4, y + 0.4, w - 0.8, h - 0.8, tileRadius);
        }
      }

      // Build polyline vertices and cumulative segment lengths in scratch typed arrays
      const ptX = this._ptX;
      const ptY = this._ptY;
      const segLen = this._segLen;
      let vertCount = 0;
      let totalLen = 0;

      for (let i = 0; i <= fullSegs; i++) {
        const idx = path[i];
        const vx = ox + ((idx % cols) + 0.5) * cs;
        const vy = oy + (((idx / cols) | 0) + 0.5) * cs;
        ptX[vertCount] = vx;
        ptY[vertCount] = vy;
        if (vertCount > 0) {
          const dx = vx - ptX[vertCount - 1];
          const dy = vy - ptY[vertCount - 1];
          totalLen += Math.hypot(dx, dy);
          segLen[vertCount - 1] = totalLen;
        }
        vertCount++;
      }

      if (!this.pathRevealComplete && fullSegs < len - 1 && frac > 0.001) {
        const nextIdx = path[fullSegs + 1];
        const nx = ox + ((nextIdx % cols) + 0.5) * cs;
        const ny = oy + (((nextIdx / cols) | 0) + 0.5) * cs;
        const prevX = ptX[vertCount - 1];
        const prevY = ptY[vertCount - 1];
        const hx = prevX + (nx - prevX) * frac;
        const hy = prevY + (ny - prevY) * frac;
        ptX[vertCount] = hx;
        ptY[vertCount] = hy;
        totalLen += Math.hypot(hx - prevX, hy - prevY);
        segLen[vertCount - 1] = totalLen;
        vertCount++;
      }

      if (vertCount < 2 || totalLen <= 0.1) return;

      const tracePolyline = () => {
        ctx.beginPath();
        ctx.moveTo(ptX[0], ptY[0]);
        for (let i = 1; i < vertCount; i++) {
          ctx.lineTo(ptX[i], ptY[i]);
        }
      };

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Layer 1: Wide outer amber bloom (no shadowBlur cost)
      tracePolyline();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.lineWidth = Math.max(4, cs * 0.58);
      ctx.stroke();

      // Layer 2: Mid golden glow halo
      tracePolyline();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.36)';
      ctx.lineWidth = Math.max(2.8, cs * 0.36);
      ctx.stroke();

      // Layer 3: Main radiant gold stroke (single lightweight shadow pass)
      tracePolyline();
      ctx.strokeStyle = COL_PATH_GOLD;
      ctx.lineWidth = Math.max(2, cs * 0.23);
      ctx.shadowColor = 'rgba(251, 191, 36, 0.62)';
      ctx.shadowBlur = Math.min(12, cs * 0.45);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Layer 4: Crisp luminous pale-gold core
      tracePolyline();
      ctx.strokeStyle = COL_PATH_CORE;
      ctx.lineWidth = Math.max(1, cs * 0.095);
      ctx.stroke();

      // Layer 5: Flowing cream-white light dashes gliding from start toward end
      const dashLen = Math.max(6, cs * 0.58);
      const gapLen = Math.max(14, cs * 1.45);
      const dashCycle = dashLen + gapLen;
      const flowSpeed = Math.max(36, cs * 2.5);
      const dashOffset = -((ts * 0.001 * flowSpeed) % dashCycle);

      tracePolyline();
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.88)';
      ctx.lineWidth = Math.max(1.15, cs * 0.115);
      ctx.setLineDash([dashLen, gapLen]);
      ctx.lineDashOffset = dashOffset;
      ctx.stroke();
      ctx.setLineDash([]);

      // Layer 6: Gliding round cream-white energy beads along polyline arc length
      const beadSpacing = Math.max(64, cs * 4.2);
      const beadSpeed = Math.max(48, cs * 3.1);
      const beadPhase = (ts * 0.001 * beadSpeed) % beadSpacing;
      const beadRadius = Math.max(1.6, cs * 0.115);
      const beadHalo = beadRadius * 2.1;

      let segIdx = 0;
      for (let dist = beadPhase; dist < totalLen - cs * 0.3; dist += beadSpacing) {
        while (segIdx < vertCount - 2 && segLen[segIdx] < dist) {
          segIdx++;
        }
        const prevDist = segIdx === 0 ? 0 : segLen[segIdx - 1];
        const sLen = segLen[segIdx] - prevDist;
        if (sLen <= 0.001) continue;
        const t = (dist - prevDist) / sLen;
        const bx = ptX[segIdx] + (ptX[segIdx + 1] - ptX[segIdx]) * t;
        const by = ptY[segIdx] + (ptY[segIdx + 1] - ptY[segIdx]) * t;

        ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
        ctx.beginPath();
        ctx.arc(bx, by, beadHalo, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(bx, by, beadRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Leading spark during progressive reveal animation
      if (!this.pathRevealComplete) {
        const hx = ptX[vertCount - 1];
        const hy = ptY[vertCount - 1];
        ctx.fillStyle = 'rgba(254, 240, 138, 0.42)';
        ctx.beginPath();
        ctx.arc(hx, hy, Math.max(4, cs * 0.34), 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hx, hy, Math.max(2, cs * 0.15), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _renderHoverReticle(ctx, idx, grid, cs, ox, oy, tileRadius) {
      const cols = grid.cols;
      const c = idx % cols;
      const r = (idx / cols) | 0;
      const x = ox + c * cs + 1;
      const y = oy + r * cs + 1;
      const w = cs - 2;
      const h = cs - 2;
      if (w <= 0 || h <= 0) return;

      let color = 'rgba(148, 163, 184, 0.65)';
      if (idx === grid.startIdx) {
        color = 'rgba(52, 211, 153, 0.92)';
      } else if (idx === grid.endIdx) {
        color = 'rgba(251, 113, 133, 0.92)';
      }

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, Math.min(1.6, cs * 0.065));
      strokeRoundedRect(ctx, x, y, w, h, tileRadius);

      // Subtle blueprint corner ticks on comfortable cell sizes
      if (cs >= 16) {
        const tick = Math.min(5, cs * 0.22);
        ctx.beginPath();
        // Top-left
        ctx.moveTo(x - 0.5, y + tick);
        ctx.lineTo(x - 0.5, y - 0.5);
        ctx.lineTo(x + tick, y - 0.5);
        // Top-right
        ctx.moveTo(x + w - tick, y - 0.5);
        ctx.lineTo(x + w + 0.5, y - 0.5);
        ctx.lineTo(x + w + 0.5, y + tick);
        // Bottom-right
        ctx.moveTo(x + w + 0.5, y + h - tick);
        ctx.lineTo(x + w + 0.5, y + h + 0.5);
        ctx.lineTo(x + w - tick, y + h + 0.5);
        // Bottom-left
        ctx.moveTo(x + tick, y + h + 0.5);
        ctx.lineTo(x - 0.5, y + h + 0.5);
        ctx.lineTo(x - 0.5, y + h - tick);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }

    _renderEndpointBeacon(ctx, idx, kind, ts, cs, ox, oy, cols) {
      if (idx < 0 || !this.grid || idx >= this.grid.size) return;

      const isStart = kind === 'start';
      const isDragging = this.draggingEndpoint === kind;
      const c = idx % cols;
      const r = (idx / cols) | 0;
      const cx = ox + (c + 0.5) * cs;
      const cy = oy + (r + 0.5) * cs;

      const phase = isStart ? ts * 0.004 : ts * 0.004 + Math.PI * 0.65;
      const breath = 0.5 + 0.5 * Math.sin(phase);

      // Soft breathing halo ring
      const haloRadius = cs * (0.48 + breath * 0.16 + (isDragging ? 0.12 : 0));
      const haloAlpha = isDragging ? 0.48 + breath * 0.2 : 0.22 + breath * 0.16;
      const haloColor = isStart
        ? `rgba(16,185,129,${haloAlpha.toFixed(3)})`
        : `rgba(244,63,94,${haloAlpha.toFixed(3)})`;

      ctx.save();
      ctx.strokeStyle = haloColor;
      ctx.lineWidth = Math.max(1.2, cs * (isDragging ? 0.1 : 0.07));
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Drag highlight ring
      if (isDragging) {
        ctx.strokeStyle = isStart ? 'rgba(110, 231, 183, 0.92)' : 'rgba(253, 164, 175, 0.92)';
        ctx.lineWidth = Math.max(1.6, cs * 0.09);
        ctx.beginPath();
        ctx.arc(cx, cy, cs * 0.68, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Beacon body scale
      const scale = isDragging ? 1.12 : 1;
      const pad = Math.max(0.8, cs * 0.06);
      const size = (cs - pad * 2) * scale;
      const x = cx - size * 0.5;
      const y = cy - size * 0.5;
      const radius = Math.min(5.5, Math.max(2, size * 0.24));
      const lip = Math.max(1.2, Math.min(2.6, size * 0.11));

      // Lower shadow lip
      ctx.fillStyle = isStart ? COL_START_LIP : COL_END_LIP;
      fillRoundedRect(ctx, x, y, size, size, radius);

      // Vibrant face
      const faceH = Math.max(1, size - lip);
      ctx.fillStyle = isStart ? COL_START : COL_END;
      fillRoundedRect(ctx, x, y, size, faceH, radius);

      // Subtle top inner sheen
      if (size >= 10) {
        ctx.fillStyle = isStart ? COL_START_TOP : COL_END_TOP;
        fillRoundedRect(
          ctx,
          x + size * 0.16,
          y + Math.max(0.8, size * 0.05),
          size * 0.68,
          Math.max(1, Math.min(2.1, size * 0.09)),
          1.2
        );
      }

      // Crisp centered white vector glyph
      const faceCy = y + faceH * 0.5;
      if (isStart) {
        // Origin forward arrow/chevron glyph
        const g = Math.max(2.6, size * 0.25);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - g * 0.68, faceCy - g * 0.88);
        ctx.lineTo(cx + g * 0.92, faceCy);
        ctx.lineTo(cx - g * 0.68, faceCy + g * 0.88);
        ctx.closePath();
        ctx.fill();
        if (size >= 12) {
          ctx.lineWidth = Math.max(1, size * 0.08);
          ctx.stroke();
        }
      } else {
        // Concentric target bullseye glyph
        const outerR = Math.max(2.8, size * 0.28);
        const innerR = Math.max(1.2, size * 0.105);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, size * 0.095);
        ctx.beginPath();
        ctx.arc(cx, faceCy, outerR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, faceCy, innerR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  MazeLab.MazeRenderer = MazeRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
