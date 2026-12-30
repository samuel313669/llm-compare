import { fruitRadius, MAX_LEVEL, ULTIMATE_LEVEL } from './fruits.js';
import { createBody, resolveCircleCircle } from './physics.js';

const MERGE_TOUCH_EPS = 1.05;

export function circlesTouch(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  return dist <= (a.r + b.r) * MERGE_TOUCH_EPS;
}

export function canMergePair(a, b, now) {
  if (!a.active || !b.active) return false;
  if (a.merging || b.merging) return false;
  if (a.mergeLock > now || b.mergeLock > now) return false;
  if (a.level !== b.level) return false;
  if (!circlesTouch(a, b)) return false;
  return true;
}

export function mergeScore(level, combo, grandSlam) {
  const base = level * level * 10;
  const mult = combo > 1 ? combo : 1;
  const bonus = grandSlam ? base * 2 : 0;
  return base * mult + bonus;
}

/**
 * Resolve merges for one frame. Mutates bodies array.
 * @returns {Array<{type, x, y, level, score, grandSlam?, removedIds, newBody?}>}
 */
export function processMerges(bodies, now, createId = createBody) {
  const events = [];
  const mergedThisFrame = new Set();

  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (!canMergePair(a, b, now)) continue;

      const key = `${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`;
      if (mergedThisFrame.has(key)) continue;
      mergedThisFrame.add(key);

      a.merging = true;
      b.merging = true;

      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const level = a.level;
      const grandSlam = level >= ULTIMATE_LEVEL;

      let newLevel = level + 1;
      let score = mergeScore(level, 1, grandSlam);
      if (grandSlam) {
        newLevel = ULTIMATE_LEVEL;
        score = mergeScore(level, 1, true);
      } else if (newLevel > MAX_LEVEL) {
        newLevel = MAX_LEVEL;
      }

      a.active = false;
      b.active = false;

      let newBody = null;
      if (!grandSlam || newLevel <= MAX_LEVEL) {
        const r = fruitRadius(newLevel);
        newBody = createId(mx, my, newLevel, r);
        newBody.vx = (a.vx + b.vx) * 0.35;
        newBody.vy = (a.vy + b.vy) * 0.35;
        newBody.omega = (a.omega + b.omega) * 0.5;
        newBody.blinkUntil = now + 0.35;
        newBody.jelly = 1.35;
        newBody.mergeLock = now + 0.12;
        bodies.push(newBody);
      }

      events.push({
        type: 'merge',
        x: mx,
        y: my,
        level,
        newLevel,
        score,
        grandSlam,
        removedIds: [a.id, b.id],
        newBody,
      });
    }
  }

  for (const b of bodies) {
    if (b.merging && !b.active) b.merging = false;
  }

  return events;
}

/** Gentle outward push so merged fruit does not overlap walls/others. */
export function applyMergePush(bodies, x, y, radius, strength = 520) {
  for (const b of bodies) {
    if (!b.active) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    const overlap = radius + b.r - dist;
    if (overlap > 0 && dist < radius + b.r + 60) {
      const f = (overlap / (b.r + 1)) * strength;
      b.vx += (dx / dist) * f * 0.016;
      b.vy += (dy / dist) * f * 0.016;
    }
  }
}

export function applyComboScores(events, comboState) {
  let total = 0;
  const out = [];
  for (const ev of events) {
    comboState.window -= 1;
    if (comboState.window <= 0) comboState.count = 0;
    comboState.count += 1;
    comboState.window = 90;
    const mult = comboState.count > 1 ? comboState.count : 1;
    const level = ev.level;
    const grandSlam = ev.grandSlam;
    const score = mergeScore(level, mult, grandSlam);
    total += score;
    out.push({ ...ev, score, combo: mult });
  }
  return { events: out, total };
}