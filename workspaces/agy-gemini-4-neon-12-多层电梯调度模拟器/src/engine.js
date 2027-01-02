/* ============================================================================
 * 智慧大厦多层多电梯调度模拟器 — 核心状态机与多梯 LOOK 协同调度引擎
 * ============================================================================ */
(function (global) {
  'use strict';

  const Sim = global.ElevatorSim;
  const CONFIG = Sim.CONFIG;
  const STATES = Sim.ELEVATOR_STATES;
  const DIRS = Sim.DIRECTIONS;
  const SCENARIOS = Sim.SCENARIOS;
  const LOG_TYPES = Sim.LOG_TYPES;
  const hallKey = Sim.hallKey;

  const ALLOWED_TRANSITIONS = Object.freeze({
    [STATES.IDLE]:         [STATES.MOVING_UP, STATES.MOVING_DOWN, STATES.DOOR_OPENING],
    [STATES.MOVING_UP]:    [STATES.DOOR_OPENING, STATES.IDLE],
    [STATES.MOVING_DOWN]:  [STATES.DOOR_OPENING, STATES.IDLE],
    [STATES.DOOR_OPENING]: [STATES.DOOR_OPEN],
    [STATES.DOOR_OPEN]:    [STATES.DOOR_CLOSING],
    [STATES.DOOR_CLOSING]: [STATES.DOOR_OPENING, STATES.MOVING_UP, STATES.MOVING_DOWN, STATES.IDLE]
  });

  function createSeededRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class SimulatorEngine {
    constructor(options) {
      const opts = options || {};
      this._initialFloors = Object.assign({}, CONFIG.DEFAULT_INITIAL_FLOORS, opts.initialFloors || {});
      this._rng = typeof opts.rng === 'function'
        ? opts.rng
        : (typeof opts.seed === 'number' ? createSeededRng(opts.seed) : Math.random);
      this._onTransition = typeof opts.onTransition === 'function' ? opts.onTransition : null;
      this._recordHistory = Boolean(opts.recordHistory);

      this.reset();
    }

    reset() {
      this.simTime = 0;
      this.speed = 1;
      this.paused = false;
      this.scenario = SCENARIOS.MANUAL.id;
      this._nextPassengerId = 1;
      this._nextLogId = 1;
      this._spawnCountdown = 0;
      this._accumulator = 0;

      this.hallCalls = {}; // key "floor:dir" -> { key, floor, dir, assignedElevatorId, createdAt }
      this.waitingByFloor = {};
      for (let f = CONFIG.MIN_FLOOR; f <= CONFIG.MAX_FLOOR; f++) {
        this.waitingByFloor[f] = [];
      }

      this.elevators = CONFIG.ELEVATOR_IDS.map((id) => {
        const startFloor = this._clampFloor(this._initialFloors[id] || CONFIG.MIN_FLOOR);
        return {
          id: id,
          currentFloor: startFloor,
          state: STATES.IDLE,
          direction: DIRS.IDLE,
          doorProgress: 0,
          doorTimer: 0,
          doorServiceDir: null,
          doorHandledExchange: false,
          passengers: [],
          carCalls: new Set(),
          assignedHallCalls: [], // Array of { key, floor, dir }
          floorsTraveled: 0,
          servedCount: 0,
          stateHistory: this._recordHistory ? [STATES.IDLE] : null
        };
      });

      this.metrics = {
        spawnedCount: 0,
        boardedCount: 0,
        deliveredCount: 0,
        totalWaitTime: 0,
        totalFloorsTraveled: 0,
        overloadSkipCount: 0,
        overloadRedispatchCount: 0
      };

      this.logs = [];
      this._addLog(LOG_TYPES.SYSTEM, '调度中心初始化完成（12F · 3梯 A/B/C · LOOK 协同算法就绪）');
    }

    _clampFloor(floor) {
      const n = Math.round(Number(floor) || CONFIG.MIN_FLOOR);
      if (n < CONFIG.MIN_FLOOR) return CONFIG.MIN_FLOOR;
      if (n > CONFIG.MAX_FLOOR) return CONFIG.MAX_FLOOR;
      return n;
    }

    _randInt(min, max) {
      return min + Math.floor(this._rng() * (max - min + 1));
    }

    _randRange(min, max) {
      return min + this._rng() * (max - min);
    }

    getElevator(id) {
      for (let i = 0; i < this.elevators.length; i++) {
        if (this.elevators[i].id === id) return this.elevators[i];
      }
      return null;
    }

    _addLog(type, message, meta) {
      const entry = {
        id: this._nextLogId++,
        time: this.simTime,
        type: type,
        message: message,
        meta: meta || null
      };
      this.logs.unshift(entry);
      if (this.logs.length > CONFIG.MAX_LOG_ENTRIES) {
        this.logs.length = CONFIG.MAX_LOG_ENTRIES;
      }
      return entry;
    }

    _transitionState(elev, nextState) {
      const prevState = elev.state;
      if (prevState === nextState) return;

      const allowed = ALLOWED_TRANSITIONS[prevState] || [];
      if (allowed.indexOf(nextState) === -1) {
        throw new Error(
          'Illegal elevator state transition for ' + elev.id + ': ' + prevState + ' -> ' + nextState
        );
      }

      elev.state = nextState;
      if (elev.stateHistory) {
        elev.stateHistory.push(nextState);
      }
      if (this._onTransition) {
        this._onTransition(elev.id, prevState, nextState, elev.currentFloor, this.simTime);
      }

      if (nextState === STATES.DOOR_OPENING) {
        elev.doorHandledExchange = false;
      } else if (nextState === STATES.DOOR_OPEN) {
        elev.doorProgress = 1;
        elev.doorTimer = 0;
      } else if (nextState === STATES.DOOR_CLOSING) {
        elev.doorTimer = 0;
      } else if (nextState === STATES.IDLE) {
        elev.direction = DIRS.IDLE;
        elev.doorServiceDir = null;
        elev.doorProgress = 0;
        elev.doorTimer = 0;
      }
    }

    // ------------------------------------------------------------------------
    // Public Controls & External API
    // ------------------------------------------------------------------------

    setSpeed(speed) {
      const s = Number(speed);
      if (CONFIG.SPEED_OPTIONS.indexOf(s) === -1) return false;
      if (this.speed !== s) {
        this.speed = s;
        this._addLog(LOG_TYPES.SYSTEM, '仿真倍速切换为 ' + s + 'x');
      }
      return true;
    }

    setPaused(paused) {
      this.paused = Boolean(paused);
    }

    togglePause() {
      this.paused = !this.paused;
      return this.paused;
    }

    setScenario(scenarioId) {
      if (!SCENARIOS[scenarioId]) return false;
      if (this.scenario === scenarioId) return true;
      this.scenario = scenarioId;
      const meta = SCENARIOS[scenarioId];
      this._addLog(LOG_TYPES.SYSTEM, '切换客流场景：' + meta.label + '（' + meta.desc + '）');

      if (scenarioId === SCENARIOS.MANUAL.id) {
        this._spawnCountdown = 0;
      } else if (scenarioId === SCENARIOS.MORNING.id || scenarioId === SCENARIOS.EVENING.id) {
        // 压力测试立即生成首批客流，提供即时反馈
        this._spawnScenarioPassenger();
        this._spawnScenarioPassenger();
        this._spawnCountdown = this._randRange(0.45, 0.9);
      } else {
        this._spawnScenarioPassenger();
        this._spawnCountdown = this._randRange(1.4, 2.4);
      }
      return true;
    }

    /**
     * 手动或自动按下某层外呼按钮（可同时生成乘客或仅登记外呼）
     */
    pressHallButton(floor, dir, options) {
      const opts = options || {};
      const f = Number(floor);
      if (!Number.isInteger(f) || f < CONFIG.MIN_FLOOR || f > CONFIG.MAX_FLOOR) {
        return null;
      }
      if (dir !== DIRS.UP && dir !== DIRS.DOWN) return null;
      // 顶层无上行，底层无下行
      if (f === CONFIG.MAX_FLOOR && dir === DIRS.UP) return null;
      if (f === CONFIG.MIN_FLOOR && dir === DIRS.DOWN) return null;

      let passenger = null;
      if (!opts.noPassenger) {
        let dest = opts.destFloor;
        if (typeof dest !== 'number' || !Number.isInteger(dest)) {
          dest = dir === DIRS.UP
            ? this._randInt(f + 1, CONFIG.MAX_FLOOR)
            : this._randInt(CONFIG.MIN_FLOOR, f - 1);
        }
        // 校验目的地与方向一致
        if (dir === DIRS.UP && (dest <= f || dest > CONFIG.MAX_FLOOR)) {
          dest = Math.min(CONFIG.MAX_FLOOR, f + 1);
        } else if (dir === DIRS.DOWN && (dest >= f || dest < CONFIG.MIN_FLOOR)) {
          dest = Math.max(CONFIG.MIN_FLOOR, f - 1);
        }
        passenger = this._createWaitingPassenger(f, dest, dir);
      }

      const key = hallKey(f, dir);
      let call = this.hallCalls[key];
      let newlyCreated = false;

      if (!call) {
        call = {
          key: key,
          floor: f,
          dir: dir,
          assignedElevatorId: null,
          createdAt: this.simTime
        };
        this.hallCalls[key] = call;
        newlyCreated = true;
      }

      // 如果外呼刚创建或尚无有效指派，立即派单
      if (newlyCreated || !call.assignedElevatorId) {
        this._dispatchHallCall(call);
      } else {
        // 如果已指派电梯正在本层关门且未满载且同向，触发重新开门接新到的乘客
        const assignedElev = this.getElevator(call.assignedElevatorId);
        if (
          assignedElev &&
          Math.abs(assignedElev.currentFloor - f) < 1e-4 &&
          assignedElev.passengers.length < CONFIG.MAX_CAPACITY
        ) {
          if (assignedElev.state === STATES.DOOR_OPEN) {
            this._boardWaitingAtFloor(assignedElev, f, dir);
          } else if (
            assignedElev.state === STATES.DOOR_CLOSING &&
            (assignedElev.doorServiceDir === dir || assignedElev.doorServiceDir === null)
          ) {
            assignedElev.doorServiceDir = dir;
            this._transitionState(assignedElev, STATES.DOOR_OPENING);
          }
        }
      }

      return {
        passenger: passenger,
        hallCall: call,
        assignedElevatorId: call.assignedElevatorId
      };
    }

    /**
     * 登记指定电梯轿厢内部选层（内呼）
     */
    pressCarButton(elevatorId, floor) {
      const elev = this.getElevator(elevatorId);
      const f = Number(floor);
      if (!elev || !Number.isInteger(f) || f < CONFIG.MIN_FLOOR || f > CONFIG.MAX_FLOOR) {
        return false;
      }

      const atTargetFloor = Math.abs(elev.currentFloor - f) < 1e-4;

      if (atTargetFloor && elev.state === STATES.DOOR_OPEN) {
        return false;
      }

      if (atTargetFloor && (elev.state === STATES.IDLE || elev.state === STATES.DOOR_CLOSING)) {
        elev.currentFloor = f;
        this._addLog(LOG_TYPES.CAR_CALL, '电梯 ' + elev.id + ' 内部选层 ' + f + 'F（本层开门）');
        this._transitionState(elev, STATES.DOOR_OPENING);
        return true;
      }

      if (!elev.carCalls.has(f)) {
        elev.carCalls.add(f);
        this._addLog(LOG_TYPES.CAR_CALL, '电梯 ' + elev.id + ' 新增内部目标 ' + f + 'F');
      }

      if (elev.state === STATES.IDLE) {
        this._decideNextAction(elev);
      }
      return true;
    }

    _createWaitingPassenger(originFloor, destFloor, dir) {
      const p = {
        id: this._nextPassengerId++,
        originFloor: originFloor,
        destFloor: destFloor,
        dir: dir,
        spawnTime: this.simTime,
        boardTime: null,
        alightTime: null
      };
      this.waitingByFloor[originFloor].push(p);
      this.metrics.spawnedCount++;
      return p;
    }

    // ------------------------------------------------------------------------
    // Multi-Elevator Coordinated Dispatch (多梯协同派单)
    // ------------------------------------------------------------------------

    _isElevatorFull(elev) {
      return elev.passengers.length >= CONFIG.MAX_CAPACITY;
    }

    _getActiveTargetFloors(elev) {
      const floors = [];
      elev.carCalls.forEach((f) => floors.push(f));
      if (!this._isElevatorFull(elev)) {
        for (let i = 0; i < elev.assignedHallCalls.length; i++) {
          floors.push(elev.assignedHallCalls[i].floor);
        }
      }
      return floors;
    }

    _hasTargetAbove(elev, floor) {
      for (const f of elev.carCalls) {
        if (f > floor) return true;
      }
      if (!this._isElevatorFull(elev)) {
        for (let i = 0; i < elev.assignedHallCalls.length; i++) {
          if (elev.assignedHallCalls[i].floor > floor) return true;
        }
      }
      return false;
    }

    _hasTargetBelow(elev, floor) {
      for (const f of elev.carCalls) {
        if (f < floor) return true;
      }
      if (!this._isElevatorFull(elev)) {
        for (let i = 0; i < elev.assignedHallCalls.length; i++) {
          if (elev.assignedHallCalls[i].floor < floor) return true;
        }
      }
      return false;
    }

    _countUniqueStopsBetween(elev, lowFloor, highFloor) {
      const set = new Set();
      elev.carCalls.forEach((f) => {
        if (f > lowFloor && f < highFloor) set.add(f);
      });
      for (let i = 0; i < elev.assignedHallCalls.length; i++) {
        const f = elev.assignedHallCalls[i].floor;
        if (f > lowFloor && f < highFloor) set.add(f);
      }
      return set.size;
    }

    /**
     * 评估单部电梯响应某外呼的综合代价（距离 + 运行方向 + 停靠数 + 当前负载）
     * 满载电梯直接返回 Infinity（拒绝派单）
     */
    computeDispatchCost(elev, callFloor, callDir, excludeElevatorId) {
      if (excludeElevatorId && elev.id === excludeElevatorId) {
        return Infinity;
      }
      if (this._isElevatorFull(elev)) {
        return Infinity;
      }

      const pos = elev.currentFloor;
      const dir = elev.direction;
      const targets = this._getActiveTargetFloors(elev);
      const maxTarget = targets.length > 0 ? Math.max.apply(null, targets.concat([pos])) : pos;
      const minTarget = targets.length > 0 ? Math.min.apply(null, targets.concat([pos])) : pos;

      let travelCost = 0;

      if (elev.state === STATES.IDLE || dir === DIRS.IDLE) {
        travelCost = Math.abs(pos - callFloor) - 0.5;
      } else if (dir === DIRS.UP) {
        const canCatchOnWay =
          callDir === DIRS.UP &&
          (callFloor > pos + 1e-4 ||
            (Math.abs(callFloor - pos) < 1e-4 &&
              elev.state !== STATES.MOVING_UP &&
              (elev.doorServiceDir === DIRS.UP || elev.doorServiceDir === null)));

        if (canCatchOnWay) {
          // 顺向顺路截梯（最优协同）
          const stops = this._countUniqueStopsBetween(elev, pos, callFloor);
          travelCost = Math.max(0, callFloor - pos) + stops * 1.8 - 1.0;
        } else if (callDir === DIRS.DOWN) {
          // 先到达上行最远端再反向接下行外呼
          const apex = Math.max(maxTarget, callFloor);
          const stops = this._countUniqueStopsBetween(elev, pos, apex);
          travelCost = (apex - pos) + (apex - callFloor) + stops * 1.6 + 4.0;
        } else {
          // 同向但已经错过，需要完成一轮往返
          const apex = Math.max(maxTarget, pos);
          const nadir = Math.min(minTarget, callFloor);
          travelCost = (apex - pos) + (apex - nadir) + Math.abs(callFloor - nadir) + 8.5;
        }
      } else if (dir === DIRS.DOWN) {
        const canCatchOnWay =
          callDir === DIRS.DOWN &&
          (callFloor < pos - 1e-4 ||
            (Math.abs(callFloor - pos) < 1e-4 &&
              elev.state !== STATES.MOVING_DOWN &&
              (elev.doorServiceDir === DIRS.DOWN || elev.doorServiceDir === null)));

        if (canCatchOnWay) {
          const stops = this._countUniqueStopsBetween(elev, callFloor, pos);
          travelCost = Math.max(0, pos - callFloor) + stops * 1.8 - 1.0;
        } else if (callDir === DIRS.UP) {
          const nadir = Math.min(minTarget, callFloor);
          const stops = this._countUniqueStopsBetween(elev, nadir, pos);
          travelCost = (pos - nadir) + (callFloor - nadir) + stops * 1.6 + 4.0;
        } else {
          const nadir = Math.min(minTarget, pos);
          const apex = Math.max(maxTarget, callFloor);
          travelCost = (pos - nadir) + (apex - nadir) + Math.abs(apex - callFloor) + 8.5;
        }
      }

      // 载客负载惩罚 + 已分配外呼均衡惩罚（避免多请求扎堆到同一部电梯）
      const loadCount = elev.passengers.length;
      const nearFullPenalty = loadCount >= CONFIG.MAX_CAPACITY - 1 ? 3.2 : 0;
      const loadPenalty = loadCount * 1.35 + nearFullPenalty;
      const queuePenalty = elev.assignedHallCalls.length * 2.1;
      const wearTieBreaker = elev.floorsTraveled * 0.0001;

      return travelCost + loadPenalty + queuePenalty + wearTieBreaker;
    }

    _attachHallCallToElevator(elev, call) {
      // 确保全局唯一指派：先从任何其他电梯解绑
      for (let i = 0; i < this.elevators.length; i++) {
        const other = this.elevators[i];
        const idx = other.assignedHallCalls.findIndex((c) => c.key === call.key);
        if (idx !== -1) {
          other.assignedHallCalls.splice(idx, 1);
        }
      }

      call.assignedElevatorId = elev.id;
      elev.assignedHallCalls.push({
        key: call.key,
        floor: call.floor,
        dir: call.dir
      });

      // 唤醒待机电梯或在本层正在关门/开门时及时响应
      const atFloor = Math.abs(elev.currentFloor - call.floor) < 1e-4;
      if (elev.state === STATES.IDLE) {
        this._decideNextAction(elev);
      } else if (atFloor && elev.state === STATES.DOOR_OPEN && !this._isElevatorFull(elev)) {
        if (elev.doorServiceDir === call.dir || elev.doorServiceDir === null) {
          elev.doorServiceDir = call.dir;
          this._boardWaitingAtFloor(elev, call.floor, call.dir);
        }
      } else if (atFloor && elev.state === STATES.DOOR_CLOSING && !this._isElevatorFull(elev)) {
        if (elev.doorServiceDir === call.dir || elev.doorServiceDir === null) {
          elev.doorServiceDir = call.dir;
          this._transitionState(elev, STATES.DOOR_OPENING);
        }
      }
    }

    _detachHallCallFromElevator(elev, key) {
      const idx = elev.assignedHallCalls.findIndex((c) => c.key === key);
      if (idx !== -1) {
        elev.assignedHallCalls.splice(idx, 1);
      }
      if (this.hallCalls[key] && this.hallCalls[key].assignedElevatorId === elev.id) {
        this.hallCalls[key].assignedElevatorId = null;
      }
    }

    _dispatchHallCall(call, options) {
      const opts = options || {};
      const excludeId = opts.excludeElevatorId || null;

      let bestElev = null;
      let bestCost = Infinity;
      const costReport = [];

      for (let i = 0; i < this.elevators.length; i++) {
        const elev = this.elevators[i];
        const cost = this.computeDispatchCost(elev, call.floor, call.dir, excludeId);
        costReport.push({ id: elev.id, cost: cost });
        if (cost < bestCost - 1e-9) {
          bestCost = cost;
          bestElev = elev;
        }
      }

      const arrow = call.dir === DIRS.UP ? '▲' : '▼';

      if (!bestElev || !Number.isFinite(bestCost)) {
        call.assignedElevatorId = null;
        if (!opts.silentPending) {
          this._addLog(
            LOG_TYPES.OVERLOAD,
            call.floor + 'F ' + arrow + ' 暂候派梯（全部电梯满载，空出后将自动接单）'
          );
        }
        return null;
      }

      // 在绑定与潜在立即登梯之前判断本层是否已有其他满载电梯，避免误报刚满载的中标梯
      const localFullElev = this.elevators.find(
        (e) => e.id !== bestElev.id && this._isElevatorFull(e) && Math.abs(e.currentFloor - call.floor) < 0.6
      );

      this._attachHallCallToElevator(bestElev, call);

      const costSummary = costReport
        .map((r) => {
          const val = Number.isFinite(r.cost) ? r.cost.toFixed(1) : '满载';
          return r.id + '=' + val + (r.id === bestElev.id ? '★' : '');
        })
        .join(' ');

      const isOverloadEvent = Boolean(opts.isRedispatch || localFullElev);
      const prefix = opts.isRedispatch
        ? '超载转派'
        : (localFullElev ? ('满载增援(电梯' + localFullElev.id + '已满)') : '派单');

      this._addLog(
        isOverloadEvent ? LOG_TYPES.OVERLOAD : LOG_TYPES.DISPATCH,
        prefix + ' → 电梯 ' + bestElev.id + ' 响应 ' + call.floor + 'F ' + arrow + ' [' + costSummary + ']',
        { elevatorId: bestElev.id, floor: call.floor, dir: call.dir, costs: costReport }
      );
      return bestElev;
    }

    _releaseAssignedCallsOnFull(elev) {
      if (elev.assignedHallCalls.length === 0) return;
      const toReassign = elev.assignedHallCalls.slice();
      elev.assignedHallCalls.length = 0;

      for (let i = 0; i < toReassign.length; i++) {
        const ref = toReassign[i];
        const call = this.hallCalls[ref.key];
        if (!call) continue;
        call.assignedElevatorId = null;
        this.metrics.overloadRedispatchCount++;
        this._dispatchHallCall(call, { excludeElevatorId: elev.id, isRedispatch: true });
      }
    }

    _reconcileUnassignedHallCalls() {
      const keys = Object.keys(this.hallCalls);
      for (let i = 0; i < keys.length; i++) {
        const call = this.hallCalls[keys[i]];
        if (!call) continue;
        if (!call.assignedElevatorId) {
          this._dispatchHallCall(call, { silentPending: true });
        } else {
          // 防御性校验：若被指派电梯已满载，则立即转派
          const assigned = this.getElevator(call.assignedElevatorId);
          if (!assigned || this._isElevatorFull(assigned)) {
            if (assigned) this._detachHallCallFromElevator(assigned, call.key);
            call.assignedElevatorId = null;
            this._dispatchHallCall(call, {
              excludeElevatorId: assigned ? assigned.id : null,
              isRedispatch: true,
              silentPending: true
            });
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // LOOK Decision & Stop Evaluation (顺向截梯与换向决策)
    // ------------------------------------------------------------------------

    _findAssignedCallAt(elev, floor, dir) {
      for (let i = 0; i < elev.assignedHallCalls.length; i++) {
        const c = elev.assignedHallCalls[i];
        if (c.floor === floor && (!dir || c.dir === dir)) {
          return c;
        }
      }
      return null;
    }

    /**
     * 电梯在整数层 IDLE 或 DOOR_CLOSING 完成时，依据 LOOK 算法决定下一步动作
     */
    _decideNextAction(elev) {
      const f = Math.round(elev.currentFloor);
      elev.currentFloor = f;
      const isFull = this._isElevatorFull(elev);

      // 满载时先确保释放所有未接外呼
      if (isFull && elev.assignedHallCalls.length > 0) {
        this._releaseAssignedCallsOnFull(elev);
      }

      // 本层若还有内呼（极少数边界情况），直接开门
      if (elev.carCalls.has(f)) {
        elev.doorServiceDir = elev.direction !== DIRS.IDLE ? elev.direction : null;
        this._transitionState(elev, STATES.DOOR_OPENING);
        return;
      }

      const assignedUpHere = !isFull ? this._findAssignedCallAt(elev, f, DIRS.UP) : null;
      const assignedDownHere = !isFull ? this._findAssignedCallAt(elev, f, DIRS.DOWN) : null;
      const hasAbove = this._hasTargetAbove(elev, f);
      const hasBelow = this._hasTargetBelow(elev, f);

      if (elev.direction === DIRS.UP) {
        if (assignedUpHere) {
          elev.doorServiceDir = DIRS.UP;
          this._transitionState(elev, STATES.DOOR_OPENING);
          return;
        }
        if (hasAbove) {
          this._transitionState(elev, STATES.MOVING_UP);
          return;
        }
        // 上行方向全部完成，检查本层反向外呼或下方目标
        if (assignedDownHere) {
          elev.direction = DIRS.DOWN;
          elev.doorServiceDir = DIRS.DOWN;
          this._addLog(LOG_TYPES.REVERSE, '电梯 ' + elev.id + ' 在 ' + f + 'F 完成上行，转为下行接梯');
          this._transitionState(elev, STATES.DOOR_OPENING);
          return;
        }
        if (hasBelow) {
          elev.direction = DIRS.DOWN;
          this._addLog(LOG_TYPES.REVERSE, '电梯 ' + elev.id + ' 在 ' + f + 'F 完成上行，换向下行');
          this._transitionState(elev, STATES.MOVING_DOWN);
          return;
        }
        this._transitionState(elev, STATES.IDLE);
        return;
      }

      if (elev.direction === DIRS.DOWN) {
        if (assignedDownHere) {
          elev.doorServiceDir = DIRS.DOWN;
          this._transitionState(elev, STATES.DOOR_OPENING);
          return;
        }
        if (hasBelow) {
          this._transitionState(elev, STATES.MOVING_DOWN);
          return;
        }
        // 下行方向全部完成，检查本层反向外呼或上方目标
        if (assignedUpHere) {
          elev.direction = DIRS.UP;
          elev.doorServiceDir = DIRS.UP;
          this._addLog(LOG_TYPES.REVERSE, '电梯 ' + elev.id + ' 在 ' + f + 'F 完成下行，转为上行接梯');
          this._transitionState(elev, STATES.DOOR_OPENING);
          return;
        }
        if (hasAbove) {
          elev.direction = DIRS.UP;
          this._addLog(LOG_TYPES.REVERSE, '电梯 ' + elev.id + ' 在 ' + f + 'F 完成下行，换向上行');
          this._transitionState(elev, STATES.MOVING_UP);
          return;
        }
        this._transitionState(elev, STATES.IDLE);
        return;
      }

      // 当前处于 IDLE（无方向偏好）
      if (assignedUpHere) {
        elev.direction = DIRS.UP;
        elev.doorServiceDir = DIRS.UP;
        this._transitionState(elev, STATES.DOOR_OPENING);
        return;
      }
      if (assignedDownHere) {
        elev.direction = DIRS.DOWN;
        elev.doorServiceDir = DIRS.DOWN;
        this._transitionState(elev, STATES.DOOR_OPENING);
        return;
      }

      const targets = this._getActiveTargetFloors(elev);
      if (targets.length === 0) {
        this._transitionState(elev, STATES.IDLE);
        return;
      }

      // 选取距离最近的活跃目标决定初始启动方向
      let nearest = targets[0];
      let bestDist = Math.abs(nearest - f);
      for (let i = 1; i < targets.length; i++) {
        const d = Math.abs(targets[i] - f);
        if (d < bestDist) {
          bestDist = d;
          nearest = targets[i];
        }
      }

      if (nearest > f) {
        elev.direction = DIRS.UP;
        this._transitionState(elev, STATES.MOVING_UP);
      } else if (nearest < f) {
        elev.direction = DIRS.DOWN;
        this._transitionState(elev, STATES.MOVING_DOWN);
      } else {
        this._transitionState(elev, STATES.DOOR_OPENING);
      }
    }

    /**
     * 电梯在运行中抵达整数楼层 floor 时，判断按 LOOK 规则是否需要停靠
     */
    _evaluateFloorArrival(elev, floor) {
      const isUp = elev.state === STATES.MOVING_UP;
      const moveDir = isUp ? DIRS.UP : DIRS.DOWN;
      const oppDir = isUp ? DIRS.DOWN : DIRS.UP;
      const isFull = this._isElevatorFull(elev);

      const hasCarCall = elev.carCalls.has(floor);
      const assignedSameDir = this._findAssignedCallAt(elev, floor, moveDir);
      const assignedOppDir = this._findAssignedCallAt(elev, floor, oppDir);
      const hasFurtherTargets = isUp
        ? this._hasTargetAbove(elev, floor)
        : this._hasTargetBelow(elev, floor);

      // 1. 内呼必停（无论是否满载，车内乘客要下车）
      if (hasCarCall) {
        // 决定停靠后的上下客服务方向
        if (assignedSameDir) {
          elev.doorServiceDir = moveDir;
        } else if (hasFurtherTargets) {
          elev.doorServiceDir = moveDir;
        } else if (assignedOppDir) {
          elev.direction = oppDir;
          elev.doorServiceDir = oppDir;
        } else {
          // 到达本趟最远内呼，检查本层是否有任意活跃外呼可顺便服务（下客后若有空位）
          const sameGlobal = this.hallCalls[hallKey(floor, moveDir)];
          const oppGlobal = this.hallCalls[hallKey(floor, oppDir)];
          if (sameGlobal && (!sameGlobal.assignedElevatorId || sameGlobal.assignedElevatorId === elev.id)) {
            elev.doorServiceDir = moveDir;
          } else if (oppGlobal && (!oppGlobal.assignedElevatorId || oppGlobal.assignedElevatorId === elev.id)) {
            elev.direction = oppDir;
            elev.doorServiceDir = oppDir;
          } else {
            elev.doorServiceDir = moveDir;
          }
        }
        this._addLog(LOG_TYPES.ARRIVE, '电梯 ' + elev.id + ' 抵达 ' + floor + 'F（响应内呼停靠）');
        this._transitionState(elev, STATES.DOOR_OPENING);
        return true;
      }

      // 2. 满载跳过沿途外呼
      if (isFull) {
        const activeSameCall = this.hallCalls[hallKey(floor, moveDir)];
        if (activeSameCall) {
          const arrow = moveDir === DIRS.UP ? '▲' : '▼';
          const responder = activeSameCall.assignedElevatorId
            ? ('，保留交由电梯 ' + activeSameCall.assignedElevatorId)
            : '，等待其他空闲电梯响应';
          this.metrics.overloadSkipCount++;
          this._addLog(
            LOG_TYPES.OVERLOAD,
            '电梯 ' + elev.id + ' 满载 (6/6)，自动跳过 ' + floor + 'F ' + arrow + ' 外呼' + responder
          );
          if (activeSameCall.assignedElevatorId === elev.id) {
            this._detachHallCallFromElevator(elev, activeSameCall.key);
            this._dispatchHallCall(activeSameCall, { excludeElevatorId: elev.id, isRedispatch: true });
          }
        }
        // 检查是否还有更高/更低内呼，无则安全停靠至 IDLE（下一子步自动决策反向或待机）
        if (!hasFurtherTargets) {
          this._transitionState(elev, STATES.IDLE);
          return true;
        }
        return false;
      }

      // 3. 顺向截梯（未满载 + 本层有指派给本梯的同向外呼）
      if (assignedSameDir) {
        const arrow = moveDir === DIRS.UP ? '▲' : '▼';
        elev.doorServiceDir = moveDir;
        this._addLog(LOG_TYPES.PICKUP, '电梯 ' + elev.id + ' 顺向截梯停靠 ' + floor + 'F ' + arrow);
        this._transitionState(elev, STATES.DOOR_OPENING);
        return true;
      }

      // 4. 反向端头接梯：当前方向前方已无任何目标，而本层存在指派给本梯的反向外呼
      if (assignedOppDir && !hasFurtherTargets) {
        const arrow = oppDir === DIRS.UP ? '▲' : '▼';
        elev.direction = oppDir;
        elev.doorServiceDir = oppDir;
        this._addLog(
          LOG_TYPES.PICKUP,
          '电梯 ' + elev.id + ' 抵达远端 ' + floor + 'F 换向接梯 ' + arrow
        );
        this._transitionState(elev, STATES.DOOR_OPENING);
        return true;
      }

      // 5. 若前方目标已全部消失（如外呼已被别梯接走），在当前整数层安全制动至 IDLE
      if (!hasFurtherTargets) {
        this._transitionState(elev, STATES.IDLE);
        return true;
      }

      return false;
    }

    // ------------------------------------------------------------------------
    // Passenger Alight & Board during DOOR_OPEN
    // ------------------------------------------------------------------------

    _handleDoorOpenExchange(elev) {
      const floor = Math.round(elev.currentFloor);
      elev.currentFloor = floor;

      // Step 1: 车内到达本层的乘客全部下梯，清除本层内呼
      elev.carCalls.delete(floor);
      const staying = [];
      let alightedCount = 0;

      for (let i = 0; i < elev.passengers.length; i++) {
        const p = elev.passengers[i];
        if (p.destFloor === floor) {
          p.alightTime = this.simTime;
          alightedCount++;
          this.metrics.deliveredCount++;
          elev.servedCount++;
        } else {
          staying.push(p);
        }
      }
      elev.passengers = staying;

      if (alightedCount > 0) {
        this._addLog(
          LOG_TYPES.ALIGHT,
          '电梯 ' + elev.id + ' 在 ' + floor + 'F 送达 ' + alightedCount + ' 人（当前载客 ' + elev.passengers.length + '/6）'
        );
      }

      // Step 2: 确定本次开门服务的方向并接纳顺向候梯乘客
      let serviceDir = elev.doorServiceDir;

      // 如果没有显式方向，但本层有指派给本梯的外呼，采用其方向
      if (!serviceDir) {
        const assignedHere = this._findAssignedCallAt(elev, floor, null);
        if (assignedHere) {
          serviceDir = assignedHere.dir;
          elev.direction = serviceDir;
          elev.doorServiceDir = serviceDir;
        }
      }

      // 若是下客后顺路到达扫掠末端且当前方向无后续目标，检查本层是否有反方向指派外呼
      if (serviceDir) {
        const hasMoreInServiceDir = serviceDir === DIRS.UP
          ? this._hasTargetAbove(elev, floor)
          : this._hasTargetBelow(elev, floor);
        const oppDir = serviceDir === DIRS.UP ? DIRS.DOWN : DIRS.UP;
        const waitingSame = this._countWaitingForDir(floor, serviceDir);
        const assignedOpp = this._findAssignedCallAt(elev, floor, oppDir);

        if (!hasMoreInServiceDir && waitingSame === 0 && !this._findAssignedCallAt(elev, floor, serviceDir) && assignedOpp) {
          serviceDir = oppDir;
          elev.direction = oppDir;
          elev.doorServiceDir = oppDir;
        }
      }

      if (serviceDir) {
        this._boardWaitingAtFloor(elev, floor, serviceDir);
      }

      // 若下客后空出了载客位，检查是否有等待中的未分配外呼可以立即接单
      if (alightedCount > 0 && !this._isElevatorFull(elev)) {
        this._reconcileUnassignedHallCalls();
      }
    }

    _countWaitingForDir(floor, dir) {
      const list = this.waitingByFloor[floor];
      let c = 0;
      for (let i = 0; i < list.length; i++) {
        if (list[i].dir === dir) c++;
      }
      return c;
    }

    _boardWaitingAtFloor(elev, floor, dir) {
      const key = hallKey(floor, dir);
      const call = this.hallCalls[key];
      const isAssignedToMe = Boolean(call && call.assignedElevatorId === elev.id);
      const isUnassigned = Boolean(call && !call.assignedElevatorId);
      const waitingList = this.waitingByFloor[floor];

      // 如果外呼已指派给另一部电梯且本梯没有多余座位，直接不干预
      let capacityLeft = CONFIG.MAX_CAPACITY - elev.passengers.length;
      if (capacityLeft <= 0) {
        if (isAssignedToMe) {
          this._detachHallCallFromElevator(elev, key);
          this._dispatchHallCall(call, { excludeElevatorId: elev.id, isRedispatch: true });
        }
        return;
      }

      // 只有在本梯是指派梯、或外呼未指派、或本梯顺路开门且同向有等待乘客时才登梯
      const boarded = [];
      const stillWaiting = [];

      for (let i = 0; i < waitingList.length; i++) {
        const p = waitingList[i];
        if (p.dir === dir && capacityLeft > 0) {
          p.boardTime = this.simTime;
          this.metrics.boardedCount++;
          this.metrics.totalWaitTime += Math.max(0, p.boardTime - p.spawnTime);
          elev.passengers.push(p);
          elev.carCalls.add(p.destFloor);
          boarded.push(p);
          capacityLeft--;
        } else {
          stillWaiting.push(p);
        }
      }

      this.waitingByFloor[floor] = stillWaiting;

      if (boarded.length > 0) {
        const arrow = dir === DIRS.UP ? '▲' : '▼';
        const dests = Array.from(new Set(boarded.map((p) => p.destFloor + 'F'))).join(',');
        this._addLog(
          LOG_TYPES.BOARD,
          '电梯 ' + elev.id + ' 在 ' + floor + 'F ' + arrow + ' 搭载 ' + boarded.length + ' 人（前往 ' + dests + '，载客 ' + elev.passengers.length + '/6）'
        );
      }

      // 检查该方向是否还有滞留乘客
      const remainingSameDir = this._countWaitingForDir(floor, dir);
      if (remainingSameDir === 0) {
        // 全部接走（或原本无等待乘客的纯外呼），熄灭外呼灯并解除派单
        if (call) {
          if (call.assignedElevatorId) {
            const owner = this.getElevator(call.assignedElevatorId);
            if (owner) this._detachHallCallFromElevator(owner, key);
          }
          delete this.hallCalls[key];
        }
      } else {
        // 仍有乘客滞留（必然因为本梯已满载 6/6）→ 保持外呼灯常亮并转派给其他可用电梯！
        if (call) {
          if (isAssignedToMe || isUnassigned) {
            if (isAssignedToMe) this._detachHallCallFromElevator(elev, key);
            this.metrics.overloadRedispatchCount++;
            this._addLog(
              LOG_TYPES.OVERLOAD,
              '电梯 ' + elev.id + ' 在 ' + floor + 'F 满载 (6/6)，滞留 ' + remainingSameDir + ' 人保留外呼并请求增援'
            );
            this._dispatchHallCall(call, { excludeElevatorId: elev.id, isRedispatch: true });
          }
        }
      }

      // 如果本梯刚刚达到满载，立即释放它身上其余未完成的外呼任务交由其他电梯响应
      if (this._isElevatorFull(elev)) {
        this._releaseAssignedCallsOnFull(elev);
      }
    }

    // ------------------------------------------------------------------------
    // Fixed-Timestep Simulation Stepping
    // ------------------------------------------------------------------------

    /**
     * 动画循环调用：按倍速累积真实帧间隔并以固定步长推进仿真
     */
    step(realDeltaSeconds) {
      if (this.paused) return;
      const clampedReal = Math.min(Math.max(Number(realDeltaSeconds) || 0, 0), 0.1);
      this._accumulator += clampedReal * this.speed;

      while (this._accumulator >= CONFIG.FIXED_STEP - 1e-9) {
        this._stepFixed(CONFIG.FIXED_STEP);
        this._accumulator -= CONFIG.FIXED_STEP;
      }
    }

    /**
     * 精确推进指定仿真秒数（用于确定性测试与步进）
     */
    tick(simSeconds) {
      const total = Math.max(0, Number(simSeconds) || 0);
      let remaining = total;
      while (remaining > 1e-9) {
        const dt = Math.min(CONFIG.FIXED_STEP, remaining);
        this._stepFixed(dt);
        remaining -= dt;
      }
    }

    _stepFixed(dt) {
      this.simTime += dt;

      // 1. 客流场景自动生成
      if (this.scenario !== SCENARIOS.MANUAL.id) {
        this._spawnCountdown -= dt;
        if (this._spawnCountdown <= 0) {
          this._spawnScenarioPassenger();
          this._spawnCountdown = this._nextSpawnDelay();
        }
      }

      // 2. 检查是否有此前因全员满载而悬空的待分配外呼
      this._reconcileUnassignedHallCalls();

      // 3. 逐台电梯推进状态机
      for (let i = 0; i < this.elevators.length; i++) {
        this._stepElevator(this.elevators[i], dt);
      }
    }

    _stepElevator(elev, dt) {
      switch (elev.state) {
        case STATES.IDLE: {
          if (elev.carCalls.size > 0 || (!this._isElevatorFull(elev) && elev.assignedHallCalls.length > 0)) {
            this._decideNextAction(elev);
          }
          break;
        }

        case STATES.MOVING_UP: {
          const prev = elev.currentFloor;
          const nextInt = Math.floor(prev + 1e-6) + 1;
          const delta = CONFIG.FLOOR_SPEED * dt;
          const proposed = Math.min(CONFIG.MAX_FLOOR, prev + delta);

          if (proposed >= nextInt - 1e-7 && nextInt <= CONFIG.MAX_FLOOR) {
            const moved = Math.max(0, nextInt - prev);
            elev.floorsTraveled += moved;
            this.metrics.totalFloorsTraveled += moved;
            elev.currentFloor = nextInt;

            const stopped = this._evaluateFloorArrival(elev, nextInt);
            if (!stopped && elev.state === STATES.MOVING_UP && nextInt < CONFIG.MAX_FLOOR) {
              const leftover = proposed - nextInt;
              if (leftover > 1e-7) {
                const clampedExtra = Math.min(leftover, 0.99);
                elev.currentFloor += clampedExtra;
                elev.floorsTraveled += clampedExtra;
                this.metrics.totalFloorsTraveled += clampedExtra;
              }
            }
          } else {
            const moved = Math.max(0, proposed - prev);
            elev.currentFloor = proposed;
            elev.floorsTraveled += moved;
            this.metrics.totalFloorsTraveled += moved;
          }
          break;
        }

        case STATES.MOVING_DOWN: {
          const prev = elev.currentFloor;
          const nextInt = Math.ceil(prev - 1e-6) - 1;
          const delta = CONFIG.FLOOR_SPEED * dt;
          const proposed = Math.max(CONFIG.MIN_FLOOR, prev - delta);

          if (proposed <= nextInt + 1e-7 && nextInt >= CONFIG.MIN_FLOOR) {
            const moved = Math.max(0, prev - nextInt);
            elev.floorsTraveled += moved;
            this.metrics.totalFloorsTraveled += moved;
            elev.currentFloor = nextInt;

            const stopped = this._evaluateFloorArrival(elev, nextInt);
            if (!stopped && elev.state === STATES.MOVING_DOWN && nextInt > CONFIG.MIN_FLOOR) {
              const leftover = nextInt - proposed;
              if (leftover > 1e-7) {
                const clampedExtra = Math.min(leftover, 0.99);
                elev.currentFloor -= clampedExtra;
                elev.floorsTraveled += clampedExtra;
                this.metrics.totalFloorsTraveled += clampedExtra;
              }
            }
          } else {
            const moved = Math.max(0, prev - proposed);
            elev.currentFloor = proposed;
            elev.floorsTraveled += moved;
            this.metrics.totalFloorsTraveled += moved;
          }
          break;
        }

        case STATES.DOOR_OPENING: {
          elev.doorProgress = Math.min(1, elev.doorProgress + dt / CONFIG.DOOR_OPENING_TIME);
          if (elev.doorProgress >= 1 - 1e-6) {
            elev.doorProgress = 1;
            this._transitionState(elev, STATES.DOOR_OPEN);
            this._handleDoorOpenExchange(elev);
            elev.doorHandledExchange = true;
          }
          break;
        }

        case STATES.DOOR_OPEN: {
          if (!elev.doorHandledExchange) {
            this._handleDoorOpenExchange(elev);
            elev.doorHandledExchange = true;
          }
          // 驻留期间若同向新到乘客且仍有空位，立即接纳
          if (elev.doorServiceDir && !this._isElevatorFull(elev)) {
            const f = Math.round(elev.currentFloor);
            if (this._countWaitingForDir(f, elev.doorServiceDir) > 0) {
              this._boardWaitingAtFloor(elev, f, elev.doorServiceDir);
            }
          }
          elev.doorTimer += dt;
          if (elev.doorTimer >= CONFIG.DOOR_OPEN_TIME - 1e-6) {
            this._transitionState(elev, STATES.DOOR_CLOSING);
          }
          break;
        }

        case STATES.DOOR_CLOSING: {
          elev.doorProgress = Math.max(0, elev.doorProgress - dt / CONFIG.DOOR_CLOSING_TIME);
          if (elev.doorProgress <= 1e-6) {
            elev.doorProgress = 0;
            elev.doorServiceDir = null;
            this._decideNextAction(elev);
          }
          break;
        }
      }
    }

    // ------------------------------------------------------------------------
    // Traffic Scenario Generators (随机平稳 / 早高峰 / 晚高峰)
    // ------------------------------------------------------------------------

    _nextSpawnDelay() {
      if (this.scenario === SCENARIOS.MORNING.id || this.scenario === SCENARIOS.EVENING.id) {
        return this._randRange(0.55, 1.15);
      }
      return this._randRange(1.6, 3.0);
    }

    _spawnScenarioPassenger() {
      let origin = 1;
      let dest = 2;

      if (this.scenario === SCENARIOS.MORNING.id) {
        // 早高峰：90% 1F 大堂涌向 2F-12F 高层办公区（偶发 2 人结伴涌入以检验超载）
        const count = this._rng() < 0.35 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          if (this._rng() < 0.9) {
            origin = 1;
            dest = this._rng() < 0.72
              ? this._randInt(5, CONFIG.MAX_FLOOR)
              : this._randInt(2, 4);
          } else {
            origin = this._randInt(2, CONFIG.MAX_FLOOR);
            do {
              dest = this._randInt(CONFIG.MIN_FLOOR, CONFIG.MAX_FLOOR);
            } while (dest === origin);
          }
          const dir = dest > origin ? DIRS.UP : DIRS.DOWN;
          this.pressHallButton(origin, dir, { destFloor: dest });
        }
        return;
      }

      if (this.scenario === SCENARIOS.EVENING.id) {
        // 晚高峰：90% 高层办公区涌向 1F 大堂
        const count = this._rng() < 0.35 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          if (this._rng() < 0.9) {
            origin = this._rng() < 0.72
              ? this._randInt(5, CONFIG.MAX_FLOOR)
              : this._randInt(2, 4);
            dest = 1;
          } else {
            origin = this._randInt(CONFIG.MIN_FLOOR, CONFIG.MAX_FLOOR);
            do {
              dest = this._randInt(CONFIG.MIN_FLOOR, CONFIG.MAX_FLOOR);
            } while (dest === origin);
          }
          const dir = dest > origin ? DIRS.UP : DIRS.DOWN;
          this.pressHallButton(origin, dir, { destFloor: dest });
        }
        return;
      }

      // 随机平稳客流：全楼层均匀随机
      origin = this._randInt(CONFIG.MIN_FLOOR, CONFIG.MAX_FLOOR);
      do {
        dest = this._randInt(CONFIG.MIN_FLOOR, CONFIG.MAX_FLOOR);
      } while (dest === origin);
      const dir = dest > origin ? DIRS.UP : DIRS.DOWN;
      this.pressHallButton(origin, dir, { destFloor: dest });
    }

    // ------------------------------------------------------------------------
    // Ordered Target Queue & Snapshot Serialization
    // ------------------------------------------------------------------------

    getOrderedTargetQueue(elev) {
      const f = elev.currentFloor;
      const items = new Map(); // key -> { floor, kind: 'CAR'|'HALL_UP'|'HALL_DOWN', dir }

      elev.carCalls.forEach((cf) => {
        items.set('CAR:' + cf, { floor: cf, kind: 'CAR', dir: null });
      });
      if (!this._isElevatorFull(elev)) {
        for (let i = 0; i < elev.assignedHallCalls.length; i++) {
          const hc = elev.assignedHallCalls[i];
          const k = 'HALL:' + hc.floor + ':' + hc.dir;
          items.set(k, {
            floor: hc.floor,
            kind: hc.dir === DIRS.UP ? 'HALL_UP' : 'HALL_DOWN',
            dir: hc.dir
          });
        }
      }

      const list = Array.from(items.values());
      if (list.length === 0) return [];

      const dir = elev.direction;
      if (dir === DIRS.UP) {
        const upSame = list
          .filter((x) => x.floor >= f - 1e-4 && (x.kind === 'CAR' || x.kind === 'HALL_UP'))
          .sort((a, b) => a.floor - b.floor);
        const downReturn = list
          .filter((x) => x.kind === 'HALL_DOWN' || (x.kind === 'CAR' && x.floor < f - 1e-4))
          .sort((a, b) => b.floor - a.floor);
        const upLater = list
          .filter((x) => x.kind === 'HALL_UP' && x.floor < f - 1e-4)
          .sort((a, b) => a.floor - b.floor);
        return upSame.concat(downReturn, upLater);
      }

      if (dir === DIRS.DOWN) {
        const downSame = list
          .filter((x) => x.floor <= f + 1e-4 && (x.kind === 'CAR' || x.kind === 'HALL_DOWN'))
          .sort((a, b) => b.floor - a.floor);
        const upReturn = list
          .filter((x) => x.kind === 'HALL_UP' || (x.kind === 'CAR' && x.floor > f + 1e-4))
          .sort((a, b) => a.floor - b.floor);
        const downLater = list
          .filter((x) => x.kind === 'HALL_DOWN' && x.floor > f + 1e-4)
          .sort((a, b) => b.floor - a.floor);
        return downSame.concat(upReturn, downLater);
      }

      return list.sort((a, b) => Math.abs(a.floor - f) - Math.abs(b.floor - f));
    }

    getSnapshot() {
      let totalWaiting = 0;
      let totalRiding = 0;
      const waitingCopy = {};

      for (let f = CONFIG.MIN_FLOOR; f <= CONFIG.MAX_FLOOR; f++) {
        const arr = this.waitingByFloor[f];
        totalWaiting += arr.length;
        waitingCopy[f] = arr.map((p) => ({
          id: p.id,
          originFloor: p.originFloor,
          destFloor: p.destFloor,
          dir: p.dir,
          spawnTime: p.spawnTime
        }));
      }

      const hallCallsCopy = {};
      const hallKeys = Object.keys(this.hallCalls);
      for (let i = 0; i < hallKeys.length; i++) {
        const k = hallKeys[i];
        const c = this.hallCalls[k];
        hallCallsCopy[k] = {
          key: c.key,
          floor: c.floor,
          dir: c.dir,
          assignedElevatorId: c.assignedElevatorId,
          createdAt: c.createdAt
        };
      }

      const elevatorsCopy = this.elevators.map((e) => {
        totalRiding += e.passengers.length;
        return {
          id: e.id,
          currentFloor: e.currentFloor,
          displayFloor: Math.round(e.currentFloor),
          state: e.state,
          direction: e.direction,
          doorProgress: e.doorProgress,
          doorServiceDir: e.doorServiceDir,
          passengers: e.passengers.map((p) => ({
            id: p.id,
            originFloor: p.originFloor,
            destFloor: p.destFloor,
            dir: p.dir,
            spawnTime: p.spawnTime
          })),
          carCalls: Array.from(e.carCalls).sort((a, b) => a - b),
          assignedHallCalls: e.assignedHallCalls.map((c) => ({
            key: c.key,
            floor: c.floor,
            dir: c.dir
          })),
          orderedTargets: this.getOrderedTargetQueue(e),
          floorsTraveled: e.floorsTraveled,
          servedCount: e.servedCount,
          isFull: this._isElevatorFull(e)
        };
      });

      const avgWaitTime = this.metrics.boardedCount > 0
        ? this.metrics.totalWaitTime / this.metrics.boardedCount
        : 0;

      return {
        simTime: this.simTime,
        speed: this.speed,
        paused: this.paused,
        scenario: this.scenario,
        elevators: elevatorsCopy,
        hallCalls: hallCallsCopy,
        waitingByFloor: waitingCopy,
        metrics: {
          spawnedCount: this.metrics.spawnedCount,
          boardedCount: this.metrics.boardedCount,
          deliveredCount: this.metrics.deliveredCount,
          avgWaitTime: avgWaitTime,
          totalFloorsTraveled: this.metrics.totalFloorsTraveled,
          totalWaiting: totalWaiting,
          totalRiding: totalRiding,
          overloadSkipCount: this.metrics.overloadSkipCount,
          overloadRedispatchCount: this.metrics.overloadRedispatchCount
        },
        logs: this.logs
      };
    }
  }

  Sim.ALLOWED_TRANSITIONS = ALLOWED_TRANSITIONS;
  Sim.SimulatorEngine = SimulatorEngine;
})(window);
