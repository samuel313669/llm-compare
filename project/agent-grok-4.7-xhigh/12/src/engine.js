/**
 * 智慧大厦多层多电梯调度引擎（可在 Node 与浏览器中运行）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ElevatorSim = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = '1.0.0';

  const CONSTANTS = Object.freeze({
    FLOORS: 12,
    MIN_FLOOR: 1,
    MAX_FLOOR: 12,
    ELEVATOR_IDS: Object.freeze(['A', 'B', 'C']),
    CAPACITY: 6,
    MOVE_SEC_PER_FLOOR: 0.8,
    DOOR_OPEN_SEC: 0.4,
    DOOR_DWELL_SEC: 1.0,
    DOOR_CLOSE_SEC: 0.4,
    TRAFFIC_INTERVAL: Object.freeze({
      random: 2.4,
      morning: 0.9,
      evening: 0.9,
    }),
    DIRECTION: Object.freeze({ UP: 'UP', DOWN: 'DOWN' }),
    ELEVATOR_STATE: Object.freeze({
      IDLE: 'IDLE',
      MOVING_UP: 'MOVING_UP',
      MOVING_DOWN: 'MOVING_DOWN',
      DOOR_OPENING: 'DOOR_OPENING',
      DOOR_OPEN: 'DOOR_OPEN',
      DOOR_CLOSING: 'DOOR_CLOSING',
    }),
  });

  function hallKey(floor, direction) {
    return floor + '-' + direction;
  }

  function isValidFloor(floor) {
    return Number.isInteger(floor) && floor >= CONSTANTS.MIN_FLOOR && floor <= CONSTANTS.MAX_FLOOR;
  }

  function isHallButtonAvailable(floor, direction) {
    if (!isValidFloor(floor)) return false;
    if (direction === CONSTANTS.DIRECTION.UP) return floor < CONSTANTS.MAX_FLOOR;
    if (direction === CONSTANTS.DIRECTION.DOWN) return floor > CONSTANTS.MIN_FLOOR;
    return false;
  }

  function directionOfTrip(origin, dest) {
    if (dest > origin) return CONSTANTS.DIRECTION.UP;
    if (dest < origin) return CONSTANTS.DIRECTION.DOWN;
    return null;
  }

  function createElevator(id, startFloor) {
    return {
      id: id,
      floor: startFloor,
      position: startFloor,
      state: CONSTANTS.ELEVATOR_STATE.IDLE,
      direction: null,
      passengers: [],
      cabinCalls: [],
      assignedHallKeys: [],
      doorProgress: 0,
      phaseElapsed: 0,
      floorsTraveled: 0,
    };
  }

  function uniqueSorted(nums) {
    return Array.from(new Set(nums)).sort(function (a, b) { return a - b; });
  }

  function createSimulation(options) {
    const opts = options || {};
    const startFloors = opts.startFloors || { A: 1, B: 1, C: 1 };
    const onlyElevator = opts.onlyElevator || null;
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    let nextPassengerId = 1;
    let time = 0;
    let speed = 1;
    let trafficMode = 'off';
    let trafficCooldown = 0;

    const elevators = CONSTANTS.ELEVATOR_IDS.map(function (id) {
      const start = startFloors[id] == null ? 1 : startFloors[id];
      if (!isValidFloor(start)) {
        throw new Error('Invalid start floor for elevator ' + id);
      }
      return createElevator(id, start);
    });

    const hallCalls = new Map();
    const passengers = [];
    const logs = [];

    function log(message) {
      logs.push({ time: Number(time.toFixed(3)), message: message });
    }

    function getElevator(id) {
      return elevators.find(function (e) { return e.id === id; }) || null;
    }

    function getPassenger(id) {
      return passengers.find(function (p) { return p.id === id; }) || null;
    }

    function waitingAt(floor, direction) {
      return passengers.filter(function (p) {
        return p.status === 'waiting' && p.origin === floor && (!direction || p.direction === direction);
      });
    }

    function addCabinCall(elev, floor) {
      if (elev.cabinCalls.indexOf(floor) === -1) {
        elev.cabinCalls.push(floor);
        elev.cabinCalls.sort(function (a, b) { return a - b; });
      }
    }

    function assignedCallsAt(elev, floor) {
      return elev.assignedHallKeys
        .map(function (key) { return hallCalls.get(key); })
        .filter(function (call) { return call && call.lit && call.floor === floor; });
    }

    function collectStops(elev) {
      const stops = [];
      elev.cabinCalls.forEach(function (f) { stops.push(f); });
      elev.passengers.forEach(function (p) { stops.push(p.dest); });
      elev.assignedHallKeys.forEach(function (key) {
        const call = hallCalls.get(key);
        if (call && call.lit) stops.push(call.floor);
      });
      return uniqueSorted(stops);
    }

    function hasInternalStopAt(elev, floor) {
      if (elev.cabinCalls.indexOf(floor) !== -1) return true;
      return elev.passengers.some(function (p) { return p.dest === floor; });
    }

    function hasWorkAbove(elev, floor) {
      return collectStops(elev).some(function (f) { return f > floor; });
    }

    function hasWorkBelow(elev, floor) {
      return collectStops(elev).some(function (f) { return f < floor; });
    }

    function isFull(elev) {
      return elev.passengers.length >= CONSTANTS.CAPACITY;
    }

    function willAlightAt(elev, floor) {
      return elev.passengers.some(function (p) { return p.dest === floor; });
    }

    function shouldStopAt(elev, floor) {
      if (hasInternalStopAt(elev, floor)) return true;
      const calls = assignedCallsAt(elev, floor);
      if (calls.length === 0) return false;
      if (isFull(elev) && !willAlightAt(elev, floor)) return false;

      const dir = elev.direction;
      if (dir === CONSTANTS.DIRECTION.UP) {
        if (calls.some(function (c) { return c.direction === CONSTANTS.DIRECTION.UP; })) return true;
        return !hasWorkAbove(elev, floor);
      }
      if (dir === CONSTANTS.DIRECTION.DOWN) {
        if (calls.some(function (c) { return c.direction === CONSTANTS.DIRECTION.DOWN; })) return true;
        return !hasWorkBelow(elev, floor);
      }
      return true;
    }

    function lookQueue(elev) {
      const stops = collectStops(elev);
      const pos = elev.position;
      const dir = elev.direction;
      if (dir === CONSTANTS.DIRECTION.UP) {
        const ahead = stops.filter(function (f) { return f >= pos - 1e-9; });
        const back = stops.filter(function (f) { return f < pos - 1e-9; }).reverse();
        return ahead.concat(back);
      }
      if (dir === CONSTANTS.DIRECTION.DOWN) {
        const ahead = stops.filter(function (f) { return f <= pos + 1e-9; }).reverse();
        const back = stops.filter(function (f) { return f > pos + 1e-9; });
        return ahead.concat(back);
      }
      return stops.slice().sort(function (a, b) {
        return Math.abs(a - pos) - Math.abs(b - pos);
      });
    }

    function farthestStop(elev) {
      const stops = collectStops(elev);
      if (stops.length === 0) return elev.position;
      return elev.direction === CONSTANTS.DIRECTION.DOWN
        ? Math.min.apply(null, stops.concat([elev.position]))
        : Math.max.apply(null, stops.concat([elev.position]));
    }

    function estimateCost(elev, call) {
      const pickup = call.floor;
      const pos = elev.position;
      const stops = collectStops(elev);
      let travel = 0;

      if (!elev.direction || elev.state === CONSTANTS.ELEVATOR_STATE.IDLE) {
        travel = Math.abs(pos - pickup);
      } else if (elev.direction === CONSTANTS.DIRECTION.UP) {
        const top = Math.max(farthestStop(elev), pos);
        const onTheWay = pickup >= pos - 1e-6;
        const serveNow = onTheWay && (call.direction === CONSTANTS.DIRECTION.UP || !stops.some(function (f) { return f > pickup; }));
        travel = serveNow ? (pickup - pos) : ((top - pos) + Math.abs(top - pickup));
      } else {
        const bottom = Math.min(farthestStop(elev), pos);
        const onTheWay = pickup <= pos + 1e-6;
        const serveNow = onTheWay && (call.direction === CONSTANTS.DIRECTION.DOWN || !stops.some(function (f) { return f < pickup; }));
        travel = serveNow ? (pos - pickup) : ((pos - bottom) + Math.abs(pickup - bottom));
      }

      const along = stops.filter(function (f) {
        if (!elev.direction || elev.state === CONSTANTS.ELEVATOR_STATE.IDLE) {
          return (f - pos) * (pickup - pos) > 0 && Math.abs(f - pos) < Math.abs(pickup - pos);
        }
        if (elev.direction === CONSTANTS.DIRECTION.UP) return f > pos && f < pickup;
        return f < pos && f > pickup;
      }).length;
      travel += along * 0.6;
      travel += elev.passengers.length * 1.25;
      if (elev.passengers.length >= CONSTANTS.CAPACITY) travel += 25;
      if (elev.direction && elev.direction !== call.direction && Math.abs(pickup - pos) > 0) {
        travel += 1.5;
      }
      return travel;
    }

    function dispatchHallCall(call) {
      let best = null;
      let bestCost = Infinity;
      elevators.forEach(function (elev) {
        if (onlyElevator && elev.id !== onlyElevator) return;
        const cost = estimateCost(elev, call);
        if (
          cost < bestCost - 1e-9 ||
          (Math.abs(cost - bestCost) < 1e-9 && best && elev.passengers.length < best.passengers.length) ||
          (Math.abs(cost - bestCost) < 1e-9 && best && elev.passengers.length === best.passengers.length && elev.id < best.id)
        ) {
          best = elev;
          bestCost = cost;
        }
      });
      if (!best) return;
      if (call.assignedElevatorId && call.assignedElevatorId !== best.id) {
        const prev = getElevator(call.assignedElevatorId);
        if (prev) prev.assignedHallKeys = prev.assignedHallKeys.filter(function (k) { return k !== call.key; });
      }
      call.assignedElevatorId = best.id;
      if (best.assignedHallKeys.indexOf(call.key) === -1) best.assignedHallKeys.push(call.key);
      log('派单 ' + call.floor + 'F ' + (call.direction === 'UP' ? '上行' : '下行') + ' → 电梯' + best.id + '（代价 ' + bestCost.toFixed(2) + '）');
    }

    function dispatchPending() {
      hallCalls.forEach(function (call) {
        if (call.lit && !call.assignedElevatorId) dispatchHallCall(call);
      });
    }

    function skipHallCallsIfFull(elev, floor) {
      if (!isFull(elev) || willAlightAt(elev, floor)) return;
      assignedCallsAt(elev, floor).forEach(function (call) {
        elev.assignedHallKeys = elev.assignedHallKeys.filter(function (k) { return k !== call.key; });
        call.assignedElevatorId = null;
        log('电梯' + elev.id + ' 满载跳过 ' + floor + 'F ' + (call.direction === 'UP' ? '上行' : '下行') + ' 外呼');
        dispatchHallCall(call);
      });
    }

    function requestHallCall(floor, direction, destFloor) {
      if (!isHallButtonAvailable(floor, direction)) {
        return { ok: false, reason: 'HALL_BUTTON_UNAVAILABLE' };
      }
      if (!isValidFloor(destFloor)) {
        return { ok: false, reason: 'INVALID_DEST' };
      }
      const tripDir = directionOfTrip(floor, destFloor);
      if (tripDir !== direction) {
        return { ok: false, reason: 'DEST_DIRECTION_MISMATCH' };
      }

      const passenger = {
        id: nextPassengerId++,
        origin: floor,
        dest: destFloor,
        direction: direction,
        status: 'waiting',
        waitStart: time,
        boardTime: null,
        arriveTime: null,
        elevatorId: null,
      };
      passengers.push(passenger);

      const key = hallKey(floor, direction);
      let call = hallCalls.get(key);
      if (!call) {
        call = {
          key: key,
          floor: floor,
          direction: direction,
          lit: true,
          assignedElevatorId: null,
          passengerIds: [],
          createdAt: time,
        };
        hallCalls.set(key, call);
        log('外呼登记 ' + floor + 'F ' + (direction === 'UP' ? '上行' : '下行'));
      }
      call.lit = true;
      call.passengerIds.push(passenger.id);
      if (!call.assignedElevatorId) dispatchHallCall(call);

      return { ok: true, passengerId: passenger.id, hallKey: key };
    }

    function requestCabinCall(elevatorId, floor) {
      const elev = getElevator(elevatorId);
      if (!elev) return { ok: false, reason: 'UNKNOWN_ELEVATOR' };
      if (!isValidFloor(floor)) return { ok: false, reason: 'INVALID_FLOOR' };
      addCabinCall(elev, floor);
      log('电梯' + elevatorId + ' 内呼 ' + floor + 'F');
      return { ok: true };
    }

    function setState(elev, next) {
      if (elev.state !== next) {
        log('电梯' + elev.id + ' ' + elev.state + ' → ' + next);
        elev.state = next;
        elev.phaseElapsed = 0;
      }
    }

    function boardingDirections(elev, floor) {
      const dirs = [];
      const calls = assignedCallsAt(elev, floor);
      const hasUp = calls.some(function (c) { return c.direction === CONSTANTS.DIRECTION.UP; });
      const hasDown = calls.some(function (c) { return c.direction === CONSTANTS.DIRECTION.DOWN; });
      const dir = elev.direction;

      if (dir === CONSTANTS.DIRECTION.UP) {
        if (hasUp) dirs.push(CONSTANTS.DIRECTION.UP);
        if (hasDown && !hasWorkAbove(elev, floor) && elev.passengers.length === 0) {
          dirs.push(CONSTANTS.DIRECTION.DOWN);
        } else if (hasDown && !hasWorkAbove(elev, floor) && !hasUp) {
          dirs.push(CONSTANTS.DIRECTION.DOWN);
        }
      } else if (dir === CONSTANTS.DIRECTION.DOWN) {
        if (hasDown) dirs.push(CONSTANTS.DIRECTION.DOWN);
        if (hasUp && !hasWorkBelow(elev, floor) && elev.passengers.length === 0) {
          dirs.push(CONSTANTS.DIRECTION.UP);
        } else if (hasUp && !hasWorkBelow(elev, floor) && !hasDown) {
          dirs.push(CONSTANTS.DIRECTION.UP);
        }
      } else {
        if (hasUp) dirs.push(CONSTANTS.DIRECTION.UP);
        if (hasDown) dirs.push(CONSTANTS.DIRECTION.DOWN);
      }
      return dirs;
    }

    function boardAndAlight(elev) {
      const floor = elev.floor;
      const staying = [];
      elev.passengers.forEach(function (p) {
        if (p.dest === floor) {
          p.status = 'arrived';
          p.arriveTime = time;
          p.elevatorId = elev.id;
          log('乘客#' + p.id + ' 到达 ' + floor + 'F，离开电梯' + elev.id);
        } else {
          staying.push(p);
        }
      });
      elev.passengers = staying;
      elev.cabinCalls = elev.cabinCalls.filter(function (f) { return f !== floor; });

      const dirs = boardingDirections(elev, floor);
      dirs.forEach(function (direction) {
        const call = hallCalls.get(hallKey(floor, direction));
        if (!call || !call.lit) return;
        if (elev.assignedHallKeys.indexOf(call.key) === -1) return;

        waitingAt(floor, direction).forEach(function (p) {
          if (elev.passengers.length >= CONSTANTS.CAPACITY) return;
          p.status = 'riding';
          p.boardTime = time;
          p.elevatorId = elev.id;
          elev.passengers.push(p);
          addCabinCall(elev, p.dest);
          log('乘客#' + p.id + ' 进入电梯' + elev.id + '，目标 ' + p.dest + 'F');
        });

        if (waitingAt(floor, direction).length === 0) {
          call.lit = false;
          call.assignedElevatorId = null;
          elev.assignedHallKeys = elev.assignedHallKeys.filter(function (k) { return k !== call.key; });
          hallCalls.delete(call.key);
          log(floor + 'F ' + (direction === 'UP' ? '上行' : '下行') + ' 外呼完成，指示灯熄灭');
        } else {
          elev.assignedHallKeys = elev.assignedHallKeys.filter(function (k) { return k !== call.key; });
          call.assignedElevatorId = null;
          log('电梯' + elev.id + ' 满载，' + floor + 'F 外呼保留并改派');
          dispatchHallCall(call);
        }
      });
    }

    function chooseNextMotion(elev) {
      const atFloor = Math.abs(elev.position - elev.floor) < 1e-9;
      if (atFloor && shouldStopAt(elev, elev.floor)) {
        setState(elev, CONSTANTS.ELEVATOR_STATE.DOOR_OPENING);
        elev.doorProgress = 0;
        return;
      }

      const dir = elev.direction;
      if (dir === CONSTANTS.DIRECTION.UP && hasWorkAbove(elev, elev.floor)) {
        setState(elev, CONSTANTS.ELEVATOR_STATE.MOVING_UP);
        return;
      }
      if (dir === CONSTANTS.DIRECTION.DOWN && hasWorkBelow(elev, elev.floor)) {
        setState(elev, CONSTANTS.ELEVATOR_STATE.MOVING_DOWN);
        return;
      }

      if (hasWorkAbove(elev, elev.floor) && !hasWorkBelow(elev, elev.floor)) {
        elev.direction = CONSTANTS.DIRECTION.UP;
        setState(elev, CONSTANTS.ELEVATOR_STATE.MOVING_UP);
        return;
      }
      if (hasWorkBelow(elev, elev.floor) && !hasWorkAbove(elev, elev.floor)) {
        elev.direction = CONSTANTS.DIRECTION.DOWN;
        setState(elev, CONSTANTS.ELEVATOR_STATE.MOVING_DOWN);
        return;
      }
      if (hasWorkAbove(elev, elev.floor) || hasWorkBelow(elev, elev.floor)) {
        const stops = collectStops(elev);
        let nearest = stops[0];
        stops.forEach(function (f) {
          if (Math.abs(f - elev.position) < Math.abs(nearest - elev.position)) nearest = f;
        });
        if (nearest > elev.position) {
          elev.direction = CONSTANTS.DIRECTION.UP;
          setState(elev, CONSTANTS.ELEVATOR_STATE.MOVING_UP);
        } else {
          elev.direction = CONSTANTS.DIRECTION.DOWN;
          setState(elev, CONSTANTS.ELEVATOR_STATE.MOVING_DOWN);
        }
        return;
      }

      elev.direction = null;
      setState(elev, CONSTANTS.ELEVATOR_STATE.IDLE);
    }

    function advanceElevator(elev, dt) {
      const S = CONSTANTS.ELEVATOR_STATE;
      if (elev.state === S.IDLE) {
        chooseNextMotion(elev);
        if (elev.state === S.IDLE) return 0;
        return dt;
      }

      if (elev.state === S.MOVING_UP || elev.state === S.MOVING_DOWN) {
        const dir = elev.state === S.MOVING_UP ? 1 : -1;
        const speed = 1 / CONSTANTS.MOVE_SEC_PER_FLOOR;
        const maxTravel = speed * dt;
        const nextFloor = dir > 0 ? Math.floor(elev.position + 1e-9) + 1 : Math.ceil(elev.position - 1e-9) - 1;
        const distToNext = Math.abs(nextFloor - elev.position);

        if (maxTravel + 1e-12 < distToNext) {
          elev.position += dir * maxTravel;
          elev.floor = dir > 0 ? Math.floor(elev.position + 1e-9) : Math.ceil(elev.position - 1e-9);
          return 0;
        }

        const used = distToNext / speed;
        elev.position = nextFloor;
        elev.floor = nextFloor;
        elev.floorsTraveled += 1;

        if (shouldStopAt(elev, nextFloor)) {
          setState(elev, S.DOOR_OPENING);
          elev.doorProgress = 0;
        } else {
          skipHallCallsIfFull(elev, nextFloor);
          const stillAhead = dir > 0 ? hasWorkAbove(elev, nextFloor) : hasWorkBelow(elev, nextFloor);
          if (!stillAhead) chooseNextMotion(elev);
        }
        return Math.max(0, dt - used);
      }

      if (elev.state === S.DOOR_OPENING) {
        const remain = CONSTANTS.DOOR_OPEN_SEC - elev.phaseElapsed;
        if (dt + 1e-12 < remain) {
          elev.phaseElapsed += dt;
          elev.doorProgress = elev.phaseElapsed / CONSTANTS.DOOR_OPEN_SEC;
          return 0;
        }
        elev.phaseElapsed = CONSTANTS.DOOR_OPEN_SEC;
        elev.doorProgress = 1;
        boardAndAlight(elev);
        setState(elev, S.DOOR_OPEN);
        return Math.max(0, dt - remain);
      }

      if (elev.state === S.DOOR_OPEN) {
        const remain = CONSTANTS.DOOR_DWELL_SEC - elev.phaseElapsed;
        if (dt + 1e-12 < remain) {
          elev.phaseElapsed += dt;
          elev.doorProgress = 1;
          return 0;
        }
        elev.phaseElapsed = CONSTANTS.DOOR_DWELL_SEC;
        setState(elev, S.DOOR_CLOSING);
        return Math.max(0, dt - remain);
      }

      if (elev.state === S.DOOR_CLOSING) {
        const remain = CONSTANTS.DOOR_CLOSE_SEC - elev.phaseElapsed;
        if (dt + 1e-12 < remain) {
          elev.phaseElapsed += dt;
          elev.doorProgress = 1 - elev.phaseElapsed / CONSTANTS.DOOR_CLOSE_SEC;
          return 0;
        }
        elev.phaseElapsed = CONSTANTS.DOOR_CLOSE_SEC;
        elev.doorProgress = 0;
        chooseNextMotion(elev);
        return Math.max(0, dt - remain);
      }

      return 0;
    }

    function updateElevator(elev, dt) {
      let left = dt;
      let guard = 0;
      while (left > 1e-9 && guard < 400) {
        const prevState = elev.state;
        const unused = advanceElevator(elev, left);
        if (unused >= left - 1e-12 && elev.state === prevState) break;
        left = unused;
        guard += 1;
      }
    }

    function randInt(min, max) {
      return min + Math.floor(rng() * (max - min + 1));
    }

    function spawnTrafficPassenger() {
      let origin;
      let dest;
      if (trafficMode === 'morning') {
        origin = 1;
        dest = randInt(2, 12);
      } else if (trafficMode === 'evening') {
        origin = randInt(2, 12);
        dest = 1;
      } else {
        origin = randInt(1, 12);
        dest = randInt(1, 12);
        let guard = 0;
        while (dest === origin && guard < 20) {
          dest = randInt(1, 12);
          guard += 1;
        }
        if (dest === origin) dest = origin === 12 ? 11 : origin + 1;
      }
      const direction = directionOfTrip(origin, dest);
      const result = requestHallCall(origin, direction, dest);
      if (result.ok) {
        log('客流生成 ' + origin + 'F → ' + dest + 'F（' + trafficMode + '）');
      }
      return result;
    }

    function setTrafficMode(mode) {
      const allowed = { off: true, random: true, morning: true, evening: true };
      if (!allowed[mode]) return { ok: false, reason: 'INVALID_TRAFFIC_MODE' };
      trafficMode = mode;
      trafficCooldown = mode === 'off' ? 0 : 0.2;
      log(mode === 'off' ? '客流模式关闭' : '客流模式切换为 ' + mode);
      return { ok: true, mode: trafficMode };
    }

    function setSpeed(next) {
      const value = Number(next);
      if (value !== 1 && value !== 2 && value !== 5) {
        return { ok: false, reason: 'INVALID_SPEED' };
      }
      speed = value;
      log('模拟倍速切换为 ' + speed + 'x');
      return { ok: true, speed: speed };
    }

    function averageWait() {
      const boarded = passengers.filter(function (p) { return p.boardTime != null; });
      if (boarded.length === 0) return 0;
      const sum = boarded.reduce(function (s, p) { return s + (p.boardTime - p.waitStart); }, 0);
      return sum / boarded.length;
    }

    function step(dt) {
      const raw = Math.max(0, Number(dt) || 0);
      const delta = raw * speed;
      time += delta;
      if (trafficMode !== 'off') {
        trafficCooldown -= delta;
        let guard = 0;
        while (trafficCooldown <= 0 && guard < 20) {
          spawnTrafficPassenger();
          trafficCooldown += CONSTANTS.TRAFFIC_INTERVAL[trafficMode];
          guard += 1;
        }
      }
      dispatchPending();
      elevators.forEach(function (elev) { updateElevator(elev, delta); });
      return getSnapshot();
    }

    function getSnapshot() {
      const floors = [];
      for (let f = CONSTANTS.MAX_FLOOR; f >= CONSTANTS.MIN_FLOOR; f--) {
        floors.push({
          floor: f,
          upAvailable: isHallButtonAvailable(f, CONSTANTS.DIRECTION.UP),
          downAvailable: isHallButtonAvailable(f, CONSTANTS.DIRECTION.DOWN),
          upLit: !!(hallCalls.get(hallKey(f, CONSTANTS.DIRECTION.UP)) || {}).lit,
          downLit: !!(hallCalls.get(hallKey(f, CONSTANTS.DIRECTION.DOWN)) || {}).lit,
          waiting: waitingAt(f).map(function (p) {
            return { id: p.id, dest: p.dest, direction: p.direction };
          }),
        });
      }

      return {
        time: time,
        speed: speed,
        trafficMode: trafficMode,
        floors: floors,
        hallCalls: Array.from(hallCalls.values()).map(function (c) {
          return {
            key: c.key,
            floor: c.floor,
            direction: c.direction,
            lit: c.lit,
            assignedElevatorId: c.assignedElevatorId,
            waitingCount: waitingAt(c.floor, c.direction).length,
          };
        }),
        elevators: elevators.map(function (e) {
          return {
            id: e.id,
            floor: e.floor,
            position: e.position,
            state: e.state,
            direction: e.direction,
            load: e.passengers.length,
            capacity: CONSTANTS.CAPACITY,
            passengers: e.passengers.map(function (p) {
              return { id: p.id, dest: p.dest, origin: p.origin };
            }),
            cabinCalls: e.cabinCalls.slice(),
            assignedHallKeys: e.assignedHallKeys.slice(),
            doorProgress: e.doorProgress,
            floorsTraveled: e.floorsTraveled,
            targetQueue: lookQueue(e),
          };
        }),
        passengers: passengers.map(function (p) { return Object.assign({}, p); }),
        metrics: {
          delivered: passengers.filter(function (p) { return p.status === 'arrived'; }).length,
          waiting: passengers.filter(function (p) { return p.status === 'waiting'; }).length,
          riding: passengers.filter(function (p) { return p.status === 'riding'; }).length,
          averageWait: averageWait(),
          totalFloorsTraveled: elevators.reduce(function (s, e) { return s + e.floorsTraveled; }, 0),
        },
        logs: logs.slice(-200),
      };
    }

    return {
      requestHallCall: requestHallCall,
      requestCabinCall: requestCabinCall,
      setTrafficMode: setTrafficMode,
      setSpeed: setSpeed,
      step: step,
      getSnapshot: getSnapshot,
      getElevator: getElevator,
      getPassenger: getPassenger,
      isHallButtonAvailable: isHallButtonAvailable,
    };
  }

  return {
    VERSION: VERSION,
    CONSTANTS: CONSTANTS,
    hallKey: hallKey,
    isValidFloor: isValidFloor,
    isHallButtonAvailable: isHallButtonAvailable,
    directionOfTrip: directionOfTrip,
    createSimulation: createSimulation,
  };
});
