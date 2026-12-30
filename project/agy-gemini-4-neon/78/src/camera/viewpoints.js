import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { WORLD, SATELLITES, SATELLITE_LIST, RING_SEGMENTS, clockToVec3 } from '../config/layout.js';
import { getMainRockRadiusAtY } from '../world/mainIslandRock.js';

function v(x, y, z) {
  return new THREE.Vector3(x, y, z);
}

/**
 * Computes all 16 curated perspective viewpoints specified in docs/plan.md §13.
 */
export function createViewpoints() {
  const airship = SATELLITES.airship.position;
  const bell = SATELLITES.belltower.position;
  const monastery = SATELLITES.monastery.position;
  const waterwheel = SATELLITES.waterwheel.position;
  const lighthouse = SATELLITES.lighthouse.position;
  const ruins = SATELLITES.ruins.position;
  const market = clockToVec3(7.18, 44.5, 4.2);
  const academy = clockToVec3(3.6, 32.0, 10.5);
  const ringMid = RING_SEGMENTS[4].curve.getPointAt(0.5); // Ruins -> Lighthouse scenic curve

  return [
    {
      id: 'panorama',
      name: '全景',
      position: v(24, 80, 274),
      target: v(0, 10, 6),
      minDistance: 95,
      maxDistance: 390,
      maxPolar: Math.PI * 0.57,
    },
    {
      id: 'island-base',
      name: '岛底：晶簇、锚链与神像',
      position: v(-14, -22, 92),
      target: v(0, -18, 32),
      minDistance: 32,
      maxDistance: 165,
      maxPolar: Math.PI * 0.66,
    },
    {
      id: 'city-gate',
      name: '城门与城墙',
      position: v(16, 16, 94),
      target: v(0, 10, 54),
      minDistance: 22,
      maxDistance: 120,
      maxPolar: Math.PI * 0.56,
    },
    {
      id: 'lower-market',
      name: '下城集市',
      position: v(market.x - 16, 18, market.z + 20),
      target: market.clone(),
      minDistance: 14,
      maxDistance: 85,
      maxPolar: Math.PI * 0.48,
    },
    {
      id: 'academy-clock',
      name: '学院庭院与钟楼',
      position: v(academy.x + 28, 31, academy.z + 24),
      target: v(academy.x - 1, 9, academy.z - 2),
      minDistance: 18,
      maxDistance: 95,
      maxPolar: Math.PI * 0.48,
    },
    {
      id: 'grand-staircase',
      name: '大台阶与礼仪广场',
      position: v(12, 23, 44),
      target: v(0, 18.5, 13),
      minDistance: 14,
      maxDistance: 85,
      maxPolar: Math.PI * 0.49,
    },
    {
      id: 'cathedral',
      name: '主殿',
      position: v(26, 44, 42),
      target: v(0, 34, -3),
      minDistance: 24,
      maxDistance: 120,
      maxPolar: Math.PI * 0.52,
    },
    {
      id: 'spire-crystal',
      name: '尖塔与水晶球',
      position: v(16, 74, 17),
      target: WORLD.main.crystalOrbCenter.clone(),
      minDistance: 12,
      maxDistance: 68,
      maxPolar: Math.PI * 0.62,
    },
    {
      id: 'water-system',
      name: '水系：蓄水池至瀑布',
      position: v(-62, 34, -64),
      target: v(-16, 14, -22),
      minDistance: 26,
      maxDistance: 140,
      maxPolar: Math.PI * 0.55,
    },
    {
      id: 'airship-port',
      name: '飞艇港岛',
      position: airship.clone().add(v(-38, 22, 46)),
      target: airship.clone().add(v(-4, 9, 8)),
      minDistance: 20,
      maxDistance: 115,
      maxPolar: Math.PI * 0.58,
    },
    {
      id: 'bell-tower-bridge',
      name: '钟塔岛与悬索桥',
      position: bell.clone().add(v(24, 24, 44)),
      target: bell.clone().add(v(-12, 12, 6)),
      minDistance: 20,
      maxDistance: 125,
      maxPolar: Math.PI * 0.56,
    },
    {
      id: 'monastery',
      name: '修道院岛与葡萄园',
      position: monastery.clone().add(v(-26, 22, 38)),
      target: monastery.clone().add(v(0, 3, 2)),
      minDistance: 18,
      maxDistance: 110,
      maxPolar: Math.PI * 0.54,
    },
    {
      id: 'waterwheel-aqueduct',
      name: '水车岛与渡槽',
      position: waterwheel.clone().add(v(36, 18, 22)),
      target: waterwheel.clone().add(v(2, 5, 10)),
      minDistance: 18,
      maxDistance: 110,
      maxPolar: Math.PI * 0.56,
    },
    {
      id: 'lighthouse',
      name: '灯塔岛',
      position: lighthouse.clone().add(v(-18, 18, 42)),
      target: lighthouse.clone().add(v(0, 11, 2)),
      minDistance: 18,
      maxDistance: 120,
      maxPolar: Math.PI * 0.58,
    },
    {
      id: 'ruins-broken-bridge',
      name: '废墟岛与断桥',
      position: ruins.clone().add(v(22, 18, 38)),
      target: ruins.clone().add(v(-10, 4, -4)),
      minDistance: 18,
      maxDistance: 115,
      maxPolar: Math.PI * 0.55,
    },
    {
      id: 'outer-ring-road',
      name: '外环道路',
      position: ringMid.clone().add(v(42, 32, 48)),
      target: ringMid.clone().add(v(-10, 0, -10)),
      minDistance: 24,
      maxDistance: 165,
      maxPolar: Math.PI * 0.56,
    },
  ];
}

