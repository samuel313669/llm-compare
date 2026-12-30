// 全局时间线：场景切换、相机轨迹、事件时间表、加速/展开/护盾包络
import { sampleTrack, smoothstep, clamp, sat, lerp } from './math.js';

export const DURATION = 78.0;

export const SEG = {
  EXT_REVEAL: [0.0, 9.6],
  HANGAR: [9.6, 16.2],
  BRIDGE: [16.2, 23.6],
  CORE: [23.6, 31.2],
  CORRIDOR: [31.2, 38.0],
  ATTACK: [38.0, 62.4],
  SHIELD: [62.4, 78.0],
};

export function sceneAt(t) {
  t = ((t % DURATION) + DURATION) % DURATION;
  if (t < SEG.EXT_REVEAL[1]) return 'exterior';
  if (t < SEG.HANGAR[1]) return 'hangar';
  if (t < SEG.BRIDGE[1]) return 'bridge';
  if (t < SEG.CORE[1]) return 'core';
  if (t < SEG.CORRIDOR[1]) return 'corridor';
  return 'exterior';
}

// 加速等级：0=巡航，1=全速。首尾在 t=0/78 处连续为 1（接续上一轮加速）
export function accelLevel(t) {
  t = ((t % DURATION) + DURATION) % DURATION;
  if (t < 36) return 1 - smoothstep(0.6, 6.0, t);
  return smoothstep(65.6, 73.2, t);
}

// 开火前护卫向外展开
export function spreadLevel(t) {
  if (t < 32 || t > 62) return 0;
  if (t < 41.5) return smoothstep(32, 41.5, t);
  if (t < 53.5) return 1;
  return 1 - smoothstep(53.5, 61.0, t);
}

// 舰体全局脉冲/呼吸（不影响可复现性，仅由 t 决定）
export function ambientTime(t) {
  return t;
}

// ---------------- 外部镜头轨迹（关键时刻点，Hermite 连续插值） ----------------
export const TRACKS = {
  extReveal: [
    { t: 0.0, p: [320, 230, 1400], l: [80, 10, 0], fov: 45 },
    { t: 2.2, p: [520, 205, 1260], l: [100, 14, 10], fov: 45 },
    { t: 4.6, p: [790, 180, 1010], l: [170, 15, 20], fov: 46 },
    { t: 6.2, p: [790, 135, 770], l: [260, 18, 60], fov: 47 },
    { t: 7.8, p: [580, 100, 500], l: [230, 14, 100], fov: 48 },
    { t: 8.8, p: [245, 72, 325], l: [110, 12, 118], fov: 46 },
    { t: 9.6, p: [72, 22, 186], l: [72, 14, 108], fov: 45 },
  ],
  extBeam: [
    { t: 38.0, p: [820, 125, 420], l: [760, 20, -10], fov: 46 },
    { t: 40.0, p: [735, 95, 372], l: [820, 16, -35], fov: 46 },
    { t: 42.0, p: [660, 76, 330], l: [870, 12, -55], fov: 46 },
    { t: 44.4, p: [590, 62, 300], l: [900, 12, -60], fov: 45 },
    { t: 46.6, p: [545, 66, 330], l: [880, 16, -50], fov: 45 },
    { t: 47.2, p: [520, 72, 360], l: [850, 16, -40], fov: 45 },
  ],
  extBarrage: [
    { t: 47.2, p: [520, 72, 360], l: [850, 16, -40], fov: 45 },
    { t: 49.6, p: [480, 105, 460], l: [800, 14, 10], fov: 47 },
    { t: 52.2, p: [420, 112, 470], l: [780, 12, 30], fov: 47 },
    { t: 54.8, p: [430, 100, 460], l: [860, 14, -20], fov: 47 },
    { t: 55.5, p: [470, 96, 450], l: [920, 14, -35], fov: 47 },
  ],
  extClimax: [
    { t: 55.5, p: [470, 96, 450], l: [920, 14, -35], fov: 47 },
    { t: 56.6, p: [700, 85, 392], l: [1080, 12, -40], fov: 46 },
    { t: 58.4, p: [800, 88, 432], l: [1160, 10, -40], fov: 45 },
    { t: 60.4, p: [930, 220, 1040], l: [480, 20, 10], fov: 46 },
    { t: 62.4, p: [1050, 300, 1250], l: [180, 15, 30], fov: 45 },
  ],
  extShield: [
    { t: 62.4, p: [1050, 300, 1250], l: [180, 15, 30], fov: 45 },
    { t: 64.6, p: [780, 370, 1500], l: [60, 12, 10], fov: 46 },
    { t: 67.2, p: [0, 420, 1620], l: [-40, 8, 0], fov: 46 },
    { t: 70.0, p: [-720, 320, 1280], l: [-30, 10, 20], fov: 47 },
  ],
  extAccel: [
    { t: 70.0, p: [-720, 320, 1280], l: [-30, 10, 20], fov: 47 },
    { t: 71.8, p: [-1150, 230, 1050], l: [-200, 10, 20], fov: 46 },
    { t: 73.6, p: [-900, 190, 1180], l: [250, 20, 0], fov: 46 },
    { t: 75.4, p: [-380, 240, 1400], l: [520, 25, 0], fov: 46 },
    { t: 76.8, p: [80, 250, 1430], l: [680, 15, -10], fov: 45 },
    { t: 78.0, p: [320, 230, 1400], l: [80, 10, 0], fov: 45 },
  ],
};

