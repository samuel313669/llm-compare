import { norm, sub, dot, len } from './vec2.js';
import { pocketCenters } from './table.js';
import { isLegalObjectBall, hasClearedGroup } from './rules.js';
import { cueAimPrediction } from './geometry.js';
import { BALL_RADIUS } from './table.js';

function angleBetween(a, b) {
  const da = len(a);
  const db = len(b);
  if (da < 1e-9 || db < 1e-9) return Math.PI;
  const c = dot(a, b) / (da * db);
  return Math.acos(Math.max(-1, Math.min(1, c)));
}

/** Pick shot: aim object ball toward pocket. */
export function aiChooseShot(balls, cueBall, ruleState, player) {
  const pockets = pocketCenters();
  const targets = balls.filter(
    (b) => !b.pocketed && b.id !== 0 && (ruleState.openTable || isLegalObjectBall(ruleState, player, b.id))
  );
  if (hasClearedGroup(ruleState, player)) {
    const eight = balls.find((b) => b.id === 8 && !b.pocketed);
    if (eight) targets.push(eight);
  }

  let best = null;
  for (const target of targets) {
    for (const pocket of pockets) {
      const objDir = norm(sub(pocket, { x: target.x, y: target.y }));
      const ghost = {
        x: target.x - objDir.x * BALL_RADIUS * 2,
        y: target.y - objDir.y * BALL_RADIUS * 2,
      };
      const aimDir = norm(sub(ghost, { x: cueBall.x, y: cueBall.y }));
      const pred = cueAimPrediction(balls, cueBall, aimDir);
      if (pred.type !== 'ball' || pred.targetBall.id !== target.id) continue;
      const cut = angleBetween(aimDir, sub({ x: target.x, y: target.y }, { x: cueBall.x, y: cueBall.y }));
      const distCue = len(sub(ghost, { x: cueBall.x, y: cueBall.y }));
      const score = distCue + cut * 40;
      if (!best || score < best.score) {
        best = { aimDir, power: 0.55 + Math.min(0.35, distCue / 500), score };
      }
    }
  }

  if (!best) {
    const aimDir = norm({ x: Math.random() - 0.5, y: Math.random() - 0.5 });
    return { aimDir, power: 0.4 };
  }
  return { aimDir: best.aimDir, power: best.power };
}