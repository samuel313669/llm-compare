/** Segment-segment intersection (2D). Returns { t, u, x, y } on both segments or null. */

export function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const denom = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(denom) < 1e-10) return null;

  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / denom;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / denom;

  const eps = 1e-6;
  if (t <= eps || t >= 1 - eps || u <= eps || u >= 1 - eps) return null;

  return {
    t,
    u,
    x: ax + t * (bx - ax),
    y: ay + t * (by - ay),
  };
}

export function segmentIntersectsLink(seg, link, getPoint) {
  const a = getPoint(link.a);
  const b = getPoint(link.b);
  return segmentsIntersect(seg.x1, seg.y1, seg.x2, seg.y2, a.x, a.y, b.x, b.y);
}