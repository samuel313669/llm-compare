import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';

export const TOUR_DURATION = 54.0;

export const VIEWPOINTS = [
  {
    id: 'panorama',
    name: '全景',
    pos: [74, 96, 208],
    target: [2, 11, -12],
    fov: 45,
    minDist: 45,
    maxDist: 380,
  },
  {
    id: 'entrance',
    name: '入口大门与广场',
    pos: [24, 17, 136],
    target: [0, 6.5, 92],
    fov: 46,
    minDist: 16,
    maxDist: 130,
  },
  {
    id: 'wave-pool',
    name: '超级造浪池与沙滩',
    pos: [38, 22, 42],
    target: [-2, 3.0, -8],
    fov: 46,
    minDist: 15,
    maxDist: 150,
  },
  {
    id: 'lazy-river',
    name: '漂流河：瀑布帘与隧道',
    pos: [-50, 10.5, -25],
    target: [-16, 2.5, -41],
    fov: 46,
    minDist: 10,
    maxDist: 110,
  },
  {
    id: 'sky-tower',
    name: '晴空塔与滑道山',
    pos: [36, 42, -22],
    target: [0, 27, -84],
    fov: 46,
    minDist: 22,
    maxDist: 170,
  },
  {
    id: 'freefall',
    name: '垂直高速滑道与发射舱',
    pos: [-24, 53, -67],
    target: [-10, 47, -84],
    fov: 45,
    minDist: 10,
    maxDist: 110,
  },
  {
    id: 'loop-helix',
    name: '回环滑道与双螺旋管道',
    pos: [6, 29, -38],
    target: [-4, 21, -64],
    fov: 46,
    minDist: 14,
    maxDist: 120,
  },
  {
    id: 'rainbow-racer',
    name: '彩虹竞速滑道',
    pos: [54, 22, -32],
    target: [35, 12, -64],
    fov: 45,
    minDist: 14,
    maxDist: 120,
  },
  {
    id: 'extreme-zone',
    name: '极限滑道区：漏斗、巨碗与U型板',
    pos: [-96, 34, -22],
    target: [-102, 14, -62],
    fov: 47,
    minDist: 18,
    maxDist: 145,
  },
  {
    id: 'family-zone',
    name: '家庭滑道区与家庭筏滑道',
    pos: [104, 25, -26],
    target: [84, 11, -62],
    fov: 46,
    minDist: 16,
    maxDist: 135,
  },
  {
    id: 'water-coaster',
    name: '水上过山车',
    pos: [152, 22, -16],
    target: [125, 10, -18],
    fov: 46,
    minDist: 14,
    maxDist: 130,
  },
  {
    id: 'surf-simulator',
    name: '冲浪模拟器',
    pos: [72, 11, 2],
    target: [87, 2.5, -14],
    fov: 45,
    minDist: 10,
    maxDist: 95,
  },
  {
    id: 'kids-castle',
    name: '儿童戏水城堡与大水桶',
    pos: [-74, 16, 62],
    target: [-98, 7.5, 82],
    fov: 46,
    minDist: 14,
    maxDist: 115,
  },
  {
    id: 'activity-pool',
    name: '活动池与浮板跳跳',
    pos: [-65, 13, 24],
    target: [-89, 2.5, 13],
    fov: 46,
    minDist: 12,
    maxDist: 105,
  },
  {
    id: 'hot-springs',
    name: '温泉休闲池与私人凉亭',
    pos: [-68, 12, -3],
    target: [-86, 1.8, -18],
    fov: 45,
    minDist: 10,
    maxDist: 95,
  },
  {
    id: 'food-street',
    name: '餐饮街',
    pos: [66, 13.5, 65],
    target: [98, 5.5, 88],
    fov: 46,
    minDist: 14,
    maxDist: 115,
  },
  {
    id: 'tower-overlook',
    name: '塔顶俯瞰',
    pos: [9, 60, -81],
    target: [2, 5, 14],
    fov: 50,
    minDist: 15,
    maxDist: 220,
  },
];

