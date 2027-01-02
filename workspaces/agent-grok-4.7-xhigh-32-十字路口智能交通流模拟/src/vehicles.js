import { VEHICLE_TYPES } from "./constants.js";
import { getPath } from "./paths.js";

const PALETTE = {
  car: ["#d94b4b", "#3d7bd9", "#e8e2d6", "#2f9e6b", "#d98a2b", "#6b5bd9", "#2c333a", "#cfd6de"],
  suv: ["#3a4550", "#8b3a3a", "#2f5d50", "#c4b49a", "#1f3d66"],
  bus: ["#e0a100", "#d97706", "#1d4ed8"],
  ambulance: ["#f4f7fb"],
};

let nextVehicleId = 1;

export function resetVehicleIds() {
  nextVehicleId = 1;
}

export function pickVehicleType(rng) {
  const roll = rng();
  if (roll < 0.62) return "car";
  if (roll < 0.84) return "suv";
  if (roll < 0.94) return "bus";
  return "ambulance";
}

export function pickMovement(rng) {
  const roll = rng();
  if (roll < 0.56) return "through";
  if (roll < 0.78) return "right";
  return "left";
}

export function createVehicle({ type, approach, movement, rng, s }) {
  const spec = VEHICLE_TYPES[type];
  const colors = PALETTE[type];
  const path = getPath(approach, movement);
  const front = s ?? spec.length + 2;
  return {
    id: nextVehicleId++,
    type,
    approach,
    movement,
    path,
    s: front,
    v: spec.v0 * 0.42,
    a: 0,
    length: spec.length,
    width: spec.width,
    v0: spec.v0,
    aMax: spec.aMax,
    b: spec.b,
    wait: 0,
    tripTime: 0,
    committed: false,
    finished: false,
    counted: false,
    braking: false,
    blink: rng() * Math.PI * 2,
    color: colors[Math.floor(rng() * colors.length)],
    stuck: 0,
  };
}

export function vehicleLabel(type) {
  return VEHICLE_TYPES[type].label;
}
