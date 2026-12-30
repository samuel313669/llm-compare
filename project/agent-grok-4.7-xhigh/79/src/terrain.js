import { C, VS } from './palette.js';

export const WORLD = {
  x0: -210,
  x1: 210,
  z0: -210,
  z1: 175,
};

export function makeGrid() {
  const nx = Math.round((WORLD.x1 - WORLD.x0) / VS);
  const nz = Math.round((WORLD.z1 - WORLD.z0) / VS);
  return {
    nx,
    nz,
    origin: { x: WORLD.x0, y: 0, z: WORLD.z0 },
    height: new Int16Array(nx * nz),
    mat: new Int32Array(nx * nz),
    water: new Uint8Array(nx * nz),
    poolId: new Uint8Array(nx * nz),
  };
}

export function worldToCell(grid, x, z) {
  const ix = Math.floor((x - WORLD.x0) / VS);
  const iz = Math.floor((z - WORLD.z0) / VS);
  return { ix, iz, i: ix + iz * grid.nx };
}

function setCell(grid, ix, iz, h, m, water = 0, poolId = 0) {
  if (ix < 0 || iz < 0 || ix >= grid.nx || iz >= grid.nz) return;
  const i = ix + iz * grid.nx;
  grid.height[i] = h;
  grid.mat[i] = m;
  grid.water[i] = water;
  grid.poolId[i] = poolId;
}

function hash2(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export const POOL = {
  WAVE: 1,
  RIVER: 2,
  KIDS: 3,
  ACTIVITY: 4,
  ONSEN: 5,
  SURF: 6,
  COASTER: 7,
  SPLASH: 8,
  RAINBOW: 9,
  FAMILY: 10,
  OCEAN: 11,
};

export function inWavePool(x, z) {
  const z0 = -16, z1 = 44;
  if (z < z0 || z > z1) return false;
  const t = (z - z0) / (z1 - z0);
  const half = 16 + t * 28;
  return Math.abs(x) < half && !(z > 40 && Math.abs(x) > half - 2);
}

export function wavePoolDepth(x, z) {
  const t = (44 - z) / 60;
  return 0.35 + Math.max(0, Math.min(1, t)) * 1.9;
}

export function riverCenter(t) {
  const a = t * Math.PI * 2;
  return { x: Math.cos(a) * 108, z: 12 + Math.sin(a) * 50 };
}

export function inRiver(x, z) {
  const nx = x / 108;
  const nz = (z - 12) / 50;
  const r = Math.sqrt(nx * nx + nz * nz);
  return r > 0.90 && r < 1.10;
}

export function riverAngle(x, z) {
  return Math.atan2((z - 12) / 50, x / 108);
}

export function inKidsPool(x, z) {
  return x > -148 && x < -78 && z > 62 && z < 108;
}

export function inActivity(x, z) {
  return x > -148 && x < -78 && z > -8 && z < 38;
}

export function inOnsen(x, z) {
  const pools = [
    { x: -128, z: -18, r: 7 },
    { x: -112, z: -22, r: 6 },
    { x: -98, z: -16, r: 5.5 },
  ];
  return pools.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r);
}

export function inSurf(x, z) {
  return x > 78 && x < 118 && z > -6 && z < 28;
}

export function inCoasterPool(x, z) {
  return x > 88 && x < 128 && z > 30 && z < 52;
}

export function mountainHeight(x, z) {
  if (z > -28) return 0;
  const back = Math.min(1, (-28 - z) / 78);
  const wing = Math.min(1, Math.abs(x) / 150);
  let h = 4 + back * 12;
  if (Math.abs(x) < 38) h += back * 3.5;
  if (Math.abs(x) > 70) h -= 1.5;
  const terrace = Math.floor(h / 3.2) * 3.2 + Math.min(1.2, h % 3.2);
  h = terrace;
  h += (hash2(Math.floor(x * 2), Math.floor(z * 2)) - 0.5) * 0.4;
  if (z < -108) h *= 0.55;
  return Math.max(0, h);
}

