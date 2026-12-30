/**
 * Deterministic High-Speed Atmospheric Backdrop & Kinetic Combat VFX Canvas Renderer
 * Pre-bakes smooth radial gradients & cloud puff sprites into offscreen canvases
 * for <2ms/frame software & hardware rendering up to 3840x2160.
 */

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const MOTES = Array.from({ length: 64 }, (_, i) => ({
  x: hash(i * 3 + 1),
  y: hash(i * 3 + 2),
  r: 1.4 + hash(i * 3 + 3) * 2.6,
  speed: 0.015 + hash(i * 5 + 4) * 0.036,
  phase: hash(i * 7 + 5) * Math.PI * 2,
}));

const CLOUDS = Array.from({ length: 6 }, (_, i) => ({
  x: hash(i * 11 + 1),
  y: 0.58 + hash(i * 11 + 2) * 0.34,
  rx: 320 + hash(i * 11 + 3) * 300,
  ry: 52 + hash(i * 11 + 4) * 68,
  speed: 0.004 + hash(i * 11 + 5) * 0.01,
  alpha: 0.08 + hash(i * 11 + 6) * 0.07,
}));

function makeOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class BackdropRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.pixelScale = 1;
    this.moodCache = new Map();
    this.cloudSprites = {
      sky: this._createCloudSprite('176, 214, 255'),
      volcano: this._createCloudSprite('255, 130, 82'),
    };
  }

  _createCloudSprite(rgb) {
    const c = makeOffscreen(256, 128);
    const gctx = c.getContext('2d');
    const g = gctx.createRadialGradient(128, 64, 12, 128, 64, 124);
    g.addColorStop(0, `rgba(${rgb}, 1)`);
    g.addColorStop(0.55, `rgba(${rgb}, 0.35)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 256, 128);
    return c;
  }

  _getMoodLayer(moodKey) {
    if (this.moodCache.has(moodKey)) return this.moodCache.get(moodKey);

    // 960x540 smooth gradient + vignette cache (upscales cleanly with zero banding)
    const W = 960;
    const H = 540;
    const c = makeOffscreen(W, H);
    const gctx = c.getContext('2d');

    const sky = gctx.createLinearGradient(0, 0, 0, H);
    if (moodKey.startsWith('volcano')) {
      const isOd = moodKey === 'volcano-overdrive';
      sky.addColorStop(0, '#070a15');
      sky.addColorStop(0.55, '#131829');
      sky.addColorStop(0.85, isOd ? 'rgba(110, 28, 18, 0.88)' : 'rgba(92, 26, 18, 0.74)');
      sky.addColorStop(1, '#1a0c0c');
    } else if (moodKey === 'result') {
      sky.addColorStop(0, '#091426');
      sky.addColorStop(0.55, '#162b4d');
      sky.addColorStop(0.88, '#2d3f5a');
      sky.addColorStop(1, '#0c1524');
    } else {
      sky.addColorStop(0, '#050b18');
      sky.addColorStop(0.45, '#0c1b36');
      sky.addColorStop(0.82, '#173156');
      sky.addColorStop(1, '#0a1426');
    }
    gctx.fillStyle = sky;
    gctx.fillRect(0, 0, W, H);

    const halo = gctx.createRadialGradient(W * 0.5, H * 0.62, 20, W * 0.5, H * 0.62, 390);
    if (moodKey === 'volcano-link') {
      halo.addColorStop(0, 'rgba(57, 229, 166, 0.24)');
      halo.addColorStop(0.5, 'rgba(46, 211, 255, 0.08)');
    } else if (moodKey === 'volcano-break') {
      halo.addColorStop(0, 'rgba(46, 211, 255, 0.26)');
      halo.addColorStop(0.5, 'rgba(88, 200, 255, 0.08)');
    } else if (moodKey === 'volcano-overdrive') {
      halo.addColorStop(0, 'rgba(255, 68, 48, 0.30)');
      halo.addColorStop(0.55, 'rgba(255, 110, 40, 0.09)');
    } else if (moodKey.startsWith('volcano')) {
      halo.addColorStop(0, 'rgba(255, 128, 56, 0.19)');
      halo.addColorStop(0.55, 'rgba(196, 62, 34, 0.06)');
    } else if (moodKey === 'result') {
      halo.addColorStop(0, 'rgba(249, 227, 160, 0.22)');
      halo.addColorStop(0.55, 'rgba(88, 200, 255, 0.08)');
    } else {
      halo.addColorStop(0, 'rgba(88, 200, 255, 0.16)');
      halo.addColorStop(0.5, 'rgba(223, 182, 96, 0.07)');
    }
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.fillStyle = halo;
    gctx.fillRect(0, 0, W, H);

    // Subtle vignette
    const vig = gctx.createRadialGradient(W / 2, H / 2, 230, W / 2, H / 2, 590);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(3, 7, 15, 0.68)');
    gctx.fillStyle = vig;
    gctx.fillRect(0, 0, W, H);

    this.moodCache.set(moodKey, c);
    return c;
  }

  resizeForStage(stageScale) {
    const targetScale = Math.max(0.75, Math.min(2, stageScale * (window.devicePixelRatio || 1)));
    const targetW = Math.round(1920 * targetScale);
    const targetH = Math.round(1080 * targetScale);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.pixelScale = targetScale;
    }
  }

  render(timeSec, state) {
    const ctx = this.ctx;
    const s = this.pixelScale;
    const W = 1920;
    const H = 1080;

    ctx.save();
    ctx.scale(s, s);

    const screen = state.screen || 'title';
    const isVolcano = screen === 'battle' || screen === 'ultimate';
    let moodKey = 'sky';
    if (isVolcano) {
      if (state.battleLinkActive) moodKey = 'volcano-link';
      else if (state.battleMode === 'break') moodKey = 'volcano-break';
      else if (state.battleMode === 'overdrive') moodKey = 'volcano-overdrive';
      else moodKey = 'volcano';
    } else if (screen === 'result') {
      moodKey = 'result';
    }

    // 1. Pre-baked Sky + Halo + Vignette
    ctx.drawImage(this._getMoodLayer(moodKey), 0, 0, W, H);

    // 2. Distant Floating Island Silhouettes
    if (!isVolcano) {
      this._drawIslands(ctx, timeSec);
    }

    // 3. Drifting Sea of Clouds (fast sprite blits)
    const cloudImg = isVolcano ? this.cloudSprites.volcano : this.cloudSprites.sky;
    for (const c of CLOUDS) {
      const cx = (((c.x + timeSec * c.speed) % 1.35) - 0.175) * W;
      const cy = c.y * H + Math.sin(timeSec * 0.35 + c.x * 10) * 10;
      ctx.globalAlpha = isVolcano ? c.alpha * 0.7 : c.alpha;
      ctx.drawImage(cloudImg, cx - c.rx, cy - c.ry, c.rx * 2, c.ry * 2);
    }
    ctx.globalAlpha = 1;

    // 4. Rotating Astral Astrolabe Geometry
    this._drawAstrolabe(ctx, W * 0.5, H * 0.48, timeSec, isVolcano, state);

    // 5. Kinetic Combat Arcs / Ultimate Vortex
    if (screen === 'battle' && Array.isArray(state.slashes)) {
      this._drawCombatSlashes(ctx, timeSec, state.slashes, state);
    }
    if (screen === 'ultimate') {
      this._drawUltimateVortex(ctx, timeSec, state);
    }

    // 6. Rising Embers / Golden Sky Motes
    for (const m of MOTES) {
      const mx = ((m.x + Math.sin(timeSec * 0.4 + m.phase) * 0.025 + 1) % 1) * W;
      const my = (1 - ((m.y + timeSec * m.speed) % 1)) * H;
      const pulse = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + m.phase));
      ctx.fillStyle = isVolcano
        ? `rgba(255, ${Math.round(110 + m.r * 35)}, 56, ${pulse * 0.72})`
        : `rgba(249, 227, 160, ${pulse * 0.55})`;
      ctx.fillRect(mx - m.r, my - m.r, m.r * 2, m.r * 2);
    }

    ctx.restore();
  }

  _drawIslands(ctx, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(13, 25, 48, 0.52)';
    ctx.strokeStyle = 'rgba(223, 182, 96, 0.14)';
    ctx.lineWidth = 1;

    const islands = [
      { x: 260, y: 420 + Math.sin(t * 0.5) * 6, w: 190, h: 68 },
      { x: 1580, y: 360 + Math.cos(t * 0.42) * 7, w: 230, h: 82 },
      { x: 960, y: 540 + Math.sin(t * 0.35 + 1.2) * 5, w: 130, h: 48 },
    ];
    for (const isl of islands) {
      ctx.beginPath();
      ctx.moveTo(isl.x - isl.w * 0.5, isl.y);
      ctx.lineTo(isl.x - isl.w * 0.25, isl.y - isl.h * 0.36);
      ctx.lineTo(isl.x + isl.w * 0.18, isl.y - isl.h * 0.42);
      ctx.lineTo(isl.x + isl.w * 0.5, isl.y);
      ctx.lineTo(isl.x + isl.w * 0.14, isl.y + isl.h);
      ctx.lineTo(isl.x - isl.w * 0.18, isl.y + isl.h * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawAstrolabe(ctx, cx, cy, t, isVolcano, state) {
    ctx.save();
    ctx.translate(cx, cy);
    const ringAlpha = state.screen === 'battle' ? 0.22 : 0.14;
    const baseColor = isVolcano
      ? (state.battleLinkActive ? `rgba(57, 229, 166, ${ringAlpha + 0.12})` : `rgba(255, 138, 72, ${ringAlpha})`)
      : `rgba(223, 182, 96, ${ringAlpha})`;

    ctx.strokeStyle = baseColor;
    ctx.lineWidth = 1.4;

    ctx.save();
    ctx.rotate(t * 0.08);
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 340, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 0.12);
    ctx.setLineDash([5, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 260, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _drawCombatSlashes(ctx, t, slashes, state) {
    const cx = 960;
    const cy = 496;
    for (const sl of slashes) {
      const age = t - sl.t;
      if (age < 0 || age > 0.55) continue;
      const alpha = Math.max(0, 1 - age / 0.55);
      const radius = 120 + age * 360;

      ctx.save();
      ctx.translate(cx + (sl.dx || 0), cy + (sl.dy || 0));
      ctx.rotate(sl.angle || -0.4);
      ctx.strokeStyle = sl.color || `rgba(57, 229, 166, ${alpha})`;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = sl.heavy ? 6 : 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius, -0.75, 0.75);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-radius * 0.9, 0);
      ctx.lineTo(radius * 0.9, 0);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    if (state.battleMode === 'break') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(46, 211, 255, 0.42)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + t * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 140, Math.sin(a) * 140);
        ctx.lineTo(Math.cos(a) * 240, Math.sin(a) * 240);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawUltimateVortex(ctx, t, state) {
    const cx = 960;
    const cy = 540;
    const finisherEl = state.ultElement || 'wind';
    const colorMap = {
      wind: '57, 229, 166',
      fire: '255, 91, 54',
      water: '46, 211, 255',
      earth: '226, 162, 59',
      light: '255, 240, 138',
      dark: '174, 110, 255',
    };
    const rgb = colorMap[finisherEl] || colorMap.wind;

    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + t * 1.4;
      const len = 240 + (i % 3) * 180;
      ctx.strokeStyle = `rgba(${rgb}, ${0.14 + (i % 4) * 0.08})`;
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * 120, Math.sin(angle) * 120);
      ctx.lineTo(Math.cos(angle) * (120 + len), Math.sin(angle) * (120 + len));
      ctx.stroke();
    }
    ctx.restore();
  }
}
