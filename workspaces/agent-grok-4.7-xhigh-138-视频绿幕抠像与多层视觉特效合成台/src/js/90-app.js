/* Main loop and public ChromaVFX API */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const { state, $, W, H, FG_META, PRESETS, clamp } = CVFX;

  const fgCanvas = $("fgCanvas");
  const bgCanvas = $("bgCanvas");
  const viewCanvas = $("viewCanvas");
  const fgCtx = fgCanvas.getContext("2d", { willReadFrequently: true });
  const bgCtx = bgCanvas.getContext("2d", { willReadFrequently: true });
  let lastTs = 0;
  let fpsCount = 0;
  let fpsLast = 0;

  function drawForeground(t) {
    if (state.sourceMode === "file" || state.sourceMode === "camera") {
      CVFX.Export.drawMediaTo(fgCtx, W, H);
      return;
    }
    const drawer = CVFX.FG_DRAWERS[state.fgId] || CVFX.FG_DRAWERS.astronaut;
    if (drawer) drawer(fgCtx, W, H, t);
    else {
      fgCtx.fillStyle = "#2eb848";
      fgCtx.fillRect(0, 0, W, H);
    }
  }

  function drawBackground(t) {
    const drawer = CVFX.BG_DRAWERS[state.bgId] || CVFX.BG_DRAWERS.cyber;
    if (drawer) drawer(bgCtx, W, H, t);
    else {
      bgCtx.fillStyle = "#101820";
      bgCtx.fillRect(0, 0, W, H);
    }
  }

  const App = {
    renderFrame(t) {
      drawForeground(t);
      drawBackground(t);
      CVFX.Keyer.render(fgCanvas, bgCanvas, t);
      if (CVFX.PARTICLE && state.particle !== "none" && state.view === "final") {
        CVFX.PARTICLE.step(state.particle, 1 / 60, t, W, H);
        CVFX.PARTICLE.draw(viewCanvas.getContext("2d"), state.particle, W, H, t);
      }
    },

    setForeground(id) {
      if (id !== "media") {
        if (state.sourceMode !== "builtin") CVFX.Export.stopCamera();
        state.sourceMode = "builtin";
      }
      state.fgId = id;
      const meta = FG_META[id];
      if (meta && id !== "media") state.keyColor = meta.key.slice();
      if (id === "bluesphere") this.applyPreset("blue");
      CVFX.UI.syncFromState();
    },

    setBackground(id) {
      state.bgId = id;
      CVFX.UI.syncFromState();
    },

    setParticle(kind) {
      state.particle = kind;
      if (CVFX.PARTICLE) CVFX.PARTICLE.reset(kind, W, H);
      CVFX.UI.syncFromState();
    },

    setView(view) {
      state.view = view;
      CVFX.UI.syncFromState();
    },

    setParam(key, value) {
      if (!(key in state)) return;
      state[key] = value;
      CVFX.UI.syncFromState();
    },

    getParam(key) { return state[key]; },

    setKeyColor(rgb) {
      state.keyColor = rgb.map((v) => clamp(Math.round(v), 0, 255));
      CVFX.UI.syncFromState();
    },

    pickKeyAt(nx, ny) {
      const prev = state.view;
      state.view = "final";
      const x = clamp(Math.round(nx * (W - 1)), 0, W - 1);
      const y = clamp(Math.round(ny * (H - 1)), 0, H - 1);
      const p = fgCtx.getImageData(x, y, 1, 1).data;
      this.setKeyColor([p[0], p[1], p[2]]);
      state.view = prev;
    },

    applyPreset(name) {
      const p = PRESETS[name];
      if (!p) return;
      Object.assign(state, p);
      if (name === "blue") state.keyColor = CVFX.KEY_BLUE.slice();
      if (name === "studio" || name === "hair") {
        if (state.fgId !== "bluesphere") state.keyColor = CVFX.KEY_GREEN.slice();
      }
      CVFX.UI.syncFromState();
      document.querySelectorAll("[data-preset]").forEach((el) => {
        el.classList.toggle("active", el.getAttribute("data-preset") === name);
      });
    },

    autoRecommend() {
      const img = fgCtx.getImageData(0, 0, W, H).data;
      let r = 0, g = 0, b = 0, n = 0;
      const samples = [[8, 8], [W - 9, 8], [8, H - 9], [W - 9, H - 9], [W / 2, 8], [8, H / 2]];
      samples.forEach(([x, y]) => {
        const i = ((y | 0) * W + (x | 0)) * 4;
        r += img[i]; g += img[i + 1]; b += img[i + 2]; n++;
      });
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
      this.setKeyColor([r, g, b]);
      const greenish = g > r + 20 && g > b + 10;
      const bluish = b > r + 20 && b > g + 10;
      if (state.fgId === "bluesphere" || bluish) this.applyPreset("blue");
      else if (state.fgId === "hologram") this.applyPreset("hair");
      else this.applyPreset(greenish ? "studio" : "hair");
      this.setKeyColor([r, g, b]);
      $("stExport").textContent = `已根据幕布采样推荐参数 RGB ${r},${g},${b}`;
    },

    matchBackground() {
      const bg = bgCtx.getImageData(0, 0, W, H).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < bg.length; i += 64) {
        r += bg[i]; g += bg[i + 1]; b += bg[i + 2]; n++;
      }
      r /= n; g /= n; b /= n;
      state.temp = clamp((r - b) / 255, -1, 1);
      state.bright = clamp(((r + g + b) / 3 - 110) / 255, -0.4, 0.4);
      state.sat = clamp(0.9 + Math.abs(r - b) / 400, 0.7, 1.3);
      CVFX.UI.syncFromState();
      $("stExport").textContent = "已按背景平均色匹配前景色温与亮度";
    },

    sampleCanvas(ctx, nx, ny) {
      const x = clamp(Math.round(nx * (W - 1)), 0, W - 1);
      const y = clamp(Math.round(ny * (H - 1)), 0, H - 1);
      const p = ctx.getImageData(x, y, 1, 1).data;
      return [p[0], p[1], p[2], p[3]];
    },

    analyzeFrame() {
      this.renderFrame(state.time);
      CVFX.Keyer.coverageTick = 0;
      CVFX.Keyer.updateCoverage();
      const corners = [[0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]];
      const fgCorners = corners.map(([x, y]) => this.sampleCanvas(fgCtx, x, y));
      const compCorners = corners.map(([x, y]) => CVFX.Keyer.sampleComp(x, y));
      const centerFg = this.sampleCanvas(fgCtx, 0.5, 0.55);
      const centerComp = CVFX.Keyer.sampleComp(0.5, 0.55);
      const matteCenter = CVFX.Keyer.sampleMatte(0.5, 0.38);
      const matteCorner = CVFX.Keyer.sampleMatte(0.05, 0.05);
      return {
        fgCorners, compCorners, centerFg, centerComp, matteCenter, matteCorner,
        coverage: state.matteCoverage, fps: state.fps, engine: state.engine,
        keyColor: state.keyColor.slice(), view: state.view, fgId: state.fgId, bgId: state.bgId,
      };
    },

    loadMediaFile(file) { CVFX.Export.loadMediaFile(file); },
    startCamera() { return CVFX.Export.startCamera(); },
    stopCamera() { CVFX.Export.stopCamera(); },
    exportPNG() { CVFX.Export.exportPNG(); },
    exportWebM() { CVFX.Export.exportWebM(); },

    loop(ts) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      state.time += dt;
      this.renderFrame(state.time);
      fpsCount++;
      if (ts - fpsLast >= 400) {
        state.fps = (fpsCount * 1000) / (ts - fpsLast);
        fpsCount = 0;
        fpsLast = ts;
        CVFX.UI.tickHud();
      }
      requestAnimationFrame((n) => this.loop(n));
    },

    boot() {
      CVFX.Keyer.init(viewCanvas);
      CVFX.UI.init();
      if (CVFX.PARTICLE) CVFX.PARTICLE.reset("none", W, H);
      this.renderFrame(0);
      state.ready = true;
      fpsLast = performance.now();
      requestAnimationFrame((n) => this.loop(n));
    },
  };

  CVFX.App = App;

  global.ChromaVFX = {
    get state() { return state; },
    get ready() { return state.ready; },
    setForeground: (id) => App.setForeground(id),
    setBackground: (id) => App.setBackground(id),
    setKeyColor: (rgb) => App.setKeyColor(rgb),
    pickKeyAt: (x, y) => App.pickKeyAt(x, y),
    setParam: (k, v) => App.setParam(k, v),
    getParam: (k) => App.getParam(k),
    applyPreset: (n) => App.applyPreset(n),
    autoRecommend: () => App.autoRecommend(),
    matchBackground: () => App.matchBackground(),
    setView: (v) => App.setView(v),
    setParticle: (k) => App.setParticle(k),
    setTransform: (x, y, s) => { state.offsetX = x; state.offsetY = y; if (s) state.scale = s; },
    sampleFg: (x, y) => App.sampleCanvas(fgCtx, x, y),
    sampleBg: (x, y) => App.sampleCanvas(bgCtx, x, y),
    sampleComp: (x, y) => CVFX.Keyer.sampleComp(x, y),
    sampleMatte: (x, y) => CVFX.Keyer.sampleMatte(x, y),
    sampleKeyed: (x, y) => CVFX.Keyer.sampleKeyed(x, y),
    analyzeFrame: () => App.analyzeFrame(),
    renderFrame: (t) => App.renderFrame(t == null ? state.time : t),
    exportPNG: () => App.exportPNG(),
    exportWebM: () => App.exportWebM(),
    getFPS: () => state.fps,
    listSources: () => ({ fg: Object.keys(CVFX.FG_DRAWERS), bg: Object.keys(CVFX.BG_DRAWERS) }),
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.boot());
  } else {
    App.boot();
  }
})(window);
