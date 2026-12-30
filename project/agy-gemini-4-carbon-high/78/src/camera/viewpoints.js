import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  WORLD,
  SATELLITE_ISLANDS,
  SATELLITE_MAP,
  getMainIslandGroundY,
} from '../world/constants.js';
import { clamp, lerp, smootherstep } from '../utils/math.js';

export const VIEWPOINTS = [
  {
    id: 'panorama',
    name: '全景',
    position: [-72, 128, 412],
    target: [0, 8, -12],
    fov: 45,
    minDist: 140,
    maxDist: 680,
    maxPolar: Math.PI * 0.62,
  },
  {
    id: 'under_island',
    name: '岛底：晶簇、锚链与守护神像',
    position: [-24, -62, 128],
    target: [0, -52, 46],
    fov: 48,
    minDist: 36,
    maxDist: 230,
    maxPolar: Math.PI * 0.78,
  },
  {
    id: 'city_gate',
    name: '城门与城墙',
    position: [-22, 15, 144],
    target: [0, 8, 101],
    fov: 46,
    minDist: 22,
    maxDist: 140,
    maxPolar: Math.PI * 0.60,
  },
  {
    id: 'market',
    name: '下城集市',
    position: [-8, 22, 96],
    target: [-23, 8, 77],
    fov: 48,
    minDist: 14,
    maxDist: 95,
    maxPolar: Math.PI * 0.49,
  },
  {
    id: 'academy',
    name: '学院庭院与钟楼',
    position: [18, 36, 49],
    target: [38, 23, 18],
    fov: 46,
    minDist: 16,
    maxDist: 110,
    maxPolar: Math.PI * 0.49,
  },
  {
    id: 'grand_stairs',
    name: '大台阶与礼仪广场',
    position: [-14, 28, 72],
    target: [0, 34, 20],
    fov: 46,
    minDist: 16,
    maxDist: 120,
    maxPolar: Math.PI * 0.50,
  },
  {
    id: 'cathedral',
    name: '主殿',
    position: [-36, 58, 38],
    target: [0, 52, -9],
    fov: 46,
    minDist: 28,
    maxDist: 170,
    maxPolar: Math.PI * 0.54,
  },
  {
    id: 'spire_orb',
    name: '尖塔与水晶球',
    position: [-18, 109, 13],
    target: [0, 104, -10],
    fov: 44,
    minDist: 14,
    maxDist: 110,
    maxPolar: Math.PI * 0.66,
  },
  {
    id: 'water_system',
    name: '水系：从蓄水池到层层瀑布',
    position: [86, 48, 44],
    target: [32, 22, -6],
    fov: 46,
    minDist: 26,
    maxDist: 200,
    maxPolar: Math.PI * 0.56,
  },
  {
    id: 'airship_port',
    name: '飞艇港岛',
    position: [
      SATELLITE_MAP.airship.center.x - 42,
      SATELLITE_MAP.airship.yTop + 24,
      SATELLITE_MAP.airship.center.z + 52,
    ],
    target: [
      SATELLITE_MAP.airship.center.x + 2,
      SATELLITE_MAP.airship.yTop + 12,
      SATELLITE_MAP.airship.center.z + 4,
    ],
    fov: 46,
    minDist: 24,
    maxDist: 170,
    maxPolar: Math.PI * 0.56,
  },
  {
    id: 'bell_tower_island',
    name: '钟塔岛与悬索桥',
    position: [145, 27, -52],
    target: [
      SATELLITE_MAP.belltower.center.x - 8,
      SATELLITE_MAP.belltower.yTop + 14,
      SATELLITE_MAP.belltower.center.z + 6,
    ],
    fov: 46,
    minDist: 24,
    maxDist: 175,
    maxPolar: Math.PI * 0.58,
  },
  {
    id: 'monastery_island',
    name: '修道院岛与葡萄园',
    position: [
      SATELLITE_MAP.monastery.center.x + 32,
      SATELLITE_MAP.monastery.yTop + 24,
      SATELLITE_MAP.monastery.center.z + 48,
    ],
    target: [
      SATELLITE_MAP.monastery.center.x,
      SATELLITE_MAP.monastery.yTop + 5,
      SATELLITE_MAP.monastery.center.z,
    ],
    fov: 46,
    minDist: 22,
    maxDist: 160,
    maxPolar: Math.PI * 0.56,
  },
  {
    id: 'waterwheel_island',
    name: '水车岛与渡槽',
    position: [-52, 64, -206],
    target: [0, 49, -228],
    fov: 46,
    minDist: 24,
    maxDist: 175,
    maxPolar: Math.PI * 0.58,
  },
  {
    id: 'lighthouse_island',
    name: '灯塔岛',
    position: [
      SATELLITE_MAP.lighthouse.center.x + 48,
      SATELLITE_MAP.lighthouse.yTop + 26,
      SATELLITE_MAP.lighthouse.center.z + 46,
    ],
    target: [
      SATELLITE_MAP.lighthouse.center.x,
      SATELLITE_MAP.lighthouse.yTop + 14,
      SATELLITE_MAP.lighthouse.center.z,
    ],
    fov: 46,
    minDist: 22,
    maxDist: 175,
    maxPolar: Math.PI * 0.58,
  },
  {
    id: 'ruins_island',
    name: '废墟岛与断桥',
    position: [148, 8, 114],
    target: [184, -8, 108],
    fov: 46,
    minDist: 20,
    maxDist: 165,
    maxPolar: Math.PI * 0.58,
  },
  {
    id: 'outer_ring',
    name: '外环道路',
    position: [248, -2, 214],
    target: [172, -16, 198],
    fov: 47,
    minDist: 24,
    maxDist: 210,
    maxPolar: Math.PI * 0.60,
  },
];

