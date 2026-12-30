"use strict";

function weightDelta(weight) {
  const w = clamp(weight, 100, 900);
  if (w <= 400) {
    return lerp(-20, 0, (w - 100) / 300);
  }
  return lerp(0, 26, (w - 400) / 500);
}

function contourOutwardNormals(contour, role) {
  const pts = contour.points;
  const n = pts.length;
  const winding = contourWinding(contour);
  const sign = winding === "CCW" ? 1 : -1;
  const normals = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    // Right-hand normal of travel; CCW outer => outward is right.
    let nx = sign * ty;
    let ny = -sign * tx;
    if (role === "hole") {
      nx = -nx;
      ny = -ny;
    }
    normals.push({ x: nx, y: ny });
  }
  return normals;
}

function offsetGlyphForWeight(glyph, weight) {
  const delta = weightDelta(weight);
  if (Math.abs(delta) < 0.01) return glyph;
  const roles = analyzeContourRoles(glyph);
  glyph.contours.forEach((contour, ci) => {
    const normals = contourOutwardNormals(contour, roles[ci]);
    contour.points.forEach((p, i) => {
      const n = normals[i];
      // Contrast: vertical stems grow more than horizontal bars.
      let local = delta;
      if (roles[ci] === "hole" && delta > 0) local = Math.min(delta, 18);
      const ox = n.x * local * 1.02;
      const oy = n.y * local * 0.58;
      p.x += ox; p.y += oy;
      p.ix += ox; p.iy += oy;
      p.ox += ox; p.oy += oy;
    });
  });
  return glyph;
}

function applyOpticalOvershoot(glyph, weight) {
  const extra = ((weight - 400) / 500) * 6;
  if (Math.abs(extra) < 0.05) return glyph;
  for (const c of glyph.contours) {
    for (const p of c.points) {
      const apply = (yy) => {
        if (yy > METRICS.capHeight - 8) return yy + extra;
        if (yy > METRICS.xHeight - 8 && yy < METRICS.xHeight + 24) return yy + extra * 0.7;
        if (yy < METRICS.baseline + 8 && yy > METRICS.descender + 40) return yy - extra;
        return yy;
      };
      const y0 = p.y, iy0 = p.iy, oy0 = p.oy;
      p.y = apply(y0);
      p.iy = apply(iy0);
      p.oy = apply(oy0);
    }
  }
  return glyph;
}

function applyWidth(glyph, width) {
  const scale = clamp(width, 75, 125) / 100;
  if (Math.abs(scale - 1) < 1e-6) return glyph;
  const cx = glyph.advance / 2;
  mapGlyphPoints(glyph, (x, y) => ({ x: cx + (x - cx) * scale, y }));
  glyph.advance = Math.max(80, glyph.advance * scale);
  return glyph;
}

function applySlant(glyph, slant) {
  const deg = clamp(slant, -12, 12);
  if (Math.abs(deg) < 1e-6) return glyph;
  const k = Math.tan((deg * Math.PI) / 180);
  mapGlyphPoints(glyph, (x, y) => ({ x: x + y * k, y }));
  const box = glyphBBox(glyph);
  const visualCenter = (box.minX + box.maxX) / 2;
  const target = glyph.advance / 2;
  const shift = target - visualCenter;
  translateGlyph(glyph, shift * 0.85, 0);
  return glyph;
}

function interpolateGlyph(master, axes) {
  const g = cloneGlyph(master);
  applyWidth(g, axes.width);
  offsetGlyphForWeight(g, axes.weight);
  applyOpticalOvershoot(g, axes.weight);
  applySlant(g, axes.slant);
  const box = glyphBBox(g);
  g.lsb = Math.round(box.minX);
  g.rsb = Math.round(g.advance - box.maxX);
  return g;
}

function displayDeltaToMaster(dx, dy, axes) {
  const k = Math.tan((clamp(axes.slant, -12, 12) * Math.PI) / 180);
  const widthScale = clamp(axes.width, 75, 125) / 100;
  const dyM = dy;
  const dxM = (dx - dy * k) / widthScale;
  return { dx: dxM, dy: dyM };
}

function masterPointToDisplayApprox(p, master, axes) {
  const g = interpolateGlyph(master, axes);
  return g;
}
