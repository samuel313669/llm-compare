import { intersectRayRect, intersectRayCircle } from "./geometry.js";

export function castSingleRay(ox, oy, angle, maxRange, objs) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = maxRange;
  let hit = false;
  for (let i = 0; i < objs.length; i++) {
    const obj = objs[i];
    const t =
      obj.kind === "circle"
        ? intersectRayCircle(ox, oy, dx, dy, obj)
        : intersectRayRect(ox, oy, dx, dy, obj);
    if (t < best) {
      best = t;
      hit = true;
    }
  }
  return { dist: Math.min(best, maxRange), hit: hit && best < maxRange - 1e-4 };
}