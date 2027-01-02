import { clamp, smoothstep } from './voxel.js';

export const CYCLE = 60;

export const SCHEDULE = {
  wave: { start: 0.0, end: 17.0 },
  rainbow: { start: 18.0, end: 22.0 },
  bucket: { start: 24.0, end: 30.0 },
  vertical: { start: 32.0, end: 36.5 },
  fountain: { start: 40.0, end: 48.0 },
};

export function cyclePhase(t) {
  return ((t % CYCLE) + CYCLE) % CYCLE;
}

/** Wave-pool show state at absolute scene time t. */
export function waveState(t) {
  const phase = cyclePhase(t);
  let active = false;
  let amp = 0;
  let waveNumber = 0;
  let ramp = 0;
  if (phase >= 0.2 && phase <= 16.9) {
    active = phase > 0.8 && phase < 16.2;
    if (phase < 1.3) ramp = smoothstep(0.2, 1.3, phase);
    else if (phase > 15.6) ramp = 1 - smoothstep(15.6, 16.9, phase);
    else ramp = 1;
    amp = ramp;
    if (active) waveNumber = clamp(Math.floor((phase - 1.2) / 2.0) + 1, 1, 5);
  }
  const nextIn = phase < 0.2 ? 0.2 - phase : phase > 16.9 ? CYCLE - phase + 0.2 : 0;
  return { phase, active, amp, ramp, waveNumber, nextIn };
}

/** Countdown (seconds) until the next wave show begins. */
export function waveCountdown(t) {
  const phase = cyclePhase(t);
  if (phase >= 0.2 && phase <= 16.9) return 0;
  if (phase < 0.2) return 0.2 - phase;
  return CYCLE - phase + 0.2;
}

export function waveShowPhaseWindow(phase) {
  return phase >= 0.2 && phase <= 16.9;
}

export function rainbowRaceState(t) {
  const p = cyclePhase(t);
  const s = SCHEDULE.rainbow;
  if (p < s.start || p > s.end) return { active: false, u: 0, finished: false, rankLit: 0 };
  const u = clamp((p - s.start) / 3.15, 0, 1);
  const ranks = clamp(Math.floor((p - s.start - 3.1) * 4) + 1, 0, 6);
  return { active: true, u, finished: u >= 1, rankLit: ranks };
}

export function bucketState(t) {
  const p = cyclePhase(t);
  const s = SCHEDULE.bucket;
  // returns angle (rad), pour (0..1), wobble, fill (0..1)
  // fill continuously since the last tip
  const sincePour = p > 27.8 ? p - 27.8 : CYCLE - 27.8 + p;
  const fill = clamp(sincePour / (CYCLE - 3.0), 0.05, 1.0);
  if (p < 25.0 || p > 29.8) {
    return { angle: 0, pour: 0, wobble: 0, fill, phase: p, active: false };
  }
  if (p < 25.85) {
    const k = (p - 25.0) / 0.85;
    const wobble = Math.sin(k * Math.PI * 4) * 0.13 * smoothstep(0, 0.25, k) * smoothstep(0, 0.2, 1 - k);
    return { angle: wobble, pour: 0, wobble, fill: 1, phase: p, active: true, stage: 'wobble' };
  }
  if (p < 26.45) {
    const k = smoothstep(0, 1, (p - 25.85) / 0.6);
    return { angle: k * 2.28, pour: k, wobble: 0, fill: 1, phase: p, active: true, stage: 'tip' };
  }
  if (p < 27.85) {
    return { angle: 2.28, pour: 1, wobble: Math.sin((p - 26.45) * 9) * 0.035, fill: 0.2, phase: p, active: true, stage: 'pour' };
  }
  const k = (p - 27.85) / 1.95;
  const damp = Math.exp(-k * 3.1);
  const angle = 2.28 * (1 - smoothstep(0, 1, k)) + Math.sin(k * Math.PI * 5.2) * 0.3 * damp;
  return { angle: Math.max(0, angle), pour: 1 - smoothstep(0, 0.35, k), wobble: 0, fill: 0.15, phase: p, active: true, stage: 'settle' };
}

export function verticalState(t) {
  const p = cyclePhase(t);
  if (p >= 32.0 && p <= 36.8) {
    return {
      active: true,
      phase: p,
      loading: p < 33.6,
      countdown: p >= 33.4 && p < 35.0 ? Math.ceil(35.0 - p) : 0,
      lights: clamp(Math.floor((p - 33.4) * 5), 0, 4),
      trapOpen: p >= 35.0,
      dropT: Math.max(0, p - 35.0),
    };
  }
  return { active: false, phase: p, loading: false, countdown: 0, lights: 0, trapOpen: false, dropT: 0 };
}

export function fountainShowState(t) {
  const p = cyclePhase(t);
  const s = SCHEDULE.fountain;
  return {
    active: p >= s.start && p <= s.end,
    u: p >= s.start && p <= s.end ? (p - s.start) / (s.end - s.start) : 0,
    phase: p,
  };
}