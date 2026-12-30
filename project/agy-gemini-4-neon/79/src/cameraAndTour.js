import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, lerp, smoothstep } from './palette.js';
import { getParkGroundHeight } from './terrainAndPools.js';

/**
 * 17 Curated Viewpoints (§16) — All PerspectiveCamera, tailored bounds & safe orbit centers.
 */
export const VIEWPOINTS = [
  {
    id: 'panorama',
    code: 'V01',
    name: '全景',
    zone: '全园总览',
    badgeColor: '#1ea7f5',
    pos: [152, 98, 174],
    target: [0, 10, -14],
    fov: 45,
    minDist: 45,
    maxDist: 360,
    maxPolar: 1.42,
  },
  {
    id: 'entrance',
    code: 'V02',
    name: '入口大门与广场',
    zone: '前中区',
    badgeColor: '#26b4ff',
    pos: [24, 18, 146],
    target: [0, 8, 92],
    fov: 46,
    minDist: 16,
    maxDist: 110,
    maxPolar: 1.46,
  },
  {
    id: 'wavepool',
    code: 'V03',
    name: '超级造浪池与沙滩',
    zone: '正中区',
    badgeColor: '#0e8ae6',
    pos: [44, 24, 58],
    target: [0, 2, -2],
    fov: 46,
    minDist: 18,
    maxDist: 130,
    maxPolar: 1.44,
  },
  {
    id: 'lazyriver',
    code: 'V04',
    name: '漂流河 · 瀑布与隧道',
    zone: '环园水系',
    badgeColor: '#22c2f7',
    pos: [4, 15, -18],
    target: [-10, 3, -43],
    fov: 46,
    minDist: 14,
    maxDist: 115,
    maxPolar: 1.44,
  },
  {
    id: 'skytower',
    code: 'V05',
    name: '晴空塔与滑道山',
    zone: '后中区',
    badgeColor: '#1ea7f5',
    pos: [52, 46, -8],
    target: [0, 24, -78],
    fov: 46,
    minDist: 28,
    maxDist: 170,
    maxPolar: 1.44,
  },
  {
    id: 'verticaldrop',
    code: 'V06',
    name: '垂直高速滑道与发射舱',
    zone: '晴空塔顶',
    badgeColor: '#16b8ff',
    pos: [24, 38, -42],
    target: [-3, 24, -75],
    fov: 45,
    minDist: 16,
    maxDist: 110,
    maxPolar: 1.45,
  },
  {
    id: 'loophelix',
    code: 'V07',
    name: '回环滑道与双螺旋管道',
    zone: '中央滑道',
    badgeColor: '#ff7da6',
    pos: [-4, 26, -24],
    target: [-5, 16, -68],
    fov: 46,
    minDist: 16,
    maxDist: 120,
    maxPolar: 1.44,
  },
  {
    id: 'rainbow',
    code: 'V08',
    name: '彩虹竞速滑道',
    zone: '中央东坡',
    badgeColor: '#a88bff',
    pos: [58, 22, -26],
    target: [37, 11, -67],
    fov: 46,
    minDist: 18,
    maxDist: 110,
    maxPolar: 1.44,
  },
  {
    id: 'extreme',
    code: 'V09',
    name: '极限滑道区 · 漏斗 / 巨碗 / U型滑板',
    zone: '后左区',
    badgeColor: '#ffc626',
    pos: [-64, 36, -12],
    target: [-92, 13, -68],
    fov: 47,
    minDist: 24,
    maxDist: 140,
    maxPolar: 1.44,
  },
  {
    id: 'family',
    code: 'V10',
    name: '家庭滑道区与家庭筏滑道',
    zone: '后右区',
    badgeColor: '#3ce0ad',
    pos: [108, 28, -22],
    target: [80, 11, -72],
    fov: 46,
    minDist: 20,
    maxDist: 130,
    maxPolar: 1.44,
  },
  {
    id: 'coaster',
    code: 'V11',
    name: '水上过山车',
    zone: '东翼跨河',
    badgeColor: '#ff9a4d',
    pos: [158, 28, 12],
    target: [116, 9, -34],
    fov: 46,
    minDist: 22,
    maxDist: 140,
    maxPolar: 1.44,
  },
  {
    id: 'surf',
    code: 'V12',
    name: '冲浪模拟器',
    zone: '中右区',
    badgeColor: '#26b4ff',
    pos: [114, 16, 48],
    target: [90, 3.5, 22],
    fov: 45,
    minDist: 14,
    maxDist: 90,
    maxPolar: 1.44,
  },
  {
    id: 'kids',
    code: 'V13',
    name: '儿童戏水城堡与大水桶',
    zone: '前左区',
    badgeColor: '#ff7da6',
    pos: [-66, 20, 122],
    target: [-100, 7.5, 87],
    fov: 46,
    minDist: 18,
    maxDist: 110,
    maxPolar: 1.44,
  },
  {
    id: 'activity',
    code: 'V14',
    name: '活动池与浮板跳跳',
    zone: '中左区',
    badgeColor: '#3ce0ad',
    pos: [-62, 18, 52],
    target: [-94, 2.5, 21],
    fov: 46,
    minDist: 16,
    maxDist: 100,
    maxPolar: 1.44,
  },
  {
    id: 'onsen',
    code: 'V15',
    name: '温泉休闲池与私人凉亭',
    zone: '中左后侧',
    badgeColor: '#1dbf92',
    pos: [-62, 17, 14],
    target: [-88, 2.5, -16],
    fov: 46,
    minDist: 16,
    maxDist: 100,
    maxPolar: 1.44,
  },
  {
    id: 'dining',
    code: 'V16',
    name: '餐饮街',
    zone: '前右区',
    badgeColor: '#ffb53d',
    pos: [134, 16, 62],
    target: [94, 5.5, 92],
    fov: 46,
    minDist: 16,
    maxDist: 105,
    maxPolar: 1.44,
  },
  {
    id: 'toweroverlook',
    code: 'V17',
    name: '塔顶俯瞰',
    zone: '45米制高点',
    badgeColor: '#1ea7f5',
    pos: [12, 54, -92],
    target: [0, 4, 18],
    fov: 50,
    minDist: 18,
    maxDist: 160,
    maxPolar: 1.48,
  },
];

