/* CineGrade Studio — real-pixel RGB parade, luma waveform, vectorscope, histogram */
(function (global) {
  "use strict";

  const BG = "#07080a";
  const AMBER = "#d4b06a";
  const AMBER_DIM = "rgba(212, 176, 106, 0.55)";
  const GREEN_DIM = "rgba(126, 196, 138, 0.72)";
  const GRID = "rgba(168, 154, 112, 0.16)";
  const GRID_STRONG = "rgba(196, 168, 96, 0.38)";
  const LEGAL = "rgba(214, 92, 72, 0.55)";
  const KR = 0.2126;
  const KG = 0.7152;
  const KB = 0.0722;
  const CB_SCALE = 1.8556;
  const CR_SCALE = 1.5748;
  const SKIN_DEG = 123;
  const VECTOR_RANGE = 0.62;
  const VECTOR_BINS = 96;
  const MAX_DRAW_SAMPLES = 480000;
  const MAX_ANALYZE_SAMPLES = 1280 * 720;

  const BAR_TARGETS_75 = [
    { name: "R", r: 0.75, g: 0.0, b: 0.0, fill: "#e25a4a" },
    { name: "Yl", r: 0.75, g: 0.75, b: 0.0, fill: "#d6c24a" },
    { name: "G", r: 0.0, g: 0.75, b: 0.0, fill: "#4ec86a" },
    { name: "Cy", r: 0.0, g: 0.75, b: 0.75, fill: "#3ec8c4" },
    { name: "B", r: 0.0, g: 0.0, b: 0.75, fill: "#4a78e2" },
    { name: "Mg", r: 0.75, g: 0.0, b: 0.75, fill: "#d45ad0" }
  ];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function luma709(r, g, b) {
    return KR * r + KG * g + KB * b;
  }

  function rgbToYCbCr(r, g, b) {
    const y = luma709(r, g, b);
    return {
      y: y,
      cb: (b - y) / CB_SCALE,
      cr: (r - y) / CR_SCALE
    };
  }

  function validImage(imageData) {
    return !!(
      imageData &&
      imageData.data &&
      imageData.width > 0 &&
      imageData.height > 0 &&
      imageData.data.length >= imageData.width * imageData.height * 4
    );
  }

  function getCtx(canvas) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    const w = canvas.width | 0;
    const h = canvas.height | 0;
    if (w < 2 || h < 2) return null;
    return canvas.getContext("2d", { willReadFrequently: true });
  }

  function fontPx(h, ratio, minPx, maxPx) {
    return clamp(Math.round(h * ratio), minPx, maxPx);
  }

  function setFont(ctx, px, weight) {
    ctx.font = (weight || "600") + " " + px + "px Consolas, 'Segoe UI', monospace";
  }

  function fillBackground(ctx, w, h) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);
  }

  function chooseStride(srcW, srcH, maxSamples, preferColumns) {
    let stepX = 1;
    let stepY = 1;
    const limit = Math.max(1, maxSamples | 0);
    while (Math.ceil(srcW / stepX) * Math.ceil(srcH / stepY) > limit) {
      if (preferColumns) {
        if (srcH / stepY > 48 && stepY <= stepX + 1) stepY += 1;
        else stepX += 1;
      } else if (stepX <= stepY) {
        stepX += 1;
      } else {
        stepY += 1;
      }
    }
    return { stepX: stepX, stepY: stepY };
  }

  function forEachSample(imageData, stepX, stepY, fn) {
    const w = imageData.width;
    const h = imageData.height;
    const data = imageData.data;
    let count = 0;
    for (let y = 0; y < h; y += stepY) {
      let i = y * w * 4;
      for (let x = 0; x < w; x += stepX) {
        fn(x, y, data[i], data[i + 1], data[i + 2], count);
        count += 1;
        i += stepX * 4;
      }
    }
    return count;
  }

  function emptyAnalyze() {
    return {
      meanLuma: 0,
      meanIRE: 0,
      clipLow: 0,
      clipHigh: 0,
      histR: new Uint32Array(256),
      histG: new Uint32Array(256),
      histB: new Uint32Array(256),
      histY: new Uint32Array(256),
      paradeEnergy: 0,
      vectorPeak: { cb: 0, cr: 0, count: 0 },
      sampleCount: 0
    };
  }

  function analyze(imageData) {
    if (!validImage(imageData)) return emptyAnalyze();

    const srcW = imageData.width;
    const srcH = imageData.height;
    const stride = chooseStride(srcW, srcH, MAX_ANALYZE_SAMPLES, false);
    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    const histY = new Uint32Array(256);
    const chroma = new Uint32Array(VECTOR_BINS * VECTOR_BINS);
    let sumY = 0;
    let clipLow = 0;
    let clipHigh = 0;
    let paradeEnergy = 0;
    let peakCount = 0;
    let peakIndex = 0;

    const sampleCount = forEachSample(imageData, stride.stepX, stride.stepY, function (x, y, r8, g8, b8) {
      histR[r8] += 1;
      histG[g8] += 1;
      histB[b8] += 1;

      const r = r8 / 255;
      const g = g8 / 255;
      const b = b8 / 255;
      const Y = luma709(r, g, b);
      sumY += Y;
      const yBin = clamp(Math.round(Y * 255), 0, 255);
      histY[yBin] += 1;

      if (r8 === 0 || g8 === 0 || b8 === 0) clipLow += 1;
      if (r8 === 255 || g8 === 255 || b8 === 255) clipHigh += 1;

      paradeEnergy += 3;

      const cb = (b - Y) / CB_SCALE;
      const cr = (r - Y) / CR_SCALE;
      const u = clamp(Math.floor(((cb + VECTOR_RANGE) / (2 * VECTOR_RANGE)) * VECTOR_BINS), 0, VECTOR_BINS - 1);
      const v = clamp(Math.floor(((cr + VECTOR_RANGE) / (2 * VECTOR_RANGE)) * VECTOR_BINS), 0, VECTOR_BINS - 1);
      const idx = v * VECTOR_BINS + u;
      const next = chroma[idx] + 1;
      chroma[idx] = next;
      if (next > peakCount) {
        peakCount = next;
        peakIndex = idx;
      }
    });

    const peakV = (peakIndex / VECTOR_BINS) | 0;
    const peakU = peakIndex - peakV * VECTOR_BINS;
    const meanLuma = sampleCount > 0 ? sumY / sampleCount : 0;

    return {
      meanLuma: meanLuma,
      meanIRE: meanLuma * 100,
      clipLow: clipLow,
      clipHigh: clipHigh,
      histR: histR,
      histG: histG,
      histB: histB,
      histY: histY,
      paradeEnergy: paradeEnergy,
      vectorPeak: {
        cb: -VECTOR_RANGE + ((peakU + 0.5) / VECTOR_BINS) * (2 * VECTOR_RANGE),
        cr: -VECTOR_RANGE + ((peakV + 0.5) / VECTOR_BINS) * (2 * VECTOR_RANGE),
        count: peakCount
      },
      sampleCount: sampleCount
    };
  }

  function phosphorGain(sampleCount, columns) {
    const perCol = sampleCount / Math.max(1, columns);
    return 3.4 / Math.max(2.5, perCol / 18);
  }

  function blitPhosphor(ctx, dens, w, h, rgb, gain) {
    const img = ctx.getImageData(0, 0, w, h);
    const px = img.data;
    const cr = rgb[0];
    const cg = rgb[1];
    const cb = rgb[2];
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const c = dens[row + x];
        if (c <= 0) continue;
        let glow = c;
        if (x > 0) glow += dens[row + x - 1] * 0.28;
        if (x + 1 < w) glow += dens[row + x + 1] * 0.28;
        if (y > 0) glow += dens[row - w + x] * 0.22;
        if (y + 1 < h) glow += dens[row + w + x] * 0.22;
        const t = 1 - Math.exp(-glow * gain);
        if (t < 0.012) continue;
        const i = (row + x) * 4;
        const core = t * t;
        px[i] = Math.min(255, px[i] + cr * t + 70 * core);
        px[i + 1] = Math.min(255, px[i + 1] + cg * t + 70 * core);
        px[i + 2] = Math.min(255, px[i + 2] + cb * t + 70 * core);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function drawParade(canvas, imageData) {
    const ctx = getCtx(canvas);
    if (!ctx) return;
    const w = canvas.width | 0;
    const h = canvas.height | 0;
    fillBackground(ctx, w, h);

    const padX = Math.max(4, Math.round(w * 0.012));
    const padTop = Math.max(16, Math.round(h * 0.1));
    const padBot = Math.max(6, Math.round(h * 0.04));
    const gap = Math.max(4, Math.round(w * 0.012));
    const innerW = w - padX * 2 - gap * 2;
    const panelW = Math.max(8, Math.floor(innerW / 3));
    const plotH = Math.max(8, h - padTop - padBot);
    const panels = [
      { x: padX, key: "R", color: [232, 72, 64] },
      { x: padX + panelW + gap, key: "G", color: [64, 210, 96] },
      { x: padX + (panelW + gap) * 2, key: "B", color: [72, 128, 240] }
    ];

    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let p = 0; p < 3; p++) {
      const x0 = panels[p].x + 0.5;
      const x1 = panels[p].x + panelW - 0.5;
      ctx.rect(x0, padTop + 0.5, panelW - 1, plotH - 1);
      for (let t = 1; t < 4; t++) {
        const gy = padTop + Math.round((plotH * t) / 4) + 0.5;
        ctx.moveTo(x0, gy);
        ctx.lineTo(x1, gy);
      }
      ctx.moveTo(panels[p].x + Math.round(panelW / 2) + 0.5, padTop);
      ctx.lineTo(panels[p].x + Math.round(panelW / 2) + 0.5, padTop + plotH);
    }
    ctx.stroke();

    const labelPx = fontPx(h, 0.07, 10, 16);
    setFont(ctx, labelPx, "700");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p === 0 ? "#e07068" : p === 1 ? "#6ed084" : "#78a0ee";
      ctx.fillText(panels[p].key, panels[p].x + panelW / 2, padTop * 0.48);
    }

    if (!validImage(imageData)) return;

    const srcW = imageData.width;
    const srcH = imageData.height;
    const stride = chooseStride(srcW, srcH, MAX_DRAW_SAMPLES, true);
    const densR = new Float32Array(panelW * plotH);
    const densG = new Float32Array(panelW * plotH);
    const densB = new Float32Array(panelW * plotH);
    const yMax = plotH - 1;

    const sampleCount = forEachSample(imageData, stride.stepX, stride.stepY, function (sx, sy, r8, g8, b8) {
      const col = clamp(Math.floor((sx * panelW) / srcW), 0, panelW - 1);
      const yR = yMax - Math.round((r8 / 255) * yMax);
      const yG = yMax - Math.round((g8 / 255) * yMax);
      const yB = yMax - Math.round((b8 / 255) * yMax);
      densR[yR * panelW + col] += 1;
      densG[yG * panelW + col] += 1;
      densB[yB * panelW + col] += 1;
    });

    const gain = phosphorGain(sampleCount, panelW);
    const full = ctx.getImageData(0, 0, w, h);
    const px = full.data;

    for (let p = 0; p < 3; p++) {
      const ox = panels[p].x;
      const color = panels[p].color;
      const buf = p === 0 ? densR : p === 1 ? densG : densB;
      for (let y = 0; y < plotH; y++) {
        const cy = padTop + y;
        if (cy < 0 || cy >= h) continue;
        for (let x = 0; x < panelW; x++) {
          const c = buf[y * panelW + x];
          if (c <= 0) continue;
          let glow = c;
          if (x > 0) glow += buf[y * panelW + x - 1] * 0.3;
          if (x + 1 < panelW) glow += buf[y * panelW + x + 1] * 0.3;
          if (y > 0) glow += buf[(y - 1) * panelW + x] * 0.22;
          if (y + 1 < plotH) glow += buf[(y + 1) * panelW + x] * 0.22;
          const t = 1 - Math.exp(-glow * gain);
          if (t < 0.012) continue;
          const cx = ox + x;
          if (cx < 0 || cx >= w) continue;
          const i = (cy * w + cx) * 4;
          const core = t * t;
          px[i] = Math.min(255, px[i] + color[0] * t + 50 * core);
          px[i + 1] = Math.min(255, px[i + 1] + color[1] * t + 50 * core);
          px[i + 2] = Math.min(255, px[i + 2] + color[2] * t + 50 * core);
        }
      }
    }
    ctx.putImageData(full, 0, 0);

    ctx.strokeStyle = GRID_STRONG;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  function drawWaveform(canvas, imageData) {
    const ctx = getCtx(canvas);
    if (!ctx) return;
    const w = canvas.width | 0;
    const h = canvas.height | 0;
    fillBackground(ctx, w, h);

    const labelPx = fontPx(h, 0.055, 9, 13);
    const padL = Math.max(28, Math.round(w * 0.1));
    const padR = Math.max(8, Math.round(w * 0.03));
    const padTop = Math.max(14, Math.round(h * 0.08));
    const padBot = Math.max(8, Math.round(h * 0.05));
    const plotX = padL;
    const plotY = padTop;
    const plotW = Math.max(8, w - padL - padR);
    const plotH = Math.max(8, h - padTop - padBot);

    function ireToY(ire) {
      return plotY + (1 - ire / 100) * (plotH - 1);
    }

    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(plotX + 0.5, plotY + 0.5, plotW - 1, plotH - 1);
    const ticks = [0, 20, 40, 60, 80, 100];
    for (let i = 0; i < ticks.length; i++) {
      const gy = Math.round(ireToY(ticks[i])) + 0.5;
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
    }
    for (let t = 1; t < 4; t++) {
      const gx = plotX + Math.round((plotW * t) / 4) + 0.5;
      ctx.moveTo(gx, plotY);
      ctx.lineTo(gx, plotY + plotH);
    }
    ctx.stroke();

    ctx.strokeStyle = LEGAL;
    ctx.beginPath();
    ctx.moveTo(plotX, Math.round(ireToY(0)) + 0.5);
    ctx.lineTo(plotX + plotW, Math.round(ireToY(0)) + 0.5);
    ctx.moveTo(plotX, Math.round(ireToY(100)) + 0.5);
    ctx.lineTo(plotX + plotW, Math.round(ireToY(100)) + 0.5);
    ctx.stroke();

    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = "rgba(212, 176, 106, 0.28)";
    ctx.beginPath();
    ctx.moveTo(plotX, Math.round(ireToY(7.5)) + 0.5);
    ctx.lineTo(plotX + plotW, Math.round(ireToY(7.5)) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    setFont(ctx, labelPx, "600");
    ctx.fillStyle = AMBER;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i < ticks.length; i++) {
      ctx.fillText(String(ticks[i]), plotX - 4, ireToY(ticks[i]));
    }
    ctx.textAlign = "left";
    ctx.fillStyle = GREEN_DIM;
    ctx.fillText("IRE", 4, padTop * 0.45);
    ctx.fillStyle = AMBER_DIM;
    ctx.textAlign = "right";
    ctx.fillText("LUMA", w - 6, padTop * 0.45);

    if (!validImage(imageData)) return;

    const srcW = imageData.width;
    const srcH = imageData.height;
    const stride = chooseStride(srcW, srcH, MAX_DRAW_SAMPLES, true);
    const dens = new Float32Array(plotW * plotH);
    const yMax = plotH - 1;

    const sampleCount = forEachSample(imageData, stride.stepX, stride.stepY, function (sx, sy, r8, g8, b8) {
      const Y = luma709(r8 / 255, g8 / 255, b8 / 255);
      const ire = Y * 100;
      const col = clamp(Math.floor((sx * plotW) / srcW), 0, plotW - 1);
      const row = clamp(Math.round((1 - ire / 100) * yMax), 0, yMax);
      dens[row * plotW + col] += 1;
    });

    const gain = phosphorGain(sampleCount, plotW);
    const img = ctx.getImageData(0, 0, w, h);
    const px = img.data;
    for (let y = 0; y < plotH; y++) {
      const cy = plotY + y;
      if (cy < 0 || cy >= h) continue;
      for (let x = 0; x < plotW; x++) {
        const c = dens[y * plotW + x];
        if (c <= 0) continue;
        let glow = c;
        if (x > 0) glow += dens[y * plotW + x - 1] * 0.3;
        if (x + 1 < plotW) glow += dens[y * plotW + x + 1] * 0.3;
        if (y > 0) glow += dens[(y - 1) * plotW + x] * 0.22;
        if (y + 1 < plotH) glow += dens[(y + 1) * plotW + x] * 0.22;
        const t = 1 - Math.exp(-glow * gain);
        if (t < 0.012) continue;
        const cx = plotX + x;
        if (cx < 0 || cx >= w) continue;
        const i = (cy * w + cx) * 4;
        const core = t * t;
        px[i] = Math.min(255, px[i] + 168 * t + 80 * core);
        px[i + 1] = Math.min(255, px[i + 1] + 236 * t + 40 * core);
        px[i + 2] = Math.min(255, px[i + 2] + 150 * t + 70 * core);
      }
    }
    ctx.putImageData(img, 0, 0);

    ctx.strokeStyle = GRID_STRONG;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  function addSplat(dens, w, h, x, y) {
    for (let dy = -2; dy <= 2; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 > 5) continue;
        dens[yy * w + xx] += d2 === 0 ? 1 : d2 <= 2 ? 0.42 : 0.16;
      }
    }
  }

  function drawVectorscope(canvas, imageData) {
    const ctx = getCtx(canvas);
    if (!ctx) return;
    const w = canvas.width | 0;
    const h = canvas.height | 0;
    fillBackground(ctx, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const radius = Math.max(12, Math.min(w, h) * 0.38);
    const scale = radius / VECTOR_RANGE;
    const labelPx = fontPx(Math.min(w, h), 0.055, 9, 13);

    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.arc(cx, cy, radius * 0.75, 0, Math.PI * 2);
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.arc(cx, cy, radius * 0.25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - radius, cy + 0.5);
    ctx.lineTo(cx + radius, cy + 0.5);
    ctx.moveTo(cx + 0.5, cy - radius);
    ctx.lineTo(cx + 0.5, cy + radius);
    ctx.stroke();

    ctx.strokeStyle = "rgba(168, 154, 112, 0.1)";
    ctx.beginPath();
    for (let a = 0; a < 360; a += 30) {
      const rad = (a * Math.PI) / 180;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rad) * radius, cy - Math.sin(rad) * radius);
    }
    ctx.stroke();

    const skinRad = (SKIN_DEG * Math.PI) / 180;
    const skinLen = radius * 0.78;
    const skinX = cx + Math.cos(skinRad) * skinLen;
    const skinY = cy - Math.sin(skinRad) * skinLen;
    ctx.strokeStyle = "rgba(232, 176, 132, 0.85)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(skinX, skinY);
    ctx.stroke();
    ctx.lineWidth = 1;
    setFont(ctx, labelPx, "700");
    ctx.fillStyle = "#e8b484";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("SKIN", skinX + 4, skinY - 2);

    const box = Math.max(5, Math.round(radius * 0.055));
    for (let i = 0; i < BAR_TARGETS_75.length; i++) {
      const t = BAR_TARGETS_75[i];
      const ycc = rgbToYCbCr(t.r, t.g, t.b);
      const tx = cx + ycc.cb * scale;
      const ty = cy - ycc.cr * scale;
      ctx.strokeStyle = t.fill;
      ctx.strokeRect(tx - box / 2, ty - box / 2, box, box);
      ctx.fillStyle = t.fill;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const lx = cx + ycc.cb * scale * 1.16;
      const ly = cy - ycc.cr * scale * 1.16;
      ctx.fillText(t.name, lx, ly);
    }

    setFont(ctx, labelPx, "600");
    ctx.fillStyle = AMBER_DIM;
    ctx.textAlign = "left";
    ctx.fillText("VECTOR", 6, Math.max(10, h * 0.06));
    ctx.fillStyle = GREEN_DIM;
    ctx.textAlign = "right";
    ctx.fillText("75%", w - 6, Math.max(10, h * 0.06));

    if (validImage(imageData)) {
      const stride = chooseStride(imageData.width, imageData.height, MAX_DRAW_SAMPLES, false);
      const dens = new Float32Array(w * h);

      const sampleCount = forEachSample(imageData, stride.stepX, stride.stepY, function (sx, sy, r8, g8, b8) {
        const ycc = rgbToYCbCr(r8 / 255, g8 / 255, b8 / 255);
        const px = Math.round(cx + ycc.cb * scale);
        const py = Math.round(cy - ycc.cr * scale);
        if (px < 0 || py < 0 || px >= w || py >= h) return;
        addSplat(dens, w, h, px, py);
      });

      const gain = 0.85 / Math.max(1, Math.sqrt(sampleCount) / 110);
      blitPhosphor(ctx, dens, w, h, [110, 236, 142], Math.max(0.12, gain));
    }

    ctx.strokeStyle = GRID_STRONG;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  function histMax(hist) {
    let m = 1;
    for (let i = 0; i < hist.length; i++) {
      if (hist[i] > m) m = hist[i];
    }
    return m;
  }

  function histPath(ctx, hist, maxV, plotX, plotY, plotW, plotH) {
    ctx.beginPath();
    ctx.moveTo(plotX, plotY + plotH);
    for (let i = 0; i < 256; i++) {
      const x = plotX + (i / 255) * (plotW - 1);
      const bh = hist[i] > 0 ? Math.max(1.25, (hist[i] / maxV) * (plotH - 1)) : 0;
      ctx.lineTo(x, plotY + plotH - bh);
    }
    ctx.lineTo(plotX + plotW - 1, plotY + plotH);
    ctx.closePath();
  }

  function fillHistChannel(ctx, hist, maxV, plotX, plotY, plotW, plotH, fill, stroke) {
    histPath(ctx, hist, maxV, plotX, plotY, plotW, plotH);
    ctx.fillStyle = fill;
    ctx.fill();
    histPath(ctx, hist, maxV, plotX, plotY, plotW, plotH);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.15;
    ctx.stroke();
  }

  function drawHistogram(canvas, imageData) {
    const ctx = getCtx(canvas);
    if (!ctx) return;
    const w = canvas.width | 0;
    const h = canvas.height | 0;
    fillBackground(ctx, w, h);

    const stats = analyze(imageData);
    const labelPx = fontPx(h, 0.055, 9, 13);
    const padL = Math.max(10, Math.round(w * 0.04));
    const padR = Math.max(10, Math.round(w * 0.04));
    const padTop = Math.max(28, Math.round(h * 0.2));
    const padBot = Math.max(16, Math.round(h * 0.12));
    const plotX = padL;
    const plotY = padTop;
    const plotW = Math.max(8, w - padL - padR);
    const plotH = Math.max(8, h - padTop - padBot);

    ctx.strokeStyle = GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(plotX + 0.5, plotY + 0.5, plotW - 1, plotH - 1);
    for (let t = 1; t < 4; t++) {
      const gy = plotY + Math.round((plotH * t) / 4) + 0.5;
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
    }
    const marks = [0, 64, 128, 192, 255];
    for (let i = 0; i < marks.length; i++) {
      const gx = plotX + (marks[i] / 255) * (plotW - 1) + 0.5;
      ctx.moveTo(gx, plotY);
      ctx.lineTo(gx, plotY + plotH);
    }
    ctx.stroke();

    const maxV = Math.max(histMax(stats.histR), histMax(stats.histG), histMax(stats.histB));
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotX, plotY, plotW, plotH);
    ctx.clip();
    fillHistChannel(ctx, stats.histR, maxV, plotX, plotY, plotW, plotH, "rgba(220, 64, 58, 0.42)", "rgba(255, 120, 110, 0.85)");
    fillHistChannel(ctx, stats.histG, maxV, plotX, plotY, plotW, plotH, "rgba(58, 196, 86, 0.38)", "rgba(120, 230, 140, 0.8)");
    fillHistChannel(ctx, stats.histB, maxV, plotX, plotY, plotW, plotH, "rgba(64, 118, 230, 0.40)", "rgba(130, 170, 255, 0.85)");
    ctx.restore();

    setFont(ctx, labelPx, "700");
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = AMBER;
    ctx.fillText("HISTOGRAM", 8, padTop * 0.28);

    ctx.font = "700 " + labelPx + "px Consolas, 'Segoe UI', monospace";
    ctx.fillStyle = "#e07068";
    ctx.fillText("R", 8 + labelPx * 6.2, padTop * 0.28);
    ctx.fillStyle = "#6ed084";
    ctx.fillText("G", 8 + labelPx * 7.5, padTop * 0.28);
    ctx.fillStyle = "#78a0ee";
    ctx.fillText("B", 8 + labelPx * 8.8, padTop * 0.28);

    const clipY = padTop * 0.68;
    ctx.textAlign = "left";
    ctx.fillStyle = stats.clipLow > 0 ? "#e07050" : AMBER_DIM;
    ctx.fillText("LO CLIP " + stats.clipLow, 8, clipY);
    ctx.textAlign = "right";
    ctx.fillStyle = stats.clipHigh > 0 ? "#e07050" : AMBER_DIM;
    ctx.fillText("HI CLIP " + stats.clipHigh, w - 8, clipY);

    setFont(ctx, Math.max(8, labelPx - 1), "600");
    ctx.fillStyle = AMBER_DIM;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i < marks.length; i++) {
      const gx = plotX + (marks[i] / 255) * (plotW - 1);
      ctx.fillText(String(marks[i]), gx, plotY + plotH + 3);
    }

    ctx.strokeStyle = GRID_STRONG;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  global.CineScopes = {
    drawParade: drawParade,
    drawWaveform: drawWaveform,
    drawVectorscope: drawVectorscope,
    drawHistogram: drawHistogram,
    analyze: analyze
  };
})(typeof window !== "undefined" ? window : globalThis);
