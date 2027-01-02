"use strict";

function makePoint(x, y, type, ix, iy, ox, oy) {
  return {
    x: finite(x),
    y: finite(y),
    ix: finite(ix, x),
    iy: finite(iy, y),
    ox: finite(ox, x),
    oy: finite(oy, y),
    type: type === "smooth" ? "smooth" : "corner",
  };
}
function corner(x, y) {
  return makePoint(x, y, "corner", x, y, x, y);
}
function smooth(x, y, ix, iy, ox, oy) {
  return makePoint(x, y, "smooth", ix, iy, ox, oy);
}
function contourOf(points, closed = true) {
  return { closed, points };
}
function glyphOf(key, advance, contours, extra = {}) {
  return {
    key,
    name: extra.name || key,
    unicode: extra.unicode ?? (key.length === 1 ? key.charCodeAt(0) : 0),
    advance,
    lsb: extra.lsb ?? 0,
    contours,
  };
}

function cloneGlyph(g) {
  return clone(g);
}

function contourSignedArea(contour) {
  const pts = contour.points;
  if (!pts.length) return 0;
  let a = 0;
  const n = pts.length;
  const steps = 8;
  for (let i = 0; i < n; i++) {
    const p0 = pts[i];
    const p3 = pts[(i + 1) % n];
    const p1 = { x: p0.ox, y: p0.oy };
    const p2 = { x: p3.ix, y: p3.iy };
    let prev = { x: p0.x, y: p0.y };
    for (let s = 1; s <= steps; s++) {
      const cur = cubicPoint(p0, p1, p2, p3, s / steps);
      a += prev.x * cur.y - cur.x * prev.y;
      prev = cur;
    }
  }
  return a / 2;
}

function contourWinding(contour) {
  return contourSignedArea(contour) >= 0 ? "CCW" : "CW";
}

function flattenContour(contour, steps = 10) {
  const pts = contour.points;
  const out = [];
  if (!pts.length) return out;
  const n = pts.length;
  const last = contour.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = pts[i];
    const p3 = pts[(i + 1) % n];
    const p1 = { x: p0.ox, y: p0.oy };
    const p2 = { x: p3.ix, y: p3.iy };
    for (let s = 0; s < steps; s++) {
      out.push(cubicPoint(p0, p1, p2, p3, s / steps));
    }
  }
  if (!contour.closed && pts.length) out.push({ x: pts[n - 1].x, y: pts[n - 1].y });
  return out;
}

function glyphBBox(glyph) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of glyph.contours) {
    for (const p of flattenContour(c, 8)) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: glyph.advance, maxY: METRICS.capHeight };
  }
  return { minX, minY, maxX, maxY };
}

function contourCentroid(contour) {
  const flat = flattenContour(contour, 6);
  if (!flat.length) return { x: 0, y: 0 };
  let x = 0, y = 0;
  for (const p of flat) {
    x += p.x;
    y += p.y;
  }
  return { x: x / flat.length, y: y / flat.length };
}

function sampleContourInterior(contour) {
  const pts = contour.points;
  if (!pts.length) return { x: 0, y: 0 };
  const p = pts[0];
  const q = pts[Math.min(1, pts.length - 1)];
  let tx = q.x - p.x;
  let ty = q.y - p.y;
  if (hypot(tx, ty) < 0.001 && pts.length > 2) {
    tx = pts[2].x - p.x;
    ty = pts[2].y - p.y;
  }
  const len = hypot(tx, ty) || 1;
  tx /= len;
  ty /= len;
  const ccw = contourSignedArea(contour) >= 0;
  const nx = ccw ? -ty : ty;
  const ny = ccw ? tx : -tx;
  return { x: p.x + nx * 4, y: p.y + ny * 4 };
}

function analyzeContourRoles(glyph) {
  const flats = glyph.contours.map((c) => flattenContour(c, 8));
  return glyph.contours.map((c, i) => {
    const sample = sampleContourInterior(c);
    let nest = 0;
    for (let j = 0; j < flats.length; j++) {
      if (i === j) continue;
      if (pointInPolygon(sample.x, sample.y, flats[j])) nest++;
    }
    return nest % 2 === 1 ? "hole" : "outer";
  });
}

function normalizeGlyphWindings(glyph) {
  const roles = analyzeContourRoles(glyph);
  glyph.contours.forEach((contour, i) => {
    const wantCCW = roles[i] !== "hole";
    const isCCW = contourSignedArea(contour) >= 0;
    if (wantCCW !== isCCW) reverseContour(contour);
  });
  return glyph;
}

function reverseContour(contour) {
  const pts = contour.points;
  const n = pts.length;
  const next = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = pts[i];
    next.push(makePoint(p.x, p.y, p.type, p.ox, p.oy, p.ix, p.iy));
  }
  contour.points = next;
  return contour;
}

