import {
  WORLD_W,
  WORLD_H,
  RES,
  GW,
  GH,
  GSIZE,
  ROBOT_R,
  BRUSH_R,
  HARD_OFFSETS,
  BRUSH_OFFSETS,
  L_UNKNOWN,
  worldToGrid,
  clamp,
  wrapAngle,
} from "./constants.js";
import { pointInObject, resolveCircleObject } from "./geometry.js";
import { createOccupancyGrid, bresenhamUpdate, resetOccupancyGrid } from "./occupancy.js";
import { scanLidar } from "./raycast.js";
import { PRESETS } from "./presets.js";
import { rebuildCostGrid, createCostGrid } from "./costmap.js";
import { planAStar, isSegmentClear } from "./astar.js";
import {
  detectFrontiers,
  chooseBestFrontier,
  buildZigzagWaypoints,
  pickNextZigzagTarget,
} from "./planner.js";

function cloneObjs(list) {
  return list.map((o) => ({ ...o }));
}

export function createSim(presetKey = "apartment") {
  const grid = createOccupancyGrid();
  const sim = {
    presetKey,
    walls: [],
    furniture: [],
    dynamicObstacles: [],
    dock: null,
    rooms: [],
    truePose: { x: 0, y: 0, theta: 0 },
    estPose: { x: 0, y: 0, theta: 0 },
    logOdds: grid.logOdds,
    confirmedFree: grid.confirmedFree,
    scanStamp: grid.scanStamp,
    scanId: 0,
    costGrid: createCostGrid(),
    gtOcc: new Uint8Array(GSIZE),
    gtWallOnly: new Uint8Array(GSIZE),
    interiorMask: new Uint8Array(GSIZE),
    walkableMask: new Uint8Array(GSIZE),
    cleanGrid: new Uint8Array(GSIZE),
    likelihood: new Float32Array(GSIZE),
    totalInteriorCells: 1,
    totalWalkableCells: 1,
    beams: 120,
    maxRange: 4.8,
    noiseSigma: 0.012,
    odomDrift: false,
    scanMatch: true,
    paused: false,
    speed: 1,
    state: "WALL FOLLOW",
    battery: 100,
    time: 0,
    replanCount: 0,
    replanTimer: 0,
    replanCooldown: 0,
    replanFlash: 0,
    bumperFlash: 0,
    wallFollowTimer: 0,
    wallFollowDist: 0,
    wallFollowStart: { x: 0, y: 0 },
    stuckCheckTimer: 0,
    stuckRefPos: { x: 0, y: 0 },
    recoveryMode: null,
    plannedPath: [],
    pathIndex: 0,
    activeGoal: null,
    userNavGoal: null,
    frontiers: [],
    zigzagTargets: [],
    zigzagNeedsRebuild: true,
    scanHits: [],
    trueTrail: [],
    estTrail: [],
    lastTrailPos: { x: 0, y: 0 },
    savedMissionBeforeCharge: null,
    chargingDwell: 0,
    metrics: {
      explore: 0,
      clean: 0,
      iou: 0,
      error: 0,
      poseErr: 0,
    },
    scanCountAccum: 0,
    nextDynId: 1,
    grid,
  };
  loadPreset(sim, presetKey);
  return sim;
}

export function allSolidObjects(sim, includeWalls = true) {
  if (includeWalls) return sim.walls.concat(sim.furniture, sim.dynamicObstacles);
  return sim.furniture.concat(sim.dynamicObstacles);
}

