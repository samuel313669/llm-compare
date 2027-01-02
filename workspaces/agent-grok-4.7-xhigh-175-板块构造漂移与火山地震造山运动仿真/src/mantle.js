(function (root) {
  const TS = (root.TectonicSim = root.TectonicSim || {});
  const M = TS.math;

  const NX = 72;
  const NZ = 32;

  function idx(i, k) {
    return k * NX + i;
  }

  function createMantle() {
    const temp = new Float32Array(NX * NZ);
    const particles = [];
    for (let k = 0; k < NZ; k++) {
      for (let i = 0; i < NX; i++) {
        const z = k / (NZ - 1);
        temp[idx(i, k)] = 280 + z * 2100 + 80 * Math.sin(i * 0.28);
      }
    }
    for (let n = 0; n < 420; n++) {
      particles.push({
        x: Math.random(),
        z: 0.12 + Math.random() * 0.84,
        life: Math.random(),
      });
    }
    return {
      temp,
      particles,
      time: 0,
      plumeX: 0.62,
      plumeOn: true,
      hotspotPulse: 0,
    };
  }

  function velocity(x, z, power, plumeX, plumeOn) {
    const p = power;
    const cell = Math.sin(Math.PI * 2.15 * x) * Math.sin(Math.PI * z);
    let u = p * 0.085 * Math.sin(Math.PI * 2.15 * x) * Math.cos(Math.PI * z);
    let w = -p * 0.07 * Math.cos(Math.PI * 2.15 * x) * Math.sin(Math.PI * z);
    const dx = x - plumeX;
    const plume = Math.exp(-(dx * dx) / 0.006) * (plumeOn ? 1 : 0.25);
    w -= p * 0.16 * plume * (1 - z * 0.35);
    u += p * 0.05 * plume * Math.sign(dx + 1e-6) * Math.exp(-Math.abs(dx) * 8);
    if (z < 0.16) {
      u *= 0.35;
      w *= 0.25;
    }
    return { u, w, cell };
  }

  function sampleTemp(state, x, z) {
    const fx = M.clamp(x, 0, 0.999) * (NX - 1);
    const fz = M.clamp(z, 0, 0.999) * (NZ - 1);
    const i0 = Math.floor(fx);
    const k0 = Math.floor(fz);
    const i1 = Math.min(NX - 1, i0 + 1);
    const k1 = Math.min(NZ - 1, k0 + 1);
    const tx = fx - i0;
    const tz = fz - k0;
    const t00 = state.temp[idx(i0, k0)];
    const t10 = state.temp[idx(i1, k0)];
    const t01 = state.temp[idx(i0, k1)];
    const t11 = state.temp[idx(i1, k1)];
    return M.lerp(M.lerp(t00, t10, tx), M.lerp(t01, t11, tx), tz);
  }

  function stepMantle(state, dt, power, extras) {
    const p = M.clamp(power, 0.2, 3);
    state.time += dt;
    if (extras && extras.plumeX != null) state.plumeX = extras.plumeX;
    if (extras && extras.plumeOn != null) state.plumeOn = extras.plumeOn;
    if (state.hotspotPulse > 0) state.hotspotPulse = Math.max(0, state.hotspotPulse - dt * 0.35);

    const next = new Float32Array(state.temp.length);
    for (let k = 0; k < NZ; k++) {
      for (let i = 0; i < NX; i++) {
        const x = i / (NX - 1);
        const z = k / (NZ - 1);
        const vel = velocity(x, z, p, state.plumeX, state.plumeOn);
        const sx = M.clamp(x - vel.u * dt * 1.8, 0, 1);
        const sz = M.clamp(z - vel.w * dt * 1.8, 0, 1);
        let t = sampleTemp(state, sx, sz);
        const left = state.temp[idx(Math.max(0, i - 1), k)];
        const right = state.temp[idx(Math.min(NX - 1, i + 1), k)];
        const up = state.temp[idx(i, Math.max(0, k - 1))];
        const dn = state.temp[idx(i, Math.min(NZ - 1, k + 1))];
        t += 0.08 * (left + right + up + dn - 4 * t);
        const ridge = extras && extras.ridgeX != null ? extras.ridgeX : 0.5;
        const dxr = x - ridge;
        t += 18 * Math.exp(-(dxr * dxr) / 0.01) * (1 - z) * p * dt * 8;
        const dxp = x - state.plumeX;
        t += (22 + state.hotspotPulse * 30) * Math.exp(-(dxp * dxp) / 0.007) * p * dt * 8;
        if (extras && extras.slab) {
          const slabX = extras.slab.x0 + extras.slab.dip * z;
          const ds = x - slabX;
          if (z > 0.08 && z < 0.72) t -= 26 * Math.exp(-(ds * ds) / 0.0035) * dt * 10;
        }
        const target = 260 + z * 2150;
        t += (target - t) * 0.015;
        next[idx(i, k)] = t;
      }
    }
    state.temp = next;

    for (const pt of state.particles) {
      const vel = velocity(pt.x, pt.z, p, state.plumeX, state.plumeOn);
      pt.x += vel.u * dt * 1.6;
      pt.z += vel.w * dt * 1.6;
      pt.life += dt * 0.15;
      if (pt.x < 0) pt.x += 1;
      if (pt.x > 1) pt.x -= 1;
      if (pt.z < 0.1 || pt.z > 0.98 || pt.life > 1) {
        pt.x = Math.random();
        pt.z = 0.18 + Math.random() * 0.78;
        pt.life = 0;
      }
    }
  }

  function meltFraction(tempC, z) {
    const solidus = 1120 + z * 380;
    return M.clamp((tempC - solidus) / 180, 0, 1);
  }

  function isotherms(state, levels) {
    const segs = [];
    for (const level of levels) {
      for (let k = 0; k < NZ - 1; k++) {
        for (let i = 0; i < NX - 1; i++) {
          const t00 = state.temp[idx(i, k)];
          const t10 = state.temp[idx(i + 1, k)];
          const t01 = state.temp[idx(i, k + 1)];
          const t11 = state.temp[idx(i + 1, k + 1)];
          const pts = [];
          const edges = [
            [t00, t10, i, k, i + 1, k],
            [t10, t11, i + 1, k, i + 1, k + 1],
            [t01, t11, i, k + 1, i + 1, k + 1],
            [t00, t01, i, k, i, k + 1],
          ];
          for (const e of edges) {
            if ((e[0] - level) * (e[1] - level) < 0) {
              const t = (level - e[0]) / (e[1] - e[0] + 1e-9);
              pts.push([
                M.lerp(e[2], e[4], t) / (NX - 1),
                M.lerp(e[3], e[5], t) / (NZ - 1),
              ]);
            }
          }
          if (pts.length >= 2) segs.push({ level, a: pts[0], b: pts[1] });
        }
      }
    }
    return segs;
  }

  function layerAt(z, crustKind) {
    if (crustKind === 'continent') {
      if (z < 0.09) return { id: 'cc', name: '大陆地壳', depthKm: z / 0.09 * 45 };
      if (z < 0.2) return { id: 'lith', name: '大陆岩石圈地幔', depthKm: 45 + ((z - 0.09) / 0.11) * 80 };
    } else {
      if (z < 0.028) return { id: 'oc', name: '大洋地壳', depthKm: (z / 0.028) * 8 };
      if (z < 0.16) return { id: 'lith', name: '大洋岩石圈', depthKm: 8 + ((z - 0.028) / 0.132) * 70 };
    }
    if (z < 0.42) return { id: 'asth', name: '软流圈', depthKm: 120 + ((z - 0.2) / 0.22) * 180 };
    if (z < 0.7) return { id: 'um', name: '上地幔过渡带', depthKm: 300 + ((z - 0.42) / 0.28) * 110 };
    return { id: 'lm', name: '下地幔', depthKm: 410 + ((z - 0.7) / 0.3) * 250 };
  }

  TS.mantle = {
    NX,
    NZ,
    createMantle,
    stepMantle,
    velocity,
    sampleTemp,
    meltFraction,
    isotherms,
    layerAt,
  };
})(globalThis);
