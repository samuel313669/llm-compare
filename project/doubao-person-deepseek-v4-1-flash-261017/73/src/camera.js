import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createCameraRig(dom) {
  const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 420);
  camera.position.set(14.4, 11.2, 20.2);
  camera.layers.enable(1);
  camera.layers.enable(2);

  const controls = new OrbitControls(camera, dom);
  controls.target.set(-0.35, 0.55, 0.05);
  controls.enableDamping = true;
  controls.dampingFactor = 0.085;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.7;
  controls.minDistance = 4.2;
  controls.maxDistance = 72;
  controls.minPolarAngle = 0.10;
  controls.maxPolarAngle = Math.PI * 0.497;
  controls.screenSpacePanning = true;
  controls.update();

  return {
    camera, controls,
    setPose(px, py, pz, tx, ty, tz) {
      camera.position.set(px, py, pz);
      controls.target.set(tx, ty, tz);
      camera.lookAt(tx, ty, tz);
      controls.update();
    },
    defaultPose() {
      this.setPose(14.4, 11.2, 20.2, -0.35, 0.55, 0.05);
    },
  };
}