export function rebuildGroundTruthGrid(sim) {
  const gtOcc = sim.gtOcc;
  const gtWallOnly = sim.gtWallOnly;
  gtOcc.fill(0);
  gtWallOnly.fill(0);
  const walls = sim.walls;
  const objs = sim.furniture.concat(sim.dynamicObstacles);

  for (let gy = 0; gy < GH; gy++) {
    const wy = (gy + 0.5) * RES;
    for (let gx = 0; gx < GW; gx++) {
      const wx = (gx + 0.5) * RES;
      const idx = gy * GW + gx;
      let hitWall = false;
      for (let i = 0; i < walls.length; i++) {
        if (pointInObject(wx, wy, walls[i], 0)) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        gtWallOnly[idx] = 1;
        gtOcc[idx] = 1;
        continue;
      }
      for (let i = 0; i < objs.length; i++) {
        if (pointInObject(wx, wy, objs[i], 0)) {
          gtOcc[idx] = 1;
          break;
        }
      }
    }
  }

  const interior = sim.interiorMask;
  interior.fill(0);
  const [sx, sy] = worldToGrid(sim.dock.approachX, sim.dock.approachY);
  const startIdx = sy * GW + sx;
  const queue = new Int32Array(GSIZE);
  let head = 0;
  let tail = 0;
  if (!gtWallOnly[startIdx]) {
    interior[startIdx] = 1;
    queue[tail++] = startIdx;
  }
  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % GW;
    const cy = (cur / GW) | 0;
    const nbrs = [
      cx > 0 ? cur - 1 : -1,
      cx < GW - 1 ? cur + 1 : -1,
      cy > 0 ? cur - GW : -1,
      cy < GH - 1 ? cur + GW : -1,
    ];
    for (let k = 0; k < 4; k++) {
      const n = nbrs[k];
      if (n >= 0 && !interior[n] && !gtWallOnly[n]) {
        interior[n] = 1;
        queue[tail++] = n;
      }
    }
  }
  const wallBorder = new Uint8Array(GSIZE);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      if (!interior[idx] && gtWallOnly[idx]) {
        let adj = false;
        for (let dy = -1; dy <= 1 && !adj; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            const ny = gy + dy;
            if (nx >= 0 && nx < GW && ny >= 0 && ny < GH && interior[ny * GW + nx]) {
              adj = true;
              break;
            }
          }
        }
        if (adj) wallBorder[idx] = 1;
      }
    }
  }
  let intCount = 0;
  for (let i = 0; i < GSIZE; i++) {
    if (wallBorder[i]) interior[i] = 1;
    if (interior[i]) intCount++;
  }
  sim.totalInteriorCells = Math.max(1, intCount);

  const gtInflated = new Uint8Array(GSIZE);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      if (gtOcc[gy * GW + gx]) {
        for (let k = 0; k < HARD_OFFSETS.length; k++) {
          const nx = gx + HARD_OFFSETS[k].dx;
          const ny = gy + HARD_OFFSETS[k].dy;
          if (nx >= 0 && nx < GW && ny >= 0 && ny < GH) {
            gtInflated[ny * GW + nx] = 1;
          }
        }
      }
    }
  }

  const walkable = sim.walkableMask;
  walkable.fill(0);
  head = 0;
  tail = 0;
  if (!gtInflated[startIdx]) {
    walkable[startIdx] = 1;
    queue[tail++] = startIdx;
  }
  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % GW;
    const cy = (cur / GW) | 0;
    const nbrs = [
      cx > 0 ? cur - 1 : -1,
      cx < GW - 1 ? cur + 1 : -1,
      cy > 0 ? cur - GW : -1,
      cy < GH - 1 ? cur + GW : -1,
    ];
    for (let k = 0; k < 4; k++) {
      const n = nbrs[k];
      if (n >= 0 && !walkable[n] && !gtInflated[n]) {
        walkable[n] = 1;
        queue[tail++] = n;
      }
    }
  }
  const brushWalk = new Uint8Array(walkable);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      if (walkable[gy * GW + gx]) {
        for (let k = 0; k < BRUSH_OFFSETS.length; k++) {
          const nx = gx + BRUSH_OFFSETS[k].dx;
          const ny = gy + BRUSH_OFFSETS[k].dy;
          if (nx >= 0 && nx < GW && ny >= 0 && ny < GH) {
            const nidx = ny * GW + nx;
            if (!gtOcc[nidx]) brushWalk[nidx] = 1;
          }
        }
      }
    }
  }
  let wCount = 0;
  for (let i = 0; i < GSIZE; i++) {
    walkable[i] = brushWalk[i];
    if (walkable[i]) wCount++;
  }
  sim.totalWalkableCells = Math.max(1, wCount);
}

