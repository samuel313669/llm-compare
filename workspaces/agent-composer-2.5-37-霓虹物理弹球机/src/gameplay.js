import { V } from './math.js';
import { circleCircle } from './physics.js';

export function createScoreState() {
  return {
    score: 0,
    multiplier: 1,
    combo: 0,
    rolloverMask: 0,
  };
}

export function updateMultiplierFromRollovers(rollovers, state) {
  const mask = rollovers.reduce((m, r, i) => (r.lit ? m | (1 << i) : m), 0);
  state.rolloverMask = mask;
  if (mask === (1 << rollovers.length) - 1) state.multiplier = 3;
  else if (mask !== 0) state.multiplier = 2;
  else state.multiplier = 1;
}

export function hitRollover(r, state) {
  if (!r.lit) {
    r.lit = true;
    state.score += 200 * state.multiplier;
    return true;
  }
  return false;
}

export function hitDropTarget(t, state) {
  if (!t.down) {
    t.down = true;
    state.score += 350 * state.multiplier;
    state.combo += 1;
    return true;
  }
  return false;
}

export function hitBumper(ball, bumper, state) {
  const dx = ball.x - bumper.x;
  const dy = ball.y - bumper.y;
  let dist = Math.hypot(dx, dy);
  let nx, ny;
  if (dist < 1e-4) {
    nx = 0;
    ny = -1;
    dist = 1;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }
  const speed = Math.max(900, V.len({ x: ball.vx, y: ball.vy }));
  ball.vx = nx * speed * 1.05;
  ball.vy = ny * speed * 1.05;
  bumper.pulse = 1;
  state.score += bumper.score * state.multiplier;
  state.combo += 1;
  return true;
}

export function collideBumpers(ball, bumpers, state) {
  let any = false;
  for (const b of bumpers) {
    const dx = ball.x - b.x;
    const dy = ball.y - b.y;
    const dist = Math.hypot(dx, dy);
    if (dist < ball.r + b.r) {
      const pen = ball.r + b.r - dist;
      ball.x += (dx / dist) * pen;
      ball.y += (dy / dist) * pen;
      hitBumper(ball, b, state);
      any = true;
    }
  }
  return any;
}

export function slingshotKick(ball, seg, state) {
  const midX = (seg.ax + seg.bx) / 2;
  const midY = (seg.ay + seg.by) / 2;
  const dx = ball.x - midX;
  const dy = ball.y - midY;
  const n = V.norm({ x: dx, y: dy });
  ball.vx += n.x * 520;
  ball.vy += n.y * 520;
  state.score += 150 * state.multiplier;
  return true;
}

export function tickBumpers(bumpers, dt) {
  for (const b of bumpers) {
    b.pulse = Math.max(0, b.pulse - dt * 4);
    b.r = b.baseR * (1 + b.pulse * 0.25);
  }
}

export function checkMultiballUnlock(state, dropTargets) {
  const allDown = dropTargets.every((t) => t.down);
  const comboReady = state.combo >= 8;
  return allDown || comboReady;
}

export function resolveBallBallCollisions(balls) {
  for (let i = 0; i < balls.length; i++) {
    for (let j = i + 1; j < balls.length; j++) {
      if (balls[i].active && balls[j].active) circleCircle(balls[i], balls[j]);
    }
  }
}