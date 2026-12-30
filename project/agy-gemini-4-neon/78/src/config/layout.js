import * as THREE from 'three';

/**
 * Single source of truth for Celestial Citadel world coordinates,
 * elevations, clock-face angles, bridge attachments, and water flow geometry.
 *
 * Orientation:
 *   Default viewer stands toward +Z (6 o'clock) looking toward -Z (12 o'clock).
 *   3 o'clock = +X (right), 9 o'clock = -X (left), Y = up.
 */

export function clockToAngle(hour) {
  // 6 o'clock => 0 rad (+Z), 9 o'clock => +PI/2 (-X), 12 o'clock => PI (-Z), 3 o'clock => 3PI/2 (+X)
  return ((hour - 6) / 12) * Math.PI * 2;
}

export function clockToXZ(hour, radius) {
  const a = clockToAngle(hour);
  return {
    x: -Math.sin(a) * radius,
    z: Math.cos(a) * radius,
    angle: a,
  };
}

export function clockToVec3(hour, radius, y = 0) {
  const { x, z } = clockToXZ(hour, radius);
  return new THREE.Vector3(x, y, z);
}

export const WORLD = {
  cloudSeaY: -66,
  sunDirection: new THREE.Vector3(-0.74, 0.50, 0.45).normalize(),
  sunPosition: new THREE.Vector3(-260, 176, 158),

  main: {
    topRadius: 58,
    wallRadius: 55.2,
    wallBaseY: 0,
    wallTopY: 7.4,
    rockBottomY: -57,
    crystalTipY: -69,
    lowerOuterR: 53.5,
    lowerInnerR: 29.0,
    lowerBaseY: 1.6,
    lowerMidY: 5.2,
    academyY: 6.2,
    terraceY: 17.0,
    terraceCenter: new THREE.Vector3(0, 17.0, -3.5),
    terraceRadius: 27.5,
    cathedralCenter: new THREE.Vector3(0, 17.0, -5.0),
    crystalOrbCenter: new THREE.Vector3(0, 70.0, -5.0),
    reservoirCenter: new THREE.Vector3(0, 18.8, -23.8),
  },
};

/**
 * Six satellite islands arranged clockwise from 8 o'clock (order of Outer Ring Road):
 *   Airship Port (8h) -> Monastery (10h) -> Waterwheel (12h) ->
 *   Bell Tower (2h) -> Ruins (4h) -> Lighthouse (5h) -> back to Airship Port.
 */
export const SATELLITE_LIST = [
  {
    id: 'airship',
    name: '飞艇港岛',
    hour: 7.9,
    distance: 116,
    y: 0.0,
    radius: 17.5,
    rockDepth: 34,
    hasDirectBridge: true,
    bridgeType: 'viaduct',
    mainAttachY: 4.0,
  },
  {
    id: 'monastery',
    name: '修道院岛',
    hour: 10.1,
    distance: 118,
    y: -5.5,
    radius: 17.0,
    rockDepth: 33,
    hasDirectBridge: true,
    bridgeType: 'singleArch',
    mainAttachY: 2.2,
  },
  {
    id: 'waterwheel',
    name: '水车岛',
    hour: 11.62,
    distance: 112,
    y: 23.0, // Highest satellite island, above main reservoir at Y=18.8
    radius: 15.5,
    rockDepth: 36,
    hasDirectBridge: true,
    bridgeType: 'aqueduct',
    mainAttachY: 20.6,
  },
  {
    id: 'belltower',
    name: '钟塔岛',
    hour: 1.95,
    distance: 116,
    y: 0.5,
    radius: 15.0,
    rockDepth: 34,
    hasDirectBridge: true,
    bridgeType: 'suspension',
    mainAttachY: 4.5,
  },
  {
    id: 'ruins',
    name: '废墟岛',
    hour: 3.85,
    distance: 115,
    y: -9.5,
    radius: 17.0,
    rockDepth: 32,
    hasDirectBridge: true,
    bridgeType: 'broken',
    mainAttachY: 1.2,
  },
  {
    id: 'lighthouse',
    name: '灯塔岛',
    hour: 5.12,
    distance: 148, // Farthest & lowest; no direct bridge to main island
    y: -18.5,
    radius: 14.0,
    rockDepth: 30,
    hasDirectBridge: false,
    bridgeType: null,
    mainAttachY: null,
  },
];

export const SATELLITES = Object.fromEntries(
  SATELLITE_LIST.map((s) => {
    const pos = clockToVec3(s.hour, s.distance, s.y);
    const dirToMain = new THREE.Vector3(-pos.x, 0, -pos.z).normalize();
    const tangentCW = new THREE.Vector3(-dirToMain.z, 0, dirToMain.x).normalize();
    return [
      s.id,
      {
        ...s,
        position: pos,
        dirToMain,
        tangentCW,
        angle: clockToAngle(s.hour),
      },
    ];
  })
);

/**
 * 4 scattered floating rock islets between/beyond satellite islands,
 * each crowned by a lone tree or miniature stone pavilion.
 */
export const ROCK_ISLETS = [
  { id: 'islet-1', hour: 6.75, distance: 106, y: -11, radius: 6.2, depth: 15, feature: 'tree' },
  { id: 'islet-2', hour: 9.05, distance: 138, y: 6.5, radius: 5.8, depth: 14, feature: 'pavilion' },
  { id: 'islet-3', hour: 0.85, distance: 136, y: 12.0, radius: 6.4, depth: 16, feature: 'tree' },
  { id: 'islet-4', hour: 3.05, distance: 146, y: -15.0, radius: 6.0, depth: 15, feature: 'pavilion' },
].map((it) => ({
  ...it,
  position: clockToVec3(it.hour, it.distance, it.y),
}));

