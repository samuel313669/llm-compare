import * as THREE from 'three';
import { MAIN_ISLAND, SATELLITE_ISLANDS } from './config.js';
import { getMainRockRadius } from './mainIsland.js';

export const VIEWPOINTS = [
  {
    id: 'panorama',
    name: '全景',
    pos: [34, 132, 345],
    target: [0, -8, 12],
    minDistance: 72,
    maxDistance: 490,
    minPolarAngle: 0.22,
    maxPolarAngle: 1.72,
  },
  {
    id: 'island-base',
    name: '岛底圣龛',
    pos: [22, -24, 88],
    target: [0, -24, 14],
    minDistance: 26,
    maxDistance: 155,
    minPolarAngle: 0.45,
    maxPolarAngle: 2.25,
  },
  {
    id: 'main-gate',
    name: '城门与城墙',
    pos: [18, 15, 88],
    target: [0, 5, 48],
    minDistance: 18,
    maxDistance: 115,
    minPolarAngle: 0.35,
    maxPolarAngle: 1.65,
  },
  {
    id: 'market',
    name: '下城集市',
    pos: [-12, 16, 54],
    target: [-18.5, 2.2, 33.5],
    minDistance: 12,
    maxDistance: 85,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.42,
  },
  {
    id: 'academy',
    name: '学院与钟楼',
    pos: [-6, 24, 34],
    target: [-22.5, 9, 4.5],
    minDistance: 14,
    maxDistance: 85,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.42,
  },
  {
    id: 'staircase',
    name: '大台阶与广场',
    pos: [15, 25, 44],
    target: [0, 13, 15],
    minDistance: 14,
    maxDistance: 75,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.42,
  },
  {
    id: 'sanctuary',
    name: '主殿',
    pos: [28, 38, 34],
    target: [0, 26, -8],
    minDistance: 22,
    maxDistance: 105,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.45,
  },
  {
    id: 'spire',
    name: '尖塔与水晶球',
    pos: [15, 72, 15],
    target: [0, 67, -10],
    minDistance: 10,
    maxDistance: 65,
    minPolarAngle: 0.22,
    maxPolarAngle: 1.55,
  },
  {
    id: 'water-system',
    name: '圣城水系',
    pos: [58, 16, 68],
    target: [20, -14, 24],
    minDistance: 22,
    maxDistance: 145,
    minPolarAngle: 0.28,
    maxPolarAngle: 1.85,
  },
  {
    id: 'airship-port',
    name: '飞艇港岛',
    pos: [-148, 22, 98],
    target: [-108, 7, 56],
    minDistance: 18,
    maxDistance: 120,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.68,
  },
  {
    id: 'bell-tower',
    name: '钟塔与悬索桥',
    pos: [72, 16, -6],
    target: [84, 8, -42],
    minDistance: 18,
    maxDistance: 105,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.62,
  },
  {
    id: 'monastery',
    name: '修道院与葡萄园',
    pos: [-64, 12, -96],
    target: [-88, -3, -55],
    minDistance: 18,
    maxDistance: 105,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.62,
  },
  {
    id: 'waterwheel',
    name: '水车岛与渡槽',
    pos: [-46, 36, -138],
    target: [-14, 24, -88],
    minDistance: 18,
    maxDistance: 110,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.62,
  },
  {
    id: 'lighthouse',
    name: '灯塔岛',
    pos: [98, 6, 172],
    target: [64, -6, 134],
    minDistance: 18,
    maxDistance: 115,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.72,
  },
  {
    id: 'ruins',
    name: '废墟岛与断桥',
    pos: [120, 8, 86],
    target: [82, -7, 46],
    minDistance: 18,
    maxDistance: 105,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.65,
  },
  {
    id: 'outer-ring',
    name: '外环道路',
    pos: [-10, 44, 180],
    target: [0, -8, 64],
    minDistance: 24,
    maxDistance: 230,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.65,
  },
];

