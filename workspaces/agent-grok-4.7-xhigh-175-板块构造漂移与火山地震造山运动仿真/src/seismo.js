(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;

  const VP = 6.2;
  const VS = 3.55;
  const VR = 3.05;
  const SECTION_KM = 820;
  const TIME_SCALE = 40;

  function createSeismo() {
    return {
      waves: [],
      traces: { z: [], e: [], n: [] },
      t: 0,
      stationX: 0.62,
      last: null,
      arrivals: { p: null, s: null, r: null },
      sampleDt: 1 / 60,
      maxSamples: 720,
    };
  }

  function energyJoules(mw) {
    return Math.pow(10, 1.5 * mw + 4.8);
  }

  function momentFromMw(mw) {
    return Math.pow(10, 1.5 * (mw + 6.07));
  }

  function mwFromMoment(m0) {
    return (2 / 3) * Math.log10(m0) - 6.07;
  }

  function mlFromAmp(ampMm, distKm) {
    const A = Math.max(1e-4, ampMm);
    const D = Math.max(1, distKm);
    return Math.log10(A) + 2.76 * Math.log10(D) - 2.48;
  }

  function distanceKm(x0, z0, x1, z1) {
    const dx = (x1 - x0) * SECTION_KM;
    const dz = (z1 - z0) * 660;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function trigger(state, event) {
    const wave = {
      x: event.x,
      z: event.z,
      t0: state.t,
      mw: event.mw,
      depthKm: event.depthKm,
      pR: 0,
      sR: 0,
      rR: 0,
      alive: true,
    };
    state.waves.push(wave);
    state.last = {
      mw: event.mw,
      ml: event.mw - 0.12,
      depthKm: event.depthKm,
      energyJ: energyJoules(event.mw),
      moment: momentFromMw(event.mw),
      x: event.x,
      z: event.z,
      distKm: distanceKm(event.x, event.z, state.stationX, 0.02),
      sp: null,
      epiKm: null,
      peakAmp: 0,
    };
    state.arrivals = { p: null, s: null, r: null };
    return state.last;
  }

  function pushSample(arr, v, max) {
    arr.push(v);
    if (arr.length > max) arr.shift();
  }

  function stepSeismo(state, dt) {
    state.t += dt;
    const sx = state.stationX;
    const sz = 0.02;
    let vz = 0;
    let ve = 0;
    let vn = 0;

    for (const w of state.waves) {
      const tau = (state.t - w.t0) * TIME_SCALE;
      const dist = distanceKm(w.x, w.z, sx, sz);
      const tP = dist / VP;
      const tS = dist / VS;
      const tR = dist / VR;
      const amp = Math.pow(10, 0.5 * (w.mw - 5)) * 0.18;

      w.pR = (VP * tau) / SECTION_KM;
      w.sR = (VS * tau) / SECTION_KM;
      w.rR = (VR * tau) / SECTION_KM;
      if (tau > tR + 140) w.alive = false;

      if (state.last && Math.abs(state.last.x - w.x) < 1e-6) {
        if (state.arrivals.p == null && tau >= tP) state.arrivals.p = state.t;
        if (state.arrivals.s == null && tau >= tS) state.arrivals.s = state.t;
        if (state.arrivals.r == null && tau >= tR) state.arrivals.r = state.t;
      }

      const pEnv = Math.exp(-Math.pow((tau - tP) * 3.2, 2)) * amp * 0.55;
      const sEnv = Math.exp(-Math.pow((tau - tS) * 2.1, 2)) * amp * 1.15;
      const rEnv = tau > tR ? Math.exp(-(tau - tR) * 0.28) * amp * 0.9 : 0;
      const coda = tau > tS ? Math.exp(-(tau - tS) * 0.18) * amp * 0.35 * Math.sin(tau * 18) : 0;

      vz += pEnv * Math.sin(tau * 46) + sEnv * 0.35 * Math.sin(tau * 28) + rEnv * Math.sin(tau * 16);
      ve += pEnv * 0.45 * Math.sin(tau * 44) + sEnv * Math.sin(tau * 27 + 0.6) + rEnv * 0.7 * Math.sin(tau * 15);
      vn += pEnv * 0.4 * Math.cos(tau * 43) + sEnv * Math.cos(tau * 26) + rEnv * 0.65 * Math.cos(tau * 14.2) + coda;
    }
    state.waves = state.waves.filter((w) => w.alive);

    pushSample(state.traces.z, vz, state.maxSamples);
    pushSample(state.traces.e, ve, state.maxSamples);
    pushSample(state.traces.n, vn, state.maxSamples);

    const ampNow = Math.abs(vz) + Math.abs(ve) + Math.abs(vn);
    if (state.last) state.last.peakAmp = Math.max(state.last.peakAmp || 0, ampNow);

    if (state.last && state.arrivals.p != null && state.arrivals.s != null) {
      const sp = (state.arrivals.s - state.arrivals.p) * TIME_SCALE;
      state.last.sp = sp;
      const epi = sp / (1 / VS - 1 / VP);
      state.last.epiKm = epi;
      const peak = Math.max(0.04, state.last.peakAmp || 0.04);
      const ml = mlFromAmp(peak * 180, Math.max(8, epi));
      state.last.ml = M.clamp(Number.isFinite(ml) ? ml : state.last.mw - 0.15, 3.4, 8.8);
    }
  }

  function setStation(state, x) {
    state.stationX = M.clamp(x, 0.04, 0.96);
    if (state.last) {
      state.last.distKm = distanceKm(state.last.x, state.last.z, state.stationX, 0.02);
    }
  }

  TS.seismo = {
    VP,
    VS,
    VR,
    SECTION_KM,
    TIME_SCALE,
    createSeismo,
    trigger,
    stepSeismo,
    setStation,
    energyJoules,
    momentFromMw,
    mwFromMoment,
    mlFromAmp,
    distanceKm,
  };
})(globalThis);
