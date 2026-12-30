export const CFG = {
  tourSeconds: 58,
  cloudY: -38,
  seaTop: -32,
};

/** Main island center; +Z toward viewer (6 o'clock). */
export const MAIN = { x: 0, y: 0, z: 0 };

export const SAT = {
  airship: { id: 'airship', name: '飞艇港岛', x: -92, y: 2, z: 48, h: 8 },
  abbey: { id: 'abbey', name: '修道院岛', x: -78, y: -2, z: -62, h: 5 },
  waterwheel: { id: 'waterwheel', name: '水车岛', x: 0, y: 6, z: -98, h: 22 },
  bell: { id: 'bell', name: '钟塔岛', x: 72, y: 2, z: -58, h: 10 },
  ruins: { id: 'ruins', name: '废墟岛', x: 88, y: -4, z: 8, h: 4 },
  lighthouse: { id: 'lighthouse', name: '灯塔岛', x: 118, y: -10, z: 52, h: 2 },
};

export const RING_ORDER = ['airship', 'abbey', 'waterwheel', 'bell', 'ruins', 'lighthouse'];

export const PAL = {
  stone: 0xe8dcc8,
  stoneDark: 0xc4b8a4,
  copper: 0x5a8a72,
  gold: 0xd4a84a,
  rock: 0x6a5d52,
  rockDark: 0x4a4038,
  crystal: 0x88ccff,
  wood: 0x9a7a5a,
  water: 0x6ab8d8,
  fog: 0xa8c0e0,
  skyTop: 0x6a9fd8,
  skyHorizon: 0xf0d8b8,
};