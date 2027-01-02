(function (global) {
  'use strict';

  const BAR_DATA = global.MIDNIGHT_BAR || {};

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const x = clamp(t, 0, 1);
    return 1 - Math.pow(1 - x, 3);
  }

  function easeOutBack(t) {
    const x = clamp(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  function rgbaStr(c, alphaOverride) {
    const a = alphaOverride !== undefined ? clamp(alphaOverride, 0, 1) : clamp(c[3], 0, 1);
    return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a.toFixed(3)})`;
  }

  function shiftRgb(c, delta) {
    return [
      clamp(c[0] + delta, 0, 255),
      clamp(c[1] + delta, 0, 255),
      clamp(c[2] + delta, 0, 255),
      c[3],
    ];
  }

  // Gently lifts chroma/luminance so ruby/amber/citrus spirits glow warmly under dark speakeasy lighting
  function enrichLiquidColor(c) {
    const r = c[0];
    const g = c[1];
    const b = c[2];
    const avg = (r + g + b) / 3;
    const satBoost = 1.22;
    const nr = clamp(avg + (r - avg) * satBoost + (r > g + 35 ? 12 : 4), 0, 255);
    const ng = clamp(avg + (g - avg) * satBoost, 0, 255);
    const nb = clamp(avg + (b - avg) * satBoost, 0, 255);
    return [nr, ng, nb, clamp(Math.max(c[3], 0.40), 0.38, 0.95)];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  // Deterministic pseudo-random helper so textures never flicker frame-to-frame
  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  class BarRenderer {
    constructor(canvas, physics) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.physics = physics;

      this.dpr = 1;
      this.cssWidth = 0;
      this.cssHeight = 0;

      // Cached pour info so the stream and bottle smoothly retract after stopPour()
      this._lastPourId = null;
      this._lastPourFlow = 30;
      this._bottleVis = 0;

      // Precomputed deterministic decoration tables
      this._corkDots = [];
      for (let i = 0; i < 64; i++) {
        const ang = hash(i * 1.7) * Math.PI * 2;
        const dist = Math.sqrt(hash(i * 3.1 + 9));
        this._corkDots.push({
          ax: Math.cos(ang) * dist,
          ay: Math.sin(ang) * dist,
          r: 0.7 + hash(i * 5.3) * 1.6,
          dark: hash(i * 7.9) > 0.45,
          alpha: 0.14 + hash(i * 11.1) * 0.2,
        });
      }

      this._woodLines = [];
      for (let i = 0; i < 28; i++) {
        this._woodLines.push({
          ny: hash(i * 2.3 + 4),
          xStart: hash(i * 4.1) * 0.3,
          span: 0.4 + hash(i * 6.7) * 0.65,
          amp: 0.6 + hash(i * 8.3) * 1.8,
          phase: hash(i * 9.7) * Math.PI * 2,
          light: hash(i * 12.1) > 0.55,
          alpha: 0.06 + hash(i * 13.7) * 0.11,
        });
      }

      this._saltCrystals = [];
      for (let i = 0; i < 68; i++) {
        this._saltCrystals.push({
          t: i / 67,
          dy: (hash(i * 3.7) - 0.5) * 4.2,
          r: 1.0 + hash(i * 6.1) * 1.9,
          rot: hash(i * 9.3) * Math.PI,
          twinklePhase: hash(i * 14.3) * Math.PI * 2,
          back: hash(i * 2.9) > 0.58,
        });
      }

      this._frostDrops = [];
      for (let i = 0; i < 34; i++) {
        this._frostDrops.push({
          nx: (hash(i * 4.9) * 2 - 1) * 0.88,
          ny: 0.08 + hash(i * 7.1) * 0.84,
          r: 1.0 + hash(i * 10.3) * 2.1,
          streak: hash(i * 12.7) > 0.72 ? 5 + hash(i * 15.1) * 14 : 0,
        });
      }

      this._mistPuffs = [];
      for (let i = 0; i < 14; i++) {
        this._mistPuffs.push({
          ang: (i / 14) * Math.PI * 2,
          dist: 0.65 + hash(i * 5.7) * 0.55,
          r: 16 + hash(i * 8.9) * 24,
          speed: 1.4 + hash(i * 11.3) * 1.8,
        });
      }

      const initW = canvas.clientWidth || canvas.width || 640;
      const initH = canvas.clientHeight || canvas.height || 440;
      this.resize(initW, initH);
    }

    resize(w, h) {
      const cw = Math.max(120, Math.round(Number(w) || this.cssWidth || 640));
      const ch = Math.max(120, Math.round(Number(h) || this.cssHeight || 440));
      const dpr = clamp(global.devicePixelRatio || 1, 1, 2.5);
      const targetW = Math.round(cw * dpr);
      const targetH = Math.round(ch * dpr);

      this.cssWidth = cw;
      this.cssHeight = ch;
      this.dpr = dpr;

      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
    }

    _syncDpr() {
      const liveDpr = clamp(global.devicePixelRatio || 1, 1, 2.5);
      if (this.cssWidth <= 0 || this.cssHeight <= 0) {
        const rect = this.canvas.getBoundingClientRect();
        this.resize(rect.width || 640, rect.height || 440);
      } else if (Math.abs(liveDpr - this.dpr) > 0.01) {
        this.resize(this.cssWidth, this.cssHeight);
      }
    }

    _getGlassMetrics(geom) {
      const p = this.physics;
      const surfY = clamp(geom.fillYForMl(p.visualFillMl), geom.rimY + 2, geom.innerBottomY);
      const hasLiquid = p.totalLiquid > 0.25;
      const liqHeight = hasLiquid ? Math.max(0, geom.innerBottomY - surfY) : 0;
      const topHalfOuter = geom.widthAt(geom.rimY);
      const rimEllipseRy = clamp(topHalfOuter * 0.145, 7, 15);
      const innerRimRy = Math.max(5.5, rimEllipseRy - 1.5);
      return { surfY, hasLiquid, liqHeight, rimEllipseRy, innerRimRy };
    }

    _buildGlassOuterPath(ctx, geom, offsetY) {
      const oy = offsetY || 0;
      const { cx, rimY, innerBottomY, bowlHeight, widthAt, baseThickness, stemHeight } = geom;
      const bowlBottomY = stemHeight > 0 ? innerBottomY + baseThickness * 0.45 : innerBottomY + baseThickness;
      const steps = geom.glassType === 'coupe' ? 24 : 2;

      ctx.beginPath();
      ctx.moveTo(cx - widthAt(rimY), rimY + oy);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const y = lerp(rimY, innerBottomY, t);
        ctx.lineTo(cx - widthAt(y), y + oy);
      }

      if (stemHeight > 0) {
        // Flared rounded bottom for coupe bowl
        const bW = widthAt(innerBottomY);
        ctx.quadraticCurveTo(cx - bW * 0.85, bowlBottomY + oy + 8, cx, bowlBottomY + oy + 10);
        ctx.quadraticCurveTo(cx + bW * 0.85, bowlBottomY + oy + 8, cx + bW, innerBottomY + oy);
      } else {
        const bW = geom.bottomHalfW;
        ctx.lineTo(cx - bW * 0.96, bowlBottomY - 3 + oy);
        ctx.quadraticCurveTo(cx - bW * 0.9, bowlBottomY + 4 + oy, cx - bW * 0.72, bowlBottomY + 4 + oy);
        ctx.lineTo(cx + bW * 0.72, bowlBottomY + 4 + oy);
        ctx.quadraticCurveTo(cx + bW * 0.9, bowlBottomY + 4 + oy, cx + bW * 0.96, bowlBottomY - 3 + oy);
        ctx.lineTo(cx + bW, innerBottomY + oy);
      }

      for (let i = steps - 1; i >= 0; i--) {
        const t = i / steps;
        const y = lerp(rimY, innerBottomY, t);
        ctx.lineTo(cx + widthAt(y), y + oy);
      }
      ctx.closePath();

      // Suppress unused warning
      void bowlHeight;
    }

    _buildInnerClipPath(ctx, geom) {
      const { cx, rimY, innerBottomY, innerWidthAt } = geom;
      const steps = geom.glassType === 'coupe' ? 24 : 2;
      const rimRy = clamp(geom.widthAt(rimY) * 0.145, 7, 15) * 0.6;

      ctx.beginPath();
      // Gently arched top edge clipped strictly at or below rimY
      ctx.moveTo(cx - innerWidthAt(rimY), rimY + 0.5);
      ctx.quadraticCurveTo(cx, rimY - Math.min(0.5, rimRy * 0.05), cx + innerWidthAt(rimY), rimY + 0.5);

      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const y = lerp(rimY, innerBottomY, t);
        ctx.lineTo(cx + innerWidthAt(y), y);
      }

      const bInner = innerWidthAt(innerBottomY);
      if (geom.glassType === 'coupe') {
        ctx.quadraticCurveTo(cx + bInner * 0.55, innerBottomY + 3, cx, innerBottomY + 3.5);
        ctx.quadraticCurveTo(cx - bInner * 0.55, innerBottomY + 3, cx - bInner, innerBottomY);
      } else {
        ctx.quadraticCurveTo(cx + bInner * 0.85, innerBottomY + 2, cx, innerBottomY + 2);
        ctx.quadraticCurveTo(cx - bInner * 0.85, innerBottomY + 2, cx - bInner, innerBottomY);
      }

      for (let i = steps - 1; i >= 0; i--) {
        const t = i / steps;
        const y = lerp(rimY, innerBottomY, t);
        ctx.lineTo(cx - innerWidthAt(y), y);
      }
      ctx.closePath();
    }

    _sampleWavePoints(geom, surfY, count) {
      const p = this.physics;
      const hw = geom.innerWidthAt(surfY);
      const pts = [];
      const n = count || p.waveCount;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const x = geom.cx + (u * 2 - 1) * (hw + 1.5);
        const rawWave = p.waveOffsets[Math.min(p.waveCount - 1, Math.round(u * (p.waveCount - 1)))] || 0;
        // Subtle ambient shimmer when calm
        const gentle = Math.sin(p.time * 2.1 + u * Math.PI * 2) * (p.stirAnim.active ? 0.6 : 0.35);
        // Strictly clamped so the meniscus NEVER exceeds rimY!
        const y = clamp(surfY + rawWave + gentle, geom.rimY + 2, geom.innerBottomY - 1);
        pts.push({ x, y });
      }
      return pts;
    }

    _drawBackground(ctx, w, h, geom) {
      const t = this.physics.time;
      const barTopY = Math.max(geom.rimY + 12, geom.coasterY - 40);
      const frontEdgeY = Math.min(h - 16, geom.coasterY + 28);
      const lamp1X = w * 0.24;
      const lamp2X = w * 0.76;
      const lampY = Math.max(44, Math.min(82, h * 0.145));

      // 1. Espresso / Mahogany back wall base
      const wallGrad = ctx.createRadialGradient(geom.cx, barTopY * 0.62, 16, geom.cx, barTopY * 0.55, Math.max(w, h) * 0.78);
      wallGrad.addColorStop(0, '#3a2216');
      wallGrad.addColorStop(0.38, '#24140d');
      wallGrad.addColorStop(0.75, '#140b08');
      wallGrad.addColorStop(1, '#090504');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, w, barTopY);

      // 2. Vertical mahogany wainscoting panels
      const panelW = clamp(w / 10, 56, 98);
      ctx.save();
      for (let x = -panelW * 0.5; x < w + panelW; x += panelW) {
        const px = Math.round(x);
        const pw = Math.round(panelW - 10);
        const py = Math.round(barTopY * 0.26);
        const ph = Math.round(barTopY * 0.68);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = 'rgba(130, 82, 42, 0.16)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 4, py + 4, pw - 8, ph - 8);
        ctx.strokeStyle = 'rgba(20, 10, 6, 0.45)';
        ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
      }

      // Faint out-of-focus background bar silhouettes on outer flanks
      this._drawBokehShelfSilhouettes(ctx, w, barTopY, geom.cx);

      // Brass dado rail molding
      const railY = barTopY - 22;
      const railGrad = ctx.createLinearGradient(0, railY - 4, 0, railY + 5);
      railGrad.addColorStop(0, '#1e100a');
      railGrad.addColorStop(0.45, '#6b4722');
      railGrad.addColorStop(0.6, '#9c7036');
      railGrad.addColorStop(1, '#180c07');
      ctx.fillStyle = railGrad;
      ctx.fillRect(0, railY - 4, w, 9);
      ctx.restore();

      // 3. Hanging pendant lights & volumetric amber glow cones
      const pulse1 = 1 + Math.sin(t * 1.15) * 0.03;
      const pulse2 = 1 + Math.sin(t * 1.05 + 1.8) * 0.03;
      this._drawPendantLight(ctx, lamp1X, lampY, barTopY, h, pulse1);
      this._drawPendantLight(ctx, lamp2X, lampY, barTopY, h, pulse2);

      // Warm central ambient backlight right behind the cocktail glass
      const backGlow = ctx.createRadialGradient(
        geom.cx,
        (geom.rimY + geom.innerBottomY) * 0.52,
        10,
        geom.cx,
        (geom.rimY + geom.innerBottomY) * 0.52,
        Math.max(150, geom.topHalfW * 2.8)
      );
      backGlow.addColorStop(0, 'rgba(255, 198, 112, 0.14)');
      backGlow.addColorStop(0.5, 'rgba(186, 110, 42, 0.06)');
      backGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = backGlow;
      ctx.fillRect(0, 0, w, barTopY + 20);

      // 4. Bar counter top plane (horizontal wood grain)
      const counterGrad = ctx.createLinearGradient(0, barTopY, 0, frontEdgeY);
      counterGrad.addColorStop(0, '#1e100a');
      counterGrad.addColorStop(0.16, '#392114');
      counterGrad.addColorStop(0.52, '#4a2b1a');
      counterGrad.addColorStop(0.88, '#2d180e');
      counterGrad.addColorStop(1, '#1a0e08');
      ctx.fillStyle = counterGrad;
      ctx.fillRect(0, barTopY, w, frontEdgeY - barTopY);

      // Subtle warm reflections cast by both pendant lights onto the wood counter
      [lamp1X, lamp2X].forEach((lx) => {
        const poolGrad = ctx.createRadialGradient(lx, barTopY + 26, 8, lx, barTopY + 26, w * 0.25);
        poolGrad.addColorStop(0, 'rgba(255, 196, 108, 0.14)');
        poolGrad.addColorStop(0.6, 'rgba(210, 130, 52, 0.04)');
        poolGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = poolGrad;
        ctx.fillRect(0, barTopY, w, frontEdgeY - barTopY);
      });

      // Deterministic horizontal wood grain strokes
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, barTopY, w, frontEdgeY - barTopY);
      ctx.clip();
      for (let i = 0; i < this._woodLines.length; i++) {
        const wl = this._woodLines[i];
        const y = barTopY + 3 + wl.ny * (frontEdgeY - barTopY - 6);
        const x0 = (wl.xStart - 0.05) * w;
        const x1 = x0 + wl.span * w;
        ctx.strokeStyle = wl.light
          ? `rgba(220, 160, 96, ${wl.alpha})`
          : `rgba(12, 5, 2, ${wl.alpha * 1.6})`;
        ctx.lineWidth = wl.light ? 1.0 : 1.5;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.bezierCurveTo(
          lerp(x0, x1, 0.33),
          y + Math.sin(wl.phase) * wl.amp,
          lerp(x0, x1, 0.66),
          y - Math.cos(wl.phase) * wl.amp,
          x1,
          y
        );
        ctx.stroke();
      }
      ctx.restore();

      // Thin back brass trim strip where counter meets wall
      ctx.fillStyle = 'rgba(204, 152, 74, 0.24)';
      ctx.fillRect(0, barTopY, w, 1.5);

      // Front thick beveled lip & dark apron panel
      const lipGrad = ctx.createLinearGradient(0, frontEdgeY - 3, 0, h);
      lipGrad.addColorStop(0, '#784b26');
      lipGrad.addColorStop(0.08, '#9b6c34');
      lipGrad.addColorStop(0.16, '#3b2113');
      lipGrad.addColorStop(0.32, '#1d100a');
      lipGrad.addColorStop(1, '#090402');
      ctx.fillStyle = lipGrad;
      ctx.fillRect(0, frontEdgeY - 2, w, h - frontEdgeY + 2);

      // Thin gleaming specular edge along counter bullnose
      const bullGrad = ctx.createLinearGradient(0, 0, w, 0);
      bullGrad.addColorStop(0, 'rgba(255, 204, 120, 0.04)');
      bullGrad.addColorStop(0.28, 'rgba(255, 214, 140, 0.32)');
      bullGrad.addColorStop(0.5, 'rgba(255, 224, 160, 0.44)');
      bullGrad.addColorStop(0.72, 'rgba(255, 214, 140, 0.32)');
      bullGrad.addColorStop(1, 'rgba(255, 204, 120, 0.04)');
      ctx.fillStyle = bullGrad;
      ctx.fillRect(0, frontEdgeY - 1, w, 1.5);

      return { barTopY, frontEdgeY, lamp1X, lamp2X, lampY };
    }

    _drawBokehShelfSilhouettes(ctx, w, barTopY, cx) {
      // Soft atmospheric backlit bottle shapes on far left & right only
      const shelfY = barTopY - 26;
      const bottles = [
        { x: 0.05, h: 46, w: 16, c: 'rgba(190,110,45,0.08)' },
        { x: 0.095, h: 58, w: 18, c: 'rgba(95,155,140,0.07)' },
        { x: 0.145, h: 40, w: 15, c: 'rgba(180,65,55,0.07)' },
        { x: 0.855, h: 52, w: 17, c: 'rgba(185,120,48,0.08)' },
        { x: 0.905, h: 44, w: 15, c: 'rgba(155,52,60,0.07)' },
        { x: 0.948, h: 62, w: 19, c: 'rgba(110,145,95,0.07)' },
      ];
      ctx.save();
      bottles.forEach((b) => {
        const bx = b.x * w;
        if (Math.abs(bx - cx) < w * 0.25) return;
        ctx.fillStyle = b.c;
        roundRectPath(ctx, bx - b.w * 0.5, shelfY - b.h * 0.68, b.w, b.h * 0.68, 4);
        ctx.fill();
        ctx.fillRect(bx - b.w * 0.22, shelfY - b.h, b.w * 0.44, b.h * 0.34);
        // tiny amber bokeh highlight
        ctx.fillStyle = 'rgba(255, 200, 120, 0.06)';
        ctx.fillRect(bx - b.w * 0.34, shelfY - b.h * 0.58, 2, b.h * 0.48);
      });
      ctx.restore();
    }

    _drawPendantLight(ctx, x, y, barTopY, h, pulse) {
      const coneBottom = Math.min(h * 0.94, barTopY + 58);
      const coneHalfTop = 26;
      const coneHalfBottom = Math.max(120, this.cssWidth * 0.27);

      // Volumetric soft amber light cone
      ctx.save();
      const coneGrad = ctx.createLinearGradient(x, y + 6, x, coneBottom);
      coneGrad.addColorStop(0, `rgba(255, 208, 122, ${(0.20 * pulse).toFixed(3)})`);
      coneGrad.addColorStop(0.28, `rgba(236, 158, 68, ${(0.095 * pulse).toFixed(3)})`);
      coneGrad.addColorStop(0.7, `rgba(195, 112, 36, ${(0.032 * pulse).toFixed(3)})`);
      coneGrad.addColorStop(1, 'rgba(180, 96, 24, 0)');

      ctx.beginPath();
      ctx.moveTo(x - coneHalfTop, y + 10);
      ctx.lineTo(x - coneHalfBottom, coneBottom);
      ctx.lineTo(x + coneHalfBottom, coneBottom);
      ctx.lineTo(x + coneHalfTop, y + 10);
      ctx.closePath();
      ctx.fillStyle = coneGrad;
      ctx.fill();

      // Bulb radial halo
      const halo = ctx.createRadialGradient(x, y + 14, 3, x, y + 14, 68 * pulse);
      halo.addColorStop(0, 'rgba(255, 244, 204, 0.65)');
      halo.addColorStop(0.28, 'rgba(255, 196, 102, 0.28)');
      halo.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y + 14, 68 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Hanging cord
      ctx.strokeStyle = '#140c08';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, y - 16);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(218, 174, 104, 0.25)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x + 1, 0);
      ctx.lineTo(x + 1, y - 16);
      ctx.stroke();

      // Ribbed brass cap
      const capGrad = ctx.createLinearGradient(x - 10, 0, x + 10, 0);
      capGrad.addColorStop(0, '#5a3d19');
      capGrad.addColorStop(0.45, '#e8c47a');
      capGrad.addColorStop(0.75, '#a87836');
      capGrad.addColorStop(1, '#3d2810');
      ctx.fillStyle = capGrad;
      roundRectPath(ctx, x - 9, y - 19, 18, 13, 3);
      ctx.fill();

      // Glowing bulb visible inside dome lip
      ctx.fillStyle = '#fff5d6';
      ctx.beginPath();
      ctx.ellipse(x, y + 13, 10, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Exterior dome shade (warm dark bronze/brass)
      const domeGrad = ctx.createLinearGradient(x - 32, y - 8, x + 32, y + 14);
      domeGrad.addColorStop(0, '#2e1d10');
      domeGrad.addColorStop(0.28, '#8a5d29');
      domeGrad.addColorStop(0.46, '#d9a95b');
      domeGrad.addColorStop(0.72, '#5c3c1b');
      domeGrad.addColorStop(1, '#1e1209');

      ctx.beginPath();
      ctx.moveTo(x - 32, y + 12);
      ctx.quadraticCurveTo(x - 28, y - 10, x, y - 10);
      ctx.quadraticCurveTo(x + 28, y - 10, x + 32, y + 12);
      ctx.closePath();
      ctx.fillStyle = domeGrad;
      ctx.fill();

      // Bright brass interior lip ring
      ctx.strokeStyle = '#f2d38a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 31.5, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner glowing underside
      const underGrad = ctx.createRadialGradient(x, y + 12, 2, x, y + 12, 30);
      underGrad.addColorStop(0, 'rgba(255, 248, 214, 0.92)');
      underGrad.addColorStop(0.55, 'rgba(246, 182, 82, 0.72)');
      underGrad.addColorStop(1, 'rgba(130, 74, 24, 0.85)');
      ctx.fillStyle = underGrad;
      ctx.beginPath();
      ctx.ellipse(x, y + 12, 29.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawPuddles(ctx, geom, env) {
      const puddles = this.physics.puddles;
      if (!puddles || puddles.length === 0) return;

      const minY = env.barTopY + 7;
      const maxY = env.frontEdgeY - 8;
      const baseSpan = Math.max(geom.bottomHalfW, geom.footHalfW);

      ctx.save();
      for (let i = 0; i < puddles.length; i++) {
        const pd = puddles[i];
        const rawX = geom.cx + pd.offsetX * baseSpan;
        const clampedX = clamp(
          rawX,
          Math.max(24, geom.cx - baseSpan * 1.9),
          Math.min(this.cssWidth - 24, geom.cx + baseSpan * 1.9)
        );
        const yOff = (hash(i * 17.3) - 0.35) * 14;
        const clampedY = clamp(geom.coasterY + yOff, minY, maxY);
        const rx = clamp(pd.radiusX, 8, 34);
        const ry = clamp(pd.radiusY, 3, 9);

        // Soft dark wet wood halo
        ctx.fillStyle = `rgba(12, 5, 2, ${(pd.alpha * 0.45).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(clampedX, clampedY + 1, rx + 2.5, ry + 1.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Translucent liquid puddle
        const pg = ctx.createRadialGradient(
          clampedX - rx * 0.25,
          clampedY - ry * 0.25,
          1,
          clampedX,
          clampedY,
          rx
        );
        pg.addColorStop(0, rgbaStr(shiftRgb(pd.color, 35), pd.alpha * 0.85));
        pg.addColorStop(0.75, rgbaStr(pd.color, pd.alpha * 0.72));
        pg.addColorStop(1, rgbaStr(shiftRgb(pd.color, -35), pd.alpha * 0.9));
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(clampedX, clampedY, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tiny glossy meniscus edge highlight
        ctx.strokeStyle = `rgba(255, 244, 214, ${(pd.alpha * 0.42).toFixed(3)})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(clampedX, clampedY - 0.5, rx * 0.82, ry * 0.65, 0, Math.PI * 1.05, Math.PI * 1.9);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawCoaster(ctx, geom) {
      const rx = Math.max(geom.bottomHalfW, geom.footHalfW) * 1.28;
      const ry = clamp(rx * 0.175, 11, 18);
      const cy = geom.coasterY;
      const shakeLift = this.physics.shakeAnim.active
        ? Math.sin(this.physics.shakeAnim.progress * Math.PI)
        : 0;

      ctx.save();
      // Coaster shadow on bar counter
      ctx.fillStyle = 'rgba(0, 0, 0, 0.54)';
      ctx.beginPath();
      ctx.ellipse(geom.cx, cy + 5, rx * 1.06, ry * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brass rim thickness (side wall)
      const sideGrad = ctx.createLinearGradient(geom.cx - rx, cy, geom.cx + rx, cy);
      sideGrad.addColorStop(0, '#5a3d19');
      sideGrad.addColorStop(0.28, '#d4a756');
      sideGrad.addColorStop(0.55, '#8a5f25');
      sideGrad.addColorStop(0.82, '#e6c278');
      sideGrad.addColorStop(1, '#4a3012');
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.ellipse(geom.cx, cy + 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Top brushed brass bevel
      const rimGrad = ctx.createLinearGradient(geom.cx - rx, cy - ry, geom.cx + rx, cy + ry);
      rimGrad.addColorStop(0, '#f0d28b');
      rimGrad.addColorStop(0.42, '#b08036');
      rimGrad.addColorStop(0.76, '#efd08a');
      rimGrad.addColorStop(1, '#6e4b1c');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.ellipse(geom.cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Recessed cork inlay
      const corkRx = rx * 0.90;
      const corkRy = ry * 0.84;
      const corkGrad = ctx.createRadialGradient(geom.cx - corkRx * 0.2, cy - corkRy * 0.2, 2, geom.cx, cy, corkRx);
      corkGrad.addColorStop(0, '#724d30');
      corkGrad.addColorStop(0.72, '#4d311d');
      corkGrad.addColorStop(1, '#311d10');
      ctx.fillStyle = corkGrad;
      ctx.beginPath();
      ctx.ellipse(geom.cx, cy, corkRx, corkRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deterministic cork grain dots
      for (let i = 0; i < this._corkDots.length; i++) {
        const d = this._corkDots[i];
        ctx.fillStyle = d.dark
          ? `rgba(26, 14, 6, ${d.alpha})`
          : `rgba(176, 128, 76, ${d.alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(geom.cx + d.ax * corkRx * 0.92, cy + d.ay * corkRy * 0.9, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Faint engraved golden speakeasy ring
      ctx.strokeStyle = 'rgba(232, 194, 114, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(geom.cx, cy, corkRx * 0.72, corkRy * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Glass contact shadow resting on coaster (softens & widens while lifted during shake)
      const shadowScale = 1 + shakeLift * 0.25;
      const shadowAlpha = lerp(0.55, 0.18, shakeLift);
      const sGrad = ctx.createRadialGradient(geom.cx, cy - 1, 2, geom.cx, cy - 1, geom.footHalfW * 1.15 * shadowScale);
      sGrad.addColorStop(0, `rgba(10, 4, 2, ${shadowAlpha})`);
      sGrad.addColorStop(0.75, `rgba(10, 4, 2, ${shadowAlpha * 0.42})`);
      sGrad.addColorStop(1, 'rgba(10, 4, 2, 0)');
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.ellipse(geom.cx, cy - 1, geom.footHalfW * 1.18 * shadowScale, ry * 0.56 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawStemAndFoot(ctx, geom) {
      if (geom.stemHeight <= 0) return;
      const { cx, baseY, innerBottomY, baseThickness, footHalfW } = geom;
      const bowlBot = innerBottomY + baseThickness * 0.45 + 9;
      const stemWTop = Math.max(8, footHalfW * 0.24);
      const stemWMid = Math.max(6, footHalfW * 0.15);
      const footRy = clamp(footHalfW * 0.16, 6, 10);

      ctx.save();
      // Flared glass foot base shadow & translucent crystal body
      const footGrad = ctx.createLinearGradient(cx - footHalfW, baseY, cx + footHalfW, baseY);
      footGrad.addColorStop(0, 'rgba(205, 224, 232, 0.36)');
      footGrad.addColorStop(0.28, 'rgba(255, 242, 212, 0.42)');
      footGrad.addColorStop(0.52, 'rgba(130, 152, 165, 0.22)');
      footGrad.addColorStop(0.82, 'rgba(255, 232, 184, 0.44)');
      footGrad.addColorStop(1, 'rgba(180, 200, 214, 0.34)');

      // Under rim thickness
      ctx.fillStyle = 'rgba(24, 18, 12, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 1, footHalfW, footRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Foot dome rising cleanly to stem base
      ctx.beginPath();
      ctx.moveTo(cx - footHalfW, baseY - 1);
      ctx.quadraticCurveTo(cx - footHalfW * 0.42, baseY - footRy * 1.45, cx - stemWMid * 1.25, baseY - footRy * 1.8);
      ctx.lineTo(cx + stemWMid * 1.25, baseY - footRy * 1.8);
      ctx.quadraticCurveTo(cx + footHalfW * 0.42, baseY - footRy * 1.45, cx + footHalfW, baseY - 1);
      ctx.ellipse(cx, baseY - 1, footHalfW, footRy, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fillStyle = footGrad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 248, 230, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 1, footHalfW * 0.99, footRy * 0.94, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();

      // Subtle amber-white top gleam on foot
      ctx.strokeStyle = 'rgba(255, 236, 194, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 2, footHalfW * 0.72, footRy * 0.62, 0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      // Tapered crystal stem
      const stemGrad = ctx.createLinearGradient(cx - stemWTop, 0, cx + stemWTop, 0);
      stemGrad.addColorStop(0, 'rgba(205, 224, 235, 0.42)');
      stemGrad.addColorStop(0.24, 'rgba(255, 250, 236, 0.65)');
      stemGrad.addColorStop(0.55, 'rgba(130, 146, 158, 0.16)');
      stemGrad.addColorStop(0.84, 'rgba(255, 222, 166, 0.56)');
      stemGrad.addColorStop(1, 'rgba(180, 204, 218, 0.38)');

      ctx.beginPath();
      ctx.moveTo(cx - stemWTop * 1.2, bowlBot - 2);
      ctx.quadraticCurveTo(cx - stemWMid * 0.95, lerp(bowlBot, baseY, 0.42), cx - stemWMid, baseY - footRy * 1.7);
      ctx.lineTo(cx + stemWMid, baseY - footRy * 1.7);
      ctx.quadraticCurveTo(cx + stemWMid * 0.95, lerp(bowlBot, baseY, 0.42), cx + stemWTop * 1.2, bowlBot - 2);
      ctx.closePath();
      ctx.fillStyle = stemGrad;
      ctx.fill();

      // Crisp specular highlight line along stem
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - stemWTop * 0.55, bowlBot + 3);
      ctx.quadraticCurveTo(cx - stemWMid * 0.45, lerp(bowlBot, baseY, 0.44), cx - stemWMid * 0.42, baseY - footRy * 1.9);
      ctx.stroke();

      // Warm brass glint on right stem edge
      ctx.strokeStyle = 'rgba(255, 206, 128, 0.48)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + stemWTop * 0.58, bowlBot + 3);
      ctx.quadraticCurveTo(cx + stemWMid * 0.5, lerp(bowlBot, baseY, 0.44), cx + stemWMid * 0.48, baseY - footRy * 1.9);
      ctx.stroke();

      // Base tint reflected from cocktail color
      if (this.physics.totalLiquid > 2) {
        const c = this.physics.blendedColor;
        const glow = ctx.createRadialGradient(cx, bowlBot + 2, 2, cx, bowlBot + 2, stemWTop * 2.4);
        glow.addColorStop(0, rgbaStr(c, 0.42));
        glow.addColorStop(1, rgbaStr(c, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(cx, bowlBot + 2, stemWTop * 2.4, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawGlassBack(ctx, geom, metrics) {
      const p = this.physics;
      const { cx, rimY, innerBottomY } = geom;

      // Subtle liquid jewel backlight glow behind glass when filled
      if (metrics.hasLiquid) {
        const c = enrichLiquidColor(p.blendedColor);
        const midY = lerp(innerBottomY, metrics.surfY, 0.5);
        const rad = Math.max(geom.topHalfW * 1.8, metrics.liqHeight * 0.96);
        const g = ctx.createRadialGradient(cx, midY, 8, cx, midY, rad);
        g.addColorStop(0, rgbaStr(shiftRgb(c, 44), 0.30));
        g.addColorStop(0.55, rgbaStr(c, 0.12));
        g.addColorStop(1, rgbaStr(c, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, midY, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer faint refraction shadow along back glass body
      ctx.save();
      this._buildGlassOuterPath(ctx, geom);
      const backGrad = ctx.createLinearGradient(cx - geom.topHalfW, rimY, cx + geom.topHalfW, rimY);
      backGrad.addColorStop(0, 'rgba(210, 232, 240, 0.14)');
      backGrad.addColorStop(0.18, 'rgba(180, 208, 222, 0.05)');
      backGrad.addColorStop(0.5, 'rgba(255, 228, 178, 0.03)');
      backGrad.addColorStop(0.84, 'rgba(255, 224, 168, 0.07)');
      backGrad.addColorStop(1, 'rgba(235, 212, 176, 0.15)');
      ctx.fillStyle = backGrad;
      ctx.fill();

      // Rear rim arc for convincing open-top glass depth
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, rimY + 0.5, geom.topHalfW - 1, metrics.rimEllipseRy * 0.55, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Back subtle vertical glass inner thickness lines
      ctx.strokeStyle = 'rgba(200, 226, 238, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - geom.innerTopHalfW + 1, rimY + 2);
      ctx.lineTo(cx - geom.innerBottomHalfW + 1, innerBottomY);
      ctx.moveTo(cx + geom.innerTopHalfW - 1, rimY + 2);
      ctx.lineTo(cx + geom.innerBottomHalfW - 1, innerBottomY);
      ctx.stroke();
      ctx.restore();
    }

    _drawLiquidAndInternals(ctx, geom, metrics) {
      const p = this.physics;
      const { cx, rimY, innerBottomY, innerWidthAt } = geom;
      const { surfY, hasLiquid, liqHeight } = metrics;

      ctx.save();
      this._buildInnerClipPath(ctx, geom);
      ctx.clip();

      // 1. Liquid body gradient (layered density -> smoothly blended on stir/shake!)
      let wavePts = null;
      if (hasLiquid && liqHeight > 0.5) {
        wavePts = this._sampleWavePoints(geom, surfY);
        const topW = innerWidthAt(surfY);
        const botW = innerWidthAt(innerBottomY);

        const liqGrad = ctx.createLinearGradient(cx, innerBottomY, cx, surfY);
        const stops = 14;
        for (let i = 0; i <= stops; i++) {
          const frac = i / stops;
          const col = p.getBlendedColorAt(frac);
          const boosted = enrichLiquidColor(col);
          liqGrad.addColorStop(frac, rgbaStr(boosted));
        }

        ctx.beginPath();
        ctx.moveTo(cx - botW - 4, innerBottomY + 6);
        ctx.lineTo(cx - topW - 4, wavePts[0].y);
        for (let i = 0; i < wavePts.length - 1; i++) {
          const xc = (wavePts[i].x + wavePts[i + 1].x) * 0.5;
          const yc = (wavePts[i].y + wavePts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(wavePts[i].x, wavePts[i].y, xc, yc);
        }
        const lastPt = wavePts[wavePts.length - 1];
        ctx.lineTo(lastPt.x, lastPt.y);
        ctx.lineTo(cx + botW + 4, innerBottomY + 6);
        ctx.closePath();
        ctx.fillStyle = liqGrad;
        ctx.fill();

        // Warm backlit center glow inside the liquid so rich reds/ambers shine like jewels
        const midCol = enrichLiquidColor(p.getBlendedColorAt(0.52));
        const innerCore = ctx.createRadialGradient(cx, lerp(innerBottomY, surfY, 0.5), 4, cx, lerp(innerBottomY, surfY, 0.5), Math.max(geom.innerTopHalfW * 0.9, liqHeight * 0.6));
        innerCore.addColorStop(0, rgbaStr(shiftRgb(midCol, 48), 0.24));
        innerCore.addColorStop(1, rgbaStr(midCol, 0));
        ctx.fillStyle = innerCore;
        ctx.fillRect(cx - geom.innerTopHalfW - 4, surfY - 6, (geom.innerTopHalfW + 4) * 2, liqHeight + 12);

        // Cylindrical refraction shading across liquid (soft dark walls + warm luminous core)
        const cylGrad = ctx.createLinearGradient(cx - geom.innerTopHalfW, 0, cx + geom.innerTopHalfW, 0);
        cylGrad.addColorStop(0, 'rgba(10, 5, 4, 0.26)');
        cylGrad.addColorStop(0.18, 'rgba(255, 250, 234, 0.16)');
        cylGrad.addColorStop(0.45, 'rgba(255, 224, 168, 0.10)');
        cylGrad.addColorStop(0.76, 'rgba(255, 212, 146, 0.12)');
        cylGrad.addColorStop(1, 'rgba(8, 4, 2, 0.28)');
        ctx.fillStyle = cylGrad;
        ctx.fillRect(cx - geom.innerTopHalfW - 4, surfY - 10, (geom.innerTopHalfW + 4) * 2, liqHeight + 20);

        // Internal luminous floor bounce
        const botGlow = ctx.createLinearGradient(0, innerBottomY, 0, innerBottomY - Math.min(34, liqHeight));
        botGlow.addColorStop(0, 'rgba(255, 236, 185, 0.24)');
        botGlow.addColorStop(1, 'rgba(255, 236, 185, 0)');
        ctx.fillStyle = botGlow;
        ctx.fillRect(cx - geom.innerBottomHalfW - 4, innerBottomY - 36, (geom.innerBottomHalfW + 4) * 2, 42);

        // Swirl vortex bands when stirring
        if (p.stirAnim.active || p.stirAnim.vortex > 0.08) {
          const va = p.stirAnim.active ? 0.32 : p.stirAnim.vortex * 0.25;
          ctx.save();
          for (let s = 0; s < 4; s++) {
            const sy = lerp(surfY + 8, innerBottomY - 12, (s + 0.5) / 4);
            const sw = innerWidthAt(sy) * (0.58 + (s % 2) * 0.16);
            const startAng = p.time * (9 + s * 1.3) + s * 1.7;
            ctx.strokeStyle = `rgba(255, 248, 228, ${(va * (1 - s * 0.16)).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(cx, sy, sw, clamp(sw * 0.14, 3, 8), 0, startAng, startAng + Math.PI * 1.25);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 2. Buoyant ice cubes / large clear cube / crushed ice shards
      if (p.iceBodies && p.iceBodies.length > 0) {
        this._drawIceBodies(ctx, geom, metrics);
      }

      // 3. Rising carbonation bubbles strictly inside liquid
      if (hasLiquid && p.bubbles && p.bubbles.length > 0) {
        ctx.save();
        for (let i = 0; i < p.bubbles.length; i++) {
          const b = p.bubbles[i];
          const by = lerp(innerBottomY - 3, Math.max(rimY + 4, surfY + 3), b.ny);
          const halfW = innerWidthAt(by) * 0.90;
          const bx = cx + b.nx * halfW;

          ctx.fillStyle = `rgba(255, 255, 255, ${(b.alpha * 0.26).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx, by, b.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(255, 255, 255, ${(b.alpha * 0.72).toFixed(3)})`;
          ctx.lineWidth = 0.8;
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${(b.alpha * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx - b.r * 0.32, by - b.r * 0.32, Math.max(0.45, b.r * 0.28), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Liquid meniscus highlight & perspective top sheen ribbon
      if (hasLiquid && wavePts && liqHeight > 0.5) {
        const surfCol = shiftRgb(p.getBlendedColorAt(1), 58);

        // Perspective elliptical top ribbon
        const ribbonGrad = ctx.createLinearGradient(0, surfY - 5, 0, surfY + 6);
        ribbonGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
        ribbonGrad.addColorStop(0.55, rgbaStr(surfCol, 0.42));
        ribbonGrad.addColorStop(1, rgbaStr(surfCol, 0));

        ctx.beginPath();
        ctx.moveTo(wavePts[0].x, wavePts[0].y);
        for (let i = 0; i < wavePts.length - 1; i++) {
          const xc = (wavePts[i].x + wavePts[i + 1].x) * 0.5;
          const yc = (wavePts[i].y + wavePts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(wavePts[i].x, wavePts[i].y, xc, yc);
        }
        const last = wavePts[wavePts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.lineTo(last.x, last.y + 8);
        ctx.lineTo(wavePts[0].x, wavePts[0].y + 8);
        ctx.closePath();
        ctx.fillStyle = ribbonGrad;
        ctx.fill();

        // Crisp luminous meniscus stroke
        ctx.beginPath();
        ctx.moveTo(wavePts[0].x, wavePts[0].y);
        for (let i = 0; i < wavePts.length - 1; i++) {
          const xc = (wavePts[i].x + wavePts[i + 1].x) * 0.5;
          const yc = (wavePts[i].y + wavePts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(wavePts[i].x, wavePts[i].y, xc, yc);
        }
        ctx.lineTo(last.x, last.y);
        ctx.strokeStyle = 'rgba(255, 252, 240, 0.72)';
        ctx.lineWidth = 1.65;
        ctx.stroke();

        // Stream landing ripple highlight when pouring
        if (p.streamAlpha > 0.08) {
          const hitX = cx - innerWidthAt(surfY) * 0.08;
          const ripR = 6 + ((p.time * 28) % 20);
          const ripA = (1 - (ripR - 6) / 20) * p.streamAlpha * 0.7;
          ctx.strokeStyle = `rgba(255, 255, 255, ${ripA.toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(hitX, clamp(surfY + 1, rimY + 3, innerBottomY - 1), ripR, ripR * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 5. Creamy micro-foam collar (Tonic / Soda / Cola / shaken drinks)
      if (hasLiquid && wavePts && p.foamLevel > 0.05 && liqHeight > 4) {
        const foamH = clamp(p.foamLevel * 12, 2.5, Math.min(13, surfY - rimY + 6));
        const foamAlpha = clamp(p.foamLevel * 0.92, 0.22, 0.88);
        const fGrad = ctx.createLinearGradient(0, surfY - foamH * 0.35, 0, surfY + foamH);
        fGrad.addColorStop(0, `rgba(255, 252, 244, ${foamAlpha.toFixed(3)})`);
        fGrad.addColorStop(0.55, `rgba(248, 244, 232, ${(foamAlpha * 0.86).toFixed(3)})`);
        fGrad.addColorStop(1, 'rgba(245, 238, 224, 0)');

        ctx.beginPath();
        ctx.moveTo(wavePts[0].x, Math.max(rimY + 1.5, wavePts[0].y - 2));
        for (let i = 0; i < wavePts.length - 1; i++) {
          const xc = (wavePts[i].x + wavePts[i + 1].x) * 0.5;
          const yc = Math.max(rimY + 1.5, ((wavePts[i].y + wavePts[i + 1].y) * 0.5) - 2);
          ctx.quadraticCurveTo(wavePts[i].x, Math.max(rimY + 1.5, wavePts[i].y - 2), xc, yc);
        }
        const lw = wavePts[wavePts.length - 1];
        ctx.lineTo(lw.x, Math.max(rimY + 1.5, lw.y - 2));
        ctx.lineTo(lw.x, Math.min(innerBottomY, lw.y + foamH));
        for (let i = wavePts.length - 1; i >= 0; i--) {
          ctx.lineTo(wavePts[i].x, Math.min(innerBottomY, wavePts[i].y + foamH));
        }
        ctx.closePath();
        ctx.fillStyle = fGrad;
        ctx.fill();

        // Micro foam bubbles along the collar
        const bubbleCount = Math.round(clamp(p.foamLevel * 28, 6, 26));
        for (let i = 0; i < bubbleCount; i++) {
          const idx = Math.floor(hash(i * 4.3 + Math.floor(p.time * 4)) * wavePts.length);
          const wp = wavePts[Math.min(wavePts.length - 1, idx)];
          const by = clamp(wp.y + hash(i * 8.1) * (foamH * 0.72), rimY + 2, innerBottomY - 2);
          const br = 0.8 + hash(i * 6.7) * 1.9;
          ctx.fillStyle = `rgba(255, 255, 255, ${(foamAlpha * 0.75).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(wp.x + (hash(i * 2.9) - 0.5) * 8, by, br, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Barspoon submerged segment when stirring
      if (p.stirAnim.active) {
        this._drawBarspoon(ctx, geom, metrics, true);
      }

      ctx.restore();
    }

    _drawIceBodies(ctx, geom, metrics) {
      const p = this.physics;
      const { cx, rimY, innerBottomY, innerWidthAt, innerTopHalfW, innerBottomHalfW } = geom;
      const { surfY, hasLiquid, liqHeight } = metrics;
      const avgWidth = innerTopHalfW + innerBottomHalfW;

      for (let i = 0; i < p.iceBodies.length; i++) {
        const b = p.iceBodies[i];
        const sizePx = Math.max(12, b.size * avgWidth * (geom.glassType === 'coupe' ? 0.68 : 0.86));
        const wPx = sizePx;
        const hPx = sizePx * (b.aspect || 1);

        let by;
        if (hasLiquid && liqHeight > hPx * 0.45) {
          const topBound = Math.max(rimY + hPx * 0.35, surfY + hPx * 0.14);
          const botBound = Math.max(topBound, innerBottomY - hPx * 0.50);
          by = lerp(topBound, botBound, clamp(b.depth, 0.08, 0.96));
        } else if (hasLiquid) {
          by = Math.min(innerBottomY - hPx * 0.46, Math.max(rimY + hPx * 0.4, surfY + liqHeight * 0.35));
        } else {
          // Empty glass: neatly rest ice at the bottom
          const stackIdx = b.shape === 'crushed' ? Math.floor(i / 4) : Math.floor(i / 2);
          by = clamp(innerBottomY - hPx * 0.48 - stackIdx * hPx * 0.42, rimY + hPx * 0.45, innerBottomY - hPx * 0.46);
        }

        const localHalfW = innerWidthAt(by);
        const safeSpan = Math.max(0, localHalfW - wPx * 0.46);
        const bx = cx + clamp(b.nx * localHalfW, -safeSpan, safeSpan);

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(b.angle);

        if (b.shape === 'crushed') {
          this._drawCrushedShard(ctx, wPx * 0.55, hPx * 0.55, i, b.shimmer);
        } else {
          this._drawIceCube(ctx, wPx, hPx, b.shape === 'large', b.shimmer);
        }

        ctx.restore();
      }
    }

    _drawIceCube(ctx, w, h, isLarge, seed) {
      const r = isLarge ? Math.min(w, h) * 0.13 : Math.min(w, h) * 0.22;
      const x = -w * 0.5;
      const y = -h * 0.5;
      const c = this.physics.blendedColor;

      // Translucent crystalline body tinted slightly by the drink
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, 'rgba(242, 252, 255, 0.56)');
      g.addColorStop(0.35, `rgba(${Math.round(lerp(205, c[0], 0.18))},${Math.round(lerp(236, c[1], 0.18))},${Math.round(lerp(248, c[2], 0.18))}, 0.26)`);
      g.addColorStop(0.7, 'rgba(182, 224, 240, 0.18)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0.44)');

      roundRectPath(ctx, x, y, w, h, r);
      ctx.fillStyle = g;
      ctx.fill();

      // Inner refraction facet bevel
      roundRectPath(ctx, x + w * 0.11, y + h * 0.11, w * 0.78, h * 0.78, r * 0.65);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = isLarge ? 1.5 : 1.0;
      ctx.stroke();

      // Glossy diagonal crystal glint
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.16, y + h * 0.08);
      ctx.lineTo(x + w * 0.58, y + h * 0.08);
      ctx.lineTo(x + w * 0.18, y + h * 0.52);
      ctx.closePath();
      ctx.fill();

      // Large clear ice gets subtle internal diamond fracture lines
      if (isLarge) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-w * 0.22, -h * 0.12);
        ctx.lineTo(w * 0.08, h * 0.04);
        ctx.lineTo(w * 0.25, -h * 0.18);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(180, 225, 245, 0.32)';
        ctx.beginPath();
        ctx.moveTo(-w * 0.08, h * 0.22);
        ctx.lineTo(w * 0.16, h * 0.08);
        ctx.stroke();
      } else if (hash(seed) > 0.4) {
        ctx.fillStyle = 'rgba(255, 246, 220, 0.28)';
        ctx.beginPath();
        ctx.arc(x + w * 0.76, y + h * 0.24, Math.max(1.5, w * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp specular outer edge
      roundRectPath(ctx, x, y, w, h, r);
      ctx.strokeStyle = isLarge ? 'rgba(240, 252, 255, 0.76)' : 'rgba(235, 250, 255, 0.64)';
      ctx.lineWidth = isLarge ? 1.8 : 1.25;
      ctx.stroke();
    }

    _drawCrushedShard(ctx, rx, ry, idx, seed) {
      const verts = 5 + (idx % 2);
      ctx.beginPath();
      for (let v = 0; v < verts; v++) {
        const ang = (v / verts) * Math.PI * 2;
        const radMul = 0.72 + hash(seed * 7 + v * 3.1) * 0.46;
        const px = Math.cos(ang) * rx * radMul;
        const py = Math.sin(ang) * ry * radMul;
        if (v === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const g = ctx.createLinearGradient(-rx, -ry, rx, ry);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.66)');
      g.addColorStop(0.45, 'rgba(202, 236, 248, 0.34)');
      g.addColorStop(1, 'rgba(165, 214, 236, 0.46)');
      ctx.fillStyle = g;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    _drawBarspoon(ctx, geom, metrics, insideLiquidOnly) {
      const p = this.physics;
      const anim = p.stirAnim;
      if (!anim.active) return;

      const prog = anim.progress;
      // Smooth dip in & pull out
      let dip = 1;
      if (prog < 0.14) dip = easeOutCubic(prog / 0.14);
      else if (prog > 0.86) dip = 1 - easeOutCubic((prog - 0.86) / 0.14);

      const theta = prog * Math.PI * 10;
      const orbitR = geom.innerWidthAt(metrics.surfY) * 0.50;
      const spoonX = geom.cx + Math.cos(theta) * orbitR;
      const tipDepth = lerp(geom.rimY - 12, geom.innerBottomY - 18, dip);
      const spoonY = tipDepth + Math.sin(theta) * 5;
      const topX = geom.cx - Math.cos(theta) * 10;
      const topY = geom.rimY - 94 * (1 - (1 - dip) * 0.35);

      ctx.save();
      if (!insideLiquidOnly) {
        // Faint swirling motion arcs at rim mouth
        ctx.strokeStyle = 'rgba(255, 224, 152, 0.34)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(geom.cx, Math.max(geom.rimY + 4, metrics.surfY), orbitR * 1.12, 6.5, 0, theta - 1.4, theta + 0.1);
        ctx.stroke();
      }

      // Upper dry shaft clipped cleanly at meniscus so submerged spoon appears underwater
      ctx.save();
      if (!insideLiquidOnly) {
        const cutY = Math.max(geom.rimY + 2, metrics.surfY + 2);
        ctx.beginPath();
        ctx.rect(0, 0, this.cssWidth, cutY);
        ctx.clip();
      }

      // Twisted copper/brass shaft
      const shaftGrad = ctx.createLinearGradient(topX - 3, topY, spoonX + 3, spoonY);
      shaftGrad.addColorStop(0, '#f2cc88');
      shaftGrad.addColorStop(0.5, '#c87d3c');
      shaftGrad.addColorStop(1, '#e8b674');

      ctx.strokeStyle = shaftGrad;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.lineTo(spoonX, spoonY);
      ctx.stroke();

      // Twisted spiral glints along shaft
      const segs = 12;
      ctx.strokeStyle = 'rgba(255, 246, 220, 0.72)';
      ctx.lineWidth = 1.3;
      for (let i = 1; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 0.45) / segs;
        ctx.beginPath();
        ctx.moveTo(lerp(topX, spoonX, u0) - 1.8, lerp(topY, spoonY, u0));
        ctx.lineTo(lerp(topX, spoonX, u1) + 1.8, lerp(topY, spoonY, u1));
        ctx.stroke();
      }

      // Teardrop finial at top handle
      ctx.fillStyle = '#e0a960';
      ctx.beginPath();
      ctx.ellipse(topX, topY - 4, 4.2, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 248, 228, 0.78)';
      ctx.beginPath();
      ctx.arc(topX - 1.2, topY - 5.5, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Concave spoon bowl at tip
      if (insideLiquidOnly) {
        ctx.fillStyle = 'rgba(232, 168, 102, 0.72)';
        ctx.beginPath();
        ctx.ellipse(spoonX, spoonY + 4, 8.5, 5.2, Math.sin(theta) * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.65)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    _drawGlassForeground(ctx, geom, metrics) {
      const p = this.physics;
      const { cx, rimY, innerBottomY, baseThickness, widthAt, stemHeight, topHalfW, bottomHalfW } = geom;
      const bowlBottom = stemHeight > 0 ? innerBottomY + baseThickness * 0.45 + 8 : innerBottomY + baseThickness + 3;

      ctx.save();
      // 1. Thick crystal glass bottom slab reflection
      const baseTopY = innerBottomY;
      const bGrad = ctx.createLinearGradient(cx - bottomHalfW, baseTopY, cx + bottomHalfW, bowlBottom);
      bGrad.addColorStop(0, 'rgba(218, 236, 244, 0.44)');
      bGrad.addColorStop(0.28, 'rgba(255, 250, 236, 0.56)');
      bGrad.addColorStop(0.5, 'rgba(130, 152, 168, 0.22)');
      bGrad.addColorStop(0.76, 'rgba(255, 228, 174, 0.48)');
      bGrad.addColorStop(1, 'rgba(190, 212, 226, 0.42)');

      ctx.beginPath();
      if (stemHeight > 0) {
        ctx.moveTo(cx - geom.innerWidthAt(innerBottomY), innerBottomY);
        ctx.lineTo(cx + geom.innerWidthAt(innerBottomY), innerBottomY);
        ctx.quadraticCurveTo(cx + bottomHalfW * 0.78, bowlBottom, cx, bowlBottom + 2);
        ctx.quadraticCurveTo(cx - bottomHalfW * 0.78, bowlBottom, cx - geom.innerWidthAt(innerBottomY), innerBottomY);
      } else {
        ctx.moveTo(cx - bottomHalfW, innerBottomY);
        ctx.lineTo(cx + bottomHalfW, innerBottomY);
        ctx.lineTo(cx + bottomHalfW * 0.96, bowlBottom - 3);
        ctx.quadraticCurveTo(cx + bottomHalfW * 0.88, bowlBottom + 1, cx + bottomHalfW * 0.72, bowlBottom + 1);
        ctx.lineTo(cx - bottomHalfW * 0.72, bowlBottom + 1);
        ctx.quadraticCurveTo(cx - bottomHalfW * 0.88, bowlBottom + 1, cx - bottomHalfW * 0.96, bowlBottom - 3);
      }
      ctx.closePath();
      ctx.fillStyle = bGrad;
      ctx.fill();

      // Cocktail color caustic reflected through the thick glass base
      if (metrics.hasLiquid) {
        const c = p.blendedColor;
        const cGrad = ctx.createRadialGradient(cx, lerp(baseTopY, bowlBottom, 0.45), 3, cx, lerp(baseTopY, bowlBottom, 0.45), bottomHalfW * 0.85);
        cGrad.addColorStop(0, rgbaStr(shiftRgb(c, 42), 0.52));
        cGrad.addColorStop(0.6, rgbaStr(c, 0.24));
        cGrad.addColorStop(1, rgbaStr(c, 0));
        ctx.fillStyle = cGrad;
        ctx.fillRect(cx - bottomHalfW, baseTopY - 1, bottomHalfW * 2, bowlBottom - baseTopY + 3);
      }

      // 2. Frost / condensation sheen & droplets when chilled
      if (p.frost > 0.15) {
        const fStrength = clamp((p.frost - 0.15) / 0.85, 0, 1);
        ctx.save();
        this._buildGlassOuterPath(ctx, geom);
        ctx.clip();

        const frostGrad = ctx.createLinearGradient(0, innerBottomY, 0, rimY);
        frostGrad.addColorStop(0, `rgba(232, 246, 255, ${(fStrength * 0.26).toFixed(3)})`);
        frostGrad.addColorStop(0.55, `rgba(225, 242, 252, ${(fStrength * 0.18).toFixed(3)})`);
        frostGrad.addColorStop(1, `rgba(235, 248, 255, ${(fStrength * 0.04).toFixed(3)})`);
        ctx.fillStyle = frostGrad;
        ctx.fillRect(cx - topHalfW - 4, rimY - 2, (topHalfW + 4) * 2, geom.bowlHeight + baseThickness + 14);

        for (let i = 0; i < this._frostDrops.length; i++) {
          const d = this._frostDrops[i];
          const dy = lerp(rimY + 12, innerBottomY - 4, d.ny);
          const dx = cx + d.nx * (widthAt(dy) - 3);
          const alpha = fStrength * 0.65;
          if (d.streak > 0) {
            ctx.strokeStyle = `rgba(238, 250, 255, ${(alpha * 0.45).toFixed(3)})`;
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(dx, dy);
            ctx.lineTo(dx, Math.min(innerBottomY, dy + d.streak));
            ctx.stroke();
          }
          ctx.fillStyle = `rgba(244, 252, 255, ${(alpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(dx, dy, d.r * (0.7 + fStrength * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Outer glass silhouette stroke
      this._buildGlassOuterPath(ctx, geom);
      ctx.strokeStyle = 'rgba(245, 248, 252, 0.42)';
      ctx.lineWidth = 1.65;
      ctx.stroke();

      // 4. Crisp specular vertical left cool-white & right warm-amber glass highlights
      const steps = geom.glassType === 'coupe' ? 18 : 2;
      ctx.lineCap = 'round';

      // Left bright cool highlight ribbon
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const y = lerp(rimY + 7, innerBottomY - 6, i / steps);
        const hx = cx - widthAt(y) * 0.78;
        if (i === 0) ctx.moveTo(hx, y);
        else ctx.lineTo(hx, y);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.40)';
      ctx.lineWidth = geom.glassType === 'coupe' ? 4.2 : 5.5;
      ctx.stroke();

      // Secondary crisp razor highlight
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const y = lerp(rimY + 10, innerBottomY - 8, i / steps);
        const hx = cx - widthAt(y) * 0.84;
        if (i === 0) ctx.moveTo(hx, y);
        else ctx.lineTo(hx, y);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Right warm brass lamp highlight
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const y = lerp(rimY + 9, innerBottomY - 8, i / steps);
        const hx = cx + widthAt(y) * 0.82;
        if (i === 0) ctx.moveTo(hx, y);
        else ctx.lineTo(hx, y);
      }
      ctx.strokeStyle = 'rgba(255, 214, 146, 0.42)';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Foreground bright rim lip ellipse (front half)
      ctx.strokeStyle = 'rgba(255, 250, 236, 0.64)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(cx, rimY + 0.6, topHalfW - 0.5, metrics.rimEllipseRy * 0.56, 0, 0, Math.PI);
      ctx.stroke();

      // Engraved base line reflection
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - bottomHalfW * 0.66, innerBottomY + 2);
      ctx.lineTo(cx + bottomHalfW * 0.66, innerBottomY + 2);
      ctx.stroke();

      // 5. Calibrated ml tick marks & live volume indicator pill
      this._drawTickMarksAndPill(ctx, geom, metrics);
      ctx.restore();
    }

    _drawTickMarksAndPill(ctx, geom, metrics) {
      const p = this.physics;
      const ticks = geom.spec.ticks || [];
      const { cx, rimY, innerBottomY, widthAt } = geom;

      ctx.save();
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Consolas, "Courier New", monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      for (let i = 0; i < ticks.length; i++) {
        const ml = ticks[i];
        const ty = geom.fillYForMl(ml);
        if (ty < rimY + 1 || ty > innerBottomY - 2) continue;

        const rightWallX = cx + widthAt(ty);
        const reached = p.totalLiquid + 0.5 >= ml;
        const tickLen = ml % 100 === 0 || i === ticks.length - 1 ? 10 : 7;

        ctx.strokeStyle = reached
          ? 'rgba(255, 214, 128, 0.88)'
          : 'rgba(232, 198, 134, 0.44)';
        ctx.lineWidth = reached ? 1.5 : 1.0;
        ctx.beginPath();
        ctx.moveTo(rightWallX - tickLen - 1.5, ty);
        ctx.lineTo(rightWallX - 1.5, ty);
        ctx.stroke();

        // Subtle golden engraved ml numeral just outside the right glass wall
        ctx.fillStyle = reached
          ? 'rgba(255, 224, 152, 0.92)'
          : 'rgba(220, 186, 124, 0.52)';
        ctx.fillText(String(ml), rightWallX + 5, ty);
      }

      // Live current volume indicator pill placed cleanly PAST the tick numeral column
      if (p.totalLiquid > 0.25) {
        const isFull = p.totalLiquid >= p.maxCapacity - 0.5;
        const hasIce = p.iceType !== 'none' && p.iceDisplacementMl > 0;
        const pillY = clamp(metrics.surfY, rimY + 14, innerBottomY - 14);
        const rightWallX = cx + widthAt(pillY);
        const mlVal = Math.round(p.totalLiquid);
        const label = isFull ? `${mlVal} ml 满!` : `${mlVal} ml`;
        const subLabel = !isFull && hasIce ? '纯液·含冰' : '';

        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.font = '600 9px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
        const sw = subLabel ? ctx.measureText(subLabel).width : 0;

        const pillW = Math.max(tw, sw) + 16;
        const pillH = subLabel ? 31 : 22;
        const tickClearX = rightWallX + 36; // clear gap past 3-digit tick labels (~rightWallX + 5..25)
        const maxPillX = this.cssWidth - pillW - 10;
        const px = Math.min(tickClearX, maxPillX);
        const py = clamp(pillY - pillH * 0.5, 12, this.cssHeight - pillH - 10);
        const ptrY = clamp(pillY, py + 7, py + pillH - 7);

        // Crisp mini pointer chevron right beside the pill (never crosses tick numbers!)
        if (px >= rightWallX + 30) {
          ctx.fillStyle = isFull ? '#ff9170' : '#d4a654';
          ctx.beginPath();
          ctx.moveTo(px - 6, ptrY);
          ctx.lineTo(px, ptrY - 4);
          ctx.lineTo(px, ptrY + 4);
          ctx.closePath();
          ctx.fill();
        }

        roundRectPath(ctx, px, py, pillW, pillH, 10);
        ctx.fillStyle = isFull ? 'rgba(138, 28, 24, 0.94)' : 'rgba(24, 15, 9, 0.92)';
        ctx.fill();
        ctx.strokeStyle = isFull ? '#ff9170' : '#d4a654';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (subLabel) {
          ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx.fillStyle = '#f7e1b0';
          ctx.fillText(label, px + pillW * 0.5, py + 11);
          ctx.font = '600 9px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx.fillStyle = 'rgba(190, 224, 238, 0.88)';
          ctx.fillText(subLabel, px + pillW * 0.5, py + 23);
        } else {
          ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
          ctx.fillStyle = isFull ? '#fff0d6' : '#f7e1b0';
          ctx.fillText(label, px + pillW * 0.5, py + pillH * 0.5 + 0.5);
        }
      }

      ctx.restore();
    }

    _drawSaltRim(ctx, geom, metrics) {
      if (!this.physics.garnishes.includes('saltRim')) return;
      const animT = this.physics.garnishDropAnim.saltRim !== undefined
        ? easeOutCubic(this.physics.garnishDropAnim.saltRim)
        : 1;
      const { cx, rimY, topHalfW } = geom;
      const rx = topHalfW;
      const ry = metrics.rimEllipseRy * 0.56;
      const t = this.physics.time;

      ctx.save();
      ctx.globalAlpha = animT;

      // Soft frosted band hugging the rim
      ctx.strokeStyle = 'rgba(246, 244, 238, 0.82)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.ellipse(cx, rimY + 0.5, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Sparkling deterministic salt crystal facets
      for (let i = 0; i < this._saltCrystals.length; i++) {
        const sc = this._saltCrystals[i];
        const ang = sc.t * Math.PI * 2;
        const sx = cx + Math.cos(ang) * rx;
        const sy = rimY + 0.5 + Math.sin(ang) * ry + sc.dy;
        const twinkle = 0.72 + Math.sin(t * 3.8 + sc.twinklePhase) * 0.28;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sc.rot);
        ctx.fillStyle = sc.back
          ? `rgba(225, 222, 214, ${(0.82 * twinkle).toFixed(3)})`
          : `rgba(255, 255, 255, ${(0.96 * twinkle).toFixed(3)})`;
        ctx.fillRect(-sc.r, -sc.r, sc.r * 2, sc.r * 2);
        ctx.restore();
      }
      ctx.restore();
    }

    _drawGarnishes(ctx, geom, metrics) {
      const garnishes = this.physics.garnishes;
      if (!garnishes || garnishes.length === 0) return;

      // Draw back-mounted pieces cleanly first, then rim-front pieces
      if (garnishes.includes('mint')) this._drawMintGarnish(ctx, geom, metrics);
      if (garnishes.includes('olive')) this._drawOliveGarnish(ctx, geom, metrics);
      if (garnishes.includes('cherry')) this._drawCherryGarnish(ctx, geom, metrics);
      if (garnishes.includes('orangePeel')) this._drawOrangePeelGarnish(ctx, geom, metrics);
      if (garnishes.includes('lime')) this._drawLimeGarnish(ctx, geom, metrics);
    }

    _garnishBounce(id) {
      const raw = this.physics.garnishDropAnim[id];
      if (raw === undefined) return { scale: 1, dy: 0 };
      const p = clamp(raw, 0, 1);
      const scale = Math.max(0.1, easeOutBack(p));
      const dy = (1 - easeOutCubic(p)) * -28;
      return { scale, dy };
    }

    _drawLimeGarnish(ctx, geom) {
      const b = this._garnishBounce('lime');
      const x = geom.cx + geom.topHalfW * 0.88;
      const y = geom.rimY + b.dy - 2;
      const r = clamp(geom.topHalfW * 0.42, 22, 34);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.55);
      ctx.scale(b.scale, b.scale);

      // Soft contact shadow on rim
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(1, 3, r, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();

      // Outer emerald lime rind
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#3f8f28';
      ctx.fill();

      // Cream pith inner ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = '#e8f4cf';
      ctx.fill();

      // Segmented translucent green pulp wedges
      const segs = 5;
      for (let i = 0; i < segs; i++) {
        const a0 = Math.PI + (i / segs) * Math.PI + 0.05;
        const a1 = Math.PI + ((i + 1) / segs) * Math.PI - 0.05;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r * 0.76, a0, a1);
        ctx.closePath();
        const pg = ctx.createRadialGradient(0, -r * 0.2, 2, 0, 0, r * 0.76);
        pg.addColorStop(0, '#c6f07a');
        pg.addColorStop(1, '#5ec23d');
        ctx.fillStyle = pg;
        ctx.fill();
      }

      // Glossy highlight arc
      ctx.strokeStyle = 'rgba(255, 255, 240, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, Math.PI * 1.15, Math.PI * 1.55);
      ctx.stroke();

      // Outer peel edge shading
      ctx.strokeStyle = '#296318';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    _drawMintGarnish(ctx, geom) {
      const b = this._garnishBounce('mint');
      const x = geom.cx - geom.topHalfW * 0.34;
      const y = geom.rimY + 13 + b.dy;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(b.scale, b.scale);

      // Subtle darker lower stem tucked naturally down into the rim & ice
      ctx.strokeStyle = 'rgba(28, 86, 46, 0.78)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(3, 24);
      ctx.quadraticCurveTo(0, 6, -3, -4);
      ctx.stroke();

      // Upper fresh green stem above rim
      ctx.strokeStyle = '#33944e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.quadraticCurveTo(-5, -10, -7, -20);
      ctx.stroke();

      const leaves = [
        { tx: -18, ty: 0, rot: -1.18, len: 24, w: 12, shade: '#247f45' },
        { tx: 10, ty: -2, rot: 0.74, len: 23, w: 11.5, shade: '#29914e' },
        { tx: -2, ty: -7, rot: -0.26, len: 26, w: 12.5, shade: '#31a85b' },
        { tx: -15, ty: -12, rot: -0.84, len: 19, w: 9.5, shade: '#3cbf6a' },
        { tx: 4, ty: -14, rot: 0.34, len: 17, w: 8.5, shade: '#4cd17b' },
      ];

      leaves.forEach((lf) => {
        ctx.save();
        ctx.translate(lf.tx * 0.24, lf.ty * 0.55);
        ctx.rotate(lf.rot);
        const lg = ctx.createLinearGradient(0, 0, 0, -lf.len);
        lg.addColorStop(0, lf.shade);
        lg.addColorStop(1, '#7de69e');

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-lf.w, -lf.len * 0.3, -lf.w * 0.85, -lf.len * 0.82, 0, -lf.len);
        ctx.bezierCurveTo(lf.w * 0.85, -lf.len * 0.82, lf.w, -lf.len * 0.3, 0, 0);
        ctx.closePath();
        ctx.fillStyle = lg;
        ctx.fill();

        ctx.strokeStyle = 'rgba(20, 82, 42, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Central midrib & delicate leaf veins
        ctx.strokeStyle = 'rgba(218, 255, 224, 0.6)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(0, -1);
        ctx.lineTo(0, -lf.len * 0.88);
        for (let v = 1; v <= 3; v++) {
          const vy = -lf.len * (0.22 * v);
          ctx.moveTo(0, vy);
          ctx.lineTo(-lf.w * 0.45, vy - 3);
          ctx.moveTo(0, vy);
          ctx.lineTo(lf.w * 0.45, vy - 3);
        }
        ctx.stroke();
        ctx.restore();
      });

      ctx.restore();
    }

    _drawOrangePeelGarnish(ctx, geom) {
      const b = this._garnishBounce('orangePeel');
      const x = geom.cx - geom.topHalfW * 0.88;
      const y = geom.rimY + 2 + b.dy;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(b.scale, b.scale);

      // Soft cast shadow behind curl
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.30)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(10, 4);
      ctx.bezierCurveTo(0, -24, -22, -16, -16, 12);
      ctx.bezierCurveTo(-12, 30, 8, 26, 2, 42);
      ctx.stroke();

      // Pith underside edge
      ctx.strokeStyle = '#ffd59a';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(10, 2);
      ctx.bezierCurveTo(0, -26, -22, -18, -16, 10);
      ctx.bezierCurveTo(-12, 28, 8, 24, 2, 40);
      ctx.stroke();

      // Glossy twisted amber peel body
      const og = ctx.createLinearGradient(-18, -18, 12, 40);
      og.addColorStop(0, '#ffb443');
      og.addColorStop(0.5, '#eb7414');
      og.addColorStop(1, '#c44c0c');
      ctx.strokeStyle = og;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(10, 0.5);
      ctx.bezierCurveTo(0, -27.5, -22, -19.5, -16, 8.5);
      ctx.bezierCurveTo(-12, 26.5, 8, 22.5, 2, 38.5);
      ctx.stroke();

      // Citrus oil specular sheen
      ctx.strokeStyle = 'rgba(255, 244, 200, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(6, -3);
      ctx.bezierCurveTo(-2, -23, -18, -16, -14, 7);
      ctx.stroke();
      ctx.restore();
    }

    _drawCherryGarnish(ctx, geom) {
      const b = this._garnishBounce('cherry');
      const px = geom.cx + geom.topHalfW * 0.28;
      const py = geom.rimY - 12 + b.dy;

      ctx.save();
      ctx.translate(px, py);
      ctx.scale(b.scale, b.scale);

      // Angled brass cocktail pick entering bowl
      ctx.strokeStyle = '#e0b35e';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, 34);
      ctx.lineTo(14, -22);
      ctx.stroke();

      // Ornate gold ring finial
      ctx.fillStyle = '#f2ce82';
      ctx.beginPath();
      ctx.arc(14, -22, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a5d1c';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Deep glossy maraschino cherry
      const cg = ctx.createRadialGradient(-3, -4, 1.5, 0, 0, 11);
      cg.addColorStop(0, '#ff6a85');
      cg.addColorStop(0.38, '#c81d38');
      cg.addColorStop(1, '#580818');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();

      // Curved cherry stem
      ctx.strokeStyle = '#8a2335';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2, -8);
      ctx.quadraticCurveTo(10, -24, 24, -18);
      ctx.stroke();

      // Crisp specular highlight
      ctx.fillStyle = 'rgba(255, 240, 244, 0.85)';
      ctx.beginPath();
      ctx.ellipse(-3.5, -3.5, 3.1, 1.8, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawOliveGarnish(ctx, geom) {
      const b = this._garnishBounce('olive');
      const ox = geom.cx - geom.topHalfW * 0.14;
      const oy = geom.rimY - 10 + b.dy;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(b.scale, b.scale);

      // Angled brass pick
      ctx.strokeStyle = '#e0b35e';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, 36);
      ctx.lineTo(-14, -24);
      ctx.stroke();

      ctx.fillStyle = '#f2ce82';
      ctx.beginPath();
      ctx.arc(-14, -24, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a5d1c';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Plump green olive
      ctx.save();
      ctx.rotate(-0.48);
      const og = ctx.createRadialGradient(-3, -3, 1.5, 0, 0, 12);
      og.addColorStop(0, '#c2d46e');
      og.addColorStop(0.55, '#7c9132');
      og.addColorStop(1, '#445218');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Red pimento stuffing dot
      ctx.fillStyle = '#d93838';
      ctx.beginPath();
      ctx.ellipse(5.5, 0.5, 3.3, 2.7, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8b80';
      ctx.beginPath();
      ctx.arc(4.8, -0.3, 1.0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy sheen highlight
      ctx.fillStyle = 'rgba(255, 255, 224, 0.56)';
      ctx.beginPath();
      ctx.ellipse(-3.5, -3.2, 3.8, 1.6, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    _drawSplashes(ctx, geom) {
      const splashes = this.physics.splashes;
      if (!splashes || splashes.length === 0) return;

      ctx.save();
      // Keep splashes neatly near the glass mouth
      ctx.beginPath();
      ctx.rect(
        geom.cx - geom.topHalfW - 28,
        Math.max(12, geom.rimY - 58),
        (geom.topHalfW + 28) * 2,
        geom.innerBottomY - Math.max(12, geom.rimY - 58)
      );
      ctx.clip();

      for (let i = 0; i < splashes.length; i++) {
        const s = splashes[i];
        const lifeT = clamp(1 - s.life / Math.max(0.01, s.maxLife), 0, 1);
        ctx.fillStyle = rgbaStr(shiftRgb(s.color, 30), lifeT * 0.85);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.6 + lifeT * 0.5), 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${(lifeT * 0.65).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x - s.r * 0.28, s.y - s.r * 0.28, Math.max(0.5, s.r * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawOverflowDrips(ctx, geom) {
      const p = this.physics;
      if (!p.isOverflowing) return;

      const c = enrichLiquidColor(p.blendedColor);
      const startY = geom.rimY + 2;
      const endY = geom.stemHeight > 0 ? geom.innerBottomY + 8 : geom.baseY - 4;
      const drips = [
        { side: 1, speed: 0.95, phase: 0.12 },
        { side: -1, speed: 0.78, phase: 0.48 },
        { side: 1, speed: 0.66, phase: 0.76 },
      ];

      ctx.save();
      for (let i = 0; i < drips.length; i++) {
        const d = drips[i];
        const u = (p.time * d.speed + d.phase) % 1;
        const dy = lerp(startY, endY, u);
        const wallY = clamp(dy, geom.rimY, geom.innerBottomY);
        const dx = geom.cx + d.side * (geom.widthAt(wallY) + 1.5);
        const fade = u < 0.85 ? 0.82 : (1 - u) / 0.15 * 0.82;

        // Thin wet trickle trail following glass contour downward
        ctx.strokeStyle = rgbaStr(shiftRgb(c, 22), fade * 0.46);
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const trailTop = Math.max(startY, dy - 26);
        const topWallY = clamp(trailTop, geom.rimY, geom.innerBottomY);
        ctx.moveTo(geom.cx + d.side * (geom.widthAt(topWallY) + 1.5), trailTop);
        ctx.lineTo(dx, dy);
        ctx.stroke();

        // Glossy sliding droplet head
        ctx.fillStyle = rgbaStr(shiftRgb(c, 32), fade);
        ctx.beginPath();
        ctx.ellipse(dx, dy + 1, 2.7, 4.1, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${(fade * 0.75).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(dx - 0.8, dy - 0.5, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawShakerOverlay(ctx, geom) {
      const anim = this.physics.shakeAnim;
      if (!anim.active) return;

      const prog = anim.progress;
      const shakePower = Math.sin(prog * Math.PI);
      const { cx } = geom;
      const midY = (geom.rimY + geom.baseY) * 0.5 - 6;

      // Iconic standalone 3-piece Cobbler Shaker proportions (independent of coupe cone!)
      const totalH = clamp(this.cssHeight * 0.52, 186, 238);
      const tinH = totalH * 0.62;
      const shoulderH = totalH * 0.23;
      const capH = totalH * 0.15;

      const maxHalfW = clamp(totalH * 0.23, 42, 56);
      const botHalfW = maxHalfW * 0.68;
      const neckHalfW = maxHalfW * 0.44;
      const capHalfW = maxHalfW * 0.40;

      const seamY = midY - tinH * 0.34;
      const tinBotY = seamY + tinH;
      const shoulderTopY = seamY - shoulderH;
      const capTopY = shoulderTopY - capH;

      ctx.save();

      // Dynamic angled motion speed lines flanking the shaker
      if (shakePower > 0.16) {
        ctx.strokeStyle = `rgba(235, 248, 255, ${(shakePower * 0.46).toFixed(3)})`;
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        [-1, 1].forEach((side) => {
          for (let k = 0; k < 3; k++) {
            const dy = midY + (k - 1) * 46;
            const xOff = side * (maxHalfW + 18 + k * 7);
            ctx.beginPath();
            ctx.moveTo(cx + xOff - side * 4, dy - 18);
            ctx.quadraticCurveTo(cx + xOff + side * 12, dy, cx + xOff - side * 4, dy + 18);
            ctx.stroke();
          }
        });
      }

      // Chilled frost mist clouds radiating around shaker
      for (let i = 0; i < this._mistPuffs.length; i++) {
        const mp = this._mistPuffs[i];
        const a = mp.ang + this.physics.time * mp.speed * 0.5;
        const px = cx + Math.cos(a) * maxHalfW * mp.dist * 1.25;
        const py = midY + Math.sin(a) * totalH * 0.44;
        const mg = ctx.createRadialGradient(px, py, 2, px, py, mp.r);
        mg.addColorStop(0, `rgba(225, 246, 255, ${(shakePower * 0.22).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(225, 246, 255, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(px, py, mp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Brushed stainless-steel metallic gradient (warm pendant lamp reflection on right)
      const steelGrad = ctx.createLinearGradient(cx - maxHalfW, 0, cx + maxHalfW, 0);
      steelGrad.addColorStop(0, '#4f575f');
      steelGrad.addColorStop(0.14, '#c4cfd8');
      steelGrad.addColorStop(0.28, '#f8fafc');
      steelGrad.addColorStop(0.46, '#849099');
      steelGrad.addColorStop(0.68, '#b8c0c4');
      steelGrad.addColorStop(0.84, '#f0d7a4');
      steelGrad.addColorStop(1, '#3e464e');

      // 1. Flat-bottomed tapered lower tin
      ctx.beginPath();
      ctx.moveTo(cx - maxHalfW, seamY);
      ctx.lineTo(cx - botHalfW, tinBotY);
      ctx.quadraticCurveTo(cx, tinBotY + 7, cx + botHalfW, tinBotY);
      ctx.lineTo(cx + maxHalfW, seamY);
      ctx.closePath();
      ctx.fillStyle = steelGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(22, 28, 34, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Subtle flat foot ring reflection
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - botHalfW * 0.85, tinBotY - 1);
      ctx.quadraticCurveTo(cx, tinBotY + 5, cx + botHalfW * 0.85, tinBotY - 1);
      ctx.stroke();

      // 2. Domed shoulder strainer section
      ctx.beginPath();
      ctx.moveTo(cx - maxHalfW - 2, seamY);
      ctx.bezierCurveTo(cx - maxHalfW - 2, seamY - shoulderH * 0.68, cx - neckHalfW - 2, shoulderTopY + 8, cx - neckHalfW, shoulderTopY);
      ctx.lineTo(cx + neckHalfW, shoulderTopY);
      ctx.bezierCurveTo(cx + neckHalfW + 2, shoulderTopY + 8, cx + maxHalfW + 2, seamY - shoulderH * 0.68, cx + maxHalfW + 2, seamY);
      ctx.closePath();
      ctx.fillStyle = steelGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(22, 28, 34, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 3. Ribbed center collar seam (signature 3-piece Cobbler detail)
      const collarGrad = ctx.createLinearGradient(cx - maxHalfW - 3, seamY, cx + maxHalfW + 3, seamY);
      collarGrad.addColorStop(0, '#3e464e');
      collarGrad.addColorStop(0.28, '#eef3f7');
      collarGrad.addColorStop(0.55, '#6b757e');
      collarGrad.addColorStop(0.84, '#ebd2a0');
      collarGrad.addColorStop(1, '#343b42');
      roundRectPath(ctx, cx - maxHalfW - 3, seamY - 5, (maxHalfW + 3) * 2, 10, 4);
      ctx.fillStyle = collarGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - maxHalfW - 2, seamY);
      ctx.lineTo(cx + maxHalfW + 2, seamY);
      ctx.stroke();

      // 4. Small rounded top cap
      ctx.beginPath();
      ctx.moveTo(cx - capHalfW, shoulderTopY + 1);
      ctx.lineTo(cx - capHalfW, capTopY + 10);
      ctx.quadraticCurveTo(cx - capHalfW, capTopY - 2, cx, capTopY - 2);
      ctx.quadraticCurveTo(cx + capHalfW, capTopY - 2, cx + capHalfW, capTopY + 10);
      ctx.lineTo(cx + capHalfW, shoulderTopY + 1);
      ctx.closePath();
      ctx.fillStyle = steelGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(22, 28, 34, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Cap seam lip ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - neckHalfW - 1, shoulderTopY);
      ctx.lineTo(cx + neckHalfW + 1, shoulderTopY);
      ctx.stroke();

      // Brushed horizontal micro-grain lines across tin
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let row = 0; row < 10; row++) {
        const ry = lerp(seamY + 14, tinBotY - 14, row / 9);
        const rw = lerp(maxHalfW, botHalfW, (ry - seamY) / tinH) * 0.88;
        ctx.beginPath();
        ctx.moveTo(cx - rw, ry);
        ctx.lineTo(cx + rw, ry);
        ctx.stroke();
      }

      // Cool icy frost condensation tint across lower tin
      const frostGrad = ctx.createLinearGradient(0, seamY, 0, tinBotY);
      frostGrad.addColorStop(0, `rgba(222, 244, 255, ${(shakePower * 0.08).toFixed(3)})`);
      frostGrad.addColorStop(0.5, `rgba(218, 242, 255, ${(shakePower * 0.22).toFixed(3)})`);
      frostGrad.addColorStop(1, `rgba(228, 248, 255, ${(shakePower * 0.28).toFixed(3)})`);
      ctx.fillStyle = frostGrad;
      ctx.beginPath();
      ctx.moveTo(cx - maxHalfW + 2, seamY + 5);
      ctx.lineTo(cx - botHalfW + 2, tinBotY);
      ctx.quadraticCurveTo(cx, tinBotY + 6, cx + botHalfW - 2, tinBotY);
      ctx.lineTo(cx + maxHalfW - 2, seamY + 5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawPouringBottleAndStream(ctx, geom, metrics) {
      const p = this.physics;
      const INGREDIENTS = BAR_DATA.INGREDIENTS || {};

      if (p.activePour) {
        this._lastPourId = p.activePour.ingredientId;
        this._lastPourFlow = p.activePour.flowRate;
        this._bottleVis = easeOutCubic(p.activePour.bottleProgress);
      } else if (p.streamAlpha > 0.02) {
        this._bottleVis = clamp(p.streamAlpha, 0, 1);
      } else {
        this._bottleVis = 0;
        return;
      }

      const ing = INGREDIENTS[this._lastPourId];
      if (!ing) return;

      const vis = this._bottleVis;
      const streamA = p.streamAlpha;
      const targetX = geom.cx - geom.innerWidthAt(metrics.surfY) * 0.08;
      const streamEndY = clamp(metrics.surfY, geom.rimY + 3, geom.innerBottomY - 2);

      // Bottle local geometry: spout tip at (0, 0), body extends along +Y,
      // tilted ~98° so neck angles cleanly down-right while keeping ENTIRE bottle inside viewport (y >= 12)!
      const tiltAngle = lerp(0.75, 1.72, vis); // radians (~43° -> ~98.5°)
      let bottleScale = clamp(Math.min(geom.topHalfW / 86, (this.cssHeight * 0.24) / 100), 0.66, 0.94);

      const sinT = Math.sin(tiltAngle);
      const negCosT = Math.max(0, -Math.cos(tiltAngle));
      const maxLeftScale = Math.max(0.45, (geom.cx - 20) / (24 * negCosT + 158 * sinT));
      bottleScale = Math.min(bottleScale, maxLeftScale);

      const topExtent = (24 * sinT + 158 * negCosT) * bottleScale;
      const leftExtent = (24 * negCosT + 158 * sinT) * bottleScale;

      const baseSpoutX = Math.max(leftExtent + 14, geom.cx - geom.topHalfW * 0.26);
      const baseSpoutY = Math.max(topExtent + 16, geom.rimY - 34);
      const spoutX = Math.max(leftExtent + 8, lerp(baseSpoutX - 24, baseSpoutX, vis));
      const spoutY = Math.max(topExtent + 12, lerp(baseSpoutY - 18, baseSpoutY, vis));

      // 1. Curved quadratic parabolic liquid stream drawn behind spout lip
      if (streamA > 0.02 && (p.activePour ? p.activePour.bottleProgress > 0.25 : true)) {
        const thickness = clamp(2.6 + (this._lastPourFlow || 30) * 0.095, 3.0, 9.2);
        const ctrlX = lerp(spoutX, targetX, 0.72);
        const ctrlY = lerp(spoutY, streamEndY, 0.14);

        ctx.save();
        ctx.globalAlpha = clamp(streamA, 0, 1);

        // Outer translucent stream gradient body
        const sColor = [ing.rgba[0], ing.rgba[1], ing.rgba[2], clamp(Math.max(ing.rgba[3], 0.56), 0.52, 0.94)];
        const stGrad = ctx.createLinearGradient(spoutX, spoutY, targetX, streamEndY);
        stGrad.addColorStop(0, rgbaStr(shiftRgb(sColor, 36)));
        stGrad.addColorStop(0.5, rgbaStr(sColor));
        stGrad.addColorStop(1, rgbaStr(shiftRgb(sColor, 18), Math.min(0.95, sColor[3] + 0.12)));

        // Tapered stream ribbon polygon along the quadratic curve
        const samples = 16;
        const leftPts = [];
        const rightPts = [];
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const u = 1 - t;
          const x = u * u * spoutX + 2 * u * t * ctrlX + t * t * targetX;
          const y = u * u * spoutY + 2 * u * t * ctrlY + t * t * streamEndY;
          const tx = 2 * u * (ctrlX - spoutX) + 2 * t * (targetX - ctrlX);
          const ty = 2 * u * (ctrlY - spoutY) + 2 * t * (streamEndY - ctrlY);
          const tLen = Math.hypot(tx, ty) || 1;
          const nx = -ty / tLen;
          const ny = tx / tLen;
          const ripple = 1 + Math.sin(p.time * 18 - t * 14) * 0.11;
          const hw = thickness * 0.5 * lerp(1.0, 0.62, t) * ripple;
          leftPts.push({ x: x + nx * hw, y: y + ny * hw });
          rightPts.push({ x: x - nx * hw, y: y - ny * hw });
        }

        ctx.beginPath();
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        for (let i = 1; i <= samples; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
        for (let i = samples; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
        ctx.closePath();
        ctx.fillStyle = stGrad;
        ctx.fill();

        // Luminous inner specular core streak
        ctx.beginPath();
        ctx.moveTo(spoutX, spoutY);
        ctx.quadraticCurveTo(ctrlX, ctrlY, targetX, streamEndY);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.lineWidth = Math.max(1.1, thickness * 0.28);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Travelling shimmer pulses running downward along stream
        for (let k = 0; k < 3; k++) {
          const pt = (p.time * 3.1 + k / 3) % 1;
          const pu = 1 - pt;
          const px = pu * pu * spoutX + 2 * pu * pt * ctrlX + pt * pt * targetX;
          const py = pu * pu * spoutY + 2 * pu * pt * ctrlY + pt * pt * streamEndY;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.beginPath();
          ctx.ellipse(px, py, Math.max(1, thickness * 0.22), Math.max(2.5, thickness * 0.55), 0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Stylized glass bottle anchored accurately at (spoutX, spoutY)
      ctx.save();
      ctx.globalAlpha = clamp(vis * 1.15, 0, 1);
      ctx.translate(spoutX, spoutY);
      ctx.rotate(tiltAngle);
      ctx.scale(bottleScale, bottleScale);

      // Chrome speed pour spout (tip at 0,0, collar at y=22)
      ctx.fillStyle = '#e5edf2';
      ctx.beginPath();
      ctx.moveTo(-2.5, 0);
      ctx.lineTo(2.5, 0);
      ctx.lineTo(5.2, 22);
      ctx.lineTo(-5.2, 22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6c7780';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Rubber seal stopper collar
      ctx.fillStyle = '#1b1a18';
      roundRectPath(ctx, -9.5, 18, 19, 8, 2);
      ctx.fill();

      // Foil capsule collar around neck
      const foilGrad = ctx.createLinearGradient(-10, 0, 10, 0);
      foilGrad.addColorStop(0, '#5e4219');
      foilGrad.addColorStop(0.45, '#e8c47a');
      foilGrad.addColorStop(1, '#4a3210');
      ctx.fillStyle = foilGrad;
      ctx.fillRect(-9.5, 25, 19, 14);

      // Bottle glass neck -> shoulder -> cylindrical body
      ctx.beginPath();
      ctx.moveTo(-9.5, 38);
      ctx.lineTo(-9.5, 58);
      ctx.quadraticCurveTo(-24, 66, -24, 84);
      ctx.lineTo(-24, 150);
      ctx.quadraticCurveTo(-24, 158, -16, 158);
      ctx.lineTo(16, 158);
      ctx.quadraticCurveTo(24, 158, 24, 150);
      ctx.lineTo(24, 84);
      ctx.quadraticCurveTo(24, 66, 9.5, 58);
      ctx.lineTo(9.5, 38);
      ctx.closePath();

      const bGrad = ctx.createLinearGradient(-24, 0, 24, 0);
      bGrad.addColorStop(0, ing.bottleColor || '#2c423f');
      bGrad.addColorStop(0.32, '#5a6e68');
      bGrad.addColorStop(0.62, ing.bottleColor || '#2c423f');
      bGrad.addColorStop(1, '#120d0a');
      ctx.fillStyle = bGrad;
      ctx.fill();

      // Tint overlay inside bottle body matching the spirit's own color
      ctx.fillStyle = rgbaStr(ing.rgba, 0.28);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 244, 218, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Glossy glass vertical bottle highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      roundRectPath(ctx, -18, 82, 5.5, 62, 3);
      ctx.fill();

      // Craft paper bottle label
      roundRectPath(ctx, -20.5, 92, 41, 44, 3);
      ctx.fillStyle = ing.labelBg || '#f5ecd8';
      ctx.fill();
      ctx.strokeStyle = ing.labelAccent || '#8c5a20';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Inner hairline label frame
      ctx.strokeStyle = rgbaStr([120, 84, 36, 0.42]);
      ctx.lineWidth = 0.7;
      ctx.strokeRect(-17.5, 95, 35, 38);

      // Keep Chinese label text running naturally lengthwise & legible across the tilt
      ctx.save();
      ctx.translate(0, 114);
      ctx.rotate(-Math.PI * 0.5);
      ctx.fillStyle = ing.labelAccent || '#7a3e14';
      ctx.font = '800 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelText = (ing.shortName || ing.name || '').slice(0, 4);
      ctx.fillText(labelText, 0, -2.5);

      // Subtle decorative accent bar below short name
      ctx.fillStyle = ing.labelAccent || '#7a3e14';
      ctx.fillRect(-10, 7.5, 20, 1.8);
      ctx.restore();

      ctx.restore();

      // 3. Subtle floating ingredient tally toast kept clear of bottle neck AND overflow banner
      if (p.lastPouredLabel && p.lastPouredLabel.timer > 0) {
        const lt = clamp(p.lastPouredLabel.timer / 0.35, 0, 1);
        const toastText = p.lastPouredLabel.text;
        ctx.save();
        ctx.globalAlpha = lt;
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(toastText).width;
        const pw = tw + 16;
        const ph = 22;
        const minTopY = p.pourWarnTimer > 0 ? 64 : 18;
        const tx = clamp(geom.cx + geom.topHalfW * 0.14, spoutX + 26, this.cssWidth - pw - 14);
        const ty = clamp(spoutY - 10, minTopY, Math.max(minTopY, geom.rimY - 26));

        roundRectPath(ctx, tx, ty, pw, ph, 11);
        ctx.fillStyle = 'rgba(20, 12, 8, 0.90)';
        ctx.fill();
        ctx.strokeStyle = p.lastPouredLabel.color || '#e0b054';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#fff0d0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(toastText, tx + pw * 0.5, ty + ph * 0.5 + 0.5);
        ctx.restore();
      }
    }

    _drawDustMotes(ctx, w, h, env) {
      const motes = this.physics.dustMotes;
      if (!motes || motes.length === 0) return;

      ctx.save();
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const x = m.x * w;
        const y = m.y * h;
        // Brighter when passing through either warm pendant light beam
        const d1 = Math.abs(x - env.lamp1X) / Math.max(80, w * 0.22);
        const d2 = Math.abs(x - env.lamp2X) / Math.max(80, w * 0.22);
        const boost = 1 + Math.max(0, 1 - Math.min(d1, d2)) * 1.4;
        const alpha = clamp(m.alpha * boost * (0.75 + Math.sin(this.physics.time * 1.8 + m.phase) * 0.25), 0.05, 0.78);

        ctx.fillStyle = `rgba(255, 224, 152, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, m.r, 0, Math.PI * 2);
        ctx.fill();

        if (m.r > 1.7) {
          ctx.fillStyle = `rgba(255, 200, 108, ${(alpha * 0.26).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, m.r * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _drawOverflowWarning(ctx, w) {
      const p = this.physics;
      if (p.pourWarnTimer <= 0 || !p.pourWarnText) return;

      const fade = clamp(p.pourWarnTimer / 0.45, 0, 1);
      const pulse = p.isOverflowing ? 0.85 + Math.sin(p.time * 16) * 0.15 : 1;
      const rawText = String(p.pourWarnText);

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';

      // Anchored cleanly top-right so pouring bottle on upper-left stays 100% unobstructed!
      const singleW = ctx.measureText(`⚠ ${rawText}`).width + 26;
      const maxTopRightW = Math.max(150, w * 0.47);
      const useTwoLines = singleW > maxTopRightW;

      let line1 = `⚠ ${rawText}`;
      let line2 = '';
      if (useTwoLines) {
        const splitIdx = rawText.indexOf('！');
        if (splitIdx > 0 && splitIdx < rawText.length - 1) {
          line1 = `⚠ ${rawText.slice(0, splitIdx + 1)}`;
          line2 = rawText.slice(splitIdx + 1).trim();
        } else {
          const mid = Math.ceil(rawText.length * 0.48);
          line1 = `⚠ ${rawText.slice(0, mid)}`;
          line2 = rawText.slice(mid);
        }
      }

      const w1 = ctx.measureText(line1).width;
      const w2 = line2 ? ctx.measureText(line2).width : 0;
      const bw = Math.min(w - 24, Math.max(w1, w2) + 26);
      const bh = useTwoLines ? 44 : 32;
      const bx = Math.max(12, w - bw - 14);
      const by = 56; // sits cleanly below the floating HTML glass selector bar

      // Subtle glowing amber-crimson shadow
      ctx.shadowColor = 'rgba(218, 56, 36, 0.55)';
      ctx.shadowBlur = 14 * pulse;

      roundRectPath(ctx, bx, by, bw, bh, useTwoLines ? 12 : 16);
      const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
      bg.addColorStop(0, `rgba(176, 46, 26, ${(0.95 * pulse).toFixed(3)})`);
      bg.addColorStop(1, 'rgba(116, 22, 16, 0.96)');
      ctx.fillStyle = bg;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffbe6b';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#fff5dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (useTwoLines) {
        ctx.fillText(line1, bx + bw * 0.5, by + 14.5, bw - 16);
        ctx.font = '600 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
        ctx.fillText(line2, bx + bw * 0.5, by + 31, bw - 16);
      } else {
        ctx.fillText(line1, bx + bw * 0.5, by + bh * 0.5 + 0.5, bw - 16);
      }
      ctx.restore();
    }

    _drawVignette(ctx, w, h) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.75, 'rgba(8, 3, 2, 0.18)');
      vig.addColorStop(1, 'rgba(4, 2, 1, 0.56)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    render() {
      this._syncDpr();
      const ctx = this.ctx;
      const w = this.cssWidth;
      const h = this.cssHeight;
      const p = this.physics;
      const computeGlassGeometry = BAR_DATA.computeGlassGeometry;

      if (!ctx || !p || typeof computeGlassGeometry !== 'function') return;

      const geom = computeGlassGeometry(w, h, p.glassType);
      const metrics = this._getGlassMetrics(geom);

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // 1. Speakeasy wall, hanging pendant lamps & wood-grain bar counter
      const env = this._drawBackground(ctx, w, h, geom);

      // 2. Bounded spilled puddles on counter near coaster
      this._drawPuddles(ctx, geom, env);

      // 3. Cork & brass coaster
      this._drawCoaster(ctx, geom);

      // 4. Glassware group — replaced by standalone iconic 3-piece Cobbler Shaker while shaking
      ctx.save();
      if (p.shakeAnim.active) {
        const pivotY = (geom.rimY + geom.baseY) * 0.5;
        ctx.translate(geom.cx + p.shakeAnim.offsetX, pivotY + p.shakeAnim.offsetY);
        ctx.rotate(p.shakeAnim.angle);
        ctx.translate(-geom.cx, -pivotY);
        this._drawShakerOverlay(ctx, geom);
      } else {
        // Stem/foot for coupe
        this._drawStemAndFoot(ctx, geom);

        // Glass back wall & refraction halo
        this._drawGlassBack(ctx, geom, metrics);

        // Clipped interior: multi-stop liquid, ice, bubbles, meniscus, foam, submerged spoon
        this._drawLiquidAndInternals(ctx, geom, metrics);

        // Upper copper barspoon handle & swirl arcs
        if (p.stirAnim.active) {
          this._drawBarspoon(ctx, geom, metrics, false);
        }

        // Glass foreground shell, thick base, frost, specular highlights & ml ticks
        this._drawGlassForeground(ctx, geom, metrics);

        // Exterior overflow trickle droplets running down side wall toward coaster
        this._drawOverflowDrips(ctx, geom);

        // Sparkling salt rim crystals
        this._drawSaltRim(ctx, geom, metrics);

        // Hand-drawn cocktail garnishes with bounce drop animations
        this._drawGarnishes(ctx, geom, metrics);
      }
      ctx.restore();

      // 5. Splash droplets near glass mouth
      this._drawSplashes(ctx, geom);

      // 6. Pouring tilted bottle & curved parabolic stream
      this._drawPouringBottleAndStream(ctx, geom, metrics);

      // 7. Atmospheric golden dust motes drifting through pendant light beams
      this._drawDustMotes(ctx, w, h, env);

      // 8. Soft speakeasy edge vignette
      this._drawVignette(ctx, w, h);

      // 9. High-contrast overflow warning badge
      this._drawOverflowWarning(ctx, w);
    }
  }

  global.MIDNIGHT_BAR = global.MIDNIGHT_BAR || {};
  global.MIDNIGHT_BAR.BarRenderer = BarRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
