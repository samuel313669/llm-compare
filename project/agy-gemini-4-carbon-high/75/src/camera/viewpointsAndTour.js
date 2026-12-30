import * as THREE from '../vendor/three.module.min.js';

/**
 * All 16 required named viewpoints from docs/plan.md Section 12.
 * Every viewpoint uses a PerspectiveCamera with tuned orbit bounds so indoor views
 * are never obstructed by roof/walls and the camera never clips into terrain or geometry.
 */
export const VIEWPOINTS = [
  {
    id: 'panorama',
    label: '全景',
    pos: [0.0, 15.8, 29.6],
    target: [0.0, 1.35, 0.2],
    fov: 41,
    minDist: 9.0,
    maxDist: 42.0,
    minPolar: 0.28,
    maxPolar: 1.46
  },
  {
    id: 'cross-section',
    label: '底座剖面',
    pos: [-0.6, 0.55, 19.2],
    target: [-0.3, -0.58, 11.6],
    fov: 38,
    minDist: 3.6,
    maxDist: 22.0,
    minPolar: 0.55,
    maxPolar: 1.62
  },
  {
    id: 'torii-sando',
    label: '鸟居与参道',
    pos: [7.8, 1.95, 14.8],
    target: [7.8, 2.75, 1.2],
    fov: 42,
    minDist: 2.5,
    maxDist: 20.0,
    minPolar: 0.35,
    maxPolar: 1.48
  },
  {
    id: 'chozuya',
    label: '手水舍',
    pos: [2.25, 4.18, -2.45],
    target: [4.35, 3.28, -5.45],
    fov: 38,
    minDist: 1.6,
    maxDist: 11.0,
    minPolar: 0.35,
    maxPolar: 1.42
  },
  {
    id: 'honden',
    label: '社殿',
    pos: [6.75, 4.35, -3.45],
    target: [7.55, 3.72, -8.35],
    fov: 40,
    minDist: 2.0,
    maxDist: 13.0,
    minPolar: 0.35,
    maxPolar: 1.42
  },
  {
    id: 'inari',
    label: '稻荷小祠',
    pos: [8.85, 3.92, -5.55],
    target: [10.55, 3.35, -9.65],
    fov: 38,
    minDist: 1.8,
    maxDist: 11.0,
    minPolar: 0.35,
    maxPolar: 1.42
  },
  {
    id: 'ginkgo-bench',
    label: '御神木与红毡长凳',
    pos: [2.35, 3.05, 2.95],
    target: [-1.45, 2.45, -3.45],
    fov: 42,
    minDist: 2.4,
    maxDist: 16.0,
    minPolar: 0.32,
    maxPolar: 1.46
  },
  {
    id: 'stream-karesansui',
    label: '溪、小桥与枯山水',
    pos: [-1.75, 3.55, 11.95],
    target: [-1.35, 0.35, 3.95],
    fov: 40,
    minDist: 2.2,
    maxDist: 16.0,
    minPolar: 0.32,
    maxPolar: 1.45
  },
  {
    id: 'gate-bonsai',
    label: '庭门、盆景架与菊花台',
    pos: [-5.85, 3.05, 14.35],
    target: [-9.05, 0.85, 6.15],
    fov: 40,
    minDist: 2.2,
    maxDist: 16.0,
    minPolar: 0.35,
    maxPolar: 1.45
  },
  {
    id: 'dessert-pond',
    label: '甜点水池',
    pos: [-3.15, 3.45, 15.15],
    target: [0.10, 0.05, 9.25],
    fov: 38,
    minDist: 2.4,
    maxDist: 15.0,
    minPolar: 0.30,
    maxPolar: 1.48
  },
  {
    id: 'engawa-flowers',
    label: '檐廊与花摊',
    pos: [-9.35, 2.18, 1.55],
    target: [-9.55, 1.65, -2.15],
    fov: 38,
    minDist: 1.6,
    maxDist: 10.0,
    minPolar: 0.38,
    maxPolar: 1.45
  },
  {
    id: 'studio-cutaway',
    label: '画室全貌',
    pos: [-14.45, 5.75, 1.15],
    target: [-8.70, 1.72, -5.85],
    fov: 38,
    minDist: 3.2,
    maxDist: 16.0,
    minPolar: 0.35,
    maxPolar: 1.38,
    minAzimuth: -Math.PI * 0.62,
    maxAzimuth: Math.PI * 0.14
  },
  {
    id: 'star-globe',
    label: '观星球',
    pos: [-11.25, 2.68, -3.55],
    target: [-8.70, 2.18, -6.00],
    fov: 36,
    minDist: 1.35,
    maxDist: 5.5,
    minPolar: 0.48,
    maxPolar: 1.42,
    minAzimuth: -Math.PI * 0.65,
    maxAzimuth: Math.PI * 0.12
  },
  {
    id: 'painting-tea',
    label: '画画的角落与茶席',
    pos: [-12.55, 2.45, -1.65],
    target: [-8.85, 1.35, -4.15],
    fov: 38,
    minDist: 1.6,
    maxDist: 7.5,
    minPolar: 0.45,
    maxPolar: 1.38,
    minAzimuth: -Math.PI * 0.62,
    maxAzimuth: Math.PI * 0.10
  },
  {
    id: 'study-corner',
    label: '观星与读书的角落',
    pos: [-13.15, 2.55, -6.25],
    target: [-10.45, 1.72, -8.15],
    fov: 38,
    minDist: 1.5,
    maxDist: 6.8,
    minPolar: 0.45,
    maxPolar: 1.38,
    minAzimuth: -Math.PI * 0.72,
    maxAzimuth: -0.05
  },
  {
    id: 'doorway-out',
    label: '从拉门内向外望',
    pos: [-8.35, 1.76, -4.15],
    target: [1.80, 1.25, 9.50],
    fov: 42,
    minDist: 2.5,
    maxDist: 18.0,
    minPolar: 1.15,
    maxPolar: 1.62,
    minAzimuth: Math.PI * 0.65,
    maxAzimuth: Math.PI * 0.96
  }
];

