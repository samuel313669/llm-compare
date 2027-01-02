import { MAP_W, MAP_H, TILE } from "./tiles.mjs";

/**
 * Torch flicker noise (deterministic per frame).
 * @param {number} t frame/ms
 * @param {number} sx
 * @param {number} sy
 */
export function flickerNoise(t, sx, sy) {
  const v = Math.sin(t * 0.009 + sx * 12.9898 + sy * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 0.35 + 0.75;
}

/**
 * Light intensity 0..1 at cell from point light with radial falloff.
 */
export function lightAt(dx, dy, radius, flicker = 1) {
  const d2 = dx * dx + dy * dy;
  const r2 = radius * radius;
  if (d2 > r2) return 0;
  const d = Math.sqrt(d2);
  const core = Math.max(0, 1 - d / radius);
  return Math.min(1, core * core * flicker);
}

/**
 * @param {{x:number,y:number,r:number,kind?:string}[]} lights
 * @param {number} px tile x
 * @param {number} py tile y
 * @param {number} t time
 */
export function sampleLights(lights, px, py, t) {
  let warm = 0;
  for (const L of lights) {
    const flicker = L.kind === "torch" ? flickerNoise(t, L.x, L.y) : 1;
    warm = Math.max(warm, lightAt(px - L.x, py - L.y, L.r, flicker));
  }
  return warm;
}

/**
 * Collect wall torches + player torch from grid/entities.
 * @param {Uint8Array[]} grid
 * @param {{x:number,y:number}} player
 * @param {number} floor
 */
export function gatherLights(grid, player, floor = 1) {
  const lights = [
    { x: player.x, y: player.y, r: 7 + floor * 0.2, kind: "torch" },
  ];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (grid[y][x] === TILE.TORCH) {
        lights.push({ x, y, r: 5.5, kind: "torch" });
      }
    }
  }
  return lights;
}