/**
 * Spatial collision guard preventing the interactive camera from clipping inside
 * the Main Island rock/terraces, Grand Cathedral, Satellite Islands, or below the Cloud Sea.
 */
export function enforceCameraClearance(pos) {
  // 1. Keep above deep cloud floor
  if (pos.y < WORLD.CLOUD_SEA_Y + 6.0) {
    pos.y = WORLD.CLOUD_SEA_Y + 6.0;
  }

  // 2. Main Island terrain + inverted rock cone repulsion
  const rMain = Math.hypot(pos.x, pos.z);
  if (pos.y >= -1.0 && rMain < WORLD.ROCK_TOP_RADIUS + 2.0) {
    const minGroundY = getMainIslandGroundY(pos.x, pos.z) + 3.2;
    if (pos.y < minGroundY) {
      pos.y = minGroundY;
    }
  } else if (pos.y < -1.0 && pos.y > -WORLD.ROCK_DEPTH - 6.0) {
    const tDown = clamp(-pos.y / WORLD.ROCK_DEPTH, 0, 1);
    const coneR =
      WORLD.ROCK_TOP_RADIUS * ((1 - Math.pow(tDown, 1.32)) * 0.82 + (1 - tDown) * 0.18 + 0.02) + 6.5;
    if (rMain < coneR && rMain > 1e-3) {
      const s = coneR / rMain;
      pos.x *= s;
      pos.z *= s;
    }
  }

  // 3. Grand Cathedral & Spire solid bounding envelope
  const dxCat = pos.x - WORLD.CATHEDRAL_CENTER.x;
  const dzCat = pos.z - WORLD.CATHEDRAL_CENTER.z;
  const rCat = Math.hypot(dxCat, dzCat);
  if (pos.y >= 30.0 && pos.y < 76.0 && rCat < 24.5) {
    const pushR = 24.5 / Math.max(0.1, rCat);
    pos.x = WORLD.CATHEDRAL_CENTER.x + dxCat * pushR;
    pos.z = WORLD.CATHEDRAL_CENTER.z + dzCat * pushR;
  } else if (pos.y >= 76.0 && pos.y < 113.0 && rCat < 11.2) {
    const pushR = 11.2 / Math.max(0.1, rCat);
    pos.x = WORLD.CATHEDRAL_CENTER.x + dxCat * pushR;
    pos.z = WORLD.CATHEDRAL_CENTER.z + dzCat * pushR;
  }

  // 4. Six Satellite Islands rock cones & top decks
  for (const isl of SATELLITE_ISLANDS) {
    const dx = pos.x - isl.center.x;
    const dz = pos.z - isl.center.z;
    const r = Math.hypot(dx, dz);
    if (r < isl.rTop + 4.5) {
      if (pos.y >= isl.yTop - 1.5 && pos.y < isl.yTop + 3.2) {
        pos.y = isl.yTop + 3.2;
      } else if (pos.y < isl.yTop - 1.5 && pos.y > isl.yTop - isl.rockDepth - 3.0) {
        const tDown = clamp((isl.yTop - pos.y) / isl.rockDepth, 0, 1);
        const coneR = isl.rTop * (1 - tDown * 0.92) + 4.5;
        if (r < coneR && r > 1e-3) {
          pos.x = isl.center.x + (dx / r) * coneR;
          pos.z = isl.center.z + (dz / r) * coneR;
        }
      }
    }
  }
}