export function loadPreset(sim, key) {
  const p = PRESETS[key];
  if (!p) return;
  sim.presetKey = key;
  sim.walls = cloneObjs(p.walls);
  sim.furniture = cloneObjs(p.furniture);
  sim.dynamicObstacles = [];
  sim.dock = { ...p.dock };
  sim.rooms = p.rooms.map((r) => ({ ...r }));
  sim.truePose = { ...p.start };
  sim.estPose = { ...p.start };
  sim.battery = 100;
  sim.time = 0;
  sim.state = "WALL FOLLOW";
  sim.replanCount = 0;
  sim.replanTimer = 0;
  sim.replanCooldown = 0;
  sim.replanFlash = 0;
  sim.bumperFlash = 0;
  sim.wallFollowTimer = 0;
  sim.wallFollowDist = 0;
  sim.wallFollowStart = { x: p.start.x, y: p.start.y };
  sim.stuckCheckTimer = 0;
  sim.stuckRefPos = { x: p.start.x, y: p.start.y };
  sim.recoveryMode = null;
  sim.plannedPath = [];
  sim.pathIndex = 0;
  sim.activeGoal = null;
  sim.userNavGoal = null;
  sim.frontiers = [];
  sim.zigzagTargets = [];
  sim.zigzagNeedsRebuild = true;
  sim.scanHits = [];
  sim.trueTrail = [{ x: p.start.x, y: p.start.y }];
  sim.estTrail = [{ x: p.start.x, y: p.start.y }];
  sim.lastTrailPos = { x: p.start.x, y: p.start.y };
  sim.savedMissionBeforeCharge = null;
  sim.chargingDwell = 0;
  sim.cleanGrid.fill(0);
  resetOccupancyGrid(sim.grid);
  sim.scanId = 0;
  rebuildGroundTruthGrid(sim);
  performLidarScanAndMap(sim, true);
  rebuildCostGrid(sim.logOdds, sim.costGrid);
  stampBrushClean(sim, sim.truePose.x, sim.truePose.y);
  updateMetrics(sim);
}

function rebuildLikelihoodField(sim) {
  const L = sim.logOdds;
  const lf = sim.likelihood;
  lf.fill(0);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const idx = gy * GW + gx;
      if (L[idx] > 0.25) {
        const strength = Math.min(1.0, L[idx] / 4.5);
        for (let dy = -2; dy <= 2; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= GH) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= GW) continue;
            const d2 = dx * dx + dy * dy;
            const w = strength * Math.exp(-d2 * 0.55);
            const nidx = ny * GW + nx;
            if (w > lf[nidx]) lf[nidx] = w;
          }
        }
      }
    }
  }
}

export function runScanToMapMatch(sim, hits) {
  let occSum = 0;
  const L = sim.logOdds;
  for (let i = 0; i < GSIZE; i += 4) {
    if (L[i] > 0.4) occSum++;
  }
  if (occSum < 8) return;

  rebuildLikelihoodField(sim);
  const lf = sim.likelihood;
  const sample = [];
  const step = Math.max(1, Math.floor(hits.length / 40));
  for (let i = 0; i < hits.length; i += step) {
    if (hits[i].hit) sample.push(hits[i]);
  }
  if (sample.length < 6) return;

  const base = sim.estPose;
  const evalPose = (px, py, pth) => {
    let score = 0;
    for (let i = 0; i < sample.length; i++) {
      const h = sample[i];
      const a = pth + h.relAngle;
      const hx = px + h.dist * Math.cos(a);
      const hy = py + h.dist * Math.sin(a);
      const gx = Math.floor(hx / RES);
      const gy = Math.floor(hy / RES);
      if (gx >= 0 && gx < GW && gy >= 0 && gy < GH) {
        score += lf[gy * GW + gx];
      }
    }
    const dx = px - base.x;
    const dy = py - base.y;
    const dt = wrapAngle(pth - base.theta);
    score -= 1.8 * (dx * dx + dy * dy) + 6.5 * (dt * dt);
    return score;
  };

  let bestX = base.x;
  let bestY = base.y;
  let bestTh = base.theta;
  let bestScore = evalPose(bestX, bestY, bestTh);

  const dPos1 = [-0.08, -0.04, 0, 0.04, 0.08];
  const dAng1 = [-0.05, -0.025, 0, 0.025, 0.05];
  for (let ai = 0; ai < dAng1.length; ai++) {
    const th = base.theta + dAng1[ai];
    for (let yi = 0; yi < dPos1.length; yi++) {
      const py = base.y + dPos1[yi];
      for (let xi = 0; xi < dPos1.length; xi++) {
        const px = base.x + dPos1[xi];
        const sc = evalPose(px, py, th);
        if (sc > bestScore) {
          bestScore = sc;
          bestX = px;
          bestY = py;
          bestTh = th;
        }
      }
    }
  }

  const cX = bestX;
  const cY = bestY;
  const cTh = bestTh;
  const dPos2 = [-0.024, -0.012, 0, 0.012, 0.024];
  const dAng2 = [-0.016, -0.008, 0, 0.008, 0.016];
  for (let ai = 0; ai < dAng2.length; ai++) {
    const th = cTh + dAng2[ai];
    for (let yi = 0; yi < dPos2.length; yi++) {
      const py = cY + dPos2[yi];
      for (let xi = 0; xi < dPos2.length; xi++) {
        const px = cX + dPos2[xi];
        const sc = evalPose(px, py, th);
        if (sc > bestScore) {
          bestScore = sc;
          bestX = px;
          bestY = py;
          bestTh = th;
        }
      }
    }
  }

  sim.estPose.x = bestX;
  sim.estPose.y = bestY;
  sim.estPose.theta = wrapAngle(bestTh);
}

