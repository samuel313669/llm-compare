(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  TF.computeHillshade = function (dem, azimuthDeg, altitudeDeg) {
    const n = TF.N;
    const out = new Float32Array(n * n);
    const az = ((azimuthDeg - 90) * Math.PI) / 180;
    const zen = ((90 - altitudeDeg) * Math.PI) / 180;
    const cosZen = Math.cos(zen);
    const sinZen = Math.sin(zen);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const x1 = TF.clamp(x - 1, 0, n - 1);
        const x2 = TF.clamp(x + 1, 0, n - 1);
        const y1 = TF.clamp(y - 1, 0, n - 1);
        const y2 = TF.clamp(y + 1, 0, n - 1);
        const dzdx = (dem[y * n + x2] - dem[y * n + x1]) / ((x2 - x1) * TF.CELL_M);
        const dzdy = (dem[y2 * n + x] - dem[y1 * n + x]) / ((y2 - y1) * TF.CELL_M);
        const slope = Math.atan(Math.hypot(dzdx, dzdy) * 1.35);
        let aspect = Math.atan2(dzdy, -dzdx);
        if (aspect < 0) aspect += Math.PI * 2;
        let hs = cosZen * Math.cos(slope) + sinZen * Math.sin(slope) * Math.cos(az - aspect);
        hs = TF.clamp(hs, 0.08, 1);
        out[y * n + x] = hs;
      }
    }
    return out;
  };

  TF.slopeGrid = function (dem) {
    const n = TF.N;
    const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        out[y * n + x] = TF.slopeAt(dem, x, y);
      }
    }
    return out;
  };

  TF.colorForMode = function (state, gx, gy, slopeGrid) {
    const z = TF.bilinear(state.dem, gx, gy);
    const water = TF.bilinear(state.water, gx, gy);
    const pop = TF.bilinear(state.pop, gx, gy);
    const ix = TF.clamp(Math.round(gx), 0, TF.N - 1);
    const iy = TF.clamp(Math.round(gy), 0, TF.N - 1);
    const mode = state.compareView && state.compare ? "compare" : state.colorMode;

    if (mode === "slope") {
      const sl = TF.bilinear(slopeGrid, gx, gy);
      return TF.ramp(
        [
          { t: 0, c: { r: 236, g: 228, b: 176 } },
          { t: 0.35, c: { r: 214, g: 154, b: 72 } },
          { t: 0.7, c: { r: 176, g: 72, b: 48 } },
          { t: 1, c: { r: 92, g: 28, b: 36 } },
        ],
        TF.clamp(sl / 28, 0, 1)
      );
    }
    if (mode === "depth") {
      if (water <= TF.FLOOD_DEPTH_M) return { r: 34, g: 52, b: 48 };
      return TF.ramp(
        [
          { t: 0, c: { r: 168, g: 222, b: 230 } },
          { t: 0.3, c: { r: 64, g: 156, b: 196 } },
          { t: 0.65, c: { r: 28, g: 86, b: 156 } },
          { t: 1, c: { r: 10, g: 28, b: 78 } },
        ],
        TF.clamp(water / 4.2, 0, 1)
      );
    }
    if (mode === "risk") {
      const depthTerm = TF.clamp(water / 2.0, 0, 1);
      const popTerm = TF.clamp(pop / 70, 0, 1);
      const risk = TF.clamp(depthTerm * 0.72 + popTerm * 0.28 * (0.25 + depthTerm), 0, 1);
      return TF.ramp(
        [
          { t: 0, c: { r: 46, g: 92, b: 72 } },
          { t: 0.35, c: { r: 214, g: 196, b: 72 } },
          { t: 0.7, c: { r: 214, g: 112, b: 48 } },
          { t: 1, c: { r: 168, g: 36, b: 48 } },
        ],
        risk
      );
    }
    if (mode === "compare" && state.compare) {
      const a = state.compare.baseWet[iy * TF.N + ix];
      const b = state.compare.planWet[iy * TF.N + ix];
      if (a && !b) return { r: 62, g: 186, b: 132 };
      if (!a && b) return { r: 214, g: 86, b: 72 };
      if (a && b) return { r: 48, g: 96, b: 148 };
      return TF.terrainColor(z, state.elevMin, state.elevMax);
    }

    let col = TF.terrainColor(z, state.elevMin, state.elevMax);
    if (state.sea[iy * TF.N + ix]) col = { r: 26, g: 74, b: 108 };
        if (water > TF.WATER_VIS_M) {
      const wt = TF.clamp(water / 4.5, 0, 1);
      const wc = TF.ramp(
        [
          { t: 0, c: { r: 92, g: 176, b: 196 } },
          { t: 0.45, c: { r: 36, g: 112, b: 168 } },
          { t: 1, c: { r: 14, g: 48, b: 102 } },
        ],
        wt
      );
      col = TF.mixRgb(col, wc, 0.4 + wt * 0.42);
    }
    return col;
  };
})(window);
