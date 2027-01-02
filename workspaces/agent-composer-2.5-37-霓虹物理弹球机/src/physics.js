/**
 * Hand-written 2D pinball physics: 8 sub-steps, position projection, velocity clamp.
 */
import { V, clamp } from './math.js';

export const PHYS = {
  SUB_STEPS: 8,
  GRAVITY: 2200,
  MAX_SPEED: 5200,
  BALL_RADIUS: 14,
  BALL_MASS: 1,
  RESTITUTION_DEFAULT: 0.42,
  FRICTION: 0.04,
};

export function createBall(x, y) {
  return {
    id: crypto.randomUUID?.() ?? String(Math.random()),
    x,
    y,
    vx: 0,
    vy: 0,
    r: PHYS.BALL_RADIUS,
    mass: PHYS.BALL_MASS,
    active: true,
  };
}

/** Static line segment wall */
export function segment(ax, ay, bx, by, restitution = PHYS.RESTITUTION_DEFAULT) {
  return { type: 'segment', ax, ay, bx, by, restitution, oneWay: null };
}

/** One-way segment: normal must point from allowed side */
export function oneWaySegment(ax, ay, bx, by, nx, ny, restitution = 0.35) {
  return { type: 'segment', ax, ay, bx, by, restitution, oneWay: { nx, ny } };
}

/** Rotating flipper segment from pivot */
export function flipper(pivotX, pivotY, length, angle, restAngle, pressedAngle, angularSpeed) {
  return {
    type: 'flipper',
    pivotX,
    pivotY,
    length,
    angle,
    restAngle,
    pressedAngle,
    angularSpeed,
    omega: 0,
    pressed: false,
    restitution: 0.55,
  };
}

function flipperEndpoints(f) {
  const ex = f.pivotX + Math.cos(f.angle) * f.length;
  const ey = f.pivotY + Math.sin(f.angle) * f.length;
  return { ax: f.pivotX, ay: f.pivotY, bx: ex, by: ey };
}

function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby + 1e-8), 0, 1);
  return { x: ax + abx * t, y: ay + aby * t, t };
}

function segmentNormal(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const n = V.norm({ x: -dy, y: dx });
  return n;
}

/**
 * Resolve circle vs segment with optional surface velocity at contact (flipper tip).
 */
export function resolveCircleSegment(ball, ax, ay, bx, by, restitution, surfaceVel = null, oneWay = null) {
  const cp = closestPointOnSegment(ball.x, ball.y, ax, ay, bx, by);
  const dx = ball.x - cp.x;
  const dy = ball.y - cp.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= ball.r - 1e-4) return false;

  let nx, ny;
  if (dist < 1e-6) {
    const n = segmentNormal(ax, ay, bx, by);
    nx = n.x;
    ny = n.y;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  if (oneWay) {
    const vn = ball.vx * oneWay.nx + ball.vy * oneWay.ny;
    if (vn < 0) return false;
  }

  const penetration = ball.r - dist;
  ball.x += nx * penetration;
  ball.y += ny * penetration;

  const sv = surfaceVel ?? { x: 0, y: 0 };
  const rvx = ball.vx - sv.x;
  const rvy = ball.vy - sv.y;
  const velN = rvx * nx + rvy * ny;
  if (velN < 0) {
    const j = -(1 + restitution) * velN;
    ball.vx += j * nx;
    ball.vy += j * ny;
    const tx = -ny;
    const ty = nx;
    const velT = rvx * tx + rvy * ty;
    const frictionImpulse = -velT * PHYS.FRICTION;
    ball.vx += frictionImpulse * tx;
    ball.vy += frictionImpulse * ty;
    ball.vx += sv.x;
    ball.vy += sv.y;
  }

  const v = V.clampLen({ x: ball.vx, y: ball.vy }, PHYS.MAX_SPEED);
  ball.vx = v.x;
  ball.vy = v.y;
  return true;
}

/** Velocity at point on rotating body: ω × r (2D) */
export function surfaceVelAtPoint(pivotX, pivotY, omega, px, py) {
  const rx = px - pivotX;
  const ry = py - pivotY;
  return { x: -omega * ry, y: omega * rx };
}

export function updateFlipper(f, dt) {
  const target = f.pressed ? f.pressedAngle : f.restAngle;
  const diff = target - f.angle;
  const maxStep = f.angularSpeed * dt;
  if (Math.abs(diff) <= maxStep) {
    f.omega = diff / dt;
    f.angle = target;
  } else {
    const dir = Math.sign(diff);
    f.omega = dir * f.angularSpeed;
    f.angle += dir * maxStep;
  }
}

export function collideBallWithGeometry(ball, bodies) {
  let hit = false;
  for (const b of bodies) {
    if (b.type === 'segment') {
      if (resolveCircleSegment(ball, b.ax, b.ay, b.bx, b.by, b.restitution, null, b.oneWay)) hit = true;
    } else if (b.type === 'flipper') {
      const { ax, ay, bx, by } = flipperEndpoints(b);
      const cp = closestPointOnSegment(ball.x, ball.y, ax, ay, bx, by);
      const sv = surfaceVelAtPoint(b.pivotX, b.pivotY, b.omega, cp.x, cp.y);
      if (resolveCircleSegment(ball, ax, ay, bx, by, b.restitution, sv, null)) hit = true;
    }
  }
  return hit;
}

export function integrateBall(ball, dt) {
  ball.vy += PHYS.GRAVITY * dt;
  const v = V.clampLen({ x: ball.vx, y: ball.vy }, PHYS.MAX_SPEED);
  ball.vx = v.x;
  ball.vy = v.y;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
}

export function stepPhysics(balls, bodies, flippers, dt) {
  const sub = PHYS.SUB_STEPS;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const f of flippers) updateFlipper(f, h);
    const geom = [...bodies, ...flippers];
    for (const ball of balls) {
      if (!ball.active) continue;
      integrateBall(ball, h);
      for (let iter = 0; iter < 4; iter++) {
        collideBallWithGeometry(ball, geom);
      }
    }
  }
}

/** Build default playfield wall outline (coords for 480x800 logical table) */
export function defaultTableWalls(W = 480, H = 800) {
  const m = 18;
  const walls = [];
  walls.push(segment(m, m, W - m, m, 0.5));
  walls.push(segment(W - m, m, W - m, H - m, 0.45));
  walls.push(segment(m, H - m, W - m, H - m, 0.35));
  walls.push(segment(m, m, m, H - 120, 0.45));
  return walls;
}

export function circleCircle(b1, b2) {
  const dx = b2.x - b1.x;
  const dy = b2.y - b1.y;
  const dist = Math.hypot(dx, dy);
  const minD = b1.r + b2.r;
  if (dist >= minD || dist < 1e-6) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const pen = minD - dist;
  b1.x -= nx * pen * 0.5;
  b1.y -= ny * pen * 0.5;
  b2.x += nx * pen * 0.5;
  b2.y += ny * pen * 0.5;
  const relVx = b1.vx - b2.vx;
  const relVy = b1.vy - b2.vy;
  const vn = relVx * nx + relVy * ny;
  if (vn < 0) {
    const j = -(1 + 0.35) * vn * 0.5;
    b1.vx += j * nx;
    b1.vy += j * ny;
    b2.vx -= j * nx;
    b2.vy -= j * ny;
  }
  return true;
}