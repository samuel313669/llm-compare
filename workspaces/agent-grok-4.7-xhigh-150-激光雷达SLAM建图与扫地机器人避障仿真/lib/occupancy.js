import {
  GW,
  GH,
  GSIZE,
  L_FREE,
  L_OCC,
  L_MIN,
  L_MAX,
  L_UNKNOWN,
} from "./constants.js";
import { clamp } from "./geometry.js";

export function createOccupancyGrid() {
  return {
    logOdds: new Float32Array(GSIZE),
    confirmedFree: new Uint8Array(GSIZE),
    scanStamp: new Int32Array(GSIZE),
    scanId: 0,
  };
}

export function classifyCell(L) {
  if (Math.abs(L) <= L_UNKNOWN) return "unknown";
  return L > 0 ? "occupied" : "free";
}

export function bresenhamUpdate(grid, x0, y0, x1, y1, hit) {
  const L = grid.logOdds;
  const cf = grid.confirmedFree;
  const stamp = grid.scanStamp;
  const sid = grid.scanId;
  let newlyConfirmedOcc = false;

  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    if (cx >= 0 && cx < GW && cy >= 0 && cy < GH) {
      const idx = cy * GW + cx;
      const isEnd = cx === x1 && cy === y1;
      if (isEnd && hit) {
        if (stamp[idx] === sid) {
          L[idx] = clamp(L[idx] - L_FREE + L_OCC, L_MIN, L_MAX);
        } else if (stamp[idx] !== -sid) {
          L[idx] = clamp(L[idx] + L_OCC, L_MIN, L_MAX);
        }
        stamp[idx] = -sid;
        if (cf[idx] === 1 && L[idx] > 0.45) {
          cf[idx] = 0;
          newlyConfirmedOcc = true;
        }
      } else if (stamp[idx] !== sid && stamp[idx] !== -sid) {
        L[idx] = clamp(L[idx] + L_FREE, L_MIN, L_MAX);
        stamp[idx] = sid;
        if (L[idx] < -1.8) cf[idx] = 1;
      }
    }
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return newlyConfirmedOcc;
}

export function resetOccupancyGrid(grid) {
  grid.logOdds.fill(0);
  grid.confirmedFree.fill(0);
  grid.scanStamp.fill(0);
  grid.scanId = 0;
}
