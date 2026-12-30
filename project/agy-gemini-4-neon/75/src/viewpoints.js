import * as THREE from 'three';

/**
 * 16 curated perspective viewpoints (Section 12), each with its own orbit center,
 * ideal initial framing, and safe OrbitControls distance/polar bounds so the camera
 * never clips into terrain, walls, or the cutaway studio roof.
 */
export const VIEWPOINTS = [
  {
    id: 'panorama',
    name: '全景',
    position: [0.8, 17.5, 29.8],
    target: [0.0, 2.2, 0.2],
    fov: 42,
    minDistance: 12,
    maxDistance: 52,
    minPolar: 0.22,
    maxPolar: 1.44,
  },
  {
    id: 'cutaway',
    name: '底座剖面',
    position: [-0.4, 0.65, 21.8],
    target: [-0.35, -0.85, 11.0],
    fov: 40,
    minDistance: 5.5,
    maxDistance: 24,
    minPolar: 0.45,
    maxPolar: 1.62,
  },
  {
    id: 'torii-sando',
    name: '鸟居与参道',
    position: [8.4, 3.1, 17.6],
    target: [7.8, 2.6, 1.5],
    fov: 44,
    minDistance: 4.5,
    maxDistance: 24,
    minPolar: 0.35,
    maxPolar: 1.48,
  },
  {
    id: 'chozuya',
    name: '手水舍',
    position: [0.6, 5.4, -1.6],
    target: [3.6, 4.15, -5.1],
    fov: 40,
    minDistance: 2.6,
    maxDistance: 14,
    minPolar: 0.35,
    maxPolar: 1.42,
  },
  {
    id: 'shrine-hall',
    name: '社殿',
    position: [7.7, 5.1, -2.5],
    target: [7.6, 4.5, -8.5],
    fov: 42,
    minDistance: 3.2,
    maxDistance: 15,
    minPolar: 0.32,
    maxPolar: 1.44,
  },
  {
    id: 'inari',
    name: '稻荷小祠',
    position: [7.5, 5.2, -5.6],
    target: [10.4, 4.1, -9.8],
    fov: 42,
    minDistance: 2.4,
    maxDistance: 13,
    minPolar: 0.3,
    maxPolar: 1.42,
  },
  {
    id: 'ginkgo-bench',
    name: '御神木与红毡长凳',
    position: [-2.8, 4.6, 5.4],
    target: [-0.9, 3.8, -4.4],
    fov: 44,
    minDistance: 4.5,
    maxDistance: 22,
    minPolar: 0.25,
    maxPolar: 1.45,
  },
  {
    id: 'stream-karesansui',
    name: '溪、小桥与枯山水',
    position: [-1.4, 5.6, 9.8],
    target: [-1.6, 0.5, 3.4],
    fov: 42,
    minDistance: 4.0,
    maxDistance: 20,
    minPolar: 0.25,
    maxPolar: 1.4,
  },
  {
    id: 'gate-bonsai',
    name: '庭门、盆景架与菊花台',
    position: [-9.8, 4.8, 15.6],
    target: [-8.2, 1.2, 6.2],
    fov: 42,
    minDistance: 4.0,
    maxDistance: 20,
    minPolar: 0.3,
    maxPolar: 1.44,
  },
  {
    id: 'dessert-pond',
    name: '甜点水池',
    position: [3.2, 6.4, 15.8],
    target: [-0.2, 0.1, 8.6],
    fov: 42,
    minDistance: 4.2,
    maxDistance: 20,
    minPolar: 0.22,
    maxPolar: 1.42,
  },
  {
    id: 'engawa-flowers',
    name: '檐廊与花摊',
    position: [-4.4, 3.25, 3.6],
    target: [-5.5, 2.25, -0.7],
    fov: 40,
    minDistance: 2.4,
    maxDistance: 12,
    minPolar: 0.45,
    maxPolar: 1.46,
  },
  {
    id: 'atelier-overview',
    name: '画室全貌',
    position: [-16.6, 8.2, 2.6],
    target: [-7.5, 2.6, -4.6],
    fov: 42,
    minDistance: 5.5,
    maxDistance: 22,
    minPolar: 0.26,
    maxPolar: 1.38,
  },
  {
    id: 'orrery',
    name: '观星球',
    position: [-11.3, 3.7, -1.6],
    target: [-7.6, 2.95, -4.6],
    fov: 38,
    minDistance: 2.4,
    maxDistance: 10,
    minPolar: 0.55,
    maxPolar: 1.45,
  },
  {
    id: 'painting-tea',
    name: '画画的角落与茶席',
    position: [-11.4, 3.55, 0.6],
    target: [-7.4, 2.05, -2.9],
    fov: 42,
    minDistance: 2.6,
    maxDistance: 11,
    minPolar: 0.5,
    maxPolar: 1.44,
  },
  {
    id: 'study-corner',
    name: '观星与读书的角落',
    position: [-12.2, 4.1, -3.2],
    target: [-9.5, 2.45, -6.9],
    fov: 42,
    minDistance: 2.4,
    maxDistance: 10,
    minPolar: 0.45,
    maxPolar: 1.42,
  },
  {
    id: 'lookout-doors',
    name: '从拉门内向外望',
    position: [-7.85, 2.55, -2.2],
    target: [0.6, 1.25, 8.8],
    fov: 46,
    minDistance: 4.5,
    maxDistance: 16,
    minPolar: 0.85,
    maxPolar: 1.54,
  },
];

