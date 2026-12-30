var TrafficLab = globalThis.TrafficLab;
var FP = TrafficLab.CONST.FIXED_PHASE_SEC;

var PHASES = [
  { id: 'ew_through', name: '东西直右', ew: 'through', ns: 'red', min: FP.ew_through },
  { id: 'yellow_1', name: '黄灯清空', ew: 'yellow', ns: 'yellow', min: FP.yellow },
  { id: 'all_red_1', name: '全红', ew: 'red', ns: 'red', min: FP.allRed },
  { id: 'ew_left', name: '东西左转', ew: 'left', ns: 'red', min: FP.ew_left },
  { id: 'yellow_2', name: '黄灯清空', ew: 'yellow', ns: 'yellow', min: FP.yellow },
  { id: 'all_red_2', name: '全红', ew: 'red', ns: 'red', min: FP.allRed },
  { id: 'ns_through', name: '南北直右', ew: 'red', ns: 'through', min: FP.ns_through },
  { id: 'yellow_3', name: '黄灯清空', ew: 'yellow', ns: 'yellow', min: FP.yellow },
  { id: 'all_red_3', name: '全红', ew: 'red', ns: 'red', min: FP.allRed },
  { id: 'ns_left', name: '南北左转', ew: 'red', ns: 'left', min: FP.ns_left },
  { id: 'yellow_4', name: '黄灯清空', ew: 'yellow', ns: 'yellow', min: FP.yellow },
  { id: 'all_red_4', name: '全红', ew: 'red', ns: 'red', min: FP.allRed },
];

function groupForDir(dir) {
  return dir === 'E' || dir === 'W' ? 'ew' : 'ns';
}

TrafficLab.SignalController = class SignalController {
  constructor() {
    this.phaseIndex = 0;
    this.phaseElapsed = 0;
    this.mode = 'fixed';
    this.manualOverride = null;
    this.queueStats = { ew: { count: 0, wait: 0 }, ns: { count: 0, wait: 0 } };
    this._extension = 0;
    this._emptySec = 0;
  }

  get phase() {
    return PHASES[this.phaseIndex];
  }

  setQueueStats(stats) {
    this.queueStats = stats;
  }

  allows(approach, movement, s, path, pastStop) {
    if (pastStop || s > path.stopS + 4) return true;
    const grp = groupForDir(approach);
    const state = this._axisState(grp);
    if (state === 'red' || state === 'yellow') return false;
    if (movement === 'left') return state === 'left';
    return state === 'through';
  }

  _axisState(group) {
    if (this.manualOverride && this.manualOverride[group]) {
      return this.manualOverride[group];
    }
    return this.phase[`${group}`];
  }

  displayForDir(dir, now) {
    const grp = groupForDir(dir);
    const axis = this._axisState(grp);
    const color = axis === 'through' || axis === 'left' ? 'green' : axis === 'yellow' ? 'yellow' : 'red';
    const remain = Math.max(0, this._phaseRemaining());
    return { color, countdown: remain };
  }

  _phaseRemaining() {
    const target = this._targetDuration();
    return target - this.phaseElapsed;
  }

  _targetDuration() {
    const p = this.phase;
    if (this.mode !== 'adaptive') return p.min + this._extension;
    const A = TrafficLab.CONST.ADAPTIVE;
    if (p.ew === 'yellow' || p.ns === 'yellow' || (p.ew === 'red' && p.ns === 'red' && !p.id.includes('all_red'))) {
      return p.min;
    }
    if (p.ew === 'red' && p.ns === 'red') return p.min;
    const busy = p.ew !== 'red' ? this.queueStats.ew : this.queueStats.ns;
    let d = p.min + busy.count * A.extensionPerVehicle;
    d = Math.min(A.maxGreen, Math.max(A.minGreen, d));
    return d;
  }

  tick(dt, stats) {
    this.setQueueStats(stats);
    const A = TrafficLab.CONST.ADAPTIVE;
    this.phaseElapsed += dt;

    if (this.mode === 'adaptive' && !this.manualOverride) {
      const p = this.phase;
      const isGreen = p.ew === 'through' || p.ew === 'left' || p.ns === 'through' || p.ns === 'left';
      if (isGreen) {
        const busy = p.ew !== 'red' ? stats.ew : stats.ns;
        if (busy.count === 0) this._emptySec += dt;
        else this._emptySec = 0;
      }
    }

    const target = this._targetDuration();
    let advance = this.phaseElapsed >= target;
    if (
      this.mode === 'adaptive' &&
      !this.manualOverride &&
      this._emptySec >= A.skipEmptyAfter &&
      (this.phase.ew === 'through' || this.phase.ew === 'left' || this.phase.ns === 'through' || this.phase.ns === 'left')
    ) {
      advance = true;
    }

    if (advance) {
      this.phaseIndex = (this.phaseIndex + 1) % PHASES.length;
      this.phaseElapsed = 0;
      this._extension = 0;
      this._emptySec = 0;
    }
  }

  toggleManualDir(dir) {
    const grp = groupForDir(dir);
    this.manualOverride = this.manualOverride || {};
    const cycle = ['red', 'yellow', 'through', 'left'];
    const cur = this.manualOverride[grp] || this.phase[grp];
    const idx = cycle.indexOf(cur === 'through' || cur === 'left' ? cur : cur);
    this.manualOverride[grp] = cycle[(idx + 1) % cycle.length];
  }

  clearManual() {
    this.manualOverride = null;
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'adaptive') this.clearManual();
  }

  exportState() {
    return {
      phaseId: this.phase.id,
      phaseIndex: this.phaseIndex,
      allowsSample: this.allows('S', 'straight', 10, TrafficLab.geom.buildLanePath('S', 'straight'), false),
    };
  }
};

TrafficLab.PHASES = PHASES;