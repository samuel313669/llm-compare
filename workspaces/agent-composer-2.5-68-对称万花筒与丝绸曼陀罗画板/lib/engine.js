/**
 * Pure engine helpers (tested in Node; inlined into SilkMandala.html at delivery).
 */

export const SYMMETRY_FOLDS = [4, 6, 8, 12, 16, 24];

export function toCenterCoords(x, y, cx, cy) {
  return { x: x - cx, y: y - cy };
}

export function fromCenterCoords(x, y, cx, cy) {
  return { x: x + cx, y: y + cy };
}

/**
 * Fold a center-relative point into the first wedge [0, wedgeAngle).
 * When mirror is on, folds into half-wedge then mirrors (2N copies when drawing).
 */
export function foldToWedge(dx, dy, folds, mirror) {
  const twoPi = Math.PI * 2;
  let angle = Math.atan2(dy, dx);
  if (angle < 0) angle += twoPi;
  const dist = Math.hypot(dx, dy);
  const wedge = twoPi / folds;

  if (mirror) {
    const seg = wedge / 2;
    let a = angle % wedge;
    if (a > seg) a = wedge - a;
    angle = a;
  } else {
    angle = angle % wedge;
  }

  return {
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist,
    dist,
    wedgeAngle: wedge,
  };
}

/** Enumerate rotation (+ optional mirror flip) copies for symmetric drawing. */
export function symmetryCopies(folds, mirror) {
  const copies = [];
  const wedge = (Math.PI * 2) / folds;
  if (mirror) {
    for (let i = 0; i < folds; i++) {
      const base = i * wedge;
      copies.push({ angle: base, flipX: false });
      copies.push({ angle: base, flipX: true });
    }
  } else {
    for (let i = 0; i < folds; i++) {
      copies.push({ angle: i * wedge, flipX: false });
    }
  }
  return copies;
}

export function applySymmetryCopy(dx, dy, copy) {
  let x = dx;
  let y = dy;
  if (copy.flipX) x = -x;
  const cos = Math.cos(copy.angle);
  const sin = Math.sin(copy.angle);
  return {
    dx: x * cos - y * sin,
    dy: x * sin + y * cos,
  };
}

/**
 * Quadratic midpoint smoothing: given three canvas points, return control + end for quadraticCurveTo.
 * p0 = previous midpoint, p1 = previous point, p2 = current point
 */
export function quadraticSmoothSegment(p0, p1, p2) {
  const cx = p1.x;
  const cy = p1.y;
  const ex = (p1.x + p2.x) / 2;
  const ey = (p1.y + p2.y) / 2;
  return { cpX: cx, cpY: cy, endX: ex, endY: ey };
}

export function velocity(px, py, x, y, dtMs) {
  if (!dtMs || dtMs <= 0) return 0;
  const d = Math.hypot(x - px, y - py);
  return d / dtMs;
}

export const THEMES = {
  aurora: { name: "极光青紫", colors: ["#6ef3ff", "#a78bfa", "#e879f9", "#38bdf8"] },
  phoenix: { name: "炽金凤凰", colors: ["#ff6b35", "#ffd700", "#ff4500", "#fff5e1"] },
  deepsea: { name: "深海幽蓝", colors: ["#0ea5e9", "#1e3a5f", "#22d3ee", "#6366f1"] },
  sakura: { name: "樱花粉紫", colors: ["#fda4af", "#f0abfc", "#fbcfe8", "#e9d5ff"] },
  jade: { name: "翡翠星云", colors: ["#34d399", "#10b981", "#6ee7b7", "#a7f3d0"] },
  starwhite: { name: "纯白星轨", colors: ["#ffffff", "#e2e8f0", "#cbd5e1", "#f8fafc"] },
};

export function hueRotateColor(hex, degrees) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h;
  const d = max - min;
  if (d === 0) h = 0;
  else if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  let s = max === 0 ? 0 : d / max;
  let v = max;
  h = (h + degrees / 360) % 1;
  if (h < 0) h += 1;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let rr, gg, bb;
  switch (i % 6) {
    case 0:
      rr = v;
      gg = t;
      bb = p;
      break;
    case 1:
      rr = q;
      gg = v;
      bb = p;
      break;
    case 2:
      rr = p;
      gg = v;
      bb = t;
      break;
    case 3:
      rr = p;
      gg = q;
      bb = v;
      break;
    case 4:
      rr = t;
      gg = p;
      bb = v;
      break;
    default:
      rr = v;
      gg = p;
      bb = q;
  }
  const toHex = (c) => Math.round(c * 255).toString(16).padStart(2, "0");
  return `#${toHex(rr)}${toHex(gg)}${toHex(bb)}`;
}