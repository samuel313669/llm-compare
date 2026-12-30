import { fruitColor } from './fruits.js';

export const DROP_COOLDOWN_MS = 400;

export function canDrop(now, lastDropMs) {
  return now - lastDropMs >= DROP_COOLDOWN_MS;
}

export function createParticleBurst(x, y, level, count = 14) {
  const color = fruitColor(level);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 220;
    parts.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 1,
      r: 3 + Math.random() * 5,
      color,
    });
  }
  return parts;
}

export function updateParticles(parts, dt) {
  const alive = [];
  for (const p of parts) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.vy += 640 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    alive.push(p);
  }
  return alive;
}

export function drawParticles(ctx, parts) {
  for (const p of parts) {
    const a = Math.max(0, p.life);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function createFloatText(x, y, text, kind = 'score') {
  return { x, y, vy: -48, life: 1.1, text, kind, scale: 1 };
}

export function updateFloatTexts(list, dt) {
  const out = [];
  for (const t of list) {
    t.life -= dt;
    if (t.life <= 0) continue;
    t.y += t.vy * dt;
    t.scale = 1 + (1.1 - t.life) * 0.15;
    out.push(t);
  }
  return out;
}

export function drawFloatTexts(ctx, list) {
  for (const t of list) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, t.life);
    ctx.translate(t.x, t.y);
    ctx.scale(t.scale, t.scale);
    ctx.font = t.kind === 'combo' ? 'bold 16px system-ui' : '600 14px system-ui';
    ctx.fillStyle = t.kind === 'combo' ? '#ffe566' : '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }
}

export function updateJelly(bodies, dt) {
  for (const b of bodies) {
    if (!b.active) continue;
    if (b.jelly > 1) {
      b.jelly -= dt * 1.8;
      if (b.jelly < 1) b.jelly = 1;
    }
  }
}