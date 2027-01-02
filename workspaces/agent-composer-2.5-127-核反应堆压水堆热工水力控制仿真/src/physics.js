'use strict';

const RATED_MWT = 3000;
const RATED_MWE = 1000;
const BETA = 0.0065;
const LAMBDA = 0.055;
const LDEC = 0.077;
const W_ROD = 0.052;
const ALPHA_M = -6.2e-4;
const ALPHA_F = -4.2e-5;
const W_XE = 0.026;
const UA0 = 119;
const CP_PRI = 820;
const P_SET = 15.5;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v, fb) => (Number.isFinite(v) ? v : fb);
const rodWorthFrac = (z) => {
  const x = clamp(z, 0, 1);
  return x * x * (3 - 2 * x);
};

function tsat(p) {
  const table = [
    [0.08, 93], [0.1, 99.6], [0.5, 151.8], [1, 179.9], [2, 212.4],
    [3, 233.9], [4, 250.4], [5, 263.9], [6, 275.6], [6.8, 283.8],
    [8, 295.0], [10, 311.0], [12, 324.6], [14, 336.6], [15.5, 344.8],
    [16.5, 350.7], [18, 357.0]
  ];
  p = clamp(p, 0.08, 18);
  for (let i = 1; i < table.length; i++) {
    if (p <= table[i][0]) {
      const [p0, t0] = table[i - 1];
      const [p1, t1] = table[i];
      return lerp(t0, t1, (p - p0) / (p1 - p0));
    }
  }
  return 357;
}

function gridTarget(hour) {
  const h = ((hour % 24) + 24) % 24;
  const morning = Math.exp(-Math.pow((h - 9.2) / 1.8, 2));
  const evening = Math.exp(-Math.pow((h - 19.4) / 2.1, 2));
  const night = 0.62 + 0.04 * Math.sin(h);
  const base = 640 + 210 * morning + 250 * evening + 40 * Math.sin(h * 0.7);
  const noise = 8 * Math.sin(h * 11.3) + 5 * Math.sin(h * 27.1);
  return clamp(base * (h < 6 ? night / 0.7 : 1) + noise, 520, 930);
}

function xeEq(prel) {
  const p = clamp(prel, 0, 1.3);
  return p / (0.35 + 0.65 * p + 0.15 * p * p);
}

class PWREngine {
  constructor(opts = {}) {
    this.opts = opts;
    this.state = {};
  }

  hotState() {
    const hour = 10.4;
    const load = gridTarget(hour);
    const mwe = clamp(load, 750, 850);
    const pth = mwe / 0.333;
    const n = pth / RATED_MWT;
    const rod = 0.48;
    const tavg = 292 + 16 * n;
    Object.assign(this.state, {
      hour,
      n,
      C: (BETA / (LAMBDA * LDEC)) * n,
      rod,
      rodCmd: rod,
      rod0: rod,
      Tavg: tavg,
      Tavg0: tavg,
      Tfuel: tavg + 410 * n,
      Tfuel0: tavg + 410 * n,
      Thot: tavg + 13.6 * n / 0.8,
      Tcold: tavg - 13.6 * n / 0.8,
      Prcs: 15.5,
      Pstm: 6.82,
      flow: 1,
      flowCmd: 1,
      inv: 1,
      pzr: 0.81,
      heaters: 0.15,
      spray: 0,
      Xe: xeEq(n),
      Xe0: xeEq(n),
      I: xeEq(n),
      H1: 0.040 * n * RATED_MWT,
      H2: 0.026 * n * RATED_MWT,
      valve: mwe / RATED_MWE,
      valveCmd: mwe / RATED_MWE,
      dump: 0,
      dumpCmd: 0,
      rpm: 1500,
      MWe: mwe,
      freq: 50,
      loadTgt: load,
      stmFlow: mwe / RATED_MWE,
      Qsg: UA0 * Math.max(0, tavg - tsat(6.82)),
      Pth: pth,
      Pfis: n * RATED_MWT,
      Pdec: 0.066 * n * RATED_MWT,
      rho: 0,
      rho0: 0,
      scram: false,
      scramT: 0,
      rcpTrip: false,
      loca: false,
      loadRej: false,
      eccs: false,
      rcpOn: true,
      gridTied: true,
      autoRod: true,
      autoLoad: true,
      mode: "POWER",
      heatup: false,
      startup: false,
      leak: 0,
      relief: 0,
      turbineTrip: false,
      msiv: 1,
      genBrk: true,
      city: mwe / 900,
      Cherenkov: n,
      dumpManual: false
    });
    this.state.rho = 0;
  }

