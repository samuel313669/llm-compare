import * as THREE from 'three';
import { CFG, PAL } from './config.js';

export function createCloudSea(scene) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf0f4fc,
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const layers = 24;
  for (let i = 0; i < layers; i++) {
    const w = 60 + Math.random() * 80;
    const d = 40 + Math.random() * 60;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 6 + Math.random() * 10, d), mat.clone());
    m.material.opacity = 0.55 + Math.random() * 0.35;
    m.position.set(
      (Math.random() - 0.5) * 320,
      CFG.cloudY + Math.random() * 8,
      (Math.random() - 0.5) * 320,
    );
    m.rotation.y = Math.random() * Math.PI;
    m.receiveShadow = true;
    group.add(m);
  }

  const mist = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshBasicMaterial({ color: PAL.fog, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = CFG.seaTop + 2;
  group.add(mist);

  scene.add(group);

  function update(t) {
    const s = t * 0.012;
    group.children.forEach((c, i) => {
      if (c.geometry?.type === 'BoxGeometry') {
        c.position.x += Math.sin(s + i) * 0.02;
        c.position.z += Math.cos(s * 0.7 + i) * 0.015;
      }
    });
  }
  return { group, update };
}