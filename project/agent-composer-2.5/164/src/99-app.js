(() => {
  'use strict';

  /* =====================================================================
   * 1. CONSTANTS & DETERMINISTIC RNG
   * ===================================================================== */
  const N_POP = 680;
  const HORIZON_DAYS = 120;
  const BASE_BEDS = 18;
  const VE_INF = 0.68;          // Sterilizing infection-blocking efficacy
  const VE_SEV_MULT = 0.10;     // Residual severe risk for breakthrough vaccinated cases (90% VE_sev)
  const VAX_SUSC_MULT = 0.72;   // Residual infection risk for vaccinated non-sterilized S_v
  const H_LEAKAGE = 0.05;       // Minor ward/nosocomial transmission multiplier from H
  const H_STAY_DAYS = 12.0;     // Average hospital/ICU stay (1 / gamma_H)
  const GAMMA_H = 1 / H_STAY_DAYS;

  const S = 0, E = 1, I = 2, H = 3, R = 4, D = 5;
  const STATE_NAMES = ['易感者 S', '潜伏期 E', '感染者 I', '重症/住院 H', '康复/免疫 R', '病亡 D'];
  const STATE_COLORS = ['#5ca4f5', '#f5a623', '#ef4444', '#a855f7', '#10b981', '#64748b'];

  const ROLE_NAMES = ['儿童/学生', '上班族', '自由职业/居民', '居家留守'];
  const SEED_E0 = 8;
  const SEED_I0 = 10;

  // Logical city coordinate system (scaled crisply to any Canvas size)
  const WORLD_W = 1000;
  const WORLD_H = 760;

  const DISTRICTS = [
    { id: 0, code: 'H1', type: 'home',     name: '北苑社区',   x: 155, y: 150, rx: 86, ry: 66, color: '#1e3a5f' },
    { id: 1, code: 'H2', type: 'home',     name: '松岭新村',   x: 470, y: 118, rx: 86, ry: 58, color: '#1e3a5f' },
    { id: 2, code: 'H3', type: 'home',     name: '东郊嘉园',   x: 825, y: 145, rx: 86, ry: 64, color: '#1e3a5f' },
    { id: 3, code: 'H4', type: 'home',     name: '西湖寓苑',   x: 150, y: 610, rx: 86, ry: 66, color: '#1e3a5f' },
    { id: 4, code: 'H5', type: 'home',     name: '滨江花城',   x: 465, y: 642, rx: 86, ry: 58, color: '#1e3a5f' },
    { id: 5, code: 'H6', type: 'home',     name: '南山公寓',   x: 830, y: 655, rx: 82, ry: 52, color: '#1e3a5f' },
    { id: 6, code: 'S1', type: 'school',   name: '第一中学',   x: 270, y: 315, rx: 64, ry: 48, color: '#1e3a4c' },
    { id: 7, code: 'S2', type: 'school',   name: '实验小学',   x: 665, y: 500, rx: 62, ry: 46, color: '#1e3a4c' },
    { id: 8, code: 'HUB', type: 'hub',     name: '中央交通枢纽', x: 485, y: 375, rx: 82, ry: 62, color: '#27314f' },
    { id: 9, code: 'OFF', type: 'office',  name: '商务办公区', x: 745, y: 300, rx: 74, ry: 54, color: '#212f4a' },
    { id: 10, code: 'MKT', type: 'market', name: '综合商圈集市', x: 265, y: 505, rx: 68, ry: 46, color: '#2c3448' },
    { id: 11, code: 'HOS', type: 'hospital', name: '中心医院 & ICU', x: 862, y: 465, rx: 98, ry: 90, color: '#2b1e3f' }
  ];

  const HOME_IDS = [0, 1, 2, 3, 4, 5];
  const SCHOOL_IDS = [6, 7];
  const HUB_ID = 8;
  const OFFICE_ID = 9;
  const MARKET_ID = 10;
  const HOSP_ID = 11;

  // Deterministic PRNG (Mulberry32) so resets & preset replays are crisp and comparable
  function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* =====================================================================
   * 2. DISEASE PARAMETERS, POLICIES & PRESETS
   * ===================================================================== */
  const DEFAULT_PARAMS = {
    R0: 2.8,
    latentDays: 4.0,
    infectDays: 6.0,
    pSev: 0.18,
    ifrCare: 0.12,
    ifrOver: 0.45
  };

  const PRESETS = {
    unmitigated: {
      name: '无干预传播',
      short: '无干预',
      params: { ...DEFAULT_PARAMS },
      policies: {
        maskOn: false, mask: 0.50,
        mobilityOn: false, mobility: 0.45,
        tracingOn: false, tracing: 0.35,
        vaxOn: false, vaxRate: 0.016, vaxStart: 0,
        lockdownOn: false, lockdown: 0.60,
        surgeOn: false, surge: 0.25
      },
      delayedTrigger: null
    },
    flatten: {
      name: '温和阶梯防控',
      short: '温和防控',
      params: { ...DEFAULT_PARAMS },
      policies: {
        maskOn: true, mask: 0.50,
        mobilityOn: true, mobility: 0.45,
        tracingOn: true, tracing: 0.35,
        vaxOn: false, vaxRate: 0.016, vaxStart: 0,
        lockdownOn: false, lockdown: 0.60,
        surgeOn: true, surge: 0.25
      },
      delayedTrigger: null
    },
    delayed: {
      name: '延迟封控',
      short: '延迟封控',
      params: { ...DEFAULT_PARAMS },
      policies: {
        maskOn: false, mask: 0.75,
        mobilityOn: false, mobility: 0.70,
        tracingOn: false, tracing: 0.65,
        vaxOn: false, vaxRate: 0.014, vaxStart: 20,
        lockdownOn: false, lockdown: 0.75,
        surgeOn: false, surge: 0.50
      },
      delayedTrigger: {
        day: 18,
        applied: false,
        cancelled: false,
        initial: {
          maskOn: false, mask: 0.75,
          mobilityOn: false, mobility: 0.70,
          tracingOn: false, tracing: 0.65,
          vaxOn: false, vaxRate: 0.014, vaxStart: 20,
          lockdownOn: false, lockdown: 0.75,
          surgeOn: false, surge: 0.50
        },
        target: {
          maskOn: true, mask: 0.75,
          mobilityOn: true, mobility: 0.70,
          tracingOn: true, tracing: 0.65,
          vaxOn: true, vaxRate: 0.014, vaxStart: 20,
          lockdownOn: true, lockdown: 0.75,
          surgeOn: true, surge: 0.50
        }
      }
    },
    variant: {
      name: '高R₀变异波',
      short: '高R₀变异',
      params: {
        R0: 4.6,
        latentDays: 3.0,
        infectDays: 6.5,
        pSev: 0.18,
        ifrCare: 0.12,
        ifrOver: 0.44
      },
      policies: {
        maskOn: true, mask: 0.40,
        mobilityOn: true, mobility: 0.25,
        tracingOn: true, tracing: 0.30,
        vaxOn: true, vaxRate: 0.012, vaxStart: 14,
        lockdownOn: false, lockdown: 0.60,
        surgeOn: true, surge: 0.25
      },
      delayedTrigger: null
    },
    vaccine: {
      name: '精准流调+疫苗',
      short: '精准+疫苗',
      params: { ...DEFAULT_PARAMS },
      policies: {
        maskOn: true, mask: 0.55,
        mobilityOn: true, mobility: 0.20,
        tracingOn: true, tracing: 0.75,
        vaxOn: true, vaxRate: 0.022, vaxStart: 2,
        lockdownOn: false, lockdown: 0.50,
        surgeOn: true, surge: 0.25
      },
      delayedTrigger: null
    },
    lockdown: {
      name: '严格封控保底',
      short: '严格封控',
      params: { ...DEFAULT_PARAMS },
      policies: {
        maskOn: true, mask: 0.85,
        mobilityOn: true, mobility: 0.85,
        tracingOn: true, tracing: 0.85,
        vaxOn: true, vaxRate: 0.008, vaxStart: 10,
        lockdownOn: true, lockdown: 0.85,
        surgeOn: true, surge: 0.50
      },
      delayedTrigger: null
    }
  };

  /* =====================================================================
   * 3. SHARED POLICY MULTIPLIERS & ECONOMY MODEL
   * ===================================================================== */
  function effPolicies(pol, day, delayedSpec) {
    // Support delayed lockdown schedule accurately across both t < day and t >= day even after trigger fires
    let p = pol;
    if (delayedSpec && !delayedSpec.cancelled) {
      p = day >= delayedSpec.day ? delayedSpec.target : (delayedSpec.initial || pol);
    }
    const mask = p.maskOn ? p.mask : 0;
    const mob = p.mobilityOn ? p.mobility : 0;
    const trace = p.tracingOn ? p.tracing : 0;
    const vaxActive = p.vaxOn && day >= (p.vaxStart || 0);
    const vaxRate = vaxActive ? p.vaxRate : 0;
    const lock = p.lockdownOn ? p.lockdown : 0;
    const surge = p.surgeOn ? p.surge : 0;

    const mMask = 1 - 0.56 * mask;
    // Diminishing overlap between mobility restriction & lockdown (household floor preserved)
    const moveReduction = 1 - (1 - 0.50 * mob) * (1 - 0.46 * lock);
    const mMove = 1 - 0.78 * moveReduction;
    const mTrace = 1 - 0.54 * trace;
    const betaMult = mMask * mMove * mTrace;
    const icuCap = Math.round(BASE_BEDS * (1 + surge));

    const policyDrag =
      mask * 4.0 +
      mob * 28.0 +
      trace * 7.0 +
      (vaxActive ? (vaxRate / 0.03) * 3.0 : 0) +
      lock * 38.0 +
      (surge / 1.25) * 4.0;

    return { mask, mob, trace, vaxActive, vaxRate, lock, surge, mMask, mMove, mTrace, betaMult, icuCap, policyDrag };
  }

  function calcEconomy(policyDrag, Icount, Hcount, Dcount, icuCap) {
    const sickDrag = 62.0 * ((Icount + 1.8 * Hcount) / N_POP);
    const overloadDrag = Hcount > icuCap ? 14.0 : 0;
    const deathDrag = 240.0 * (Dcount / N_POP);
    return Math.max(0, Math.min(100, 100 - policyDrag - sickDrag - overloadDrag - deathDrag));
  }

  /* =====================================================================
   * 4. EXACT COUPLED RK4 SEIRHD ODE SOLVER
   *    State vector y = [Su, Sv, E, I, H, R, D]  (sum === N_POP identically!)
   * ===================================================================== */
  function odeDerivs(y, t, params, pol, delayedSpec) {
    const Su = Math.max(0, y[0]);
    const Sv = Math.max(0, y[1]);
    const Ev = Math.max(0, y[2]);
    const Iv = Math.max(0, y[3]);
    const Hv = Math.max(0, y[4]);

    const sigma = 1 / params.latentDays;
    const gamma = 1 / params.infectDays;
    const beta0 = params.R0 * gamma;
    const ep = effPolicies(pol, t, delayedSpec);
    const betaEff = beta0 * ep.betaMult;

    const foi = betaEff * (Iv + H_LEAKAGE * Hv) / N_POP;
    const infU = foi * Su;
    const infV = foi * VAX_SUSC_MULT * Sv;
    const infTotal = infU + infV;

    // Smoothly saturate daily vaccination dose when Su nears 0
    const vaxOut = ep.vaxRate > 0 ? ep.vaxRate * N_POP * (Su / (Su + 1.5)) : 0;

    // Severe hospitalization fraction adjusted by share of breakthrough vaccinated infections
    const vFrac = infTotal > 1e-12 ? (infV / infTotal) : (VAX_SUSC_MULT * Sv / Math.max(Su + VAX_SUSC_MULT * Sv, 1e-9));
    const pSevEff = params.pSev * ((1 - vFrac) + VE_SEV_MULT * vFrac);

    // ICU capacity saturation drives excess mortality smoothly
    const occCareFrac = Hv > 1e-9 ? Math.min(1, ep.icuCap / Hv) : 1;
    const ifrEff = occCareFrac * params.ifrCare + (1 - occCareFrac) * params.ifrOver;

    const eToI = sigma * Ev;
    const iOut = gamma * Iv;
    const iToH = pSevEff * iOut;
    const iToR = (1 - pSevEff) * iOut;
    const hOut = GAMMA_H * Hv;
    const hToD = ifrEff * hOut;
    const hToR = (1 - ifrEff) * hOut;

    return [
      -infU - vaxOut,                         // dSu
      -infV + (1 - VE_INF) * vaxOut,          // dSv
      infTotal - eToI,                        // dE
      eToI - iOut,                            // dI
      iToH - hOut,                            // dH
      VE_INF * vaxOut + iToR + hToR,          // dR
      hToD                                    // dD
    ];
  }

  function conserveOdeVec(y) {
    let sum = 0;
    for (let k = 0; k < 7; k++) {
      if (!Number.isFinite(y[k]) || y[k] < 0) y[k] = 0;
      sum += y[k];
    }
    if (sum > 0) {
      const scale = N_POP / sum;
      for (let k = 0; k < 7; k++) y[k] *= scale;
    } else {
      y[0] = N_POP;
    }
    return y;
  }

  function rk4Step(y, t, dt, params, pol, delayedSpec) {
    const k1 = odeDerivs(y, t, params, pol, delayedSpec);
    const y2 = new Array(7);
    for (let i = 0; i < 7; i++) y2[i] = y[i] + 0.5 * dt * k1[i];
    const k2 = odeDerivs(y2, t + 0.5 * dt, params, pol, delayedSpec);
    const y3 = new Array(7);
    for (let i = 0; i < 7; i++) y3[i] = y[i] + 0.5 * dt * k2[i];
    const k3 = odeDerivs(y3, t + 0.5 * dt, params, pol, delayedSpec);
    const y4 = new Array(7);
    for (let i = 0; i < 7; i++) y4[i] = y[i] + dt * k3[i];
    const k4 = odeDerivs(y4, t + dt, params, pol, delayedSpec);
    const out = new Array(7);
    for (let i = 0; i < 7; i++) {
      out[i] = y[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }
    return conserveOdeVec(out);
  }

  function solveOdeHorizon(params, pol, delayedSpec = null, startState = null, startDay = 0, totalDays = HORIZON_DAYS) {
    const y = startState
      ? startState.slice()
      : [N_POP - SEED_E0 - SEED_I0, 0, SEED_E0, SEED_I0, 0, 0, 0];
    const dt = 0.05;
    const subSteps = Math.round(1 / dt);
    const points = [];
    let cumInc = y[2] + y[3] + y[4] + y[5] + y[6];
    let peakActive = y[3] + y[4];
    let peakDay = startDay;
    let peakH = y[4];
    let overflowDays = 0;
    let ecoSum = 0;
    let rtSubDay = null;
    let lastDayInc = 0;

    const record = (day, prevCum) => {
      const ep = effPolicies(pol, day, delayedSpec);
      const gamma = 1 / params.infectDays;
      const betaEff = params.R0 * gamma * ep.betaMult;
      const sEffFrac = (y[0] + VAX_SUSC_MULT * y[1]) / N_POP;
      const rt = (betaEff / gamma) * sEffFrac;
      const active = y[3] + y[4];
      const eco = calcEconomy(ep.policyDrag, y[3], y[4], y[6], ep.icuCap);
      const curTotalInf = y[2] + y[3] + y[4] + y[6] + Math.max(0, y[5]);
      // Track daily new exposed accurately via auxiliary integral below
      const dailyNew = lastDayInc;
      if (active > peakActive) { peakActive = active; peakDay = day; }
      if (y[4] > peakH) peakH = y[4];
      if (y[4] > ep.icuCap) overflowDays++;
      if (rtSubDay === null && rt < 1.0 && day > 0) rtSubDay = day;
      ecoSum += eco;
      points.push({
        day,
        Su: y[0], Sv: y[1], S: y[0] + y[1],
        E: y[2], I: y[3], H: y[4], R: y[5], D: y[6],
        rt, eco, icuCap: ep.icuCap, betaEff,
        dailyNew,
        attack: Math.min(1, curTotalInf / N_POP)
      });
    };

    record(startDay, cumInc);
    for (let d = Math.floor(startDay) + 1; d <= totalDays; d++) {
      let stepInc = 0;
      const tStart = d === Math.floor(startDay) + 1 ? startDay : d - 1;
      const dur = d - tStart;
      const nSub = Math.max(1, Math.round(dur * subSteps));
      const h = dur / nSub;
      for (let s = 0; s < nSub; s++) {
        const t = tStart + s * h;
        const ep = effPolicies(pol, t, delayedSpec);
        const betaEff = params.R0 * (1 / params.infectDays) * ep.betaMult;
        const foi = betaEff * (y[3] + H_LEAKAGE * y[4]) / N_POP;
        stepInc += h * foi * (y[0] + VAX_SUSC_MULT * y[1]);
        const nextY = rk4Step(y, t, h, params, pol, delayedSpec);
        for (let i = 0; i < 7; i++) y[i] = nextY[i];
      }
      lastDayInc = stepInc;
      cumInc += stepInc;
      record(d, cumInc);
    }

    const last = points[points.length - 1];
    return {
      points,
      metrics: {
        peakActive,
        peakDay,
        peakH,
        deaths: last.D,
        finalAttack: Math.min(1, cumInc / N_POP),
        avgEco: ecoSum / Math.max(1, points.length),
        overflowDays,
        rtSubDay: rtSubDay === null ? totalDays : rtSubDay
      }
    };
  }

  /* =====================================================================
   * 5. APPLICATION STATE
   * ===================================================================== */
  const state = {
    presetKey: 'flatten',
    params: { ...PRESETS.flatten.params },
    policies: { ...PRESETS.flatten.policies },
    delayedTrigger: null,
    playing: true,
    speed: 1,
    day: 0,
    simTick: 0,
    stackSource: 'abm',      // 'abm' | 'ode'
    dualMode: 'active',      // 'active' | 'icu' | 'daily'
    showWaves: true,
    showTrails: false,
    showLabels: true,
    ghostLocked: false,
    ghostLabel: '无干预',
    ghostHorizon: null,
    currentHorizon: null,
    liveOdeY: [N_POP - SEED_E0 - SEED_I0, 0, SEED_E0, SEED_I0, 0, 0, 0],
    liveOdeDailyIncAcc: 0,
    liveOdeLastRecordedDay: 0,
    odeHistory: [],
    abmHistory: [],
    agents: [],
    flashes: [],
    ambulances: [],
    selectedAgentId: -1,
    infEvents: 0,
    dailyNewAbmAcc: 0,
    peakActiveAbm: SEED_I0,
    rtCrossDay: null,
    recentSecInf: [],         // rolling secondary infection window for ABM empirical Rt
    lastSecRt: 1.5,
    ecoSumAbm: 0,
    ecoSamplesAbm: 0,
    rng: makeRng(20261225),
    hoverDayStack: null,
    hoverDayDual: null,
    hoverDayRt: null,
    fpsSmooth: 60,
    lastFrameTs: 0,
    accumDay: 0,
    uiTick: 0
  };

  /* =====================================================================
   * 6. SPATIAL AGENT-BASED CITY SIMULATOR (N = 680)
   * ===================================================================== */
  function pointInEllipse(cx, cy, rx, ry, rng, margin = 0.85) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * margin;
    return {
      x: cx + Math.cos(a) * rx * rad,
      y: cy + Math.sin(a) * ry * rad
    };
  }

  function assignAgents() {
    const rng = makeRng(20261225);
    state.rng = rng;
    const agents = [];
    for (let i = 0; i < N_POP; i++) {
      const homeId = HOME_IDS[i % HOME_IDS.length];
      const home = DISTRICTS[homeId];
      const pos = pointInEllipse(home.x, home.y, home.rx, home.ry, rng, 0.86);

      // Roles: 20% students, 48% office commuters, 18% flexible/market, 14% home-based residents
      const rRoll = rng();
      let role = 1;
      let workId = OFFICE_ID;
      if (rRoll < 0.20) {
        role = 0;
        workId = SCHOOL_IDS[i % SCHOOL_IDS.length];
      } else if (rRoll > 0.86) {
        role = 3;
        workId = homeId;
      } else if (rRoll > 0.68) {
        role = 2;
        workId = (i % 2 === 0) ? MARKET_ID : HUB_ID;
      }

      const goesHub = role !== 3 && rng() < 0.56;
      const hubSlot = 0.42 + rng() * 0.24; // midday/evening stopover rhythm
      const speedJitter = 0.82 + rng() * 0.38;
      const jitterX = (rng() - 0.5) * 14;
      const jitterY = (rng() - 0.5) * 14;

      agents.push({
        id: i,
        role,
        homeId,
        workId,
        targetId: homeId,
        x: pos.x,
        y: pos.y,
        tx: pos.x,
        ty: pos.y,
        vx: 0,
        vy: 0,
        homeOffsetX: pos.x - home.x,
        homeOffsetY: pos.y - home.y,
        speed: speedJitter,
        jitterX,
        jitterY,
        goesHub,
        hubSlot,
        state: S,
        stateDays: 0,
        duration: 4.0,
        masked: false,
        vaccinated: false,
        vaxImmune: false,
        isolated: false,
        quarantineCheckTimer: 0,
        inBed: false,
        bedSlot: -1,
        secondaryInf: 0,
        wavePhase: rng() * Math.PI * 2,
        trail: [],
        severeFlag: false
      });
    }

    // Seed initial outbreak spread across Central Hub + 2 residential blocks for lively frame-1 emergence
    const seedOrder = [];
    for (let i = 0; i < N_POP; i++) {
      if (i % 34 === 3 || i % 34 === 17) seedOrder.push(i);
    }
    let idx = 0;
    for (let k = 0; k < SEED_I0 && idx < seedOrder.length; k++, idx++) {
      const ag = agents[seedOrder[idx]];
      ag.state = I;
      ag.stateDays = rng() * 1.4;
      ag.duration = sampleExp(state.params.infectDays, rng, 0.5, 2.0);
      // Place half of initial infectious near Central Hub / Market so ripples shine immediately
      if (k < 4) {
        const p = pointInEllipse(DISTRICTS[HUB_ID].x, DISTRICTS[HUB_ID].y, 48, 36, rng);
        ag.x = p.x; ag.y = p.y; ag.targetId = HUB_ID;
      } else if (k < 6) {
        const p = pointInEllipse(DISTRICTS[SCHOOL_IDS[k - 4]].x, DISTRICTS[SCHOOL_IDS[k - 4]].y, 34, 24, rng);
        ag.x = p.x; ag.y = p.y; ag.targetId = SCHOOL_IDS[k - 4];
      }
    }
    for (let k = 0; k < SEED_E0 && idx < seedOrder.length; k++, idx++) {
      const ag = agents[seedOrder[idx]];
      ag.state = E;
      ag.stateDays = rng() * 1.2;
      ag.duration = sampleExp(state.params.latentDays, rng, 0.5, 2.0);
    }

    state.agents = agents;
    state.flashes = [];
    state.ambulances = [];
  }

  function sampleExp(mean, rng, minF = 0.4, maxF = 2.6) {
    // Erlang-2 / Gamma-like concentrated epidemiological dwell time for realistic curve shape
    const u = Math.max(1e-6, rng() * rng());
    const val = -0.5 * mean * Math.log(u);
    return Math.max(mean * minF, Math.min(mean * maxF, val));
  }

  function getSchedulePhase(tod) {
    if (tod < 0.29) return { label: '夜间归巢', icon: '🌙', mode: 'home' };
    if (tod < 0.48) return { label: '晨间通勤', icon: '🏠→🏢', mode: 'work' };
    if (tod < 0.72) return { label: '午间枢纽', icon: '🏙 枢纽', mode: 'hub' };
    if (tod < 0.88) return { label: '晚间集散', icon: '🛍 商圈', mode: 'market' };
    return { label: '归家静息', icon: '🏠 居家', mode: 'home' };
  }

  function chooseTarget(ag, tod, ep, rng) {
    if (ag.state === H) {
      return HOSP_ID;
    }
    if (ag.state === D || ag.isolated) {
      return ag.homeId;
    }
    const phase = getSchedulePhase(tod);
    if (phase.mode === 'home') return ag.homeId;
    if (ag.role === 3 && rng() < 0.78) return ag.homeId;

    // Cross-district lockdown keeps a large share home inside quarantine fences
    const lockStayProb = ep.lock * 0.82;
    if (rng() < lockStayProb) return ag.homeId;

    if (phase.mode === 'work') {
      if (ag.role === 0 || ag.role === 1) {
        if (rng() < ep.mob * 0.78) return ag.homeId;
        return ag.workId;
      }
      if (rng() < ep.mob * 0.65) return ag.homeId;
      return ag.goesHub ? HUB_ID : MARKET_ID;
    }
    if (phase.mode === 'hub') {
      if (rng() < ep.mob * 0.74) return ag.homeId;
      return ag.goesHub ? HUB_ID : ag.workId;
    }
    // Evening market / hub stopover
    if (rng() < ep.mob * 0.62) return ag.homeId;
    return rng() < 0.55 ? MARKET_ID : HUB_ID;
  }

  function countAgents() {
    const c = [0, 0, 0, 0, 0, 0];
    let vaxCount = 0;
    let inBed = 0;
    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      c[a.state]++;
      if (a.vaccinated || a.vaxImmune) vaxCount++;
      if (a.state === H && a.inBed) inBed++;
    }
    return { S: c[0], E: c[1], I: c[2], H: c[3], R: c[4], D: c[5], vaxCount, inBed, sum: c[0]+c[1]+c[2]+c[3]+c[4]+c[5] };
  }

  function hospitalSlotPos(slotIdx, totalCap) {
    // Neat visual bed matrix inside center hospital box
    const hosp = DISTRICTS[HOSP_ID];
    const cols = Math.max(6, Math.ceil(Math.sqrt(totalCap * 1.3)));
    const rows = Math.ceil(totalCap / cols);
    const col = slotIdx % cols;
    const row = Math.floor(slotIdx / cols);
    const padX = 18;
    const padTop = 32;
    const w = hosp.rx * 2 - padX * 2;
    const h = hosp.ry * 2 - padTop - 22;
    const cellW = w / cols;
    const cellH = Math.min(20, h / Math.max(1, rows));
    return {
      x: hosp.x - hosp.rx + padX + (col + 0.5) * cellW,
      y: hosp.y - hosp.ry + padTop + (row + 0.5) * cellH,
      cellW: Math.max(10, cellW - 3),
      cellH: Math.max(8, cellH - 3)
    };
  }

  function allocateHospitalBeds(icuCap) {
    const occupied = new Set();
    let bedUsers = 0;
    // Retain existing valid beds first
    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      if (a.state === H && a.inBed) {
        if (a.bedSlot >= 0 && a.bedSlot < icuCap && !occupied.has(a.bedSlot) && bedUsers < icuCap) {
          occupied.add(a.bedSlot);
          bedUsers++;
        } else {
          a.inBed = false;
          a.bedSlot = -1;
        }
      }
    }
    // Fill free beds with waiting severe patients
    for (let i = 0; i < state.agents.length && bedUsers < icuCap; i++) {
      const a = state.agents[i];
      if (a.state === H && !a.inBed) {
        let slot = 0;
        while (occupied.has(slot) && slot < icuCap) slot++;
        if (slot < icuCap) {
          occupied.add(slot);
          a.inBed = true;
          a.bedSlot = slot;
          bedUsers++;
        }
      }
    }
  }

  function stepSimulation(dd) {
    if (dd <= 0) return;

    // Check delayed lockdown trigger
    if (state.delayedTrigger && !state.delayedTrigger.applied && state.day + dd >= state.delayedTrigger.day) {
      state.delayedTrigger.applied = true;
      state.policies = { ...state.delayedTrigger.target };
      syncPolicyControlsFromState();
      recomputeHorizons();
    }

    const prevDayFloor = Math.floor(state.day);
    const nextDay = Math.min(HORIZON_DAYS, state.day + dd);
    const dt = nextDay - state.day;
    if (dt <= 0) return;
    state.day = nextDay;
    state.simTick++;

    const ep = effPolicies(state.policies, state.day, state.delayedTrigger);
    const rng = state.rng;
    const tod = (state.day + 0.34) % 1;

    // ---- 1) Advance coupled live RK4 ODE Engine (sub-stepped accurately) ----
    const odeSub = Math.max(1, Math.ceil(dt / 0.05));
    const h = dt / odeSub;
    for (let s = 0; s < odeSub; s++) {
      const t = state.day - dt + s * h;
      const epSub = effPolicies(state.policies, t, state.delayedTrigger);
      const betaEff = state.params.R0 * (1 / state.params.infectDays) * epSub.betaMult;
      const foi = betaEff * (state.liveOdeY[3] + H_LEAKAGE * state.liveOdeY[4]) / N_POP;
      state.liveOdeDailyIncAcc += h * foi * (state.liveOdeY[0] + VAX_SUSC_MULT * state.liveOdeY[1]);
      state.liveOdeY = rk4Step(state.liveOdeY, t, h, state.params, state.policies, state.delayedTrigger);
    }

    // ---- 2) Reassign daily schedules & mask compliance ----
    const shouldRetarget = (state.simTick % 12 === 1);
    const icuCap = ep.icuCap;

    // Compute exact bed allocations first so new admissions know capacity
    allocateHospitalBeds(icuCap);

    // Build spatial hash grid for O(N) infectious contacts
    const CELL = 32;
    const gCols = Math.ceil(WORLD_W / CELL) + 1;
    const gRows = Math.ceil(WORLD_H / CELL) + 1;
    const grid = new Array(gCols * gRows);

    // Update vaccination rollout (stochastic daily dose matching ODE vaxRate * N)
    if (ep.vaxRate > 0) {
      let expectedDoses = ep.vaxRate * N_POP * dt;
      const doses = Math.floor(expectedDoses) + (rng() < (expectedDoses % 1) ? 1 : 0);
      if (doses > 0) {
        const candidates = [];
        for (let i = 0; i < state.agents.length; i++) {
          const a = state.agents[i];
          if (a.state === S && !a.vaccinated && !a.vaxImmune) candidates.push(a);
        }
        const give = Math.min(doses, candidates.length);
        for (let k = 0; k < give; k++) {
          const pickIdx = Math.floor(rng() * candidates.length);
          const ag = candidates[pickIdx];
          candidates[pickIdx] = candidates[candidates.length - 1];
          candidates.pop();
          ag.vaccinated = true;
          if (rng() < VE_INF) {
            ag.state = R;
            ag.vaxImmune = true;
            ag.isolated = false;
            ag.stateDays = 0;
          }
        }
      }
    }

    // Update movement, masks, state transitions, & spatial hash registration
    const stepSpeed = 210 * dt;
    const infectRadius = 18;
    const infectR2 = infectRadius * infectRadius;
    // Calibrated so ABM unmitigated wave tracks macro RK4 R0 ≈ 2.8 closely while exhibiting spatial emergence
    const gamma = 1 / state.params.infectDays;
    const betaBasePerDay = state.params.R0 * gamma;

    // Mask assignment synced to policy fraction deterministically per citizen id threshold
    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      if (a.state === D) continue;
      a.masked = ((a.id * 37) % 100) / 100 < ep.mask;
      a.stateDays += dt;

      if (shouldRetarget && a.state !== H) {
        const nextTgt = chooseTarget(a, tod, ep, rng);
        if (nextTgt !== a.targetId) {
          a.targetId = nextTgt;
          const dist = DISTRICTS[nextTgt];
          if (nextTgt === a.homeId) {
            a.tx = dist.x + a.homeOffsetX * (0.9 + (rng() - 0.5) * 0.1);
            a.ty = dist.y + a.homeOffsetY * (0.9 + (rng() - 0.5) * 0.1);
          } else {
            const p = pointInEllipse(dist.x, dist.y, dist.rx, dist.ry, rng, 0.84);
            a.tx = p.x;
            a.ty = p.y;
          }
        }
      }

      // Smooth steering to target / hospital slot
      if (a.state === H) {
        if (a.inBed && a.bedSlot >= 0) {
          const sp = hospitalSlotPos(a.bedSlot, icuCap);
          a.tx = sp.x;
          a.ty = sp.y;
        } else {
          // Overflow triage staging row right below/beside hospital border
          const hosp = DISTRICTS[HOSP_ID];
          const wIdx = a.id % 14;
          a.tx = hosp.x - 68 + (wIdx % 7) * 22 + Math.sin(state.day * 4 + a.id) * 2;
          a.ty = hosp.y + hosp.ry - 10 + Math.floor(wIdx / 7) * 14;
        }
      }

      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 4) {
        const distLen = Math.sqrt(d2);
        const moveScale = a.isolated ? 0.25 : (a.state === H ? 1.55 : (1 - 0.35 * ep.lock));
        const mv = Math.min(distLen, stepSpeed * a.speed * moveScale);
        a.vx = (dx / distLen) * mv;
        a.vy = (dy / distLen) * mv;
        a.x += a.vx;
        a.y += a.vy;
      } else {
        // Gentle local milling inside district
        const drift = a.isolated ? 1.2 : 6.0;
        const jx = (rng() - 0.5) * drift * Math.sqrt(dt * 12);
        const jy = (rng() - 0.5) * drift * Math.sqrt(dt * 12);
        a.x = Math.max(18, Math.min(WORLD_W - 18, a.x + jx));
        a.y = Math.max(24, Math.min(WORLD_H - 18, a.y + jy));
      }

      // Keep trail buffer concise
      if (state.showTrails || a.id === state.selectedAgentId) {
        if (state.simTick % 2 === 0) {
          a.trail.push([a.x, a.y]);
          if (a.trail.length > 26) a.trail.shift();
        }
      } else if (a.trail.length > 0) {
        a.trail.length = 0;
      }

      // ---- Health State Transitions ----
      if (a.state === E) {
        if (a.stateDays >= a.duration) {
          a.state = I;
          a.stateDays = 0;
          a.duration = sampleExp(state.params.infectDays, rng, 0.45, 2.1);
          a.quarantineCheckTimer = 0.4 + rng() * 0.6;
        }
      } else if (a.state === I) {
        // Contact tracing & isolation checks active I citizens
        if (ep.trace > 0 && !a.isolated) {
          a.quarantineCheckTimer -= dt;
          if (a.quarantineCheckTimer <= 0) {
            a.quarantineCheckTimer = 0.7;
            if (rng() < ep.trace * 0.62) {
              a.isolated = true;
              a.targetId = a.homeId;
              const home = DISTRICTS[a.homeId];
              a.tx = home.x + a.homeOffsetX;
              a.ty = home.y + a.homeOffsetY;
              // Trace household members in E or I
              for (let j = 0; j < state.agents.length; j++) {
                const mate = state.agents[j];
                if (mate.homeId === a.homeId && (mate.state === E || mate.state === I) && !mate.isolated) {
                  if (rng() < ep.trace * 0.45) {
                    mate.isolated = true;
                    mate.targetId = mate.homeId;
                  }
                }
              }
            }
          }
        }
        if (a.stateDays >= a.duration) {
          const pSev = a.vaccinated ? state.params.pSev * VE_SEV_MULT : state.params.pSev;
          if (rng() < pSev) {
            a.state = H;
            a.stateDays = 0;
            a.duration = sampleExp(H_STAY_DAYS, rng, 0.55, 1.9);
            a.isolated = true;
            state.ambulances.push({ x0: a.x, y0: a.y, x1: DISTRICTS[HOSP_ID].x, y1: DISTRICTS[HOSP_ID].y, life: 1.0 });
          } else {
            a.state = R;
            a.stateDays = 0;
            a.isolated = false;
            state.recentSecInf.push({ day: state.day, count: a.secondaryInf });
          }
        }
      } else if (a.state === H) {
        if (a.stateDays >= a.duration) {
          const ifr = a.inBed ? state.params.ifrCare : state.params.ifrOver;
          a.inBed = false;
          a.bedSlot = -1;
          a.isolated = false;
          state.recentSecInf.push({ day: state.day, count: a.secondaryInf });
          if (rng() < ifr) {
            a.state = D;
            a.stateDays = 0;
          } else {
            a.state = R;
            a.stateDays = 0;
          }
        }
      }

      // Register in spatial hash grid
      const cx = Math.max(0, Math.min(gCols - 1, Math.floor(a.x / CELL)));
      const cy = Math.max(0, Math.min(gRows - 1, Math.floor(a.y / CELL)));
      const key = cy * gCols + cx;
      if (!grid[key]) grid[key] = [];
      grid[key].push(i);
    }

    // Re-allocate beds cleanly after new admissions / discharges
    allocateHospitalBeds(icuCap);

    // ---- 3) Spatial Proximity Transmission (calibrated to betaBasePerDay) ----
    // Per-pair contact transmission probability per simulated day:
    // Tuned against cluster densities (~6-9 neighbors inside 21px during mixing)
    const pPairBase = Math.min(0.65, betaBasePerDay * 0.145 * dt);

    for (let i = 0; i < state.agents.length; i++) {
      const inf = state.agents[i];
      if (inf.state !== I) continue;
      // Isolated infectious still transmit rarely inside household, sharply suppressed outdoors
      const srcMult = inf.isolated ? 0.22 : (inf.masked ? 0.62 : 1.0);
      const cx = Math.max(0, Math.min(gCols - 1, Math.floor(inf.x / CELL)));
      const cy = Math.max(0, Math.min(gRows - 1, Math.floor(inf.y / CELL)));

      for (let oy = -1; oy <= 1; oy++) {
        const ny = cy + oy;
        if (ny < 0 || ny >= gRows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = cx + ox;
          if (nx < 0 || nx >= gCols) continue;
          const bucket = grid[ny * gCols + nx];
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const j = bucket[bi];
            if (j === i) continue;
            const sus = state.agents[j];
            if (sus.state !== S) continue;
            const ddx = sus.x - inf.x;
            const ddy = sus.y - inf.y;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 > infectR2) continue;
            const susMult = (sus.masked ? 0.64 : 1.0) * (sus.vaccinated ? VAX_SUSC_MULT : 1.0);
            const prob = pPairBase * srcMult * susMult * (1 - 0.35 * (d2 / infectR2));
            if (rng() < prob) {
              sus.state = E;
              sus.stateDays = 0;
              sus.duration = sampleExp(state.params.latentDays, rng, 0.45, 2.0);
              inf.secondaryInf++;
              state.infEvents++;
              state.dailyNewAbmAcc++;
              if (state.flashes.length < 48) {
                state.flashes.push({ x0: inf.x, y0: inf.y, x1: sus.x, y1: sus.y, life: 1.0 });
              }
            }
          }
        }
      }
    }

    // Age visual pulses & ambulance arcs
    for (let i = state.flashes.length - 1; i >= 0; i--) {
      state.flashes[i].life -= dt * 4.5;
      if (state.flashes[i].life <= 0) state.flashes.splice(i, 1);
    }
    for (let i = state.ambulances.length - 1; i >= 0; i--) {
      state.ambulances[i].life -= dt * 2.2;
      if (state.ambulances[i].life <= 0) state.ambulances.splice(i, 1);
    }

    // Update empirical rolling ABM Rt from recent secondary infections window
    while (state.recentSecInf.length > 0 && state.day - state.recentSecInf[0].day > 14) {
      state.recentSecInf.shift();
    }
    if (state.recentSecInf.length >= 4) {
      let sSec = 0;
      for (let i = 0; i < state.recentSecInf.length; i++) sSec += state.recentSecInf[i].count;
      state.lastSecRt = sSec / state.recentSecInf.length;
    }

    const cnt = countAgents();
    if (cnt.I + cnt.H > state.peakActiveAbm) state.peakActiveAbm = cnt.I + cnt.H;

    // Record daily snapshots on integer day crossings
    const curFloor = Math.floor(state.day);
    if (curFloor > prevDayFloor) {
      const odeRt = (state.params.R0 * ep.betaMult) * ((state.liveOdeY[0] + VAX_SUSC_MULT * state.liveOdeY[1]) / N_POP);
      if (state.rtCrossDay === null && odeRt < 1.0 && curFloor > 1) state.rtCrossDay = curFloor;
      const eco = calcEconomy(ep.policyDrag, cnt.I, cnt.H, cnt.D, ep.icuCap);
      state.ecoSumAbm += eco;
      state.ecoSamplesAbm++;

      state.abmHistory.push({
        day: curFloor,
        S: cnt.S, E: cnt.E, I: cnt.I, H: cnt.H, R: cnt.R, D: cnt.D,
        dailyNew: state.dailyNewAbmAcc,
        empRt: state.recentSecInf.length >= 4 ? state.lastSecRt : null,
        icuCap: ep.icuCap,
        eco
      });
      state.dailyNewAbmAcc = 0;

      state.odeHistory.push({
        day: curFloor,
        S: state.liveOdeY[0] + state.liveOdeY[1],
        E: state.liveOdeY[2],
        I: state.liveOdeY[3],
        H: state.liveOdeY[4],
        R: state.liveOdeY[5],
        D: state.liveOdeY[6],
        rt: odeRt,
        dailyNew: state.liveOdeDailyIncAcc,
        icuCap: ep.icuCap
      });
      state.liveOdeDailyIncAcc = 0;
    }
  }

  /* =====================================================================
   * 7. HORIZON & GHOST BASELINE MANAGEMENT
   * ===================================================================== */
  function recomputeHorizons() {
    // Baseline ghost: if user hasn't locked a custom snapshot, auto-compare against Unmitigated Surge!
    if (!state.ghostLocked) {
      const unmitPol = {
        maskOn: false, mask: 0, mobilityOn: false, mobility: 0,
        tracingOn: false, tracing: 0, vaxOn: false, vaxRate: 0, vaxStart: 0,
        lockdownOn: false, lockdown: 0, surgeOn: false, surge: 0
      };
      state.ghostHorizon = solveOdeHorizon(state.params, unmitPol, null, null, 0, HORIZON_DAYS);
      state.ghostLabel = '无干预基准';
    }
    // Projected full 120-day ODE under current policies (preserving scheduled delayed trigger unless manually cancelled)
    state.currentHorizon = solveOdeHorizon(
      state.params,
      state.policies,
      state.delayedTrigger && !state.delayedTrigger.cancelled ? state.delayedTrigger : null,
      null,
      0,
      HORIZON_DAYS
    );
    updateCompareTableIfOpen();
  }

  function lockOrUnlockGhost() {
    if (state.ghostLocked) {
      state.ghostLocked = false;
      recomputeHorizons();
    } else {
      state.ghostLocked = true;
      state.ghostHorizon = solveOdeHorizon(state.params, state.policies, state.delayedTrigger && !state.delayedTrigger.cancelled ? state.delayedTrigger : null, null, 0, HORIZON_DAYS);
      state.ghostLabel = `锁定 (${PRESETS[state.presetKey]?.short || '自定义'})`;
    }
    const btn = document.getElementById('lockGhostBtn');
    btn.classList.toggle('active', state.ghostLocked);
    btn.textContent = state.ghostLocked ? '🔓 解除锁定' : '📌 锁定基准';
    document.getElementById('ghostTag').textContent = `基准: ${state.ghostLabel}`;
    document.getElementById('ghostBaseLabel').textContent = state.ghostLocked ? '对比已锁定快照' : '压平曲线对照';
    renderCharts();
    updateKpis();
  }

  function resetSim(keepPreset = true) {
    if (keepPreset && PRESETS[state.presetKey]) {
      const pr = PRESETS[state.presetKey];
      state.params = { ...pr.params };
      state.policies = { ...pr.policies };
      state.delayedTrigger = pr.delayedTrigger
        ? {
            day: pr.delayedTrigger.day,
            applied: false,
            cancelled: false,
            initial: { ...pr.delayedTrigger.initial },
            target: { ...pr.delayedTrigger.target }
          }
        : null;
    }
    state.day = 0;
    state.simTick = 0;
    state.infEvents = 0;
    state.dailyNewAbmAcc = 0;
    state.liveOdeDailyIncAcc = 0;
    state.peakActiveAbm = SEED_I0;
    state.rtCrossDay = null;
    state.recentSecInf = [];
    state.lastSecRt = state.params.R0 * effPolicies(state.policies, 0, state.delayedTrigger).betaMult;
    state.ecoSumAbm = 0;
    state.ecoSamplesAbm = 0;
    state.selectedAgentId = -1;
    const inspEl = document.getElementById('agentInspector');
    if (inspEl) inspEl.hidden = true;
    state.liveOdeY = [N_POP - SEED_E0 - SEED_I0, 0, SEED_E0, SEED_I0, 0, 0, 0];

    assignAgents();

    const cnt = countAgents();
    const ep0 = effPolicies(state.policies, 0, state.delayedTrigger);
    const eco0 = calcEconomy(ep0.policyDrag, cnt.I, cnt.H, cnt.D, ep0.icuCap);
    state.abmHistory = [{
      day: 0, S: cnt.S, E: cnt.E, I: cnt.I, H: cnt.H, R: cnt.R, D: cnt.D,
      dailyNew: SEED_E0 + SEED_I0, empRt: null, icuCap: ep0.icuCap, eco: eco0
    }];
    state.odeHistory = [{
      day: 0,
      S: state.liveOdeY[0] + state.liveOdeY[1],
      E: state.liveOdeY[2], I: state.liveOdeY[3], H: state.liveOdeY[4], R: state.liveOdeY[5], D: state.liveOdeY[6],
      rt: state.params.R0 * ep0.betaMult * (state.liveOdeY[0] / N_POP),
      dailyNew: SEED_E0 + SEED_I0,
      icuCap: ep0.icuCap
    }];

    syncPolicyControlsFromState();
    syncParamControlsFromState();
    recomputeHorizons();
    updateKpis();
    renderAll();
  }

  function applyPreset(key) {
    if (!PRESETS[key]) return;
    state.presetKey = key;
    document.querySelectorAll('.preset-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.preset === key);
    });
    resetSim(true);
  }

  /* =====================================================================
   * 8. CANVAS HELPERS (HIGH-DPI SHARP RENDERING)
   * ===================================================================== */
  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(10, Math.round(rect.width * dpr));
    const h = Math.max(10, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height, dpr };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /* =====================================================================
   * 9. RENDER: SPATIAL CITY MAP CANVAS
   * ===================================================================== */
  function getCityTransform(w, h) {
    const padX = 10, padY = 14;
    const scale = Math.min((w - padX * 2) / WORLD_W, (h - padY * 2) / WORLD_H);
    const ox = (w - WORLD_W * scale) / 2;
    const oy = (h - WORLD_H * scale) / 2;
    return { scale, ox, oy };
  }

  function renderCity() {
    const canvas = document.getElementById('cityCanvas');
    const { ctx, w, h } = fitCanvas(canvas);
    const { scale, ox, oy } = getCityTransform(w, h);
    const ep = effPolicies(state.policies, state.day, state.delayedTrigger);
    const cnt = countAgents();
    const overloaded = cnt.H > ep.icuCap;

    // Background urban blueprint floor
    ctx.fillStyle = '#0a111d';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Subtle city coordinate grid
    ctx.strokeStyle = 'rgba(36, 53, 82, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_W; x += 50) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); ctx.stroke();
    }
    for (let y = 0; y <= WORLD_H; y += 50) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); ctx.stroke();
    }

    // Stylized urban river & park greenbelt for spatial depth
    ctx.beginPath();
    ctx.moveTo(0, 415);
    ctx.bezierCurveTo(220, 395, 360, 455, 550, 435);
    ctx.bezierCurveTo(700, 420, 820, 385, WORLD_W, 395);
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.16)';
    ctx.lineWidth = 26;
    ctx.stroke();

    // Central park greenspace
    ctx.fillStyle = 'rgba(16, 185, 129, 0.05)';
    roundRect(ctx, 375, 225, 220, 72, 22);
    ctx.fill();

    // Transit spokes connecting residential districts to Central Hub, Schools, Office & Hospital
    const spokes = [
      [0, HUB_ID], [1, HUB_ID], [2, HUB_ID], [3, HUB_ID], [4, HUB_ID], [5, HUB_ID],
      [0, 6], [1, 6], [3, MARKET_ID], [4, MARKET_ID], [6, MARKET_ID],
      [2, OFFICE_ID], [1, OFFICE_ID], [HUB_ID, OFFICE_ID], [HUB_ID, 7],
      [5, 7], [OFFICE_ID, HOSP_ID], [HUB_ID, HOSP_ID], [7, HOSP_ID]
    ];
    for (let i = 0; i < spokes.length; i++) {
      const a = DISTRICTS[spokes[i][0]];
      const b = DISTRICTS[spokes[i][1]];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = ep.lock > 0.25 ? 'rgba(244, 63, 94, 0.18)' : 'rgba(100, 145, 200, 0.20)';
      ctx.lineWidth = (spokes[i][0] === HUB_ID || spokes[i][1] === HUB_ID) ? 4.5 : 2.5;
      if (ep.lock > 0.25) ctx.setLineDash([8, 8]); else ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw District Zones
    const tPulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
    for (let i = 0; i < DISTRICTS.length; i++) {
      const d = DISTRICTS[i];
      ctx.save();
      roundRect(ctx, d.x - d.rx, d.y - d.ry, d.rx * 2, d.ry * 2, 16);
      ctx.fillStyle = d.type === 'hospital'
        ? (overloaded ? `rgba(127, 29, 29, ${0.32 + 0.16 * tPulse})` : 'rgba(59, 30, 84, 0.42)')
        : d.color + '55';
      ctx.fill();

      // District perimeter border
      let strokeCol = 'rgba(71, 102, 148, 0.55)';
      let lw = 1.6;
      if (d.type === 'hub') {
        strokeCol = ep.mob > 0.25 ? 'rgba(245, 166, 35, 0.72)' : 'rgba(56, 189, 248, 0.65)';
        lw = 2.2;
      } else if (d.type === 'school' && ep.mob > 0.3) {
        strokeCol = 'rgba(245, 166, 35, 0.65)';
        ctx.setLineDash([6, 4]);
      } else if (d.type === 'hospital') {
        strokeCol = overloaded ? '#fb7185' : 'rgba(192, 132, 252, 0.78)';
        lw = overloaded ? 3.2 : 2.2;
      } else if (d.type === 'home' && ep.lock > 0.15) {
        strokeCol = `rgba(244, 63, 94, ${0.55 + 0.35 * ep.lock})`;
        lw = 2.6;
        ctx.setLineDash([8, 5]);
      }
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle architectural inner block marks for homes/offices/schools
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      if (d.type === 'home') {
        for (let b = 0; b < 4; b++) {
          ctx.fillRect(d.x - 52 + b * 28, d.y - 22, 18, 12);
          ctx.fillRect(d.x - 48 + b * 28, d.y + 8, 18, 12);
        }
      } else if (d.type === 'hub') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(d.x, d.y, 26, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(d.x, d.y, 44, 0, Math.PI * 2); ctx.stroke();
      } else if (d.type === 'hospital') {
        // Draw crisp Bed / ICU Slot Matrix inside Hospital campus
        for (let s = 0; s < ep.icuCap; s++) {
          const sp = hospitalSlotPos(s, ep.icuCap);
          const isSurge = s >= BASE_BEDS;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(sp.x - sp.cellW / 2, sp.y - sp.cellH / 2, sp.cellW, sp.cellH);
          ctx.strokeStyle = isSurge ? 'rgba(56, 189, 248, 0.6)' : 'rgba(168, 85, 247, 0.45)';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(sp.x - sp.cellW / 2, sp.y - sp.cellH / 2, sp.cellW, sp.cellH);
        }
        // Triage overflow warning area label (offset clearly below waiting row)
        if (overloaded) {
          const warnTxt = `⚠ 院外等候溢出 +${cnt.H - ep.icuCap}`;
          ctx.font = 'bold 11.5px "PingFang SC", system-ui, sans-serif';
          const wtw = ctx.measureText(warnTxt).width + 12;
          const wy = d.y + d.ry + 20;
          roundRect(ctx, d.x - wtw / 2, wy - 9, wtw, 17, 6);
          ctx.fillStyle = 'rgba(136, 19, 55, 0.92)';
          ctx.fill();
          ctx.fillStyle = '#ffe4e6';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(warnTxt, d.x, wy);
          ctx.textBaseline = 'alphabetic';
        }
      }

      ctx.restore();
    }

    // Draw ambulance transport arcs (I -> H)
    for (let i = 0; i < state.ambulances.length; i++) {
      const am = state.ambulances[i];
      ctx.save();
      ctx.strokeStyle = `rgba(192, 132, 252, ${Math.max(0, am.life) * 0.78})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(am.x0, am.y0);
      ctx.lineTo(am.x1, am.y1);
      ctx.stroke();
      ctx.setLineDash([]);
      const prog = 1 - am.life;
      const ax = am.x0 + (am.x1 - am.x0) * prog;
      const ay = am.y0 + (am.y1 - am.y0) * prog;
      ctx.fillStyle = '#e879f9';
      ctx.beginPath(); ctx.arc(ax, ay, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Draw trails (if enabled or agent selected)
    for (let i = 0; i < state.agents.length; i++) {
      const a = state.agents[i];
      if (a.trail.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(a.trail[0][0], a.trail[0][1]);
      for (let t = 1; t < a.trail.length; t++) ctx.lineTo(a.trail[t][0], a.trail[t][1]);
      ctx.strokeStyle = a.id === state.selectedAgentId ? '#38bdf8' : STATE_COLORS[a.state] + '55';
      ctx.lineWidth = a.id === state.selectedAgentId ? 2.4 : 1.1;
      ctx.stroke();
    }

    // Draw transmission flash lines & expanding rings
    if (state.showWaves) {
      for (let i = 0; i < state.flashes.length; i++) {
        const fl = state.flashes[i];
        const alpha = Math.max(0, fl.life);
        ctx.strokeStyle = `rgba(251, 146, 60, ${alpha * 0.85})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fl.x0, fl.y0);
        ctx.lineTo(fl.x1, fl.y1);
        ctx.stroke();

        ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.7})`;
        ctx.beginPath();
        ctx.arc(fl.x1, fl.y1, 5 + (1 - alpha) * 18, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Draw all 680 citizens in clean visual z-order: D -> S/R -> E -> I -> H
    const timeNow = performance.now() * 0.004;
    const drawOrder = [D, R, S, E, I, H];
    for (let pass = 0; pass < drawOrder.length; pass++) {
      const st = drawOrder[pass];
      for (let i = 0; i < state.agents.length; i++) {
        const a = state.agents[i];
        if (a.state !== st) continue;

        if (st === D) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(a.x - 3, a.y - 3); ctx.lineTo(a.x + 3, a.y + 3);
          ctx.moveTo(a.x + 3, a.y - 3); ctx.lineTo(a.x - 3, a.y + 3);
          ctx.stroke();
          continue;
        }

        if (st === I && state.showWaves) {
          const rWave = 7 + ((timeNow + a.wavePhase) % 1) * 14;
          const aWave = 1 - ((timeNow + a.wavePhase) % 1);
          ctx.strokeStyle = a.isolated
            ? `rgba(245, 166, 35, ${aWave * 0.45})`
            : `rgba(239, 68, 68, ${aWave * 0.48})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(a.x, a.y, rWave, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Core agent shape
        ctx.fillStyle = STATE_COLORS[st];
        if (st === H) {
          const sz = a.inBed ? 8 : 7.5;
          ctx.fillRect(a.x - sz / 2, a.y - sz / 2, sz, sz);
          if (!a.inBed) {
            ctx.strokeStyle = `rgba(251, 113, 133, ${0.6 + 0.4 * tPulse})`;
            ctx.lineWidth = 1.8;
            ctx.strokeRect(a.x - 6, a.y - 6, 12, 12);
          }
        } else {
          const rad = st === I ? 4.3 : (st === E ? 3.8 : 3.2);
          ctx.beginPath();
          ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle emerald shield ring for vaccinated-susceptible citizens
        if (st === S && a.vaccinated) {
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 4.9, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Quarantine halo ring for contact-traced isolated individuals
        if (a.isolated && (st === E || st === I)) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 6.2, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Highlight selected citizen
        if (a.id === state.selectedAgentId) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 10, 0, Math.PI * 2);
          ctx.stroke();
          // Faint tether to home & work
          const hm = DISTRICTS[a.homeId];
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(hm.x, hm.y); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // Draw crisp dark-backed district pill labels above dots so nothing obscures text
    if (state.showLabels) {
      ctx.font = 'bold 12.5px "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < DISTRICTS.length; i++) {
        const d = DISTRICTS[i];
        let suffix = '';
        let borderCol = 'rgba(71, 102, 148, 0.72)';
        let txtCol = '#e2e8f0';
        if (d.type === 'school' && ep.mob > 0.5) { suffix = ' [停课]'; borderCol = 'rgba(245, 166, 35, 0.8)'; txtCol = '#fef3c7'; }
        if (d.type === 'hub' && ep.mob > 0.45) { suffix = ' [限流]'; borderCol = 'rgba(245, 166, 35, 0.8)'; txtCol = '#fef3c7'; }
        if (d.type === 'home' && ep.lock > 0.2) { suffix = ' [封控]'; borderCol = 'rgba(244, 63, 94, 0.82)'; txtCol = '#ffe4e6'; }
        if (d.type === 'hospital') {
          suffix = ` ${Math.min(cnt.H, ep.icuCap)}/${ep.icuCap}`;
          borderCol = overloaded ? '#fb7185' : 'rgba(192, 132, 252, 0.8)';
          txtCol = overloaded ? '#ffe4e6' : '#f3e8ff';
        }
        const label = d.name + suffix;
        const tw = ctx.measureText(label).width + 14;
        const th = 19;
        const lx = d.x - tw / 2;
        const ly = d.y - d.ry - th * 0.45;
        roundRect(ctx, lx, ly, tw, th, 9);
        ctx.fillStyle = overloaded && d.type === 'hospital' ? 'rgba(136, 19, 55, 0.94)' : 'rgba(10, 17, 29, 0.90)';
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = txtCol;
        ctx.fillText(label, d.x, ly + th / 2 + 0.5);
      }
      ctx.textBaseline = 'alphabetic';
    }

    ctx.restore();

    // Update top map HUD pills
    const tod = (state.day + 0.34) % 1;
    const phase = getSchedulePhase(tod);
    const hrs = Math.floor(tod * 24);
    const mins = Math.floor(((tod * 24) - hrs) * 60);
    document.getElementById('kpiClock').textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    document.getElementById('kpiPhase').textContent = phase.label;
    document.getElementById('mapSchedulePill').innerHTML = `${phase.icon} ${phase.label} · 传染事件 <strong class="mono">${state.infEvents}</strong>`;

    const delayPill = document.getElementById('mapDelayPill');
    if (state.delayedTrigger) {
      delayPill.hidden = false;
      if (state.delayedTrigger.applied) {
        delayPill.textContent = `✓ 第${state.delayedTrigger.day}天已启动紧急封控`;
        delayPill.style.borderColor = '#34d399';
      } else {
        delayPill.textContent = `⏱ 第${state.delayedTrigger.day}天触发紧急封控`;
        delayPill.style.borderColor = '#f59e0b';
      }
    } else {
      delayPill.hidden = true;
    }

    document.getElementById('mapAlertPill').hidden = !overloaded;

    if (state.selectedAgentId >= 0) {
      const ag = state.agents[state.selectedAgentId];
      if (ag) updateInspector(ag);
    }
  }

  function updateInspector(ag) {
    const el = document.getElementById('agentInspector');
    el.hidden = false;
    const tags = [];
    if (ag.vaccinated || ag.vaxImmune) tags.push('已接种');
    if (ag.masked) tags.push('口罩');
    if (ag.isolated) tags.push('已隔离');
    if (ag.state === H) tags.push(ag.inBed ? `床位#${ag.bedSlot + 1}` : '院外等候!');
    const loc = DISTRICTS[ag.targetId]?.name || '通勤中';
    document.getElementById('inspSummary').innerHTML =
      `<strong style="color:${STATE_COLORS[ag.state]}">● #${ag.id} ${STATE_NAMES[ag.state]}</strong> · ${ROLE_NAMES[ag.role]} · 家:${DISTRICTS[ag.homeId].name} · 去向:${loc} · 传染<strong class="mono">${ag.secondaryInf}</strong>人${tags.length ? ' · ' + tags.join('/') : ''}`;
  }

  /* =====================================================================
   * 10. RENDER: MONITORING CHARTS (STACKED, DUAL, RT, TRADE-OFF, RADAR)
   * ===================================================================== */
  function chartFrame(ctx, w, h, pad) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#09101b';
    ctx.fillRect(0, 0, w, h);
    const cw = Math.max(10, w - pad.l - pad.r);
    const ch = Math.max(10, h - pad.t - pad.b);
    return { cw, ch };
  }

  function renderStackedChart() {
    const canvas = document.getElementById('stackCanvas');
    const { ctx, w, h } = fitCanvas(canvas);
    const pad = { l: 34, r: 22, t: 8, b: 18 };
    const { cw, ch } = chartFrame(ctx, w, h, pad);

    const isAbm = state.stackSource === 'abm';
    const hist = isAbm ? state.abmHistory : state.odeHistory;
    const maxDay = HORIZON_DAYS;
    const xOf = d => pad.l + (d / maxDay) * cw;
    const yOf = v => pad.t + ch - (v / N_POP) * ch;

    // Horizontal grid lines
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#7c92b3';
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (let p = 0; p <= 1; p += 0.25) {
      const y = pad.t + ch - p * ch;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(`${Math.round(p * 100)}%`, pad.l - 4, y + 3);
    }

    // Draw future ODE projection faint fill if viewing ODE or past day
    const layers = [
      { key: 'D', color: '#475569' },
      { key: 'H', color: '#9333ea' },
      { key: 'I', color: '#ef4444' },
      { key: 'E', color: '#f59e0b' },
      { key: 'S', color: '#3b82f6' },
      { key: 'R', color: '#10b981' }
    ];

    if (state.currentHorizon && hist.length > 1) {
      const hPts = state.currentHorizon.points;
      const startD = hist[hist.length - 1].day;
      const future = hPts.filter(p => p.day >= startD);
      if (future.length > 1) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        const base = new Float64Array(future.length);
        for (const lay of layers) {
          ctx.beginPath();
          ctx.moveTo(xOf(future[0].day), yOf(base[0]));
          for (let i = 1; i < future.length; i++) ctx.lineTo(xOf(future[i].day), yOf(base[i]));
          for (let i = future.length - 1; i >= 0; i--) {
            base[i] += future[i][lay.key];
            ctx.lineTo(xOf(future[i].day), yOf(base[i]));
          }
          ctx.closePath();
          ctx.fillStyle = lay.color;
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Solid stacked history
    if (hist.length > 0) {
      const base = new Float64Array(hist.length);
      for (const lay of layers) {
        ctx.beginPath();
        if (hist.length === 1) {
          const x = xOf(0);
          ctx.rect(x, yOf(base[0] + hist[0][lay.key]), Math.max(2, cw / maxDay), (hist[0][lay.key] / N_POP) * ch);
        } else {
          ctx.moveTo(xOf(hist[0].day), yOf(base[0]));
          for (let i = 1; i < hist.length; i++) ctx.lineTo(xOf(hist[i].day), yOf(base[i]));
          for (let i = hist.length - 1; i >= 0; i--) {
            base[i] += hist[i][lay.key];
            ctx.lineTo(xOf(hist[i].day), yOf(base[i]));
          }
          ctx.closePath();
        }
        ctx.fillStyle = lay.color;
        ctx.fill();
      }
    }

    // Current day vertical marker
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    const cx = xOf(state.day);
    ctx.beginPath(); ctx.moveTo(cx, pad.t); ctx.lineTo(cx, h - pad.b); ctx.stroke();

    // Ghost peak day tick
    if (state.ghostHorizon) {
      const gpk = state.ghostHorizon.metrics.peakDay;
      ctx.strokeStyle = 'rgba(245, 166, 35, 0.65)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(xOf(gpk), pad.t); ctx.lineTo(xOf(gpk), h - pad.b); ctx.stroke();
      ctx.setLineDash([]);
    }

    // X-axis ticks
    ctx.fillStyle = '#7c92b3';
    ctx.textAlign = 'center';
    for (let d = 0; d <= maxDay; d += 30) {
      ctx.fillText(`D${d}`, xOf(d), h - 5);
    }

    // Hover crosshair
    if (state.hoverDayStack !== null && hist.length > 0) {
      const hd = Math.max(0, Math.min(maxDay, state.hoverDayStack));
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xOf(hd), pad.t); ctx.lineTo(xOf(hd), h - pad.b); ctx.stroke();
      const rec = hist.find(p => p.day === Math.round(hd)) || (state.currentHorizon?.points[Math.round(hd)]);
      if (rec) {
        document.getElementById('stackHoverLabel').textContent =
          `D${rec.day}: S${Math.round(rec.S)} E${Math.round(rec.E)} I${Math.round(rec.I)} H${Math.round(rec.H)} R${Math.round(rec.R)} D${Math.round(rec.D)}`;
      }
    }
  }

  function renderDualChart() {
    const canvas = document.getElementById('dualCanvas');
    const { ctx, w, h } = fitCanvas(canvas);
    const pad = { l: 34, r: 22, t: 10, b: 18 };
    const { cw, ch } = chartFrame(ctx, w, h, pad);
    const mode = state.dualMode; // 'active' | 'icu' | 'daily'
    const ep = effPolicies(state.policies, state.day, state.delayedTrigger);
    const maxDay = HORIZON_DAYS;

    const getVal = (p) => {
      if (mode === 'icu') return p.H;
      if (mode === 'daily') return p.dailyNew || 0;
      return p.I + p.H;
    };

    const gPts = state.ghostHorizon ? state.ghostHorizon.points : [];
    const cPts = state.currentHorizon ? state.currentHorizon.points : [];

    // Dynamic yMax anchored smoothly so ICU cap and ghost curve always read clearly
    let yMax = mode === 'icu' ? Math.max(ep.icuCap * 1.35, 36) : (mode === 'daily' ? 40 : 120);
    for (const p of gPts) yMax = Math.max(yMax, getVal(p) * 1.12);
    for (const p of cPts) yMax = Math.max(yMax, getVal(p) * 1.12);
    for (const p of state.abmHistory) yMax = Math.max(yMax, getVal(p) * 1.12);
    const yStep = mode === 'icu' ? 12 : 20;
    yMax = Math.ceil(yMax / yStep) * yStep;

    const xOf = d => pad.l + (d / maxDay) * cw;
    const yOf = v => pad.t + ch - (v / yMax) * ch;

    // Horizontal grid
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#7c92b3';
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'right';
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const val = (yMax * i) / ticks;
      const y = yOf(val);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(Math.round(val), pad.l - 4, y + 3);
    }

    // 1) Ghost Baseline Curve (dashed slate gray area + line)
    if (gPts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(xOf(gPts[0].day), yOf(0));
      for (const p of gPts) ctx.lineTo(xOf(p.day), yOf(getVal(p)));
      ctx.lineTo(xOf(gPts[gPts.length - 1].day), yOf(0));
      ctx.closePath();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.11)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(xOf(gPts[0].day), yOf(getVal(gPts[0])));
      for (const p of gPts) ctx.lineTo(xOf(p.day), yOf(getVal(p)));
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2) Current Hospitalized/ICU Overflow Shading (in 'active' or 'icu' mode)
    if (mode !== 'daily' && cPts.length > 1) {
      const yCap = yOf(ep.icuCap);
      // Fill purple H curve under current ODE horizon
      ctx.beginPath();
      ctx.moveTo(xOf(cPts[0].day), yOf(0));
      for (const p of cPts) ctx.lineTo(xOf(p.day), yOf(p.H));
      ctx.lineTo(xOf(cPts[cPts.length - 1].day), yOf(0));
      ctx.closePath();
      ctx.fillStyle = 'rgba(168, 85, 247, 0.20)';
      ctx.fill();

      // Highlight crimson overflow region above ICU line
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad.l, pad.t, cw, Math.max(0, yCap - pad.t));
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(xOf(cPts[0].day), yCap);
      for (const p of cPts) ctx.lineTo(xOf(p.day), yOf(p.H));
      ctx.lineTo(xOf(cPts[cPts.length - 1].day), yCap);
      ctx.closePath();
      ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.fill();
      ctx.restore();
    }

    // 3) Theoretical RK4 ODE Current Policy Horizon (sky/rose dashed line)
    if (cPts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(xOf(cPts[0].day), yOf(getVal(cPts[0])));
      for (const p of cPts) ctx.lineTo(xOf(p.day), yOf(getVal(p)));
      ctx.strokeStyle = mode === 'icu' ? '#c084fc' : '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4) Live Spatial ABM Actual Trajectory (bold solid curve!)
    if (state.abmHistory.length > 0) {
      const aPts = state.abmHistory;
      ctx.beginPath();
      ctx.moveTo(xOf(aPts[0].day), yOf(getVal(aPts[0])));
      for (let i = 1; i < aPts.length; i++) ctx.lineTo(xOf(aPts[i].day), yOf(getVal(aPts[i])));
      ctx.strokeStyle = mode === 'icu' ? '#e879f9' : (mode === 'daily' ? '#fbbf24' : '#ef4444');
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // 5) ICU Capacity Threshold horizontal dashed line
    if (mode !== 'daily') {
      const yCap = yOf(ep.icuCap);
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 3]);
      ctx.beginPath(); ctx.moveTo(pad.l, yCap); ctx.lineTo(w - pad.r, yCap); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fda4af';
      ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`ICU上限 ${ep.icuCap}床`, w - pad.r - 2, Math.max(pad.t + 9, yCap - 3));
    }

    // Current day line + Delayed lockdown vertical marker
    if (state.delayedTrigger) {
      const xd = xOf(state.delayedTrigger.day);
      ctx.strokeStyle = 'rgba(245, 166, 35, 0.72)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(xd, pad.t); ctx.lineTo(xd, h - pad.b); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(xOf(state.day), pad.t); ctx.lineTo(xOf(state.day), h - pad.b); ctx.stroke();

    // Compact legend pills top-left inside plot
    ctx.font = '9px "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    const items = [
      { lbl: 'ABM实测', col: mode === 'icu' ? '#e879f9' : (mode === 'daily' ? '#fbbf24' : '#ef4444'), dash: false },
      { lbl: 'RK4 ODE', col: mode === 'icu' ? '#c084fc' : '#38bdf8', dash: true },
      { lbl: state.ghostLabel, col: '#94a3b8', dash: true }
    ];
    let lx = pad.l + 4;
    for (const it of items) {
      ctx.strokeStyle = it.col;
      ctx.lineWidth = 2;
      if (it.dash) ctx.setLineDash([4, 2]); else ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(lx, pad.t + 6); ctx.lineTo(lx + 12, pad.t + 6); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(it.lbl, lx + 15, pad.t + 9);
      lx += ctx.measureText(it.lbl).width + 24;
    }

    // X-axis ticks
    ctx.fillStyle = '#7c92b3';
    ctx.textAlign = 'center';
    for (let d = 0; d <= maxDay; d += 30) {
      ctx.fillText(`D${d}`, xOf(d), h - 5);
    }

    // Hover callout
    if (state.hoverDayDual !== null) {
      const hd = Math.round(Math.max(0, Math.min(maxDay, state.hoverDayDual)));
      const xh = xOf(hd);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.moveTo(xh, pad.t); ctx.lineTo(xh, h - pad.b); ctx.stroke();
      const op = cPts[hd];
      const gp = gPts[hd];
      const ap = state.abmHistory.find(p => p.day === hd);
      if (op) {
        const txt = `D${hd} | ODE:${Math.round(getVal(op))} ${ap ? `ABM:${Math.round(getVal(ap))}` : ''} ${gp ? `基准:${Math.round(getVal(gp))}` : ''}`;
        ctx.font = '9.5px ui-monospace, monospace';
        const tw = ctx.measureText(txt).width + 10;
        const bx = Math.min(w - pad.r - tw, Math.max(pad.l, xh - tw / 2));
        ctx.fillStyle = 'rgba(12, 19, 32, 0.92)';
        ctx.fillRect(bx, pad.t + 14, tw, 15);
        ctx.strokeStyle = '#36507a';
        ctx.strokeRect(bx, pad.t + 14, tw, 15);
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'left';
        ctx.fillText(txt, bx + 5, pad.t + 25);
      }
    }
  }

  function renderRtChart() {
    const canvas = document.getElementById('rtCanvas');
    const { ctx, w, h } = fitCanvas(canvas);
    const pad = { l: 34, r: 22, t: 8, b: 16 };
    const { cw, ch } = chartFrame(ctx, w, h, pad);
    const maxDay = HORIZON_DAYS;
    const cPts = state.currentHorizon ? state.currentHorizon.points : [];
    const gPts = state.ghostHorizon ? state.ghostHorizon.points : [];

    let rMax = Math.max(3.2, state.params.R0 * 1.12);
    for (const p of gPts) rMax = Math.max(rMax, p.rt * 1.06);
    rMax = Math.min(6.0, Math.ceil(rMax * 2) / 2);

    const xOf = d => pad.l + (d / maxDay) * cw;
    const yOf = r => pad.t + ch - (Math.min(rMax, Math.max(0, r)) / rMax) * ch;

    // Safe green band below Rt = 1.0
    const y1 = yOf(1.0);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
    ctx.fillRect(pad.l, y1, cw, pad.t + ch - y1);

    // Grid
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#7c92b3';
    ctx.font = '9px ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (let r = 0; r <= Math.floor(rMax); r += 1) {
      const y = yOf(r);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(r.toFixed(1), pad.l - 4, y + 3);
    }

    // Ghost Rt dashed
    if (gPts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(xOf(gPts[0].day), yOf(gPts[0].rt));
      for (const p of gPts) ctx.lineTo(xOf(p.day), yOf(p.rt));
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Critical Rt = 1.0 line
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 3]);
    ctx.beginPath(); ctx.moveTo(pad.l, y1); ctx.lineTo(w - pad.r, y1); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = 'bold 9px "PingFang SC", system-ui, sans-serif';
    const rtLbl = 'Rₜ=1.0 临界线';
    const rtw = ctx.measureText(rtLbl).width + 8;
    const rtlx = w - pad.r - rtw - 2;
    const rtly = Math.max(pad.t + 1, y1 - 14);
    ctx.fillStyle = 'rgba(9, 16, 27, 0.88)';
    roundRect(ctx, rtlx, rtly, rtw, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#fca5a5';
    ctx.textAlign = 'right';
    ctx.fillText(rtLbl, w - pad.r - 6, rtly + 9);

    // Current ODE Rt colored segment by threshold
    let crossDay = null;
    for (let i = 1; i < cPts.length; i++) {
      const p0 = cPts[i - 1], p1 = cPts[i];
      if (crossDay === null && p0.rt >= 1.0 && p1.rt < 1.0) crossDay = p1.day;
      ctx.strokeStyle = p1.rt < 1.0 ? '#10b981' : (p1.rt < 1.5 ? '#f5a623' : '#ef4444');
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(xOf(p0.day), yOf(p0.rt));
      ctx.lineTo(xOf(p1.day), yOf(p1.rt));
      ctx.stroke();
    }

    // Empirical ABM Rt dots
    for (const p of state.abmHistory) {
      if (p.empRt === null || !Number.isFinite(p.empRt)) continue;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.8)';
      ctx.beginPath();
      ctx.arc(xOf(p.day), yOf(Math.min(rMax, p.empRt)), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inflection crossing pin
    const crossEl = document.getElementById('rtCrossLabel');
    if (crossDay !== null) {
      const xc = xOf(crossDay);
      ctx.fillStyle = '#34d399';
      ctx.beginPath(); ctx.arc(xc, y1, 4, 0, Math.PI * 2); ctx.fill();
      crossEl.textContent = `拐点 D${crossDay} (Rₜ<1)`;
      crossEl.style.color = '#34d399';
    } else if (cPts.length > 0 && cPts[0].rt < 1.0) {
      crossEl.textContent = '初始即受控 (Rₜ<1)';
      crossEl.style.color = '#34d399';
    } else {
      crossEl.textContent = '未压破 1.0 拐点';
      crossEl.style.color = '#fbbf24';
    }

    // Current day line
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(xOf(state.day), pad.t); ctx.lineTo(xOf(state.day), h - pad.b); ctx.stroke();

    ctx.fillStyle = '#7c92b3';
    ctx.textAlign = 'center';
    for (let d = 0; d <= maxDay; d += 30) {
      ctx.fillText(`D${d}`, xOf(d), h - 4);
    }
  }

  function renderTradeoffMini() {
    const canvas = document.getElementById('tradeoffCanvas');
    const { ctx, w, h } = fitCanvas(canvas);
    const pad = { l: 26, r: 8, t: 16, b: 17 };
    const { cw, ch } = chartFrame(ctx, w, h, pad);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 9.5px "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('经济-健康权衡象限', 6, 11);

    // Quadrant tint (top-right is Pareto ideal: high economy + high health score)
    const grad = ctx.createRadialGradient(w - pad.r, pad.t, 4, w - pad.r, pad.t, Math.max(cw, ch));
    grad.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(pad.l, pad.t, cw, ch);

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad.l, pad.t, cw, ch);

    const xOf = eco => pad.l + (Math.max(20, Math.min(100, eco)) - 20) / 80 * cw;
    const yOf = hlth => pad.t + ch - (Math.max(0, Math.min(100, hlth)) / 100) * ch;

    const gD = state.ghostHorizon ? Math.max(1, state.ghostHorizon.metrics.deaths) : 30;
    const healthScore = (m) => Math.max(0, Math.min(100, (1 - m.deaths / (gD * 1.15)) * 100));

    // Faint dots for all 6 presets
    for (const [k, pr] of Object.entries(PRESETS)) {
      const res = solveOdeHorizon(pr.params, pr.policies, pr.delayedTrigger ? { day: pr.delayedTrigger.day, applied: false, cancelled: false, initial: pr.delayedTrigger.initial, target: pr.delayedTrigger.target } : null, null, 0, HORIZON_DAYS);
      const px = xOf(res.metrics.avgEco);
      const py = yOf(healthScore(res.metrics));
      ctx.fillStyle = k === state.presetKey ? 'rgba(56, 189, 248, 0.3)' : 'rgba(148, 163, 184, 0.55)';
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
    }

    // Active custom/current dot
    if (state.currentHorizon) {
      const cm = state.currentHorizon.metrics;
      const cx = xOf(cm.avgEco);
      const cy = yOf(healthScore(cm));
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    }

    // Axis captions
    ctx.fillStyle = '#7c92b3';
    ctx.font = '8.5px "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('经济活力 →', pad.l + cw / 2, h - 4);
    ctx.save();
    ctx.translate(9, pad.t + ch / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('健康→', 0, 0);
    ctx.restore();
  }

  function renderRadarChart() {
    const canvas = document.getElementById('radarCanvas');
    if (!document.getElementById('detailModal').open) return;
    const { ctx, w, h } = fitCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#09101b';
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 + 6;
    const Rmax = Math.min(w, h) * 0.36;

    const gM = state.ghostHorizon.metrics;
    const cM = state.currentHorizon.metrics;

    const toScores = (m, base) => {
      const lives = Math.max(0, Math.min(100, (1 - m.deaths / Math.max(base.deaths, 1)) * 100));
      const flatten = Math.max(0, Math.min(100, (1 - m.peakActive / Math.max(base.peakActive, 1)) * 100));
      const medSafe = Math.max(0, Math.min(100, (1 - m.overflowDays / 45) * 100));
      const eco = Math.max(0, Math.min(100, m.avgEco));
      const speed = Math.max(0, Math.min(100, (1 - m.rtSubDay / HORIZON_DAYS) * 100));
      return [lives, flatten, medSafe, eco, speed];
    };

    const labels = ['生命保全', '压平峰值', '医疗安全', '经济活力', '控制速度'];
    const cVals = toScores(cM, gM);
    const gVals = toScores(gM, gM);

    // Web rings
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.4)';
    ctx.lineWidth = 1;
    for (let ring = 0.25; ring <= 1; ring += 0.25) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const x = cx + Math.cos(ang) * Rmax * ring;
        const y = cy + Math.sin(ang) * Rmax * ring;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Spokes & labels
    ctx.font = '11px "PingFang SC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 5; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const ex = cx + Math.cos(ang) * Rmax;
      const ey = cy + Math.sin(ang) * Rmax;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      const lx = cx + Math.cos(ang) * (Rmax + 22);
      const ly = cy + Math.sin(ang) * (Rmax + 18) + 4;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`${labels[i]} ${Math.round(cVals[i])}`, lx, ly);
    }

    const drawPoly = (vals, fill, stroke, dash) => {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        const rad = (vals[i] / 100) * Rmax;
        const x = cx + Math.cos(ang) * rad;
        const y = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      if (dash) ctx.setLineDash([5, 4]); else ctx.setLineDash([]);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    drawPoly(gVals, 'rgba(148, 163, 184, 0.16)', '#94a3b8', true);
    drawPoly(cVals, 'rgba(56, 189, 248, 0.25)', '#38bdf8', false);
  }

  function updateCompareTableIfOpen() {
    if (!document.getElementById('detailModal').open) return;
    const body = document.getElementById('compareBody');
    const unmit = solveOdeHorizon(DEFAULT_PARAMS, PRESETS.unmitigated.policies, null, null, 0, HORIZON_DAYS);
    let html = '';
    for (const [k, pr] of Object.entries(PRESETS)) {
      const trig = pr.delayedTrigger
        ? { day: pr.delayedTrigger.day, applied: false, cancelled: false, initial: pr.delayedTrigger.initial, target: pr.delayedTrigger.target }
        : null;
      const res = solveOdeHorizon(pr.params, pr.policies, trig, null, 0, HORIZON_DAYS);
      const m = res.metrics;
      const ep0 = effPolicies(pr.policies, 0, trig);
      const r0Eff = pr.params.R0 * ep0.betaMult;
      const saved = Math.round(unmit.metrics.deaths - m.deaths);
      const bedMax = Math.round(BASE_BEDS * (1 + (trig ? trig.target.surge : (pr.policies.surgeOn ? pr.policies.surge : 0))));
      html += `<tr class="${k === state.presetKey ? 'current-row' : ''}">
        <td>${pr.name}</td>
        <td class="mono">${r0Eff.toFixed(2)}</td>
        <td class="mono">${Math.round(m.peakActive)}</td>
        <td class="mono">${Math.round(m.peakH)} / ${bedMax}</td>
        <td class="mono">${m.overflowDays}d</td>
        <td class="mono">${(m.finalAttack * 100).toFixed(1)}%</td>
        <td class="mono">${m.deaths.toFixed(1)}</td>
        <td class="mono" style="color:${saved >= 0 ? 'var(--c-ok)' : '#fb7185'}">${saved >= 0 ? '+' : ''}${saved}</td>
        <td class="mono">${m.avgEco.toFixed(1)}</td>
      </tr>`;
    }
    body.innerHTML = html;
    renderRadarChart();
  }

  function renderCharts() {
    renderStackedChart();
    renderDualChart();
    renderRtChart();
    renderTradeoffMini();
    if (document.getElementById('detailModal').open) renderRadarChart();
  }

  function renderAll() {
    renderCity();
    renderCharts();
  }

  /* =====================================================================
   * 11. DOM KPI, ODE READOUT & CONTROL SYNC
   * ===================================================================== */
  function updateKpis() {
    const cnt = countAgents();
    const ep = effPolicies(state.policies, state.day, state.delayedTrigger);
    const gamma = 1 / state.params.infectDays;
    const beta0 = state.params.R0 * gamma;
    const betaEff = beta0 * ep.betaMult;
    const sEffFrac = (state.liveOdeY[0] + VAX_SUSC_MULT * state.liveOdeY[1]) / N_POP;
    const rt = (betaEff / gamma) * sEffFrac;
    const eco = calcEconomy(ep.policyDrag, cnt.I, cnt.H, cnt.D, ep.icuCap);
    const cumInf = cnt.E + cnt.I + cnt.H + cnt.D + cnt.R - state.agents.filter(a => a.vaxImmune).length;
    const attack = Math.max(0, Math.min(1, cumInf / N_POP));
    const vaxPct = cnt.vaxCount / N_POP;
    const cfr = cumInf > 0 ? (cnt.D / cumInf) * 100 : 0;

    document.getElementById('kpiDay').textContent = `Day ${state.day.toFixed(1)}`;
    document.getElementById('dayBar').style.width = `${(state.day / HORIZON_DAYS) * 100}%`;

    const rtEl = document.getElementById('kpiRt');
    rtEl.textContent = rt.toFixed(2);
    rtEl.style.color = rt < 1.0 ? 'var(--c-ok)' : (rt < 1.5 ? 'var(--c-warn)' : 'var(--c-i)');
    document.getElementById('kpiR0Tag').textContent = `R₀=${state.params.R0.toFixed(2)}`;
    document.getElementById('kpiRtState').textContent = rt < 1.0 ? '收敛消退 ↓' : (rt < 1.5 ? '温和扩散' : '指数暴发 ↑');
    document.getElementById('rtBar').style.width = `${Math.min(100, (rt / 4.5) * 100)}%`;
    document.getElementById('rtBar').style.background = rt < 1.0 ? 'var(--c-ok)' : (rt < 1.5 ? 'var(--c-warn)' : 'var(--c-i)');

    document.getElementById('kpiAttack').textContent = `${(attack * 100).toFixed(1)}%`;
    document.getElementById('kpiTotalCases').textContent = `${Math.max(0, cumInf)} 例`;
    document.getElementById('kpiVaxPct').textContent = `疫苗 ${Math.round(vaxPct * 100)}%`;
    document.getElementById('attackBar').style.width = `${attack * 100}%`;

    const active = cnt.I + cnt.H;
    document.getElementById('kpiActive').textContent = `${active}`;
    document.getElementById('kpiEIH').textContent = `E${cnt.E}·I${cnt.I}·H${cnt.H}`;
    document.getElementById('kpiActiveDelta').textContent = `峰值 ${state.peakActiveAbm}`;
    document.getElementById('activeBar').style.width = `${Math.min(100, (active / 240) * 100)}%`;

    const overflow = Math.max(0, cnt.H - ep.icuCap);
    document.getElementById('kpiIcu').textContent = `${cnt.H}/${ep.icuCap}`;
    document.getElementById('kpiOverflow').textContent = overflow > 0 ? `溢出 ${overflow}!` : '运行正常';
    document.getElementById('kpiIcuPct').textContent = `${Math.round((cnt.H / Math.max(1, ep.icuCap)) * 100)}%`;
    document.getElementById('icuBar').style.width = `${Math.min(100, (cnt.H / Math.max(1, ep.icuCap)) * 100)}%`;
    document.getElementById('icuBar').style.background = overflow > 0 ? '#f43f5e' : 'var(--c-h)';
    document.getElementById('kpiIcuCard').classList.toggle('alert', overflow > 0);

    document.getElementById('kpiDeaths').textContent = `${cnt.D}`;
    document.getElementById('kpiIFR').textContent = `CFR ${cfr.toFixed(1)}%`;
    document.getElementById('deathBar').style.width = `${Math.min(100, (cnt.D / 40) * 100)}%`;

    document.getElementById('kpiEco').textContent = eco.toFixed(1);
    document.getElementById('kpiEco').style.color = eco >= 72 ? 'var(--c-ok)' : (eco >= 52 ? 'var(--c-warn)' : '#fb7185');
    document.getElementById('kpiEcoSub').textContent = ep.policyDrag > 35 ? '高防控成本' : (ep.policyDrag > 15 ? '中度折损' : '运行流畅');
    document.getElementById('ecoBar').style.width = `${eco}%`;
    document.getElementById('ecoBar').style.background = eco >= 72 ? 'var(--c-ok)' : (eco >= 52 ? 'var(--c-warn)' : '#fb7185');

    // Legend live counts
    document.getElementById('legS').textContent = cnt.S;
    document.getElementById('legE').textContent = cnt.E;
    document.getElementById('legI').textContent = cnt.I;
    document.getElementById('legH').textContent = cnt.H;
    document.getElementById('legR').textContent = cnt.R;
    document.getElementById('legD').textContent = cnt.D;

    // Ghost counterfactual summary deltas
    if (state.ghostHorizon && state.currentHorizon) {
      const gM = state.ghostHorizon.metrics;
      const cM = state.currentHorizon.metrics;
      const saved = gM.deaths - cM.deaths;
      const flattenPct = gM.peakActive > 0 ? ((gM.peakActive - cM.peakActive) / gM.peakActive) * 100 : 0;

      const sEl = document.getElementById('sumSaved');
      sEl.textContent = `${saved >= 0 ? '+' : ''}${saved.toFixed(1)}`;
      sEl.className = `delta-num mono ${saved >= 0 ? 'good' : 'bad'}`;

      const fEl = document.getElementById('sumFlatten');
      fEl.textContent = `${flattenPct >= 0 ? '-' : '+'}${Math.abs(flattenPct).toFixed(0)}%`;
      fEl.className = `delta-num mono ${flattenPct >= 0 ? 'good' : 'bad'}`;

      const eEl = document.getElementById('sumAvgEco');
      eEl.textContent = cM.avgEco.toFixed(0);
      eEl.className = `delta-num mono ${cM.avgEco >= 72 ? 'good' : (cM.avgEco >= 52 ? 'warn' : 'bad')}`;

      document.getElementById('kpiSavedDelta').textContent = `较基准${saved >= 0 ? '挽救 ' : '多亡 '}${Math.abs(saved).toFixed(0)}`;
      document.getElementById('kpiSavedDelta').className = `kpi-sub ${saved >= 0 ? 'good' : 'bad'}`;
    }

    // Live ODE equation parameters & Conservation badge
    const odeSum = state.liveOdeY.reduce((a, b) => a + b, 0);
    document.getElementById('conserveBadge').textContent = `Σ=${odeSum.toFixed(2)} ✓`;
    document.getElementById('pBeta0').textContent = beta0.toFixed(3);
    document.getElementById('pBetaEff').textContent = betaEff.toFixed(3);
    document.getElementById('pSigma').textContent = (1 / state.params.latentDays).toFixed(3);
    document.getElementById('pGamma').textContent = gamma.toFixed(3);
    document.getElementById('pIfr').textContent = `${(state.params.pSev * state.params.ifrCare * 100).toFixed(1)}%`;
    document.getElementById('pSfrac').textContent = sEffFrac.toFixed(2);

    // Policy lever live effect badges
    const m = state.policies;
    document.getElementById('val-mask').textContent = m.maskOn ? `${Math.round(m.mask * 100)}%` : '关闭';
    document.getElementById('eff-mask').textContent = `传播 ×${ep.mMask.toFixed(2)}`;
    document.getElementById('cost-mask').textContent = `经济 −${(ep.mask * 4).toFixed(1)}`;
    document.getElementById('card-mask').classList.toggle('enabled', m.maskOn);

    document.getElementById('val-mobility').textContent = m.mobilityOn ? `${Math.round(m.mobility * 100)}%` : '关闭';
    document.getElementById('eff-mobility').textContent = `通勤接触 ×${ep.mMove.toFixed(2)}`;
    document.getElementById('cost-mobility').textContent = `经济 −${(ep.mob * 28).toFixed(1)}`;
    document.getElementById('card-mobility').classList.toggle('enabled', m.mobilityOn);

    document.getElementById('val-tracing').textContent = m.tracingOn ? `${Math.round(m.tracing * 100)}%` : '关闭';
    document.getElementById('eff-tracing').textContent = `隔离检出 ×${ep.mTrace.toFixed(2)}`;
    document.getElementById('cost-tracing').textContent = `经济 −${(ep.trace * 7).toFixed(1)}`;
    document.getElementById('card-tracing').classList.toggle('enabled', m.tracingOn);

    document.getElementById('val-vax').textContent = m.vaxOn ? `${(m.vaxRate * 100).toFixed(1)}%/日` : '关闭';
    document.getElementById('eff-vax').textContent = m.vaxOn && state.day < (m.vaxStart || 0) ? `D${m.vaxStart}启动接种` : `防感68%·防重90%`;
    document.getElementById('cost-vax').textContent = `经济 −${(ep.vaxActive ? (ep.vaxRate / 0.03) * 3 : 0).toFixed(1)}`;
    document.getElementById('card-vax').classList.toggle('enabled', m.vaxOn);

    document.getElementById('val-lockdown').textContent = m.lockdownOn ? `${Math.round(m.lockdown * 100)}%` : '关闭';
    document.getElementById('eff-lockdown').textContent = `跨区封锁 ×${(1 - 0.82 * ep.lock).toFixed(2)}`;
    document.getElementById('cost-lockdown').textContent = `经济 −${(ep.lock * 38).toFixed(1)}`;
    document.getElementById('card-lockdown').classList.toggle('enabled', m.lockdownOn);

    document.getElementById('val-surge').textContent = m.surgeOn ? `+${Math.round(m.surge * 100)}%` : '关闭';
    document.getElementById('eff-surge').textContent = `席位 ${BASE_BEDS}→${ep.icuCap} 床`;
    document.getElementById('cost-surge').textContent = `经济 −${((ep.surge / 1.25) * 4).toFixed(1)}`;
    document.getElementById('card-surge').classList.toggle('enabled', m.surgeOn);
  }

  function syncPolicyControlsFromState() {
    const p = state.policies;
    document.getElementById('chk-mask').checked = p.maskOn;
    document.getElementById('rng-mask').value = Math.round(p.mask * 100);
    document.getElementById('chk-mobility').checked = p.mobilityOn;
    document.getElementById('rng-mobility').value = Math.round(p.mobility * 100);
    document.getElementById('chk-tracing').checked = p.tracingOn;
    document.getElementById('rng-tracing').value = Math.round(p.tracing * 100);
    document.getElementById('chk-vax').checked = p.vaxOn;
    document.getElementById('rng-vax').value = (p.vaxRate * 100).toFixed(1);
    document.getElementById('chk-lockdown').checked = p.lockdownOn;
    document.getElementById('rng-lockdown').value = Math.round(p.lockdown * 100);
    document.getElementById('chk-surge').checked = p.surgeOn;
    document.getElementById('rng-surge').value = Math.round(p.surge * 100);
  }

  function syncParamControlsFromState() {
    const pr = state.params;
    document.getElementById('paramR0').value = pr.R0;
    document.getElementById('pvR0').textContent = pr.R0.toFixed(2);
    document.getElementById('paramLatent').value = pr.latentDays;
    document.getElementById('pvLatent').textContent = `${pr.latentDays.toFixed(1)}d`;
    document.getElementById('paramInfect').value = pr.infectDays;
    document.getElementById('pvInfect').textContent = `${pr.infectDays.toFixed(1)}d`;
    document.getElementById('paramSev').value = Math.round(pr.pSev * 100);
    document.getElementById('pvSev').textContent = `${Math.round(pr.pSev * 100)}%`;
    document.getElementById('paramIfrCare').value = Math.round(pr.ifrCare * 100);
    document.getElementById('pvIfrCare').textContent = `${Math.round(pr.ifrCare * 100)}%`;
    document.getElementById('paramIfrOver').value = Math.round(pr.ifrOver * 100);
    document.getElementById('pvIfrOver').textContent = `${Math.round(pr.ifrOver * 100)}%`;
  }

  /* =====================================================================
   * 12. EVENT BINDING & ANIMATION LOOP
   * ===================================================================== */
  function bindPolicy(key, chkId, rngId, scaleDiv = 100, isVax = false) {
    const chk = document.getElementById(chkId);
    const rng = document.getElementById(rngId);
    const onChange = (autoEnable = false) => {
      if (state.delayedTrigger) { state.delayedTrigger.applied = true; state.delayedTrigger.cancelled = true; } // Manual override cancels scheduled delay
      if (autoEnable && Number(rng.value) > 0) chk.checked = true;
      state.policies[key + 'On'] = chk.checked;
      state.policies[isVax ? 'vaxRate' : key] = Number(rng.value) / scaleDiv;
      if (isVax && chk.checked) state.policies.vaxStart = 0;
      recomputeHorizons();
      updateKpis();
      renderCharts();
    };
    chk.addEventListener('change', () => onChange(false));
    rng.addEventListener('input', () => {
      rng.style.setProperty('--progress', `${((rng.value - rng.min) / (rng.max - rng.min)) * 100}%`);
      onChange(true);
    });
  }

  function wireEvents() {
    bindPolicy('mask', 'chk-mask', 'rng-mask', 100);
    bindPolicy('mobility', 'chk-mobility', 'rng-mobility', 100);
    bindPolicy('tracing', 'chk-tracing', 'rng-tracing', 100);
    bindPolicy('vax', 'chk-vax', 'rng-vax', 100, true);
    bindPolicy('lockdown', 'chk-lockdown', 'rng-lockdown', 100);
    bindPolicy('surge', 'chk-surge', 'rng-surge', 100);

    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    const playBtn = document.getElementById('playBtn');
    const togglePlay = () => {
      state.playing = !state.playing;
      playBtn.textContent = state.playing ? '⏸ 暂停' : '▶ 继续';
      playBtn.classList.toggle('paused', !state.playing);
      playBtn.setAttribute('aria-pressed', String(state.playing));
    };
    playBtn.addEventListener('click', togglePlay);

    document.getElementById('stepBtn').addEventListener('click', () => {
      // Advance cleanly by 1 full day in crisp sub-ticks
      for (let i = 0; i < 10; i++) stepSimulation(0.1);
      updateKpis();
      renderAll();
    });

    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.speed = Number(btn.dataset.speed);
        document.querySelectorAll('.speed-btn').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('resetBtn').addEventListener('click', () => resetSim(false));
    document.getElementById('lockGhostBtn').addEventListener('click', lockOrUnlockGhost);

    document.getElementById('clearPoliciesBtn').addEventListener('click', () => {
      state.delayedTrigger = null;
      state.policies.maskOn = false;
      state.policies.mobilityOn = false;
      state.policies.tracingOn = false;
      state.policies.vaxOn = false;
      state.policies.lockdownOn = false;
      state.policies.surgeOn = false;
      syncPolicyControlsFromState();
      recomputeHorizons();
      updateKpis();
      renderCharts();
    });

    // Map overlay toggles
    document.getElementById('toggleWavesBtn').addEventListener('click', (e) => {
      state.showWaves = !state.showWaves;
      e.currentTarget.classList.toggle('active', state.showWaves);
      renderCity();
    });
    document.getElementById('toggleTrailsBtn').addEventListener('click', (e) => {
      state.showTrails = !state.showTrails;
      e.currentTarget.classList.toggle('active', state.showTrails);
      renderCity();
    });
    document.getElementById('toggleLabelsBtn').addEventListener('click', (e) => {
      state.showLabels = !state.showLabels;
      e.currentTarget.classList.toggle('active', state.showLabels);
      renderCity();
    });

    // Chart pills
    document.getElementById('stackSrcBtn').addEventListener('click', (e) => {
      state.stackSource = state.stackSource === 'abm' ? 'ode' : 'abm';
      e.currentTarget.textContent = state.stackSource === 'abm' ? 'ABM实测' : 'RK4理论';
      renderStackedChart();
    });
    document.querySelectorAll('[data-dual]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.dualMode = btn.dataset.dual;
        document.querySelectorAll('[data-dual]').forEach(b => b.classList.toggle('active', b === btn));
        renderDualChart();
      });
    });

    // City map click citizen selection
    document.getElementById('cityCanvas').addEventListener('click', (e) => {
      const canvas = e.currentTarget;
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy } = getCityTransform(rect.width, rect.height);
      const wx = (e.clientX - rect.left - ox) / scale;
      const wy = (e.clientY - rect.top - oy) / scale;
      let bestId = -1, bestD2 = 22 * 22;
      for (let i = 0; i < state.agents.length; i++) {
        const a = state.agents[i];
        const d2 = (a.x - wx) ** 2 + (a.y - wy) ** 2;
        if (d2 < bestD2) { bestD2 = d2; bestId = a.id; }
      }
      state.selectedAgentId = bestId;
      if (bestId >= 0) updateInspector(state.agents[bestId]);
      else document.getElementById('agentInspector').hidden = true;
      renderCity();
    });
    document.getElementById('inspCloseBtn').addEventListener('click', () => {
      state.selectedAgentId = -1;
      document.getElementById('agentInspector').hidden = true;
      renderCity();
    });

    // Chart hovers
    const bindHover = (id, key, padL = 34, padR = 10, cb) => {
      const el = document.getElementById(id);
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect();
        const cw = Math.max(10, r.width - padL - padR);
        const frac = (e.clientX - r.left - padL) / cw;
        state[key] = (frac >= 0 && frac <= 1) ? frac * HORIZON_DAYS : null;
        cb();
      });
      el.addEventListener('mouseleave', () => {
        state[key] = null;
        if (id === 'stackCanvas') document.getElementById('stackHoverLabel').textContent = '悬停查看各日详情';
        cb();
      });
    };
    bindHover('stackCanvas', 'hoverDayStack', 34, 22, renderStackedChart);
    bindHover('dualCanvas', 'hoverDayDual', 34, 22, renderDualChart);

    // Detail Modal
    const modal = document.getElementById('detailModal');
    document.getElementById('openDetailBtn').addEventListener('click', () => {
      modal.showModal();
      updateCompareTableIfOpen();
    });
    document.getElementById('closeModalBtn').addEventListener('click', () => modal.close());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.close();
    });

    // Modal disease params
    const bindParam = (id, key, div = 1, fmt) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        state.params[key] = Number(el.value) / div;
        syncParamControlsFromState();
        recomputeHorizons();
        updateKpis();
        renderCharts();
      });
    };
    bindParam('paramR0', 'R0', 1);
    bindParam('paramLatent', 'latentDays', 1);
    bindParam('paramInfect', 'infectDays', 1);
    bindParam('paramSev', 'pSev', 100);
    bindParam('paramIfrCare', 'ifrCare', 100);
    bindParam('paramIfrOver', 'ifrOver', 100);
    document.getElementById('resetParamsBtn').addEventListener('click', () => {
      state.params = { ...DEFAULT_PARAMS };
      syncParamControlsFromState();
      recomputeHorizons();
      updateKpis();
      renderCharts();
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || modal.open) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      else if (e.key === '.' || e.key === 'ArrowRight') {
        for (let i = 0; i < 10; i++) stepSimulation(0.1);
        updateKpis(); renderAll();
      } else if (e.key === 'r' || e.key === 'R') resetSim(false);
      else if (e.key === 'g' || e.key === 'G') lockOrUnlockGhost();
      else if (e.key >= '1' && e.key <= '6') {
        const keys = Object.keys(PRESETS);
        applyPreset(keys[Number(e.key) - 1]);
      }
    });

    window.addEventListener('resize', () => renderAll());
  }

  // Main 60 FPS animation loop
  const DAYS_PER_SECOND_AT_1X = 0.55; // Smooth, readable 1 day ≈ 1.8s at 1× speed!
  function loop(ts) {
    if (!state.lastFrameTs) state.lastFrameTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - state.lastFrameTs) / 1000));
    state.lastFrameTs = ts;
    state.fpsSmooth = state.fpsSmooth * 0.9 + (1 / rawDt) * 0.1;

    if (state.playing && state.day < HORIZON_DAYS) {
      const dd = rawDt * DAYS_PER_SECOND_AT_1X * state.speed;
      // Split large 4× steps into crisp micro-steps so collisions/movement never jump
      const sub = state.speed >= 4 ? 3 : (state.speed >= 2 ? 2 : 1);
      for (let s = 0; s < sub; s++) stepSimulation(dd / sub);
    }

    renderCity();
    state.uiTick++;
    if (state.uiTick % 4 === 0) {
      updateKpis();
      renderCharts();
      document.getElementById('fpsLabel').textContent = `${Math.round(Math.min(60, state.fpsSmooth))} FPS`;
    }

    requestAnimationFrame(loop);
  }

  /* =====================================================================
   * 13. READ-ONLY VERIFICATION & INSPECTION API
   * ===================================================================== */
  window.EpiSimAPI = {
    getState: () => {
      const cnt = countAgents();
      const odeSum = state.liveOdeY.reduce((a, b) => a + b, 0);
      const ep = effPolicies(state.policies, state.day, state.delayedTrigger);
      const betaEff = state.params.R0 * (1 / state.params.infectDays) * ep.betaMult;
      const rt = (betaEff * state.params.infectDays) * ((state.liveOdeY[0] + VAX_SUSC_MULT * state.liveOdeY[1]) / N_POP);
      return {
        N: N_POP,
        preset: state.presetKey,
        day: state.day,
        abm: cnt,
        ode: {
          Su: state.liveOdeY[0], Sv: state.liveOdeY[1],
          S: state.liveOdeY[0] + state.liveOdeY[1],
          E: state.liveOdeY[2], I: state.liveOdeY[3], H: state.liveOdeY[4],
          R: state.liveOdeY[5], D: state.liveOdeY[6],
          sum: odeSum
        },
        rt,
        icuCap: ep.icuCap,
        infEvents: state.infEvents,
        ghostMetrics: state.ghostHorizon?.metrics || null,
        currentMetrics: state.currentHorizon?.metrics || null,
        ghostLocked: state.ghostLocked,
        policies: { ...state.policies },
        abmHistoryLen: state.abmHistory.length,
        odeHistoryLen: state.odeHistory.length,
        economy: calcEconomy(ep.policyDrag, cnt.I, cnt.H, cnt.D, ep.icuCap)
      };
    },
    advanceDays: (days) => {
      const steps = Math.max(1, Math.round(days * 12));
      const dd = days / steps;
      for (let i = 0; i < steps; i++) stepSimulation(dd);
      updateKpis();
      renderAll();
      return window.EpiSimAPI.getState();
    },
    selectPreset: (key) => applyPreset(key),
    getAgentPositions: () => state.agents.slice(0, 20).map(a => ({ id: a.id, x: a.x, y: a.y, state: a.state }))
  };

  /* =====================================================================
   * 14. BOOTSTRAP
   * ===================================================================== */
  wireEvents();
  resetSim(true);
  requestAnimationFrame(loop);

  window.EpiSim = {
    ready: true,
    N: N_POP,
    getState: () => window.EpiSimAPI.getState(),
    advanceDays: (d) => window.EpiSimAPI.advanceDays(d),
    applyPreset: (k) => window.EpiSimAPI.selectPreset(k),
    lockGhost: () => {
      if (!state.ghostLocked) document.getElementById('lockGhostBtn')?.click();
    },
    reset: (keepPreset) => resetSim(!!keepPreset),
    setPolicy: (partial) => {
      Object.assign(state.policies, partial);
      syncPolicyControlsFromState();
      updateKpis();
    },
    countAgents: () => countAgents(),
  };
})();