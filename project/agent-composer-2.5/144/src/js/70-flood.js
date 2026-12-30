(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  TF.SCENARIOS = {
    y50: { id: "y50", name: "50年一遇", peak: 46, duration: 180 },
    y100: { id: "y100", name: "100年一遇", peak: 78, duration: 210 },
    flash: { id: "flash", name: "极端短历时暴雨", peak: 128, duration: 70 },
  };

  function rainAt(state) {
    const sc = TF.SCENARIOS[state.scenario] || TF.SCENARIOS.y50;
    const t = state.simTime;
    const peakT = sc.duration * 0.38;
    const env = Math.exp(-Math.pow((t - peakT) / (sc.duration * 0.28), 2));
    return Math.max(state.rainMmH * 0.15, state.rainMmH * 0.35 + sc.peak * env);
  }

  TF.currentRain = rainAt;

  TF.captureHydrologyBase = function (state) {
    if (!state.waterBase) state.waterBase = new Float32Array(state.water.length);
    if (!state.leveeBase) state.leveeBase = new Float32Array(state.levee.length);
    state.waterBase.set(state.water);
    state.leveeBase.set(state.levee);
    state.demBase.set(state.dem);
  };

  TF.resetHydrology = function (state) {
    if (state.waterBase) state.water.set(state.waterBase);
    if (state.leveeBase) state.levee.set(state.leveeBase);
    if (state.demBase) state.dem.set(state.demBase);
    state.breaches = [];
    state.simTime = 0;
    state.kpiHistory = [];
    state.alerts = [];
    state.kpi = null;
    state.hydroDirty = true;
    state._hillKey = "";
    if (TF.computeKPI) TF.computeKPI(state);
  };

  function neighborIndex(x, y, dir) {
    if (dir === 0) return TF.inGrid(x + 1, y) ? TF.idx(x + 1, y) : -1;
    if (dir === 1) return TF.inGrid(x, y + 1) ? TF.idx(x, y + 1) : -1;
    return -1;
  }

  function stepOnce(state, dtMin) {
    const n = TF.N;
    const dem = state.dem;
    const water = state.water;
    const levee = state.levee;
    if (!state._wbuf) state._wbuf = new Float32Array(n * n);
    const next = state._wbuf;
    next.set(water);

    const dtH = dtMin / 60;
    const k = 1.35;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (state.sea[i]) continue;
          const etaI = dem[i] + next[i];
          for (let d = 0; d < 2; d++) {
            const j = neighborIndex(x, y, d);
            if (j < 0 || state.sea[j]) continue;
            const etaJ = dem[j] + next[j];
            const barrier = Math.max(dem[i] + levee[i], dem[j] + levee[j]);
            if (etaI > etaJ) {
              const head = etaI - Math.max(etaJ, barrier);
              if (head > 0.001 && next[i] > 0) {
                const flux = Math.min(next[i] * 0.28, k * head * dtH * 10);
                next[i] -= flux;
                next[j] += flux;
              }
            } else if (etaJ > etaI) {
              const head = etaJ - Math.max(etaI, barrier);
              if (head > 0.001 && next[j] > 0) {
                const flux = Math.min(next[j] * 0.28, k * head * dtH * 10);
                next[j] -= flux;
                next[i] += flux;
              }
            }
          }
        }
      }
    }

    const rainM = (rainAt(state) * dtH) / 1000;
    const infM = (state.infiltration * dtH) / 1000;
    for (let i = 0; i < n * n; i++) {
      if (state.sea[i]) {
        next[i] = Math.max(0.35, 1.05 - dem[i]);
        continue;
      }
      next[i] += rainM;
      const slope = TF.slopeAt(dem, i % n, (i / n) | 0);
      const drain = Math.min(next[i], infM * (state.river[i] ? 0.2 : 1.15) + Math.min(0.018, slope * 0.0005));
      next[i] -= drain;
      if (next[i] < 0) next[i] = 0;
    }

    const inflowM = (state.inflow * dtH) / 1000;
    if (state.rivers && state.rivers[0]) {
      const src = state.rivers[0].pts[0];
      const sx = TF.clamp(Math.round(src.x), 1, n - 2);
      const sy = TF.clamp(Math.round(src.y), 1, n - 2);
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          const x = sx + ox;
          const y = sy + oy;
          if (!TF.inGrid(x, y)) continue;
          const i = TF.idx(x, y);
          if (state.river[i] || Math.hypot(ox, oy) < 2.2) next[i] += inflowM * 18;
        }
      }
    }

    for (let b = 0; b < state.breaches.length; b++) {
      const br = state.breaches[b];
      const age = state.simTime - br.t0;
      const pulse = Math.max(0, 1.8 - age * 0.035);
      if (pulse <= 0) continue;
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          const x = br.x + ox;
          const y = br.y + oy;
          if (!TF.inGrid(x, y)) continue;
          next[TF.idx(x, y)] += pulse * 0.085 * dtMin * (1 - Math.hypot(ox, oy) / 4);
        }
      }
    }

    water.set(next);
  }

  TF.tickHydrology = function (state, speed) {
    const steps = Math.max(1, speed | 0);
    for (let s = 0; s < steps; s++) {
      stepOnce(state, 1.6);
      state.simTime += 1.6;
    }
    if (TF.computeKPI) TF.computeKPI(state);
    if (TF.rebuildProfile) TF.rebuildProfile(state);
  };

  TF.breachAt = function (state, x, y) {
    const n = TF.N;
    const cx = TF.clamp(Math.round(x), 1, n - 2);
    const cy = TF.clamp(Math.round(y), 1, n - 2);
    for (let oy = -2; oy <= 2; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const xx = cx + ox;
        const yy = cy + oy;
        if (!TF.inGrid(xx, yy)) continue;
        const i = TF.idx(xx, yy);
        const falloff = 1 - Math.hypot(ox, oy) / 3.2;
        if (falloff <= 0) continue;
        state.levee[i] = Math.max(0, state.levee[i] - 3.4 * falloff);
        state.dem[i] -= 1.6 * falloff;
        state.water[i] += 2.4 * falloff;
      }
    }
    state.breaches.push({ x: cx, y: cy, t0: state.simTime });
    state._hillKey = "";
    state._editStamp = (state._editStamp || 0) + 1;
    if (TF.rebuildContours) TF.rebuildContours(state);
    return { x: cx, y: cy, breaches: state.breaches.length };
  };

  TF.stepOnce = stepOnce;
})(window);
