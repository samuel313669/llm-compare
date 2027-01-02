"use strict";

const VIEW = {
  dpr: 1,
  cssW: 800,
  cssH: 520,
  scale: 0.5,
  originX: 80,
  originY: 420,
};

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height, dpr };
}

function updateEditorView(cssW, cssH) {
  VIEW.cssW = cssW;
  VIEW.cssH = cssH;
  const padX = 56;
  const padY = 36;
  const fontH = METRICS.ascender - METRICS.descender + 80;
  const master = currentMaster() || makeNotdef();
  const fontW = Math.max(master.advance, 400) + 160;
  const sx = (cssW - padX * 2) / fontW;
  const sy = (cssH - padY * 2) / fontH;
  VIEW.scale = Math.max(0.18, Math.min(sx, sy));
  VIEW.originX = (cssW - master.advance * VIEW.scale) / 2;
  VIEW.originY = cssH / 2 + ((METRICS.ascender + METRICS.descender) / 2) * VIEW.scale;
}

function mapX(x) {
  return VIEW.originX + x * VIEW.scale;
}
function mapY(y) {
  return VIEW.originY - y * VIEW.scale;
}
function unmapX(sx) {
  return (sx - VIEW.originX) / VIEW.scale;
}
function unmapY(sy) {
  return (VIEW.originY - sy) / VIEW.scale;
}

