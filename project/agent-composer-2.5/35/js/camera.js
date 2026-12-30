import * as THREE from 'three';

const MODES = [
  { dist: 9, height: 3.8, fov: 65 },
  { dist: 16, height: 5.5, fov: 60 },
  { dist: 28, height: 22, fov: 55 },
];

export function createChaseCamera(camera, canvas) {
  let mode = 0;
  const smoothPos = new THREE.Vector3();
  const look = new THREE.Vector3();
  let initialized = false;

  return {
    cycle() {
      mode = (mode + 1) % MODES.length;
      const m = MODES[mode];
      camera.fov = m.fov;
      camera.updateProjectionMatrix();
      return mode;
    },
    get mode() {
      return mode;
    },
    update(dt, carX, carY, carZ, yaw) {
      const m = MODES[mode];
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const tx = carX - fx * m.dist;
      const ty = carY + m.height;
      const tz = carZ - fz * m.dist;

      if (!initialized) {
        smoothPos.set(tx, ty, tz);
        initialized = true;
      }
      const lerp = 1 - Math.exp(-4.5 * dt);
      smoothPos.lerp(new THREE.Vector3(tx, ty, tz), lerp);

      camera.position.copy(smoothPos);
      look.set(carX, carY + 1.2, carZ);
      camera.lookAt(look);
    },
  };
}