/**
 * Prevents interactive camera from ever clipping underground or inside the raised terrace/studio floor.
 */
export function clampCameraAboveTerrain(camera) {
  const x = camera.position.x;
  const z = camera.position.z;

  // Outside the 24x24 diorama footprint, allow lowered eye-level viewing for the front cross-section!
  if (z > 12.35 || x < -12.35 || x > 12.35 || z < -12.35) {
    camera.position.y = Math.max(camera.position.y, -1.65);
    return;
  }

  let floorY = 0.25;
  // High shrine stone terrace
  if (x > -3.45 && z < -4.1) {
    floorY = 2.95;
  } else if (x < -4.2 && z < -1.25 && z > -9.35) {
    // Raised studio tatami & engawa platform
    floorY = 1.22;
  }
  if (camera.position.y < floorY) {
    camera.position.y = floorY;
  }
}

/**
 * Built-in 90.0-second, 15-shot cinematic `tour` sequence (docs/plan.md Section 13.8).
 * - Shot 1 starts immediately in motion from full-diorama framing (no stationary hold).
 * - Intermediate shots cut on active, direction-matched motion with one steady primary move per shot.
 * - Covers all 7 required scene groups with extra emphasis on the Studio, Star-Globe, and Dessert Pond.
 * - Final shot gently eases to a calm rest on the complete diorama frame.
 */
export const TOUR_DURATION = 90.0;

