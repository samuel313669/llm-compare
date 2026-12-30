import { APPROACHES, IDM, VEHICLE_TYPES, WORLD } from "./constants.js";
import {
  approachAxis,
  distanceToStop,
  hasCrossedStop,
  laneForMovement,
} from "./geometry.js";
import { comfortableStopDistance, idmAcceleration } from "./idm.js";
import { centerPose, frontPose, poseOnPath, wrapAngle } from "./paths.js";
import {
  approachLightState,
  createSignalController,
  currentPhase,
  requestApproach,
  setSignalMode,
  signalFor,
  updateSignals,
} from "./signals.js";
import { createVehicle, pickMovement, pickVehicleType, resetVehicleIds } from "./vehicles.js";

export function mulberry32(seed) {
  let t = seed >>> 0;
  return function rng() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function blankDemand() {
  const demand = {};
  for (const approach of APPROACHES) {
    demand[approach] = { queue: 0, wait: 0, approaching: 0, leftQueue: 0, throughQueue: 0 };
  }
  return demand;
}

export function createSimulation(options = {}) {
  resetVehicleIds();
  const sim = {
    time: 0,
    rng: mulberry32(options.seed ?? 20261221),
    vehicles: [],
    signals: createSignalController(options.mode ?? "adaptive"),
    flow: { EW: options.flowEW ?? 1, NS: options.flowNS ?? 1 },
    spawnWait: { N: 0.4, E: 0.8, S: 1.1, W: 0.6 },
    paused: false,
    speed: 1,
    metrics: {
      throughput: 0,
      queue: 0,
      avgWait: 0,
      waitSum: 0,
      waitCount: 0,
      history: [],
    },
    historyClock: 0,
  };
  seedInitialTraffic(sim);
  return sim;
}

function seedInitialTraffic(sim) {
  for (const approach of APPROACHES) {
    const movement = approach === "E" || approach === "W" ? "through" : pickMovement(sim.rng);
    const vehicle = createVehicle({
      type: pickVehicleType(sim.rng),
      approach,
      movement,
      rng: sim.rng,
      s: 70 + sim.rng() * 40,
    });
    sim.vehicles.push(vehicle);
  }
}

export function setPaused(sim, paused) {
  sim.paused = Boolean(paused);
}

export function setSpeed(sim, speed) {
  sim.speed = speed === 2 || speed === 4 ? speed : 1;
}

export function setFlow(sim, axis, value) {
  const next = Math.max(0.25, Math.min(3, Number(value) || 1));
  if (axis === "EW" || axis === "NS") sim.flow[axis] = next;
}

export function setMode(sim, mode) {
  setSignalMode(sim.signals, mode, collectDemand(sim));
}

export function clickApproach(sim, approach) {
  requestApproach(sim.signals, approach, collectDemand(sim));
}

function collectDemand(sim) {
  const demand = blankDemand();
  for (const vehicle of sim.vehicles) {
    if (vehicle.committed || vehicle.finished) continue;
    const front = frontPose(vehicle);
    const dist = distanceToStop(vehicle.approach, front.x, front.y);
    const bucket = demand[vehicle.approach];
    if (vehicle.v < IDM.jamSpeed + 1.2) {
      bucket.queue += 1;
      bucket.wait = Math.max(bucket.wait, vehicle.wait);
      if (vehicle.movement === "left") bucket.leftQueue += 1;
      else bucket.throughQueue += 1;
    } else if (dist < 150) {
      bucket.approaching += 1;
      if (vehicle.movement === "left") bucket.leftQueue += 0.35;
      else bucket.throughQueue += 0.35;
    }
  }
  return demand;
}

function spawnClear(sim, approach, length) {
  for (const vehicle of sim.vehicles) {
    if (vehicle.approach !== approach || vehicle.committed) continue;
    if (vehicle.s < length + vehicle.length + 18) return false;
  }
  return sim.vehicles.length < 72;
}

function maybeSpawn(sim, dt) {
  for (const approach of APPROACHES) {
    const axis = approachAxis(approach);
    sim.spawnWait[approach] -= dt * sim.flow[axis];
    if (sim.spawnWait[approach] > 0) continue;
    const type = pickVehicleType(sim.rng);
    const length = VEHICLE_TYPES[type].length;
    if (!spawnClear(sim, approach, length)) {
      sim.spawnWait[approach] = 0.18;
      continue;
    }
    const movement = pickMovement(sim.rng);
    sim.vehicles.push(
      createVehicle({
        type,
        approach,
        movement,
        rng: sim.rng,
        s: length + 1,
      }),
    );
    const base = 1.55 + sim.rng() * 1.15;
    sim.spawnWait[approach] = base;
  }
}

function findLeader(vehicle, vehicles) {
  const pose = centerPose(vehicle);
  const hx = Math.cos(pose.heading);
  const hy = Math.sin(pose.heading);
  let best = null;
  for (const other of vehicles) {
    if (other.id === vehicle.id || other.finished) continue;
    const op = centerPose(other);
    const dx = op.x - pose.x;
    const dy = op.y - pose.y;
    const along = dx * hx + dy * hy;
    const lat = Math.abs(-dx * hy + dy * hx);
    const headingGap = Math.abs(wrapAngle(pose.heading - op.heading));
    let compatible = false;
    if (!vehicle.committed && !other.committed) {
      compatible =
        vehicle.approach === other.approach &&
        laneForMovement(vehicle.movement) === laneForMovement(other.movement);
    } else if (!vehicle.committed && other.committed) {
      compatible =
        (other.approach === vehicle.approach &&
          laneForMovement(other.movement) === laneForMovement(vehicle.movement)) ||
        (other.path.exit === vehicle.path.exit && lat < WORLD.laneWidth * 0.55);
    } else if (vehicle.committed) {
      const sameExit =
        vehicle.path.exit === other.path.exit && vehicle.path.exitLane === other.path.exitLane;
      compatible = (headingGap < 0.8 && lat < 20) || (sameExit && lat < 22);
      if (!compatible && other.committed) {
        const dist = Math.hypot(dx, dy);
        const touch = (vehicle.length + other.length) * 0.38 + (vehicle.width + other.width) * 0.28;
        if (dist < touch && vehicle.s < other.s) compatible = true;
      }
    }
    if (!compatible) continue;
    if (along <= 4) continue;
    const gap = Math.max(0.2, along - vehicle.length / 2 - other.length / 2);
    if (!best || gap < best.gap) {
      best = { other, gap, closing: vehicle.v - other.v };
    }
  }
  return best;
}

function canEnterIntersection(vehicle, sim) {
  const light = signalFor(sim.signals, vehicle.approach, vehicle.movement);
  if (light === "red") return false;
  if (light === "yellow") {
    const front = frontPose(vehicle);
    const dist = distanceToStop(vehicle.approach, front.x, front.y);
    if (dist > comfortableStopDistance(vehicle.v, vehicle.b) && dist > 10) return false;
  }
  const leader = findLeader(vehicle, sim.vehicles);
  if (leader && leader.gap < vehicle.length * 0.35 + 10) return false;
  for (const other of sim.vehicles) {
    if (other.id === vehicle.id || !other.committed) continue;
    if (other.path.exit === vehicle.path.exit && other.path.exitLane === vehicle.path.exitLane) {
      if (other.s < other.path.leaveS + other.length + 8) return false;
    }
  }
  return true;
}

function integrateVehicle(vehicle, sim, dt) {
  const front = frontPose(vehicle);
  if (!vehicle.committed && hasCrossedStop(vehicle.approach, front.x, front.y)) {
    vehicle.committed = true;
  }

  let v0 = vehicle.v0;
  if (vehicle.committed && vehicle.movement !== "through" && vehicle.s < vehicle.path.leaveS + 6) {
    v0 *= vehicle.movement === "left" ? 0.52 : 0.58;
  }
  if (vehicle.type === "ambulance") v0 *= 1.06;

  let gap = 240;
  let closing = 0;
  let leaderV = v0;
  const leader = findLeader(vehicle, sim.vehicles);
  if (leader) {
    gap = leader.gap;
    closing = leader.closing;
    leaderV = leader.other.v;
  }

  const mustHold = !vehicle.committed && !canEnterIntersection(vehicle, sim);
  if (mustHold) {
    const dist = Math.max(0.4, distanceToStop(vehicle.approach, front.x, front.y));
    if (dist < gap) {
      gap = dist;
      closing = vehicle.v;
      leaderV = 0;
    }
  }

  if (vehicle.committed && vehicle.stuck > 2.4) {
    v0 = Math.max(v0, 28);
    gap = Math.max(gap, 18);
  }

  const acc = idmAcceleration(vehicle.v, v0, gap, closing, vehicle.aMax, vehicle.b);
  const prevS = vehicle.s;
  vehicle.a = acc;
  vehicle.v = Math.max(0, vehicle.v + acc * dt);
  vehicle.s += vehicle.v * dt;
  vehicle.braking = acc < -10 || (mustHold && vehicle.v < 18);
  vehicle.blink += dt * 8;
  vehicle.tripTime += dt;
  if (!vehicle.committed && vehicle.v < IDM.jamSpeed) vehicle.wait += dt;

  if (leader) {
    const after = findLeader(vehicle, sim.vehicles);
    if (after && after.gap < 3.2) {
      vehicle.s = prevS;
      vehicle.v = Math.min(vehicle.v, Math.max(0, after.other.v));
    }
  }

  if (mustHold) {
    const nowFront = frontPose(vehicle);
    const dist = distanceToStop(vehicle.approach, nowFront.x, nowFront.y);
    if (dist < 0.8) {
      const back = 0.8 - dist;
      vehicle.s = Math.max(vehicle.length, vehicle.s - back);
      vehicle.v = 0;
    }
  }

  if (vehicle.committed && vehicle.v < 1.1) vehicle.stuck += dt;
  else vehicle.stuck = Math.max(0, vehicle.stuck - dt * 1.5);

  if (!vehicle.counted && vehicle.s >= vehicle.path.leaveS) {
    vehicle.counted = true;
    sim.metrics.throughput += 1;
    sim.metrics.waitSum += vehicle.wait;
    sim.metrics.waitCount += 1;
  }

  if (vehicle.s - vehicle.length > vehicle.path.length - 2) vehicle.finished = true;
}

function refreshMetrics(sim, dt) {
  const demand = collectDemand(sim);
  let queue = 0;
  for (const approach of APPROACHES) queue += demand[approach].queue;
  sim.metrics.queue = queue;
  sim.metrics.avgWait = sim.metrics.waitCount ? sim.metrics.waitSum / sim.metrics.waitCount : 0;
  sim.historyClock += dt;
  if (sim.historyClock >= 0.45) {
    sim.historyClock = 0;
    sim.metrics.history.push(queue);
    if (sim.metrics.history.length > 72) sim.metrics.history.shift();
  }
}

function stepOnce(sim, dt) {
  sim.time += dt;
  const demand = collectDemand(sim);
  updateSignals(sim.signals, dt, demand);
  maybeSpawn(sim, dt);
  const ordered = [...sim.vehicles].sort((a, b) => b.s - a.s);
  for (const vehicle of ordered) integrateVehicle(vehicle, sim, dt);
  sim.vehicles = sim.vehicles.filter((vehicle) => !vehicle.finished);
  refreshMetrics(sim, dt);
}

export function stepSimulation(sim, dt) {
  if (sim.paused) return;
  const scaled = Math.max(0, dt) * sim.speed;
  const slices = Math.max(1, Math.ceil(scaled / 0.033));
  const h = scaled / slices;
  for (let i = 0; i < slices; i += 1) stepOnce(sim, h);
}

export function snapshot(sim) {
  return {
    time: sim.time,
    paused: sim.paused,
    speed: sim.speed,
    mode: sim.signals.mode,
    flow: { ...sim.flow },
    phase: currentPhase(sim.signals).id,
    stage: sim.signals.stage,
    lights: {
      N: approachLightState(sim.signals, "N"),
      E: approachLightState(sim.signals, "E"),
      S: approachLightState(sim.signals, "S"),
      W: approachLightState(sim.signals, "W"),
    },
    metrics: {
      throughput: sim.metrics.throughput,
      queue: sim.metrics.queue,
      avgWait: sim.metrics.avgWait,
      history: sim.metrics.history.slice(),
    },
    vehicles: sim.vehicles,
    demand: collectDemand(sim),
  };
}

export function minSameLaneGap(sim) {
  let minGap = Infinity;
  const groups = new Map();
  for (const vehicle of sim.vehicles) {
    if (vehicle.committed) continue;
    const key = `${vehicle.approach}:${laneForMovement(vehicle.movement)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(vehicle);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => b.s - a.s);
    for (let i = 0; i < list.length - 1; i += 1) {
      const gap = list[i].s - list[i].length - list[i + 1].s;
      if (gap < minGap) minGap = gap;
    }
  }
  return minGap;
}

export function intersectionStragglers(sim, threshold = 7) {
  return sim.vehicles.filter((vehicle) => vehicle.committed && vehicle.stuck > threshold);
}

export { poseOnPath };
