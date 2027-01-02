import { GW, GH, GSIZE, L_UNKNOWN, gridToWorld, worldToGrid } from "./constants.js";
import { wrapAngle } from "./geometry.js";
import { planAStar } from "./astar.js";

export function detectFrontiers(logOdds, costGrid) {
  const isFrontier = new Uint8Array(GSIZE);

  for (let gy = 1; gy < GH - 1; gy++) {
    for (let gx = 1; gx < GW - 1; gx++) {
      const idx = gy * GW + gx;
      if (logOdds[idx] < -0.3 && costGrid[idx] < 255) {
        if (
          Math.abs(logOdds[idx - 1]) <= L_UNKNOWN + 0.03 ||
          Math.abs(logOdds[idx + 1]) <= L_UNKNOWN + 0.03 ||
          Math.abs(logOdds[idx - GW]) <= L_UNKNOWN + 0.03 ||
          Math.abs(logOdds[idx + GW]) <= L_UNKNOWN + 0.03
        ) {
          isFrontier[idx] = 1;
        }
      }
    }
  }

  const visited = new Uint8Array(GSIZE);
  const clusters = [];
  const q = [];

  for (let gy = 1; gy < GH - 1; gy++) {
    for (let gx = 1; gx < GW - 1; gx++) {
      const start = gy * GW + gx;
      if (!isFrontier[start] || visited[start]) continue;
      visited[start] = 1;
      q.length = 0;
      q.push(start);
      let head = 0;
      let sumX = 0;
      let sumY = 0;
      const cells = [];

      while (head < q.length) {
        const cur = q[head++];
        const cx = cur % GW;
        const cy = (cur / GW) | 0;
        cells.push([cx, cy]);
        sumX += cx;
        sumY += cy;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx >= 1 && nx < GW - 1 && ny >= 1 && ny < GH - 1) {
              const nidx = ny * GW + nx;
              if (isFrontier[nidx] && !visited[nidx]) {
                visited[nidx] = 1;
                q.push(nidx);
              }
            }
          }
        }
      }

      if (cells.length >= 3) {
        const mx = sumX / cells.length;
        const my = sumY / cells.length;
        let bestCell = cells[0];
        let bestD = 1e9;
        for (let i = 0; i < cells.length; i++) {
          const d = (cells[i][0] - mx) ** 2 + (cells[i][1] - my) ** 2;
          if (d < bestD) {
            bestD = d;
            bestCell = cells[i];
          }
        }
        const wp = gridToWorld(bestCell[0], bestCell[1]);
        clusters.push({ x: wp.x, y: wp.y, size: cells.length });
      }
    }
  }
  return clusters;
}

export function chooseBestFrontier(frontiers, pose, logOdds, costGrid) {
  if (!frontiers.length) return null;
  const scored = frontiers.map((f) => {
    const d = Math.hypot(f.x - pose.x, f.y - pose.y);
    const angDiff = Math.abs(wrapAngle(Math.atan2(f.y - pose.y, f.x - pose.x) - pose.theta));
    return { f, score: f.size * 0.35 - d * 2.1 - angDiff * 0.8 };
  });
  scored.sort((a, b) => b.score - a.score);
  for (let i = 0; i < Math.min(8, scored.length); i++) {
    const target = scored[i].f;
    if (Math.hypot(target.x - pose.x, target.y - pose.y) < 0.24) continue;
    const path = planAStar(logOdds, costGrid, pose.x, pose.y, target.x, target.y, {
      knownSafeOnly: false,
      allowGoalUnknown: true,
    });
    if (path && path.length > 0) {
      return { goal: { x: target.x, y: target.y, type: "frontier" }, path };
    }
  }
  return null;
}

export function buildZigzagWaypoints(logOdds, costGrid, cleanGrid) {
  const targets = [];
  const stride = 3;
  let rowNum = 0;
  for (let gy = 2; gy < GH - 2; gy += stride) {
    const rowPoints = [];
    const leftToRight = rowNum % 2 === 0;
    for (let i = 2; i < GW - 2; i += 2) {
      const gx = leftToRight ? i : GW - 1 - i;
      const idx = gy * GW + gx;
      if (logOdds[idx] < -0.35 && costGrid[idx] < 255 && !cleanGrid[idx]) {
        rowPoints.push(gridToWorld(gx, gy));
      }
    }
    for (let k = 0; k < rowPoints.length; k++) targets.push(rowPoints[k]);
    rowNum++;
  }
  return targets;
}

export function pickNextZigzagTarget(targets, pose, logOdds, costGrid, cleanGrid) {
  const remaining = targets.slice();
  while (remaining.length > 0) {
    let bestIdx = -1;
    let bestScore = 1e9;
    const limit = Math.min(remaining.length, 60);
    for (let i = 0; i < remaining.length; i++) {
      const t = remaining[i];
      const [gx, gy] = worldToGrid(t.x, t.y);
      const gidx = gy * GW + gx;
      if (cleanGrid[gidx] || costGrid[gidx] === 255) {
        remaining.splice(i, 1);
        i--;
        continue;
      }
      const d = Math.hypot(t.x - pose.x, t.y - pose.y);
      const orderBias = i < limit ? i * 0.08 : 5.0 + d;
      const sc = d + orderBias;
      if (sc < bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
      if (i > 40 && bestIdx !== -1 && bestScore < 1.2) break;
    }
    if (bestIdx === -1) return { remaining, plan: null };
    const chosen = remaining.splice(bestIdx, 1)[0];
    const path = planAStar(logOdds, costGrid, pose.x, pose.y, chosen.x, chosen.y, {
      knownSafeOnly: true,
      allowGoalUnknown: false,
    });
    if (path && path.length > 0) {
      return {
        remaining,
        plan: { goal: { x: chosen.x, y: chosen.y, type: "zigzag" }, path },
      };
    }
  }
  return { remaining, plan: null };
}
