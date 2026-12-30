// Shared SVG geometry / string helpers. Everything is pure, deterministic string output.
export const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const n = (v) => Number(v.toFixed(2));

/** Points for a star polygon, string "x,y x,y ...". */
export function starPts(cx, cy, ro, ri, points = 5, rot = -90) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? ro : ri;
    const a = ((rot + (i * 180) / points) * Math.PI) / 180;
    pts.push(`${n(cx + Math.cos(a) * r)},${n(cy + Math.sin(a) * r)}`);
  }
  return pts.join(' ');
}

/** Regular polygon points. */
export function polyPts(cx, cy, r, sides, rot = -90) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rot + (i * 360) / sides) * Math.PI) / 180;
    pts.push(`${n(cx + Math.cos(a) * r)},${n(cy + Math.sin(a) * r)}`);
  }
  return pts.join(' ');
}

/** Polar point from degree angle. */
export function polar(cx, cy, r, deg) {
  const a = (deg * Math.PI) / 180;
  return { x: n(cx + Math.cos(a) * r), y: n(cy + Math.sin(a) * r) };
}

/** Spiky burst polygon around a point. */
export function burstPts(cx, cy, rOuter, rInner, rays = 16, rot = 0, jitter = 0) {
  const pts = [];
  const count = rays * 2;
  for (let i = 0; i < count; i++) {
    const base = i % 2 === 0 ? rOuter : rInner;
    const j = jitter ? (Math.sin(i * 91.3 + rays) * 0.5 + 0.5) * jitter : 0;
    const r = base * (1 + j - jitter * 0.5);
    const a = ((rot + (i * 180) / rays) * Math.PI) / 180;
    pts.push(`${n(cx + Math.cos(a) * r)},${n(cy + Math.sin(a) * r)}`);
  }
  return pts.join(' ');
}

/** A wavy path along x from x0 to x1 at baseline y. */
export function wavePath(x0, x1, y, amp, wavelength, phase = 0, steps = 48) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps;
    const yy = y + Math.sin(((x / wavelength) * Math.PI * 2) + phase) * amp;
    d += `${i === 0 ? 'M' : 'L'}${n(x)} ${n(yy)} `;
  }
  return d.trim();
}

/** Gear outline (path via polygon with alternating teeth). */
export function gearPts(cx, cy, r, teeth = 12, depth = 8, rot = 0) {
  const pts = [];
  const step = 360 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = rot + i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.42;
    const a3 = a0 + step * 0.6;
    const p0 = polar(cx, cy, r, a0);
    const p1 = polar(cx, cy, r + depth, a1);
    const p2 = polar(cx, cy, r + depth, a2);
    const p3 = polar(cx, cy, r, a3);
    pts.push(`${p0.x},${p0.y}`, `${p1.x},${p1.y}`, `${p2.x},${p2.y}`, `${p3.x},${p3.y}`);
  }
  return pts.join(' ');
}

/** Rounded rectangle path. */
export function rr(x, y, w, h, r = 10) {
  const rad = Math.min(r, w / 2, h / 2);
  return `M${n(x + rad)} ${n(y)} H${n(x + w - rad)} Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + rad)} V${n(y + h - rad)} Q${n(x + w)} ${n(y + h)} ${n(x + w - rad)} ${n(y + h)} H${n(x + rad)} Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - rad)} V${n(y + rad)} Q${n(x)} ${n(y)} ${n(x + rad)} ${n(y)} Z`;
}

/** A simple 4-point sparkle path. */
export function sparkle(x, y, s, rot = 0) {
  return `<path d="M0 ${-s} Q${s * 0.18} ${-s * 0.18} ${s} 0 Q${s * 0.18} ${s * 0.18} 0 ${s} Q${-s * 0.18} ${s * 0.18} ${-s} 0 Q${-s * 0.18} ${-s * 0.18} 0 ${-s} Z" transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)})"/>`;
}

/** Scalloped / perforated stamp frame: returns a closed path approximating a stamp. */
export function stampEdgePath(x, y, w, h, teeth = 16, holeR = 5) {
  // Build only as a visual helper using dashed circles overlay (caller draws rect + holes).
  let out = '';
  for (let i = 0; i < teeth; i++) {
    const px = x + ((i + 0.5) * w) / teeth;
    out += `<circle cx="${n(px)}" cy="${n(y)}" r="${holeR}" />`;
    out += `<circle cx="${n(px)}" cy="${n(y + h)}" r="${holeR}" />`;
  }
  const vT = Math.max(2, Math.round((teeth * h) / w));
  for (let j = 0; j < vT; j++) {
    const py = y + ((j + 0.5) * h) / vT;
    out += `<circle cx="${n(x)}" cy="${n(py)}" r="${holeR}" />`;
    out += `<circle cx="${n(x + w)}" cy="${n(py)}" r="${holeR}" />`;
  }
  return out;
}

/**
 * The recurring hidden Easter egg: a tiny folded paper boat with a notched beak.
 * Style-appropriate colours can be passed in; the silhouette stays identical in every world.
 */
export function boatEgg(x, y, s = 1, rot = 0, fill = '#fff6d8', stroke = '#2b2a26', extra = '') {
  return `<g class="easter-boat" data-egg="boat" transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${n(s)})" ${extra}>
    <path d="M-34 2 L34 2 L20 24 L-20 24 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M-34 2 L2 -34 L34 2" fill="${fill}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M2 -34 L2 2" stroke="${stroke}" stroke-width="2"/>
    <path d="M20 2 L34 -12 L30 2 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="14" cy="9" r="2.4" fill="${stroke}"/>
  </g>`;
}

/** Polyline path from array of [x,y]. */
export function polyline(points, close = false) {
  if (!points.length) return '';
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 1; i < points.length; i++) d += ` L${n(points[i][0])} ${n(points[i][1])}`;
  return close ? d + ' Z' : d;
}

/** Smooth cubic path through points (Catmull-Rom-ish). */
export function smoothPath(points, closed = false) {
  if (points.length < 2) return '';
  const pts = closed ? [...points, points[0]] : points;
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${n(c1x)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return closed ? d + ' Z' : d;
}

/** Return an attribute string helper, skipping null/undefined. */
export function attrs(obj) {
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ');
}