// 15-shot, 54.0s built-in Tour Director (§17.3)
const TOUR_SHOTS = [
  // 1. Panorama 1: Fly in from Ocean Bay over coconut grove revealing full park (starts already moving!)
  {
    t0: 0.0, t1: 4.4, fov: 45, ease: 'linear',
    fromPos: [176, 76, 172], toPos: [122, 64, 138],
    fromLook: [8, 12, -16],  toLook: [0, 12, -14],
  },
  // 2. Panorama 2: High lateral arc showcasing front/mid/back height hierarchy
  {
    t0: 4.4, t1: 8.0, fov: 45, ease: 'linear',
    fromPos: [96, 68, 152],  toPos: [38, 62, 162],
    fromLook: [0, 12, -12],  toLook: [-4, 13, -10],
  },
  // 3. Entrance & Plaza: Glide through Grand Portal Arch past choreographed Plaza Fountain Show!
  {
    t0: 8.0, t1: 11.4, fov: 47, ease: 'decelSlightly',
    fromPos: [0, 8.2, 120],  toPos: [0, 7.2, 70],
    fromLook: [0, 7.5, 62],  toLook: [0, 11.0, -24],
  },
  // 4. Super Wave Pool: Skim low across water into the oncoming 5-wave set & foam crests!
  {
    t0: 11.4, t1: 15.6, fov: 47, ease: 'linear',
    fromPos: [12, 3.8, 25],  toPos: [4, 3.4, -4],
    fromLook: [0, 2.2, -14], toLook: [0, 5.0, -32],
  },
  // 5. Lazy River: Track drifting swim rings behind Rock Waterfall Curtain into Crystal Neon Tunnel!
  {
    t0: 15.6, t1: 19.6, fov: 48, ease: 'linear',
    fromPos: [-45, 4.5, -34], toPos: [-12, 3.6, -38.5],
    fromLook: [-22, 2.0, -41], toLook: [10, 2.4, -41],
  },
  // 6. Waterslide 1 (Close-up): Track down intertwined Sky-Blue & Lemon-Yellow Double Helix skylight tubes!
  {
    t0: 19.6, t1: 23.4, fov: 46, ease: 'linear',
    fromPos: [-15, 36, -55], toPos: [-21, 16, -45],
    fromLook: [-25.5, 31, -66.5], toLook: [-25.5, 11, -62],
  },
  // 7. Waterslide 2: Launch Capsule countdown -> Trapdoor opens at 25.4s -> Vertical Freefall plunge!
  {
    t0: 23.4, t1: 27.4, fov: 46, ease: 'accelFollow',
    fromPos: [-21, 49, -68], toPos: [-19, 13, -44],
    fromLook: [-10, 47, -84], toLook: [-10, 2.5, -54],
  },
  // 8. Waterslide 3: Lateral dolly across Transparent 360 Vertical Loop as tube whips over apex!
  {
    t0: 27.4, t1: 30.8, fov: 46, ease: 'linear',
    fromPos: [31, 22, -48],  toPos: [10, 23, -46],
    fromLook: [18, 18, -61], toLook: [18.5, 17, -61],
  },
  // 9. Waterslide 4: West Extreme Zone — Giant Tornado Funnel wall swing & Super Bowl vortex!
  {
    t0: 30.8, t1: 34.6, fov: 47, ease: 'linear',
    fromPos: [-58, 25, -37], toPos: [-100, 23, -35],
    fromLook: [-75, 13, -61], toLook: [-106, 10, -55],
  },
  // 10. Waterslide 5: 6-Lane Rainbow Racer simultaneous heat over wave humps -> finish rank lights!
  {
    t0: 34.6, t1: 38.8, fov: 46, ease: 'linear',
    fromPos: [51, 26, -70],  toPos: [49, 8.5, -35],
    fromLook: [35, 22, -76], toLook: [35, 3.0, -47],
  },
  // 11. Waterslide 6: Master Blaster Uphill Water Coaster hydro-jet climb & Surf Simulator wave!
  {
    t0: 38.8, t1: 42.4, fov: 46, ease: 'linear',
    fromPos: [118, 15, -32], toPos: [108, 11.5, 4],
    fromLook: [132, 11, -18], toLook: [93, 3.5, -6],
  },
  // 12. Kids Splash Castle: Giant Tipping Water Bucket wobbles & dumps massive voxel cascade at 43.3s!
  {
    t0: 42.4, t1: 46.2, fov: 46, ease: 'linear',
    fromPos: [-74, 12.5, 66], toPos: [-83, 10.5, 60],
    fromLook: [-98, 11.0, 82], toLook: [-98, 5.5, 83],
  },
  // 13. Activity Pool & Hot Springs: Lateral truck past Lily-Pad Float Walk, Rope Net & Cascading Spa!
  {
    t0: 46.2, t1: 49.0, fov: 46, ease: 'linear',
    fromPos: [-65, 11, 23],  toPos: [-65, 11.5, -7],
    fromLook: [-89, 2.5, 12], toLook: [-88, 1.8, -17],
  },
  // 14. Atmosphere 1: Exhilarating high overlook from Sky Tower crown across colorful slide ribbons!
  {
    t0: 49.0, t1: 51.4, fov: 50, ease: 'linear',
    fromPos: [11, 58, -78],  toPos: [17, 52, -56],
    fromLook: [2, 8, -18],   toLook: [0, 6, 4],
  },
  // 15. Closing Panorama: Gentle pull-back settling to rest as cloud shadow & sunlight sweep the park!
  {
    t0: 51.4, t1: 54.0, fov: 45, ease: 'settleOut',
    fromPos: [58, 88, 188],  toPos: [74, 96, 208],
    fromLook: [2, 11, -12],  toLook: [2, 11, -12],
  },
];

