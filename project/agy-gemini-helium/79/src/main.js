// Main orchestrator for Clear Sky Water Park (晴空水上乐园).
// Pure native WebGL2 ES modules, zero build step, zero external CDNs.

import { mulberry32 } from './math.js';
import { VoxelMesh } from './voxel.js';
import { createSignBatch, updateCountdownCanvas, updateRankBoardCanvas } from './textures.js';
import { buildEnvironment } from './world/environment.js';
import { buildEntrancePlaza } from './world/entrance.js';
import { buildPoolsAndRiver, WaterSurfaceMesh } from './world/pools.js';
import { buildSlidesAndMountain } from './world/slides.js';
import { buildKidsAndDining } from './world/kids_dining.js';
import { evaluateEvents } from './anim/events.js';
import { createRideSimulator } from './anim/rides.js';
import { createParticleSystem } from './anim/particles.js';
import { WaterParkRenderer, LIGHTING_PRESETS } from './render/renderer.js';
import { VIEWPOINTS, OrbitCameraController } from './camera/viewpoints.js';
import { TOUR_DURATION, evaluateTourCamera } from './camera/tour.js';

const canvas = document.getElementById('scene-canvas');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingStatus = document.getElementById('loading-status');
const loadingBar = document.getElementById('loading-bar');
const hudRoot = document.getElementById('hud-root');
const fallbackMsg = document.getElementById('fallback-msg');

const vpToggleBtn = document.getElementById('vp-toggle-btn');
const vpDrawer = document.getElementById('vp-drawer');
const vpGrid = document.getElementById('vp-grid');
const quickPills = document.getElementById('quick-pills');
const currentVpLabel = document.getElementById('current-vp-label');
const brandBtn = document.getElementById('hud-brand-btn');
const prevBtn = document.getElementById('vp-prev-btn');
const nextBtn = document.getElementById('vp-next-btn');
const timeBtn = document.getElementById('time-btn');
const pauseBtn = document.getElementById('pause-btn');
const pauseIcon = document.getElementById('pause-icon');

function setProgress(pct, msg) {
  if (loadingBar) loadingBar.style.width = `${pct}%`;
  if (loadingStatus && msg) loadingStatus.textContent = msg;
}

function buildSignageUI(onPick) {
  vpGrid.innerHTML = '';
  quickPills.innerHTML = '';
  VIEWPOINTS.forEach((vp, i) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'vp-item' + (i === 0 ? ' is-active' : '');
    item.dataset.vpIndex = String(i);
    item.setAttribute('role', 'listitem');
    item.innerHTML = `<span class="vp-num">${vp.code}</span><span class="vp-name">${vp.name}</span>`;
    item.addEventListener('click', () => {
      onPick(i);
      vpDrawer.hidden = true;
      vpToggleBtn.setAttribute('aria-expanded', 'false');
    });
    vpGrid.appendChild(item);

    if (vp.quick) {
      const qp = document.createElement('button');
      qp.type = 'button';
      qp.className = 'quick-pill' + (i === 0 ? ' is-active' : '');
      qp.dataset.vpIndex = String(i);
      qp.innerHTML = `<span class="dot" style="background:${vp.dot}"></span><span>${vp.name}</span>`;
      qp.addEventListener('click', () => onPick(i));
      quickPills.appendChild(qp);
    }
  });
}

function syncActiveVP(idx, vp) {
  currentVpLabel.textContent = `${vp.code} ${vp.name}`;
  vpGrid.querySelectorAll('.vp-item').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.vpIndex) === idx);
  });
  quickPills.querySelectorAll('.quick-pill').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.vpIndex) === idx);
  });
}