function ellipseContour(cx, cy, rx, ry, clockwise) {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  const pts = [
    smooth(cx + rx, cy, cx + rx, cy - ky, cx + rx, cy + ky),
    smooth(cx, cy + ry, cx + kx, cy + ry, cx - kx, cy + ry),
    smooth(cx - rx, cy, cx - rx, cy + ky, cx - rx, cy - ky),
    smooth(cx, cy - ry, cx - kx, cy - ry, cx + kx, cy - ry),
  ];
  const c = contourOf(pts, true);
  if (clockwise) reverseContour(c);
  return c;
}

function rectContour(x0, y0, x1, y1) {
  return contourOf([corner(x0, y0), corner(x1, y0), corner(x1, y1), corner(x0, y1)]);
}

function translateGlyph(glyph, dx, dy) {
  for (const c of glyph.contours) {
    for (const p of c.points) {
      p.x += dx; p.y += dy;
      p.ix += dx; p.iy += dy;
      p.ox += dx; p.oy += dy;
    }
  }
}

function mapGlyphPoints(glyph, fn) {
  for (const c of glyph.contours) {
    for (const p of c.points) {
      const a = fn(p.x, p.y);
      const i = fn(p.ix, p.iy);
      const o = fn(p.ox, p.oy);
      p.x = a.x; p.y = a.y;
      p.ix = i.x; p.iy = i.y;
      p.ox = o.x; p.oy = o.y;
    }
  }
}

function forEachSegment(contour, cb) {
  const pts = contour.points;
  const n = pts.length;
  if (n < 2) return;
  const last = contour.closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    cb(
      { x: a.x, y: a.y },
      { x: a.ox, y: a.oy },
      { x: b.ix, y: b.iy },
      { x: b.x, y: b.y },
      i
    );
  }
}

function closestOnContour(contour, x, y) {
  let best = { d: Infinity, t: 0, i: 0, px: 0, py: 0 };
  forEachSegment(contour, (p0, p1, p2, p3, i) => {
    for (let s = 0; s <= 24; s++) {
      const t = s / 24;
      const p = cubicPoint(p0, p1, p2, p3, t);
      const d = dist(x, y, p.x, p.y);
      if (d < best.d) best = { d, t, i, px: p.x, py: p.y };
    }
  });
  return best;
}

function insertPointOnSegment(contour, segIndex, t) {
  const pts = contour.points;
  const n = pts.length;
  const a = pts[segIndex];
  const b = pts[(segIndex + 1) % n];
  const split = splitCubic(
    { x: a.x, y: a.y },
    { x: a.ox, y: a.oy },
    { x: b.ix, y: b.iy },
    { x: b.x, y: b.y },
    t
  );
  a.ox = split.left[1].x;
  a.oy = split.left[1].y;
  b.ix = split.right[2].x;
  b.iy = split.right[2].y;
  const np = smooth(
    split.left[3].x,
    split.left[3].y,
    split.left[2].x,
    split.left[2].y,
    split.right[1].x,
    split.right[1].y
  );
  pts.splice(segIndex + 1, 0, np);
  return segIndex + 1;
}

function collinearize(p) {
  const vinx = p.x - p.ix;
  const viny = p.y - p.iy;
  const voutx = p.ox - p.x;
  const vouty = p.oy - p.y;
  const lin = hypot(vinx, viny);
  const lout = hypot(voutx, vouty);
  if (lin < 0.001 && lout < 0.001) return;
  let dx = vinx + voutx;
  let dy = viny + vouty;
  const len = hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  if (lin > 0.001) {
    p.ix = p.x - dx * lin;
    p.iy = p.y - dy * lin;
  }
  if (lout > 0.001) {
    p.ox = p.x + dx * lout;
    p.oy = p.y + dy * lout;
  }
}

function togglePointType(p) {
  if (p.type === "smooth") {
    p.type = "corner";
  } else {
    p.type = "smooth";
    collinearize(p);
  }
}

function moveHandleSmooth(p, which, x, y) {
  if (which === "out") {
    p.ox = x;
    p.oy = y;
    if (p.type === "smooth") {
      const dx = p.ox - p.x;
      const dy = p.oy - p.y;
      const len = hypot(p.x - p.ix, p.y - p.iy);
      const h = hypot(dx, dy) || 1;
      p.ix = p.x - (dx / h) * len;
      p.iy = p.y - (dy / h) * len;
    }
  } else {
    p.ix = x;
    p.iy = y;
    if (p.type === "smooth") {
      const dx = p.x - p.ix;
      const dy = p.y - p.iy;
      const len = hypot(p.ox - p.x, p.oy - p.y);
      const h = hypot(dx, dy) || 1;
      p.ox = p.x + (dx / h) * len;
      p.oy = p.y + (dy / h) * len;
    }
  }
}

function moveAnchor(p, x, y) {
  const dx = x - p.x;
  const dy = y - p.y;
  p.x = x; p.y = y;
  p.ix += dx; p.iy += dy;
  p.ox += dx; p.oy += dy;
}
