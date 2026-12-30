import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createWoodTableTextures, createStudioEnvCanvas } from './textures.js';

const CAMERA_PRESETS = {
  hero: {
    pos: new THREE.Vector3(0.95, 4.15, 5.55),
    target: new THREE.Vector3(-0.08, 0.72, 0.05),
  },
  top: {
    pos: new THREE.Vector3(-0.10, 7.65, 0.65),
    target: new THREE.Vector3(-0.10, 0.90, 0.02),
  },
  tonearm: {
    pos: new THREE.Vector3(1.88, 2.38, 2.08),
    target: new THREE.Vector3(0.24, 1.24, 0.44),
  },
  controls: {
    pos: new THREE.Vector3(3.05, 2.48, 2.60),
    target: new THREE.Vector3(2.04, 1.02, 0.42),
  },
  rear: {
    pos: new THREE.Vector3(-0.42, 2.55, -5.25),
    target: new THREE.Vector3(0.0, 0.85, -0.45),
  },
};

function createSoftParticleTexture(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 232, 186, 0.95)');
  grad.addColorStop(0.35, 'rgba(255, 206, 134, 0.45)');
  grad.addColorStop(1.0, 'rgba(255, 190, 110, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildVintageBrassLamp() {
  const lampGroup = new THREE.Group();
  lampGroup.name = 'VintageBrassDeskLamp';
  lampGroup.position.set(-3.45, 0.0, -1.62);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfa052,
    roughness: 0.25,
    metalness: 0.92,
  });

  const darkCastMat = new THREE.MeshStandardMaterial({
    color: 0x201c19,
    roughness: 0.58,
    metalness: 0.65,
  });

  const shadeOuterMat = new THREE.MeshStandardMaterial({
    color: 0x241d17,
    roughness: 0.34,
    metalness: 0.52,
  });

  const shadeInnerMat = new THREE.MeshStandardMaterial({
    color: 0xf4dfb8,
    emissive: 0xffb862,
    emissiveIntensity: 0.42,
    roughness: 0.62,
    metalness: 0.05,
    side: THREE.BackSide,
  });

  // Heavy stepped cast-iron & brass circular base resting cleanly at y = 0
  const basePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.43, 0.0),
    new THREE.Vector2(0.44, 0.03),
    new THREE.Vector2(0.41, 0.085),
    new THREE.Vector2(0.32, 0.13),
    new THREE.Vector2(0.28, 0.165),
    new THREE.Vector2(0.11, 0.215),
    new THREE.Vector2(0.095, 0.26),
    new THREE.Vector2(0.0, 0.26),
  ];
  const baseMesh = new THREE.Mesh(new THREE.LatheGeometry(basePts, 48), darkCastMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  lampGroup.add(baseMesh);

  const baseBrassTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.40, 0.42, 0.032, 48),
    brassMat,
  );
  baseBrassTrim.position.y = 0.082;
  baseBrassTrim.castShadow = true;
  baseBrassTrim.receiveShadow = true;
  lampGroup.add(baseBrassTrim);

  // Small knurled brass base toggle switch button
  const lampSwitch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.045, 20),
    brassMat,
  );
  lampSwitch.position.set(0.22, 0.145, 0.16);
  lampGroup.add(lampSwitch);

  // Sweeping brass gooseneck tube arcing gracefully up & toward turntable center
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.24, 0.0),
    new THREE.Vector3(-0.08, 1.35, -0.06),
    new THREE.Vector3(0.12, 2.75, 0.14),
    new THREE.Vector3(0.62, 3.46, 0.44),
    new THREE.Vector3(1.06, 3.22, 0.66),
  ]);
  const neckMesh = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 56, 0.034, 16, false), brassMat);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  lampGroup.add(neckMesh);

  // Joint collar where gooseneck joins bell shade
  const neckEnd = neckCurve.getPoint(1);
  const headGroup = new THREE.Group();
  headGroup.position.copy(neckEnd);

  // Aim shade cleanly at turntable center (-0.55, 1.12, 0.05) in world coords
  const localAimTarget = new THREE.Vector3(-0.55 - lampGroup.position.x, 1.12, 0.05 - lampGroup.position.z);
  headGroup.lookAt(
    lampGroup.position.x + localAimTarget.x,
    localAimTarget.y,
    lampGroup.position.z + localAimTarget.z,
  );
  // Rotate so local -Y points along the aim (+Z of lookAt)
  const shadePivot = new THREE.Group();
  shadePivot.rotation.x = -Math.PI * 0.5;
  headGroup.add(shadePivot);

  const socketCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 0.18, 28), brassMat);
  socketCap.position.y = 0.02;
  socketCap.castShadow = true;
  shadePivot.add(socketCap);

  // Bell cone shade profile (open end facing -Y toward turntable)
  const shadePts = [
    new THREE.Vector2(0.085, -0.04),
    new THREE.Vector2(0.155, -0.09),
    new THREE.Vector2(0.245, -0.22),
    new THREE.Vector2(0.365, -0.44),
    new THREE.Vector2(0.415, -0.58),
  ];
  const shadeGeo = new THREE.LatheGeometry(shadePts, 48);
  const shadeOuter = new THREE.Mesh(shadeGeo, shadeOuterMat);
  // Keep lamp shade from clipping its own SpotLight cone shadow frustum
  shadeOuter.castShadow = false;
  shadeOuter.receiveShadow = true;
  const shadeInner = new THREE.Mesh(shadeGeo, shadeInnerMat);
  shadePivot.add(shadeOuter, shadeInner);

  // Brass lip rim around open mouth of bell shade
  const shadeLip = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.015, 12, 48), brassMat);
  shadeLip.rotation.x = Math.PI * 0.5;
  shadeLip.position.y = -0.58;
  shadePivot.add(shadeLip);

  // Glowing frosted warm Edison bulb tucked cleanly inside the bell shade
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0d0,
    emissive: 0xffc670,
    emissiveIntensity: 3.1,
    roughness: 0.2,
  });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 18), bulbMat);
  bulbMesh.scale.set(1, 1.18, 1);
  bulbMesh.position.y = -0.34;
  shadePivot.add(bulbMesh);

  // Subtle translucent volumetric light cone (ultra-delicate warmth, never milky)
  const coneGeo = new THREE.ConeGeometry(2.35, 3.85, 36, 1, true);
  coneGeo.translate(0, -1.925, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffcf88,
    transparent: true,
    opacity: 0.024,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(coneGeo, coneMat);
  beamCone.position.y = -0.52;
  shadePivot.add(beamCone);

  lampGroup.add(headGroup);

  // Compute exact world position just inside open mouth of shade so SpotLight aligns cleanly with zero occlusion
  lampGroup.updateMatrixWorld(true);
  const bulbWorldPos = new THREE.Vector3(0, -0.60, 0);
  shadePivot.localToWorld(bulbWorldPos);

  return { lampGroup, bulbWorldPos, bulbMat, beamCone };
}

