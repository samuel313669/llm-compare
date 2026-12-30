export const WORLD = {
  size: 920,
  laneWidth: 34,
  roadHalf: 68,
  stopGap: 5,
  spawnInset: 26,
  sampleStep: 4,
};

export const APPROACHES = ["N", "E", "S", "W"];
export const MOVEMENTS = ["through", "left", "right"];

export const VEHICLE_TYPES = {
  car: { length: 30, width: 16, v0: 64, aMax: 78, b: 92, label: "轿车" },
  suv: { length: 36, width: 18, v0: 60, aMax: 70, b: 86, label: "SUV" },
  bus: { length: 54, width: 20, v0: 50, aMax: 52, b: 70, label: "公交" },
  ambulance: { length: 40, width: 18, v0: 72, aMax: 88, b: 96, label: "救护" },
};

export const IDM = {
  T: 1.15,
  s0: 10,
  delta: 4,
  jamSpeed: 2.4,
};

export const SIGNAL = {
  yellow: 2.6,
  allRed: 1.6,
  fixedThrough: 16,
  fixedLeft: 10,
  minThrough: 7,
  maxThrough: 28,
  minLeft: 5,
  maxLeft: 18,
  gapOutHeadway: 1.8,
};

export const PHASES = [
  { id: "EW_THROUGH", axis: "EW", kind: "through", approaches: ["E", "W"], movements: ["through", "right"] },
  { id: "EW_LEFT", axis: "EW", kind: "left", approaches: ["E", "W"], movements: ["left"] },
  { id: "NS_THROUGH", axis: "NS", kind: "through", approaches: ["N", "S"], movements: ["through", "right"] },
  { id: "NS_LEFT", axis: "NS", kind: "left", approaches: ["N", "S"], movements: ["left"] },
];