export function performLidarScanAndMap(sim, skipMatch = false) {
  const objs = allSolidObjects(sim, true);
  const pose = sim.truePose;
  const hits = scanLidar(pose.x, pose.y, pose.theta, sim.beams, sim.maxRange, objs, sim.noiseSigma);
  sim.scanHits = hits;
  sim.scanCountAccum += hits.length;

  if (!skipMatch && sim.scanMatch && sim.odomDrift) {
    runScanToMapMatch(sim, hits);
  } else if (!sim.odomDrift) {
    sim.estPose.x = sim.truePose.x;
    sim.estPose.y = sim.truePose.y;
    sim.estPose.theta = sim.truePose.theta;
  }

  sim.scanId++;
  sim.grid.scanId = sim.scanId;
  const [rx, ry] = worldToGrid(sim.estPose.x, sim.estPose.y);
  let newlyBlocked = false;
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    const hx = sim.estPose.x + h.dist * Math.cos(sim.estPose.theta + h.relAngle);
    const hy = sim.estPose.y + h.dist * Math.sin(sim.estPose.theta + h.relAngle);
    const [ex, ey] = worldToGrid(hx, hy);
    const newly = bresenhamUpdate(sim.grid, rx, ry, ex, ey, h.hit);
    if (newly) {
      const dist = Math.hypot(hx - sim.estPose.x, hy - sim.estPose.y);
      if (dist < 1.35) newlyBlocked = true;
    }
  }
  return newlyBlocked;
}

export function stampBrushClean(sim, wx, wy) {
  const [gx, gy] = worldToGrid(wx, wy);
  for (let k = 0; k < BRUSH_OFFSETS.length; k++) {
    const nx = gx + BRUSH_OFFSETS[k].dx;
    const ny = gy + BRUSH_OFFSETS[k].dy;
    if (nx >= 0 && nx < GW && ny >= 0 && ny < GH) {
      const idx = ny * GW + nx;
      if (!sim.gtOcc[idx]) sim.cleanGrid[idx] = 1;
    }
  }
}

function getSectorMinDist(sim, centerRelAngle, halfCone) {
  let minD = sim.maxRange;
  const hits = sim.scanHits;
  for (let i = 0; i < hits.length; i++) {
    const diff = Math.abs(wrapAngle(hits[i].relAngle - centerRelAngle));
    if (diff <= halfCone && hits[i].dist < minD) minD = hits[i].dist;
  }
  return minD;
}

function pathBlockedAhead(sim) {
  const path = sim.plannedPath;
  if (!path || path.length === 0) return false;
  const ep = sim.estPose;
  const checkLimit = Math.min(path.length, sim.pathIndex + 4);
  for (let i = sim.pathIndex; i < checkLimit; i++) {
    const wp = path[i];
    const isFinalDock = sim.state === "RETURNING" && i === path.length - 1;
    if (isFinalDock) continue;
    const dist = Math.hypot(wp.x - ep.x, wp.y - ep.y);
    const steps = Math.max(2, Math.ceil(dist / 0.08));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = ep.x + (wp.x - ep.x) * t;
      const y = ep.y + (wp.y - ep.y) * t;
      if (Math.hypot(x - ep.x, y - ep.y) < 0.32) continue;
      const [gx, gy] = worldToGrid(x, y);
      if (sim.costGrid[gy * GW + gx] === 255) return true;
    }
  }
  return false;
}

