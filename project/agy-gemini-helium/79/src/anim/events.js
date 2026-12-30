// Autonomous Event Director enforcing "同一时刻最多只有一件明显的事发生".
// Uses a deterministic 56-second cycle that works seamlessly in both live mode and videoExport tour!

import { clamp, smoothstep } from '../math.js';

export const CYCLE_DURATION = 56.0;

export function sampleWaveHeight(x, z, time, ev) {
  // Analytical water height inside the fan-shaped Super Wave Pool (Z: -8..+28)
  // Calm ambient ripples always exist; during active wave train, 5 rolling packets propagate -Z -> +Z!
  let h = Math.sin(z * 0.55 - time * 1.8 + x * 0.12) * 0.05 + Math.cos(x * 0.35 + time * 1.1) * 0.03;
  let foam = 0;
  if (ev.waveActive) {
    const wt = ev.waveLocalT; // 0 .. 7.5s
    const shallow = clamp((z - (-8)) / 36, 0, 1); // 0=deep, 1=beach
    const speed = 7.2; // m/s toward +Z beach
    for (let w = 0; w < 5; w++) {
      const start = w * 1.05;
      const frontZ = -8 + (wt - start) * speed;
      const dz = z - frontZ;
      if (dz > -6 && dz < 4.5 && wt > start - 0.5) {
        const amp = (0.38 + w * 0.14) * (0.7 + 0.55 * shallow);
        const crest = Math.exp(-(dz * dz) / (3.2 - shallow * 1.4));
        const envelope = smoothstep(0.0, 0.7, wt - start) * (1 - smoothstep(26.5, 31.5, frontZ));
        const contrib = amp * crest * envelope;
        h += contrib;
        if (crest > 0.45 && envelope > 0.2) {
          foam = Math.max(foam, (crest - 0.45) * 1.8 * (0.4 + shallow * 0.85) * envelope);
        }
      }
    }
    // Thin white swash foam washing up beach (Z: 24..28.5)
    if (z > 23 && wt > 3.5) {
      foam = Math.max(foam, 0.55 * smoothstep(23, 27.5, z) * smoothstep(3.5, 5.0, wt));
    }
  }
  return { h, foam };
}

export function evaluateEvents(time) {
  const c = ((time % CYCLE_DURATION) + CYCLE_DURATION) % CYCLE_DURATION;

  // 1. Plaza Fountain Show: 4.5..9.5s (peaking smoothly)
  const fountainActive = c >= 4.5 && c < 9.5;
  const fountainPhase = fountainActive ? (c - 4.5) / 5.0 : 0;

  // 2. Super Wave Train: 8.5..16.2s (subtle tail)
  const waveActive = c >= 8.2 && c < 16.5;
  const waveLocalT = waveActive ? c - 8.2 : -1;
  const waveCountdown = waveActive ? 0 : (c < 8.2 ? 8.2 - c : CYCLE_DURATION - c + 8.2);

  // 3. Vertical Drop Launch Capsule: 20.5..25.8s
  // 20.5..22.2: countdown ticks 3-2-1, 22.2: trapdoor opens & drops!
  const dropActive = c >= 20.2 && c < 25.8;
  const dropLocalT = dropActive ? c - 20.2 : -1;
  const dropCountdown = dropActive && dropLocalT < 2.0 ? 3 - Math.floor(dropLocalT / 0.66) : 0;
  const trapdoorOpen = dropActive && dropLocalT >= 2.0 && dropLocalT < 4.5;
  const dropTubeProgress = dropActive && dropLocalT >= 2.0 ? clamp((dropLocalT - 2.0) / 2.6, 0, 1) : 0;

  // 4. Rainbow 6-Lane Race: 32.0..37.2s
  const raceActive = c >= 31.8 && c < 38.0;
  const raceLocalT = raceActive ? c - 31.8 : -1;
  const raceProgress = raceActive ? clamp((raceLocalT - 0.5) / 3.8, 0, 1) : 0;
  // Slightly different per-lane racing profiles so finish order looks lively and authentic!
  const laneFinishOrder = [4, 2, 1, 5, 3, 6]; // ranks 1..6 assigned per lane
  const laneSpeeds = [1.0, 1.07, 1.12, 0.96, 1.04, 0.92];
  const raceRanks = laneFinishOrder.map((r, i) => (raceProgress * laneSpeeds[i] >= 0.96 ? r : 0));

  // 5. Splash Castle Giant Tipping Bucket: 39.8..45.8s
  // Slow filling 0..39.8s, wobble 39.8..40.8s, tip dump 40.8..43.6s, swing back & damp 43.6..45.8s
  let bucketAngle = 0; // radians around X axis (+ pours forward toward +Z)
  let bucketPour = 0;
  let bucketFill = c < 39.8 ? clamp(c / 39.8, 0.15, 1.0) : (c < 45.8 ? 1.0 - smoothstep(40.8, 43.2, c) : clamp((c - 45.8) / 10.0, 0.05, 0.2));
  if (c >= 39.8 && c < 40.8) {
    // Anticipation wobble before tip!
    const u = c - 39.8;
    bucketAngle = Math.sin(u * 14.0) * 0.12 * smoothstep(0, 0.6, u);
    bucketPour = 0.22 * smoothstep(0.3, 1.0, u);
  } else if (c >= 40.8 && c < 43.4) {
    const u = c - 40.8;
    bucketAngle = smoothstep(0, 0.55, u) * 1.95;
    bucketPour = (1.0 - smoothstep(1.9, 2.6, u)) * 1.0;
  } else if (c >= 43.4 && c < 46.2) {
    const u = c - 43.4;
    const ret = 1.95 * (1 - smoothstep(0, 1.1, u));
    const damp = Math.exp(-u * 1.9) * Math.sin(u * 8.5) * 0.25;
    bucketAngle = Math.max(-0.22, ret + damp);
    bucketPour = Math.max(0, 0.25 * (1 - u / 0.8));
  }

  return {
    cycleTime: c,
    fountainActive,
    fountainPhase,
    waveActive,
    waveLocalT,
    waveCountdown,
    dropActive,
    dropLocalT,
    dropCountdown,
    trapdoorOpen,
    dropTubeProgress,
    raceActive,
    raceLocalT,
    raceProgress,
    raceRanks,
    laneSpeeds,
    bucketAngle,
    bucketPour,
    bucketFill,
    // Subtle cloud shadow offset moving steadily across park
    cloudOffset: [time * 2.1, time * 0.9],
  };
}
