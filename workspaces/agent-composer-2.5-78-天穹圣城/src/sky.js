import * as THREE from 'three';
import { CFG, PAL } from './config.js';

export function createSky(scene) {
  scene.fog = new THREE.FogExp2(PAL.fog, 0.0022);

  const sunDir = new THREE.Vector3(-0.55, 0.38, 0.25).normalize();
  const hemi = new THREE.HemisphereLight(0xb8d4f0, 0x6a5a48, 0.55);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe0b0, 2.1);
  sun.position.copy(sunDir).multiplyScalar(200);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 400;
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -120;
  sun.shadow.bias = -0.0002;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0x8899cc, 0.35);
  fill.position.set(40, 20, -60);
  scene.add(fill);

  const skyGeo = new THREE.SphereGeometry(800, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(PAL.skyTop) },
      uHor: { value: new THREE.Color(PAL.skyHorizon) },
      uSun: { value: sunDir.clone() },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop, uHor, uSun;
      varying vec3 vPos;
      void main() {
        float h = vPos.y * 0.5 + 0.5;
        vec3 col = mix(uHor, uTop, pow(h, 0.65));
        float sun = pow(max(dot(vPos, uSun), 0.0), 96.0);
        col += vec3(1.0, 0.85, 0.6) * sun * 0.8;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c8,
    transparent: true,
    opacity: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(8 + i * 3, 120, 8, 1, true), beamMat);
    beam.position.set(-30 + i * 18, 40, -20 + i * 12);
    beam.rotation.x = -0.35;
    beam.rotation.z = 0.1 * i;
    scene.add(beam);
  }

  const distant = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const isl = new THREE.Mesh(
      new THREE.ConeGeometry(25 + i * 8, 40, 6),
      new THREE.MeshStandardMaterial({ color: 0x8aa0b8, roughness: 1, transparent: true, opacity: 0.35 - i * 0.08 }),
    );
    isl.position.set(-180 - i * 60, CFG.seaTop - 5, -120 - i * 40);
    distant.add(isl);
  }
  scene.add(distant);

  return { sunDir, sun, update(t) {} };
}