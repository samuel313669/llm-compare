import { BEAT_HZ, DEMO_SPEED, POWER_RESERVE } from './constants.js';
import { clamp } from './geometry.js';

export { BEAT_HZ, DEMO_SPEED };

export function pad2(value) {
  return String(Math.trunc(value)).padStart(2, '0');
}

export function dateFromMs(ms) {
  return new Date(ms);
}

export function secondsOfDay(date) {
  return (
    date.getHours() * 3600 +
    date.getMinutes() * 60 +
    date.getSeconds() +
    date.getMilliseconds() / 1000
  );
}

export function dateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function steppedSeconds(seconds, hz = BEAT_HZ) {
  return Math.floor(seconds * hz + 1e-9) / hz;
}

export function computeHandAngles(date, { secondMode = '8hz' } = {}) {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds() + date.getMilliseconds() / 1000;
  const hourAngle = ((hours % 12) + minutes / 60 + seconds / 3600) * 30;
  const minuteAngle = (minutes + seconds / 60) * 6;
  const displaySeconds = secondMode === 'sweep' ? seconds : steppedSeconds(seconds);
  const secondAngle = displaySeconds * 6;
  return {
    hours,
    minutes,
    seconds,
    milliseconds: date.getMilliseconds(),
    hourAngle,
    minuteAngle,
    secondAngle,
    displaySeconds,
    beatIndex: Math.floor(seconds * BEAT_HZ + 1e-9),
  };
}

export function powerReserveAngle(ratio) {
  const t = clamp(ratio, 0, 1);
  return POWER_RESERVE.startWatchDeg + (1 - t) * POWER_RESERVE.sweepDeg;
}

export function createTimeEngine(options = {}) {
  const nowFn = options.now ?? (() => Date.now());
  const persist = options.persist ?? null;

  let mode = 'realtime';
  let secondMode = options.secondMode ?? '8hz';
  let wallAnchor = nowFn();
  let displayAnchor = wallAnchor;
  let reserveHours = clamp(
    options.reserveHours ?? POWER_RESERVE.hours * 0.86,
    0,
    POWER_RESERVE.hours,
  );
  let lastWall = wallAnchor;
  let winding = false;

  function currentDisplayMs(wall = nowFn()) {
    if (mode === 'demo') {
      return displayAnchor + (wall - wallAnchor) * DEMO_SPEED;
    }
    return wall;
  }

  function deplete(wall) {
    const elapsedHours = Math.max(0, wall - lastWall) / 3_600_000;
    const factor = mode === 'demo' ? DEMO_SPEED : 1;
    if (!winding) {
      reserveHours = clamp(reserveHours - elapsedHours * factor, 0, POWER_RESERVE.hours);
    }
    lastWall = wall;
  }

  function snapshot(wall = nowFn()) {
    deplete(wall);
    const displayMs = currentDisplayMs(wall);
    const date = dateFromMs(displayMs);
    const hands = computeHandAngles(date, { secondMode });
    const ratio = reserveHours / POWER_RESERVE.hours;
    return {
      mode,
      secondMode,
      speed: mode === 'demo' ? DEMO_SPEED : 1,
      wallMs: wall,
      displayMs,
      date,
      dateNumber: date.getDate(),
      dateKey: dateKey(date),
      isoLocal: `${dateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(Math.floor(hands.seconds))}`,
      ...hands,
      powerReserveHours: reserveHours,
      powerReserveRatio: ratio,
      powerReserveAngle: powerReserveAngle(ratio),
      running: reserveHours > 0,
    };
  }

  function setMode(nextMode) {
    if (nextMode !== 'realtime' && nextMode !== 'demo') {
      throw new Error(`未知走时模式：${nextMode}`);
    }
    const wall = nowFn();
    deplete(wall);
    const displayMs = currentDisplayMs(wall);
    mode = nextMode;
    wallAnchor = wall;
    displayAnchor = nextMode === 'demo' ? displayMs : wall;
    lastWall = wall;
    persistState();
    return snapshot(wall);
  }

  function setSecondMode(next) {
    if (next !== '8hz' && next !== 'sweep') {
      throw new Error(`未知秒针模式：${next}`);
    }
    secondMode = next;
    persistState();
  }

  function wind(amountHours = POWER_RESERVE.hours) {
    winding = true;
    reserveHours = clamp(reserveHours + amountHours, 0, POWER_RESERVE.hours);
    winding = false;
    persistState();
    return snapshot();
  }

  function persistState() {
    if (!persist) return;
    persist({
      mode,
      secondMode,
      reserveHours,
    });
  }

  function restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (saved.secondMode === '8hz' || saved.secondMode === 'sweep') {
      secondMode = saved.secondMode;
    }
    if (Number.isFinite(saved.reserveHours)) {
      reserveHours = clamp(saved.reserveHours, 0, POWER_RESERVE.hours);
    }
    if (saved.mode === 'demo' || saved.mode === 'realtime') {
      setMode(saved.mode);
    }
  }

  return {
    snapshot,
    setMode,
    setSecondMode,
    wind,
    restore,
    getMode: () => mode,
    getSecondMode: () => secondMode,
    getReserveHours: () => reserveHours,
  };
}