/**
 * Enforces spatial collision safety so the user camera can never clip inside
 * the main rock cone, city decks, grand cathedral, satellite islands, or below the cloud sea.
 */
function clampCameraPosition(camPos) {
  // 1) Never dip underneath the dense cloud deck
  const minCloudY = WORLD.cloudSeaY + 12;
  if (camPos.y < minCloudY) camPos.y = minCloudY;

  // 2) Keep clear of Main Island inverted rock monolith (Y <= 1.0)
  const rXZ = Math.hypot(camPos.x, camPos.z);
  if (camPos.y < 1.5 && camPos.y > WORLD.main.rockBottomY - 6) {
    const rockR = getMainRockRadiusAtY(Math.min(0, camPos.y)) + 4.8;
    if (rXZ < rockR && rXZ > 0.01) {
      const s = rockR / rXZ;
      camPos.x *= s;
      camPos.z *= s;
    }
  }

  // 3) Keep above Lower City deck when inside city wall radius
  if (rXZ < WORLD.main.wallRadius + 1.5 && camPos.y >= 1.5) {
    const minGroundY = rXZ < 28 ? WORLD.main.terraceY + 2.4 : rXZ < 39 ? 8.2 : 4.2;
    if (camPos.y < minGroundY) camPos.y = minGroundY;
  }

  // 4) Keep outside Grand Cathedral main mass volume
  const dxC = camPos.x - WORLD.main.cathedralCenter.x;
  const dzC = camPos.z - WORLD.main.cathedralCenter.z;
  const dC = Math.hypot(dxC, dzC);
  if (camPos.y >= 16.5 && camPos.y <= 53.5 && dC < 14.5) {
    const s = 14.5 / Math.max(0.1, dC);
    camPos.x = WORLD.main.cathedralCenter.x + dxC * s;
    camPos.z = WORLD.main.cathedralCenter.z + dzC * s;
  }

  // 5) Keep clear of each Satellite Island rock cone & deck
  for (const sat of SATELLITE_LIST) {
    const sp = SATELLITES[sat.id].position;
    const dx = camPos.x - sp.x;
    const dz = camPos.z - sp.z;
    const d = Math.hypot(dx, dz);
    if (d < sat.radius + 3.5) {
      if (camPos.y < sp.y + 3.2 && camPos.y > sp.y - sat.rockDepth - 4) {
        if (camPos.y > sp.y - 2.0) {
          camPos.y = sp.y + 3.2;
        } else {
          const s = (sat.radius + 3.5) / Math.max(0.1, d);
          camPos.x = sp.x + dx * s;
          camPos.z = sp.z + dz * s;
        }
      }
    }
  }
}