/**
 * Distant floating silhouette islands for deep aerial perspective.
 */
export const DISTANT_ISLANDS = [
  { hour: 10.8, distance: 350, y: 22, scale: 1.35 },
  { hour: 1.15, distance: 390, y: 34, scale: 1.55 },
  { hour: 8.8, distance: 420, y: 6, scale: 1.15 },
  { hour: 3.25, distance: 370, y: -4, scale: 1.05 },
].map((d) => ({
  ...d,
  position: clockToVec3(d.hour, d.distance, d.y),
}));

/**
 * Main island cliff waterfall exit angles (in clock hours) —
 * chosen cleanly between bridges & city gate so they never collide!
 */
export const WATERFALL_OUTLETS = [
  { id: 'wf-front-left', hour: 6.85, width: 3.4, dropDepth: 66 },
  { id: 'wf-front-right', hour: 5.25, width: 3.0, dropDepth: 66 },
  { id: 'wf-left', hour: 9.0, width: 3.2, dropDepth: 65 },
  { id: 'wf-back-right', hour: 0.9, width: 3.6, dropDepth: 66 },
].map((wf) => {
  const rimPos = clockToVec3(wf.hour, WORLD.main.wallRadius + 1.1, 1.8);
  const outward = new THREE.Vector3(rimPos.x, 0, rimPos.z).normalize();
  return { ...wf, rimPos, outward, angle: clockToAngle(wf.hour) };
});

/**
 * Angles occupied by main gate, radial bridges, and waterfalls on the main city wall
 * so wall towers and buildings avoid blocking entrances or aqueducts.
 */
export const WALL_RESERVED_HOURS = [
  6.0,   // Main City Gate
  7.9,   // Airship Viaduct
  10.1,  // Monastery Single-Span Bridge
  11.62, // Waterwheel Aqueduct
  1.95,  // Bell Tower Suspension Bridge
  3.85,  // Ruins Broken Bridge
  6.85,  // Waterfall 1
  5.25,  // Waterfall 2
  9.0,   // Waterfall 3
  0.9,   // Waterfall 4
];

/**
 * Outer Ring Road segment endpoints (gate pavilion positions on each satellite island).
 * Order: airship -> monastery -> waterwheel -> belltower -> ruins -> lighthouse -> airship.
 */
export const RING_ORDER = ['airship', 'monastery', 'waterwheel', 'belltower', 'ruins', 'lighthouse'];

export function computeRingRoadSegments() {
  const segments = [];
  for (let i = 0; i < RING_ORDER.length; i++) {
    const fromId = RING_ORDER[i];
    const toId = RING_ORDER[(i + 1) % RING_ORDER.length];
    const fromSat = SATELLITES[fromId];
    const toSat = SATELLITES[toId];

    // Direction along chord from `fromSat` to `toSat`
    const chord = new THREE.Vector3().subVectors(toSat.position, fromSat.position);
    const chordXZ = new THREE.Vector3(chord.x, 0, chord.z).normalize();

    // Slight outward bow so the ring road frames the outside gracefully
    const midPos = new THREE.Vector3().addVectors(fromSat.position, toSat.position).multiplyScalar(0.5);
    const outward = new THREE.Vector3(midPos.x, 0, midPos.z).normalize();
    const startDir = chordXZ.clone().addScaledVector(outward, 0.28).normalize();
    const endDir = chordXZ.clone().negate().addScaledVector(outward, 0.28).normalize();

    const startPt = fromSat.position.clone().addScaledVector(startDir, fromSat.radius - 1.4);
    startPt.y = fromSat.y + 0.6;
    const endPt = toSat.position.clone().addScaledVector(endDir, toSat.radius - 1.4);
    endPt.y = toSat.y + 0.6;

    const span = startPt.distanceTo(endPt);
    const bow = span * 0.20;
    const c1 = startPt.clone().lerp(endPt, 0.33).addScaledVector(outward, bow);
    const c2 = startPt.clone().lerp(endPt, 0.67).addScaledVector(outward, bow);
    c1.y = THREE.MathUtils.lerp(startPt.y, endPt.y, 0.32);
    c2.y = THREE.MathUtils.lerp(startPt.y, endPt.y, 0.68);

    const curve = new THREE.CubicBezierCurve3(startPt, c1, c2, endPt);
    const isRuined = fromId === 'ruins' || toId === 'ruins';

    segments.push({
      id: `${fromId}-to-${toId}`,
      fromId,
      toId,
      startPt,
      endPt,
      startDir,
      endDir,
      curve,
      length: curve.getLength(),
      isRuined,
    });
  }
  return segments;
}

export const RING_SEGMENTS = computeRingRoadSegments();

/**
 * Deterministic timeline of non-overlapping occasional events (56s cycle).
 */
export const EVENT_CYCLE = 56.0;
export const EVENTS = {
  crane:      { start: 10.0, end: 17.0 },
  windGust:   { start: 21.0, end: 27.0 },
  bellToll:   { start: 33.0, end: 39.0 },
  cloudSweep: { start: 44.0, end: 52.0 },
};
