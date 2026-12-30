// Shared world layout constants: every module places things relative to these numbers.
// Coordinates: Y up, +Z = front (towards the default viewer), +X = right.
// Angles are measured from +Z towards +X (so clock face: 6h=0deg front, 3h=+90deg right, 12h=180deg back, 9h=-90deg left).

export const C = {
  // main island rock
  rimY: 56,
  rimR: 54,
  tipY: -12,
  // city wall
  wallR: 50.5,
  wallT: 3.2,
  wallOuterR: 52.1,
  wallInnerR: 48.9,
  wallBaseY: 56,
  wallTopY: 69,
  // terraces
  outerGroundY: 61,
  outerR0: 36,
  outerR1: 49,
  innerGroundY: 68,
  innerR0: 27,
  innerR1: 36,
  terraceY: 78,
  terraceR: 27,
  // cathedral (origin at base center)
  cathedral: { x: 0, y: 78, z: -5 },
  // crystal orb (highest point of the whole scene)
  orb: { x: 0, y: 139.5, z: -9 },
  // reservoir behind the cathedral
  reservoir: { x: 0, z: -31.5, waterY: 86.6, topY: 88.6, bottomY: 78, w: 15, d: 8.5 },
  // grand stairs (front axis) from z = 47 (y=61) to z = 27 (y=78)
  stairs: { zBot: 47, yBot: 61, zTop: 27, yTop: 78, width: 10.2 },
  // market
  market: { angle: -30, r: 42.2, y: 61, radius: 6.6 },
  // academy & lower-city clock tower (inner ring, y=68)
  academy: { angle: -64, r: 31.2, y: 68 },
  lowerClock: { angle: -43, r: 31.0, y: 68 },
  // water cascade azimuths on the terrace wall
  cascades: { frontLeft: -35, frontRight: 50, backLeft: -166, backRight: 166 },
  // sun direction (from origin towards the sun) - afternoon, slanting from front-left
  sunDir: [-0.52, 0.52, 0.68],
};

export function rockRadiusAt(y) {
  const t = Math.max(0, Math.min(1, (y - C.tipY) / (C.rimY - C.tipY)));
  return C.rimR * Math.pow(t, 0.72);
}

export function polar(angleDeg, r) {
  const a = (angleDeg * Math.PI) / 180;
  return { x: Math.sin(a) * r, z: Math.cos(a) * r };
}

export function deg(a) {
  return (a * Math.PI) / 180;
}

// ---------- satellite islands ----------
// angle: clock-face azimuth in degrees (from +Z toward +X), dist: distance from city centre,
// top: top surface Y, r: top radius, depth: rock depth below top
const SAT_DEFS = [
  { id: 'airship', name: '飞艇港岛', angle: -60, dist: 114, top: 66, r: 11.5, depth: 25 },
  { id: 'monastery', name: '修道院岛', angle: -120, dist: 100, top: 60, r: 10.5, depth: 23 },
  { id: 'waterwheel', name: '水车岛', angle: 180, dist: 106, top: 96, r: 11.5, depth: 26 },
  { id: 'clock', name: '钟塔岛', angle: 120, dist: 110, top: 66, r: 10.5, depth: 24 },
  { id: 'ruins', name: '废墟岛', angle: 60, dist: 108, top: 56, r: 12.5, depth: 25 },
  { id: 'lighthouse', name: '灯塔岛', angle: 30, dist: 136, top: 40, r: 10.5, depth: 23 },
];

export const SATELLITES = SAT_DEFS.map((d) => {
  const p = polar(d.angle, d.dist);
  return { ...d, x: p.x, z: p.z };
});

export const SAT_BY_ID = Object.fromEntries(SATELLITES.map((s) => [s.id, s]));

// ring order for the outer loop road
export const RING_ORDER = ['airship', 'monastery', 'waterwheel', 'clock', 'ruins', 'lighthouse'];

