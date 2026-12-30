/* MathAnim Studio · core math, color, camera, eigen */
(function () {
  const MA = (window.MathAnimCore = window.MathAnimCore || {});

  MA.colors = {
    bg: "#0d1117",
    bgRgb: [13, 17, 23],
    cyan: "#58c4dd",
    gold: "#ffd166",
    coral: "#ff6b6b",
    emerald: "#4ade80",
    violet: "#c4b5fd",
    ink: "#e8eef6",
    muted: "#8b9cb3",
    grid: "rgba(88, 196, 221, 0.10)",
    gridStrong: "rgba(88, 196, 221, 0.22)",
    panel: "rgba(8, 12, 18, 0.72)",
  };

  MA.TAU = Math.PI * 2;
  MA.films = MA.films || {};

  MA.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  MA.lerp = (a, b, u) => a + (b - a) * u;
  MA.invLerp = (a, b, x) => (b === a ? 0 : (x - a) / (b - a));
  MA.smooth = (u) => {
    u = MA.clamp(u, 0, 1);
    return u * u * (3 - 2 * u);
  };
  MA.easeInOut = (u) => {
    u = MA.clamp(u, 0, 1);
    return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  };
  MA.easeOut = (u) => {
    u = MA.clamp(u, 0, 1);
    return 1 - Math.pow(1 - u, 3);
  };
  MA.easeIn = (u) => {
    u = MA.clamp(u, 0, 1);
    return u * u * u;
  };
  MA.pulse = (u, cycles) => 0.5 + 0.5 * Math.sin(MA.clamp(u, 0, 1) * MA.TAU * (cycles || 2));

  MA.v = (x, y) => ({ x, y });
  MA.add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  MA.sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  MA.mul = (a, k) => ({ x: a.x * k, y: a.y * k });
  MA.dot = (a, b) => a.x * b.x + a.y * b.y;
  MA.cross = (a, b) => a.x * b.y - a.y * b.x;
  MA.len = (a) => Math.hypot(a.x, a.y);
  MA.norm = (a) => {
    const L = MA.len(a) || 1;
    return { x: a.x / L, y: a.y / L };
  };
  MA.rot = (a, ang) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
  };
  MA.lerpV = (a, b, u) => ({ x: MA.lerp(a.x, b.x, u), y: MA.lerp(a.y, b.y, u) });
  MA.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  MA.perp = (a) => ({ x: -a.y, y: a.x });

  MA.polyLength = function (pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += MA.dist(pts[i - 1], pts[i]);
    return L;
  };

  MA.resample = function (pts, n) {
    if (!pts.length) return [];
    if (pts.length === 1) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));
    const total = MA.polyLength(pts) || 1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const target = (i / (n - 1)) * total;
      let acc = 0;
      let placed = false;
      for (let k = 1; k < pts.length; k++) {
        const seg = MA.dist(pts[k - 1], pts[k]);
        if (acc + seg >= target || k === pts.length - 1) {
          const t = seg < 1e-9 ? 0 : (target - acc) / seg;
          out.push(MA.lerpV(pts[k - 1], pts[k], MA.clamp(t, 0, 1)));
          placed = true;
          break;
        }
        acc += seg;
      }
      if (!placed) out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    }
    return out;
  };

  MA.lerpPolys = function (a, b, u) {
    const n = Math.max(a.length, b.length, 2);
    const A = MA.resample(a, n);
    const B = MA.resample(b, n);
    return A.map((p, i) => MA.lerpV(p, B[i], u));
  };

  MA.centroid = function (pts) {
    let x = 0;
    let y = 0;
    for (const p of pts) {
      x += p.x;
      y += p.y;
    }
    const n = pts.length || 1;
    return { x: x / n, y: y / n };
  };

  MA.polyAngle = function (pts) {
    if (pts.length < 2) return 0;
    return Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
  };

  MA.morphRigid = function (from, to, u) {
    u = MA.easeInOut(u);
    const n = Math.max(from.length, to.length, 3);
    const A = from.length === n ? from : MA.resample(from.concat([from[0]]), n);
    const B = to.length === n ? to : MA.resample(to.concat([to[0]]), n);
    const cA = MA.centroid(A);
    const cB = MA.centroid(B);
    const angA = MA.polyAngle(A);
    const angB = MA.polyAngle(B);
    let dAng = angB - angA;
    while (dAng > Math.PI) dAng -= MA.TAU;
    while (dAng < -Math.PI) dAng += MA.TAU;
    const c = MA.lerpV(cA, cB, u);
    const ang = angA + dAng * u;
    const localA = A.map((p) => MA.rot(MA.sub(p, cA), -angA));
    const localB = B.map((p) => MA.rot(MA.sub(p, cB), -angB));
    return localA.map((p, i) => MA.add(c, MA.rot(MA.lerpV(p, localB[i], u), ang)));
  };

  MA.boundsOf = function (pts) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY };
  };

  MA.sampleCurve = function (fn, x0, x1, n) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const x = MA.lerp(x0, x1, i / (n - 1));
      pts.push({ x, y: fn(x) });
    }
    return pts;
  };

  MA.stageLayout = function (w, h, aspect) {
    const portrait = aspect === "9:16" || h > w;
    if (portrait) {
      return {
        portrait: true,
        plot: { x: 52, y: 208, w: w - 104, h: Math.min(h * 0.70, h - 392) },
        titleY: 118,
        chapterY: 56,
        subtitleY: h - 168,
        subtitleH: 92,
      };
    }
    return {
      portrait: false,
      plot: { x: 72, y: 86, w: w - 144, h: h - 230 },
      titleY: 46,
      chapterY: 28,
      subtitleY: h - 92,
      subtitleH: 64,
    };
  };

  MA.cameraFit = function (plot, xmin, xmax, ymin, ymax, pad) {
    pad = pad == null ? 0.12 : pad;
    const dx = (xmax - xmin) || 1;
    const dy = (ymax - ymin) || 1;
    xmin -= dx * pad;
    xmax += dx * pad;
    ymin -= dy * pad;
    ymax += dy * pad;
    const sx = plot.w / (xmax - xmin);
    const sy = plot.h / (ymax - ymin);
    const s = Math.min(sx, sy);
    const cx = (xmin + xmax) / 2;
    const cy = (ymin + ymax) / 2;
    const ox = plot.x + plot.w / 2;
    const oy = plot.y + plot.h / 2;
    const cam = {
      s,
      x: (wx) => ox + (wx - cx) * s,
      y: (wy) => oy - (wy - cy) * s,
      p: (wx, wy) => ({ x: ox + (wx - cx) * s, y: oy - (wy - cy) * s }),
      vp: (p) => cam.p(p.x, p.y),
      poly: (pts) => pts.map((p) => cam.vp(p)),
    };
    return cam;
  };

  MA.applyMat = function (m, p) {
    return { x: m.a * p.x + m.b * p.y, y: m.c * p.x + m.d * p.y };
  };

  MA.matLerpI = function (m, u) {
    return {
      a: MA.lerp(1, m.a, u),
      b: MA.lerp(0, m.b, u),
      c: MA.lerp(0, m.c, u),
      d: MA.lerp(1, m.d, u),
    };
  };

  MA.det2 = (m) => m.a * m.d - m.b * m.c;

  MA.eigen2 = function (m) {
    const tr = m.a + m.d;
    const det = MA.det2(m);
    const disc = tr * tr - 4 * det;
    const out = { trace: tr, det, disc, real: disc >= -1e-10, values: [], vectors: [] };
    if (!out.real) return out;
    const root = Math.sqrt(Math.max(0, disc));
    const l1 = (tr + root) / 2;
    const l2 = (tr - root) / 2;
    const vals = Math.abs(l1 - l2) < 1e-9 ? [l1] : [l1, l2];
    for (const lam of vals) {
      let vx;
      let vy;
      const a = m.a - lam;
      const b = m.b;
      const c = m.c;
      const d = m.d - lam;
      if (Math.hypot(b, a) > Math.hypot(d, c) && Math.hypot(b, a) > 1e-10) {
        vx = b;
        vy = -a;
      } else if (Math.hypot(d, c) > 1e-10) {
        vx = d;
        vy = -c;
      } else {
        vx = 1;
        vy = 0;
      }
      const n = Math.hypot(vx, vy) || 1;
      out.values.push(lam);
      out.vectors.push({ x: vx / n, y: vy / n, lambda: lam });
    }
    return out;
  };

  MA.formatNum = function (x, digits) {
    if (!isFinite(x)) return "—";
    const d = digits == null ? 2 : digits;
    const v = Math.abs(x) < 1e-10 ? 0 : x;
    let s = v.toFixed(d);
    s = s.replace(/\.?0+$/, "");
    return s;
  };

  MA.almost = (a, b, eps) => Math.abs(a - b) <= (eps || 1e-8);

  MA.deepClone = (obj) => JSON.parse(JSON.stringify(obj));

  MA.hashString = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  };
})();
