/* ChromaVFX cinematic background plates: mars / studio / cyber / station */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const clamp = CVFX.clamp;
  const lerp = CVFX.lerp;
  const hash2 = CVFX.hash2;
  const noise2 = CVFX.noise2;
  const fbm = CVFX.fbm;
  const smoothstep = CVFX.smoothstep;
  const TAU = Math.PI * 2;
  const texCache = Object.create(null);

  function rgba(r, g, b, a) {
    return "rgba(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + "," + a + ")";
  }

  function rgb(r, g, b) {
    return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
  }

  function satTime(t) {
    t = Number(t);
    return Number.isFinite(t) ? t : 0;
  }

  function resetCtx(ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.shadowBlur = 0;
    ctx.shadowColor = "rgba(0,0,0,0)";
    ctx.filter = "none";
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";
  }

  function makeOffscreen(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function vignette(ctx, w, h, strength, cx, cy) {
    const g = ctx.createRadialGradient(
      w * (cx == null ? 0.5 : cx),
      h * (cy == null ? 0.48 : cy),
      h * 0.18,
      w * 0.5,
      h * 0.52,
      Math.max(w, h) * 0.72
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.62, "rgba(0,0,0," + strength * 0.28 + ")");
    g.addColorStop(1, "rgba(0,0,0," + strength + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function grain(ctx, w, h, t, count, alpha) {
    const frame = Math.floor(t * 24);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const x = hash2(i + 0.13, frame * 0.19 + 1.7) * w;
      const y = hash2(i + 0.71, frame * 0.27 + 4.1) * h;
      const v = hash2(i * 1.7, frame + 8.3);
      ctx.fillStyle = v > 0.52 ? rgba(255, 255, 255, alpha) : rgba(0, 0, 0, alpha * 1.15);
      ctx.fillRect(x, y, 1.15, 1.15);
    }
    ctx.restore();
  }

  function glowOrb(ctx, x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, r * 0.05, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function ridgeY(x, yBase, amp, freq, phase, seed) {
    const n = fbm(x * freq + phase, seed);
    const n2 = noise2(x * freq * 2.4 + phase * 1.3, seed + 3.1);
    const n3 = noise2(x * freq * 5.1, seed + 7.7);
    return yBase + (n - 0.5) * amp + (n2 - 0.5) * amp * 0.32 + (n3 - 0.5) * amp * 0.12;
  }

  function duneRidge(ctx, w, h, yBase, amp, freq, phase, seed) {
    ctx.beginPath();
    ctx.moveTo(0, h + 2);
    ctx.lineTo(0, yBase);
    const step = Math.max(3, w / 240);
    for (let x = 0; x <= w + step; x += step) {
      ctx.lineTo(x, ridgeY(x, yBase, amp, freq, phase, seed));
    }
    ctx.lineTo(w, h + 2);
    ctx.closePath();
  }

  function dustRibbon(ctx, w, y, amp, thick, phase, seed) {
    ctx.beginPath();
    const step = Math.max(4, w / 160);
    ctx.moveTo(0, y);
    for (let x = 0; x <= w + step; x += step) {
      const yy = y
        + Math.sin(x * 0.011 + phase) * amp
        + (fbm(x * 0.007 + phase * 0.2, seed) - 0.5) * amp * 1.6;
      ctx.lineTo(x, yy);
    }
    for (let x = w; x >= -step; x -= step) {
      const yy = y + thick
        + Math.sin(x * 0.01 + phase + 0.55) * amp * 0.72
        + (fbm(x * 0.008, seed + 2.4) - 0.5) * amp * 1.2;
      ctx.lineTo(x, yy);
    }
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* MARS                                                                */
  /* ------------------------------------------------------------------ */

  function marsSky(ctx, w, h, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.64);
    sky.addColorStop(0, "#2c1016");
    sky.addColorStop(0.2, "#6a241e");
    sky.addColorStop(0.46, "#c04c24");
    sky.addColorStop(0.7, "#e8883c");
    sky.addColorStop(1, "#f2bc68");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunX = w * 0.23;
    const sunY = h * 0.48;
    glowOrb(ctx, sunX, sunY, h * 0.7, rgba(255, 188, 84, 0.5), rgba(255, 110, 36, 0.14));
    glowOrb(ctx, sunX, sunY, h * 0.3, rgba(255, 226, 150, 0.72), rgba(255, 146, 54, 0.18));

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 8; i++) {
      const a = -0.42 + i * 0.12 + Math.sin(t * 0.12 + i) * 0.01;
      const len = h * (0.62 + hash2(i, 2.2) * 0.28);
      const g = ctx.createLinearGradient(sunX, sunY, sunX + Math.cos(a) * len, sunY + Math.sin(a) * len);
      g.addColorStop(0, rgba(255, 196, 110, 0.1));
      g.addColorStop(1, "rgba(255,140,50,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a - 0.035) * len, sunY + Math.sin(a - 0.035) * len);
      ctx.lineTo(sunX + Math.cos(a + 0.035) * len, sunY + Math.sin(a + 0.035) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const pulse = 0.94 + 0.06 * Math.sin(t * 0.65);
    ctx.fillStyle = rgba(255, 236, 190, 0.96 * pulse);
    ctx.beginPath();
    ctx.arc(sunX, sunY, h * 0.046 * pulse, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(255, 250, 230, 0.95);
    ctx.beginPath();
    ctx.arc(sunX - h * 0.008, sunY - h * 0.008, h * 0.022, 0, TAU);
    ctx.fill();

    for (let i = 0; i < 9; i++) {
      const y = h * (0.1 + i * 0.05);
      const drift = t * (5 + i * 1.2);
      ctx.fillStyle = rgba(176 + i * 5, 78 + i * 3, 38, 0.09 + (i % 3) * 0.025);
      dustRibbon(ctx, w, y, 12 + i * 1.4, 18 + i * 2, drift * 0.035 + i, 1.3 + i * 0.7);
      ctx.fill();
    }

    const haze = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.64);
    haze.addColorStop(0, "rgba(232,140,70,0)");
    haze.addColorStop(1, "rgba(214,112,48,0.42)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.36, w, h * 0.3);
  }

  function marsMesas(ctx, w, h, t) {
    const pan = Math.sin(t * 0.05) * w * 0.008;
    ctx.save();
    ctx.translate(pan * 0.3, 0);
    ctx.fillStyle = "#7a3424";
    ctx.beginPath();
    ctx.moveTo(-20, h);
    ctx.lineTo(-20, h * 0.56);
    for (let x = -20; x <= w + 20; x += 6) {
      const y = h * 0.5 + (fbm(x * 0.007, 1.4) - 0.35) * h * 0.1;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 20, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = rgba(96, 40, 26, 0.7);
    ctx.beginPath();
    ctx.moveTo(-20, h);
    ctx.lineTo(-20, h * 0.575);
    for (let x = -20; x <= w + 20; x += 6) {
      const y = h * 0.545 + (fbm(x * 0.009, 3.8) - 0.4) * h * 0.07;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 20, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const fog = ctx.createLinearGradient(0, h * 0.5, 0, h * 0.62);
    fog.addColorStop(0, "rgba(220,130,70,0)");
    fog.addColorStop(1, "rgba(196,96,48,0.28)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, h * 0.5, w, h * 0.14);
  }

  function marsDome(ctx, x, y, r, t, seed) {
    ctx.fillStyle = rgba(36, 12, 6, 0.5);
    ctx.beginPath();
    ctx.ellipse(x + r * 2.05, y + r * 0.28, r * 2.4, r * 0.22, 0, 0, TAU);
    ctx.fill();

    const body = ctx.createRadialGradient(x - r * 0.38, y - r * 0.5, r * 0.06, x, y, r * 1.08);
    body.addColorStop(0, "#f0dcc0");
    body.addColorStop(0.38, "#b89a78");
    body.addColorStop(0.78, "#6a4e3c");
    body.addColorStop(1, "#2e2018");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI, 0);
    ctx.quadraticCurveTo(x + r * 1.02, y + r * 0.24, x, y + r * 0.22);
    ctx.quadraticCurveTo(x - r * 1.02, y + r * 0.24, x - r, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(42, 24, 16, 0.55);
    ctx.lineWidth = Math.max(1, r * 0.03);
    for (let i = 1; i <= 5; i++) {
      ctx.beginPath();
      ctx.ellipse(x, y, r * (i / 5.3), r * 0.3 * (i / 5.3), 0, Math.PI, 0);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r * 0.2);
    ctx.stroke();

    const glow = 0.58 + 0.32 * (0.5 + 0.5 * Math.sin(t * 1.35 + seed));
    ctx.fillStyle = rgba(255, 176, 72, glow);
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(x - r * 0.5 + i * r * 0.22, y - r * 0.06, r * 0.1, r * 0.09);
    }

    ctx.strokeStyle = rgba(255, 206, 130, 0.7);
    ctx.lineWidth = Math.max(1.4, r * 0.045);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.97, Math.PI * 1.02, Math.PI * 1.52);
    ctx.stroke();

    ctx.fillStyle = rgba(255, 240, 210, 0.35);
    ctx.beginPath();
    ctx.ellipse(x - r * 0.28, y - r * 0.42, r * 0.22, r * 0.1, -0.5, 0, TAU);
    ctx.fill();
  }

  function marsModule(ctx, x, y, ww, hh, t, seed) {
    ctx.fillStyle = rgba(36, 12, 6, 0.48);
    ctx.beginPath();
    ctx.ellipse(x + ww * 1.2, y + hh * 0.95, ww * 1.05, hh * 0.16, 0, 0, TAU);
    ctx.fill();

    const g = ctx.createLinearGradient(x, y, x + ww, y + hh);
    g.addColorStop(0, "#d8c4a8");
    g.addColorStop(0.4, "#8e7860");
    g.addColorStop(1, "#3a2a22");
    ctx.fillStyle = g;
    const rad = hh * 0.38;
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + ww - rad, y);
    ctx.quadraticCurveTo(x + ww, y, x + ww, y + rad);
    ctx.lineTo(x + ww, y + hh - rad * 0.4);
    ctx.quadraticCurveTo(x + ww, y + hh, x + ww - rad, y + hh);
    ctx.lineTo(x + rad, y + hh);
    ctx.quadraticCurveTo(x, y + hh, x, y + hh - rad * 0.4);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(40, 24, 16, 0.4);
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const yy = y + (hh * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x + 3, yy);
      ctx.lineTo(x + ww - 3, yy);
      ctx.stroke();
    }

    const on = 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.8 + seed * 3));
    ctx.fillStyle = rgba(255, 168, 64, on);
    const cols = Math.max(2, Math.floor(ww / 15));
    for (let i = 0; i < cols; i++) {
      if (hash2(seed, i) < 0.25) continue;
      ctx.fillRect(x + 8 + i * ((ww - 16) / cols), y + hh * 0.36, 6, 5);
    }

    ctx.fillStyle = "#241c16";
    ctx.fillRect(x + ww * 0.42, y + hh * 0.62, ww * 0.16, hh * 0.38);
    ctx.fillStyle = rgba(255, 190, 90, 0.4 + 0.2 * Math.sin(t * 2.2 + seed));
    ctx.fillRect(x + ww * 0.45, y + hh * 0.68, ww * 0.1, hh * 0.08);

    ctx.strokeStyle = rgba(255, 196, 120, 0.4);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 2);
    ctx.lineTo(x + 2, y + hh - 2);
    ctx.stroke();
  }

  function marsSolar(ctx, x, y, ww, hh) {
    ctx.fillStyle = "#2a241c";
    ctx.fillRect(x + ww * 0.46, y + hh, ww * 0.08, hh * 0.55);
    const g = ctx.createLinearGradient(x, y, x + ww, y + hh);
    g.addColorStop(0, "#163656");
    g.addColorStop(0.5, "#2c628e");
    g.addColorStop(1, "#122844");
    ctx.save();
    ctx.translate(x + ww * 0.5, y + hh * 0.5);
    ctx.rotate(-0.2);
    ctx.fillStyle = g;
    ctx.fillRect(-ww * 0.5, -hh * 0.5, ww, hh);
    ctx.strokeStyle = rgba(150, 200, 230, 0.4);
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(-ww * 0.5, -hh * 0.5 + (hh * i) / 5);
      ctx.lineTo(ww * 0.5, -hh * 0.5 + (hh * i) / 5);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(255, 190, 110, 0.35);
    ctx.strokeRect(-ww * 0.5, -hh * 0.5, ww, hh);
    ctx.restore();
  }

  function marsHabitat(ctx, w, h, t) {
    const base = h * 0.605;
    marsSolar(ctx, w * 0.07, base - h * 0.105, w * 0.095, h * 0.036);
    marsSolar(ctx, w * 0.17, base - h * 0.1, w * 0.085, h * 0.033);
    marsDome(ctx, w * 0.325, base - h * 0.018, h * 0.084, t, 1.2);
    marsModule(ctx, w * 0.40, base - h * 0.058, w * 0.115, h * 0.074, t, 2.1);
    marsModule(ctx, w * 0.52, base - h * 0.05, w * 0.095, h * 0.064, t, 3.4);
    marsDome(ctx, w * 0.665, base - h * 0.008, h * 0.058, t, 4.8);
    marsModule(ctx, w * 0.715, base - h * 0.044, w * 0.072, h * 0.052, t, 5.5);

    ctx.strokeStyle = "#6a5848";
    ctx.lineWidth = Math.max(2.2, h * 0.006);
    ctx.beginPath();
    ctx.moveTo(w * 0.325, base - h * 0.008);
    ctx.lineTo(w * 0.40, base - h * 0.02);
    ctx.moveTo(w * 0.515, base - h * 0.02);
    ctx.lineTo(w * 0.52, base - h * 0.018);
    ctx.moveTo(w * 0.615, base - h * 0.016);
    ctx.lineTo(w * 0.665, base - h * 0.008);
    ctx.stroke();

    ctx.strokeStyle = "#8a7864";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.458, base - h * 0.058);
    ctx.lineTo(w * 0.458, base - h * 0.168);
    ctx.stroke();
    ctx.fillStyle = rgba(255, 80, 50, 0.7 + 0.3 * Math.sin(t * 4));
    ctx.beginPath();
    ctx.arc(w * 0.458, base - h * 0.172, 2.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.458, base - h * 0.155);
    ctx.lineTo(w * 0.474, base - h * 0.134);
    ctx.lineTo(w * 0.442, base - h * 0.134);
    ctx.closePath();
    ctx.fillStyle = "#c8b8a0";
    ctx.fill();
  }

  function marsDunes(ctx, w, h, t) {
    const layers = [
      { y: 0.58, amp: 16, freq: 0.011, seed: 2.2, c0: "#c46834", c1: "#8a3e22", shade: "#6a2c18", pan: 0.18 },
      { y: 0.655, amp: 24, freq: 0.0095, seed: 4.1, c0: "#a44a26", c1: "#6a2e18", shade: "#4e2012", pan: 0.42 },
      { y: 0.745, amp: 32, freq: 0.008, seed: 6.6, c0: "#82361c", c1: "#4e2214", shade: "#34160c", pan: 0.72 },
      { y: 0.85, amp: 26, freq: 0.0088, seed: 8.8, c0: "#5c2814", c1: "#2e120a", shade: "#1c0c08", pan: 1.0 },
    ];
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const amp = L.amp * (h / 540);
      const pan = Math.sin(t * 0.07 + i) * w * 0.006 * L.pan;
      ctx.save();
      ctx.translate(pan, 0);
      duneRidge(ctx, w, h, h * L.y, amp, L.freq, t * 0.015, L.seed);
      const g = ctx.createLinearGradient(0, h * L.y - 24, 0, h);
      g.addColorStop(0, L.c0);
      g.addColorStop(0.45, L.c1);
      g.addColorStop(1, L.shade);
      ctx.fillStyle = g;
      ctx.fill();

      ctx.save();
      ctx.clip();
      const specks = 90 + i * 28;
      for (let s = 0; s < specks; s++) {
        const sx = hash2(s, L.seed) * w;
        const sy = h * L.y + hash2(s, L.seed + 1) * h * (1 - L.y);
        const lit = hash2(s, L.seed + 2);
        ctx.fillStyle = lit > 0.55 ? rgba(230, 150, 86, 0.2) : rgba(30, 10, 6, 0.26);
        ctx.beginPath();
        ctx.ellipse(sx, sy, 1.2 + lit * 2.6, 0.8 + lit * 1.2, lit, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = rgba(255, 186, 108, 0.28 + i * 0.04);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const step = Math.max(3, w / 240);
      ctx.moveTo(0, ridgeY(0, h * L.y, amp, L.freq, t * 0.015, L.seed));
      for (let x = 0; x <= w; x += step) {
        ctx.lineTo(x, ridgeY(x, h * L.y, amp, L.freq, t * 0.015, L.seed));
      }
      ctx.stroke();

      ctx.strokeStyle = rgba(40, 12, 6, 0.28);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, ridgeY(0, h * L.y, amp, L.freq, t * 0.015, L.seed) + 8);
      for (let x = 0; x <= w; x += step) {
        ctx.lineTo(x, ridgeY(x, h * L.y, amp, L.freq, t * 0.015, L.seed) + 9);
      }
      ctx.stroke();
      ctx.restore();

      if (i < layers.length - 1) {
        const haze = ctx.createLinearGradient(0, h * L.y, 0, h * (L.y + 0.08));
        haze.addColorStop(0, rgba(210, 120, 60, 0.12));
        haze.addColorStop(1, "rgba(180,80,40,0)");
        ctx.fillStyle = haze;
        ctx.fillRect(0, h * L.y, w, h * 0.08);
      }
    }
  }

  function marsRocks(ctx, w, h) {
    const rocks = [
      [0.035, 0.90, 0.075, 0.048],
      [0.12, 0.945, 0.052, 0.032],
      [0.20, 0.97, 0.03, 0.02],
      [0.85, 0.905, 0.085, 0.052],
      [0.95, 0.95, 0.062, 0.036],
      [0.76, 0.972, 0.042, 0.026],
    ];
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      const x = r[0] * w;
      const y = r[1] * h;
      const rx = r[2] * w;
      const ry = r[3] * h;
      ctx.fillStyle = rgba(24, 8, 4, 0.55);
      ctx.beginPath();
      ctx.ellipse(x + rx * 1.55, y + ry * 0.32, rx * 1.7, ry * 0.34, 0, 0, TAU);
      ctx.fill();
      const g = ctx.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 2, x, y, rx);
      g.addColorStop(0, "#9a5430");
      g.addColorStop(0.55, "#5a2c18");
      g.addColorStop(1, "#24100a");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, -0.22, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(255, 176, 96, 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, -0.22, Math.PI * 0.95, Math.PI * 1.55);
      ctx.stroke();
    }
  }

  function marsDust(ctx, w, h, t) {
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 0; i < 110; i++) {
      const spd = 70 + hash2(i, 1.1) * 150;
      const x = ((hash2(i, 2.2) * w + t * spd) % (w + 80)) - 40;
      const y = hash2(i, 3.3) * h * 0.94 + Math.sin(t * 1.3 + i) * 6;
      const len = 10 + hash2(i, 4.4) * 30;
      const a = 0.08 + hash2(i, 5.5) * 0.24;
      ctx.strokeStyle = rgba(255, 196, 120, a);
      ctx.lineWidth = 0.8 + hash2(i, 6.6) * 1.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + len * 0.08);
      ctx.stroke();
    }
    for (let i = 0; i < 80; i++) {
      const spd = 18 + hash2(i, 7.1) * 36;
      const x = ((hash2(i, 8.2) * w + t * spd) % (w + 20)) - 10;
      const y = (hash2(i, 9.3) * h + Math.sin(t * 0.8 + i) * 10 + h) % h;
      const r = 0.6 + hash2(i, 10.4) * 1.9;
      ctx.fillStyle = rgba(255, 210, 150, 0.18 + hash2(i, 11.5) * 0.32);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    const veil = ctx.createLinearGradient(0, 0, w, 0);
    veil.addColorStop(0, "rgba(255,150,60,0.12)");
    veil.addColorStop(0.32, "rgba(255,140,50,0.03)");
    veil.addColorStop(1, "rgba(70,20,10,0.14)");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
  }

  function drawMars(ctx, w, h, t) {
    t = satTime(t);
    resetCtx(ctx);
    ctx.fillStyle = "#2c1016";
    ctx.fillRect(0, 0, w, h);
    marsSky(ctx, w, h, t);
    marsMesas(ctx, w, h, t);
    marsDunes(ctx, w, h, t);
    marsHabitat(ctx, w, h, t);
    marsRocks(ctx, w, h);
    marsDust(ctx, w, h, t);
    vignette(ctx, w, h, 0.4, 0.26, 0.46);
    grain(ctx, w, h, t, 180, 0.042);
    resetCtx(ctx);
  }

  /* ------------------------------------------------------------------ */
  /* STUDIO                                                              */
  /* ------------------------------------------------------------------ */

  function studioLedContent(ctx, x, y, ww, hh, t) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, ww, hh);
    ctx.clip();

    const bg = ctx.createLinearGradient(x, y, x + ww, y + hh);
    bg.addColorStop(0, "#061820");
    bg.addColorStop(0.45, "#0a2c3c");
    bg.addColorStop(1, "#08202c");
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, ww, hh);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 7; k++) {
      const cx = x + ww * (0.12 + k * 0.13) + Math.sin(t * 0.45 + k * 0.9) * ww * 0.04;
      const cy = y + hh * (0.3 + 0.28 * Math.sin(t * 0.38 + k * 1.1));
      const rr = hh * (0.22 + 0.08 * Math.sin(t * 0.7 + k));
      const hue = k % 2 === 0;
      glowOrb(
        ctx, cx, cy, rr,
        hue ? rgba(70, 230, 255, 0.4) : rgba(180, 240, 255, 0.28),
        hue ? rgba(20, 90, 160, 0.1) : rgba(40, 120, 180, 0.08)
      );
    }
    ctx.restore();

    for (let i = 0; i < 6; i++) {
      const yy = y + hh * (0.12 + i * 0.14) + Math.sin(t * 0.8 + i) * 6;
      const g = ctx.createLinearGradient(x, yy, x + ww, yy);
      g.addColorStop(0, "rgba(40,160,210,0)");
      g.addColorStop(0.5, rgba(90, 220, 255, 0.12 + 0.06 * Math.sin(t + i)));
      g.addColorStop(1, "rgba(40,160,210,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x, yy, ww, hh * 0.035);
    }

    ctx.strokeStyle = rgba(190, 245, 255, 0.7);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const px = x + (i / 90) * ww;
      const py = y + hh * 0.5
        + Math.sin(i * 0.18 + t * 2.2) * hh * 0.13
        + Math.sin(i * 0.06 - t * 1.2) * hh * 0.05;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = rgba(80, 210, 255, 0.35);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const px = x + (i / 90) * ww;
      const py = y + hh * 0.62
        + Math.sin(i * 0.14 - t * 1.7) * hh * 0.08;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const hx = x + ww * 0.5 + Math.sin(t * 0.28) * 10;
    const hy = y + hh * 0.4;
    ctx.strokeStyle = rgba(150, 235, 255, 0.55);
    ctx.lineWidth = 1.5;
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.ellipse(hx, hy, hh * 0.08 * r, hh * 0.05 * r, t * 0.15, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(hx, hy, hh * 0.035, 0, TAU);
    ctx.stroke();

    const cols = 48;
    const rows = 18;
    const cw = ww / cols;
    const ch = hh / rows;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const n = 0.5 + 0.5 * Math.sin(i * 0.4 + j * 0.33 + t * 1.5);
        ctx.fillStyle = rgba(40, 140, 180, 0.05 + n * 0.08);
        ctx.fillRect(x + i * cw + 0.7, y + j * ch + 0.7, cw - 1.4, ch - 1.4);
      }
    }

    const scan = y + ((t * 42) % hh);
    const sg = ctx.createLinearGradient(0, scan - 10, 0, scan + 10);
    sg.addColorStop(0, "rgba(160,230,255,0)");
    sg.addColorStop(0.5, "rgba(190,245,255,0.18)");
    sg.addColorStop(1, "rgba(160,230,255,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(x, scan - 10, ww, 20);

    ctx.restore();
  }

  function studioSoftbox(ctx, x, y, ww, hh, t, seed) {
    const flick = 0.9 + 0.1 * Math.sin(t * 1.7 + seed);
    ctx.fillStyle = "#151c24";
    ctx.fillRect(x - 5, y - 4, ww + 10, hh + 10);
    const g = ctx.createLinearGradient(x, y, x, y + hh);
    g.addColorStop(0, rgba(236, 250, 255, 0.96 * flick));
    g.addColorStop(1, rgba(150, 214, 240, 0.82 * flick));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, ww, hh);
    ctx.strokeStyle = rgba(210, 236, 248, 0.55);
    ctx.strokeRect(x, y, ww, hh);
    glowOrb(ctx, x + ww * 0.5, y + hh * 0.7, ww * 0.9, rgba(190, 234, 255, 0.3 * flick), rgba(80, 160, 210, 0.05));
  }

  function studioShaft(ctx, x, y, ww, h, t, seed) {
    const flick = 0.85 + 0.15 * Math.sin(t * 1.5 + seed);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createLinearGradient(0, y, 0, h);
    g.addColorStop(0, rgba(180, 226, 255, 0.14 * flick));
    g.addColorStop(0.55, rgba(120, 190, 230, 0.05 * flick));
    g.addColorStop(1, "rgba(80,140,180,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ww, y);
    ctx.lineTo(x + ww + ww * 0.6, h);
    ctx.lineTo(x - ww * 0.6, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawStudio(ctx, w, h, t) {
    t = satTime(t);
    resetCtx(ctx);

    const wall = ctx.createLinearGradient(0, 0, 0, h);
    wall.addColorStop(0, "#0a1016");
    wall.addColorStop(0.55, "#101820");
    wall.addColorStop(1, "#080c12");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "#0b131a";
    ctx.fillRect(0, 0, w, h * 0.12);
    ctx.strokeStyle = rgba(70, 100, 120, 0.38);
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const x = w * (0.08 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + w * 0.04, h * 0.12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + w * 0.08, 0);
      ctx.lineTo(x + w * 0.04, h * 0.12);
      ctx.stroke();
    }
    ctx.fillStyle = "#151e28";
    ctx.fillRect(0, h * 0.115, w, h * 0.012);

    const boxes = [
      [0.10, 0.025, 0.16, 0.055],
      [0.42, 0.02, 0.16, 0.06],
      [0.74, 0.025, 0.16, 0.055],
    ];
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      studioSoftbox(ctx, b[0] * w, b[1] * h, b[2] * w, b[3] * h, t, i * 1.7);
      studioShaft(ctx, b[0] * w, (b[1] + b[3]) * h, b[2] * w, h, t, i);
    }

    const side = ctx.createLinearGradient(0, 0, w * 0.08, 0);
    side.addColorStop(0, "#070c12");
    side.addColorStop(1, "#101820");
    ctx.fillStyle = side;
    ctx.fillRect(0, h * 0.12, w * 0.06, h * 0.52);
    const sideR = ctx.createLinearGradient(w, 0, w * 0.92, 0);
    sideR.addColorStop(0, "#070c12");
    sideR.addColorStop(1, "#101820");
    ctx.fillStyle = sideR;
    ctx.fillRect(w * 0.94, h * 0.12, w * 0.06, h * 0.52);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = "#1a2630";
      ctx.fillRect(w * 0.012, h * (0.16 + i * 0.055), w * 0.032, h * 0.032);
      ctx.fillRect(w * 0.956, h * (0.16 + i * 0.055), w * 0.032, h * 0.032);
      ctx.fillStyle = rgba(80, 200, 230, 0.25 + 0.2 * Math.sin(t * 1.4 + i));
      ctx.fillRect(w * 0.018, h * (0.17 + i * 0.055), w * 0.02, 3);
    }

    const ledX = w * 0.07;
    const ledY = h * 0.145;
    const ledW = w * 0.86;
    const ledH = h * 0.475;
    ctx.fillStyle = "#060a10";
    ctx.fillRect(ledX - 10, ledY - 10, ledW + 20, ledH + 20);
    ctx.strokeStyle = rgba(90, 150, 180, 0.5);
    ctx.lineWidth = 2;
    ctx.strokeRect(ledX - 10, ledY - 10, ledW + 20, ledH + 20);
    studioLedContent(ctx, ledX, ledY, ledW, ledH, t);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    glowOrb(ctx, w * 0.5, ledY + ledH, w * 0.42, rgba(60, 180, 220, 0.12), rgba(20, 60, 90, 0.02));
    ctx.restore();

    const floorY = h * 0.635;
    const floor = ctx.createLinearGradient(0, floorY, 0, h);
    floor.addColorStop(0, "#1a2834");
    floor.addColorStop(0.3, "#121c26");
    floor.addColorStop(1, "#080c12");
    ctx.fillStyle = floor;
    ctx.fillRect(0, floorY, w, h - floorY);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, floorY, w, h - floorY);
    ctx.clip();
    ctx.translate(0, floorY * 2);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.42;
    studioLedContent(ctx, ledX, ledY, ledW, ledH, t);
    ctx.globalAlpha = 0.22;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      studioSoftbox(ctx, b[0] * w, b[1] * h, b[2] * w, b[3] * h, t, i * 1.7);
    }
    ctx.restore();

    const fade = ctx.createLinearGradient(0, floorY, 0, h);
    fade.addColorStop(0, "rgba(14,22,30,0.08)");
    fade.addColorStop(0.4, "rgba(10,16,22,0.28)");
    fade.addColorStop(1, "rgba(6,8,12,0.55)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, floorY, w, h - floorY);

    ctx.strokeStyle = rgba(110, 170, 200, 0.14);
    ctx.lineWidth = 1;
    const vanishX = w * 0.5;
    for (let i = -10; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(vanishX, floorY);
      ctx.lineTo(vanishX + i * w * 0.09, h);
      ctx.stroke();
    }
    for (let i = 1; i <= 7; i++) {
      const yy = floorY + Math.pow(i / 7, 1.35) * (h - floorY);
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(w, yy);
      ctx.stroke();
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = rgba(180, 230, 255, 0.1);
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.84, w * 0.3, h * 0.045, 0, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 40; i++) {
      const x = hash2(i, 1.4) * w;
      const y = h * 0.18 + hash2(i, 2.5) * h * 0.7;
      const drift = Math.sin(t * 0.6 + i) * 8;
      ctx.fillStyle = rgba(190, 230, 255, 0.08 + hash2(i, 3.6) * 0.12);
      ctx.beginPath();
      ctx.arc(x + drift, y + ((t * 8 + i * 13) % 20), 0.8 + hash2(i, 4.7), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    const cool = ctx.createLinearGradient(0, 0, w, h);
    cool.addColorStop(0, "rgba(80,180,220,0.07)");
    cool.addColorStop(0.5, "rgba(0,0,0,0)");
    cool.addColorStop(1, "rgba(40,80,120,0.08)");
    ctx.fillStyle = cool;
    ctx.fillRect(0, 0, w, h);

    vignette(ctx, w, h, 0.36, 0.5, 0.42);
    grain(ctx, w, h, t, 160, 0.032);
    resetCtx(ctx);
  }

  /* ------------------------------------------------------------------ */
  /* CYBER                                                               */
  /* ------------------------------------------------------------------ */

  const NEON = [
    [255, 58, 196],
    [48, 236, 255],
    [255, 176, 64],
    [255, 90, 140],
    [120, 255, 220],
  ];

  function neonColor(i, a) {
    const c = NEON[i % NEON.length];
    return rgba(c[0], c[1], c[2], a == null ? 1 : a);
  }

  function drawCyberSky(ctx, w, h, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, "#040510");
    sky.addColorStop(0.32, "#0b1026");
    sky.addColorStop(0.58, "#1a1230");
    sky.addColorStop(1, "#2a1630");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 100; i++) {
      const x = hash2(i, 0.4) * w;
      const y = hash2(i, 1.4) * h * 0.4;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1.2 + hash2(i, 2.1) * 3) + i));
      ctx.fillStyle = rgba(210, 220, 255, 0.25 + tw * 0.55);
      const s = hash2(i, 3.2) > 0.85 ? 1.8 : 1.1;
      ctx.fillRect(x, y, s, s);
    }

    glowOrb(ctx, w * 0.16, h * 0.58, h * 0.46, rgba(255, 40, 160, 0.2), rgba(80, 20, 80, 0.04));
    glowOrb(ctx, w * 0.82, h * 0.54, h * 0.5, rgba(40, 200, 255, 0.18), rgba(20, 40, 90, 0.04));
    glowOrb(ctx, w * 0.5, h * 0.64, h * 0.55, rgba(255, 140, 50, 0.1), rgba(40, 10, 30, 0.03));
  }

  function drawBuilding(ctx, b, t, fog, reflect) {
    const x = b.x;
    const y = b.y;
    const ww = b.w;
    const hh = b.h;
    const shade = reflect ? 0.55 : 1;
    const side = Math.max(5, ww * 0.08);

    ctx.fillStyle = rgb((b.cr - 6) * shade, (b.cg - 4) * shade, (b.cb - 2) * shade);
    ctx.beginPath();
    ctx.moveTo(x + ww, y);
    ctx.lineTo(x + ww + side, y - side * 0.35);
    ctx.lineTo(x + ww + side, y + hh - side * 0.35);
    ctx.lineTo(x + ww, y + hh);
    ctx.closePath();
    ctx.fill();

    const face = ctx.createLinearGradient(x, y, x + ww, y);
    face.addColorStop(0, rgb((b.cr + 8) * shade, (b.cg + 10) * shade, (b.cb + 16) * shade));
    face.addColorStop(1, rgb(b.cr * shade, b.cg * shade, b.cb * shade));
    ctx.fillStyle = face;
    ctx.fillRect(x, y, ww, hh);

    if (b.roof) {
      ctx.fillStyle = rgb((b.cr + 12) * shade, (b.cg + 14) * shade, (b.cb + 18) * shade);
      ctx.fillRect(x + ww * 0.16, y - b.roof, ww * 0.24, b.roof);
      ctx.fillRect(x + ww * 0.54, y - b.roof * 0.62, ww * 0.18, b.roof * 0.62);
    }
    if (b.antenna) {
      ctx.strokeStyle = rgba(160, 180, 210, 0.55 * shade);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + ww * 0.5, y);
      ctx.lineTo(x + ww * 0.5, y - b.antenna);
      ctx.stroke();
      const blink = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 5 + b.seed));
      ctx.fillStyle = rgba(255, 60, 70, blink * shade);
      ctx.beginPath();
      ctx.arc(x + ww * 0.5, y - b.antenna, 2, 0, TAU);
      ctx.fill();
    }

    const cols = Math.max(2, Math.floor(ww / 9));
    const rows = Math.max(3, Math.floor(hh / 11));
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (hash2(b.seed + i * 0.7, j * 1.3) < 0.32) continue;
        const flicker = hash2(b.seed, i + j) > 0.92
          ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 7 + i * 2 + j))
          : 0.75 + 0.25 * Math.sin(t * 0.8 + i + j);
        const warm = hash2(i, b.seed + j) > 0.55;
        ctx.fillStyle = warm
          ? rgba(255, 196, 110, 0.58 * flicker * shade)
          : rgba(120, 220, 255, 0.52 * flicker * shade);
        ctx.fillRect(x + 3 + i * ((ww - 6) / cols), y + 5 + j * ((hh - 8) / rows), 3.2, 4.2);
      }
    }

    if (b.neon >= 0) {
      const flick = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(t * (2.4 + b.seed) + b.seed * 4));
      const nw = Math.min(ww * 0.74, 58);
      const nh = Math.min(hh * 0.15, 16);
      const nx = x + (ww - nw) * 0.5;
      const ny = y + hh * (0.16 + (b.seed % 1) * 0.28);
      ctx.save();
      ctx.globalAlpha = flick * shade;
      ctx.shadowColor = neonColor(b.neon, 1);
      ctx.shadowBlur = reflect ? 8 : 18;
      ctx.fillStyle = neonColor(b.neon, 0.95);
      ctx.fillRect(nx, ny, nw, nh);
      ctx.shadowBlur = 0;
      ctx.fillStyle = rgba(255, 255, 255, 0.88);
      ctx.font = "bold " + Math.max(8, nh * 0.62) + "px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.label, nx + nw * 0.5, ny + nh * 0.52);
      ctx.restore();
    }

    if (b.strip) {
      ctx.save();
      ctx.shadowColor = neonColor(b.stripCol, 1);
      ctx.shadowBlur = reflect ? 6 : 14;
      ctx.fillStyle = neonColor(b.stripCol, 0.92 * shade);
      ctx.fillRect(x + 1, y + 4, 2.6, hh - 8);
      ctx.fillRect(x + ww - 3.6, y + 4, 2.6, hh - 8);
      ctx.restore();
    }

    if (fog > 0) {
      ctx.fillStyle = rgba(16, 14, 34, fog);
      ctx.fillRect(x - 1, y - (b.roof || 0) - (b.antenna || 0), ww + side + 2, hh + (b.roof || 0) + (b.antenna || 0));
    }
  }

  function makeSkyline(w, h, seed, yBase, minH, maxH, minW, maxW, count, neonChance) {
    const list = [];
    let x = -36;
    const labels = ["NEON", "24H", "BAR", "CYBER", "RAIN", "NITE", "ARC", "VOID", "PULSE", "GRID"];
    for (let i = 0; i < count && x < w + 40; i++) {
      const bw = minW + hash2(i, seed) * (maxW - minW);
      const bh = minH + hash2(i, seed + 1.7) * (maxH - minH);
      const tone = 9 + hash2(i, seed + 2.2) * 16;
      const hasNeon = hash2(i, seed + 3.3) < neonChance;
      list.push({
        x: x,
        y: yBase - bh,
        w: bw,
        h: bh,
        cr: tone,
        cg: tone + 4,
        cb: tone + 14,
        roof: hash2(i, seed + 4) > 0.5 ? 8 + hash2(i, seed + 5) * 18 : 0,
        antenna: hash2(i, seed + 6) > 0.58 ? 12 + hash2(i, seed + 7) * 26 : 0,
        neon: hasNeon ? Math.floor(hash2(i, seed + 8) * NEON.length) : -1,
        label: labels[Math.floor(hash2(i, seed + 9) * labels.length)],
        strip: hash2(i, seed + 10) > 0.52,
        stripCol: Math.floor(hash2(i, seed + 11) * NEON.length),
        seed: seed + i * 0.37,
      });
      x += bw + 3 + hash2(i, seed + 12) * 10;
    }
    return list;
  }

  function drawSkyline(ctx, buildings, t, fog, pan, reflect) {
    ctx.save();
    ctx.translate(pan, 0);
    for (let i = 0; i < buildings.length; i++) {
      drawBuilding(ctx, buildings[i], t, fog, reflect);
    }
    ctx.restore();
  }

  function cyberStreet(ctx, w, h, horizon) {
    const g = ctx.createLinearGradient(0, horizon, 0, h);
    g.addColorStop(0, "#14121e");
    g.addColorStop(0.22, "#0c0c14");
    g.addColorStop(1, "#06060a");
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, w, h - horizon);

    ctx.strokeStyle = rgba(90, 100, 130, 0.16);
    ctx.lineWidth = 1;
    const vanishX = w * 0.5;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(vanishX, horizon);
      ctx.lineTo(vanishX + i * w * 0.12, h);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(255, 210, 80, 0.14);
    ctx.fillRect(w * 0.47, horizon, w * 0.012, h - horizon);
    ctx.fillRect(w * 0.518, horizon, w * 0.012, h - horizon);
  }

  function cyberRain(ctx, w, h, t) {
    ctx.save();
    ctx.lineCap = "round";
    for (let i = 0; i < 170; i++) {
      const spd = 520 + hash2(i, 1.2) * 380;
      const x0 = hash2(i, 2.3) * (w + 80);
      const y = ((hash2(i, 3.4) * (h + 60) + t * spd) % (h + 60)) - 30;
      const x = x0 - y * 0.18;
      const len = 10 + hash2(i, 4.5) * 18;
      const a = 0.12 + hash2(i, 5.6) * 0.3;
      const tint = hash2(i, 6.7);
      ctx.strokeStyle = tint > 0.66
        ? rgba(255, 90, 200, a)
        : tint > 0.33
          ? rgba(80, 230, 255, a)
          : rgba(210, 220, 255, a);
      ctx.lineWidth = 0.8 + hash2(i, 7.8) * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - len * 0.18, y + len);
      ctx.stroke();
    }
    for (let i = 0; i < 56; i++) {
      const spd = 780 + hash2(i, 8.1) * 260;
      const y = ((hash2(i, 9.2) * (h + 80) + t * spd) % (h + 80)) - 40;
      const x = hash2(i, 10.3) * w - y * 0.2;
      ctx.strokeStyle = rgba(230, 240, 255, 0.3);
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  function cyberFog(ctx, w, h, t) {
    for (let i = 0; i < 6; i++) {
      const y = h * (0.38 + i * 0.07);
      ctx.fillStyle = rgba(36, 32, 64, 0.1 + i * 0.018);
      dustRibbon(ctx, w, y, 14, 30 + i * 6, t * 0.28 + i, 4 + i);
      ctx.fill();
    }
    const low = ctx.createLinearGradient(0, h * 0.52, 0, h * 0.78);
    low.addColorStop(0, "rgba(20,16,40,0)");
    low.addColorStop(1, "rgba(16,14,32,0.34)");
    ctx.fillStyle = low;
    ctx.fillRect(0, h * 0.52, w, h * 0.28);
  }

  function cyberTraffic(ctx, w, h, t, horizon) {
    for (let i = 0; i < 9; i++) {
      const dir = hash2(i, 1.5) > 0.5 ? 1 : -1;
      const spd = 40 + hash2(i, 2.5) * 70;
      const x = ((hash2(i, 3.5) * w + t * spd * dir) % (w + 80) + (w + 80)) % (w + 80) - 40;
      const y = horizon + 10 + hash2(i, 4.5) * (h - horizon) * 0.32;
      const col = NEON[i % NEON.length];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = rgba(col[0], col[1], col[2], 0.6);
      ctx.fillRect(x, y, 18 + hash2(i, 5.5) * 18, 2.2);
      glowOrb(ctx, x + 8, y, 18, rgba(col[0], col[1], col[2], 0.28), rgba(col[0], col[1], col[2], 0.04));
      ctx.restore();
    }
  }

  const cyberCache = { canvas: null, w: 0, h: 0 };

  function drawCyber(ctx, w, h, t) {
    t = satTime(t);
    resetCtx(ctx);
    if (!cyberCache.canvas || cyberCache.w !== w || cyberCache.h !== h) {
      cyberCache.canvas = document.createElement("canvas");
      cyberCache.canvas.width = w;
      cyberCache.canvas.height = h;
      cyberCache.w = w;
      cyberCache.h = h;
      drawCyberStatic(cyberCache.canvas.getContext("2d"), w, h, 0.8);
    }
    ctx.drawImage(cyberCache.canvas, 0, 0);
    cyberRain(ctx, w, h, t);
    grain(ctx, w, h, t, 90, 0.03);
    resetCtx(ctx);
  }

  function drawCyberStatic(ctx, w, h, t) {
    t = satTime(t);
    resetCtx(ctx);
    ctx.fillStyle = "#040510";
    ctx.fillRect(0, 0, w, h);

    drawCyberSky(ctx, w, h, t);

    const horizon = h * 0.64;
    const cam = Math.sin(t * 0.09) * w * 0.012;
    const far = makeSkyline(w, h, 2.2, horizon - h * 0.02, h * 0.14, h * 0.32, w * 0.028, w * 0.068, 30, 0.2);
    const mid = makeSkyline(w, h, 5.5, horizon + h * 0.01, h * 0.22, h * 0.44, w * 0.045, w * 0.095, 20, 0.5);
    const near = makeSkyline(w, h, 8.8, horizon + h * 0.035, h * 0.28, h * 0.54, w * 0.07, w * 0.135, 12, 0.75);

    drawSkyline(ctx, far, t, 0.42, cam * 0.25, false);
    cyberFog(ctx, w, h, t);
    drawSkyline(ctx, mid, t, 0.18, cam * 0.55, false);
    drawSkyline(ctx, near, t, 0.05, cam, false);

    cyberStreet(ctx, w, h, horizon);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, w, h - horizon);
    ctx.clip();
    ctx.translate(0, horizon * 2);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.46;
    drawSkyline(ctx, far, t, 0.18, cam * 0.25, true);
    drawSkyline(ctx, mid, t, 0.08, cam * 0.55, true);
    drawSkyline(ctx, near, t, 0.02, cam, true);
    ctx.restore();

    const wet = ctx.createLinearGradient(0, horizon, 0, h);
    wet.addColorStop(0, "rgba(8,8,16,0.12)");
    wet.addColorStop(0.35, "rgba(6,6,12,0.32)");
    wet.addColorStop(1, "rgba(4,4,8,0.55)");
    ctx.fillStyle = wet;
    ctx.fillRect(0, horizon, w, h - horizon);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 14; i++) {
      const px = hash2(i, 12.2) * w;
      const col = NEON[i % NEON.length];
      const g = ctx.createLinearGradient(px, horizon, px, h);
      g.addColorStop(0, rgba(col[0], col[1], col[2], 0.16));
      g.addColorStop(1, rgba(col[0], col[1], col[2], 0));
      ctx.fillStyle = g;
      ctx.fillRect(px, horizon, 3 + hash2(i, 16) * 5, h - horizon);
    }
    for (let i = 0; i < 8; i++) {
      const px = hash2(i, 12.8) * w;
      const py = horizon + h * 0.1 + hash2(i, 13.3) * h * 0.22;
      const col = NEON[i % NEON.length];
      ctx.fillStyle = rgba(col[0], col[1], col[2], 0.12 + 0.05 * Math.sin(t * 1.4 + i));
      ctx.beginPath();
      ctx.ellipse(px, py, 34 + hash2(i, 14) * 46, 5 + hash2(i, 15) * 4, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    cyberTraffic(ctx, w, h, t, horizon);

    const signs = [
      { x: 0.055, y: 0.26, w: 0.072, h: 0.24, c: 0, label: "夜" },
      { x: 0.875, y: 0.22, w: 0.068, h: 0.28, c: 1, label: "雨" },
      { x: 0.455, y: 0.2, w: 0.095, h: 0.082, c: 2, label: "24H" },
    ];
    for (let i = 0; i < signs.length; i++) {
      const s = signs[i];
      const flick = 0.82 + 0.18 * Math.sin(t * 3.1 + i * 2);
      ctx.save();
      ctx.globalAlpha = flick;
      ctx.shadowColor = neonColor(s.c, 1);
      ctx.shadowBlur = 20;
      ctx.fillStyle = neonColor(s.c, 0.94);
      ctx.fillRect(s.x * w, s.y * h, s.w * w, s.h * h);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff";
      ctx.font = "bold " + Math.max(12, h * 0.03) + "px 'Microsoft YaHei', 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s.label, (s.x + s.w * 0.5) * w, (s.y + s.h * 0.5) * h);
      ctx.restore();
    }

    vignette(ctx, w, h, 0.48, 0.5, 0.4);
    resetCtx(ctx);
  }

  /* ------------------------------------------------------------------ */
  /* STATION                                                             */
  /* ------------------------------------------------------------------ */

  function earthTextures(size) {
    const key = "earth:" + size;
    if (texCache[key]) return texCache[key];
    const surf = makeOffscreen(size, size);
    const clouds = makeOffscreen(size, size);
    const sctx = surf.getContext("2d");
    const cctx = clouds.getContext("2d");
    const simg = sctx.createImageData(size, size);
    const cimg = cctx.createImageData(size, size);
    const R = size * 0.5;
    const tilt = 0.18;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - R) / R;
        const dy = (y + 0.5 - R) / R;
        const r2 = dx * dx + dy * dy;
        const i = (y * size + x) * 4;
        if (r2 > 1) {
          simg.data[i + 3] = 0;
          cimg.data[i + 3] = 0;
          continue;
        }
        const z = Math.sqrt(Math.max(0, 1 - r2));
        const dy2 = dy * ct - z * st;
        const z2 = dy * st + z * ct;
        const lat = Math.asin(clamp(dy2, -1, 1));
        const lon = Math.atan2(dx, z2);
        const n = fbm(lon * 1.55 + 3.4, lat * 2.05 + 1.2);
        const n2 = fbm(lon * 3.3 + 7.6, lat * 3.7 + 0.8);
        const land = n * 0.68 + n2 * 0.32;
        const ice = Math.abs(lat) > 1.30 - n * 0.05;
        let r;
        let g;
        let b;
        if (ice) {
          r = 228; g = 236; b = 242;
        } else if (land > 0.552) {
          const elev = clamp((land - 0.552) / 0.34, 0, 1);
          r = lerp(34, 158, elev * 0.5 + n2 * 0.2);
          g = lerp(92, 132, 1 - elev * 0.28);
          b = lerp(40, 58, elev);
          if (n2 > 0.6) {
            r = lerp(r, 46, 0.35);
            g = lerp(g, 78, 0.35);
            b = lerp(b, 38, 0.35);
          }
          if (Math.abs(lat) < 0.4 && n2 > 0.55) {
            r = lerp(r, 178, 0.5);
            g = lerp(g, 142, 0.5);
            b = lerp(b, 74, 0.5);
          }
        } else {
          const deep = smoothstep(0.552, 0.38, land);
          r = lerp(18, 6, deep);
          g = lerp(82, 32, deep);
          b = lerp(164, 78, deep);
        }
        const ndot = clamp(dx * -0.38 + dy * -0.22 + z * 0.92, 0, 1);
        const shade = 0.36 + 0.64 * ndot;
        const limb = 0.52 + 0.48 * z;
        simg.data[i] = r * shade * limb;
        simg.data[i + 1] = g * shade * limb;
        simg.data[i + 2] = b * shade * limb;
        simg.data[i + 3] = 255;

        const cn = fbm(lon * 2.4 + 1.1, lat * 3.1 + 0.4);
        const cn2 = fbm(lon * 5.1 + 2.2, lat * 5.8);
        const cloud = smoothstep(0.52, 0.72, cn * 0.68 + cn2 * 0.32);
        cimg.data[i] = 246;
        cimg.data[i + 1] = 249;
        cimg.data[i + 2] = 255;
        cimg.data[i + 3] = cloud * 200 * (0.35 + 0.65 * z);
      }
    }
    sctx.putImageData(simg, 0, 0);
    cctx.putImageData(cimg, 0, 0);
    texCache[key] = { surf: surf, clouds: clouds };
    return texCache[key];
  }

  function stationCabin(ctx, w, h, t) {
    const metal = ctx.createLinearGradient(0, 0, w, h);
    metal.addColorStop(0, "#1e2832");
    metal.addColorStop(0.45, "#141c26");
    metal.addColorStop(1, "#0b1016");
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = rgba(78, 94, 112, 0.32);
    ctx.lineWidth = 1;
    const gx = Math.max(36, w / 18);
    const gy = Math.max(28, h / 14);
    for (let x = 0; x <= w; x += gx) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += gy) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#1a2430";
    ctx.fillRect(0, 0, w, h * 0.085);
    ctx.fillRect(0, h * 0.915, w, h * 0.085);
    const strip = ctx.createLinearGradient(0, 0, 0, h * 0.08);
    strip.addColorStop(0, rgba(190, 224, 255, 0.22));
    strip.addColorStop(1, rgba(80, 120, 160, 0.02));
    ctx.fillStyle = strip;
    ctx.fillRect(w * 0.12, h * 0.018, w * 0.76, h * 0.03);

    for (let i = 0; i < 10; i++) {
      const on = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (1.5 + i * 0.3) + i));
      ctx.fillStyle = i % 3 === 0 ? rgba(80, 220, 255, on) : rgba(255, 180, 70, on * 0.8);
      ctx.beginPath();
      ctx.arc(w * (0.08 + i * 0.09), h * 0.055, 2.4, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = "#101820";
    ctx.fillRect(0, h * 0.18, w * 0.095, h * 0.64);
    ctx.fillRect(w * 0.905, h * 0.18, w * 0.095, h * 0.64);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = "#1a2632";
      ctx.fillRect(w * 0.016, h * (0.22 + i * 0.08), w * 0.062, h * 0.055);
      ctx.fillRect(w * 0.922, h * (0.22 + i * 0.08), w * 0.062, h * 0.055);
      ctx.fillStyle = rgba(60, 200, 255, 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2 + i)));
      ctx.fillRect(w * 0.024, h * (0.235 + i * 0.08), w * 0.022, 3);
      ctx.fillStyle = rgba(255, 160, 60, 0.55);
      ctx.fillRect(w * 0.948, h * (0.235 + i * 0.08), w * 0.02, 3);
    }

    ctx.fillStyle = "#121a22";
    ctx.fillRect(w * 0.12, h * 0.855, w * 0.76, h * 0.1);
    ctx.strokeStyle = rgba(90, 120, 150, 0.4);
    ctx.strokeRect(w * 0.12, h * 0.855, w * 0.76, h * 0.1);
    for (let i = 0; i < 6; i++) {
      const sx = w * (0.15 + i * 0.12);
      ctx.fillStyle = "#0a1218";
      ctx.fillRect(sx, h * 0.875, w * 0.09, h * 0.06);
      ctx.strokeStyle = rgba(70, 180, 220, 0.5);
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const px = sx + (k / 16) * w * 0.09;
        const py = h * 0.905 + Math.sin(k * 0.6 + t * 2 + i) * h * 0.012;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function stationStars(ctx, w, h, t, cx, cy, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    const space = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
    space.addColorStop(0, "#07101c");
    space.addColorStop(1, "#02040c");
    ctx.fillStyle = space;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    const driftX = t * 3.4;
    const driftY = t * 0.55;
    for (let i = 0; i < 180; i++) {
      const x = ((hash2(i, 0.8) * r * 2 + driftX) % (r * 2)) + cx - r;
      const y = ((hash2(i, 1.8) * r * 2 + driftY) % (r * 2)) + cy - r;
      const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (1 + hash2(i, 2.2) * 2.5) + i));
      const s = hash2(i, 3.3) > 0.9 ? 1.9 : 1.05;
      ctx.fillStyle = rgba(220, 230, 255, 0.3 + tw * 0.7);
      ctx.fillRect(x, y, s, s);
    }
    glowOrb(ctx, cx - r * 0.32, cy - r * 0.42, r * 0.5, rgba(90, 70, 150, 0.14), rgba(20, 10, 40, 0.02));
    ctx.restore();
  }

  function stationEarth(ctx, w, h, t, cx, cy, wr) {
    const tex = earthTextures(300);
    const earthR = wr * 1.48;
    const ecx = cx + Math.sin(t * 0.065) * wr * 0.07;
    const ecy = cy + wr * 0.92 + Math.cos(t * 0.048) * wr * 0.025;
    const spin = t * 0.03;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, wr, 0, TAU);
    ctx.clip();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const atm = ctx.createRadialGradient(ecx, ecy, earthR * 0.9, ecx, ecy, earthR * 1.12);
    atm.addColorStop(0, "rgba(70,150,255,0)");
    atm.addColorStop(0.74, "rgba(80,170,255,0.16)");
    atm.addColorStop(0.9, "rgba(160,220,255,0.62)");
    atm.addColorStop(1, "rgba(190,230,255,0)");
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(ecx, ecy, earthR * 1.12, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(ecx, ecy, earthR, 0, TAU);
    ctx.clip();
    ctx.translate(ecx, ecy);
    ctx.rotate(spin * 0.18);
    ctx.drawImage(tex.surf, -earthR, -earthR, earthR * 2, earthR * 2);
    ctx.rotate(t * 0.025);
    ctx.globalAlpha = 0.9;
    ctx.drawImage(tex.clouds, -earthR, -earthR, earthR * 2, earthR * 2);
    ctx.restore();

    ctx.strokeStyle = rgba(180, 226, 255, 0.85);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(ecx, ecy, earthR + 1.2, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    ctx.restore();
  }

  function stationWindowFrame(ctx, cx, cy, r) {
    ctx.save();
    ctx.lineWidth = r * 0.1;
    const ring = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.7, cx, cy, r * 1.14);
    ring.addColorStop(0, "#9aa6b4");
    ring.addColorStop(0.45, "#4e5966");
    ring.addColorStop(1, "#1c242e");
    ctx.strokeStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, r + r * 0.05, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(210, 226, 240, 0.4);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 1, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = rgba(16, 22, 30, 0.85);
    ctx.beginPath();
    ctx.arc(cx, cy, r + r * 0.1, 0, TAU);
    ctx.stroke();

    const bolts = 20;
    for (let i = 0; i < bolts; i++) {
      const a = (i / bolts) * TAU;
      const bx = cx + Math.cos(a) * (r + r * 0.05);
      const by = cy + Math.sin(a) * (r + r * 0.05);
      ctx.fillStyle = "#a8b4c0";
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.018, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#2a333c";
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.008, 0, TAU);
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.clip();
    const glass = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    glass.addColorStop(0, "rgba(180,220,255,0.12)");
    glass.addColorStop(0.35, "rgba(255,255,255,0.03)");
    glass.addColorStop(0.55, "rgba(255,255,255,0)");
    glass.addColorStop(1, "rgba(80,140,200,0.08)");
    ctx.fillStyle = glass;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.strokeStyle = rgba(220, 240, 255, 0.14);
    ctx.lineWidth = r * 0.04;
    ctx.beginPath();
    ctx.arc(cx - r * 0.12, cy - r * 0.18, r * 0.72, Math.PI * 1.05, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(186, 206, 224, 0.6);
    ctx.font = "bold " + Math.max(9, r * 0.055) + "px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OBS WINDOW  ·  EARTH LIMB", cx, cy + r + r * 0.15);
    ctx.restore();
  }

  function drawStation(ctx, w, h, t) {
    t = satTime(t);
    resetCtx(ctx);
    ctx.fillStyle = "#0b1016";
    ctx.fillRect(0, 0, w, h);

    stationCabin(ctx, w, h, t);

    const cx = w * 0.5;
    const cy = h * 0.455;
    const r = Math.min(w, h) * 0.372;

    stationStars(ctx, w, h, t, cx, cy, r);
    stationEarth(ctx, w, h, t, cx, cy, r);
    stationWindowFrame(ctx, cx, cy, r);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    glowOrb(ctx, cx, cy + r * 0.2, r * 0.95, rgba(80, 160, 255, 0.1), rgba(40, 80, 140, 0.02));
    ctx.restore();

    const cabinLight = ctx.createRadialGradient(w * 0.5, h * 0.08, 10, w * 0.5, h * 0.4, h * 0.8);
    cabinLight.addColorStop(0, "rgba(160,200,240,0.08)");
    cabinLight.addColorStop(1, "rgba(0,0,0,0.16)");
    ctx.fillStyle = cabinLight;
    ctx.fillRect(0, 0, w, h);

    vignette(ctx, w, h, 0.38, 0.5, 0.46);
    grain(ctx, w, h, t, 140, 0.03);
    resetCtx(ctx);
  }

  CVFX.BG_DRAWERS.mars = drawMars;
  CVFX.BG_DRAWERS.studio = drawStudio;
  CVFX.BG_DRAWERS.cyber = drawCyber;
  CVFX.BG_DRAWERS.station = drawStation;
})(window);