export function triggerReplan(sim, reason = "obstacle") {
  sim.replanCount++;
  sim.replanFlash = 1.0;
  sim.replanCooldown = 1.35;
  if (sim.state !== "RETURNING" && sim.state !== "CHARGING" && sim.state !== "DONE") {
    sim.state = "REPLAN";
    sim.replanTimer = 0.75;
  }
  const ep = sim.estPose;
  if (sim.userNavGoal) {
    const path = planAStar(sim.logOdds, sim.costGrid, ep.x, ep.y, sim.userNavGoal.x, sim.userNavGoal.y, {
      knownSafeOnly: false,
      allowGoalUnknown: true,
    });
    if (path) {
      sim.plannedPath = path;
      sim.pathIndex = 0;
      return true;
    }
    sim.userNavGoal = null;
  }
  if (sim.state === "RETURNING") {
    const d = sim.dock;
    const path =
      planAStar(sim.logOdds, sim.costGrid, ep.x, ep.y, d.approachX, d.approachY, {
        knownSafeOnly: true,
        allowGoalUnknown: false,
      }) ||
      planAStar(sim.logOdds, sim.costGrid, ep.x, ep.y, d.approachX, d.approachY, {
        knownSafeOnly: false,
        allowGoalUnknown: true,
      });
    if (path) {
      path.push({ x: d.x, y: d.y });
      sim.plannedPath = path;
      sim.pathIndex = 0;
      return true;
    }
  }
  if (sim.activeGoal) {
    const path = planAStar(sim.logOdds, sim.costGrid, ep.x, ep.y, sim.activeGoal.x, sim.activeGoal.y, {
      knownSafeOnly: false,
      allowGoalUnknown: true,
    });
    if (path) {
      sim.plannedPath = path;
      sim.pathIndex = 0;
      return true;
    }
  }
  const fr = chooseBestFrontier(detectFrontiers(sim.logOdds, sim.costGrid), ep, sim.logOdds, sim.costGrid);
  if (fr) {
    sim.activeGoal = fr.goal;
    sim.plannedPath = fr.path;
    sim.pathIndex = 0;
    return true;
  }
  if (sim.zigzagNeedsRebuild || sim.zigzagTargets.length === 0) {
    sim.zigzagTargets = buildZigzagWaypoints(sim.logOdds, sim.costGrid, sim.cleanGrid);
    sim.zigzagNeedsRebuild = false;
  }
  const zz = pickNextZigzagTarget(sim.zigzagTargets, ep, sim.logOdds, sim.costGrid, sim.cleanGrid);
  sim.zigzagTargets = zz.remaining;
  if (zz.plan) {
    sim.activeGoal = zz.plan.goal;
    sim.plannedPath = zz.plan.path;
    sim.pathIndex = 0;
    return true;
  }
  sim.plannedPath = [];
  return false;
}

export function initiateReturnToDock(sim, fromLowBattery = false) {
  if (sim.state === "CHARGING") return;
  if (sim.state !== "RETURNING") {
    if (sim.state !== "DONE") {
      sim.savedMissionBeforeCharge = sim.state === "REPLAN" ? "FRONTIER" : sim.state;
    } else {
      sim.savedMissionBeforeCharge = "DONE";
    }
  }
  sim.userNavGoal = null;
  sim.state = "RETURNING";
  const ep = sim.estPose;
  const d = sim.dock;
  const path =
    planAStar(sim.logOdds, sim.costGrid, ep.x, ep.y, d.approachX, d.approachY, {
      knownSafeOnly: true,
      allowGoalUnknown: false,
    }) ||
    planAStar(sim.logOdds, sim.costGrid, ep.x, ep.y, d.approachX, d.approachY, {
      knownSafeOnly: false,
      allowGoalUnknown: true,
    }) || [{ x: d.approachX, y: d.approachY }];
  path.push({ x: d.x, y: d.y });
  sim.activeGoal = { x: d.x, y: d.y, type: "dock" };
  sim.plannedPath = path;
  sim.pathIndex = 0;
  sim.chargingDwell = fromLowBattery ? 0 : 1.0;
}

function chooseFrontierAndPlan(sim) {
  sim.frontiers = detectFrontiers(sim.logOdds, sim.costGrid);
  const plan = chooseBestFrontier(sim.frontiers, sim.estPose, sim.logOdds, sim.costGrid);
  if (!plan) return false;
  sim.activeGoal = plan.goal;
  sim.plannedPath = plan.path;
  sim.pathIndex = 0;
  return true;
}

function pickZigzagAndPlan(sim) {
  if (sim.zigzagNeedsRebuild || sim.zigzagTargets.length === 0) {
    sim.zigzagTargets = buildZigzagWaypoints(sim.logOdds, sim.costGrid, sim.cleanGrid);
    sim.zigzagNeedsRebuild = false;
  }
  const zz = pickNextZigzagTarget(sim.zigzagTargets, sim.estPose, sim.logOdds, sim.costGrid, sim.cleanGrid);
  sim.zigzagTargets = zz.remaining;
  if (!zz.plan) return false;
  sim.activeGoal = zz.plan.goal;
  sim.plannedPath = zz.plan.path;
  sim.pathIndex = 0;
  return true;
}