export function createCameraController(camera, domElement) {
  const viewpoints = createViewpoints();
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.65;
  controls.screenSpacePanning = false;
  controls.minPolarAngle = 0.14;

  let currentIndex = 0;
  let activeBoundsCenter = viewpoints[0].target.clone();
  let panLimit = 55;

  // Smooth camera flight transition state
  const flight = {
    active: false,
    elapsed: 0,
    duration: 1.45,
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
    arcLift: 8.0,
  };

  let onChangeCallback = null;

  function applyViewpointImmediate(index) {
    currentIndex = (index + viewpoints.length) % viewpoints.length;
    const vp = viewpoints[currentIndex];
    flight.active = false;
    camera.position.copy(vp.position);
    controls.target.copy(vp.target);
    controls.minDistance = vp.minDistance;
    controls.maxDistance = vp.maxDistance;
    controls.maxPolarAngle = vp.maxPolar;
    activeBoundsCenter.copy(vp.target);
    panLimit = vp.id === 'panorama' ? 75 : 32;
    controls.update();
    if (onChangeCallback) onChangeCallback(currentIndex, vp);
  }

  function flyTo(index) {
    const nextIdx = (index + viewpoints.length) % viewpoints.length;
    const vp = viewpoints[nextIdx];
    currentIndex = nextIdx;

    flight.active = true;
    flight.elapsed = 0;
    flight.fromPos.copy(camera.position);
    flight.toPos.copy(vp.position);
    flight.fromTarget.copy(controls.target);
    flight.toTarget.copy(vp.target);

    const dist = flight.fromPos.distanceTo(flight.toPos);
    flight.duration = THREE.MathUtils.clamp(1.0 + dist * 0.0045, 1.15, 2.2);
    flight.arcLift = Math.min(26, dist * 0.11);

    controls.minDistance = vp.minDistance;
    controls.maxDistance = vp.maxDistance;
    controls.maxPolarAngle = vp.maxPolar;
    activeBoundsCenter.copy(vp.target);
    panLimit = vp.id === 'panorama' ? 75 : 32;

    if (onChangeCallback) onChangeCallback(currentIndex, vp);
  }

  // Cancel flight cleanly if user grabs the canvas directly
  controls.addEventListener('start', () => {
    flight.active = false;
  });

  function update(dt) {
    if (flight.active) {
      flight.elapsed += dt;
      const rawT = Math.min(1, flight.elapsed / flight.duration);
      // Smooth quintic ease-in-out
      const ease = rawT < 0.5
        ? 4 * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      camera.position.lerpVectors(flight.fromPos, flight.toPos, ease);
      // Gentle upward arc prevents clipping through city spires during long hops
      camera.position.y += Math.sin(rawT * Math.PI) * flight.arcLift;
      controls.target.lerpVectors(flight.fromTarget, flight.toTarget, ease);
      clampCameraPosition(camera.position);

      if (rawT >= 1) {
        flight.active = false;
      }
      camera.lookAt(controls.target);
      return;
    }

    controls.update();

    // Clamp pan target within reasonable distance of active viewpoint anchor
    const panOffset = controls.target.clone().sub(activeBoundsCenter);
    if (panOffset.length() > panLimit) {
      panOffset.setLength(panLimit);
      controls.target.copy(activeBoundsCenter).add(panOffset);
    }
    clampCameraPosition(camera.position);
    camera.lookAt(controls.target);
  }

  applyViewpointImmediate(0);

  return {
    viewpoints,
    controls,
    getCurrentIndex: () => currentIndex,
    flyTo,
    applyViewpointImmediate,
    update,
    onChange(cb) {
      onChangeCallback = cb;
      cb(currentIndex, viewpoints[currentIndex]);
    },
    setEnabled(enabled) {
      controls.enabled = enabled;
      if (!enabled) flight.active = false;
    },
  };
}