/**
 * 14-Shot, 56.0s Cinematic Tour Choreography (§17.3):
 * - Always moving cleanly at cuts (no dead stops!), varied pacing & framing (wide/med/close)
 * - Synchronized precisely to the 60s Non-Overlapping Major Event Schedule!
 *   Shot 2 (5–9s): Plaza Fountain Show peak!
 *   Shot 4 (12.5–17.5s): Super Wave Pool waves rolling toward camera!
 *   Shot 8 (28.5–32.5s): Vertical Speed Drop countdown green + trapdoor open + plunge!
 *   Shot 10 (36–41s): 6-Lane Rainbow Mat Race launch -> finish ranking lights!
 *   Shot 13 (47.5–51.5s): Kids Castle Giant Tipping Bucket wobble + huge cascade dump!
 *   Shot 14 (51.5–56s): Clear Sky Tower overlook & cloud shadow hero finale gently settling!
 */
export const TOUR_DURATION = 56.0;

const TOUR_SHOTS = [
  { // 1. Wide aerial arrival from Bay over palms revealing entire park! (5.0s)
    start: 0.0, end: 5.0, fov: 46, ease: 'linear',
    posA: [215, 118, 225], posB: [132, 76, 154],
    tgtA: [0, 12, -24], tgtB: [0, 10, -10],
  },
  { // 2. Medium glide through Entrance Gate arch over live Musical Fountain Show! (4.0s)
    start: 5.0, end: 9.0, fov: 48, ease: 'gentleOut',
    posA: [0, 11.5, 134], posB: [0, 8.8, 74],
    tgtA: [0, 7.5, 86], tgtB: [0, 8.5, -24],
  },
  { // 3. Medium lateral tracking past Dining Street giant rooftop sculptures & terrace! (3.5s)
    start: 9.0, end: 12.5, fov: 45, ease: 'linear',
    posA: [128, 12.5, 76], posB: [66, 12.0, 68],
    tgtA: [106, 6.2, 100], tgtB: [76, 6.0, 96],
  },
  { // 4. Low forward skim over Super Wave Pool as live waves surge head-on! (5.0s)
    start: 12.5, end: 17.5, fov: 47, ease: 'linear',
    posA: [10, 6.5, 42], posB: [-8, 5.8, 2],
    tgtA: [0, 2.8, -14], tgtB: [0, 4.2, -26],
  },
  { // 5. Follow tubes along north Lazy River past Waterfall Curtain toward glowing Crystal Tunnel! (4.0s)
    start: 17.5, end: 21.5, fov: 46, ease: 'linear',
    posA: [36, 7.8, -28], posB: [-22, 6.2, -35],
    tgtA: [20, 2.5, -43], tgtB: [-42, 2.2, -42],
  },
  { // 6. Close-up steady tracking down the translucent windowed Double Helix tubes! (3.5s)
    start: 21.5, end: 25.0, fov: 44, ease: 'linear',
    posA: [-13, 30.0, -58], posB: [-18, 11.0, -56],
    tgtA: [-25.5, 24.5, -73], tgtB: [-25.5, 9.5, -72],
  },
  { // 7. Medium smooth arc around 360° transparent AquaLoop! (3.5s)
    start: 25.0, end: 28.5, fov: 45, ease: 'linear',
    posA: [30, 22.0, -48], posB: [8, 19.5, -45],
    tgtA: [14.5, 17.0, -65], tgtB: [15.5, 16.5, -65],
  },
  { // 8. Medium controlled vertical descent tracking Vertical Speed Drop capsule launch (28.8s)! (4.0s)
    start: 28.5, end: 32.5, fov: 45, ease: 'dropFollow',
    posA: [12, 43.5, -64], posB: [14, 7.5, -44],
    tgtA: [-3.2, 41.0, -79], tgtB: [-3.2, 3.0, -57],
  },
  { // 9. Medium sweeping side-arc across Extreme Zone (Tornado Funnel, Space Bowl, Boomerango)! (3.5s)
    start: 32.5, end: 36.0, fov: 46, ease: 'linear',
    posA: [-132, 24.0, -34], posB: [-58, 25.0, -32],
    tgtA: [-104, 12.0, -68], tgtB: [-74, 11.5, -66],
  },
  { // 10. Medium chase glide parallel to 6-Lane Rainbow Mat Race (starts live 36.0s -> finish lights)! (5.0s)
    start: 36.0, end: 41.0, fov: 46, ease: 'linear',
    posA: [56, 30.0, -72], posB: [54, 9.5, -41],
    tgtA: [37, 23.0, -79], tgtB: [37, 2.8, -54],
  },
  { // 11. Medium tracking pan along Water Coaster uphill blaster jets & Family Raft waterfall! (3.5s)
    start: 41.0, end: 44.5, fov: 46, ease: 'linear',
    posA: [152, 24.0, -64], posB: [146, 17.0, -12],
    tgtA: [118, 12.5, -62], tgtB: [112, 7.5, -20],
  },
  { // 12. Clean horizontal dolly from Activity Pool lily-pads to foaming Surf Simulator! (3.0s)
    start: 44.5, end: 47.5, fov: 45, ease: 'linear',
    posA: [-74, 15.0, 44], posB: [108, 13.5, 42],
    tgtA: [-92, 2.5, 22], tgtB: [90, 3.2, 22],
  },
  { // 13. Medium crane pull-back framing Kids Water Castle Giant Tipping Bucket dump (48.0–51.5s)! (4.0s)
    start: 47.5, end: 51.5, fov: 46, ease: 'linear',
    posA: [-84, 16.5, 108], posB: [-70, 21.0, 122],
    tgtA: [-100, 10.5, 87], tgtB: [-100, 6.5, 88],
  },
  { // 14. Majestic Clear Sky Tower summit overlook sweeping to composed sunny finale! (4.5s)
    start: 51.5, end: 56.0, fov: 48, ease: 'endSettle',
    posA: [-26, 56.0, -96], posB: [118, 84.0, 138],
    tgtA: [2, 16.0, -24], tgtB: [0, 14.0, -20],
  },
];

