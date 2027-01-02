/* CineGrade color math: LGG wheels, monotone curves, primary grade, .cube LUT */
(function (global) {
  "use strict";

  const PRESET_IDS = ["teal", "wong", "nolan", "kodak", "cyber", "silver"];

  function clamp(x, a, b) {
    a = a == null ? 0 : a;
    b = b == null ? 1 : b;
    return x < a ? a : x > b ? b : x;
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function luma709(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function hsv2rgb(h, s, v) {
    h = ((h % 1) + 1) % 1;
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    switch (i % 6) {
      case 0: return { r: v, g: t, b: p };
      case 1: return { r: q, g: v, b: p };
      case 2: return { r: p, g: v, b: t };
      case 3: return { r: p, g: q, b: v };
      case 4: return { r: t, g: p, b: v };
      default: return { r: v, g: p, b: q };
    }
  }

  function wheelToOffset(x, y, amount) {
    const rad = Math.min(1, Math.hypot(x, y));
    if (rad < 1e-6) return { r: 0, g: 0, b: 0 };
    let h = Math.atan2(y, x) / (Math.PI * 2);
    if (h < 0) h += 1;
    const c = hsv2rgb(h, 1, 1);
    const k = rad * amount;
    return {
      r: (c.r - 1 / 3) * 3 * k,
      g: (c.g - 1 / 3) * 3 * k,
      b: (c.b - 1 / 3) * 3 * k
    };
  }

  function defaultCurve() {
    return [{ x: 0, y: 0 }, { x: 1, y: 1 }];
  }

  function defaultGrade() {
    return {
      exposure: 0,
      contrast: 0,
      highlights: 0,
      shadows: 0,
      temperature: 0,
      tint: 0,
      saturation: 0,
      vibrance: 0,
      vignette: 0,
      grain: 0.08,
      letterbox: false,
      lift: { x: 0, y: 0, m: 0 },
      gamma: { x: 0, y: 0, m: 0 },
      gain: { x: 0, y: 0, m: 0 },
      curves: {
        master: defaultCurve(),
        r: defaultCurve(),
        g: defaultCurve(),
        b: defaultCurve()
      },
      preset: null
    };
  }

  function cloneGrade(g) {
    return JSON.parse(JSON.stringify(g));
  }

  function sortCurve(pts) {
    const out = pts.map(function (p) {
      return { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) };
    }).sort(function (a, b) { return a.x - b.x; });
    if (!out.length) return defaultCurve();
    out[0].x = 0;
    out[out.length - 1].x = 1;
    const cleaned = [out[0]];
    for (let i = 1; i < out.length; i++) {
      if (out[i].x - cleaned[cleaned.length - 1].x < 1e-4) {
        cleaned[cleaned.length - 1] = out[i];
      } else {
        cleaned.push(out[i]);
      }
    }
    cleaned[0].x = 0;
    cleaned[cleaned.length - 1].x = 1;
    return cleaned;
  }

  /* Fritsch–Carlson monotone cubic spline, sampled to 256 LUT entries. */
  function buildCurveLUT(points) {
    const pts = sortCurve(points && points.length ? points : defaultCurve());
    const n = pts.length;
    const lut = new Float32Array(256);
    if (n === 2 && pts[0].y === 0 && pts[1].y === 1) {
      for (let i = 0; i < 256; i++) lut[i] = i / 255;
      return lut;
    }
    const dx = [];
    const dy = [];
    const m = [];
    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(1e-6, pts[i + 1].x - pts[i].x);
      dy[i] = pts[i + 1].y - pts[i].y;
      m[i] = dy[i] / dx[i];
    }
    const t = new Array(n);
    t[0] = m[0];
    t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) t[i] = 0;
      else t[i] = (m[i - 1] + m[i]) * 0.5;
    }
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(m[i]) < 1e-8) {
        t[i] = 0;
        t[i + 1] = 0;
      } else {
        const a = t[i] / m[i];
        const b = t[i + 1] / m[i];
        const s = a * a + b * b;
        if (s > 9) {
          const tau = 3 / Math.sqrt(s);
          t[i] = tau * a * m[i];
          t[i + 1] = tau * b * m[i];
        }
      }
    }
    function evalAt(x) {
      if (x <= pts[0].x) return pts[0].y;
      if (x >= pts[n - 1].x) return pts[n - 1].y;
      let i = 0;
      while (i < n - 2 && x > pts[i + 1].x) i++;
      const h = dx[i];
      const s = (x - pts[i].x) / h;
      const s2 = s * s;
      const s3 = s2 * s;
      const h00 = 2 * s3 - 3 * s2 + 1;
      const h10 = s3 - 2 * s2 + s;
      const h01 = -2 * s3 + 3 * s2;
      const h11 = s3 - s2;
      return h00 * pts[i].y + h10 * h * t[i] + h01 * pts[i + 1].y + h11 * h * t[i + 1];
    }
    for (let i = 0; i < 256; i++) lut[i] = clamp(evalAt(i / 255), 0, 1);
    return lut;
  }

  function sampleLUT(lut, x) {
    const t = clamp(x, 0, 1) * 255;
    const i = t | 0;
    const f = t - i;
    const a = lut[i];
    const b = lut[Math.min(255, i + 1)];
    return a + (b - a) * f;
  }

  function buildAllLUTs(grade) {
    return {
      master: buildCurveLUT(grade.curves.master),
      r: buildCurveLUT(grade.curves.r),
      g: buildCurveLUT(grade.curves.g),
      b: buildCurveLUT(grade.curves.b)
    };
  }

  function resolvedWheels(grade) {
    const Lo = wheelToOffset(grade.lift.x, grade.lift.y, 0.28);
    const Go = wheelToOffset(grade.gamma.x, grade.gamma.y, 0.32);
    const No = wheelToOffset(grade.gain.x, grade.gain.y, 0.30);
    return {
      lift: {
        r: grade.lift.m * 0.35 + Lo.r,
        g: grade.lift.m * 0.35 + Lo.g,
        b: grade.lift.m * 0.35 + Lo.b
      },
      gamma: {
        r: Math.max(0.15, 1 + grade.gamma.m * 0.85 + Go.r),
        g: Math.max(0.15, 1 + grade.gamma.m * 0.85 + Go.g),
        b: Math.max(0.15, 1 + grade.gamma.m * 0.85 + Go.b)
      },
      gain: {
        r: Math.max(0.05, 1 + grade.gain.m * 0.75 + No.r),
        g: Math.max(0.05, 1 + grade.gain.m * 0.75 + No.g),
        b: Math.max(0.05, 1 + grade.gain.m * 0.75 + No.b)
      }
    };
  }

  function applyLGG(v, lift, gamma, gain) {
    v = v * gain + lift;
    v = Math.pow(Math.max(v, 0), 1 / gamma);
    return v;
  }

  function gradeRGB(r, g, b, grade, luts, wheels) {
    const w = wheels || resolvedWheels(grade);
    const lut = luts || buildAllLUTs(grade);

    const exp = Math.pow(2, grade.exposure);
    r *= exp; g *= exp; b *= exp;

    r += grade.temperature * 0.14;
    b -= grade.temperature * 0.14;
    g -= grade.tint * 0.12;
    r += grade.tint * 0.06;
    b += grade.tint * 0.06;

    r = applyLGG(r, w.lift.r, w.gamma.r, w.gain.r);
    g = applyLGG(g, w.lift.g, w.gamma.g, w.gain.g);
    b = applyLGG(b, w.lift.b, w.gamma.b, w.gain.b);

    const c = 1 + grade.contrast;
    r = (r - 0.5) * c + 0.5;
    g = (g - 0.5) * c + 0.5;
    b = (b - 0.5) * c + 0.5;

    let y = luma709(r, g, b);
    const sh = grade.shadows * (1 - smoothstep(0.0, 0.55, y)) * 0.42;
    const hi = grade.highlights * smoothstep(0.45, 1.05, y) * 0.42;
    r += sh + hi; g += sh + hi; b += sh + hi;

    r = sampleLUT(lut.master, r);
    g = sampleLUT(lut.master, g);
    b = sampleLUT(lut.master, b);
    r = sampleLUT(lut.r, r);
    g = sampleLUT(lut.g, g);
    b = sampleLUT(lut.b, b);

    y = luma709(r, g, b);
    const sat = 1 + grade.saturation;
    r = y + (r - y) * sat;
    g = y + (g - y) * sat;
    b = y + (b - y) * sat;

    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const chroma = mx - mn;
    const vib = grade.vibrance * (1 - clamp(chroma, 0, 1));
    r = y + (r - y) * (1 + vib);
    g = y + (g - y) * (1 + vib);
    b = y + (b - y) * (1 + vib);

    return {
      r: clamp(r, 0, 1),
      g: clamp(g, 0, 1),
      b: clamp(b, 0, 1)
    };
  }

  function hash21(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function applySpatial(r, g, b, u, v, grade, time) {
    if (grade.vignette > 0) {
      const dx = (u - 0.5) * 1.15;
      const dy = (v - 0.5) * 1.35;
      const d = Math.sqrt(dx * dx + dy * dy);
      const vig = 1 - grade.vignette * Math.pow(clamp(d, 0, 1.4) / 1.05, 1.55);
      r *= vig; g *= vig; b *= vig;
    }
    if (grade.grain > 0) {
      const n = hash21(u * 913.7 + time * 17.3, v * 751.9 - time * 9.1) - 0.5;
      const n2 = hash21(u * 401.3 - time * 5.7, v * 277.1 + time * 13.9) - 0.5;
      const amt = grade.grain * 0.16;
      r += n * amt; g += n2 * amt; b += (n * 0.6 + n2 * 0.4) * amt;
    }
    if (grade.letterbox) {
      const visible = (16 / 9) / 2.39;
      const bar = (1 - visible) * 0.5;
      if (v < bar || v > 1 - bar) {
        r = 0; g = 0; b = 0;
      }
    }
    return { r: clamp(r, 0, 1), g: clamp(g, 0, 1), b: clamp(b, 0, 1) };
  }

  function gradePixel(r, g, b, grade, u, v, time, luts, wheels) {
    const c = gradeRGB(r, g, b, grade, luts, wheels);
    if (u == null) return c;
    return applySpatial(c.r, c.g, c.b, u, v, grade, time || 0);
  }

  function sCurve(amount) {
    const a = clamp(amount, -0.45, 0.45);
    return [
      { x: 0, y: 0 },
      { x: 0.25, y: clamp(0.25 - a * 0.55, 0, 1) },
      { x: 0.5, y: 0.5 },
      { x: 0.75, y: clamp(0.75 + a * 0.55, 0, 1) },
      { x: 1, y: 1 }
    ];
  }

  function fadeBlack(liftY) {
    return [
      { x: 0, y: clamp(liftY, 0, 0.35) },
      { x: 0.35, y: 0.35 },
      { x: 1, y: 1 }
    ];
  }

  const PRESETS = {
    teal: {
      name: "好莱坞青橙",
      grade: {
        exposure: 0.08, contrast: 0.22, highlights: -0.12, shadows: 0.06,
        temperature: 0.10, tint: -0.04, saturation: 0.12, vibrance: 0.18,
        vignette: 0.28, grain: 0.10, letterbox: true,
        lift: { x: -0.42, y: -0.18, m: -0.04 },
        gamma: { x: 0.10, y: 0.06, m: 0.02 },
        gain: { x: 0.46, y: 0.16, m: 0.06 },
        curves: { master: sCurve(0.22), r: defaultCurve(), g: defaultCurve(), b: defaultCurve() }
      }
    },
    wong: {
      name: "王家卫复古港风",
      grade: {
        exposure: -0.06, contrast: 0.18, highlights: -0.18, shadows: 0.10,
        temperature: 0.22, tint: -0.28, saturation: 0.20, vibrance: 0.08,
        vignette: 0.34, grain: 0.22, letterbox: true,
        lift: { x: -0.22, y: 0.38, m: 0.06 },
        gamma: { x: 0.18, y: 0.12, m: -0.04 },
        gain: { x: 0.28, y: -0.10, m: 0.02 },
        curves: { master: fadeBlack(0.06), r: [{ x: 0, y: 0.02 }, { x: 0.5, y: 0.54 }, { x: 1, y: 1 }], g: defaultCurve(), b: [{ x: 0, y: 0.04 }, { x: 0.55, y: 0.48 }, { x: 1, y: 0.92 }] }
      }
    },
    nolan: {
      name: "诺兰冷峻钢蓝",
      grade: {
        exposure: -0.10, contrast: 0.32, highlights: -0.22, shadows: -0.08,
        temperature: -0.38, tint: 0.04, saturation: -0.22, vibrance: -0.06,
        vignette: 0.30, grain: 0.12, letterbox: true,
        lift: { x: -0.28, y: -0.22, m: -0.08 },
        gamma: { x: -0.12, y: -0.08, m: -0.06 },
        gain: { x: -0.18, y: -0.10, m: 0.04 },
        curves: { master: sCurve(0.30), r: defaultCurve(), g: defaultCurve(), b: [{ x: 0, y: 0 }, { x: 0.5, y: 0.54 }, { x: 1, y: 1 }] }
      }
    },
    kodak: {
      name: "柯达 2383 胶片",
      grade: {
        exposure: 0.04, contrast: 0.16, highlights: -0.16, shadows: 0.04,
        temperature: 0.12, tint: 0.06, saturation: 0.06, vibrance: 0.10,
        vignette: 0.22, grain: 0.26, letterbox: true,
        lift: { x: -0.16, y: -0.08, m: 0.03 },
        gamma: { x: 0.08, y: 0.04, m: 0.00 },
        gain: { x: 0.22, y: 0.10, m: 0.02 },
        curves: {
          master: [{ x: 0, y: 0.035 }, { x: 0.22, y: 0.18 }, { x: 0.5, y: 0.50 }, { x: 0.78, y: 0.84 }, { x: 1, y: 0.97 }],
          r: [{ x: 0, y: 0.02 }, { x: 0.5, y: 0.52 }, { x: 1, y: 1 }],
          g: defaultCurve(),
          b: [{ x: 0, y: 0.03 }, { x: 0.5, y: 0.47 }, { x: 1, y: 0.94 }]
        }
      }
    },
    cyber: {
      name: "赛博霓虹洋红",
      grade: {
        exposure: 0.06, contrast: 0.26, highlights: 0.08, shadows: -0.04,
        temperature: -0.16, tint: 0.42, saturation: 0.28, vibrance: 0.22,
        vignette: 0.36, grain: 0.14, letterbox: true,
        lift: { x: -0.20, y: -0.36, m: -0.05 },
        gamma: { x: 0.22, y: -0.18, m: 0.02 },
        gain: { x: 0.18, y: -0.40, m: 0.08 },
        curves: { master: sCurve(0.24), r: [{ x: 0, y: 0 }, { x: 0.5, y: 0.53 }, { x: 1, y: 1 }], g: defaultCurve(), b: [{ x: 0, y: 0.02 }, { x: 0.5, y: 0.52 }, { x: 1, y: 1 }] }
      }
    },
    silver: {
      name: "高反差黑白银盐",
      grade: {
        exposure: 0.02, contrast: 0.40, highlights: -0.10, shadows: -0.12,
        temperature: -0.04, tint: 0.00, saturation: -1.00, vibrance: -1.00,
        vignette: 0.32, grain: 0.30, letterbox: true,
        lift: { x: 0, y: 0, m: -0.04 },
        gamma: { x: 0, y: 0, m: -0.04 },
        gain: { x: 0, y: 0, m: 0.08 },
        curves: { master: sCurve(0.36), r: defaultCurve(), g: defaultCurve(), b: defaultCurve() }
      }
    }
  };

  function applyPreset(grade, id) {
    const p = PRESETS[id];
    if (!p) return grade;
    const next = defaultGrade();
    const src = p.grade;
    Object.keys(src).forEach(function (k) {
      next[k] = typeof src[k] === "object" ? JSON.parse(JSON.stringify(src[k])) : src[k];
    });
    next.preset = id;
    return next;
  }

  function generateCube(grade, size) {
    size = size === 33 ? 33 : 17;
    const luts = buildAllLUTs(grade);
    const wheels = resolvedWheels(grade);
    const lines = [];
    lines.push('TITLE "CineGrade Studio"');
    lines.push("LUT_3D_SIZE " + size);
    lines.push("DOMAIN_MIN 0.0 0.0 0.0");
    lines.push("DOMAIN_MAX 1.0 1.0 1.0");
    const denom = size - 1;
    for (let bi = 0; bi < size; bi++) {
      for (let gi = 0; gi < size; gi++) {
        for (let ri = 0; ri < size; ri++) {
          const c = gradeRGB(ri / denom, gi / denom, bi / denom, grade, luts, wheels);
          lines.push(c.r.toFixed(6) + " " + c.g.toFixed(6) + " " + c.b.toFixed(6));
        }
      }
    }
    return lines.join("\n") + "\n";
  }

  function packCurveTexture(luts) {
    const data = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      data[i * 4 + 0] = Math.round(luts.r[i] * 255);
      data[i * 4 + 1] = Math.round(luts.g[i] * 255);
      data[i * 4 + 2] = Math.round(luts.b[i] * 255);
      data[i * 4 + 3] = Math.round(luts.master[i] * 255);
    }
    return data;
  }

  global.CineMath = {
    clamp: clamp,
    lerp: lerp,
    luma709: luma709,
    hsv2rgb: hsv2rgb,
    defaultGrade: defaultGrade,
    cloneGrade: cloneGrade,
    defaultCurve: defaultCurve,
    sortCurve: sortCurve,
    buildCurveLUT: buildCurveLUT,
    buildAllLUTs: buildAllLUTs,
    sampleLUT: sampleLUT,
    resolvedWheels: resolvedWheels,
    gradeRGB: gradeRGB,
    gradePixel: gradePixel,
    applySpatial: applySpatial,
    applyPreset: applyPreset,
    generateCube: generateCube,
    packCurveTexture: packCurveTexture,
    PRESETS: PRESETS,
    PRESET_IDS: PRESET_IDS
  };
})(window);
