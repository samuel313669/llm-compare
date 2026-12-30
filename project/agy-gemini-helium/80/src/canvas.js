/* Procedural Sky-Sea / Volcanic Arena Backdrop & Deterministic Kinetic VFX Engine */
import { mulberry32 } from './state.js';

export class SkyCanvasEngine {
  constructor(bgCanvas, vfxCanvas) {
    this.bg = bgCanvas;
    this.vfx = vfxCanvas;
    this.bctx = bgCanvas.getContext('2d');
    this.vctx = vfxCanvas.getContext('2d');
    this.W = 1920;
    this.H = 1080;

    // Pre-seed deterministic scene layers
    const rng = mulberry32(80042);
    this.clouds = Array.from({ length: 22 }, (_, i) => ({
      x: rng() * 2400 - 240,
      y: 520 + rng() * 520,
      w: 280 + rng() * 480,
      h: 64 + rng() * 110,
      speed: 10 + rng() * 22,
      layer: i % 3,
      alpha: 0.08 + rng() * 0.14,
    }));

    this.islands = [
      { x: 260, y: 420, w: 190, h: 120, bobAmp: 12, speed: 0.45, phase: 0.2 },
      { x: 1620, y: 370, w: 230, h: 145, bobAmp: 15, speed: 0.38, phase: 1.8 },
      { x: 560, y: 290, w: 105, h: 72, bobAmp: 9, speed: 0.62, phase: 3.1 },
      { x: 1360, y: 270, w: 96, h: 66, bobAmp: 8, speed: 0.55, phase: 4.4 },
      { x: 960, y: 510, w: 280, h: 128, bobAmp: 7, speed: 0.3, phase: 2.2 },
    ];

    this.motes = Array.from({ length: 84 }, () => ({
      x: rng() * 1920,
      y: rng() * 1080,
      r: 1.2 + rng() * 3.2,
      vx: -18 + rng() * 36,
      vy: -22 - rng() * 46,
      phase: rng() * Math.PI * 2,
      alpha: 0.22 + rng() * 0.55,
    }));

    this.windStreaks = Array.from({ length: 18 }, () => ({
      x: rng() * 2200,
      y: 120 + rng() * 820,
      len: 140 + rng() * 280,
      speed: 180 + rng() * 260,
      alpha: 0.06 + rng() * 0.14,
    }));
  }