function evalTourPose(t, outPos, outTarget) {
  const ct = clamp(t, 0, TOUR_DURATION);
  let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  for (let i = 0; i < TOUR_SHOTS.length; i++) {
    if (ct <= TOUR_SHOTS[i].end || i === TOUR_SHOTS.length - 1) {
      shot = TOUR_SHOTS[i];
      break;
    }
  }
  const rawU = clamp((ct - shot.start) / Math.max(0.001, shot.end - shot.start), 0, 1);
  let u = rawU;
  if (shot.ease === 'gentleOut') {
    u = 1 - Math.pow(1 - rawU, 1.35);
  } else if (shot.ease === 'dropFollow') {
    // Hold smoothly on capsule during countdown (0..0.25), then smoothly accelerate downward with tube!
    u = rawU < 0.25 ? rawU * 0.16 : 0.04 + 0.96 * smoothstep(0.22, 1.0, rawU);
  } else if (shot.ease === 'endSettle') {
    // Sweeps grandly then eases gently to a stop at final frame!
    u = 1 - Math.pow(1 - rawU, 2.2);
  }

  outPos.set(
    lerp(shot.posA[0], shot.posB[0], u),
    lerp(shot.posA[1], shot.posB[1], u),
    lerp(shot.posA[2], shot.posB[2], u)
  );
  outTarget.set(
    lerp(shot.tgtA[0], shot.tgtB[0], u),
    lerp(shot.tgtA[1], shot.tgtB[1], u),
    lerp(shot.tgtA[2], shot.tgtB[2], u)
  );
  return shot.fov;
}

