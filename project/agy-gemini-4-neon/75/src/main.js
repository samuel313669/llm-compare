import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { createTextures } from './textures.js';
import { optimizeStaticScene } from './toonMaterials.js';
import { buildSkyAndLighting } from './skyAndLighting.js';
import { buildDioramaBase } from './buildDioramaBase.js';
import { buildAtelier } from './buildAtelier.js';
import { buildAtelierInterior } from './buildAtelierInterior.js';
import { buildFlowerStall } from './buildFlowerStall.js';
import { buildDessertPond } from './buildDessertPond.js';
import { buildShrine } from './buildShrine.js';
import { buildCourtyard } from './buildCourtyard.js';
import { buildFoliage } from './buildFoliage.js';
import { buildCreatures } from './buildCreatures.js';
import { createAnimationEngine } from './animations.js';
import { VIEWPOINTS, createViewpointController } from './viewpoints.js';
import { attachVideoExport } from './videoExport.js';

/**
 * Main entry for 「秋日神社旁的观星画室」 (Three.js Cel-Shaded Miniature Diorama).
 */
function init() {
  const container = document.getElementById('canvas-root');

  // 1. Renderer configured for crisp anime cel-shading up to 3840x2160
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Reliable capture for headless video export
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  container.appendChild(renderer.domElement);

  // 2. Scene & Perspective Camera (strictly PerspectiveCamera per spec)
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x98c9ef);
  scene.fog = new THREE.FogExp2(0xd8e8f5, 0.0036);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.15, 220);

  // 3. OrbitControls (mouse drag, rotate & zoom)
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.enablePan = true;
  controls.panSpeed = 0.72;
  controls.rotateSpeed = 0.75;
  controls.zoomSpeed = 0.85;
  controls.screenSpacePanning = true;

  // 4. Generate Procedural Canvas2D Textures & Assemble Every World Layer
  const textures = createTextures();
  const sky = buildSkyAndLighting(scene, textures);
  buildDioramaBase(scene, textures);
  const atelier = buildAtelier(scene, textures);
  const interior = buildAtelierInterior(scene, textures);
  const flowerStall = buildFlowerStall(scene, textures);
  const pond = buildDessertPond(scene, textures);
  const shrine = buildShrine(scene, textures);
  const courtyard = buildCourtyard(scene, textures);
  const foliage = buildFoliage(scene, textures);

  const creatures = buildCreatures(scene, textures, {
    catCushionPos: interior.catCushionPos,
    inariFoxSpot: shrine.inariFoxSpot,
    chozuyaDrinkSpot: shrine.chozuyaDrinkSpot,
    toriiPerchSpot: shrine.toriiPerchSpot,
    limePadsWorld: pond.limePadsWorld,
    goldfishJarPos: courtyard.goldfishJarPos,
    shishiPerchPos: courtyard.shishiPerchPos,
  });

  // Collect every animated Object3D so static batching never touches any moving mesh
  const dynamicNodes = [
    creatures.root,
    interior.ceilingFan,
    interior.pendulumPivot,
    interior.solarMobile,
    interior.flipPagePivot,
    courtyard.shishiPivot,
    ...interior.orreryRings.map((r) => r.group),
    ...interior.miniPlanets.map((m) => m.mesh),
    ...interior.studioLanterns,
    ...interior.flutterSketches.map((s) => s.mesh),
    ...atelier.hangingEaveItems.map((h) => h.group),
    ...flowerStall.swayBouquets.map((b) => b.group),
    ...flowerStall.driedBundles.map((d) => d.group),
    ...pond.floatingFruits.map((f) => f.mesh),
    ...shrine.swayingPaperLanterns.map((p) => p.group),
    ...shrine.swayingShide.map((s) => s.group),
    ...shrine.swayingEma.map((e) => e.group),
    ...shrine.swayingOmikuji.map((o) => o.mesh),
    ...shrine.swayingFlags.map((f) => f.mesh),
    ...courtyard.pinwheels.map((p) => p.pivot),
    ...foliage.swayingCanopies.map((c) => c.group),
    ...foliage.swayingPampas.map((p) => p.pivot),
    ...sky.clouds.map((c) => c.mesh),
    scene.getObjectByName('skyDome'),
  ];
  optimizeStaticScene(scene, dynamicNodes);

  // 5. Deterministic Animation Engine
  const animationEngine = createAnimationEngine(scene, textures, {
    sky,
    atelier,
    interior,
    flowerStall,
    pond,
    shrine,
    courtyard,
    foliage,
    creatures,
  });

  // 6. Populate Compact Viewpoint Switcher UI & Bind Smooth Camera Transitions
  const vpListEl = document.getElementById('vp-list');
  const vpLabelEl = document.getElementById('vp-current-label');
  const vpBadgeEl = document.getElementById('vp-index-badge');
  const vpPanelEl = document.getElementById('vp-panel');
  const vpPrevBtn = document.getElementById('vp-prev');
  const vpNextBtn = document.getElementById('vp-next');
  const vpTriggerBtn = document.getElementById('vp-trigger');

  const itemButtons = [];
  VIEWPOINTS.forEach((vp, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vp-item';
    btn.dataset.index = String(idx);
    btn.innerHTML = `<span class="vp-item-num">${String(idx + 1).padStart(2, '0')}</span><span class="vp-item-name">${vp.name}</span>`;
    vpListEl.appendChild(btn);
    itemButtons.push(btn);
  });

  const viewpointCtrl = createViewpointController(camera, controls, {
    labelEl: vpLabelEl,
    badgeEl: vpBadgeEl,
    items: itemButtons,
  });

  // Start immediately on Panorama (全景)
  viewpointCtrl.goTo(0, true);

  // Manual fallback toggle if native Popover API is unavailable
  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  if (!supportsPopover && vpTriggerBtn && vpPanelEl) {
    vpTriggerBtn.addEventListener('click', () => {
      vpPanelEl.classList.toggle(':popover-open');
    });
  }

  const closePopover = () => {
    if (!vpPanelEl) return;
    if (supportsPopover) {
      try {
        if (vpPanelEl.matches(':popover-open')) vpPanelEl.hidePopover();
      } catch {
        // Safe no-op
      }
    } else {
      vpPanelEl.classList.remove(':popover-open');
    }
  };

  itemButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      viewpointCtrl.goTo(idx, false);
      closePopover();
    });
  });

  vpPrevBtn?.addEventListener('click', () => viewpointCtrl.prev());
  vpNextBtn?.addEventListener('click', () => viewpointCtrl.next());

  // User camera drag cancels active viewpoint glide immediately
  controls.addEventListener('start', () => viewpointCtrl.cancelTransition());

  // Keyboard shortcuts: Left/Right or [ / ] to step, 1-9/0 for direct viewpoints, V to toggle list
  window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('export-mode')) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.key === 'ArrowRight' || e.key === ']') {
      viewpointCtrl.next();
    } else if (e.key === 'ArrowLeft' || e.key === '[') {
      viewpointCtrl.prev();
    } else if (e.key >= '1' && e.key <= '9') {
      viewpointCtrl.goTo(Number(e.key) - 1, false);
    } else if (e.key === '0') {
      viewpointCtrl.goTo(9, false);
    } else if (e.key.toLowerCase() === 'v' && vpPanelEl) {
      if (supportsPopover) {
        try {
          vpPanelEl.togglePopover();
        } catch {
          // Ignore
        }
      } else {
        vpPanelEl.classList.toggle(':popover-open');
      }
    }
  });

  // 7. Attach `window.videoExport` deterministic capture interface
  let isExportMode = false;
  attachVideoExport({
    camera,
    controls,
    renderer,
    scene,
    animationEngine,
    viewpointCtrl,
    onModeChange: (flag) => {
      isExportMode = flag;
    },
  });

  // 8. Responsive Resize (supports arbitrary caller window sizes up to 3840x2160)
  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    sky.dustMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
  }
  window.addEventListener('resize', handleResize);

  // 9. Main Interactive Render Loop (paused cleanly during deterministic videoExport)
  let simTime = 0;
  let lastNow = performance.now();
  let frameCounter = 0;

  // Render initial frame synchronously so first paint is never blank
  animationEngine.update(0, camera.position);
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);

  function animate(now) {
    const dt = Math.max(0, Math.min((now - lastNow) * 0.001, 0.05));
    lastNow = now;

    if (!isExportMode) {
      simTime += dt;
      frameCounter++;
      if (frameCounter % 12 === 0) renderer.shadowMap.needsUpdate = true;
      viewpointCtrl.tick(dt);
      controls.update();
      animationEngine.update(simTime, camera.position);
      renderer.render(scene, camera);
    }

    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}

init();
