import { dot, add, scale, sub, len, norm } from './vec2.js';
import { BALL_RADIUS, innerBounds } from './table.js';

/**
 * Ray-circle intersection. Returns smallest t > epsilon or null.
 * @param {{x:number,y:number}} origin
 * @param {{x:number,y:number}} dir unit
 * @param {{x:number,y:number}} center
 * @param {number} radius
 */
export function rayCircleHit(origin, dir, center, radius) {
  const oc = sub(origin, center);
  const a = dot(dir, dir);
  if (a < 1e-12) return null;
  const b = 2 * dot(dir, oc);
  const c = dot(oc, oc) - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  let t1 = (-b - s) / (2 * a);
  let t2 = (-b + s) / (2 * a);
  const eps = 1e-4;
  if (t1 > eps) return t1;
  if (t2 > eps) return t2;
  return null;
}

/** Ray vs axis-aligned inner cushion segments (infinite lines clipped). */
export function rayCushionHit(origin, dir) {
  const b = innerBounds();
  const r = BALL_RADIUS;
  const lines = [
    { p: { x: b.left, y: b.top }, n: { x: 1, y: 0 }, minY: b.top, maxY: b.bottom },
    { p: { x: b.right, y: b.top }, n: { x: -1, y: 0 }, minY: b.top, maxY: b.bottom },
    { p: { x: b.left, y: b.top }, n: { x: 0, y: 1 }, minX: b.left, maxX: b.right },
    { p: { x: b.left, y: b.bottom }, n: { x: 0, y: -1 }, minX: b.left, maxX: b.right },
  ];
  let best = null;
  for (const wall of lines) {
    const denom = dot(dir, wall.n);
    if (Math.abs(denom) < 1e-9) continue;
    const w = sub(wall.p, origin);
    const t = dot(w, wall.n) / denom;
    if (t <= 1e-4) continue;
    const hit = add(origin, scale(dir, t));
    if (wall.minY != null && (hit.y < wall.minY - r || hit.y > wall.maxY + r)) continue;
    if (wall.minX != null && (hit.x < wall.minX - r || hit.x > wall.maxX + r)) continue;
    if (!best || t < best.t) best = { t, point: hit, normal: wall.n };
  }
  return best;
}

/**
 * First ball hit along cue aim from cue ball center (excluding cue id 0).
 * @param {{id:number,x:number,y:number}[]} balls
 * @param {{x:number,y:number}} cuePos
 * @param {{x:number,y:number}} aimDir unit
 */
export function firstBallHit(balls, cuePos, aimDir) {
  let best = null;
  for (const ball of balls) {
    if (ball.id === 0 || ball.pocketed) continue;
    const t = rayCircleHit(cuePos, aimDir, { x: ball.x, y: ball.y }, BALL_RADIUS * 2);
    if (t == null) continue;
    if (!best || t < best.t) best = { t, ball };
  }
  return best;
}

/**
 * Ghost ball position for cut shot prediction.
 */
export function ghostBallPosition(targetBall, aimDir, cuePos) {
  const toTarget = sub({ x: targetBall.x, y: targetBall.y }, cuePos);
  const tCenter = rayCircleHit(cuePos, aimDir, { x: targetBall.x, y: targetBall.y }, BALL_RADIUS * 2);
  if (tCenter == null) return null;
  const contact = add(cuePos, scale(aimDir, tCenter));
  const n = norm(sub(contact, { x: targetBall.x, y: targetBall.y }));
  return sub({ x: targetBall.x, y: targetBall.y }, scale(n, BALL_RADIUS * 2));
}

/** Post-collision directions (equal mass, frictionless) */
export function collisionDirections(cueDir, contactNormal) {
  const n = norm(contactNormal);
  const d = norm(cueDir);
  const dotND = dot(n, d);
  const targetOut = scale(n, dotND);
  const cueOut = sub(d, scale(n, dotND * 2));
  return { targetDir: norm(targetOut), cueDeflectDir: norm(cueOut) };
}

export function cueAimPrediction(balls, cueBall, aimDir) {
  const cuePos = { x: cueBall.x, y: cueBall.y };
  const ballHit = firstBallHit(balls, cuePos, aimDir);
  if (ballHit) {
    const ghost = ghostBallPosition(ballHit.ball, aimDir, cuePos);
    const contactN = ghost
      ? norm(sub({ x: ballHit.ball.x, y: ballHit.ball.y }, ghost))
      : aimDir;
    const dirs = collisionDirections(aimDir, contactN);
    return {
      type: 'ball',
      hitT: ballHit.t,
      targetBall: ballHit.ball,
      ghost,
      targetDir: dirs.targetDir,
      cueDeflectDir: dirs.cueDeflectDir,
    };
  }
  const cushion = rayCushionHit(cuePos, aimDir);
  if (cushion) {
    return { type: 'cushion', hitT: cushion.t, point: cushion.point, normal: cushion.normal };
  }
  return { type: 'none' };
}