/**
 * Sets up PerspectiveCamera, OrbitControls with safe terrain clamping,
 * smooth viewpoint fly-to, signage-styled HUD switcher, and window.videoExport API.
 */
export function setupCameraAndTour(camera, domElement, renderFrameAtTime) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.95;
  controls.panSpeed = 0.8;
  controls.screenSpacePanning = false;
  controls.minPolarAngle = 0.14;

  let currentIdx = 0;
  let isExporting = false;

  // Smooth fly-to transition state
  const fly = {
    active: false,
    elapsed: 0,
    duration: 1.15,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTgt: new THREE.Vector3(),
    toTgt: new THREE.Vector3(),
    fromFov: 45,
    toFov: 45,
  };

  // Apply viewpoint immediately (no fly)
  function applyViewpointImmediate(idx) {
    const vp = VIEWPOINTS[idx];
    currentIdx = idx;
    camera.position.set(...vp.pos);
    controls.target.set(...vp.target);
    camera.fov = vp.fov;
    camera.updateProjectionMatrix();
    controls.minDistance = vp.minDist;
    controls.maxDistance = vp.maxDist;
    controls.maxPolarAngle = vp.maxPolar;
    controls.update();
    syncUI();
  }

  // Smooth cubic fly-to viewpoint
  function goToViewpoint(idx) {
    const wrapped = ((idx % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    const vp = VIEWPOINTS[wrapped];
    currentIdx = wrapped;

    fly.active = true;
    fly.elapsed = 0;
    fly.fromPos.copy(camera.position);
    fly.toPos.set(...vp.pos);
    fly.fromTgt.copy(controls.target);
    fly.toTgt.set(...vp.target);
    fly.fromFov = camera.fov;
    fly.toFov = vp.fov;

    controls.minDistance = vp.minDist;
    controls.maxDistance = vp.maxDist;
    controls.maxPolarAngle = vp.maxPolar;
    syncUI();
  }

  // Cancel automatic fly-to the instant the user starts dragging or zooming
  controls.addEventListener('start', () => {
    fly.active = false;
  });

  // Safe terrain & boundary collision clamping so camera NEVER clips inside ground/mountain/buildings!
  function clampCameraSafety() {
    // Keep target inside park footprint
    controls.target.x = clamp(controls.target.x, -165, 165);
    controls.target.z = clamp(controls.target.z, -118, 125);
    controls.target.y = clamp(controls.target.y, 0.5, 58);

    // Keep camera safely above ground / mountain / deck elevation
    const groundY = getParkGroundHeight(camera.position.x, camera.position.z);
    const minY = Math.max(2.2, groundY + 2.4);
    if (camera.position.y < minY) {
      camera.position.y = minY;
    }
  }

  function update(dt) {
    if (isExporting) return;
    if (fly.active) {
      fly.elapsed += dt;
      const u = clamp(fly.elapsed / fly.duration, 0, 1);
      // Smooth cubic ease-in-out
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      camera.position.lerpVectors(fly.fromPos, fly.toPos, e);
      controls.target.lerpVectors(fly.fromTgt, fly.toTgt, e);
      const nextFov = lerp(fly.fromFov, fly.toFov, e);
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      if (u >= 1.0) fly.active = false;
    }
    controls.update();
    clampCameraSafety();
  }

  // =========================================================================
  // COMPACT PARK-SIGNAGE VIEWPOINT SWITCHER UI (Native Popover + Fallback)
  // =========================================================================
  const codeEl = document.getElementById('vp-code');
  const labelEl = document.getElementById('vp-label');
  const prevBtn = document.getElementById('vp-prev');
  const nextBtn = document.getElementById('vp-next');
  const triggerBtn = document.getElementById('vp-trigger');
  const drawerEl = document.getElementById('vp-drawer');
  const listEl = document.getElementById('vp-list');

  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  const itemButtons = [];

  if (listEl) {
    VIEWPOINTS.forEach((vp, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vp-item';
      btn.role = 'option';
      btn.dataset.index = String(idx);
      btn.innerHTML =
        `<span class="vp-item-code" style="background:${vp.badgeColor}">${vp.code}</span>` +
        `<span class="vp-item-title">${vp.name}</span>` +
        `<span class="vp-item-zone">${vp.zone}</span>`;
      btn.addEventListener('click', () => {
        goToViewpoint(idx);
        closeDrawer();
      });
      listEl.appendChild(btn);
      itemButtons.push(btn);
    });
  }

  function closeDrawer() {
    if (!drawerEl) return;
    if (supportsPopover) {
      if (drawerEl.matches(':popover-open')) drawerEl.hidePopover();
    } else {
      drawerEl.classList.remove('is-open');
    }
    triggerBtn?.setAttribute('aria-expanded', 'false');
  }

  function toggleDrawer() {
    if (!drawerEl) return;
    if (supportsPopover) {
      drawerEl.togglePopover();
    } else {
      const open = drawerEl.classList.toggle('is-open');
      triggerBtn?.setAttribute('aria-expanded', String(open));
    }
  }

  if (drawerEl && supportsPopover) {
    drawerEl.addEventListener('toggle', (ev) => {
      triggerBtn?.setAttribute('aria-expanded', String(ev.newState === 'open'));
    });
  } else if (triggerBtn && drawerEl) {
    // Graceful fallback when native popover is unavailable
    triggerBtn.removeAttribute('popovertarget');
    triggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDrawer();
    });
    window.addEventListener('click', (e) => {
      if (!drawerEl.contains(e.target) && e.target !== triggerBtn) {
        closeDrawer();
      }
    });
  }

  function syncUI() {
    const vp = VIEWPOINTS[currentIdx];
    if (codeEl) {
      codeEl.textContent = vp.code;
      codeEl.style.background = vp.badgeColor;
    }
    if (labelEl) labelEl.textContent = vp.name;
    itemButtons.forEach((btn, idx) => {
      const isActive = idx === currentIdx;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
  }

  prevBtn?.addEventListener('click', () => goToViewpoint(currentIdx - 1));
  nextBtn?.addEventListener('click', () => goToViewpoint(currentIdx + 1));

  // Keyboard shortcuts (← / → / [ / ] / 1..9 / 0 / H / M)
  window.addEventListener('keydown', (e) => {
    if (isExporting) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowRight' || e.key === ']') {
      goToViewpoint(currentIdx + 1);
    } else if (e.key === 'ArrowLeft' || e.key === '[') {
      goToViewpoint(currentIdx - 1);
    } else if (e.key === '0' || e.key.toLowerCase() === 'h') {
      goToViewpoint(0);
    } else if (e.key.toLowerCase() === 'm') {
      toggleDrawer();
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = parseInt(e.key, 10) - 1;
      if (idx < VIEWPOINTS.length) goToViewpoint(idx);
    }
  });

  // =========================================================================
  // WINDOW.VIDEOEXPORT INTERFACE (§17.3)
  // =========================================================================
  const tourPos = new THREE.Vector3();
  const tourTgt = new THREE.Vector3();
  let exportFps = 60;
  let exportTotalFrames = Math.round(TOUR_DURATION * 60);

  window.videoExport = {
    runs: ['tour'],

    async begin(runName = 'tour', options = {}) {
      if (runName !== 'tour') {
        throw new Error(`Unknown videoExport run: ${runName}`);
      }
      exportFps = Math.max(1, Number(options.fps) || 60);
      exportTotalFrames = Math.max(1, Math.round(TOUR_DURATION * exportFps));
      isExporting = true;
      fly.active = false;
      controls.enabled = false;
      closeDrawer();
      document.body.classList.add('video-export-mode');

      // Render exact starting pose frame 0 cleanly
      const fov = evalTourPose(0, tourPos, tourTgt);
      camera.fov = fov;
      camera.position.copy(tourPos);
      camera.lookAt(tourTgt);
      camera.updateProjectionMatrix();
      renderFrameAtTime(0, true);
      return { frames: exportTotalFrames };
    },

    async frame(i) {
      const t = i / exportFps;
      const fov = evalTourPose(t, tourPos, tourTgt);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(tourPos);
      camera.lookAt(tourTgt);
      renderFrameAtTime(t, true);
      // Yield a microtask after synchronous WebGL flush so framebuffer capture is 100% ready
      await Promise.resolve();
    },

    end() {
      isExporting = false;
      controls.enabled = true;
      document.body.classList.remove('video-export-mode');
      applyViewpointImmediate(currentIdx);
    },
  };

  // Start at default Panoramic Viewpoint V01
  applyViewpointImmediate(0);

  return {
    controls,
    update,
    goToViewpoint,
    isExporting: () => isExporting,
    getCurrentViewpoint: () => VIEWPOINTS[currentIdx],
  };
}