// gate pavilion points on each satellite (towards next and previous neighbour on the ring)
for (let i = 0; i < RING_ORDER.length; i++) {
  const cur = SAT_BY_ID[RING_ORDER[i]];
  const next = SAT_BY_ID[RING_ORDER[(i + 1) % RING_ORDER.length]];
  const prev = SAT_BY_ID[RING_ORDER[(i + RING_ORDER.length - 1) % RING_ORDER.length]];
  const mk = (other) => {
    const dx = other.x - cur.x;
    const dz = other.z - cur.z;
    const l = Math.hypot(dx, dz);
    const rr = cur.r - 0.6;
    return { x: cur.x + (dx / l) * rr, y: cur.top, z: cur.z + (dz / l) * rr };
  };
  cur.gates = { next: mk(next), prev: mk(prev) };
}

export const RING_SEGMENTS = [];
for (let i = 0; i < RING_ORDER.length; i++) {
  const a = SAT_BY_ID[RING_ORDER[i]];
  const b = SAT_BY_ID[RING_ORDER[(i + 1) % RING_ORDER.length]];
  RING_SEGMENTS.push({
    id: `${a.id}-${b.id}`,
    a,
    b,
    p0: a.gates.next,
    p1: b.gates.prev,
  });
}

// ---------- main-island connections (5 distinct bridges) ----------
function wallPoint(angleDeg, y, r = C.wallOuterR - 0.3) {
  const p = polar(angleDeg, r);
  return [p.x, y, p.z];
}

function islandEdgePoint(satId, angleTowardMainDeg, y, rr = null) {
  const s = SAT_BY_ID[satId];
  const p = polar(angleTowardMainDeg, rr ?? s.r);
  return [s.x + p.x, y, s.z + p.z];
}

export const BRIDGES = {
  // white-stone multi-tier viaduct : airship island
  viaduct: {
    id: 'viaduct',
    a: wallPoint(-60, 66),
    b: islandEdgePoint('airship', 120, 66, 11.2),
    deckY: 66,
  },
  // single-span stone arch bridge : monastery
  archBridge: {
    id: 'archBridge',
    a: wallPoint(-120, 62.5),
    b: islandEdgePoint('monastery', 60, 60, 10.2),
  },
  // stone arch aqueduct : waterwheel island -> reservoir
  aqueduct: {
    id: 'aqueduct',
    a: [0, 96, SAT_BY_ID.waterwheel.z + 11.2],
    b: [0, 89.2, C.reservoir.z - C.reservoir.d / 2 - 0.2],
    deckY: 96,
    endY: 89.2,
  },
  // steel-cable suspension bridge : clock tower island
  suspension: {
    id: 'suspension',
    a: wallPoint(120, 66.5),
    b: islandEdgePoint('clock', -60, 66, 10.2),
  },
  // broken old stone bridge : ruins island
  brokenBridge: {
    id: 'brokenBridge',
    a: wallPoint(60, 58),
    b: islandEdgePoint('ruins', -120, 56.5, 12.2),
  },
};

// debris islets scattered between / beyond the satellites
export const DEBRIS_ISLETS = [
  { x: -62, y: 74, z: 78, r: 3.6, depth: 8, kind: 'tree' },
  { x: 58, y: 88, z: -96, r: 4.2, depth: 9, kind: 'pavilion' },
  { x: 12, y: 52, z: 104, r: 3.2, depth: 7, kind: 'tree' },
  { x: -132, y: 46, z: -8, r: 4.0, depth: 9, kind: 'tree' },
  { x: 152, y: 64, z: 24, r: 3.4, depth: 8, kind: 'pavilion' },
  { x: -36, y: 108, z: -150, r: 4.2, depth: 9, kind: 'tree' },
];

// approximate top surface height of the main island city at horizontal radius r
export function cityGroundY(r) {
  if (r <= C.terraceR) return C.terraceY;
  if (r <= C.innerR1) return C.innerGroundY;
  if (r <= C.outerR1) return C.outerGroundY;
  if (r <= C.rimR) return C.rimY;
  return 4;
}

export const TOUR_DURATION = 57.0;