import * as THREE from 'three';
import { PAL } from './config.js';

export function createSky(scene) {
  scene.background = new THREE.Color(PAL.sky);
  scene.fog = new THREE.Fog(PAL.fog, 28, 62);

  const hemi = new THREE.HemisphereLight(0xe8f6f6, 0x8aa0a0, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1cc, 1.35);
  sun.position.set(10, 18, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 50;
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18;
  sun.shadow.camera.bottom = -18;
  sun.shadow.bias = -0.0008;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xc8e8ee, 0.35);
  fill.position.set(-8, 6, -4);
  scene.add(fill);

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff6d8, transparent: true, opacity: 0.85, depthWrite: false })
  );
  sunDisc.position.set(14, 16, -10);
  sunDisc.lookAt(0, 4, 0);
  scene.add(sunDisc);

  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(
      new THREE.SphereGeometry(2.2 + i * 0.2, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xf4fbfb, transparent: true, opacity: 0.28, depthWrite: false })
    );
    c.scale.set(1.8, 0.35, 1.1);
    c.position.set(-10 + i * 5, 11 + (i % 3), -8 - (i % 2) * 3);
    scene.add(c);
    clouds.push(c);
  }

  return {
    sun,
    hemi,
    update(t, cloud) {
      sun.intensity = 0.85 + cloud * 0.6;
      hemi.intensity = 0.85 + cloud * 0.25;
      sunDisc.material.opacity = 0.45 + cloud * 0.4;
      clouds.forEach((c, i) => {
        c.position.x = -12 + ((t * 0.25 + i * 5) % 28);
      });
    },
  };
}
