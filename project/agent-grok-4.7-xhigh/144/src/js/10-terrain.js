(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  function riverPlain(seed, rng) {
    const n = TF.N;
    const ptsA = [];
    const ptsB = [];
    const phase = rng() * Math.PI * 2;
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const x = t * (n - 1);
      const y =
        n * 0.52 +
        Math.sin(t * 5.4 + phase) * 7.5 +
        Math.sin(t * 11.2 + phase * 0.7) * 2.4 +
        (TF.fbm(t * 4, 0.3, seed + 3, 3) - 0.5) * 4;
      ptsA.push({ x: x, y: y });
    }
    const join = 0.46 + rng() * 0.08;
    const jx = join * (n - 1);
    const jy = ptsA[Math.round(join * 48)].y;
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const x = jx + Math.sin(t * 3.2 + phase) * 3.2 - t * 4;
      const y = t * jy;
      ptsB.push({ x: TF.clamp(x, 1, n - 2), y: y });
    }
    return [
      { name: "青江", pts: ptsA, width: 2.15, depth: 7.4 },
      { name: "北溪", pts: ptsB, width: 1.45, depth: 5.2 },
    ];
  }

  function riverCanyon(seed, rng) {
    const n = TF.N;
    const pts = [];
    const phase = rng() * Math.PI * 2;
    for (let i = 0; i <= 52; i++) {
      const t = i / 52;
      const x = t * (n - 1);
      const y = n * 0.5 + Math.sin(t * 7.2 + phase) * 3.4 + (TF.fbm(t * 5, 1.1, seed + 8, 3) - 0.5) * 2.2;
      pts.push({ x: x, y: y });
    }
    const trib = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      trib.push({
        x: n * 0.58 + t * 8,
        y: n * 0.18 + t * (pts[30].y - n * 0.18),
      });
    }
    return [
      { name: "峡江", pts: pts, width: 1.55, depth: 9.5 },
      { name: "石沟", pts: trib, width: 1.05, depth: 4.8 },
    ];
  }

  function riverDelta(seed, rng) {
    const n = TF.N;
    const main = [];
    const a = [];
    const b = [];
    const phase = rng() * Math.PI * 2;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      main.push({
        x: t * n * 0.62,
        y: n * 0.5 + Math.sin(t * 4 + phase) * 4,
      });
    }
    const fork = main[main.length - 1];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      a.push({ x: fork.x + t * n * 0.4, y: fork.y - t * 16 + Math.sin(t * 5) * 2 });
      b.push({ x: fork.x + t * n * 0.4, y: fork.y + t * 18 + Math.cos(t * 4.4) * 2 });
    }
    return [
      { name: "浦江", pts: main, width: 2.0, depth: 4.6 },
      { name: "北汊", pts: a, width: 1.35, depth: 3.8 },
      { name: "南汊", pts: b, width: 1.4, depth: 3.6 },
    ];
  }

  function carveRiver(dem, riverMask, river, seaBoost) {
    const n = TF.N;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const hit = TF.distToPolyline(x, y, river.pts);
        const d = hit.dist;
        const i = y * n + x;
        const channel = Math.exp(-(d * d) / (2 * river.width * river.width));
        dem[i] -= river.depth * channel;
        const floodW = river.width * 4.6;
        if (d < floodW) {
          const w = 1 - d / floodW;
          const target = dem[i] * (1 - 0.22 * w) + (seaBoost || 18) * 0.22 * w;
          dem[i] = TF.lerp(dem[i], target, 0.35 * w);
        }
        if (d < river.width * 1.15) riverMask[i] = 1;
        const leveeInner = river.width * 1.35;
        const leveeOuter = river.width * 2.35;
        if (d > leveeInner && d < leveeOuter && !seaBoost) {
          const u = 1 - Math.abs(d - (leveeInner + leveeOuter) * 0.5) / ((leveeOuter - leveeInner) * 0.5);
          dem[i] += 2.15 * TF.smooth(u);
        }
      }
    }
  }

  function placeSettlements(presetId, rivers, rng) {
    if (presetId === "plain") {
      return [
        { name: "江汉里", x: 28, y: 34, r: 9.5, pop: 18600 },
        { name: "南岸埠", x: 62, y: 68, r: 8.2, pop: 14200 },
        { name: "北溪镇", x: 44, y: 18, r: 6.4, pop: 7800 },
        { name: "东浦新城", x: 78, y: 46, r: 7.1, pop: 12100 },
      ];
    }
    if (presetId === "canyon") {
      return [
        { name: "坝下镇", x: 30, y: 58, r: 6.8, pop: 6400 },
        { name: "谷口村", x: 58, y: 42, r: 5.4, pop: 3100 },
        { name: "东峡乡", x: 80, y: 54, r: 5.8, pop: 4200 },
      ];
    }
    return [
      { name: "滨海新区", x: 36, y: 32, r: 8.4, pop: 16800 },
      { name: "渔港街道", x: 58, y: 70, r: 7.2, pop: 9300 },
      { name: "圩区村", x: 22, y: 62, r: 5.6, pop: 4100 },
      { name: "东滩镇", x: 74, y: 40, r: 6.5, pop: 7200 },
    ];
  }

  function placeFacilities(presetId) {
    if (presetId === "plain") {
      return [
        { id: "H1", type: "hospital", name: "市第一医院", x: 30, y: 32 },
        { id: "P1", type: "substation", name: "城东变电站", x: 70, y: 40 },
        { id: "S1", type: "school", name: "青江中学", x: 60, y: 66 },
        { id: "B1", type: "bridge", name: "双江大桥", x: 48, y: 50 },
        { id: "H2", type: "hospital", name: "南岸社区医院", x: 64, y: 70 },
        { id: "S2", type: "school", name: "北溪小学", x: 42, y: 20 },
      ];
    }
    if (presetId === "canyon") {
      return [
        { id: "H1", type: "hospital", name: "坝下卫生院", x: 32, y: 56 },
        { id: "P1", type: "substation", name: "峡谷变电站", x: 36, y: 62 },
        { id: "S1", type: "school", name: "谷口小学", x: 57, y: 40 },
        { id: "B1", type: "bridge", name: "峡江公路桥", x: 50, y: 48 },
        { id: "S2", type: "school", name: "东峡中学", x: 79, y: 52 },
      ];
    }
    return [
      { id: "H1", type: "hospital", name: "滨海医院", x: 38, y: 30 },
      { id: "P1", type: "substation", name: "圩区变电站", x: 24, y: 58 },
      { id: "S1", type: "school", name: "渔港中学", x: 56, y: 68 },
      { id: "B1", type: "bridge", name: "南汊大桥", x: 68, y: 62 },
      { id: "H2", type: "hospital", name: "东滩卫生院", x: 73, y: 38 },
      { id: "P2", type: "substation", name: "新区变电站", x: 42, y: 36 },
    ];
  }

  function fillPopulation(state, rng) {
    const n = TF.N;
    state.pop.fill(0);
    for (let s = 0; s < state.settlements.length; s++) {
      const st = state.settlements[s];
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const d = Math.hypot(x - st.x, y - st.y);
          if (d > st.r * 1.8) continue;
          const w = Math.exp(-(d * d) / (2 * st.r * st.r * 0.45));
          state.pop[y * n + x] += (st.pop / (st.r * st.r * 2.4)) * w;
        }
      }
    }
    for (let i = 0; i < state.pop.length; i++) {
      if (state.river[i] || state.sea[i]) state.pop[i] *= 0.04;
      state.pop[i] *= 0.92 + rng() * 0.16;
      if (state.dem[i] > state.elevMax - 18) state.pop[i] *= 0.25;
    }
  }

  function generateTerrain(state) {
    const preset = TF.PRESETS[state.presetId] || TF.PRESETS.plain;
    const seed = state.seed >>> 0;
    const rng = TF.mulberry32(seed);
    const n = TF.N;
    const dem = state.dem;
    state.river.fill(0);
    state.sea.fill(0);
    state.levee.fill(0);
    state.basin.fill(0);
    state.water.fill(0);
    state.breaches = [];
    state.leveesDrawn = [];
    state.basinsDrawn = [];
    state.compare = null;
    state.compareView = false;

    let rivers;
    if (preset.id === "canyon") rivers = riverCanyon(seed, rng);
    else if (preset.id === "delta") rivers = riverDelta(seed, rng);
    else rivers = riverPlain(seed, rng);
    state.rivers = rivers;

    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const w = TF.domainWarp(x, y, seed, preset.id === "canyon" ? 10 : 7);
        const n1 = TF.fbm(w.x * 0.045, w.y * 0.045, seed, 6);
        const n2 = TF.fbm(w.x * 0.11, w.y * 0.11, seed + 91, 4);
        let z;
        if (preset.id === "plain") {
          const ridge = Math.abs(y / (n - 1) - 0.52);
          z = 22 + n1 * 28 + n2 * 8 + ridge * ridge * 210;
        } else if (preset.id === "canyon") {
          const wall = Math.abs(y / (n - 1) - 0.5);
          z = 48 + n1 * 22 + Math.pow(wall, 1.35) * 260 + n2 * 10;
          if (x < 16) z = Math.max(z, 62 + n1 * 6);
        } else {
          const coast = x / (n - 1);
          z = 3.2 + n1 * 9 + n2 * 3 + (1 - coast) * 11;
          if (x > n * 0.78) {
            z = TF.lerp(z, -1.6 + n2 * 0.8, TF.smooth((x - n * 0.78) / (n * 0.22)));
            if (z < 0.4) state.sea[y * n + x] = 1;
          }
        }
        dem[y * n + x] = z;
      }
    }

    for (let r = 0; r < rivers.length; r++) {
      carveRiver(dem, state.river, rivers[r], preset.id === "delta" ? 6.5 : 0);
    }

    if (preset.id === "canyon") {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < 15; x++) {
          const i = y * n + x;
          if (Math.abs(y - n * 0.5) < 7) {
            dem[i] = 58.5 + TF.fbm(x * 0.2, y * 0.2, seed + 4, 3) * 0.6;
            state.water[i] = 4.8;
            state.river[i] = 1;
          }
        }
      }
      for (let y = Math.round(n * 0.5) - 8; y <= Math.round(n * 0.5) + 8; y++) {
        if (y < 0 || y >= n) continue;
        dem[y * n + 15] += 9.5;
        state.levee[y * n + 15] = 4.2;
      }
    }

    if (preset.id === "delta") {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (x > n * 0.8 && dem[i] < 1.2) {
            state.sea[i] = 1;
            state.water[i] = Math.max(0.4, 1.1 - dem[i]);
          }
        }
      }
      for (let y = 4; y < n - 4; y++) {
        const x = Math.round(n * 0.76 + Math.sin(y * 0.18) * 1.4);
        for (let k = -1; k <= 1; k++) {
          const xx = TF.clamp(x + k, 0, n - 1);
          dem[y * n + xx] += 2.4;
          state.levee[y * n + xx] = Math.max(state.levee[y * n + xx], 2.6);
        }
      }
    }

    for (let i = 0; i < n * n; i++) {
      if (state.river[i] && !state.sea[i]) {
        state.water[i] = Math.max(state.water[i], preset.id === "canyon" ? 1.6 : 1.15);
      }
    }

    let zmin = Infinity;
    let zmax = -Infinity;
    for (let i = 0; i < n * n; i++) {
      if (dem[i] < zmin) zmin = dem[i];
      if (dem[i] > zmax) zmax = dem[i];
    }
    state.elevMin = zmin;
    state.elevMax = zmax;
    state.settlements = placeSettlements(preset.id, rivers, rng);
    state.facilities = placeFacilities(preset.id);
    for (let f = 0; f < state.facilities.length; f++) {
      const fac = state.facilities[f];
      fac.elev = TF.bilinear(dem, fac.x, fac.y);
    }
    fillPopulation(state, rng);
    state.demBase.set(dem);
    if (TF.captureHydrologyBase) TF.captureHydrologyBase(state);
    state.hydroDirty = true;
    state.simTime = 0;
    state.kpiHistory = [];
    return state;
  }

  TF.generateTerrain = generateTerrain;
})(window);
