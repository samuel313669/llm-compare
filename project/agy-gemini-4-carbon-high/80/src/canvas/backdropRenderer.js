// Clean Atmospheric Backdrop & Deterministic Battle VFX Canvas Renderer
// Renders purely abstract skyfaring cloud-sea horizons, astrolabe rings, and elemental slash/burst VFX
// strictly in logical 1920x1080 space scaled dynamically up to 3840x2160 (4K).

import { ELEMENT_META } from '../ui/icons.js';

export class BackdropRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bufW = 1920;
    this.bufH = 1080;
    this.particles = this.buildParticles(64);
  }

  buildParticles(count) {
    const out = [];
    // Deterministic pseudo-random table so export frames match identically across runs
    let seed = 802026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      out.push({
        x: rand() * 1920,
        y: rand() * 1080,
        r: 1.2 + rand() * 3.0,
        vx: -18 - rand() * 36,
        vy: -8 - rand() * 20,
        phase: rand() * Math.PI * 2,
        alpha: 0.2 + rand() * 0.55,
      });
    }
    return out;
  }

  resize(scale = 1) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(1280, Math.min(3840, Math.round(1920 * scale * dpr)));
    const targetH = Math.round((targetW * 9) / 16);
    if (this.bufW !== targetW || this.bufH !== targetH) {
      this.bufW = targetW;
      this.bufH = targetH;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  render(t, screenId, battleSnap = null) {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(this.bufW / 1920, 0, 0, this.bufH / 1080, 0, 0);

    // 1. Mood-specific clean skyfaring gradient backdrop
    this.drawSkyGradient(ctx, screenId, battleSnap);

    // 2. Subtle Horizon Cloud Bands (clean geometric curves, never noisy)
    this.drawCloudSea(ctx, t, screenId, battleSnap);

    // 3. Revolving Astrolabe Watermark Rings
    this.drawAstrolabe(ctx, t, screenId, battleSnap);

    // 4. Ambient Wind Motes / Volcanic Embers
    this.drawMotes(ctx, t, screenId, battleSnap);

    // 5. Battle Arena Perspective Ring & Combat VFX (slashes, link aura, shatter, ougi beams)
    if (screenId === 'battle' && battleSnap) {
      this.drawBattleArenaAndVfx(ctx, t, battleSnap);
    }

    ctx.restore();
  }

  drawSkyGradient(ctx, screenId, battleSnap) {
    const g = ctx.createLinearGradient(0, 0, 0, 1080);
    if (screenId === 'battle') {
      const isOverdrive = battleSnap && battleSnap.bossMode === 'overdrive';
      const isLink = battleSnap && battleSnap.linkActive;
      const isBreak = battleSnap && battleSnap.bossMode === 'break';
      if (isLink) {
        g.addColorStop(0, '#071A36');
        g.addColorStop(0.55, '#102C54');
        g.addColorStop(1, '#1A243B');
      } else if (isOverdrive) {
        g.addColorStop(0, '#1D0C14');
        g.addColorStop(0.55, '#34131B');
        g.addColorStop(1, '#1E1118');
      } else if (isBreak) {
        g.addColorStop(0, '#0C1E33');
        g.addColorStop(0.58, '#17344F');
        g.addColorStop(1, '#131F30');
      } else {
        g.addColorStop(0, '#121B2E');
        g.addColorStop(0.58, '#252438');
        g.addColorStop(1, '#2D1D24');
      }
    } else if (screenId === 'title') {
      g.addColorStop(0, '#0D284E');
      g.addColorStop(0.48, '#1E5794');
      g.addColorStop(0.82, '#6BA8D9');
      g.addColorStop(1, '#F5DEC0');
    } else if (screenId === 'story') {
      g.addColorStop(0, '#102A4C');
      g.addColorStop(0.52, '#285888');
      g.addColorStop(0.85, '#B57B6B');
      g.addColorStop(1, '#E9B88F');
    } else if (screenId === 'result') {
      g.addColorStop(0, '#0E2E5C');
      g.addColorStop(0.52, '#1E5C9E');
      g.addColorStop(0.88, '#66A7DC');
      g.addColorStop(1, '#F6E2B3');
    } else {
      // Quest Counter & Party/Growth: bright, crisp skyfaring cerulean & sunlit horizon
      g.addColorStop(0, '#102C54');
      g.addColorStop(0.5, '#1D4D86');
      g.addColorStop(0.86, '#4B86BE');
      g.addColorStop(1, '#CBE0F0');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1920, 1080);

    // Soft radial sun/horizon glow
    const sunY = screenId === 'battle' ? 600 : 860;
    const rg = ctx.createRadialGradient(960, sunY, 30, 960, sunY, 760);
    if (screenId === 'battle') {
      const glowCol =
        battleSnap && battleSnap.bossMode === 'overdrive'
          ? 'rgba(239, 68, 68, 0.24)'
          : battleSnap && battleSnap.linkActive
          ? 'rgba(56, 189, 248, 0.24)'
          : 'rgba(245, 158, 11, 0.16)';
      rg.addColorStop(0, glowCol);
      rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      rg.addColorStop(0, 'rgba(255, 236, 185, 0.34)');
      rg.addColorStop(0.5, 'rgba(125, 211, 252, 0.12)');
      rg.addColorStop(1, 'rgba(16, 44, 84, 0)');
    }
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1920, 1080);
  }

  drawCloudSea(ctx, t, screenId, battleSnap) {
    const isBattle = screenId === 'battle';
    const layers = [
      { baseY: 885, amp: 22, freq: 0.0026, speed: 18, alpha: isBattle ? 0.14 : 0.24 },
      { baseY: 945, amp: 28, freq: 0.0034, speed: -26, alpha: isBattle ? 0.18 : 0.34 },
      { baseY: 1005, amp: 20, freq: 0.0042, speed: 34, alpha: isBattle ? 0.22 : 0.45 },
    ];

    for (const l of layers) {
      ctx.beginPath();
      ctx.moveTo(0, 1080);
      for (let x = 0; x <= 1920; x += 40) {
        const y =
          l.baseY +
          Math.sin(x * l.freq + (t * l.speed) / 100) * l.amp +
          Math.cos(x * l.freq * 1.8 - (t * l.speed) / 140) * (l.amp * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(1920, 1080);
      ctx.closePath();
      if (isBattle) {
        const over = battleSnap && battleSnap.bossMode === 'overdrive';
        ctx.fillStyle = over ? `rgba(90, 24, 28, ${l.alpha})` : `rgba(28, 33, 54, ${l.alpha})`;
      } else {
        ctx.fillStyle = `rgba(255, 250, 240, ${l.alpha})`;
      }
      ctx.fill();
    }
  }

  drawAstrolabe(ctx, t, screenId, _battleSnap) {
    const cx = screenId === 'title' ? 960 : screenId === 'result' ? 500 : 960;
    const cy = screenId === 'title' ? 430 : 540;
    const baseAlpha = screenId === 'battle' ? 0.11 : 0.19;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer degree ring
    ctx.save();
    ctx.rotate(t * 0.035);
    ctx.strokeStyle = `rgba(235, 198, 118, ${baseAlpha})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 420, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating ring
    ctx.save();
    ctx.rotate(-t * 0.05);
    ctx.strokeStyle = `rgba(147, 224, 255, ${baseAlpha * 0.95})`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([42, 18, 8, 18]);
    ctx.beginPath();
    ctx.arc(0, 0, 330, 0, Math.PI * 2);
    ctx.stroke();

    // Compass cardinal diamonds
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rx = Math.cos(a) * 330;
      const ry = Math.sin(a) * 330;
      ctx.fillStyle = `rgba(235, 198, 118, ${baseAlpha * 1.3})`;
      ctx.beginPath();
      ctx.arc(rx, ry, i % 2 === 0 ? 4 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Subtle diagonal celestial meridian lines
    ctx.strokeStyle = `rgba(255, 240, 200, ${baseAlpha * 0.45})`;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(-640, -180);
    ctx.lineTo(640, 180);
    ctx.moveTo(-520, 240);
    ctx.lineTo(520, -240);
    ctx.stroke();

    ctx.restore();
  }

  drawMotes(ctx, t, screenId, battleSnap) {
    const isBattle = screenId === 'battle';
    const isOverdrive = isBattle && battleSnap && battleSnap.bossMode === 'overdrive';
    const isLink = isBattle && battleSnap && battleSnap.linkActive;

    for (const p of this.particles) {
      const x = (((p.x + p.vx * t) % 1920) + 1920) % 1920;
      const y = (((p.y + p.vy * t) % 1080) + 1080) % 1080;
      const pulse = 0.55 + 0.45 * Math.sin(t * 2.4 + p.phase);
      ctx.beginPath();
      ctx.arc(x, y, p.r * pulse, 0, Math.PI * 2);
      if (isOverdrive) {
        ctx.fillStyle = `rgba(255, 115, 75, ${p.alpha * pulse})`;
      } else if (isLink) {
        ctx.fillStyle = `rgba(115, 235, 255, ${p.alpha * pulse})`;
      } else if (isBattle) {
        ctx.fillStyle = `rgba(252, 195, 110, ${p.alpha * 0.85 * pulse})`;
      } else {
        ctx.fillStyle = `rgba(255, 248, 220, ${p.alpha * 0.8 * pulse})`;
      }
      ctx.fill();
    }
  }

  drawBattleArenaAndVfx(ctx, t, snap) {
    // Clean elliptical tactical arena ring below the target lock zone
    ctx.save();
    ctx.translate(960, 690);
    ctx.scale(1, 0.32);
    ctx.strokeStyle = snap.linkActive
      ? 'rgba(103, 232, 249, 0.32)'
      : snap.bossMode === 'overdrive'
      ? 'rgba(248, 113, 113, 0.32)'
      : 'rgba(229, 185, 92, 0.2)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([26, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 440, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(0, 0, 280, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Link Time Chronometer Pulse Waves
    if (snap.linkActive) {
      const wave = (t * 0.85) % 1;
      ctx.save();
      ctx.strokeStyle = `rgba(103, 232, 249, ${(1 - wave) * 0.35})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(960, 470, 120 + wave * 420, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Slash / Impact VFX Bursts around Boss Target Center (960, 455)
    if (Array.isArray(snap.vfxList)) {
      for (const fx of snap.vfxList) {
        const p = Math.max(0, Math.min(1, fx.progress));
        const el = ELEMENT_META[fx.element] || ELEMENT_META.wind;
        ctx.save();
        ctx.translate(fx.x || 960, fx.y || 455);

        if (fx.kind === 'slash') {
          ctx.rotate(fx.angle || -0.45);
          const alpha = Math.sin(p * Math.PI);
          const len = 180 + p * 220;
          const grad = ctx.createLinearGradient(-len, 0, len, 0);
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.5, el.bright);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = (1 - p) * 14 + 2;
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();

          // Expanding elemental ring
          ctx.strokeStyle = el.color;
          ctx.globalAlpha = (1 - p) * 0.75;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 35 + p * 125, 0, Math.PI * 2);
          ctx.stroke();
        } else if (fx.kind === 'ougi' || fx.kind === 'finisher') {
          const isFin = fx.kind === 'finisher';
          const maxR = isFin ? 680 : 380;
          const alpha = Math.max(0, 1 - p * 0.85);
          ctx.globalAlpha = alpha;

          // Radial elemental burst beams
          const rays = isFin ? 16 : 8;
          for (let r = 0; r < rays; r++) {
            const ang = (r * Math.PI * 2) / rays + p * (isFin ? 1.8 : 0.7);
            ctx.save();
            ctx.rotate(ang);
            ctx.fillStyle = r % 2 === 0 ? el.bright : el.color;
            ctx.beginPath();
            ctx.moveTo(24, -6 * (1 - p));
            ctx.lineTo(90 + p * maxR, 0);
            ctx.lineTo(24, 6 * (1 - p));
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          ctx.strokeStyle = el.bright;
          ctx.lineWidth = isFin ? 6 * (1 - p) + 2 : 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, 50 + p * (maxR * 0.75), 0, Math.PI * 2);
          ctx.stroke();
        } else if (fx.kind === 'shatter') {
          // Break crystal shards radiating outward
          const alpha = Math.max(0, 1 - p);
          ctx.globalAlpha = alpha;
          for (let s = 0; s < 14; s++) {
            const ang = (s * Math.PI * 2) / 14 + 0.2;
            const dist = 35 + p * 280 * (0.7 + (s % 3) * 0.2);
            const sx = Math.cos(ang) * dist;
            const sy = Math.sin(ang) * dist;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(ang + p * 3);
            ctx.fillStyle = s % 2 === 0 ? '#A5F3FC' : '#38BDF8';
            ctx.beginPath();
            ctx.moveTo(0, -14 * (1 - p * 0.4));
            ctx.lineTo(10, 4);
            ctx.lineTo(-8, 9);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }
  }
}
