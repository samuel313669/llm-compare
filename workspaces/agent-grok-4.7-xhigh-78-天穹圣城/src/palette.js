import * as THREE from 'three';
import { stoneTexture, rockTexture, copperTexture, woodTexture, pavingTexture } from './kit.js';

export function createMaterials() {
  const stoneMap = stoneTexture();
  const rockMap = rockTexture();
  const copperMap = copperTexture();
  const woodMap = woodTexture();
  const paveMap = pavingTexture();

  const stone = new THREE.MeshStandardMaterial({
    color: 0xe8dcc4, map: stoneMap, roughness: 0.74, metalness: 0.04,
  });
  const stoneWarm = new THREE.MeshStandardMaterial({
    color: 0xe7d3b0, map: stoneMap, roughness: 0.78, metalness: 0.03,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0xcbb89a, map: stoneMap, roughness: 0.82, metalness: 0.04,
  });
  const plaster = new THREE.MeshStandardMaterial({ color: 0xe9dcc4, roughness: 0.86, metalness: 0.02 });
  const plasterBeige = new THREE.MeshStandardMaterial({ color: 0xe6d3b4, roughness: 0.88, metalness: 0.02 });
  const copper = new THREE.MeshStandardMaterial({
    color: 0x3f9a82, map: copperMap, roughness: 0.38, metalness: 0.62,
  });
  const copperDark = new THREE.MeshStandardMaterial({
    color: 0x2d7464, map: copperMap, roughness: 0.42, metalness: 0.58,
  });
  const tileRed = new THREE.MeshStandardMaterial({ color: 0xb85a42, roughness: 0.62, metalness: 0.08 });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xd4b15a, roughness: 0.28, metalness: 0.88, emissive: 0x3a2a08, emissiveIntensity: 0.12,
  });
  const rock = new THREE.MeshStandardMaterial({
    color: 0x9a8168, map: rockMap, roughness: 0.92, metalness: 0.04, vertexColors: true,
  });
  const rockPlain = new THREE.MeshStandardMaterial({
    color: 0x7d6a56, map: rockMap, roughness: 0.94, metalness: 0.03,
  });
  const moss = new THREE.MeshStandardMaterial({ color: 0x4d6a3a, roughness: 0.95, metalness: 0 });
  const grass = new THREE.MeshStandardMaterial({ color: 0x6b8a45, roughness: 0.92, metalness: 0 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5434, map: woodMap, roughness: 0.86, metalness: 0.04 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0x4e3422, map: woodMap, roughness: 0.9, metalness: 0.03 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.45, metalness: 0.7 });
  const chain = new THREE.MeshStandardMaterial({ color: 0x4a4338, roughness: 0.55, metalness: 0.65 });
  const water = new THREE.MeshPhysicalMaterial({
    color: 0x7ec8d8, roughness: 0.12, metalness: 0.05, transmission: 0.35, thickness: 0.6,
    transparent: true, opacity: 0.82, emissive: 0x123844, emissiveIntensity: 0.08,
  });
  const foam = new THREE.MeshStandardMaterial({
    color: 0xeaf6f8, roughness: 0.4, metalness: 0, transparent: true, opacity: 0.55,
  });
  const crystal = new THREE.MeshPhysicalMaterial({
    color: 0x7ad4ff, roughness: 0.08, metalness: 0.05, transmission: 0.55, thickness: 1.2,
    transparent: true, opacity: 0.95, emissive: 0x3ec0ff, emissiveIntensity: 0.95, ior: 1.45,
  });
  const crystalCore = new THREE.MeshStandardMaterial({
    color: 0xd8f6ff, emissive: 0x7ad8ff, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.1,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xd7eef8, roughness: 0.08, metalness: 0.05, transmission: 0.7, thickness: 0.3,
    transparent: true, opacity: 0.7,
  });
  const windowDark = new THREE.MeshStandardMaterial({
    color: 0x2a3340, roughness: 0.3, metalness: 0.2, emissive: 0x1a140c, emissiveIntensity: 0.15,
  });
  const foliage = new THREE.MeshStandardMaterial({ color: 0x3f6b34, roughness: 0.9, metalness: 0 });
  const foliageLite = new THREE.MeshStandardMaterial({ color: 0x6a8f3e, roughness: 0.88, metalness: 0 });
  const vine = new THREE.MeshStandardMaterial({ color: 0x3d6a32, roughness: 0.92, metalness: 0 });
  const flower = new THREE.MeshStandardMaterial({ color: 0xd46a7a, roughness: 0.7, metalness: 0 });
  const grape = new THREE.MeshStandardMaterial({ color: 0x5a3a68, roughness: 0.55, metalness: 0.05 });
  const clothR = new THREE.MeshStandardMaterial({ color: 0xb43a32, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  const clothG = new THREE.MeshStandardMaterial({ color: 0xd4b15a, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  const clothB = new THREE.MeshStandardMaterial({ color: 0x3a6ea8, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  const clothW = new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  const paving = new THREE.MeshStandardMaterial({ color: 0xe4d6be, map: paveMap, roughness: 0.8, metalness: 0.03 });
  const dirt = new THREE.MeshStandardMaterial({ color: 0x8a7354, roughness: 0.95, metalness: 0 });
  const statue = new THREE.MeshStandardMaterial({ color: 0xd8cbb4, map: stoneMap, roughness: 0.7, metalness: 0.06 });
  const statueOld = new THREE.MeshStandardMaterial({ color: 0xb7aa90, map: stoneMap, roughness: 0.86, metalness: 0.04 });
  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0xffe2a8, emissive: 0xffc878, emissiveIntensity: 0.85, roughness: 0.35, metalness: 0.1,
  });
  const interior = new THREE.MeshStandardMaterial({
    color: 0xffd9a0, emissive: 0xffb45a, emissiveIntensity: 0.7, roughness: 0.6,
  });
  const balloon = new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.7, metalness: 0.05 });
  const balloonPatch = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.75, metalness: 0.04 });
  const beam = new THREE.MeshBasicMaterial({
    color: 0xfff1c2, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const ray = new THREE.MeshBasicMaterial({
    color: 0xffe2a0, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const mist = new THREE.MeshBasicMaterial({
    color: 0xe8eef8, transparent: true, opacity: 0.22, depthWrite: false,
  });
  const rainbow = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide,
  });

  return {
    stone, stoneWarm, stoneDark, plaster, plasterBeige, copper, copperDark, tileRed, gold,
    rock, rockPlain, moss, grass, wood, woodDark, iron, chain, water, foam, crystal, crystalCore,
    glass, windowDark, foliage, foliageLite, vine, flower, grape, clothR, clothG, clothB, clothW,
    paving, dirt, statue, statueOld, lampGlow, interior, balloon, balloonPatch, beam, ray, mist, rainbow,
  };
}
