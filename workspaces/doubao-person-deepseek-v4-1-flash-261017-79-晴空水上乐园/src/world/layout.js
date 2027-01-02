// Shared world layout — coordinates in metres, +Z is front/south, -Z is back/north.

export const PARK = {
  xMin: -170,
  xMax: 170,
  zMin: -120,
  zMax: 120,
  groundY: 0,
};

export const RIVER = {
  cx: 0,
  cz: 31,
  halfX: 108,
  halfZ: 51,
  radius: 16,
  width: 8,
  waterY: 0.42,
  // cumulative arc lengths around the clockwise centreline
  sFrontEnd: 184,
  sFrontRightEnd: 184 + 16 * Math.PI * 0.5,
  sRightEnd: 184 + 16 * Math.PI * 0.5 + 70,
  sBackRightEnd: 184 + 16 * Math.PI * 0.5 + 70 + 16 * Math.PI * 0.5,
  sBackEnd: 184 + 16 * Math.PI * 0.5 + 70 + 16 * Math.PI * 0.5 + 184,
  sBackLeftEnd: 184 + 16 * Math.PI * 0.5 + 70 + 16 * Math.PI * 0.5 + 184 + 16 * Math.PI * 0.5,
  sLeftEnd: 184 + 16 * Math.PI * 0.5 + 70 + 16 * Math.PI * 0.5 + 184 + 16 * Math.PI * 0.5 + 70,
  total: 184 * 2 + 70 * 2 + 16 * Math.PI * 2,
};

/** Signed distance to the lazy-river centreline (0 on centreline). */
export function riverSDF(x, z) {
  const qx = Math.abs(x) - (RIVER.halfX - RIVER.radius);
  const qz = Math.abs(z - RIVER.cz) - (RIVER.halfZ - RIVER.radius);
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0) - RIVER.radius;
}

/** Position + unit tangent along the clockwise river centreline at arc length s. */
export function riverPointAt(s) {
  const total = RIVER.total;
  s = ((s % total) + total) % total;
  const R = RIVER.radius;

  if (s < RIVER.sFrontEnd) {
    return { x: -92 + s, z: 82, tx: 1, tz: 0 };
  }
  if (s < RIVER.sFrontRightEnd) {
    const a = Math.PI / 2 - (s - RIVER.sFrontEnd) / R;
    return { x: 92 + R * Math.cos(a), z: 66 + R * Math.sin(a), tx: Math.sin(a), tz: -Math.cos(a) };
  }
  if (s < RIVER.sRightEnd) {
    return { x: 108, z: 66 - (s - RIVER.sFrontRightEnd), tx: 0, tz: -1 };
  }
  if (s < RIVER.sBackRightEnd) {
    const a = -(s - RIVER.sRightEnd) / R;
    return { x: 92 + R * Math.cos(a), z: -4 + R * Math.sin(a), tx: Math.sin(a), tz: -Math.cos(a) };
  }
  if (s < RIVER.sBackEnd) {
    return { x: 92 - (s - RIVER.sBackRightEnd), z: -20, tx: -1, tz: 0 };
  }
  if (s < RIVER.sBackLeftEnd) {
    const a = -Math.PI / 2 - (s - RIVER.sBackEnd) / R;
    return { x: -92 + R * Math.cos(a), z: -4 + R * Math.sin(a), tx: Math.sin(a), tz: -Math.cos(a) };
  }
  if (s < RIVER.sLeftEnd) {
    return { x: -108, z: -4 + (s - RIVER.sBackLeftEnd), tx: 0, tz: 1 };
  }
  const a = -Math.PI - (s - RIVER.sLeftEnd) / R;
  return { x: -92 + R * Math.cos(a), z: 66 + R * Math.sin(a), tx: Math.sin(a), tz: -Math.cos(a) };
}

