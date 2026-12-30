/* ==========================================================================
   Deterministic 4K-Capable Atmospheric Sky / Arena Backdrop & VFX Canvas
   Purely driven by virtual time `t` and state — 100% reproducible for export
   ========================================================================== */

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const FLOATING_ISLANDS = [
  { x: 0.14, y: 0.44, w: 230, h: 95, speed: 5.5, amp: 9, layer: 0 },
  { x: 0.84, y: 0.37, w: 290, h: 118, speed: 4.2, amp: 11, layer: 0 },
  { x: 0.34, y: 0.28, w: 145, h: 58, speed: 3.1, amp: 6, layer: 1 },
  { x: 0.68, y: 0.24, w: 170, h: 68, speed: 3.7, amp: 7, layer: 1 },
  { x: 0.52, y: 0.53, w: 120, h: 48, speed: 2.6, amp: 5, layer: 1 },
];

export class BackdropRenderer {
  constructor(bgCanvas, fxCanvas) {
    this.bgCanvas = bgCanvas;
    this.fxCanvas = fxCanvas;
    this.bgCtx = bgCanvas.getContext('2d');
    this.fxCtx = fxCanvas.getContext('2d');
    this.pixelScale = 0;
    this.fxHasContent = false;
    this.resize(1, false);
  }

  resize(stageScale, exportMode = false) {
    // Interactive sky renders at crisp, ultra-fast scale; video export scales up to 3840x2160 (4K)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetScale = exportMode
      ? Math.min(2, Math.max(0.75, stageScale * dpr))
      : Math.min(1, Math.max(0.55, stageScale * 0.75));
    if (Math.abs(targetScale - this.pixelScale) < 0.04 && this.bgCanvas.width > 320) return;
    this.pixelScale = targetScale;
    const w = Math.round(1920 * targetScale);
    const h = Math.round(1080 * targetScale);
    this.bgCanvas.width = w;
    this.bgCanvas.height = h;
    this.fxCanvas.width = w;
    this.fxCanvas.height = h;
    this.fxHasContent = false;
  }

  render(t, screen, fxState = {}) {
    const ctx = this.bgCtx;
    const fctx = this.fxCtx;
    const s = this.pixelScale;

    ctx.save();
    ctx.setTransform(s, 0, 0, s, 0, 0);

    // Subtle camera shake in battle moments
    const shake = fxState.shake || 0;
    if (shake > 0.01) {
      const sx = Math.sin(t * 78) * shake * 12;
      const sy = Math.cos(t * 92) * shake * 9;
      ctx.translate(sx, sy);
    }

    if (screen === 'battle') {
      this._drawBattleSky(ctx, t, fxState);
    } else if (screen === 'results') {
      this._drawResultsSky(ctx, t);
    } else if (screen === 'party') {
      this._drawPartySky(ctx, t);
    } else if (screen === 'quest') {
      this._drawQuestSky(ctx, t);
    } else if (screen === 'story') {
      this._drawStorySky(ctx, t);
    } else {
      this._drawTitleSky(ctx, t);
    }
    ctx.restore();

    // Only touch fx-canvas when foreground VFX are active (or once to clear)
    const hasFx =
      (screen === 'battle' && ((fxState.slashes && fxState.slashes.length > 0) || fxState.fullBurst > 0 || (fxState.breakBurst > 0 && fxState.breakBurst < 1))) ||
      (screen === 'results' && fxState.goldChestBurst > 0);

    if (hasFx || this.fxHasContent) {
      fctx.save();
      fctx.setTransform(s, 0, 0, s, 0, 0);
      fctx.clearRect(0, 0, 1920, 1080);
      if (hasFx) {
        this._drawForegroundFx(fctx, t, screen, fxState);
      }
      fctx.restore();
      this.fxHasContent = hasFx;
    }
  }

  _drawAstrolabe(ctx, cx, cy, r, t, color, alpha = 0.2) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.4;

