/** 画布、机芯布局与走时常量。表盘角 0° 对准 12 点，顺时针为正。 */

export const VIEW = Object.freeze({
  size: 560,
  cx: 280,
  cy: 280,
});

export const CASE = Object.freeze({
  outer: 268,
  bezelOuter: 256,
  bezelInner: 236,
  dial: 228,
  chapter: 214,
  minuteOuter: 222,
  minuteInner: 210,
  hourMarkerOuter: 206,
  hourMarkerInner: 188,
});

export const TOURBILLON = Object.freeze({
  watchDeg: 180,
  distance: 96,
  cageRadius: 44,
  plateRadius: 50,
  periodSec: 60,
  balanceHz: 4,
  balanceAmplitudeDeg: 132,
  escapeTeeth: 15,
});

export const DATE_WINDOW = Object.freeze({
  watchDeg: 90,
  distance: 108,
  width: 34,
  height: 22,
});

export const POWER_RESERVE = Object.freeze({
  watchDeg: 0,
  distance: 102,
  radius: 32,
  hours: 72,
  startWatchDeg: -110,
  sweepDeg: 220,
});

export const GEAR_TRAIN = Object.freeze({
  module: 1.32,
  pressureAngleDeg: 20,
  addendumCoeff: 1,
  dedendumCoeff: 1.25,
  driverPeriodSec: 16,
  teeth: Object.freeze([42, 30, 24, 36]),
});

export const BEAT_HZ = 8;
export const DEMO_SPEED = 60;
export const STORAGE_KEY = 'tourbillon-watch-prefs';

export const THEME_IDS = Object.freeze(['classic', 'obsidian', 'ivory']);
export const THEME_LABELS = Object.freeze({
  classic: '经典蓝金',
  obsidian: '暗夜黑钢',
  ivory: '复古象牙白',
});
