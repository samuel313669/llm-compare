/* ============================================================================
 * 智慧大厦多层多电梯调度模拟器 — 共享常量与契约定义
 * ============================================================================ */
(function (global) {
  'use strict';

  const CONFIG = Object.freeze({
    MIN_FLOOR: 1,
    MAX_FLOOR: 12,
    FLOOR_COUNT: 12,
    ELEVATOR_IDS: Object.freeze(['A', 'B', 'C']),
    DEFAULT_INITIAL_FLOORS: Object.freeze({ A: 1, B: 6, C: 12 }),
    MAX_CAPACITY: 6,

    // 物理与时间常数（仿真秒，1x 倍速）
    FIXED_STEP: 0.05,          // 固定物理子步长 (s)
    FLOOR_SPEED: 1.25,         // 轿厢运行速度 (层/秒)，即 0.8s/层
    DOOR_OPENING_TIME: 0.55,   // 开门动画耗时 (s)
    DOOR_OPEN_TIME: 1.4,       // 开门上下客驻留耗时 (s)
    DOOR_CLOSING_TIME: 0.55,   // 关门动画耗时 (s)

    SPEED_OPTIONS: Object.freeze([1, 2, 5]),
    MAX_LOG_ENTRIES: 180
  });

  const ELEVATOR_STATES = Object.freeze({
    IDLE: 'IDLE',
    MOVING_UP: 'MOVING_UP',
    MOVING_DOWN: 'MOVING_DOWN',
    DOOR_OPENING: 'DOOR_OPENING',
    DOOR_OPEN: 'DOOR_OPEN',
    DOOR_CLOSING: 'DOOR_CLOSING'
  });

  const STATE_META = Object.freeze({
    IDLE:         { label: '待机',     short: '待机',   tone: 'idle' },
    MOVING_UP:    { label: '上行中',   short: '上行',   tone: 'up' },
    MOVING_DOWN:  { label: '下行中',   short: '下行',   tone: 'down' },
    DOOR_OPENING: { label: '开门中',   short: '开门',   tone: 'door' },
    DOOR_OPEN:    { label: '上下客',   short: '上下客', tone: 'open' },
    DOOR_CLOSING: { label: '关门中',   short: '关门',   tone: 'door' }
  });

  const DIRECTIONS = Object.freeze({
    UP: 'UP',
    DOWN: 'DOWN',
    IDLE: 'IDLE'
  });

  const SCENARIOS = Object.freeze({
    MANUAL:  { id: 'MANUAL',  label: '手动模式',     desc: '仅响应手动外呼与内选层' },
    STEADY:  { id: 'STEADY',  label: '随机平稳客流', desc: '全楼层均衡随机产生上下行客流' },
    MORNING: { id: 'MORNING', label: '早高峰',       desc: '1F 大堂高频涌向 2F–12F 高层办公区' },
    EVENING: { id: 'EVENING', label: '晚高峰',       desc: '2F–12F 高层高频下班涌向 1F 大堂' }
  });

  const LOG_TYPES = Object.freeze({
    DISPATCH: 'DISPATCH',
    PICKUP:   'PICKUP',
    OVERLOAD: 'OVERLOAD',
    REVERSE:  'REVERSE',
    ARRIVE:   'ARRIVE',
    CAR_CALL: 'CAR_CALL',
    BOARD:    'BOARD',
    ALIGHT:   'ALIGHT',
    SYSTEM:   'SYSTEM'
  });

  // 按目标楼层分区配色（直观区分去往不同区段的乘客）
  function getFloorZoneColor(floor) {
    if (floor === 1) return '#f59e0b';      // 1F 大堂 — 琥珀金
    if (floor <= 4)  return '#38bdf8';      // 2F–4F 低区 — 天青蓝
    if (floor <= 8)  return '#34d399';      // 5F–8F 中区 — 翡翠绿
    return '#a78bfa';                       // 9F–12F 高区 — 科技紫
  }

  function formatSimTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function hallKey(floor, dir) {
    return floor + ':' + dir;
  }

  global.ElevatorSim = global.ElevatorSim || {};
  global.ElevatorSim.CONFIG = CONFIG;
  global.ElevatorSim.ELEVATOR_STATES = ELEVATOR_STATES;
  global.ElevatorSim.STATE_META = STATE_META;
  global.ElevatorSim.DIRECTIONS = DIRECTIONS;
  global.ElevatorSim.SCENARIOS = SCENARIOS;
  global.ElevatorSim.LOG_TYPES = LOG_TYPES;
  global.ElevatorSim.getFloorZoneColor = getFloorZoneColor;
  global.ElevatorSim.formatSimTime = formatSimTime;
  global.ElevatorSim.hallKey = hallKey;
})(window);