  /**
   * Render both canvases strictly from virtual time t (seconds)
   * @param {number} t
   * @param {string} screen - 'title' | 'story' | 'quest' | 'formation' | 'battle' | 'result'
   * @param {object} fxState - { mood, events, linkActive, overdrive, broken, shake }
   */
  render(t, screen, fxState = {}) {
    const isBattle = screen === 'battle' || screen === 'ultimate';
    const isResult = screen === 'result';
    const isStory = screen === 'story';
    const isHub = screen === 'quest' || screen === 'formation';

    const b = this.bctx;
    b.save();

    // Subtle deterministic camera shake on impact
    const shake = fxState.shake || 0;
    if (shake > 0.01) {
      const sx = Math.sin(t * 73.1) * shake * 16;
      const sy = Math.cos(t * 89.7) * shake * 12;
      b.translate(sx, sy);
    }

    // 1. Sky Gradient per mood
    const grad = b.createLinearGradient(0, 0, 0, this.H);
    if (isBattle) {
      if (fxState.linkActive) {
        grad.addColorStop(0, '#091f3d');
        grad.addColorStop(0.45, '#17487a');
        grad.addColorStop(0.78, '#285e7f');
        grad.addColorStop(1, '#121d2d');
      } else if (fxState.overdrive) {
        grad.addColorStop(0, '#180c17');
        grad.addColorStop(0.48, '#4a1b1b');
        grad.addColorStop(0.8, '#852e1e');
        grad.addColorStop(1, '#1d0d0d');
      } else if (fxState.broken) {
        grad.addColorStop(0, '#09222c');
        grad.addColorStop(0.48, '#134c54');
        grad.addColorStop(0.8, '#1d6969');
        grad.addColorStop(1, '#091a22');
      } else {
        grad.addColorStop(0, '#121629');
        grad.addColorStop(0.45, '#2b2135');
        grad.addColorStop(0.78, '#5f281f');
        grad.addColorStop(1, '#1c0f12');
      }
    } else if (isResult) {
      grad.addColorStop(0, '#0d2549');
      grad.addColorStop(0.45, '#1d4f80');
      grad.addColorStop(0.78, '#68859d');
      grad.addColorStop(1, '#263954');
    } else if (isStory) {
      grad.addColorStop(0, '#0c1f3d');
      grad.addColorStop(0.5, '#1e4673');
      grad.addColorStop(0.82, '#62566e');
      grad.addColorStop(1, '#182136');
    } else if (isHub) {
      grad.addColorStop(0, '#0d2140');
      grad.addColorStop(0.52, '#1b416c');
      grad.addColorStop(0.88, '#2d5c84');
      grad.addColorStop(1, '#112540');
    } else {
      // Title: Radiant morning sky above cloud sea
      grad.addColorStop(0, '#0a1f42');
      grad.addColorStop(0.38, '#1c5394');
      grad.addColorStop(0.72, '#5a9dd4');
      grad.addColorStop(0.92, '#c8dff0');
      grad.addColorStop(1, '#e6eef5');
    }
    b.fillStyle = grad;
    b.fillRect(-30, -30, this.W + 60, this.H + 60);

    // 2. Solar / Volcanic Halo
    const haloX = isBattle ? 960 : isResult ? 960 : 960;
    const haloY = isBattle ? 580 : isResult ? 320 : 460;
    const haloColor = isBattle
      ? fxState.linkActive ? 'rgba(92, 200, 255, 0.28)'
        : fxState.broken ? 'rgba(72, 240, 210, 0.30)'
        : 'rgba(255, 118, 56, 0.34)'
      : isResult ? 'rgba(255, 224, 130, 0.34)'
      : 'rgba(255, 238, 185, 0.28)';
    const rad = b.createRadialGradient(haloX, haloY, 20, haloX, haloY, isBattle ? 760 : 680);
    rad.addColorStop(0, haloColor);
    rad.addColorStop(0.5, haloColor.replace(/[\d.]+\)$/, '0.09)'));
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = rad;
    b.fillRect(0, 0, this.W, this.H);

    // 3. Subtle cartographic meridian lines across the sky
    b.save();
    b.strokeStyle = isBattle ? 'rgba(255, 198, 120, 0.06)' : 'rgba(255, 235, 178, 0.08)';
    b.lineWidth = 1.2;
    for (let r = 280; r <= 820; r += 180) {
      b.beginPath();
      b.arc(960, isBattle ? 500 : 470, r, 0, Math.PI * 2);
      b.stroke();
    }
    b.restore();

    // 4. Distant Floating Island Silhouettes (faceted rock cliffs + sunlit rim)
    for (const isl of this.islands) {
      if (isBattle && isl.x === 960) continue; // Keep center combat arena clean
      const by = isl.y + Math.sin(t * isl.speed + isl.phase) * isl.bobAmp;
      const bx = isl.x + Math.cos(t * 0.14 + isl.phase) * 14;
      b.save();
      b.translate(bx, by);
      // Left shaded rock face
      b.fillStyle = isBattle ? 'rgba(26, 13, 18, 0.72)' : 'rgba(13, 30, 56, 0.42)';
      b.beginPath();
      b.moveTo(-isl.w * 0.5, 0);
      b.lineTo(isl.w * 0.08, 0);
      b.lineTo(isl.w * 0.04, isl.h * 0.56);
      b.lineTo(-isl.w * 0.04, isl.h);
      b.lineTo(-isl.w * 0.18, isl.h * 0.58);
      b.lineTo(-isl.w * 0.34, isl.h * 0.42);
      b.lineTo(-isl.w * 0.42, isl.h * 0.22);
      b.closePath();
      b.fill();
      // Right lighter faceted face
      b.fillStyle = isBattle ? 'rgba(64, 24, 22, 0.62)' : 'rgba(34, 68, 108, 0.36)';
      b.beginPath();
      b.moveTo(isl.w * 0.08, 0);
      b.lineTo(isl.w * 0.5, 0);
      b.lineTo(isl.w * 0.39, isl.h * 0.26);
      b.lineTo(isl.w * 0.28, isl.h * 0.45);
      b.lineTo(isl.w * 0.16, isl.h * 0.62);
      b.lineTo(-isl.w * 0.04, isl.h);
      b.lineTo(isl.w * 0.04, isl.h * 0.56);
      b.closePath();
      b.fill();
      // Stepped plateau ridge
      b.fillStyle = isBattle ? 'rgba(180, 74, 42, 0.26)' : 'rgba(195, 225, 245, 0.24)';
      b.beginPath();
      b.moveTo(-isl.w * 0.48, 0);
      b.lineTo(-isl.w * 0.18, -isl.h * 0.09);
      b.lineTo(isl.w * 0.14, -isl.h * 0.04);
      b.lineTo(isl.w * 0.46, 0);
      b.closePath();
      b.fill();
      // Subtle floating satellite rock chips
      b.fillStyle = isBattle ? 'rgba(54, 22, 22, 0.55)' : 'rgba(22, 48, 82, 0.34)';
      b.beginPath();
      b.ellipse(-isl.w * 0.58, isl.h * 0.38, isl.w * 0.06, isl.h * 0.04, 0.2, 0, Math.PI * 2);
      b.fill();
      b.beginPath();
      b.ellipse(isl.w * 0.56, isl.h * 0.24, isl.w * 0.045, isl.h * 0.03, -0.2, 0, Math.PI * 2);
      b.fill();
      // Lit upper rim
      b.strokeStyle = isBattle ? 'rgba(255, 148, 86, 0.38)' : 'rgba(255, 242, 198, 0.42)';
      b.lineWidth = 2;
      b.beginPath();
      b.moveTo(-isl.w * 0.48, 0);
      b.lineTo(-isl.w * 0.18, -isl.h * 0.09);
      b.lineTo(isl.w * 0.14, -isl.h * 0.04);
      b.lineTo(isl.w * 0.46, 0);
      b.stroke();
      b.restore();
    }

