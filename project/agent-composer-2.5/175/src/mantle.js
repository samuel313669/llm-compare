import { clamp, lerp, TAU } from './math.js';

export function createMantleField(w, h, count = 140) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * w,
      y: h * 0.35 + Math.random() * h * 0.55,
      age: Math.random() * 100,
    });
  }
  return { particles, w, h };
}

export function mantleVelocity(x, y, w, h, power, mode, t) {
  const yn = (y - h * 0.35) / (h * 0.6);
  const xn = x / w;
  let vx = Math.sin(yn * TAU * 1.2 + t * 0.35) * 18 * power;
  let vy = Math.cos(xn * TAU * 0.9 + t * 0.28) * 10 * power;
  if (mode.startsWith('convergent')) {
    vx += lerp(12, -22, xn) * power;
    vy -= 8 * power;
  } else if (mode === 'divergent') {
    vx += lerp(-18, 18, xn) * power * 0.6;
    vy -= 12 * power;
  } else if (mode === 'transform') {
    vx += 26 * power * (xn > 0.5 ? 1 : -1);
    vy += Math.sin(t * 2 + yn * 4) * 4;
  }
  return { vx, vy };
}

export function stepMantle(field, dt, power, mode, simTime) {
  for (const p of field.particles) {
    const { vx, vy } = mantleVelocity(p.x, p.y, field.w, field.h, power, mode, simTime);
    p.x += vx * dt;
    p.y += vy * dt;
    p.age += dt;
    if (p.x < 0) p.x = field.w;
    if (p.x > field.w) p.x = 0;
    if (p.y < field.h * 0.32) {
      p.y = field.h * 0.88;
      p.x = field.w * (0.35 + Math.random() * 0.3);
    }
    if (p.y > field.h * 0.92) p.y = field.h * 0.35;
  }
}

export function temperatureAt(x, y, w, h, power, mode, hotspot) {
  const yn = clamp((y - h * 0.3) / (h * 0.65), 0, 1);
  let T = lerp(1450, 420, yn) + Math.sin((x / w) * 8) * 40 * power;
  if (mode.startsWith('convergent')) T += (x > w * 0.55 ? 180 : 0) * power;
  if (mode === 'divergent') T += (1 - Math.abs(x / w - 0.5) * 2) * 220 * power;
  if (hotspot.active) {
    const dx = (x - hotspot.x) / w;
    T += Math.exp(-dx * dx * 40) * 350 * hotspot.intensity;
  }
  return T;
}

export function meltFraction(T) {
  const solidus = 900;
  const liquidus = 1250;
  return clamp((T - solidus) / (liquidus - solidus), 0, 1);
}