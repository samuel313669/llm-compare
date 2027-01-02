import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT } from './materials.js';
import { box, cyl, sph, outlineTree } from './utils.js';

export function createLighthouse(scene) {
  const g = new THREE.Group();
  const x = CFG.armInnerX + 9.5;
  const z = CFG.breakwaterZ - 0.15;
  g.position.set(x, CFG.quayTop + 0.08, z);

  cyl(g, MAT.hull, 0.42, 0.5, 2.3, 0, 1.15, 0, 14);
  cyl(g, MAT.rust, 0.44, 0.44, 0.28, 0, 0.7, 0, 14);
  cyl(g, MAT.rust, 0.43, 0.43, 0.28, 0, 1.55, 0, 14);
  cyl(g, MAT.hull, 0.5, 0.5, 0.12, 0, 2.32, 0, 14);
  const lamp = cyl(g, MAT.lamp, 0.28, 0.28, 0.38, 0, 2.55, 0, 12);
  cyl(g, MAT.rust, 0.34, 0.22, 0.22, 0, 2.82, 0, 10);
  sph(g, MAT.gold, 0.06, 0, 2.98, 0, 8);

  const light = new THREE.PointLight(0xffe2a0, 0.0, 10);
  light.position.set(0, 2.55, 0);
  g.add(light);

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(1.6, 6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.set(2.6, 2.55, 0);
  g.add(beam);

  outlineTree(g, 1.02);
  scene.add(g);

  return {
    group: g,
    update(t, cloud) {
      const cycle = t % 47;
      const on = cycle > 44.2 && cycle < 46.4;
      light.intensity = on ? 2.4 : 0.15;
      lamp.material.emissiveIntensity = on ? 1.6 : 0.45;
      beam.material.opacity = on ? 0.18 : 0;
      beam.rotation.y = t * 0.7;
    },
  };
}