function applyShotEase(u, mode) {
  if (mode === 'decelSlightly') {
    return 1.0 - Math.pow(1.0 - u, 1.35);
  }
  if (mode === 'accelFollow') {
    return 0.35 * u + 0.65 * u * u;
  }
  if (mode === 'settleOut') {
    return 1.0 - Math.pow(1.0 - u, 2.2);
  }
  return u; // linear constant velocity
}

export function createCameraAndTourController({
  camera,
  domElement,
  terrain,
  renderAtTime,
}) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.68;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.75;
  controls.maxPolarAngle = Math.PI * 0.482;
  controls.minPolarAngle = 0.08;

  let activeVpIndex = 0;
  let flight = null;
  let isExporting = false;
  let exportFps = 60;

  // Obstacle-aware floor height so camera never penetrates ground, Slide Mountain, towers, or buildings (§16)
  function getSafeCameraFloor(x, z) {
    let floor = terrain.getHeightAtWorld(x, z) + 2.2;
    // Prevent entering twin service buildings
    if (Math.abs(Math.abs(x) - 38) < 8.5 && Math.abs(z - 84) < 14) {
      floor = Math.max(floor, 13.5);
    }
    // Prevent entering Wave Machine building
    if (Math.abs(x) < 22.5 && Math.abs(z + 31.5) < 4.5) {
      floor = Math.max(floor, 13.5);
    }
    // Prevent entering Food Street shop roofs
    if (x > 66 && x < 130 && z > 70 && z < 104) {
      floor = Math.max(floor, 9.5);
    }
    return Math.max(2.0, floor);
  }

  function clampCameraAboveObstacles() {
    const safeY = getSafeCameraFloor(camera.position.x, camera.position.z);
    if (camera.position.y < safeY) {
      camera.position.y = safeY;
    }
    // Keep target comfortably within park bounds
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -175, 175);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -145, 145);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, -0.5, 62);
  }

  function applyViewpointImmediate(index) {
    const vp = VIEWPOINTS[index];
    activeVpIndex = index;
    camera.fov = vp.fov;
    camera.updateProjectionMatrix();
    camera.position.set(vp.pos[0], vp.pos[1], vp.pos[2]);
    controls.target.set(vp.target[0], vp.target[1], vp.target[2]);
    controls.minDistance = vp.minDist;
    controls.maxDistance = vp.maxDist;
    controls.update();
    clampCameraAboveObstacles();
    syncViewpointUI();
  }

  function flyToViewpoint(index) {
    if (isExporting) return;
    const clampedIdx = ((index % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    const vp = VIEWPOINTS[clampedIdx];
    activeVpIndex = clampedIdx;
    syncViewpointUI();

    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(vp.pos[0], vp.pos[1], vp.pos[2]);
    const dist = startPos.distanceTo(endPos);

    flight = {
      startTime: performance.now(),
      durationMs: THREE.MathUtils.clamp(650 + dist * 4.2, 700, 1550),
      startPos,
      endPos,
      arcHeight: Math.min(28, dist * 0.14),
      startTarget: controls.target.clone(),
      endTarget: new THREE.Vector3(vp.target[0], vp.target[1], vp.target[2]),
      startFov: camera.fov,
      endFov: vp.fov,
      minDist: vp.minDist,
      maxDist: vp.maxDist,
    };
  }

  // Cancel smooth flight immediately if user grabs OrbitControls
  controls.addEventListener('start', () => {
    flight = null;
  });

  function updateInteractiveCamera(nowMs) {
    if (isExporting) return;
    if (flight) {
      const rawT = (nowMs - flight.startTime) / flight.durationMs;
      if (rawT >= 1.0) {
        camera.position.copy(flight.endPos);
        controls.target.copy(flight.endTarget);
        camera.fov = flight.endFov;
        camera.updateProjectionMatrix();
        controls.minDistance = flight.minDist;
        controls.maxDistance = flight.maxDist;
        flight = null;
      } else {
        // Smooth cubic ease-in-out with gentle vertical clearance arc
        const e = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        camera.position.lerpVectors(flight.startPos, flight.endPos, e);
        camera.position.y += Math.sin(e * Math.PI) * flight.arcHeight;
        controls.target.lerpVectors(flight.startTarget, flight.endTarget, e);
        camera.fov = THREE.MathUtils.lerp(flight.startFov, flight.endFov, e);
        camera.updateProjectionMatrix();
      }
    }
    controls.update();
    clampCameraAboveObstacles();
  }

  // Deterministic Tour Camera Evaluator at t in [0, TOUR_DURATION]
  function applyTourCameraAtTime(t) {
    const clampedT = THREE.MathUtils.clamp(t, 0, TOUR_DURATION);
    let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
    for (let i = 0; i < TOUR_SHOTS.length; i++) {
      const s = TOUR_SHOTS[i];
      if (clampedT >= s.t0 && (clampedT < s.t1 || i === TOUR_SHOTS.length - 1)) {
        shot = s;
        break;
      }
    }
    const rawU = THREE.MathUtils.clamp((clampedT - shot.t0) / Math.max(0.0001, shot.t1 - shot.t0), 0, 1);
    const u = applyShotEase(rawU, shot.ease);

    const px = THREE.MathUtils.lerp(shot.fromPos[0], shot.toPos[0], u);
    const py = THREE.MathUtils.lerp(shot.fromPos[1], shot.toPos[1], u);
    const pz = THREE.MathUtils.lerp(shot.fromPos[2], shot.toPos[2], u);

    const lx = THREE.MathUtils.lerp(shot.fromLook[0], shot.toLook[0], u);
    const ly = THREE.MathUtils.lerp(shot.fromLook[1], shot.toLook[1], u);
    const lz = THREE.MathUtils.lerp(shot.fromLook[2], shot.toLook[2], u);

    if (camera.fov !== shot.fov) {
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
    }
    camera.up.set(0, 1, 0);
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
    camera.updateMatrixWorld(true);
  }

  // ==========================================================================
  // MOUNT COMPACT PARK-SIGNAGE VIEWPOINT SWITCHER UI & KEYBOARD SHORTCUTS
  // ==========================================================================
  const listEl = document.getElementById('vp-list');
  const toggleBtn = document.getElementById('vp-toggle-btn');
  const menuPanel = document.getElementById('vp-menu-panel');
  const prevBtn = document.getElementById('vp-prev-btn');
  const nextBtn = document.getElementById('vp-next-btn');
  const curNumEl = document.getElementById('vp-current-num');
  const curNameEl = document.getElementById('vp-current-name');
  const itemButtons = [];

  if (listEl) {
    VIEWPOINTS.forEach((vp, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `vp-option-${vp.id}`;
      btn.className = 'vp-item-btn';
      btn.setAttribute('role', 'option');

      const numSpan = document.createElement('span');
      numSpan.className = 'vp-item-num';
      numSpan.textContent = String(idx + 1).padStart(2, '0');

      const labelSpan = document.createElement('span');
      labelSpan.className = 'vp-item-label';
      labelSpan.textContent = vp.name;

      btn.append(numSpan, labelSpan);
      btn.addEventListener('click', () => {
        flyToViewpoint(idx);
        setMenuOpen(false);
      });
      listEl.appendChild(btn);
      itemButtons.push(btn);
    });
  }

  function setMenuOpen(open) {
    if (!menuPanel || !toggleBtn) return;
    menuPanel.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function syncViewpointUI() {
    const vp = VIEWPOINTS[activeVpIndex];
    if (curNumEl) curNumEl.textContent = String(activeVpIndex + 1).padStart(2, '0');
    if (curNameEl) curNameEl.textContent = vp.name;
    itemButtons.forEach((btn, idx) => {
      const active = idx === activeVpIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  toggleBtn?.addEventListener('click', () => {
    setMenuOpen(menuPanel.hidden);
  });
  prevBtn?.addEventListener('click', () => {
    flyToViewpoint(activeVpIndex - 1);
  });
  nextBtn?.addEventListener('click', () => {
    flyToViewpoint(activeVpIndex + 1);
  });

  window.addEventListener('keydown', (e) => {
    if (isExporting) return;
    if (e.key === '[' || e.key === 'ArrowLeft') {
      flyToViewpoint(activeVpIndex - 1);
    } else if (e.key === ']' || e.key === 'ArrowRight') {
      flyToViewpoint(activeVpIndex + 1);
    } else if (e.key === 'Escape') {
      setMenuOpen(false);
    } else if (e.key >= '1' && e.key <= '9' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const idx = Number(e.key) - 1;
      if (idx < VIEWPOINTS.length) flyToViewpoint(idx);
    } else if (e.key === '0') {
      flyToViewpoint(0);
    }
  });

  // Start at default Panorama viewpoint (§16)
  applyViewpointImmediate(0);

  // ==========================================================================
  // EXACT DETERMINISTIC window.videoExport INTERFACE (§17.3)
  // ==========================================================================
  const videoExport = {
    runs: ['tour'],

    async begin(runId = 'tour', options = {}) {
      if (!this.runs.includes(runId)) {
        throw new Error(`Unsupported videoExport run: ${runId}`);
      }
      const fps = Number(options?.fps) > 0 ? Number(options.fps) : 60;
      exportFps = fps;
      isExporting = true;
      flight = null;
      controls.enabled = false;
      setMenuOpen(false);
      document.body.classList.add('export-mode');

      const frames = Math.round(TOUR_DURATION * exportFps);
      applyTourCameraAtTime(0);
      renderAtTime(0);
      return { frames };
    },

    async frame(i) {
      const frameIndex = Math.max(0, Number(i) || 0);
      const t = frameIndex / exportFps;
      applyTourCameraAtTime(t);
      renderAtTime(t);
    },

    end() {
      isExporting = false;
      controls.enabled = true;
      document.body.classList.remove('export-mode');
      applyViewpointImmediate(activeVpIndex);
    },
  };

  window.videoExport = videoExport;

  return {
    controls,
    updateInteractiveCamera,
    isExporting: () => isExporting,
    videoExport,
  };
}
