// Master deterministic 56-second park event timeline & shared wave/physics helpers.
// All dynamic animations evaluate purely from time `t` so fps=3 and fps=60 are bit-for-bit consistent.

export const MASTER_CYCLE = 56.0;

export function fract(x) {
  return x - Math.floor(x);
}

export function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function detHash(a, b = 0, c = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

// Non-overlapping hero event windows inside each 56s cycle:
// - Fountain Show:   4.2s .. 8.6s
// - Wave Pool Surge: 8.8s .. 18.6s
// - Vertical Drop:  24.2s .. 27.6s
// - Rainbow Race:   30.8s .. 34.5s
// - Bucket Dump:    45.0s .. 49.5s
export function getMasterEvents(t) {
  const m = ((t % MASTER_CYCLE) + MASTER_CYCLE) % MASTER_CYCLE;

  // 1. Plaza Fountain Show
  const fountainActive = m >= 4.2 && m < 8.6;
  const fountainPhase = fountainActive ? clamp((m - 4.2) / 4.4, 0, 1) : 0;

  // 2. Super Wave Pool
  // Countdown counts 15 -> 0 leading into t=8.8s
  let waveCountdown = 0;
  if (m < 8.8) {
    waveCountdown = Math.ceil(8.8 - m);
  } else if (m >= 18.6) {
    waveCountdown = Math.ceil(56.0 - m + 8.8);
  }
  const waveLightsOn = m >= 8.2 && m < 15.0;
  const wavePreSwell = smoothstep(8.1, 8.8, m) * (1 - smoothstep(8.8, 9.5, m));

  // 3. Vertical Drop Capsule Launch
  const dropPhase = m >= 24.0 && m < 28.0 ? m - 24.0 : -1;
  // Countdown 0..1.3s -> trapdoor opens at 1.3s -> plunge 1.3..2.5s -> runout 2.5..3.6s
  const dropTrapOpen = dropPhase >= 1.3 && dropPhase < 3.0 ? smoothstep(1.3, 1.42, dropPhase) * (1 - smoothstep(2.6, 3.0, dropPhase)) : 0;

  // 4. Rainbow 6-Lane Mat Racer
  const raceElapsed = m >= 30.8 && m < 35.0 ? m - 30.8 : -1;

  // 5. Giant Tipping Bucket Dump
  // 45.0..46.0: pre-tip wobble; 46.0..47.4: full tip & cascade; 47.4..49.4: damped swing-back
  let bucketAngle = 0;
  let bucketDumpIntensity = 0;
  if (m >= 45.0 && m < 49.5) {
    const bt = m - 45.0;
    if (bt < 1.0) {
      // Wobble buildup before tipping
      bucketAngle = Math.sin(bt * Math.PI * 5.0) * 0.08 * bt;
    } else if (bt < 2.2) {
      // Rapid forward tip to ~110 deg (1.92 rad)
      const p = smoothstep(1.0, 1.55, bt);
      bucketAngle = p * 1.92;
      bucketDumpIntensity = smoothstep(1.15, 1.4, bt) * (1 - smoothstep(1.9, 2.35, bt));
    } else {
      // Return swing & damped oscillation
      const rt = bt - 2.2;
      const returnBase = (1 - smoothstep(0.0, 0.9, rt)) * 1.92;
      const rock = Math.exp(-rt * 1.8) * Math.sin(rt * 9.5) * 0.24 * smoothstep(0.4, 0.8, rt);
      bucketAngle = returnBase + rock;
    }
  } else {
    // Gentle gradual fill tilt
    const fillProg = m < 45.0 ? m / 45.0 : (m - 49.5) / 6.5;
    bucketAngle = fillProg * 0.08;
  }

  return {
    cycleTime: m,
    fountainActive,
    fountainPhase,
    waveCountdown,
    waveLightsOn,
    wavePreSwell,
    dropPhase,
    dropTrapOpen,
    raceElapsed,
    bucketAngle,
    bucketDumpIntensity,
  };
}

// Analytical wave height inside Super Wave Pool (z in [-28, +28])
// Synchronized between WaterSystem vertex shader, foam tiles, and floating swim rings!
export const WAVE_LAUNCH_TIMES = [8.8, 9.8, 10.8, 11.8, 12.8];
export const WAVE_SPEED = 9.6;

export function getWavePoolSurfaceY(x, z, t) {
  const m = ((t % MASTER_CYCLE) + MASTER_CYCLE) % MASTER_CYCLE;
  // Base calm summer ripple
  let y = -0.25 + Math.sin(x * 0.22 + t * 2.1) * 0.04 + Math.cos(z * 0.26 - t * 1.7) * 0.035;

  // Pre-wave deep-end swell
  if (m >= 8.0 && m < 9.6) {
    const deepMask = smoothstep(-8, -28, z);
    const swell = Math.sin(clamp((m - 8.0) / 1.6, 0, 1) * Math.PI);
    y += deepMask * swell * 0.42;
  }

  // 5 progressive waves moving from z = -28 toward beach z = +26
  for (let w = 0; w < WAVE_LAUNCH_TIMES.length; w++) {
    const lt = WAVE_LAUNCH_TIMES[w];
    const age = m - lt;
    if (age >= -0.2 && age <= 6.2) {
      const waveZ = -28.0 + age * WAVE_SPEED;
      const dist = z - waveZ;
      const width = 4.2;
      if (Math.abs(dist) < width * 2.2) {
        const ampGrow = 0.55 + w * 0.14; // each wave taller than the last
        const shoalFactor = 1.0 + smoothstep(6, 22, z) * 0.45 - smoothstep(22, 28, z) * 0.85;
        const env = Math.exp(-(dist * dist) / (width * width));
        // Asymmetric steep front as wave hits shallow end
        const crestShape = env * (1.0 - 0.25 * clamp(dist / width, -1, 1));
        y += ampGrow * shoalFactor * crestShape;
      }
    }
  }
  return y;
}