export function createViewpointManager(camera, controls) {
  let activeIndex = 0;
  let isTransitioning = false;
  let transStartMs = 0;
  const transDurationMs = 1350;

  const fromPos = new THREE.Vector3();
  const fromTarget = new THREE.Vector3();
  const toPos = new THREE.Vector3();
  const toTarget = new THREE.Vector3();

  const toggleBtn = document.getElementById('vp-toggle');
  const labelEl = document.getElementById('vp-label');
  const indexEl = document.getElementById('vp-index');
  const prevBtn = document.getElementById('vp-prev');
  const nextBtn = document.getElementById('vp-next');
  const drawerEl = document.getElementById('vp-drawer');
  const gridEl = document.getElementById('vp-grid');

  const itemEls = [];
  VIEWPOINTS.forEach((vp, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vp-item';
    btn.setAttribute('role', 'option');
    btn.dataset.vpIndex = String(idx);
    btn.innerHTML = `<span class="vp-item-num">${String(idx + 1).padStart(2, '0')}</span><span class="vp-item-name">${vp.name}</span>`;
    btn.addEventListener('click', () => {
      selectViewpoint(idx, true);
      setDrawerOpen(false);
    });
    gridEl.appendChild(btn);
    itemEls.push(btn);
  });

  function setDrawerOpen(open) {
    drawerEl.hidden = !open;
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function applyLimits(vp) {
    controls.minDistance = vp.minDistance;
    controls.maxDistance = vp.maxDistance;
    controls.minPolarAngle = vp.minPolarAngle;
    controls.maxPolarAngle = vp.maxPolarAngle;
  }

  function updateUI() {
    const vp = VIEWPOINTS[activeIndex];
    labelEl.textContent = vp.name;
    indexEl.textContent = `${activeIndex + 1}/${VIEWPOINTS.length}`;
    itemEls.forEach((el, idx) => {
      el.classList.toggle('is-active', idx === activeIndex);
      el.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');
    });
  }

  function selectViewpoint(idx, animate = true) {
    const nextIdx = ((idx % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    activeIndex = nextIdx;
    const vp = VIEWPOINTS[activeIndex];
    applyLimits(vp);
    updateUI();

    if (!animate) {
      isTransitioning = false;
      camera.position.set(...vp.pos);
      controls.target.set(...vp.target);
      controls.update();
      return;
    }

    fromPos.copy(camera.position);
    fromTarget.copy(controls.target);
    toPos.set(...vp.pos);
    toTarget.set(...vp.target);
    transStartMs = performance.now();
    isTransitioning = true;
  }

  // Cancel flight cleanly if user grabs mouse mid-transition
  controls.addEventListener('start', () => {
    isTransitioning = false;
  });

  toggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setDrawerOpen(drawerEl.hidden);
  });
  prevBtn.addEventListener('click', () => selectViewpoint(activeIndex - 1, true));
  nextBtn.addEventListener('click', () => selectViewpoint(activeIndex + 1, true));

  document.addEventListener('click', (e) => {
    if (!drawerEl.hidden && !drawerEl.contains(e.target) && e.target !== toggleBtn) {
      setDrawerOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('is-exporting')) return;
    if (e.key === '[' || e.key === 'ArrowLeft') {
      selectViewpoint(activeIndex - 1, true);
    } else if (e.key === ']' || e.key === 'ArrowRight') {
      selectViewpoint(activeIndex + 1, true);
    } else if (e.key === 'Escape') {
      setDrawerOpen(false);
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < VIEWPOINTS.length) selectViewpoint(idx, true);
    }
  });

  /**
   * Prevent user camera orbit/zoom from penetrating inside Main Island rock,
   * city terraces, Sanctuary solid core, satellite island cones, or below cloud sea.
   */
  function enforceCameraClearance() {
    const p = camera.position;

    // 1. Keep above the billowing cloud sea deck
    if (p.y < MAIN_ISLAND.cloudSeaY + 6.5) {
      p.y = MAIN_ISLAND.cloudSeaY + 6.5;
    }

    // 2. Main Island solid rock cone + city mass collision envelope
    const horizR = Math.hypot(p.x, p.z);
    if (p.y <= 0.5 && p.y >= -65.0) {
      const az = Math.atan2(p.x, p.z);
      const safeR = getMainRockRadius(p.y, az) + 3.2;
      if (horizR < safeR && horizR > 0.01) {
        const s = safeR / horizR;
        p.x *= s;
        p.z *= s;
      }
    } else if (p.y > 0.5 && p.y < 14.8 && horizR < 49.0) {
      // Lower city ground & Sanctuary terrace clearance
      const inSanctuaryBox = Math.abs(p.x) < 22.0 && p.z > -28.5 && p.z < 18.5;
      if (inSanctuaryBox) {
        p.y = Math.max(p.y, 15.6);
      } else {
        p.y = Math.max(p.y, 2.2);
      }
    } else if (p.y >= 14.8 && p.y < 32.0) {
      // Main Sanctuary core keep-out box
      if (Math.abs(p.x) < 13.5 && p.z > -24.5 && p.z < 5.0) {
        p.y = 33.0;
      }
    }

    // 3. Satellite islands deck & rock cone clearance
    for (const isl of Object.values(SATELLITE_ISLANDS)) {
      const dx = p.x - isl.pos.x;
      const dz = p.z - isl.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < isl.deckRadius + 2.0) {
        const dy = p.y - isl.y;
        if (dy > -2.0 && dy < 2.2) {
          p.y = isl.y + 2.2;
        } else if (dy <= -2.0 && dy > -isl.rockDepth) {
          const t = Math.max(0, 1 + dy / isl.rockDepth);
          const minR = isl.deckRadius * t + 2.4;
          if (d < minR && d > 0.01) {
            p.x = isl.pos.x + (dx / d) * minR;
            p.z = isl.pos.z + (dz / d) * minR;
          }
        }
      }
    }
  }

  function updateTransition(nowMs) {
    if (isTransitioning) {
      const elapsed = nowMs - transStartMs;
      const u = Math.min(elapsed / transDurationMs, 1);
      // Smooth quintic flight curve
      const ease = u < 0.5 ? 16 * u * u * u * u * u : 1 - Math.pow(-2 * u + 2, 5) / 2;
      camera.position.lerpVectors(fromPos, toPos, ease);
      controls.target.lerpVectors(fromTarget, toTarget, ease);
      if (u >= 1) isTransitioning = false;
    }
    controls.update();
    enforceCameraClearance();
  }

  // Initialize immediately at Panorama without transition
  selectViewpoint(0, false);

  return {
    selectViewpoint,
    updateTransition,
    getActiveIndex: () => activeIndex,
    getViewpoints: () => VIEWPOINTS,
  };
}
