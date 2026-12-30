(function (global) {
  "use strict";

  const SR = (global.SkyRadarCore = global.SkyRadarCore || {});

  SR.BG = "#05110e";
  SR.RANGE_NM = 60;
  SR.RINGS = [10, 20, 40, 60];
  SR.SWEEP_PERIOD = 4.6;
  SR.HIST_MAX = 6;
  SR.SEP_NM = 5;
  SR.SEP_FT = 1000;
  SR.PRED_SEC = 60;
  SR.ILS_CAPTURE_DEG = 30;
  SR.GS_DEG = 3;

  SR.DEG = Math.PI / 180;
  SR.RAD = 180 / Math.PI;

  SR.clamp = function (v, a, b) {
    return Math.max(a, Math.min(b, v));
  };

  SR.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  SR.norm360 = function (d) {
    d = d % 360;
    return d < 0 ? d + 360 : d;
  };

  SR.angDiff = function (a, b) {
    let d = SR.norm360(b) - SR.norm360(a);
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };

  SR.turnToward = function (cur, tgt, maxStep) {
    const d = SR.angDiff(cur, tgt);
    if (Math.abs(d) <= maxStep) return SR.norm360(tgt);
    return SR.norm360(cur + Math.sign(d) * maxStep);
  };

  SR.approach = function (cur, tgt, step) {
    if (Math.abs(tgt - cur) <= step) return tgt;
    return cur + Math.sign(tgt - cur) * step;
  };

  SR.hypot = function (x, y) {
    return Math.sqrt(x * x + y * y);
  };

  SR.bearing = function (x1, y1, x2, y2) {
    return SR.norm360(Math.atan2(x2 - x1, y2 - y1) * SR.RAD);
  };

  SR.dist = function (a, b) {
    return SR.hypot(b.x - a.x, b.y - a.y);
  };

  SR.fmtHdg = function (h) {
    return String(Math.round(SR.norm360(h))).padStart(3, "0");
  };

  SR.fmtAlt = function (ft) {
    if (ft >= 18000) return "FL" + String(Math.round(ft / 100)).padStart(3, "0");
    return String(Math.round(ft / 10) * 10);
  };

  SR.hashStr = function (s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  SR.state = {
    time: 0,
    simTime: 0,
    speed: 1,
    paused: false,
    muted: false,
    scenario: "busy",
    selectedId: null,
    sweepDeg: 0,
    filter: "all",
    search: "",
    wind: {
      surfaceDir: 280,
      surfaceKt: 12,
      upperDir: 265,
      upperKt: 28,
      gustKt: 0,
    },
    score: 100,
    grade: "S",
    stats: {
      landings: 0,
      departures: 0,
      violations: 0,
      ta: 0,
      ra: 0,
      stormHits: 0,
      commands: 0,
    },
    log: [],
    drag: null,
    labelDrag: null,
    vectorDrag: null,
    nextId: 1,
    unableMsg: "",
  };

  SR.flights = [];
  SR.conflicts = [];
  SR.storms = [];
  SR.canvasEl = null;
  SR.phosphor = null;
  SR.view = { cx: 0, cy: 0, r: 0, px: 1, dpr: 1 };

  SR.logAtc = function (text, kind) {
    const t = SR.state.simTime;
    const mm = String(Math.floor(t / 60) % 60).padStart(2, "0");
    const ss = String(Math.floor(t % 60)).padStart(2, "0");
    SR.state.log.unshift({ t: mm + ":" + ss, text: text, kind: kind || "info" });
    if (SR.state.log.length > 80) SR.state.log.length = 80;
  };

  SR.nmToPx = function (x, y) {
    const v = SR.view;
    return { x: v.cx + x * v.px, y: v.cy - y * v.px };
  };

  SR.pxToNm = function (x, y) {
    const v = SR.view;
    return { x: (x - v.cx) / v.px, y: (v.cy - y) / v.px };
  };

  SR.windForAlt = function (alt) {
    const w = SR.state.wind;
    if (alt >= 8000) return { dir: w.upperDir, kt: w.upperKt + w.gustKt * 0.4 };
    return { dir: w.surfaceDir, kt: w.surfaceKt + w.gustKt };
  };

  SR.applyWind = function (heading, tas, alt) {
    const w = SR.windForAlt(alt);
    const rel = (w.dir - heading) * SR.DEG;
    const head = w.kt * Math.cos(rel);
    const cross = w.kt * Math.sin(rel);
    const gs = Math.max(70, tas - head);
    const crab = Math.atan2(cross, Math.max(80, tas)) * SR.RAD;
    return { gs: gs, crab: crab, track: SR.norm360(heading + crab), head: head, cross: cross };
  };

  SR.resizeCanvas = function () {
    const canvas = SR.canvasEl;
    if (!canvas) return;
    const wrap = canvas.parentElement;
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    const cssW = Math.max(320, wrap.clientWidth - 20);
    const cssH = Math.max(320, wrap.clientHeight - 20);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    SR.view.dpr = dpr;
    SR.view.cx = canvas.width / 2;
    SR.view.cy = canvas.height / 2;
    SR.view.r = Math.min(canvas.width, canvas.height) * 0.46;
    SR.view.px = SR.view.r / SR.RANGE_NM;
    if (!SR.phosphor) SR.phosphor = document.createElement("canvas");
    SR.phosphor.width = canvas.width;
    SR.phosphor.height = canvas.height;
    const pctx = SR.phosphor.getContext("2d");
    pctx.fillStyle = SR.BG;
    pctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  SR.canvasStats = function () {
    const canvas = SR.canvasEl;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;
    let nonBlank = 0;
    const colors = new Set();
    for (let i = 0; i < data.length; i += 20) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r + g + b > 28) nonBlank++;
      colors.add((r >> 3) + "," + (g >> 3) + "," + (b >> 3));
    }
    const mid = ctx.getImageData(Math.floor(w / 2), Math.floor(h / 2), 1, 1).data;
    const corner = ctx.getImageData(8, 8, 1, 1).data;
    return {
      nonBlank: nonBlank,
      colors: colors.size,
      w: w,
      h: h,
      mid: [mid[0], mid[1], mid[2]],
      corner: [corner[0], corner[1], corner[2]],
    };
  };
})(window);