export function stepKinematics(sim, v, omega, dt) {
  const tp = sim.truePose;
  const ep = sim.estPose;
  const objs = allSolidObjects(sim, true);

  const nextTheta = wrapAngle(tp.theta + omega * dt);
  const midTheta = tp.theta + omega * dt * 0.5;
  let nx = tp.x + v * Math.cos(midTheta) * dt;
  let ny = tp.y + v * Math.sin(midTheta) * dt;

  let collided = false;
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < objs.length; i++) {
      const res = resolveCircleObject(nx, ny, ROBOT_R, objs[i]);
      if (res) {
        nx += res.nx * res.pen;
        ny += res.ny * res.pen;
        collided = true;
      }
    }
    nx = clamp(nx, ROBOT_R + 0.05, WORLD_W - ROBOT_R - 0.05);
    ny = clamp(ny, ROBOT_R + 0.05, WORLD_H - ROBOT_R - 0.05);
  }
  if (collided) sim.bumperFlash = 0.6;

  const actualDx = nx - tp.x;
  const actualDy = ny - tp.y;
  const actualDs = Math.hypot(actualDx, actualDy);
  const actualDth = wrapAngle(nextTheta - tp.theta);

  tp.x = nx;
  tp.y = ny;
  tp.theta = nextTheta;

  if (sim.odomDrift) {
    const driftScale = 1.016;
    const yawDrift = actualDs * 0.068 + (Math.random() - 0.5) * 0.015 * actualDs;
    const odomDth = actualDth + yawDrift;
    const odomDs = actualDs * driftScale;
    const odomMid = ep.theta + odomDth * 0.5;
    ep.x += odomDs * Math.cos(odomMid);
    ep.y += odomDs * Math.sin(odomMid);
    ep.theta = wrapAngle(ep.theta + odomDth);
  } else {
    ep.x = tp.x;
    ep.y = tp.y;
    ep.theta = tp.theta;
  }

  if (Math.hypot(tp.x - sim.lastTrailPos.x, tp.y - sim.lastTrailPos.y) >= 0.09) {
    sim.trueTrail.push({ x: tp.x, y: tp.y });
    sim.estTrail.push({ x: ep.x, y: ep.y });
    sim.lastTrailPos = { x: tp.x, y: tp.y };
    if (sim.trueTrail.length > 2600) {
      sim.trueTrail.shift();
      sim.estTrail.shift();
    }
  }
  stampBrushClean(sim, tp.x, tp.y);
  return actualDs;
}

