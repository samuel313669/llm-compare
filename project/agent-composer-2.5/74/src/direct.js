import { clamp, lerp, smoother, smoothstep, catmullRom3 } from './math.js';

export const DURATION = 78;

export function loopTime(t) {
  const d = DURATION;
  return ((t % d) + d) % d;
}

export function fleetTravel(t) {
  // continuous forward travel with late-loop acceleration
  const cruise = 18;
  const boost = smoother(smoothstep(64, 74, t));
  return cruise * t + boost * 42 * Math.max(0, t - 64);
}

export function thrustAmount(t) {
  const idle = 0.55 + 0.08 * Math.sin(t * 1.7);
  const fire = smoothstep(50, 54, t) * (1 - smoothstep(63, 66, t)) * 0.15;
  const boost = smoother(smoothstep(64.5, 73, t));
  const open = 1 - smoothstep(0, 6, t);
  return idle + fire + boost * 0.85 + open * 0.35;
}

export function shieldOpen(t, delay) {
  const start = 63.2 + delay;
  const up = smoother(smoothstep(start, start + 2.4, t));
  const fade = 1 - smoother(smoothstep(0.2 + delay * 0.15, 5.5, t));
  if (t < 8) return Math.max(fade, 0);
  return up;
}

export function formationSpread(t) {
  const out = smoother(smoothstep(46, 52, t));
  const back = smoother(smoothstep(62, 70, t));
  return out * (1 - back);
}

export function beamPower(t) {
  const charge = smoothstep(51.2, 53.0, t);
  const fire = smoothstep(53.0, 53.4, t) * (1 - smoothstep(57.6, 58.6, t));
  return charge * 0.35 + fire;
}

export function pulsePower(t) {
  return smoothstep(54.4, 55.0, t) * (1 - smoothstep(60.2, 61.2, t));
}

export function pdPower(t) {
  return smoothstep(56.0, 56.4, t) * (1 - smoothstep(61.0, 62.0, t));
}

export function missilePower(t) {
  return smoothstep(55.2, 55.6, t) * (1 - smoothstep(62.4, 63.4, t));
}

export function asteroidBreak(t, kind) {
  if (kind === 'beam') return smoothstep(54.2, 57.8, t);
  if (kind === 'pulse') return smoothstep(56.4, 59.6, t);
  if (kind === 'pd') return smoothstep(57.6, 61.0, t);
  if (kind === 'missile') return smoothstep(58.8, 62.2, t);
  return 0;
}

const _p = { x: 0, y: 0, z: 0 };
const _l = { x: 0, y: 0, z: 0 };

function shot(t, t0, t1, posKeys, lookKeys, fov0, fov1) {
  const u = smoother((t - t0) / (t1 - t0));
  catmullRom3(_p, posKeys, u);
  catmullRom3(_l, lookKeys, u);
  return {
    px: _p.x, py: _p.y, pz: _p.z,
    lx: _l.x, ly: _l.y, lz: _l.z,
    fov: lerp(fov0, fov1, u),
    interior: 0,
  };
}

