// Entry bootstrap for 天穹圣城 (Sky Citadel) — pure native WebGL2 multi-file app

import { MOODS, VIEWPOINTS } from './config.js';
import { m4, TAU } from './math.js';
import { Renderer } from './renderer.js';
import { CameraController } from './camera.js';
import { buildTerrain } from './world-terrain.js';
import { buildCity } from './world-city.js';
import { buildCathedral } from './world-cathedral.js';
import { buildSatellites } from './world-satellites.js';
import { buildBridges } from './world-bridges.js';
import { buildAtmosphere } from './world-atmosphere.js';
import { TOUR_DURATION, evaluateTourCamera, evaluateEvents } from './tour.js';

function showError(msg) {
  const banner = document.getElementById('error-banner');
  const veil = document.getElementById('loading-veil');
  if (veil) veil.classList.add('is-hidden');
  if (banner) {
    banner.textContent = msg;
    banner.hidden = false;
  }
}

function initApp() {
  const canvas = document.getElementById('gl-canvas');
  let renderer;
  try {
    renderer = new Renderer(canvas);
  } catch (err) {
    showError(err.message || String(err));
    return;
  }

  // Build modular 3D world geometry once
  const terrain = buildTerrain();
  const city = buildCity();
  const cathedral = buildCathedral();
  const sats = buildSatellites();
  const bridges = buildBridges();
  const atmos = buildAtmosphere(bridges.aqueductWater, city.smokePositions);

  // Upload static & dynamic GPU meshes
  const opaqueMeshes = [
    renderer.uploadMesh(terrain.staticMesh),
    renderer.uploadMesh(city.staticMesh),
    renderer.uploadMesh(cathedral.staticMesh),
    renderer.uploadMesh(sats.staticMesh),
    renderer.uploadMesh(bridges.staticMesh),
  ];

  // Dynamic objects animated every frame by updating model matrices
  const orbItem = renderer.uploadMesh(cathedral.orbMesh, { castShadow: false });
  opaqueMeshes.push(orbItem);

  const ringItems = cathedral.orbRings.map((r) => {
    const it = renderer.uploadMesh(r.built, { castShadow: false });
    opaqueMeshes.push(it);
    return { item: it, spec: r };
  });

  const shardItems = terrain.shards.map((s) => {
    const it = renderer.uploadMesh(s.built, { castShadow: false });
    opaqueMeshes.push(it);
    return { item: it, spec: s };
  });

  const airshipItem = renderer.uploadMesh(sats.airship.mesh);
  const propItem = renderer.uploadMesh(sats.airship.propMesh, { castShadow: false });
  const craneJibItem = renderer.uploadMesh(sats.crane.jibMesh);
  const craneCrateItem = renderer.uploadMesh(sats.crane.crateMesh);
  const bellItem = renderer.uploadMesh(sats.bellTower.bellMesh);
  const wheelItem = renderer.uploadMesh(sats.waterwheel.wheelMesh);
  opaqueMeshes.push(airshipItem, propItem, craneJibItem, craneCrateItem, bellItem, wheelItem);

  const birdItems = atmos.birds.map((b) => {
    const it = renderer.uploadMesh(atmos.birdMesh, { castShadow: false });
    opaqueMeshes.push(it);
    return { item: it, spec: b };
  });

  const scene = {
    opaqueMeshes,
    cloudSea: renderer.uploadCloudSea(atmos.cloudSea.verts, atmos.cloudSea.idx),
    waterMesh: renderer.uploadWaterMesh(atmos.water.verts, atmos.water.idx),
    puffInstances: renderer.uploadPuffInstances(atmos.puffs.data, atmos.puffs.count),
    godRays: renderer.uploadRayMesh(atmos.godRays.verts, atmos.godRays.idx),
    beaconBeam: renderer.uploadRayMesh(atmos.beaconBeam.verts, atmos.beaconBeam.idx),
  };

  // Camera & state
  const cam = new CameraController(canvas, VIEWPOINTS[0]);
  let currentVpIdx = 0;
  let currentMoodIdx = 0;
  let simTime = 0;
  let lastWall = performance.now();
  let tourPlaying = false;
  let tourTime = 0;
  let exportMode = false;

  // Reusable temp matrices
  const tmpM = m4.create();

  function updateDynamicTransforms(t) {
    const ev = evaluateEvents(t);

    // Floating Crystal Orb gently bobs & turns
    const oc = cathedral.orbCenter;
    m4.fromTRS(orbItem.model, oc[0], oc[1] + Math.sin(t * 1.15) * 0.28, oc[2], 0, t * 0.22, 0);

    // 3 Interlocking Golden Chain-Link Rings counter-rotate on distinct tilts
    for (const r of ringItems) {
      m4.fromTRS(
        r.item.model,
        oc[0], oc[1] + Math.sin(t * 1.15) * 0.16, oc[2],
        r.spec.tiltX + Math.sin(t * r.spec.speedX) * 0.18,
        t * r.spec.speedY,
        r.spec.tiltZ
      );
    }

    // Floating rock shards gently bob and turn
    for (const s of shardItems) {
      const bp = s.spec.basePos;
      m4.fromTRS(
        s.item.model,
        bp[0], bp[1] + Math.sin(t * s.spec.bobSpeed + s.spec.phase) * s.spec.bobAmp, bp[2],
        s.spec.tilt, t * s.spec.rotSpeed + s.spec.phase, s.spec.tilt * 0.5
      );
    }

    // Moored Airship gently sways on wind & propeller slowly idles
    const ap = sats.airship.pos;
    const swayY = Math.sin(t * 0.72) * 0.65;
    const roll = Math.sin(t * 0.55) * 0.045;
    const pitch = Math.cos(t * 0.48) * 0.035;
    const yaw = sats.airship.yaw + Math.sin(t * 0.36) * 0.06;
    m4.fromTRS(airshipItem.model, ap[0], ap[1] + swayY, ap[2], pitch, yaw, roll);
    // Propeller anchored behind gondola
    m4.fromTRS(tmpM, 0, -2.0, -2.7, 0, 0, t * 8.5);
    m4.multiply(propItem.model, airshipItem.model, tmpM);

    // Airship Port crane jib & hoisting crate
    const cp = sats.crane.pivot;
    m4.fromTRS(craneJibItem.model, cp[0], cp[1], cp[2], 0, ev.craneYaw, 0);
    const tipX = cp[0] + Math.cos(ev.craneYaw) * 6.4;
    const tipZ = cp[2] - Math.sin(ev.craneYaw) * 6.4;
    m4.fromTRS(craneCrateItem.model, tipX, cp[1] + 1.6 - ev.craneDrop, tipZ, 0, t * 0.2, Math.sin(t * 1.4) * 0.04);

    // Bell Tower swinging bell (triggered periodically!)
    const bp = sats.bellTower.pivot;
    m4.fromTRS(bellItem.model, bp[0], bp[1], bp[2], ev.bellAngle, 0, 0);

    // Waterwheel continuous rotation
    const wp = sats.waterwheel.pos;
    m4.fromTRS(wheelItem.model, wp[0], wp[1], wp[2], 0, Math.PI * 0.5, -t * 0.58);

    // Lighthouse volumetric searchlight beam sweeping slowly across clouds
    const bo = sats.beaconOrigin;
    m4.fromTRS(scene.beaconBeam.model, bo[0], bo[1], bo[2], 0.08, t * 0.38, 0);

    // Soaring birds (Bell Tower flock scatters higher when bell tolls!)
    for (const b of birdItems) {
      const sp = b.spec;
      const panicLift = sp.flock === 'belltower' ? ev.birdPanic * 12.0 : 0;
      const panicR = sp.flock === 'belltower' ? ev.birdPanic * 8.0 : 0;
      const ang = t * sp.speed + sp.phase;
      const rad = sp.radius + panicR;
      const bx = sp.center[0] + Math.cos(ang) * rad;
      const bz = sp.center[2] + Math.sin(ang) * rad;
      const by = sp.center[1] + panicLift + Math.sin(ang * 2.0 + sp.phase) * 1.6;
      const heading = -ang;
      const bank = Math.sin(t * 3.8 + sp.phase * 4.0) * 0.14;
      m4.fromTRS(b.item.model, bx, by, bz, bank, heading, 0.22, sp.scale, sp.scale, sp.scale);
    }

    return ev;
  }

  function resize() {
    const dpr = exportMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    renderer.resize(w, h);
    cam.setAspect(w, h);
  }

  function renderFrame(t) {
    const ev = updateDynamicTransforms(t);
    renderer.render(scene, cam, MOODS[currentMoodIdx], {
      time: t,
      gustStrength: ev.gustStrength,
      gustCenter: ev.gustCenter,
    });
  }

  // UI wiring
  const uiRoot = document.getElementById('ui-root');
  const btnPrev = document.getElementById('btn-prev');
  const btnNext = document.getElementById('btn-next');
  const btnToggle = document.getElementById('btn-toggle');
  const btnTour = document.getElementById('btn-tour');
  const drawer = document.getElementById('vp-drawer');
  const vpGrid = document.getElementById('vp-grid');
  const vpLabel = document.getElementById('vp-current-label');
  const vpCounter = document.getElementById('vp-counter');
  const moodBar = document.getElementById('mood-bar');

  function syncUi() {
    const vp = VIEWPOINTS[currentVpIdx];
    vpLabel.textContent = tourPlaying ? '巡游预览' : vp.name;
    vpCounter.textContent = `${String(currentVpIdx + 1).padStart(2, '0')}/${VIEWPOINTS.length}`;
    btnTour.classList.toggle('is-active', tourPlaying);
    for (const el of vpGrid.querySelectorAll('.vp-item')) {
      el.classList.toggle('is-active', Number(el.dataset.idx) === currentVpIdx && !tourPlaying);
    }
    for (const el of moodBar.querySelectorAll('.mood-chip')) {
      el.classList.toggle('is-active', Number(el.dataset.idx) === currentMoodIdx);
    }
  }

  function selectViewpoint(idx, instant = false) {
    currentVpIdx = ((idx % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    tourPlaying = false;
    if (instant) cam.jumpToViewpoint(VIEWPOINTS[currentVpIdx]);
    else cam.flyToViewpoint(VIEWPOINTS[currentVpIdx], 1.2);
    syncUi();
  }

  function setDrawerOpen(open) {
    drawer.hidden = !open;
    btnToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  VIEWPOINTS.forEach((vp, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vp-item';
    btn.dataset.idx = String(i);
    btn.innerHTML = `<span class="vp-item-num">${String(i + 1).padStart(2, '0')}</span><span class="vp-item-name">${vp.name}</span>`;
    btn.addEventListener('click', () => {
      selectViewpoint(i);
      setDrawerOpen(false);
    });
    vpGrid.appendChild(btn);
  });

  MOODS.forEach((m, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mood-chip';
    btn.dataset.idx = String(i);
    btn.textContent = m.name;
    btn.addEventListener('click', () => {
      currentMoodIdx = i;
      syncUi();
    });
    moodBar.appendChild(btn);
  });

  btnToggle.addEventListener('click', () => setDrawerOpen(drawer.hidden));
  btnPrev.addEventListener('click', () => selectViewpoint(currentVpIdx - 1));
  btnNext.addEventListener('click', () => selectViewpoint(currentVpIdx + 1));
  btnTour.addEventListener('click', () => {
    tourPlaying = !tourPlaying;
    tourTime = 0;
    setDrawerOpen(false);
    syncUi();
  });

  document.addEventListener('pointerdown', (e) => {
    if (!drawer.hidden && !uiRoot.contains(e.target)) {
      setDrawerOpen(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (exportMode) return;
    if (e.key === 'ArrowRight' || e.key === ']') selectViewpoint(currentVpIdx + 1);
    else if (e.key === 'ArrowLeft' || e.key === '[') selectViewpoint(currentVpIdx - 1);
    else if (e.key === 'v' || e.key === 'V') setDrawerOpen(drawer.hidden);
    else if (e.key === 't' || e.key === 'T') {
      tourPlaying = !tourPlaying;
      tourTime = 0;
      syncUi();
    } else if (e.key === 'Escape' && !drawer.hidden) setDrawerOpen(false);
    else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < VIEWPOINTS.length) selectViewpoint(idx);
    }
  });

  window.addEventListener('resize', resize);

  // Stop live preview tour if user manually drags/zooms
  canvas.addEventListener('pointerdown', () => {
    if (tourPlaying && !exportMode) {
      tourPlaying = false;
      syncUi();
    }
  });

  // Expose deterministic video export API (§14.3)
  let exportFps = 60;
  window.videoExport = {
    runs: ['tour'],
    async begin(runName = 'tour', { fps = 60 } = {}) {
      if (runName !== 'tour') {
        throw new Error(`Unsupported export run: ${runName}`);
      }
      exportMode = true;
      exportFps = fps;
      tourPlaying = false;
      setDrawerOpen(false);
      uiRoot.classList.add('is-exporting');
      resize();
      const totalFrames = Math.round(TOUR_DURATION * exportFps);
      const tc = evaluateTourCamera(0);
      cam.setDirect(tc.eye, tc.target, tc.fov);
      renderFrame(0);
      return { frames: totalFrames };
    },
    async frame(i) {
      const t = i / exportFps;
      const tc = evaluateTourCamera(t);
      cam.setDirect(tc.eye, tc.target, tc.fov);
      renderFrame(t);
      renderer.gl.finish();
    },
    end() {
      exportMode = false;
      uiRoot.classList.remove('is-exporting');
      resize();
      selectViewpoint(0, true);
    },
  };

  // Initial sizing, first frame & reveal
  syncUi();
  resize();
  renderFrame(0);

  const veil = document.getElementById('loading-veil');
  requestAnimationFrame(() => {
    if (veil) veil.classList.add('is-hidden');
  });

  // Main render loop
  function tick(now) {
    const rawDt = Math.max(0.0, (now - lastWall) * 0.001);
    const dt = Math.min(0.05, rawDt);
    lastWall = now;
    if (!exportMode) {
      simTime += dt;
      if (tourPlaying) {
        tourTime += dt;
        if (tourTime >= TOUR_DURATION) {
          tourPlaying = false;
          selectViewpoint(0, true);
        } else {
          const tc = evaluateTourCamera(tourTime);
          cam.setDirect(tc.eye, tc.target, tc.fov);
        }
      } else {
        cam.update(Math.min(0.25, rawDt));
      }
      renderFrame(simTime);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  void TAU;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