export function computeControl(sim, dt) {
  const ep = sim.estPose;

  if (sim.state === "CHARGING") {
    sim.battery = Math.min(100, sim.battery + dt * 18.0);
    sim.chargingDwell = Math.max(0, sim.chargingDwell - dt);
    if (sim.battery >= 100 && sim.chargingDwell <= 0) {
      const targetState = sim.savedMissionBeforeCharge;
      sim.savedMissionBeforeCharge = null;
      if (targetState === "DONE") {
        sim.state = "DONE";
        sim.plannedPath = [];
      } else if (chooseFrontierAndPlan(sim)) {
        sim.state = "FRONTIER";
      } else if (pickZigzagAndPlan(sim)) {
        sim.state = "ZIGZAG";
      } else {
        sim.state = "DONE";
      }
    }
    return { v: 0, omega: 0 };
  }

  if (sim.state === "DONE") return { v: 0, omega: 0 };

  if (sim.battery <= 20.0 && sim.state !== "RETURNING") {
    initiateReturnToDock(sim, true);
  }

  if (sim.recoveryMode) {
    sim.recoveryMode.timer -= dt;
    if (sim.recoveryMode.timer <= 0) {
      sim.recoveryMode = null;
      triggerReplan(sim, "recovery");
      return { v: 0, omega: 0 };
    }
    if (sim.recoveryMode.phase === "back") {
      if (sim.recoveryMode.timer < 0.45) sim.recoveryMode.phase = "turn";
      return { v: -0.24, omega: sim.recoveryMode.dir * 0.4 };
    }
    return { v: 0.04, omega: sim.recoveryMode.dir * 2.2 };
  }

  if (sim.replanTimer > 0) {
    sim.replanTimer -= dt;
    if (sim.replanTimer <= 0 && sim.state === "REPLAN") {
      if (sim.userNavGoal) sim.state = "FRONTIER";
      else if (sim.activeGoal && sim.activeGoal.type === "zigzag") sim.state = "ZIGZAG";
      else sim.state = "FRONTIER";
    }
  }

  const frontDist = getSectorMinDist(sim, 0, 0.55);
  const rightDist = getSectorMinDist(sim, Math.PI / 2, 0.45);
  const frontRightDist = getSectorMinDist(sim, Math.PI / 4, 0.35);
  const leftDist = getSectorMinDist(sim, -Math.PI / 2, 0.45);

  if (sim.state === "WALL FOLLOW" && !sim.userNavGoal) {
    sim.wallFollowTimer += dt;
    const distFromStart = Math.hypot(ep.x - sim.wallFollowStart.x, ep.y - sim.wallFollowStart.y);
    if (
      sim.wallFollowTimer > 12.5 ||
      (sim.wallFollowTimer > 7.5 && distFromStart < 0.55 && sim.wallFollowDist > 5.0)
    ) {
      if (chooseFrontierAndPlan(sim)) sim.state = "FRONTIER";
      else if (pickZigzagAndPlan(sim)) sim.state = "ZIGZAG";
      else sim.state = "DONE";
      return { v: 0, omega: 0 };
    }

    const desiredWallDist = 0.36;
    if (frontDist < 0.39) return { v: 0.02, omega: -2.35 };
    if (frontRightDist > 0.72 && rightDist > 0.68) return { v: 0.42, omega: 1.45 };
    const err = clamp(desiredWallDist - Math.min(rightDist, frontRightDist * 0.85), -0.35, 0.35);
    const omega = clamp(-err * 3.8, -2.1, 2.1);
    return { v: 0.52, omega };
  }

  if (!sim.plannedPath || sim.plannedPath.length === 0 || sim.pathIndex >= sim.plannedPath.length) {
    if (sim.userNavGoal) sim.userNavGoal = null;
    if (sim.state === "RETURNING") {
      const d = sim.dock;
      if (Math.hypot(ep.x - d.x, ep.y - d.y) < 0.24) {
        sim.state = "CHARGING";
        sim.plannedPath = [];
        return { v: 0, omega: 0 };
      }
      initiateReturnToDock(sim, false);
    } else if (sim.state === "FRONTIER" || sim.state === "REPLAN") {
      if (!chooseFrontierAndPlan(sim)) {
        if (pickZigzagAndPlan(sim)) sim.state = "ZIGZAG";
        else {
          sim.state = "DONE";
          sim.plannedPath = [];
        }
      } else if (sim.state === "REPLAN" && sim.replanTimer <= 0) {
        sim.state = "FRONTIER";
      }
    } else if (sim.state === "ZIGZAG") {
      if (!pickZigzagAndPlan(sim)) {
        if (chooseFrontierAndPlan(sim)) sim.state = "FRONTIER";
        else {
          sim.state = "DONE";
          sim.plannedPath = [];
        }
      }
    }
    return { v: 0, omega: 0 };
  }

  let wp = sim.plannedPath[sim.pathIndex];
  while (wp && Math.hypot(wp.x - ep.x, wp.y - ep.y) < 0.2) {
    sim.pathIndex++;
    wp = sim.plannedPath[sim.pathIndex];
  }
  if (!wp) {
    if (sim.state === "RETURNING") {
      sim.state = "CHARGING";
      sim.plannedPath = [];
    } else if (sim.userNavGoal) {
      sim.userNavGoal = null;
      sim.plannedPath = [];
    }
    return { v: 0, omega: 0 };
  }

  const targetAng = Math.atan2(wp.y - ep.y, wp.x - ep.x);
  const angErr = wrapAngle(targetAng - ep.theta);
  const isDockFinal = sim.state === "RETURNING" && sim.pathIndex >= sim.plannedPath.length - 1;
  if (!isDockFinal && frontDist < ROBOT_R + 0.14) {
    const turnDir = leftDist > rightDist ? -1 : 1;
    return { v: -0.05, omega: turnDir * 2.4 };
  }
  if (Math.abs(angErr) > 0.72) {
    return { v: 0.08, omega: clamp(angErr * 3.2, -2.8, 2.8) };
  }
  const speedScale = sim.state === "RETURNING" ? 0.68 : 0.6;
  const v = speedScale * Math.max(0.28, 1.0 - Math.abs(angErr) * 0.65);
  const omega = clamp(angErr * 3.4, -2.6, 2.6);
  return { v, omega };
}

