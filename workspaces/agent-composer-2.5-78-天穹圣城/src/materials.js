import * as THREE from 'three';
import { PAL } from './config.js';

export function makeMaterials() {
  const stone = new THREE.MeshStandardMaterial({
    color: PAL.stone,
    roughness: 0.82,
    metalness: 0.05,
  });
  const stoneDark = stone.clone();
  stoneDark.color.setHex(PAL.stoneDark);
  const copper = new THREE.MeshStandardMaterial({
    color: PAL.copper,
    roughness: 0.55,
    metalness: 0.35,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: PAL.gold,
    roughness: 0.35,
    metalness: 0.75,
  });
  const rock = new THREE.MeshStandardMaterial({
    color: PAL.rock,
    roughness: 0.95,
    metalness: 0,
    flatShading: true,
  });
  const rockDark = rock.clone();
  rockDark.color.setHex(PAL.rockDark);
  const wood = new THREE.MeshStandardMaterial({
    color: PAL.wood,
    roughness: 0.9,
    metalness: 0,
  });
  const water = new THREE.MeshStandardMaterial({
    color: PAL.water,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
  });
  const crystal = new THREE.MeshPhysicalMaterial({
    color: PAL.crystal,
    roughness: 0.08,
    metalness: 0,
    transmission: 0.55,
    thickness: 1.2,
    emissive: new THREE.Color(0x224466),
    emissiveIntensity: 0.6,
  });
  const glassWarm = new THREE.MeshPhysicalMaterial({
    color: 0xffe8c0,
    emissive: 0xffa040,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0,
    transmission: 0.25,
  });
  const flag = new THREE.MeshStandardMaterial({
    color: 0xd44a3a,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x4a7a48, roughness: 0.9 });
  return {
    stone, stoneDark, copper, gold, rock, rockDark, wood, water, crystal, glassWarm, flag, leaf,
  };
}