export function generateTerrain(grid) {
  const { nx, nz } = grid;
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = WORLD.x0 + (ix + 0.5) * VS;
      const z = WORLD.z0 + (iz + 0.5) * VS;
      let hM = 0;
      let m = C.grass;
      let water = 0;
      let poolId = 0;

      const inPark = Math.abs(x) <= 170 && z >= -120 && z <= 120;
      const ocean = z < -128 || (x > 178 && z < 40);
      const avenue = z > 120 && Math.abs(x) < 18;
      const beachOut = z > 120 && Math.abs(x) >= 18 && Math.abs(x) < 170;

      if (ocean) {
        hM = -1.6 - Math.min(2.4, Math.max(0, -128 - z) * 0.02 + Math.max(0, x - 178) * 0.01);
        m = C.poolDeep;
        water = 1;
        poolId = POOL.OCEAN;
      } else if (!inPark && !avenue && z < 128) {
        hM = 0.15 + hash2(ix, iz) * 0.2;
        m = z < -110 ? C.sand : C.grass;
        if (x < -175) {
          hM = 2 + Math.max(0, -175 - x) * 0.08 + hash2(ix * 0.3, iz * 0.3) * 1.5;
          m = C.grassDeep;
        }
      } else if (avenue) {
        hM = 0.4;
        m = ((ix + iz) & 2) === 0 ? C.tile : C.grout;
      } else if (beachOut) {
        hM = 0.1;
        m = C.sand;
      }

      if (inPark) {
        hM = 0.25;
        m = hash2(ix >> 3, iz >> 3) > 0.5 ? C.grass : C.grassDeep;

        const mh = mountainHeight(x, z);
        if (mh > 0.2) {
          hM = mh;
          m = mh > 7 ? C.rock : (hash2(ix >> 3, iz >> 3) > 0.45 ? C.grass : C.grassDeep);
          if (hash2(ix >> 2, iz >> 2) > 0.82 && mh > 3) m = C.rock;
        }

        if (z > 70 && Math.abs(x) < 58) {
          const ramp = z > 108 ? 2.4 : 1.2 + (z - 70) * 0.03;
          hM = Math.max(hM, ramp);
          const ring = Math.abs(Math.hypot(x, z - 92) - 16);
          m = ring < 0.6 ? C.sky : (((ix >> 1) + (iz >> 1)) & 1 ? C.tile : C.white);
        } else if (z > 58 && Math.abs(x) < 70 && z <= 70) {
          hM = 0.9 + (z - 58) * 0.02;
          m = C.sand;
        }

        if (z > 48 && z < 78 && Math.abs(x) < 62) {
          hM = 0.05;
          m = ((ix + iz) & 3) === 0 ? C.sandDark : C.sand;
        }

        const pathX = Math.abs(x) < 4 && z > -30 && z < 110;
        const pathZ1 = Math.abs(z - 64) < 3 && Math.abs(x) < 150;
        const pathZ2 = Math.abs(z + 24) < 3 && Math.abs(x) < 150;
        const ringPath = (() => {
          const nxr = x / 122;
          const nzr = (z - 12) / 64;
          const r = Math.sqrt(nxr * nxr + nzr * nzr);
          return r > 1.12 && r < 1.22;
        })();
        if ((pathX || pathZ1 || pathZ2 || ringPath) && mh < 1 && !inWavePool(x, z) && !inRiver(x, z)) {
          hM = Math.max(hM, 0.3);
          m = ((ix + iz) & 1) === 0 ? C.tile : C.whiteWarm;
        }

        if (inWavePool(x, z)) {
          const d = wavePoolDepth(x, z);
          hM = 0.15 - d;
          m = d > 1.2 ? C.poolDeep : C.poolFloor;
          water = 1;
          poolId = POOL.WAVE;
        } else if (inRiver(x, z)) {
          hM = -0.55;
          m = C.riverBed;
          water = 1;
          poolId = POOL.RIVER;
        } else if (inKidsPool(x, z)) {
          hM = -0.28;
          m = C.poolFloor;
          water = 1;
          poolId = POOL.KIDS;
        } else if (inActivity(x, z)) {
          hM = -1.15;
          m = C.poolFloor;
          water = 1;
          poolId = POOL.ACTIVITY;
        } else if (inOnsen(x, z)) {
          hM = -0.7;
          m = C.tileWet;
          water = 1;
          poolId = POOL.ONSEN;
        } else if (inSurf(x, z)) {
          const t = (x - 78) / 40;
          hM = -0.2 - t * 0.9;
          m = C.poolFloor;
          water = 1;
          poolId = POOL.SURF;
        } else if (inCoasterPool(x, z)) {
          hM = -0.9;
          m = C.poolDeep;
          water = 1;
          poolId = POOL.COASTER;
        }

        if (Math.abs(x) > 166 || z < -116 || z > 116) {
          if (!water) {
            m = C.fence;
            hM = Math.max(hM, 0.35);
          }
        }
      }

      const h = Math.round(hM / VS);
      setCell(grid, ix, iz, h, m, water, poolId);
    }
  }
}

export function carvePoolRect(grid, x0, z0, x1, z1, floorH, floorMat, poolId) {
  const a = worldToCell(grid, Math.min(x0, x1), Math.min(z0, z1));
  const b = worldToCell(grid, Math.max(x0, x1), Math.max(z0, z1));
  for (let iz = a.iz; iz <= b.iz; iz++) {
    for (let ix = a.ix; ix <= b.ix; ix++) {
      setCell(grid, ix, iz, Math.round(floorH / VS), floorMat, 1, poolId);
    }
  }
}

export function sampleHeight(grid, x, z) {
  const c = worldToCell(grid, x, z);
  if (c.ix < 0 || c.iz < 0 || c.ix >= grid.nx || c.iz >= grid.nz) return 0;
  return grid.height[c.i] * VS;
}
