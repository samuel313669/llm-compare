import * as THREE from 'three';

export function createLighting(scene, vehicleMesh) {
  const hemi = new THREE.HemisphereLight(0xb8d4ff, 0x4a6b3f, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff3dc, 1.35);
  sun.position.set(60, 100, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 280;
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -120;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const ambientNight = new THREE.AmbientLight(0x1a2548, 0);
  scene.add(ambientNight);

  const spotL = new THREE.SpotLight(0xfff6dd, 0, 35, Math.PI / 6, 0.4, 1.2);
  const spotR = spotL.clone();
  vehicleMesh.add(spotL);
  vehicleMesh.add(spotR);
  spotL.position.set(-0.5, 0.55, 2.2);
  spotR.position.set(0.5, 0.55, 2.2);
  spotL.target.position.set(-0.5, 0, 8);
  spotR.target.position.set(0.5, 0, 8);
  vehicleMesh.add(spotL.target, spotR.target);

  let isNight = false;
  let blend = 0;

  return {
    sun,
    hemi,
    ambientNight,
    spots: [spotL, spotR],
    windowMeshes: [],
    neonMeshes: [],
    setCityLights(windows, neons) {
      this.windowMeshes = windows;
      this.neonMeshes = neons;
    },
    toggle() {
      isNight = !isNight;
      return isNight;
    },
    get isNight() {
      return isNight;
    },
    update(dt, renderer) {
      const target = isNight ? 1 : 0;
      blend = THREE.MathUtils.lerp(blend, target, 1 - Math.exp(-3 * dt));
      hemi.intensity = THREE.MathUtils.lerp(0.85, 0.15, blend);
      sun.intensity = THREE.MathUtils.lerp(1.35, 0.08, blend);
      ambientNight.intensity = THREE.MathUtils.lerp(0, 0.55, blend);
      const spotI = THREE.MathUtils.lerp(0, 2.2, blend);
      spotL.intensity = spotI;
      spotR.intensity = spotI;

      const winI = THREE.MathUtils.lerp(0.35, 1.1, blend);
      for (const w of this.windowMeshes) {
        w.material.emissiveIntensity = winI;
      }
      const neonI = THREE.MathUtils.lerp(0.5, 1.4, blend);
      for (const n of this.neonMeshes) {
        n.material.emissiveIntensity = neonI;
      }

      if (renderer) {
        renderer.setClearColor(
          new THREE.Color().lerpColors(
            new THREE.Color(0x7ec8f0),
            new THREE.Color(0x0a1030),
            blend,
          ),
        );
      }
    },
    getBlend: () => blend,
  };
}