export function exteriorCameraAt(t) {
  t = ((t % DURATION) + DURATION) % DURATION;
  if (t < 9.6) return sampleTrack(TRACKS.extReveal, t);
  if (t < 47.2) return sampleTrack(TRACKS.extBeam, Math.max(38.0, t));
  if (t < 55.5) return sampleTrack(TRACKS.extBarrage, t);
  if (t < 62.4) return sampleTrack(TRACKS.extClimax, t);
  if (t < 70.0) return sampleTrack(TRACKS.extShield, t);
  return sampleTrack(TRACKS.extAccel, t);
}

// ---------------- 护盾时间表（每舰各自的展开起始） ----------------
export const SHIELD_START = { flagship: 62.6 };
// 其他舰由 fleet 根据序号分配：63.1 + order * 0.148，持续 1.35s
export function shieldTimeline(ship) {
  // 首尾连续：t=0 时仍为满盾并逐渐变薄（接续上一轮加速），t<38 前完全消退
  if (ship.type === 'flagship') {
    const start = SHIELD_START.flagship;
    if (ship.tTest !== undefined && ship.tTest < 38) return { opacity: 1 - smoothstep(0.3, 5.4, ship.tTest), activate: 1.15, wave: 0 };
    return {
      opacity: smoothstep(start, start + 1.15, ship.t),
      activate: clamp((ship.t - start) / 1.45, 0, 1.15),
      wave: 1,
    };
  }
  if (ship.t < 38) {
    return { opacity: 1 - smoothstep(0.3, 5.6, ship.t), activate: 1.15, wave: 0 };
  }
  const start = 63.1 + (ship.shieldOrder || 0) * 0.148;
  return {
    opacity: smoothstep(start, start + 1.0, ship.t),
    activate: clamp((ship.t - start) / 1.35, 0, 1.15),
    wave: 1,
  };
}

// 武器瞄准点（与 asteroids.js 中的目标陨石位置保持一致）
export const AIM_TARGETS = {
  A: [1290, 18, -70],
  B: [1115, 72, 150],
  C: [1385, -28, 30],
  D: [1110, -88, -215],
  E: [1410, 68, 215],
  F: [1050, 22, 55],
  G: [1230, 105, 60],
};

// ---------------- 武器/事件时间常量 ----------------
export const EVT = {
  beamChargeStart: 39.6,
  beamChargeFull: 41.8,
  beamFireStart: 42.0,
  beamFireEnd: 46.42,
  beamOffEnd: 47.05,
  pulseVolleys: [
    { t: 44.02, group: 'A', bursts: 4 },
    { t: 44.20, group: 'B', bursts: 4 },
    { t: 48.35, group: 'A', bursts: 4 },
    { t: 48.53, group: 'B', bursts: 4 },
    { t: 51.05, group: 'A', bursts: 3 },
    { t: 51.23, group: 'B', bursts: 3 },
  ],
  ciwsBursts: [
    [46.6, 48.2], [48.9, 50.4], [51.0, 52.3], [52.8, 53.9], [54.6, 55.4],
  ],
  missileLaunchStart: 43.0,
  resetTime: 63.0,
};