export function createViewpointController(camera, domElement, onViewpointChanged) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.68;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.65;
  controls.minPolarAngle = 0.10;
  controls.maxPolarAngle = Math.PI * 0.62;

  let currentIndex = 0;
  let flight = null;

  function applyLimits(vp) {
    controls.minDistance = vp.minDist ?? 18;
    controls.maxDistance = vp.maxDist ?? 500;
    controls.maxPolarAngle = vp.maxPolar ?? Math.PI * 0.58;
  }

  function selectViewpoint(indexOrId, { immediate = false } = {}) {
    let idx =
      typeof indexOrId === 'number'
        ? indexOrId
        : VIEWPOINTS.findIndex((v) => v.id === indexOrId);
    if (idx < 0) idx = 0;
    idx = ((idx % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    currentIndex = idx;
    const vp = VIEWPOINTS[idx];

    const dstPos = new THREE.Vector3(...vp.position);
    const dstTarget = new THREE.Vector3(...vp.target);

    if (immediate) {
      flight = null;
      camera.fov = vp.fov ?? 45;
      camera.updateProjectionMatrix();
      camera.position.copy(dstPos);
      controls.target.copy(dstTarget);
      applyLimits(vp);
      controls.update();
    } else {
      flight = {
        elapsed: 0,
        duration: 1.45,
        srcPos: camera.position.clone(),
        dstPos,
        srcTarget: controls.target.clone(),
        dstTarget,
        srcFov: camera.fov,
        dstFov: vp.fov ?? 45,
        vp,
      };
      // Widen limits temporarily during smooth flight
      controls.minDistance = 4;
      controls.maxDistance = 1200;
      controls.maxPolarAngle = Math.PI * 0.88;
    }

    if (onViewpointChanged) {
      onViewpointChanged(vp, idx);
    }
  }

  // Initialize on Panorama viewpoint immediately
  selectViewpoint(0, { immediate: true });

  function update(dt) {
    if (!controls.enabled) return;

    if (flight) {
      flight.elapsed += dt;
      const rawT = clamp(flight.elapsed / flight.duration, 0, 1);
      const u = smootherstep(0, 1, rawT);

      // Arc around Main Island horizontally + gentle vertical clearance lift so flight never cuts through rock
      const a0 = Math.atan2(flight.srcPos.x, flight.srcPos.z);
      const a1 = Math.atan2(flight.dstPos.x, flight.dstPos.z);
      let dAng = a1 - a0;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;

      const r0 = Math.hypot(flight.srcPos.x, flight.srcPos.z);
      const r1 = Math.hypot(flight.dstPos.x, flight.dstPos.z);
      const curAng = a0 + dAng * u;
      // Extra radial & vertical arc bulge when flying large angular spans across the city
      const arcMag = Math.abs(dAng) / Math.PI;
      const curR = lerp(r0, r1, u) + Math.sin(u * Math.PI) * arcMag * 65.0;
      const curY = lerp(flight.srcPos.y, flight.dstPos.y, u) + Math.sin(u * Math.PI) * arcMag * 28.0;

      camera.position.set(Math.sin(curAng) * curR, curY, Math.cos(curAng) * curR);
      enforceCameraClearance(camera.position);

      controls.target.lerpVectors(flight.srcTarget, flight.dstTarget, u);
      camera.fov = lerp(flight.srcFov, flight.dstFov, u);
      camera.updateProjectionMatrix();

      if (rawT >= 1) {
        camera.position.copy(flight.dstPos);
        controls.target.copy(flight.dstTarget);
        applyLimits(flight.vp);
        flight = null;
      }
      controls.update();
    } else {
      controls.update();
      enforceCameraClearance(camera.position);
    }
  }

  return {
    controls,
    viewpoints: VIEWPOINTS,
    getCurrentIndex: () => currentIndex,
    getCurrentViewpoint: () => VIEWPOINTS[currentIndex],
    selectViewpoint,
    stepViewpoint: (delta) => selectViewpoint(currentIndex + delta),
    cancelFlight: () => {
      flight = null;
    },
    update,
  };
}