const TOUR_SHOTS = [
  // 1. [0.0 – 8.0s] 全景开场远景推进: already moving at t=0 from full-base framing into sunbeams & drifting leaves
  {
    t0: 0.0,
    t1: 8.0,
    fov: 41,
    mode: 'linear',
    p0: [1.6, 15.4, 28.8],
    p1: [0.3, 10.8, 19.2],
    l0: [0.0, 1.40, 0.2],
    l1: [-0.6, 1.85, -0.5]
  },
  // 2. [8.0 – 14.5s] 鸟居与参道登阶: passes through Torii and glides up stone stairs toward Honden (slight slow-down after gate)
  {
    t0: 8.0,
    t1: 14.5,
    fov: 42,
    mode: 'decelTail',
    p0: [7.8, 1.88, 11.6],
    p1: [7.8, 3.72, -3.1],
    l0: [7.8, 3.10, -3.5],
    l1: [7.8, 3.82, -8.5]
  },
  // 3. [14.5 – 20.5s] 高台横移: Chōzuya flower basin -> Star Ema plaques & Omikuji -> Mini Inari Torii row & White Fox
  {
    t0: 14.5,
    t1: 20.5,
    fov: 38,
    mode: 'linear',
    p0: [3.05, 3.88, -3.05],
    p1: [8.65, 3.88, -5.25],
    l0: [4.35, 3.25, -5.45],
    l1: [10.55, 3.35, -9.65]
  },
  // 4. [20.5 – 26.5s] 御神木与阵风叶雨 (coincides with Wind Gust t=18..27.6s!): vertical crane rise along roots & shimenawa into golden leaf-rain!
  {
    t0: 20.5,
    t1: 26.5,
    fov: 40,
    mode: 'linear',
    p0: [0.85, 1.45, -0.45],
    p1: [1.15, 6.35, -0.25],
    l0: [-2.10, 2.05, -4.85],
    l1: [-2.20, 7.45, -5.10]
  },
  // 5. [26.5 – 32.5s] 顺溪流跟拍落叶: tracks stream past tipping Shishi-odoshi & under Vermilion Arched Bridge into Dessert Pond
  {
    t0: 26.5,
    t1: 32.5,
    fov: 38,
    mode: 'linear',
    p0: [3.55, 1.42, -1.75],
    p1: [2.35, 1.28, 4.85],
    l0: [2.35, 0.10, -0.65],
    l1: [0.75, 0.06, 5.85]
  },
  // 6. [32.5 – 38.5s] 甜点水池全貌: fluted golden tart crust, floating lime stepping stones, starfruit & leaning black pine
  {
    t0: 32.5,
    t1: 38.5,
    fov: 38,
    mode: 'linear',
    p0: [3.55, 3.38, 13.9],
    p1: [-2.65, 3.08, 14.4],
    l0: [0.05, 0.12, 9.15],
    l1: [-0.20, 0.08, 9.35]
  },
  // 7. [38.5 – 43.5s] 池中锦鲤、红蜻蜓与银色蛋糕铲切角特写
  {
    t0: 38.5,
    t1: 43.5,
    fov: 36,
    mode: 'linear',
    p0: [0.55, 0.96, 11.45],
    p1: [3.85, 1.06, 10.15],
    l0: [0.35, -0.05, 9.40],
    l1: [3.10, 0.08, 8.05]
  },
  // 8. [43.5 – 49.5s] 底座前缘下沉横移: blue jelly water cross-section, deep fruit slices & koi, soil strata, relics & ginkgo roots
  {
    t0: 43.5,
    t1: 49.5,
    fov: 38,
    mode: 'linear',
    p0: [2.15, 0.72, 16.8],
    p1: [-3.25, -0.32, 16.8],
    l0: [0.35, -0.38, 11.8],
    l1: [-3.35, -0.82, 11.8]
  },
  // 9. [49.5 – 55.5s] 庭门进来: red postbox, vintage bicycle, raked white karesansui concentric sand ripples, stone well & bonsai/chrysanthemums
  {
    t0: 49.5,
    t1: 55.5,
    fov: 40,
    mode: 'linear',
    p0: [-8.10, 1.68, 13.8],
    p1: [-8.45, 1.68, 4.55],
    l0: [-7.75, 0.82, 8.85],
    l1: [-9.25, 0.92, 0.85]
  },
  // 10. [55.5 – 61.5s] 檐廊横移: 7-species flower stall reflected in lattice glass, dried flowers, wind chime, persimmon strings & brass telescope
  {
    t0: 55.5,
    t1: 61.5,
    fov: 38,
    mode: 'linear',
    p0: [-11.55, 1.96, 0.65],
    p1: [-5.45, 1.96, 0.65],
    l0: [-10.35, 1.62, -2.15],
    l1: [-5.85, 1.75, -2.15]
  },
  // 11. [61.5 – 67.5s] 俯掠剖开屋顶与进入画室: ribbed kawara tiles, exposed timber beams, circular skylight & unfinished courtyard painting on easel
  {
    t0: 61.5,
    t1: 67.5,
    fov: 38,
    mode: 'linear',
    p0: [-12.85, 5.45, -1.15],
    p1: [-10.55, 2.55, -2.45],
    l0: [-8.70, 2.85, -5.80],
    l1: [-7.65, 1.48, -4.35]
  },
  // 12. [67.5 – 75.0s] 核心重头戏 · 观星球共面闪耀与云影星点 (cloud dims room t=67..74s + exact 4-ring coplanar pulse at t=72.0s!)
  {
    t0: 67.5,
    t1: 75.0,
    fov: 36,
    mode: 'linear',
    p0: [-10.65, 2.32, -4.35],
    p1: [-9.55, 2.52, -3.75],
    l0: [-8.70, 2.20, -6.00],
    l1: [-8.55, 2.36, -6.12]
  },
  // 13. [75.0 – 80.5s] 茶席热气、小水果塔与坐垫上抬头看镜头的猫特写
  {
    t0: 75.0,
    t1: 80.5,
    fov: 35,
    mode: 'linear',
    p0: [-11.55, 1.56, -3.20],
    p1: [-10.85, 1.46, -2.75],
    l0: [-10.25, 1.26, -4.25],
    l1: [-10.35, 1.15, -3.55]
  },
  // 14. [80.5 – 85.0s] 从画室拉门内向外望: open lattice doors frame the glistening blue Dessert Pond and distant vermilion Torii
  {
    t0: 80.5,
    t1: 85.0,
    fov: 42,
    mode: 'linear',
    p0: [-8.55, 1.76, -4.32],
    p1: [-8.12, 1.76, -3.82],
    l0: [1.55, 1.25, 9.40],
    l1: [2.35, 1.32, 9.60]
  },
  // 15. [85.0 – 90.0s] 远景绕背至全景余韵收尾: sweeps from front-right Torii/Pond line looking back into glowing Star-Globe and settles to calm rest
  {
    t0: 85.0,
    t1: 90.0,
    fov: 40,
    mode: 'settleEnd',
    p0: [8.4, 9.2, 22.6],
    p1: [1.8, 13.6, 24.6],
    l0: [-1.1, 1.9, -0.5],
    l1: [0.0, 1.85, 0.3]
  }
];