/**
 * Controller managing smooth cubic camera transitions between viewpoints,
 * per-viewpoint OrbitControls bounds, and compact UI dock synchronization.
 */
export function createViewpointController(camera, controls, domElements) {
  let currentIndex = 0;
  let transition = null;

  const startPos = new THREE.Vector3();
  const startTarget = new THREE.Vector3();
  const endPos = new THREE.Vector3();
  const endTarget = new THREE.Vector3();

  function applyBounds(vp) {
    controls.minDistance = vp.minDistance;
    controls.maxDistance = vp.maxDistance;
    controls.minPolarAngle = vp.minPolar;
    controls.maxPolarAngle = vp.maxPolar;
  }

  function updateUI() {
    const vp = VIEWPOINTS[currentIndex];
    if (domElements.labelEl) domElements.labelEl.textContent = vp.name;
    if (domElements.badgeEl) {
      domElements.badgeEl.textContent = `${String(currentIndex + 1).padStart(2, '0')}/${VIEWPOINTS.length}`;
    }
    if (domElements.items) {
      domElements.items.forEach((btn, idx) => {
        btn.setAttribute('aria-current', idx === currentIndex ? 'true' : 'false');
      });
    }
  }

  function goTo(index, immediate = false) {
    const nextIdx = ((index % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    currentIndex = nextIdx;
    const vp = VIEWPOINTS[currentIndex];
    applyBounds(vp);
    updateUI();

    if (immediate) {
      transition = null;
      camera.position.set(vp.position[0], vp.position[1], vp.position[2]);
      controls.target.set(vp.target[0], vp.target[1], vp.target[2]);
      camera.fov = vp.fov;
      camera.updateProjectionMatrix();
      controls.update();
      return;
    }

    startPos.copy(camera.position);
    startTarget.copy(controls.target);
    endPos.set(vp.position[0], vp.position[1], vp.position[2]);
    endTarget.set(vp.target[0], vp.target[1], vp.target[2]);
    transition = {
      elapsed: 0,
      duration: 1.05,
      startFov: camera.fov,
      endFov: vp.fov,
    };
  }

  function cancelTransition() {
    transition = null;
  }

  function tick(dt) {
    if (!transition) return;
    transition.elapsed += Math.min(dt, 0.1);
    const raw = Math.min(1, transition.elapsed / transition.duration);
    // Smooth cubic ease-in-out
    const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
    camera.position.lerpVectors(startPos, endPos, ease);
    controls.target.lerpVectors(startTarget, endTarget, ease);
    const nextFov = THREE.MathUtils.lerp(transition.startFov, transition.endFov, ease);
    if (Math.abs(camera.fov - nextFov) > 0.001) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
    if (raw >= 1) transition = null;
  }

  return {
    goTo,
    next: () => goTo(currentIndex + 1),
    prev: () => goTo(currentIndex - 1),
    getCurrentIndex: () => currentIndex,
    cancelTransition,
    tick,
  };
}
