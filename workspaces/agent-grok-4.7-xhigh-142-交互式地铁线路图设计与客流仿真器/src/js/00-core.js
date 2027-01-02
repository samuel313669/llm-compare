(function (global) {
  "use strict";

  const MC = (global.MetroCraftCore = global.MetroCraftCore || {});

  MC.GRID = 1;
  MC.CELL = 54;
  MC.BEVEL = 0.28;
  MC.OFFSET = 0.13;
  MC.TRANSFER_PENALTY = 4.2;
  MC.DWELL = 18;
  MC.CRUISE = 0.38;
  MC.ACCEL = 0.045;

  MC.TYPES = {
    residential: { label: "居住区", gen: 1.15, attract: 0.55 },
    commercial: { label: "商业中心", gen: 0.7, attract: 1.45 },
    hub: { label: "枢纽", gen: 1.05, attract: 1.2 },
    campus: { label: "高校", gen: 0.95, attract: 1.05 },
    airport: { label: "机场", gen: 0.8, attract: 1.15 },
  };

  MC.PERIODS = {
    offpeak: { label: "平峰", demand: 0.72, tide: 0 },
    morning: { label: "早高峰", demand: 1.55, tide: 1 },
    evening: { label: "晚高峰", demand: 1.48, tide: -1 },
    night: { label: "夜间", demand: 0.28, tide: 0 },
  };

  MC.THEMES = {
    paper: {
      bg: "#f6f0e4",
      water: "#b9d4de",
      waterDeep: "#8fb8c6",
      park: "#c9dcb4",
      district: "rgba(90, 78, 58, 0.08)",
      districtStroke: "rgba(90, 78, 58, 0.18)",
      label: "#5c5346",
      stationFill: "#fffdf8",
      stationStroke: "#243044",
      text: "#243044",
      grid: "rgba(80, 68, 48, 0.06)",
      riverName: "#3d6d7c",
    },
    command: {
      bg: "#0e1728",
      water: "#16344a",
      waterDeep: "#0f2a3c",
      park: "#1b3a2c",
      district: "rgba(120, 170, 210, 0.06)",
      districtStroke: "rgba(120, 170, 210, 0.16)",
      label: "#9fb0c8",
      stationFill: "#122033",
      stationStroke: "#e8eef8",
      text: "#e8eef8",
      grid: "rgba(160, 190, 220, 0.06)",
      riverName: "#7eb6c8",
    },
  };

  MC.uid = function (prefix) {
    MC._seq = (MC._seq || 1) + 1;
    return prefix + "_" + MC._seq.toString(36);
  };

  MC.clone = function (obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  MC.clamp = function (v, a, b) {
    return Math.max(a, Math.min(b, v));
  };

  MC.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  MC.dist = function (a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  };

  MC.hashString = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  };

  MC.nowClock = function (simMinutes) {
    const total = Math.floor(simMinutes) % (24 * 60);
    const h = String(Math.floor(total / 60)).padStart(2, "0");
    const m = String(total % 60).padStart(2, "0");
    return h + ":" + m;
  };

  MC.state = {
    theme: "paper",
    scenarioId: "xinggang",
    period: "offpeak",
    speed: 1,
    heatmap: false,
    muted: false,
    tool: "select",
    selectedLineId: null,
    selectedStationId: null,
    hoverStationId: null,
    focus: null,
    camera: { x: 0, y: 0, scale: 1 },
    simTime: 6 * 60 + 40,
    paused: false,
    network: null,
    history: [],
    future: [],
    trains: [],
    passengers: [],
    odFlows: [],
    kpis: null,
    advice: [],
    audioPulse: 0,
    lastAlert: 0,
  };

  MC.theme = function () {
    return MC.THEMES[MC.state.theme] || MC.THEMES.paper;
  };

  MC.stationMap = function () {
    const map = Object.create(null);
    (MC.state.network.stations || []).forEach(function (s) {
      map[s.id] = s;
    });
    return map;
  };

  MC.lineMap = function () {
    const map = Object.create(null);
    (MC.state.network.lines || []).forEach(function (l) {
      map[l.id] = l;
    });
    return map;
  };

  MC.linesOfStation = function (sid) {
    return (MC.state.network.lines || []).filter(function (l) {
      return l.stations.indexOf(sid) >= 0;
    });
  };

  MC.isInterchange = function (sid) {
    return MC.linesOfStation(sid).length >= 2;
  };

  MC.snapshot = function () {
    return MC.clone({
      network: MC.state.network,
      selectedLineId: MC.state.selectedLineId,
      selectedStationId: MC.state.selectedStationId,
    });
  };

  MC.pushHistory = function () {
    MC.state.history.push(MC.snapshot());
    if (MC.state.history.length > 80) MC.state.history.shift();
    MC.state.future = [];
  };

  MC.restore = function (snap) {
    MC.state.network = MC.clone(snap.network);
    MC.state.selectedLineId = snap.selectedLineId;
    MC.state.selectedStationId = snap.selectedStationId;
  };
})(window);
