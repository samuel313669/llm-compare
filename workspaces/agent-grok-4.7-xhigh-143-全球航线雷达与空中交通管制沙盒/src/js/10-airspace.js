(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;

  SR.AIRPORT = { id: "SKYR", name: "天穹国际", x: 0, y: 0 };

  SR.RUNWAYS = [
    {
      id: "09L",
      pair: "27R",
      name: "09L/27R",
      heading: 90,
      length: 3.6,
      x: 0,
      y: 0.38,
      width: 0.06,
    },
    {
      id: "09R",
      pair: "27L",
      name: "09R/27L",
      heading: 90,
      length: 3.6,
      x: 0,
      y: -0.38,
      width: 0.06,
    },
  ];

  SR.WAYPOINTS = [
    { id: "SKYR", kind: "VOR", x: 0.0, y: 1.6 },
    { id: "NRT", kind: "VOR", x: -2.4, y: 28.5 },
    { id: "EST", kind: "VOR", x: 32.0, y: 3.2 },
    { id: "WST", kind: "VOR", x: -30.5, y: -2.0 },
    { id: "STH", kind: "VOR", x: 3.4, y: -27.2 },
    { id: "ALFA", kind: "FIX", x: -38.0, y: 34.0 },
    { id: "BRAV", kind: "FIX", x: 36.5, y: 33.0 },
    { id: "CHAR", kind: "FIX", x: 37.0, y: -32.5 },
    { id: "DELT", kind: "FIX", x: -36.0, y: -34.5 },
    { id: "ECHO", kind: "FIX", x: -8.0, y: 18.5 },
    { id: "FOXT", kind: "FIX", x: 6.5, y: -17.8 },
    { id: "GOLF", kind: "FIX", x: 16.5, y: 0.4 },
    { id: "HOTL", kind: "FIX", x: -16.8, y: -0.3 },
    { id: "INDX", kind: "FIX", x: 22.0, y: 12.5 },
    { id: "JULI", kind: "FIX", x: -21.5, y: 11.0 },
    { id: "KILO", kind: "FIX", x: 21.0, y: -13.2 },
    { id: "LIMA", kind: "FIX", x: -20.0, y: -12.4 },
  ];

  SR.STARS = [
    { id: "ALFA1A", wps: ["ALFA", "JULI", "ECHO", "HOTL"] },
    { id: "BRAV1A", wps: ["BRAV", "INDX", "GOLF"] },
    { id: "CHAR1A", wps: ["CHAR", "KILO", "FOXT", "GOLF"] },
    { id: "DELT1A", wps: ["DELT", "LIMA", "HOTL"] },
    { id: "NRT1A", wps: ["NRT", "ECHO", "HOTL"] },
  ];

  SR.SIDS = [
    { id: "WST1D", wps: ["HOTL", "WST"] },
    { id: "EST1D", wps: ["GOLF", "EST"] },
    { id: "NRT1D", wps: ["ECHO", "NRT"] },
    { id: "STH1D", wps: ["FOXT", "STH"] },
  ];

  SR.COAST = [
    [-58, 18], [-50, 22], [-42, 19], [-34, 24], [-26, 21], [-18, 26],
    [-10, 22], [-4, 25], [4, 21], [12, 24], [20, 20], [28, 23],
    [36, 18], [44, 21], [52, 16], [58, 12],
  ];

  SR.COAST2 = [
    [18, -8], [24, -12], [30, -10], [38, -16], [46, -14], [54, -20], [60, -18],
  ];

  SR.CONTOURS = [
    [[-46, -8], [-40, -4], [-36, -10], [-42, -16], [-48, -14], [-46, -8]],
    [[-34, 6], [-28, 10], [-24, 5], [-29, 1], [-34, 6]],
    [[-50, 8], [-44, 12], [-40, 7], [-46, 3], [-50, 8]],
    [[-22, -22], [-16, -18], [-12, -24], [-18, -28], [-24, -26], [-22, -22]],
    [[8, 30], [14, 34], [20, 29], [15, 25], [8, 30]],
  ];

  SR.wpById = function (id) {
    return SR.WAYPOINTS.find(function (w) { return w.id === id; }) || null;
  };

  SR.runwayEnds = function (rwy) {
    const half = rwy.length / 2;
    const h = rwy.heading * SR.DEG;
    const dx = Math.sin(h) * half;
    const dy = Math.cos(h) * half;
    return {
      west: { x: rwy.x - dx, y: rwy.y - dy },
      east: { x: rwy.x + dx, y: rwy.y + dy },
    };
  };

  SR.landingRunway = function (rwyId) {
    const rec = SR.activeRunways();
    const id = rwyId || rec.left;
    const westOps = rec.dir === 27;
    const base = SR.RUNWAYS.find(function (r) {
      return r.id === id || r.pair === id;
    }) || SR.RUNWAYS[1];
    const ends = SR.runwayEnds(base);
    if (westOps) {
      return {
        id: id.indexOf("27") === 0 ? id : base.pair,
        heading: 270,
        threshold: ends.east,
        stop: ends.west,
        y: base.y,
        base: base,
      };
    }
    return {
      id: id.indexOf("09") === 0 ? id : base.id,
      heading: 90,
      threshold: ends.west,
      stop: ends.east,
      y: base.y,
      base: base,
    };
  };

  SR.activeRunways = function () {
    const dir = SR.state.wind.surfaceDir;
    const west = dir >= 180;
    if (west) return { dir: 27, left: "27L", right: "27R", label: "RWY 27L/R" };
    return { dir: 9, left: "09L", right: "09R", label: "RWY 09L/R" };
  };

  SR.ilsGeometry = function (rwyId) {
    const rwy = SR.landingRunway(rwyId);
    const back = SR.norm360(rwy.heading + 180);
    return {
      runway: rwy,
      inbound: rwy.heading,
      back: back,
      coneDeg: 2.5,
      captureDeg: 30,
      gsDeg: 3,
      lengthNm: 16,
    };
  };

  SR.crossTrack = function (px, py, rwy) {
    const h = rwy.heading * SR.DEG;
    const fx = Math.sin(h);
    const fy = Math.cos(h);
    const dx = px - rwy.threshold.x;
    const dy = py - rwy.threshold.y;
    const along = dx * fx + dy * fy;
    const xtk = dx * fy - dy * fx;
    const dist = SR.hypot(dx, dy);
    return { along: along, xtk: xtk, dist: dist };
  };
})(window);
