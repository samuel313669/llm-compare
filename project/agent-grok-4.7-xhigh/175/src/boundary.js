(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;

  const GPTS = [
    { t: 0.0, n: 1 }, { t: 0.773, n: -1 }, { t: 0.99, n: 1 }, { t: 1.07, n: -1 },
    { t: 1.201, n: 1 }, { t: 1.211, n: -1 }, { t: 1.33, n: 1 }, { t: 1.48, n: -1 },
    { t: 1.65, n: 1 }, { t: 1.88, n: -1 }, { t: 2.06, n: 1 }, { t: 2.15, n: -1 },
    { t: 2.6, n: 1 }, { t: 3.05, n: -1 }, { t: 3.22, n: 1 }, { t: 3.33, n: -1 },
    { t: 3.6, n: 1 }, { t: 4.18, n: -1 }, { t: 4.3, n: 1 }, { t: 4.49, n: -1 },
    { t: 4.62, n: 1 }, { t: 4.8, n: -1 }, { t: 4.98, n: 1 }, { t: 5.23, n: -1 },
    { t: 6.03, n: 1 }, { t: 6.27, n: -1 }, { t: 6.57, n: 1 }, { t: 6.73, n: -1 },
    { t: 7.14, n: 1 }, { t: 7.21, n: -1 }, { t: 7.53, n: 1 },
  ];

  function polarityAt(myr, enabled) {
    if (!enabled) return 1;
    const t = Math.abs(myr) % 7.53;
    let pol = 1;
    for (let i = 0; i < GPTS.length; i++) {
      if (t >= GPTS[i].t) pol = GPTS[i].n;
    }
    return pol;
  }

  function createBoundary(mode) {
    const stripes = [];
    for (let i = 0; i < 48; i++) {
      const age = i * 0.18;
      stripes.push({ age, polarity: polarityAt(age, true), width: 1 });
    }
    return {
      mode: mode || 'convergent-ocean-continent',
      time: 0,
      magma: 0.22,
      eruption: 0,
      ash: [],
      lava: 0,
      crustThick: mode === 'convergent-continent' ? 62 : 36,
      elevation: mode === 'convergent-continent' ? 4200 : 1800,
      fold: 0.2,
      thrust: 0.15,
      spreadKm: 0,
      halfRate: 1.6,
      stripes,
      polarity: 1,
      magAge: 0.12,
      stress: 0.18,
      strain: 0.1,
      locked: true,
      slip: 0,
      ruptureFlash: 0,
      benioff: [],
      slabDip: 0.42,
    };
  }

  function seedBenioff(state) {
    const list = [];
    const n = state.mode === 'convergent-continent' ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const u = 1 - t;
      const x = state.mode === 'convergent-continent'
        ? 0.38 + t * 0.32
        : u * u * 0.46 + 2 * u * t * 0.58 + t * t * 0.72;
      const z = state.mode === 'convergent-continent'
        ? 0.04 + t * 0.16
        : u * u * 0.04 + 2 * u * t * 0.28 + t * t * 0.62;
      list.push({
        x,
        z,
        depth: 12 + t * (state.mode === 'convergent-continent' ? 70 : 520),
        mag: 4.2 + (i % 5) * 0.35,
        age: Math.random(),
      });
    }
    state.benioff = list;
  }

  function setMode(state, mode) {
    state.mode = mode;
    if (mode === 'convergent-continent') {
      state.crustThick = Math.max(state.crustThick, 58);
      state.elevation = Math.max(state.elevation, 3800);
      state.magma = 0.12;
      state.eruption = 0;
      state.lava = 0;
    }
    if (mode.indexOf('convergent') === 0) seedBenioff(state);
    if (mode === 'divergent') {
      state.elevation =  -1800;
    }
    if (mode === 'transform') {
      state.elevation = 600;
      state.stress = Math.max(state.stress, 0.2);
    }
  }

  function triggerEruption(state) {
    state.eruption = 1;
    state.magma = Math.min(1, state.magma + 0.35);
    state.lava = 1;
    for (let i = 0; i < 28; i++) {
      state.ash.push({
        x: 0.62 + (Math.random() - 0.5) * 0.04,
        z: 0.02,
        vx: (Math.random() - 0.5) * 0.08,
        vz: -0.12 - Math.random() * 0.18,
        life: 1,
      });
    }
  }

  function stepBoundary(state, dt, params) {
    const drift = params.driftRate;
    const friction = params.friction;
    const geomag = params.geomag;
    state.time += dt;
    state.magAge += dt * 0.045 * drift;
    state.polarity = polarityAt(state.magAge, geomag);
    state.ruptureFlash = Math.max(0, state.ruptureFlash - dt * 1.8);

    if (state.mode.indexOf('convergent') === 0) {
      const rate = 0.045 * drift;
      if (state.mode === 'convergent-continent') {
        state.fold = M.clamp(state.fold + dt * 0.035 * drift, 0, 1);
        state.thrust = M.clamp(state.thrust + dt * 0.03 * drift, 0, 1);
        state.crustThick = M.clamp(state.crustThick + dt * 1.8 * drift, 50, 78);
        state.elevation = M.clamp(state.elevation + dt * 42 * drift, 3000, 8848);
        state.magma = M.clamp(state.magma + dt * 0.01, 0.08, 0.4);
      } else {
        state.magma = M.clamp(state.magma + dt * 0.05 * drift, 0.35, 0.95);
        if (state.eruption < 0.18) state.eruption = 0.28 + 0.12 * (0.5 + 0.5 * Math.sin(state.time * 1.6));
        if (state.magma > 0.78 && state.eruption < 0.55 && Math.random() < dt * 0.35) {
          triggerEruption(state);
        }
        state.elevation = state.mode === 'convergent-ocean-ocean' ? 1400 + state.magma * 900 : 2200 + state.magma * 1600;
        state.crustThick = state.mode === 'convergent-ocean-ocean' ? 18 : 38;
      }
      if (!state.benioff.length) seedBenioff(state);
      for (const q of state.benioff) q.age += dt * 0.2;
      state.spreadKm += rate * dt * 8;
    }

    if (state.mode === 'divergent') {
      state.halfRate = 1.4 + drift * 1.1;
      state.spreadKm += state.halfRate * dt * 0.35;
      state.magma = 0.7 + 0.2 * Math.sin(state.time * 1.4);
      state.elevation = -2200 + Math.sin(state.time) * 80;
      if (state.stripes.length === 0 || state.spreadKm > 0.55) {
        state.spreadKm = 0;
        state.stripes.unshift({ age: 0, polarity: state.polarity, width: 1 });
        if (state.stripes.length > 56) state.stripes.pop();
      }
      for (const s of state.stripes) s.age += dt * 0.045 * drift;
    }

    if (state.mode === 'transform') {
      const loading = 0.085 * drift;
      if (state.locked) {
        state.stress += loading * dt;
        state.strain = state.stress / Math.max(0.2, friction);
        if (state.stress >= friction) {
          rupture(state);
        }
      } else {
        state.slip += dt * 0.8;
        state.stress = Math.max(0.08, state.stress - dt * 0.9);
        if (state.stress <= 0.12) {
          state.locked = true;
          state.slip *= 0.2;
        }
      }
    }

    if (state.eruption > 0) state.eruption = Math.max(0, state.eruption - dt * 0.22);
    if (state.lava > 0) state.lava = Math.max(0, state.lava - dt * 0.08);
    for (const a of state.ash) {
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      a.vz += 0.08 * dt;
      a.life -= dt * 0.35;
    }
    state.ash = state.ash.filter((a) => a.life > 0 && a.z < 0.2);
  }

  function rupture(state) {
    const drop = state.stress;
    state.stress = 0.1 + Math.random() * 0.05;
    state.locked = false;
    state.ruptureFlash = 1;
    state.slip += 0.35 + drop * 0.4;
    const mw = M.clamp(5.1 + drop * 3.4 + state.slip * 0.4, 4.8, 8.4);
    return {
      mw,
      depthKm: 8 + Math.random() * 10,
      x: 0.5,
      z: 0.06,
      drop,
    };
  }

  function forceRupture(state) {
    state.stress = Math.max(state.stress, 0.72);
    return rupture(state);
  }

  function heatFlow(ageMyr) {
    const a = Math.max(0.05, ageMyr);
    return 470 / Math.sqrt(a);
  }

  function crustAgeAt(state, x) {
    const dist = Math.abs(x - 0.5);
    return dist * 18;
  }

  TS.boundary = {
    GPTS,
    polarityAt,
    createBoundary,
    setMode,
    stepBoundary,
    triggerEruption,
    rupture,
    forceRupture,
    heatFlow,
    crustAgeAt,
    seedBenioff,
  };
})(globalThis);
