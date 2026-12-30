/* ChromaVFX core: state, math, canvas helpers */
(function (global) {
  "use strict";

  const W = 960;
  const H = 540;
  const EXPORT_W = 1920;
  const EXPORT_H = 1080;

  const KEY_GREEN = [46, 184, 72];
  const KEY_BLUE = [28, 72, 196];

  const FG_META = {
    astronaut: { name: "宇航员", key: KEY_GREEN, screen: "green" },
    hologram: { name: "全息主播", key: KEY_GREEN, screen: "green" },
    bluesphere: { name: "蓝幕发丝球", key: KEY_BLUE, screen: "blue" },
    media: { name: "外部素材", key: KEY_GREEN, screen: "green" },
  };

  const BG_META = {
    mars: { name: "火星基地" },
    studio: { name: "科技演播室" },
    cyber: { name: "赛博雨夜" },
    station: { name: "空间站舷窗" },
  };

  const PRESETS = {
    studio: {
      similarity: 0.20, smoothness: 0.10, choke: 0.4, spill: 0.82, lightWrap: 0.34,
      temp: 0.04, bright: 0.02, sat: 1.04, parallax: 0.18,
    },
    hair: {
      similarity: 0.14, smoothness: 0.22, choke: -0.6, spill: 0.70, lightWrap: 0.48,
      temp: 0.0, bright: 0.0, sat: 1.0, parallax: 0.22,
    },
    blue: {
      similarity: 0.18, smoothness: 0.14, choke: 0.2, spill: 0.86, lightWrap: 0.52,
      temp: -0.12, bright: -0.02, sat: 0.96, parallax: 0.30,
    },
  };

  const state = {
    ready: false,
    fgId: "astronaut",
    bgId: "cyber",
    sourceMode: "builtin",
    keyColor: KEY_GREEN.slice(),
    similarity: 0.22,
    smoothness: 0.12,
    choke: 0,
    spill: 0.88,
    lightWrap: 0.42,
    temp: 0,
    bright: 0,
    sat: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    parallax: 0.28,
    particle: "none",
    view: "final",
    split: 0.5,
    eyedropper: false,
    time: 0,
    fps: 0,
    engine: "webgl",
    matteCoverage: 0,
    exporting: false,
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y) {
    let v = 0, a = 0.5, f = 1;
    for (let i = 0; i < 5; i++) {
      v += a * noise2(x * f, y * f);
      a *= 0.5;
      f *= 2.03;
    }
    return v;
  }

  function rgbToYCbCr(r, g, b) {
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 0.564 * (b - y);
    const cr = 0.713 * (r - y);
    return [y, cb, cr];
  }

  function chromaDist(r, g, b, key) {
    const a = rgbToYCbCr(r, g, b);
    const k = rgbToYCbCr(key[0] / 255, key[1] / 255, key[2] / 255);
    const dc = Math.hypot(a[1] - k[1], a[2] - k[2]);
    const dr = Math.hypot(r - key[0] / 255, g - key[1] / 255, b - key[2] / 255);
    return dc * 0.72 + dr * 0.28;
  }

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function $(id) { return document.getElementById(id); }

  function setActive(selector, attr, value) {
    document.querySelectorAll(selector).forEach((el) => {
      el.classList.toggle("active", el.getAttribute(attr) === value);
    });
  }

  global.CVFX = {
    W, H, EXPORT_W, EXPORT_H,
    KEY_GREEN, KEY_BLUE, FG_META, BG_META, PRESETS, state,
    clamp, lerp, smoothstep, hash2, noise2, fbm,
    rgbToYCbCr, chromaDist, makeCanvas, $, setActive,
    FG_DRAWERS: {},
    BG_DRAWERS: {},
    PARTICLE: null,
  };
})(window);
