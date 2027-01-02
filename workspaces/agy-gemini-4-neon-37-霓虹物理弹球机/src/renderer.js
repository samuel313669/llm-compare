/**
 * CyberPinball — High-DPI Neon Arcade Canvas 2D Renderer & VFX System
 * Pure vanilla JS IIFE module exposing `window.CyberRenderer` (zero external libraries).
 * Renders the 480x820 cyber-neon pinball cabinet with layered glow geometry,
 * cached circuit-etched playfield art, diegetic backlit inserts, exact 1:1 tapered-capsule
 * flippers, chrome pinballs with plasma trails, additive sparks/shockwaves, and arcade banners.
 */
(function (root) {
  'use strict';

  const LOGICAL_WIDTH = 480;
  const LOGICAL_HEIGHT = 820;
  const MID_X = 223;
  const MAX_PARTICLES = 180;
  const MAX_RINGS = 24;
  const MAX_FLOAT_TEXTS = 32;
  const COMBO_WINDOW = 2.6;

  const FONT_DISPLAY = '"Orbitron", "Rajdhani", "Segoe UI", "Trebuchet MS", system-ui, sans-serif';
  const FONT_MONO = '"JetBrains Mono", "Consolas", "Courier New", monospace';

  const PALETTE = {
    bgDeep: '#05060f',
    bgMid: '#0a0c1c',
    bgCore: '#111632',
    purple: '#a855f7',
    cyan: '#00f0ff',
    pink: '#ff00aa',
    mint: '#00ffaa',
    gold: '#ffd700',
    danger: '#ff2a55',
    white: '#ffffff',
  };

  const MULTIPLIER_COLORS = [
    '#00f0ff', // 1X
    '#a855f7', // 2X
    '#ff00aa', // 3X
    '#00ffaa', // 4X
    '#ffd700', // 5X
  ];

  // Memoized color -> { r, g, b } cache for zero per-frame regex/parsing overhead
  const rgbCache = Object.create(null);
  let rgbCacheSize = 0;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function toHexByte(n) {
    const h = clamp(Math.round(n), 0, 255).toString(16);
    return h.length < 2 ? '0' + h : h;
  }

  function parseHexRgb(color) {
    if (!color || typeof color !== 'string') {
      return { r: 0, g: 240, b: 255 };
    }
    const cached = rgbCache[color];
    if (cached) return cached;

    let rgb;
    if (color.charAt(0) === 'r' && color.indexOf('rgb') === 0) {
      const m = color.match(/\d+/g);
      rgb = m && m.length >= 3
        ? { r: parseInt(m[0], 10), g: parseInt(m[1], 10), b: parseInt(m[2], 10) }
        : { r: 0, g: 240, b: 255 };
    } else {
      let clean = color.charAt(0) === '#' ? color.slice(1) : color;
      if (clean.length === 3) {
        clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
      }
      const num = parseInt(clean, 16);
      rgb = Number.isFinite(num)
        ? { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 }
        : { r: 0, g: 240, b: 255 };
    }

    if (rgbCacheSize < 256) {
      rgbCache[color] = rgb;
      rgbCacheSize++;
    }
    return rgb;
  }

  function hexToRgba(color, alpha) {
    const rgb = parseHexRgb(color);
    return 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  function lerpHexColor(hexA, hexB, t) {
    // Quantize to 64 crisp visual steps so color strings remain cache-friendly
    const k = Math.round(clamp(t, 0, 1) * 64) / 64;
    const a = parseHexRgb(hexA);
    const b = parseHexRgb(hexB);
    return (
      '#' +
      toHexByte(a.r + (b.r - a.r) * k) +
      toHexByte(a.g + (b.g - a.g) * k) +
      toHexByte(a.b + (b.b - a.b) * k)
    );
  }

  function getPlungerChargeColor(charge) {
    const c = clamp(charge || 0, 0, 1);
    if (c < 0.5) {
      return lerpHexColor(PALETTE.cyan, PALETTE.purple, c * 2);
    }
    return lerpHexColor(PALETTE.purple, PALETTE.gold, (c - 0.5) * 2);
  }

  /**
   * Performant 3-pass layered neon stroke on the current Canvas 2D path.
   * Traces geometry once and strokes outer bloom, mid glow, and crisp hot core.
   */
  function strokeNeonCurrentPath(ctx, color, lineWidth, coreColor, intensity) {
    const boost = intensity != null ? intensity : 1;
    const prevAlpha = ctx.globalAlpha;
    const prevCap = ctx.lineCap;
    const prevJoin = ctx.lineJoin;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer translucent wide bloom
    ctx.globalAlpha = clamp(prevAlpha * 0.22 * boost, 0, 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth * 3.0;
    ctx.stroke();

    // Mid neon glow
    ctx.globalAlpha = clamp(prevAlpha * 0.55 * boost, 0, 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth * 1.6;
    ctx.stroke();

    // Crisp bright inner core
    ctx.globalAlpha = clamp(prevAlpha * 0.96 * Math.min(1.25, boost), 0, 1);
    ctx.strokeStyle = coreColor || PALETTE.white;
    ctx.lineWidth = Math.max(1.0, lineWidth * 0.62);
    ctx.stroke();

    ctx.globalAlpha = prevAlpha;
    ctx.lineCap = prevCap;
    ctx.lineJoin = prevJoin;
  }

  /**
   * Trace a rounded rectangle path cleanly without relying on ctx.roundRect support.
   */
  function traceRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }

  /**
   * Trace a chamfered cyber pill/banner container path.
   */
  function traceChamferRect(ctx, x, y, w, h, cut) {
    const c = Math.min(cut, w * 0.25, h * 0.45);
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
    ctx.closePath();
  }

  /**
   * Trace the exact tapered-capsule flipper silhouette in local coordinates
   * (origin at pivot, extending along +x to length). Matches physics collider 1:1.
   */
  function traceFlipperCapsule(ctx, length, baseRadius, tipRadius) {
    const r1 = baseRadius;
    const r2 = tipRadius;
    const ratio = clamp((r1 - r2) / Math.max(length, 1e-4), -0.999, 0.999);
    const phi = Math.acos(ratio);

    ctx.beginPath();
    ctx.arc(0, 0, r1, phi, Math.PI * 2 - phi, false);
    ctx.arc(length, 0, r2, -phi, phi, false);
    ctx.closePath();
  }

  /**
   * Group contiguous line segments into continuous polylines for seamless neon joins.
   */
  function groupSegmentsIntoPolylines(segments) {
    const polylines = [];
    if (!segments || segments.length === 0) return polylines;

    let current = null;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (!seg || seg.active === false) continue;

      if (
        current &&
        current.color === seg.color &&
        Math.abs(current.points[current.points.length - 1].x - seg.x1) < 0.75 &&
        Math.abs(current.points[current.points.length - 1].y - seg.y1) < 0.75
      ) {
        current.points.push({ x: seg.x2, y: seg.y2 });
      } else {
        current = {
          color: seg.color || PALETTE.purple,
          thickness: seg.thickness || 3,
          points: [
            { x: seg.x1, y: seg.y1 },
            { x: seg.x2, y: seg.y2 },
          ],
        };
        polylines.push(current);
      }
    }
    return polylines;
  }

  /**
   * CyberRenderer.NeonRenderer
   */
  class NeonRenderer {
    constructor(canvas) {
      if (!canvas) {
        throw new Error('CyberRenderer.NeonRenderer requires a Canvas element.');
      }
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = LOGICAL_WIDTH;
      this.height = LOGICAL_HEIGHT;

      this.particles = [];
      this.rings = [];
      this.floatTexts = [];
      this.banners = [];
      this.shake = { intensity: 0, x: 0, y: 0 };
      this.time = 0;
      this.dpr = 1;

      this._bgCache = null;
      this._bgCacheDpr = 0;
      this._cachedOuterPolylines = null;
      this._cachedInlanePolylines = null;
      this._cachedTableRef = null;

      this.resize();
    }

    /**
     * Configure backing resolution cleanly for logical 480x820 with DPR capped at 2.
     */
    resize(customDpr) {
      const deviceDpr =
        typeof window !== 'undefined' && window.devicePixelRatio
          ? window.devicePixelRatio
          : 1;
      this.dpr = Math.min(2, customDpr || deviceDpr || 1);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this._bgCacheDpr = 0;
    }

    /**
     * Reset all transient VFX pools and micro screen shake.
     */
    clearEffects() {
      this.particles.length = 0;
      this.rings.length = 0;
      this.floatTexts.length = 0;
      this.banners.length = 0;
      this.shake.intensity = 0;
      this.shake.x = 0;
      this.shake.y = 0;
    }

    /**
     * Trigger visual feedback from CyberRules onEffect(fx) payloads.
     */
    triggerEffect(fx) {
      if (!fx || !fx.type) return;

      switch (fx.type) {
        case 'sparks': {
          const count = Math.max(1, Math.min(48, Math.round(fx.count || 12)));
          const baseSpeed = fx.speed || 280;
          const color = fx.color || PALETTE.cyan;
          const ox = fx.x != null ? fx.x : MID_X;
          const oy = fx.y != null ? fx.y : 360;

          for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const spd = baseSpeed * (0.32 + Math.random() * 0.88);
            const life = 0.24 + Math.random() * 0.34;
            this.particles.push({
              x: ox,
              y: oy,
              px: ox,
              py: oy,
              vx: Math.cos(angle) * spd,
              vy: Math.sin(angle) * spd - 35,
              color: color,
              size: 1.5 + Math.random() * 1.9,
              life: life,
              maxLife: life,
            });
          }

          if (this.particles.length > MAX_PARTICLES) {
            this.particles.splice(0, this.particles.length - MAX_PARTICLES);
          }
          break;
        }

        case 'ring': {
          const maxRadius = fx.maxRadius || 48;
          const duration = clamp(0.26 + maxRadius * 0.0016, 0.28, 0.52);
          this.rings.push({
            x: fx.x != null ? fx.x : MID_X,
            y: fx.y != null ? fx.y : 360,
            color: fx.color || PALETTE.cyan,
            radius: 6,
            startRadius: 6,
            maxRadius: maxRadius,
            alpha: 1,
            lineWidth: fx.lineWidth || 3.2,
            life: duration,
            maxLife: duration,
          });
          if (this.rings.length > MAX_RINGS) {
            this.rings.splice(0, this.rings.length - MAX_RINGS);
          }
          break;
        }

        case 'floatText': {
          const duration = fx.duration || 0.95;
          const scale = fx.scale || 1.0;
          const safeX = clamp(fx.x != null ? fx.x : MID_X, 50, 412);
          const safeY = clamp(fx.y != null ? fx.y : 380, 48, 785);
          this.floatTexts.push({
            x: safeX,
            y: safeY,
            text: String(fx.text || ''),
            color: fx.color || PALETTE.cyan,
            scale: scale,
            vy: -56 - Math.min(20, (scale - 1) * 28),
            life: duration,
            maxLife: duration,
          });
          if (this.floatTexts.length > MAX_FLOAT_TEXTS) {
            this.floatTexts.splice(0, this.floatTexts.length - MAX_FLOAT_TEXTS);
          }
          break;
        }

        case 'shake': {
          const incoming = fx.intensity != null ? fx.intensity : 5;
          this.shake.intensity = Math.min(16, Math.max(this.shake.intensity, incoming));
          break;
        }

        case 'banner': {
          const duration = fx.duration || 2.0;
          const banner = {
            title: String(fx.title || ''),
            subtitle: fx.subtitle != null ? String(fx.subtitle) : '',
            color: fx.color || PALETTE.cyan,
            life: duration,
            maxLife: duration,
          };
          // Replace active banner cleanly so rapid chained rewards (e.g. Bank Clear -> Multiball) never overlap
          this.banners = [banner];
          break;
        }

        default:
          break;
      }
    }

    /**
     * Advance time, particles, shockwave rings, floating score popups, banners, and micro screen shake.
     */
    updateEffects(dt) {
      if (!dt || dt <= 0) return;
      const safeDt = Math.min(dt, 0.05);
      this.time += safeDt;

      // 1. Update spark particles (gravity + smooth exponential drag)
      const dragFactor = Math.exp(-3.1 * safeDt);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= safeDt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.px = p.x;
        p.py = p.y;
        p.vy += 410 * safeDt;
        p.vx *= dragFactor;
        p.vy *= dragFactor;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
      }

      // 2. Update expanding shockwave rings
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= safeDt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const progress = 1 - r.life / r.maxLife;
        const easeOut = 1 - Math.pow(1 - progress, 3);
        r.radius = r.startRadius + (r.maxRadius - r.startRadius) * easeOut;
        r.alpha = Math.pow(1 - progress, 1.7);
      }

      // 3. Update floating score popups
      const textDrag = Math.exp(-2.1 * safeDt);
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.life -= safeDt;
        if (ft.life <= 0) {
          this.floatTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * safeDt;
        ft.vy *= textDrag;
      }

      // 4. Update arcade banners
      for (let i = this.banners.length - 1; i >= 0; i--) {
        const b = this.banners[i];
        b.life -= safeDt;
        if (b.life <= 0) {
          this.banners.splice(i, 1);
        }
      }

      // 5. Update damped micro screen shake
      if (this.shake.intensity > 0.12) {
        const angle = Math.random() * Math.PI * 2;
        const mag = this.shake.intensity * (0.45 + Math.random() * 0.55);
        this.shake.x = Math.cos(angle) * mag;
        this.shake.y = Math.sin(angle) * mag;
        this.shake.intensity *= Math.exp(-13.5 * safeDt);
      } else {
        this.shake.intensity = 0;
        this.shake.x = 0;
        this.shake.y = 0;
      }
    }

    /**
     * Main per-frame render entry point.
     */
    render(world, table, engine, dt) {
      if (dt > 0) {
        this.updateEffects(dt);
      }

      const ctx = this.ctx;
      if (!ctx) return;

      this._syncTableCaches(table);

      const isAttract = !!(engine && engine.state === 'ATTRACT');
      const attract = isAttract ? this._computeAttractPulse() : null;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.save();

      // Clear outer frame behind shake transform so shake never exposes stale edge pixels
      ctx.fillStyle = PALETTE.bgDeep;
      ctx.fillRect(0, 0, this.width, this.height);

      if (this.shake.x !== 0 || this.shake.y !== 0) {
        ctx.translate(this.shake.x, this.shake.y);
      }

      // 1. Table Base, Cyber Circuit Playfield Art & Diegetic Backlit Inserts
      this._drawPlayfieldBase(ctx, table);
      this._drawDrainHazard(ctx, world, engine);
      this._drawMultiballPorts(ctx, table, engine);
      this._drawDiegeticInserts(ctx, table, engine, attract);

      // 2. Top 3 Rollover Lanes (C, Y, B)
      this._drawRollovers(ctx, table, attract);

      // 3. Outer Walls, Top Arch, Plunger Lane & Inlane Guides
      this._drawTableWallsAndGuides(ctx, table);

      // 4. One-Way Shooter Gate
      this._drawOneWayGate(ctx, table);

      // 5. Spring Plunger Assembly
      this._drawPlunger(ctx, table, engine);

      // 6. 4 Side Drop Targets & Right Power Target
      this._drawDropTargets(ctx, table, attract);
      this._drawPowerTarget(ctx, table, attract);

      // 7. Left & Right Triangular Slingshots
      this._drawSlingshots(ctx, table, attract);

      // 8. 4 High-Energy Pop Bumpers
      this._drawBumpers(ctx, table, attract);

      // 9. Left & Right Flippers
      this._drawFlippers(ctx, world, table);

      // 10. Metallic Pinballs + Dynamic Plasma Trails
      this._drawBalls(ctx, world);

      // 11. VFX Foreground Layer (Additive sparks/rings, floating score popups, arcade banners)
      this._drawVfxForeground(ctx);

      // 12. Subtle Tilt Warning Border Overlay
      if (engine && engine.tilted) {
        this._drawTiltOverlay(ctx);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Internal Caching & Attract Lighting Helpers
    // -------------------------------------------------------------------------

    _syncTableCaches(table) {
      if (!table || table === this._cachedTableRef) return;
      this._cachedTableRef = table;
      const decor = table.decor || {};
      this._cachedOuterPolylines = groupSegmentsIntoPolylines(decor.outerWalls || []);
      this._cachedInlanePolylines = groupSegmentsIntoPolylines(decor.inlaneGuides || []);
      this._bgCacheDpr = 0; // rebuild playfield floor cache using table geometry
    }

    _computeAttractPulse() {
      const t = this.time;
      const activeLane = Math.floor(t * 3.6) % 3;
      const rollovers = [0, 0, 0];
      for (let i = 0; i < 3; i++) {
        const step = i === activeLane ? 1.0 : 0.0;
        const wave = 0.5 + 0.5 * Math.sin(t * 4.5 - i * 1.15);
        rollovers[i] = Math.max(step * 0.9, wave * 0.45);
      }

      // Clockwise diamond chase: 0 (top) -> 2 (right) -> 3 (bottom) -> 1 (left)
      const order = [0, 3, 1, 2];
      const bumpers = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const w = Math.sin(t * 4.4 - order[i] * (Math.PI * 0.5));
        bumpers[i] = w > 0 ? w * 0.55 : 0;
      }

      const drops = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const w = 0.5 + 0.5 * Math.sin(t * 4.2 - i * 0.85);
        drops[i] = w * 0.65;
      }

      const power = 0.5 + 0.5 * Math.sin(t * 3.8);
      const slings = [
        Math.max(0, Math.sin(t * 3.2)) * 0.5,
        Math.max(0, Math.sin(t * 3.2 + Math.PI)) * 0.5,
      ];
      const corePulse = 0.5 + 0.5 * Math.sin(t * 2.8);

      return {
        rollovers: rollovers,
        bumpers: bumpers,
        drops: drops,
        power: power,
        slings: slings,
        corePulse: corePulse,
      };
    }

    // -------------------------------------------------------------------------
    // Layer 1: Cached Static Playfield Floor & Dynamic Backlit Inserts
    // -------------------------------------------------------------------------

    _drawPlayfieldBase(ctx, table) {
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        if (!this._bgCache || this._bgCacheDpr !== this.dpr) {
          const off = document.createElement('canvas');
          off.width = Math.round(this.width * this.dpr);
          off.height = Math.round(this.height * this.dpr);
          const octx = off.getContext('2d');
          if (octx) {
            octx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            this._paintStaticPlayfield(octx, table);
            this._bgCache = off;
            this._bgCacheDpr = this.dpr;
          }
        }
        if (this._bgCache) {
          ctx.drawImage(this._bgCache, 0, 0, this.width, this.height);
          return;
        }
      }
      this._paintStaticPlayfield(ctx, table);
    }

    _traceCabinetInteriorPath(ctx, table) {
      ctx.beginPath();
      const archSegs = table && Array.isArray(table.archSegments) ? table.archSegments : null;
      if (archSegs && archSegs.length > 0) {
        ctx.moveTo(archSegs[0].x1, archSegs[0].y1);
        for (let i = 0; i < archSegs.length; i++) {
          ctx.lineTo(archSegs[i].x2, archSegs[i].y2);
        }
      } else {
        const arch = (table && table.decor && table.decor.archCenter) || {
          cx: 240,
          cy: 200,
          rx: 222,
          ry: 182,
        };
        ctx.ellipse(arch.cx, arch.cy, arch.rx, arch.ry, 0, Math.PI, Math.PI * 2, false);
      }
      ctx.lineTo(462, 795);
      ctx.lineTo(428, 795);
      ctx.lineTo(428, 712);
      ctx.lineTo(304, 795);
      ctx.lineTo(142, 795);
      ctx.lineTo(18, 712);
      ctx.lineTo(18, 515);
      ctx.lineTo(41, 482);
      ctx.lineTo(24, 332);
      ctx.lineTo(18, 326);
      ctx.closePath();
    }

    _paintStaticPlayfield(ctx, table) {
      const w = this.width;
      const h = this.height;

      // 1. Deep obsidian outer backdrop
      const outerGrad = ctx.createRadialGradient(MID_X, 340, 30, MID_X, 410, 560);
      outerGrad.addColorStop(0, '#0c1026');
      outerGrad.addColorStop(0.55, '#070916');
      outerGrad.addColorStop(1, '#03040a');
      ctx.fillStyle = outerGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Clipped cabinet interior playfield surface
      ctx.save();
      this._traceCabinetInteriorPath(ctx, table);
      ctx.clip();

      const floorGrad = ctx.createRadialGradient(MID_X, 310, 24, MID_X, 420, 490);
      floorGrad.addColorStop(0, '#131838');
      floorGrad.addColorStop(0.42, '#0b0e24');
      floorGrad.addColorStop(0.82, '#070918');
      floorGrad.addColorStop(1, '#05060f');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, 0, w, h);

      // Top arch ambient neon aura spilling onto the upper playfield
      const archGlow = ctx.createRadialGradient(240, 120, 40, 240, 195, 250);
      archGlow.addColorStop(0, 'rgba(168, 85, 247, 0.16)');
      archGlow.addColorStop(0.55, 'rgba(0, 240, 255, 0.06)');
      archGlow.addColorStop(1, 'rgba(5, 6, 15, 0)');
      ctx.fillStyle = archGlow;
      ctx.fillRect(0, 0, w, 460);

      // Lower flipper bay subtle cool pool of light
      const flipperGlow = ctx.createRadialGradient(MID_X, 710, 16, MID_X, 710, 175);
      flipperGlow.addColorStop(0, 'rgba(0, 240, 255, 0.09)');
      flipperGlow.addColorStop(0.6, 'rgba(255, 0, 170, 0.04)');
      flipperGlow.addColorStop(1, 'rgba(5, 6, 15, 0)');
      ctx.fillStyle = flipperGlow;
      ctx.fillRect(0, 520, w, 300);

      // 3. Subtle Perspective Cyber Grid
      ctx.save();
      ctx.lineWidth = 1;
      const vanishX = MID_X;
      const vanishY = -280;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.048)';
      ctx.beginPath();
      for (let gx = -120; gx <= 580; gx += 34) {
        ctx.moveTo(vanishX + (gx - vanishX) * 0.25, 16);
        ctx.lineTo(gx, h);
      }
      ctx.stroke();

      // Horizontal perspective-spaced lines
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.05)';
      ctx.beginPath();
      let gy = 38;
      let step = 20;
      while (gy < h) {
        ctx.moveTo(16, gy);
        ctx.lineTo(428, gy);
        gy += step;
        step *= 1.045;
      }
      ctx.stroke();
      ctx.restore();

      // 4. Etched PCB Circuit Traces (Symmetric Cyber Architecture around MID_X = 223)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const drawTracePair = function (pts, color, width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width || 1.25;
        // Left side
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
          else ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.stroke();

        // Mirrored right side across MID_X = 223
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const mx = MID_X * 2 - pts[i][0];
          if (i === 0) ctx.moveTo(mx, pts[i][1]);
          else ctx.lineTo(mx, pts[i][1]);
        }
        ctx.stroke();

        // Tiny solder pad circles at endpoints
        const last = pts[pts.length - 1];
        const first = pts[0];
        ctx.fillStyle = color;
        const pads = [
          first,
          last,
          [MID_X * 2 - first[0], first[1]],
          [MID_X * 2 - last[0], last[1]],
        ];
        for (let i = 0; i < pads.length; i++) {
          ctx.beginPath();
          ctx.arc(pads[i][0], pads[i][1], 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      // Upper arch -> bumper cluster conduits
      drawTracePair(
        [[112, 92], [112, 152], [156, 196], [156, 232]],
        'rgba(0, 240, 255, 0.13)',
        1.25
      );
      drawTracePair(
        [[132, 128], [132, 168], [174, 210]],
        'rgba(168, 85, 247, 0.12)',
        1.1
      );
      // Mid playfield -> center multiplier core conduits
      drawTracePair(
        [[76, 338], [118, 380], [118, 434], [158, 472]],
        'rgba(0, 240, 255, 0.11)',
        1.2
      );
      drawTracePair(
        [[62, 420], [96, 454], [96, 512], [138, 532]],
        'rgba(168, 85, 247, 0.11)',
        1.15
      );
      // Center core -> slingshots & flippers power buses
      drawTracePair(
        [[164, 510], [138, 536], [138, 588], [178, 628], [178, 686]],
        'rgba(255, 0, 170, 0.11)',
        1.2
      );
      drawTracePair(
        [[198, 578], [198, 646], [156, 688]],
        'rgba(0, 240, 255, 0.11)',
        1.1
      );
      // Vertical spine trace from rollover bay down to bumper diamond and multiplier core
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(MID_X, 136);
      ctx.lineTo(MID_X, 428);
      ctx.moveTo(MID_X, 574);
      ctx.lineTo(MID_X, 712);
      ctx.stroke();

      // 5. Etched Bumper Diamond Reactor Backplate
      ctx.beginPath();
      ctx.moveTo(223, 188);
      ctx.lineTo(290, 258);
      ctx.lineTo(223, 328);
      ctx.lineTo(156, 258);
      ctx.closePath();
      ctx.fillStyle = 'rgba(168, 85, 247, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.18)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner diamond stencil
      ctx.beginPath();
      ctx.moveTo(223, 212);
      ctx.lineTo(266, 258);
      ctx.lineTo(223, 304);
      ctx.lineTo(180, 258);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 0, 170, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle center diamond cyber emblem crosshair
      ctx.beginPath();
      ctx.arc(223, 258, 12, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
      ctx.stroke();

      // 6. Subtle etched "CYBER PINBALL" playfield apron watermark above flippers
      ctx.font = '700 10px ' + FONT_DISPLAY;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0, 240, 255, 0.14)';
      ctx.fillText('CYBER  //  PINBALL', MID_X, 632);

      // Subtle geometric chevron brackets flanking the lower playfield
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.11)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(164, 632);
      ctx.lineTo(150, 632);
      ctx.moveTo(282, 632);
      ctx.lineTo(296, 632);
      ctx.stroke();

      // 7. Plunger Lane Track Floor
      const laneGrad = ctx.createLinearGradient(428, 196, 462, 196);
      laneGrad.addColorStop(0, 'rgba(6, 9, 24, 0.85)');
      laneGrad.addColorStop(0.5, 'rgba(18, 25, 56, 0.65)');
      laneGrad.addColorStop(1, 'rgba(6, 9, 24, 0.85)');
      ctx.fillStyle = laneGrad;
      ctx.fillRect(428, 196, 34, 599);

      // Center guide dashes inside plunger lane
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(445, 224);
      ctx.lineTo(445, 735);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle curved launch guide arrows along upper-right arch sweep
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.15)';
      ctx.lineWidth = 1.5;
      const archArrowAngles = [Math.PI * 1.84, Math.PI * 1.72, Math.PI * 1.60];
      for (let i = 0; i < archArrowAngles.length; i++) {
        const a = archArrowAngles[i];
        const px = 240 + Math.cos(a) * 202;
        const py = 200 + Math.sin(a) * 164;
        const tx = -Math.sin(a) * 202;
        const ty = Math.cos(a) * 164;
        const ang = Math.atan2(-ty, -tx); // pointing counter-clockwise into top playfield
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-5, -4);
        ctx.lineTo(4, 0);
        ctx.lineTo(-5, 4);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle inlane feed chevrons on left & right lanes
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
      for (let y = 602; y <= 662; y += 20) {
        ctx.beginPath();
        ctx.moveTo(33, y);
        ctx.lineTo(38, y + 6);
        ctx.lineTo(43, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 0, 170, 0.16)';
      for (let y = 602; y <= 662; y += 20) {
        ctx.beginPath();
        ctx.moveTo(403, y);
        ctx.lineTo(408, y + 6);
        ctx.lineTo(413, y);
        ctx.stroke();
      }

      ctx.restore(); // end circuit traces
      ctx.restore(); // end cabinet clip

      // Subtle outer bezel tech corner markings outside playfield
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }

    _drawDrainHazard(ctx, world, engine) {
      const t = this.time;
      let proximity = 0;
      if (world && Array.isArray(world.balls)) {
        for (let i = 0; i < world.balls.length; i++) {
          const b = world.balls[i];
          if (b && b.active && b.y > 670 && b.x > 130 && b.x < 320) {
            proximity = Math.max(proximity, clamp((b.y - 670) / 115, 0, 1));
          }
        }
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * (proximity > 0.2 ? 12 : 3.6));
      const boost = (engine && engine.tilted) ? 1.0 : (0.28 + pulse * 0.25 + proximity * 0.55);

      ctx.save();
      // Subtle crimson/pink drain pit glow
      const pitGrad = ctx.createRadialGradient(MID_X, 810, 12, MID_X, 804, 92);
      pitGrad.addColorStop(0, hexToRgba(PALETTE.danger, 0.34 * boost));
      pitGrad.addColorStop(0.6, hexToRgba(PALETTE.pink, 0.14 * boost));
      pitGrad.addColorStop(1, 'rgba(5, 6, 15, 0)');
      ctx.fillStyle = pitGrad;
      ctx.fillRect(130, 748, 186, 72);

      // Three cascading neon hazard chevrons at bottom center
      for (let i = 0; i < 3; i++) {
        const cy = 774 + i * 11;
        const w = 22 - i * 3;
        const wave = 0.45 + 0.55 * Math.sin(t * 5.2 - i * 0.9);
        const alpha = clamp((0.26 + wave * 0.45 + proximity * 0.35), 0.15, 0.92);
        ctx.beginPath();
        ctx.moveTo(MID_X - w, cy);
        ctx.lineTo(MID_X, cy + 7);
        ctx.lineTo(MID_X + w, cy);
        ctx.strokeStyle = hexToRgba(PALETTE.danger, alpha);
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        ctx.strokeStyle = hexToRgba(PALETTE.pink, alpha * 0.45);
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawMultiballPorts(ctx, table, engine) {
      const ports =
        (table && table.decor && table.decor.multiballPorts) || [
          { x: 388, y: 245, vx: -340, vy: -240 },
          { x: 58, y: 245, vx: 340, vy: -240 },
        ];
      const active = !!(engine && engine.multiballActive);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (active ? 8.5 : 2.6));
      const color = active ? PALETTE.cyan : PALETTE.purple;

      ctx.save();
      for (let i = 0; i < ports.length; i++) {
        const p = ports[i];
        const rot = this.time * (i === 0 ? -1.4 : 1.4) * (active ? 2.4 : 1);

        // Ambient glow halo
        const halo = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, active ? 26 : 19);
        halo.addColorStop(0, hexToRgba(color, active ? 0.36 + pulse * 0.2 : 0.14 + pulse * 0.08));
        halo.addColorStop(1, 'rgba(5, 6, 15, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(p.x, p.y, active ? 26 : 19, 0, Math.PI * 2);
        ctx.fill();

        // Recessed port aperture
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4, 6, 16, 0.88)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(color, active ? 0.85 : 0.36);
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Rotating dashed cyber emitter ring
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = hexToRgba(active ? PALETTE.mint : PALETTE.cyan, active ? 0.78 : 0.25);
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Directional eject chevron along (vx, vy)
        if (p.vx != null && p.vy != null) {
          const ang = Math.atan2(p.vy, p.vx);
          ctx.save();
          ctx.translate(p.x + Math.cos(ang) * 20, p.y + Math.sin(ang) * 20);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(-3.5, -3.5);
          ctx.lineTo(2.5, 0);
          ctx.lineTo(-3.5, 3.5);
          ctx.strokeStyle = hexToRgba(active ? PALETTE.cyan : PALETTE.purple, active ? 0.85 : 0.28);
          ctx.lineWidth = 1.6;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawDiegeticInserts(ctx, table, engine, attract) {
      const cx = MID_X;
      const coreY = 472;
      const coreR = 33;

      const mult = clamp((engine && engine.multiplier) || 1, 1, 5);
      const combo = (engine && engine.combo) || 0;
      const comboTimer = (engine && engine.comboTimer) || 0;
      const multiball = !!(engine && engine.multiballActive);

      const coreColor = MULTIPLIER_COLORS[mult - 1] || PALETTE.cyan;
      const breath = 0.5 + 0.5 * Math.sin(this.time * (mult > 1 ? 4.4 : 2.2));
      const attractBoost = attract ? attract.corePulse * 0.45 : 0;

      ctx.save();

      // A. Multiplier Core Halo (bright purple/gold/color aura when multiplier > 1)
      const haloR = mult > 1 ? 66 : 48;
      const haloAlpha = mult > 1 ? (0.28 + breath * 0.16) : (0.12 + attractBoost * 0.16);
      const halo = ctx.createRadialGradient(cx, coreY, 6, cx, coreY, haloR);
      halo.addColorStop(0, hexToRgba(coreColor, haloAlpha));
      halo.addColorStop(0.55, hexToRgba(mult >= 4 ? PALETTE.gold : PALETTE.purple, haloAlpha * 0.45));
      halo.addColorStop(1, 'rgba(5, 6, 15, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, coreY, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Recessed circular bezel
      ctx.beginPath();
      ctx.arc(cx, coreY, coreR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(7, 10, 26, 0.86)';
      ctx.fill();

      // Inner backlit multiplier tint
      const innerGrad = ctx.createRadialGradient(cx, coreY - 4, 2, cx, coreY, coreR);
      innerGrad.addColorStop(0, hexToRgba(coreColor, mult > 1 ? 0.34 : 0.15 + attractBoost * 0.12));
      innerGrad.addColorStop(1, hexToRgba(coreColor, 0.04));
      ctx.fillStyle = innerGrad;
      ctx.fill();

      // Neon perimeter ring
      ctx.beginPath();
      ctx.arc(cx, coreY, coreR, 0, Math.PI * 2);
      strokeNeonCurrentPath(
        ctx,
        coreColor,
        mult > 1 ? 2.4 : 1.6,
        mult > 1 ? PALETTE.white : coreColor,
        mult > 1 ? (0.95 + breath * 0.25) : (0.55 + attractBoost * 0.4)
      );

      // Subtle 12 radial cyber ticks around outer edge
      ctx.strokeStyle = hexToRgba(coreColor, mult > 1 ? 0.42 : 0.2);
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + this.time * (mult > 1 ? 0.28 : 0.08);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (coreR + 3), coreY + Math.sin(a) * (coreR + 3));
        ctx.lineTo(cx + Math.cos(a) * (coreR + 6.5), coreY + Math.sin(a) * (coreR + 6.5));
        ctx.stroke();
      }

      // Multiplier Typography (1X - 5X)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 22px ' + FONT_DISPLAY;
      ctx.fillStyle = mult > 1 ? PALETTE.white : hexToRgba(coreColor, 0.85);
      ctx.fillText(mult + 'X', cx, coreY - 3);

      ctx.font = '700 8px ' + FONT_DISPLAY;
      ctx.fillStyle = hexToRgba(coreColor, mult > 1 ? 0.92 : 0.6);
      ctx.fillText('MULTIPLIER', cx, coreY + 15);

      // B. Combo Ring Arc + Counter when engine.combo >= 2
      if (combo >= 2 && comboTimer > 0) {
        const ratio = clamp(comboTimer / COMBO_WINDOW, 0, 1);
        const comboColor = combo >= 8 ? PALETTE.gold : (combo >= 5 ? PALETTE.pink : PALETTE.cyan);
        const arcR = coreR + 10.5;
        const startA = -Math.PI * 0.5;
        const endA = startA + Math.PI * 2 * ratio;

        // Track ring
        ctx.beginPath();
        ctx.arc(cx, coreY, arcR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Glowing active combo timer arc
        ctx.beginPath();
        ctx.arc(cx, coreY, arcR, startA, endA, false);
        strokeNeonCurrentPath(ctx, comboColor, 2.6, PALETTE.white, 1.05);

        // Crisp combo pill below multiball badge so center banners never overlap it
        const pillY = 596;
        traceRoundedRect(ctx, cx - 46, pillY - 9, 92, 18, 9);
        ctx.fillStyle = 'rgba(6, 9, 24, 0.88)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(comboColor, 0.85);
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.font = '800 10.5px ' + FONT_DISPLAY;
        ctx.fillStyle = PALETTE.white;
        ctx.fillText(combo + 'X COMBO', cx, pillY + 0.5);
      }

      // C. 4 Multiball Lock / Drop Bank Status LED Diamonds (y = 532)
      const targets = (table && Array.isArray(table.dropTargets)) ? table.dropTargets : [];
      const diamondY = 532;
      const diamondSpacing = 26;
      const startX = cx - ((4 - 1) * diamondSpacing) * 0.5;
      const defaultDropColors = [PALETTE.mint, PALETTE.cyan, PALETTE.purple, PALETTE.pink];
      let droppedCount = 0;

      for (let i = 0; i < 4; i++) {
        const tObj = targets[i];
        const dx = startX + i * diamondSpacing;
        const dColor = (tObj && tObj.color) || defaultDropColors[i];
        const isLit = !!(tObj && tObj.dropped) || multiball;
        if (tObj && tObj.dropped) droppedCount++;
        const attractGlow = attract ? attract.drops[i] : 0;
        const activeLevel = isLit ? 1 : attractGlow * 0.6;

        if (activeLevel > 0.1) {
          const dHalo = ctx.createRadialGradient(dx, diamondY, 1, dx, diamondY, 15);
          dHalo.addColorStop(0, hexToRgba(dColor, 0.48 * activeLevel));
          dHalo.addColorStop(1, 'rgba(5, 6, 15, 0)');
          ctx.fillStyle = dHalo;
          ctx.beginPath();
          ctx.arc(dx, diamondY, 15, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.beginPath();
        ctx.moveTo(dx, diamondY - 8.5);
        ctx.lineTo(dx + 8.5, diamondY);
        ctx.lineTo(dx, diamondY + 8.5);
        ctx.lineTo(dx - 8.5, diamondY);
        ctx.closePath();

        if (isLit) {
          ctx.fillStyle = dColor;
          ctx.fill();
          strokeNeonCurrentPath(ctx, dColor, 1.5, PALETTE.white, 1.0);
          // Crisp bright center diamond pip
          ctx.beginPath();
          ctx.moveTo(dx, diamondY - 3.5);
          ctx.lineTo(dx + 3.5, diamondY);
          ctx.lineTo(dx, diamondY + 3.5);
          ctx.lineTo(dx - 3.5, diamondY);
          ctx.closePath();
          ctx.fillStyle = PALETTE.white;
          ctx.fill();
        } else {
          ctx.fillStyle = attractGlow > 0.15
            ? hexToRgba(dColor, 0.25 * attractGlow)
            : 'rgba(6, 9, 22, 0.85)';
          ctx.fill();
          ctx.strokeStyle = hexToRgba(dColor, 0.34 + attractGlow * 0.45);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // D. Multiball Status Badge below LED Diamonds (y = 558)
      const badgeY = 558;
      const badgeW = multiball ? 116 : 104;
      const badgeH = 20;
      const mbPulse = 0.5 + 0.5 * Math.sin(this.time * 9.0);
      const badgeColor = multiball ? (mbPulse > 0.5 ? PALETTE.cyan : PALETTE.gold) : PALETTE.purple;

      if (multiball) {
        const mbHalo = ctx.createRadialGradient(cx, badgeY, 6, cx, badgeY, 68);
        mbHalo.addColorStop(0, hexToRgba(PALETTE.cyan, 0.35 + mbPulse * 0.2));
        mbHalo.addColorStop(0.6, hexToRgba(PALETTE.gold, 0.14));
        mbHalo.addColorStop(1, 'rgba(5, 6, 15, 0)');
        ctx.fillStyle = mbHalo;
        ctx.fillRect(cx - 72, badgeY - 26, 144, 52);
      }

      traceChamferRect(ctx, cx - badgeW * 0.5, badgeY - badgeH * 0.5, badgeW, badgeH, 5);
      ctx.fillStyle = multiball ? 'rgba(8, 18, 42, 0.92)' : 'rgba(6, 9, 24, 0.72)';
      ctx.fill();

      if (multiball) {
        strokeNeonCurrentPath(ctx, badgeColor, 1.8, PALETTE.white, 0.95 + mbPulse * 0.3);
        ctx.font = '800 10.5px ' + FONT_DISPLAY;
        ctx.fillStyle = PALETTE.white;
        ctx.fillText('MULTIBALL ACTIVE', cx, badgeY + 0.5);
      } else {
        ctx.strokeStyle = hexToRgba(PALETTE.purple, droppedCount > 0 ? 0.5 : 0.24);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.font = '700 8.5px ' + FONT_DISPLAY;
        ctx.fillStyle = droppedCount > 0
          ? hexToRgba(PALETTE.cyan, 0.78)
          : 'rgba(168, 85, 247, 0.45)';
        ctx.fillText(
          droppedCount > 0 ? ('LOCK  ' + droppedCount + ' / 4') : 'MULTIBALL LOCK',
          cx,
          badgeY + 0.5
        );
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 2: Top 3 Rollover Lanes (C, Y, B)
    // -------------------------------------------------------------------------

    _drawRollovers(ctx, table, attract) {
      if (!table) return;
      const rollovers = Array.isArray(table.rollovers) ? table.rollovers : [];
      const dividers = (table.decor && Array.isArray(table.decor.rolloverDividers))
        ? table.decor.rolloverDividers
        : [];

      ctx.save();

      // 1. Illuminated lane track slots, chevrons & letter badges
      for (let i = 0; i < rollovers.length; i++) {
        const lane = rollovers[i];
        const color = lane.color || PALETTE.cyan;
        const flash = lane.flash || 0;
        const attractGlow = attract ? (attract.rollovers[i] || 0) : 0;
        const lit = !!lane.lit;
        const energy = lit ? 1.0 : Math.max(flash, attractGlow);

        // Recessed illuminated lane slot
        traceRoundedRect(ctx, lane.cx - 11.5, 76, 23, 54, 11);
        ctx.fillStyle = hexToRgba(color, 0.05 + energy * 0.2);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(color, 0.2 + energy * 0.45);
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // Directional neon chevrons above and below badge
        const arrowWave = 0.45 + 0.55 * Math.sin(this.time * 5.0 - i * 0.8);
        const arrowAlpha = clamp(0.24 + energy * 0.58 + arrowWave * 0.16, 0, 1);
        ctx.strokeStyle = hexToRgba(color, arrowAlpha);
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Top chevron
        ctx.beginPath();
        ctx.moveTo(lane.cx - 4.5, 81);
        ctx.lineTo(lane.cx, 85.5);
        ctx.lineTo(lane.cx + 4.5, 81);
        // Bottom chevron
        ctx.moveTo(lane.cx - 4.5, 121);
        ctx.lineTo(lane.cx, 125.5);
        ctx.lineTo(lane.cx + 4.5, 121);
        ctx.stroke();

        // Radial bloom halo behind circular letter badge when lit/flashing
        if (energy > 0.12) {
          const halo = ctx.createRadialGradient(lane.cx, lane.cy, 2, lane.cx, lane.cy, 23);
          halo.addColorStop(0, hexToRgba(color, 0.55 * energy));
          halo.addColorStop(0.6, hexToRgba(color, 0.18 * energy));
          halo.addColorStop(1, 'rgba(5, 6, 15, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(lane.cx, lane.cy, 23, 0, Math.PI * 2);
          ctx.fill();
        }

        // Circular badge
        ctx.beginPath();
        ctx.arc(lane.cx, lane.cy, 11.5, 0, Math.PI * 2);
        if (lit || flash > 0.4) {
          ctx.fillStyle = hexToRgba(color, 0.88);
          ctx.fill();
          strokeNeonCurrentPath(ctx, color, 1.8, PALETTE.white, 1.0 + flash * 0.35);
        } else {
          ctx.fillStyle = attractGlow > 0.25
            ? hexToRgba(color, 0.38 * attractGlow)
            : 'rgba(8, 12, 28, 0.9)';
          ctx.fill();
          ctx.strokeStyle = hexToRgba(color, 0.42 + attractGlow * 0.5);
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Crisp letter ('C', 'Y', 'B')
        ctx.font = '800 12px ' + FONT_DISPLAY;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = (lit || flash > 0.45)
          ? '#05060f'
          : (attractGlow > 0.5 ? PALETTE.white : hexToRgba(color, 0.78));
        ctx.fillText(lane.label || '', lane.cx, lane.cy + 0.5);
      }

      // 2. Vertical neon divider rails
      for (let i = 0; i < dividers.length; i++) {
        const seg = dividers[i];
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        strokeNeonCurrentPath(ctx, seg.color || PALETTE.cyan, 2.8, '#d9fcff', 0.9);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 3: Outer Walls, Top Arch, Plunger Lane & Inlane Guides
    // -------------------------------------------------------------------------

    _drawTableWallsAndGuides(ctx, table) {
      if (!table) return;
      ctx.save();

      // 1. Continuous Smooth Top Elliptical Arch
      const archSegs = table.archSegments;
      if (Array.isArray(archSegs) && archSegs.length > 0) {
        ctx.beginPath();
        ctx.moveTo(archSegs[0].x1, archSegs[0].y1);
        for (let i = 0; i < archSegs.length; i++) {
          ctx.lineTo(archSegs[i].x2, archSegs[i].y2);
        }
        // Subtle metallic outer chassis rim behind neon tube
        ctx.strokeStyle = 'rgba(20, 14, 44, 0.9)';
        ctx.lineWidth = 7.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        strokeNeonCurrentPath(ctx, PALETTE.purple, 3.0, '#f4e4ff', 1.0);
      }

      // 2. Contiguous Outer Walls & Plunger Divider Polylines
      const outerPolys = this._cachedOuterPolylines || [];
      for (let i = 0; i < outerPolys.length; i++) {
        const poly = outerPolys[i];
        if (poly.points.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(poly.points[0].x, poly.points[0].y);
        for (let j = 1; j < poly.points.length; j++) {
          ctx.lineTo(poly.points[j].x, poly.points[j].y);
        }
        ctx.strokeStyle = 'rgba(18, 12, 42, 0.85)';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        strokeNeonCurrentPath(ctx, poly.color || PALETTE.purple, 2.9, '#f2e0ff', 0.96);
      }

      // 3. Left (#00f0ff) & Right (#ff00aa) Inlane Guide Rails
      const inlanePolys = this._cachedInlanePolylines || [];
      for (let i = 0; i < inlanePolys.length; i++) {
        const poly = inlanePolys[i];
        if (poly.points.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(poly.points[0].x, poly.points[0].y);
        for (let j = 1; j < poly.points.length; j++) {
          ctx.lineTo(poly.points[j].x, poly.points[j].y);
        }
        strokeNeonCurrentPath(ctx, poly.color || PALETTE.cyan, 2.5, PALETTE.white, 0.95);
      }

      // 4. Rounded Corner & Divider Posts (excluding slingshot posts which draw atop slingshots)
      const posts = Array.isArray(table.posts) ? table.posts : [];
      for (let i = 0; i < posts.length; i++) {
        const post = posts[i];
        if (!post || (post.id && post.id.indexOf('sling_') === 0)) continue;
        this._drawPost(ctx, post);
      }

      ctx.restore();
    }

    _drawPost(ctx, post) {
      const r = post.radius || 4;
      const color = post.color || PALETTE.cyan;

      // Soft neon glow ring
      ctx.beginPath();
      ctx.arc(post.x, post.y, r + 3.5, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(color, 0.22);
      ctx.fill();

      // Metallic rim + bright core
      ctx.beginPath();
      ctx.arc(post.x, post.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0e142c';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(post.x, post.y, Math.max(1.4, r * 0.42), 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.white;
      ctx.fill();
    }

    // -------------------------------------------------------------------------
    // Layer 4: One-Way Shooter Gate
    // -------------------------------------------------------------------------

    _drawOneWayGate(ctx, table) {
      const gate = table && (table.oneWayGate || table.gate);
      if (!gate) return;

      const openAmount = clamp((gate.meta && gate.meta.openAmount) || 0, 0, 1);
      const hx = gate.x1;
      const hy = gate.y1;
      const dx = gate.x2 - gate.x1;
      const dy = gate.y2 - gate.y1;
      const len = Math.sqrt(dx * dx + dy * dy) || 40;
      const baseAngle = Math.atan2(dy, dx);

      // Swings counter-clockwise (upward into top arch) when ball passes through
      const currAngle = baseAngle - openAmount * 0.85;
      const tipX = hx + Math.cos(currAngle) * len;
      const tipY = hy + Math.sin(currAngle) * len;

      ctx.save();

      // Faint closed-position reference ghost track when gate swings open
      if (openAmount > 0.04) {
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(gate.x2, gate.y2);
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Animated neon wire gate bar
      const gateColor = openAmount > 0.1 ? PALETTE.mint : PALETTE.cyan;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tipX, tipY);
      strokeNeonCurrentPath(ctx, gateColor, 2.3, PALETTE.white, 0.9 + openAmount * 0.45);

      // Tip bead
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.white;
      ctx.fill();

      // Subtle animated one-way arrow chevrons pointing along allowDir
      const allowAng = Math.atan2(
        gate.allowDirY != null ? gate.allowDirY : -0.84,
        gate.allowDirX != null ? gate.allowDirX : -0.543
      );
      const midX = (hx + gate.x2) * 0.5;
      const midY = (hy + gate.y2) * 0.5;
      const chevPulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.time * 4.5));

      ctx.save();
      ctx.translate(midX + Math.cos(allowAng) * 10, midY + Math.sin(allowAng) * 10);
      ctx.rotate(allowAng);
      ctx.strokeStyle = hexToRgba(PALETTE.cyan, 0.28 + chevPulse * 0.35 + openAmount * 0.35);
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < 2; i++) {
        const ox = i * 6.5 - 3;
        ctx.beginPath();
        ctx.moveTo(ox - 3.5, -4);
        ctx.lineTo(ox + 2.5, 0);
        ctx.lineTo(ox - 3.5, 4);
        ctx.stroke();
      }
      ctx.restore();

      // Pivot collar at (428, 196)
      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0d142c';
      ctx.fill();
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 5: Spring Plunger Assembly (x = 428..462, y = 740..795)
    // -------------------------------------------------------------------------

    _drawPlunger(ctx, table, engine) {
      const plunger = table && table.plunger;
      if (!plunger) return;

      const charge = clamp(plunger.charge || 0, 0, 1);
      const currY = plunger.currentY != null ? plunger.currentY : 740;
      const floorY = 793;
      const px = plunger.x != null ? plunger.x : 445;
      const releaseFlash = clamp(plunger.releaseFlash || 0, 0, 1);

      const powerColor = getPlungerChargeColor(charge);
      const activeColor = releaseFlash > 0.2 ? PALETTE.cyan : powerColor;
      const ready = !!(engine && engine.state === 'READY_TO_LAUNCH');

      ctx.save();

      // 1. Subtle energy aura inside shooter lane proportional to charge / release
      if (charge > 0.02 || releaseFlash > 0.02) {
        const auraH = 65 + charge * 45;
        const auraGrad = ctx.createLinearGradient(px, floorY, px, currY - auraH);
        auraGrad.addColorStop(0, hexToRgba(activeColor, 0.34 * Math.max(charge, releaseFlash)));
        auraGrad.addColorStop(0.55, hexToRgba(activeColor, 0.14 * Math.max(charge, releaseFlash)));
        auraGrad.addColorStop(1, 'rgba(5, 6, 15, 0)');
        ctx.fillStyle = auraGrad;
        ctx.fillRect(430, currY - auraH, 30, floorY - (currY - auraH));
      }

      // 2. Central metallic plunger rod shaft
      ctx.fillStyle = '#1b2442';
      ctx.fillRect(px - 2.5, currY + 6, 5, Math.max(0, floorY - (currY + 6)));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(px - 1, currY + 6, 1.5, Math.max(0, floorY - (currY + 6)));

      // 3. Compressed Neon Coil Spring Zigzag (from y=793 up to currentY + 6)
      const springTop = currY + 6;
      const springSpan = Math.max(4, floorY - springTop);
      const coils = 7;
      ctx.beginPath();
      ctx.moveTo(px, floorY);
      for (let i = 0; i < coils; i++) {
        const t1 = (i + 0.25) / coils;
        const t2 = (i + 0.75) / coils;
        const y1 = floorY - t1 * springSpan;
        const y2 = floorY - t2 * springSpan;
        ctx.lineTo(px - 10.5, y1);
        ctx.lineTo(px + 10.5, y2);
      }
      ctx.lineTo(px, springTop);
      strokeNeonCurrentPath(
        ctx,
        activeColor,
        1.8 + charge * 0.6,
        charge > 0.55 ? '#fff8d0' : '#dffbff',
        0.75 + charge * 0.5 + releaseFlash * 0.4
      );

      // 4. Neon Pusher Head Cap sitting directly at currY
      traceRoundedRect(ctx, 431.5, currY, 27, 8, 2.5);
      const capGrad = ctx.createLinearGradient(431.5, currY, 458.5, currY);
      capGrad.addColorStop(0, '#18223d');
      capGrad.addColorStop(0.5, '#3b4e7d');
      capGrad.addColorStop(1, '#18223d');
      ctx.fillStyle = capGrad;
      ctx.fill();
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Bright top contact laser bar on pusher head
      ctx.beginPath();
      ctx.moveTo(432, currY + 0.8);
      ctx.lineTo(458, currY + 0.8);
      strokeNeonCurrentPath(ctx, activeColor, 2.0, PALETTE.white, 0.9 + charge * 0.45 + releaseFlash * 0.6);

      // 5. Vertical Tick Power Meter along right edge of shooter lane (bezel x=467..474 + inner ticks)
      const tickCount = 12;
      const meterTop = 672;
      const meterBottom = 788;
      const tickStep = (meterBottom - meterTop) / (tickCount - 1);

      for (let i = 0; i < tickCount; i++) {
        const frac = i / (tickCount - 1); // 0 at bottom -> 1 at top
        const ty = meterBottom - i * tickStep;
        const lit = charge >= frac - 0.03 && charge > 0.02;
        const tCol = getPlungerChargeColor(frac);

        // Outer cabinet rail LED bar
        ctx.fillStyle = lit ? tCol : 'rgba(110, 130, 180, 0.18)';
        ctx.fillRect(467.5, ty - 2, 6.5, 4);
        if (lit) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.fillRect(469, ty - 1, 3.5, 2);
        }

        // Subtle inner lane calibration tick
        ctx.strokeStyle = lit ? hexToRgba(tCol, 0.75) : 'rgba(0, 240, 255, 0.16)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(456.5, ty);
        ctx.lineTo(460, ty);
        ctx.stroke();
      }

      // 6. Pulsing "PULL" / "▲" Launch Cue when READY_TO_LAUNCH
      if (ready) {
        const cuePulse = 0.5 + 0.5 * Math.sin(this.time * 6.2);
        const bounce = Math.sin(this.time * 5.0) * 3.5;

        // Animated upward chevrons above ball in shooter lane
        const chevColor = charge > 0.05 ? powerColor : PALETTE.cyan;
        for (let i = 0; i < 3; i++) {
          const cy = 684 - i * 11 + bounce;
          const wave = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.time * 7.5 - i * 0.95));
          ctx.beginPath();
          ctx.moveTo(px - 6, cy + 4);
          ctx.lineTo(px, cy - 2);
          ctx.lineTo(px + 6, cy + 4);
          ctx.strokeStyle = hexToRgba(chevColor, 0.35 + wave * 0.62);
          ctx.lineWidth = 2.0;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }

        // Crisp glowing "PULL" / "FIRE" cue pill cleanly positioned inside shooter lane
        const label = charge > 0.08 ? 'HOLD' : 'PULL';
        ctx.font = '800 8.5px ' + FONT_DISPLAY;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const pillY = 640;
        traceRoundedRect(ctx, 430.5, pillY - 9, 29, 18, 4);
        ctx.fillStyle = 'rgba(5, 8, 22, 0.86)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(chevColor, 0.45 + cuePulse * 0.5);
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = charge > 0.08
          ? PALETTE.white
          : hexToRgba(PALETTE.cyan, 0.72 + cuePulse * 0.28);
        ctx.fillText(label, px, pillY + 0.5);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 6: 4 Side Drop Targets & Right Power Target
    // -------------------------------------------------------------------------

    _drawDropTargets(ctx, table, attract) {
      const targets = table && Array.isArray(table.dropTargets) ? table.dropTargets : [];
      if (targets.length === 0) return;

      ctx.save();
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const seg = t.segment;
        if (!seg) continue;

        const color = t.color || seg.color || PALETTE.mint;
        const dropAnim = clamp(t.dropAnim || 0, 0, 1);
        const flash = clamp(t.flash || 0, 0, 1);
        const attractGlow = attract ? (attract.drops[i] || 0) : 0;

        const dx = seg.x2 - seg.x1;
        const dy = seg.y2 - seg.y1;
        const len = Math.sqrt(dx * dx + dy * dy) || 30;
        // Outward normal pointing into playfield (right-upward)
        const nx = dy / len;
        const ny = -dx / len;
        const mx = (seg.x1 + seg.x2) * 0.5;
        const my = (seg.y1 + seg.y2) * 0.5;

        // 1. Recessed slot flush in the left backing wall
        const slotOff = -4.2;
        ctx.beginPath();
        ctx.moveTo(seg.x1 + nx * slotOff, seg.y1 + ny * slotOff);
        ctx.lineTo(seg.x2 + nx * slotOff, seg.y2 + ny * slotOff);
        ctx.strokeStyle = 'rgba(4, 6, 16, 0.92)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.strokeStyle = hexToRgba(color, t.dropped ? 0.35 : 0.18);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 2. Small diegetic floor indicator LED beside each target (lights bright when knocked down!)
        const ledX = mx + nx * 13;
        const ledY = my + ny * 13;
        if (t.dropped || flash > 0.15) {
          const ledHalo = ctx.createRadialGradient(ledX, ledY, 1, ledX, ledY, 9);
          ledHalo.addColorStop(0, hexToRgba(color, 0.65));
          ledHalo.addColorStop(1, 'rgba(5, 6, 15, 0)');
          ctx.fillStyle = ledHalo;
          ctx.beginPath();
          ctx.arc(ledX, ledY, 9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(ledX, ledY, 3.0, 0, Math.PI * 2);
        ctx.fillStyle = t.dropped ? color : 'rgba(10, 14, 30, 0.85)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(color, t.dropped ? 0.95 : 0.35 + attractGlow * 0.3);
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // 3. Raised Beveled Glowing Drop Target Plate (retracts cleanly with dropAnim)
        if (dropAnim < 0.98) {
          const vis = 1 - dropAnim;
          const slide = -4.6 * dropAnim;
          const frontOff = 3.0 * vis + slide;
          const backOff = -2.8 + slide * 0.4;

          ctx.save();
          ctx.globalAlpha = clamp(vis * 1.15, 0, 1);

          // Beveled solid neon plate polygon
          ctx.beginPath();
          ctx.moveTo(seg.x1 + nx * backOff, seg.y1 + ny * backOff);
          ctx.lineTo(seg.x1 + nx * frontOff, seg.y1 + ny * frontOff);
          ctx.lineTo(seg.x2 + nx * frontOff, seg.y2 + ny * frontOff);
          ctx.lineTo(seg.x2 + nx * backOff, seg.y2 + ny * backOff);
          ctx.closePath();

          ctx.fillStyle = flash > 0.25
            ? PALETTE.white
            : hexToRgba(color, 0.32 + attractGlow * 0.25);
          ctx.fill();

          // Glowing playfield-facing impact edge
          ctx.beginPath();
          ctx.moveTo(seg.x1 + nx * (frontOff - 0.5), seg.y1 + ny * (frontOff - 0.5));
          ctx.lineTo(seg.x2 + nx * (frontOff - 0.5), seg.y2 + ny * (frontOff - 0.5));
          strokeNeonCurrentPath(
            ctx,
            flash > 0.35 ? PALETTE.white : color,
            2.6 + flash * 1.2,
            PALETTE.white,
            0.95 + flash * 0.65 + attractGlow * 0.35
          );

          ctx.restore();
        }
      }
      ctx.restore();
    }

    _drawPowerTarget(ctx, table, attract) {
      const pt = table && table.powerTarget;
      if (!pt) return;

      const color = pt.color || PALETTE.gold;
      const flash = clamp((pt.meta && pt.meta.flash) || pt.flash || 0, 0, 1);
      const attractGlow = attract ? attract.power : 0;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.8);

      const dx = pt.x2 - pt.x1;
      const dy = pt.y2 - pt.y1;
      const len = Math.sqrt(dx * dx + dy * dy) || 60;
      // Playfield-facing normal (pointing left-upward into main playfield)
      const nx = -dy / len;
      const ny = dx / len;
      const mx = (pt.x1 + pt.x2) * 0.5;
      const my = (pt.y1 + pt.y2) * 0.5;

      ctx.save();

      // Ambient golden glow behind power target
      const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 36 + flash * 16);
      halo.addColorStop(0, hexToRgba(color, 0.24 + pulse * 0.12 + flash * 0.48 + attractGlow * 0.16));
      halo.addColorStop(1, 'rgba(5, 6, 15, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 36 + flash * 16, 0, Math.PI * 2);
      ctx.fill();

      // Physical cyber mounting struts attaching back of target to plunger divider (x = 428)
      ctx.strokeStyle = 'rgba(255, 215, 0, 0.36)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pt.x1 + dx * 0.22, pt.y1 + dy * 0.22);
      ctx.lineTo(427, pt.y1 + dy * 0.22);
      ctx.moveTo(pt.x1 + dx * 0.78, pt.y1 + dy * 0.78);
      ctx.lineTo(427, pt.y1 + dy * 0.78);
      ctx.stroke();

      // Beveled golden neon bar body
      const frontOff = 3.5;
      const backOff = -3.0;
      ctx.beginPath();
      ctx.moveTo(pt.x1 + nx * backOff, pt.y1 + ny * backOff);
      ctx.lineTo(pt.x1 + nx * frontOff, pt.y1 + ny * frontOff);
      ctx.lineTo(pt.x2 + nx * frontOff, pt.y2 + ny * frontOff);
      ctx.lineTo(pt.x2 + nx * backOff, pt.y2 + ny * backOff);
      ctx.closePath();
      ctx.fillStyle = flash > 0.25 ? '#fff8cc' : 'rgba(255, 215, 0, 0.34)';
      ctx.fill();

      // Layered laser gold neon impact face
      ctx.beginPath();
      ctx.moveTo(pt.x1 + nx * 1.6, pt.y1 + ny * 1.6);
      ctx.lineTo(pt.x2 + nx * 1.6, pt.y2 + ny * 1.6);
      strokeNeonCurrentPath(
        ctx,
        flash > 0.4 ? PALETTE.white : color,
        3.2 + flash * 1.5,
        PALETTE.white,
        0.95 + pulse * 0.22 + flash * 0.75 + attractGlow * 0.25
      );

      // Pulsing cyber lightning bolt accent just left of the power target
      const bx = mx + nx * 17;
      const by = my + ny * 17;
      ctx.save();
      ctx.translate(bx, by);
      ctx.beginPath();
      ctx.moveTo(2, -9);
      ctx.lineTo(-4.5, 0.5);
      ctx.lineTo(0.5, 0.5);
      ctx.lineTo(-2, 9);
      ctx.lineTo(4.5, -0.5);
      ctx.lineTo(-0.5, -0.5);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(color, 0.45 + pulse * 0.35 + flash * 0.5);
      ctx.fill();
      if (flash > 0.2) {
        ctx.strokeStyle = PALETTE.white;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 7: Left & Right Triangular Slingshots
    // -------------------------------------------------------------------------

    _drawSlingshots(ctx, table, attract) {
      const slings = table && Array.isArray(table.slingshots) ? table.slingshots : [];
      if (slings.length === 0) return;

      ctx.save();
      for (let i = 0; i < slings.length; i++) {
        const s = slings[i];
        const verts = s.vertices;
        if (!verts || verts.length < 3) continue;

        const A = verts[0];
        const B = verts[1];
        const C = verts[2];
        const color = s.color || PALETTE.pink;
        const flash = clamp(s.flash || 0, 0, 1);
        const attractGlow = attract ? (attract.slings[i] || 0) : 0;
        const energy = Math.max(flash, attractGlow);

        const centroidX = (A.x + B.x + C.x) / 3;
        const centroidY = (A.y + B.y + C.y) / 3;

        // 1. Dark semi-transparent cyber triangle fill
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        ctx.closePath();

        const fillGrad = ctx.createRadialGradient(centroidX, centroidY, 4, centroidX, centroidY, 64);
        fillGrad.addColorStop(0, hexToRgba(color, 0.16 + energy * 0.38));
        fillGrad.addColorStop(1, 'rgba(10, 13, 30, 0.88)');
        ctx.fillStyle = fillGrad;
        ctx.fill();

        // 2. Inner neon chevron stripes clipped cleanly inside triangle
        ctx.save();
        ctx.clip();
        const isLeft = s.side === 'left' || A.x < MID_X;
        const dirSign = isLeft ? 1 : -1;
        ctx.strokeStyle = hexToRgba(color, 0.24 + energy * 0.56);
        ctx.lineWidth = 2.0;
        for (let k = -1; k <= 1; k++) {
          const oy = centroidY + k * 14;
          ctx.beginPath();
          ctx.moveTo(centroidX - dirSign * 14, oy - 7);
          ctx.lineTo(centroidX + dirSign * 4, oy);
          ctx.lineTo(centroidX - dirSign * 14, oy + 7);
          ctx.stroke();
        }
        ctx.restore();

        // 3. Passive side walls (A -> B -> C)
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        strokeNeonCurrentPath(ctx, PALETTE.purple, 2.3, '#f0dcff', 0.85 + flash * 0.35);

        // 4. Active vibrating neon rubber kicker band (A -> C)
        const midX = (A.x + C.x) * 0.5;
        const midY = (A.y + C.y) * 0.5;
        const kickDirX = (s.activeSegment && s.activeSegment.kickDirX) || (isLeft ? 0.909 : -0.909);
        const kickDirY = (s.activeSegment && s.activeSegment.kickDirY) || -0.416;
        const vib = flash > 0.01 ? Math.sin(this.time * 95) * flash * 4.5 : 0;

        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        if (Math.abs(vib) > 0.08) {
          ctx.quadraticCurveTo(
            midX + kickDirX * vib,
            midY + kickDirY * vib,
            C.x,
            C.y
          );
        } else {
          ctx.lineTo(C.x, C.y);
        }
        strokeNeonCurrentPath(
          ctx,
          flash > 0.45 ? PALETTE.white : color,
          3.0 + flash * 1.4,
          PALETTE.white,
          1.0 + flash * 0.75 + attractGlow * 0.3
        );

        // 5. Corner posts on top of slingshot edges
        const posts = Array.isArray(s.posts) ? s.posts : [];
        for (let p = 0; p < posts.length; p++) {
          this._drawPost(ctx, posts[p]);
        }
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 8: 4 High-Energy Pop Bumpers
    // -------------------------------------------------------------------------

    _drawBumpers(ctx, table, attract) {
      const bumpers = table && Array.isArray(table.bumpers) ? table.bumpers : [];
      if (bumpers.length === 0) return;

      ctx.save();
      for (let i = 0; i < bumpers.length; i++) {
        const b = bumpers[i];
        const color = b.color || PALETTE.pink;
        const hitPulse = clamp(b.pulse || 0, 0, 1);
        const attractGlow = attract ? (attract.bumpers[i] || 0) : 0;
        const glowEnergy = Math.max(hitPulse, attractGlow);
        const scale = 1 + hitPulse * 0.24 + attractGlow * 0.05;
        const r = (b.radius || 20) * scale;

        // 1. Outer Neon Aura Halo (fast radial gradient)
        const auraR = r * (2.1 + hitPulse * 0.45);
        const aura = ctx.createRadialGradient(b.x, b.y, r * 0.45, b.x, b.y, auraR);
        aura.addColorStop(0, hexToRgba(color, 0.34 + glowEnergy * 0.44));
        aura.addColorStop(0.52, hexToRgba(color, 0.14 + glowEnergy * 0.2));
        aura.addColorStop(1, 'rgba(5, 6, 15, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(b.x, b.y, auraR, 0, Math.PI * 2);
        ctx.fill();

        // 2. Dark Metallic Base Skirt Ring
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        const baseGrad = ctx.createRadialGradient(b.x - r * 0.25, b.y - r * 0.25, 2, b.x, b.y, r);
        baseGrad.addColorStop(0, '#1e274a');
        baseGrad.addColorStop(0.7, '#0d1229');
        baseGrad.addColorStop(1, '#070914');
        ctx.fillStyle = baseGrad;
        ctx.fill();

        // 3. Layered Glowing Outer Bumper Ring
        ctx.beginPath();
        ctx.arc(b.x, b.y, r - 1.2, 0, Math.PI * 2);
        strokeNeonCurrentPath(
          ctx,
          color,
          2.6 + hitPulse * 1.2,
          hitPulse > 0.2 ? PALETTE.white : '#f2f8ff',
          0.95 + glowEnergy * 0.65
        );

        // 4. Slowly rotating segmented cyber accent arcs inside bumper cap
        const rot = this.time * (i % 2 === 0 ? 1.15 : -1.15);
        ctx.strokeStyle = hexToRgba(color, 0.42 + glowEnergy * 0.5);
        ctx.lineWidth = 1.6;
        for (let seg = 0; seg < 3; seg++) {
          const a0 = rot + seg * ((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.arc(b.x, b.y, r * 0.68, a0, a0 + 0.95);
          ctx.stroke();
        }

        // 5. Inner Core Dome + Flash White-Hot Bloom when Hit
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.58, 0, Math.PI * 2);
        const coreGrad = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, r * 0.58);
        if (hitPulse > 0.08) {
          coreGrad.addColorStop(0, hexToRgba(PALETTE.white, 0.6 + hitPulse * 0.4));
          coreGrad.addColorStop(0.65, hexToRgba(color, 0.65 + hitPulse * 0.35));
          coreGrad.addColorStop(1, hexToRgba(color, 0.25));
        } else {
          coreGrad.addColorStop(0, hexToRgba(color, 0.34 + attractGlow * 0.35));
          coreGrad.addColorStop(1, 'rgba(8, 10, 24, 0.92)');
        }
        ctx.fillStyle = coreGrad;
        ctx.fill();

        // 6. Crisp Centered Score Value ('150', '200', '250')
        const label = b.label || (b.meta && b.meta.label) || String(b.points || '');
        if (label) {
          ctx.font = '800 ' + Math.round(10.5 * scale) + 'px ' + FONT_MONO;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(5, 6, 15, 0.85)';
          ctx.strokeText(label, b.x, b.y + 0.5);
          ctx.fillStyle = hitPulse > 0.35 ? '#05060f' : PALETTE.white;
          ctx.fillText(label, b.x, b.y + 0.5);
        }
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 9: Left & Right Flippers (Exact 1:1 Tapered Capsule + Sweep Trail)
    // -------------------------------------------------------------------------

    _drawFlippers(ctx, world, table) {
      const list = [];
      if (table && table.flippers) {
        if (Array.isArray(table.flippers)) {
          for (let i = 0; i < table.flippers.length; i++) list.push(table.flippers[i]);
        } else {
          if (table.flippers.left) list.push(table.flippers.left);
          if (table.flippers.right) list.push(table.flippers.right);
        }
      } else if (world && Array.isArray(world.flippers)) {
        for (let i = 0; i < world.flippers.length; i++) list.push(world.flippers[i]);
      }

      if (list.length === 0) return;

      ctx.save();
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        if (!f) continue;

        const color = f.color || (f.side === 'right' ? PALETTE.pink : PALETTE.cyan);
        const omega = f.angularVelocity || 0;
        const absOmega = Math.abs(omega);

        // 1. Kinetic Glowing Sweep Arc Trail when flipping rapidly
        if (absOmega > 2.5) {
          const sweepSpan = Math.min(0.42, absOmega * 0.028);
          const trailAngle = f.angle - Math.sign(omega) * sweepSpan;
          const minA = Math.min(f.angle, trailAngle);
          const maxA = Math.max(f.angle, trailAngle);
          const sweepAlpha = clamp((absOmega - 2.5) / 10, 0.14, 0.44);

          ctx.save();
          ctx.translate(f.pivotX, f.pivotY);
          const sweepGrad = ctx.createRadialGradient(0, 0, f.baseRadius * 0.5, 0, 0, f.length + f.tipRadius);
          sweepGrad.addColorStop(0, hexToRgba(color, 0.04));
          sweepGrad.addColorStop(0.55, hexToRgba(color, sweepAlpha * 0.55));
          sweepGrad.addColorStop(1, hexToRgba(color, sweepAlpha));
          ctx.fillStyle = sweepGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, f.length + f.tipRadius, minA, maxA, false);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 2. Exact 1:1 Tapered-Capsule Flipper Body
        ctx.save();
        ctx.translate(f.pivotX, f.pivotY);
        ctx.rotate(f.angle);

        // Subtle outer neon drop aura under capsule
        traceFlipperCapsule(ctx, f.length, f.baseRadius, f.tipRadius);

        // Metallic core bevel fill
        const bodyGrad = ctx.createLinearGradient(0, -f.baseRadius, 0, f.baseRadius);
        bodyGrad.addColorStop(0, '#2a3763');
        bodyGrad.addColorStop(0.38, '#141c38');
        bodyGrad.addColorStop(0.75, '#0b1024');
        bodyGrad.addColorStop(1, '#1d274b');
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Neon outer rubber glow (matches exact physics boundary!)
        strokeNeonCurrentPath(
          ctx,
          color,
          2.6 + (f.pressed ? 0.5 : 0),
          PALETTE.white,
          f.pressed ? 1.15 : 0.95
        );

        // Inner glowing cyber energy spine along center axis
        ctx.beginPath();
        ctx.moveTo(f.baseRadius * 0.9, 0);
        ctx.lineTo(f.length - f.tipRadius * 0.35, 0);
        ctx.strokeStyle = hexToRgba(color, f.pressed ? 0.85 : 0.45);
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Illuminated metallic pivot assembly & screw detail
        ctx.beginPath();
        ctx.arc(0, 0, f.baseRadius * 0.56, 0, Math.PI * 2);
        ctx.fillStyle = '#090d1f';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, f.baseRadius * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.white;
        ctx.fill();

        ctx.restore();
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 10: Metallic Pinballs + Dynamic Plasma Trails
    // -------------------------------------------------------------------------

    _drawBalls(ctx, world) {
      const balls = world && Array.isArray(world.balls) ? world.balls : [];
      if (balls.length === 0) return;

      ctx.save();

      // Pass 1: Dynamic Tapered Plasma Trails behind all balls
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b || !b.active || !Array.isArray(b.trail) || b.trail.length < 2) continue;

        const speedSq = b.vx * b.vx + b.vy * b.vy;
        if (speedSq < 900) continue; // Keep stationary ball in shooter lane crisp & clean

        const trail = b.trail;
        const len = trail.length;
        const outerColor = b.isMultiball ? PALETTE.pink : PALETTE.cyan;
        const coreColor = b.isMultiball ? PALETTE.gold : '#d6fbff';
        const r = b.radius || 10.5;

        ctx.lineCap = 'round';
        for (let t = 1; t < len; t++) {
          const p0 = trail[t - 1];
          const p1 = trail[t];
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          if (dx * dx + dy * dy > 6400) continue; // Ignore teleports/respawns

          const prog = t / len;
          const alphaSq = prog * prog;

          // Wide plasma outer bloom
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = hexToRgba(outerColor, alphaSq * 0.38);
          ctx.lineWidth = Math.max(1.8, r * 1.55 * prog);
          ctx.stroke();

          // Hot inner plasma streak
          ctx.strokeStyle = hexToRgba(coreColor, alphaSq * 0.65);
          ctx.lineWidth = Math.max(1.0, r * 0.58 * prog);
          ctx.stroke();
        }
      }

      // Pass 2: Chrome / Steel Metallic Pinballs with Neon Rim Glow
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b || !b.active) continue;

        const r = b.radius || 10.5;
        const rimColor = b.isMultiball ? PALETTE.gold : PALETTE.cyan;
        const glowColor = b.isMultiball ? PALETTE.pink : PALETTE.cyan;

        // Soft neon under-halo so ball pops unmistakably at 1500px/s
        const halo = ctx.createRadialGradient(b.x, b.y, r * 0.5, b.x, b.y, r * 1.95);
        halo.addColorStop(0, hexToRgba(glowColor, 0.36));
        halo.addColorStop(0.55, hexToRgba(glowColor, 0.12));
        halo.addColorStop(1, 'rgba(5, 6, 15, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 1.95, 0, Math.PI * 2);
        ctx.fill();

        // Chrome metallic sphere with off-center specular radial gradient
        const grad = ctx.createRadialGradient(
          b.x - r * 0.34,
          b.y - r * 0.34,
          r * 0.08,
          b.x,
          b.y,
          r
        );
        if (b.isMultiball) {
          grad.addColorStop(0.0, '#ffffff');
          grad.addColorStop(0.24, '#fff2d6');
          grad.addColorStop(0.56, '#d49a6a');
          grad.addColorStop(0.84, '#5a2654');
          grad.addColorStop(1.0, '#220b2a');
        } else {
          grad.addColorStop(0.0, '#ffffff');
          grad.addColorStop(0.26, '#e2f5ff');
          grad.addColorStop(0.58, '#7e97bd');
          grad.addColorStop(0.86, '#273456');
          grad.addColorStop(1.0, '#0f162b');
        }

        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Thin bright neon rim reflection ring
        ctx.strokeStyle = hexToRgba(rimColor, 0.85);
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Secondary sharp specular highlight dot
        ctx.beginPath();
        ctx.arc(b.x - r * 0.32, b.y - r * 0.32, r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fill();
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Layer 11: VFX Foreground (Additive Sparks, Shockwaves, Float Texts, Banners)
    // -------------------------------------------------------------------------

    _drawVfxForeground(ctx) {
      // 1. Additive Sparks & Expanding Shockwave Rings
      if (this.rings.length > 0 || this.particles.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Expanding neon shockwave rings
        for (let i = 0; i < this.rings.length; i++) {
          const r = this.rings[i];
          if (r.alpha <= 0.01) continue;

          ctx.beginPath();
          ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);

          ctx.strokeStyle = hexToRgba(r.color, r.alpha * 0.35);
          ctx.lineWidth = r.lineWidth * 2.8;
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(r.color, r.alpha * 0.78);
          ctx.lineWidth = r.lineWidth * 1.15;
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(PALETTE.white, r.alpha * 0.85);
          ctx.lineWidth = Math.max(0.9, r.lineWidth * 0.45);
          ctx.stroke();
        }

        // Velocity-stretched glowing spark particles
        ctx.lineCap = 'round';
        for (let i = 0; i < this.particles.length; i++) {
          const p = this.particles[i];
          const lifeRatio = clamp(p.life / p.maxLife, 0, 1);
          if (lifeRatio <= 0.01) continue;

          // Compute crisp tail so fast sparks look like blazing neon embers
          const tx = p.x - p.vx * 0.022;
          const ty = p.y - p.vy * 0.022;

          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(p.x, p.y);

          ctx.strokeStyle = hexToRgba(p.color, lifeRatio * 0.58);
          ctx.lineWidth = p.size * 2.2;
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(PALETTE.white, lifeRatio * 0.95);
          ctx.lineWidth = Math.max(0.9, p.size * 0.78);
          ctx.stroke();
        }

        ctx.restore();
      }

      // 2. Floating Score Popups (high-contrast dark stroke + neon fill)
      if (this.floatTexts.length > 0) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';

        for (let i = 0; i < this.floatTexts.length; i++) {
          const ft = this.floatTexts[i];
          const progress = 1 - ft.life / ft.maxLife;
          const alpha = progress > 0.65 ? clamp((1 - progress) / 0.35, 0, 1) : 1;
          const popScale = progress < 0.14
            ? (0.72 + (progress / 0.14) * 0.38)
            : (progress < 0.26 ? (1.1 - ((progress - 0.14) / 0.12) * 0.1) : 1.0);
          const fontSize = Math.round(14.5 * ft.scale * popScale);

          ctx.globalAlpha = alpha;
          ctx.font = '800 ' + fontSize + 'px ' + FONT_DISPLAY;

          // Crisp dark backdrop outline for instant legibility over any playfield line
          ctx.strokeStyle = 'rgba(4, 6, 16, 0.92)';
          ctx.lineWidth = 4.2;
          ctx.strokeText(ft.text, ft.x, ft.y);

          // Soft neon outer rim
          ctx.strokeStyle = hexToRgba(ft.color, 0.45);
          ctx.lineWidth = 2.0;
          ctx.strokeText(ft.text, ft.x, ft.y);

          // Vivid neon fill
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, ft.x, ft.y);

          // Bright highlight glaze
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillText(ft.text, ft.x, ft.y - 0.6);
        }

        ctx.restore();
      }

      // 3. Centered Arcade Banner Notifications (y = 395, cyber glass backdrop pill)
      if (this.banners.length > 0) {
        ctx.save();
        const b = this.banners[this.banners.length - 1];
        const elapsed = b.maxLife - b.life;
        const enterT = clamp(elapsed / 0.18, 0, 1);
        const exitT = clamp(b.life / 0.28, 0, 1);
        const alpha = Math.min(enterT, exitT);
        const scale = (0.86 + 0.14 * (1 - Math.pow(1 - enterT, 3))) * (0.94 + 0.06 * exitT);

        const bx = MID_X;
        const by = 386;
        const color = b.color || PALETTE.cyan;
        const hasSub = !!(b.subtitle && b.subtitle.length > 0);

        ctx.translate(bx, by);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;

        // Measure dynamic banner width so long titles always fit comfortably inside playfield
        ctx.font = '900 21px ' + FONT_DISPLAY;
        const titleW = ctx.measureText(b.title).width;
        ctx.font = '700 11px ' + FONT_DISPLAY;
        const subW = hasSub ? ctx.measureText(b.subtitle).width : 0;
        const pillW = clamp(Math.max(titleW, subW) + 52, 210, 368);
        const pillH = hasSub ? 64 : 46;

        // Ambient radial aura behind banner pill
        const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, pillW * 0.62);
        glow.addColorStop(0, hexToRgba(color, 0.34));
        glow.addColorStop(1, 'rgba(5, 6, 15, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(-pillW * 0.7, -pillH, pillW * 1.4, pillH * 2);

        // Dark cyber glass chamfered pill backdrop
        traceChamferRect(ctx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, 10);
        const glassGrad = ctx.createLinearGradient(0, -pillH * 0.5, 0, pillH * 0.5);
        glassGrad.addColorStop(0, 'rgba(12, 16, 40, 0.93)');
        glassGrad.addColorStop(0.5, 'rgba(6, 9, 24, 0.95)');
        glassGrad.addColorStop(1, 'rgba(10, 14, 34, 0.93)');
        ctx.fillStyle = glassGrad;
        ctx.fill();

        // Subtle horizontal scanline accent inside pill
        ctx.save();
        ctx.clip();
        ctx.fillStyle = hexToRgba(color, 0.08);
        for (let sy = -pillH * 0.5; sy < pillH * 0.5; sy += 4) {
          ctx.fillRect(-pillW * 0.5, sy, pillW, 1.2);
        }
        ctx.restore();

        // Layered neon border around pill
        traceChamferRect(ctx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, 10);
        strokeNeonCurrentPath(ctx, color, 2.2, PALETTE.white, 1.0);

        // Title typography
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 21px ' + FONT_DISPLAY;
        const titleY = hasSub ? -9 : 1;

        ctx.lineWidth = 5;
        ctx.strokeStyle = hexToRgba(color, 0.38);
        ctx.strokeText(b.title, 0, titleY);

        ctx.fillStyle = PALETTE.white;
        ctx.fillText(b.title, 0, titleY);

        // Subtitle typography
        if (hasSub) {
          ctx.font = '700 11px ' + FONT_DISPLAY;
          ctx.fillStyle = color;
          ctx.fillText(b.subtitle, 0, 14);
        }

        ctx.restore();
      }
    }

    // -------------------------------------------------------------------------
    // Layer 12: Tilt Warning Edge Pulse
    // -------------------------------------------------------------------------

    _drawTiltOverlay(ctx) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 16);
      ctx.save();
      ctx.strokeStyle = hexToRgba(PALETTE.danger, 0.3 + pulse * 0.45);
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, this.width - 8, this.height - 8);
      ctx.restore();
    }
  }

  root.CyberRenderer = {
    LOGICAL_WIDTH: LOGICAL_WIDTH,
    LOGICAL_HEIGHT: LOGICAL_HEIGHT,
    PALETTE: PALETTE,
    NeonRenderer: NeonRenderer,
  };
})(typeof window !== 'undefined' ? window : globalThis);
