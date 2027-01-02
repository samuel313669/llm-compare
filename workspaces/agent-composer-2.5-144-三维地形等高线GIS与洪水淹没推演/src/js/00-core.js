(function (global) {
  "use strict";

  const TF = (global.TopoFloodCore = global.TopoFloodCore || {});

  TF.N = 96;
  TF.CELL_M = 50;
  TF.DOMAIN_M = TF.N * TF.CELL_M;
  TF.DOMAIN_KM = TF.DOMAIN_M / 1000;
  TF.FLOOD_DEPTH_M = 0.18;
  TF.WATER_VIS_M = 0.26;
  TF.MAJOR_CONTOUR = 20;
  TF.MINOR_CONTOUR = 5;
  TF.SIM_DT = 0.35;

  TF.PRESETS = {
    plain: {
      id: "plain",
      name: "双江平原都会",
      seed: 20260321,
      originLat: 30.5928,
      originLon: 114.3055,
    },
    canyon: {
      id: "canyon",
      name: "峡谷水库下游",
      seed: 19880712,
      originLat: 29.563,
      originLon: 106.551,
    },
    delta: {
      id: "delta",
      name: "滨海三角洲堤防",
      seed: 20150908,
      originLat: 31.2304,
      originLon: 121.4737,
    },
  };

  TF.clamp = function (v, a, b) {
    return Math.max(a, Math.min(b, v));
  };

  TF.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  TF.smooth = function (t) {
    t = TF.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };

  TF.idx = function (x, y) {
    return y * TF.N + x;
  };

  TF.inGrid = function (x, y) {
    return x >= 0 && y >= 0 && x < TF.N && y < TF.N;
  };

  TF.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  TF.hash2 = function (ix, iy, seed) {
    let n = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + (seed | 0);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  TF.valueNoise = function (x, y, seed) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = TF.smooth(x - x0);
    const fy = TF.smooth(y - y0);
    const v00 = TF.hash2(x0, y0, seed);
    const v10 = TF.hash2(x0 + 1, y0, seed);
    const v01 = TF.hash2(x0, y0 + 1, seed);
    const v11 = TF.hash2(x0 + 1, y0 + 1, seed);
    return TF.lerp(TF.lerp(v00, v10, fx), TF.lerp(v01, v11, fx), fy);
  };

  TF.fbm = function (x, y, seed, octaves) {
    let amp = 1;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    const n = octaves || 6;
    for (let i = 0; i < n; i++) {
      sum += amp * TF.valueNoise(x * freq, y * freq, seed + i * 1013);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  };

  TF.domainWarp = function (x, y, seed, amp) {
    const wx = TF.fbm(x * 0.035, y * 0.035, seed + 17, 4) - 0.5;
    const wy = TF.fbm(x * 0.035 + 19, y * 0.035 - 7, seed + 29, 4) - 0.5;
    return { x: x + wx * amp, y: y + wy * amp };
  };

  TF.distToPolyline = function (px, py, pts) {
    let best = Infinity;
    let bestT = 0;
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x;
      const ay = pts[i].y;
      const bx = pts[i + 1].x;
      const by = pts[i + 1].y;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1e-9;
      let t = ((px - ax) * dx + (py - ay) * dy) / len2;
      t = TF.clamp(t, 0, 1);
      const qx = ax + dx * t;
      const qy = ay + dy * t;
      const d = Math.hypot(px - qx, py - qy);
      const seg = Math.sqrt(len2);
      if (d < best) {
        best = d;
        bestT = acc + t * seg;
      }
      acc += seg;
    }
    return { dist: best, along: bestT, length: acc };
  };

  TF.bilinear = function (arr, x, y) {
    const n = TF.N;
    const x0 = TF.clamp(Math.floor(x), 0, n - 2);
    const y0 = TF.clamp(Math.floor(y), 0, n - 2);
    const tx = TF.clamp(x - x0, 0, 1);
    const ty = TF.clamp(y - y0, 0, 1);
    const i00 = y0 * n + x0;
    const v00 = arr[i00];
    const v10 = arr[i00 + 1];
    const v01 = arr[i00 + n];
    const v11 = arr[i00 + n + 1];
    return TF.lerp(TF.lerp(v00, v10, tx), TF.lerp(v01, v11, tx), ty);
  };

  TF.slopeAt = function (dem, x, y) {
    const n = TF.N;
    const xi = TF.clamp(Math.round(x), 1, n - 2);
    const yi = TF.clamp(Math.round(y), 1, n - 2);
    const dzdx = (dem[yi * n + xi + 1] - dem[yi * n + xi - 1]) / (2 * TF.CELL_M);
    const dzdy = (dem[(yi + 1) * n + xi] - dem[(yi - 1) * n + xi]) / (2 * TF.CELL_M);
    return Math.atan(Math.hypot(dzdx, dzdy)) * (180 / Math.PI);
  };

  TF.gridToLonLat = function (x, y, preset) {
    const lat0 = preset.originLat;
    const lon0 = preset.originLon;
    const dLat = TF.DOMAIN_KM / 111.32;
    const dLon = TF.DOMAIN_KM / (111.32 * Math.cos((lat0 * Math.PI) / 180));
    return {
      lon: lon0 + (x / (TF.N - 1) - 0.5) * dLon,
      lat: lat0 - (y / (TF.N - 1) - 0.5) * dLat,
    };
  };

  TF.formatLonLat = function (lon, lat) {
    const ns = lat >= 0 ? "N" : "S";
    const ew = lon >= 0 ? "E" : "W";
    return Math.abs(lat).toFixed(4) + "°" + ns + "  " + Math.abs(lon).toFixed(4) + "°" + ew;
  };

  TF.hexToRgb = function (hex) {
    const h = hex.replace("#", "");
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  };

  TF.mixRgb = function (a, b, t) {
    return {
      r: Math.round(TF.lerp(a.r, b.r, t)),
      g: Math.round(TF.lerp(a.g, b.g, t)),
      b: Math.round(TF.lerp(a.b, b.b, t)),
    };
  };

  TF.rgbCss = function (c, a) {
    if (a == null) return "rgb(" + c.r + "," + c.g + "," + c.b + ")";
    return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
  };

  TF.ramp = function (stops, t) {
    t = TF.clamp(t, 0, 1);
    for (let i = 0; i < stops.length - 1; i++) {
      if (t <= stops[i + 1].t) {
        const u = (t - stops[i].t) / (stops[i + 1].t - stops[i].t || 1);
        return TF.mixRgb(stops[i].c, stops[i + 1].c, u);
      }
    }
    return stops[stops.length - 1].c;
  };

  TF.createState = function () {
    const n2 = TF.N * TF.N;
    return {
      presetId: "plain",
      seed: TF.PRESETS.plain.seed,
      dem: new Float32Array(n2),
      demBase: new Float32Array(n2),
      water: new Float32Array(n2),
      pop: new Float32Array(n2),
      levee: new Float32Array(n2),
      basin: new Float32Array(n2),
      river: new Uint8Array(n2),
      sea: new Uint8Array(n2),
      facilities: [],
      settlements: [],
      rivers: [],
      leveesDrawn: [],
      basinsDrawn: [],
      breaches: [],
      colorMode: "terrain",
      hillAzimuth: 315,
      hillAltitude: 42,
      viewMode: "split",
      tool: "inspect",
      hover: null,
      hoverSource: null,
      profile: null,
      profileHover: null,
      playing: true,
      speed: 1,
      simTime: 0,
      rainMmH: 36,
      scenario: "y50",
      inflow: 42,
      infiltration: 6,
      wallHeight: 3.2,
      yaw: 0.72,
      pitch: 0.92,
      zoom: 1.08,
      panX: 0,
      panY: 0,
      compare: null,
      compareView: false,
      elevMin: 0,
      elevMax: 1,
      kpiHistory: [],
      alerts: [],
      contours: { minor: [], major: [], labels: [] },
      hydroDirty: true,
    };
  };
})(window);
