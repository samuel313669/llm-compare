/**
 * Hand-written 2D circle physics for Suika: 8 sub-steps, position projection, angular velocity.
 */
import { V, clamp } from './math.js';

export const PHYS = {
  SUB_STEPS: 8,
  POS_ITERS: 7,
  GRAVITY: 2200,
  MAX_SPEED: 3600,
  RESTITUTION: 0.22,
  FRICTION: 0.42,
  ANGULAR_DAMP: 0.992,
  LINEAR_DAMP: 0.998,
  SETTLE_SPEED: 28,
};

let nextId = 1;

export function createBody(x, y, level, r) {
  return {
    id: nextId++,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    omega: 0,
    r,
    level,
    mass: r * r,
    active: true,
    merging: false,
    mergeLock: 0,
    settledTime: 0,
    jelly: 1,
    blinkUntil: 0,
  };
}

export function resetBodyIdCounter(n = 1) {
  nextId = n;
}

export function segment(ax, ay, bx, by, restitution = PHYS.RESTITUTION) {
  return { ax, ay, bx, by, restitution };
}

function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby + 1e-8), 0, 1);
  return { x: ax + abx * t, y: ay + aby * t };
}

function segmentNormal(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return V.norm({ x: -dy, y: dx });
}

export function resolveCircleSegment(body, seg) {
  const { ax, ay, bx, by, restitution } = seg;
  const cp = closestPointOnSegment(body.x, body.y, ax, ay, bx, by);
  const dx = body.x - cp.x;
  const dy = body.y - cp.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= body.r - 1e-5) return false;

  let nx, ny;
  if (dist < 1e-6) {
    const n = segmentNormal(ax, ay, bx, by);
    nx = n.x;
    ny = n.y;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  const penetration = body.r - dist;
  body.x += nx * penetration;
  body.y += ny * penetration;

  const velN = body.vx * nx + body.vy * ny;
  if (velN < 0) {
    const j = -(1 + restitution) * velN;
    body.vx += j * nx;
    body.vy += j * ny;
    const tx = -ny;
    const ty = nx;
    const velT = body.vx * tx + body.vy * ty;
    const ft = -velT * PHYS.FRICTION;
    body.vx += ft * tx;
    body.vy += ft * ty;
    body.omega += (ft / body.r) * 0.35;
  }

  const v = V.clampLen({ x: body.vx, y: body.vy }, PHYS.MAX_SPEED);
  body.vx = v.x;
  body.vy = v.y;
  return true;
}

export function resolveCircleCircle(a, b) {
  if (!a.active || !b.active) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const minD = a.r + b.r;
  if (dist >= minD - 1e-5) return false;

  let nx, ny;
  if (dist < 1e-6) {
    const angle = Math.random() * Math.PI * 2;
    nx = Math.cos(angle);
    ny = Math.sin(angle);
    dist = 1e-6;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  const penetration = minD - dist;
  const totalMass = a.mass + b.mass;
  const ratioA = b.mass / totalMass;
  const ratioB = a.mass / totalMass;
  a.x -= nx * penetration * ratioA;
  a.y -= ny * penetration * ratioA;
  b.x += nx * penetration * ratioB;
  b.y += ny * penetration * ratioB;

  const rvx = a.vx - b.vx;
  const rvy = a.vy - b.vy;
  const velN = rvx * nx + rvy * ny;
  if (velN < 0) {
    const e = PHYS.RESTITUTION;
    const j = (-(1 + e) * velN) / (1 / a.mass + 1 / b.mass);
    const impulseX = j * nx;
    const impulseY = j * ny;
    a.vx += impulseX / a.mass;
    a.vy += impulseY / a.mass;
    b.vx -= impulseX / b.mass;
    b.vy -= impulseY / b.mass;

    const tx = -ny;
    const ty = nx;
    const velT = rvx * tx + rvy * ty;
    const jt = -velT * PHYS.FRICTION / (1 / a.mass + 1 / b.mass);
    a.vx += (jt * tx) / a.mass;
    a.vy += (jt * ty) / a.mass;
    b.vx -= (jt * tx) / b.mass;
    b.vy -= (jt * ty) / b.mass;
    a.omega += (jt / a.r) * 0.4;
    b.omega -= (jt / b.r) * 0.4;
  }

  for (const body of [a, b]) {
    const v = V.clampLen({ x: body.vx, y: body.vy }, PHYS.MAX_SPEED);
    body.vx = v.x;
    body.vy = v.y;
  }
  return true;
}

function integrateBody(body, dt) {
  body.vy += PHYS.GRAVITY * dt;
  body.vx *= PHYS.LINEAR_DAMP;
  body.vy *= PHYS.LINEAR_DAMP;
  body.omega *= PHYS.ANGULAR_DAMP;
  const v = V.clampLen({ x: body.vx, y: body.vy }, PHYS.MAX_SPEED);
  body.vx = v.x;
  body.vy = v.y;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.angle += body.omega * dt;
}

/** U-shaped box: left, right, floor (open top). */
export function boxWalls(box) {
  const { left, right, top, bottom } = box;
  return [
    segment(left, top, left, bottom, 0.28),
    segment(right, top, right, bottom, 0.28),
    segment(left, bottom, right, bottom, 0.35),
  ];
}

/** Hard safety clamp — last resort after iterative projection. */
export function clampBodyToBox(body, box) {
  if (body.x - body.r < box.left) {
    body.x = box.left + body.r;
    body.vx = Math.abs(body.vx) * 0.25;
  }
  if (body.x + body.r > box.right) {
    body.x = box.right - body.r;
    body.vx = -Math.abs(body.vx) * 0.25;
  }
  if (body.y + body.r > box.bottom) {
    body.y = box.bottom - body.r;
    if (body.vy > 0) body.vy *= -0.2;
  }
  if (body.y - body.r < box.top) {
    body.y = box.top + body.r;
    if (body.vy < 0) body.vy *= 0.1;
  }
}

export function stepPhysics(bodies, walls, dt, options = null) {
  const dynamicOnly = options?.dynamicOnly ?? null;
  const box = options?.box ?? null;
  const list = bodies.filter((b) => b.active && (!dynamicOnly || dynamicOnly(b)));
  const sub = PHYS.SUB_STEPS;
  const h = dt / sub;
  const iters = PHYS.POS_ITERS;

  for (let s = 0; s < sub; s++) {
    for (const b of list) integrateBody(b, h);
    for (let iter = 0; iter < iters; iter++) {
      for (let pass = 0; pass < 2; pass++) {
        for (const b of list) {
          for (const wall of walls) resolveCircleSegment(b, wall);
        }
      }
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          resolveCircleCircle(list[i], list[j]);
        }
      }
    }
    if (box) {
      for (const b of list) clampBodyToBox(b, box);
    }
  }
}

export function bodySpeed(b) {
  return Math.hypot(b.vx, b.vy);
}

export function updateSettled(b, dt, floorY) {
  if (bodySpeed(b) < PHYS.SETTLE_SPEED && b.y + b.r >= floorY - 3) {
    b.settledTime += dt;
  } else {
    b.settledTime = 0;
  }
}