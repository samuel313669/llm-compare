import { WORLD } from "./constants.js";

export const CENTER = WORLD.size / 2;

export const INBOUND_DIR = {
  N: { x: 0, y: 1, heading: Math.PI / 2 },
  S: { x: 0, y: -1, heading: -Math.PI / 2 },
  E: { x: -1, y: 0, heading: Math.PI },
  W: { x: 1, y: 0, heading: 0 },
};

export const OUTBOUND_DIR = {
  N: { x: 0, y: -1, heading: -Math.PI / 2 },
  S: { x: 0, y: 1, heading: Math.PI / 2 },
  E: { x: 1, y: 0, heading: 0 },
  W: { x: -1, y: 0, heading: Math.PI },
};

const EXIT_TABLE = {
  N: { through: "S", left: "E", right: "W" },
  E: { through: "W", left: "S", right: "N" },
  S: { through: "N", left: "W", right: "E" },
  W: { through: "E", left: "N", right: "S" },
};

export function laneForMovement(movement) {
  return movement === "left" ? 1 : 0;
}

export function exitLaneForMovement(movement) {
  return movement === "left" ? 1 : 0;
}

export function exitApproach(approach, movement) {
  return EXIT_TABLE[approach][movement];
}

export function laneMagnitude(lane) {
  return lane === 0 ? WORLD.laneWidth * 1.5 : WORLD.laneWidth * 0.5;
}

export function inboundLaneCoord(approach, lane) {
  const mag = laneMagnitude(lane);
  if (approach === "N") return { axis: "x", value: CENTER - mag };
  if (approach === "S") return { axis: "x", value: CENTER + mag };
  if (approach === "E") return { axis: "y", value: CENTER - mag };
  return { axis: "y", value: CENTER + mag };
}

export function outboundLaneCoord(exit, lane) {
  const mag = laneMagnitude(lane);
  if (exit === "N") return { axis: "x", value: CENTER + mag };
  if (exit === "S") return { axis: "x", value: CENTER - mag };
  if (exit === "E") return { axis: "y", value: CENTER + mag };
  return { axis: "y", value: CENTER - mag };
}

export function inboundLanePoint(approach, lane) {
  const coord = inboundLaneCoord(approach, lane);
  return coord.axis === "x" ? { x: coord.value, y: CENTER } : { x: CENTER, y: coord.value };
}

export function outboundLanePoint(exit, lane) {
  const coord = outboundLaneCoord(exit, lane);
  return coord.axis === "x" ? { x: coord.value, y: CENTER } : { x: CENTER, y: coord.value };
}

export function stopLineValue(approach) {
  const edge = WORLD.roadHalf + WORLD.stopGap;
  if (approach === "N" || approach === "W") return CENTER - edge;
  return CENTER + edge;
}

export function stopLinePoint(approach, lane) {
  const lanePt = inboundLanePoint(approach, lane);
  const stop = stopLineValue(approach);
  if (approach === "N" || approach === "S") return { x: lanePt.x, y: stop };
  return { x: stop, y: lanePt.y };
}

export function distanceToStop(approach, x, y) {
  const stop = stopLineValue(approach);
  if (approach === "N") return stop - y;
  if (approach === "S") return y - stop;
  if (approach === "W") return stop - x;
  return x - stop;
}

export function hasCrossedStop(approach, x, y) {
  return distanceToStop(approach, x, y) <= 0.4;
}

export function intersectionBounds() {
  return {
    minX: CENTER - WORLD.roadHalf,
    maxX: CENTER + WORLD.roadHalf,
    minY: CENTER - WORLD.roadHalf,
    maxY: CENTER + WORLD.roadHalf,
  };
}

export function inIntersection(x, y, pad = 0) {
  const b = intersectionBounds();
  return x >= b.minX - pad && x <= b.maxX + pad && y >= b.minY - pad && y <= b.maxY + pad;
}

export function spawnFrontCoord(approach) {
  if (approach === "N" || approach === "W") return WORLD.spawnInset;
  return WORLD.size - WORLD.spawnInset;
}

export function pointOnInbound(approach, lane, along) {
  const lanePt = inboundLanePoint(approach, lane);
  if (approach === "N" || approach === "S") return { x: lanePt.x, y: along };
  return { x: along, y: lanePt.y };
}

export function pointOnOutbound(exit, lane, along) {
  const lanePt = outboundLanePoint(exit, lane);
  if (exit === "N" || exit === "S") return { x: lanePt.x, y: along };
  return { x: along, y: lanePt.y };
}

export function approachAxis(approach) {
  return approach === "E" || approach === "W" ? "EW" : "NS";
}

export function movementAllowed(phase, approach, movement) {
  if (!phase) return false;
  if (!phase.approaches.includes(approach)) return false;
  if (phase.kind === "through") return movement === "through" || movement === "right";
  return movement === "left";
}

export function lightAnchor(approach) {
  const inset = WORLD.roadHalf + 22;
  if (approach === "N") return { x: CENTER - inset, y: CENTER - inset };
  if (approach === "E") return { x: CENTER + inset, y: CENTER - inset };
  if (approach === "S") return { x: CENTER + inset, y: CENTER + inset };
  return { x: CENTER - inset, y: CENTER + inset };
}
