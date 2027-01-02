/* RailDispatch Sim — deterministic railway simulation core (browser + Node testable) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RailSim = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ROUTE_M = 300000;
  const BLOCK_COUNT = 28;
  const BLOCK_M = ROUTE_M / BLOCK_COUNT;
  const BASE_TIME = 8 * 3600;
  const PLAN_START_MIN = -240;
  const PLAN_DEP_END_MIN = 660;
  const PLAN_RUN_END_MIN = 900;

  const STATIONS = [
    { id: 'A', name: '北辰南', km: 0, kind: '始发大站', tag: 'CRD', sidings: 0 },
    { id: 'B', name: '云川', km: 48, kind: '中间站', tag: 'MID', sidings: 0 },
    { id: 'C', name: '青岚', km: 112, kind: '越行站', tag: 'OVT', sidings: 1 },
    { id: 'D', name: '江城', km: 168, kind: '枢纽站', tag: 'HUB', sidings: 2 },
    { id: 'E', name: '东港', km: 238, kind: '中间站', tag: 'MID', sidings: 0 },
    { id: 'F', name: '临海', km: 300, kind: '终到站', tag: 'TRM', sidings: 0 }
  ];

  const STATION_RP = {
    down: STATIONS.map(s => s.km * 1000),
    up: STATIONS.map(s => (300 - s.km) * 1000)
  };

  const DIR_INFO = {
    down: { label: '下行', seq: [0, 1, 2, 3, 4, 5], absKm: rp => rp / 1000 },
    up: { label: '上行', seq: [5, 4, 3, 2, 1, 0], absKm: rp => 300 - rp / 1000 }
  };

  const TYPES = {
    G: {
      label: 'G', name: '复兴号', fullName: '复兴号高速动车组', maxSpeed: 350,
      accel: 0.42, brake: 0.56, emergency: 0.95, length: 210,
      gyCap: 285, yCap: 160, color: '#ff6574', short: '350 km/h'
    },
    D: {
      label: 'D', name: '城际动车', fullName: '蓝白城际动车组', maxSpeed: 250,
      accel: 0.38, brake: 0.50, emergency: 0.90, length: 200,
      gyCap: 205, yCap: 115, color: '#3fc7ff', short: '250 km/h'
    },
    H: {
      label: 'H', name: '重载货运', fullName: '重载货运列车', maxSpeed: 120,
      accel: 0.17, brake: 0.30, emergency: 0.58, length: 520,
      gyCap: 95, yCap: 62, color: '#ffb84d', short: '120 km/h'
    }
  };

  const ASPECTS = {
    G: { short: 'G', label: '绿灯', color: '#36e08c', desc: '前方至少 3 个分区空闲' },
    GY: { short: 'GY', label: '绿黄灯', color: '#d5f25a', desc: '前方 2 个分区空闲' },
    Y: { short: 'Y', label: '黄灯', color: '#ffbc42', desc: '前方 1 个分区空闲' },
    R: { short: 'R', label: '红灯', color: '#ff485c', desc: '前方分区占用 / 进路未开通' }
  };

  const STOP_BUFFER_M = 55;
  const APPROACH_M = 18000;
  const LOCK_DIST_M = 6500;
  const SIDING_ENTRY_OFFSET = 850;
  const SIDING_EXIT_OFFSET = 950;
  const SAMPLE_STEP = 12;

  const SERVICE_DEFS = buildServiceDefs();

  function buildServiceDefs() {
    const defs = [];
    const add = (id, type, dir, depMin, cycleMin, stops, terminal) => {
      defs.push({ id, number: id, type, dir, depMin, cycleMin, stops, terminal: terminal == null ? null : terminal });
    };
    const gDownStops = [{ st: 3, dwell: 60 }, { st: 5, dwell: 0 }];
    const dDownStops = [{ st: 1, dwell: 45 }, { st: 2, dwell: 65 }, { st: 3, dwell: 65 }, { st: 4, dwell: 45 }, { st: 5, dwell: 0 }];
    // Heavy freight is delivered to the Jiangcheng hub yard (D); it is regulated at Qinglan (C).
    const hDownStops = [{ st: 1, dwell: 60 }, { st: 2, dwell: 60 }, { st: 3, dwell: 0 }];

    // Down direction: 240-minute cyclic working timetable.
    // G flagships every 30 min; two slots behind each freight departure stay clear
    // because 120 km/h freight needs a long running gap before Qinglan loop.
    const hTimes = [0, 120];
    const gDownTimes = [0, 60, 90, 120, 180, 210];
    gDownTimes.forEach((t, i) => add('G' + (101 + i * 2), 'G', 'down', t, 240, gDownStops));
    const dDownTimes = [42, 72, 102, 162, 192, 222];
    dDownTimes.forEach((t, i) => add('D' + (201 + i * 2), 'D', 'down', t, 240, dDownStops));
    // Freight leaves alongside the 30-min flagship; following G/D pass it at Qinglan.
    hTimes.forEach((t, i) => add('H' + (301 + i * 2), 'H', 'down', t, 240, hDownStops, 3));

    // Up direction: 120-minute cyclic mirrored working timetable, independent up main track.
    const gUpStops = [{ st: 3, dwell: 60 }, { st: 0, dwell: 0 }];
    const dUpStops = [{ st: 4, dwell: 40 }, { st: 3, dwell: 60 }, { st: 2, dwell: 60 }, { st: 1, dwell: 40 }, { st: 0, dwell: 0 }];
    [6, 36, 66, 96].forEach((t, i) => add('G' + (102 + i * 2), 'G', 'up', t, 120, gUpStops));
    [8, 38, 68, 98].forEach((t, i) => add('D' + (202 + i * 2), 'D', 'up', t, 120, dUpStops));
    return defs;
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function formatTime(sec, withSeconds) {
    const total = Math.round(mod(BASE_TIME + sec, 86400));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return pad2(h) + ':' + pad2(m) + (withSeconds ? ':' + pad2(s) : '');
  }

  function formatKm(km, decimals) {
    const d = decimals == null ? 1 : decimals;
    const val = Math.max(0, km);
    return 'K' + val.toFixed(d);
  }

  function buildSchedule(minDepSec, maxDepSec) {
    const out = [];
    for (const tpl of SERVICE_DEFS) {
      const cyc = tpl.cycleMin * 60;
      const base = tpl.depMin * 60;
      const k0 = Math.floor((minDepSec - base) / cyc) - 1;
      const k1 = Math.ceil((maxDepSec - base) / cyc) + 1;
      for (let k = k0; k <= k1; k++) {
        const depSec = base + k * cyc;
        if (depSec < minDepSec - 1e-6 || depSec > maxDepSec + 1e-6) continue;
        out.push({
          key: tpl.id + ':' + k,
          serviceId: tpl.id,
          number: tpl.number,
          type: tpl.type,
          dir: tpl.dir,
          depSec,
          cycleIndex: k,
          terminal: tpl.terminal == null ? null : tpl.terminal,
          stops: tpl.stops.map(s => ({ st: s.st, dwell: s.dwell }))
        });
      }
    }
    out.sort((a, b) => a.depSec - b.depSec || a.serviceId.localeCompare(b.serviceId));
    return out;
  }

  function cloneCalls(calls) {
    const out = {};
    for (const k of Object.keys(calls)) out[k] = Object.assign({}, calls[k]);
    return out;
  }

  function makeSegments(samples) {
    const segs = [];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (b.rp - a.rp > 0.05) segs.push({ rp0: a.rp, rp1: b.rp, t0: a.t, t1: b.t });
    }
    return segs;
  }

  function finishPlanRecord(rec) {
    if (!rec || rec.finalized) return;
    rec.finalized = true;
    rec.segments = makeSegments(rec.samples);
  }

  class RailEngine {
    constructor(opts) {
      opts = opts || {};
      this.mode = opts.mode || 'actual'; // plan | actual
      this.dispatchMode = opts.dispatchMode || 'ai'; // ai | manual
      this.silent = !!opts.silent;
      this.onEvent = opts.onEvent || null;
      this.t = opts.startT || 0;
      this.schedule = (opts.schedule || []).slice();
      this.scheduleIndex = 0;
      this.planRegistry = opts.planRegistry || {};
      this.trains = new Map();
      this.finished = new Map();
      this.planRecords = this.mode === 'plan' ? new Map() : null;
      this.manualSwitch = { 2: 'main', 3: 'main' };
      this.faults = {
        tsr: { active: false, startKm: 120, endKm: 165, limitKmh: 80, label: '区间暴雨限速' }
      };
      this.stats = {
        overtakeCount: 0,
        conflicts: 0,
        redCrossings: 0,
        emergencyBrakes: 0,
        spawnBlocked: 0,
        completed: 0,
        collisionsActive: 0
      };
      this.events = [];
      this.blockOcc = { down: new Array(BLOCK_COUNT).fill(false), up: new Array(BLOCK_COUNT).fill(false) };
      this.aspects = {
        down: new Array(BLOCK_COUNT).fill('G'),
        up: new Array(BLOCK_COUNT).fill('G')
      };
      this._lastPruneT = this.t;
      this._lastBlockEvent = {};
      this._redFlags = new Set();
      this._spawnWarnAt = {};
    }

    emit(type, level, message, extra) {
      const ev = Object.assign({ t: this.t, type, level, message }, extra || {});
      this.events.push(ev);
      if (this.events.length > 120) this.events.shift();
      if (!this.silent && typeof this.onEvent === 'function') this.onEvent(ev);
    }

    isAutoDir(dir) {
      return this.mode === 'plan' || dir === 'up' || this.dispatchMode === 'ai';
    }

    getTsrRange(dir) {
      if (!this.faults.tsr.active) return null;
      const a = this.faults.tsr.startKm * 1000;
      const b = this.faults.tsr.endKm * 1000;
      return dir === 'down' ? { start: a, end: b } : { start: ROUTE_M - b, end: ROUTE_M - a };
    }

    absKm(dir, rp) { return DIR_INFO[dir].absKm(rp); }
    stationRp(dir, stIdx) { return STATION_RP[dir][stIdx]; }
    stationAbsKm(stIdx) { return STATIONS[stIdx].km; }

    trySpawn(inst) {
      const dir = inst.dir;
      // Origin departure can only be authorised once the previous train has fully
      // cleared departure block 0 (front AND tail past the first home signal).
      for (const tr of this.trains.values()) {
        if (tr.dir === dir && (tr.inSiding && !tr.departingFromSiding)) continue;
        if (tr.rp - tr.length < BLOCK_M + 80) {
          return null;
        }
      }
      const type = TYPES[inst.type];
      const seq = DIR_INFO[dir].seq;
      const stops = new Map();
      for (const s of inst.stops) stops.set(s.st, { dwell: s.dwell, reason: 'scheduled', extraHold: 0, forceMain: false });
      const terminal = inst.terminal != null ? inst.terminal : seq[seq.length - 1];
      if (!stops.has(terminal)) stops.set(terminal, { dwell: 0, reason: 'scheduled', extraHold: 0, forceMain: false });
      const plan = this.mode === 'plan' ? null : (this.planRegistry[inst.key] || null);
      const tr = {
        id: inst.key, key: inst.key, serviceId: inst.serviceId, number: inst.number,
        type: inst.type, typeInfo: type, dir, inst, terminal,
        rp: 0, v: 0, accelNow: 0, spawnT: this.t,
        length: type.length, maxMs: type.maxSpeed / 3.6,
        stops, completedStops: new Set(), passedStops: new Set(), stationPlans: new Map(),
        inSiding: false, sidingStation: null, sidingLane: null, departingFromSiding: false,
        atStation: null, atStationType: null, atStationLane: null,
        state: 'run', dwellTime: 0, arrivedThisTick: false,
        manualHold: false, manualHoldStation: null,
        aiWaitOvertake: false, overtakeWaitFor: null, overtakeFlagged: new Set(), overtakenBy: null,
        lastFastPassT: -Infinity,
        sectionStop: null, faultHoldRemaining: 0,
        targetMs: 0, targetSpeedKmh: 0, limitReason: null,
        frontSignal: { aspect: 'G', block: 1, distance: BLOCK_M },
        aheadAspect: 'G', nextBlockIndex: 1, nextStop: null,
        delayMin: 0, speedKmh: 0, status: '区间追踪',
        plan, samples: [], lastSampleT: -Infinity,
        calls: {}, prevRp: 0, _pendingArrival: null, _pendingDeparture: false,
        _samplePending: false, _finished: false
      };
      tr.calls[seq[0]] = { arr: null, dep: this.t, pass: this.t, type: 'stop', track: 'main', lane: null };
      this.trains.set(tr.id, tr);
      if (this.mode === 'plan') {
        this.planRecords.set(tr.id, {
          key: tr.id, serviceId: tr.serviceId, number: tr.number, type: tr.type, dir: tr.dir,
          depTime: this.t, arrTime: null, calls: {}, samples: [{ t: this.t, rp: 0 }], segments: [], finalized: false
        });
      }
      this.updateDelay(tr);
      this.sampleTrain(tr, true);
      tr.prevRp = 0;
      return tr;
    }

    spawnDue() {
      let guard = 0;
      while (this.scheduleIndex < this.schedule.length && guard < 8) {
        const inst = this.schedule[this.scheduleIndex];
        if (inst.depSec > this.t + 1e-6) break;
        const spawned = this.trySpawn(inst);
        if (!spawned) {
          this.stats.spawnBlocked++;
          if (this.mode !== 'plan') {
            // Origin block can stay occupied for a while; log one queued-departure notice per 3 minutes of sim time per service instance.
            const warnKey = inst.key || inst.serviceId;
            const lastWarn = this._spawnWarnAt[warnKey];
            if (lastWarn == null || this.t - lastWarn > 180) {
              this._spawnWarnAt[warnKey] = this.t;
              this.emit('spawn', 'warn', `${inst.number} 始发股道占用，等待发车`, { serviceId: inst.serviceId, key: inst.key });
            }
          }
          break;
        }
        this.scheduleIndex++;
        guard++;
      }
    }

    sampleTrain(tr, force) {
      if (!force && this.t - tr.lastSampleT < SAMPLE_STEP) return;
      tr.lastSampleT = this.t;
      const sample = {
        t: this.t, rp: tr.rp,
        delayMin: +tr.delayMin.toFixed(3),
        speed: +tr.speedKmh.toFixed(1),
        status: tr.status
      };
      tr.samples.push(sample);
      if (tr.samples.length > 1600) tr.samples.splice(0, tr.samples.length - 1600);
      if (this.mode === 'plan' && this.planRecords) {
        const rec = this.planRecords.get(tr.id);
        if (rec) {
          const step = 15;
          if (force || rec.samples.length === 0 || this.t - rec.samples[rec.samples.length - 1].t >= step) {
            rec.samples.push({ t: this.t, rp: tr.rp });
          }
        }
      }
    }

    recordCrossings(tr, prevRp) {
      const srpList = STATION_RP[tr.dir];
      const seq = DIR_INFO[tr.dir].seq;
      for (let si = 0; si < seq.length; si++) {
        const stIdx = seq[si];
        if (si === 0) continue;
        const srp = srpList[stIdx];
        if (prevRp < srp - 0.5 && tr.rp >= srp - 0.5) {
          // Passing time is recorded for all station calls; stop arrivals overwrite it below.
          if (!tr.calls[stIdx]) {
            tr.calls[stIdx] = { pass: this.t, type: 'pass', track: tr.inSiding ? 'siding' : 'main' };
          } else if (tr.calls[stIdx].pass == null && tr.calls[stIdx].arr == null) {
            tr.calls[stIdx].pass = this.t;
          }
          tr.passedStops.add(stIdx);
          // Any slower train waiting in a siding at this station is being overtaken.
          for (const other of this.trains.values()) {
            if (other.id === tr.id || other.dir !== tr.dir) continue;
            if (!other.inSiding || other.departingFromSiding || other.sidingStation !== stIdx) continue;
            if (other.rp > srp + 700) continue;
            if (other.typeInfo.maxSpeed >= tr.typeInfo.maxSpeed - 5) continue;
            other.lastFastPassT = this.t;
            if (other.overtakeWaitFor) other.overtakeWaitFor.delete(tr.id);
            if (!other.overtakeFlagged.has(stIdx)) {
              other.overtakeFlagged.add(stIdx);
              other.overtakenBy = tr.number;
              if (this.mode === 'actual') {
                this.stats.overtakeCount++;
                this.emit('overtake', 'success', `${tr.number} 正线越行 ${other.number} · ${STATIONS[stIdx].name}站侧线`, {
                  faster: tr.number, slower: other.number, station: stIdx
                });
              }
            }
          }
        }
      }
    }

    recordPlanCall(tr, stIdx, kind) {
      if (this.mode === 'plan' && this.planRecords) {
        const rec = this.planRecords.get(tr.id);
        if (rec) rec.calls[stIdx] = Object.assign({}, tr.calls[stIdx]);
      }
    }

    arriveStation(tr, nextStop) {
      const stIdx = nextStop.st;
      const sp = tr.stationPlans.get(stIdx);
      const laneType = sp && sp.lane === 'siding' ? 'siding' : 'main';
      const srp = STATION_RP[tr.dir][stIdx];
      tr.rp = srp;
      tr.v = 0;
      tr.accelNow = 0;
      tr.atStation = stIdx;
      tr.atStationType = laneType;
      tr.atStationLane = sp ? sp.laneIndex : null;
      tr.state = 'dwell';
      tr.dwellTime = 0;
      tr.arrivedThisTick = true;
      tr.aiWaitOvertake = false;
      if (laneType === 'siding') {
        tr.inSiding = true;
        tr.sidingStation = stIdx;
        tr.sidingLane = sp.laneIndex;
      }
      tr.overtakeWaitFor = null;
      if (laneType === 'siding' && this.isAutoDir(tr.dir) && tr.type !== 'G') {
        // Latch a finite set of faster trains already within the look-ahead window.
        // This guarantees the slow train will not be starved by an endless stream of followers.
        const waitSet = new Set();
        const horizon = tr.type === 'H' ? (stIdx === 2 ? 1500 : 420) : (stIdx === 3 ? 420 : 190);
        const maxGap = tr.type === 'H' ? 110000 : 48000;
        for (const other of this.trains.values()) {
          if (other.id === tr.id || other.dir !== tr.dir || other.state === 'done') continue;
          if (other.rp >= srp - 10) continue;
          if (other.inSiding && !other.departingFromSiding) continue;
          if (other.maxMs < tr.maxMs + 12 / 3.6) continue;
          const dFast = srp - other.rp;
          if (dFast > maxGap) continue;
          const etaFast = dFast / (other.maxMs * 0.86);
          if (etaFast <= horizon) waitSet.add(other.id);
        }
        tr.overtakeWaitFor = waitSet;
      }
      const prevCall = tr.calls[stIdx] || {};
      tr.calls[stIdx] = {
        arr: this.t, dep: null, pass: prevCall.pass != null ? prevCall.pass : this.t,
        type: 'stop', track: laneType, lane: sp ? sp.laneIndex : null
      };
      this.recordPlanCall(tr, stIdx, 'arr');
      this.updateDelay(tr);
      this.sampleTrain(tr, true);
      const terminal = tr.terminal != null ? tr.terminal : DIR_INFO[tr.dir].seq[DIR_INFO[tr.dir].seq.length - 1];
      if (stIdx === terminal) this.finishTrain(tr);
    }

    finishTrain(tr) {
      if (tr._finished) return;
      tr._finished = true;
      tr.state = 'done';
      tr.v = 0;
      tr.accelNow = 0;
      tr.targetMs = 0;
      tr.speedKmh = 0;
      tr.status = '已到达';
      tr.finishT = this.t;
      tr.delayMin = this.delayAtArrival(tr);
      this.sampleTrain(tr, true);
      if (this.mode === 'plan' && this.planRecords) {
        const rec = this.planRecords.get(tr.id);
        if (rec) {
          rec.arrTime = this.t;
          rec.depTime = rec.depTime;
          rec.calls = cloneCalls(tr.calls);
          if (rec.samples.length === 0 || rec.samples[rec.samples.length - 1].t !== this.t) {
            rec.samples.push({ t: this.t, rp: tr.rp });
          }
          finishPlanRecord(rec);
        }
      }
      this.trains.delete(tr.id);
      this.finished.set(tr.id, tr);
      this.stats.completed++;
    }

    delayAtArrival(tr) {
      const plan = tr.plan;
      if (!plan) return 0;
      let arrPlan = null;
      const terminal = tr.atStation;
      if (plan.calls && terminal != null && plan.calls[terminal] && plan.calls[terminal].arr != null) {
        arrPlan = plan.calls[terminal].arr;
      }
      if (arrPlan == null && plan.arrTime != null) arrPlan = plan.arrTime;
      if (arrPlan == null) return tr.delayMin || 0;
      return (this.t - arrPlan) / 60;
    }

    planTimeAtRp(tr, rp, atStation) {
      const plan = tr.plan;
      if (!plan) return null;
      if (atStation != null && plan.calls && plan.calls[atStation]) {
        const c = plan.calls[atStation];
        if (c.arr != null && c.dep != null) {
          if (this.t <= c.dep) return Math.max(c.arr, Math.min(this.t, c.dep));
          return c.dep;
        }
        if (c.arr != null && c.dep == null) return c.arr;
      }
      const segs = plan.segments || [];
      if (!segs.length) return plan.depTime != null ? plan.depTime : this.t;
      // Binary search for last moving segment whose rp0 <= rp.
      let lo = 0, hi = segs.length - 1, idx = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (segs[mid].rp0 <= rp + 0.5) { idx = mid; lo = mid + 1; } else hi = mid - 1;
      }
      let seg = segs[idx];
      if (rp > seg.rp1 + 1) {
        // Find the segment actually containing rp if a later one starts before rp.
        let j = idx;
        while (j + 1 < segs.length && segs[j].rp1 < rp - 0.5) j++;
        seg = segs[j];
      }
      if (seg.rp1 - seg.rp0 < 0.01) return seg.t0;
      const f = clamp((rp - seg.rp0) / (seg.rp1 - seg.rp0), 0, 1);
      return seg.t0 + (seg.t1 - seg.t0) * f;
    }

    updateDelay(tr) {
      if (!tr.plan) { tr.delayMin = 0; return; }
      if (tr.state === 'done' || tr._finished) {
        tr.delayMin = this.delayAtArrival(tr);
        return;
      }
      if (tr.atStation != null) {
        const c = tr.plan.calls && tr.plan.calls[tr.atStation];
        if (c && c.arr != null && c.dep != null) {
          const planned = this.t < c.arr ? c.arr : (this.t > c.dep ? c.dep : this.t);
          tr.delayMin = (this.t - planned) / 60;
          return;
        }
      }
      const pt = this.planTimeAtRp(tr, tr.rp, tr.atStation);
      if (pt == null) { tr.delayMin = 0; return; }
      tr.delayMin = (this.t - pt) / 60;
    }

    getNextStop(tr) {
      if (tr.atStation != null) return null;
      let best = null;
      const srps = STATION_RP[tr.dir];
      const seq = DIR_INFO[tr.dir].seq;
      const terminal = tr.terminal != null ? tr.terminal : seq[seq.length - 1];
      for (const [stIdx, entry] of tr.stops.entries()) {
        if (tr.completedStops.has(stIdx)) continue;
        const dist = srps[stIdx] - tr.rp;
        if (dist < -1) continue;
        // Leave a small buffer before the physical end of line; arrival snaps to the station mark.
        const stopRp = (stIdx === seq[seq.length - 1]) ? ROUTE_M - 120 : srps[stIdx];
        if (!best || dist < best.dist) {
          best = { st: stIdx, entry, dist, stopRp };
        }
      }
      return best;
    }

    findFreeSiding(stIdx, dir, self) {
      const count = STATIONS[stIdx].sidings;
      if (!count) return null;
      const srp = STATION_RP[dir][stIdx];
      for (let lane = 0; lane < count; lane++) {
        let used = false;
        for (const other of this.trains.values()) {
          if (other.id === self.id || other.dir !== dir || other.state === 'done') continue;
          if (other.completedStops.has(stIdx) && other.rp > srp + 500) continue;
          if (other.rp > srp + 2500) continue;
          const sp = other.stationPlans.get(stIdx);
          if (sp && sp.lane === 'siding' && sp.laneIndex === lane) {
            if (other.rp <= srp + 2500) { used = true; break; }
          }
          if (other.inSiding && other.sidingStation === stIdx && other.sidingLane === lane) {
            if (other.rp <= srp + 2500) { used = true; break; }
          }
        }
        if (!used) return lane;
      }
      return null;
    }

    maybePlanStation(tr, stIdx) {
      if (tr.atStation === stIdx) return;
      const entry = tr.stops.get(stIdx);
      if (!entry || tr.completedStops.has(stIdx)) return;
      const srp = STATION_RP[tr.dir][stIdx];
      const dist = srp - tr.rp;
      if (dist < -1 || dist > APPROACH_M) return;
      let sp = tr.stationPlans.get(stIdx);
      if (sp) {
        if (sp.locked || tr.inSiding || dist <= LOCK_DIST_M) {
          if (dist <= LOCK_DIST_M) sp.locked = true;
          return;
        }
      }
      let preferSiding = false;
      if (entry.forceMain) {
        preferSiding = false;
      } else if (this.isAutoDir(tr.dir)) {
        if (tr.type === 'H') {
          preferSiding = true;
        } else if (tr.type === 'D') {
          // A D train only needs the loop when a flagship is about to catch it,
          // or when the main platform track is still busy. Otherwise it keeps the
          // main platform for a short, non-blocking scheduled stop.
          preferSiding = this.hasImpendingFaster(tr, stIdx, entry.dwell) || this.stationMainBusy(stIdx, tr.dir, tr);
        } else {
          preferSiding = false;
        }
      } else {
        preferSiding = this.manualSwitch[stIdx] === 'siding';
      }
      let lane = 'main';
      let laneIndex = null;
      if (preferSiding) {
        const free = this.findFreeSiding(stIdx, tr.dir, tr);
        if (free !== null) { lane = 'siding'; laneIndex = free; }
      }
      if (!sp || sp.lane !== lane || sp.laneIndex !== laneIndex) {
        sp = {
          lane, laneIndex, locked: false,
          auto: this.isAutoDir(tr.dir),
          decidedAt: this.t
        };
        tr.stationPlans.set(stIdx, sp);
      }
      if (dist <= LOCK_DIST_M && !tr.inSiding) sp.locked = true;
    }

    stationMainBusy(stIdx, dir, self) {
      const srp = STATION_RP[dir][stIdx];
      for (const other of this.trains.values()) {
        if (other.id === self.id || other.dir !== dir || other.state === 'done') continue;
        if (other.inSiding && !other.departingFromSiding) continue;
        if (other.atStation === stIdx && other.atStationType === 'main') return true;
        if (Math.abs(other.rp - srp) < 1300) return true;
      }
      return false;
    }

    hasImpendingFaster(tr, stIdx, baseDwell) {
      if (tr.type === 'G') return false;
      const srp = STATION_RP[tr.dir][stIdx];
      const stopped = tr.atStation === stIdx;
      const etaSlow = stopped ? 0 : Math.max(0, srp - tr.rp) / (tr.maxMs * 0.86);
      // After D there is no further loop before E/F, so a wider horizon is used there.
      const horizon = tr.type === 'H' ? 1500 : (stIdx === 3 ? 420 : 190);
      const maxGap = tr.type === 'H' ? 110000 : 45000;
      for (const other of this.trains.values()) {
        if (other.id === tr.id || other.dir !== tr.dir || other.state === 'done') continue;
        if (other.rp >= srp - 10) continue;
        if (other.inSiding && !other.departingFromSiding) continue;
        if (other.maxMs < tr.maxMs + 12 / 3.6) continue;
        const gap = tr.rp - other.rp;
        if (gap < 0 || gap > maxGap) continue;
        const dFast = srp - other.rp;
        const etaFast = dFast / (other.maxMs * 0.86);
        if (stopped) {
          if (etaFast <= horizon) return true;
        } else {
          if (etaFast <= etaSlow + baseDwell + horizon && etaFast < 720) return true;
        }
      }
      return false;
    }

    computeBlockState() {
      const occ = { down: new Array(BLOCK_COUNT).fill(false), up: new Array(BLOCK_COUNT).fill(false) };
      for (const tr of this.trains.values()) {
        if (tr.inSiding && !tr.departingFromSiding && !tr._pendingDeparture) continue;
        const rear = Math.max(0, tr.rp - tr.length);
        const front = Math.max(0.05, tr.rp);
        let i0 = clamp(Math.floor(rear / BLOCK_M), 0, BLOCK_COUNT - 1);
        let i1 = clamp(Math.floor(Math.min(front, ROUTE_M - 0.01) / BLOCK_M), 0, BLOCK_COUNT - 1);
        for (let i = i0; i <= i1; i++) occ[tr.dir][i] = true;
      }
      this.blockOcc = occ;
      for (const dir of ['down', 'up']) {
        const arr = this.aspects[dir];
        for (let i = 0; i < BLOCK_COUNT; i++) {
          let n = 0;
          for (let j = i; j < BLOCK_COUNT && n < 3; j++) {
            if (occ[dir][j]) break;
            n++;
          }
          arr[i] = n >= 3 ? 'G' : n === 2 ? 'GY' : n === 1 ? 'Y' : 'R';
        }
      }
    }

    computeControl(tr) {
      const type = tr.typeInfo;
      const dir = tr.dir;
      const bi = clamp(Math.floor(Math.min(tr.rp, ROUTE_M - 0.01) / BLOCK_M), 0, BLOCK_COUNT - 1);
      const sigIdx = bi + 1;
      const aheadAspect = sigIdx < BLOCK_COUNT ? this.aspects[dir][sigIdx] : 'G';
      const nextBoundary = sigIdx < BLOCK_COUNT ? sigIdx * BLOCK_M : ROUTE_M;
      let firstOcc = -1;
      for (let j = bi + 1; j < BLOCK_COUNT; j++) {
        if (this.blockOcc[dir][j]) { firstOcc = j; break; }
      }
      const nextStop = this.getNextStop(tr);
      tr.nextStop = nextStop;
      tr.aheadAspect = aheadAspect;
      tr.nextBlockIndex = sigIdx;
      tr.frontSignal = {
        aspect: aheadAspect,
        block: Math.min(sigIdx, BLOCK_COUNT - 1),
        distance: Math.max(0, nextBoundary - tr.rp)
      };
      let target = tr.maxMs;
      let limitReason = 'free';
      const setCap = (ms, reason) => {
        if (ms < target - 1e-5) { target = Math.max(0, ms); limitReason = reason; }
      };
      const curve = (dist, endMs, brake) => Math.sqrt(Math.max(0, endMs * endMs + 2 * brake * Math.max(0, dist)));
      const brakeCurve = type.brake * 0.80;

      // 1) 4-aspect automatic block signal caps (R is enforced by the stop curve at its boundary).
      if (aheadAspect === 'GY') setCap(type.gyCap / 3.6, 'signal-gy');
      else if (aheadAspect === 'Y') setCap(type.yCap / 3.6, 'signal-y');
      if (firstOcc !== -1) {
        const stopDist = firstOcc * BLOCK_M - STOP_BUFFER_M - tr.rp;
        setCap(curve(stopDist, 0, brakeCurve), 'signal-r');
      }

      // 2) Temporary speed restriction (rainstorm K120–K165, applies to both tracks).
      const tsr = this.getTsrRange(dir);
      let tsrLimited = false;
      if (tsr) {
        const limitMs = this.faults.tsr.limitKmh / 3.6;
        if (tr.rp >= tsr.start - 15 && tr.rp <= tsr.end) {
          setCap(limitMs, 'tsr');
          tsrLimited = true;
        } else if (tr.rp < tsr.start) {
          const d = tsr.start - tr.rp;
          if (d < 28000) {
            const c = curve(d, limitMs, type.brake * 0.82);
            if (c < target) { setCap(c, 'tsr-approach'); tsrLimited = true; }
          }
        }
      }
      tr.tsrLimited = tsrLimited;

      // 3) Turnout speed through C/D station throat when routed to a siding.
      for (const [stIdx, sp] of tr.stationPlans.entries()) {
        if (sp.lane !== 'siding' || tr.completedStops.has(stIdx)) continue;
        const srp = STATION_RP[dir][stIdx];
        if (tr.rp > srp + SIDING_EXIT_OFFSET + 5) continue;
        const entry = srp - SIDING_ENTRY_OFFSET;
        const exit = srp + SIDING_EXIT_OFFSET;
        if (tr.rp < entry) {
          const c = curve(entry - tr.rp, 80 / 3.6, type.brake * 0.82);
          if (c < target) { setCap(c, 'turnout-approach'); }
        } else if (tr.rp <= exit) {
          setCap(80 / 3.6, 'turnout');
        }
      }
      if (tr.inSiding) {
        const srp = STATION_RP[dir][tr.sidingStation];
        if (tr.rp <= srp + SIDING_EXIT_OFFSET) setCap(80 / 3.6, 'turnout');
      }

      // 4) Next station stop (platform / siding stop target).
      if (nextStop) {
        const d = nextStop.stopRp - tr.rp;
        setCap(curve(Math.max(0, d), 0, brakeCurve), 'station-stop');
      }

      // 5) Fault: temporary stop in open section.
      if (tr.sectionStop) {
        const d = tr.sectionStop.rpHold - tr.rp;
        setCap(curve(Math.max(0, d), 0, type.brake * 0.84), 'section-stop');
      }

      // 6) End-of-line hard buffer.
      const endD = ROUTE_M - STOP_BUFFER_M - tr.rp;
      setCap(curve(Math.max(0, endD), 0, brakeCurve), 'end-buffer');

      if (tr.atStation != null) target = 0;
      if (tr.state === 'done') target = 0;
      tr.targetMs = Math.max(0, target);
      tr.targetSpeedKmh = clamp(tr.targetMs * 3.6, 0, type.maxSpeed);
      tr.limitReason = limitReason;
      tr.redStopRp = firstOcc !== -1 ? firstOcc * BLOCK_M - STOP_BUFFER_M : null;
    }

    moveTrain(tr, dt) {
      tr._pendingArrival = null;
      if (tr.state === 'done' || tr.atStation != null) {
        if (tr.atStation != null) { tr.v = 0; tr.accelNow = 0; }
        return;
      }
      if (tr.sectionStop && tr.sectionStop.arrived) {
        tr.v = 0; tr.accelNow = 0;
        return;
      }
      const type = tr.typeInfo;
      const v = tr.v;
      const target = Math.max(0, tr.targetMs);
      let desired = 0;
      const diff = target - v;
      if (diff > 0.005) desired = Math.min(type.accel, diff * 0.85 + 0.015);
      else if (diff < -0.005) desired = Math.max(-type.brake, diff * 2.4);
      let rise = desired > tr.accelNow ? 1.7 * dt : 7.0 * dt;
      let a = tr.accelNow + clamp(desired - tr.accelNow, -rise, rise);
      if (target <= 0.02 && v <= 0.03) { a = 0; tr.v = 0; tr.accelNow = 0; return; }

      let vNew = Math.max(0, v + a * dt);
      if (vNew > target && v <= target + 0.01) vNew = target;
      if (vNew > type.maxMs) vNew = type.maxMs;

      // Gather hard zero-speed constraints (nearest one controls movement clamping).
      const constraints = [];
      if (tr.nextStop) constraints.push(tr.nextStop.stopRp);
      if (tr.redStopRp != null) constraints.push(tr.redStopRp);
      if (tr.sectionStop) constraints.push(tr.sectionStop.rpHold);
      constraints.push(ROUTE_M - STOP_BUFFER_M);
      let nearest = Infinity;
      for (const p of constraints) {
        const d = p - tr.rp;
        if (d >= -0.5 && d < nearest) nearest = d;
      }
      if (nearest < Infinity) {
        // Emergency composition guard: never allow required service stop to overrun.
        const sdService = (v * v) / (2 * type.brake);
        const sdEmergency = (v * v) / (2 * type.emergency);
        if (sdService > nearest + 4 && v > 0.5) {
          a = -type.brake;
          vNew = Math.max(0, v + a * dt);
        }
        if (nearest < sdEmergency + 8 && v > 1 && (v * v) / (2 * type.brake) > nearest + 2) {
          a = -type.emergency;
          vNew = Math.max(0, v + a * dt);
          if (!tr._emBrakeMark || this.t - tr._emBrakeMark > 5) {
            tr._emBrakeMark = this.t;
            this.stats.emergencyBrakes++;
          }
        }
        if (nearest <= 0.05) { tr.rp += Math.max(0, nearest); vNew = 0; }
        else if (vNew * dt >= nearest - 0.02) {
          if (vNew < 3.2 || nearest <= 0.6) {
            tr.rp += nearest;
            vNew = 0;
          } else {
            // Too fast for the remaining distance: brake hard rather than overrun.
            const maxSafe = Math.sqrt(2 * type.emergency * Math.max(0, nearest - 0.05));
            vNew = Math.min(vNew, maxSafe);
            let step = Math.min(nearest - 0.02, vNew * dt);
            tr.rp += Math.max(0, step);
            if (tr.rp >= (tr.redStopRp != null ? tr.redStopRp : Infinity) - 0.05) vNew = 0;
          }
        } else {
          tr.rp += vNew * dt;
        }
      } else {
        tr.rp += vNew * dt;
      }

      if (tr.rp >= ROUTE_M - STOP_BUFFER_M - 0.1) {
        tr.rp = Math.min(tr.rp, ROUTE_M - STOP_BUFFER_M);
        vNew = 0;
      }
      tr.v = Math.max(0, vNew);
      tr.accelNow = tr.v <= 0.02 ? 0 : a;

      // Arrival detection at the active stop target.
      if (tr.nextStop) {
        const dStop = tr.nextStop.stopRp - tr.rp;
        if (dStop <= 0.35 && tr.v < 0.7) {
          tr._pendingArrival = tr.nextStop;
          tr.rp = tr.nextStop.stopRp;
          tr.v = 0;
          tr.accelNow = 0;
        }
      }

      // Siding entry (front passes turnout throat): free the main block for followers.
      if (!tr.inSiding && !tr.departingFromSiding) {
        for (const [stIdx, sp] of tr.stationPlans.entries()) {
          if (sp.lane !== 'siding' || tr.completedStops.has(stIdx)) continue;
          const srp = STATION_RP[tr.dir][stIdx];
          const entry = srp - SIDING_ENTRY_OFFSET;
          const exit = srp + SIDING_EXIT_OFFSET;
          if (tr.rp >= entry && tr.rp <= exit) {
            tr.inSiding = true;
            tr.sidingStation = stIdx;
            tr.sidingLane = sp.laneIndex;
            break;
          }
        }
      }
      // Siding exit (fully rejoined main track throat).
      if (tr.inSiding && tr.sidingStation != null) {
        const srp = STATION_RP[tr.dir][tr.sidingStation];
        if (tr.rp >= srp + SIDING_EXIT_OFFSET) {
          tr.inSiding = false;
          tr.departingFromSiding = false;
          tr.sidingStation = null;
          tr.sidingLane = null;
        }
      }
    }

    canDepartFromMain(tr, stIdx) {
      const srp = STATION_RP[tr.dir][stIdx];
      for (const other of this.trains.values()) {
        if (other.id === tr.id || other.dir !== tr.dir || other.state === 'done') continue;
        if (other.inSiding && !other.departingFromSiding) continue;
        if (other.rp > srp && other.rp - other.length < srp + 3200) return false;
        if (Math.abs(other.rp - srp) < 800) return false;
      }
      const bi = clamp(Math.floor(Math.min(tr.rp + 20, ROUTE_M - 1) / BLOCK_M), 0, BLOCK_COUNT - 1);
      if (bi + 1 < BLOCK_COUNT && this.blockOcc[tr.dir][bi + 1]) return false;
      return true;
    }

    canDepartFromSiding(tr, stIdx) {
      const srp = STATION_RP[tr.dir][stIdx];
      for (const other of this.trains.values()) {
        if (other.id === tr.id || other.dir !== tr.dir || other.state === 'done') continue;
        if (other.inSiding && !other.departingFromSiding) continue;
        if (other.rp < srp) {
          // Only hold for a follower already inside the immediate departure window.
          if (srp - other.rp < 3600) return false;
        } else {
          // A train currently occupying the station throat / platform ahead needs separation.
          if (other.rp - other.length < srp + 2200) return false;
        }
      }
      return true;
    }

    updateStationState(tr, dt) {
      if (tr.atStation == null || tr.state === 'done') return;
      if (tr.arrivedThisTick) { tr.arrivedThisTick = false; return; }
      const stIdx = tr.atStation;
      const entry = tr.stops.get(stIdx);
      const baseDwell = entry ? entry.dwell : 0;
      const extraHold = (entry && entry.extraHold ? entry.extraHold : 0) + (tr.faultHoldRemaining || 0);
      tr.v = 0;
      tr.accelNow = 0;
      tr.dwellTime += dt;
      const planCall = tr.plan && tr.plan.calls ? tr.plan.calls[stIdx] : null;
      const planDep = planCall && planCall.dep != null ? planCall.dep : null;

      const manualHoldHere = tr.manualHold && tr.manualHoldStation === stIdx;
      let aiHold = false;
      if (this.isAutoDir(tr.dir) && tr.type !== 'G' && tr.atStationType === 'siding' && !manualHoldHere) {
        if (tr.overtakeWaitFor && tr.overtakeWaitFor.size > 0) {
          aiHold = true;
        } else if (tr.overtakeFlagged.has(stIdx) && this.t < tr.lastFastPassT + 65) {
          // Safety headway after the final overtaking train cleared the station.
          aiHold = true;
        }
      }
      tr.aiWaitOvertake = aiHold;

      let depart = false;
      if (!manualHoldHere && !aiHold && extraHold <= 0.001 &&
          tr.dwellTime >= baseDwell - 1e-6 &&
          (planDep == null || this.t >= planDep - 0.2)) {
        if (tr.atStationType === 'siding') depart = this.canDepartFromSiding(tr, stIdx);
        else depart = this.canDepartFromMain(tr, stIdx);
      }
      if (!depart) return;

      const call = tr.calls[stIdx];
      if (call) call.dep = this.t;
      tr.completedStops.add(stIdx);
      if (tr.atStationType === 'siding') {
        tr.departingFromSiding = true;
      } else {
        tr.inSiding = false;
      }
      tr.atStation = null;
      tr.atStationType = null;
      tr.atStationLane = null;
      tr.state = 'run';
      tr.dwellTime = 0;
      tr.aiWaitOvertake = false;
      if (tr.manualHold && tr.manualHoldStation === stIdx) tr.manualHoldStation = null;
      this.recordPlanCall(tr, stIdx, 'dep');
      this.updateDelay(tr);
      this.sampleTrain(tr, true);
    }

    advanceSectionStop(tr, dt) {
      if (!tr.sectionStop) return;
      const ss = tr.sectionStop;
      if (!ss.arrived) {
        if (tr.rp >= ss.rpHold - 0.4 && tr.v < 0.25) {
          tr.rp = ss.rpHold;
          tr.v = 0;
          tr.accelNow = 0;
          ss.arrived = true;
          ss.stoppedAt = this.t;
          this.emit('fault', 'alert', `${tr.number} 已在 K${this.absKm(tr.dir, tr.rp).toFixed(1)} 区间临停`, {
            train: tr.number, station: -1
          });
        }
        return;
      }
      tr.v = 0;
      tr.accelNow = 0;
      ss.remain -= dt;
      if (ss.remain <= 0.001) {
        tr.sectionStop = null;
        tr._samplePending = true;
      }
    }

    updateSafety(prevBlockMap) {
      // Collision/overlap check on shared physical lanes only.
      const groups = new Map();
      for (const tr of this.trains.values()) {
        let lane = 'main';
        if (tr.inSiding && !tr.departingFromSiding && !tr._pendingDeparture) {
          lane = 'S' + tr.dir + ':' + tr.sidingStation + ':' + tr.sidingLane;
        }
        const key = tr.dir + ':' + lane;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(tr);
      }
      let overlaps = 0;
      for (const arr of groups.values()) {
        arr.sort((a, b) => a.rp - b.rp);
        for (let i = 0; i < arr.length - 1; i++) {
          const a = arr[i], b = arr[i + 1];
          // a is behind b: a front must not pass b tail.
          if (a.rp > b.rp - b.length + 0.5) {
            overlaps++;
            const pairKey = a.id + '>' + b.id;
            if (!this._lastBlockEvent[pairKey]) {
              this._lastBlockEvent[pairKey] = this.t;
              this.stats.conflicts++;
              this.emit('safety', 'alert', `安全防护触发：${a.number} / ${b.number} 间距不足`, { a: a.number, b: b.number });
            }
          }
        }
      }
      this.stats.collisionsActive = overlaps;

      // Red-signal boundary violation check (block entry against pre-move aspect).
      if (prevBlockMap) {
        for (const tr of this.trains.values()) {
          const prevBi = prevBlockMap.get(tr.id);
          if (prevBi == null) continue;
          const curBi = clamp(Math.floor(Math.min(tr.rp, ROUTE_M - 0.01) / BLOCK_M), 0, BLOCK_COUNT - 1);
          for (let b = prevBi + 1; b <= curBi; b++) {
            const flagKey = tr.id + '@' + b;
            if (this._redFlags.has(flagKey)) continue;
            if (this.aspects[tr.dir][b] === 'R') {
              // Only count as a crossing if the train's front was not already past the boundary at start.
              if (b * BLOCK_M > tr.prevRp + 0.5) {
                this._redFlags.add(flagKey);
                this.stats.redCrossings++;
                this.stats.conflicts++;
                this.emit('safety', 'alert', `红光越界：${tr.number} 越过 K${(b * BLOCK_M / 1000).toFixed(2)} 闭塞信号`, { train: tr.number });
              }
            }
          }
        }
      }
    }

    updateStatus(tr) {
      if (tr.state === 'done') { tr.status = '已到达'; return; }
      if (tr.atStation != null) {
        const entry = tr.stops.get(tr.atStation);
        const hasFaultHold = (entry && entry.extraHold > 0) || tr.faultHoldRemaining > 0;
        if (hasFaultHold) tr.status = '临时扣车';
        else if (tr.manualHold && tr.manualHoldStation === tr.atStation) tr.status = '人工扣车';
        else if (tr.aiWaitOvertake) tr.status = '侧线待避越行';
        else if (tr.atStationType === 'siding') tr.status = '侧线待避';
        else tr.status = '进站停靠';
      } else if (tr.sectionStop) {
        tr.status = '区间临停';
      } else if (tr.v < 0.6 && tr.targetMs < 0.1) {
        tr.status = '信号停车';
      } else if (tr.limitReason === 'tsr' || (tr.tsrLimited && this.getTsrRange(tr.dir) && tr.rp > (this.getTsrRange(tr.dir).start - 3000))) {
        tr.status = '临时限速';
      } else if (tr.manualHold) {
        tr.status = '前往扣车站';
      } else {
        tr.status = '区间追踪';
      }
    }

    step(dt) {
      this.t += dt;
      this.spawnDue();
      if (this.faults.tsr.active) {
        // TSR range is evaluated live inside each train controller.
      }
      // Station approach routing decisions before occupying/clearing blocks.
      for (const tr of this.trains.values()) {
        if (tr.state === 'done') continue;
        for (const stIdx of [2, 3]) {
          const srp = STATION_RP[tr.dir][stIdx];
          const d = srp - tr.rp;
          if (d >= 0 && d <= APPROACH_M) this.maybePlanStation(tr, stIdx);
        }
        // Also plan any scheduled stop at other stations (always main platform).
        for (const [stIdx, sp] of tr.stationPlans.entries()) {
          if (sp.dist == null) sp.dist = 0;
        }
      }
      this.computeBlockState();

      for (const tr of this.trains.values()) {
        if (tr.state === 'done') continue;
        this.updateDelay(tr);
        this.computeControl(tr);
        tr.speedKmh = tr.v * 3.6;
      }

      const prevBlocks = new Map();
      const prevRpMap = new Map();
      for (const tr of this.trains.values()) {
        prevBlocks.set(tr.id, clamp(Math.floor(Math.min(tr.rp, ROUTE_M - 0.01) / BLOCK_M), 0, BLOCK_COUNT - 1));
        prevRpMap.set(tr.id, tr.rp);
      }

      // Movement.
      for (const tr of this.trains.values()) {
        const before = tr.rp;
        this.moveTrain(tr, dt);
        tr.prevRp = before;
        if (tr.sectionStop && !tr.sectionStop.arrived && tr.rp >= tr.sectionStop.rpHold - 0.5 && tr.v < 0.2) {
          tr.rp = tr.sectionStop.rpHold;
          tr.v = 0; tr.accelNow = 0;
          tr.sectionStop.arrived = true;
          tr.sectionStop.stoppedAt = this.t;
          this.emit('fault', 'alert', `${tr.number} 已在 K${this.absKm(tr.dir, tr.rp).toFixed(1)} 区间临停`, {
            train: tr.number, station: -1
          });
        }
      }

      // Crossing detection must run before arrivals overwrite call data.
      for (const tr of this.trains.values()) {
        if (tr.state === 'done') continue;
        const before = prevRpMap.get(tr.id);
        if (tr.rp > before + 0.0001) this.recordCrossings(tr, before);
      }

      // Station arrivals.
      for (const tr of Array.from(this.trains.values())) {
        if (tr._pendingArrival) {
          const ns = tr._pendingArrival;
          tr._pendingArrival = null;
          this.arriveStation(tr, ns);
        }
      }

      // Timers, section holds and station departure dispatch.
      for (const tr of Array.from(this.trains.values())) {
        if (tr.state === 'done') continue;
        if (tr.sectionStop) this.advanceSectionStop(tr, dt);
        if (tr.atStation != null) this.updateStationState(tr, dt);
        tr.speedKmh = tr.v * 3.6;
        this.updateDelay(tr);
        this.updateStatus(tr);
        this.sampleTrain(tr, false);
        if (tr.v > 0.02 && tr.atStation == null) tr._samplePending = false;
      }

      this.updateSafety(prevBlocks);
      this.pruneHistory();
      this._lastStepDt = dt;
    }

    pruneHistory() {
      if (this.t - this._lastPruneT < 45) return;
      this._lastPruneT = this.t;
      const cutoff = this.t - 6200; // 103 minutes, safely beyond 90 minute graph window
      for (const [id, tr] of this.finished.entries()) {
        if (tr.finishT != null && tr.finishT < cutoff) this.finished.delete(id);
        else {
          if (tr.samples.length && tr.samples[0].t < cutoff) {
            let i = 0;
            while (i < tr.samples.length && tr.samples[i].t < cutoff) i++;
            if (i > 0) tr.samples.splice(0, i);
          }
        }
      }
      for (const tr of this.trains.values()) {
        if (tr.samples.length > 2 && tr.samples[0].t < cutoff) {
          let i = 0;
          while (i < tr.samples.length - 1 && tr.samples[i].t < cutoff) i++;
          if (i > 0) tr.samples.splice(0, i);
        }
      }
      this._lastBlockEvent = {};
    }

    // ---------------- Public control API ----------------
    getActiveTrains() { return Array.from(this.trains.values()); }
    getGraphTrains() { return Array.from(this.trains.values()).concat(Array.from(this.finished.values())); }
    getTrain(id) { return this.trains.get(id) || this.finished.get(id) || null; }

    getStationLaneState(stIdx, dir) {
      const count = STATIONS[stIdx].sidings;
      const srp = STATION_RP[dir][stIdx];
      const state = {
        main: { occupied: false, train: null },
        sidings: Array.from({ length: count }, () => ({ occupied: false, train: null }))
      };
      for (const tr of this.trains.values()) {
        if (tr.dir !== dir) continue;
        const near = tr.rp >= srp - 1000 && tr.rp <= srp + 1000;
        const inMainStation = tr.atStation === stIdx && tr.atStationType === 'main';
        if (tr.inSiding && !tr.departingFromSiding && tr.sidingStation === stIdx) {
          const lane = tr.sidingLane;
          if (lane != null && lane < count) state.sidings[lane] = { occupied: true, train: tr };
        } else if (near || inMainStation) {
          state.main = { occupied: true, train: tr };
        }
      }
      return state;
    }

    setDispatchMode(mode) {
      if (mode !== 'ai' && mode !== 'manual') return { ok: false };
      if (mode === this.dispatchMode) return { ok: true, mode };
      this.dispatchMode = mode;
      this.clearManualHolds(true);
      this.manualSwitch[2] = 'main';
      this.manualSwitch[3] = 'main';
      if (mode === 'manual') {
        this.emit('mode', 'info', '切换至手动调度 · C/D 站道岔默认正线直通');
      } else {
        this.emit('mode', 'info', '切换至 AI 自动越行调度 · C/D 道岔复位正线');
      }
      return { ok: true, mode };
    }

    setStationSwitch(stIdx, value) {
      if (this.dispatchMode !== 'manual') return { ok: false, reason: 'AI 自动调度模式下由系统排路' };
      if (stIdx !== 2 && stIdx !== 3) return { ok: false, reason: '仅越行站 C/D 支持手动扳道' };
      if (value !== 'main' && value !== 'siding') return { ok: false, reason: '无效道岔位置' };
      this.manualSwitch[stIdx] = value;
      this.emit('switch', 'info', `${STATIONS[stIdx].id} ${STATIONS[stIdx].name} 道岔切换为「${value === 'siding' ? '接入侧线待避' : '正线直通'}」`, { station: stIdx, value });
      return { ok: true, value };
    }

    clearManualHolds(quiet) {
      for (const tr of this.trains.values()) {
        if (!tr.manualHold) continue;
        const st = tr.manualHoldStation;
        tr.manualHold = false;
        tr.manualHoldStation = null;
        if (st != null && tr.atStation !== st) {
          const entry = tr.stops.get(st);
          if (entry && entry.reason === 'manual') {
            tr.stops.delete(st);
            tr.stationPlans.delete(st);
          }
        }
        if (!quiet) this.emit('hold', 'info', `${tr.number} 人工扣车已解除`);
      }
    }

    setManualHold(trainId, hold) {
      if (this.dispatchMode !== 'manual') return { ok: false, reason: '请先切换至手动调度模式' };
      const tr = this.trains.get(trainId);
      if (!tr) return { ok: false, reason: '列车已到达或无在线运行列车' };
      if (tr.dir !== 'down') return { ok: false, reason: '手动扣车仅作用于下行列车' };
      if (hold) {
        let target = null;
        if (tr.atStation != null) {
          target = tr.atStation;
        } else {
          const srps = STATION_RP[tr.dir];
          const stopDist = (tr.v * tr.v) / (2 * tr.typeInfo.brake);
          for (const stIdx of [2, 3]) {
            const d = srps[stIdx] - tr.rp;
            if (d > Math.max(8000, stopDist + 2400) && !tr.completedStops.has(stIdx)) { target = stIdx; break; }
          }
          if (target == null) {
            const ns = this.getNextStop(tr);
            const seq = DIR_INFO[tr.dir].seq;
            const terminal = tr.terminal != null ? tr.terminal : seq[seq.length - 1];
            if (ns && ns.st !== terminal) target = ns.st;
          }
        }
        if (target == null) return { ok: false, reason: '前方已无合适车站可扣车' };
        if (!tr.stops.has(target)) {
          tr.stops.set(target, { dwell: 20, reason: 'manual', extraHold: 0, forceMain: false });
        }
        tr.manualHold = true;
        tr.manualHoldStation = target;
        // Clear any previous un-locked plan so manual switch position is honoured at the new target.
        const sp = tr.stationPlans.get(target);
        if (sp && !sp.locked && !tr.inSiding) tr.stationPlans.delete(target);
        this.emit('hold', 'warn', `调度员扣车 ${tr.number} · 预计扣停 ${STATIONS[target].id} ${STATIONS[target].name}`, { train: tr.number, station: target });
        return { ok: true, target, targetName: STATIONS[target].name, train: tr.number };
      } else {
        const st = tr.manualHoldStation;
        tr.manualHold = false;
        tr.manualHoldStation = null;
        if (st != null && tr.atStation !== st) {
          const entry = tr.stops.get(st);
          if (entry && entry.reason === 'manual') {
            tr.stops.delete(st);
            tr.stationPlans.delete(st);
          }
        }
        this.emit('hold', 'success', `调度员放行 ${tr.number}`, { train: tr.number });
        return { ok: true, train: tr.number };
      }
    }

    injectRain() {
      if (this.faults.tsr.active) return { ok: true, already: true };
      this.faults.tsr.active = true;
      this.emit('fault', 'alert', '突发故障注入：K120–K165 区间暴雨，临时限速 80 km/h', { fault: 'rain' });
      return { ok: true };
    }

    clearFaults() {
      const wasTsr = this.faults.tsr.active;
      this.faults.tsr.active = false;
      for (const tr of this.trains.values()) {
        tr.faultHoldRemaining = 0;
        if (tr.sectionStop) tr.sectionStop = null;
        for (const entry of tr.stops.values()) {
          if (entry.extraHold) entry.extraHold = 0;
          entry.forceMain = false;
        }
      }
      if (wasTsr) this.emit('fault', 'success', '暴雨限速已清除 · 恢复正常运行');
      else this.emit('fault', 'success', '临时故障与扣停已清除');
      return { ok: true };
    }

    getFaultTargetOptions() {
      return this.getActiveTrains()
        .filter(tr => tr.dir === 'down' && (tr.type === 'D' || tr.type === 'H') && tr.state !== 'done')
        .sort((a, b) => a.rp - b.rp)
        .map(tr => ({
          id: tr.id, number: tr.number, type: tr.type,
          km: this.absKm(tr.dir, tr.rp), speed: tr.speedKmh,
          status: tr.status, atStation: tr.atStation
        }));
    }

    _delayCandidateInfo(tr) {
      if (!tr || tr.dir !== 'down' || (tr.type !== 'D' && tr.type !== 'H') || tr.state === 'done') return null;
      const seq = DIR_INFO[tr.dir].seq;
      const terminal = seq[seq.length - 1];
      const srps = STATION_RP[tr.dir];
      if (tr.atStation != null) {
        if (tr.atStation === terminal) return null;
        return {
          tr, st: tr.atStation, mode: 'current',
          quality: tr.atStationType === 'main' ? 3 : 0,
          dist: 0
        };
      }
      const stopDist = (tr.v * tr.v) / (2 * tr.typeInfo.brake);
      const minDist = Math.max(8000, stopDist + 2200);
      let best = null;
      for (const [stIdx, entry] of tr.stops.entries()) {
        if (tr.completedStops.has(stIdx) || stIdx === terminal) continue;
        if (entry.reason !== 'scheduled') continue;
        const d = srps[stIdx] - tr.rp;
        if (d < minDist) continue;
        const sp = tr.stationPlans.get(stIdx);
        if (sp && sp.lane === 'siding' && sp.locked && d < SIDING_ENTRY_OFFSET + 2000) continue;
        const noSiding = STATIONS[stIdx].sidings === 0;
        const quality = noSiding ? 4 : (sp && sp.lane === 'siding' ? 1 : 3);
        if (!best || d < best.dist) best = { tr, st: stIdx, mode: 'future', quality, dist: d };
      }
      return best && best.quality > 0 ? best : null;
    }

    pickDelayTarget(preferredId) {
      const preferred = preferredId ? this.trains.get(preferredId) : null;
      const preferredInfo = this._delayCandidateInfo(preferred);
      if (preferredInfo && preferredInfo.quality > 0) return preferredInfo;
      let best = null;
      for (const tr of this.trains.values()) {
        const info = this._delayCandidateInfo(tr);
        if (!info || info.quality <= 0) continue;
        if (!best || info.quality > best.quality || (info.quality === best.quality && info.dist < best.dist)) best = info;
      }
      return best;
    }

    injectStationDelay(preferredId, seconds) {
      const sec = seconds || 240;
      const picked = this.pickDelayTarget(preferredId && this.trains.has(preferredId) ? preferredId : null);
      if (!picked) return { ok: false, reason: '当前没有可注入车站晚发的慢车' };
      const tr = picked.tr;
      const stIdx = picked.st;
      if (picked.mode === 'current') {
        tr.faultHoldRemaining = (tr.faultHoldRemaining || 0) + sec;
      } else {
        const entry = tr.stops.get(stIdx);
        if (!entry) return { ok: false, reason: '未找到目标停站' };
        entry.extraHold = (entry.extraHold || 0) + sec;
        entry.forceMain = true;
        const sp = tr.stationPlans.get(stIdx);
        if (sp && !sp.locked && !tr.inSiding) tr.stationPlans.delete(stIdx);
      }
      tr.faultDelayStation = stIdx;
      this.emit('fault', 'alert', `${tr.number} 在 ${STATIONS[stIdx].name} 站临时晚发 ${Math.round(sec / 60)} 分钟`, {
        train: tr.number, station: stIdx, fault: 'stationDelay', seconds: sec
      });
      return {
        ok: true, trainId: tr.id, train: tr.number, station: STATIONS[stIdx].name,
        stationId: STATIONS[stIdx].id, seconds: sec, fallback: !!(preferredId && preferredId !== tr.id)
      };
    }

    _sectionCandidateInfo(tr) {
      if (!tr || tr.dir !== 'down' || (tr.type !== 'D' && tr.type !== 'H') || tr.state === 'done') return null;
      if (tr.atStation != null || tr.sectionStop || tr.v < 8) return null;
      const stopDist = (tr.v * tr.v) / (2 * tr.typeInfo.brake * 0.82) + 80;
      let nextLimit = ROUTE_M - 500;
      if (tr.nextStop) nextLimit = tr.nextStop.stopRp - 120;
      else {
        const ns = this.getNextStop(tr);
        if (ns) nextLimit = ns.stopRp - 120;
      }
      if (tr.rp + stopDist > nextLimit) return null;
      return { tr, stopDist, room: nextLimit - tr.rp };
    }

    injectSectionStop(preferredId, seconds) {
      const sec = seconds || 90;
      let info = preferredId ? this._sectionCandidateInfo(this.trains.get(preferredId)) : null;
      let fallback = false;
      if (!info) {
        let best = null;
        for (const tr of this.trains.values()) {
          const ci = this._sectionCandidateInfo(tr);
          if (!ci) continue;
          if (!best || ci.room > best.room) best = ci;
        }
        if (!best) return { ok: false, reason: '当前没有可在区间临停的慢车' };
        info = best;
        fallback = !!(preferredId && preferredId !== info.tr.id);
      }
      const tr = info.tr;
      tr.sectionStop = {
        rpHold: tr.rp + info.stopDist,
        remain: sec,
        arrived: false,
        stoppedAt: null,
        reason: '区间临时停车'
      };
      const km = this.absKm(tr.dir, tr.sectionStop.rpHold);
      this.emit('fault', 'alert', `${tr.number} 区间故障临停 ${sec} 秒 · 预计停于 K${km.toFixed(1)}`, {
        train: tr.number, fault: 'sectionStop', seconds: sec
      });
      return {
        ok: true, trainId: tr.id, train: tr.number, seconds: sec,
        km, fallback
      };
    }

    getKPI() {
      const active = this.getActiveTrains();
      const recentFinished = Array.from(this.finished.values()).filter(tr => tr.finishT != null && tr.finishT >= this.t - 1800);
      let onTimeNum = 0, onTimeDen = 0;
      for (const tr of active) {
        onTimeDen++;
        if (tr.delayMin <= 1.0 && tr.delayMin > -3.0) onTimeNum++;
      }
      for (const tr of recentFinished) {
        onTimeDen++;
        if (tr.delayMin <= 1.0) onTimeNum++;
      }
      const onTimeRate = onTimeDen ? (onTimeNum / onTimeDen) * 100 : 100;
      let speedSum = 0, countSpeed = 0, totalDelay = 0;
      for (const tr of active) {
        const elapsed = this.t - tr.spawnT;
        if (elapsed > 20) {
          speedSum += (tr.rp / elapsed) * 3.6;
          countSpeed++;
        }
        if (tr.delayMin > 0) totalDelay += tr.delayMin;
      }
      return {
        onTimeRate: clamp(onTimeRate, 0, 100),
        online: active.length,
        avgSpeed: countSpeed ? speedSum / countSpeed : 0,
        totalDelay,
        overtakes: this.stats.overtakeCount,
        conflicts: this.stats.conflicts + this.stats.collisionsActive,
        activeOverlaps: this.stats.collisionsActive,
        redCrossings: this.stats.redCrossings,
        completed: this.stats.completed,
        tsrActive: this.faults.tsr.active,
        dispatchMode: this.dispatchMode
      };
    }
  }

  function generatePlanData(opts) {
    opts = opts || {};
    const planStartSec = PLAN_START_MIN * 60;
    const planEndSec = PLAN_RUN_END_MIN * 60;
    const schedule = buildSchedule(planStartSec, PLAN_DEP_END_MIN * 60);
    const engine = new RailEngine({
      mode: 'plan', startT: planStartSec, schedule, silent: true, dispatchMode: 'ai'
    });
    const dt = 1.0;
    let ticks = 0;
    while (engine.t < planEndSec - 1e-6) {
      engine.step(Math.min(dt, planEndSec - engine.t));
      ticks++;
    }
    const plans = {};
    for (const [key, rec] of engine.planRecords.entries()) {
      if (!rec.finalized) {
        const tr = engine.getTrain(key);
        if (tr) {
          rec.arrTime = rec.arrTime != null ? rec.arrTime : engine.t;
          rec.calls = cloneCalls(tr.calls);
          if (rec.samples.length === 0 || rec.samples[rec.samples.length - 1].t !== engine.t) {
            rec.samples.push({ t: engine.t, rp: tr.rp });
          }
        }
        finishPlanRecord(rec);
      }
      plans[key] = rec;
    }
    return {
      plans, schedule, engine, ticks,
      meta: {
        planStartSec, planEndSec,
        trainingOvertakes: engine.stats.overtakeCount,
        trainingConflicts: engine.stats.conflicts
      }
    };
  }

  function createWarmSimulation(planData, opts) {
    opts = opts || {};
    const startSec = PLAN_START_MIN * 60;
    const schedule = (planData.schedule || buildSchedule(startSec, PLAN_DEP_END_MIN * 60))
      .filter(inst => inst.depSec >= startSec - 1e-6);
    const engine = new RailEngine({
      mode: 'actual', startT: startSec, schedule,
      planRegistry: planData.plans || {}, silent: true, dispatchMode: 'ai'
    });
    const dt = 0.5;
    let ticks = 0;
    while (engine.t < -1e-6) {
      engine.step(Math.min(dt, -engine.t));
      ticks++;
    }
    engine.t = 0;
    engine.silent = false;
    engine._lastPruneT = 0;
    return engine;
  }

  return {
    RailEngine, generatePlanData, createWarmSimulation, buildSchedule,
    STATIONS, STATION_RP, DIR_INFO, TYPES, ASPECTS, SERVICE_DEFS,
    BLOCK_COUNT, BLOCK_M, ROUTE_M, BASE_TIME,
    PLAN_START_MIN, PLAN_DEP_END_MIN, PLAN_RUN_END_MIN,
    formatTime, formatKm, clamp
  };
});