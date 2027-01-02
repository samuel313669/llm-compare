/* ==========================================================================
 * AeroTunnel LBM — 10-geometry.js
 * Analytic wind-tunnel test models:
 *   · NACA 4-digit airfoil (thickness + camber + AoA rotation)
 *   · Circular cylinder (Kármán vortex street)
 *   · Streamlined car side profile (sedan / fastback / rear wing)
 *   · Main wing + deployed flap  OR  tandem biplane
 * Rasterises into a Uint8Array solid mask + smooth outline paths.
 * ========================================================================== */
(function (root) {
  'use strict';
  const AT = (root.AeroTunnel = root.AeroTunnel || {});
  const NX = AT.Core.NX, NY = AT.Core.NY, N = NX * NY;

  // ---- Presets metadata ----------------------------------------------------
  const PRESETS = {
    naca: {
      id: 'naca', label: 'NACA 2412 翼型', short: 'NACA 2412',
      L: 68, defaultRe: 900, defaultAoA: 8, supportsAoA: true, stallable: true,
      variants: null, aoaRange: [-15, 30]
    },
    cylinder: {
      id: 'cylinder', label: '圆柱绕流', short: 'CYLINDER',
      L: 24, defaultRe: 160, defaultAoA: 0, supportsAoA: false, stallable: false,
      variants: null, aoaRange: null
    },
    car: {
      id: 'car', label: '流线型轿车', short: 'SEDAN',
      L: 27, defaultRe: 900, defaultAoA: 0, supportsAoA: false, stallable: false,
      variants: ['sedan', 'fastback', 'spoiler'],
      variantLabels: ['三厢轿车', '斜背轿跑', '加装尾翼'],
      aoaRange: null
    },
    biplane: {
      id: 'biplane', label: '双翼 / 襟翼构型', short: 'MULTI-ELEMENT',
      L: 82, defaultRe: 700, defaultAoA: 6, supportsAoA: true, stallable: true,
      variants: ['flap', 'tandem'],
      variantLabels: ['主翼 + 襟翼', '双翼串联'],
      aoaRange: [-15, 30]
    }
  };

  // ---- Geometry helpers ----------------------------------------------------
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  /** Closed Catmull-Rom spline through control points. */
  function catmullRomClosed(pts, seg) {
    const out = [], n = pts.length;
    seg = seg || 8;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let s = 0; s < seg; s++) {
        const t = s / seg, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        ]);
      }
    }
    return out;
  }

  /** Scanline even-odd polygon fill onto integer grid nodes (x = col, y = row). */
  function fillPolygon(poly, mask) {
    const n = poly.length;
    let minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < n; k++) {
      const y = poly[k][1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const j0 = Math.max(0, Math.floor(minY));
    const j1 = Math.min(NY - 1, Math.ceil(maxY));
    const xs = [];
    for (let j = j0; j <= j1; j++) {
      xs.length = 0;
      for (let k = 0; k < n; k++) {
        const a = poly[k], b = poly[(k + 1) % n];
        const y1 = a[1], y2 = b[1];
        if ((y1 > j) !== (y2 > j)) {
          xs.push(a[0] + ((j - y1) * (b[0] - a[0])) / (y2 - y1));
        }
      }
      xs.sort((p, q) => p - q);
      const row = j * NX;
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const xa = xs[m], xb = xs[m + 1];
        let ia = Math.max(0, Math.ceil(xa - 0.001));
        let ib = Math.min(NX - 1, Math.floor(xb + 0.001));
        if (ia > ib) {
          // sub-cell thin sliver: keep a 1-cell tip so thin TE never leaks
          const im = Math.round((xa + xb) * 0.5);
          if (im >= 0 && im < NX) mask[row + im] = 1;
        } else {
          for (let i = ia; i <= ib; i++) mask[row + i] = 1;
        }
      }
    }
  }

  function fillCircle(cx, cy, r, mask) {
    const j0 = Math.max(0, Math.floor(cy - r)), j1 = Math.min(NY - 1, Math.ceil(cy + r));
    const i0 = Math.max(0, Math.floor(cx - r)), i1 = Math.min(NX - 1, Math.ceil(cx + r));
    const r2 = r * r;
    for (let j = j0; j <= j1; j++) {
      const dy = j - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i - cx;
        if (dx * dx + dy * dy <= r2) mask[j * NX + i] = 1;
      }
    }
  }

  /** NACA 4-digit polygon in cells, chord along +x from LE at origin, y UP. */
  function nacaPolygon(chord, m, p, t, samples) {
    const n = samples || 64;
    const upper = [], lower = [];
    for (let k = 0; k <= n; k++) {
      const beta = (Math.PI * k) / n;
      const x = 0.5 * (1 - Math.cos(beta));
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
      let yc = 0, dyc = 0;
      if (m > 0) {
        if (x < p) {
          yc = (m / (p * p)) * (2 * p * x - x * x);
          dyc = (2 * m / (p * p)) * (p - x);
        } else {
          const q = 1 - p;
          yc = (m / (q * q)) * ((1 - 2 * p) + 2 * p * x - x * x);
          dyc = (2 * m / (q * q)) * (p - x);
        }
      }
      const th = Math.atan(dyc);
      const sn = Math.sin(th), cs = Math.cos(th);
      upper.push([(x - yt * sn) * chord, (yc + yt * cs) * chord]);
      lower.push([(x + yt * sn) * chord, (yc - yt * cs) * chord]);
    }
    lower.reverse();
    const poly = upper.concat(lower);
    // drop consecutive duplicates (LE / TE)
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = out[out.length - 1];
      if (b && Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5) continue;
      out.push(a);
    }
    // final closing duplicate
    const f = out[0], l = out[out.length - 1];
    if (Math.abs(f[0] - l[0]) < 1e-4 && Math.abs(f[1] - l[1]) < 1e-4) out.pop();
    return out;
  }

  /** Rotate local (x along chord, y physical up) about pivot and convert to grid (y down). */
  function transformLocal(poly, pivotX, pivotY, aoaRad, originLocalX, originLocalY) {
    const cs = Math.cos(aoaRad), sn = Math.sin(aoaRad);
    const ox = originLocalX || 0, oy = originLocalY || 0;
    const out = new Array(poly.length);
    for (let k = 0; k < poly.length; k++) {
      const dx = poly[k][0] + ox, dy = poly[k][1] + oy;
      out[k] = [pivotX + dx * cs - dy * sn, pivotY - (dx * sn + dy * cs)];
    }
    return out;
  }

  function circlePoly(cx, cy, r, n) {
    const out = [];
    n = n || 44;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      out.push([cx + Math.cos(a) * r, cy - Math.sin(a) * r]); // row-down, CCW visually irrelevant
    }
    return out;
  }

  // ---- Preset builders -----------------------------------------------------
  // Each returns { mask: Uint8Array, outline: [ {pts:[], closed:true}, ... ], L, meta }

  function buildNACA(aoaDeg, cfg) {
    cfg = cfg || {};
    const mask = new Uint8Array(N);
    const chord = cfg.chord || 68;
    const pivotX = cfg.pivotX || 84, pivotY = cfg.pivotY || 58;
    // Positive AoA = nose-up = clockwise rotation in physical (y-up) coordinates.
    const aoa = -(aoaDeg * Math.PI) / 180;
    const local = nacaPolygon(chord, cfg.m !== undefined ? cfg.m : 0.02, cfg.p !== undefined ? cfg.p : 0.4,
      cfg.t !== undefined ? cfg.t : 0.12, 84);
    const pts = transformLocal(local, pivotX, pivotY, aoa, -0.25 * chord, 0);
    fillPolygon(pts, mask);
    return {
      mask,
      outline: [{ pts, closed: true }],
      L: chord,
      meta: { pivotX, pivotY, chord, aoaDeg }
    };
  }

  function buildCylinder() {
    const mask = new Uint8Array(N);
    const cx = 82, cy = 60, r = 12;
    fillCircle(cx, cy, r, mask);
    return {
      mask,
      outline: [{ pts: circlePoly(cx, cy, r + 0.4, 56), closed: true }],
      L: 24,
      meta: { cx, cy, r }
    };
  }

  function buildCar(variant) {
    const mask = new Uint8Array(N);
    const outline = [];
    const x0 = 48, Lc = 114, Y0 = 95;     // Y0 = tyre contact row
    const H = 26;
    const bodyBottom = Y0 - 9;             // body bottom row; wheels overlap it
    const s = (u) => x0 + u * Lc;
    const h = (v) => bodyBottom - v;       // v in cells above body bottom -> row
    let ctrl;
    if (variant === 'fastback') {
      ctrl = [
        [0.00, 3.0], [0.00, 8.5], [0.025, 11.5], [0.10, 12.8], [0.25, 14.2],
        [0.34, 19.5], [0.42, 25.0], [0.50, 26.4], [0.59, 26.2], [0.69, 23.4],
        [0.84, 17.0], [0.95, 14.6], [1.00, 11.5], [1.00, 4.4], [0.95, 2.4],
        [0.75, 2.0], [0.25, 2.0], [0.05, 2.6]
      ];
    } else {
      ctrl = [
        [0.00, 3.0], [0.00, 8.5], [0.025, 11.5], [0.10, 12.8], [0.25, 14.2],
        [0.33, 19.5], [0.41, 25.0], [0.49, 26.4], [0.60, 26.4], [0.69, 24.6],
        [0.78, 17.8], [0.88, 15.2], [0.96, 14.8], [1.00, 11.5], [1.00, 4.4],
        [0.95, 2.4], [0.75, 2.0], [0.25, 2.0], [0.05, 2.6]
      ];
    }
    const ctrlPts = ctrl.map(([u, v]) => [s(u), h(v)]);
    const body = catmullRomClosed(ctrlPts, 7);
    fillPolygon(body, mask);
    outline.push({ pts: body, closed: true });

    // Wheels
    const wr = 7.2;
    const w1c = [s(0.205), Y0 - wr], w2c = [s(0.795), Y0 - wr];
    fillCircle(w1c[0], w1c[1], wr, mask);
    fillCircle(w2c[0], w2c[1], wr, mask);
    outline.push({ pts: circlePoly(w1c[0], w1c[1], wr + 0.5, 30), closed: true });
    outline.push({ pts: circlePoly(w2c[0], w2c[1], wr + 0.5, 30), closed: true });
    // Wheel hubs (outline circles only for rendering flavour stored as extra)
    const spokes = [
      { pts: circlePoly(w1c[0], w1c[1], wr * 0.45, 20), closed: true, thin: true },
      { pts: circlePoly(w2c[0], w2c[1], wr * 0.45, 20), closed: true, thin: true }
    ];

    if (variant === 'spoiler') {
      // Rear wing on two struts, slight negative incidence
      const wingX = s(0.86), wingY = h(21.8);
      const wing = [
        [wingX, wingY], [wingX + 26, wingY - 1.0], [wingX + 27, wingY + 1.4], [wingX + 1, wingY + 2.2]
      ].map(([x, y]) => [x, y]);
      fillPolygon(wing, mask);
      outline.push({ pts: wing, closed: true });
      const st1 = [[s(0.905), wingY + 2], [s(0.905) + 2.4, wingY + 2], [s(0.905) + 2.4, h(14.8)], [s(0.905), h(14.8)]];
      const st2 = [[s(0.975), wingY + 1.6], [s(0.975) + 2.4, wingY + 1.6], [s(0.975) + 2.4, h(15.2)], [s(0.975), h(15.2)]];
      fillPolygon(st1, mask); fillPolygon(st2, mask);
      outline.push({ pts: st1, closed: true, thin: true });
      outline.push({ pts: st2, closed: true, thin: true });
    }
    const allOutline = [{ pts: body, closed: true }].concat(outline.slice(1), spokes);
    return {
      mask,
      outline: allOutline,
      L: 30,   // frontal height from ground to roof (lattice cells)
      meta: { x0, Lc, Y0, variant }
    };
  }

  function buildBiplane(variant, aoaDeg) {
    const mask = new Uint8Array(N);
    const outline = [];
    // Positive AoA = nose-up = clockwise rotation in physical (y-up) coordinates.
    const aoa = -(aoaDeg * Math.PI) / 180;
    const cs = Math.cos(aoa), sn = Math.sin(aoa);

    // Helper: transform a local airfoil polygon (LE at local origin) placed at (px,py) pivot
    function place(poly, chord, ox, oy, pivotX, pivotY) {
      // local airfoil coords relative to its quarter chord then offset in assembly frame
      // assembly frame: origin at main pivot, x along main chord, y up
      const csA = Math.cos(aoa), snA = Math.sin(aoa);
      const out = new Array(poly.length);
      for (let k = 0; k < poly.length; k++) {
        // local (x,y) with LE at 0; assembly coords relative to main pivot:
        const ax = ox + poly[k][0];
        const ay = oy + poly[k][1];
        out[k] = [pivotX + ax * csA - ay * snA, pivotY - (ax * snA + ay * csA)];
      }
      return out;
    }

    if (variant === 'tandem') {
      const px = 66, py = 60;
      const c1 = 44, c2 = 38;
      // Front wing (NACA 2412), quarter-chord at (-0.25*c1) relative to front LE pivot
      const p1 = nacaPolygon(c1, 0.02, 0.4, 0.12, 56);
      const o1x = -(0.25 * c1) - 12, o1y = 6;             // front LE 12 left & 6 up of pivot
      const pts1 = place(p1, c1, o1x, o1y, px, py);
      fillPolygon(pts1, mask);
      outline.push({ pts: pts1, closed: true });
      // Rear wing (NACA 0012), lower & behind
      const p2 = nacaPolygon(c2, 0, 0, 0.12, 48);
      const o2x = 46, o2y = -9;
      const pts2 = place(p2, c2, o2x, o2y, px, py);
      fillPolygon(pts2, mask);
      outline.push({ pts: pts2, closed: true });
      return { mask, outline, L: 82, meta: { variant, pivotX: px, pivotY: py, aoaDeg } };
    }

    // Flap configuration: NACA 2412 main wing chord 58 + NACA 0012 flap chord 24 deflected -24°
    const px = 82, py = 57;
    const cMain = 58, cFlap = 24;
    const pMain = nacaPolygon(cMain, 0.02, 0.4, 0.12, 64);
    // Main wing: place LE at (ox,oy) = (-0.25*cMain, 0) relative to pivot
    const mainPts = place(pMain, cMain, -0.25 * cMain, 0, px, py);
    fillPolygon(mainPts, mask);
    outline.push({ pts: mainPts, closed: true });

    // Flap deflected downward (-24° in physical CCW convention) about hinge near main TE
    const defl = (-24 * Math.PI) / 180;
    const hingeLocalX = 0.90 * cMain;   // relative to main LE
    const hingeLocalY = -0.11 * cMain;
    const hingeX = -0.25 * cMain + hingeLocalX; // relative to pivot
    const hingeY = hingeLocalY;
    const pFlap0 = nacaPolygon(cFlap, 0, 0, 0.14, 36);
    const cd = Math.cos(defl), sd = Math.sin(defl);
    const flapPts = new Array(pFlap0.length);
    for (let k = 0; k < pFlap0.length; k++) {
      // pivot flap at its quarter chord: local x relative to 0.25*cFlap
      const lx = pFlap0[k][0] - 0.25 * cFlap;
      const ly = pFlap0[k][1];
      const ax = hingeX + lx * cd - ly * sd;
      const ay = hingeY + lx * sd + ly * cd;
      flapPts[k] = [px + ax * cs - ay * sn, py - (ax * sn + ay * cs)];
    }
    fillPolygon(flapPts, mask);
    outline.push({ pts: flapPts, closed: true });
    return { mask, outline, L: 82, meta: { variant: 'flap', pivotX: px, pivotY: py, aoaDeg } };
  }

  /** Remove rasterisation debris (tiny solid islands) and fill small enclosed holes. */
  function cleanMask(mask) {
    const N = NX * NY;
    const seen = new Uint8Array(N);
    const stack = new Int32Array(N);
    for (let start = 0; start < N; start++) {
      if (seen[start]) continue;
      const val = mask[start];
      let sp = 0, sz = 0, touchesBorder = false;
      stack[sp++] = start; seen[start] = 1;
      const compStart = start;
      const members = [];
      while (sp > 0) {
        const c = stack[--sp];
        members.push(c);
        sz++;
        const ci = c % NX, cj = (c / NX) | 0;
        if (ci === 0 || cj === 0 || ci === NX - 1 || cj === NY - 1) touchesBorder = true;
        if (ci > 0) { const n = c - 1; if (!seen[n] && mask[n] === val) { seen[n] = 1; stack[sp++] = n; } }
        if (ci < NX - 1) { const n = c + 1; if (!seen[n] && mask[n] === val) { seen[n] = 1; stack[sp++] = n; } }
        if (cj > 0) { const n = c - NX; if (!seen[n] && mask[n] === val) { seen[n] = 1; stack[sp++] = n; } }
        if (cj < NY - 1) { const n = c + NX; if (!seen[n] && mask[n] === val) { seen[n] = 1; stack[sp++] = n; } }
      }
      if (val === 1 && sz < 28) {
        for (let q = 0; q < members.length; q++) mask[members[q]] = 0;
      } else if (val === 0 && !touchesBorder && sz < 160) {
        for (let q = 0; q < members.length; q++) mask[members[q]] = 1;
      }
      void compStart;
    }
    return mask;
  }

  function buildPreset(preset, opts) {
    opts = opts || {};
    const aoa = opts.aoa !== undefined ? opts.aoa : (PRESETS[preset] ? PRESETS[preset].defaultAoA : 0);
    const variant = opts.variant || (PRESETS[preset] && PRESETS[preset].variants ? PRESETS[preset].variants[0] : null);
    let res;
    if (preset === 'naca') res = buildNACA(aoa, opts.cfg);
    else if (preset === 'cylinder') res = buildCylinder();
    else if (preset === 'car') res = buildCar(variant);
    else if (preset === 'biplane') res = buildBiplane(variant, aoa);
    else throw new Error('Unknown preset: ' + preset);
    cleanMask(res.mask);
    res.meta.preset = preset;
    res.meta.variant = variant;
    return res;
  }

  /** Extract boundary edge segments of a mask (grid coords, cell edges at ±0.5). */
  function maskEdges(mask) {
    const segs = [];
    for (let j = 0; j < NY; j++) {
      const row = j * NX;
      for (let i = 0; i < NX; i++) {
        if (!mask[row + i]) continue;
        // top edge (neighbour j-1)
        if (j === 0 || !mask[row + i - NX]) segs.push(i - 0.5, j - 0.5, i + 0.5, j - 0.5);
        if (j === NY - 1 || !mask[row + i + NX]) segs.push(i - 0.5, j + 0.5, i + 0.5, j + 0.5);
        if (i === 0 || !mask[row + i - 1]) segs.push(i - 0.5, j - 0.5, i - 0.5, j + 0.5);
        if (i === NX - 1 || !mask[row + i + 1]) segs.push(i + 0.5, j - 0.5, i + 0.5, j + 0.5);
      }
    }
    return new Float32Array(segs);
  }

  class GeometryManager {
    constructor(solver) {
      this.solver = solver;
      this.preset = 'naca';
      this.aoa = PRESETS.naca.defaultAoA;
      this.variant = null;
      this.mask = new Uint8Array(N);
      this.outline = [];
      this.edges = new Float32Array(0);   // mask boundary segments (for brush drawings)
      this.meta = {};
      this.L = PRESETS.naca.L;
      this.solidCount = 0;
      this.bbox = [0, 0, 0, 0];
      this.version = 0;
      this.userDrawn = false;
    }

    applyBuild(res, resetAll) {
      this.mask = res.mask;
      this.outline = res.outline || [];
      this.edges = this.outline.length ? new Float32Array(0) : maskEdges(res.mask);
      this.meta = res.meta || {};
      this.L = res.L;
      let count = 0, minX = NX, minY = NY, maxX = 0, maxY = 0;
      for (let j = 0; j < NY; j++) {
        const row = j * NX;
        for (let i = 0; i < NX; i++) {
          if (res.mask[row + i]) {
            count++;
            if (i < minX) minX = i; if (i > maxX) maxX = i;
            if (j < minY) minY = j; if (j > maxY) maxY = j;
          }
        }
      }
      this.solidCount = count;
      this.bbox = count ? [minX, minY, maxX, maxY] : [0, 0, 0, 0];
      this.solver.setSolidMask(res.mask, !!resetAll);
      this.solver.setCharacteristicLength(this.L);
      this.version++;
    }

    setPreset(name, opts) {
      opts = opts || {};
      const P = PRESETS[name];
      if (!P) return;
      this.preset = name;
      this.aoa = (opts.aoa !== undefined) ? opts.aoa : P.defaultAoA;
      this.variant = (opts.variant !== undefined) ? opts.variant : (P.variants ? P.variants[0] : null);
      this.userDrawn = false;
      const res = buildPreset(name, { aoa: this.aoa, variant: this.variant });
      this.applyBuild(res, true);
    }

    setAoA(deg) {
      const P = PRESETS[this.preset];
      if (!P.supportsAoA) return false;
      const r = P.aoaRange || [-15, 30];
      const v = clamp(deg, r[0], r[1]);
      if (Math.abs(v - this.aoa) < 1e-4 && !this.userDrawn) return false;
      this.aoa = v;
      this.userDrawn = false;
      const res = buildPreset(this.preset, { aoa: this.aoa, variant: this.variant });
      this.applyBuild(res, false);
      return true;
    }

    setVariant(v) {
      const P = PRESETS[this.preset];
      if (!P.variants || P.variants.indexOf(v) < 0) return false;
      this.variant = v;
      this.userDrawn = false;
      const res = buildPreset(this.preset, { aoa: this.aoa, variant: this.variant });
      this.applyBuild(res, false);
      return true;
    }

    /** Restore analytic preset after user brush edits. */
    restorePreset() {
      this.setPreset(this.preset, { aoa: PRESETS[this.preset].supportsAoA ? this.aoa : undefined, variant: this.variant });
    }

    /** Paint (value=1) or erase (value=0) a circular brush in grid coordinates. */
    brush(gx, gy, radius, value) {
      const mask = this.mask;
      const r2 = radius * radius;
      const i0 = Math.max(2, Math.floor(gx - radius)), i1 = Math.min(NX - 3, Math.ceil(gx + radius));
      const j0 = Math.max(2, Math.floor(gy - radius)), j1 = Math.min(NY - 3, Math.ceil(gy + radius));
      let changed = false;
      for (let j = j0; j <= j1; j++) {
        const dy = j - gy, row = j * NX;
        for (let i = i0; i <= i1; i++) {
          const dx = i - gx;
          if (dx * dx + dy * dy <= r2) {
            const cur = mask[row + i];
            if (cur !== value) { mask[row + i] = value; changed = true; }
          }
        }
      }
      if (changed) {
        this.userDrawn = true;
        this.outline = [];
        this.edges = maskEdges(mask);
        this.solver.setSolidMask(mask, false);
        this.recount();
        this.version++;
      }
      return changed;
    }

    clearBrush() {
      if (!this.userDrawn) return false;
      this.restorePreset();
      return true;
    }

    recount() {
      let count = 0, minX = NX, minY = NY, maxX = 0, maxY = 0;
      const mask = this.mask;
      for (let j = 0; j < NY; j++) {
        const row = j * NX;
        for (let i = 0; i < NX; i++) {
          if (mask[row + i]) {
            count++;
            if (i < minX) minX = i; if (i > maxX) maxX = i;
            if (j < minY) minY = j; if (j > maxY) maxY = j;
          }
        }
      }
      this.solidCount = count;
      this.bbox = count ? [minX, minY, maxX, maxY] : [0, 0, 0, 0];
    }
  }

  AT.Geometry = {
    PRESETS, NX, NY,
    buildPreset, buildNACA, buildCylinder, buildCar, buildBiplane,
    nacaPolygon, maskEdges, cleanMask, GeometryManager
  };
})(typeof window !== 'undefined' ? window : globalThis);