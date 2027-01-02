(() => {
  'use strict';

  const N_POP = 720;
  const HORIZON = 120;
  const BASE_BEDS = 20;
  const SURGE_MAX = 24;
  const S = 0, E = 1, I = 2, H = 3, R = 4, D = 5;
  const STATE_NAMES = ['易感者 S', '潜伏期 E', '感染者 I', '重症/住院 H', '康复免疫 R', '病亡 D'];
  const STATE_COLORS = ['#6aa8f0', '#f0b429', '#ef5350', '#b06cff', '#2dd4a0', '#6b7c93'];
  const ROLE_NAMES = ['学生', '上班族', '弹性出行', '居家留守'];
  const WORLD_W = 1000;
  const WORLD_H = 720;
  const SEED_E0 = 10;
  const SEED_I0 = 8;
  const INF_RADIUS = 16;
  const HASH_CELL = 28;

  const DISTRICTS = [
    { id: 0, type: 'home', name: '青石里', x: 148, y: 132, rx: 92, ry: 68, color: '#17324f' },
    { id: 1, type: 'home', name: '柳荫苑', x: 430, y: 108, rx: 88, ry: 60, color: '#17324f' },
    { id: 2, type: 'home', name: '东港社区', x: 820, y: 128, rx: 90, ry: 64, color: '#17324f' },
    { id: 3, type: 'home', name: '南湾新村', x: 150, y: 590, rx: 92, ry: 68, color: '#17324f' },
    { id: 4, type: 'home', name: '西岭公寓', x: 430, y: 612, rx: 88, ry: 58, color: '#17324f' },
    { id: 5, type: 'home', name: '北湖花园', x: 812, y: 600, rx: 86, ry: 60, color: '#17324f' },
    { id: 6, type: 'school', name: '城东中学', x: 268, y: 292, rx: 70, ry: 50, color: '#1a3a46' },
    { id: 7, type: 'school', name: '滨河小学', x: 690, y: 478, rx: 66, ry: 48, color: '#1a3a46' },
    { id: 8, type: 'hub', name: '中央交通枢纽', x: 492, y: 352, rx: 86, ry: 64, color: '#24304c' },
    { id: 9, type: 'office', name: '科创商务区', x: 748, y: 286, rx: 76, ry: 54, color: '#1e2d48' },
    { id: 10, type: 'market', name: '夜市街集市', x: 268, y: 478, rx: 70, ry: 48, color: '#2a3148' },
    { id: 11, type: 'hospital', name: '市立医院 ICU', x: 868, y: 430, rx: 102, ry: 92, color: '#2a1d40' }
  ];
  const HOME_IDS = [0, 1, 2, 3, 4, 5];
  const SCHOOL_IDS = [6, 7];
  const HUB_ID = 8, OFFICE_ID = 9, MARKET_ID = 10, HOSP_ID = 11;

  const DEFAULT_PARAMS = {
    R0: 2.8,
    latentDays: 4.0,
    infectDays: 6.0,
    pSev: 0.17,
    ifrCare: 0.11,
    ifrOver: 0.46,
    stayDays: 10.0
  };

  const PRESETS = {
    unmitigated: {
      name: '无干预自然传播',
      policies: {
        maskOn: false, mask: 0.50,
        mobilityOn: false, mobility: 0.45,
        tracingOn: false, tracing: 0.35,
        vaxOn: false, vax: 0.40,
        lockdownOn: false, lockdown: 0.60,
        surgeOn: false, surge: 0.25
      }
    },
    flatten: {
      name: '温和阶梯防控',
      policies: {
        maskOn: true, mask: 0.50,
        mobilityOn: true, mobility: 0.45,
        tracingOn: true, tracing: 0.35,
        vaxOn: false, vax: 0.40,
        lockdownOn: false, lockdown: 0.60,
        surgeOn: true, surge: 0.25
      }
    },
    vaccine: {
      name: '精准流调+疫苗',
      policies: {
        maskOn: true, mask: 0.62,
        mobilityOn: true, mobility: 0.28,
        tracingOn: true, tracing: 0.82,
        vaxOn: true, vax: 0.72,
        lockdownOn: false, lockdown: 0.40,
        surgeOn: true, surge: 0.40
      }
    },
    lockdown: {
      name: '严格封控保底',
      policies: {
        maskOn: true, mask: 0.88,
        mobilityOn: true, mobility: 0.86,
        tracingOn: true, tracing: 0.78,
        vaxOn: false, vax: 0.40,
        lockdownOn: true, lockdown: 0.84,
        surgeOn: true, surge: 0.55
      }
    }
  };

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

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist2(ax, ay, bx, by) {
    const dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }

  function rk4Step(y, dt, f) {
    const k1 = f(y);
    const y2 = y.map((v, i) => v + 0.5 * dt * k1[i]);
    const k2 = f(y2);
    const y3 = y.map((v, i) => v + 0.5 * dt * k2[i]);
    const k3 = f(y3);
    const y4 = y.map((v, i) => v + dt * k3[i]);
    const k4 = f(y4);
    return y.map((v, i) => Math.max(0, v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
  }

  const Engine = {
    N: N_POP,
    WORLD_W, WORLD_H,
    DISTRICTS, STATE_NAMES, STATE_COLORS, ROLE_NAMES,
    S, E, I, H, R, D,
    HOSP_ID, BASE_BEDS,
    rng: makeRng(20261227),
    seed: 20261227,
    day: 0,
    playing: true,
    speed: 1,
    preset: 'flatten',
    params: { ...DEFAULT_PARAMS },
    policies: { ...PRESETS.flatten.policies },
    agents: [],
    beds: [],
    flashes: [],
    history: [],
    odeHistory: [],
    rtHistory: [],
    ode: null,
    infEvents: 0,
    peakActive: 0,
    vaxCount: 0,
    lastHistDay: -1,
    ghost: null,
    ghostLocked: false,
    selectedId: -1,
    showWaves: true,
    showTrails: false,
    showLabels: true,
    fps: 60,
    _fpsAcc: 0,
    _fpsFrames: 0,
    newInfWindow: [],
    infectiousWindow: []
  };

  function icuCap() {
    const p = Engine.policies;
    return BASE_BEDS + (p.surgeOn ? Math.round(SURGE_MAX * p.surge) : 0);
  }

  function maskFactor() {
    const p = Engine.policies;
    return p.maskOn ? (1 - 0.58 * p.mask) : 1;
  }

  function mobilityStayHome() {
    const p = Engine.policies;
    let stay = 0;
    if (p.mobilityOn) stay += 0.72 * p.mobility;
    if (p.lockdownOn) stay += 0.55 * p.lockdown;
    return clamp(stay, 0, 0.94);
  }

  function economyIndex() {
    const p = Engine.policies;
    let eco = 100;
    if (p.maskOn) eco -= 6 * p.mask;
    if (p.mobilityOn) eco -= 22 * p.mobility;
    if (p.tracingOn) eco -= 5 * p.tracing;
    if (p.lockdownOn) eco -= 30 * p.lockdown;
    if (p.vaxOn) eco -= 1.5;
    const active = countState().E + countState().I + countState().H;
    eco -= Math.min(12, active / N_POP * 28);
    return clamp(eco, 8, 100);
  }

  function betaEff() {
    const p = Engine.policies;
    let b = (Engine.params.R0 * 1.22) / Engine.params.infectDays;
    b *= maskFactor();
    if (p.mobilityOn) b *= (1 - 0.42 * p.mobility);
    if (p.lockdownOn) b *= (1 - 0.50 * p.lockdown);
    if (p.tracingOn) b *= (1 - 0.28 * p.tracing);
    const vaxShare = Engine.vaxCount / N_POP;
    b *= (1 - 0.62 * vaxShare);
    return b;
  }

  function odeDeriv(y) {
    const [Sv, Ev, Iv, Hv, Rv, Dv] = y;
    const Nt = Math.max(1e-6, Sv + Ev + Iv + Hv + Rv + Dv);
    const beta = betaEff();
    const sigma = 1 / Engine.params.latentDays;
    const gamma = 1 / Engine.params.infectDays;
    const pSev = Engine.params.pSev;
    const gammaH = 1 / Engine.params.stayDays;
    const occ = Hv;
    const cap = icuCap();
    const overflowShare = occ > cap ? clamp((occ - cap) / Math.max(occ, 1), 0, 1) : 0;
    const cfr = lerp(Engine.params.ifrCare, Engine.params.ifrOver, overflowShare);
    const force = beta * Sv * Iv / Nt;
    return [
      -force,
      force - sigma * Ev,
      sigma * Ev - gamma * Iv,
      pSev * gamma * Iv - gammaH * Hv,
      (1 - pSev) * gamma * Iv + (1 - cfr) * gammaH * Hv,
      cfr * gammaH * Hv
    ];
  }

  function countState() {
    const c = { S: 0, E: 0, I: 0, H: 0, R: 0, D: 0 };
    for (const a of Engine.agents) {
      if (a.state === S) c.S++;
      else if (a.state === E) c.E++;
      else if (a.state === I) c.I++;
      else if (a.state === H) c.H++;
      else if (a.state === R) c.R++;
      else c.D++;
    }
    return c;
  }

  function venueCenter(id) {
    const d = DISTRICTS[id];
    return { x: d.x, y: d.y, rx: d.rx, ry: d.ry };
  }

  function randomInVenue(id, rng) {
    const d = DISTRICTS[id];
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng());
    return {
      x: d.x + Math.cos(ang) * d.rx * 0.72 * rad,
      y: d.y + Math.sin(ang) * d.ry * 0.72 * rad
    };
  }

  function hourOfDay() {
    return (Engine.day % 1) * 24;
  }

  function schedulePhase() {
    const h = hourOfDay();
    const weekend = Math.floor(Engine.day) % 7 >= 5;
    if (h < 6.5) return { key: 'night', label: '夜间居家' };
    if (h < 8.2) return { key: 'commuteOut', label: weekend ? '周末出行' : '晨间通勤' };
    if (h < 16.8) return { key: 'day', label: weekend ? '周末活动' : '日间在岗/在校' };
    if (h < 18.6) return { key: 'commuteBack', label: '傍晚返程' };
    if (h < 21.5) return { key: 'evening', label: '晚间社区活动' };
    return { key: 'night', label: '夜间居家' };
  }

  function destinationFor(agent, phase) {
    if (agent.state === D) return agent.venueId;
    if (agent.state === H) return HOSP_ID;
    if (agent.quarantined) return agent.homeId;
    const stay = mobilityStayHome();
    const weekend = Math.floor(Engine.day) % 7 >= 5;
    if (phase.key === 'night') return agent.homeId;
    if (phase.key === 'evening') {
      if (agent.rngHome > 0.55 + stay * 0.3) return MARKET_ID;
      return agent.homeId;
    }
    if (agent.role === 3) return agent.homeId;
    if (agent.rngHome < stay && (phase.key === 'day' || phase.key === 'commuteOut')) return agent.homeId;
    if (weekend) {
      if (agent.role === 0) return agent.rngHome > 0.5 ? HUB_ID : agent.homeId;
      return agent.rngHome > 0.42 ? HUB_ID : (agent.rngHome > 0.22 ? MARKET_ID : agent.homeId);
    }
    if (agent.role === 0) {
      if (Engine.policies.mobilityOn && Engine.policies.mobility > 0.55 && agent.rngHome < Engine.policies.mobility) return agent.homeId;
      return agent.workId;
    }
    if (agent.role === 1) return agent.workId;
    if (agent.rngHome > 0.62) return HUB_ID;
    if (agent.rngHome > 0.38) return MARKET_ID;
    return OFFICE_ID;
  }

  function assignWork(role, homeId, rng) {
    if (role === 0) return SCHOOL_IDS[Math.floor(rng() * SCHOOL_IDS.length)];
    if (role === 1) return rng() < 0.62 ? OFFICE_ID : HUB_ID;
    if (role === 2) return rng() < 0.5 ? MARKET_ID : HUB_ID;
    return homeId;
  }

  function rebuildBeds() {
    const cap = icuCap();
    Engine.beds = [];
    for (let i = 0; i < cap; i++) Engine.beds.push({ occ: false, agentId: -1 });
    for (const a of Engine.agents) {
      if (a.state === H && a.bedIndex >= 0 && a.bedIndex < cap) {
        Engine.beds[a.bedIndex].occ = true;
        Engine.beds[a.bedIndex].agentId = a.id;
      } else if (a.state === H) {
        a.bedIndex = -1;
        a.overflow = true;
      }
    }
    for (const a of Engine.agents) {
      if (a.state === H && a.bedIndex < 0) tryAdmit(a);
    }
  }

  function tryAdmit(agent) {
    const idx = Engine.beds.findIndex((b) => !b.occ);
    if (idx >= 0) {
      Engine.beds[idx].occ = true;
      Engine.beds[idx].agentId = agent.id;
      agent.bedIndex = idx;
      agent.overflow = false;
    } else {
      agent.bedIndex = -1;
      agent.overflow = true;
    }
  }

  function releaseBed(agent) {
    if (agent.bedIndex >= 0 && Engine.beds[agent.bedIndex]) {
      Engine.beds[agent.bedIndex].occ = false;
      Engine.beds[agent.bedIndex].agentId = -1;
    }
    agent.bedIndex = -1;
    agent.overflow = false;
  }

  function spawnAgents() {
    const rng = Engine.rng;
    Engine.agents = [];
    for (let i = 0; i < N_POP; i++) {
      const homeId = HOME_IDS[i % HOME_IDS.length];
      const roll = rng();
      const role = roll < 0.22 ? 0 : roll < 0.70 ? 1 : roll < 0.90 ? 2 : 3;
      const pos = randomInVenue(homeId, rng);
      const age = role === 0 ? 0.12 + rng() * 0.12 : role === 3 ? 0.68 + rng() * 0.28 : 0.28 + rng() * 0.38;
      Engine.agents.push({
        id: i,
        x: pos.x, y: pos.y,
        tx: pos.x, ty: pos.y,
        homeId,
        workId: assignWork(role, homeId, rng),
        venueId: homeId,
        role,
        age,
        state: S,
        tState: 0,
        vaccinated: false,
        vaxInf: 1,
        vaxSev: 1,
        quarantined: false,
        detected: false,
        bedIndex: -1,
        overflow: false,
        rngHome: rng(),
        speed: 1680 + rng() * 720,
        trail: [],
        lastInfectDay: -99
      });
    }
    const seeds = [];
    while (seeds.length < SEED_E0 + SEED_I0) {
      const id = Math.floor(rng() * N_POP);
      if (!seeds.includes(id)) seeds.push(id);
    }
    seeds.forEach((id, k) => {
      const a = Engine.agents[id];
      a.state = k < SEED_E0 ? E : I;
      a.tState = rng() * 1.2;
    });
  }

  function resetOdeFromAbm() {
    const c = countState();
    Engine.ode = [c.S, c.E, c.I, c.H, c.R, c.D];
  }

  function recordHistory(force) {
    if (!force && Engine.day - Engine.lastHistDay < 0.12) return;
    Engine.lastHistDay = Engine.day;
    const c = countState();
    const active = c.E + c.I + c.H;
    Engine.peakActive = Math.max(Engine.peakActive, active);
    Engine.history.push({
      day: Engine.day,
      S: c.S, E: c.E, I: c.I, H: c.H, R: c.R, D: c.D,
      icu: c.H, cap: icuCap(),
      rt: currentRt(),
      eco: economyIndex()
    });
    if (Engine.ode) {
      Engine.odeHistory.push({
        day: Engine.day,
        S: Engine.ode[0], E: Engine.ode[1], I: Engine.ode[2],
        H: Engine.ode[3], R: Engine.ode[4], D: Engine.ode[5]
      });
    }
    Engine.rtHistory.push({ day: Engine.day, rt: currentRt() });
    if (Engine.history.length > 520) Engine.history.shift();
    if (Engine.odeHistory.length > 520) Engine.odeHistory.shift();
    if (Engine.rtHistory.length > 520) Engine.rtHistory.shift();
  }

  function theoreticalRt() {
    const c = countState();
    const p = Engine.policies;
    let theo = Engine.params.R0 * (c.S / N_POP) * maskFactor();
    if (p.mobilityOn) theo *= (1 - 0.42 * p.mobility);
    if (p.lockdownOn) theo *= (1 - 0.50 * p.lockdown);
    if (p.tracingOn) theo *= (1 - 0.28 * p.tracing);
    theo *= (1 - 0.55 * (Engine.vaxCount / N_POP));
    return clamp(theo, 0.05, 6);
  }

  function currentRt() {
    const win = 2.0;
    const recentInf = Engine.newInfWindow.filter((e) => Engine.day - e.day <= win);
    const infCount = recentInf.reduce((s, e) => s + e.n, 0);
    const c = countState();
    const infectious = Math.max(1.2, c.I + c.E * 0.2);
    const raw = (infCount / infectious) * (Engine.params.infectDays / win);
    const theo = theoreticalRt();
    if (Engine.day < 1.2 || infCount < 2) return theo;
    return clamp(0.62 * raw + 0.38 * theo, 0.04, 6.5);
  }

  function metricsNow() {
    const c = countState();
    return {
      peakI: Engine.peakActive,
      deaths: c.D,
      attackRate: (N_POP - c.S) / N_POP,
      economy: economyIndex(),
      icuPeak: Math.max(...Engine.history.map((h) => h.H), c.H),
      day: Engine.day
    };
  }

  function infectAgent(target, source) {
    if (target.state !== S) return false;
    target.state = E;
    target.tState = 0;
    target.lastInfectDay = Engine.day;
    Engine.infEvents++;
    Engine.flashes.push({
      x1: source.x, y1: source.y, x2: target.x, y2: target.y,
      life: 0.55
    });
    if (Engine.flashes.length > 80) Engine.flashes.shift();
    return true;
  }

  function buildHash() {
    const map = new Map();
    for (const a of Engine.agents) {
      if (a.state === D) continue;
      const cx = Math.floor(a.x / HASH_CELL);
      const cy = Math.floor(a.y / HASH_CELL);
      const key = cx + ',' + cy;
      let bucket = map.get(key);
      if (!bucket) { bucket = []; map.set(key, bucket); }
      bucket.push(a);
    }
    return map;
  }

  function neighbors(map, a) {
    const cx = Math.floor(a.x / HASH_CELL);
    const cy = Math.floor(a.y / HASH_CELL);
    const out = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = map.get((cx + dx) + ',' + (cy + dy));
        if (bucket) for (const b of bucket) out.push(b);
      }
    }
    return out;
  }

  function venueMult(id) {
    const t = DISTRICTS[id].type;
    if (t === 'hub') return 1.62;
    if (t === 'school') return 1.38;
    if (t === 'market') return 1.32;
    if (t === 'office') return 1.08;
    if (t === 'hospital') return 0.28;
    return 0.58;
  }

  function stepTransmission(dt) {
    const map = buildHash();
    const pMask = maskFactor();
    let newInf = 0;
    const r2 = INF_RADIUS * INF_RADIUS;
    for (const src of Engine.agents) {
      if (src.state !== I || src.quarantined) continue;
      const near = neighbors(map, src);
      for (const dst of near) {
        if (dst.id === src.id || dst.state !== S) continue;
        if (dist2(src.x, src.y, dst.x, dst.y) > r2) continue;
        const sameVenue = src.venueId === dst.venueId ? 1 : 0.55;
        const rate = 0.145 * venueMult(src.venueId) * pMask * dst.vaxInf * sameVenue;
        const p = 1 - Math.exp(-rate * dt);
        if (Engine.rng() < p) {
          if (infectAgent(dst, src)) newInf++;
        }
      }
    }
    if (newInf) Engine.newInfWindow.push({ day: Engine.day, n: newInf });
    Engine.newInfWindow = Engine.newInfWindow.filter((e) => Engine.day - e.day <= 2.2);
  }

  function stepDisease(dt) {
    const latent = Engine.params.latentDays;
    const infect = Engine.params.infectDays;
    const stay = Engine.params.stayDays;
    for (const a of Engine.agents) {
      if (a.state === D || a.state === S || a.state === R) continue;
      a.tState += dt;
      if (a.state === E && a.tState >= latent * (0.82 + a.age * 0.2)) {
        a.state = I;
        a.tState = 0;
      } else if (a.state === I && a.tState >= infect * (0.85 + a.rngHome * 0.25)) {
        const pSev = Engine.params.pSev * (0.55 + a.age * 0.9) * a.vaxSev;
        if (Engine.rng() < pSev) {
          a.state = H;
          a.tState = 0;
          a.venueId = HOSP_ID;
          tryAdmit(a);
        } else {
          a.state = R;
          a.tState = 0;
          a.quarantined = false;
        }
      } else if (a.state === H && a.tState >= stay * (0.8 + a.age * 0.25)) {
        const cfr = a.overflow ? Engine.params.ifrOver : Engine.params.ifrCare;
        const pDeath = clamp(cfr * (0.7 + a.age * 0.7), 0.02, 0.85);
        releaseBed(a);
        if (Engine.rng() < pDeath) {
          a.state = D;
        } else {
          a.state = R;
        }
        a.tState = 0;
        a.quarantined = false;
      }
    }
  }

  function stepTracing(dt) {
    const p = Engine.policies;
    if (!p.tracingOn) {
      for (const a of Engine.agents) {
        if (a.quarantined && a.state !== H && a.state !== D) {
          a.quarantineLeft = (a.quarantineLeft || 0) - dt;
          if (a.quarantineLeft <= 0) a.quarantined = false;
        }
      }
      return;
    }
    const detectP = 1 - Math.exp(- (0.18 + 0.85 * p.tracing) * dt);
    const map = buildHash();
    for (const a of Engine.agents) {
      if (a.state !== I || a.detected) continue;
      if (Engine.rng() < detectP) {
        a.detected = true;
        a.quarantined = true;
        a.quarantineLeft = 8;
        const near = neighbors(map, a);
        for (const b of near) {
          if (b.id === a.id) continue;
          if (b.state !== E && b.state !== I && b.state !== S) continue;
          if (dist2(a.x, a.y, b.x, b.y) > (INF_RADIUS * 1.8) ** 2) continue;
          if (Engine.rng() < p.tracing) {
            b.quarantined = true;
            b.quarantineLeft = 7;
          }
        }
      }
    }
    for (const a of Engine.agents) {
      if (!a.quarantined) continue;
      a.quarantineLeft = (a.quarantineLeft || 7) - dt;
      if (a.quarantineLeft <= 0 && a.state !== I) a.quarantined = false;
      if (a.state === R || a.state === D) a.quarantined = false;
    }
  }

  function stepVaccination(dt) {
    const p = Engine.policies;
    if (!p.vaxOn) return;
    const daily = 0.008 + 0.028 * p.vax;
    const n = Math.max(0, Math.round(N_POP * daily * dt + (Engine.rng() < (N_POP * daily * dt) % 1 ? 1 : 0)));
    if (n <= 0) return;
    const pool = Engine.agents.filter((a) => a.state === S && !a.vaccinated);
    for (let i = 0; i < n && pool.length; i++) {
      const idx = Math.floor(Engine.rng() * pool.length);
      const a = pool.splice(idx, 1)[0];
      a.vaccinated = true;
      Engine.vaxCount++;
      if (Engine.rng() < 0.68) {
        a.state = R;
        a.tState = 0;
      } else {
        a.vaxInf = 0.38;
        a.vaxSev = 0.18;
      }
    }
  }

  function stepMovement(dt) {
    const phase = schedulePhase();
    for (const a of Engine.agents) {
      if (a.state === D) continue;
      const destId = destinationFor(a, phase);
      if (destId !== a.venueId || dist2(a.x, a.y, a.tx, a.ty) < 16) {
        a.venueId = destId;
        const spot = randomInVenue(destId, Engine.rng);
        a.tx = spot.x;
        a.ty = spot.y;
      }
      if (a.state === H) {
        const cap = Math.max(1, Engine.beds.length);
        const col = a.bedIndex >= 0 ? a.bedIndex % 8 : (a.id % 6);
        const row = a.bedIndex >= 0 ? Math.floor(a.bedIndex / 8) : 6 + (a.id % 3);
        const hos = DISTRICTS[HOSP_ID];
        a.tx = hos.x - 56 + col * 16;
        a.ty = hos.y - 28 + row * 14;
        a.venueId = HOSP_ID;
      }
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const dist = Math.hypot(dx, dy) || 1;
        const spd = (a.state === H ? 2200 : a.speed) * (a.quarantined ? 0.28 : 1);
      const step = Math.min(dist, spd * dt);
      a.x += (dx / dist) * step;
      a.y += (dy / dist) * step;
      a.x = clamp(a.x, 18, WORLD_W - 18);
      a.y = clamp(a.y, 18, WORLD_H - 18);
      if (Engine.showTrails) {
        a.trail.push({ x: a.x, y: a.y });
        if (a.trail.length > 18) a.trail.shift();
      }
    }
  }

  function stepOde(dt) {
    if (!Engine.ode) resetOdeFromAbm();
    let left = dt;
    const h = 0.05;
    while (left > 1e-6) {
      const step = Math.min(h, left);
      Engine.ode = rk4Step(Engine.ode, step, odeDeriv);
      left -= step;
    }
    const sum = Engine.ode.reduce((s, v) => s + v, 0);
    if (sum > 0) {
      const k = N_POP / sum;
      Engine.ode = Engine.ode.map((v) => v * k);
    }
  }

  function stepFlashes(dt) {
    for (const f of Engine.flashes) f.life -= dt * 2.4;
    Engine.flashes = Engine.flashes.filter((f) => f.life > 0);
  }

  function simulate(dtDays) {
    if (dtDays <= 0) return;
    const maxStep = 0.045;
    let left = dtDays;
    while (left > 1e-6) {
      const dt = Math.min(maxStep, left);
      stepMovement(dt);
      stepTransmission(dt);
      stepDisease(dt);
      stepTracing(dt);
      stepVaccination(dt);
      stepOde(dt);
      stepFlashes(dt);
      Engine.day += dt;
      left -= dt;
      recordHistory(false);
    }
    rebuildBedsSoft();
    recordHistory(false);
  }

  function rebuildBedsSoft() {
    const cap = icuCap();
    if (Engine.beds.length !== cap) rebuildBeds();
  }

  function resetSim(keepPolicy) {
    Engine.rng = makeRng(Engine.seed);
    Engine.day = 0;
    Engine.infEvents = 0;
    Engine.peakActive = 0;
    Engine.vaxCount = 0;
    Engine.lastHistDay = -1;
    Engine.history = [];
    Engine.odeHistory = [];
    Engine.rtHistory = [];
    Engine.flashes = [];
    Engine.newInfWindow = [];
    Engine.selectedId = -1;
    if (!keepPolicy) {
      Engine.policies = { ...PRESETS[Engine.preset].policies };
    }
    spawnAgents();
    rebuildBeds();
    resetOdeFromAbm();
    recordHistory(true);
  }

  function applyPreset(key) {
    if (!PRESETS[key]) return Engine.getState();
    Engine.preset = key;
    Engine.policies = { ...PRESETS[key].policies };
    resetSim(true);
    return Engine.getState();
  }

  function setPolicy( partial ) {
    const p = Engine.policies;
    const map = {
      maskOn: 'maskOn', mask: 'mask',
      mobilityOn: 'mobilityOn', mobility: 'mobility',
      tracingOn: 'tracingOn', tracing: 'tracing',
      vaxOn: 'vaxOn', vax: 'vax', vaxRate: 'vax',
      lockdownOn: 'lockdownOn', lockdown: 'lockdown',
      surgeOn: 'surgeOn', surge: 'surge'
    };
    for (const [k, v] of Object.entries(partial || {})) {
      const key = map[k];
      if (!key) continue;
      if (typeof p[key] === 'boolean') p[key] = !!v;
      else p[key] = clamp(Number(v), 0, 1);
    }
    rebuildBeds();
    return Engine.getState();
  }

  function lockGhost() {
    Engine.ghost = {
      history: Engine.history.map((h) => ({ ...h })),
      metrics: metricsNow(),
      preset: Engine.preset,
      day: Engine.day
    };
    Engine.ghostLocked = true;
    return Engine.getState();
  }

  Engine.countState = countState;
  Engine.icuCap = icuCap;
  Engine.economyIndex = economyIndex;
  Engine.currentRt = currentRt;
  Engine.schedulePhase = schedulePhase;
  Engine.hourOfDay = hourOfDay;
  Engine.simulate = simulate;
  Engine.resetSim = resetSim;
  Engine.applyPreset = applyPreset;
  Engine.setPolicy = setPolicy;
  Engine.lockGhost = lockGhost;
  Engine.metricsNow = metricsNow;
  Engine.PRESETS = PRESETS;
  Engine.recordHistory = recordHistory;

  Engine.getState = function getState() {
    const c = countState();
    const ode = Engine.ode || [c.S, c.E, c.I, c.H, c.R, c.D];
    return {
      day: Engine.day,
      preset: Engine.preset,
      infEvents: Engine.infEvents,
      icuCap: icuCap(),
      rt: currentRt(),
      economy: economyIndex(),
      playing: Engine.playing,
      speed: Engine.speed,
      abm: c,
      ode: { S: ode[0], E: ode[1], I: ode[2], H: ode[3], R: ode[4], D: ode[5], sum: ode.reduce((s, v) => s + v, 0) },
      abmHistoryLen: Engine.history.length,
      odeHistoryLen: Engine.odeHistory.length,
      ghostLocked: Engine.ghostLocked,
      ghostMetrics: Engine.ghost ? Engine.ghost.metrics : null,
      currentMetrics: metricsNow(),
      bedsDrawn: Engine.beds.length,
      overflow: Engine.agents.filter((a) => a.state === H && a.overflow).length,
      vaxCount: Engine.vaxCount,
      zones: {
        homes: DISTRICTS.filter((d) => d.type === 'home').length,
        schools: DISTRICTS.filter((d) => d.type === 'school').length,
        hubs: DISTRICTS.filter((d) => d.type === 'hub' || d.type === 'market' || d.type === 'office').length,
        hospital: DISTRICTS.filter((d) => d.type === 'hospital').length
      },
      policies: { ...Engine.policies }
    };
  };

  window.__EpiEngine = Engine;
})();
