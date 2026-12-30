import { dot, len, norm, scale, sub, add } from './vec2.js';
import { BALL_RADIUS, TABLE, innerBounds, pocketCenters } from './table.js';

export const SUBSTEPS = 8;
export const LINEAR_DRAG = 0.988;
export const MIN_SPEED = 0.04;
export const POCKET_PULL = 0.35;

/**
 * @typedef {{ id: number, x: number, y: number, vx: number, vy: number, active: boolean, pocketed: boolean, sinking?: number }}
 * BallState
 */

export function createBall(id, x, y) {
  return { id, x, y, vx: 0, vy: 0, active: true, pocketed: false };
}

function separateBalls(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let d = Math.hypot(dx, dy);
  const minD = BALL_RADIUS * 2;
  if (d < 1e-9) {
    b.x += 0.01;
    d = Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (d < minD) {
    const nx = dx / d;
    const ny = dy / d;
    const overlap = (minD - d) * 0.5;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
  }
}

/** Equal-mass elastic collision along normal. */
export function resolveBallCollision(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d >= BALL_RADIUS * 2 - 1e-6) return false;
  const nx = dx / (d || 1);
  const ny = dy / (d || 1);
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const velAlongNormal = rvx * nx + rvy * ny;
  if (velAlongNormal > 0) {
    separateBalls(a, b);
    return true;
  }
  const j = -(1 + 1) * velAlongNormal * 0.5;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;
  separateBalls(a, b);
  return true;
}

function resolveCushion(ball) {
  const b = innerBounds();
  const r = BALL_RADIUS;
  const e = TABLE.cushionRestitution;
  let hit = false;
  if (ball.x - r < b.left) {
    ball.x = b.left + r;
    ball.vx = -ball.vx * e;
    hit = true;
  } else if (ball.x + r > b.right) {
    ball.x = b.right - r;
    ball.vx = -ball.vx * e;
    hit = true;
  }
  if (ball.y - r < b.top) {
    ball.y = b.top + r;
    ball.vy = -ball.vy * e;
    hit = true;
  } else if (ball.y + r > b.bottom) {
    ball.y = b.bottom - r;
    ball.vy = -ball.vy * e;
    hit = true;
  }
  return hit;
}

function tryPocket(ball, pockets) {
  if (ball.pocketed) return;
  for (const p of pockets) {
    const d = Math.hypot(ball.x - p.x, ball.y - p.y);
    if (d < TABLE.pocketRadius - BALL_RADIUS * 0.3) {
      if (d < TABLE.pocketCaptureDist + BALL_RADIUS * 0.2) {
        ball.pocketed = true;
        ball.active = false;
        ball.sinking = 1;
        ball.vx = 0;
        ball.vy = 0;
        return;
      }
      const dir = norm(sub(p, { x: ball.x, y: ball.y }));
      ball.vx += dir.x * POCKET_PULL;
      ball.vy += dir.y * POCKET_PULL;
    }
  }
}

function applyFriction(ball) {
  ball.vx *= LINEAR_DRAG;
  ball.vy *= LINEAR_DRAG;
  const s = len({ x: ball.vx, y: ball.vy });
  if (s < MIN_SPEED) {
    ball.vx = 0;
    ball.vy = 0;
  }
}

/** Single sub-step integration. */
export function physicsSubstep(balls) {
  const active = balls.filter((b) => b.active && !b.pocketed);
  const pockets = pocketCenters();
  for (const ball of active) {
    ball.x += ball.vx;
    ball.y += ball.vy;
    resolveCushion(ball);
    tryPocket(ball, pockets);
    applyFriction(ball);
  }
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      resolveBallCollision(active[i], active[j]);
    }
  }
}

export function stepPhysics(balls, substeps = SUBSTEPS) {
  for (let s = 0; s < substeps; s++) physicsSubstep(balls);
}

export function allStopped(balls) {
  return balls
    .filter((b) => b.active && !b.pocketed)
    .every((b) => len({ x: b.vx, y: b.vy }) < MIN_SPEED + 1e-6);
}

export function strikeCueBall(cue, dir, power) {
  const d = norm(dir);
  const maxV = 28;
  cue.vx = d.x * power * maxV;
  cue.vy = d.y * power * maxV;
}

/** Relative impact speed for audio. */
export function impactSpeed(b1, b2, nx, ny) {
  const rvx = b2.vx - b1.vx;
  const rvy = b2.vy - b1.vy;
  return Math.abs(rvx * nx + rvy * ny);
}

export function ballBallPairs(balls) {
  const active = balls.filter((b) => b.active && !b.pocketed);
  const pairs = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < BALL_RADIUS * 2 + 0.01) pairs.push([a, b]);
    }
  }
  return pairs;
}