/** Approximate river arc length for a point near the channel (used for water UVs). */
export function riverArcAt(x, z) {
  const R = RIVER.radius;
  if (z >= 66) {
    if (x > 92) {
      const a = Math.atan2(z - 66, x - 92);
      return RIVER.sFrontEnd + R * (Math.PI / 2 - a);
    }
    if (x < -92) {
      const a = Math.atan2(z - 66, x + 92);
      return RIVER.sLeftEnd + R * (Math.PI - a);
    }
    return 92 + x;
  }
  if (z <= -4) {
    if (x > 92) {
      const a = Math.atan2(z + 4, x - 92);
      return RIVER.sRightEnd + R * (-a);
    }
    if (x < -92) {
      const a = Math.atan2(z + 4, x + 92);
      return RIVER.sBackEnd + R * (-Math.PI / 2 - a);
    }
    return RIVER.sBackRightEnd + (92 - x);
  }
  if (x >= 0) {
    return RIVER.sFrontRightEnd + (66 - z);
  }
  return RIVER.sBackLeftEnd + (z + 4);
}

/** Stepped voxel mountain height. */
export function mountainHeight(x, z) {
  const tRaw = Math.max(0, Math.min(1, (-34 - z) / 44));
  const t = tRaw * tRaw * (3 - 2 * tRaw);
  const ridge = Math.max(0, 1 - Math.pow(Math.abs(x) / 144, 2.35));
  let h = 13.2 * t * ridge;
  // central high plateau under the Sky Tower
  h += 1.8 * Math.exp(-Math.pow(x / 34, 2) - Math.pow((z + 72) / 20, 2));
  // left and right shoulders for the slide towers
  h += 1.6 * Math.exp(-Math.pow((x + 80) / 28, 2) - Math.pow((z + 72) / 22, 2));
  h += 1.3 * Math.exp(-Math.pow((x - 84) / 30, 2) - Math.pow((z + 72) / 22, 2));
  // gentle ridges
  h += 0.75 * Math.sin(x * 0.11) * Math.sin(z * 0.14) * t;
  h = Math.max(0, Math.min(15.5, h));
  if (h < 0.45) return 0;
  return Math.round(h / 0.75) * 0.75;
}

export const MOUNTAIN = {
  zFoot: -34,
  zBack: -116,
  xHalf: 140,
};

export const WAVE_POOL = {
  z0: 2,
  z1: 62,
  backHalf: 18,
  frontHalf: 44,
  waterY: 0.48,
};

export function waveHalfWidth(z) {
  const t = Math.max(0, Math.min(1, (z - WAVE_POOL.z0) / (WAVE_POOL.z1 - WAVE_POOL.z0)));
  return WAVE_POOL.backHalf + (WAVE_POOL.frontHalf - WAVE_POOL.backHalf) * t;
}

export const ZONES = {
  gateZ: 111,
  plazaCenter: [0, 98],
  plazaRadius: 24,
  waveMachine: { x: 0, z: -3.5, width: 37, depth: 6, height: 7.8 },
  beach: { z0: 62, z1: 77.5 },
  wavePool: WAVE_POOL,
  activityPool: { x: -78, z: 31, halfW: 16, halfD: 13, waterY: 0.44 },
  hotSprings: { x: -80, z: -1 },
  surf: { x: 68, z: 34, halfW: 6, halfD: 9 },
  coasterPool: { x: 71, z: 4, halfW: 9, halfD: 6 },
  kids: { x: -82, z: 101, poolHalfW: 29, poolHalfD: 10.5 },
  foodStreet: { x0: 48, x1: 116, z0: 88, z1: 116 },
  serviceWest: { x: -30, z: 98.5 },
  serviceEast: { x: 30, z: 98.5 },
  centralTower: { x: 0, z: -70 },
  extremeTower: { x: -80, z: -72 },
  familyTower: { x: 84, z: -70 },
  tunnelRiver: { x: -108, z0: -9, z1: 21 },
  waterfallRiverX: -48,
  sprayArchRiverX: 20,
  mainBridge: { x: 0, z0: 77.5, z1: 86.5 },
  woodBridge: { x: 43, z0: 77.5, z1: 86.5 },
  archBridge: { z: 28, x0: 103.5, x1: 112.5 },
  tunnelBridge: { z: 7, x0: -121, x1: -95 },
};

export const TOWER_BASE = {
  central: mountainHeight(ZONES.centralTower.x, ZONES.centralTower.z),
  extreme: mountainHeight(ZONES.extremeTower.x, ZONES.extremeTower.z),
  family: mountainHeight(ZONES.familyTower.x, ZONES.familyTower.z),
};