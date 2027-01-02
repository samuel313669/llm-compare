/* HanziOrigin Studio · 五体矢量字库与重采样 morph 内核 */
(function (root) {
  "use strict";

  const RESAMPLE_N = 36;
  const ERA_KEYS = ["oracle", "bronze", "seal", "clerical", "regular"];
  const ERAS = [
    { key: "oracle", name: "甲骨文", short: "甲", years: "约前1600–前1046", span: "商" },
    { key: "bronze", name: "金文", short: "金", years: "前1046–前221", span: "西周至春秋" },
    { key: "seal", name: "小篆", short: "篆", years: "前221–前206", span: "秦" },
    { key: "clerical", name: "隶书", short: "隶", years: "前206–220", span: "汉" },
    { key: "regular", name: "楷书", short: "楷", years: "220以降", span: "魏晋至今" },
  ];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function dist(a, b) {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return Math.hypot(dx, dy);
  }
  function polyLength(pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
    return L;
  }

  function resamplePolyline(pts, n, closed) {
    if (!pts || pts.length === 0) {
      const z = [];
      for (let i = 0; i < n; i++) z.push([100, 100, 0.2]);
      return z;
    }
    const src = pts.map((p) => [p[0], p[1], p[2] == null ? 6 : p[2]]);
    if (src.length === 1) {
      const out = [];
      for (let i = 0; i < n; i++) out.push(src[0].slice());
      return out;
    }
    const ring = closed ? src.concat([src[0].slice()]) : src;
    const seg = [];
    let total = 0;
    for (let i = 1; i < ring.length; i++) {
      const d = dist(ring[i - 1], ring[i]);
      seg.push(d);
      total += d;
    }
    if (total < 1e-6) {
      const out = [];
      for (let i = 0; i < n; i++) out.push(src[0].slice());
      return out;
    }
    const out = [];
    const last = closed ? n : n - 1;
    for (let k = 0; k < n; k++) {
      const target = closed ? (k / n) * total : (k / last) * total;
      let acc = 0;
      let i = 0;
      while (i < seg.length - 1 && acc + seg[i] < target) {
        acc += seg[i];
        i++;
      }
      const span = seg[i] || 1e-6;
      const t = clamp((target - acc) / span, 0, 1);
      const a = ring[i];
      const b = ring[i + 1] || ring[i];
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    }
    return out;
  }

  function line(x1, y1, x2, y2, w, n) {
    n = n || 8;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push([lerp(x1, x2, t), lerp(y1, y2, t), w]);
    }
    return pts;
  }
  function poly(coords, w) {
    const pts = [];
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      pts.push([c[0], c[1], c[2] == null ? w : c[2]]);
    }
    return pts;
  }
  function bez(p0, p1, p2, p3, w, n) {
    n = n || 14;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
      const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
      const ww = Array.isArray(w) ? lerp(w[0], w[1], t) : w;
      pts.push([x, y, ww]);
    }
    return pts;
  }
  function quad(p0, p1, p2, w, n) {
    n = n || 12;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
      const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
      pts.push([x, y, w]);
    }
    return pts;
  }
  function arc(cx, cy, rx, ry, a0, a1, w, n) {
    n = n || 16;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = lerp(a0, a1, t);
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, w]);
    }
    return pts;
  }
  function oval(cx, cy, rx, ry, w, n) {
    n = n || 28;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, w]);
    }
    return pts;
  }
  function join() {
    const out = [];
    for (let i = 0; i < arguments.length; i++) {
      const s = arguments[i];
      for (let j = 0; j < s.length; j++) {
        if (out.length && j === 0) continue;
        out.push(s[j].slice());
      }
    }
    return out;
  }
  function taper(pts, w0, w1, w2) {
    const n = pts.length - 1 || 1;
    return pts.map((p, i) => {
      const t = i / n;
      const w = t < 0.5 ? lerp(w0, w1, t * 2) : lerp(w1, w2, (t - 0.5) * 2);
      return [p[0], p[1], w];
    });
  }
  function shift(pts, dx, dy, sx, sy) {
    sx = sx == null ? 1 : sx;
    sy = sy == null ? 1 : sy;
    return pts.map((p) => [100 + (p[0] - 100) * sx + dx, 100 + (p[1] - 100) * sy + dy, p[2]]);
  }
  function swallow(pts, head, tail) {
    const n = pts.length - 1 || 1;
    return pts.map((p, i) => {
      const t = i / n;
      let w = p[2];
      if (t < 0.18) w = lerp(head, p[2], t / 0.18);
      if (t > 0.78) w = lerp(p[2], tail, (t - 0.78) / 0.22);
      const y = t > 0.82 ? p[1] - (t - 0.82) * 10 : p[1];
      return [p[0], y, w];
    });
  }
  function S(pts, closed) {
    return { pts: pts, closed: !!closed, w: pts[0] ? pts[0][2] : 6 };
  }

  function padStroke(ref) {
    const p = ref && ref.pts && ref.pts.length ? ref.pts[ref.pts.length - 1] : [100, 100, 0.15];
    return S(line(p[0], p[1], p[0] + 0.4, p[1], 0.12, 3), false);
  }

  function alignEraStrokes(eras) {
    let max = 0;
    ERA_KEYS.forEach((k) => {
      max = Math.max(max, (eras[k] || []).length);
    });
    ERA_KEYS.forEach((k) => {
      const arr = eras[k];
      while (arr.length < max) arr.push(padStroke(arr[arr.length - 1]));
    });
    return eras;
  }

  /* ---------- 五体字形：每字各时代笔画一一对应，便于轮廓插值 ---------- */

  function glyphRi() {
    return {
      oracle: [
        S(arc(100, 102, 34, 50, Math.PI * 0.52, Math.PI * 1.48, 5.4), false),
        S(join(arc(100, 102, 34, 50, -Math.PI * 0.48, Math.PI * 0.02, 5.4), arc(100, 102, 34, 50, 0.02, Math.PI * 0.5, 5.4)), false),
        S(line(80, 102, 120, 100, 5.0), false),
        S(arc(100, 102, 34, 50, Math.PI * 0.48, Math.PI * 0.52, 5.2), false),
      ],
      bronze: [
        S(arc(100, 102, 38, 52, Math.PI * 0.55, Math.PI * 1.45, 8.4), false),
        S(join(line(78, 52, 124, 54, 8.2), arc(100, 102, 38, 52, -Math.PI * 0.42, Math.PI * 0.48, 8.2)), false),
        S(line(76, 102, 124, 102, 7.6), false),
        S(quad([70, 148], [100, 158], [130, 148], 8.0), false),
      ],
      seal: [
        S(quad([72, 48], [68, 102], [74, 154], 6.2), false),
        S(join(quad([72, 48], [100, 40], [128, 48], 6.2), quad([128, 48], [134, 102], [128, 154], 6.2)), false),
        S(quad([76, 102], [100, 98], [124, 102], 6.0), false),
        S(quad([74, 154], [100, 162], [128, 154], 6.2), false),
      ],
      clerical: [
        S(line(64, 50, 66, 154, 7.2), false),
        S(join(swallow(line(64, 50, 138, 48, 6.4), 9.5, 11), line(138, 48, 136, 154, 7.0)), false),
        S(swallow(line(70, 102, 132, 100, 6.2), 8.5, 10), false),
        S(swallow(line(66, 154, 136, 152, 6.6), 9.0, 11), false),
      ],
      regular: [
        S(taper(line(68, 46, 68, 156, 7.0), 4.2, 7.2, 5.0), false),
        S(join(taper(line(68, 46, 134, 46, 6.6), 4.0, 6.8, 7.4), taper(line(134, 46, 134, 156, 7.0), 7.4, 7.0, 4.6)), false),
        S(taper(line(74, 100, 128, 100, 6.2), 3.8, 6.4, 4.2), false),
        S(taper(line(68, 156, 134, 156, 6.8), 4.4, 7.0, 4.8), false),
      ],
    };
  }

  function glyphYue() {
    return {
      oracle: [
        S(arc(108, 102, 28, 58, Math.PI * 0.62, Math.PI * 1.42, 5.6), false),
        S(arc(100, 102, 36, 60, -Math.PI * 0.42, Math.PI * 0.46, 5.4), false),
        S(quad([92, 78], [112, 74], [124, 82], 4.8), false),
        S(quad([90, 122], [112, 118], [126, 126], 4.8), false),
      ],
      bronze: [
        S(quad([78, 42], [70, 102], [82, 162], 8.2), false),
        S(join(quad([78, 42], [118, 36], [138, 58], 8.0), quad([138, 58], [142, 110], [128, 162], 8.0)), false),
        S(line(86, 82, 128, 80, 7.0), false),
        S(line(86, 122, 126, 120, 7.0), false),
      ],
      seal: [
        S(quad([80, 40], [74, 102], [84, 164], 6.2), false),
        S(join(quad([80, 40], [120, 34], [136, 56], 6.2), quad([136, 56], [140, 112], [126, 164], 6.2)), false),
        S(quad([88, 84], [110, 80], [128, 86], 5.8), false),
        S(quad([88, 122], [110, 118], [126, 124], 5.8), false),
      ],
      clerical: [
        S(line(70, 44, 74, 160, 7.2), false),
        S(join(swallow(line(70, 44, 140, 42, 6.4), 9, 11), quad([140, 42], [146, 100], [128, 160], 7.0)), false),
        S(swallow(line(80, 84, 130, 82, 6.0), 8, 10), false),
        S(swallow(line(80, 122, 128, 120, 6.0), 8, 10), false),
      ],
      regular: [
        S(taper(line(74, 40, 76, 164, 7.0), 4.0, 7.2, 4.8), false),
        S(join(taper(line(74, 40, 132, 40, 6.4), 3.8, 6.6, 7.2), taper(quad([132, 40], [140, 100], [124, 164], 7.0), 7.2, 7.0, 4.4)), false),
        S(taper(line(82, 84, 124, 84, 6.0), 3.6, 6.2, 4.0), false),
        S(taper(line(82, 122, 122, 122, 6.0), 3.6, 6.2, 4.0), false),
      ],
    };
  }

  function glyphShan() {
    return {
      oracle: [
        S(poly([[100, 38, 5.2], [96, 78, 5.4], [100, 128, 5.6], [100, 162, 5.2]]), false),
        S(poly([[58, 86, 5.0], [62, 118, 5.2], [66, 160, 5.0]]), false),
        S(poly([[142, 86, 5.0], [138, 118, 5.2], [134, 160, 5.0]]), false),
        S(line(52, 162, 148, 162, 5.0), false),
      ],
      bronze: [
        S(poly([[100, 34, 8.0], [98, 90, 8.4], [100, 164, 8.0]]), false),
        S(poly([[54, 78, 7.6], [58, 120, 8.0], [62, 164, 7.6]]), false),
        S(poly([[146, 78, 7.6], [142, 120, 8.0], [138, 164, 7.6]]), false),
        S(line(48, 166, 152, 166, 7.4), false),
      ],
      seal: [
        S(quad([100, 32], [98, 100], [100, 166], 6.2), false),
        S(quad([58, 78], [56, 122], [62, 166], 6.0), false),
        S(quad([142, 78], [144, 122], [138, 166], 6.0), false),
        S(quad([50, 166], [100, 172], [150, 166], 6.0), false),
      ],
      clerical: [
        S(line(100, 34, 100, 164, 7.4), false),
        S(line(58, 80, 62, 164, 7.0), false),
        S(line(142, 80, 138, 164, 7.0), false),
        S(swallow(line(48, 166, 152, 164, 6.8), 9, 11), false),
      ],
      regular: [
        S(taper(line(100, 32, 100, 166, 7.2), 4.0, 7.4, 5.0), false),
        S(taper(line(58, 78, 62, 166, 6.8), 3.8, 7.0, 4.6), false),
        S(taper(line(142, 78, 138, 166, 6.8), 3.8, 7.0, 4.6), false),
        S(taper(line(50, 166, 150, 166, 6.6), 4.0, 6.8, 4.4), false),
      ],
    };
  }

  function glyphShui() {
    return {
      oracle: [
        S(poly([[100, 32, 5.2], [96, 70, 5.6], [104, 112, 5.6], [98, 168, 5.2]]), false),
        S(poly([[70, 58, 4.8], [58, 92, 5.0], [72, 128, 4.8]]), false),
        S(poly([[130, 58, 4.8], [144, 94, 5.0], [128, 130, 4.8]]), false),
        S(poly([[78, 148, 4.4], [64, 168, 4.2]]), false),
        S(poly([[122, 148, 4.4], [138, 168, 4.2]]), false),
      ],
      bronze: [
        S(poly([[100, 28, 8.0], [96, 78, 8.6], [104, 124, 8.4], [100, 170, 7.8]]), false),
        S(quad([78, 52], [52, 96], [74, 140], 7.4), false),
        S(quad([122, 52], [150, 98], [126, 142], 7.4), false),
        S(quad([82, 146], [62, 168], [70, 176], 6.6), false),
        S(quad([118, 146], [140, 168], [132, 176], 6.6), false),
      ],
      seal: [
        S(quad([100, 28], [96, 100], [100, 172], 6.2), false),
        S(quad([78, 54], [54, 100], [76, 148], 6.0), false),
        S(quad([122, 54], [148, 102], [124, 150], 6.0), false),
        S(quad([84, 148], [66, 170], [74, 176], 5.6), false),
        S(quad([116, 148], [136, 170], [128, 176], 5.6), false),
      ],
      clerical: [
        S(line(100, 30, 100, 170, 7.4), false),
        S(quad([80, 56], [50, 104], [78, 150], 6.8), false),
        S(quad([120, 56], [152, 106], [122, 152], 6.8), false),
        S(swallow(line(86, 150, 62, 172, 6.0), 8, 9), false),
        S(swallow(line(114, 150, 140, 172, 6.0), 8, 9), false),
      ],
      regular: [
        S(taper(join(line(108, 30, 96, 78, 6.4), line(96, 78, 104, 170, 6.8)), 3.6, 7.0, 4.4), false),
        S(taper(quad([86, 58], [52, 104], [80, 148], 6.4), 3.4, 6.6, 4.0), false),
        S(taper(quad([114, 56], [150, 100], [122, 146], 6.4), 3.4, 6.6, 4.0), false),
        S(taper(line(88, 150, 64, 174, 5.8), 5.4, 5.8, 3.2), false),
        S(taper(line(114, 148, 140, 172, 5.8), 5.4, 5.8, 3.2), false),
      ],
    };
  }

  function glyphHuo() {
    return {
      oracle: [
        S(poly([[100, 36, 5.0], [92, 78, 5.4], [104, 112, 5.2], [98, 158, 5.0]]), false),
        S(poly([[72, 70, 4.8], [64, 108, 5.0], [74, 150, 4.6]]), false),
        S(poly([[128, 68, 4.8], [138, 110, 5.0], [126, 152, 4.6]]), false),
        S(line(70, 164, 130, 164, 4.8), false),
      ],
      bronze: [
        S(quad([100, 30], [88, 90], [102, 162], 8.0), false),
        S(quad([70, 64], [56, 112], [72, 158], 7.4), false),
        S(quad([130, 62], [146, 114], [128, 158], 7.4), false),
        S(line(64, 166, 136, 166, 7.2), false),
      ],
      seal: [
        S(quad([100, 30], [92, 96], [100, 164], 6.2), false),
        S(quad([72, 66], [58, 114], [74, 160], 6.0), false),
        S(quad([128, 64], [144, 116], [126, 160], 6.0), false),
        S(quad([66, 166], [100, 172], [134, 166], 6.0), false),
      ],
      clerical: [
        S(line(100, 32, 100, 162, 7.2), false),
        S(quad([72, 68], [54, 116], [74, 160], 6.8), false),
        S(quad([128, 66], [148, 118], [126, 160], 6.8), false),
        S(swallow(line(60, 166, 140, 164, 6.6), 9, 11), false),
      ],
      regular: [
        S(taper(join(line(108, 32, 94, 70, 5.6), line(94, 70, 102, 164, 7.0)), 3.2, 7.0, 4.2), false),
        S(taper(quad([78, 70], [56, 118], [76, 162], 6.4), 3.4, 6.6, 3.8), false),
        S(taper(quad([122, 58], [146, 112], [124, 160], 6.4), 3.2, 6.6, 3.8), false),
        S(taper(line(68, 166, 132, 166, 6.2), 3.8, 6.4, 4.0), false),
      ],
    };
  }

  function glyphMu() {
    return {
      oracle: [
        S(line(100, 28, 100, 172, 5.4), false),
        S(poly([[100, 70, 5.0], [62, 48, 4.8]]), false),
        S(poly([[100, 70, 5.0], [140, 46, 4.8]]), false),
        S(poly([[100, 128, 5.0], [64, 168, 4.8]]), false),
        S(poly([[100, 128, 5.0], [138, 170, 4.8]]), false),
      ],
      bronze: [
        S(line(100, 24, 100, 176, 8.2), false),
        S(quad([100, 68], [70, 52], [52, 44], 7.4), false),
        S(quad([100, 68], [132, 50], [150, 42], 7.4), false),
        S(quad([100, 126], [70, 150], [54, 172], 7.2), false),
        S(quad([100, 126], [132, 152], [148, 174], 7.2), false),
      ],
      seal: [
        S(quad([100, 24], [98, 100], [100, 176], 6.2), false),
        S(quad([100, 70], [68, 54], [50, 46], 6.0), false),
        S(quad([100, 70], [134, 52], [152, 44], 6.0), false),
        S(quad([100, 128], [70, 152], [54, 174], 6.0), false),
        S(quad([100, 128], [132, 154], [148, 176], 6.0), false),
      ],
      clerical: [
        S(line(100, 26, 100, 174, 7.4), false),
        S(swallow(line(100, 72, 52, 50, 6.4), 8, 10), false),
        S(swallow(line(100, 72, 150, 48, 6.4), 8, 10), false),
        S(line(100, 128, 56, 172, 6.6), false),
        S(line(100, 128, 146, 174, 6.6), false),
      ],
      regular: [
        S(taper(line(100, 24, 100, 176, 7.2), 4.0, 7.4, 4.6), false),
        S(taper(line(100, 70, 52, 48, 6.2), 6.4, 6.0, 3.4), false),
        S(taper(line(100, 70, 150, 46, 6.2), 6.4, 6.0, 3.4), false),
        S(taper(line(100, 126, 56, 174, 6.4), 6.6, 6.2, 3.4), false),
        S(taper(line(100, 126, 146, 176, 6.4), 6.6, 6.2, 3.4), false),
      ],
    };
  }

  function glyphRen() {
    return {
      oracle: [
        S(poly([[108, 36, 5.2], [100, 70, 5.4], [96, 110, 5.2]]), false),
        S(poly([[96, 110, 5.2], [70, 168, 5.0]]), false),
        S(poly([[96, 110, 5.2], [132, 166, 5.0]]), false),
        S(poly([[100, 78, 4.8], [72, 96, 4.6]]), false),
      ],
      bronze: [
        S(quad([110, 32], [100, 78], [96, 112], 8.0), false),
        S(quad([96, 112], [74, 142], [64, 172], 7.6), false),
        S(quad([96, 112], [124, 142], [140, 172], 7.6), false),
        S(quad([102, 76], [78, 92], [64, 108], 7.0), false),
      ],
      seal: [
        S(quad([108, 32], [100, 80], [98, 114], 6.2), false),
        S(quad([98, 114], [76, 144], [66, 172], 6.0), false),
        S(quad([98, 114], [124, 144], [138, 172], 6.0), false),
        S(quad([102, 78], [80, 94], [68, 110], 5.6), false),
      ],
      clerical: [
        S(quad([112, 34], [102, 82], [98, 114], 7.0), false),
        S(line(98, 114, 64, 172, 7.0), false),
        S(line(98, 114, 142, 170, 7.0), false),
        S(swallow(line(104, 80, 66, 108, 6.2), 8, 9), false),
      ],
      regular: [
        S(taper(quad([112, 32], [102, 80], [98, 112], 6.8), 3.4, 7.0, 5.2), false),
        S(taper(line(98, 112, 62, 174, 6.8), 6.6, 6.8, 3.6), false),
        S(taper(line(98, 112, 144, 172, 6.8), 6.6, 6.8, 3.6), false),
        S(taper(line(104, 78, 68, 106, 5.8), 5.4, 5.8, 3.2), false),
      ],
    };
  }

  function glyphNv() {
    return {
      oracle: [
        S(oval(108, 48, 12, 14, 5.0), true),
        S(poly([[104, 64, 5.2], [96, 100, 5.4], [108, 128, 5.2]]), false),
        S(poly([[96, 100, 5.0], [64, 92, 4.8], [58, 118, 4.6]]), false),
        S(poly([[108, 128, 5.0], [78, 168, 4.8]]), false),
        S(poly([[108, 128, 5.0], [140, 166, 4.8]]), false),
      ],
      bronze: [
        S(oval(110, 46, 14, 16, 7.4), true),
        S(quad([106, 64], [94, 104], [110, 132], 8.0), false),
        S(quad([96, 100], [62, 90], [54, 122], 7.2), false),
        S(quad([110, 132], [80, 168], [70, 176], 7.2), false),
        S(quad([110, 132], [142, 164], [150, 174], 7.2), false),
      ],
      seal: [
        S(oval(110, 46, 13, 15, 6.0), true),
        S(quad([106, 64], [96, 104], [110, 132], 6.2), false),
        S(quad([98, 100], [64, 92], [56, 122], 5.8), false),
        S(quad([110, 132], [82, 168], [72, 176], 6.0), false),
        S(quad([110, 132], [140, 164], [148, 174], 6.0), false),
      ],
      clerical: [
        S(quad([120, 34], [108, 52], [96, 70], 6.4), false),
        S(quad([96, 70], [74, 108], [88, 146], 7.0), false),
        S(quad([104, 78], [122, 122], [148, 170], 6.8), false),
        S(swallow(line(56, 112, 102, 108, 6.4), 8, 9), false),
        S(swallow(line(102, 108, 150, 102, 6.4), 8, 10), false),
      ],
      regular: [
        S(taper(quad([118, 32], [108, 50], [94, 68], 6.0), 3.4, 6.2, 5.0), false),
        S(taper(quad([94, 68], [72, 108], [90, 150], 6.8), 5.0, 7.0, 4.2), false),
        S(taper(quad([102, 76], [120, 122], [150, 172], 6.6), 4.0, 6.8, 3.4), false),
        S(taper(line(54, 112, 102, 108, 6.2), 3.6, 6.4, 5.4), false),
        S(taper(line(102, 108, 152, 102, 6.2), 5.4, 6.4, 3.8), false),
      ],
    };
  }

  function glyphMa() {
    return {
      oracle: [
        S(poly([[50, 92, 5.2], [78, 78, 5.6], [118, 76, 5.6], [142, 88, 5.2]]), false),
        S(poly([[142, 88, 5.0], [156, 70, 4.8], [168, 62, 4.6], [158, 54, 4.4]]), false),
        S(poly([[68, 90, 4.8], [60, 124, 5.0], [66, 162, 4.8]]), false),
        S(poly([[96, 80, 4.8], [92, 122, 5.0], [98, 164, 4.8]]), false),
        S(poly([[124, 82, 4.8], [130, 122, 5.0], [124, 162, 4.8]]), false),
        S(poly([[50, 92, 4.6], [36, 78, 4.4], [42, 108, 4.2], [34, 128, 4.0]]), false),
      ],
      bronze: [
        S(quad([46, 94], [96, 68], [146, 90], 8.2), false),
        S(join(quad([146, 90], [160, 66], [170, 56], 7.2), line(170, 56, 156, 48, 6.6)), false),
        S(quad([66, 92], [58, 128], [64, 168], 7.4), false),
        S(quad([98, 78], [94, 124], [100, 170], 7.4), false),
        S(quad([128, 86], [134, 126], [128, 168], 7.4), false),
        S(quad([46, 94], [30, 76], [38, 118], 6.8), false),
      ],
      seal: [
        S(quad([50, 90], [100, 70], [148, 88], 6.2), false),
        S(quad([148, 88], [162, 64], [150, 50], 5.8), false),
        S(quad([68, 90], [62, 128], [68, 168], 6.0), false),
        S(quad([100, 78], [98, 124], [100, 170], 6.0), false),
        S(quad([130, 88], [134, 126], [128, 168], 6.0), false),
        S(quad([50, 90], [34, 78], [42, 120], 5.6), false),
      ],
      clerical: [
        S(swallow(line(48, 58, 150, 54, 6.6), 9, 11), false),
        S(join(line(150, 54, 158, 40, 6.2), line(158, 40, 142, 36, 5.8)), false),
        S(line(62, 58, 58, 150, 7.0), false),
        S(join(line(58, 150, 142, 146, 6.6), line(142, 146, 138, 168, 6.4)), false),
        S(line(100, 58, 100, 146, 7.0), false),
        S(line(132, 58, 130, 146, 7.0), false),
      ],
      regular: [
        S(taper(line(50, 52, 146, 50, 6.6), 3.8, 6.8, 5.6), false),
        S(taper(join(line(146, 50, 156, 36, 5.8), line(156, 36, 140, 32, 5.2)), 5.4, 5.8, 3.2), false),
        S(taper(line(62, 52, 58, 148, 6.8), 4.0, 7.0, 5.2), false),
        S(taper(join(line(58, 148, 140, 146, 6.4), line(140, 146, 132, 172, 6.2)), 5.2, 6.6, 3.6), false),
        S(taper(line(100, 52, 100, 146, 6.8), 4.0, 7.0, 4.4), false),
        S(taper(line(128, 52, 126, 146, 6.8), 4.0, 7.0, 4.4), false),
      ],
    };
  }

  function glyphYu() {
    return {
      oracle: [
        S(oval(100, 100, 46, 28, 5.2), true),
        S(poly([[54, 100, 5.0], [36, 78, 4.6], [38, 122, 4.6], [54, 100, 5.0]]), false),
        S(poly([[146, 100, 4.8], [168, 86, 4.4], [166, 116, 4.4]]), false),
        S(line(88, 86, 112, 86, 4.4), false),
        S(line(92, 114, 116, 114, 4.4), false),
      ],
      bronze: [
        S(oval(102, 100, 50, 32, 7.8), true),
        S(poly([[52, 100, 7.2], [30, 74, 6.6], [32, 126, 6.6], [52, 100, 7.2]]), false),
        S(poly([[152, 100, 7.0], [174, 82, 6.2], [172, 120, 6.2]]), false),
        S(line(86, 84, 118, 84, 6.4), false),
        S(line(90, 116, 120, 116, 6.4), false),
      ],
      seal: [
        S(oval(102, 100, 48, 30, 6.0), true),
        S(poly([[54, 100, 5.8], [34, 78, 5.4], [36, 124, 5.4], [54, 100, 5.8]]), false),
        S(poly([[150, 100, 5.6], [170, 86, 5.2], [168, 116, 5.2]]), false),
        S(quad([86, 86], [102, 82], [118, 86], 5.4), false),
        S(quad([90, 116], [104, 120], [120, 116], 5.4), false),
      ],
      clerical: [
        S(join(line(70, 58, 132, 56, 6.4), line(132, 56, 136, 146, 6.6), line(136, 146, 68, 148, 6.4), line(68, 148, 70, 58, 6.6)), true),
        S(poly([[70, 100, 6.2], [42, 78, 5.8], [44, 128, 5.8]]), false),
        S(poly([[136, 100, 6.0], [164, 86, 5.4], [160, 120, 5.4]]), false),
        S(swallow(line(78, 86, 124, 84, 5.8), 7.5, 9), false),
        S(swallow(line(78, 118, 124, 116, 5.8), 7.5, 9), false),
      ],
      regular: [
        S(join(taper(line(72, 56, 130, 56, 6.2), 3.6, 6.4, 6.8), taper(line(130, 56, 132, 148, 6.6), 6.8, 6.6, 4.4), taper(line(132, 148, 70, 148, 6.2), 4.4, 6.4, 4.0), taper(line(70, 148, 72, 56, 6.6), 4.0, 6.6, 3.6)), true),
        S(taper(poly([[72, 100, 6.0], [44, 76, 5.4], [46, 130, 5.4]]), 5.6, 5.8, 3.4), false),
        S(taper(poly([[132, 100, 5.8], [162, 84, 5.2], [158, 122, 5.2]]), 5.4, 5.4, 3.2), false),
        S(taper(line(80, 86, 122, 86, 5.6), 3.4, 5.8, 3.6), false),
        S(taper(line(80, 118, 122, 118, 5.6), 3.4, 5.8, 3.6), false),
      ],
    };
  }

  function glyphNiao() {
    return {
      oracle: [
        S(oval(108, 78, 22, 18, 5.0), true),
        S(poly([[128, 74, 4.8], [158, 68, 4.6], [150, 82, 4.6]]), false),
        S(poly([[96, 92, 5.2], [88, 128, 5.2], [100, 158, 5.0]]), false),
        S(poly([[100, 110, 4.8], [64, 128, 4.6]]), false),
        S(poly([[108, 128, 4.8], [132, 156, 4.6]]), false),
        S(poly([[92, 70, 4.4], [78, 52, 4.2]]), false),
      ],
      bronze: [
        S(oval(110, 76, 24, 20, 7.4), true),
        S(poly([[132, 72, 6.8], [164, 64, 6.2], [154, 84, 6.2]]), false),
        S(quad([96, 94], [86, 130], [102, 164], 7.6), false),
        S(quad([102, 112], [62, 132], [54, 140], 6.8), false),
        S(quad([110, 130], [136, 158], [142, 168], 6.8), false),
        S(quad([94, 66], [78, 46], [70, 40], 6.2), false),
      ],
      seal: [
        S(oval(110, 76, 22, 18, 6.0), true),
        S(poly([[130, 72, 5.6], [160, 66], [152, 82]], 5.4), false),
        S(quad([98, 94], [90, 130], [102, 166], 6.2), false),
        S(quad([102, 112], [64, 132], [56, 140], 5.6), false),
        S(quad([110, 130], [134, 158], [140, 168], 5.6), false),
        S(quad([96, 66], [80, 48], [72, 42], 5.4), false),
      ],
      clerical: [
        S(oval(112, 70, 20, 16, 6.4), true),
        S(line(130, 68, 162, 62, 6.0), false),
        S(line(100, 86, 96, 166, 7.0), false),
        S(swallow(line(100, 112, 58, 136, 6.2), 8, 9), false),
        S(line(108, 130, 142, 166, 6.4), false),
        S(line(100, 58, 78, 40, 5.8), false),
      ],
      regular: [
        S(oval(112, 68, 18, 15, 6.2), true),
        S(taper(line(128, 66, 162, 60, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(100, 84, 96, 168, 6.8), 4.0, 7.0, 4.2), false),
        S(taper(line(100, 110, 56, 138, 6.0), 5.8, 6.0, 3.2), false),
        S(taper(line(108, 128, 144, 168, 6.2), 5.8, 6.2, 3.4), false),
        S(taper(line(102, 56, 78, 38, 5.4), 5.0, 5.4, 3.0), false),
      ],
    };
  }

  function glyphGui() {
    return {
      oracle: [
        S(oval(100, 104, 40, 48, 5.2), true),
        S(oval(100, 48, 14, 12, 4.8), true),
        S(poly([[62, 88, 4.8], [40, 78, 4.4], [46, 104, 4.4]]), false),
        S(poly([[138, 88, 4.8], [160, 78, 4.4], [154, 104, 4.4]]), false),
        S(poly([[70, 140, 4.8], [52, 164, 4.4]]), false),
        S(poly([[130, 140, 4.8], [148, 164, 4.4]]), false),
      ],
      bronze: [
        S(oval(100, 106, 44, 50, 7.8), true),
        S(oval(100, 46, 16, 14, 7.0), true),
        S(quad([58, 90], [34, 78], [42, 110], 6.8), false),
        S(quad([142, 90], [166, 78], [158, 110], 6.8), false),
        S(quad([68, 144], [48, 170], [56, 176], 6.6), false),
        S(quad([132, 144], [152, 170], [144, 176], 6.6), false),
      ],
      seal: [
        S(oval(100, 106, 42, 48, 6.0), true),
        S(oval(100, 46, 15, 13, 5.6), true),
        S(quad([60, 90], [38, 80], [44, 108], 5.6), false),
        S(quad([140, 90], [162, 80], [156, 108], 5.6), false),
        S(quad([70, 144], [52, 170], [58, 176], 5.6), false),
        S(quad([130, 144], [148, 170], [142, 176], 5.6), false),
      ],
      clerical: [
        S(join(line(64, 62, 136, 60, 6.4), line(136, 60, 140, 150, 6.6), line(140, 150, 62, 152, 6.4), line(62, 152, 64, 62, 6.6)), true),
        S(oval(100, 44, 14, 12, 6.0), true),
        S(line(64, 92, 40, 84, 6.0), false),
        S(line(136, 92, 160, 84, 6.0), false),
        S(line(72, 152, 54, 174, 6.0), false),
        S(line(128, 152, 146, 174, 6.0), false),
      ],
      regular: [
        S(join(taper(line(66, 60, 134, 60, 6.2), 3.6, 6.4, 6.8), taper(line(134, 60, 136, 150, 6.6), 6.8, 6.6, 4.2), taper(line(136, 150, 64, 150, 6.2), 4.2, 6.4, 4.0), taper(line(64, 150, 66, 60, 6.6), 4.0, 6.6, 3.6)), true),
        S(oval(100, 42, 13, 11, 5.8), true),
        S(taper(line(66, 90, 40, 82, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(134, 90, 160, 82, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(74, 150, 54, 176, 5.8), 5.6, 5.8, 3.2), false),
        S(taper(line(126, 150, 146, 176, 5.8), 5.6, 5.8, 3.2), false),
      ],
    };
  }

  function glyphChe() {
    return {
      oracle: [
        S(oval(70, 100, 22, 22, 5.0), true),
        S(oval(130, 100, 22, 22, 5.0), true),
        S(line(70, 100, 130, 100, 5.2), false),
        S(line(100, 58, 100, 142, 5.2), false),
        S(line(100, 58, 100, 36, 4.8), false),
        S(line(78, 36, 122, 36, 4.8), false),
      ],
      bronze: [
        S(oval(68, 102, 26, 26, 7.4), true),
        S(oval(132, 102, 26, 26, 7.4), true),
        S(line(68, 102, 132, 102, 7.6), false),
        S(line(100, 54, 100, 148, 7.6), false),
        S(line(100, 54, 100, 32, 7.0), false),
        S(line(74, 32, 126, 32, 7.0), false),
      ],
      seal: [
        S(oval(70, 102, 24, 24, 6.0), true),
        S(oval(130, 102, 24, 24, 6.0), true),
        S(quad([70, 102], [100, 98], [130, 102], 6.0), false),
        S(quad([100, 54], [98, 102], [100, 150], 6.0), false),
        S(line(100, 54, 100, 34, 5.8), false),
        S(quad([76, 34], [100, 30], [124, 34], 5.8), false),
      ],
      clerical: [
        S(oval(68, 108, 22, 20, 6.4), true),
        S(oval(132, 108, 22, 20, 6.4), true),
        S(swallow(line(52, 108, 148, 106, 6.4), 8, 10), false),
        S(line(100, 48, 100, 156, 7.0), false),
        S(line(100, 48, 100, 32, 6.2), false),
        S(swallow(line(70, 32, 130, 30, 6.0), 8, 10), false),
      ],
      regular: [
        S(oval(68, 110, 20, 18, 6.2), true),
        S(oval(132, 110, 20, 18, 6.2), true),
        S(taper(line(50, 110, 150, 110, 6.2), 3.6, 6.4, 4.0), false),
        S(taper(line(100, 46, 100, 158, 6.8), 3.8, 7.0, 4.2), false),
        S(taper(line(100, 46, 100, 30, 5.8), 3.4, 6.0, 4.0), false),
        S(taper(line(72, 30, 128, 30, 5.8), 3.4, 6.0, 3.8), false),
      ],
    };
  }

  function glyphMen() {
    return {
      oracle: [
        S(poly([[62, 40, 5.2], [58, 100, 5.4], [62, 168, 5.2]]), false),
        S(poly([[138, 40, 5.2], [142, 100, 5.4], [138, 168, 5.2]]), false),
        S(line(62, 40, 138, 40, 5.2), false),
        S(line(70, 100, 96, 100, 4.6), false),
        S(line(104, 100, 130, 100, 4.6), false),
      ],
      bronze: [
        S(quad([60, 36], [54, 102], [60, 170], 8.0), false),
        S(quad([140, 36], [146, 102], [140, 170], 8.0), false),
        S(line(60, 36, 140, 36, 8.0), false),
        S(line(68, 102, 96, 102, 6.8), false),
        S(line(104, 102, 132, 102, 6.8), false),
      ],
      seal: [
        S(quad([62, 36], [56, 102], [62, 170], 6.2), false),
        S(quad([138, 36], [144, 102], [138, 170], 6.2), false),
        S(quad([62, 36], [100, 30], [138, 36], 6.2), false),
        S(quad([70, 102], [84, 98], [96, 102], 5.6), false),
        S(quad([104, 102], [116, 98], [130, 102], 5.6), false),
      ],
      clerical: [
        S(line(58, 38, 60, 170, 7.2), false),
        S(line(142, 38, 140, 170, 7.2), false),
        S(swallow(line(58, 38, 142, 36, 6.6), 9, 11), false),
        S(line(68, 104, 96, 102, 6.0), false),
        S(line(104, 104, 132, 102, 6.0), false),
      ],
      regular: [
        S(taper(line(60, 36, 60, 172, 7.0), 4.0, 7.2, 4.4), false),
        S(taper(line(140, 36, 140, 172, 7.0), 4.0, 7.2, 4.4), false),
        S(taper(line(60, 36, 140, 36, 6.6), 3.8, 6.8, 4.2), false),
        S(taper(line(70, 102, 94, 102, 5.6), 3.4, 5.8, 3.6), false),
        S(taper(line(106, 102, 130, 102, 5.6), 3.4, 5.8, 3.6), false),
      ],
    };
  }

  function glyphMuEye() {
    return {
      oracle: [
        S(oval(100, 100, 52, 28, 5.2), true),
        S(oval(100, 100, 14, 14, 5.0), true),
        S(line(48, 100, 36, 100, 4.4), false),
        S(line(152, 100, 164, 100, 4.4), false),
      ],
      bronze: [
        S(oval(100, 100, 54, 32, 7.8), true),
        S(oval(100, 100, 16, 16, 7.2), true),
        S(line(46, 100, 32, 100, 6.4), false),
        S(line(154, 100, 168, 100, 6.4), false),
      ],
      seal: [
        S(join(quad([70, 42], [64, 100], [70, 160], 6.0), quad([70, 160], [100, 168], [130, 160], 6.0), quad([130, 160], [136, 100], [130, 42], 6.0), quad([130, 42], [100, 34], [70, 42], 6.0)), true),
        S(quad([78, 100], [100, 96], [122, 100], 5.8), false),
        S(quad([78, 72], [100, 68], [122, 72], 5.6), false),
        S(quad([78, 128], [100, 132], [122, 128], 5.6), false),
      ],
      clerical: [
        S(join(line(64, 44, 136, 42, 6.4), line(136, 42, 138, 158, 6.8), line(138, 158, 62, 160, 6.4), line(62, 160, 64, 44, 6.8)), true),
        S(swallow(line(70, 100, 130, 98, 6.0), 8, 9), false),
        S(swallow(line(70, 72, 130, 70, 5.8), 7.5, 9), false),
        S(swallow(line(70, 130, 130, 128, 5.8), 7.5, 9), false),
      ],
      regular: [
        S(join(taper(line(66, 42, 134, 42, 6.2), 3.6, 6.4, 6.8), taper(line(134, 42, 134, 160, 6.8), 6.8, 6.8, 4.2), taper(line(134, 160, 66, 160, 6.2), 4.2, 6.4, 4.0), taper(line(66, 160, 66, 42, 6.8), 4.0, 6.8, 3.6)), true),
        S(taper(line(72, 100, 128, 100, 5.8), 3.4, 6.0, 3.6), false),
        S(taper(line(72, 72, 128, 72, 5.6), 3.4, 5.8, 3.6), false),
        S(taper(line(72, 130, 128, 130, 5.6), 3.4, 5.8, 3.6), false),
      ],
    };
  }

  function glyphKou() {
    return {
      oracle: [
        S(quad([64, 78], [58, 118], [72, 148], 5.4), false),
        S(quad([136, 78], [142, 118], [128, 148], 5.4), false),
        S(quad([64, 78], [100, 62], [136, 78], 5.2), false),
        S(quad([72, 148], [100, 160], [128, 148], 5.2), false),
      ],
      bronze: [
        S(quad([62, 70], [58, 120], [70, 148], 8.0), false),
        S(quad([138, 70], [142, 120], [130, 148], 8.0), false),
        S(quad([62, 70], [100, 58], [138, 70], 8.0), false),
        S(quad([70, 148], [100, 156], [130, 148], 8.0), false),
      ],
      seal: [
        S(quad([66, 62], [60, 110], [68, 150], 6.2), false),
        S(quad([134, 62], [140, 110], [132, 150], 6.2), false),
        S(quad([66, 62], [100, 54], [134, 62], 6.2), false),
        S(quad([68, 150], [100, 158], [132, 150], 6.2), false),
      ],
      clerical: [
        S(line(60, 58, 62, 150, 7.0), false),
        S(line(140, 58, 138, 150, 7.0), false),
        S(swallow(line(60, 58, 140, 56, 6.4), 9, 11), false),
        S(swallow(line(62, 150, 138, 148, 6.4), 9, 11), false),
      ],
      regular: [
        S(taper(line(62, 56, 62, 152, 6.8), 4.0, 7.0, 4.4), false),
        S(taper(line(138, 56, 138, 152, 6.8), 4.0, 7.0, 4.4), false),
        S(taper(line(62, 56, 138, 56, 6.4), 3.8, 6.6, 4.2), false),
        S(taper(line(62, 152, 138, 152, 6.4), 4.0, 6.6, 4.2), false),
      ],
    };
  }

  function glyphShou() {
    return {
      oracle: [
        S(poly([[100, 168, 5.2], [98, 120, 5.4], [100, 88, 5.2]]), false),
        S(poly([[100, 88, 5.0], [70, 48, 4.6]]), false),
        S(poly([[100, 88, 5.0], [88, 40, 4.6]]), false),
        S(poly([[100, 88, 5.0], [112, 38, 4.6]]), false),
        S(poly([[100, 88, 5.0], [136, 52, 4.6]]), false),
      ],
      bronze: [
        S(quad([100, 172], [96, 124], [100, 90], 8.0), false),
        S(quad([100, 90], [72, 56], [62, 42], 7.0), false),
        S(quad([100, 90], [88, 48], [84, 32], 7.0), false),
        S(quad([100, 90], [114, 46], [118, 30], 7.0), false),
        S(quad([100, 90], [136, 58], [148, 46], 7.0), false),
      ],
      seal: [
        S(quad([100, 172], [98, 124], [100, 92], 6.2), false),
        S(quad([100, 92], [74, 58], [64, 44], 5.8), false),
        S(quad([100, 92], [90, 50], [86, 34], 5.8), false),
        S(quad([100, 92], [112, 48], [116, 32], 5.8), false),
        S(quad([100, 92], [134, 60], [146, 48], 5.8), false),
      ],
      clerical: [
        S(line(100, 170, 100, 96, 7.2), false),
        S(line(100, 96, 62, 46, 6.4), false),
        S(line(100, 96, 84, 34, 6.4), false),
        S(line(100, 96, 116, 32, 6.4), false),
        S(line(100, 96, 148, 50, 6.4), false),
      ],
      regular: [
        S(taper(line(100, 172, 100, 94, 7.0), 4.2, 7.2, 5.0), false),
        S(taper(line(100, 94, 60, 44, 6.0), 5.8, 6.0, 3.2), false),
        S(taper(line(100, 94, 84, 32, 6.0), 5.8, 6.0, 3.2), false),
        S(taper(line(100, 94, 116, 30, 6.0), 5.8, 6.0, 3.2), false),
        S(taper(line(100, 94, 150, 48, 6.0), 5.8, 6.0, 3.2), false),
      ],
    };
  }

  function glyphZhu() {
    return {
      oracle: [
        S(line(78, 36, 74, 168, 5.0), false),
        S(line(122, 36, 126, 168, 5.0), false),
        S(poly([[78, 70, 4.6], [58, 58, 4.2], [62, 78, 4.2]]), false),
        S(poly([[122, 70, 4.6], [142, 58, 4.2], [138, 78, 4.2]]), false),
        S(poly([[76, 118, 4.6], [56, 108, 4.2]]), false),
        S(poly([[124, 118, 4.6], [144, 108, 4.2]]), false),
      ],
      bronze: [
        S(line(76, 32, 72, 172, 7.6), false),
        S(line(124, 32, 128, 172, 7.6), false),
        S(quad([76, 68], [54, 54], [58, 78], 6.6), false),
        S(quad([124, 68], [146, 54], [142, 78], 6.6), false),
        S(quad([74, 118], [52, 106], [56, 128], 6.6), false),
        S(quad([126, 118], [148, 106], [144, 128], 6.6), false),
      ],
      seal: [
        S(quad([78, 32], [74, 102], [76, 172], 6.0), false),
        S(quad([122, 32], [126, 102], [124, 172], 6.0), false),
        S(quad([78, 70], [56, 56], [60, 80], 5.6), false),
        S(quad([122, 70], [144, 56], [140, 80], 5.6), false),
        S(quad([76, 120], [54, 108], [58, 130], 5.6), false),
        S(quad([124, 120], [146, 108], [142, 130], 5.6), false),
      ],
      clerical: [
        S(line(74, 34, 72, 170, 7.0), false),
        S(line(126, 34, 128, 170, 7.0), false),
        S(swallow(line(74, 70, 52, 58, 5.8), 7.5, 9), false),
        S(swallow(line(126, 70, 148, 58, 5.8), 7.5, 9), false),
        S(line(72, 120, 50, 110, 5.8), false),
        S(line(128, 120, 150, 110, 5.8), false),
      ],
      regular: [
        S(taper(line(74, 32, 72, 172, 6.8), 3.8, 7.0, 4.2), false),
        S(taper(line(126, 32, 128, 172, 6.8), 3.8, 7.0, 4.2), false),
        S(taper(line(74, 68, 50, 54, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(126, 68, 150, 54, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(72, 118, 48, 106, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(128, 118, 152, 106, 5.6), 5.4, 5.6, 3.2), false),
      ],
    };
  }

  function glyphXiang() {
    return {
      oracle: [
        S(oval(108, 108, 36, 28, 5.2), true),
        S(poly([[78, 96, 5.0], [52, 88, 4.8], [40, 118, 4.6], [48, 150, 4.4]]), false),
        S(poly([[86, 78, 4.8], [70, 52, 4.4], [88, 48, 4.4]]), false),
        S(line(92, 134, 88, 168, 4.8), false),
        S(line(124, 134, 128, 168, 4.8), false),
        S(poly([[142, 108, 4.6], [160, 96, 4.2], [154, 120, 4.2]]), false),
      ],
      bronze: [
        S(oval(110, 108, 40, 32, 7.8), true),
        S(quad([78, 96], [48, 86], [36, 124], 7.2), false),
        S(quad([86, 76], [66, 48], [90, 42], 6.8), false),
        S(line(92, 138, 86, 172, 7.0), false),
        S(line(128, 138, 132, 172, 7.0), false),
        S(quad([148, 108], [168, 94], [160, 124], 6.4), false),
      ],
      seal: [
        S(oval(110, 108, 38, 30, 6.0), true),
        S(quad([80, 96], [50, 88], [40, 126], 5.8), false),
        S(quad([88, 76], [68, 50], [90, 44], 5.6), false),
        S(quad([94, 138], [90, 172], [86, 176], 5.8), false),
        S(quad([126, 138], [130, 172], [134, 176], 5.8), false),
        S(quad([146, 108], [164, 96], [158, 122], 5.4), false),
      ],
      clerical: [
        S(oval(112, 104, 36, 28, 6.6), true),
        S(quad([80, 94], [48, 90], [42, 132], 6.4), false),
        S(line(90, 76, 72, 46, 6.0), false),
        S(line(94, 130, 90, 172, 6.6), false),
        S(line(128, 130, 132, 172, 6.6), false),
        S(line(146, 104, 166, 96, 5.8), false),
      ],
      regular: [
        S(oval(112, 102, 34, 26, 6.4), true),
        S(taper(quad([82, 92], [48, 88], [44, 136], 6.0), 5.6, 6.2, 3.4), false),
        S(taper(line(92, 76, 70, 42, 5.6), 5.4, 5.6, 3.2), false),
        S(taper(line(96, 128, 90, 174, 6.4), 4.0, 6.6, 3.8), false),
        S(taper(line(128, 128, 134, 174, 6.4), 4.0, 6.6, 3.8), false),
        S(taper(line(144, 102, 166, 94, 5.4), 5.2, 5.4, 3.0), false),
      ],
    };
  }

  function glyphYang() {
    return {
      oracle: [
        S(poly([[70, 70, 5.0], [58, 40, 4.8], [78, 52, 4.6]]), false),
        S(poly([[130, 70, 5.0], [142, 40, 4.8], [122, 52, 4.6]]), false),
        S(oval(100, 96, 28, 22, 5.2), true),
        S(line(100, 118, 100, 168, 5.2), false),
        S(line(78, 168, 122, 168, 4.8), false),
      ],
      bronze: [
        S(quad([68, 72], [52, 36], [80, 50], 7.2), false),
        S(quad([132, 72], [148, 36], [120, 50], 7.2), false),
        S(oval(100, 98, 32, 24, 7.6), true),
        S(line(100, 122, 100, 172, 7.6), false),
        S(line(74, 172, 126, 172, 7.0), false),
      ],
      seal: [
        S(quad([70, 72], [54, 38], [80, 52], 6.0), false),
        S(quad([130, 72], [146, 38], [120, 52], 6.0), false),
        S(oval(100, 98, 30, 22, 6.0), true),
        S(quad([100, 120], [98, 146], [100, 172], 6.0), false),
        S(quad([76, 172], [100, 176], [124, 172], 5.8), false),
      ],
      clerical: [
        S(quad([70, 68], [50, 36], [82, 50], 6.6), false),
        S(quad([130, 68], [150, 36], [118, 50], 6.6), false),
        S(line(72, 88, 128, 86, 6.4), false),
        S(line(100, 86, 100, 170, 7.2), false),
        S(swallow(line(70, 170, 130, 168, 6.4), 8, 10), false),
      ],
      regular: [
        S(taper(quad([72, 66], [52, 34], [84, 48], 6.2), 3.4, 6.4, 3.6), false),
        S(taper(quad([128, 66], [148, 34], [116, 48], 6.2), 3.4, 6.4, 3.6), false),
        S(taper(line(70, 86, 130, 86, 6.2), 3.6, 6.4, 4.0), false),
        S(taper(line(100, 86, 100, 172, 7.0), 4.0, 7.2, 4.2), false),
        S(taper(line(68, 172, 132, 172, 6.2), 3.8, 6.4, 4.0), false),
      ],
    };
  }

  function glyphShang() {
    return {
      oracle: [
        S(line(56, 128, 144, 128, 5.4), false),
        S(line(100, 128, 100, 52, 5.4), false),
        S(line(78, 52, 122, 52, 5.0), false),
      ],
      bronze: [
        S(line(50, 132, 150, 132, 8.0), false),
        S(line(100, 132, 100, 48, 8.0), false),
        S(line(74, 48, 126, 48, 7.4), false),
      ],
      seal: [
        S(quad([52, 132], [100, 138], [148, 132], 6.2), false),
        S(quad([100, 132], [98, 90], [100, 48], 6.2), false),
        S(quad([76, 48], [100, 44], [124, 48], 6.0), false),
      ],
      clerical: [
        S(swallow(line(48, 134, 152, 132, 6.8), 9, 11), false),
        S(line(100, 132, 100, 50, 7.2), false),
        S(swallow(line(72, 50, 128, 48, 6.4), 8, 10), false),
      ],
      regular: [
        S(taper(line(50, 134, 150, 134, 6.6), 3.8, 6.8, 4.2), false),
        S(taper(line(100, 134, 100, 48, 7.0), 4.0, 7.2, 4.4), false),
        S(taper(line(74, 48, 126, 48, 6.2), 3.6, 6.4, 4.0), false),
      ],
    };
  }

  function glyphXia() {
    return {
      oracle: [
        S(line(56, 72, 144, 72, 5.4), false),
        S(line(100, 72, 100, 148, 5.4), false),
        S(line(78, 148, 122, 148, 5.0), false),
      ],
      bronze: [
        S(line(50, 68, 150, 68, 8.0), false),
        S(line(100, 68, 100, 152, 8.0), false),
        S(line(74, 152, 126, 152, 7.4), false),
      ],
      seal: [
        S(quad([52, 68], [100, 62], [148, 68], 6.2), false),
        S(quad([100, 68], [98, 110], [100, 152], 6.2), false),
        S(quad([76, 152], [100, 156], [124, 152], 6.0), false),
      ],
      clerical: [
        S(swallow(line(48, 66, 152, 64, 6.8), 9, 11), false),
        S(line(100, 66, 100, 150, 7.2), false),
        S(swallow(line(72, 150, 128, 148, 6.4), 8, 10), false),
      ],
      regular: [
        S(taper(line(50, 66, 150, 66, 6.6), 3.8, 6.8, 4.2), false),
        S(taper(line(100, 66, 100, 152, 7.0), 4.0, 7.2, 4.4), false),
        S(taper(line(74, 152, 126, 152, 6.2), 3.6, 6.4, 4.0), false),
      ],
    };
  }

  function mapStrokes(strokes, dx, dy, sx, sy) {
    return strokes.map((st) => S(shift(st.pts, dx, dy, sx, sy), st.closed));
  }

  function glyphMing() {
    const ri = glyphRi();
    const yue = glyphYue();
    const eras = {};
    ERA_KEYS.forEach((k) => {
      eras[k] = mapStrokes(ri[k], -42, 4, 0.52, 0.86).concat(mapStrokes(yue[k], 46, 2, 0.5, 0.9));
    });
    return eras;
  }

  function glyphXiu() {
    const ren = glyphRen();
    const mu = glyphMu();
    const eras = {};
    ERA_KEYS.forEach((k) => {
      eras[k] = mapStrokes(ren[k], -46, 6, 0.5, 0.88).concat(mapStrokes(mu[k], 44, 0, 0.52, 0.92));
    });
    return eras;
  }

  const META = [
    { char: "日", pinyin: "rì", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphRi,
      benyi: "太阳。", yinshen: "白天、一昼夜、日子、时光。",
      classics: "《说文》：日，实也。太阳之精不亏。甲骨文象日轮，中着一点或一横，以别于口。",
      radicals: ["明", "晶", "阳", "晴", "晨"], explain: "外轮廓象太阳之圆，内横象光晕或日中黑子。" },
    { char: "月", pinyin: "yuè", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphYue,
      benyi: "月亮。", yinshen: "月份、月光、阴晴。",
      classics: "《说文》：月，阙也。太阴之精。甲骨文多作缺月，内有短画。",
      radicals: ["明", "阴", "期", "朗", "朔"], explain: "缺环象月相，两短横象月中阴影。" },
    { char: "山", pinyin: "shān", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphShan,
      benyi: "地面隆起的高岭。", yinshen: "山陵、山野、巨大。",
      classics: "《说文》：山，宣也。宣气散生万物。甲骨文象三峰并峙。",
      radicals: ["峰", "岭", "岳", "仙", "岛"], explain: "中峰高耸，两侧低峰，象远山轮廓。" },
    { char: "水", pinyin: "shuǐ", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphShui,
      benyi: "河流与流水。", yinshen: "液体、水平、水族。",
      classics: "《说文》：水，准也。北方之行。甲骨文象主流与旁支水花。",
      radicals: ["江", "河", "海", "泉", "冰"], explain: "中竖象河道，两侧曲线象分流与浪花。" },
    { char: "火", pinyin: "huǒ", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphHuo,
      benyi: "燃烧的火焰。", yinshen: "火灾、火速、怒气。",
      classics: "《说文》：火，燬也。南方之行，炎而上。甲骨文象焰苗升腾。",
      radicals: ["炎", "烧", "灯", "灰", "秋"], explain: "中焰高，旁焰分张，底横象柴薪或地面。" },
    { char: "木", pinyin: "mù", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphMu,
      benyi: "树木。", yinshen: "木材、五行之一、麻木。",
      classics: "《说文》：木，冒也。冒地而生。甲骨文上象枝、下象根。",
      radicals: ["林", "森", "本", "末", "休"], explain: "竖为干，上两笔为枝，下两笔为根。" },
    { char: "人", pinyin: "rén", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphRen,
      benyi: "直立的人。", yinshen: "人类、他人、人格。",
      classics: "《说文》：人，天地之性最贵者也。甲骨文象侧立垂臂之人。",
      radicals: ["从", "众", "仁", "休", "仙"], explain: "一撇一捺象躯干与下肢，侧视人形。" },
    { char: "女", pinyin: "nǚ", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphNv,
      benyi: "女性。", yinshen: "女儿、柔婉。",
      classics: "《说文》：女，妇人也。甲骨文象屈膝交手之人。",
      radicals: ["好", "安", "姓", "姜", "妇"], explain: "早期象跪坐交臂，后演变为交叉笔画。" },
    { char: "马", pinyin: "mǎ", liushu: "象形", difficulty: "难", structure: "独体", glyph: glyphMa,
      benyi: "马畜。", yinshen: "骑乘、快速、马上。",
      classics: "《说文》：马，怒也，武也。甲骨文象马首、鬃毛与四足。",
      radicals: ["骑", "驾", "驰", "骏", "驻"], explain: "横象躯干，竖象足，左折象尾或鬃。" },
    { char: "鱼", pinyin: "yú", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphYu,
      benyi: "水中游鱼。", yinshen: "渔业、余饶（谐音）。",
      classics: "《说文》：鱼，水虫也。甲骨文象鱼首、鳞身与尾鳍。",
      radicals: ["渔", "鲜", "鲁", "鳞", "鲸"], explain: "梭形象鱼身，左尾右首，内横象鳞节。" },
    { char: "鸟", pinyin: "niǎo", liushu: "象形", difficulty: "难", structure: "独体", glyph: glyphNiao,
      benyi: "长尾飞禽。", yinshen: "鸟类总名。",
      classics: "《说文》：鸟，长尾禽总名也。甲骨文象鸟首、喙与羽身。",
      radicals: ["鸡", "鸣", "鸽", "鹤", "岛"], explain: "圆首尖喙，竖为身，斜笔象翅足。" },
    { char: "龟", pinyin: "guī", liushu: "象形", difficulty: "难", structure: "独体", glyph: glyphGui,
      benyi: "龟鳖之属。", yinshen: "龟甲、长寿、占卜。",
      classics: "《说文》：龟，旧也。外骨内肉。甲骨文象甲壳、首与足。",
      radicals: ["阄"], explain: "椭圆象甲，上圆为头，两侧为足。" },
    { char: "车", pinyin: "chē", liushu: "象形", difficulty: "难", structure: "独体", glyph: glyphChe,
      benyi: "车辆。", yinshen: "车舆、转动、牙车。",
      classics: "《说文》：车，舆轮之总名。金文多见两轮一轴一辕。",
      radicals: ["轮", "轨", "轿", "军", "阵"], explain: "两圆象轮，横为轴，竖为辕，上横为衡。" },
    { char: "门", pinyin: "mén", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphMen,
      benyi: "双扇门。", yinshen: "门户、门第、门类。",
      classics: "《说文》：门，闻也。从二户，象形。甲骨文象门框与两扇。",
      radicals: ["们", "问", "间", "闻", "闭"], explain: "左右竖为门框，上横为楣，内短横象门闩。" },
    { char: "目", pinyin: "mù", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphMuEye,
      benyi: "眼睛。", yinshen: "观看、条目、目录。",
      classics: "《说文》：目，人眼。甲骨文横置，象眼眶与瞳仁；后竖立。",
      radicals: ["看", "相", "眉", "眼", "睡"], explain: "早期横目象眼，楷书竖目保留眶与瞳的层次。" },
    { char: "口", pinyin: "kǒu", liushu: "象形", difficulty: "易", structure: "独体", glyph: glyphKou,
      benyi: "人的嘴。", yinshen: "出入之口、人口、刀口。",
      classics: "《说文》：口，人所以言食也。甲骨文象张开的嘴。",
      radicals: ["曰", "鸣", "吹", "问", "品"], explain: "方围象口形，与日字内横相区别。" },
    { char: "手", pinyin: "shǒu", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphShou,
      benyi: "人手。", yinshen: "手艺、亲手、手段。",
      classics: "《说文》：手，拳也。象形。金文象掌与五指。",
      radicals: ["掌", "拳", "拜", "看", "攀"], explain: "下竖象腕臂，上分枝象手指。" },
    { char: "竹", pinyin: "zhú", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphZhu,
      benyi: "竹子。", yinshen: "竹简、竹器。",
      classics: "《说文》：竹，冬生草也。象形。下垂者，箁箬也。",
      radicals: ["笔", "笛", "竿", "笑", "简"], explain: "两竖象竹竿，旁出短叶象竹枝下垂。" },
    { char: "象", pinyin: "xiàng", liushu: "象形", difficulty: "难", structure: "独体", glyph: glyphXiang,
      benyi: "大象。", yinshen: "形象、象征、想象。",
      classics: "《说文》：象，南越大兽。甲骨文突出长鼻与巨身。",
      radicals: ["像", "橡"], explain: "长鼻下探，圆身为躯，短竖为足。" },
    { char: "羊", pinyin: "yáng", liushu: "象形", difficulty: "中", structure: "独体", glyph: glyphYang,
      benyi: "羊。", yinshen: "吉祥（古通祥）、羊肉。",
      classics: "《说文》：羊，祥也。从羊，象头角足尾之形。甲骨文以双角为特征。",
      radicals: ["美", "群", "鲜", "祥", "姜"], explain: "上象弯曲双角，中横象面，竖象身。" },
    { char: "上", pinyin: "shàng", liushu: "指事", difficulty: "易", structure: "独体", glyph: glyphShang,
      benyi: "高处、上方。", yinshen: "上升、上级、上等。",
      classics: "《说文》：上，高也。指事。古文以短画加于长画之上。",
      radicals: ["卡"], explain: "长横为基准，其上加短画或竖，指示在上。" },
    { char: "下", pinyin: "xià", liushu: "指事", difficulty: "易", structure: "独体", glyph: glyphXia,
      benyi: "低处、下方。", yinshen: "下降、下级、下面。",
      classics: "《说文》：下，底也。指事。古文以短画加于长画之下。",
      radicals: ["卞"], explain: "长横为基准，其下加短画或竖，指示在下。" },
    { char: "明", pinyin: "míng", liushu: "会意", difficulty: "易", structure: "左右", glyph: glyphMing,
      benyi: "光明。", yinshen: "明白、明天、明智。",
      classics: "《说文》：明，照也。从月从囧。古文或从日。日月交辉为明。",
      radicals: ["盟", "萌"], explain: "左日右月，两光合照，会光明之意。" },
    { char: "休", pinyin: "xiū", liushu: "会意", difficulty: "中", structure: "左右", glyph: glyphXiu,
      benyi: "人倚树歇息。", yinshen: "休息、休止、吉庆。",
      classics: "《说文》：休，息止也。从人依木。甲骨文象人傍树而立。",
      radicals: ["庥"], explain: "左人右木，人依树木，会休憩之意。" },
  ];

  const CHAR_DB = META.map((m) => {
    const eras = alignEraStrokes(m.glyph());
    return {
      char: m.char,
      pinyin: m.pinyin,
      liushu: m.liushu,
      difficulty: m.difficulty,
      structure: m.structure,
      benyi: m.benyi,
      yinshen: m.yinshen,
      classics: m.classics,
      radicals: m.radicals,
      explain: m.explain,
      eras: eras,
    };
  });

  const resampleCache = new Map();

  function getResampledChar(rec) {
    if (resampleCache.has(rec.char)) return resampleCache.get(rec.char);
    const out = {};
    ERA_KEYS.forEach((k) => {
      out[k] = rec.eras[k].map((st) => ({
        pts: resamplePolyline(st.pts, RESAMPLE_N, st.closed),
        closed: st.closed,
        w: st.w,
      }));
    });
    resampleCache.set(rec.char, out);
    return out;
  }

  function morphTToEraFloat(morphT) {
    return clamp(morphT, 0, 1000) / 250;
  }

  function getMorphedStrokes(rec, morphT) {
    const sampled = getResampledChar(rec);
    const eraFloat = morphTToEraFloat(morphT);
    const i0 = Math.min(3, Math.floor(eraFloat));
    const i1 = Math.min(4, i0 + 1);
    const t = eraFloat >= 4 ? 0 : eraFloat - i0;
    const a = sampled[ERA_KEYS[i0]];
    const b = sampled[ERA_KEYS[i1]];
    const strokes = [];
    for (let s = 0; s < a.length; s++) {
      const pa = a[s].pts;
      const pb = b[s].pts;
      const pts = [];
      for (let k = 0; k < RESAMPLE_N; k++) {
        pts.push([
          lerp(pa[k][0], pb[k][0], t),
          lerp(pa[k][1], pb[k][1], t),
          lerp(pa[k][2], pb[k][2], t),
        ]);
      }
      strokes.push({
        pts: pts,
        closed: t < 0.5 ? a[s].closed : b[s].closed,
        w: lerp(a[s].w, b[s].w, t),
      });
    }
    return { strokes: strokes, eraFloat: eraFloat, i0: i0, i1: i1, t: t };
  }

  function normals(pts, closed) {
    const n = pts.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let tx = next[0] - prev[0];
      let ty = next[1] - prev[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      out.push([-ty, tx]);
    }
    return out;
  }

  function buildRibbonPath(pts, eraFloat, closed, fallbackW) {
    if (!pts || pts.length < 2) return "";
    const ns = normals(pts, closed);
    const left = [];
    const right = [];
    for (let i = 0; i < pts.length; i++) {
      const w = Math.max(0.15, (pts[i][2] == null ? fallbackW || 6 : pts[i][2]) * 0.5);
      left.push([pts[i][0] + ns[i][0] * w, pts[i][1] + ns[i][1] * w]);
      right.push([pts[i][0] - ns[i][0] * w, pts[i][1] - ns[i][1] * w]);
    }
    let d = "M" + left[0][0].toFixed(2) + " " + left[0][1].toFixed(2);
    for (let i = 1; i < left.length; i++) d += " L" + left[i][0].toFixed(2) + " " + left[i][1].toFixed(2);
    if (closed) {
      d += " Z M" + right[0][0].toFixed(2) + " " + right[0][1].toFixed(2);
      for (let i = 1; i < right.length; i++) d += " L" + right[i][0].toFixed(2) + " " + right[i][1].toFixed(2);
      d += " Z";
    } else {
      for (let i = right.length - 1; i >= 0; i--) d += " L" + right[i][0].toFixed(2) + " " + right[i][1].toFixed(2);
      d += " Z";
    }
    return d;
  }

  function eraKeyFromMorphT(morphT) {
    const f = morphTToEraFloat(morphT);
    return ERA_KEYS[clamp(Math.round(f), 0, 4)];
  }

  function findChar(ch) {
    return CHAR_DB.find((c) => c.char === ch) || CHAR_DB[0];
  }

  function getStrokeGuide(rec) {
    const sampled = getResampledChar(rec);
    return sampled.regular.map((st, idx) => ({
      index: idx,
      pts: st.pts.map((p) => [p[0], p[1]]),
      closed: st.closed,
    }));
  }

  const api = {
    RESAMPLE_N,
    ERA_KEYS,
    ERAS,
    CHAR_DB,
    clamp,
    lerp,
    polyLength,
    resamplePolyline,
    getResampledChar,
    getMorphedStrokes,
    buildRibbonPath,
    morphTToEraFloat,
    eraKeyFromMorphT,
    findChar,
    getStrokeGuide,
  };

  root.__HANZI_ENGINE_EXPORT__ = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