  coldState() {
    Object.assign(this.state, {
      hour: this.state.hour || 6.2,
      n: 1e-6,
      C: (BETA / (LAMBDA * LDEC)) * 1e-6,
      rod: 1,
      rodCmd: 1,
      rod0: 1,
      Tavg: 52,
      Tavg0: 52,
      Tfuel: 54,
      Tfuel0: 54,
      Thot: 53,
      Tcold: 51,
      Prcs: 2.6,
      Pstm: 0.12,
      flow: 0.35,
      flowCmd: 0.35,
      inv: 1,
      pzr: 0.42,
      heaters: 0,
      spray: 0,
      Xe: 0.05,
      Xe0: 0.05,
      I: 0.05,
      H1: 2,
      H2: 3,
      valve: 0,
      valveCmd: 0,
      dump: 0,
      dumpCmd: 0,
      rpm: 0,
      MWe: 0,
      freq: 50,
      loadTgt: gridTarget(this.state.hour || 6.2),
      stmFlow: 0,
      Qsg: 8,
      Pth: 5,
      Pfis: 0,
      Pdec: 5,
      rho: -0.04,
      rho0: 0,
      scram: false,
      scramT: 0,
      rcpTrip: false,
      loca: false,
      loadRej: false,
      eccs: false,
      rcpOn: true,
      gridTied: false,
      autoRod: false,
      autoLoad: false,
      mode: "COLD",
      heatup: false,
      startup: false,
      leak: 0,
      relief: 0,
      turbineTrip: true,
      msiv: 0,
      genBrk: false,
      city: 0.2,
      Cherenkov: 0
    });
    this.state.rho0 = 0.018;
  }

  reactivity() {
    let rho = 0;
    rho -= W_ROD * (rodWorthFrac(this.state.rod) - rodWorthFrac(this.state.rod0));
    rho += ALPHA_M * (this.state.Tavg - this.state.Tavg0);
    rho += ALPHA_F * (this.state.Tfuel - this.state.Tfuel0);
    rho += -W_XE * (this.state.Xe - this.state.Xe0);
    if (this.state.mode === "COLD" || this.state.mode === "HEATUP" || this.state.mode === "HOTSTANDBY") {
      rho = -0.038 + W_ROD * (1 - rodWorthFrac(this.state.rod)) * 0.92 + ALPHA_M * (this.state.Tavg - 52) * 0.35;
    }
    if (this.state.scram) rho = Math.min(rho, -0.028 - 0.01 * this.state.rod);
    return clamp(finite(rho, -0.05), -0.08, 0.008);
  }

  alarms() {
    const a = {
      flux: this.state.n > 1.08,
      temp: this.state.Thot > 332 || this.state.Tavg > 328,
      flow: this.state.flow < 0.90,
      php: this.state.Prcs > 16.2,
      plp: this.state.Prcs < 14.2,
      pzr: this.state.pzr < 0.22,
      loca: this.state.loca,
      ospd: this.state.rpm > 1560,
      freq: Math.abs(this.state.freq - 50) > 0.25,
      load: Math.abs(this.state.MWe - this.state.loadTgt) > 45 && this.state.mode === "POWER",
      scram: this.state.scram,
      eccs: this.state.eccs
    };
    const severe = a.flux && this.state.n > 1.18 || a.php || a.plp && this.state.Prcs < 13.2 || a.flow && this.state.flow < 0.87 || a.temp && this.state.Thot > 343 || a.pzr && this.state.pzr < 0.14 || a.ospd && this.state.rpm > 1650 || this.state.loca && this.state.inv < 0.82;
    return { a, severe, any: Object.values(a).some(Boolean) };
  }

  maybeAutoScram() {
    if (this.state.scram || this.state.mode === "COLD" || this.state.mode === "HEATUP") return;
    if (this.state.n > 1.20 || this.state.Prcs > 16.85 || this.state.Prcs < 12.6 || this.state.flow < 0.48 || this.state.Thot > 346 || this.state.pzr < 0.12 || this.state.rpm > 1760) {
      this.doScram("反应堆保护系统自动触发 SCRAM");
    }
  }

