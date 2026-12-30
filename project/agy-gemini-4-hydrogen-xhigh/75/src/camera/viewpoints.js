import * as THREE from 'three';

export const VIEWPOINTS = [
  {
    id: 'overview',
    label: '全景',
    pos: [1.6, 18.2, 29.8],
    target: [0.0, 2.3, 0.0],
    minDistance: 6,
    maxDistance: 48,
    minPolarAngle: 0.15,
    maxPolarAngle: 1.48,
  },
  {
    id: 'cross-section',
    label: '底座剖面',
    pos: [-0.8, 0.4, 19.6],
    target: [-0.3, -0.9, 10.5],
    minDistance: 3.2,
    maxDistance: 24,
    minPolarAngle: 0.55,
    maxPolarAngle: 1.62,
  },
  {
    id: 'torii',
    label: '鸟居与参道',
    pos: [8.0, 2.35, 15.8],
    target: [8.0, 2.6, 1.5],
    minDistance: 2.8,
    maxDistance: 22,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.45,
  },
  {
    id: 'chozuya',
    label: '手水舍',
    pos: [0.4, 5.2, -1.5],
    target: [2.2, 3.85, -5.2],
    minDistance: 2.2,
    maxDistance: 15,
    minPolarAngle: 0.2,
    maxPolarAngle: 1.42,
  },
  {
    id: 'shrine-hall',
    label: '社殿',
    pos: [6.8, 5.4, -3.2],
    target: [6.8, 4.3, -8.4],
    minDistance: 2.5,
    maxDistance: 16,
    minPolarAngle: 0.2,
    maxPolarAngle: 1.42,
  },
  {
    id: 'inari',
    label: '稻荷小祠',
    pos: [6.8, 5.15, -6.5],
    target: [10.3, 3.8, -10.1],
    minDistance: 2.0,
    maxDistance: 13,
    minPolarAngle: 0.2,
    maxPolarAngle: 1.42,
  },
  {
    id: 'ginkgo-bench',
    label: '御神木与红毡长凳',
    pos: [-4.4, 3.7, 2.5],
    target: [-1.8, 2.2, -3.2],
    minDistance: 2.5,
    maxDistance: 18,
    minPolarAngle: 0.2,
    maxPolarAngle: 1.45,
  },
  {
    id: 'stream-zen',
    label: '溪、小桥与枯山水',
    pos: [-2.8, 4.7, 6.8],
    target: [-2.4, 0.4, 3.4],
    minDistance: 2.5,
    maxDistance: 16,
    minPolarAngle: 0.2,
    maxPolarAngle: 1.42,
  },
  {
    id: 'gate-bonsai',
    label: '庭门、盆景架与菊花台',
    pos: [-8.8, 4.4, 15.6],
    target: [-8.5, 0.8, 3.8],
    minDistance: 2.5,
    maxDistance: 18,
    minPolarAngle: 0.2,
    maxPolarAngle: 1.45,
  },
  {
    id: 'pond',
    label: '甜点水池',
    pos: [2.8, 4.8, 14.4],
    target: [-0.3, 0.1, 8.9],
    minDistance: 2.4,
    maxDistance: 16,
    minPolarAngle: 0.15,
    maxPolarAngle: 1.45,
  },
  {
    id: 'flower-stall',
    label: '檐廊与花摊',
    pos: [-9.2, 3.1, 2.2],
    target: [-9.2, 1.9, -2.0],
    minDistance: 2.0,
    maxDistance: 12,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.42,
  },
  {
    id: 'atelier-overview',
    label: '画室全貌',
    pos: [-14.2, 8.6, 0.8],
    target: [-7.9, 2.2, -6.2],
    minDistance: 4.0,
    maxDistance: 22,
    minPolarAngle: 0.25,
    maxPolarAngle: 1.32,
  },
  {
    id: 'orrery',
    label: '观星球',
    pos: [-10.3, 3.6, -4.4],
    target: [-8.0, 2.75, -6.9],
    minDistance: 1.6,
    maxDistance: 6.5,
    minPolarAngle: 0.42,
    maxPolarAngle: 1.42,
    minAzimuthAngle: -2.35,
    maxAzimuthAngle: 0.75,
  },
  {
    id: 'painting-tea',
    label: '画画的角落与茶席',
    pos: [-11.8, 3.1, -1.5],
    target: [-8.1, 1.65, -4.4],
    minDistance: 1.8,
    maxDistance: 8.5,
    minPolarAngle: 0.35,
    maxPolarAngle: 1.42,
    minAzimuthAngle: -1.85,
    maxAzimuthAngle: 1.05,
  },
  {
    id: 'study-corner',
    label: '观星与读书的角落',
    pos: [-9.2, 3.2, -6.2],
    target: [-5.4, 2.1, -8.4],
    minDistance: 1.6,
    maxDistance: 7.0,
    minPolarAngle: 0.42,
    maxPolarAngle: 1.42,
    minAzimuthAngle: -2.45,
    maxAzimuthAngle: -0.25,
  },
  {
    id: 'window-out',
    label: '拉门外望：水池与鸟居',
    pos: [-7.9, 2.55, -3.5],
    target: [-0.2, 1.4, 8.6],
    minDistance: 2.0,
    maxDistance: 22.0,
    minPolarAngle: 0.55,
    maxPolarAngle: 1.48,
  },
];

