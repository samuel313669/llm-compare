import { IDM } from "./constants.js";

export function idmAcceleration(v, v0, gap, closingSpeed, aMax, bComfort) {
  const speed = Math.max(0, v);
  const desired = Math.max(8, v0);
  const safeGap = Math.max(0.35, gap);
  const sStar =
    IDM.s0 +
    Math.max(0, speed * IDM.T + (speed * closingSpeed) / (2 * Math.sqrt(Math.max(1, aMax * bComfort))));
  const free = 1 - (speed / desired) ** IDM.delta;
  const interact = (sStar / safeGap) ** 2;
  const acc = aMax * (free - interact);
  return Math.max(-bComfort * 1.55, Math.min(aMax, acc));
}

export function comfortableStopDistance(v, bComfort) {
  const speed = Math.max(0, v);
  return (speed * speed) / (2 * Math.max(12, bComfort)) + IDM.s0;
}

export function clampFollow(s, v, leaderS, leaderLen, leaderV, minGap = 3) {
  const maxFront = leaderS - leaderLen - minGap;
  if (s <= maxFront) return { s, v, hit: false };
  return { s: maxFront, v: Math.min(v, Math.max(0, leaderV)), hit: true };
}