  doScram(reason) {
    if (this.state.scram) return;
    this.state.scram = true;
    this.state.scramT = 0;
    this.state.rodCmd = 1;
    this.state.autoRod = false;
    this.state.autoLoad = false;
    this.state.turbineTrip = true;
    this.state.valveCmd = 0;
    this.state.dumpCmd = 0.7;
    this.state.genBrk = false;
    this.state.gridTied = false;
    this.state.mode = "SCRAM";
    if (this.opts.onScram) this.opts.onScram(reason);
  }

  stepPhysics(dt) {
    this.state.hour += dt / 18;
    if (this.state.hour >= 24) this.state.hour -= 24;
    this.state.loadTgt = this.state.loadRej ? 80 : gridTarget(this.state.hour);

    if (this.state.heatup) {
      this.state.rcpOn = true;
      this.state.flowCmd = 0.85;
      this.state.heaters = 1;
      this.state.Tavg += (291 - this.state.Tavg) * dt / 18;
      this.state.Prcs += (15.5 - this.state.Prcs) * dt / 16;
      if (this.state.Tavg > 285 && this.state.Prcs > 15.1) {
        this.state.heatup = false;
        this.state.mode = "HOTSTANDBY";
        this.state.Pstm = 6.4;
        this.state.msiv = 1;
        if (this.opts.onLog) this.opts.onLog("热备用建立：一回路 291°C / 15.5 MPa，等待临界", "c");
      }
    }
    if (this.state.startup) {
      this.state.autoRod = false;
      this.state.rodCmd = Math.max(0.42, this.state.rodCmd - 0.012 * dt);
      if (this.state.n > 0.12) {
        this.state.msiv = 1;
        this.state.turbineTrip = false;
        this.state.valveCmd = Math.min(0.8, this.state.valveCmd + 0.04 * dt);
      }
      if (this.state.n > 0.72 && this.state.MWe > 680) {
        this.state.startup = false;
        this.state.gridTied = true;
        this.state.genBrk = true;
        this.state.autoRod = true;
        this.state.autoLoad = true;
        this.state.mode = "POWER";
        this.state.Tavg0 = this.state.Tavg;
        this.state.Tfuel0 = this.state.Tfuel;
        this.state.rod0 = this.state.rod;
        this.state.Xe0 = this.state.Xe;
                if (this.opts.onLog) this.opts.onLog("机组并网，转入功率运行与负荷跟踪", "c");
      }
    }

    if (this.state.autoRod && !this.state.scram && this.state.mode === "POWER") {
      const pDem = clamp(this.state.loadTgt / RATED_MWE, 0.55, 0.98);
      const tProg = 292 + 16 * pDem;
      const errT = this.state.Tavg - tProg;
      const errN = this.state.n - pDem;
      this.state.rodCmd = clamp(this.state.rodCmd + (errT * 0.010 + errN * 0.018) * dt, 0.16, 0.86);
    }
    if (this.state.autoLoad && !this.state.turbineTrip && this.state.gridTied) {
      const err = (this.state.loadTgt - this.state.MWe) / RATED_MWE;
      this.state.valveCmd = clamp(this.state.valveCmd + err * 0.85 * dt, 0.05, 1);
    }
    if (this.state.loadRej) {
      this.state.dumpCmd = Math.max(this.state.dumpCmd, 0.72);
      this.state.valveCmd = Math.max(0.06, this.state.valveCmd - 0.55 * dt);
    }
    if (this.state.Pstm > 7.35) this.state.dumpCmd = Math.max(this.state.dumpCmd, clamp((this.state.Pstm - 7.35) / 0.8, 0, 0.9));
    if (!this.state.loadRej && this.state.Pstm < 7.05 && !this.state.dumpManual) {
      this.state.dumpCmd += (0 - this.state.dumpCmd) * dt / 1.4;
    }

    const rodRate = this.state.scram ? 1.05 : 0.045;
    if (this.state.rod < this.state.rodCmd) this.state.rod = Math.min(this.state.rodCmd, this.state.rod + rodRate * dt);
    else this.state.rod = Math.max(this.state.rodCmd, this.state.rod - rodRate * dt);
    this.state.valve += (this.state.valveCmd - this.state.valve) * clamp(dt / 0.35, 0, 1);
    this.state.dump += (this.state.dumpCmd - this.state.dump) * clamp(dt / 0.4, 0, 1);

    if (this.state.rcpTrip) this.state.flowCmd = 0.55;
    else if (this.state.rcpOn) this.state.flowCmd = this.state.mode === "COLD" || this.state.mode === "HEATUP" ? Math.max(this.state.flowCmd, 0.4) : 1;
    else this.state.flowCmd = 0.08;
    this.state.flow += (this.state.flowCmd - this.state.flow) * dt / (this.state.rcpTrip ? 1.1 : 2.4);
    this.state.flow = clamp(this.state.flow, 0.04, 1.08);

    if (this.state.loca) {
      this.state.leak = 0.022 + 0.012 * clamp((this.state.Prcs - 8) / 8, 0, 1);
      this.state.inv -= this.state.leak * dt;
    } else {
      this.state.leak = 0;
    }
    if (this.state.eccs) this.state.inv += 0.048 * dt;
    if (!this.state.loca && !this.state.eccs) this.state.inv += (1 - this.state.inv) * dt / 8;
    this.state.inv = clamp(this.state.inv, 0.18, 1.08);
    if (this.state.mode === "COLD" || this.state.mode === "HEATUP") {
      this.state.pzr = clamp(0.46 + 0.18 * (this.state.inv - 1) + 0.0012 * (this.state.Tavg - 52), 0.22, 0.78);
    } else {
      this.state.pzr = clamp(0.18 + 0.48 * this.state.inv + 0.006 * (this.state.Tavg - 280) - 0.10 * (1 - this.state.inv), 0.06, 0.92);
    }

    this.state.rho = this.reactivity();
    const n0 = Math.max(this.state.n, 1e-8);
    const dn = ((this.state.rho - BETA) / LAMBDA) * n0 + LDEC * this.state.C;
    const dC = (BETA / LAMBDA) * n0 - LDEC * this.state.C;
    const nMid = Math.max(1e-8, n0 + 0.5 * dt * dn);
    const CMid = Math.max(0, this.state.C + 0.5 * dt * dC);
    const dn2 = ((this.state.rho - BETA) / LAMBDA) * nMid + LDEC * CMid;
    const dC2 = (BETA / LAMBDA) * nMid - LDEC * CMid;
    this.state.n = clamp(n0 + dt * dn2, 1e-8, 1.45);
    this.state.C = clamp(this.state.C + dt * dC2, 0, 80);

    this.state.Pfis = this.state.n * RATED_MWT;
    this.state.H1 += ((0.040 * this.state.Pfis) - this.state.H1) / 12 * dt;
    this.state.H2 += ((0.026 * this.state.Pfis) - this.state.H2) / 180 * dt;
    this.state.H1 = Math.max(0, this.state.H1);
    this.state.H2 = Math.max(0, this.state.H2);
    this.state.Pdec = this.state.H1 + this.state.H2;
    this.state.Pth = clamp(this.state.Pfis * 0.934 + this.state.Pdec, 0, 4300);

    const TsatP = tsat(this.state.Pstm);
    const ua = UA0 * Math.pow(this.state.flow, 0.8) * (0.55 + 0.45 * this.state.msiv);
    this.state.Qsg = ua * Math.max(0, this.state.Tavg - TsatP);
    if (this.state.mode === "COLD") this.state.Qsg = 6 + 10 * this.state.flow;
    this.state.Tavg += ((this.state.Pth - this.state.Qsg) / CP_PRI) * dt;
    if (this.state.heaters > 0.4 && (this.state.mode === "COLD" || this.state.mode === "HEATUP")) this.state.Tavg += 0.35 * this.state.heaters * dt;
    this.state.Tavg = clamp(this.state.Tavg, 28, 360);

    const dT = this.state.Pth / Math.max(18, 88 * this.state.flow);
    this.state.Thot = clamp(this.state.Tavg + 0.5 * dT, 30, 370);
    this.state.Tcold = clamp(this.state.Tavg - 0.5 * dT, 25, 350);
    this.state.Tfuel = this.state.Tavg + 410 * (this.state.Pth / RATED_MWT);
    this.state.Cherenkov += ((this.state.n) - this.state.Cherenkov) * dt / 0.6;

      const pExp = P_SET + 0.085 * (this.state.Tavg - 305) + 6.8 * (this.state.inv - 1) - 2.6 * this.state.leak * 8;
    if (this.state.mode === "POWER" || this.state.mode === "SCRAM" || this.state.mode === "HOTSTANDBY") {
      this.state.heaters = this.state.Prcs < 15.42 ? clamp((15.48 - this.state.Prcs) / 0.25, 0.1, 1) : 0.05;
      this.state.spray = this.state.Prcs > 15.58 ? clamp((this.state.Prcs - 15.55) / 0.3, 0, 1) : 0;
      this.state.relief = this.state.Prcs > 16.55 ? clamp((this.state.Prcs - 16.55) / 0.4, 0, 1) : 0;
      const pDot = (pExp - this.state.Prcs) / 2.8 + 0.12 * this.state.heaters - 0.18 * this.state.spray - 0.55 * this.state.relief - 0.9 * this.state.leak;
      this.state.Prcs += pDot * dt;
    }
    this.state.Prcs = clamp(this.state.Prcs, 0.2, 18.2);

    const mGen = this.state.Qsg / 3000;
    const mTurb = this.state.msiv * this.state.valve * Math.sqrt(Math.max(0.04, this.state.Pstm / 6.82)) * (this.state.turbineTrip ? 0.03 : 1);
    const mDump = this.state.dump * Math.sqrt(Math.max(0.04, this.state.Pstm / 6.82)) * 0.9;
    this.state.stmFlow = mTurb;
    this.state.Pstm += (mGen - mTurb - mDump) / 7.2 * dt;
    if (this.state.mode === "COLD") this.state.Pstm += (0.12 - this.state.Pstm) * dt / 4;
    this.state.Pstm = clamp(this.state.Pstm, 0.08, 9.2);

    const steamPower = mTurb * 1000;
    if (this.state.genBrk && this.state.gridTied) {
      this.state.rpm += (1500 + (this.state.freq - 50) * 30 - this.state.rpm) * dt / 0.45;
      this.state.MWe += (steamPower - this.state.MWe) * dt / 0.7;
    } else {
      const loadDrag = this.state.genBrk ? this.state.MWe * 1.4 : 22;
      this.state.rpm += ((steamPower * 0.42 - loadDrag) / 36) * dt * 10;
      this.state.MWe += ((this.state.genBrk ? steamPower * 0.5 : 0) - this.state.MWe) * dt / 0.8;
    }
    if (this.state.turbineTrip) {
      this.state.rpm += (0 - this.state.rpm) * dt / 6.5;
      this.state.MWe += (0 - this.state.MWe) * dt / 1.2;
    }
    this.state.rpm = clamp(this.state.rpm, 0, 1900);
    this.state.MWe = clamp(this.state.MWe, 0, 1250);

    const mismatch = (this.state.MWe - this.state.loadTgt) / RATED_MWE;
    if (this.state.gridTied) this.state.freq += (mismatch * 0.55 - (this.state.freq - 50) * 0.35) * dt;
    else this.state.freq += (50 - this.state.freq) * dt / 3;
    this.state.freq = clamp(this.state.freq, 48.2, 52.2);

    const pRel = this.state.Pth / RATED_MWT;
    this.state.I += (0.06 * pRel - 0.06 * this.state.I) * dt * 0.15;
    this.state.Xe += (0.05 * this.state.I + 0.01 * pRel - 0.03 * this.state.Xe - 0.04 * pRel * this.state.Xe) * dt * 0.12;
    this.state.Xe = clamp(this.state.Xe, 0, 1.6);
    this.state.I = clamp(this.state.I, 0, 1.6);

    this.state.city += ((this.state.MWe / 900) - this.state.city) * dt / 1.2;
    if (this.state.scram) this.state.scramT += dt;

    this.maybeAutoScram();
    this.sanitize();
  }

  sanitize() {
    const keys = ["n", "C", "Tavg", "Thot", "Tcold", "Tfuel", "Prcs", "Pstm", "flow", "inv", "pzr", "MWe", "rpm", "freq", "Pth", "Xe", "rho"];
    for (const k of keys) this.state[k] = finite(this.state[k], k === "freq" ? 50 : 0);
  }

  rkLoop(frameDt) {
    const steps = 10;
    const dt = clamp(frameDt, 0.008, 0.05) / steps;
    for (let i = 0; i < steps; i++) this.stepPhysics(dt);
  }


  simulate(seconds, frameDt = 0.016) {
    const steps = Math.max(1, Math.round(seconds / frameDt));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) this.rkLoop(dt);
    return this.state;
  }
}

const PWR = { RATED_MWT, RATED_MWE, gridTarget, xeEq, tsat, clamp, PWREngine };
if (typeof module !== 'undefined' && module.exports) module.exports = PWR;
if (typeof globalThis !== 'undefined') globalThis.PWR = PWR;
