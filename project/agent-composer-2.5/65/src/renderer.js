import { noteYProgress } from './audioClock.js';
import { LANE_COUNT, BASE_FALL_SECONDS } from './constants.js';

/**
 * Perspective lane layout: lanes converge slightly toward top (cyber highway).
 * @param {number} width canvas css width
 * @param {number} height canvas css height
 * @param {number} lane 0-3
 * @param {number} yProgress 0 = hit line, 1 = top spawn
 */
export function laneRectAtProgress(width, height, lane, yProgress) {
  const hitY = height * 0.82;
  const topY = height * 0.08;
  const y = hitY - yProgress * (hitY - topY);
  const bottomW = width * 0.18;
  const topW = width * 0.12;
  const w = bottomW + (topW - bottomW) * yProgress;
  const centerX = width * (0.12 + (lane + 0.5) * 0.19);
  const x = centerX - w / 2;
  return { x, y, w, h: height * 0.055 };
}

export function hitLineY(height) {
  return height * 0.82;
}

/**
 * @param {import('./charts.js').GameNote} note
 * @param {number} nowMs
 * @param {number} scrollSpeed
 */
export function noteHeadProgress(note, nowMs, scrollSpeed) {
  return noteYProgress(note.timeMs, nowMs, scrollSpeed, BASE_FALL_SECONDS);
}

/** Hold tail: end progresses toward line separately */
export function noteTailProgress(note, nowMs, scrollSpeed) {
  if (note.type !== 'hold' || note.holdEndMs == null) return null;
  return noteYProgress(note.holdEndMs, nowMs, scrollSpeed, BASE_FALL_SECONDS);
}

/**
 * Notes visible when head progress in [-0.15, 1.15] or hold body spans window
 * @param {import('./charts.js').GameNote[]} notes
 */
export function visibleNotes(notes, nowMs, scrollSpeed) {
  return notes.filter((n) => {
    const hp = noteHeadProgress(n, nowMs, scrollSpeed);
    if (hp >= -0.2 && hp <= 1.2) return true;
    if (n.type === 'hold' && n.holdEndMs != null) {
      const tp = noteTailProgress(n, nowMs, scrollSpeed);
      if (tp != null && tp <= 1.2 && hp >= -0.5) return true;
    }
    return false;
  });
}

/** @param {CanvasRenderingContext2D} ctx */
export function drawLanes(ctx, width, height) {
  ctx.save();
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    for (let p = 0; p <= 1; p += 0.05) {
      const r = laneRectAtProgress(width, height, lane, p);
      const alpha = 0.06 + p * 0.04;
      const hue = lane * 55 + 180;
      ctx.fillStyle = `hsla(${hue}, 100%, 55%, ${alpha})`;
      ctx.fillRect(r.x, r.y, r.w, r.h * 0.9);
    }
  }
  const hy = hitLineY(height);
  const grad = ctx.createLinearGradient(0, hy - 4, 0, hy + 4);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(0,255,255,0.95)');
  grad.addColorStop(1, 'rgba(255,0,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(width * 0.05, hy - 2, width * 0.9, 4);
  ctx.restore();
}

export function drawNoteBlock(ctx, width, height, lane, headP, tailP, type, glow = 1) {
  const head = laneRectAtProgress(width, height, lane, headP);
  const hue = 160 + lane * 50;
  ctx.save();
  ctx.shadowColor = `hsl(${hue}, 100%, 60%)`;
  ctx.shadowBlur = 18 * glow;
  ctx.fillStyle = `hsla(${hue}, 95%, 58%, 0.92)`;
  ctx.beginPath();
  const r = 6;
  roundRect(ctx, head.x, head.y, head.w, head.h, r);
  ctx.fill();
  if (type === 'hold' && tailP != null && tailP < headP) {
    const tail = laneRectAtProgress(width, height, lane, tailP);
    const top = Math.min(tail.y, head.y);
    const bot = Math.max(tail.y + tail.h, head.y + head.h);
    ctx.fillStyle = `hsla(${hue}, 90%, 45%, 0.75)`;
    ctx.fillRect(head.x + head.w * 0.35, top, head.w * 0.3, bot - top);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, rad) {
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}