function mapShotProgress(u, mode) {
  const c = THREE.MathUtils.clamp(u, 0.0, 1.0);
  if (mode === 'decelTail') {
    // Starts at steady full speed, gently slows in final 35% after passing Torii
    return c < 0.65 ? c * 1.12 : 0.728 + (1.0 - Math.pow(1.0 - (c - 0.65) / 0.35, 1.8)) * 0.272;
  }
  if (mode === 'settleEnd') {
    // Starts already moving at cut-in and smoothly decelerates to 0 velocity at the final frame!
    return 1.0 - Math.pow(1.0 - c, 1.85);
  }
  return c;
}

const _tourPos = new THREE.Vector3();
const _tourLook = new THREE.Vector3();

export function evaluateTourCamera(simTime, camera) {
  const t = THREE.MathUtils.clamp(simTime, 0.0, TOUR_DURATION);
  let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  for (let i = 0; i < TOUR_SHOTS.length; i++) {
    const s = TOUR_SHOTS[i];
    if (t >= s.t0 && (t < s.t1 || i === TOUR_SHOTS.length - 1)) {
      shot = s;
      break;
    }
  }
  const rawU = (t - shot.t0) / Math.max(shot.t1 - shot.t0, 0.0001);
  const u = mapShotProgress(rawU, shot.mode);

  _tourPos.set(
    THREE.MathUtils.lerp(shot.p0[0], shot.p1[0], u),
    THREE.MathUtils.lerp(shot.p0[1], shot.p1[1], u),
    THREE.MathUtils.lerp(shot.p0[2], shot.p1[2], u)
  );
  _tourLook.set(
    THREE.MathUtils.lerp(shot.l0[0], shot.l1[0], u),
    THREE.MathUtils.lerp(shot.l0[1], shot.l1[1], u),
    THREE.MathUtils.lerp(shot.l0[2], shot.l1[2], u)
  );

  if (Math.abs(camera.fov - shot.fov) > 0.01) {
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
  }
  camera.up.set(0, 1, 0);
  camera.position.copy(_tourPos);
  camera.lookAt(_tourLook);
  camera.updateMatrixWorld(true);
  return _tourLook;
}
