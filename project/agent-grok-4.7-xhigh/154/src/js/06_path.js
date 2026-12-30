"use strict";

function glyphToSvgPathD(glyph, baselineY = 0, scale = 1, xOff = 0) {
  const parts = [];
  for (const contour of glyph.contours) {
    const pts = contour.points;
    if (!pts.length) continue;
    const X = (x) => (xOff + x * scale).toFixed(2);
    const Y = (y) => (baselineY - y * scale).toFixed(2);
    parts.push(`M ${X(pts[0].x)} ${Y(pts[0].y)}`);
    const n = pts.length;
    const last = contour.closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      parts.push(
        `C ${X(a.ox)} ${Y(a.oy)} ${X(b.ix)} ${Y(b.iy)} ${X(b.x)} ${Y(b.y)}`
      );
    }
    if (contour.closed) parts.push("Z");
  }
  return parts.join(" ");
}

function traceGlyphPath(ctx, glyph, mapX, mapY) {
  ctx.beginPath();
  for (const contour of glyph.contours) {
    const pts = contour.points;
    if (!pts.length) continue;
    ctx.moveTo(mapX(pts[0].x), mapY(pts[0].y));
    const n = pts.length;
    const last = contour.closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      ctx.bezierCurveTo(
        mapX(a.ox), mapY(a.oy),
        mapX(b.ix), mapY(b.iy),
        mapX(b.x), mapY(b.y)
      );
    }
    if (contour.closed) ctx.closePath();
  }
}

function findMissingExtrema(glyph) {
  const marks = [];
  glyph.contours.forEach((contour, ci) => {
    forEachSegment(contour, (p0, p1, p2, p3, si) => {
      for (const t of cubicExtrema(p0, p1, p2, p3)) {
        const pt = cubicPoint(p0, p1, p2, p3, t);
        marks.push({ ci, si, t, x: pt.x, y: pt.y });
      }
    });
  });
  return marks;
}

function collectComb(glyph, samples = 7) {
  const hairs = [];
  glyph.contours.forEach((contour) => {
    forEachSegment(contour, (p0, p1, p2, p3) => {
      for (let i = 1; i < samples; i++) {
        const t = i / samples;
        const p = cubicPoint(p0, p1, p2, p3, t);
        const d = cubicDeriv(p0, p1, p2, p3, t);
        const len = hypot(d.x, d.y) || 1;
        const nx = -d.y / len;
        const ny = d.x / len;
        const k = cubicCurvature(p0, p1, p2, p3, t);
        const mag = clamp(k * 1800, -90, 90);
        hairs.push({ x: p.x, y: p.y, x2: p.x + nx * mag, y2: p.y + ny * mag });
      }
    });
  });
  return hairs;
}