    // 4b. Distant Morningstar airship silhouette drifting across hub/title skies
    if (!isBattle && !isResult) {
      const shipX = ((160 + t * 24) % 2300) - 200;
      const shipY = 300 + Math.sin(t * 0.8) * 10;
      b.save();
      b.translate(shipX, shipY);
      b.globalAlpha = 0.28;
      // Glowing engine trail
      const tr = b.createLinearGradient(-150, 0, 0, 0);
      tr.addColorStop(0, 'rgba(255, 232, 160, 0)');
      tr.addColorStop(1, 'rgba(255, 232, 160, 0.7)');
      b.strokeStyle = tr;
      b.lineWidth = 2.4;
      b.beginPath();
      b.moveTo(-140, 2);
      b.lineTo(-24, 2);
      b.stroke();
      // Hull + upper sail wing
      b.fillStyle = '#0b182d';
      b.beginPath();
      b.moveTo(-26, 0);
      b.lineTo(28, -2);
      b.lineTo(36, -6);
      b.lineTo(22, 7);
      b.lineTo(-22, 6);
      b.closePath();
      b.fill();
      b.beginPath();
      b.moveTo(-8, -2);
      b.lineTo(-2, -16);
      b.lineTo(14, -10);
      b.lineTo(8, -2);
      b.closePath();
      b.fill();
      b.restore();
    }

    // 5. Battle perspective caldera floor arc (purely abstract geometric stage!)
    if (isBattle) {
      b.save();
      const fy = 665;
      b.strokeStyle = fxState.linkActive ? 'rgba(120, 215, 255, 0.22)'
        : fxState.broken ? 'rgba(95, 242, 212, 0.24)'
        : 'rgba(255, 150, 80, 0.22)';
      b.lineWidth = 1.6;
      for (let i = -5; i <= 5; i++) {
        b.beginPath();
        b.moveTo(960 + i * 110, fy - 70);
        b.lineTo(960 + i * 290, 1100);
        b.stroke();
      }
      for (let k = 0; k < 5; k++) {
        const y = fy - 40 + k * k * 24;
        b.beginPath();
        b.ellipse(960, y + 60, 420 + k * 230, 56 + k * 22, 0, Math.PI, Math.PI * 2);
        b.stroke();
      }
      b.restore();
    }

