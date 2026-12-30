import { WORLD } from "./constants.js";
import {
  CENTER,
  INBOUND_DIR,
  OUTBOUND_DIR,
  exitApproach,
  exitLaneForMovement,
  laneForMovement,
  pointOnInbound,
  pointOnOutbound,
  spawnFrontCoord,
} from "./geometry.js";

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function headingOf(a, b) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function pushSample(samples, point) {
  const prev = samples[samples.length - 1];
  if (prev && dist(prev, point) < 0.35) return;
  samples.push({ x: point.x, y: point.y });
}

function sampleLine(samples, from, to, step) {
  const length = dist(from, to);
  const n = Math.max(1, Math.ceil(length / step));
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    pushSample(samples, { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) });
  }
}

function sampleQuadratic(samples, p0, p1, p2, step) {
  const approx = dist(p0, p1) + dist(p1, p2);
  const n = Math.max(8, Math.ceil(approx / step));
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const u = 1 - t;
    pushSample(samples, {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    });
  }
}

function intersectionEntry(approach, lane) {
  const edge = WORLD.roadHalf;
  if (approach === "N") return pointOnInbound(approach, lane, CENTER - edge);
  if (approach === "S") return pointOnInbound(approach, lane, CENTER + edge);
  if (approach === "W") return pointOnInbound(approach, lane, CENTER - edge);
  return pointOnInbound(approach, lane, CENTER + edge);
}

function intersectionExit(exit, lane) {
  const edge = WORLD.roadHalf;
  if (exit === "N") return pointOnOutbound(exit, lane, CENTER - edge);
  if (exit === "S") return pointOnOutbound(exit, lane, CENTER + edge);
  if (exit === "W") return pointOnOutbound(exit, lane, CENTER - edge);
  return pointOnOutbound(exit, lane, CENTER + edge);
}

function despawnPoint(exit, lane) {
  const pad = 48;
  if (exit === "N") return pointOnOutbound(exit, lane, -pad);
  if (exit === "S") return pointOnOutbound(exit, lane, WORLD.size + pad);
  if (exit === "W") return pointOnOutbound(exit, lane, -pad);
  return pointOnOutbound(exit, lane, WORLD.size + pad);
}

function leftControl(approach) {
  if (approach === "N") return { x: CENTER + 30, y: CENTER + 36 };
  if (approach === "S") return { x: CENTER - 30, y: CENTER - 36 };
  if (approach === "E") return { x: CENTER + 36, y: CENTER + 30 };
  return { x: CENTER - 36, y: CENTER - 30 };
}

function finalize(samples) {
  const pts = samples.map((p) => ({ x: p.x, y: p.y, s: 0, heading: 0 }));
  for (let i = 1; i < pts.length; i += 1) {
    pts[i].s = pts[i - 1].s + dist(pts[i - 1], pts[i]);
    pts[i - 1].heading = headingOf(pts[i - 1], pts[i]);
  }
  pts[pts.length - 1].heading = pts[pts.length - 2]?.heading ?? 0;
  return {
    samples: pts,
    length: pts[pts.length - 1].s,
  };
}

export function buildPath(approach, movement) {
  const lane = laneForMovement(movement);
  const exit = exitApproach(approach, movement);
  const exitLane = exitLaneForMovement(movement);
  const start = pointOnInbound(approach, lane, spawnFrontCoord(approach));
  const entry = intersectionEntry(approach, lane);
  const leave = intersectionExit(exit, exitLane);
  const end = despawnPoint(exit, exitLane);
  const samples = [{ x: start.x, y: start.y }];
  sampleLine(samples, start, entry, WORLD.sampleStep);

  if (movement === "through") {
    sampleLine(samples, entry, leave, WORLD.sampleStep);
  } else if (movement === "right") {
    sampleQuadratic(samples, entry, rightTurnCorner(approach, entry, leave), leave, WORLD.sampleStep * 0.7);
  } else {
    sampleQuadratic(samples, entry, leftControl(approach), leave, WORLD.sampleStep * 0.7);
  }

  sampleLine(samples, leave, end, WORLD.sampleStep);
  const path = finalize(samples);
  path.approach = approach;
  path.movement = movement;
  path.lane = lane;
  path.exit = exit;
  path.exitLane = exitLane;
  path.entryS = nearestS(path, entry);
  path.leaveS = nearestS(path, leave);
  path.inboundHeading = INBOUND_DIR[approach].heading;
  path.outboundHeading = OUTBOUND_DIR[exit].heading;
  return path;
}

function rightTurnCorner(approach, entry, leave) {
  if (approach === "N") return { x: entry.x, y: leave.y };
  if (approach === "S") return { x: entry.x, y: leave.y };
  if (approach === "E") return { x: leave.x, y: entry.y };
  return { x: leave.x, y: entry.y };
}

function nearestS(path, point) {
  let best = 0;
  let bestD = Infinity;
  for (const sample of path.samples) {
    const d = dist(sample, point);
    if (d < bestD) {
      bestD = d;
      best = sample.s;
    }
  }
  return best;
}

const PATH_CACHE = new Map();

export function getPath(approach, movement) {
  const key = `${approach}:${movement}`;
  if (!PATH_CACHE.has(key)) PATH_CACHE.set(key, buildPath(approach, movement));
  return PATH_CACHE.get(key);
}

export function poseOnPath(path, s) {
  const samples = path.samples;
  const target = Math.max(0, Math.min(path.length, s));
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s < target) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(1, lo);
  const a = samples[i - 1];
  const b = samples[i];
  const span = Math.max(0.0001, b.s - a.s);
  const t = (target - a.s) / span;
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    heading: a.heading + wrapAngle(b.heading - a.heading) * t,
    s: target,
  };
}

export function wrapAngle(delta) {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function frontPose(vehicle) {
  return poseOnPath(vehicle.path, vehicle.s);
}

export function centerPose(vehicle) {
  return poseOnPath(vehicle.path, Math.max(0, vehicle.s - vehicle.length / 2));
}