function drawMetricGuides(ctx, glyph, cssW) {
  const left = 8;
  const right = cssW - 8;
  const lines = [
    [METRICS.ascender, "Ascender", cssVar("--cyan")],
    [METRICS.capHeight, "Cap Height", cssVar("--cyan")],
    [METRICS.xHeight, "x-Height", cssVar("--cyan")],
    [METRICS.baseline, "Baseline", cssVar("--verm")],
    [METRICS.descender, "Descender", cssVar("--cyan")],
  ];
  ctx.save();
  ctx.fillStyle = cssVar("--overshoot");
  const os = METRICS.overshoot;
  ctx.fillRect(left, mapY(METRICS.capHeight + os), right - left, mapY(METRICS.capHeight) - mapY(METRICS.capHeight + os));
  ctx.fillRect(left, mapY(METRICS.xHeight + os), right - left, mapY(METRICS.xHeight) - mapY(METRICS.xHeight + os));
  ctx.fillRect(left, mapY(METRICS.baseline), right - left, mapY(METRICS.baseline - os) - mapY(METRICS.baseline));

  ctx.font = "10px Cascadia Mono, Consolas, monospace";
  ctx.textBaseline = "bottom";
  for (const [y, label, color] of lines) {
    ctx.strokeStyle = color;
    ctx.lineWidth = y === 0 ? 1.4 : 1;
    ctx.setLineDash(y === 0 ? [] : [4, 3]);
    ctx.beginPath();
    ctx.moveTo(left, mapY(y));
    ctx.lineTo(right, mapY(y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.fillText(label + " " + y, 10, mapY(y) - 2);
  }

  const box = glyphBBox(glyph);
  const lsb = box.minX;
  const rsbX = glyph.advance;
  ctx.strokeStyle = cssVar("--verm");
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(mapX(0), mapY(METRICS.ascender + 20));
  ctx.lineTo(mapX(0), mapY(METRICS.descender - 20));
  ctx.moveTo(mapX(glyph.advance), mapY(METRICS.ascender + 20));
  ctx.lineTo(mapX(glyph.advance), mapY(METRICS.descender - 20));
  ctx.stroke();
  ctx.strokeStyle = cssVar("--emerald");
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(mapX(lsb), mapY(METRICS.ascender + 12));
  ctx.lineTo(mapX(lsb), mapY(METRICS.descender - 12));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = cssVar("--verm");
  ctx.fillText("LSB " + Math.round(lsb), mapX(0) + 4, mapY(METRICS.descender - 8));
  ctx.fillText("ADV " + Math.round(glyph.advance), mapX(glyph.advance) + 4, mapY(METRICS.descender - 8));
  ctx.restore();
}

function drawGlyphFill(ctx, glyph, mode) {
  const fill = cssVar("--glyph-fill");
  traceGlyphPath(ctx, glyph, mapX, mapY);
  if (mode === "wireframe") {
    ctx.strokeStyle = fill;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    return;
  }
  if (mode === "counter") {
    ctx.save();
    ctx.fillStyle = cssVar("--verm-soft");
    ctx.fill(STATE.fillRule);
    ctx.globalCompositeOperation = "destination-out";
    const roles = analyzeContourRoles(glyph);
    glyph.contours.forEach((c, i) => {
      if (roles[i] !== "hole") return;
      ctx.beginPath();
      const pts = c.points;
      if (!pts.length) return;
      ctx.moveTo(mapX(pts[0].x), mapY(pts[0].y));
      forEachSegment(c, (p0, p1, p2, p3) => {
        ctx.bezierCurveTo(mapX(p1.x), mapY(p1.y), mapX(p2.x), mapY(p2.y), mapX(p3.x), mapY(p3.y));
      });
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
    traceGlyphPath(ctx, glyph, mapX, mapY);
    ctx.fillStyle = fill;
    ctx.fill(STATE.fillRule);
    const roles2 = analyzeContourRoles(glyph);
    glyph.contours.forEach((c, i) => {
      if (roles2[i] !== "hole") return;
      ctx.beginPath();
      const pts = c.points;
      ctx.moveTo(mapX(pts[0].x), mapY(pts[0].y));
      forEachSegment(c, (p0, p1, p2, p3) => {
        ctx.bezierCurveTo(mapX(p1.x), mapY(p1.y), mapX(p2.x), mapY(p2.y), mapX(p3.x), mapY(p3.y));
      });
      ctx.closePath();
      ctx.fillStyle = cssVar("--cyan");
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.globalAlpha = 1;
    });
    return;
  }
  ctx.fillStyle = fill;
  ctx.fill(STATE.fillRule);
  if (mode === "metrics") {
    const box = glyphBBox(glyph);
    ctx.strokeStyle = cssVar("--amber");
    ctx.strokeRect(mapX(box.minX), mapY(box.maxY), (box.maxX - box.minX) * VIEW.scale, (box.maxY - box.minY) * VIEW.scale);
  }
}

function drawHandles(ctx, glyph) {
  glyph.contours.forEach((contour, ci) => {
    contour.points.forEach((p, pi) => {
      const key = ci + ":" + pi;
      const selected = STATE.selected.has(key);
      ctx.strokeStyle = cssVar("--cyan");
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mapX(p.ix), mapY(p.iy));
      ctx.lineTo(mapX(p.x), mapY(p.y));
      ctx.lineTo(mapX(p.ox), mapY(p.oy));
      ctx.stroke();
      for (const [hx, hy] of [[p.ix, p.iy], [p.ox, p.oy]]) {
        ctx.fillStyle = cssVar("--bg-paper");
        ctx.strokeStyle = cssVar("--cyan");
        ctx.beginPath();
        ctx.arc(mapX(hx), mapY(hy), 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = selected ? cssVar("--verm") : cssVar("--bg-paper");
      ctx.strokeStyle = cssVar("--verm");
      ctx.lineWidth = 1.4;
      if (p.type === "smooth") {
        ctx.beginPath();
        ctx.arc(mapX(p.x), mapY(p.y), selected ? 5.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const s = selected ? 5.5 : 4.5;
        ctx.beginPath();
        ctx.rect(mapX(p.x) - s, mapY(p.y) - s, s * 2, s * 2);
        ctx.fill();
        ctx.stroke();
      }
    });
  });
}

function drawWinding(ctx, glyph) {
  glyph.contours.forEach((contour) => {
    const flat = flattenContour(contour, 12);
    if (flat.length < 4) return;
    const mid = flat[Math.floor(flat.length / 3)];
    const nxt = flat[Math.floor(flat.length / 3) + 1] || flat[0];
    const ang = Math.atan2(mapY(nxt.y) - mapY(mid.y), mapX(nxt.x) - mapX(mid.x));
    ctx.save();
    ctx.translate(mapX(mid.x), mapY(mid.y));
    ctx.rotate(ang);
    ctx.fillStyle = cssVar("--amber");
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, 4);
    ctx.lineTo(-5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = cssVar("--amber");
    ctx.font = "10px Cascadia Mono, Consolas, monospace";
    ctx.fillText(contourWinding(contour), mapX(mid.x) + 10, mapY(mid.y) - 8);
  });
}

function drawCombAndExtrema(ctx, glyph) {
  if (STATE.showComb) {
    ctx.strokeStyle = cssVar("--cyan");
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    for (const h of collectComb(glyph)) {
      ctx.beginPath();
      ctx.moveTo(mapX(h.x), mapY(h.y));
      ctx.lineTo(mapX(h.x2), mapY(h.y2));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (STATE.showExtrema) {
    ctx.fillStyle = cssVar("--emerald");
    for (const m of findMissingExtrema(glyph)) {
      ctx.beginPath();
      ctx.arc(mapX(m.x), mapY(m.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function renderEditorCanvas() {
  const canvas = document.getElementById("editor-canvas");
  const { ctx, w, h } = fitCanvas(canvas);
  updateEditorView(w, h);
  ctx.clearRect(0, 0, w, h);
  const glyph = currentDisplayGlyph();
  const master = currentMaster();

  if (STATE.overlay && STATE.defaults[STATE.activeKey]) {
    const ref = interpolateGlyph(STATE.defaults[STATE.activeKey], STATE.axes);
    traceGlyphPath(ctx, ref, mapX, mapY);
    ctx.fillStyle = cssVar("--glyph-ghost");
    ctx.fill(STATE.fillRule);
  }

  drawMetricGuides(ctx, glyph, w);
  drawGlyphFill(ctx, glyph, STATE.viewMode === "metrics" ? "metrics" : STATE.viewMode);
  if (STATE.viewMode !== "wireframe") {
    traceGlyphPath(ctx, glyph, mapX, mapY);
    ctx.strokeStyle = cssVar("--ink");
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (STATE.viewMode === "handles" || STATE.viewMode === "counter" || STATE.viewMode === "metrics") {
    drawHandles(ctx, glyph);
  }
  if (STATE.showWinding) drawWinding(ctx, glyph);
  drawCombAndExtrema(ctx, glyph);

  if (STATE.drag && STATE.drag.kind === "box") {
    const x = Math.min(STATE.drag.x0, STATE.drag.x1);
    const y = Math.min(STATE.drag.y0, STATE.drag.y1);
    ctx.strokeStyle = cssVar("--verm");
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x, y, Math.abs(STATE.drag.x1 - STATE.drag.x0), Math.abs(STATE.drag.y1 - STATE.drag.y0));
    ctx.setLineDash([]);
  }

  const report = document.getElementById("contour-report");
  if (report && master) {
    const roles = analyzeContourRoles(glyph);
    const holes = roles.filter((r) => r === "hole").length;
    report.textContent = `${glyph.contours.length} 条轮廓 · ${holes} 个字怀 · ${STATE.fillRule}`;
  }
}