function createDustMotes() {
  const count = 88;
  const positions = new Float32Array(count * 3);
  const baseOffsets = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    // Cluster gently inside the warm diagonal beam from lamp (-2.3, 3.1, -0.9) down to turntable
    const t = rand();
    const spread = 0.75 + t * 2.15;
    const x = -2.15 + t * 2.35 + (rand() - 0.5) * spread * 1.4;
    const y = 3.25 - t * 2.35 + (rand() - 0.5) * 0.65;
    const z = -0.95 + t * 1.35 + (rand() - 0.5) * spread * 1.15;
    positions[i * 3] = x;
    positions[i * 3 + 1] = Math.max(0.25, y);
    positions[i * 3 + 2] = z;
    baseOffsets[i * 3] = positions[i * 3];
    baseOffsets[i * 3 + 1] = positions[i * 3 + 1];
    baseOffsets[i * 3 + 2] = positions[i * 3 + 2];
    speeds[i] = 0.25 + rand() * 0.55;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const spriteTex = createSoftParticleTexture(64);
  const mat = new THREE.PointsMaterial({
    map: spriteTex,
    color: 0xffd79e,
    size: 0.085,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'WarmDustMotes';

  const updateMotes = (elapsed) => {
    const pos = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const sp = speeds[i];
      const bx = baseOffsets[i * 3];
      const by = baseOffsets[i * 3 + 1];
      const bz = baseOffsets[i * 3 + 2];
      pos[i * 3] = bx + Math.sin(elapsed * sp * 0.55 + i * 1.7) * 0.14;
      pos[i * 3 + 1] = by + Math.cos(elapsed * sp * 0.42 + i * 0.9) * 0.11;
      pos[i * 3 + 2] = bz + Math.sin(elapsed * sp * 0.48 + i * 2.3) * 0.14;
    }
    geo.attributes.position.needsUpdate = true;
  };

  return { points, updateMotes, spriteTex, geo, mat };
}

export function createScene(container) {
  const width = Math.max(container.clientWidth || window.innerWidth, 1);
  const height = Math.max(container.clientHeight || window.innerHeight, 1);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x130e0b);
  scene.fog = new THREE.FogExp2(0x130e0b, 0.042);

  // Custom procedural warm studio PMREM environment (zero external HDR downloads)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envCanvas = createStudioEnvCanvas(512, 256);
  const envTex = new THREE.CanvasTexture(envCanvas);
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(envTex);
  scene.environment = envRT.texture;
  envTex.dispose();
  pmrem.dispose();

  // Hero 3/4 camera (automatically widens FOV cleanly on narrow portrait screens)
  const computeFov = (w, h) => {
    const aspect = w / h;
    return aspect < 1 ? Math.min(68, 36 / Math.pow(aspect, 0.72)) : 36;
  };
  const camera = new THREE.PerspectiveCamera(computeFov(width, height), width / height, 0.1, 60);
  camera.position.copy(CAMERA_PRESETS.hero.pos);

  // Smooth OrbitControls (full 360° horizontal orbit, never clips beneath table)
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(CAMERA_PRESETS.hero.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.6;
  controls.maxDistance = 12.0;
  controls.maxPolarAngle = Math.PI * 0.475;
  controls.minPolarAngle = 0.12;
  controls.enablePan = false;
  controls.update();

  // Matte smoked-oak circular tabletop at y = 0 fading softly into studio fog
  const tableMaps = createWoodTableTextures(1024, 919);
  const tableColorTex = new THREE.CanvasTexture(tableMaps.color);
  tableColorTex.colorSpace = THREE.SRGBColorSpace;
  tableColorTex.anisotropy = 12;
  const tableRoughTex = new THREE.CanvasTexture(tableMaps.roughness);
  tableRoughTex.colorSpace = THREE.NoColorSpace;

  const tableGeo = new THREE.CircleGeometry(10.8, 96);
  tableGeo.rotateX(-Math.PI * 0.5);
  const tableMat = new THREE.MeshStandardMaterial({
    map: tableColorTex,
    roughnessMap: tableRoughTex,
    roughness: 0.92,
    metalness: 0.04,
  });
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.name = 'SmokedOakTabletop';
  tableMesh.position.y = 0;
  tableMesh.receiveShadow = true;
  scene.add(tableMesh);

  // Soft vintage brass desk lamp in rear-left corner illuminating the turntable
  const { lampGroup, bulbWorldPos, bulbMat, beamCone } = buildVintageBrassLamp();
  scene.add(lampGroup);

  // --- Studio Lighting Rig ---
  // Warm lush ambient fill so shadow sides keep rich walnut tones
  const hemiLight = new THREE.HemisphereLight(0xffe7c2, 0x2a1d14, 0.58);
  scene.add(hemiLight);

  // Primary warm tungsten desk lamp SpotLight (softer penumbra yields lush satin vinyl butterfly sheen!)
  const lampSpot = new THREE.SpotLight(0xffd6a0, 26, 18, Math.PI * 0.33, 0.78, 1.55);
  lampSpot.position.copy(bulbWorldPos);
  lampSpot.target.position.set(-0.32, 0.96, 0.08);
  lampSpot.castShadow = true;
  lampSpot.shadow.mapSize.set(2048, 2048);
  lampSpot.shadow.bias = -0.0003;
  lampSpot.shadow.normalBias = 0.025;
  lampSpot.shadow.camera.near = 0.5;
  lampSpot.shadow.camera.far = 14;
  scene.add(lampSpot);
  scene.add(lampSpot.target);

  // Warm-cream front-right balanced key fill (gentle so cream record labels retain crisp detail)
  const frontFill = new THREE.DirectionalLight(0xffe8c8, 0.72);
  frontFill.position.set(4.6, 4.2, 5.2);
  scene.add(frontFill);

  // Subtle cool-slate rear-right rim light (separates chrome S-arm, platter edge & dark plinth silhouette)
  const rimLight = new THREE.DirectionalLight(0x9eb8d8, 0.68);
  rimLight.position.set(4.8, 3.6, -4.6);
  scene.add(rimLight);

  // Soft overhead warm strip kicker to enhance velvety butterfly sheen without harsh laser spikes
  const overheadKicker = new THREE.DirectionalLight(0xfff0d6, 0.34);
  overheadKicker.position.set(-2.4, 6.2, 2.8);
  scene.add(overheadKicker);

  // Subtle floating dust motes inside the warm desk lamp beam
  const dust = createDustMotes();
  scene.add(dust.points);

  // --- Camera Preset & Reset Smooth Transitions ---
  let camAnimActive = false;
  let camAnimElapsed = 0;
  const camAnimDuration = 0.72;
  const camStartPos = new THREE.Vector3();
  const camStartTarget = new THREE.Vector3();
  const camEndPos = new THREE.Vector3();
  const camEndTarget = new THREE.Vector3();

  const cancelCamAnim = () => {
    camAnimActive = false;
  };
  controls.addEventListener('start', cancelCamAnim);

  function transitionTo(pos, target, immediate = false) {
    if (immediate) {
      camAnimActive = false;
      camera.position.copy(pos);
      controls.target.copy(target);
      controls.update();
      return;
    }
    camStartPos.copy(camera.position);
    camStartTarget.copy(controls.target);
    camEndPos.copy(pos);
    camEndTarget.copy(target);
    camAnimElapsed = 0;
    camAnimActive = true;
  }

  function resetCamera(immediate = false) {
    transitionTo(CAMERA_PRESETS.hero.pos, CAMERA_PRESETS.hero.target, immediate);
  }

  function setPresetView(name, immediate = false) {
    const preset = CAMERA_PRESETS[name] || CAMERA_PRESETS.hero;
    transitionTo(preset.pos, preset.target, immediate);
  }

  // Responsive viewport resize
  const onResize = () => {
    const w = Math.max(container.clientWidth || window.innerWidth, 1);
    const h = Math.max(container.clientHeight || window.innerHeight, 1);
    camera.aspect = w / h;
    camera.fov = computeFov(w, h);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function update(dtRaw = 0.016, elapsedTime = 0, shouldRender = true) {
    const dt = Math.min(Math.max(dtRaw, 0), 0.05);

    if (camAnimActive) {
      camAnimElapsed += dt;
      const u = Math.min(1, camAnimElapsed / camAnimDuration);
      const k = easeOutCubic(u);
      camera.position.lerpVectors(camStartPos, camEndPos, k);
      controls.target.lerpVectors(camStartTarget, camEndTarget, k);
      if (u >= 1) camAnimActive = false;
    }

    // Subtle living tungsten lamp warmth breath (imperceptibly cozy)
    const breathe = 1.0 + Math.sin(elapsedTime * 0.9) * 0.015;
    lampSpot.intensity = 26 * breathe;
    bulbMat.emissiveIntensity = 3.1 * breathe;
    beamCone.material.opacity = 0.024 * breathe;

    dust.updateMotes(elapsedTime);
    controls.update();
    if (shouldRender) {
      renderer.render(scene, camera);
    }
  }

  function dispose() {
    window.removeEventListener('resize', onResize);
    controls.removeEventListener('start', cancelCamAnim);
    controls.dispose();
    tableColorTex.dispose();
    tableRoughTex.dispose();
    dust.spriteTex.dispose();
    dust.geo.dispose();
    dust.mat.dispose();
    envRT.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    lampGroup,
    resetCamera,
    setPresetView,
    update,
    dispose,
  };
}
