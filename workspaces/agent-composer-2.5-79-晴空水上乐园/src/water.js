import * as THREE from 'three';
import { createWaterMaterial } from './materials.js';
import { inWavePool, inRiver, WORLD } from './terrain.js';
import { VS } from './palette.js';

function gridSurface(testFn, y, segsX, segsZ, x0, x1, z0, z1) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const keep = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (x0 + x1) / 2;
    const z = pos.getZ(i) + (z0 + z1) / 2;
    pos.setX(i, x);
    pos.setZ(i, z);
    pos.setY(i, y);
    const inside = testFn(x, z);
    uv.setY(i, inside ? uv.getY(i) : 0);
    keep.push(inside);
  }
  const idx = geo.index.array;
  const next = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (keep[a] || keep[b] || keep[c]) next.push(a, b, c);
  }
  geo.setIndex(next);
  geo.computeVertexNormals();
  return geo;
}

function diskGeo(cx, cz, r, y, segs = 28) {
  const geo = new THREE.CircleGeometry(r, segs);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, y, cz);
  return geo;
}

function rectGeo(x0, z0, x1, z1, y, sx = 12, sz = 12) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, sx, sz);
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  return geo;
}

export function buildWater(shared) {
  const group = new THREE.Group();
  const mats = [];

  const waveMat = createWaterMaterial(shared, {
    shallow: 0x5ee0d8, deep: 0x1568b4, opacity: 0.78, waveAmp: 0.55, waveSpeed: 0.7, chop: 1.1, flow: 0.4,
  });
  const riverMat = createWaterMaterial(shared, {
    shallow: 0x4fd4cc, deep: 0x1d7cbc, opacity: 0.76, chop: 0.8, flow: 1.6,
  });
  const poolMat = createWaterMaterial(shared, {
    shallow: 0x55d8d0, deep: 0x1c74b8, opacity: 0.74, chop: 0.7, flow: 0.5,
  });
  const oceanMat = createWaterMaterial(shared, {
    shallow: 0x5ad4dc, deep: 0x1468b0, opacity: 0.78, chop: 1.4, flow: 0.7,
  });
  const surfMat = createWaterMaterial(shared, {
    shallow: 0x9af6ee, deep: 0x2a88c4, opacity: 0.7, waveAmp: 0.35, waveSpeed: 1.8, chop: 1.6, flow: 2.2,
  });
  mats.push(waveMat, riverMat, poolMat, oceanMat, surfMat);

  const wave = new THREE.Mesh(gridSurface(inWavePool, 0.22, 48, 40, -50, 50, -20, 48), waveMat);
  const river = new THREE.Mesh(gridSurface(inRiver, 0.12, 80, 64, -130, 130, -50, 74), riverMat);
  group.add(wave, river);

  group.add(new THREE.Mesh(rectGeo(-148, 62, -78, 108, 0.08, 20, 16), poolMat));
  group.add(new THREE.Mesh(rectGeo(-148, -8, -78, 38, 0.1, 18, 14), poolMat));
  group.add(new THREE.Mesh(diskGeo(-128, -18, 7, 0.18), poolMat));
  group.add(new THREE.Mesh(diskGeo(-112, -22, 6, 0.32), poolMat));
  group.add(new THREE.Mesh(diskGeo(-98, -16, 5.5, 0.46), poolMat));
  group.add(new THREE.Mesh(rectGeo(78, -6, 118, 28, 0.2, 16, 16), surfMat));
  group.add(new THREE.Mesh(rectGeo(88, 30, 128, 52, 0.1, 12, 10), poolMat));
  group.add(new THREE.Mesh(rectGeo(-14, -33, 18, -25.5, 0.12, 10, 6), poolMat));
  group.add(new THREE.Mesh(rectGeo(100, -44, 128, -36, 0.1, 8, 6), poolMat));
  group.add(new THREE.Mesh(diskGeo(-108, -58, 3.2, 1.7, 18), poolMat));

  const ocean = new THREE.Mesh(rectGeo(-210, WORLD.z0, 210, -126, -0.15, 40, 24), oceanMat);
  const oceanE = new THREE.Mesh(rectGeo(176, -126, 210, 50, -0.2, 12, 24), oceanMat);
  group.add(ocean, oceanE);

  group.traverse((o) => {
    if (o.isMesh) {
      o.renderOrder = 2;
      o.frustumCulled = false;
    }
  });

  return { group, mats, waveMat, riverMat, surfMat };
}

export function collectFoamSites(grid) {
  const sites = [];
  const { nx, nz } = grid;
  for (let iz = 1; iz < nz - 1; iz++) {
    for (let ix = 1; ix < nx - 1; ix++) {
      const i = ix + iz * nx;
      if (!grid.water[i] || grid.poolId[i] === 11) continue;
      const edge =
        !grid.water[i - 1] || !grid.water[i + 1] ||
        !grid.water[i - nx] || !grid.water[i + nx];
      if (!edge) continue;
      if (((ix * 13 + iz * 7) & 3) !== 0) continue;
      const x = grid.origin.x + (ix + 0.5) * VS;
      const z = grid.origin.z + (iz + 0.5) * VS;
      sites.push({ x, z, y: 0.28, pool: grid.poolId[i] });
    }
  }
  return sites;
}
