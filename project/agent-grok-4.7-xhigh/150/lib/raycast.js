import { intersectRayRect, intersectRayCircle, sampleGaussian } from "./geometry.js";

export function castSingleRay(ox, oy, angle, maxRange, objs) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = maxRange;
  let hit = false;
  let hitObj = null;
  for (let i = 0; i < objs.length; i++) {
    const obj = objs[i];
    const t =
      obj.kind === "circle"
        ? intersectRayCircle(ox, oy, dx, dy, obj)
        : intersectRayRect(ox, oy, dx, dy, obj);
    if (t < best) {
      best = t;
      hit = true;
      hitObj = obj;
    }
  }
  const dist = Math.min(best, maxRange);
  return {
    dist,
    hit: hit && best < maxRange - 1e-4,
    hitObj,
    hx: ox + dist * dx,
    hy: oy + dist * dy,
  };
}

export function scanLidar(ox, oy, theta, beams, maxRange, objs, noiseSigma = 0) {
  const hits = [];
  const n = Math.max(8, beams | 0);
  for (let i = 0; i < n; i++) {
    const rel = (i / n) * Math.PI * 2;
    const ang = theta + rel;
    const raw = castSingleRay(ox, oy, ang, maxRange, objs);
    let dist = raw.dist;
    if (noiseSigma > 0) {
      dist = Math.max(0.04, Math.min(maxRange, dist + sampleGaussian() * noiseSigma));
    }
    hits.push({
      relAngle: rel,
      angle: ang,
      dist,
      hit: raw.hit,
      hx: ox + dist * Math.cos(ang),
      hy: oy + dist * Math.sin(ang),
    });
  }
  return hits;
}
