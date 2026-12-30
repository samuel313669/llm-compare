import {
  add,
  sub,
  scale,
  normalize,
  reflect,
  dot,
  raySegmentIntersect,
  distPointToSegment,
  canvasToMetersScale,
  polygonArea,
  polygonPerimeter,
  polygonBounds,
  SPEED_OF_SOUND,
  EPS,
} from './geom.js';
import { getMaterial } from './materials.js';

/**
 * @typedef {{ vertices: import('./geom.js').Vec2[], wallMaterials: string[] }} Room
 * @typedef {{ x: number, y: number }} Vec2
 */

export const DEFAULT_RAY_COUNT = 2000;
export const MAX_REFLECTIONS = 25;
export const DEFAULT_LISTENER_RADIUS_M = 0.35;

/**
 * Find nearest wall intersection.
 * @param {Vec2} origin
 * @param {Vec2} dir
 * @param {Room} room
 * @param {number[]} [ignoreWalls]
 */
export function findWallHit(origin, dir, room, ignoreWalls = []) {
  const verts = room.vertices;
  let best = null;
  for (let i = 0; i < verts.length; i++) {
    if (ignoreWalls.includes(i)) continue;
    const j = (i + 1) % verts.length;
    const hit = raySegmentIntersect(origin, dir, verts[i], verts[j]);
    if (!hit) continue;
    if (!best || hit.t < best.t) {
      best = { ...hit, wallIndex: i };
    }
  }
  return best;
}

/**
 * @param {Float32Array} grid
 * @param {number} cols
 * @param {number} rows
 * @param {{ minX: number, minY: number }} bounds
 * @param {number} cellW
 * @param {number} cellH
 * @param {Vec2} a
 * @param {Vec2} b
 * @param {number} energy
 */
export function rasterizeSegmentEnergy(grid, cols, rows, bounds, cellW, cellH, a, b, energy) {
  const steps = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.min(cellW, cellH)));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const ix = Math.floor((p.x - bounds.minX) / cellW);
    const iy = Math.floor((p.y - bounds.minY) / cellH);
    if (ix >= 0 && ix < cols && iy >= 0 && iy < rows) {
      grid[iy * cols + ix] += energy / (steps + 1);
    }
  }
}

/**
 * @param {Vec2} a
 * @param {Vec2} b
 * @param {Vec2} listener
 * @param {number} distSoFarM
 * @param {number} scaleM
 * @param {number} energy
 * @param {number} listenerRadiusM
 * @param {{ time: number, energy: number }[]} arrivals
 * @returns {number} updated distSoFarM after segment
 */
export function sampleListenerAlongSegment(a, b, listener, distSoFarM, scaleM, energy, listenerRadiusM, arrivals) {
  const segCanvas = Math.hypot(b.x - a.x, b.y - a.y);
  if (segCanvas < EPS) return distSoFarM;
  const segM = segCanvas * scaleM;
  const dCanvas = distPointToSegment(listener, a, b);
  const dM = dCanvas * scaleM;
  if (dM <= listenerRadiusM) {
    const ab = sub(b, a);
    const ap = sub(listener, a);
    const u = Math.max(0, Math.min(1, dot(ap, ab) / (segCanvas * segCanvas)));
    const travelM = distSoFarM + u * segM;
    const weight = Math.max(0.05, 1 - dM / listenerRadiusM);
    arrivals.push({ time: travelM / SPEED_OF_SOUND, energy: energy * weight });
  }
  return distSoFarM + segM;
}

/**
 * @param {Room} room
 * @param {number} roomExtentM
 * @param {(id: string) => { alpha: number }} getMaterial
 */
export function computeSabine(room, roomExtentM, getMaterial) {
  const verts = room.vertices;
  const scale = canvasToMetersScale(verts, roomExtentM);
  const areaCanvas = Math.abs(polygonArea(verts));
  const heightM = roomExtentM * 0.45;
  const volume = areaCanvas * scale * scale * heightM;
  let absorbed = 0;
  for (let i = 0; i < verts.length; i++) {
    const j = (i + 1) % verts.length;
    const segLen = Math.hypot(verts[j].x - verts[i].x, verts[j].y - verts[i].y) * scale;
    const mat = getMaterial(room.wallMaterials[i] ?? 'concrete');
    absorbed += segLen * heightM * mat.alpha;
  }
  const avgAlpha =
    verts.reduce((s, _, i) => s + getMaterial(room.wallMaterials[i] ?? 'concrete').alpha, 0) / verts.length;
  absorbed += areaCanvas * scale * scale * avgAlpha * 0.12;
  if (absorbed < 1e-9) return 99;
  return (0.161 * volume) / absorbed;
}

