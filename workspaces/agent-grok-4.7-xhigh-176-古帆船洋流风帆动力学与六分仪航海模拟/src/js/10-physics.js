/* AgeOfSail Nav — sail/hull dynamics. Compass 0=N clockwise; wind FROM; x=east y=north; knots. */
(function (AOS) {
  const IN_IRONS_DEG = 35;
  const HULL_LWL_FT = 78;
  const AR = 3.2;
  const CD0 = 0.08;
  const STALL_DEG = 20;
  const OPT_AOA = 14;
  const MASS = 2.85;
  const HULL_K = 0.023;
  const AERO = 2.05;
  const MAIN_SHARE = 0.64;
  const JIB_SHARE = 0.36;

  const clamp = AOS.clamp;
  const lerp = AOS.lerp;
  const finite = (v, fb) => (Number.isFinite(v) ? v : fb);
  const signNz = (v, fb) => (v > 1e-9 ? 1 : v < -1e-9 ? -1 : fb);
  const expApproach = (cur, tgt, dt, tau) => cur + (tgt - cur) * (1 - Math.exp(-dt / Math.max(tau, 1e-4)));

  function hullSpeedKnots() {
    return 1.34 * Math.sqrt(HULL_LWL_FT);
  }

  function foldTwa(twaDeg) {
    let t = Math.abs(finite(twaDeg, 0)) % 360;
    if (t > 180) t = 360 - t;
    return t;
  }

  function apparentWind(trueFromDeg, tws, boatHdgDeg, stw) {
    const from = AOS.normDeg(finite(trueFromDeg, 0));
    const spdT = Math.max(0, finite(tws, 0));
    const hdg = AOS.normDeg(finite(boatHdgDeg, 0));
    const spdB = finite(stw, 0);
    const air = AOS.windVelFrom(from, spdT);
    const boat = AOS.velFromHdg(hdg, spdB);
    const rel = AOS.vecSub(air, boat);
    const spd = AOS.vecLen(rel);
    const dirFrom = spd < 1e-8 ? from : AOS.vecAngleDeg({ x: -rel.x, y: -rel.y });
    return {
      vx: rel.x,
      vy: rel.y,
      spd,
      dirFrom,
      twa: AOS.degDiff(from, hdg),
      awa: AOS.degDiff(dirFrom, hdg),
    };
  }

  function sailCoeffs(awaAbsDeg, aoaDeg, sailArea) {
    const awa = clamp(Math.abs(finite(awaAbsDeg, 0)), 0, 180);
    const aoa = finite(aoaDeg, 0);
    const aoaAbs = Math.abs(aoa);
    const area = Math.max(0, finite(sailArea, 1));
    const fillAwa = AOS.smoothstep(7, 19, awa);
    const fillAoa = aoa < 0 ? AOS.smoothstep(-7, -0.4, aoa) * 0.35 : AOS.smoothstep(1.1, 5.2, aoaAbs);
    const fill = clamp(fillAwa * fillAoa, 0, 1);
    const luffing = fill < 0.42 || awa < 16 || (aoaAbs < 3.2 && awa < 55);

    let clAir;
    if (aoaAbs <= STALL_DEG) {
      const x = aoaAbs / STALL_DEG;
      clAir = 1.38 * (1.18 * x - 0.18 * x * x);
    } else {
      const over = aoaAbs - STALL_DEG;
      clAir = 1.38 * Math.exp(-over / 16) * 0.82 + 0.22 * Math.sin(AOS.degToRad(Math.min(aoaAbs, 90)));
    }
    let cl = clAir * fill * (aoa < 0 ? -0.25 : 1);
    let cd = CD0 + (cl * cl) / (Math.PI * AR) + (1 - fill) * 0.38;
    const plate = Math.max(AOS.smoothstep(98, 150, awa), AOS.smoothstep(26, 68, aoaAbs));
    if (plate > 0) {
      cl *= 1 - 0.42 * plate;
      cd += (0.72 + 0.7 * Math.sin(AOS.degToRad(Math.min(aoaAbs, 90)))) * plate * Math.max(fill, 0.45);
    }
    if (luffing) {
      cl *= 0.18 + 0.22 * fill;
      cd = Math.max(cd, 0.42 + 0.2 * (1 - fill));
    }
    cl = finite(cl, 0);
    cd = clamp(finite(cd, CD0), 0.02, 2.4);
    return {
      cl,
      cd,
      lift: area * cl,
      drag: area * cd,
      fill,
      luffing,
    };
  }

  function polarShape(twaAbs) {
    const t = foldTwa(twaAbs);
    if (t < IN_IRONS_DEG) return 0;
    const beat = AOS.smoothstep(IN_IRONS_DEG, 41.5, t);
    const climb = lerp(0.72, 1, AOS.smoothstep(40, 100, t));
    const peak = 1 + 0.05 * AOS.smoothstep(88, 116, t) * (1 - AOS.smoothstep(128, 168, t));
    const run = 1 - 0.30 * AOS.smoothstep(136, 180, t);
    return clamp(beat * climb * peak * run, 0, 1.12);
  }

  function polarSpeed(twaDeg, tws, reef) {
    const r = clamp(finite(reef, 1), 0.35, 1);
    const wind = Math.max(0, finite(tws, 0));
    const hull = hullSpeedKnots() * r;
    const scale = Math.sqrt(wind / 10);
    const bsp = hull * 0.84 * polarShape(twaDeg) * scale * r;
    return clamp(finite(bsp, 0), 0, hull);
  }

  function vmgAngles(tws, reef) {
    const r = reef == null ? 1 : reef;
    const wind = Math.max(0, finite(tws, 0));
    const searchWind = wind > 0.2 ? wind : 10;
    let up = { twa: 45, vmg: -1e9, bsp: 0 };
    let dn = { twa: 150, vmg: -1e9, bsp: 0 };
    for (let t = 36; t <= 90; t += 0.5) {
      const bsp = polarSpeed(t, searchWind, r);
      const vmg = bsp * Math.cos(AOS.degToRad(t));
      if (vmg > up.vmg) up = { twa: t, vmg, bsp };
    }
    for (let t = 90; t <= 180; t += 0.5) {
      const bsp = polarSpeed(t, searchWind, r);
      const vmg = bsp * Math.cos(AOS.degToRad(180 - t));
      if (vmg > dn.vmg) dn = { twa: t, vmg, bsp };
    }
    if (wind <= 0.2) {
      up.bsp = 0;
      up.vmg = 0;
      dn.bsp = 0;
      dn.vmg = 0;
    }
    up.vmg = finite(up.vmg, 0);
    dn.vmg = finite(dn.vmg, 0);
    up.bsp = finite(up.bsp, 0);
    dn.bsp = finite(dn.bsp, 0);
    return { upwind: up, downwind: dn };
  }

  function defaultState() {
    return {
      hdg: 90,
      stw: 5.1,
      heel: 4.2,
      yawRate: 0,
      leeway: 1.6,
      rudder: 0,
      mainArea: 1,
      jibArea: 1,
      sailAngle: 18,
      autoTrim: true,
      // tackSide = sign of twa; +1 means true wind from starboard.
      tackSide: -1,
      luffing: false,
      inIrons: false,
      tacking: false,
      jibing: false,
      lift: 0,
      drag: 0,
      drive: 0,
      sideForce: 0,
      twa: -90,
      awa: -70,
      aws: 12,
      awDir: 0,
      aoa: 14,
      reef: 1,
      bsp: 5.1,
      sog: 5.1,
      cog: 90,
      heelWarn: false,
      tackTimer: 0,
      jibeTimer: 0,
      prevTwa: -90,
    };
  }

  function canvasArea(state, reef) {
    const main = clamp(finite(state.mainArea, 1), 0, 1);
    const jib = clamp(finite(state.jibArea, 1), 0, 1);
    return clamp((main * MAIN_SHARE + jib * JIB_SHARE) * reef, 0, 1.15);
  }

  function effectiveTws(env) {
    const base = Math.max(0, finite(env && env.trueWindSpd, 0));
    const g = finite(env && env.gust, 0);
    if (g >= 0 && g <= 1.5) return base * (1 + 0.18 * g);
    return Math.max(0, base + g);
  }

  function rudderEffectiveness(heel, stw) {
    const spd = Math.abs(stw);
    const steerage = AOS.smoothstep(0.04, 1.7, spd) * (0.34 + 0.66 * clamp(spd / 4.5, 0, 1));
    const h = Math.abs(heel);
    const heelLoss = h <= 28 ? 1 : clamp(1 - (h - 28) / 16, 0.22, 1);
    const stern = stw < -0.12 ? 0.55 : 1;
    return finite(steerage * heelLoss * stern, 0);
  }

  function rightingArm(heelAbs) {
    const h = clamp(heelAbs, 0, 42);
    return 1.18 + 0.018 * h - 0.00055 * h * h;
  }

  function refreshAero(state, env) {
    const tws = effectiveTws(env || {});
    const twd = AOS.normDeg(finite(env && env.trueWindDir, 0));
    const aw = apparentWind(twd, tws, state.hdg, state.stw);
    state.twa = aw.twa;
    state.awa = aw.awa;
    state.aws = aw.spd;
    state.awDir = aw.dirFrom;
    return { aw, tws, twd };
  }

  function integrate(state, ctrl, env, dt) {
    const reef = clamp(finite(ctrl && ctrl.reef, state.reef == null ? 1 : state.reef), 0.35, 1);
    state.reef = reef;
    const cmdRudder = clamp(finite(ctrl && ctrl.rudder, state.rudder), -1, 1);
    const helmRate = Math.max(0.15, finite(ctrl && ctrl.helmRate, 2.8));
    const rudderDelta = clamp(cmdRudder - state.rudder, -helmRate * dt, helmRate * dt);
    state.rudder = clamp(state.rudder + rudderDelta, -1, 1);

    const { aw } = refreshAero(state, env);
    const twaAbs = Math.abs(aw.twa);
    const awaAbs = Math.abs(aw.awa);
    const area = canvasArea(state, reef);
    const q = AERO * Math.pow(Math.max(aw.spd, 0) / 11, 2);

    if (state.autoTrim) {
      let target = clamp(awaAbs - OPT_AOA, 0, 90);
      if (state.jibeTimer > 0) target = clamp(target + 22 * (state.jibeTimer / 1.1), 0, 90);
      state.sailAngle = expApproach(state.sailAngle, target, dt, 0.38);
    }
    state.sailAngle = clamp(finite(state.sailAngle, 16), 0, 90);
    state.aoa = awaAbs - state.sailAngle;

    const coeff = sailCoeffs(awaAbs, state.aoa, area);
    const liftF = coeff.lift * q;
    const dragF = coeff.drag * q;
    const awaRad = AOS.degToRad(awaAbs);
    let drive = liftF * Math.sin(awaRad) - dragF * Math.cos(awaRad);
    let side = liftF * Math.cos(awaRad) + dragF * Math.sin(awaRad);

    const inIrons = twaAbs < IN_IRONS_DEG;
    const luffing = inIrons || coeff.luffing || awaAbs < 18 || (Math.abs(state.aoa) < 3 && awaAbs < 50);
    state.inIrons = inIrons;
    state.luffing = luffing;

    if (inIrons) {
      drive = -0.09 * q * Math.max(area, 0.15) - 0.04;
      side *= 0.12;
    } else if (luffing) {
      drive *= 0.22;
      side *= 0.35;
    }
    if (state.tackTimer > 0) drive *= 0.62 + 0.38 * (1 - state.tackTimer / 1.35);
    if (state.jibeTimer > 0) drive *= 0.74 + 0.26 * (1 - state.jibeTimer / 1.1);

    const wave = clamp(finite(env && env.wave, 0), 0, 3);
    const hs = hullSpeedKnots();
    const stw = finite(state.stw, 0);
    let hullDrag = HULL_K * stw * Math.abs(stw) + 0.038 * stw;
    hullDrag += wave * (0.045 + 0.016 * stw * stw);
    const froude = Math.abs(stw) / Math.max(hs, 0.1);
    if (froude > 0.8) {
      const x = (froude - 0.8) / 0.2;
      hullDrag += signNz(stw, 1) * (2.1 * x * x + 11 * Math.pow(Math.max(0, froude - 0.97), 2));
    }
    if (froude > 1.0) hullDrag += signNz(stw, 1) * 14 * (froude - 1.0);

    const acc = (drive - hullDrag) / MASS;
    state.stw = clamp(stw + acc * dt, -1.25, hs * 1.008);
    if (inIrons && state.stw > 0) {
      const hold = Math.abs(state.rudder) > 0.28 ? 0.045 : 0.1;
      state.stw = Math.max(-1.15, state.stw - hold * dt);
    }

    const sideAbs = Math.abs(side);
    const heelMag = clamp((sideAbs * (0.42 + 0.58 * area) * 4.6) / rightingArm(Math.abs(state.heel)), 0, 36);
    const heelTarget = -signNz(aw.twa, state.tackSide || 1) * heelMag * (luffing ? 0.35 : 1);
    state.heel = clamp(expApproach(finite(state.heel, 0), heelTarget, dt, 0.72), -40, 40);
    state.heelWarn = Math.abs(state.heel) >= 18;

    const resist = 1.15 + 0.2 * state.stw * state.stw + 0.35 * Math.abs(state.stw);
    const leeMag = clamp((sideAbs / Math.max(resist, 0.2)) * 8.4, 0, inIrons ? 18 : 14);
    const leeTarget = -signNz(aw.twa, state.tackSide || 1) * leeMag;
    state.leeway = expApproach(finite(state.leeway, 0), leeTarget, dt, 0.45);

    const yawCmd = state.rudder * state.stw * 2.48 * rudderEffectiveness(state.heel, state.stw);
    state.yawRate = expApproach(finite(state.yawRate, 0), yawCmd, dt, 0.32);
    const prevHdg = state.hdg;
    state.hdg = AOS.normDeg(state.hdg + state.yawRate * dt);

    const after = apparentWind(
      AOS.normDeg(finite(env && env.trueWindDir, 0)),
      effectiveTws(env || {}),
      state.hdg,
      state.stw
    );
    const prevTwa = finite(state.prevTwa, after.twa);
    const crossed = prevTwa * after.twa < 0;
    if (crossed && Math.abs(prevTwa) < 85 && Math.abs(after.twa) < 85) {
      state.tacking = true;
      state.tackTimer = 1.35;
      state.stw *= 0.84;
      state.yawRate *= 0.78;
    }
    if (crossed && Math.abs(prevTwa) > 100 && Math.abs(after.twa) > 100) {
      state.jibing = true;
      state.jibeTimer = 1.1;
      state.stw *= 0.86;
      state.sailAngle = clamp(state.sailAngle + 28, 0, 90);
    }
    state.tackSide = tackFromTwa(after.twa, state.tackSide);
    state.prevTwa = after.twa;
    state.twa = after.twa;
    state.awa = after.awa;
    state.aws = after.spd;
    state.awDir = after.dirFrom;

    state.tackTimer = Math.max(0, (state.tackTimer || 0) - dt);
    state.jibeTimer = Math.max(0, (state.jibeTimer || 0) - dt);
    if (state.tackTimer <= 0) state.tacking = false;
    if (state.jibeTimer <= 0) state.jibing = false;

    state.lift = finite(liftF, 0);
    state.drag = finite(dragF, 0);
    state.drive = finite(drive, 0);
    state.sideForce = finite(side, 0);
    state.bsp = state.stw;
    state.hdg = finite(state.hdg, prevHdg);

    const ctw = AOS.normDeg(state.hdg + state.leeway);
    const water = AOS.velFromHdg(ctw, state.stw);
    const cur = env && env.current ? env.current : { x: 0, y: 0 };
    const gnd = AOS.vecAdd(water, { x: finite(cur.x, 0), y: finite(cur.y, 0) });
    state.sog = AOS.vecLen(gnd);
    state.cog = state.sog < 1e-6 ? ctw : AOS.vecAngleDeg(gnd);

    state.stw = finite(state.stw, 0);
    state.heel = finite(state.heel, 0);
    state.leeway = finite(state.leeway, 0);
    state.yawRate = finite(state.yawRate, 0);
    state.sailAngle = finite(state.sailAngle, 16);
  }

  function tackFromTwa(twa, prev) {
    if (twa > 1.4) return 1;
    if (twa < -1.4) return -1;
    return prev === -1 ? -1 : 1;
  }

  function sanitizeState(s) {
    s.hdg = AOS.normDeg(finite(s.hdg, 90));
    s.stw = clamp(finite(s.stw, 0), -1.25, hullSpeedKnots() * 1.02);
    s.heel = clamp(finite(s.heel, 0), -40, 40);
    s.yawRate = finite(s.yawRate, 0);
    s.leeway = clamp(finite(s.leeway, 0), -20, 20);
    s.rudder = clamp(finite(s.rudder, 0), -1, 1);
    s.mainArea = clamp(finite(s.mainArea, 1), 0, 1);
    s.jibArea = clamp(finite(s.jibArea, 1), 0, 1);
    s.sailAngle = clamp(finite(s.sailAngle, 16), 0, 90);
    s.autoTrim = s.autoTrim !== false;
    s.tackSide = s.tackSide === -1 ? -1 : 1;
    s.tackTimer = Math.max(0, finite(s.tackTimer, 0));
    s.jibeTimer = Math.max(0, finite(s.jibeTimer, 0));
    s.prevTwa = finite(s.prevTwa, finite(s.twa, 0));
  }

  function step(state, ctrl, env, dt) {
    const s = state || defaultState();
    const c = ctrl || {};
    const e = env || {};
    sanitizeState(s);
    let remain = clamp(finite(dt, 0), 0, 6);
    if (remain <= 1e-6) {
      refreshAero(s, e);
      s.bsp = s.stw;
      return s;
    }
    const maxH = 0.05;
    while (remain > 1e-8) {
      const h = Math.min(maxH, remain);
      integrate(s, c, e, h);
      remain -= h;
    }
    return s;
  }

  function inspectPolar(state, env) {
    const s = state || defaultState();
    const e = env || {};
    const tws = effectiveTws(e);
    const reef = clamp(finite(s.reef, 1), 0.35, 1);
    const aw = apparentWind(AOS.normDeg(finite(e.trueWindDir, 0)), tws, s.hdg, s.stw);
    const area = canvasArea(s, reef);
    const aoa = Math.abs(aw.awa) - clamp(finite(s.sailAngle, 16), 0, 90);
    const coeff = sailCoeffs(Math.abs(aw.awa), aoa, area);
    const q = AERO * Math.pow(Math.max(aw.spd, 0) / 11, 2);
    const lift = coeff.lift * q;
    const drag = coeff.drag * q;
    const awaRad = AOS.degToRad(Math.abs(aw.awa));
    const drive = lift * Math.sin(awaRad) - drag * Math.cos(awaRad);
    const sideForce = lift * Math.cos(awaRad) + drag * Math.sin(awaRad);
    const vmg = vmgAngles(tws, reef);
    const samples = [];
    for (let t = 0; t <= 180; t += 5) samples.push({ twa: t, bsp: polarSpeed(t, tws, reef) });
    return {
      hullMax: hullSpeedKnots(),
      bsp: finite(s.stw, 0),
      twa: aw.twa,
      lift: finite(s.lift != null ? s.lift : lift, 0),
      drag: finite(s.drag != null ? s.drag : drag, 0),
      drive: finite(s.drive != null ? s.drive : drive, 0),
      sideForce: finite(s.sideForce != null ? s.sideForce : sideForce, 0),
      leeway: finite(s.leeway, 0),
      vmgUp: { twa: vmg.upwind.twa, vmg: vmg.upwind.vmg, bsp: vmg.upwind.bsp },
      vmgDown: { twa: vmg.downwind.twa, vmg: vmg.downwind.vmg, bsp: vmg.downwind.bsp },
      samples,
    };
  }

  AOS.Physics = {
    IN_IRONS_DEG,
    HULL_LWL_FT,
    hullSpeedKnots,
    apparentWind,
    sailCoeffs,
    polarSpeed,
    vmgAngles,
    defaultState,
    step,
    inspectPolar,
  };
})(window.AOS || (window.AOS = {}));
