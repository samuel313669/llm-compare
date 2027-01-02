/* ChromaVFX foreground atmosphere: dust / rain / sparks / snow */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const TAU = Math.PI * 2;
  const KINDS = { none: 1, dust: 1, rain: 1, sparks: 1, snow: 1 };
  const COUNTS = { none: 0, dust: 148, rain: 208, sparks: 112, snow: 168 };

  const DUST_PAL = [
    [255, 196, 112],
    [242, 148, 64],
    [255, 220, 156],
    [214, 108, 52],
    [255, 176, 88],
  ];
  const RAIN_PAL = [
    [92, 236, 255],
    [255, 92, 214],
    [128, 186, 255],
    [255, 244, 220],
    [64, 255, 214],
  ];
  const SNOW_PAL = [
    [236, 246, 255],
    [210, 230, 255],
    [255, 252, 246],
    [196, 220, 255],
  ];

  const sim = {
    kind: "none",
    w: 0,
    h: 0,
    scale: 1,
    particles: [],
    weld: [],
    gust: 0,
  };

  function hash(i, salt) {
    return CVFX.hash2(i * 0.173 + salt * 1.917, salt * 0.613 + i * 0.419);
  }

  function pick(pal, i, salt) {
    return pal[(hash(i, salt) * pal.length) | 0];
  }

  function clampDt(dt) {
    let d = Number(dt) || 0;
    if (d > 2) d *= 0.001;
    return CVFX.clamp(d, 0, 0.05);
  }

  function normT(t) {
    const v = Number(t) || 0;
    return v > 1000 ? v * 0.001 : v;
  }

  function scaleOf(h) {
    return Math.max(0.35, (h || 540) / 540);
  }

  function wrap(v, span, pad) {
    const m = span + pad * 2;
    let x = (v + pad) % m;
    if (x < 0) x += m;
    return x - pad;
  }

  function rgba(c, a) {
    return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";
  }

  function disc(ctx, x, y, r, c0, c1, c2) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c0);
    g.addColorStop(0.42, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function spawnDust(p, i, w, h, seeded) {
    const z = hash(i, 1.1);
    p.kind = "dust";
    p.i = i;
    p.z = z;
    p.x = hash(i, 2.3) * w;
    p.y = hash(i, 3.7) * h;
    p.r = (0.7 + z * 3.8 + hash(i, 4.1) * 1.4) * (z > 0.86 ? 2.4 : 1);
    p.vx = (6 + hash(i, 5.2) * 18) * (0.35 + z);
    p.vy = (-4 + hash(i, 6.4) * 10) * (0.4 + z * 0.6);
    p.phase = hash(i, 7.8) * TAU;
    p.freq = 0.35 + hash(i, 8.6) * 0.9;
    p.amp = 6 + hash(i, 9.2) * 16 * (0.4 + z);
    p.tw = 0.7 + hash(i, 10.4) * 1.6;
    p.col = pick(DUST_PAL, i, 11.2);
    p.bokeh = z > 0.88;
    if (!seeded) {
      p.x = -12 + hash(i, 12.1) * 8;
      p.y = hash(i, 13.4) * h;
    }
  }

  function spawnRain(p, i, w, h, seeded) {
    const z = hash(i, 21.1);
    p.kind = "rain";
    p.i = i;
    p.z = z;
    p.x = hash(i, 22.4) * (w + 80) - 40;
    p.y = seeded ? hash(i, 23.8) * (h + 60) - 40 : -20 - hash(i, 23.8) * h * 0.35;
    p.len = (10 + z * 28 + hash(i, 24.2) * 10);
    p.thick = 0.55 + z * 1.55 + hash(i, 25.6) * 0.4;
    p.speed = 380 + z * 420 + hash(i, 26.1) * 80;
    p.slant = 0.22 + hash(i, 27.5) * 0.2;
    p.bright = 0.35 + hash(i, 28.9) * 0.65;
    p.col = pick(RAIN_PAL, i, 29.3);
    p.hero = hash(i, 30.7) > 0.82;
  }

  function weldPoint(k, t, w, h) {
    const hx = hash(k, 41.2);
    const hy = hash(k, 42.8);
    return {
      x: w * (0.26 + hx * 0.48) + Math.sin(t * 0.62 + k * 1.7) * w * 0.035,
      y: h * (0.38 + hy * 0.3) + Math.cos(t * 0.48 + k * 2.1) * h * 0.028,
    };
  }

  function spawnSpark(p, i, w, h, t, seeded) {
    const origin = (hash(i, 51.4) * 3) | 0;
    const src = sim.weld[origin] || weldPoint(origin, t, w, h);
    const burst = hash(i, 52.6);
    const ang = -Math.PI * 0.15 - burst * Math.PI * 0.85 + (hash(i, 53.1) - 0.5) * 1.1;
    const spd = 70 + hash(i, 54.8) * 240;
    p.kind = "sparks";
    p.i = i;
    p.origin = origin;
    p.x = src.x + (hash(i, 55.2) - 0.5) * 10;
    p.y = src.y + (hash(i, 56.7) - 0.5) * 8;
    p.vx = Math.cos(ang) * spd * (hash(i, 57.3) > 0.5 ? 1 : -1);
    p.vy = Math.sin(ang) * spd - 20;
    p.maxLife = 0.28 + hash(i, 58.9) * 0.85;
    p.life = seeded ? hash(i, 59.4) * p.maxLife : p.maxLife;
    p.size = 0.9 + hash(i, 60.2) * 2.4;
    p.drag = 0.22 + hash(i, 61.5) * 0.28;
    p.hist = [{ x: p.x, y: p.y }];
    p.hot = 0.7 + hash(i, 62.8) * 0.3;
  }

  function spawnSnow(p, i, w, h, seeded) {
    const z = hash(i, 71.3);
    p.kind = "snow";
    p.i = i;
    p.z = z;
    p.x = hash(i, 72.6) * w;
    p.y = seeded ? hash(i, 73.1) * h : -8 - hash(i, 73.1) * 40;
    p.r = 1.1 + z * 3.6 + hash(i, 74.4) * 1.2;
    p.vy = 22 + z * 38 + hash(i, 75.8) * 12;
    p.sway = 8 + hash(i, 76.2) * 22 * (0.45 + z);
    p.phase = hash(i, 77.5) * TAU;
    p.freq = 0.4 + hash(i, 78.9) * 0.8;
    p.rot = hash(i, 79.3) * TAU;
    p.spin = (hash(i, 80.6) - 0.5) * 1.4;
    p.flake = z > 0.62 && hash(i, 81.1) > 0.35;
    p.col = pick(SNOW_PAL, i, 82.4);
    p.glow = 0.45 + hash(i, 83.7) * 0.55;
  }

  function rebuildWeld(w, h, t) {
    sim.weld = [weldPoint(0, t, w, h), weldPoint(1, t, w, h), weldPoint(2, t, w, h)];
  }

  function reset(kind, w, h) {
    kind = KINDS[kind] ? kind : "none";
    w = Math.max(1, w | 0);
    h = Math.max(1, h | 0);
    sim.kind = kind;
    sim.w = w;
    sim.h = h;
    sim.scale = scaleOf(h);
    sim.gust = 0;
    sim.particles = [];
    rebuildWeld(w, h, 0);
    const n = COUNTS[kind] || 0;
    for (let i = 0; i < n; i++) {
      const p = {};
      if (kind === "dust") spawnDust(p, i, w, h, true);
      else if (kind === "rain") spawnRain(p, i, w, h, true);
      else if (kind === "sparks") spawnSpark(p, i, w, h, 0, true);
      else if (kind === "snow") spawnSnow(p, i, w, h, true);
      sim.particles.push(p);
    }
  }

  function remap(w, h) {
    if (!sim.w || !sim.h) return;
    const sx = w / sim.w;
    const sy = h / sim.h;
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.x *= sx;
      p.y *= sy;
      if (p.hist) {
        for (let k = 0; k < p.hist.length; k++) {
          p.hist[k].x *= sx;
          p.hist[k].y *= sy;
        }
      }
    }
    sim.w = w;
    sim.h = h;
    sim.scale = scaleOf(h);
  }

  function ensure(kind, w, h) {
    kind = KINDS[kind] ? kind : "none";
    w = Math.max(1, w | 0);
    h = Math.max(1, h | 0);
    if (sim.kind !== kind || !sim.particles.length && kind !== "none") {
      reset(kind, w, h);
      return;
    }
    if (sim.w !== w || sim.h !== h) remap(w, h);
  }

  function stepDust(dt, t, w, h) {
    const s = sim.scale;
    const wind = 10 * s + Math.sin(t * 0.23) * 6 * s;
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      const n = CVFX.noise2(p.x * 0.006, t * 0.18 + p.i * 0.07);
      p.x += (p.vx * s + wind + (n - 0.5) * 22 * s) * dt;
      p.y += (p.vy * s + Math.sin(t * p.freq + p.phase) * p.amp * s * 0.35) * dt;
      p.x = wrap(p.x, w, 24 * s);
      p.y = wrap(p.y, h, 24 * s);
    }
  }

  function stepRain(dt, t, w, h) {
    const s = sim.scale;
    sim.gust = Math.sin(t * 0.55) * 0.07 + Math.sin(t * 1.3) * 0.03;
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      const ang = p.slant + sim.gust;
      p.x += Math.sin(ang) * p.speed * s * dt;
      p.y += Math.cos(ang) * p.speed * s * dt;
      if (p.y - p.len * s > h + 8 || p.x > w + 40 || p.x < -50) {
        spawnRain(p, i + ((t * 17) | 0), w, h, false);
        p.x = hash(i, 31.2 + t) * (w + 60) - 20;
      }
    }
  }

  function stepSparks(dt, t, w, h) {
    const s = sim.scale;
    rebuildWeld(w, h, t);
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        spawnSpark(p, i + ((t * 31 + p.i) | 0), w, h, t, false);
        continue;
      }
      p.vy += 460 * s * dt;
      const damp = Math.pow(p.drag, dt);
      p.vx *= damp;
      p.vy *= Math.pow(0.42, dt);
      p.x += p.vx * s * dt;
      p.y += p.vy * s * dt;
      p.hist.push({ x: p.x, y: p.y });
      if (p.hist.length > 7) p.hist.shift();
      if (p.y > h + 30 || p.x < -40 || p.x > w + 40) p.life = 0;
    }
  }

  function stepSnow(dt, t, w, h) {
    const s = sim.scale;
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      p.y += p.vy * s * dt;
      p.x += Math.sin(t * p.freq + p.phase) * p.sway * s * dt;
      p.rot += p.spin * dt;
      if (p.y - p.r * s > h + 12) {
        spawnSnow(p, i + ((t * 13) | 0), w, h, false);
        p.x = hash(i, 84.2 + t) * w;
      }
      p.x = wrap(p.x, w, 16 * s);
    }
  }

  function step(kind, dt, t, w, h) {
    ensure(kind, w, h);
    if (sim.kind === "none") return;
    const d = clampDt(dt);
    const time = normT(t);
    if (sim.kind === "dust") stepDust(d, time, sim.w, sim.h);
    else if (sim.kind === "rain") stepRain(d, time, sim.w, sim.h);
    else if (sim.kind === "sparks") stepSparks(d, time, sim.w, sim.h);
    else if (sim.kind === "snow") stepSnow(d, time, sim.w, sim.h);
  }

  function drawDust(ctx, t) {
    const s = sim.scale;
    const list = sim.particles.slice().sort(function (a, b) { return a.z - b.z; });
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const tw = 0.62 + 0.38 * Math.sin(t * p.tw + p.phase);
      const r = p.r * s * (p.bokeh ? 2.1 : 1);
      const a = (0.16 + p.z * 0.38) * tw;
      const c = p.col;

      ctx.globalCompositeOperation = "source-over";
      disc(
        ctx, p.x, p.y, r * 1.15,
        rgba([92, 42, 18], a * 0.55),
        rgba([120, 58, 24], a * 0.28),
        "rgba(80,36,16,0)"
      );

      ctx.globalCompositeOperation = "lighter";
      disc(
        ctx, p.x, p.y, r * (p.bokeh ? 2.6 : 2.1),
        rgba(c, a * 0.95),
        rgba(c, a * 0.38),
        "rgba(255,160,60,0)"
      );
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = rgba([255, 236, 196], a * 0.7);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.45, r * 0.28), 0, TAU);
      ctx.fill();
    }
  }

  function drawRain(ctx) {
    const s = sim.scale;
    const list = sim.particles.slice().sort(function (a, b) { return a.z - b.z; });
    ctx.lineCap = "round";
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const ang = p.slant + sim.gust;
      const len = p.len * s * (p.hero ? 1.25 : 1);
      const dx = Math.sin(ang) * len;
      const dy = Math.cos(ang) * len;
      const x2 = p.x + dx;
      const y2 = p.y + dy;
      const thick = p.thick * s * (p.hero ? 1.35 : 1);
      const c = p.col;
      const a = 0.22 + p.z * 0.28 + p.bright * 0.18;

      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = rgba([18, 28, 48], a * 0.55);
      ctx.lineWidth = thick * 1.85;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = rgba(c, a * 0.95);
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = rgba([255, 255, 255], 0.28 + p.bright * 0.5);
      ctx.lineWidth = Math.max(0.55, thick * 0.34);
      ctx.beginPath();
      ctx.moveTo(p.x + dx * 0.18, p.y + dy * 0.18);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      if (p.hero) {
        disc(
          ctx, x2, y2, thick * 2.4,
          "rgba(255,255,255,0.7)",
          rgba(c, 0.35),
          "rgba(255,255,255,0)"
        );
      }
    }
  }

  function sparkColor(u, hot) {
    if (u > 0.72) return [255, 250, 230];
    if (u > 0.45) return [255, 214, 96];
    if (u > 0.22) return [255, 132, 42];
    return [220, 64, 28];
  }

  function drawSparks(ctx) {
    const s = sim.scale;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 0; i < sim.particles.length; i++) {
      const p = sim.particles[i];
      const u = CVFX.clamp(p.life / Math.max(1e-4, p.maxLife), 0, 1);
      const c = sparkColor(u, p.hot);
      const fade = u * u * (3 - 2 * u);
      const hist = p.hist && p.hist.length ? p.hist : [{ x: p.x, y: p.y }];

      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = rgba([48, 16, 8], 0.28 * fade);
      ctx.lineWidth = (p.size * 2.4) * s;
      ctx.beginPath();
      ctx.moveTo(hist[0].x, hist[0].y);
      for (let k = 1; k < hist.length; k++) ctx.lineTo(hist[k].x, hist[k].y);
      ctx.stroke();

      ctx.globalCompositeOperation = "lighter";
      for (let k = 1; k < hist.length; k++) {
        const f = k / hist.length;
        ctx.strokeStyle = rgba(c, (0.12 + f * 0.7) * fade);
        ctx.lineWidth = p.size * s * (0.4 + f * 1.1);
        ctx.beginPath();
        ctx.moveTo(hist[k - 1].x, hist[k - 1].y);
        ctx.lineTo(hist[k].x, hist[k].y);
        ctx.stroke();
      }

      const r = p.size * s * (1.6 + u * 1.8);
      disc(
        ctx, p.x, p.y, r * 2.4,
        rgba([255, 244, 210], 0.85 * fade),
        rgba(c, 0.45 * fade),
        "rgba(255,80,20,0)"
      );
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = rgba([255, 252, 240], 0.8 * fade);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.5, p.size * s * 0.38), 0, TAU);
      ctx.fill();
    }
  }

  function drawFlakeArms(ctx, p, r, alpha) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.strokeStyle = rgba(p.col, alpha);
    ctx.lineWidth = Math.max(0.6, r * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      ctx.moveTo(0, 0);
      ctx.lineTo(c * r, s * r);
      ctx.moveTo(c * r * 0.55, s * r * 0.55);
      ctx.lineTo(c * r * 0.55 + Math.cos(a + 0.7) * r * 0.28, s * r * 0.55 + Math.sin(a + 0.7) * r * 0.28);
      ctx.moveTo(c * r * 0.55, s * r * 0.55);
      ctx.lineTo(c * r * 0.55 + Math.cos(a - 0.7) * r * 0.28, s * r * 0.55 + Math.sin(a - 0.7) * r * 0.28);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawSnow(ctx, t) {
    const s = sim.scale;
    const list = sim.particles.slice().sort(function (a, b) { return a.z - b.z; });
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const pulse = 0.78 + 0.22 * Math.sin(t * 1.4 + p.phase);
      const r = p.r * s;
      const a = (0.2 + p.z * 0.42) * p.glow * pulse;
      const c = p.col;

      ctx.globalCompositeOperation = "source-over";
      disc(
        ctx, p.x, p.y, r * 1.35,
        rgba([70, 86, 110], a * 0.5),
        rgba([90, 108, 132], a * 0.22),
        "rgba(70,86,110,0)"
      );

      ctx.globalCompositeOperation = "lighter";
      disc(
        ctx, p.x, p.y, r * 2.5,
        rgba(c, a * 0.9),
        rgba(c, a * 0.32),
        "rgba(200,220,255,0)"
      );

      if (p.flake) {
        ctx.globalCompositeOperation = "source-over";
        drawFlakeArms(ctx, p, r * 1.15, a * 0.55);
        ctx.globalCompositeOperation = "lighter";
        drawFlakeArms(ctx, p, r * 1.15, a * 0.85);
      } else {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = rgba([248, 252, 255], a * 0.75);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, r * 0.32), 0, TAU);
        ctx.fill();
      }
    }
  }

  function draw(ctx, kind, w, h, t) {
    if (!ctx) return;
    ensure(kind, w, h);
    if (sim.kind === "none") return;
    const time = normT(t);
    ctx.save();
    ctx.globalAlpha = 1;
    if (sim.kind === "dust") drawDust(ctx, time);
    else if (sim.kind === "rain") drawRain(ctx);
    else if (sim.kind === "sparks") drawSparks(ctx);
    else if (sim.kind === "snow") drawSnow(ctx, time);
    ctx.restore();
  }

  CVFX.PARTICLE = { reset: reset, step: step, draw: draw };
})(window);