/**
 * @param {Room} room
 * @param {Vec2} source
 * @param {Vec2} listener
 * @param {object} [opts]
 */
export async function traceAcousticField(room, source, listener, opts = {}) {
  const rayCount = opts.rayCount ?? DEFAULT_RAY_COUNT;
  const roomExtentM = opts.roomExtentM ?? 24;
  const irDurationSec = opts.irDurationSec ?? 3.5;
  const sampleRate = opts.sampleRate ?? 44100;
  const heatCols = opts.heatmapCols ?? 48;
  const heatRows = opts.heatmapRows ?? 36;
  const listenerRadiusM = opts.listenerRadiusM ?? DEFAULT_LISTENER_RADIUS_M;
  const collectPaths = opts.collectPaths ?? false;
  const maxPaths = opts.maxPaths ?? 120;

  const verts = room.vertices;
  const scaleM = canvasToMetersScale(verts, roomExtentM);
  const bounds = polygonBounds(verts);
  const cellW = bounds.width / heatCols || 1;
  const cellH = bounds.height / heatRows || 1;

  const irLen = Math.ceil(irDurationSec * sampleRate);
  const ir = new Float32Array(irLen);
  const heatmap = new Float32Array(heatCols * heatRows);
  const arrivals = [];
  /** @type {{ points: Vec2[], energy: number, isEarly: boolean }[]} */
  const highlightPaths = [];

  for (let r = 0; r < rayCount; r++) {
    const angle = (r / rayCount) * Math.PI * 2;
    let dir = { x: Math.cos(angle), y: Math.sin(angle) };
    let energy = 1.0;
    let distM = 0;
    let origin = { ...source };
    /** @type {Vec2[] | null} */
    const pathPoints = collectPaths ? [{ ...source }] : null;

    for (let bounce = 0; bounce <= MAX_REFLECTIONS && energy > 1e-5; bounce++) {
      const hit = findWallHit(origin, dir, room);
      const end = hit ? hit.point : add(origin, scale(dir, 5000));
      sampleListenerAlongSegment(origin, end, listener, distM, scaleM, energy, listenerRadiusM, arrivals);
      rasterizeSegmentEnergy(heatmap, heatCols, heatRows, bounds, cellW, cellH, origin, end, energy);

      if (pathPoints) {
        pathPoints.push({ ...end });
        if (bounce <= 2 && highlightPaths.length < maxPaths && energy > 0.05) {
          highlightPaths.push({
            points: pathPoints.map((p) => ({ ...p })),
            energy,
            isEarly: bounce <= 2,
          });
        }
      }

      if (!hit) break;

      const segM = hit.t * scaleM;
      distM += segM;
      const wallIdx = hit.wallIndex;
      const mat = getMaterial(room.wallMaterials[wallIdx] ?? 'concrete');
      energy *= 1 - mat.alpha;
      if (energy < 1e-5) break;

      const incoming = dir;
      const outDir = normalize(reflect(incoming, hit.normal));
      origin = add(hit.point, scale(outDir, 0.02));
      dir = outDir;
    }
  }

  arrivals.sort((a, b) => a.time - b.time);
  for (const arr of arrivals) {
    const idx = Math.round(arr.time * sampleRate);
    if (idx >= 0 && idx < irLen) ir[idx] += arr.energy;
  }

  let maxIr = 0;
  for (let i = 0; i < irLen; i++) maxIr = Math.max(maxIr, Math.abs(ir[i]));
  if (maxIr > 0) {
    const norm = 0.95 / maxIr;
    for (let i = 0; i < irLen; i++) ir[i] *= norm;
  }

  let maxHeat = 0;
  for (let i = 0; i < heatmap.length; i++) maxHeat = Math.max(maxHeat, heatmap[i]);
  if (maxHeat > 0) {
    for (let i = 0; i < heatmap.length; i++) heatmap[i] /= maxHeat;
  }

  return {
    ir,
    sampleRate,
    heatmap,
    heatCols,
    heatRows,
    bounds,
    highlightPaths,
    sabineRT60: computeSabine(room, roomExtentM, getMaterial),
    arrivalCount: arrivals.length,
    scaleM,
    perimeterM: polygonPerimeter(verts) * scaleM,
    areaM2: Math.abs(polygonArea(verts)) * scaleM * scaleM,
  };
}