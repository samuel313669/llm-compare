import { norm, len, sub } from './vec2.js';
import { cueAimPrediction } from './geometry.js';
import { allStopped } from './physics.js';

export const MAX_PULL = 140;
export const MIN_PULL_SHOT = 12;

export function aimFromMouse(cueBall, mouseX, mouseY) {
  const d = sub({ x: mouseX, y: mouseY }, { x: cueBall.x, y: cueBall.y });
  const back = norm(d);
  return { x: -back.x, y: -back.y };
}

export function pullPower(pullDistance) {
  return Math.min(1, Math.max(0, pullDistance / MAX_PULL));
}

export function canShowCue(balls) {
  return allStopped(balls);
}

export function buildAimState(balls, cueBall, aimDir, showGuides) {
  if (!showGuides) return { guides: false };
  const pred = cueAimPrediction(balls, cueBall, aimDir);
  return { guides: true, pred };
}

/** Cue stick endpoint behind ball */
export function cueStickPoints(cueBall, aimDir, pull) {
  const tip = { x: cueBall.x + aimDir.x * 18, y: cueBall.y + aimDir.y * 18 };
  const backLen = 220 + pull;
  const butt = {
    x: cueBall.x - aimDir.x * backLen,
    y: cueBall.y - aimDir.y * backLen,
  };
  return { tip, butt };
}