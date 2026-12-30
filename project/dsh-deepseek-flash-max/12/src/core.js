/*
 * 智慧大厦多层多电梯调度模拟器 —— 核心仿真引擎（纯逻辑，无 DOM 依赖）
 *
 * 设计要点：
 *  1. Elevator 维护严格状态机：
 *     IDLE -> MOVING_UP / MOVING_DOWN / DOOR_OPENING
 *     MOVING_UP / MOVING_DOWN -> DOOR_OPENING
 *     DOOR_OPENING -> DOOR_OPEN -> DOOR_CLOSING
 *     DOOR_CLOSING -> IDLE / MOVING_UP / MOVING_DOWN
 *  2. LOOK 顺向截梯：上行途中只停靠同向上行外呼与轿厢内上行目标；
 *     完成当前方向最远目标后，才反向或转为 IDLE。
 *  3. 多梯协同派单：每个外呼只指派给综合代价最小的一部电梯。
 *  4. 限载 6 人：满载后释放并跳过所有外呼（仅保留内部乘客目标层），
 *     外呼保留在候梯队列中，由调度中心重新派给其他可用电梯。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ElevatorCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULTS = Object.freeze({
    floors: 12,
    capacity: 6,
    elevatorIds: Object.freeze(['A', 'B', 'C']),
    startFloors: Object.freeze([1, 5, 9]),
    moveSpeed: 1.2, // 楼层 / 模拟秒
    doorOpeningTime: 0.55,
    doorOpenTime: 1.45,
    doorClosingTime: 0.55,
    maxWaiting: 80,
    maxLogs: 300,
    speed: 1,
    trafficMode: 'manual',
    maxSubstep: 0.04,
  });

  const DIRECTIONS = Object.freeze(['UP', 'DOWN']);

  const TRAFFIC_MODES = Object.freeze(['manual', 'random', 'morning', 'evening']);

  const TRAFFIC_MODE_LABELS = Object.freeze({
    manual: '手动模式',
    random: '随机平稳客流',
    morning: '早高峰（1F 涌向高层）',
    evening: '晚高峰（高层涌向 1F）',
  });

  const STATE_LABELS = Object.freeze({
    IDLE: '待机',
    MOVING_UP: '上行',
    MOVING_DOWN: '下行',
    DOOR_OPENING: '开门中',
    DOOR_OPEN: '开门上下客',
    DOOR_CLOSING: '关门中',
  });

  const VALID_TRANSITIONS = Object.freeze({
    IDLE: Object.freeze(['MOVING_UP', 'MOVING_DOWN', 'DOOR_OPENING']),
    MOVING_UP: Object.freeze(['DOOR_OPENING']),
    MOVING_DOWN: Object.freeze(['DOOR_OPENING']),
    DOOR_OPENING: Object.freeze(['DOOR_OPEN']),
    DOOR_OPEN: Object.freeze(['DOOR_CLOSING']),
    DOOR_CLOSING: Object.freeze(['IDLE', 'MOVING_UP', 'MOVING_DOWN']),
  });

  const EPS = 1e-9;

  /** 可复现随机数生成器（mulberry32）。不传种子时退回 Math.random。 */
  function createRng(seed) {
    if (seed === undefined || seed === null) return Math.random;
    let a;
    if (typeof seed === 'string') {
      a = 2166136261;
      for (let i = 0; i < seed.length; i++) {
        a ^= seed.charCodeAt(i);
        a = Math.imul(a, 16777619);
      }
    } else {
      a = Number(seed) || 0;
    }
    a = a >>> 0;
    return function rng() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function arrowOf(direction) {
    return direction === 'UP' ? '▲' : '▼';
  }

  /* =========================================================================
   * Elevator：单部电梯状态机 + LOOK 局部决策
   * ========================================================================= */
  class Elevator {
    constructor(id, options = {}) {
      this.id = String(id);
      this.floors = options.floors ?? DEFAULTS.floors;
      this.capacity = options.capacity ?? DEFAULTS.capacity;
      this.moveSpeed = options.moveSpeed ?? DEFAULTS.moveSpeed;
      this.doorOpeningTime = options.doorOpeningTime ?? DEFAULTS.doorOpeningTime;
      this.doorOpenTime = options.doorOpenTime ?? DEFAULTS.doorOpenTime;
      this.doorClosingTime = options.doorClosingTime ?? DEFAULTS.doorClosingTime;

      const startFloor = options.startFloor ?? 1;
      if (!Number.isInteger(startFloor) || startFloor < 1 || startFloor > this.floors) {
        throw new RangeError(`初始楼层非法：${startFloor}`);
      }

      this.position = startFloor; // 连续坐标，1..floors
      this.currentFloor = startFloor;
      this.state = 'IDLE';
      this.direction = null; // 'UP' | 'DOWN' | null（服务/运行方向）
      this.timer = 0;
      this.doorProgress = 0; // 0 关闭 .. 1 完全打开（供 UI 动画使用）
      this.passengers = []; // { id, origin, dest, direction, createdAt, boardedAt }
      this.manualTargets = new Set(); // 内部选层面板手动目标
      this.assignedCalls = new Map(); // callKey -> 外呼对象 { key, floor, direction, ... }
      this.floorsTraveled = 0;
      this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : null;
    }

    get load() {
      return this.passengers.length;
    }

    get capacityRemaining() {
      return Math.max(0, this.capacity - this.load);
    }

    get isFull() {
      return this.load >= this.capacity;
    }

    get isMoving() {
      return this.state === 'MOVING_UP' || this.state === 'MOVING_DOWN';
    }

    get isDoorBusy() {
      return this.state === 'DOOR_OPENING' || this.state === 'DOOR_OPEN' || this.state === 'DOOR_CLOSING';
    }

    /** 严格状态机迁移：非法迁移直接抛错，避免隐性状态错乱。 */
    _setState(next) {
      const allowed = VALID_TRANSITIONS[this.state] || [];
      if (!allowed.includes(next)) {
        throw new Error(`非法电梯状态迁移：${this.id} 梯 ${this.state} -> ${next}`);
      }
      const prev = this.state;
      this.state = next;
      if (this.onEvent) {
        this.onEvent({ type: 'stateChange', elevator: this, from: prev, to: next });
      }
    }

    /** 手动内部选层（轿厢面板）。返回是否成功加入目标。 */
    addManualTarget(floor) {
      if (!Number.isInteger(floor) || floor < 1 || floor > this.floors) {
        throw new RangeError(`目标楼层非法：${floor}`);
      }
      // 正在当前楼层开门时，无需重复选当前层
      if (floor === this.currentFloor && (this.state === 'DOOR_OPENING' || this.state === 'DOOR_OPEN')) {
        return false;
      }
      this.manualTargets.add(floor);
      return true;
    }

    _carTargetFloors() {
      const set = new Set(this.manualTargets);
      for (const p of this.passengers) set.add(p.dest);
      return set;
    }

    _hasCarTargetAt(floor) {
      if (this.manualTargets.has(floor)) return true;
      for (const p of this.passengers) {
        if (p.dest === floor) return true;
      }
      return false;
    }

    _serviceableCalls() {
      if (this.load >= this.capacity) return [];
      return Array.from(this.assignedCalls.values());
    }

    _callAt(floor, direction) {
      if (this.load >= this.capacity) return null;
      for (const c of this.assignedCalls.values()) {
        if (c.floor === floor && c.direction === direction) return c;
      }
      return null;
    }

    _anyCallAt(floor) {
      if (this.load >= this.capacity) return null;
      for (const c of this.assignedCalls.values()) {
        if (c.floor === floor) return c;
      }
      return null;
    }

    /** 是否有“沿当前运行方向更远处”的未完成目标（含顺路外呼与空载折返目标）。 */
    _hasDemandsBeyond(floor, direction) {
      const up = direction === 'UP';
      for (const f of this._carTargetFloors()) {
        if (up ? f > floor : f < floor) return true;
      }
      for (const c of this.assignedCalls.values()) {
        if (up ? c.floor > floor : c.floor < floor) return true;
      }
      return false;
    }

    /** 收集沿指定方向的顺路目标。 */
    _collectTargets(floor, direction) {
      const up = direction === 'UP';
      const carAhead = [];
      for (const f of this._carTargetFloors()) {
        if (up ? f > floor : f < floor) carAhead.push(f);
      }
      const sameDirCalls = [];
      const oppositeDirCalls = [];
      for (const c of this.assignedCalls.values()) {
        if (up ? c.floor <= floor : c.floor >= floor) continue;
        if (c.direction === direction) {
          if (this.load < this.capacity) sameDirCalls.push(c);
        } else {
          oppositeDirCalls.push(c);
        }
      }
      return { carAhead, sameDirCalls, oppositeDirCalls };
    }

    /**
     * 沿 direction 是否仍有工作：
     *  - 轿厢内/手动目标在前方；
     *  - 同向且顺路的外呼（未满载）；
     *  - 空载时，前方存在反向外呼（需驶到最远处后再折返接客）。
     */
    _hasWorkAhead(floor, direction) {
      const t = this._collectTargets(floor, direction);
      if (t.carAhead.length > 0 || t.sameDirCalls.length > 0) return true;
      if (this.load === 0 && t.oppositeDirCalls.length > 0) return true;
      return false;
    }

    _hasCurrentFloorDemand() {
      const floor = this.currentFloor;
      if (this._hasCarTargetAt(floor)) return true;
      return Boolean(this._anyCallAt(floor));
    }

    _currentFloorOpenDirection() {
      const floor = this.currentFloor;
      let hasUp = false;
      let hasDown = false;
      for (const c of this._serviceableCalls()) {
        if (c.floor !== floor) continue;
        if (c.direction === 'UP') hasUp = true;
        else hasDown = true;
      }
      if (hasUp) return 'UP';
      if (hasDown) return 'DOWN';
      return this.direction || 'UP';
    }

    _allDemandFloors() {
      const set = new Set();
      for (const f of this._carTargetFloors()) {
        if (f !== this.currentFloor) set.add(f);
      }
      for (const c of this._serviceableCalls()) {
        if (c.floor !== this.currentFloor) set.add(c.floor);
      }
      return Array.from(set);
    }

    /** IDLE 时从所有目标中选择最近的一个方向发车（就近 LOOK 启动）。 */
    _planFromIdle() {
      if (this.state !== 'IDLE') return;
      if (this._hasCurrentFloorDemand()) {
        const dir = this._currentFloorOpenDirection();
        this.direction = dir;
        this.timer = 0;
        this.doorProgress = 0;
        this._setState('DOOR_OPENING');
        return;
      }
      const demands = this._allDemandFloors();
      if (demands.length === 0) {
        this.direction = null;
        return;
      }
      let best = null;
      let bestDist = Infinity;
      const cur = this.currentFloor;
      for (const f of demands) {
        const dist = Math.abs(f - cur);
        const better =
          dist < bestDist - EPS ||
          (Math.abs(dist - bestDist) <= EPS && f > cur && (best === null || best < cur));
        if (better) {
          best = f;
          bestDist = dist;
        }
      }
      this.direction = best > cur ? 'UP' : 'DOWN';
      this._setState(this.direction === 'UP' ? 'MOVING_UP' : 'MOVING_DOWN');
    }

    /** 到达某整数楼层时判断是否停靠。 */
    _shouldStopAt(floor, travelDir) {
      if (this._hasCarTargetAt(floor)) {
        return { stop: true, switchTo: null };
      }
      let matching = null;
      let opposite = null;
      for (const c of this.assignedCalls.values()) {
        if (c.floor !== floor) continue;
        if (c.direction === travelDir) matching = matching || c;
        else opposite = opposite || c;
      }
      // 顺向截梯：只响应同方向且顺路的外呼，且必须未满载
      if (matching && this.load < this.capacity) {
        return { stop: true, switchTo: null };
      }
      // 空载驶向反向最远外呼：到达最远点后折返接客
      if (opposite && this.load === 0 && !this._hasDemandsBeyond(floor, travelDir)) {
        return { stop: true, switchTo: opposite.direction };
      }
      return { stop: false, switchTo: null };
    }

    _onArriveAtFloor(floor, travelDir) {
      const decision = this._shouldStopAt(floor, travelDir);
      if (!decision.stop) return;
      if (decision.switchTo) {
        this.direction = decision.switchTo;
      } else if (!this.direction) {
        this.direction = travelDir;
      }
      this.timer = 0;
      this.doorProgress = 0;
      this._setState('DOOR_OPENING');
    }

    _handleDoorOpen() {
      const floor = this.currentFloor;
      this.manualTargets.delete(floor);
      const alighted = [];
      if (this.passengers.length > 0) {
        const remaining = [];
        for (const p of this.passengers) {
          if (p.dest === floor) alighted.push(p);
          else remaining.push(p);
        }
        this.passengers = remaining;
      }
      if (!this.direction) this.direction = 'UP';
      if (this.onEvent) {
        this.onEvent({
          type: 'doorOpen',
          elevator: this,
          floor,
          direction: this.direction,
          alighted,
        });
      }
    }

    _finishClosing() {
      const floor = this.currentFloor;
      const dir = this.direction;
      const manualHere = this.manualTargets.has(floor);
      const sameCallHere = dir ? Boolean(this._callAt(floor, dir)) : false;
      const anyCallHere = Boolean(this._anyCallAt(floor));
      const sameDirWork = dir ? this._hasWorkAhead(floor, dir) : false;

      // 同层有需要接上的同向新外呼或手动目标：立即重新开门（经由 IDLE 状态，保证状态机合法）
      if (manualHere || sameCallHere || (!sameDirWork && anyCallHere)) {
        this.direction = null;
        this._setState('IDLE');
        return;
      }
      if (sameDirWork) {
        this._setState(dir === 'UP' ? 'MOVING_UP' : 'MOVING_DOWN');
        return;
      }
      const other = dir === 'UP' ? 'DOWN' : dir === 'DOWN' ? 'UP' : null;
      if (other && this._hasWorkAhead(floor, other)) {
        this.direction = other;
        this._setState(other === 'UP' ? 'MOVING_UP' : 'MOVING_DOWN');
        return;
      }
      if (!other) {
        const upWork = this._hasWorkAhead(floor, 'UP');
        const downWork = this._hasWorkAhead(floor, 'DOWN');
        if (upWork) {
          this.direction = 'UP';
          this._setState('MOVING_UP');
          return;
        }
        if (downWork) {
          this.direction = 'DOWN';
          this._setState('MOVING_DOWN');
          return;
        }
      }
      this.direction = null;
      this._setState('IDLE');
    }

    _advanceMovement(dt) {
      let remaining = this.moveSpeed * dt;
      while (remaining > EPS) {
        if (this.state !== 'MOVING_UP' && this.state !== 'MOVING_DOWN') break;
        const dir = this.state === 'MOVING_UP' ? 'UP' : 'DOWN';
        if (this.direction !== dir) this.direction = dir;

        const nextFloor =
          dir === 'UP'
            ? Math.floor(this.position + EPS) + 1
            : Math.ceil(this.position - EPS) - 1;
        if (nextFloor < 1 || nextFloor > this.floors) {
          throw new Error(`${this.id} 梯越过楼层边界：position=${this.position}, dir=${dir}`);
        }
        const dist = Math.abs(nextFloor - this.position);
        if (remaining + EPS >= dist) {
          this.position = nextFloor;
          this.currentFloor = nextFloor;
          this.floorsTraveled += 1;
          remaining -= dist;
          this._onArriveAtFloor(nextFloor, dir);
        } else {
          this.position += dir === 'UP' ? remaining : -remaining;
          remaining = 0;
        }
      }
    }

    /** 推进 dt 模拟秒。 */
    step(dt) {
      if (!Number.isFinite(dt) || dt < 0) {
        throw new RangeError(`步进时间非法：${dt}`);
      }
      if (this.state === 'IDLE') {
        this._planFromIdle();
        if (this.state === 'IDLE') return;
      }
      if (dt === 0) return;

      switch (this.state) {
        case 'MOVING_UP':
        case 'MOVING_DOWN':
          this._advanceMovement(dt);
          break;
        case 'DOOR_OPENING':
          this.timer += dt;
          this.doorProgress = Math.min(1, this.timer / this.doorOpeningTime);
          if (this.timer >= this.doorOpeningTime) {
            this.doorProgress = 1;
            this.timer = 0;
            this._setState('DOOR_OPEN');
            this._handleDoorOpen();
          }
          break;
        case 'DOOR_OPEN':
          this.doorProgress = 1;
          this.timer += dt;
          if (this.timer >= this.doorOpenTime) {
            this.timer = 0;
            this._setState('DOOR_CLOSING');
          }
          break;
        case 'DOOR_CLOSING':
          this.timer += dt;
          this.doorProgress = Math.max(0, 1 - this.timer / this.doorClosingTime);
          if (this.timer >= this.doorClosingTime) {
            this.doorProgress = 0;
            this.timer = 0;
            this._finishClosing();
          }
          break;
        default:
          break;
      }
    }

    /** 目标队列（合并内部目标、手动目标与已指派外呼），按 LOOK 服务顺序排序。 */
    getTargets() {
      const map = new Map();
      const ensure = (floor) => {
        let item = map.get(floor);
        if (!item) {
          item = { floor, internal: false, manual: false, hallUp: false, hallDown: false };
          map.set(floor, item);
        }
        return item;
      };
      for (const p of this.passengers) ensure(p.dest).internal = true;
      for (const f of this.manualTargets) ensure(f).manual = true;
      for (const c of this.assignedCalls.values()) {
        const item = ensure(c.floor);
        if (c.direction === 'UP') item.hallUp = true;
        else item.hallDown = true;
      }
      const arr = Array.from(map.values());
      const cur = this.currentFloor;
      const goingUp = this.direction !== 'DOWN';
      arr.sort((a, b) => {
        if (goingUp) {
          const ga = a.floor >= cur ? 0 : 1;
          const gb = b.floor >= cur ? 0 : 1;
          if (ga !== gb) return ga - gb;
          return ga === 0 ? a.floor - b.floor : b.floor - a.floor;
        }
        const ga = a.floor <= cur ? 0 : 1;
        const gb = b.floor <= cur ? 0 : 1;
        if (ga !== gb) return ga - gb;
        return ga === 0 ? b.floor - a.floor : a.floor - b.floor;
      });
      return arr;
    }
  }

  /* =========================================================================
   * ElevatorSimulation：多梯调度中心 + 外呼/乘客/指标/日志/客流
   * ========================================================================= */
  class ElevatorSimulation {
    constructor(options = {}) {
      this.floors = options.floors ?? DEFAULTS.floors;
      this.capacity = options.capacity ?? DEFAULTS.capacity;
      this.moveSpeed = options.moveSpeed ?? DEFAULTS.moveSpeed;
      this.doorOpeningTime = options.doorOpeningTime ?? DEFAULTS.doorOpeningTime;
      this.doorOpenTime = options.doorOpenTime ?? DEFAULTS.doorOpenTime;
      this.doorClosingTime = options.doorClosingTime ?? DEFAULTS.doorClosingTime;
      this.maxWaiting = options.maxWaiting ?? DEFAULTS.maxWaiting;
      this.maxLogs = options.maxLogs ?? DEFAULTS.maxLogs;
      this.maxSubstep = options.maxSubstep ?? DEFAULTS.maxSubstep;
      this.speed = options.speed ?? DEFAULTS.speed;
      if (!Number.isFinite(this.speed) || this.speed <= 0) {
        throw new RangeError(`倍速非法：${this.speed}`);
      }
      this.trafficMode = options.trafficMode ?? DEFAULTS.trafficMode;
      if (!TRAFFIC_MODES.includes(this.trafficMode)) {
        throw new RangeError(`客流模式非法：${this.trafficMode}`);
      }
      this.rng = typeof options.rng === 'function' ? options.rng : createRng(options.seed);

      this.elevatorIds = options.elevatorIds ? options.elevatorIds.map(String) : [...DEFAULTS.elevatorIds];
      if (this.elevatorIds.length === 0) throw new RangeError('至少需要一部电梯');
      let starts;
      if (options.startFloors) {
        starts = options.startFloors.slice();
        if (starts.length !== this.elevatorIds.length) {
          throw new RangeError('startFloors 数量必须与 elevatorIds 一致');
        }
      } else if (
        options.elevatorIds &&
        options.elevatorIds.length === DEFAULTS.elevatorIds.length
      ) {
        starts = options.elevatorIds.map((_, i) => DEFAULTS.startFloors[i] ?? 1);
      } else if (options.elevatorIds) {
        starts = this.elevatorIds.map(() => 1);
      } else {
        starts = [...DEFAULTS.startFloors];
      }
      this.startFloors = starts;

      this._initState();
      this._log('system', `模拟启动：${this.elevators.length} 部电梯待机（${this.floors}F · 限载 ${this.capacity} 人）`);
    }

    _initState() {
      this.time = 0;
      this.nextPassengerId = 1;
      this.nextLogId = 1;
      this.calls = new Map();
      this.logs = [];
      this.stats = { generated: 0, boarded: 0, delivered: 0, totalWait: 0 };
      this.elevators = this.elevatorIds.map(
        (id, i) =>
          new Elevator(id, {
            floors: this.floors,
            capacity: this.capacity,
            moveSpeed: this.moveSpeed,
            doorOpeningTime: this.doorOpeningTime,
            doorOpenTime: this.doorOpenTime,
            doorClosingTime: this.doorClosingTime,
            startFloor: this.startFloors[i],
            onEvent: (evt) => this._handleElevatorEvent(evt),
          })
      );
      this.elevatorMap = new Map(this.elevators.map((e) => [e.id, e]));
      this.spawnTimer = 0;
      this._resetSpawnTimer();
    }

    /** 重置模拟。默认保留当前倍速与客流模式，可传参覆盖；参数先完整校验，避免部分生效。 */
    reset(options = {}) {
      let nextSpeed = this.speed;
      let nextTrafficMode = this.trafficMode;
      if (options.speed !== undefined) {
        if (!Number.isFinite(options.speed) || options.speed <= 0) {
          throw new RangeError(`倍速非法：${options.speed}`);
        }
        nextSpeed = options.speed;
      }
      if (options.trafficMode !== undefined) {
        if (!TRAFFIC_MODES.includes(options.trafficMode)) {
          throw new RangeError(`客流模式非法：${options.trafficMode}`);
        }
        nextTrafficMode = options.trafficMode;
      }
      this.speed = nextSpeed;
      this.trafficMode = nextTrafficMode;
      if (options.seed !== undefined) {
        this.rng = createRng(options.seed);
      }
      this._initState();
      this._log('system', '模拟已重置：外呼、乘客与统计清零');
      return this;
    }

    _callKey(floor, direction) {
      return `${floor}:${direction}`;
    }

    _log(type, message, meta = {}) {
      const entry = { ...meta, id: this.nextLogId++, time: this.time, type, message };
      this.logs.push(entry);
      if (this.logs.length > this.maxLogs) {
        this.logs.splice(0, this.logs.length - this.maxLogs);
      }
      return entry;
    }

    getElevator(id) {
      return this.elevatorMap.get(id) || null;
    }

    get waitingCount() {
      let n = 0;
      for (const call of this.calls.values()) n += call.passengers.length;
      return n;
    }

    get averageWait() {
      return this.stats.boarded > 0 ? this.stats.totalWait / this.stats.boarded : 0;
    }

    get totalFloorsTraveled() {
      let total = 0;
      for (const e of this.elevators) total += e.floorsTraveled;
      return total;
    }

    _handleElevatorEvent(evt) {
      if (!evt) return;
      if (evt.type === 'doorOpen') {
        this._handleDoorOpen(evt.elevator, evt.floor, evt.direction, evt.alighted);
      }
    }

    _handleDoorOpen(e, floor, direction, alighted) {
      if (alighted && alighted.length > 0) {
        this.stats.delivered += alighted.length;
        this._log(
          'deliver',
          `${e.id} 梯 ${floor}F 送达 ${alighted.length} 人（累计 ${this.stats.delivered} 人）`,
          { elevatorId: e.id, floor, count: alighted.length }
        );
      }

      // 先释放由于下客而重新出现的运力，再处理本层上客
      this._dispatchPendingCalls();

      const key = this._callKey(floor, direction);
      const call = this.calls.get(key);
      let boarded = 0;
      let remaining = 0;

      if (call && call.assignedTo === e.id && e.load < e.capacity) {
        const space = e.capacity - e.load;
        const taken = call.passengers.splice(0, space);
        const now = this.time;
        for (const p of taken) {
          this.stats.boarded += 1;
          this.stats.totalWait += Math.max(0, now - p.createdAt);
          e.passengers.push({
            id: p.id,
            origin: p.origin,
            dest: p.dest,
            direction: p.direction,
            createdAt: p.createdAt,
            boardedAt: now,
          });
        }
        boarded = taken.length;
        remaining = call.passengers.length;
        if (remaining === 0) {
          this.calls.delete(key);
          e.assignedCalls.delete(key);
        } else {
          // 电梯已满载，剩余同向外呼保留并重新调度
          e.assignedCalls.delete(key);
          if (call.assignedTo === e.id) call.assignedTo = null;
          call.noElevatorLogged = false;
          call.overloadCount = (call.overloadCount || 0) + 1;
          this._log(
            'overload',
            `${e.id} 梯满载 ${e.load}/${e.capacity}，跳过 ${floor}F ${arrowOf(direction)}，${remaining} 人外呼保留待重新调度`,
            { elevatorId: e.id, floor, direction, key, remaining }
          );
        }
      }

      if (boarded > 0) {
        this._log(
          'pickup',
          `${e.id} 梯 ${floor}F 接走 ${boarded} 人${remaining > 0 ? `，余 ${remaining} 人候梯` : ''}`,
          { elevatorId: e.id, floor, direction, count: boarded, remaining }
        );
      }

      if (e.isFull) {
        this._releaseAllCalls(e);
      }

      this._dispatchPendingCalls();
    }

    /** 满载：释放该梯所有尚未接客的外呼，保留外呼请求等待其他电梯。 */
    _releaseAllCalls(e) {
      if (e.assignedCalls.size === 0) return;
      const calls = Array.from(e.assignedCalls.values());
      for (const call of calls) {
        e.assignedCalls.delete(call.key);
        if (call.assignedTo === e.id) call.assignedTo = null;
        if (!this.calls.has(call.key)) continue;
        call.noElevatorLogged = false;
        call.overloadCount = (call.overloadCount || 0) + 1;
        this._log(
          'overload',
          `${e.id} 梯满载 ${e.load}/${e.capacity}，跳过 ${call.floor}F ${arrowOf(call.direction)}，外呼保留待重新调度`,
          { elevatorId: e.id, floor: call.floor, direction: call.direction, key: call.key }
        );
      }
    }

    /** 综合评估距离、运行方向、负载与队列，估算指派给某电梯的代价。 */
    _estimateCost(e, call) {
      const distance = Math.abs(e.position - call.floor);
      if (e.load >= e.capacity) {
        return {
          cost: Infinity,
          distance,
          dirPenalty: Infinity,
          loadPenalty: e.load * 1.5,
          pendingPenalty: e.assignedCalls.size * 1.2,
          doorPenalty: 0,
        };
      }
      let dirPenalty = 0;
      const dir = e.direction;
      if (dir) {
        if (dir === call.direction) {
          // 运行中的电梯恰好位于该整数层并正在驶离时，同层新外呼已错过，需高代价；
          // 开门阶段（开门中/开门/关门中）的同层外呼可在关门后重新开门接客。
          let onTheWay;
          if (e.state === 'MOVING_UP' || e.state === 'MOVING_DOWN') {
            onTheWay =
              dir === 'UP' ? e.position < call.floor - EPS : e.position > call.floor + EPS;
          } else {
            onTheWay =
              dir === 'UP' ? e.position <= call.floor + EPS : e.position >= call.floor - EPS;
          }
          dirPenalty = onTheWay ? 0 : 10;
        } else {
          dirPenalty = 6 + distance * 0.5;
        }
      }
      const loadPenalty = e.load * 1.5;
      const pendingPenalty = e.assignedCalls.size * 1.2 + e.manualTargets.size * 0.4;
      const doorPenalty = e.isDoorBusy ? 0.8 : 0;
      return {
        cost: distance + dirPenalty + loadPenalty + pendingPenalty + doorPenalty,
        distance,
        dirPenalty,
        loadPenalty,
        pendingPenalty,
        doorPenalty,
      };
    }

    /** 仅将未指派的外呼指派给代价最小且未满载的一部电梯。 */
    _dispatchPendingCalls() {
      // 满载电梯不得继续占用任何外呼
      for (const e of this.elevators) {
        if (e.isFull && e.assignedCalls.size > 0) this._releaseAllCalls(e);
      }

      for (const call of this.calls.values()) {
        if (call.passengers.length === 0) continue;
        if (call.assignedTo) {
          const assigned = this.elevatorMap.get(call.assignedTo);
          if (
            assigned &&
            !assigned.isFull &&
            assigned.assignedCalls.has(call.key) &&
            this.calls.has(call.key)
          ) {
            continue;
          }
          if (assigned) assigned.assignedCalls.delete(call.key);
          call.assignedTo = null;
        }

        let best = null;
        let bestEstimate = null;
        for (const e of this.elevators) {
          const est = this._estimateCost(e, call);
          if (!Number.isFinite(est.cost)) continue;
          if (!best || est.cost < bestEstimate.cost - EPS) {
            best = e;
            bestEstimate = est;
          }
        }

        if (best) {
          call.assignedTo = best.id;
          call.dispatchCount = (call.dispatchCount || 0) + 1;
          call.noElevatorLogged = false;
          best.assignedCalls.set(call.key, call);
          const arrow = arrowOf(call.direction);
          this._log(
            'dispatch',
            `调度中心指派 ${best.id} 梯响应 ${call.floor}F ${arrow}（综合代价 ${bestEstimate.cost.toFixed(2)}：距离 ${bestEstimate.distance.toFixed(2)} / 方向 ${bestEstimate.dirPenalty.toFixed(2)} / 负载 ${bestEstimate.loadPenalty.toFixed(2)}）`,
            {
              elevatorId: best.id,
              floor: call.floor,
              direction: call.direction,
              key: call.key,
              cost: bestEstimate.cost,
              breakdown: bestEstimate,
            }
          );
        } else if (!call.noElevatorLogged) {
          call.noElevatorLogged = true;
          this._log(
            'overload',
            `暂无可用非满载电梯，${call.floor}F ${arrowOf(call.direction)} 外呼保留候梯`,
            { floor: call.floor, direction: call.direction, key: call.key }
          );
        }
      }

      // 指派后立即让 IDLE 电梯做出发/开门决策，保证状态与方向即时可见
      for (const e of this.elevators) {
        if (e.state === 'IDLE') e.step(0);
      }
    }

    _isValidDest(floor, direction, dest) {
      if (!Number.isInteger(dest) || dest < 1 || dest > this.floors) return false;
      if (dest === floor) return false;
      if (direction === 'UP') return dest > floor;
      return dest < floor;
    }

    _randomDest(floor, direction) {
      if (direction === 'UP') {
        return floor + 1 + Math.floor(this.rng() * (this.floors - floor));
      }
      return 1 + Math.floor(this.rng() * (floor - 1));
    }

    /**
     * 产生一个外呼（可包含多名同层同向乘客）。
     * options: { count?: number, dest?: number, dests?: number[], kind?: 'manual'|'traffic' }
     * 顶层无上行、底层无下行；非法请求返回 null。
     */
    requestHallCall(floor, direction, options = {}) {
      if (!Number.isInteger(floor) || floor < 1 || floor > this.floors) return null;
      if (direction !== 'UP' && direction !== 'DOWN') return null;
      if (direction === 'UP' && floor === this.floors) return null;
      if (direction === 'DOWN' && floor === 1) return null;

      let destList;
      if (Array.isArray(options.dests)) {
        if (options.dests.length === 0) return null;
        destList = options.dests.map(Number);
        if (destList.some((d) => !this._isValidDest(floor, direction, d))) return null;
      } else if (options.dest !== undefined && options.dest !== null) {
        const dest = Number(options.dest);
        if (!this._isValidDest(floor, direction, dest)) return null;
        const countRaw = options.count ?? 1;
        const count = Math.max(1, Math.floor(Number(countRaw) || 1));
        destList = new Array(count).fill(dest);
      } else {
        const countRaw = options.count ?? 1;
        const count = Math.max(1, Math.floor(Number(countRaw) || 1));
        destList = [];
        for (let i = 0; i < count; i++) destList.push(this._randomDest(floor, direction));
      }

      const kind = options.kind || 'manual';
      const key = this._callKey(floor, direction);
      let call = this.calls.get(key);
      const created = !call;
      if (!call) {
        call = {
          key,
          floor,
          direction,
          passengers: [],
          assignedTo: null,
          createdAt: this.time,
          dispatchCount: 0,
          overloadCount: 0,
          noElevatorLogged: false,
          kind,
        };
        this.calls.set(key, call);
      }

      for (const dest of destList) {
        call.passengers.push({
          id: this.nextPassengerId++,
          origin: floor,
          dest,
          direction,
          createdAt: this.time,
          kind,
        });
        this.stats.generated += 1;
      }

      const arrow = arrowOf(direction);
      if (created) {
        this._log(
          'call',
          `新外呼 ${floor}F ${arrow}：${destList.length} 人候梯（前往 ${destList.map((d) => `${d}F`).join('、')}）`,
          {
            floor,
            direction,
            count: destList.length,
            destinations: destList.slice(),
            kind,
          }
        );
      } else if (kind === 'manual') {
        this._log(
          'call',
          `追加外呼 ${floor}F ${arrow}：+${destList.length} 人（共 ${call.passengers.length} 人候梯）`,
          { floor, direction, count: destList.length, kind }
        );
      }

      this._dispatchPendingCalls();
      return call;
    }

    /** 手动内部选层（通过轿厢面板选择楼层）。 */
    addManualTarget(elevatorId, floor) {
      const e = this.elevatorMap.get(elevatorId);
      if (!e) return false;
      if (!Number.isInteger(floor) || floor < 1 || floor > this.floors) return false;
      const ok = e.addManualTarget(floor);
      if (ok) {
        this._log('manual', `${e.id} 梯内部选层：${floor}F`, { elevatorId: e.id, floor });
        if (e.state === 'IDLE') e.step(0);
      }
      return ok;
    }

    setSpeed(multiplier) {
      if (!Number.isFinite(multiplier) || multiplier <= 0) return false;
      this.speed = multiplier;
      return true;
    }

    setTrafficMode(mode) {
      if (!TRAFFIC_MODES.includes(mode)) return false;
      if (this.trafficMode !== mode) {
        this.trafficMode = mode;
        this._resetSpawnTimer();
        this._log('mode', `切换客流模式：${TRAFFIC_MODE_LABELS[mode]}`, { mode });
      }
      return true;
    }

    _resetSpawnTimer() {
      this.spawnTimer = this.trafficMode === 'manual' ? 0 : 0.4;
    }

    _nextSpawnInterval() {
      const r = this.rng;
      if (this.trafficMode === 'random') return 2.0 + r() * 1.4;
      if (this.trafficMode === 'morning') return 2.0 + r() * 1.0;
      if (this.trafficMode === 'evening') return 1.7 + r() * 0.8;
      return 1;
    }

    _updateTraffic(dt) {
      if (this.trafficMode === 'manual') return;
      this.spawnTimer -= dt;
      if (this.spawnTimer > 0) return;
      this.spawnTimer = this._nextSpawnInterval();
      if (this.waitingCount >= this.maxWaiting) return;
      this._spawnTrafficEvent(this.trafficMode);
    }

    /** 客流生成：random / morning / evening。返回本次产生的外呼（若被上限拦截则为 null）。 */
    _spawnTrafficEvent(mode = this.trafficMode) {
      const r = this.rng;
      if (mode === 'random') {
        const count = r() < 0.25 ? 2 : 1;
        const floor = 1 + Math.floor(r() * this.floors);
        let direction;
        if (floor === 1) direction = 'UP';
        else if (floor === this.floors) direction = 'DOWN';
        else direction = r() < 0.5 ? 'UP' : 'DOWN';
        return this.requestHallCall(floor, direction, { count, kind: 'traffic' });
      }
      if (mode === 'morning') {
        const count = r() < 0.5 ? 2 : 1;
        const minDest = Math.max(2, Math.floor(this.floors * 0.34));
        const span = this.floors - minDest + 1;
        const dests = [];
        for (let i = 0; i < count; i++) {
          const t = Math.pow(r(), 0.65);
          dests.push(Math.min(this.floors, minDest + Math.floor(t * span)));
        }
        return this.requestHallCall(1, 'UP', { dests, kind: 'traffic' });
      }
      if (mode === 'evening') {
        const count = r() < 0.5 ? 2 : 1;
        const minFloor = Math.max(2, Math.floor(this.floors * 0.34));
        const span = this.floors - minFloor + 1;
        const floor = Math.min(
          this.floors,
          minFloor + Math.floor(Math.pow(r(), 0.75) * span)
        );
        return this.requestHallCall(floor, 'DOWN', { dest: 1, count, kind: 'traffic' });
      }
      return null;
    }

    step(realDt) {
      if (!Number.isFinite(realDt) || realDt < 0) {
        throw new RangeError(`步进时间非法：${realDt}`);
      }
      if (realDt === 0) return this;
      let remaining = realDt * this.speed;
      let guard = 0;
      while (remaining > EPS) {
        const dt = Math.min(this.maxSubstep, remaining);
        this._substep(dt);
        remaining -= dt;
        guard += 1;
        if (guard > 500000) throw new Error('模拟步进超出安全上限');
      }
      return this;
    }

    _substep(dt) {
      this.time += dt;
      this._updateTraffic(dt);
      for (const e of this.elevators) {
        e.step(dt);
      }
      this._dispatchPendingCalls();
    }

    /** 便于 UI 与测试读取的完整快照（logs 为最新在前）。 */
    getSnapshot() {
      const floors = [];
      for (let f = 1; f <= this.floors; f++) {
        const up = this.calls.get(this._callKey(f, 'UP'));
        const down = this.calls.get(this._callKey(f, 'DOWN'));
        const pack = (call) =>
          call
            ? call.passengers.map((p) => ({
                id: p.id,
                origin: p.origin,
                dest: p.dest,
                direction: p.direction,
                createdAt: p.createdAt,
                kind: p.kind,
              }))
            : [];
        floors.push({
          floor: f,
          up: pack(up),
          down: pack(down),
          upAssignedTo: up ? up.assignedTo : null,
          downAssignedTo: down ? down.assignedTo : null,
        });
      }

      return {
        time: this.time,
        speed: this.speed,
        trafficMode: this.trafficMode,
        floors: this.floors,
        capacity: this.capacity,
        metrics: {
          generated: this.stats.generated,
          boarded: this.stats.boarded,
          delivered: this.stats.delivered,
          averageWait: this.averageWait,
          totalFloors: this.totalFloorsTraveled,
          waiting: this.waitingCount,
          time: this.time,
        },
        elevators: this.elevators.map((e) => ({
          id: e.id,
          state: e.state,
          stateLabel: STATE_LABELS[e.state] || e.state,
          direction: e.direction,
          currentFloor: e.currentFloor,
          position: e.position,
          load: e.load,
          capacity: e.capacity,
          doorProgress: e.doorProgress,
          floorsTraveled: e.floorsTraveled,
          passengers: e.passengers.map((p) => ({
            id: p.id,
            origin: p.origin,
            dest: p.dest,
            direction: p.direction,
            boardedAt: p.boardedAt,
          })),
          targets: e.getTargets(),
        })),
        floorData: floors,
        logs: this.logs.slice().reverse(),
      };
    }
  }

  return {
    DEFAULTS,
    DIRECTIONS,
    TRAFFIC_MODES,
    TRAFFIC_MODE_LABELS,
    STATE_LABELS,
    VALID_TRANSITIONS,
    createRng,
    arrowOf,
    Elevator,
    ElevatorSimulation,
  };
});