    ctx.save();
    ctx.rotate(t * 0.045);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94);
      ctx.lineTo(Math.cos(a) * r * 1.03, Math.sin(a) * r * 1.03);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 0.03);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.96, r * 0.36, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.96, r * 0.36, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _drawCloudSea(ctx, t, topY, palette) {
    for (let layer = 0; layer < 3; layer++) {
      ctx.save();
      const baseY = topY + layer * 88;
      const speed = (14 + layer * 10);
      const grad = ctx.createLinearGradient(0, baseY - 90, 0, 1080);
      grad.addColorStop(0, palette[layer][0]);
      grad.addColorStop(1, palette[layer][1]);
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(-40, 1100);
      for (let x = -40; x <= 1980; x += 80) {
        const wave =
          Math.sin((x + t * speed) * 0.005 + layer * 1.7) * (28 - layer * 4) +
          Math.cos((x - t * speed * 0.6) * 0.011 + layer * 2.4) * (16 - layer * 2);
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(1980, 1100);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawFloatingIslands(ctx, t, tint, alpha = 0.55) {
    ctx.save();
    for (let i = 0; i < FLOATING_ISLANDS.length; i++) {
      const isl = FLOATING_ISLANDS[i];
      const bob = Math.sin(t * 0.65 + i * 1.9) * isl.amp;
      const cx = isl.x * 1920;
      const cy = isl.y * 1080 + bob;
      ctx.save();
      ctx.globalAlpha = isl.layer === 0 ? alpha : alpha * 0.58;
      ctx.fillStyle = tint;

      // Craggy inverted floating rock silhouette
      ctx.beginPath();
      ctx.moveTo(cx - isl.w * 0.5, cy);
      ctx.quadraticCurveTo(cx - isl.w * 0.24, cy - isl.h * 0.34, cx, cy - isl.h * 0.24);
      ctx.quadraticCurveTo(cx + isl.w * 0.26, cy - isl.h * 0.36, cx + isl.w * 0.5, cy);
      ctx.lineTo(cx + isl.w * 0.28, cy + isl.h * 0.45);
      ctx.lineTo(cx + isl.w * 0.06, cy + isl.h * 0.92);
      ctx.lineTo(cx - isl.w * 0.14, cy + isl.h * 0.62);
      ctx.lineTo(cx - isl.w * 0.34, cy + isl.h * 0.38);
      ctx.closePath();
      ctx.fill();

      // Delicate sunlit mist waterfall beneath primary islands
      if (isl.layer === 0) {
        const wf = ctx.createLinearGradient(cx, cy + 4, cx, cy + isl.h * 1.7);
        wf.addColorStop(0, 'rgba(220, 244, 255, 0.38)');
        wf.addColorStop(1, 'rgba(220, 244, 255, 0)');
        ctx.fillStyle = wf;
        ctx.fillRect(cx - 4, cy + 2, 8, isl.h * 1.65);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawMotes(ctx, t, count, color, riseSpeed = 24, driftSpeed = 16) {
    // Single batched diamond path draw for ultra-fast rendering
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.58;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = hash(i * 3.1 + 1);
      const ry = hash(i * 7.3 + 2);
      const sz = 1.6 + hash(i * 11.7) * 3.0;
      const x = ((rx * 1920 + t * driftSpeed * (0.4 + hash(i * 5.2))) % 1980 + 1980) % 1980 - 30;
      const y = ((ry * 1080 - t * riseSpeed * (0.5 + hash(i * 9.1))) % 1120 + 1120) % 1120 - 20;
      ctx.moveTo(x, y - sz);
      ctx.lineTo(x + sz, y);
      ctx.lineTo(x, y + sz);
      ctx.lineTo(x - sz, y);
    }
    ctx.fill();
    ctx.restore();
  }

  _drawTitleSky(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, '#0d254f');
    g.addColorStop(0.36, '#1f5399');
    g.addColorStop(0.68, '#4a90d6');
    g.addColorStop(0.86, '#a5d2f2');
    g.addColorStop(1, '#f4dfb8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    // Sunburst radiance behind emblem
    const sun = ctx.createRadialGradient(960, 420, 40, 960, 420, 740);
    sun.addColorStop(0, 'rgba(255, 246, 206, 0.36)');
    sun.addColorStop(0.45, 'rgba(130, 198, 255, 0.16)');
    sun.addColorStop(1, 'rgba(16, 40, 82, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, 1920, 1080);

    this._drawAstrolabe(ctx, 960, 440, 390, t, '#fae2a0', 0.22);
    this._drawFloatingIslands(ctx, t, '#183a6d', 0.5);

    // Subtle distant airship silhouette cruising slowly across upper-right sky
    const shipX = ((1260 + t * 14) % 2100) - 90;
    const shipY = 235 + Math.sin(t * 0.8) * 6;
    ctx.save();
    ctx.translate(shipX, shipY);
    ctx.fillStyle = 'rgba(16, 36, 72, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(36, -6);
    ctx.lineTo(54, 2);
    ctx.lineTo(24, 11);
    ctx.lineTo(-30, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 198, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-12, -2);
    ctx.lineTo(4, -24);
    ctx.lineTo(18, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    this._drawCloudSea(ctx, t, 770, [
      ['rgba(176, 214, 245, 0.45)', 'rgba(65, 118, 178, 0.55)'],
      ['rgba(232, 242, 252, 0.62)', 'rgba(122, 166, 212, 0.72)'],
      ['rgba(255, 248, 234, 0.72)', 'rgba(218, 200, 170, 0.82)'],
    ]);
    this._drawMotes(ctx, t, 46, '#fff2bc', 18, 24);
  }

  _drawStorySky(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, '#0f2347');
    g.addColorStop(0.45, '#254f85');
    g.addColorStop(0.78, '#c78c62');
    g.addColorStop(1, '#261e34');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    // Diagonal dawn sunbeams
    ctx.save();
    ctx.globalAlpha = 0.12;
    for (let i = 0; i < 5; i++) {
      const bx = 260 + i * 320 + Math.sin(t * 0.25 + i) * 30;
      ctx.fillStyle = '#ffe9b2';
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 120, 0);
      ctx.lineTo(bx - 160, 1080);
      ctx.lineTo(bx - 280, 1080);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    this._drawAstrolabe(ctx, 960, 420, 440, t, '#f7d586', 0.14);
    this._drawFloatingIslands(ctx, t, '#182b4d', 0.42);
    this._drawCloudSea(ctx, t, 740, [
      ['rgba(246, 196, 152, 0.35)', 'rgba(42, 54, 92, 0.7)'],
      ['rgba(255, 224, 186, 0.42)', 'rgba(24, 34, 64, 0.82)'],
      ['rgba(24, 36, 66, 0.75)', 'rgba(10, 18, 36, 0.95)'],
    ]);
    this._drawMotes(ctx, t, 36, '#ffe5a0', 14, 18);
  }

  _drawQuestSky(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 1920, 1080);
    g.addColorStop(0, '#0d1f3e');
    g.addColorStop(0.5, '#193b6e');
    g.addColorStop(1, '#0c1c38');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    // Subtle skychart grid & compass arcs
    ctx.save();
    ctx.strokeStyle = 'rgba(242, 204, 114, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 120; x < 1920; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1080);
      ctx.stroke();
    }
    for (let y = 120; y < 1080; y += 160) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1920, y);
      ctx.stroke();
    }
    ctx.restore();

    this._drawAstrolabe(ctx, 1520, 560, 480, t * 0.7, '#f2cc72', 0.15);
    this._drawAstrolabe(ctx, 260, 860, 260, -t * 0.5, '#7ec2ff', 0.14);
    this._drawMotes(ctx, t, 28, '#f7d98b', 10, 12);
  }

  _drawPartySky(ctx, t) {
    const g = ctx.createRadialGradient(960, 380, 120, 960, 540, 1180);
    g.addColorStop(0, '#214c8c');
    g.addColorStop(0.55, '#122a52');
    g.addColorStop(1, '#09152a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    this._drawAstrolabe(ctx, 960, 540, 520, t * 0.85, '#f2cc72', 0.16);
    this._drawAstrolabe(ctx, 960, 540, 310, -t * 1.1, '#7dc8ff', 0.14);
    this._drawCloudSea(ctx, t, 880, [
      ['rgba(68, 124, 192, 0.22)', 'rgba(12, 24, 48, 0.5)'],
      ['rgba(96, 154, 218, 0.2)', 'rgba(10, 20, 40, 0.7)'],
      ['rgba(12, 26, 52, 0.6)', 'rgba(8, 16, 32, 0.9)'],
    ]);
    this._drawMotes(ctx, t, 34, '#a8deff', 16, 14);
  }

  _drawBattleSky(ctx, t, fx) {
    const isLink = !!fx.linkTime;
    const isOD = !!fx.overdrive;
    const isBreak = !!fx.isBreak;

    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    if (isLink) {
      g.addColorStop(0, '#0a224a');
      g.addColorStop(0.52, '#174880');
      g.addColorStop(1, '#10243d');
    } else if (isOD) {
      g.addColorStop(0, '#1f0b14');
      g.addColorStop(0.5, '#4c1618');
      g.addColorStop(0.84, '#882b18');
      g.addColorStop(1, '#260c0e');
    } else if (isBreak) {
      g.addColorStop(0, '#0c2432');
      g.addColorStop(0.55, '#174a4d');
      g.addColorStop(1, '#13212c');
    } else {
      g.addColorStop(0, '#131b30');
      g.addColorStop(0.45, '#2b2436');
      g.addColorStop(0.78, '#693026');
      g.addColorStop(1, '#22151a');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    // Subtle caldera lava glow at horizon
    const glow = ctx.createRadialGradient(960, 740, 60, 960, 740, 820);
    glow.addColorStop(0, isLink ? 'rgba(72, 196, 255, 0.34)' : isOD ? 'rgba(255, 92, 42, 0.44)' : 'rgba(255, 118, 56, 0.26)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1920, 1080);

    // Minimal geometric arena perspective rings (leaves center clean for pure UI!)
    ctx.save();
    ctx.translate(960, 760);
    ctx.strokeStyle = isLink ? 'rgba(130, 226, 255, 0.24)' : isOD ? 'rgba(255, 128, 72, 0.28)' : 'rgba(242, 204, 114, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 220 * i, 54 * i, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle volcanic embers rising
    const emberColor = isLink ? '#8ae6ff' : isBreak ? '#7affcd' : '#ff9848';
    this._drawMotes(ctx, t, isOD ? 68 : 42, emberColor, isOD ? 64 : 36, 18);

    // Subtle speedlines during Link Time or Overdrive
    if (isLink || isOD) {
      ctx.save();
      ctx.translate(960, 500);
      ctx.strokeStyle = isLink ? 'rgba(155, 232, 255, 0.22)' : 'rgba(255, 112, 66, 0.22)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2 + Math.sin(t * 2 + i) * 0.02;
        const r1 = 480 + ((hash(i * 13) * 180 + t * 260) % 180);
        const r2 = r1 + 380;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawResultsSky(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, '#102956');
    g.addColorStop(0.42, '#2a62ad');
    g.addColorStop(0.75, '#e8b36d');
    g.addColorStop(1, '#f8e3bc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    // Triumphant warm sun halo
    const sun = ctx.createRadialGradient(960, 260, 40, 960, 260, 920);
    sun.addColorStop(0, 'rgba(255, 248, 210, 0.42)');
    sun.addColorStop(0.55, 'rgba(242, 204, 114, 0.16)');
    sun.addColorStop(1, 'rgba(16, 40, 82, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, 1920, 1080);

    this._drawAstrolabe(ctx, 960, 540, 470, t * 0.6, '#fff0be', 0.2);
    this._drawCloudSea(ctx, t, 810, [
      ['rgba(248, 224, 182, 0.45)', 'rgba(130, 152, 196, 0.55)'],
      ['rgba(255, 244, 220, 0.65)', 'rgba(196, 182, 168, 0.72)'],
      ['rgba(255, 250, 240, 0.78)', 'rgba(232, 210, 178, 0.85)'],
    ]);
    this._drawMotes(ctx, t, 54, '#fff4be', 22, 20);
  }

  _drawForegroundFx(ctx, t, screen, fx) {
    // 1. Battle Hit / Skill / Ougi Slash Arcs
    if (screen === 'battle' && Array.isArray(fx.slashes)) {
      for (const sl of fx.slashes) {
        const p = sl.age / sl.dur;
        if (p < 0 || p > 1) continue;
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.globalAlpha = Math.sin(p * Math.PI);
        const len = sl.length * (0.6 + p * 0.65);
        const grad = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, sl.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.5, sl.width * (1 - p * 0.6), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Wind Full Burst Celestial Vortex
    if (screen === 'battle' && fx.fullBurst > 0) {
      const p = fx.fullBurst; // 0..1
      ctx.save();
      ctx.translate(960, 520);
      const alpha = p < 0.8 ? Math.min(1, p * 3) : (1 - p) * 5;
      ctx.globalAlpha = Math.max(0, alpha * 0.82);

      for (let ring = 0; ring < 4; ring++) {
        ctx.save();
        ctx.rotate(t * (2.6 - ring * 0.5) * (ring % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = ring % 2 === 0 ? '#6effc6' : '#ffe68c';
        ctx.lineWidth = 4 - ring * 0.6;
        ctx.setLineDash([70, 28, 22, 24]);
        ctx.beginPath();
        ctx.arc(0, 0, 180 + ring * 115 + p * 80, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 4-Corner elemental resonance beams converging to outer vortex halo (leaving center text crystal clear!)
      const corners = [
        { x: -960, y: -520, c: '#5af0b4' },
        { x: 960, y: -520, c: '#ff7d56' },
        { x: -960, y: 560, c: '#5ed4ff' },
        { x: 960, y: 560, c: '#f2c15a' },
      ];
      for (const cn of corners) {
        const len = Math.hypot(cn.x, cn.y);
        const stopX = (cn.x / len) * 370;
        const stopY = (cn.y / len) * 370;
        const g = ctx.createLinearGradient(cn.x, cn.y, stopX, stopY);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.7, cn.c);
        g.addColorStop(1, '#ffffff');
        ctx.strokeStyle = g;
        ctx.lineWidth = 7 * (1 - p * 0.3);
        ctx.beginPath();
        ctx.moveTo(cn.x, cn.y);
        ctx.lineTo(stopX, stopY);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Boss Break Radial Golden Shatter Burst
    if (screen === 'battle' && fx.breakBurst > 0 && fx.breakBurst < 1) {
      const p = fx.breakBurst;
      ctx.save();
      ctx.translate(960, 480);
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = '#fff0a8';
      ctx.lineWidth = 5 * (1 - p);
      ctx.beginPath();
      ctx.arc(0, 0, 80 + p * 560, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.15;
        const dist = 70 + p * (360 + hash(i * 4.7) * 260);
        const sz = (14 + hash(i * 9.3) * 18) * (1 - p * 0.7);
        ctx.save();
        ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
        ctx.rotate(a + p * 3);
        ctx.fillStyle = i % 2 === 0 ? '#7affcd' : '#ffe37c';
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.6, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Gold Treasure Chest Grand Skybeam & Stardust Celebration (Results Screen)
    if (screen === 'results' && fx.goldChestBurst > 0) {
      const p = fx.goldChestBurst; // 0..1+
      const cx = 1692;
      const cy = 340;
      const fade = p < 0.4 ? p / 0.4 : Math.max(0.28, 1 - (p - 0.4) * 0.55);
      ctx.save();
      const beam = ctx.createLinearGradient(cx, cy + 80, cx, 0);
      beam.addColorStop(0, `rgba(255, 224, 108, ${(0.72 * fade).toFixed(2)})`);
      beam.addColorStop(0.55, `rgba(255, 245, 194, ${(0.36 * fade).toFixed(2)})`);
      beam.addColorStop(1, 'rgba(255, 245, 194, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(cx - 52, cy + 50);
      ctx.lineTo(cx + 52, cy + 50);
      ctx.lineTo(cx + 170, 0);
      ctx.lineTo(cx - 170, 0);
      ctx.closePath();
      ctx.fill();

      // Radiant burst sparks
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const r = 30 + ((p * 260 + hash(i * 6.1) * 140) % 240);
        const alpha = Math.max(0, 1 - r / 240) * fade;
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#ffe278';
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