export function updateMetrics(sim) {
  const L = sim.logOdds;
  const gt = sim.gtOcc;
  const interior = sim.interiorMask;
  const walkable = sim.walkableMask;
  let known = 0;
  let cleaned = 0;
  let inter = 0;
  let union = 0;
  let mismatch = 0;
  let compared = 0;
  for (let i = 0; i < GSIZE; i++) {
    if (!interior[i]) continue;
    compared++;
    const observed = Math.abs(L[i]) > L_UNKNOWN;
    if (observed) known++;
    if (walkable[i] && sim.cleanGrid[i]) cleaned++;
    const predOcc = L[i] > 0.35;
    const truthOcc = gt[i] === 1;
    if (observed) {
      if (predOcc && truthOcc) inter++;
      if (predOcc || truthOcc) union++;
      if (predOcc !== truthOcc) mismatch++;
    } else if (truthOcc) {
      union++;
    }
  }
  sim.metrics.explore = (known / sim.totalInteriorCells) * 100;
  let walkClean = 0;
  for (let i = 0; i < GSIZE; i++) {
    if (walkable[i] && sim.cleanGrid[i]) walkClean++;
  }
  sim.metrics.clean = (walkClean / sim.totalWalkableCells) * 100;
  sim.metrics.iou = union > 0 ? (inter / union) * 100 : 0;
  sim.metrics.error = compared > 0 ? (mismatch / compared) * 100 : 0;
  sim.metrics.poseErr = Math.hypot(sim.truePose.x - sim.estPose.x, sim.truePose.y - sim.estPose.y);
  return sim.metrics;
}

export function tickSimulation(sim, simDt) {
  sim.time += simDt;
  sim.replanFlash = Math.max(0, sim.replanFlash - simDt * 1.3);
  sim.replanCooldown = Math.max(0, sim.replanCooldown - simDt);
  sim.bumperFlash = Math.max(0, sim.bumperFlash - simDt * 2.0);

  if (sim.state !== "CHARGING" && sim.state !== "DONE") {
    sim.battery = Math.max(0, sim.battery - simDt * 0.85);
  }

  if (sim.state !== "CHARGING" && sim.state !== "DONE" && !sim.recoveryMode) {
    sim.stuckCheckTimer += simDt;
    if (sim.stuckCheckTimer >= 2.2) {
      const moved = Math.hypot(sim.truePose.x - sim.stuckRefPos.x, sim.truePose.y - sim.stuckRefPos.y);
      sim.stuckRefPos = { x: sim.truePose.x, y: sim.truePose.y };
      sim.stuckCheckTimer = 0;
      if (moved < 0.08) {
        const leftD = getSectorMinDist(sim, -Math.PI / 2, 0.5);
        const rightD = getSectorMinDist(sim, Math.PI / 2, 0.5);
        sim.recoveryMode = { timer: 0.9, phase: "back", dir: leftD > rightD ? -1 : 1 };
      }
    }
  }

  const ctrl = computeControl(sim, simDt);
  const ds = stepKinematics(sim, ctrl.v, ctrl.omega, simDt);
  if (sim.state === "WALL FOLLOW") sim.wallFollowDist += ds;

  const newlyBlockedAhead = performLidarScanAndMap(sim, false);
  rebuildCostGrid(sim.logOdds, sim.costGrid);

  if (sim.state !== "CHARGING" && sim.state !== "DONE" && sim.replanCooldown <= 0) {
    const pathHit = sim.plannedPath.length > 0 && pathBlockedAhead(sim);
    const surpriseNear =
      newlyBlockedAhead &&
      sim.state !== "WALL FOLLOW" &&
      (sim.plannedPath.length > 0 || sim.userNavGoal);
    if (pathHit || surpriseNear) {
      triggerReplan(sim, "dynamic_obstacle");
    }
  }
  updateMetrics(sim);
}

export function robotInsideObstacle(sim) {
  const objs = allSolidObjects(sim, true);
  for (let i = 0; i < objs.length; i++) {
    if (pointInObject(sim.truePose.x, sim.truePose.y, objs[i], -ROBOT_R + 0.02)) return true;
  }
  return false;
}

export function addDynamicBox(sim, wx, wy) {
  sim.dynamicObstacles.push({
    id: `dyn-box-${sim.nextDynId++}`,
    kind: "rect",
    isWall: false,
    movable: true,
    dynamic: true,
    label: "箱子",
    x: clamp(wx, 0.4, WORLD_W - 0.4),
    y: clamp(wy, 0.4, WORLD_H - 0.4),
    w: 0.5,
    h: 0.5,
    angle: 0,
    color: "#d97706",
    style: "box",
  });
  rebuildGroundTruthGrid(sim);
  sim.zigzagNeedsRebuild = true;
}

export { BRUSH_R };
