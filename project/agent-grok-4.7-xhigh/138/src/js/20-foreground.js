/* Procedural chroma-key foreground plates: astronaut / hologram / bluesphere */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const clamp = CVFX.clamp;
  const lerp = CVFX.lerp;
  const hash2 = CVFX.hash2;
  const noise2 = CVFX.noise2;
  const KEY_GREEN = CVFX.KEY_GREEN;
  const KEY_BLUE = CVFX.KEY_BLUE;

  const spillScratch = { n: 0, score: null, blur: null, tmp: null };
  const screenCache = { green: null, blue: null, w: 0, h: 0 };

  function rgba(r, g, b, a) {
    return "rgba(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + "," + a + ")";
  }

  function mix3(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  function bez(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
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
    ctx.miterLimit = 10;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function ensureSpillBuf(n) {
    if (spillScratch.n !== n) {
      spillScratch.n = n;
      spillScratch.score = new Float32Array(n);
      spillScratch.blur = new Float32Array(n);
      spillScratch.tmp = new Float32Array(n);
    }
    return spillScratch;
  }

  function boxBlurH(src, dst, w, h, r) {
    const span = r * 2 + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[row + clamp(k, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        dst[row + x] = acc / span;
        acc += src[row + clamp(x + r + 1, 0, w - 1)] - src[row + clamp(x - r, 0, w - 1)];
      }
    }
  }

  function boxBlurV(src, dst, w, h, r) {
    const span = r * 2 + 1;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[clamp(k, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        dst[y * w + x] = acc / span;
        acc += src[clamp(y + r + 1, 0, h - 1) * w + x] - src[clamp(y - r, 0, h - 1) * w + x];
      }
    }
  }

  function screenScore(r, g, b, key) {
    const isBlue = key[2] > key[1] + 40;
    const dist = Math.abs(r - key[0]) + Math.abs(g - key[1]) + Math.abs(b - key[2]);
    const near = clamp(1 - dist / 210, 0, 1);
    if (isBlue) {
      const dom = (b - Math.max(r, g) + 6) / 88;
      return clamp(near * 0.55 + clamp(dom, 0, 1) * 0.45, 0, 1);
    }
    const dom = (g - Math.max(r, b) + 6) / 88;
    return clamp(near * 0.55 + clamp(dom, 0, 1) * 0.45, 0, 1);
  }

  function buildScreenCanvas(w, h, blue) {
    const cache = document.createElement("canvas");
    cache.width = w;
    cache.height = h;
    const g = cache.getContext("2d");
    const img = g.createImageData(w, h);
    const d = img.data;
    const invW = 1 / Math.max(1, w);
    const invH = 1 / Math.max(1, h);
    let p = 0;
    for (let y = 0; y < h; y++) {
      const ny = (y + 0.5) * invH;
      for (let x = 0; x < w; x++) {
        const nx = (x + 0.5) * invW;
        const dx = nx - 0.33;
        const dy = ny - 0.18;
        const keyL = clamp(1.16 - Math.hypot(dx * 1.05, dy * 1.28) * 0.98, 0.20, 1);
        const fillL = 0.56 + 0.20 * (1 - ny);
        const cloth = noise2(nx * 6.2, ny * 6.2) * 0.55
          + noise2(nx * 14.8 + 2.7, ny * 14.8 + 1.4) * 0.30
          + noise2(nx * 29.0, ny * 26.5) * 0.15;
        const wrinkle = (noise2(nx * 3.1 + 7.4, ny * 2.8) - 0.5) * 0.12;
        const grain = (hash2(x * 0.73 + 2.2, y * 1.11) - 0.5) * 0.05;
        const vign = Math.hypot((nx - 0.5) * 1.04, (ny - 0.46) * 1.16);
        let L = keyL * 0.50 + fillL * 0.50 + (cloth - 0.48) * 0.15 + wrinkle + grain;
        L -= vign * vign * 0.22;
        if (ny > 0.70) {
          const f = (ny - 0.70) / 0.30;
          L -= 0.05 + f * 0.15;
          L += (noise2(nx * 9.2, ny * 3.2) - 0.5) * 0.05;
        }
        const cove = Math.exp(-Math.pow((ny - 0.728) * 16.0, 2));
        L -= cove * 0.10;
        L = clamp(L, 0, 1);
        if (blue) {
          d[p++] = lerp(20, 40, L);
          d[p++] = lerp(55, 90, L);
          d[p++] = lerp(170, 210, L);
        } else {
          d[p++] = lerp(40, 70, L);
          d[p++] = lerp(160, 200, L);
          d[p++] = lerp(50, 90, L);
        }
        d[p++] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return cache;
  }

  function paintUnevenScreen(ctx, w, h, t, blue) {
    if (screenCache.w !== w || screenCache.h !== h) {
      screenCache.green = null;
      screenCache.blue = null;
      screenCache.w = w;
      screenCache.h = h;
    }
    const slot = blue ? "blue" : "green";
    if (!screenCache[slot]) screenCache[slot] = buildScreenCanvas(w, h, blue);
    ctx.drawImage(screenCache[slot], 0, 0);
    const drift = 0.018 * Math.sin(t * 0.57) + 0.008 * Math.sin(t * 1.31);
    if (Math.abs(drift) > 0.002) {
      ctx.fillStyle = blue
        ? rgba(24, 70, 190, 0.045 + drift)
        : rgba(48, 170, 70, 0.045 + drift);
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawContactShadow(ctx, cx, cy, rx, ry, blue) {
    const g = ctx.createRadialGradient(cx, cy, rx * 0.08, cx, cy, rx);
    if (blue) {
      g.addColorStop(0, "rgba(8, 18, 62, 0.58)");
      g.addColorStop(0.45, "rgba(12, 28, 88, 0.28)");
      g.addColorStop(1, "rgba(18, 48, 140, 0)");
    } else {
      g.addColorStop(0, "rgba(12, 48, 18, 0.55)");
      g.addColorStop(0.45, "rgba(18, 72, 28, 0.26)");
      g.addColorStop(1, "rgba(28, 110, 42, 0)");
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / Math.max(1, rx));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStrand(ctx, x0, y0, x1, y1, x2, y2, x3, y3, width, color, key, tipMix, segs) {
    const n = segs || 6;
    let px = x0;
    let py = y0;
    ctx.lineCap = "round";
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = bez(x0, x1, x2, x3, t);
      const y = bez(y0, y1, y2, y3, t);
      const fade = t < 0.55 ? 1 : clamp(1 - (t - 0.55) / 0.45, 0.06, 1);
      const mixAmt = t < 0.42 ? 0 : ((t - 0.42) / 0.58) * tipMix;
      const c = mix3(color, key, mixAmt);
      const alpha = (0.28 + 0.70 * fade) * (1 - mixAmt * 0.12);
      ctx.strokeStyle = rgba(c[0], c[1], c[2], alpha);
      ctx.lineWidth = Math.max(0.32, width * (1 - t * 0.74));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
      px = x;
      py = y;
    }
  }

  CVFX.bakeSpill = function bakeSpill(ctx, w, h, keyRgb, strength) {
    const key = keyRgb || KEY_GREEN;
    const str = clamp(strength == null ? 0.72 : strength, 0, 1.6);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const hw = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    const n = hw * hh;
    const buf = ensureSpillBuf(n);
    const score = buf.score;
    const blur = buf.blur;
    const tmp = buf.tmp;
    const kr = key[0];
    const kg = key[1];
    const kb = key[2];

    for (let y = 0; y < hh; y++) {
      const sy = Math.min(h - 1, y * 2);
      for (let x = 0; x < hw; x++) {
        const sx = Math.min(w - 1, x * 2);
        const p = (sy * w + sx) * 4;
        score[y * hw + x] = screenScore(d[p], d[p + 1], d[p + 2], key);
      }
    }

    boxBlurH(score, tmp, hw, hh, 2);
    boxBlurV(tmp, blur, hw, hh, 2);

    for (let y = 0; y < h; y++) {
      const hy = Math.min(hh - 1, y >> 1);
      for (let x = 0; x < w; x++) {
        const i = hy * hw + Math.min(hw - 1, x >> 1);
        const p = (y * w + x) * 4;
        const cover = score[i];
        const prox = blur[i];
        const subject = 1 - cover;
        let m = 0;
        if (cover < 0.94) {
          m = prox * subject * str * 0.42;
          if (cover > 0.10 && cover < 0.90) {
            const edge = 1 - Math.abs(cover - 0.5) * 2;
            m = Math.max(m, edge * str * 0.46 + prox * str * 0.18);
          }
          if (prox > 0.22 && cover < 0.42) {
            m = Math.max(m, (prox - 0.16) * str * 0.38);
          }
        }
        m = clamp(m, 0, 0.62);
        if (m > 0.004) {
          d[p] = lerp(d[p], kr, m);
          d[p + 1] = lerp(d[p + 1], kg, m);
          d[p + 2] = lerp(d[p + 2], kb, m);
        }
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  };

  function astronautSilhouette(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(-86 * s, 18 * s);
    ctx.bezierCurveTo(-138 * s, 36 * s, -156 * s, 92 * s, -150 * s, 168 * s);
    ctx.lineTo(-142 * s, 280 * s);
    ctx.lineTo(142 * s, 280 * s);
    ctx.lineTo(150 * s, 168 * s);
    ctx.bezierCurveTo(156 * s, 92 * s, 138 * s, 36 * s, 86 * s, 18 * s);
    ctx.lineTo(62 * s, -18 * s);
    ctx.quadraticCurveTo(78 * s, -48 * s, 70 * s, -78 * s);
    ctx.ellipse(0, -128 * s, 86 * s, 96 * s, 0, 0.22, Math.PI - 0.22, true);
    ctx.quadraticCurveTo(-78 * s, -48 * s, -62 * s, -18 * s);
    ctx.closePath();
  }

  function drawAstronautSuit(ctx, s, t) {
    const breath = 1 + Math.sin(t * 1.15) * 0.007;
    ctx.save();
    ctx.scale(breath, 1);

    ctx.fillStyle = "#3a414c";
    ctx.beginPath();
    ctx.ellipse(-124 * s, 52 * s, 30 * s, 24 * s, -0.45, 0, Math.PI * 2);
    ctx.ellipse(124 * s, 52 * s, 30 * s, 24 * s, 0.45, 0, Math.PI * 2);
    ctx.fill();

    const suit = ctx.createLinearGradient(-140 * s, 0, 150 * s, 250 * s);
    suit.addColorStop(0, "#c9c2b4");
    suit.addColorStop(0.25, "#f0ebe2");
    suit.addColorStop(0.52, "#d4cdc0");
    suit.addColorStop(0.80, "#9a9488");
    suit.addColorStop(1, "#6a655c");
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.moveTo(-58 * s, -8 * s);
    ctx.bezierCurveTo(-128 * s, 8 * s, -158 * s, 70 * s, -152 * s, 150 * s);
    ctx.quadraticCurveTo(-148 * s, 220 * s, -140 * s, 290 * s);
    ctx.lineTo(140 * s, 290 * s);
    ctx.quadraticCurveTo(148 * s, 220 * s, 152 * s, 150 * s);
    ctx.bezierCurveTo(158 * s, 70 * s, 128 * s, 8 * s, 58 * s, -8 * s);
    ctx.closePath();
    ctx.fill();

    const padL = ctx.createRadialGradient(-122 * s, 46 * s, 4 * s, -122 * s, 52 * s, 32 * s);
    padL.addColorStop(0, "#e4ddd2");
    padL.addColorStop(1, "#7c776e");
    ctx.fillStyle = padL;
    ctx.beginPath();
    ctx.ellipse(-122 * s, 50 * s, 28 * s, 20 * s, -0.38, 0, Math.PI * 2);
    ctx.fill();
    const padR = ctx.createRadialGradient(122 * s, 46 * s, 4 * s, 122 * s, 52 * s, 32 * s);
    padR.addColorStop(0, "#f2ece3");
    padR.addColorStop(1, "#868178");
    ctx.fillStyle = padR;
    ctx.beginPath();
    ctx.ellipse(122 * s, 50 * s, 28 * s, 20 * s, 0.38, 0, Math.PI * 2);
    ctx.fill();

    const collar = ctx.createLinearGradient(0, -22 * s, 0, 28 * s);
    collar.addColorStop(0, "#ddd6ca");
    collar.addColorStop(1, "#8a847a");
    ctx.fillStyle = collar;
    ctx.beginPath();
    ctx.moveTo(-50 * s, -20 * s);
    ctx.quadraticCurveTo(-64 * s, 8 * s, -56 * s, 30 * s);
    ctx.lineTo(56 * s, 30 * s);
    ctx.quadraticCurveTo(64 * s, 8 * s, 50 * s, -20 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#2b323c";
    ctx.beginPath();
    ctx.moveTo(-48 * s, 28 * s);
    ctx.lineTo(48 * s, 28 * s);
    ctx.lineTo(54 * s, 58 * s);
    ctx.lineTo(-54 * s, 58 * s);
    ctx.closePath();
    ctx.fill();

    const chest = ctx.createLinearGradient(-54 * s, 58 * s, 58 * s, 188 * s);
    chest.addColorStop(0, "#4c5562");
    chest.addColorStop(0.42, "#2d343e");
    chest.addColorStop(1, "#1a2028");
    ctx.fillStyle = chest;
    ctx.beginPath();
    ctx.moveTo(-52 * s, 58 * s);
    ctx.lineTo(52 * s, 58 * s);
    ctx.lineTo(62 * s, 168 * s);
    ctx.quadraticCurveTo(0, 190 * s, -62 * s, 168 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(214, 208, 196, 0.55)";
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();

    ctx.fillStyle = "#c4511c";
    ctx.fillRect(-62 * s, 108 * s, 124 * s, 8 * s);
    ctx.fillStyle = "#ece6da";
    ctx.fillRect(-62 * s, 117 * s, 124 * s, 2.4 * s);

    ctx.fillStyle = "#151a20";
    ctx.fillRect(-44 * s, 68 * s, 30 * s, 20 * s);
    ctx.fillRect(14 * s, 68 * s, 30 * s, 20 * s);
    for (let i = 0; i < 6; i++) {
      const on = (Math.sin(t * (2.2 + i * 0.37) + i * 1.7) * 0.5 + 0.5) > 0.42;
      const lx = -40 * s + (i % 3) * 9.5 * s;
      const ly = 73 * s + Math.floor(i / 3) * 8 * s;
      ctx.fillStyle = on ? (i % 2 ? "#f0b429" : "#7dffb0") : "#3a4038";
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#8fd4ff";
    ctx.fillRect(18 * s, 72 * s, 22 * s, 3.2 * s);
    ctx.fillStyle = "#d7dde6";
    ctx.fillRect(18 * s, 79 * s, 15 * s, 2.2 * s);

    ctx.save();
    ctx.translate(-86 * s, 92 * s);
    ctx.rotate(-0.16);
    ctx.fillStyle = "#1d3f78";
    ctx.fillRect(-17 * s, -12 * s, 34 * s, 24 * s);
    ctx.fillStyle = "#c43b3b";
    for (let i = 0; i < 4; i++) ctx.fillRect(-17 * s, -12 * s + i * 5.8 * s, 34 * s, 2.3 * s);
    ctx.fillStyle = "#dfe7f2";
    ctx.fillRect(-17 * s, -12 * s, 14 * s, 12 * s);
    ctx.restore();

    ctx.beginPath();
    ctx.arc(82 * s, 96 * s, 14 * s, 0, Math.PI * 2);
    ctx.fillStyle = "#243044";
    ctx.fill();
    ctx.strokeStyle = "#d8b15a";
    ctx.lineWidth = 1.7 * s;
    ctx.stroke();
    ctx.fillStyle = "#e8c56a";
    ctx.font = "600 " + Math.max(8, 9 * s) + "px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CV", 82 * s, 96.5 * s);

    ctx.strokeStyle = "rgba(40, 44, 50, 0.50)";
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.moveTo(-100 * s, 142 * s);
    ctx.quadraticCurveTo(-74 * s, 162 * s, -50 * s, 150 * s);
    ctx.moveTo(100 * s, 142 * s);
    ctx.quadraticCurveTo(74 * s, 162 * s, 50 * s, 150 * s);
    ctx.stroke();

    ctx.fillStyle = "#b7b1a6";
    ctx.beginPath();
    ctx.ellipse(-132 * s, 188 * s, 17 * s, 24 * s, 0.18, 0, Math.PI * 2);
    ctx.ellipse(132 * s, 188 * s, 17 * s, 24 * s, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#5c5850";
    ctx.lineWidth = 2 * s;
    ctx.stroke();

    ctx.restore();
  }

  function drawAstronautHelmet(ctx, s, t) {
    ctx.fillStyle = "#3d4450";
    ctx.beginPath();
    roundRectPath(ctx, -104 * s, -146 * s, 20 * s, 32 * s, 4 * s);
    ctx.fill();
    ctx.beginPath();
    roundRectPath(ctx, 84 * s, -146 * s, 20 * s, 32 * s, 4 * s);
    ctx.fill();
    ctx.fillStyle = "#9aa2ac";
    ctx.fillRect(-101 * s, -140 * s, 4.5 * s, 9 * s);
    ctx.fillRect(96 * s, -140 * s, 4.5 * s, 9 * s);

    const shell = ctx.createRadialGradient(-24 * s, -158 * s, 12 * s, 0, -126 * s, 108 * s);
    shell.addColorStop(0, "#f7f3eb");
    shell.addColorStop(0.42, "#d9d3c7");
    shell.addColorStop(0.76, "#9b9589");
    shell.addColorStop(1, "#5c5850");
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.ellipse(0, -126 * s, 88 * s, 98 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2a3038";
    ctx.beginPath();
    ctx.ellipse(0, -36 * s, 58 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    const neck = ctx.createLinearGradient(0, -52 * s, 0, -16 * s);
    neck.addColorStop(0, "#d4cdc1");
    neck.addColorStop(1, "#6e6960");
    ctx.fillStyle = neck;
    ctx.beginPath();
    ctx.ellipse(0, -38 * s, 54 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3a4048";
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.ellipse(0, -30 * s, 60 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#14181e";
    ctx.beginPath();
    ctx.ellipse(0, -132 * s, 68 * s, 64 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const visor = ctx.createRadialGradient(-18 * s, -156 * s, 7 * s, 4 * s, -128 * s, 70 * s);
    visor.addColorStop(0, "#f6d888");
    visor.addColorStop(0.22, "#d4a03a");
    visor.addColorStop(0.50, "#8a5a18");
    visor.addColorStop(0.78, "#3a2810");
    visor.addColorStop(1, "#16110b");
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(0, -132 * s, 64 * s, 58 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -132 * s, 62 * s, 56 * s, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "rgba(28, 18, 10, 0.58)";
    ctx.beginPath();
    ctx.ellipse(0, -112 * s, 24 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(16, 10, 8, 0.72)";
    ctx.beginPath();
    ctx.ellipse(-11 * s, -140 * s, 6.5 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(13 * s, -140 * s, 6.5 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(42, 26, 14, 0.45)";
    ctx.beginPath();
    ctx.moveTo(0, -132 * s);
    ctx.quadraticCurveTo(4.5 * s, -120 * s, 0, -114 * s);
    ctx.quadraticCurveTo(-3.5 * s, -120 * s, 0, -132 * s);
    ctx.fill();

    const sweep = (t * 0.18) % 1;
    const gx = lerp(-54 * s, 54 * s, sweep);
    const glint = ctx.createLinearGradient(gx - 18 * s, -180 * s, gx + 18 * s, -80 * s);
    glint.addColorStop(0, "rgba(255, 244, 210, 0)");
    glint.addColorStop(0.5, "rgba(255, 248, 220, 0.40)");
    glint.addColorStop(1, "rgba(255, 244, 210, 0)");
    ctx.fillStyle = glint;
    ctx.fillRect(-66 * s, -196 * s, 132 * s, 128 * s);

    ctx.strokeStyle = "rgba(180, 230, 255, 0.38)";
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.moveTo(-30 * s, -154 * s);
    ctx.lineTo(-8 * s, -154 * s);
    ctx.moveTo(10 * s, -154 * s);
    ctx.lineTo(32 * s, -154 * s);
    ctx.moveTo(-20 * s, -118 * s);
    ctx.lineTo(22 * s, -118 * s);
    ctx.stroke();
    ctx.fillStyle = "rgba(140, 220, 255, 0.58)";
    ctx.fillRect(-28 * s, -148 * s, 11 * s, 2.2 * s);
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 236, 180, 0.58)";
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.ellipse(-10 * s, -156 * s, 30 * s, 17 * s, -0.5, 0.2, 1.6);
    ctx.stroke();

    ctx.strokeStyle = "rgba(70, 190, 78, 0.46)";
    ctx.lineWidth = 6.2 * s;
    ctx.beginPath();
    ctx.ellipse(0, -132 * s, 65.5 * s, 59.5 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(212, 168, 72, 0.88)";
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.ellipse(0, -132 * s, 64 * s, 58 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(90, 200, 96, 0.30)";
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.ellipse(0, -126 * s, 89.5 * s, 99.5 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(64, 186, 74, 0.42)";
    ctx.lineWidth = 3.6 * s;
    ctx.beginPath();
    ctx.moveTo(68 * s, -100 * s);
    ctx.quadraticCurveTo(78 * s, -78 * s, 52 * s, -82 * s);
    ctx.stroke();
    ctx.strokeStyle = "#2a2e34";
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.moveTo(68 * s, -100 * s);
    ctx.quadraticCurveTo(78 * s, -78 * s, 52 * s, -82 * s);
    ctx.stroke();
    ctx.fillStyle = "#1c2026";
    ctx.beginPath();
    ctx.ellipse(50 * s, -82 * s, 6.5 * s, 4.2 * s, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAntenna(ctx, s, t) {
    const sway = Math.sin(t * 1.65) * 0.24 + Math.sin(t * 3.05) * 0.08 + Math.sin(t * 0.55) * 0.04;
    const baseX = 50 * s;
    const baseY = -214 * s;
    const tipX = baseX + Math.sin(sway) * 86 * s;
    const tipY = baseY - Math.cos(sway) * 86 * s;
    const c1x = baseX + Math.sin(sway * 0.4) * 20 * s;
    const c1y = baseY - 30 * s;
    const c2x = tipX - Math.sin(sway) * 18 * s;
    const c2y = tipY + 24 * s;

    ctx.fillStyle = "#4a5058";
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + 4 * s, 5.4 * s, 3.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(58, 176, 68, 0.52)";
    ctx.lineWidth = 5.0 * s;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = "rgba(96, 214, 104, 0.30)";
    ctx.lineWidth = 2.7 * s;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = "#2a2e32";
    ctx.lineWidth = 1.15 * s;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
    ctx.stroke();

    ctx.fillStyle = "#d8dde4";
    ctx.beginPath();
    ctx.arc(tipX, tipY, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(70, 196, 80, 0.58)";
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3.6 * s, 0, Math.PI * 2);
    ctx.stroke();

    const cableSway = Math.sin(t * 1.2 + 0.8) * 9 * s;
    ctx.strokeStyle = "rgba(54, 170, 64, 0.40)";
    ctx.lineWidth = 3.4 * s;
    ctx.beginPath();
    ctx.moveTo(-78 * s, -96 * s);
    ctx.bezierCurveTo(-104 * s, -36 * s, -90 * s + cableSway, 18 * s, -70 * s, 52 * s);
    ctx.stroke();
    ctx.strokeStyle = "#3a4048";
    ctx.lineWidth = 1.35 * s;
    ctx.beginPath();
    ctx.moveTo(-78 * s, -96 * s);
    ctx.bezierCurveTo(-104 * s, -36 * s, -90 * s + cableSway, 18 * s, -70 * s, 52 * s);
    ctx.stroke();
  }

  function drawAstronaut(ctx, w, h, t) {
    resetCtx(ctx);
    paintUnevenScreen(ctx, w, h, t, false);
    const s = Math.min(w / 960, h / 540);
    const cx = w * 0.5;
    const cy = h * 0.545;
    const bob = Math.sin(t * 1.12) * 3.2 * s;
    const drift = Math.sin(t * 0.48) * 2.2 * s;

    drawContactShadow(ctx, cx + drift, h * 0.91, 250 * s, 44 * s, false);

    ctx.save();
    ctx.translate(cx + drift, cy + bob);

    ctx.save();
    ctx.fillStyle = "rgba(52, 168, 64, 0.42)";
    astronautSilhouette(ctx, s);
    ctx.fill();
    ctx.strokeStyle = "rgba(78, 196, 86, 0.40)";
    ctx.lineWidth = 12 * s;
    ctx.lineJoin = "round";
    astronautSilhouette(ctx, s);
    ctx.stroke();
    ctx.restore();

    drawAstronautSuit(ctx, s, t);
    drawAstronautHelmet(ctx, s, t);
    drawAntenna(ctx, s, t);

    ctx.save();
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(48, 150, 58, 0.18)";
    ctx.lineWidth = 6.5 * s;
    astronautSilhouette(ctx, s);
    ctx.stroke();
    ctx.strokeStyle = "rgba(96, 206, 102, 0.24)";
    ctx.lineWidth = 2.4 * s;
    astronautSilhouette(ctx, s);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    CVFX.bakeSpill(ctx, w, h, KEY_GREEN, 0.76);
  }

  function hostBodyPath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(-16 * s, -132 * s);
    ctx.lineTo(-70 * s, -118 * s);
    ctx.quadraticCurveTo(-92 * s, -108 * s, -88 * s, -78 * s);
    ctx.lineTo(-78 * s, 168 * s);
    ctx.lineTo(78 * s, 168 * s);
    ctx.lineTo(88 * s, -78 * s);
    ctx.quadraticCurveTo(92 * s, -108 * s, 70 * s, -118 * s);
    ctx.lineTo(16 * s, -132 * s);
    ctx.closePath();
  }

  function hostSilhouettePath(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(-18 * s, -148 * s);
    ctx.quadraticCurveTo(-36 * s, -214 * s, 0, -222 * s);
    ctx.quadraticCurveTo(36 * s, -214 * s, 18 * s, -148 * s);
    ctx.lineTo(16 * s, -132 * s);
    ctx.lineTo(70 * s, -118 * s);
    ctx.quadraticCurveTo(92 * s, -108 * s, 88 * s, -78 * s);
    ctx.lineTo(78 * s, 168 * s);
    ctx.lineTo(-78 * s, 168 * s);
    ctx.lineTo(-88 * s, -78 * s);
    ctx.quadraticCurveTo(-92 * s, -108 * s, -70 * s, -118 * s);
    ctx.lineTo(-16 * s, -132 * s);
    ctx.closePath();
  }

  function drawHologramHost(ctx, s, t, alpha, ox, oy) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.globalAlpha = alpha;

    const point = Math.sin(t * 1.4) * 0.16;
    ctx.save();
    ctx.translate(78 * s, -100 * s);
    ctx.rotate(-0.95 + point);
    ctx.fillStyle = "#24365c";
    ctx.beginPath();
    roundRectPath(ctx, -11 * s, 0, 22 * s, 78 * s, 10 * s);
    ctx.fill();
    ctx.fillStyle = "#c9a48a";
    ctx.beginPath();
    ctx.ellipse(1 * s, 84 * s, 10 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#c9a48a";
    ctx.lineWidth = 2.6 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(3 * s, 90 * s);
    ctx.lineTo(8 * s, 108 * s);
    ctx.moveTo(-2 * s, 90 * s);
    ctx.lineTo(-4 * s, 104 * s);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(-78 * s, -98 * s);
    ctx.rotate(0.38 + Math.sin(t * 1.1) * 0.08);
    ctx.fillStyle = "#1e2c4a";
    ctx.beginPath();
    roundRectPath(ctx, -11 * s, 0, 22 * s, 82 * s, 10 * s);
    ctx.fill();
    ctx.fillStyle = "#c9a48a";
    ctx.beginPath();
    ctx.ellipse(0, 88 * s, 10 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const jacket = ctx.createLinearGradient(-90 * s, -120 * s, 96 * s, 170 * s);
    jacket.addColorStop(0, "#3a1848");
    jacket.addColorStop(0.38, "#5a2468");
    jacket.addColorStop(1, "#24102e");
    ctx.fillStyle = jacket;
    hostBodyPath(ctx, s);
    ctx.fill();

    ctx.fillStyle = "#c9a48a";
    ctx.beginPath();
    ctx.ellipse(0, -176 * s, 30 * s, 36 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b08970";
    ctx.beginPath();
    ctx.ellipse(0, -146 * s, 12 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#17121c";
    ctx.beginPath();
    ctx.ellipse(0, -196 * s, 32 * s, 20 * s, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-22 * s, -176 * s, 10 * s, 24 * s, 0.18, 0, Math.PI * 2);
    ctx.ellipse(22 * s, -176 * s, 10 * s, 24 * s, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(22 * s, -200 * s, 9 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2a211c";
    ctx.beginPath();
    ctx.ellipse(-9 * s, -178 * s, 3.1 * s, 2.0 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(10 * s, -178 * s, 3.1 * s, 2.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f4efe8";
    ctx.beginPath();
    ctx.arc(-8 * s, -178.4 * s, 1.0 * s, 0, Math.PI * 2);
    ctx.arc(11 * s, -178.4 * s, 1.0 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#6d4638";
    ctx.lineWidth = 1.3 * s;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -186 * s);
    ctx.quadraticCurveTo(-9 * s, -189 * s, -4 * s, -186 * s);
    ctx.moveTo(5 * s, -186 * s);
    ctx.quadraticCurveTo(10 * s, -189 * s, 15 * s, -186 * s);
    ctx.stroke();
    ctx.strokeStyle = "#8a5a48";
    ctx.beginPath();
    ctx.moveTo(-6 * s, -162 * s);
    ctx.quadraticCurveTo(1 * s, -157 * s, 8 * s, -162 * s);
    ctx.stroke();
    ctx.fillStyle = "rgba(168, 92, 78, 0.35)";
    ctx.beginPath();
    ctx.ellipse(-16 * s, -168 * s, 5 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(17 * s, -168 * s, 5 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#2ad4ee";
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath();
    ctx.arc(-28 * s, -176 * s, 10 * s, 0.35, 2.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-28 * s, -166 * s);
    ctx.quadraticCurveTo(-12 * s, -150 * s, 4 * s, -160 * s);
    ctx.stroke();
    ctx.fillStyle = "#2ad4ee";
    ctx.beginPath();
    ctx.arc(5 * s, -160 * s, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#d9c2ae";
    ctx.beginPath();
    ctx.moveTo(-11 * s, -140 * s);
    ctx.lineTo(11 * s, -140 * s);
    ctx.lineTo(16 * s, -124 * s);
    ctx.lineTo(-16 * s, -124 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#314872";
    ctx.beginPath();
    ctx.moveTo(-18 * s, -124 * s);
    ctx.lineTo(0, -102 * s);
    ctx.lineTo(18 * s, -124 * s);
    ctx.lineTo(11 * s, -124 * s);
    ctx.lineTo(0, -112 * s);
    ctx.lineTo(-11 * s, -124 * s);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(42, 212, 238, 0.88)";
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-36 * s, -112 * s);
    ctx.lineTo(-28 * s, 52 * s);
    ctx.moveTo(36 * s, -112 * s);
    ctx.lineTo(28 * s, 52 * s);
    ctx.moveTo(-20 * s, -28 * s);
    ctx.lineTo(22 * s, -14 * s);
    ctx.stroke();

    ctx.save();
    hostBodyPath(ctx, s);
    ctx.clip();
    ctx.strokeStyle = "rgba(90, 230, 255, 0.12)";
    ctx.lineWidth = 1;
    const scanOff = (t * 28) % 6;
    for (let y = -220 * s; y < 180 * s; y += 6 * s) {
      ctx.beginPath();
      ctx.moveTo(-120 * s, y + scanOff * s);
      ctx.lineTo(120 * s, y + scanOff * s);
      ctx.stroke();
    }
    const flick = 0.05 + 0.045 * Math.sin(t * 17.0);
    ctx.fillStyle = "rgba(80, 220, 255," + flick + ")";
    ctx.fillRect(-120 * s, -230 * s, 240 * s, 420 * s);
    ctx.restore();

    ctx.strokeStyle = "rgba(70, 196, 82, 0.36)";
    ctx.lineWidth = 5.5 * s;
    hostSilhouettePath(ctx, s);
    ctx.stroke();
    ctx.strokeStyle = "rgba(120, 230, 255, 0.48)";
    ctx.lineWidth = 1.5 * s;
    hostSilhouettePath(ctx, s);
    ctx.stroke();

    ctx.restore();
  }

  function drawHaloRings(ctx, s, t, cx, cy) {
    for (let i = 0; i < 6; i++) {
      const spin = t * (0.55 + i * 0.17) + i * 0.9;
      const rx = (92 + i * 18) * s;
      const ry = (24 + i * 6) * s;
      ctx.save();
      ctx.translate(cx, cy + Math.sin(t * 0.8 + i) * 3 * s);
      ctx.rotate(spin * 0.35 + i * 0.2);
      ctx.scale(1, ry / rx);
      ctx.strokeStyle = rgba(90, 230, 255, 0.28 + 0.08 * Math.sin(spin));
      ctx.lineWidth = (8.0 - i * 0.4) * s * (rx / 90);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(130, 230, 255, 0.24 + 0.10 * Math.sin(spin * 1.3));
      ctx.lineWidth = 1.4 * s * (rx / 90);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(210, 160, 255, 0.16);
      ctx.lineWidth = 0.85 * s * (rx / 90);
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.92, 0.4, 2.4);
      ctx.stroke();
      ctx.restore();
    }

    for (let k = 0; k < 12; k++) {
      const a = t * 0.9 + k * 0.52;
      const rr = (108 + (k % 4) * 16) * s;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr * 0.28;
      ctx.fillStyle = rgba(70, 190, 80, 0.22);
      ctx.beginPath();
      ctx.arc(px, py, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(140, 230, 255, 0.40);
      ctx.beginPath();
      ctx.arc(px, py, 1.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMechArm(ctx, s, t, ox, oy, angle, alpha, ghost) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    const metal = ghost ? "#6a7c88" : "#93a0ac";
    const dark = ghost ? "#2a333c" : "#2c343e";
    const accent = ghost ? "#3aa0b0" : "#2ad4ee";

    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, 18 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.arc(0, 0, 12 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5 * s;
    ctx.stroke();

    ctx.fillStyle = metal;
    ctx.beginPath();
    roundRectPath(ctx, 10 * s, -10 * s, 86 * s, 20 * s, 6 * s);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(20 * s, -3.2 * s, 62 * s, 6.4 * s);
    ctx.fillStyle = accent;
    ctx.fillRect(24 * s, -2.2 * s, 20 * s, 4.4 * s);
    ctx.strokeStyle = "#c9a15a";
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.moveTo(22 * s, 9 * s);
    ctx.lineTo(78 * s, 9 * s);
    ctx.stroke();

    ctx.translate(96 * s, 0);
    ctx.rotate(0.58 + Math.sin(t * 5.4 + 0.6) * 0.38);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = metal;
    ctx.beginPath();
    roundRectPath(ctx, 7 * s, -8 * s, 78 * s, 16 * s, 5 * s);
    ctx.fill();
    ctx.fillStyle = "#d4652a";
    ctx.fillRect(18 * s, -2.6 * s, 44 * s, 5.2 * s);

    ctx.translate(86 * s, 0);
    ctx.rotate(-0.42 + Math.sin(t * 7.2) * 0.28);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, 10 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(4 * s, -5.5 * s);
    ctx.lineTo(32 * s, -12 * s);
    ctx.lineTo(36 * s, -4.5 * s);
    ctx.lineTo(11 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(4 * s, 5.5 * s);
    ctx.lineTo(32 * s, 13 * s);
    ctx.lineTo(36 * s, 6.5 * s);
    ctx.lineTo(11 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(34 * s, -8 * s, 2.4 * s, 0, Math.PI * 2);
    ctx.arc(34 * s, 10 * s, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();

    if (!ghost) {
      ctx.strokeStyle = "rgba(64, 186, 74, 0.42)";
      ctx.lineWidth = 4.8 * s;
      ctx.beginPath();
      ctx.arc(0, 0, 12 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHoloPanels(ctx, s, t, cx, cy) {
    const panels = [
      { x: -168, y: -150, w: 86, h: 50, ph: 0.2 },
      { x: 128, y: -176, w: 76, h: 44, ph: 1.1 },
      { x: -150, y: 10, w: 70, h: 40, ph: 2.0 },
    ];
    for (let i = 0; i < panels.length; i++) {
      const p = panels[i];
      const bob = Math.sin(t * 1.3 + p.ph) * 5 * s;
      const x = cx + p.x * s;
      const y = cy + p.y * s + bob;
      ctx.save();
      ctx.globalAlpha = 0.58;
      ctx.fillStyle = "rgba(18, 40, 58, 0.55)";
      ctx.strokeStyle = "rgba(80, 220, 255, 0.55)";
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.rect(x, y, p.w * s, p.h * s);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(64, 186, 74, 0.30)";
      ctx.lineWidth = 3.6 * s;
      ctx.stroke();
      ctx.fillStyle = "rgba(120, 230, 255, 0.72)";
      for (let r = 0; r < 3; r++) {
        const ww = (0.35 + hash2(i + 1, r + 2) * 0.5) * p.w * s;
        ctx.fillRect(x + 6 * s, y + (11 + r * 11) * s, ww, 2.3 * s);
      }
      ctx.restore();
    }
  }

  function drawHologram(ctx, w, h, t) {
    resetCtx(ctx);
    paintUnevenScreen(ctx, w, h, t, false);
    const s = Math.min(w / 960, h / 540);
    const hx = w * 0.38;
    const hy = h * 0.62;
    const bob = Math.sin(t * 1.05) * 2.6 * s;

    drawContactShadow(ctx, hx, h * 0.91, 200 * s, 38 * s, false);
    drawContactShadow(ctx, w * 0.73, h * 0.89, 130 * s, 30 * s, false);

    drawHaloRings(ctx, s, t, hx, hy - 70 * s + bob);
    drawHoloPanels(ctx, s, t, hx, hy + bob);

    drawHologramHost(ctx, s, t, 0.18, hx - 10 * s, hy + bob + 3 * s);
    drawHologramHost(ctx, s, t, 0.11, hx + 9 * s, hy + bob - 2 * s);
    drawHologramHost(ctx, s, t, 1, hx, hy + bob);

    const baseX = w * 0.73;
    const baseY = h * 0.50;
    ctx.fillStyle = "#2a333c";
    ctx.beginPath();
    roundRectPath(ctx, baseX - 24 * s, baseY + 20 * s, 48 * s, 100 * s, 6 * s);
    ctx.fill();
    ctx.fillStyle = "#8b97a3";
    ctx.fillRect(baseX - 17 * s, baseY + 32 * s, 34 * s, 8 * s);
    ctx.fillStyle = "#2ad4ee";
    ctx.fillRect(baseX - 11 * s, baseY + 50 * s, 22 * s, 3.2 * s);

    const swing = Math.sin(t * 5.35) * 1.18 + Math.sin(t * 2.05) * 0.10;
    for (let g = 7; g >= 1; g--) {
      const tg = t - g * 0.022;
      const ag = Math.sin(tg * 5.35) * 1.18 + Math.sin(tg * 2.05) * 0.10;
      drawMechArm(ctx, s, tg, baseX, baseY, ag - 0.28, 0.10 + (7 - g) * 0.055, true);
    }
    drawMechArm(ctx, s, t, baseX, baseY, swing - 0.28, 1, false);

    ctx.strokeStyle = "rgba(70, 196, 82, 0.20)";
    ctx.lineWidth = 9 * s;
    ctx.beginPath();
    ctx.ellipse(hx, hy - 40 * s, 124 * s, 176 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    CVFX.bakeSpill(ctx, w, h, KEY_GREEN, 0.48);
  }

  function drawHairHead(ctx, s, t, hx, hy, forRefract) {
    const wind = Math.sin(t * 1.85) * 0.62 + Math.sin(t * 3.4) * 0.20;
    const gust = 0.70 + 0.30 * Math.sin(t * 0.9);

    if (!forRefract) {
      ctx.fillStyle = "#2c211c";
      ctx.beginPath();
      ctx.moveTo(hx - 50 * s, hy + 30 * s);
      ctx.quadraticCurveTo(hx - 78 * s, hy + 96 * s, hx - 68 * s, hy + 168 * s);
      ctx.lineTo(hx + 64 * s, hy + 168 * s);
      ctx.quadraticCurveTo(hx + 74 * s, hy + 92 * s, hx + 46 * s, hy + 30 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#6e2c3c";
      ctx.beginPath();
      ctx.moveTo(hx - 30 * s, hy + 36 * s);
      ctx.lineTo(hx + 28 * s, hy + 36 * s);
      ctx.lineTo(hx + 24 * s, hy + 78 * s);
      ctx.lineTo(hx - 26 * s, hy + 78 * s);
      ctx.closePath();
      ctx.fill();

      const skin = ctx.createRadialGradient(hx - 6 * s, hy - 8 * s, 4 * s, hx, hy, 44 * s);
      skin.addColorStop(0, "#e6b89a");
      skin.addColorStop(0.7, "#c48b6c");
      skin.addColorStop(1, "#8d5a44");
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(hx, hy, 34 * s, 42 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c48b6c";
      ctx.beginPath();
      ctx.ellipse(hx - 32 * s, hy + 2 * s, 6 * s, 9 * s, 0.2, 0, Math.PI * 2);
      ctx.ellipse(hx + 32 * s, hy + 2 * s, 6 * s, 9 * s, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx, hy + 38 * s, 13 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#2a1c18";
      ctx.beginPath();
      ctx.ellipse(hx - 11 * s, hy - 4 * s, 3.4 * s, 2.3 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(hx + 12 * s, hy - 4 * s, 3.4 * s, 2.3 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7a4a3c";
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(hx - 16 * s, hy - 12 * s);
      ctx.quadraticCurveTo(hx - 11 * s, hy - 14 * s, hx - 6 * s, hy - 12 * s);
      ctx.moveTo(hx + 7 * s, hy - 12 * s);
      ctx.quadraticCurveTo(hx + 12 * s, hy - 14 * s, hx + 17 * s, hy - 12 * s);
      ctx.stroke();
      ctx.strokeStyle = "#8a5344";
      ctx.beginPath();
      ctx.moveTo(hx - 6 * s, hy + 15 * s);
      ctx.quadraticCurveTo(hx + 1 * s, hy + 19 * s, hx + 8 * s, hy + 15 * s);
      ctx.stroke();

      ctx.fillStyle = "#1c1412";
      ctx.beginPath();
      ctx.ellipse(hx + 2 * s, hy - 24 * s, 38 * s, 26 * s, -0.08, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx + 26 * s, hy - 4 * s, 14 * s, 30 * s, 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(hx - 24 * s, hy + 2 * s, 12 * s, 28 * s, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const layers = forRefract ? 2 : 4;
    const count = forRefract ? 70 : 280;
    for (let layer = 0; layer < layers; layer++) {
      const n = Math.round(count * (layer === 0 ? 0.22 : layer === 1 ? 0.28 : layer === 2 ? 0.28 : 0.22));
      for (let i = 0; i < n; i++) {
        const id = layer * 2000 + i;
        const u = hash2(id * 0.17, 2.3);
        const v = hash2(id * 0.31, 5.1);
        const wiggle = hash2(id * 0.53, 8.7);
        const side = (u - 0.42) * 2;
        const rootX = hx + side * (16 + layer * 7) * s + (v - 0.5) * 10 * s;
        const rootY = hy - 30 * s + v * 22 * s - layer * 3 * s;
        const lift = (0.30 + wiggle * 0.9) * gust;
        const blow = (150 + v * 210 + layer * 42) * s * (0.82 + wind * 0.40);
        const tipX = rootX - blow - wind * 40 * s;
        const tipY = rootY + (6 + wiggle * 96 + layer * 14) * s - lift * 48 * s
          + Math.sin(t * 2.4 + id) * 9 * s;
        const c1x = rootX - 22 * s - wind * 12 * s;
        const c1y = rootY - (20 + lift * 22) * s;
        const c2x = tipX + 48 * s + wind * 14 * s;
        const c2y = tipY - 26 * s + Math.sin(t * 3.1 + i) * 12 * s;
        const thick = (layer === 3 ? 0.72 : 1.25) * s * (0.75 + v * 0.7);
        const tone = 22 + wiggle * 46;
        const col = [tone + 14, tone * 0.64, tone * 0.50];
        const tipMix = 0.36 + layer * 0.08 + (forRefract ? 0.06 : 0);
        drawStrand(ctx, rootX, rootY, c1x, c1y, c2x, c2y, tipX, tipY, thick, col, KEY_BLUE, tipMix, forRefract ? 5 : 6);
      }
    }

    if (!forRefract) {
      for (let i = 0; i < 90; i++) {
        const u = hash2(i + 40, 9.2);
        const rootX = hx - 10 * s + u * 32 * s;
        const rootY = hy - 38 * s + hash2(i, 3.3) * 10 * s;
        const tipX = rootX - (120 + u * 190) * s * gust - wind * 30 * s;
        const tipY = rootY - (6 + u * 34) * s + Math.sin(t * 2.8 + i) * 10 * s;
        drawStrand(
          ctx,
          rootX, rootY,
          rootX - 28 * s, rootY - 30 * s,
          tipX + 28 * s, tipY - 12 * s,
          tipX, tipY,
          0.50 * s,
          [52, 32, 24],
          KEY_BLUE,
          0.52,
          6
        );
      }
    }
  }

  function drawGlassSphere(ctx, s, t, sx, sy, R, hairFn) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, Math.PI * 2);
    ctx.clip();

    const interior = ctx.createRadialGradient(sx - R * 0.22, sy - R * 0.28, R * 0.06, sx, sy, R);
    interior.addColorStop(0, "rgba(255, 220, 168, 1)");
    interior.addColorStop(0.22, "rgba(168, 86, 48, 1)");
    interior.addColorStop(0.55, "rgba(36, 24, 28, 1)");
    interior.addColorStop(0.82, "rgba(18, 14, 16, 1)");
    interior.addColorStop(1, "rgba(10, 8, 10, 1)");
    ctx.fillStyle = interior;
    ctx.fillRect(sx - R, sy - R, R * 2, R * 2);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(0.64, 0.64);
    ctx.rotate(0.08 + Math.sin(t * 0.4) * 0.02);
    ctx.translate(-sx * 0.12, -sy * 0.06);
    ctx.globalAlpha = 0.58;
    hairFn(ctx, true);
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(-0.46, 0.46);
    ctx.globalAlpha = 0.26;
    hairFn(ctx, true);
    ctx.restore();

    for (let i = 0; i < 16; i++) {
      const yy = sy - R + (i + 0.5) * (R * 2 / 16);
      const wobble = Math.sin(t * 1.1 + i * 0.7) * 6 * s;
      ctx.strokeStyle = rgba(170, 196, 230, 0.10 + (i % 3) * 0.03);
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.moveTo(sx - R, yy);
      ctx.bezierCurveTo(sx - R * 0.3, yy + wobble, sx + R * 0.3, yy - wobble, sx + R, yy);
      ctx.stroke();
    }

    const caustic = ctx.createRadialGradient(sx + R * 0.18, sy + R * 0.22, 2, sx + R * 0.1, sy + R * 0.2, R * 0.45);
    caustic.addColorStop(0, "rgba(255, 236, 200, 0.38)");
    caustic.addColorStop(1, "rgba(255, 210, 150, 0)");
    ctx.fillStyle = caustic;
    ctx.beginPath();
    ctx.arc(sx + R * 0.12, sy + R * 0.18, R * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const fresnel = ctx.createRadialGradient(sx, sy, R * 0.72, sx, sy, R);
    fresnel.addColorStop(0, "rgba(16, 12, 12, 0)");
    fresnel.addColorStop(0.75, "rgba(28, 18, 16, 0.18)");
    fresnel.addColorStop(1, "rgba(8, 6, 8, 0.88)");
    ctx.fillStyle = fresnel;
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 186, 92, 0.82)";
    ctx.lineWidth = 7 * s;
    ctx.beginPath();
    ctx.arc(sx, sy, R + 1.2 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(226, 236, 255, 0.78)";
    ctx.lineWidth = 1.7 * s;
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(230, 240, 255, 0.78)";
    ctx.lineWidth = 3.3 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.ellipse(sx - R * 0.28, sy - R * 0.34, R * 0.22, R * 0.10, -0.7, 0.2, 2.2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.beginPath();
    ctx.ellipse(sx - R * 0.34, sy - R * 0.40, 5.8 * s, 3.3 * s, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(210, 230, 255, 0.48)";
    ctx.beginPath();
    ctx.arc(sx + R * 0.30, sy + R * 0.26, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(36, 78, 190, 0.40)";
    ctx.lineWidth = 10 * s;
    ctx.beginPath();
    ctx.arc(sx, sy, R + 3 * s, 0.6, 2.5);
    ctx.stroke();
  }

  function drawBluesphere(ctx, w, h, t) {
    resetCtx(ctx);
    paintUnevenScreen(ctx, w, h, t, true);
    const s = Math.min(w / 960, h / 540);
    const sx = w * 0.38;
    const sy = h * 0.50;
    const R = Math.min(w, h) * 0.262;
    const hx = w * 0.68;
    const hy = h * 0.45 + Math.sin(t * 1.05) * 2.2 * s;

    drawContactShadow(ctx, sx, sy + R + 20 * s, R * 1.18, 30 * s, true);
    drawContactShadow(ctx, hx, h * 0.91, 130 * s, 32 * s, true);

    ctx.fillStyle = "#1a1e28";
    ctx.beginPath();
    ctx.moveTo(sx - 30 * s, sy + R - 4 * s);
    ctx.lineTo(sx + 30 * s, sy + R - 4 * s);
    ctx.lineTo(sx + 38 * s, sy + R + 24 * s);
    ctx.lineTo(sx - 38 * s, sy + R + 24 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2c3344";
    ctx.fillRect(sx - 42 * s, sy + R + 22 * s, 84 * s, 8 * s);
    ctx.strokeStyle = "rgba(40, 80, 190, 0.38)";
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(sx - 42 * s, sy + R + 22 * s, 84 * s, 8 * s);

    function hairPass(c, refr) {
      drawHairHead(c, s, t, hx, hy, refr);
    }

    drawHairHead(ctx, s, t, hx, hy, false);

    ctx.save();
    ctx.globalAlpha = 1;
    drawGlassSphere(ctx, s, t, sx, sy, R, hairPass);
    ctx.restore();

    for (let i = 0; i < 220; i++) {
      const u = hash2(i + 90, 1.7);
      const v = hash2(i + 12, 4.4);
      const rootX = hx - 14 * s + u * 26 * s;
      const rootY = hy - 24 * s + v * 20 * s;
      const tipX = sx - R * 0.92 + u * R * 1.35;
      const tipY = sy - R * 0.72 + v * R * 1.45 + Math.sin(t * 2.2 + i) * 12 * s;
      const midX = lerp(rootX, tipX, 0.50) - 18 * s;
      const midY = lerp(rootY, tipY, 0.30) - 32 * s;
      const tone = 26 + hash2(i, 6.6) * 28;
      drawStrand(
        ctx,
        rootX, rootY,
        rootX - 42 * s, rootY - 24 * s,
        midX, midY,
        tipX, tipY,
        (0.42 + (i % 5) * 0.08) * s,
        [tone + 16, tone * 0.7, tone * 0.52],
        KEY_BLUE,
        0.50,
        7
      );
    }

    ctx.strokeStyle = "rgba(40, 86, 200, 0.32)";
    ctx.lineWidth = 8 * s;
    ctx.beginPath();
    ctx.ellipse(hx, hy + 12 * s, 76 * s, 120 * s, 0, 0, Math.PI * 2);
    ctx.stroke();

    CVFX.bakeSpill(ctx, w, h, KEY_BLUE, 0.52);
  }

  const drawers = CVFX.FG_DRAWERS || (CVFX.FG_DRAWERS = {});
  drawers.astronaut = drawAstronaut;
  drawers.hologram = drawHologram;
  drawers.bluesphere = drawBluesphere;
})(window);
