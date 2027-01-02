/**
 * Conway's Game of Life - High-Performance HTML5 Canvas 2D Renderer
 * Supports classic monochrome mode and Age Heat / Neon Trail mode.
 * Pure vanilla JavaScript, zero external dependencies.
 */
(function (root) {
  'use strict';

  const AGE_LUT_MAX = 256;
  const TRAIL_BUCKETS = 64;
  const TRAIL_RENDER_CUTOFF = 0.015;
  const MAJOR_GRID_INTERVAL = 10;

  // Color stops for cell survival age:
  // Age 1 (newborn): bright electric cyan
  // Age 2-4: vivid cyan-aqua -> electric sky blue
  // Age 5-14: deep sapphire blue -> electric indigo
  // Age 15-36: royal violet -> orchid-magenta
  // Age 37+: purple-gold -> luminous amber-gold (plateauing past ~120)
  const AGE_STOPS = [
    { age: 1, r: 110, g: 250, b: 255 },
    { age: 2, r: 64, g: 228, b: 255 },
    { age: 4, r: 48, g: 178, b: 255 },
    { age: 7, r: 38, g: 118, b: 240 },
    { age: 14, r: 94, g: 88, b: 246 },
    { age: 22, r: 146, g: 78, b: 236 },
    { age: 36, r: 206, g: 86, b: 206 },
    { age: 56, r: 238, g: 126, b: 152 },
    { age: 84, r: 252, g: 178, b: 116 },
    { age: 120, r: 255, g: 222, b: 128 },
  ];

  // Precomputed lookup tables for zero per-cell string allocation at 60fps
  const AGE_RGB_LUT = new Uint8Array((AGE_LUT_MAX + 1) * 3);
  const AGE_COLOR_LUT = new Array(AGE_LUT_MAX + 1);
  const TRAIL_COLOR_LUT = new Array(TRAIL_BUCKETS + 1);

  function computeAgeRGB(age) {
    if (age <= AGE_STOPS[0].age) {
      return [AGE_STOPS[0].r, AGE_STOPS[0].g, AGE_STOPS[0].b];
    }
    const last = AGE_STOPS[AGE_STOPS.length - 1];
    if (age >= last.age) {
      return [last.r, last.g, last.b];
    }
    for (let i = 0; i < AGE_STOPS.length - 1; i++) {
      const a = AGE_STOPS[i];
      const b = AGE_STOPS[i + 1];
      if (age >= a.age && age <= b.age) {
        const t = (age - a.age) / (b.age - a.age);
        return [
          Math.round(a.r + (b.r - a.r) * t),
          Math.round(a.g + (b.g - a.g) * t),
          Math.round(a.b + (b.b - a.b) * t),
        ];
      }
    }
    return [last.r, last.g, last.b];
  }

  for (let age = 0; age <= AGE_LUT_MAX; age++) {
    const rgb = computeAgeRGB(age < 1 ? 1 : age);
    const base = age * 3;
    AGE_RGB_LUT[base] = rgb[0];
    AGE_RGB_LUT[base + 1] = rgb[1];
    AGE_RGB_LUT[base + 2] = rgb[2];
    AGE_COLOR_LUT[age] = 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  TRAIL_COLOR_LUT[0] = 'rgba(78,88,204,0)';
  for (let bucket = 1; bucket <= TRAIL_BUCKETS; bucket++) {
    const t = bucket / TRAIL_BUCKETS;
    // Soft dim indigo echo fading up toward cool cyan-teal immediately after death
    const r = Math.round(78 + (56 - 78) * t);
    const g = Math.round(88 + (208 - 88) * t);
    const b = Math.round(204 + (238 - 204) * t);
    const alpha = Math.min(0.42, 0.42 * Math.pow(t, 1.35));
    TRAIL_COLOR_LUT[bucket] =
      'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(3) + ')';
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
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

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function normalizeAge(age) {
    const n = Math.floor(Number(age));
    if (!Number.isFinite(n) || n < 1) return 1;
    return n > AGE_LUT_MAX ? AGE_LUT_MAX : n;
  }

  class LifeRenderer {
    /**
     * Return [r, g, b] tuple for cell survival age >= 1.
     */
    static getAgeRGB(age) {
      const idx = normalizeAge(age) * 3;
      return [AGE_RGB_LUT[idx], AGE_RGB_LUT[idx + 1], AGE_RGB_LUT[idx + 2]];
    }

    /**
     * Return cached CSS rgb(...) string for cell survival age >= 1.
     */
    static getAgeColor(age) {
      return AGE_COLOR_LUT[normalizeAge(age)];
    }

    /**
     * Return cached CSS rgba(...) string for afterglow trail intensity in (0, 1].
     */
    static getTrailColor(trailValue) {
      const v = Number(trailValue);
      if (!Number.isFinite(v) || v <= 0) {
        return TRAIL_COLOR_LUT[0];
      }
      if (v >= 1) {
        return TRAIL_COLOR_LUT[TRAIL_BUCKETS];
      }
      const bucket = Math.max(
        1,
        Math.min(TRAIL_BUCKETS, Math.round(v * TRAIL_BUCKETS))
      );
      return TRAIL_COLOR_LUT[bucket];
    }

    /**
     * @param {HTMLCanvasElement} canvas
     * @param {import('./engine').LifeEngine} engine
     * @param {object} [options]
     */
    constructor(canvas, engine, options = {}) {
      this.canvas = canvas;
      this.ctx =
        canvas && typeof canvas.getContext === 'function'
          ? canvas.getContext('2d')
          : null;
      this.engine = engine;

      this.minCellSize =
        typeof options.minCellSize === 'number' && options.minCellSize > 0
          ? options.minCellSize
          : 2.5;
      this.maxCellSize =
        typeof options.maxCellSize === 'number' &&
        options.maxCellSize >= this.minCellSize
          ? options.maxCellSize
          : 56;

      const initialCellSize =
        typeof options.cellSize === 'number' && Number.isFinite(options.cellSize)
          ? options.cellSize
          : 10;
      this.cellSize = clamp(initialCellSize, this.minCellSize, this.maxCellSize);

      this.offsetX =
        typeof options.offsetX === 'number' && Number.isFinite(options.offsetX)
          ? options.offsetX
          : 0;
      this.offsetY =
        typeof options.offsetY === 'number' && Number.isFinite(options.offsetY)
          ? options.offsetY
          : 0;

      this.width = 0;
      this.height = 0;
      this.dpr =
        typeof window !== 'undefined' && window.devicePixelRatio
          ? window.devicePixelRatio
          : 1;

      this.ageHeat = options.ageHeat !== undefined ? Boolean(options.ageHeat) : true;
      this.showGrid = options.showGrid !== undefined ? Boolean(options.showGrid) : true;

      this.resize();
    }

    setAgeHeat(enabled) {
      this.ageHeat = Boolean(enabled);
    }

    setShowGrid(enabled) {
      this.showGrid = Boolean(enabled);
    }

    getOptions() {
      return {
        ageHeat: this.ageHeat,
        showGrid: this.showGrid,
      };
    }

    /**
     * Synchronize canvas backing buffer and transform with CSS layout size and DPR.
     */
    resize() {
      const canvas = this.canvas;
      if (!canvas) {
        return { width: this.width, height: this.height, dpr: this.dpr };
      }

      const dpr =
        typeof window !== 'undefined' && window.devicePixelRatio
          ? window.devicePixelRatio
          : 1;

      let rectW = 0;
      let rectH = 0;
      if (typeof canvas.getBoundingClientRect === 'function') {
        const rect = canvas.getBoundingClientRect();
        if (rect) {
          rectW = rect.width || 0;
          rectH = rect.height || 0;
        }
      }

      const w =
        rectW > 0
          ? rectW
          : canvas.clientWidth > 0
            ? canvas.clientWidth
            : this.width > 0
              ? this.width
              : canvas.width > 0
                ? canvas.width
                : 800;
      const h =
        rectH > 0
          ? rectH
          : canvas.clientHeight > 0
            ? canvas.clientHeight
            : this.height > 0
              ? this.height
              : canvas.height > 0
                ? canvas.height
                : 600;

      this.width = w;
      this.height = h;
      this.dpr = dpr;

      const pixelW = Math.max(1, Math.round(w * dpr));
      const pixelH = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== pixelW) canvas.width = pixelW;
      if (canvas.height !== pixelH) canvas.height = pixelH;

      if (this.ctx && typeof this.ctx.setTransform === 'function') {
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { width: this.width, height: this.height, dpr: this.dpr };
    }

    /**
     * Convert canvas-local CSS pixel coordinates to grid coordinates.
     */
    screenPointToGrid(sx, sy) {
      const x = Math.floor((sx - this.offsetX) / this.cellSize);
      const y = Math.floor((sy - this.offsetY) / this.cellSize);
      const inside =
        Boolean(this.engine) &&
        x >= 0 &&
        x < this.engine.cols &&
        y >= 0 &&
        y < this.engine.rows;
      return { x, y, inside };
    }

    /**
     * Convert grid coordinates to canvas-local CSS pixel coordinates.
     */
    gridToScreen(gx, gy) {
      return {
        sx: this.offsetX + gx * this.cellSize,
        sy: this.offsetY + gy * this.cellSize,
      };
    }

    /**
     * Zoom relative to anchor (sx, sy) while keeping the underlying grid coordinate stationary.
     */
    zoomAt(sx, sy, factor) {
      if (!Number.isFinite(factor) || factor <= 0) {
        return this.cellSize;
      }
      const prevSize = this.cellSize;
      const nextSize = clamp(prevSize * factor, this.minCellSize, this.maxCellSize);
      if (nextSize === prevSize) {
        return this.cellSize;
      }

      const worldX = (sx - this.offsetX) / prevSize;
      const worldY = (sy - this.offsetY) / prevSize;

      this.cellSize = nextSize;
      this.offsetX = sx - worldX * nextSize;
      this.offsetY = sy - worldY * nextSize;
      return this.cellSize;
    }

    panBy(dx, dy) {
      if (Number.isFinite(dx)) this.offsetX += dx;
      if (Number.isFinite(dy)) this.offsetY += dy;
    }

    /**
     * Fit the full grid centered nicely inside the current viewport.
     */
    fitGrid(paddingPx = 36) {
      if (!this.engine) return this.cellSize;
      const cols = this.engine.cols;
      const rows = this.engine.rows;
      const pad = Math.max(0, Number.isFinite(paddingPx) ? paddingPx : 36);
      const availW = Math.max(1, this.width - pad * 2);
      const availH = Math.max(1, this.height - pad * 2);
      const rawSize = Math.min(availW / cols, availH / rows);

      this.cellSize = clamp(rawSize, this.minCellSize, this.maxCellSize);
      this.offsetX = (this.width - cols * this.cellSize) * 0.5;
      this.offsetY = (this.height - rows * this.cellSize) * 0.5;
      return this.cellSize;
    }

    /**
     * Center grid cell (gx, gy) inside the viewport, optionally updating zoom level.
     */
    focusCell(gx, gy, targetCellSize) {
      if (typeof targetCellSize === 'number' && Number.isFinite(targetCellSize)) {
        this.cellSize = clamp(targetCellSize, this.minCellSize, this.maxCellSize);
      }
      this.offsetX = this.width * 0.5 - (gx + 0.5) * this.cellSize;
      this.offsetY = this.height * 0.5 - (gy + 0.5) * this.cellSize;
    }

    /**
     * Render the current simulation frame, overlays, hover indicator, and stamp preview.
     * @param {{ hoverCell?: { x: number, y: number, mode?: 'draw' | 'erase' } | null, stampPreview?: { cells: Array<[number, number]>, width: number, height: number, gx: number, gy: number } | null }} [state]
     */
    render(state = {}) {
      const ctx = this.ctx;
      const engine = this.engine;
      if (!ctx || !engine || this.width <= 0 || this.height <= 0) return;

      const cols = engine.cols;
      const rows = engine.rows;
      const curr = engine.curr;
      const age = engine.age;
      const trail = engine.trail;
      const boundary = engine.boundary;

      const cellSize = this.cellSize;
      const offsetX = this.offsetX;
      const offsetY = this.offsetY;
      const ageHeat = this.ageHeat;
      const viewW = this.width;
      const viewH = this.height;
      const gridW = cols * cellSize;
      const gridH = rows * cellSize;

      // 1. Background canvas fill
      ctx.fillStyle = ageHeat ? '#05080f' : '#0b1019';
      ctx.fillRect(0, 0, viewW, viewH);

      // 2. Slightly brighter inner grid well (illuminated laboratory slab)
      const wellLeft = Math.max(0, offsetX);
      const wellTop = Math.max(0, offsetY);
      const wellRight = Math.min(viewW, offsetX + gridW);
      const wellBottom = Math.min(viewH, offsetY + gridH);

      if (wellRight > wellLeft && wellBottom > wellTop) {
        ctx.fillStyle = ageHeat ? '#070b14' : '#0d1320';
        ctx.fillRect(wellLeft, wellTop, wellRight - wellLeft, wellBottom - wellTop);
      }

      // Compute visible grid bounds
      const minX = Math.max(0, Math.floor(-offsetX / cellSize));
      const maxX = Math.min(cols - 1, Math.ceil((viewW - offsetX) / cellSize) - 1);
      const minY = Math.max(0, Math.floor(-offsetY / cellSize));
      const maxY = Math.min(rows - 1, Math.ceil((viewH - offsetY) / cellSize) - 1);
      const hasVisibleCells = maxX >= minX && maxY >= minY;

      if (hasVisibleCells) {
        // 3. Adaptive grid lines (hidden below cellSize < 5 to prevent moire)
        if (this.showGrid && cellSize >= 5) {
          this._renderGridLines(
            ctx,
            minX,
            maxX,
            minY,
            maxY,
            cols,
            rows,
            offsetX,
            offsetY,
            cellSize,
            wellLeft,
            wellTop,
            wellRight,
            wellBottom,
            ageHeat
          );
        }

        // 4. Dead cell neon trail pass (ageHeat mode only)
        if (ageHeat) {
          this._renderTrails(
            ctx,
            curr,
            trail,
            cols,
            minX,
            maxX,
            minY,
            maxY,
            offsetX,
            offsetY,
            cellSize
          );
        }

        // 5. Live cell pass
        if (ageHeat) {
          this._renderLiveCellsHeat(
            ctx,
            curr,
            age,
            cols,
            minX,
            maxX,
            minY,
            maxY,
            offsetX,
            offsetY,
            cellSize
          );
        } else {
          this._renderLiveCellsClassic(
            ctx,
            curr,
            cols,
            minX,
            maxX,
            minY,
            maxY,
            offsetX,
            offsetY,
            cellSize
          );
        }
      }

      // 6. Boundary border around the grid slab
      this._renderBoundaryBorder(ctx, offsetX, offsetY, gridW, gridH, boundary);

      // 7. Optional hover cell highlight
      if (state && state.hoverCell) {
        this._renderHoverCell(
          ctx,
          state.hoverCell,
          cols,
          rows,
          offsetX,
          offsetY,
          cellSize
        );
      }

      // 8. Optional pattern stamp ghost preview
      if (state && state.stampPreview) {
        this._renderStampPreview(
          ctx,
          engine,
          state.stampPreview,
          offsetX,
          offsetY,
          cellSize,
          viewW,
          viewH
        );
      }
    }

    _renderGridLines(
      ctx,
      minX,
      maxX,
      minY,
      maxY,
      cols,
      rows,
      offsetX,
      offsetY,
      cellSize,
      wellLeft,
      wellTop,
      wellRight,
      wellBottom,
      ageHeat
    ) {
      const fade = clamp((cellSize - 5) / 13, 0, 1);
      const minorAlpha = ageHeat ? 0.025 + fade * 0.065 : 0.03 + fade * 0.075;
      const majorAlpha = ageHeat ? 0.08 + fade * 0.11 : 0.085 + fade * 0.115;

      const xStart = Math.max(1, minX);
      const xEnd = Math.min(cols - 1, maxX);
      const yStart = Math.max(1, minY);
      const yEnd = Math.min(rows - 1, maxY);

      ctx.save();
      ctx.lineWidth = 1;

      // Minor lines (1-cell spacing, skipping major multiples)
      ctx.strokeStyle = ageHeat
        ? 'rgba(110,155,220,' + minorAlpha.toFixed(3) + ')'
        : 'rgba(145,175,205,' + minorAlpha.toFixed(3) + ')';
      ctx.beginPath();
      for (let x = xStart; x <= xEnd; x++) {
        if (x % MAJOR_GRID_INTERVAL === 0) continue;
        const px = Math.floor(offsetX + x * cellSize) + 0.5;
        ctx.moveTo(px, wellTop);
        ctx.lineTo(px, wellBottom);
      }
      for (let y = yStart; y <= yEnd; y++) {
        if (y % MAJOR_GRID_INTERVAL === 0) continue;
        const py = Math.floor(offsetY + y * cellSize) + 0.5;
        ctx.moveTo(wellLeft, py);
        ctx.lineTo(wellRight, py);
      }
      ctx.stroke();

      // Major lines (every 10 cells)
      ctx.strokeStyle = ageHeat
        ? 'rgba(135,180,240,' + majorAlpha.toFixed(3) + ')'
        : 'rgba(165,195,225,' + majorAlpha.toFixed(3) + ')';
      ctx.beginPath();
      const majorXStart =
        Math.ceil(xStart / MAJOR_GRID_INTERVAL) * MAJOR_GRID_INTERVAL;
      for (let x = majorXStart; x <= xEnd; x += MAJOR_GRID_INTERVAL) {
        const px = Math.floor(offsetX + x * cellSize) + 0.5;
        ctx.moveTo(px, wellTop);
        ctx.lineTo(px, wellBottom);
      }
      const majorYStart =
        Math.ceil(yStart / MAJOR_GRID_INTERVAL) * MAJOR_GRID_INTERVAL;
      for (let y = majorYStart; y <= yEnd; y += MAJOR_GRID_INTERVAL) {
        const py = Math.floor(offsetY + y * cellSize) + 0.5;
        ctx.moveTo(wellLeft, py);
        ctx.lineTo(wellRight, py);
      }
      ctx.stroke();

      ctx.restore();
    }

    _renderTrails(
      ctx,
      curr,
      trail,
      cols,
      minX,
      maxX,
      minY,
      maxY,
      offsetX,
      offsetY,
      cellSize
    ) {
      const inset = cellSize < 6 ? 0 : cellSize < 12 ? 0.5 : 1;
      const drawSize = cellSize < 6 ? cellSize + 0.15 : Math.max(1, cellSize - inset * 2);
      let lastBucket = -1;

      for (let y = minY; y <= maxY; y++) {
        const rowOffset = y * cols;
        const sy = offsetY + y * cellSize + inset;
        for (let x = minX; x <= maxX; x++) {
          const idx = rowOffset + x;
          if (curr[idx] !== 0) continue;
          const t = trail[idx];
          if (t <= TRAIL_RENDER_CUTOFF) continue;

          const bucket =
            t >= 1
              ? TRAIL_BUCKETS
              : Math.max(1, Math.min(TRAIL_BUCKETS, Math.round(t * TRAIL_BUCKETS)));
          if (bucket !== lastBucket) {
            ctx.fillStyle = TRAIL_COLOR_LUT[bucket];
            lastBucket = bucket;
          }
          ctx.fillRect(offsetX + x * cellSize + inset, sy, drawSize, drawSize);
        }
      }
    }

    _renderLiveCellsHeat(
      ctx,
      curr,
      age,
      cols,
      minX,
      maxX,
      minY,
      maxY,
      offsetX,
      offsetY,
      cellSize
    ) {
      // Soft halo glow pass (fast translucent expanded rects, zero shadowBlur)
      if (cellSize >= 5) {
        const glowExpand =
          cellSize >= 14 ? cellSize * 0.24 : cellSize >= 8 ? cellSize * 0.28 : 0.9;
        const glowSize = cellSize + glowExpand * 2;
        const glowAlpha = cellSize >= 14 ? 0.18 : cellSize >= 8 ? 0.22 : 0.26;
        let lastColorIdx = -1;

        const prevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = glowAlpha;
        for (let y = minY; y <= maxY; y++) {
          const rowOffset = y * cols;
          const sy = offsetY + y * cellSize - glowExpand;
          for (let x = minX; x <= maxX; x++) {
            const idx = rowOffset + x;
            if (curr[idx] === 0) continue;
            const rawAge = age[idx];
            const colorIdx = rawAge < 1 ? 1 : rawAge > AGE_LUT_MAX ? AGE_LUT_MAX : rawAge;
            if (colorIdx !== lastColorIdx) {
              ctx.fillStyle = AGE_COLOR_LUT[colorIdx];
              lastColorIdx = colorIdx;
            }
            ctx.fillRect(offsetX + x * cellSize - glowExpand, sy, glowSize, glowSize);
          }
        }
        ctx.globalAlpha = prevAlpha;
      }

      // Crisp core cell pass
      const inset =
        cellSize < 5 ? 0 : cellSize < 8 ? 0.5 : cellSize < 16 ? 1 : 1.5;
      const coreSize =
        cellSize < 5 ? cellSize + 0.15 : Math.max(1, cellSize - inset * 2);
      const useRounded = cellSize >= 7;
      const cornerRadius = useRounded
        ? Math.min(3.5, Math.max(1.2, coreSize * 0.22))
        : 0;

      let lastColorIdx = -1;
      for (let y = minY; y <= maxY; y++) {
        const rowOffset = y * cols;
        const sy = offsetY + y * cellSize + inset;
        for (let x = minX; x <= maxX; x++) {
          const idx = rowOffset + x;
          if (curr[idx] === 0) continue;
          const rawAge = age[idx];
          const colorIdx = rawAge < 1 ? 1 : rawAge > AGE_LUT_MAX ? AGE_LUT_MAX : rawAge;
          if (colorIdx !== lastColorIdx) {
            ctx.fillStyle = AGE_COLOR_LUT[colorIdx];
            lastColorIdx = colorIdx;
          }
          const sx = offsetX + x * cellSize + inset;
          if (useRounded) {
            traceRoundedRect(ctx, sx, sy, coreSize, coreSize, cornerRadius);
            ctx.fill();
          } else {
            ctx.fillRect(sx, sy, coreSize, coreSize);
          }
        }
      }

      // Electric center spark for newborn (age === 1) cells
      if (cellSize >= 8) {
        const sparkSize = Math.max(2, coreSize * 0.34);
        const sparkOffset = (cellSize - sparkSize) * 0.5;
        ctx.fillStyle = 'rgba(238,255,255,0.88)';
        for (let y = minY; y <= maxY; y++) {
          const rowOffset = y * cols;
          const sy = offsetY + y * cellSize + sparkOffset;
          for (let x = minX; x <= maxX; x++) {
            const idx = rowOffset + x;
            if (curr[idx] === 1 && age[idx] === 1) {
              ctx.fillRect(
                offsetX + x * cellSize + sparkOffset,
                sy,
                sparkSize,
                sparkSize
              );
            }
          }
        }
      }
    }

    _renderLiveCellsClassic(
      ctx,
      curr,
      cols,
      minX,
      maxX,
      minY,
      maxY,
      offsetX,
      offsetY,
      cellSize
    ) {
      const inset =
        cellSize < 5 ? 0 : cellSize < 8 ? 0.5 : cellSize < 16 ? 1 : 1.5;
      const coreSize =
        cellSize < 5 ? cellSize + 0.15 : Math.max(1, cellSize - inset * 2);
      const useRounded = cellSize >= 7;
      const cornerRadius = useRounded
        ? Math.min(2.5, Math.max(1.0, coreSize * 0.16))
        : 0;

      ctx.fillStyle = '#dceef5';
      for (let y = minY; y <= maxY; y++) {
        const rowOffset = y * cols;
        const sy = offsetY + y * cellSize + inset;
        for (let x = minX; x <= maxX; x++) {
          if (curr[rowOffset + x] === 0) continue;
          const sx = offsetX + x * cellSize + inset;
          if (useRounded) {
            traceRoundedRect(ctx, sx, sy, coreSize, coreSize, cornerRadius);
            ctx.fill();
          } else {
            ctx.fillRect(sx, sy, coreSize, coreSize);
          }
        }
      }
    }

    _renderBoundaryBorder(ctx, offsetX, offsetY, gridW, gridH, boundary) {
      ctx.save();
      ctx.lineWidth = 1.5;
      if (boundary === 'wrap') {
        ctx.strokeStyle = 'rgba(120, 130, 255, 0.55)';
        if (typeof ctx.setLineDash === 'function') {
          ctx.setLineDash([8, 6]);
        }
      } else {
        ctx.strokeStyle = 'rgba(100, 175, 225, 0.45)';
        if (typeof ctx.setLineDash === 'function') {
          ctx.setLineDash([]);
        }
      }
      ctx.strokeRect(offsetX - 0.75, offsetY - 0.75, gridW + 1.5, gridH + 1.5);
      ctx.restore();
    }

    _renderHoverCell(ctx, hoverCell, cols, rows, offsetX, offsetY, cellSize) {
      const gx = Math.floor(hoverCell.x);
      const gy = Math.floor(hoverCell.y);
      if (
        !Number.isFinite(gx) ||
        !Number.isFinite(gy) ||
        gx < 0 ||
        gx >= cols ||
        gy < 0 ||
        gy >= rows
      ) {
        return;
      }

      const sx = offsetX + gx * cellSize;
      const sy = offsetY + gy * cellSize;
      const isErase = hoverCell.mode === 'erase';

      ctx.save();
      ctx.fillStyle = isErase
        ? 'rgba(255, 102, 122, 0.14)'
        : 'rgba(95, 238, 255, 0.12)';
      ctx.strokeStyle = isErase
        ? 'rgba(255, 118, 134, 0.88)'
        : 'rgba(110, 245, 255, 0.88)';
      ctx.lineWidth = 1.5;

      if (cellSize >= 8) {
        traceRoundedRect(ctx, sx + 0.5, sy + 0.5, cellSize - 1, cellSize - 1, Math.min(3, cellSize * 0.2));
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillRect(sx, sy, cellSize, cellSize);
        ctx.strokeRect(sx, sy, cellSize, cellSize);
      }
      ctx.restore();
    }

    _renderStampPreview(
      ctx,
      engine,
      stampPreview,
      offsetX,
      offsetY,
      cellSize,
      viewW,
      viewH
    ) {
      const cells = stampPreview.cells;
      if (!Array.isArray(cells) || cells.length === 0) return;

      const gx = Math.floor(stampPreview.gx);
      const gy = Math.floor(stampPreview.gy);
      if (!Number.isFinite(gx) || !Number.isFinite(gy)) return;

      const cols = engine.cols;
      const rows = engine.rows;
      const wrap = engine.boundary === 'wrap';
      const inset = cellSize >= 8 ? 1 : cellSize >= 5 ? 0.5 : 0;
      const size = Math.max(1, cellSize - inset * 2);

      ctx.save();

      // Subtle footprint frame in hard mode so placement bounds are immediately clear
      if (!wrap && stampPreview.width > 0 && stampPreview.height > 0) {
        const outOfBounds =
          gx < 0 ||
          gy < 0 ||
          gx + stampPreview.width > cols ||
          gy + stampPreview.height > rows;
        ctx.strokeStyle = outOfBounds
          ? 'rgba(255, 112, 132, 0.45)'
          : 'rgba(96, 238, 255, 0.32)';
        ctx.lineWidth = 1;
        if (typeof ctx.setLineDash === 'function') {
          ctx.setLineDash([4, 4]);
        }
        ctx.strokeRect(
          offsetX + gx * cellSize,
          offsetY + gy * cellSize,
          stampPreview.width * cellSize,
          stampPreview.height * cellSize
        );
        if (typeof ctx.setLineDash === 'function') {
          ctx.setLineDash([]);
        }
      }

      ctx.lineWidth = cellSize >= 7 ? 1 : 0.75;
      for (let i = 0; i < cells.length; i++) {
        const rawX = gx + cells[i][0];
        const rawY = gy + cells[i][1];
        const resolvedIdx = engine.resolveCoord(rawX, rawY);

        let drawX;
        let drawY;
        let isInvalid = false;

        if (wrap) {
          if (resolvedIdx === -1) continue;
          drawX = resolvedIdx % cols;
          drawY = Math.floor(resolvedIdx / cols);
        } else {
          drawX = rawX;
          drawY = rawY;
          isInvalid = resolvedIdx === -1;
        }

        const sx = offsetX + drawX * cellSize + inset;
        const sy = offsetY + drawY * cellSize + inset;

        if (sx + size < 0 || sx > viewW || sy + size < 0 || sy > viewH) {
          continue;
        }

        if (isInvalid) {
          ctx.fillStyle = 'rgba(255, 96, 118, 0.28)';
          ctx.strokeStyle = 'rgba(255, 128, 146, 0.85)';
        } else {
          ctx.fillStyle = 'rgba(80, 240, 255, 0.34)';
          ctx.strokeStyle = 'rgba(150, 252, 255, 0.88)';
        }

        ctx.fillRect(sx, sy, size, size);
        ctx.strokeRect(sx, sy, size, size);
      }

      ctx.restore();
    }
  }

  root.LifeRenderer = LifeRenderer;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { LifeRenderer };
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
