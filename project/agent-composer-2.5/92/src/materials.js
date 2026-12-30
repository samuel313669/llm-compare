export const MATERIALS = {
  road: {
    id: "road",
    name: "柏油路面",
    costPerMeter: 150,
    maxLen: 2.6,
    density: 140,       // kg/m
    ea: 3.5e6,          // N (axial stiffness EA)
    maxTension: 78000,  // N
    maxComp: 95000,     // N
    buckleFactor: 0.03,
    tensionOnly: false,
    isRoad: true
  },
  wood: {
    id: "wood",
    name: "松木桁架",
    costPerMeter: 75,
    maxLen: 3.4,
    density: 42,
    ea: 3.0e6,
    maxTension: 68000,
    maxComp: 58000,
    buckleFactor: 0.055,
    tensionOnly: false,
    isRoad: false
  },
  steel: {
    id: "steel",
    name: "高强钢梁",
    costPerMeter: 210,
    maxLen: 4.8,
    density: 130,
    ea: 9.0e6,
    maxTension: 240000,
    maxComp: 215000,
    buckleFactor: 0.015,
    tensionOnly: false,
    isRoad: false
  },
  cable: {
    id: "cable",
    name: "悬索钢缆",
    costPerMeter: 45,
    maxLen: 15.0,
    density: 16,
    ea: 6.5e6,
    maxTension: 210000,
    maxComp: 0,
    buckleFactor: 0,
    tensionOnly: true,
    isRoad: false
  }
};