    // 6. Soft Cloud Sea Banks (multi-puff feathered radial gradients instead of flat ellipses)
    for (const c of this.clouds) {
      const span = this.W + 760;
      const cx = ((c.x + t * c.speed) % span + span) % span - 380;
      const cy = c.y + (isBattle ? 130 : 0);
      b.save();
      const rgb = isBattle
        ? (fxState.linkActive ? '120,200,255' : '255,112,66')
        : '246,242,232';
      const a = isBattle ? c.alpha * 0.5 : c.alpha * 0.95;
      const cg = b.createRadialGradient(cx, cy - c.h * 0.12, c.h * 0.1, cx, cy, c.w * 0.52);
      cg.addColorStop(0, `rgba(${rgb}, ${a.toFixed(3)})`);
      cg.addColorStop(0.55, `rgba(${rgb}, ${(a * 0.48).toFixed(3)})`);
      cg.addColorStop(1, `rgba(${rgb}, 0)`);
      b.fillStyle = cg;
      b.beginPath();
      b.ellipse(cx, cy, c.w * 0.55, c.h * 0.65, 0, 0, Math.PI * 2);
      b.fill();
      b.restore();
    }

    // 7. Wind Streaks
    for (const ws of this.windStreaks) {
      const span = this.W + 600;
      const wx = ((ws.x - t * ws.speed) % span + span) % span - 300;
      b.strokeStyle = isBattle ? `rgba(255, 210, 130, ${ws.alpha * 0.7})` : `rgba(255, 248, 228, ${ws.alpha})`;
      b.lineWidth = 1.5;
      b.beginPath();
      b.moveTo(wx, ws.y);
      b.lineTo(wx + ws.len, ws.y - 6);
      b.stroke();
    }

    // 8. Rising Sky Motes / Volcanic Embers
    for (const m of this.motes) {
      const mx = ((m.x + t * m.vx + Math.sin(t * 1.4 + m.phase) * 18) % this.W + this.W) % this.W;
      const my = ((m.y + t * m.vy) % this.H + this.H) % this.H;
      const twinkle = 0.55 + 0.45 * Math.sin(t * 3.1 + m.phase);
      b.fillStyle = isBattle
        ? (fxState.linkActive ? `rgba(155, 235, 255, ${m.alpha * twinkle})`
          : fxState.broken ? `rgba(130, 255, 228, ${m.alpha * twinkle})`
          : `rgba(255, 168, 86, ${m.alpha * twinkle})`)
        : `rgba(255, 235, 168, ${m.alpha * twinkle})`;
      b.beginPath();
      b.arc(mx, my, m.r, 0, Math.PI * 2);
      b.fill();
    }

