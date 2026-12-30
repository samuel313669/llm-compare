import { TIMELINE } from './config.js';
import { clamp, smoothstep, mod, lerp } from './utils.js';

// 雨势：周期 24s，在 lull 中心最弱（~0.15），对面时刻最密（~0.77）
export function rainIntensity(t) {
  const p = TIMELINE.RAIN_PERIOD;
  const ang = 2 * Math.PI * (t - TIMELINE.RAIN_LULL_CENTER) / p;
  const base = 0.46 - 0.31 * Math.cos(ang) - 0.04 * Math.cos(2 * ang + 0.7);
  return clamp(base, 0.06, 1.0);
}

// 彩虹透明度：雨势短暂转弱时浮现
export function rainbowOpacity(t) {
  return 0.62 * smoothstep(0.27, 0.14, rainIntensity(t));
}

// 距最近一次雨弱窗口中心的相对时间 dt ∈ [-12, 12)
export function lullPhase(t) {
  const p = TIMELINE.RAIN_PERIOD;
  return mod(t - TIMELINE.RAIN_LULL_CENTER + p / 2, p) - p / 2;
}

// 阵风包络（相对阵风开始的本地时间）
function gustEnvelope(tau) {
  const D = TIMELINE.GUST_DURATION;
  if (tau < 0 || tau > D) return 0;
  const rise = smoothstep(0.0, 1.15, tau);
  const fall = 1 - smoothstep(3.55, D, tau);
  const ripple = 0.9 + 0.1 * Math.sin(tau * 5.3);
  return rise * fall * ripple;
}

// 阵风从海上 (后左) 吹向前右，带传播延迟
export function gustAt(x, z, t) {
  const o = TIMELINE.GUST_TRAVEL_ORIGIN, d = TIMELINE.GUST_DIR;
  const along = (x - o[0]) * d[0] + (z - o[2]) * d[2];
  let delay = Math.max(0, along / TIMELINE.GUST_SPEED);
  // 负延迟（阵风源点之前）不提前触发
  if (along < 0) delay = 0;
  const tau = mod(t - TIMELINE.GUST_START - delay, TIMELINE.GUST_PERIOD);
  // 周期末尾若刚好进入下一轮上升前，避免 wrap 误触发
  return gustEnvelope(tau);
}

// 风强度（0..1）：微风 + 阵风
export function windAt(x, z, t) {
  const breeze = 0.14 + 0.05 * Math.sin(t * 0.9 + x * 0.35 + z * 0.28);
  return clamp(breeze + 0.9 * gustAt(x, z, t), 0, 1.2);
}

// 全局（参考码头前沿）阵风强度，用于雨丝倾角
export function gustGlobal(t) {
  return gustAt(0, 4, t);
}

// 云遮日程度 0..1（周期 48s 一次，峰值在 53.4s）
export function cloudCover(t) {
  const ev = TIMELINE.CLOUD_EVENT;
  const dt = mod(t - ev.start, ev.period);
  const dur = ev.end - ev.start;
  const peakOff = ev.peak - ev.start;
  if (dt > dur) return 0;
  return smoothstep(0, peakOff, dt) * (1 - smoothstep(peakOff, dur, dt));
}

// 灯塔白天亮灯（天色骤暗时）
export function lighthouseOn(t) {
  return smoothstep(0.45, 0.8, cloudCover(t));
}

// 太阳光照强度系数（云影掠过时略暗）
export function sunFactor(t) {
  return 1 - 0.42 * smoothstep(0.05, 0.95, cloudCover(t));
}

// 多段平滑脉冲（通用）
export function pulse(t, t0, t1, t2, t3) {
  return smoothstep(t0, t1, t) * (1 - smoothstep(t2, t3, t));
}

export { clamp, smoothstep, mod, lerp };