/* AgeOfSail Nav — archipelago, bathymetry, currents, ship world state. */
(function (AOS) {
  const LAT0 = 24.4;
  const LON0 = 118.2;
  const DRAFT = 2.2;
  const KEDGE_DEPTH = 6;
  const TRACK_NM = 0.15;
  const TRACK_SEC = 0.4;
  const BOUNDS = { x0: -18, x1: 22, y0: -16, y1: 18 };
  const PARTICLE_VIS = 0.32;

  const islands = [
    { id: "tea", name: "茶岛", x: -6.4, y: -3.6, r: 1.52, peak: 86, port: true, lighthouse: true },
    { id: "trade", name: "贸易港", x: 8.6, y: 7.1, r: 1.82, peak: 118, port: true, lighthouse: true },
    { id: "lamp", name: "灯塔屿", x: 2.2, y: -7.5, r: 0.92, peak: 54, lighthouse: true },
    { id: "coral", name: "珊瑚浅", x: 1.6, y: 1.5, r: 1.18, peak: 8, shoal: true },
    { id: "huimin", name: "回岷屿", x: -1.9, y: 5.6, r: 1.26, peak: 72 },
    { id: "mist", name: "雾岛", x: 11.5, y: -1.9, r: 1.38, peak: 66, port: true },
    { id: "needle", name: "针礁", x: 4.8, y: 3.3, r: 0.52, peak: 5, shoal: true },
  ];

  const reefs = [
    { id: "westshoal", name: "西浅", x: -12.8, y: 1.2, r: 1.22, minDepth: 1.5 },
    { id: "eastbar", name: "东沙", x: 6.6, y: -3.4, r: 1.05, minDepth: 1.8 },
    { id: "southbank", name: "南滩", x: 7.4, y: -12.2, r: 1.34, minDepth: 1.3 },
    { id: "teareef", name: "茶岛外礁", x: -3.6, y: -1.5, r: 0.62, minDepth: 1.9 },
    { id: "tradereef", name: "港外暗沙", x: 6.2, y: 5.0, r: 0.78, minDepth: 1.6 },
  ];

  const shoals = reefs.map((r) => ({ x: r.x, y: r.y, r: r.r, d: r.minDepth, id: r.id, name: r.name }));

  const START = { x: -3.15, y: -6.35 };

  const state = {
    x: START.x,
    y: START.y,
    sog: 0,
    cog: 95,
    hdg: 95,
    aground: false,
    anchored: false,
    damage: 0,
    hideTruth: false,
  };

  const dr = { x: START.x, y: START.y };
  const track = [];
  const drTrack = [];
  const particles = [];

  let lastTrack = { x: START.x, y: START.y, t: 0 };
  let lastDr = { x: START.x, y: START.y, t: 0 };
  let lastStepT = 0;

  function coastRadius(isl, ang) {
    const n = AOS.fbm(
      isl.x * 0.27 + Math.cos(ang) * 1.65,
      isl.y * 0.27 + Math.sin(ang) * 1.65,
      3
    );
    return isl.r * (0.82 + 0.28 * n);
  }

  function toLatLon(x, y) {
    const lat = LAT0 + y / 60;
    const lon = LON0 + x / (60 * Math.cos(AOS.degToRad(lat)));
    return { lat, lon };
  }

  function toXY(lat, lon) {
    const y = (lat - LAT0) * 60;
    const x = (lon - LON0) * 60 * Math.cos(AOS.degToRad(lat));
    return { x, y };
  }

  function islandById(id) {
    if (id === "fog") id = "mist";
    if (id === "lighthouse") id = "lamp";
    if (id === "gyre") id = "huimin";
    for (let i = 0; i < islands.length; i++) {
      if (islands[i].id === id) return islands[i];
    }
    return null;
  }

  function depthAt(x, y) {
    const swell = AOS.fbm(x * 0.075, y * 0.075, 4);
    let d = AOS.clamp(48 + swell * 30, 40, 80);

    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      const dx = x - isl.x;
      const dy = y - isl.y;
      const dist = Math.hypot(dx, dy);
      const coast = coastRadius(isl, Math.atan2(dy, dx));
      const shelf = coast + (isl.shoal ? 1.55 : 0.95);
      if (dist >= shelf) continue;
      const core = isl.shoal ? 1.15 : 0.12;
      const lip = isl.shoal ? 2.6 : 2.0;
      let local;
      if (dist <= coast * 0.45) {
        local = core;
      } else if (dist <= coast) {
        const k = (dist - coast * 0.45) / (coast * 0.55);
        local = AOS.lerp(core, lip, AOS.smoothstep(0, 1, k));
      } else {
        const k = (dist - coast) / (shelf - coast);
        local = AOS.lerp(lip, d, AOS.smoothstep(0, 1, k));
      }
      if (local < d) d = local;
    }

    for (let i = 0; i < reefs.length; i++) {
      const rf = reefs[i];
      const dx = x - rf.x;
      const dy = y - rf.y;
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const n = AOS.fbm(rf.x * 0.4 + Math.cos(ang) * 1.2, rf.y * 0.4 + Math.sin(ang) * 1.2, 3);
      const rad = rf.r * (0.78 + 0.34 * n);
      const reach = rad * 1.7;
      if (dist >= reach) continue;
      const t = dist / reach;
      const shoal = AOS.lerp(rf.minDepth, Math.max(d, rf.minDepth + 4), AOS.smoothstep(0, 1, t));
      if (shoal < d) d = shoal;
    }

    return Math.max(0, d);
  }

  function currentAt(x, y, t) {
    t = t || 0;
    const tau = t * 0.012;

    let vx = -0.76 - 0.06 * Math.sin(y * 0.2 + tau);
    let vy = 0.05 * Math.sin(x * 0.13 - tau * 0.5);

    const g = islands[4];
    const gx = x - g.x;
    const gy = y - g.y;
    const gR = 4.6;
    const gAmp = 1.18 * Math.exp(-(gx * gx + gy * gy) / (gR * gR));
    vx += (-gy / gR) * gAmp;
    vy += (gx / gR) * gAmp;

    const cape = islands[2];
    const cx = x - cape.x;
    const cy = y - cape.y;
    const cR = 3.4;
    const cAmp = 0.62 * Math.exp(-(cx * cx + cy * cy) / (cR * cR));
    vx += (cy / cR) * cAmp;
    vy += (-cx / cR) * cAmp;

    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      const dx = x - isl.x;
      const dy = y - isl.y;
      const dist = Math.hypot(dx, dy);
      const coast = isl.r;
      const reach = coast * 3.3;
      if (dist < 0.05 || dist > reach) continue;
      const fall = 1 - dist / reach;
      const f2 = fall * fall;
      const tx = -dy / dist;
      const ty = dx / dist;
      const side = vx * tx + vy * ty >= 0 ? 1 : -1;
      vx += tx * side * 0.4 * f2;
      vy += ty * side * 0.4 * f2;
      vx += (dx / dist) * 0.18 * f2;
      vy += (dy / dist) * 0.18 * f2;
    }

    vx += (AOS.fbm(x * 0.12 + 3.1, y * 0.12 + tau, 3) - 0.5) * 0.24;
    vy += (AOS.fbm(x * 0.12 + 19.7, y * 0.12 - tau, 3) - 0.5) * 0.24;

    let spd = Math.hypot(vx, vy);
    if (spd < 0.4 && spd > 1e-6) {
      const k = 0.44 / spd;
      vx *= k;
      vy *= k;
      spd = 0.44;
    } else if (spd > 1.5) {
      const k = 1.42 / spd;
      vx *= k;
      vy *= k;
      spd = 1.42;
    }
    return { x: vx, y: vy, spd };
  }

  function checkAground(x, y) {
    return depthAt(x, y) < DRAFT;
  }

  function pushTrack(arr, last, x, y, t, force) {
    const dist = Math.hypot(x - last.x, y - last.y);
    const dt = Math.abs(t - last.t);
    if (!force && arr.length && dist < TRACK_NM && dt < TRACK_SEC) return;
    arr.push({ x, y, t });
    last.x = x;
    last.y = y;
    last.t = t;
  }

  function resetTracks() {
    track.length = 0;
    drTrack.length = 0;
    dr.x = state.x;
    dr.y = state.y;
    lastTrack = { x: state.x, y: state.y, t: lastStepT };
    lastDr = { x: dr.x, y: dr.y, t: lastStepT };
    track.push({ x: state.x, y: state.y, t: lastStepT });
    drTrack.push({ x: dr.x, y: dr.y, t: lastStepT });
  }

  function startPose() {
    return { x: START.x, y: START.y };
  }

  function kedge() {
    const ox = state.x;
    const oy = state.y;
    let best = null;
    for (let r = 0.1; r <= 5.4 && !best; r += 0.1) {
      const steps = Math.max(16, Math.round(r * 22));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const x = ox + Math.cos(a) * r;
        const y = oy + Math.sin(a) * r;
        if (depthAt(x, y) > KEDGE_DEPTH) {
          best = { x, y };
          break;
        }
      }
    }
    if (!best) best = { x: START.x, y: START.y };
    state.x = best.x;
    state.y = best.y;
    state.aground = checkAground(state.x, state.y);
    state.anchored = false;
    state.sog = 0;
    if (state.damage > 0) state.damage = Math.max(0.06, state.damage * 0.78);
    dr.x = state.x;
    dr.y = state.y;
    pushTrack(track, lastTrack, state.x, state.y, lastStepT, true);
    pushTrack(drTrack, lastDr, dr.x, dr.y, lastStepT, true);
    return { x: state.x, y: state.y, aground: state.aground, damage: state.damage };
  }

  function setAnchor(on) {
    state.anchored = !!on;
    if (state.anchored) state.sog = 0;
    return state.anchored;
  }

  function teleportToIsland(id) {
    const isl = islandById(id) || islands[0];
    state.x = isl.x;
    state.y = isl.y;
    state.sog = 0;
    state.anchored = false;
    state.aground = checkAground(state.x, state.y);
    if (state.aground) state.damage = Math.min(1, state.damage + 0.18);
    dr.x = state.x;
    dr.y = state.y;
    resetTracks();
    return { id: isl.id, x: state.x, y: state.y, aground: state.aground };
  }

  function readPhys(phys) {
    phys = phys || {};
    const hdg = phys.hdg != null ? phys.hdg : phys.heading != null ? phys.heading : state.hdg;
    const stw =
      phys.stw != null ? phys.stw : phys.bsp != null ? phys.bsp : phys.speed != null ? phys.speed : 0;
    const leeway = phys.leeway != null ? phys.leeway : phys.lee != null ? phys.lee : 0;
    return { hdg: AOS.normDeg(hdg || 0), stw: Math.max(0, stw || 0), leeway: leeway || 0 };
  }

  function maybeResyncJump() {
    if (!track.length) return;
    const last = track[track.length - 1];
    if (Math.hypot(state.x - last.x, state.y - last.y) > 1.25) {
      dr.x = state.x;
      dr.y = state.y;
      resetTracks();
    }
  }

  function step(physState, dt, t, currentScale) {
    dt = dt || 0;
    t = t == null ? lastStepT + dt : t;
    currentScale = currentScale == null ? 1 : currentScale;
    maybeResyncJump();
    lastStepT = t;

    const p = readPhys(physState);
    state.hdg = p.hdg;
    const hours = (dt * (AOS.TIME_SCALE || 120)) / 3600;

    if (state.anchored) {
      state.sog = 0;
      state.cog = AOS.normDeg(p.hdg + 2.2 * Math.sin(t * 0.55));
    } else if (state.aground) {
      state.sog = 0;
      state.cog = p.hdg;
    } else {
      const water = AOS.velFromHdg(p.hdg + p.leeway, p.stw);
      const cur = currentAt(state.x, state.y, t);
      const gx = water.x + cur.x * currentScale;
      const gy = water.y + cur.y * currentScale;
      state.x += gx * hours;
      state.y += gy * hours;
      state.sog = Math.hypot(gx, gy);
      state.cog = state.sog > 0.03 ? AOS.vecAngleDeg({ x: gx, y: gy }) : p.hdg;

      const drVel = AOS.velFromHdg(p.hdg, p.stw);
      dr.x += drVel.x * hours;
      dr.y += drVel.y * hours;
    }

    const wasAground = state.aground;
    if (checkAground(state.x, state.y)) {
      state.aground = true;
      state.sog = 0;
      if (!wasAground) state.damage = Math.min(1, state.damage + 0.18);
    } else {
      state.aground = false;
      if (!state.anchored && state.damage > 0) {
        state.damage = Math.max(0, state.damage - dt * 0.0012);
      }
    }

    pushTrack(track, lastTrack, state.x, state.y, t, false);
    pushTrack(drTrack, lastDr, dr.x, dr.y, t, false);
  }

  function sampleMinDepth() {
    let minD = Infinity;
    for (let i = 0; i < islands.length; i++) {
      minD = Math.min(minD, depthAt(islands[i].x, islands[i].y));
    }
    for (let i = 0; i < reefs.length; i++) {
      minD = Math.min(minD, depthAt(reefs[i].x, reefs[i].y));
    }
    for (let x = BOUNDS.x0; x <= BOUNDS.x1; x += 1.5) {
      for (let y = BOUNDS.y0; y <= BOUNDS.y1; y += 1.5) {
        minD = Math.min(minD, depthAt(x, y));
      }
    }
    return minD;
  }

  function inspect() {
    const cur = currentAt(state.x, state.y, lastStepT);
    return {
      islands: islands.length,
      minDepth: sampleMinDepth(),
      currentSpd: cur.spd,
      track: track.length,
      dr: drTrack.length,
      depth: depthAt(state.x, state.y),
    };
  }

  function spawnParticle(p) {
    p = p || {};
    p.x = BOUNDS.x0 + Math.random() * (BOUNDS.x1 - BOUNDS.x0);
    p.y = BOUNDS.y0 + Math.random() * (BOUNDS.y1 - BOUNDS.y0);
    p.life = 5 + Math.random() * 9;
    p.age = 0;
    p.spd = 0;
    return p;
  }

  function ensureParticles(n) {
    n = n == null ? 280 : n;
    while (particles.length < n) particles.push(spawnParticle({}));
    if (particles.length > n) particles.length = n;
    return particles;
  }

  function stepParticles(dt, t, scale) {
    dt = dt || 0;
    t = t || 0;
    scale = scale == null ? 1 : scale;
    if (!particles.length) ensureParticles(280);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const c = currentAt(p.x, p.y, t);
      p.x += c.x * scale * dt * PARTICLE_VIS;
      p.y += c.y * scale * dt * PARTICLE_VIS;
      p.spd = c.spd * scale;
      p.age += dt;
      p.life -= dt;
      if (
        p.life <= 0 ||
        p.x < BOUNDS.x0 ||
        p.x > BOUNDS.x1 ||
        p.y < BOUNDS.y0 ||
        p.y > BOUNDS.y1 ||
        depthAt(p.x, p.y) < 1.1
      ) {
        spawnParticle(p);
      }
    }
    return particles;
  }

  function coastOutline(isl, n) {
    n = n || 56;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const rr = coastRadius(isl, ang);
      pts.push({ x: isl.x + Math.cos(ang) * rr, y: isl.y + Math.sin(ang) * rr });
    }
    return pts;
  }

  state.aground = checkAground(state.x, state.y);
  resetTracks();
  ensureParticles(280);

  AOS.World = {
    LAT0,
    LON0,
    DRAFT,
    BOUNDS,
    islands,
    reefs,
    shoals,
    state,
    track,
    drTrack,
    dr,
    particles,
    toLatLon,
    toXY,
    islandById,
    findIsland: islandById,
    getIsland: islandById,
    startPose,
    depthAt,
    currentAt,
    checkAground,
    kedge,
    setAnchor,
    teleportToIsland,
    resetTracks,
    step,
    inspect,
    ensureParticles,
    stepParticles,
    coastRadius,
    coastOutline,
  };
})(window.AOS || (window.AOS = {}));
