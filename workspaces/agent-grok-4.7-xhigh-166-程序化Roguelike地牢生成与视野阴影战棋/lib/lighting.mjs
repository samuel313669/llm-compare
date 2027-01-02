import { MAP_W, MAP_H } from "./tiles.mjs";

/** Smooth value-noise flicker in a warm torch range. */
export function flickerNoise(timeMs, seed, salt = 0) {
  const t = timeMs * 0.001;
  const s = (seed + salt * 17) * 0.137;
  const a = Math.sin(t * 7.3 + s) * 0.5 + 0.5;
  const b = Math.sin(t * 13.1 + s * 2.1) * 0.5 + 0.5;
  const c = Math.sin(t * 3.7 + s * 0.7 + salt) * 0.5 + 0.5;
  const n = a * 0.5 + b * 0.3 + c * 0.2;
  return 0.78 + n * 0.28;
}

/** Quadratic radial falloff. Returns 0 outside radius. */
export function lightAt(dx, dy, radius, intensity = 1) {
  const d = Math.hypot(dx, dy);
  if (d >= radius) return 0;
  const t = 1 - d / radius;
  return intensity * t * t;
}

export function sampleLights(lights, x, y, timeMs = 0) {
  let sum = 0;
  for (const L of lights) {
    const flick = L.flicker === false ? 1 : flickerNoise(timeMs, L.seed || 1, L.x * 13 + L.y);
    sum += lightAt(x - L.x, y - L.y, L.radius, (L.intensity || 1) * flick);
  }
  return Math.min(1.35, sum);
}

export function buildLightMap(lights, visible, w = MAP_W, h = MAP_H, timeMs = 0) {
  const map = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (visible && !visible[i]) continue;
      map[i] = sampleLights(lights, x, y, timeMs);
    }
  }
  return map;
}

export function torchLightsFromDungeon(dungeon, player, timeMs = 0) {
  const lights = [
    {
      x: player.x,
      y: player.y,
      radius: player.torchRadius || 8,
      intensity: 1.05,
      seed: 3,
      flicker: true,
    },
  ];
  for (const t of dungeon.torches || []) {
    lights.push({
      x: t.x,
      y: t.y,
      radius: 6.5,
      intensity: 0.92,
      seed: t.x * 31 + t.y,
      flicker: true,
    });
  }
  void timeMs;
  return lights;
}
