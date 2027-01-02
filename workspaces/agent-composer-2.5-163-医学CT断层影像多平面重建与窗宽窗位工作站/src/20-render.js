"use strict";

const MedScanRender = (() => {
  const { NX, NY, NZ, idx, clamp } = MedScanCore;

  function huToGray(hu, ww, wl) {
    const lo = wl - ww / 2;
    const g = ((hu - lo) / ww) * 255;
    return clamp(Math.round(g), 0, 255);
  }

  function renderAxialSlice(data, z, ww, wl, outW, outH) {
    const img = new Uint8ClampedArray(outW * outH * 4);
    const zx = clamp(Math.floor(z), 0, NZ - 1);
    for (let py = 0; py < outH; py++) {
      const y = Math.floor((py / outH) * NY);
      for (let px = 0; px < outW; px++) {
        const x = Math.floor((px / outW) * NX);
        const hu = data[idx(x, y, zx)];
        const g = huToGray(hu, ww, wl);
        const o = (py * outW + px) * 4;
        img[o] = g;
        img[o + 1] = g;
        img[o + 2] = g;
        img[o + 3] = 255;
      }
    }
    return img;
  }

  function renderSagittalSlice(data, x, ww, wl, outW, outH) {
    const img = new Uint8ClampedArray(outW * outH * 4);
    const xi = clamp(Math.floor(x), 0, NX - 1);
    for (let py = 0; py < outH; py++) {
      const z = Math.floor(((outH - 1 - py) / outH) * NZ);
      for (let px = 0; px < outW; px++) {
        const y = Math.floor((px / outW) * NY);
        const hu = data[idx(xi, y, z)];
        const g = huToGray(hu, ww, wl);
        const o = (py * outW + px) * 4;
        img[o] = g;
        img[o + 1] = g;
        img[o + 2] = g;
        img[o + 3] = 255;
      }
    }
    return img;
  }

  function renderCoronalSlice(data, y, ww, wl, outW, outH) {
    const img = new Uint8ClampedArray(outW * outH * 4);
    const yi = clamp(Math.floor(y), 0, NY - 1);
    for (let py = 0; py < outH; py++) {
      const z = Math.floor(((outH - 1 - py) / outH) * NZ);
      for (let px = 0; px < outW; px++) {
        const x = Math.floor((px / outW) * NX);
        const hu = data[idx(x, yi, z)];
        const g = huToGray(hu, ww, wl);
        const o = (py * outW + px) * 4;
        img[o] = g;
        img[o + 1] = g;
        img[o + 2] = g;
        img[o + 3] = 255;
      }
    }
    return img;
  }

  function putImage(ctx, img, w, h) {
    const c = ctx.canvas;
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    ctx.putImageData(new ImageData(img, w, h), 0, 0);
  }

  function buildHistogram(data, ww, wl, bins = 64) {
    const lo = wl - ww / 2;
    const hi = wl + ww / 2;
    const hist = new Uint32Array(bins);
    const step = Math.max(1, Math.floor(data.length / 120000));
    for (let i = 0; i < data.length; i += step) {
      const h = data[i];
      if (h < lo || h > hi) continue;
      const b = Math.min(bins - 1, Math.floor(((h - lo) / (hi - lo)) * bins));
      hist[b]++;
    }
    return { hist, lo, hi };
  }

  function drawHistogram(canvas, data, ww, wl) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const { hist, lo, hi } = buildHistogram(data, ww, wl, w);
    let max = 1;
    for (let i = 0; i < hist.length; i++) if (hist[i] > max) max = hist[i];
    ctx.fillStyle = "#3a4a54";
    for (let i = 0; i < w; i++) {
      const bh = Math.round((hist[i] / max) * (h - 4));
      ctx.fillRect(i, h - bh, 1, bh);
    }
    const xLo = 0;
    const xHi = w - 1;
    ctx.strokeStyle = "rgba(61, 214, 198, 0.9)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xLo, h - 2);
    ctx.lineTo(xHi, 2);
    ctx.stroke();
    const wlX = ((wl - lo) / (hi - lo)) * w;
    ctx.strokeStyle = "#fbbf24";
    ctx.beginPath();
    ctx.moveTo(wlX, 0);
    ctx.lineTo(wlX, h);
    ctx.stroke();
  }

  return {
    huToGray,
    renderAxialSlice,
    renderSagittalSlice,
    renderCoronalSlice,
    putImage,
    buildHistogram,
    drawHistogram,
  };
})();