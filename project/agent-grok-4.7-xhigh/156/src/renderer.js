(function (root) {
  "use strict";

  const rgbCache = new Map();

  function hexToRgb(hex) {
    const key = String(hex || "#cccccc").toLowerCase();
    if (rgbCache.has(key)) return rgbCache.get(key);
    let h = key.replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    const rgb = Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [180, 160, 140];
    rgbCache.set(key, rgb);
    return rgb;
  }

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function rgba(rgb, a) {
    return "rgba(" + (rgb[0] | 0) + "," + (rgb[1] | 0) + "," + (rgb[2] | 0) + "," + a + ")";
  }

  function shade(rgb, k) {
    return [
      clamp(rgb[0] * k, 0, 255),
      clamp(rgb[1] * k, 0, 255),
      clamp(rgb[2] * k, 0, 255),
    ];
  }

  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function cylinderGradient(ctx, vertical, x, y, w, h, rgb, lightAngle, metal, over) {
    const lx = Math.cos(lightAngle);
    const ly = Math.sin(lightAngle);
    let g;
    if (vertical) {
      g = ctx.createLinearGradient(x, 0, x + w, 0);
      const peak = clamp(0.5 + lx * 0.22, 0.18, 0.82);
      g.addColorStop(0, rgba(shade(rgb, over ? 0.42 : 0.28), 1));
      g.addColorStop(peak, rgba(mixRgb(rgb, [255, 255, 255], metal ? 0.55 : 0.38), 1));
      g.addColorStop(1, rgba(shade(rgb, over ? 0.38 : 0.24), 1));
    } else {
      g = ctx.createLinearGradient(0, y, 0, y + h);
      const peak = clamp(0.5 + ly * 0.22, 0.18, 0.82);
      g.addColorStop(0, rgba(shade(rgb, over ? 0.42 : 0.28), 1));
      g.addColorStop(peak, rgba(mixRgb(rgb, [255, 255, 255], metal ? 0.55 : 0.38), 1));
      g.addColorStop(1, rgba(shade(rgb, over ? 0.38 : 0.24), 1));
    }
    return g;
  }

  function drawHelix(ctx, vertical, x, y, w, h, twist, rgb) {
    if (twist < 0.04 || (vertical ? w : h) < 3) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const pitch = Math.max(3.2, (vertical ? w : h) * (0.55 - twist * 0.18));
    ctx.lineWidth = Math.max(0.6, (vertical ? w : h) * 0.08);
    const dark = rgba(shade(rgb, 0.42), 0.16 + twist * 0.18);
    const lite = rgba(mixRgb(rgb, [255, 255, 255], 0.45), 0.10 + twist * 0.16);
    const span = vertical ? h : w;
    const thick = vertical ? w : h;
    for (let t = -thick; t < span + thick; t += pitch) {
      ctx.strokeStyle = dark;
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(x, y + t);
        ctx.lineTo(x + w, y + t + thick * 0.95);
      } else {
        ctx.moveTo(x + t, y);
        ctx.lineTo(x + t + thick * 0.95, y + h);
      }
      ctx.stroke();
      ctx.strokeStyle = lite;
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(x, y + t + pitch * 0.45);
        ctx.lineTo(x + w, y + t + pitch * 0.45 + thick * 0.95);
      } else {
        ctx.moveTo(x + t + pitch * 0.45, y);
        ctx.lineTo(x + t + pitch * 0.45 + thick * 0.95, y + h);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFuzz(ctx, vertical, x, y, w, h, twist, rgb) {
    if ((vertical ? w : h) < 5) return;
    ctx.save();
    ctx.strokeStyle = rgba(mixRgb(rgb, [255, 255, 255], 0.25), 0.28);
    ctx.lineWidth = 0.7;
    const n = Math.floor(((vertical ? h : w) / 7) * (0.4 + twist));
    for (let i = 0; i < n; i++) {
      const u = hash2(x + i * 3.1, y + i * 1.7);
      const v = hash2(y + i * 2.3, x + i * 4.9);
      ctx.beginPath();
      if (vertical) {
        const yy = y + u * h;
        const side = v > 0.5 ? x + w : x;
        ctx.moveTo(side, yy);
        ctx.lineTo(side + (v > 0.5 ? 2.2 : -2.2), yy + (u - 0.5) * 3);
      } else {
        const xx = x + u * w;
        const side = v > 0.5 ? y + h : y;
        ctx.moveTo(xx, side);
        ctx.lineTo(xx + (u - 0.5) * 3, side + (v > 0.5 ? 2.2 : -2.2));
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawYarn(ctx, vertical, x, y, w, h, rgb, metal, twist, lightAngle, over) {
    if (w <= 0.4 || h <= 0.4) return;
    ctx.save();
    ctx.shadowColor = "rgba(20,14,10,0.35)";
    ctx.shadowBlur = over ? Math.max(1.2, (vertical ? w : h) * 0.18) : 0;
    ctx.shadowOffsetX = over ? Math.cos(lightAngle) * 0.8 : 0;
    ctx.shadowOffsetY = over ? Math.sin(lightAngle) * 0.8 : 0;
    ctx.fillStyle = cylinderGradient(ctx, vertical, x, y, w, h, rgb, lightAngle, metal, over);
    const r = Math.min(w, h) * 0.48;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.restore();
    drawHelix(ctx, vertical, x, y, w, h, twist, rgb);
    drawFuzz(ctx, vertical, x, y, w, h, twist, rgb);
    if (metal) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(255, 236, 180, 0.16)";
      ctx.fillRect(vertical ? x + w * 0.35 : x, vertical ? y : y + h * 0.28, vertical ? w * 0.18 : w, vertical ? h : h * 0.18);
      ctx.restore();
    }
  }

  function contactShadow(ctx, verticalOver, x, y, w, h) {
    ctx.save();
    const g = verticalOver
      ? ctx.createLinearGradient(x, 0, x + w, 0)
      : ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "rgba(12,8,6,0.0)");
    g.addColorStop(0.18, "rgba(12,8,6,0.38)");
    g.addColorStop(0.5, "rgba(12,8,6,0.08)");
    g.addColorStop(0.82, "rgba(12,8,6,0.38)");
    g.addColorStop(1, "rgba(12,8,6,0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function renderFabric(canvas, payload) {
    const ctx = canvas.getContext("2d", { alpha: false });
    const exact = !!payload.exactTile;
    const dpr = exact ? 1 : Math.min(root.devicePixelRatio || 1, 1.75);
    const cssW = payload.cssWidth || canvas.clientWidth || 640;
    const cssH = payload.cssHeight || canvas.clientHeight || 520;
    const W = Math.max(2, Math.round(cssW * dpr));
    const H = Math.max(2, Math.round(cssH * dpr));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const ends = payload.ends;
    const picks = payload.picks;
    const drawdown = payload.drawdown;
    const warpColors = payload.warpColors;
    const weftColors = payload.weftColors;
    const metallicWarp = payload.metallicWarp || [];
    const metallicWeft = payload.metallicWeft || [];
    const zoom = clamp(payload.zoom || 1, 1, 6);
    const thickness = clamp(payload.thickness ?? 0.82, 0.35, 1);
    const sett = clamp(payload.sett ?? 0.16, 0, 0.55);
    const twist = clamp(payload.twist ?? 0.7, 0, 1);
    const lightAngle = ((payload.lightAngle ?? 38) * Math.PI) / 180;
    const viewMode = payload.viewMode || "panorama";
    const wovenPicks = payload.wovenPicks == null ? picks : clamp(payload.wovenPicks, 0, picks);
    const panX = payload.panX || 0;
    const panY = payload.panY || 0;
    const showGrid = viewMode === "grid" || payload.showGrid;
    const macro = viewMode === "macro";

    const weavingPartial = wovenPicks < picks;
    const repeatsX = exact || weavingPartial ? 1 : viewMode === "panorama" ? (zoom < 1.6 ? 2 : 1) : 1;
    const repeatsY = exact || weavingPartial ? 1 : viewMode === "panorama" ? (zoom < 1.6 ? 2 : 1) : 1;
    const clothEnds = ends * repeatsX;
    const clothPicks = picks * repeatsY;
    const fit = Math.min(W / clothEnds, H / clothPicks);
    const cell = exact ? W / ends : fit * zoom * (macro ? 1.08 : 1);
    const originX = exact ? 0 : (W - clothEnds * cell) * 0.5 + panX * dpr;
    const originY = exact ? 0 : (H - clothPicks * cell) * 0.5 + panY * dpr;
    const yarn = Math.max(1.1, cell * thickness * (1 - sett * 0.78));
    const warpRgb = warpColors.map(hexToRgb);
    const weftRgb = weftColors.map(hexToRgb);

    ctx.fillStyle = sett > 0.12 || macro ? "#2a231c" : "#1d1915";
    ctx.fillRect(0, 0, W, H);
    if (!exact) {
      ctx.fillStyle = "#e7dccb";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = sett > 0.12 || macro ? "#2a231c" : "#241e19";
      ctx.fillRect(originX, originY, clothEnds * cell, clothPicks * cell);
    }

    function warpX(cAbs) {
      return originX + (cAbs + 0.5) * cell - yarn * 0.5;
    }
    function weftY(rAbs) {
      return originY + (rAbs + 0.5) * cell - yarn * 0.5;
    }

    for (let rAbs = 0; rAbs < clothPicks; rAbs++) {
      const r = rAbs % picks;
      if (wovenPicks < picks && rAbs % picks >= wovenPicks) continue;
      drawYarn(
        ctx,
        false,
        originX,
        weftY(rAbs),
        clothEnds * cell,
        yarn,
        weftRgb[r],
        metallicWeft[r],
        twist,
        lightAngle,
        false
      );
    }

    for (let cAbs = 0; cAbs < clothEnds; cAbs++) {
      const c = cAbs % ends;
      drawYarn(
        ctx,
        true,
        warpX(cAbs),
        originY,
        yarn,
        clothPicks * cell,
        warpRgb[c],
        metallicWarp[c],
        twist,
        lightAngle,
        true
      );
    }

    for (let rAbs = 0; rAbs < clothPicks; rAbs++) {
      const r = rAbs % picks;
      if (wovenPicks < picks && rAbs % picks >= wovenPicks) continue;
      for (let cAbs = 0; cAbs < clothEnds; cAbs++) {
        const c = cAbs % ends;
        if (drawdown[r][c] === 1) {
          contactShadow(ctx, false, originX + cAbs * cell, weftY(rAbs) - yarn * 0.05, cell, yarn * 1.1);
        }
      }
    }

    for (let rAbs = 0; rAbs < clothPicks; rAbs++) {
      const r = rAbs % picks;
      if (wovenPicks < picks && rAbs % picks >= wovenPicks) continue;
      let cAbs = 0;
      while (cAbs < clothEnds) {
        const c = cAbs % ends;
        if (drawdown[r][c] === 1) {
          cAbs++;
          continue;
        }
        let c2 = cAbs + 1;
        while (c2 < clothEnds && drawdown[r][c2 % ends] === 0) c2++;
        const x = originX + cAbs * cell - cell * 0.02;
        const w = (c2 - cAbs) * cell + cell * 0.04;
        drawYarn(ctx, false, x, weftY(rAbs), w, yarn, weftRgb[r], metallicWeft[r], twist, lightAngle, true);
        cAbs = c2;
      }
    }

    for (let rAbs = 0; rAbs < clothPicks; rAbs++) {
      const r = rAbs % picks;
      if (wovenPicks < picks && rAbs % picks >= wovenPicks) continue;
      for (let cAbs = 0; cAbs < clothEnds; cAbs++) {
        const c = cAbs % ends;
        if (drawdown[r][c] === 0) {
          contactShadow(ctx, true, warpX(cAbs) - yarn * 0.05, originY + rAbs * cell, yarn * 1.1, cell);
        }
      }
    }

    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = "rgba(120, 168, 176, 0.7)";
      ctx.lineWidth = Math.max(1, dpr);
      for (let i = 0; i <= repeatsX; i++) {
        const x = originX + i * ends * cell;
        ctx.beginPath();
        ctx.moveTo(x, originY);
        ctx.lineTo(x, originY + clothPicks * cell);
        ctx.stroke();
      }
      for (let j = 0; j <= repeatsY; j++) {
        const y = originY + j * picks * cell;
        ctx.beginPath();
        ctx.moveTo(originX, y);
        ctx.lineTo(originX + clothEnds * cell, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (payload.shuttle && payload.shuttle.active) {
      const pick = payload.shuttle.pick;
      const dir = payload.shuttle.dir;
      const t = payload.shuttle.t;
      const y = originY + (pick + 0.5) * cell;
      const x0 = originX;
      const x1 = originX + clothEnds * cell;
      const sx = dir > 0 ? x0 + (x1 - x0) * t : x1 - (x1 - x0) * t;
      ctx.save();
      ctx.strokeStyle = "rgba(90, 52, 24, 0.85)";
      ctx.lineWidth = Math.max(2, cell * 0.16);
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
      ctx.fillStyle = "#6b4423";
      ctx.beginPath();
      ctx.ellipse(sx, y, Math.max(8, cell * 0.55), Math.max(4, cell * 0.26), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d7b07a";
      ctx.beginPath();
      ctx.ellipse(sx, y, Math.max(3, cell * 0.2), Math.max(2, cell * 0.1), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function renderSeamlessTile(payload, cellPx) {
    const ends = payload.ends;
    const picks = payload.picks;
    const cell = Math.max(8, cellPx || 12);
    const canvas = document.createElement("canvas");
    canvas.width = ends * cell;
    canvas.height = picks * cell;
    renderFabric(canvas, {
      cssWidth: canvas.width,
      cssHeight: canvas.height,
      ends,
      picks,
      drawdown: payload.drawdown,
      warpColors: payload.warpColors,
      weftColors: payload.weftColors,
      metallicWarp: payload.metallicWarp,
      metallicWeft: payload.metallicWeft,
      zoom: 1,
      thickness: payload.thickness,
      sett: payload.sett,
      twist: payload.twist,
      lightAngle: payload.lightAngle,
      viewMode: "macro",
      wovenPicks: picks,
      panX: 0,
      panY: 0,
      exactTile: true,
    });
    return canvas;
  }

  function sampleVariance(canvas) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return 0;
    const img = ctx.getImageData(0, 0, w, h).data;
    let sum = 0;
    let sum2 = 0;
    let n = 0;
    const step = Math.max(1, Math.floor((w * h) / 4000));
    for (let i = 0; i < w * h; i += step) {
      const p = i * 4;
      const v = img[p] * 0.3 + img[p + 1] * 0.5 + img[p + 2] * 0.2;
      sum += v;
      sum2 += v * v;
      n++;
    }
    const mean = sum / n;
    return sum2 / n - mean * mean;
  }

  const api = { renderFabric, renderSeamlessTile, sampleVariance, hexToRgb };
  root.LoomRenderer = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