    // Soft readability vignette
    const vig = b.createRadialGradient(960, 540, 480, 960, 540, 1180);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 10, 20, 0.52)');
    b.fillStyle = vig;
    b.fillRect(0, 0, this.W, this.H);

    b.restore();

    // 9. Foreground Deterministic VFX Layer (Slashes, Tornados, Shockwaves, Burst Rays)
    this.renderVfx(t, screen, fxState);
  }

  renderVfx(t, screen, fxState) {
    const v = this.vctx;
    v.clearRect(0, 0, this.W, this.H);
    const events = fxState.events || [];

    for (const ev of events) {
      const age = t - ev.start;
      if (age < 0 || age > ev.dur) continue;
      const p = age / ev.dur;
      const inv = 1 - p;

      v.save();
      if (ev.kind === 'slash') {
        const cx = ev.x ?? 960;
        const cy = ev.y ?? 490;
        v.translate(cx, cy);
        v.rotate(ev.angle ?? -0.55);
        v.strokeStyle = ev.color || '#ffe899';
        v.lineWidth = (1 - p) * (ev.width || 18);
        v.globalAlpha = inv;
        v.beginPath();
        const span = 220 + p * 260;
        v.moveTo(-span, 0);
        v.quadraticCurveTo(0, -56 * inv, span, 0);
        v.stroke();
        v.strokeStyle = '#fff';
        v.lineWidth = Math.max(1, (1 - p) * 5);
        v.stroke();
      } else if (ev.kind === 'ring') {
        v.translate(ev.x ?? 960, ev.y ?? 490);
        v.strokeStyle = ev.color || '#8ad6ff';
        v.lineWidth = Math.max(2, (1 - p) * 18);
        v.globalAlpha = inv * 0.9;
        v.beginPath();
        v.arc(0, 0, 40 + p * (ev.radius || 460), 0, Math.PI * 2);
        v.stroke();
      } else if (ev.kind === 'burst') {
        // Luminous tapered volumetric rays + soft additive elemental flare
        const cx = ev.x ?? 960;
        const cy = ev.y ?? 500;
        const rng = mulberry32(ev.seed || 77);
        v.translate(cx, cy);
        v.globalCompositeOperation = 'lighter';
        const env = Math.sin(p * Math.PI);
        v.globalAlpha = env * 0.65;
        const maxR = ev.maxRadius || 620;
        const rays = ev.rays || 24;
        for (let i = 0; i < rays; i++) {
          const a = (i / rays) * Math.PI * 2 + p * 0.35;
          const r0 = 36 + rng() * 90 + p * 110;
          const r1 = r0 + 140 + rng() * (maxR * 0.52);
          const w = 1.5 + rng() * 3.5;
          v.fillStyle = i % 2 === 0 ? (ev.color || '#38d69c') : '#ffe9a8';
          v.beginPath();
          v.moveTo(Math.cos(a) * r0 - Math.sin(a) * w, Math.sin(a) * r0 + Math.cos(a) * w);
          v.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
          v.lineTo(Math.cos(a) * r0 + Math.sin(a) * w, Math.sin(a) * r0 - Math.cos(a) * w);
          v.closePath();
          v.fill();
        }
        // Soft radial bloom
        const g = v.createRadialGradient(0, 0, 8, 0, 0, maxR * (0.45 + p * 0.35));
        g.addColorStop(0, 'rgba(255,250,224,0.52)');
        g.addColorStop(0.35, ev.color || 'rgba(56,214,156,0.34)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        v.fillStyle = g;
        v.beginPath();
        v.arc(0, 0, maxR * 0.85, 0, Math.PI * 2);
        v.fill();
      } else if (ev.kind === 'shards') {
        // Break crystal shatter shards!
        const cx = ev.x ?? 960;
        const cy = ev.y ?? 490;
        const rng = mulberry32(ev.seed || 99);
        v.globalAlpha = inv;
        for (let i = 0; i < 24; i++) {
          const ang = rng() * Math.PI * 2;
          const dist = 50 + p * (260 + rng() * 440);
          const sx = cx + Math.cos(ang) * dist;
          const sy = cy + Math.sin(ang) * dist + p * p * 120;
          const sz = 10 + rng() * 20;
          v.save();
          v.translate(sx, sy);
          v.rotate(ang + p * 5);
          v.fillStyle = i % 2 === 0 ? '#9fffe8' : '#ffe899';
          v.beginPath();
          v.moveTo(0, -sz);
          v.lineTo(sz * 0.55, 0);
          v.lineTo(0, sz);
          v.lineTo(-sz * 0.55, 0);
          v.closePath();
          v.fill();
          v.restore();
        }
      } else if (ev.kind === 'flash') {
        v.fillStyle = ev.color || '#ffffff';
        v.globalAlpha = Math.sin(p * Math.PI) * (ev.alpha || 0.35);
        v.fillRect(0, 0, this.W, this.H);
      } else if (ev.kind === 'confetti') {
        // Chest celebration sparkles
        const cx = ev.x ?? 960;
        const cy = ev.y ?? 620;
        const rng = mulberry32(ev.seed || 33);
        v.globalAlpha = inv;
        for (let i = 0; i < 28; i++) {
          const ang = -Math.PI * 0.85 + rng() * Math.PI * 0.7;
          const spd = 160 + rng() * 340;
          const px = cx + Math.cos(ang) * spd * p;
          const py = cy + Math.sin(ang) * spd * p + 220 * p * p;
          v.fillStyle = ev.colors ? ev.colors[i % ev.colors.length] : '#ffe899';
          v.save();
          v.translate(px, py);
          v.rotate(p * 8 + i);
          v.fillRect(-5, -5, 10, 10);
          v.restore();
        }
      }
      v.restore();
    }

    // Subtle result ambient shimmer particles
    if (screen === 'result') {
      v.save();
      for (let i = 0; i < 16; i++) {
        const px = 220 + ((i * 113 + t * 26) % 1480);
        const py = 140 + Math.sin(t * 1.4 + i) * 60 + (i % 4) * 180;
        v.globalAlpha = 0.25 + 0.25 * Math.sin(t * 2.5 + i);
        v.fillStyle = '#ffe99d';
        v.beginPath();
        v.moveTo(px, py - 8);
        v.lineTo(px + 5, py);
        v.lineTo(px, py + 8);
        v.lineTo(px - 5, py);
        v.closePath();
        v.fill();
      }
      v.restore();
    }
  }
}
