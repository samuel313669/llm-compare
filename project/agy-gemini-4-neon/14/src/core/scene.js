import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BRIDGE_CONFIG, INITIAL_CAMERA, LIGHTING_PRESETS } from '../config.js';

/**
 * Initializes the core Three.js scene, renderer, post-processing pipeline, and OrbitControls.
 */
export function createCoreScene(container) {
  const width = container.clientWidth || window.innerWidth || 1280;
  const height = container.clientHeight || window.innerHeight || 720;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(LIGHTING_PRESETS.sunset.skyHorizon);
  scene.fog = new THREE.FogExp2(
    LIGHTING_PRESETS.sunset.fogColor,
    LIGHTING_PRESETS.sunset.baseFogDensity
  );

  const camera = new THREE.PerspectiveCamera(INITIAL_CAMERA.fov, width / height, 0.8, 4800);
  camera.position.set(...INITIAL_CAMERA.position);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = LIGHTING_PRESETS.sunset.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = false;
  container.appendChild(renderer.domElement);

  // Post-processing with MSAA WebGL2 render target + selective UnrealBloomPass
  let composer = null;
  let bloomPass = null;
  try {
    const rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: renderer.capabilities.isWebGL2 ? 4 : 0,
    });
    composer = new EffectComposer(renderer, rt);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      LIGHTING_PRESETS.sunset.bloomStrength,
      LIGHTING_PRESETS.sunset.bloomRadius,
      LIGHTING_PRESETS.sunset.bloomThreshold
    );
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
  } catch (err) {
    console.warn('Post-processing fallback to direct WebGLRenderer:', err);
    composer = null;
    bloomPass = null;
  }

  // OrbitControls configured for smooth aerial inspection above water
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...INITIAL_CAMERA.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.maxPolarAngle = Math.PI * 0.492; // Stay above bay water surface
  controls.minPolarAngle = 0.08;
  controls.minDistance = 24;
  controls.maxDistance = 1450;
  controls.panSpeed = 0.85;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.9;
  controls.update();

  // Baseline lights (upgraded and smoothly driven by lighting controller in Phase 4)
  const sunLight = new THREE.DirectionalLight(
    LIGHTING_PRESETS.sunset.sunColor,
    LIGHTING_PRESETS.sunset.sunIntensity
  );
  const [sx, sy, sz] = LIGHTING_PRESETS.sunset.sunDirection;
  sunLight.position.set(sx * 900, sy * 900, sz * 900);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 2200;
  const shadowExtent = 560;
  sunLight.shadow.camera.left = -shadowExtent;
  sunLight.shadow.camera.right = shadowExtent;
  sunLight.shadow.camera.top = shadowExtent;
  sunLight.shadow.camera.bottom = -shadowExtent;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(
    LIGHTING_PRESETS.sunset.hemiSky,
    LIGHTING_PRESETS.sunset.hemiGround,
    LIGHTING_PRESETS.sunset.hemiIntensity
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(
    LIGHTING_PRESETS.sunset.ambientColor,
    LIGHTING_PRESETS.sunset.ambientIntensity
  );
  scene.add(ambientLight);

  const fillLight = new THREE.DirectionalLight(
    LIGHTING_PRESETS.sunset.fillColor,
    LIGHTING_PRESETS.sunset.fillIntensity
  );
  fillLight.position.set(-sx * 600, 320, -sz * 600);
  scene.add(fillLight);

  // Subtle temporary reference horizon water grid only if no custom ocean module is mounted yet
  const coreState = {
    scene,
    camera,
    renderer,
    composer,
    bloomPass,
    controls,
    lights: { sunLight, hemiLight, ambientLight, fillLight },
    clock: new THREE.Clock(),
    elapsed: 0,
    frameCount: 0,
    updatables: [],
    config: BRIDGE_CONFIG,
    presets: LIGHTING_PRESETS,
    onResize() {
      const w = container.clientWidth || window.innerWidth || 1280;
      const h = container.clientHeight || window.innerHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.setSize(w, h);
      }
    },
    renderFrame(dt) {
      coreState.elapsed += dt;
      coreState.frameCount += 1;

      for (let i = 0; i < coreState.updatables.length; i++) {
        coreState.updatables[i](dt, coreState.elapsed);
      }

      if (controls.enabled) {
        controls.update();
      }
      // Keep camera cleanly above bay surface during manual Orbit pan
      if (camera.position.y < BRIDGE_CONFIG.WATER_Y + 4) {
        camera.position.y = BRIDGE_CONFIG.WATER_Y + 4;
      }

      renderer.info.reset();
      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },
  };

  window.addEventListener('resize', coreState.onResize);

  return coreState;
}
