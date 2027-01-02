/* Shared world layout (top view: +x right, +z toward viewer/front, -z back) */
export const WORLD = {
  S: 24,            // base side length
  HALF: 12,
  SOIL_DEPTH: 3.2,  // base thickness below y = 0
  groundY: 0,
  deckY: 0.58,      // wooden veranda deck top
  floorY: 0.66,     // interior floor top
  stageY: 2.6,      // shrine stone platform top
  pond: { x: 0.2, z: 10.5, r: 4.0, waterY: 0.06, floorY: -0.82, crustTop: -0.82, crustBottom: -1.14, edgeZ: 12 },
  room: {
    x0: -11.1, x1: -2.75,   // building footprint incl. veranda
    z0: -9.5, z1: 1.35,
    wx0: -10.9, wx1: -3.85, // walls
    wz0: -9.3, wz1: -0.45,
    wallX0: -10.9, wallX1: -3.85,
    wallZ0: -9.3, wallZ1: -0.45,
    baseY: 0.58,
    floorY: 0.66,
    eaveY: 4.15,
    ridgeY: 6.9,
    ridgeX: -7.4,
    starPos: [-7.2, 2.62, -5.0],
    doorGap: [-7.56, -5.89], // open sliding door span on front wall (z = wallZ1)
    stairX: -6.72,
  },
  stage: { x0: -4.0, x1: 12.0, z0: -12.0, z1: -4.0, top: 2.6 },
  stairs: { x: 8.0, w: 2.8, zBottom: -1.45, zTop: -4.0 },
  torii: { x: 8.0, z: 9.4, height: 4.3, halfSpan: 1.55 },
  shrine: { x: 8.0, z: -8.7, w: 3.6, d: 2.9 },
  ginkgo: { x: -2.75, z: -4.9, height: 13.2 },
  chozuya: { x: 2.65, z: -5.7 },
  inari: { x: 10.7, z: -10.7 },
  gate: { x: -9.65, z: 11.15 },
  well: { x: -11.0, z: 8.8 },
  rockGarden: { x0: -6.1, x1: -3.85, z0: 6.1, z1: 11.0 },
  bench: { x: -0.45, z: -3.3 },
  umbrella: { x: 1.05, z: -3.25 },
  brook: [
    [2.6, -4.02], [2.85, -2.6], [2.5, -1.1], [1.95, 0.5], [1.62, 2.1],
    [1.25, 3.7], [0.62, 5.3], [0.3, 6.75],
  ],
  bridge: { x: 1.62, z: 1.35 },
  bambooSpout: { x: 3.0, z: 2.65 },
  windmill: { x: 4.35, z: 2.75 },
  jizo: { x: 5.35, z: 4.0 },
  persimmon: { x: -2.15, z: -1.7 },
  flowerStall: { x: -10.05, z: 1.65 },
  bonsaiRack: { x: -8.4, z: 2.95 },
  chrysanthemum: { x: -5.1, z: 3.0 },
  pine: { x: 4.55, z: 7.0 },
  mapleSpots: [
    { x: -11.25, z: 6.3, s: 1.0, hue: 0 },
    { x: 11.25, z: 10.6, s: 0.95, hue: 1 },
    { x: 11.35, z: 2.1, s: 0.88, hue: 2 },
    { x: 10.7, z: 5.6, s: 0.8, hue: 0 },
  ],
  lanterns: {
    paths: [[-10.55, 6.9], [-3.95, 5.2], [-3.7, 8.7], [3.9, 4.9]],
  },
  cedarRow: [0.4, 3.4, 6.6, 10.6, 11.4],
  bambooRow: [-11.0, -9.6, -8.2, -6.8, -5.4],
};

export const POND_ARC = {
  thetaStart: 1.18,                 // radians; arc cut flat at z = edgeZ (front)
  thetaLength: Math.PI * 2 - 2 * 1.18,
};