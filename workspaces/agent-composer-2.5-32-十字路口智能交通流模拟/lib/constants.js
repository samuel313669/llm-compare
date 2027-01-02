var TrafficLab = globalThis.TrafficLab = globalThis.TrafficLab || {};
TrafficLab.CONST = {
  LANE_W: 24,
  ROAD_LEN: 320,
  IX_HALF: 88,
  VEHICLE_TYPES: ['car', 'suv', 'bus', 'ambulance'],
  TYPE_WEIGHTS: { car: 0.52, suv: 0.28, bus: 0.12, ambulance: 0.08 },
  TYPE_SIZE: {
    car: { l: 38, w: 18 },
    suv: { l: 44, w: 20 },
    bus: { l: 62, w: 22 },
    ambulance: { l: 46, w: 20 },
  },
  IDM: {
    v0: 120,
    a: 55,
    b: 70,
    s0: 8,
    T: 1.2,
    delta: 4,
  },
  FIXED_PHASE_SEC: {
    ew_through: 22,
    ew_left: 14,
    ns_through: 22,
    ns_left: 14,
    yellow: 4,
    allRed: 2,
  },
  ADAPTIVE: {
    minGreen: 8,
    maxGreen: 40,
    extensionPerVehicle: 1.2,
    skipEmptyAfter: 3,
  },
  SPAWN_BASE_MS: 2200,
};