export function cameraAt(t, flagshipZ) {
  const z = flagshipZ;
  // All camera coordinates are formation-relative; caller adds fleet travel on Z.
  if (t < 7.2) {
    return shot(t, 0, 7.2, [
      { x: 90, y: 48, z: z - 420 },
      { x: 70, y: 36, z: z - 360 },
      { x: 40, y: 28, z: z - 300 },
      { x: 10, y: 22, z: z - 250 },
    ], [
      { x: 0, y: 8, z: z + 80 },
      { x: 0, y: 10, z: z + 140 },
      { x: -10, y: 6, z: z + 200 },
      { x: 0, y: 4, z: z + 260 },
    ], 52, 48);
  }
  if (t < 16.4) {
    const s = shot(t, 7.2, 16.4, [
      { x: -210, y: 18, z: z + 40 },
      { x: -150, y: 8, z: z + 180 },
      { x: -90, y: 22, z: z + 360 },
      { x: -40, y: 36, z: z + 520 },
      { x: 30, y: 20, z: z + 610 },
    ], [
      { x: -80, y: 6, z: z + 80 },
      { x: -20, y: 10, z: z + 220 },
      { x: 0, y: 8, z: z + 300 },
      { x: 0, y: 0, z: z + 200 },
      { x: 0, y: -6, z: z + 80 },
    ], 50, 42);
    return s;
  }
  if (t < 24.2) {
    const s = shot(t, 16.4, 24.2, [
      { x: 210, y: 6, z: z + 40 },
      { x: 168, y: -2, z: z + 10 },
      { x: 128, y: -6, z: z - 40 },
      { x: 96, y: -4, z: z - 140 },
      { x: 78, y: 0, z: z - 250 },
    ], [
      { x: 140, y: 0, z: z - 10 },
      { x: 110, y: -4, z: z - 50 },
      { x: 80, y: -2, z: z - 140 },
      { x: 74, y: 0, z: z - 240 },
      { x: 70, y: 2, z: z - 320 },
    ], 55, 50);
    s.interior = smoothstep(18.5, 20.5, t);
    return s;
  }
  if (t < 32.0) {
    const s = shot(t, 24.2, 32.0, [
      { x: 36, y: 58, z: z + 250 },
      { x: 18, y: 62, z: z + 290 },
      { x: -22, y: 70, z: z + 310 },
      { x: -8, y: 54, z: z + 340 },
      { x: 10, y: 50, z: z + 300 },
    ], [
      { x: 0, y: 52, z: z + 320 },
      { x: 0, y: 50, z: z + 360 },
      { x: 0, y: 48, z: z + 400 },
      { x: 0, y: 20, z: z + 520 },
      { x: 0, y: 10, z: z + 200 },
    ], 58, 52);
    s.interior = 1;
    return s;
  }
  if (t < 40.2) {
    const s = shot(t, 32.0, 40.2, [
      { x: 70, y: -40, z: z - 40 },
      { x: 40, y: 10, z: z - 10 },
      { x: -20, y: 70, z: z + 20 },
      { x: 10, y: 110, z: z + 40 },
      { x: 50, y: 40, z: z + 10 },
    ], [
      { x: 0, y: 8, z: z + 5 },
      { x: 0, y: 20, z: z + 5 },
      { x: 0, y: 30, z: z + 5 },
      { x: 0, y: 10, z: z + 5 },
      { x: 0, y: 0, z: z - 20 },
    ], 60, 54);
    s.interior = 1;
    return s;
  }
  if (t < 47.4) {
    const s = shot(t, 40.2, 47.4, [
      { x: -78, y: -8, z: z - 280 },
      { x: -80, y: -4, z: z - 180 },
      { x: -76, y: 2, z: z - 60 },
      { x: -74, y: 0, z: z + 40 },
      { x: -70, y: -6, z: z + 90 },
    ], [
      { x: -78, y: -6, z: z - 160 },
      { x: -78, y: -4, z: z - 40 },
      { x: -78, y: 0, z: z + 60 },
      { x: -70, y: 4, z: z + 140 },
      { x: -40, y: 0, z: z + 40 },
    ], 56, 50);
    s.interior = 1;
    return s;
  }
  if (t < 52.0) {
    return shot(t, 47.4, 52.0, [
      { x: 40, y: 30, z: z + 80 },
      { x: 120, y: 40, z: z + 160 },
      { x: 180, y: 36, z: z + 280 },
      { x: 160, y: 28, z: z + 420 },
    ], [
      { x: 0, y: 8, z: z + 200 },
      { x: 40, y: 10, z: z + 360 },
      { x: 80, y: 6, z: z + 620 },
      { x: 90, y: 0, z: z + 780 },
    ], 48, 44);
  }
  if (t < 63.2) {
    return shot(t, 52.0, 63.2, [
      { x: 150, y: 34, z: z + 460 },
      { x: 90, y: 22, z: z + 560 },
      { x: 40, y: 18, z: z + 680 },
      { x: 70, y: 26, z: z + 760 },
      { x: 110, y: 30, z: z + 700 },
    ], [
      { x: 90, y: 0, z: z + 820 },
      { x: 100, y: -4, z: z + 860 },
      { x: 110, y: -8, z: z + 900 },
      { x: 80, y: 0, z: z + 880 },
      { x: 20, y: 8, z: z + 400 },
    ], 46, 50);
  }
  if (t < 70.4) {
    return shot(t, 63.2, 70.4, [
      { x: 110, y: 30, z: z + 700 },
      { x: 40, y: 50, z: z + 240 },
      { x: -30, y: 40, z: z - 40 },
      { x: -80, y: 36, z: z - 220 },
    ], [
      { x: 20, y: 8, z: z + 400 },
      { x: 0, y: 10, z: z + 80 },
      { x: 0, y: 6, z: z - 40 },
      { x: 0, y: 4, z: z + 40 },
    ], 50, 54);
  }
  return shot(t, 70.4, 78.0, [
    { x: -80, y: 36, z: z - 220 },
    { x: -20, y: 44, z: z - 320 },
    { x: 50, y: 50, z: z - 400 },
    { x: 90, y: 48, z: z - 420 },
  ], [
    { x: 0, y: 4, z: z + 40 },
    { x: 0, y: 8, z: z + 80 },
    { x: 0, y: 8, z: z + 90 },
    { x: 0, y: 8, z: z + 80 },
  ], 54, 52);
}

export function shuttleState(t, i, hangarMouth, bay) {
  // each shuttle loops a leave / escort / return cycle with phase offset
  const period = 18;
  const u = ((t + i * 2.4) % period) / period;
  const side = i % 2 === 0 ? 1 : -1;
  if (u < 0.22) {
    const k = u / 0.22;
    return {
      x: lerp(bay.x, hangarMouth.x + 18, k),
      y: lerp(bay.y, hangarMouth.y, k),
      z: lerp(bay.z, hangarMouth.z + 10, k),
      yaw: 0.2 * side,
    };
  }
  if (u < 0.62) {
    const k = (u - 0.22) / 0.4;
    return {
      x: hangarMouth.x + 30 + Math.sin(k * 6 + i) * 16 * side,
      y: hangarMouth.y + 10 + Math.sin(k * 4 + i) * 8,
      z: hangarMouth.z + 40 + k * 280,
      yaw: 0,
    };
  }
  if (u < 0.82) {
    const k = (u - 0.62) / 0.2;
    return {
      x: lerp(hangarMouth.x + 40, hangarMouth.x + 10, k),
      y: lerp(hangarMouth.y + 8, hangarMouth.y, k),
      z: lerp(hangarMouth.z + 320, hangarMouth.z, k),
      yaw: Math.PI,
    };
  }
  const k = (u - 0.82) / 0.18;
  return {
    x: lerp(hangarMouth.x, bay.x, k),
    y: lerp(hangarMouth.y, bay.y, k),
    z: lerp(hangarMouth.z, bay.z, k),
    yaw: Math.PI,
  };
}
