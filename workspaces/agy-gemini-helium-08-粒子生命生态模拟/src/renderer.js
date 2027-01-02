/**
 * High-Performance Bioluminescent HTML5 Canvas Renderer for Particle Life.
 * Pure vanilla JS, zero external dependencies.
 *
 * Uses pre-rendered offscreen radial-gradient glow sprites (64x64) and crisp
 * dot sprites (16x16) to render 1500-3000+ particles smoothly at 60 FPS with
 * zero per-particle shadowBlur and zero per-particle object allocations.
 *
 * Exposes `window.ParticleLifeRenderer = { CanvasRenderer }`.
 */
(function (global) {
  'use strict';

  const GLOW_SPRITE_SIZE = 64;
  const DOT_SPRITE_SIZE = 16;
  const MAX_RIPPLES = 16;
  const DEFAULT_BG_HEX = '#03050c';
  const DEFAULT_BG_RGB = [3, 5, 12];
  const DEFAULT_TRAIL_FADE = 0.22;
  const MIN_TRAIL_FADE = 0.06;
  const MAX_TRAIL_FADE = 0.6;
  const MIN_DPR = 1;
  const MAX_DPR = 2;

  // Base draw sizes (logical CSS px) tuned for lush bioluminescence without white blowout.
  const GLOW_BASE_HALF = 7.6;
  const GLOW_FLARE_BOOST = 3.2;
  const SPEED_SQ_HALF_FLARE = 18000;
  const DOT_DRAW_SIZE = 7.0;
  const DOT_HALF_SIZE = DOT_DRAW_SIZE * 0.5;

  const DEFAULT_PALETTE = [
    { id: 0, name: 'Cyan', hex: '#22f3ff', rgb: [34, 243, 255], coreHex: '#e8ffff' },
    { id: 1, name: 'Coral', hex: '#ff4b8b', rgb: [255, 75, 139], coreHex: '#ffe9f1' },
    { id: 2, name: 'Lime', hex: '#56ff8f', rgb: [86, 255, 143], coreHex: '#ecfff2' },
    { id: 3, name: 'Amber', hex: '#ffc23d', rgb: [255, 194, 61], coreHex: '#fff6de' },
    { id: 4, name: 'Violet', hex: '#a86bff', rgb: [168, 107, 255], coreHex: '#f3ebff' },
    { id: 5, name: 'Azure', hex: '#4d9bff', rgb: [77, 155, 255], coreHex: '#e9f3ff' },
  ];

  function nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function parseHexToRgb(hex, fallback) {
    if (typeof hex !== 'string') {
      return fallback.slice();
    }
    const clean = hex.trim().replace(/^#/, '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return [r, g, b];
      }
    } else if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        return [r, g, b];
      }
    }
    return fallback.slice();
  }

  function normalizeRgb(rgb, hexFallback, fallback) {
    if (Array.isArray(rgb) && rgb.length >= 3) {
      const r = clamp(Math.round(Number(rgb[0]) || 0), 0, 255);
      const g = clamp(Math.round(Number(rgb[1]) || 0), 0, 255);
      const b = clamp(Math.round(Number(rgb[2]) || 0), 0, 255);
      return [r, g, b];
    }
    return parseHexToRgb(hexFallback, fallback);
  }

  function normalizePalette(palette) {
    const source = Array.isArray(palette) && palette.length > 0 ? palette : DEFAULT_PALETTE;
    const result = new Array(source.length);
    for (let i = 0; i < source.length; i++) {
      const item = source[i] || DEFAULT_PALETTE[i % DEFAULT_PALETTE.length];
      const fallback = DEFAULT_PALETTE[i % DEFAULT_PALETTE.length];
      const rgb = normalizeRgb(item.rgb, item.hex, fallback.rgb);
      const coreRgb = item.coreHex
        ? parseHexToRgb(item.coreHex, [
            Math.round(rgb[0] * 0.25 + 255 * 0.75),
            Math.round(rgb[1] * 0.25 + 255 * 0.75),
            Math.round(rgb[2] * 0.25 + 255 * 0.75),
          ])
        : [
            Math.round(rgb[0] * 0.25 + 255 * 0.75),
            Math.round(rgb[1] * 0.25 + 255 * 0.75),
            Math.round(rgb[2] * 0.25 + 255 * 0.75),
          ];
      result[i] = {
        id: item.id !== undefined ? item.id : i,
        name: item.name || fallback.name,
        hex: item.hex || fallback.hex,
        rgb,
        coreHex: item.coreHex || fallback.coreHex,
        coreRgb,
      };
    }
    return result;
  }

  function createOffscreenCanvas(width, height) {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(width, height);
    }
    return null;
  }

  /**
   * Build a 64x64 offscreen bioluminescent glow sprite:
   * wide translucent exponential-falloff halo + compact warm luminous core.
   */
  function buildGlowSprite(entry) {
    const size = GLOW_SPRITE_SIZE;
    const half = size * 0.5;
    const canvas = createOffscreenCanvas(size, size);
    if (!canvas) {
      return null;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    const r = entry.rgb[0];
    const g = entry.rgb[1];
    const b = entry.rgb[2];
    const cr = entry.coreRgb[0];
    const cg = entry.coreRgb[1];
    const cb = entry.coreRgb[2];
    const mr = Math.round((r + cr) * 0.5);
    const mg = Math.round((g + cg) * 0.5);
    const mb = Math.round((b + cb) * 0.5);

    ctx.clearRect(0, 0, size, size);

    // Layer 1: Wide luminous halo with gentle outer falloff to prevent additive clipping.
    const halo = ctx.createRadialGradient(half, half, 0, half, half, half - 0.5);
    halo.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.58)`);
    halo.addColorStop(0.14, `rgba(${r}, ${g}, ${b}, 0.32)`);
    halo.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, 0.12)`);
    halo.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.032)`);
    halo.addColorStop(0.82, `rgba(${r}, ${g}, ${b}, 0.008)`);
    halo.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    // Layer 2: Compact warm luminous core.
    const coreRadius = 7.4;
    const core = ctx.createRadialGradient(half, half, 0, half, half, coreRadius);
    core.addColorStop(0.0, `rgba(${cr}, ${cg}, ${cb}, 0.92)`);
    core.addColorStop(0.28, `rgba(${mr}, ${mg}, ${mb}, 0.68)`);
    core.addColorStop(0.62, `rgba(${r}, ${g}, ${b}, 0.18)`);
    core.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = core;
    ctx.fillRect(half - coreRadius, half - coreRadius, coreRadius * 2, coreRadius * 2);

    return canvas;
  }

  /**
   * Build a 16x16 crisp high-contrast dot sprite for non-glow rendering mode.
   * Supersampled inside the 16x16 tile so downscaling yields razor-sharp AA edges.
   */
  function buildDotSprite(entry) {
    const size = DOT_SPRITE_SIZE;
    const half = size * 0.5;
    const canvas = createOffscreenCanvas(size, size);
    if (!canvas) {
      return null;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    const r = entry.rgb[0];
    const g = entry.rgb[1];
    const b = entry.rgb[2];
    const cr = entry.coreRgb[0];
    const cg = entry.coreRgb[1];
    const cb = entry.coreRgb[2];

    ctx.clearRect(0, 0, size, size);

    const bodyRadius = 5.6;
    const body = ctx.createRadialGradient(half - 0.6, half - 0.6, 0.3, half, half, bodyRadius);
    body.addColorStop(0.0, `rgba(${cr}, ${cg}, ${cb}, 1)`);
    body.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 1)`);
    body.addColorStop(0.84, `rgba(${r}, ${g}, ${b}, 0.92)`);
    body.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(half, half, bodyRadius, 0, Math.PI * 2);
    ctx.fill();

    return canvas;
  }

  class CanvasRenderer {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {object} [options]
     * @param {Array}  [options.palette]
     * @param {boolean} [options.trailEnabled=true]
     * @param {boolean} [options.glowEnabled=true]
     * @param {number} [options.trailFade=0.22]
     * @param {string} [options.backgroundColor='#03050c']
     */
    constructor(canvas, options) {
      const opts = options || {};
      this.canvas = canvas;
      this.ctx = canvas && typeof canvas.getContext === 'function'
        ? canvas.getContext('2d', { alpha: false })
        : null;

      this.backgroundColor = typeof opts.backgroundColor === 'string' && opts.backgroundColor.trim()
        ? opts.backgroundColor.trim()
        : DEFAULT_BG_HEX;
      this.bgRgb = parseHexToRgb(this.backgroundColor, DEFAULT_BG_RGB);

      this.trailEnabled = opts.trailEnabled !== undefined ? Boolean(opts.trailEnabled) : true;
      this.glowEnabled = opts.glowEnabled !== undefined ? Boolean(opts.glowEnabled) : true;

      const rawFade = opts.trailFade !== undefined ? Number(opts.trailFade) : DEFAULT_TRAIL_FADE;
      this.trailFade = Number.isFinite(rawFade)
        ? clamp(rawFade, MIN_TRAIL_FADE, MAX_TRAIL_FADE)
        : DEFAULT_TRAIL_FADE;

      this._fadeFillStyle = '';
      this._scrubFillStyle = '';
      this._scrubInterval = 12;
      this._updateFadeStyles();

      this.width = 0;
      this.height = 0;
      this.dpr = 1;

      this.palette = [];
      this.glowSprites = [];
      this.dotSprites = [];
      this.ripples = [];

      this._vignetteCanvas = null;
      this._vignetteWidth = 0;
      this._vignetteHeight = 0;

      this._frameCount = 0;
      this._time = 0;
      this.lastRenderMs = 0;

      this.setPalette(opts.palette);

      // Initialize logical dimensions from canvas if already sized.
      const initW = canvas && Number.isFinite(canvas.width) ? canvas.width : 0;
      const initH = canvas && Number.isFinite(canvas.height) ? canvas.height : 0;
      if (initW > 0 && initH > 0) {
        this.resize(initW, initH, 1);
      }
    }

    _updateFadeStyles() {
      const r = this.bgRgb[0];
      const g = this.bgRgb[1];
      const b = this.bgRgb[2];
      this._fadeFillStyle = `rgba(${r}, ${g}, ${b}, ${this.trailFade})`;
      // Periodic floor scrub prevents 8-bit quantization from trapping permanent gray trails.
      // At alpha >= 0.14 even a +1 LSB residual above background rounds cleanly downward,
      // then a 'lighten' pass with backgroundColor clamps the floor back to exact bgRgb.
      const scrubAlpha = Math.max(this.trailFade, 0.14);
      this._scrubFillStyle = `rgba(0, 0, 0, ${scrubAlpha})`;
      this._scrubInterval = this.trailFade < 0.13 ? 16 : 12;
    }

    _rebuildVignette() {
      if (this.width <= 0 || this.height <= 0) {
        this._vignetteCanvas = null;
        this._vignetteWidth = 0;
        this._vignetteHeight = 0;
        return;
      }

      // Half-res offscreen texture is ultra-smooth for a low-frequency nebula gradient
      // and blits much faster than evaluating a radial gradient over every full-res pixel.
      const vw = Math.max(2, Math.min(960, Math.ceil(this.width * 0.5)));
      const vh = Math.max(2, Math.min(540, Math.ceil(this.height * 0.5)));
      const canvas = createOffscreenCanvas(vw, vh);
      if (!canvas) {
        this._vignetteCanvas = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        this._vignetteCanvas = null;
        return;
      }

      ctx.fillStyle = this.backgroundColor;
      ctx.fillRect(0, 0, vw, vh);

      const cx = vw * 0.5;
      const cy = vh * 0.48;
      const outerR = Math.sqrt(cx * cx + cy * cy) * 1.12;

      // Primary midnight indigo-blue nebula pool.
      const centerGlow = ctx.createRadialGradient(cx, cy, outerR * 0.04, cx, cy, outerR);
      centerGlow.addColorStop(0.0, 'rgba(18, 28, 62, 0.44)');
      centerGlow.addColorStop(0.36, 'rgba(10, 16, 38, 0.24)');
      centerGlow.addColorStop(0.7, 'rgba(4, 7, 18, 0.06)');
      centerGlow.addColorStop(1.0, 'rgba(2, 3, 8, 0.62)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, vw, vh);

      // Secondary subtle off-center deep teal whisper for organic cosmic depth.
      const sx = vw * 0.68;
      const sy = vh * 0.32;
      const sr = Math.max(vw, vh) * 0.45;
      const sideGlow = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      sideGlow.addColorStop(0.0, 'rgba(10, 34, 56, 0.14)');
      sideGlow.addColorStop(0.55, 'rgba(6, 18, 34, 0.05)');
      sideGlow.addColorStop(1.0, 'rgba(2, 3, 8, 0)');
      ctx.fillStyle = sideGlow;
      ctx.fillRect(0, 0, vw, vh);

      this._vignetteCanvas = canvas;
      this._vignetteWidth = this.width;
      this._vignetteHeight = this.height;
    }

    /**
     * Resize the canvas backing buffer and logical coordinate transform.
     * @param {number} width  Logical CSS width in pixels.
     * @param {number} height Logical CSS height in pixels.
     * @param {number} [dpr]  Device pixel ratio (clamped to [1, 2]).
     */
    resize(width, height, dpr) {
      const safeW = Number.isFinite(width) && width > 0 ? width : 0;
      const safeH = Number.isFinite(height) && height > 0 ? height : 0;
      const fallbackDpr = typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0
        ? global.devicePixelRatio
        : 1;
      const rawDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : fallbackDpr;
      const safeDpr = clamp(rawDpr, MIN_DPR, MAX_DPR);

      this.width = safeW;
      this.height = safeH;
      this.dpr = safeDpr;

      if (this.canvas) {
        this.canvas.width = Math.round(safeW * safeDpr);
        this.canvas.height = Math.round(safeH * safeDpr);
        if (this.canvas.style) {
          this.canvas.style.width = `${safeW}px`;
          this.canvas.style.height = `${safeH}px`;
        }
      }

      if (this.ctx) {
        this.ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
      }

      this._rebuildVignette();
      this.clear(true);
    }

    /**
     * Store palette and rebuild pre-rendered glow (64x64) and dot (16x16) sprites.
     * @param {Array} palette
     */
    setPalette(palette) {
      const normalized = normalizePalette(palette);
      this.palette = normalized;
      this.glowSprites = new Array(normalized.length);
      this.dotSprites = new Array(normalized.length);

      for (let i = 0; i < normalized.length; i++) {
        this.glowSprites[i] = buildGlowSprite(normalized[i]);
        this.dotSprites[i] = buildDotSprite(normalized[i]);
      }
    }

    /**
     * Enable or disable motion trail fading.
     * @param {boolean} enabled
     */
    setTrailEnabled(enabled) {
      this.trailEnabled = Boolean(enabled);
    }

    /**
     * Enable or disable additive bioluminescent glow sprite rendering.
     * @param {boolean} enabled
     */
    setGlowEnabled(enabled) {
      this.glowEnabled = Boolean(enabled);
    }

    /**
     * Set trail fade opacity, clamped to [0.06, 0.6].
     * @param {number} fade
     */
    setTrailFade(fade) {
      const num = Number(fade);
      if (!Number.isFinite(num)) {
        return;
      }
      this.trailFade = clamp(num, MIN_TRAIL_FADE, MAX_TRAIL_FADE);
      this._updateFadeStyles();
    }

    /**
     * Clear canvas to the deep-space background color.
     * @param {boolean} [hard=false] If true, also clears active ripples and resets frame counter.
     */
    clear(hard) {
      if (hard) {
        this.ripples.length = 0;
        this._frameCount = 0;
      }
      if (!this.ctx || !this.canvas || this.width <= 0 || this.height <= 0) {
        return;
      }
      if (this.canvas.width <= 0 || this.canvas.height <= 0) {
        return;
      }
      const ctx = this.ctx;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.fillStyle = this.backgroundColor;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    /**
     * Spawn an expanding ripple ring from a mouse click or shockwave.
     * @param {number} x
     * @param {number} y
     * @param {'attract'|'repel'} [mode='repel']
     * @param {number} [maxRadius]
     */
    addRipple(x, y, mode, maxRadius) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return;
      }
      const rippleMode = mode === 'attract' ? 'attract' : 'repel';
      const defaultMax = rippleMode === 'attract' ? 145 : 220;
      const safeMax = Number.isFinite(maxRadius) && maxRadius > 0
        ? clamp(maxRadius, 24, 600)
        : defaultMax;

      if (this.ripples.length >= MAX_RIPPLES) {
        this.ripples.shift();
      }
      this.ripples.push({
        x,
        y,
        mode: rippleMode,
        age: 0,
        duration: rippleMode === 'attract' ? 0.62 : 0.72,
        maxRadius: safeMax,
      });
    }

    _drawBackground(ctx, w, h) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      if (this.trailEnabled) {
        if (this._frameCount > 0 && this._frameCount % this._scrubInterval === 0) {
          // Periodic darkening scrub breaks 8-bit integer rounding stalls at low trailFade.
          ctx.fillStyle = this._scrubFillStyle;
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.fillStyle = this._fadeFillStyle;
          ctx.fillRect(0, 0, w, h);
        }
        // Clamp background floor back to exact bgRgb so premultiplied alpha blending at
        // low trailFade never drifts #03050c down to #00000c, and keeps alpha opaque.
        ctx.globalCompositeOperation = 'lighten';
        ctx.fillStyle = this.backgroundColor;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
      } else {
        if (!this._vignetteCanvas || this._vignetteWidth !== w || this._vignetteHeight !== h) {
          this._rebuildVignette();
        }
        if (this._vignetteCanvas) {
          ctx.drawImage(this._vignetteCanvas, 0, 0, w, h);
        } else {
          ctx.fillStyle = this.backgroundColor;
          ctx.fillRect(0, 0, w, h);
        }
      }
    }

    _drawWallBorder(ctx, w, h) {
      if (w < 24 || h < 24) {
        return;
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);

      // Soft recessed outer luminous rim.
      ctx.strokeStyle = 'rgba(70, 130, 235, 0.1)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2.5, 2.5, w - 5, h - 5);

      // Delicate 1px crisp containment edge.
      ctx.strokeStyle = 'rgba(116, 182, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

      // Subtle corner bracket accents.
      const tick = Math.min(12, Math.floor(Math.min(w, h) * 0.08));
      ctx.strokeStyle = 'rgba(145, 208, 255, 0.36)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(1, tick);
      ctx.lineTo(1, 1);
      ctx.lineTo(tick, 1);
      // Top-right
      ctx.moveTo(w - tick, 1);
      ctx.lineTo(w - 1, 1);
      ctx.lineTo(w - 1, tick);
      // Bottom-right
      ctx.moveTo(w - 1, h - tick);
      ctx.lineTo(w - 1, h - 1);
      ctx.lineTo(w - tick, h - 1);
      // Bottom-left
      ctx.moveTo(tick, h - 1);
      ctx.lineTo(1, h - 1);
      ctx.lineTo(1, h - tick);
      ctx.stroke();
    }

    _drawPointerField(ctx, pointerState) {
      if (!pointerState || !pointerState.active) {
        return;
      }
      const x = pointerState.x;
      const y = pointerState.y;
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return;
      }
      const isAttract = pointerState.mode === 'attract';
      const rawRadius = Number(pointerState.radius);
      const radius = Number.isFinite(rawRadius) && rawRadius > 0
        ? Math.max(12, rawRadius)
        : (isAttract ? 160 : 185);
      const t = this._time;

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;

      if (isAttract) {
        // Soft cyan-violet gravity well wash.
        const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
        wash.addColorStop(0.0, 'rgba(72, 232, 255, 0.16)');
        wash.addColorStop(0.35, 'rgba(116, 134, 255, 0.08)');
        wash.addColorStop(0.75, 'rgba(154, 92, 255, 0.025)');
        wash.addColorStop(1.0, 'rgba(34, 243, 255, 0)');
        ctx.fillStyle = wash;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Outer rotating dashed field ring.
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 0.55);
        ctx.strokeStyle = 'rgba(76, 224, 255, 0.38)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([10, 9]);
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Three soft rotating cyan-violet orbital arcs pulling inward.
        const arcCount = 3;
        for (let i = 0; i < arcCount; i++) {
          const frac = 0.78 - i * 0.22;
          const ar = radius * frac;
          const dir = i % 2 === 0 ? 1 : -1;
          const start = t * (0.9 + i * 0.5) * dir + i * 2.094;
          const span = 1.45 - i * 0.15;
          ctx.strokeStyle = i === 1
            ? 'rgba(170, 118, 255, 0.48)'
            : 'rgba(64, 234, 255, 0.46)';
          ctx.lineWidth = 1.6 - i * 0.2;
          ctx.beginPath();
          ctx.arc(x, y, ar, start, start + span);
          ctx.stroke();

          ctx.strokeStyle = i === 1
            ? 'rgba(84, 224, 255, 0.26)'
            : 'rgba(168, 107, 255, 0.28)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(x, y, ar, start + Math.PI, start + Math.PI + span * 0.72);
          ctx.stroke();
        }

        // Gentle swirling spiral accent near the core.
        const spiralR = Math.min(28, radius * 0.22);
        ctx.strokeStyle = 'rgba(130, 240, 255, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let s = 0; s <= 18; s++) {
          const p = s / 18;
          const ang = -t * 3.2 + p * Math.PI * 2.6;
          const sr = spiralR * p;
          const sx = x + Math.cos(ang) * sr;
          const sy = y + Math.sin(ang) * sr;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Core pinprick glow.
        ctx.fillStyle = 'rgba(218, 252, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Active repel shockwave: intense coral-amber outer ring + harmonic inner rings.
        const flash = ctx.createRadialGradient(x, y, 0, x, y, radius);
        flash.addColorStop(0.0, 'rgba(255, 196, 128, 0.22)');
        flash.addColorStop(0.26, 'rgba(255, 104, 86, 0.14)');
        flash.addColorStop(0.7, 'rgba(255, 76, 98, 0.04)');
        flash.addColorStop(1.0, 'rgba(255, 82, 82, 0)');
        ctx.fillStyle = flash;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // Outer crisp coral-amber containment ring.
        const pulse = 1 + Math.sin(t * 14) * 0.025;
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 114, 86, 0.68)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(x, y, radius * pulse, 0, Math.PI * 2);
        ctx.stroke();

        // Secondary faint amber rim.
        ctx.strokeStyle = 'rgba(255, 198, 102, 0.3)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(x, y, radius * pulse + 4.5, 0, Math.PI * 2);
        ctx.stroke();

        // Expanding harmonic inner wave rings.
        for (let i = 0; i < 2; i++) {
          const phase = (t * 1.85 + i * 0.5) % 1;
          const wr = 6 + phase * (radius - 6);
          const wf = (1 - phase) * (1 - phase);
          ctx.strokeStyle = i === 0
            ? `rgba(255, 128, 92, ${wf * 0.72})`
            : `rgba(255, 206, 112, ${wf * 0.6})`;
          ctx.lineWidth = 1.8 * (0.45 + 0.55 * (1 - phase));
          ctx.beginPath();
          ctx.arc(x, y, wr, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Core flash dot.
        ctx.fillStyle = 'rgba(255, 236, 206, 0.92)';
        ctx.beginPath();
        ctx.arc(x, y, 4.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawAndAdvanceRipples(ctx, dt) {
      const ripples = this.ripples;
      if (ripples.length === 0) {
        return;
      }

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);

      let writeIdx = 0;
      for (let i = 0; i < ripples.length; i++) {
        const rip = ripples[i];
        rip.age += dt;
        if (rip.age >= rip.duration) {
          continue;
        }
        const p = rip.age / rip.duration;
        const inv = 1 - p;
        const eased = 1 - inv * inv * inv;
        const alpha = Math.pow(inv, 1.75);
        const radius = 6 + (rip.maxRadius - 6) * eased;

        if (rip.mode === 'attract') {
          ctx.strokeStyle = `rgba(74, 228, 255, ${alpha * 0.62})`;
          ctx.lineWidth = 1.2 + inv * 1.4;
          ctx.beginPath();
          ctx.arc(rip.x, rip.y, radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(170, 118, 255, ${alpha * 0.36})`;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(rip.x, rip.y, radius * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = `rgba(255, 108, 86, ${alpha * 0.72})`;
          ctx.lineWidth = 1.3 + inv * 2.0;
          ctx.beginPath();
          ctx.arc(rip.x, rip.y, radius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = `rgba(255, 198, 104, ${alpha * 0.42})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(rip.x, rip.y, radius * 0.68, 0, Math.PI * 2);
          ctx.stroke();
        }

        ripples[writeIdx++] = rip;
      }
      ripples.length = writeIdx;
    }

    /**
     * Render a single frame of the simulation.
     *
     * @param {object} sim          { width, height, particleCount, px, py, vx, vy, color, boundaryMode }
     * @param {object} [pointerState] { active, mode: 'attract'|'repel', x, y, radius }
     * @param {number} [dt=1/60]    Frame delta time in seconds.
     * @returns {{ drawnCount: number, lastRenderMs: number, spriteCount: number, activeRipples: number }}
     */
    render(sim, pointerState, dt) {
      const spriteCount = this.glowSprites.length;
      if (!this.ctx || !this.canvas || this.width <= 0 || this.height <= 0 ||
          this.canvas.width <= 0 || this.canvas.height <= 0 || !sim) {
        this.lastRenderMs = 0;
        return {
          drawnCount: 0,
          lastRenderMs: 0,
          spriteCount,
          activeRipples: this.ripples.length,
        };
      }

      const tStart = nowMs();
      const rawDt = Number(dt);
      const safeDt = Number.isFinite(rawDt) && rawDt > 0 ? clamp(rawDt, 0, 0.1) : 1 / 60;
      this._frameCount++;
      this._time += safeDt;

      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      // 1. Background fill / motion trail fade.
      this._drawBackground(ctx, w, h);

      // 2. Subtle elastic boundary cue.
      if (sim.boundaryMode === 'wall') {
        this._drawWallBorder(ctx, w, h);
      }

      // 3. Particle rendering (zero allocations inside the loop).
      let drawnCount = 0;
      const count = sim.particleCount | 0;
      const px = sim.px;
      const py = sim.py;
      const vx = sim.vx;
      const vy = sim.vy;
      const color = sim.color;

      if (count > 0 && px && py && color && spriteCount > 0) {
        const hasVel = Boolean(vx && vy);
        if (this.glowEnabled) {
          const sprites = this.glowSprites;
          const baseHalf = GLOW_BASE_HALF;
          const boost = GLOW_FLARE_BOOST;
          const halfFlareSq = SPEED_SQ_HALF_FLARE;

          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = this.trailEnabled ? 0.88 : 0.96;

          for (let i = 0; i < count; i++) {
            let c = color[i];
            if (c < 0 || c >= spriteCount) {
              c = ((c % spriteCount) + spriteCount) % spriteCount;
            }
            const sprite = sprites[c];
            if (!sprite) {
              const entry = this.palette[c];
              ctx.fillStyle = entry.hex;
              ctx.fillRect(px[i] - 2, py[i] - 2, 4, 4);
              drawnCount++;
              continue;
            }
            let half = baseHalf;
            if (hasVel) {
              const vxi = vx[i];
              const vyi = vy[i];
              const speedSq = vxi * vxi + vyi * vyi;
              // Bounded rational flare curve avoids per-particle Math.sqrt.
              half += boost * (speedSq / (speedSq + halfFlareSq));
            }
            const size = half * 2;
            ctx.drawImage(sprite, px[i] - half, py[i] - half, size, size);
            drawnCount++;
          }
        } else {
          const sprites = this.dotSprites;
          const dotHalf = DOT_HALF_SIZE;
          const dotSize = DOT_DRAW_SIZE;

          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;

          for (let i = 0; i < count; i++) {
            let c = color[i];
            if (c < 0 || c >= spriteCount) {
              c = ((c % spriteCount) + spriteCount) % spriteCount;
            }
            const sprite = sprites[c];
            if (!sprite) {
              const entry = this.palette[c];
              ctx.fillStyle = entry.hex;
              ctx.fillRect(px[i] - 2, py[i] - 2, 4, 4);
              drawnCount++;
              continue;
            }
            ctx.drawImage(sprite, px[i] - dotHalf, py[i] - dotHalf, dotSize, dotSize);
            drawnCount++;
          }
        }
      }

      // 4. Interactive pointer field visuals & expanding ripples.
      this._drawPointerField(ctx, pointerState);
      this._drawAndAdvanceRipples(ctx, safeDt);

      // 5. Restore clean canvas state before returning.
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);

      const lastRenderMs = nowMs() - tStart;
      this.lastRenderMs = lastRenderMs;
      return {
        drawnCount,
        lastRenderMs,
        spriteCount,
        activeRipples: this.ripples.length,
      };
    }
  }

  global.ParticleLifeRenderer = {
    CanvasRenderer,
  };
})(typeof window !== 'undefined' ? window : globalThis);
