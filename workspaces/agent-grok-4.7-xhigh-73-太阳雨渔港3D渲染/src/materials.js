import * as THREE from 'three';
import { makeGradientMap, concreteTex, seawallTex, warnStripeTex, hullTex, woodTex, ropeTex, netTex, tileRoofTex } from './textures.js';
import { PAL } from './config.js';

const gradientMap = makeGradientMap();

export const TEX = {
  concrete: concreteTex(2),
  concrete2: concreteTex(9),
  seawall: seawallTex(),
  warn: warnStripeTex(),
  hull: hullTex(),
  wood: woodTex(),
  rope: ropeTex(),
  net: netTex(),
  tile: tileRoofTex(),
};

TEX.concrete.repeat.set(6, 6);
TEX.concrete2.repeat.set(4, 4);
TEX.seawall.repeat.set(3, 2);
TEX.warn.repeat.set(8, 1);
TEX.hull.repeat.set(2, 1);
TEX.wood.repeat.set(2, 2);
TEX.rope.repeat.set(2, 6);
TEX.tile.repeat.set(3, 3);

function toon(opts) {
  return new THREE.MeshToonMaterial({
    gradientMap,
    ...opts,
  });
}

export const MAT = {
  concrete: toon({ color: PAL.concrete, map: TEX.concrete }),
  concreteWet: toon({ color: 0xc8d0cc, map: TEX.concrete2 }),
  seawall: toon({ color: 0xc5cbc6, map: TEX.seawall }),
  warn: toon({ map: TEX.warn }),
  hull: toon({ color: 0xffffff, map: TEX.hull }),
  hullCabin: toon({ color: 0xf7f8f4 }),
  rust: toon({ color: PAL.rust }),
  iron: toon({ color: PAL.iron }),
  ironDark: toon({ color: 0x1a1c1e }),
  rope: toon({ color: PAL.rope, map: TEX.rope }),
  ropeWet: toon({ color: 0x7a3424, map: TEX.rope }),
  wood: toon({ color: 0xffffff, map: TEX.wood }),
  woodDark: toon({ color: 0x8a6844, map: TEX.wood }),
  whitePlastic: toon({ color: 0xeef2ee }),
  blueCrate: toon({ color: 0x3a78b0 }),
  orange: toon({ color: 0xe87838 }),
  lifeRing: toon({ color: 0xf2f0ea }),
  leaf: toon({ color: PAL.leaf }),
  leafDark: toon({ color: 0x3e7a48 }),
  trunk: toon({ color: 0x6a4a32 }),
  tile: toon({ color: 0xffffff, map: TEX.tile }),
  plaster: toon({ color: 0xe8e0d0 }),
  glass: new THREE.MeshToonMaterial({
    color: 0xc8e8ee,
    gradientMap,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
  glassClear: new THREE.MeshBasicMaterial({
    color: 0xd4eef2,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
  umbrella: new THREE.MeshToonMaterial({
    color: 0xd8eef2,
    gradientMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
  gold: toon({ color: 0xe8c878, emissive: 0x6a5020, emissiveIntensity: 0.25 }),
  lamp: toon({ color: 0xfff2c8, emissive: 0xffe0a0, emissiveIntensity: 0.8 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x66ffaa }),
  waterPlant: toon({ color: 0x2f7a58, side: THREE.DoubleSide }),
  barnacle: toon({ color: 0xd8d0c4 }),
  foam: new THREE.MeshBasicMaterial({ color: 0xf4fbfb, transparent: true, opacity: 0.55, depthWrite: false }),
  rainDrop: new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0.7 }),
  rubber: toon({ color: 0x2a2a2a }),
  yellowCoat: toon({ color: 0xe8c83a }),
  enamel: toon({ color: 0xf0ece0 }),
  thermos: toon({ color: 0xc8d0d4 }),
  cat: toon({ color: 0xd8c8a8 }),
  catDark: toon({ color: 0x8a7058 }),
  gull: toon({ color: 0xf4f6f4 }),
  gullWing: toon({ color: 0xd0d6d4 }),
  flag: toon({ color: 0xe8e0c0, side: THREE.DoubleSide }),
  sock: toon({ color: 0xe07040, side: THREE.DoubleSide }),
  hill: toon({ color: 0x7aaa68 }),
  dirt: toon({ color: 0x8a7a58 }),
  ice: toon({ color: 0xd8eef4, transparent: true, opacity: 0.85 }),
  chalkboard: toon({ color: 0x2d4a3a }),
  lightBeam: new THREE.MeshBasicMaterial({
    color: 0xffe6a8,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }),
  rainbow: new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }),
};

export function mappedToon(map, color = 0xffffff) {
  return toon({ map, color });
}