async function boot() {
  let renderer;
  try {
    renderer = new WaterParkRenderer(canvas);
  } catch (err) {
    console.error(err);
    loadingOverlay.classList.add('is-hidden');
    fallbackMsg.hidden = false;
    return;
  }

  // Build world meshes cleanly on seeded RNG
  const rng = mulberry32(2026079);
  const opaqueMesh = new VoxelMesh(120000);
  const glassMesh = new VoxelMesh(24000);
  const waterMesh = new WaterSurfaceMesh();
  const signBatch = createSignBatch();

  setProgress(22, '正在生成海湾环境、椰林与远景城市…');
  await new Promise((r) => requestAnimationFrame(r));
  buildEnvironment(opaqueMesh, rng);

  setProgress(42, '正在搭建入口大门、广场喷泉与服务楼…');
  buildEntrancePlaza(opaqueMesh, signBatch, rng, waterMesh);

  setProgress(60, '正在建造超级造浪池、漂流河与温泉池…');
  const poolsData = buildPoolsAndRiver(opaqueMesh, waterMesh, signBatch, rng);

  setProgress(78, '正在构建晴空塔、滑道山与 14+ 条彩色滑道…');
  const slidesData = buildSlidesAndMountain(opaqueMesh, glassMesh, waterMesh, signBatch, rng);

  setProgress(90, '正在布置戏水城堡、大水桶与美食街…');
  const kidsData = buildKidsAndDining(opaqueMesh, waterMesh, signBatch, rng);

  // Merge castle dynamic mounts cleanly for ride simulator
  const simWorldData = { ...poolsData, bucketPivot: kidsData.bucketPivot, wheelPos: kidsData.wheelPos };
  const updateRides = createRideSimulator(simWorldData, slidesData);
  const updateParticles = createParticleSystem(poolsData, slidesData, kidsData);

  // Upload static GPU buffers
  renderer.uploadWorld(opaqueMesh.trim(), glassMesh.trim(), waterMesh.toFloat32(), signBatch.items);

  const resizeToDisplay = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.min(3840, Math.round((window.innerWidth || 1280) * dpr));
    const h = Math.min(2160, Math.round((window.innerHeight || 720) * dpr));
    renderer.resize(w, h);
  };
  resizeToDisplay();
  window.addEventListener('resize', resizeToDisplay);

  const cam = new OrbitCameraController(canvas, syncActiveVP);
  buildSignageUI((idx) => cam.select(idx));

  let paused = false;
  let simTime = 0.0;
  let lastPerf = performance.now();
  let lastCountdownStr = '';
  let lastRankStr = '';
  let exportState = null; // { fps, frames }

  const drawFrameAt = (t, camPose) => {
    const ev = evaluateEvents(t);

    // Refresh dynamic Wave Countdown LED & Rainbow Rank Board only when display text changes
    const cdKey = ev.waveActive ? 'WAVE' : String(Math.ceil(ev.waveCountdown));
    if (cdKey !== lastCountdownStr && renderer.dynamicSigns.waveCountdown) {
      lastCountdownStr = cdKey;
      updateCountdownCanvas(renderer.dynamicSigns.waveCountdown.canvas, ev.waveCountdown, ev.waveActive);
      renderer.refreshDynamicSign('waveCountdown');
    }
    const rkKey = `${ev.raceActive ? 1 : 0}:${ev.raceRanks.join(',')}`;
    if (rkKey !== lastRankStr && renderer.dynamicSigns.rankBoard) {
      lastRankStr = rkKey;
      updateRankBoardCanvas(renderer.dynamicSigns.rankBoard.canvas, ev.raceRanks, ev.raceActive);
      renderer.refreshDynamicSign('rankBoard');
    }

    const rides = updateRides(t, ev);
    const particles = updateParticles(t, ev);
    renderer.render(camPose.eye, camPose.target, camPose.fov, t, ev, rides, particles);
  };

  // Wire HUD interactions
  vpToggleBtn.addEventListener('click', () => {
    const open = vpDrawer.hidden;
    vpDrawer.hidden = !open;
    vpToggleBtn.setAttribute('aria-expanded', String(open));
  });
  brandBtn.addEventListener('click', () => cam.select(0));
  prevBtn.addEventListener('click', () => cam.select(cam.index - 1));
  nextBtn.addEventListener('click', () => cam.select(cam.index + 1));

  timeBtn.addEventListener('click', () => {
    renderer.presetIdx = (renderer.presetIdx + 1) % LIGHTING_PRESETS.length;
    timeBtn.title = `光照氛围：${LIGHTING_PRESETS[renderer.presetIdx].name} (T)`;
    renderer.shadowDirty = true;
  });

  const setPaused = (val) => {
    paused = val;
    pauseBtn.setAttribute('aria-pressed', String(paused));
    pauseIcon.innerHTML = paused
      ? '<path d="M8 5l11 7-11 7V5z" fill="currentColor"/>'
      : '<rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor"/>';
  };
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  window.addEventListener('keydown', (e) => {
    if (exportState) return;
    if (e.key === 'ArrowRight' || e.key === ']') cam.select(cam.index + 1);
    else if (e.key === 'ArrowLeft' || e.key === '[') cam.select(cam.index - 1);
    else if (e.key === 'r' || e.key === 'R' || e.key === '1') cam.select(0);
    else if (e.key === 'm' || e.key === 'M') vpToggleBtn.click();
    else if (e.key === 't' || e.key === 'T') timeBtn.click();
    else if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
    else if (e.key === 'Escape' && !vpDrawer.hidden) {
      vpDrawer.hidden = true;
      vpToggleBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Expose exact required videoExport API (docs/plan.md Section 17.3)
  window.videoExport = {
    runs: ['tour'],
    async begin(name = 'tour', { fps = 60 } = {}) {
      if (name !== 'tour') throw new Error(`Unknown export run: ${name}`);
      const frames = Math.round(TOUR_DURATION * fps);
      exportState = { fps, frames, prevPaused: paused };
      hudRoot.classList.add('is-exporting');
      vpDrawer.hidden = true;
      resizeToDisplay();
      return { frames };
    },
    async frame(i) {
      if (!exportState) throw new Error('videoExport.begin() not called');
      const t = i / exportState.fps;
      simTime = t;
      drawFrameAt(t, evaluateTourCamera(t));
      // Guarantee GPU finishes drawing before returning
      renderer.gl.finish();
    },
    end() {
      if (!exportState) return;
      paused = exportState.prevPaused;
      exportState = null;
      hudRoot.classList.remove('is-exporting');
      lastPerf = performance.now();
    },
  };

  // Expose clean debug stats helper for verification
  window.__waterParkInfo = {
    opaqueVerts: opaqueMesh.count,
    glassVerts: glassMesh.count,
    waterVerts: renderer.waterVertCount,
    viewpoints: VIEWPOINTS.length,
    getPreset: () => LIGHTING_PRESETS[renderer.presetIdx].name,
    isPaused: () => paused,
    getViewpoint: () => VIEWPOINTS[cam.index].name,
    selectViewpoint: (i, instant = true) => cam.select(i, instant),
    setTime: (t) => { simTime = t; },
  };

  // Render initial frame before revealing scene
  setProgress(100, '准备就绪，欢迎光临！');
  drawFrameAt(simTime, cam.update(0));
  loadingOverlay.classList.add('is-hidden');

  const tick = (now) => {
    const dt = Math.min(0.08, Math.max(0.001, (now - lastPerf) * 0.001));
    lastPerf = now;
    if (!exportState) {
      if (!paused) simTime += dt;
      drawFrameAt(simTime, cam.update(dt));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

boot();
