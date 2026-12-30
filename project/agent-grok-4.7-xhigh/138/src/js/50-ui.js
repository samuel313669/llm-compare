/* UI bindings: sources, sliders, eyedropper, transform drag */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const { state, $, setActive, clamp } = CVFX;

  function syncOutputs() {
    const pairs = [
      ["similarity", "similarityOut", 2],
      ["smoothness", "smoothnessOut", 2],
      ["choke", "chokeOut", 2],
      ["spill", "spillOut", 2],
      ["lightWrap", "lightWrapOut", 2],
      ["temp", "tempOut", 2],
      ["bright", "brightOut", 2],
      ["sat", "satOut", 2],
      ["scale", "scaleOut", 2],
      ["parallax", "parallaxOut", 2],
    ];
    pairs.forEach(([id, out, n]) => {
      const el = $(id);
      const o = $(out);
      if (el && o) o.textContent = Number(el.value).toFixed(n);
    });
    const k = state.keyColor;
    $("keySwatch").style.background = `rgb(${k[0]},${k[1]},${k[2]})`;
    $("keyReadout").textContent = `RGB ${k[0]}, ${k[1]}, ${k[2]}`;
    $("stFg").textContent = (CVFX.FG_META[state.fgId] || {}).name || state.fgId;
    $("stBg").textContent = (CVFX.BG_META[state.bgId] || {}).name || state.bgId;
    $("hudView").textContent = ({ final: "FINAL", matte: "MATTE", split: "SPLIT", quad: "QUAD" })[state.view];
    $("hudEngine").textContent = state.engine === "webgl" ? "WebGL" : "CPU";
    $("stEngine").textContent = state.engine === "webgl" ? "WebGL 多 Pass" : "ImageData 管线";
  }

  function bindSlider(id, key) {
    const el = $(id);
    el.addEventListener("input", () => {
      state[key] = Number(el.value);
      syncOutputs();
    });
  }

  function canvasNorm(ev, canvas) {
    const r = canvas.getBoundingClientRect();
    return {
      x: clamp((ev.clientX - r.left) / r.width, 0, 1),
      y: clamp((ev.clientY - r.top) / r.height, 0, 1),
    };
  }

  const UI = {
    drag: null,

    init() {
      $("fgList").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-fg]");
        if (!btn) return;
        CVFX.App.setForeground(btn.getAttribute("data-fg"));
      });
      $("bgList").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-bg]");
        if (!btn) return;
        CVFX.App.setBackground(btn.getAttribute("data-bg"));
      });
      $("fxList").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-fx]");
        if (!btn) return;
        CVFX.App.setParticle(btn.getAttribute("data-fx"));
      });
      $("viewTabs").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-view]");
        if (!btn) return;
        CVFX.App.setView(btn.getAttribute("data-view"));
      });
      document.querySelectorAll("[data-preset]").forEach((btn) => {
        btn.addEventListener("click", () => CVFX.App.applyPreset(btn.getAttribute("data-preset")));
      });

      ["similarity", "smoothness", "choke", "spill", "lightWrap", "temp", "bright", "sat", "scale", "parallax"]
        .forEach((id) => bindSlider(id, id));

      $("btnEyedrop").addEventListener("click", () => {
        state.eyedropper = !state.eyedropper;
        $("btnEyedrop").classList.toggle("active", state.eyedropper);
        $("viewCanvas").classList.toggle("eyedrop", state.eyedropper);
        if (state.eyedropper) CVFX.App.setView("split");
      });

      $("btnAuto").addEventListener("click", () => CVFX.App.autoRecommend());
      $("btnMatch").addEventListener("click", () => CVFX.App.matchBackground());
      $("btnResetXform").addEventListener("click", () => {
        state.offsetX = 0;
        state.offsetY = 0;
        state.scale = 1;
        $("scale").value = "1";
        syncOutputs();
      });
      $("btnPng").addEventListener("click", () => CVFX.App.exportPNG());
      $("btnWebm").addEventListener("click", () => CVFX.App.exportWebM());
      $("btnUpload").addEventListener("click", () => $("fileInput").click());
      $("fileInput").addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) CVFX.App.loadMediaFile(file);
      });
      $("btnCamera").addEventListener("click", () => CVFX.App.startCamera());
      $("btnStopCam").addEventListener("click", () => CVFX.App.stopCamera());

      const canvas = $("viewCanvas");
      canvas.addEventListener("pointerdown", (ev) => {
        const p = canvasNorm(ev, canvas);
        if (state.eyedropper) {
          CVFX.App.pickKeyAt(p.x, p.y);
          state.eyedropper = false;
          $("btnEyedrop").classList.remove("active");
          canvas.classList.remove("eyedrop");
          return;
        }
        if (state.view === "split") {
          state.split = p.x;
        }
        this.drag = { x: ev.clientX, y: ev.clientY, ox: state.offsetX, oy: state.offsetY };
        canvas.classList.add("dragging");
        canvas.setPointerCapture(ev.pointerId);
      });
      canvas.addEventListener("pointermove", (ev) => {
        const p = canvasNorm(ev, canvas);
        if (state.view === "split" && ev.buttons) state.split = p.x;
        if (!this.drag) return;
        const r = canvas.getBoundingClientRect();
        state.offsetX = this.drag.ox + (ev.clientX - this.drag.x) / r.width;
        state.offsetY = this.drag.oy - (ev.clientY - this.drag.y) / r.height;
      });
      canvas.addEventListener("pointerup", () => {
        this.drag = null;
        canvas.classList.remove("dragging");
      });
      canvas.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        state.scale = clamp(state.scale * (ev.deltaY > 0 ? 0.96 : 1.04), 0.4, 1.8);
        $("scale").value = String(state.scale);
        syncOutputs();
      }, { passive: false });

      syncOutputs();
    },

    syncFromState() {
      ["similarity", "smoothness", "choke", "spill", "lightWrap", "temp", "bright", "sat", "scale", "parallax"]
        .forEach((id) => { $(id).value = String(state[id]); });
      setActive("#fgList .src-btn", "data-fg", state.fgId);
      setActive("#bgList .src-btn", "data-bg", state.bgId);
      setActive("#fxList .src-btn", "data-fx", state.particle);
      setActive("#viewTabs .chip", "data-view", state.view);
      document.querySelectorAll("[data-preset]").forEach((el) => {
        el.classList.toggle("active", false);
      });
      syncOutputs();
    },

    tickHud() {
      $("hudFps").textContent = `${Math.round(state.fps)} FPS`;
      $("stMatte").textContent = `${Math.round(state.matteCoverage * 100)}%`;
    },
  };

  CVFX.UI = UI;
})(window);