export function createViewpointController(camera, controls) {
  let currentIndex = 0;
  let transition = null;
  let exportMode = false;

  const triggerBtn = document.getElementById('vp-trigger');
  const currentLabelEl = document.getElementById('vp-current-label');
  const menuPopover = document.getElementById('vp-menu');
  const focusgroupEl = document.getElementById('vp-focusgroup');
  const prevBtn = document.getElementById('vp-prev');
  const nextBtn = document.getElementById('vp-next');

  // Install focusgroup polyfill for browsers without native focusGroup support (per Modern Web Guidance)
  if (focusgroupEl && !('focusGroup' in HTMLElement.prototype)) {
    focusgroupEl.setAttribute('role', 'menu');
    focusgroupEl.addEventListener(
      'keydown',
      (event) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const items = [...focusgroupEl.querySelectorAll('button')].filter((b) => !b.disabled);
        const cur = items.indexOf(document.activeElement);
        if (cur < 0) return;
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
            ? items.length - 1
            : (cur + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
        event.preventDefault();
        event.stopImmediatePropagation();
        items[next].focus({ preventScroll: true });
      },
      true
    );
  }

  const itemButtons = [];
  if (focusgroupEl) {
    VIEWPOINTS.forEach((vp, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vp-menu-item';
      btn.setAttribute('role', 'menuitemradio');
      btn.setAttribute('aria-checked', idx === 0 ? 'true' : 'false');
      btn.dataset.vpId = vp.id;
      btn.textContent = vp.label;
      btn.addEventListener('click', () => {
        selectViewpoint(idx, true);
        if (menuPopover && typeof menuPopover.hidePopover === 'function' && menuPopover.matches(':popover-open')) {
          menuPopover.hidePopover();
        }
      });
      focusgroupEl.appendChild(btn);
      itemButtons.push(btn);
    });
  }

  if (menuPopover && triggerBtn) {
    menuPopover.addEventListener('toggle', (e) => {
      const isOpen = e.newState === 'open' || menuPopover.matches(':popover-open');
      triggerBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }

  function applyBounds(vp) {
    controls.minDistance = vp.minDistance ?? 2.0;
    controls.maxDistance = vp.maxDistance ?? 44.0;
    controls.minPolarAngle = vp.minPolarAngle ?? 0.15;
    controls.maxPolarAngle = vp.maxPolarAngle ?? 1.48;
    controls.minAzimuthAngle = vp.minAzimuthAngle ?? -Infinity;
    controls.maxAzimuthAngle = vp.maxAzimuthAngle ?? Infinity;
  }

  function syncMenuUI() {
    const vp = VIEWPOINTS[currentIndex];
    if (currentLabelEl) currentLabelEl.textContent = vp.label;
    itemButtons.forEach((btn, idx) => {
      btn.setAttribute('aria-checked', idx === currentIndex ? 'true' : 'false');
    });
  }

  function selectViewpoint(index, animate = true) {
    const clamped = ((index % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    currentIndex = clamped;
    const vp = VIEWPOINTS[clamped];
    syncMenuUI();

    if (!animate) {
      transition = null;
      camera.position.set(...vp.pos);
      controls.target.set(...vp.target);
      applyBounds(vp);
      controls.update();
      return;
    }

    // Temporarily lift azimuth bounds during transition so interpolation never snaps
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;

    transition = {
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos: new THREE.Vector3(...vp.pos),
      endTarget: new THREE.Vector3(...vp.target),
      progress: 0,
      duration: 0.92,
      vp,
    };
  }

  // Cancel transition cleanly if user drags/zooms manually
  controls.addEventListener('start', () => {
    if (transition) {
      applyBounds(transition.vp);
      transition = null;
    }
  });

  if (prevBtn) prevBtn.addEventListener('click', () => selectViewpoint(currentIndex - 1, true));
  if (nextBtn) nextBtn.addEventListener('click', () => selectViewpoint(currentIndex + 1, true));

  window.addEventListener('keydown', (e) => {
    if (exportMode) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === '[' || e.key === 'ArrowLeft') {
      if (!menuPopover?.matches(':popover-open')) {
        selectViewpoint(currentIndex - 1, true);
      }
    } else if (e.key === ']' || e.key === 'ArrowRight') {
      if (!menuPopover?.matches(':popover-open')) {
        selectViewpoint(currentIndex + 1, true);
      }
    } else if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx < VIEWPOINTS.length) selectViewpoint(idx, true);
    } else if (e.key === '0') {
      selectViewpoint(0, true);
    }
  });

  // Set default overview immediately on boot
  selectViewpoint(0, false);

  function update(dt) {
    if (exportMode) return;
    if (transition) {
      transition.progress = Math.min(1, transition.progress + dt / transition.duration);
      const t = transition.progress;
      // Smooth quintic ease-in-out
      const ease = t * t * t * (t * (t * 6 - 15) + 10);
      camera.position.lerpVectors(transition.startPos, transition.endPos, ease);
      controls.target.lerpVectors(transition.startTarget, transition.endTarget, ease);
      if (transition.progress >= 1) {
        applyBounds(transition.vp);
        transition = null;
      }
    }
    controls.update();
  }

  function setExportMode(active) {
    exportMode = active;
    if (active && menuPopover && typeof menuPopover.hidePopover === 'function' && menuPopover.matches(':popover-open')) {
      menuPopover.hidePopover();
    }
    document.body.classList.toggle('video-export-mode', active);
    controls.enabled = !active;
    if (!active) {
      controls.update();
    }
  }

  return {
    selectViewpoint,
    getCurrentIndex: () => currentIndex,
    getCurrentViewpoint: () => VIEWPOINTS[currentIndex],
    update,
    setExportMode,
  };
}
