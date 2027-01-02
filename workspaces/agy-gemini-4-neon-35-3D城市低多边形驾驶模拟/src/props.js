import * as THREE from 'three';
import {
  CITY_CONFIG,
  CAR_CONFIG,
  SPAWN_CONFIG,
  createRng,
  getHeadingVectors,
  clamp,
  lerp,
} from './config.js';

/**
 * PolyDrive City — Interactive Street Props (Knockable Traffic Cones & Floating Golden Coins)
 *
 * Exports:
 *   createProps(scene, colliders = []) => {
 *     group, cones, coins, update, setNightFactor, reset, getStats, getMinimapCoins
 *   }
 */
export function createProps(scene, colliders = []) {
  const group = new THREE.Group();
  group.name = 'PropsGroup';

  const rng = createRng(CITY_CONFIG.SEED + 4099);
  const initialColliders = Array.isArray(colliders) ? colliders : [];

  // -------------------- Collider AABB Helper --------------------
  function readColliderAABB(c) {
    if (!c) return null;
    if (
      typeof c.minX === 'number' &&
      typeof c.maxX === 'number' &&
      typeof c.minZ === 'number' &&
      typeof c.maxZ === 'number'
    ) {
      return c;
    }
    if (c.min && c.max) {
      return {
        minX: c.min.x,
        maxX: c.max.x,
        minZ: c.min.z,
        maxZ: c.max.z,
        maxY: typeof c.max.y === 'number' ? c.max.y : undefined,
      };
    }
    if (typeof c.x === 'number' && typeof c.z === 'number') {
      const hw =
        typeof c.halfW === 'number'
          ? c.halfW
          : typeof c.halfWidth === 'number'
            ? c.halfWidth
            : (c.width || 0) * 0.5;
      const hd =
        typeof c.halfD === 'number'
          ? c.halfD
          : typeof c.halfDepth === 'number'
            ? c.halfDepth
            : (c.depth || 0) * 0.5;
      if (hw > 0 && hd > 0) {
        return {
          minX: c.x - hw,
          maxX: c.x + hw,
          minZ: c.z - hd,
          maxZ: c.z + hd,
          maxY: typeof c.height === 'number' ? c.height : undefined,
        };
      }
    }
    return null;
  }

  function isBlockedByColliders(x, z, margin, colliderList) {
    const bound = CITY_CONFIG.WORLD_BOUND - Math.max(margin, 1.0);
    if (Math.abs(x) > bound || Math.abs(z) > bound) return true;
    for (let i = 0; i < colliderList.length; i++) {
      const box = readColliderAABB(colliderList[i]);
      if (!box) continue;
      if (
        x >= box.minX - margin &&
        x <= box.maxX + margin &&
        z >= box.minZ - margin &&
        z <= box.maxZ + margin
      ) {
        return true;
      }
    }
    return false;
  }

  function isTooCloseToSpawn(x, z, minDist) {
    const dx = x - SPAWN_CONFIG.x;
    const dz = z - SPAWN_CONFIG.z;
    return dx * dx + dz * dz < minDist * minDist;
  }

  // =========================================================================
  // 1. BRIGHT ORANGE KNOCKABLE TRAFFIC CONES (Shared Geometries & Materials)
  // =========================================================================
  const CONE_RADIUS = 0.34;
  const CONE_HEIGHT = 0.85;
  const CONE_GRAVITY = -22.0;
  const CONE_RESTITUTION = 0.48;
  const CONE_REST_Y_TUMBLED = 0.28;

  const coneBaseGeo = new THREE.BoxGeometry(0.54, 0.065, 0.54);
  const coneBodyGeo = new THREE.CylinderGeometry(0.055, 0.22, 0.785, 8);
  // Reflective stripes flush over tapered octagonal cone surface (r(u) = 0.22 - 0.165*u + 0.0045)
  const coneStripeLowerGeo = new THREE.CylinderGeometry(0.1552, 0.1849, 0.142, 8, 1, true);
  const coneStripeUpperGeo = new THREE.CylinderGeometry(0.1024, 0.1288, 0.126, 8, 1, true);

  const coneBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1f242d,
    roughness: 0.86,
    metalness: 0.08,
    flatShading: true,
  });

  const coneBodyMat = new THREE.MeshStandardMaterial({
    color: 0xff5e00,
    roughness: 0.45,
    metalness: 0.05,
    emissive: 0xff4500,
    emissiveIntensity: 0.0,
    flatShading: true,
  });

  const coneStripeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.15,
    emissive: 0xffffff,
    emissiveIntensity: 0.06,
    flatShading: true,
  });

  function buildConeMesh() {
    const coneGroup = new THREE.Group();
    coneGroup.rotation.order = 'YXZ';

    const baseMesh = new THREE.Mesh(coneBaseGeo, coneBaseMat);
    baseMesh.position.y = 0.0325;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    coneGroup.add(baseMesh);

    const bodyMesh = new THREE.Mesh(coneBodyGeo, coneBodyMat);
    bodyMesh.position.y = 0.065 + 0.785 * 0.5;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    coneGroup.add(bodyMesh);

    const stripeLower = new THREE.Mesh(coneStripeLowerGeo, coneStripeMat);
    stripeLower.position.y = 0.065 + 0.259;
    coneGroup.add(stripeLower);

    const stripeUpper = new THREE.Mesh(coneStripeUpperGeo, coneStripeMat);
    stripeUpper.position.y = 0.065 + 0.518;
    coneGroup.add(stripeUpper);

    return coneGroup;
  }

  // Strategic clusters of 56 cones along avenue edges, park corners, chicanes & intersections
  const coneCandidates = [
    // 1. Welcoming line of 4 cones along right edge of spawn boulevard ahead of (25, 48)
    { x: 29.5, z: 36, crisp: true },
    { x: 29.5, z: 33, crisp: true },
    { x: 29.5, z: 30, crisp: true },
    { x: 29.5, z: 27, crisp: true },

    // 2. Central Park North avenue edge (z = -25)
    { x: 14.0, z: -29.5 },
    { x: 10.5, z: -29.5 },
    { x: 7.0, z: -29.5 },
    { x: 3.5, z: -29.5 },

    // 3. Central Park West avenue edge (x = -25)
    { x: -29.5, z: -12.0 },
    { x: -29.5, z: -8.5 },
    { x: -29.5, z: -5.0 },
    { x: -29.5, z: -1.5 },

    // 4. Central Park South avenue edge (z = 25)
    { x: -14.0, z: 29.5 },
    { x: -10.5, z: 29.5 },
    { x: -7.0, z: 29.5 },
    { x: -3.5, z: 29.5 },

    // 5. North Main Boulevard roadwork chicane (x = 25, ahead of Central Park)
    { x: 29.5, z: -35.0 },
    { x: 27.8, z: -38.8 },
    { x: 26.2, z: -42.6 },
    { x: 27.8, z: -46.2 },

    // 6. South-East commercial strip (x = 75)
    { x: 79.5, z: 16.0 },
    { x: 79.5, z: 12.5 },
    { x: 79.5, z: 9.0 },
    { x: 79.5, z: 5.5 },

    // 7. East Midtown avenue edge (z = -25)
    { x: 42.0, z: -29.5 },
    { x: 45.5, z: -29.5 },
    { x: 49.0, z: -29.5 },
    { x: 52.5, z: -29.5 },

    // 8. West Midtown avenue edge (z = 25)
    { x: -42.0, z: 20.5 },
    { x: -45.5, z: 20.5 },
    { x: -49.0, z: 20.5 },
    { x: -52.5, z: 20.5 },

    // 9. North-West roadwork chicane (x = -75)
    { x: -79.5, z: -35.0 },
    { x: -77.8, z: -38.5 },
    { x: -76.4, z: -42.0 },
    { x: -78.0, z: -45.5 },

    // 10. South-West corner guard (x = -75)
    { x: -79.5, z: 62.0 },
    { x: -79.5, z: 65.5 },
    { x: -79.5, z: 69.0 },

    // 11. North-East uptown chicane (x = 75)
    { x: 70.5, z: -88.0 },
    { x: 72.5, z: -92.0 },
    { x: 74.4, z: -96.0 },
    { x: 72.5, z: -100.0 },

    // 12. South boulevard edge (z = 75)
    { x: -8.0, z: 79.5 },
    { x: -4.2, z: 79.5 },
    { x: -0.4, z: 79.5 },

    // 13. North crosstown line (z = -75)
    { x: -8.0, z: -79.5 },
    { x: -4.5, z: -79.5 },
    { x: -1.0, z: -79.5 },
    { x: 2.5, z: -79.5 },

    // 14. Far East avenue strip (x = 125)
    { x: 129.5, z: -10.0 },
    { x: 129.5, z: -6.0 },
    { x: 129.5, z: -2.0 },

    // 15. Far West avenue strip (x = -125)
    { x: -129.5, z: 10.0 },
    { x: -129.5, z: 6.0 },
    { x: -129.5, z: 2.0 },
  ];

  const cones = [];
  const conesGroup = new THREE.Group();
  conesGroup.name = 'TrafficCones';
  group.add(conesGroup);

  for (let i = 0; i < coneCandidates.length; i++) {
    const spec = coneCandidates[i];
    const jitter = spec.crisp ? 0.04 : 0.14;
    const x = spec.x + (rng() - 0.5) * 2 * jitter;
    const z = spec.z + (rng() - 0.5) * 2 * jitter;

    if (isTooCloseToSpawn(x, z, 5.2)) continue;
    if (isBlockedByColliders(x, z, 0.72, initialColliders)) continue;

    // Prevent overlapping an already placed cone
    let overlaps = false;
    for (let j = 0; j < cones.length; j++) {
      const dx = cones[j].initX - x;
      const dz = cones[j].initZ - z;
      if (dx * dx + dz * dz < 1.0) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const initRy = spec.crisp ? (rng() - 0.5) * 0.25 : rng() * Math.PI * 2;
    const mesh = buildConeMesh();
    mesh.position.set(x, 0, z);
    mesh.rotation.set(0, initRy, 0);
    conesGroup.add(mesh);

    cones.push({
      mesh,
      initX: x,
      initZ: z,
      initRy,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: initRy,
      rz: 0,
      avx: 0,
      avy: 0,
      avz: 0,
      knocked: false,
      active: false,
      hitCooldown: 0,
      radius: CONE_RADIUS,
      height: CONE_HEIGHT,
    });
  }

  // =========================================================================
  // 2. FLOATING GOLDEN COLLECTIBLE COINS (Shared Geometries & Materials)
  // =========================================================================
  const COIN_BASE_Y = 1.15;
  const COIN_BOB_AMP = 0.22;
  const COIN_BOB_SPEED = 3.0;
  const COIN_SPIN_SPEED = 2.6;
  const COIN_PICKUP_RADIUS = 2.45;
  const COIN_PICKUP_RADIUS_SQ = COIN_PICKUP_RADIUS * COIN_PICKUP_RADIUS;

  const coinBodyGeo = new THREE.CylinderGeometry(0.72, 0.72, 0.16, 12);
  const coinRimGeo = new THREE.TorusGeometry(0.71, 0.095, 6, 12);
  const coinEmblemGeo = new THREE.OctahedronGeometry(0.34, 0);
  const coinRingGeo = new THREE.RingGeometry(0.56, 0.88, 16);

  const coinBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffca28,
    metalness: 0.72,
    roughness: 0.2,
    emissive: 0xd97706,
    emissiveIntensity: 0.38,
    flatShading: true,
  });

  const coinRimMat = new THREE.MeshStandardMaterial({
    color: 0xffd54f,
    metalness: 0.78,
    roughness: 0.18,
    emissive: 0xe68a00,
    emissiveIntensity: 0.34,
    flatShading: true,
  });

  const coinEmblemMat = new THREE.MeshStandardMaterial({
    color: 0xfff3a1,
    metalness: 0.65,
    roughness: 0.15,
    emissive: 0xffb703,
    emissiveIntensity: 0.46,
    flatShading: true,
  });

  const coinRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd54f,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  function buildCoinVisuals() {
    const coinGroup = new THREE.Group();

    const body = new THREE.Mesh(coinBodyGeo, coinBodyMat);
    body.rotation.x = Math.PI * 0.5; // Stand upright so Y-rotation spins like an arcade coin
    body.castShadow = true;
    coinGroup.add(body);

    const rim = new THREE.Mesh(coinRimGeo, coinRimMat);
    coinGroup.add(rim);

    const emblem = new THREE.Mesh(coinEmblemGeo, coinEmblemMat);
    emblem.scale.set(0.82, 1.15, 0.38); // Flattened diamond protruding cleanly on both faces
    coinGroup.add(emblem);

    const ring = new THREE.Mesh(coinRingGeo, coinRingMat);
    ring.rotation.x = -Math.PI * 0.5;

    return { mesh: coinGroup, ring };
  }

  // 36 golden coins along spawn boulevard, Central Park circuit, midtown apexes & outer avenues
  const coinCandidates = [
    // Opening spawn boulevard ahead of (25, 48)
    { x: 25, z: 34 },
    { x: 25, z: 10 },
    { x: 25, z: -10 },
    { x: 25, z: -50 },

    // Scenic ring around Central Park (x/z = ±25)
    { x: 10, z: -25 },
    { x: -10, z: -25 },
    { x: -25, z: -25 },
    { x: -25, z: -10 },
    { x: -25, z: 10 },
    { x: -10, z: 25 },
    { x: 10, z: 25 },

    // Midtown sweeping corner apexes & avenues (±75 ring)
    { x: 50, z: -25 },
    { x: 75, z: -25 },
    { x: 75, z: 0 },
    { x: 75, z: 25 },
    { x: 50, z: 75 },
    { x: 0, z: 75 },
    { x: -50, z: 75 },
    { x: -75, z: 50 },
    { x: -75, z: 0 },
    { x: -75, z: -50 },
    { x: -50, z: -75 },
    { x: 0, z: -75 },
    { x: 50, z: -75 },

    // Outer skyline avenues & drift intersections (±125 loop)
    { x: 75, z: -75 },
    { x: 125, z: -75 },
    { x: 125, z: -25 },
    { x: 125, z: 25 },
    { x: 125, z: 75 },
    { x: 75, z: 125 },
    { x: 0, z: 125 },
    { x: -75, z: 125 },
    { x: -125, z: 75 },
    { x: -125, z: 0 },
    { x: -125, z: -75 },
    { x: 0, z: -125 },
  ];

  const coins = [];
  const minimapCoins = [];
  const coinsGroup = new THREE.Group();
  coinsGroup.name = 'CollectibleCoins';
  group.add(coinsGroup);

  for (let i = 0; i < coinCandidates.length; i++) {
    const { x, z } = coinCandidates[i];
    if (isTooCloseToSpawn(x, z, 6.0)) continue;
    if (isBlockedByColliders(x, z, 1.0, initialColliders)) continue;

    const { mesh, ring } = buildCoinVisuals();
    const phase = i * 0.55 + rng() * 0.4;
    const initRy = rng() * Math.PI * 2;

    mesh.position.set(x, COIN_BASE_Y, z);
    mesh.rotation.y = initRy;
    ring.position.set(x, 0.05, z);

    coinsGroup.add(mesh);
    coinsGroup.add(ring);

    const coinObj = {
      mesh,
      ring,
      x,
      y: COIN_BASE_Y,
      z,
      ry: initRy,
      initRy,
      phase,
      collected: false,
    };
    coins.push(coinObj);
    minimapCoins.push({ x, z, collected: false });
  }

  if (scene) {
    scene.add(group);
  }

  // -------------------- Counters & Runtime State --------------------
  let coinsCollected = 0;
  let conesKnocked = 0;
  let internalElapsed = 0;

  // -------------------- Cone Collision & Physics Helpers --------------------
  function resolveConeColliderBounce(cone, colliderList) {
    if (!colliderList || colliderList.length === 0) return;
    const r = cone.radius;
    const rSq = r * r;

    for (let i = 0; i < colliderList.length; i++) {
      const box = readColliderAABB(colliderList[i]);
      if (!box) continue;
      const topY =
        typeof box.maxY === 'number'
          ? box.maxY
          : typeof box.height === 'number'
            ? box.height
            : Infinity;
      if (cone.y > topY + 0.25) continue;

      const cx = clamp(cone.x, box.minX, box.maxX);
      const cz = clamp(cone.z, box.minZ, box.maxZ);
      const dx = cone.x - cx;
      const dz = cone.z - cz;
      const distSq = dx * dx + dz * dz;

      if (distSq >= rSq) continue;

      let nx = 0;
      let nz = 0;
      let penetration = 0;

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        nz = dz / dist;
        penetration = r - dist;
      } else {
        // Cone center ended up inside AABB: push out along nearest face
        const dLeft = Math.abs(cone.x - box.minX);
        const dRight = Math.abs(box.maxX - cone.x);
        const dNorth = Math.abs(cone.z - box.minZ);
        const dSouth = Math.abs(box.maxZ - cone.z);
        const minPen = Math.min(dLeft, dRight, dNorth, dSouth);
        if (minPen === dLeft) {
          nx = -1;
          penetration = dLeft + r;
        } else if (minPen === dRight) {
          nx = 1;
          penetration = dRight + r;
        } else if (minPen === dNorth) {
          nz = -1;
          penetration = dNorth + r;
        } else {
          nz = 1;
          penetration = dSouth + r;
        }
      }

      cone.x += nx * penetration;
      cone.z += nz * penetration;

      const vn = cone.vx * nx + cone.vz * nz;
      if (vn < 0) {
        cone.vx -= 1.52 * vn * nx;
        cone.vz -= 1.52 * vn * nz;
        cone.avx += nz * (-vn) * 0.6;
        cone.avz -= nx * (-vn) * 0.6;
      }
    }
  }

  function updateCones(stepDt, carState, activeColliders, onEvent) {
    const hitHalfW = CAR_CONFIG.HALF_WIDTH + 0.36;
    const hitHalfL = CAR_CONFIG.HALF_LENGTH + 0.36;
    const worldLimit = CITY_CONFIG.WORLD_BOUND - CONE_RADIUS;

    let hasCar = false;
    let carX = 0;
    let carZ = 0;
    let carVx = 0;
    let carVz = 0;
    let carSpeed = 0;
    let fwdX = 0;
    let fwdZ = -1;
    let rightX = 1;
    let rightZ = 0;

    if (carState && typeof carState.x === 'number' && typeof carState.z === 'number') {
      hasCar = true;
      carX = carState.x;
      carZ = carState.z;
      const vecs = getHeadingVectors(carState.heading || 0);
      fwdX = vecs.fwdX;
      fwdZ = vecs.fwdZ;
      rightX = vecs.rightX;
      rightZ = vecs.rightZ;
      carVx = typeof carState.vx === 'number' ? carState.vx : fwdX * (carState.speed || 0);
      carVz = typeof carState.vz === 'number' ? carState.vz : fwdZ * (carState.speed || 0);
      carSpeed = Math.hypot(carVx, carVz);
    }

    // 1. Check car-to-cone collisions
    if (hasCar) {
      for (let i = 0; i < cones.length; i++) {
        const cone = cones[i];
        if (cone.hitCooldown > 0) {
          cone.hitCooldown = Math.max(0, cone.hitCooldown - stepDt);
          continue;
        }
        if (cone.y >= 1.5) continue;

        const dx = cone.x - carX;
        const dz = cone.z - carZ;
        // Fast broad-phase reject
        if (dx * dx + dz * dz > 16.0) continue;

        const localRight = dx * rightX + dz * rightZ;
        const localFwd = dx * fwdX + dz * fwdZ;

        if (Math.abs(localRight) <= hitHalfW && Math.abs(localFwd) <= hitHalfL) {
          const dist = Math.hypot(dx, dz);
          const radX = dist > 0.001 ? dx / dist : fwdX;
          const radZ = dist > 0.001 ? dz / dist : fwdZ;

          const sideBias = clamp(localRight / hitHalfW, -1, 1) * 0.45;
          let dirX;
          let dirZ;

          if (carSpeed > 0.8) {
            const velDirX = carVx / carSpeed;
            const velDirZ = carVz / carSpeed;
            dirX = velDirX * 0.65 + radX * 0.35 + rightX * sideBias * 0.4;
            dirZ = velDirZ * 0.65 + radZ * 0.35 + rightZ * sideBias * 0.4;
          } else {
            dirX = radX;
            dirZ = radZ;
          }

          const dirLen = Math.hypot(dirX, dirZ);
          if (dirLen > 1e-4) {
            dirX /= dirLen;
            dirZ /= dirLen;
          } else {
            dirX = fwdX;
            dirZ = fwdZ;
          }

          const jitterA = rng();
          const jitterB = rng();
          const jitterC = rng();

          const launchSpeed = clamp(
            Math.max(6.0, carSpeed * 1.38 + 4.8) * (0.92 + jitterA * 0.18),
            6.0,
            52.0
          );

          cone.vx = dirX * launchSpeed;
          cone.vz = dirZ * launchSpeed;
          cone.vy = clamp(4.5 + carSpeed * 0.26 + jitterB * 1.6, 4.5, 11.5);

          const spinScale = clamp(launchSpeed / 12.0, 0.9, 2.8);
          cone.avx = (dirZ * 9.5 + (jitterA - 0.5) * 8.0) * spinScale;
          cone.avy = ((localRight >= 0 ? -1 : 1) * 6.5 + (jitterB - 0.5) * 7.0) * spinScale;
          cone.avz = (-dirX * 9.5 + (jitterC - 0.5) * 8.0) * spinScale;

          // Nudge gently clear of hood overlap
          cone.x += radX * 0.14;
          cone.z += radZ * 0.14;
          cone.y = Math.max(cone.y, 0.08);
          cone.active = true;
          cone.hitCooldown = 0.12;

          if (!cone.knocked) {
            cone.knocked = true;
            conesKnocked++;
            const intensity = clamp(carSpeed / 26.0, 0.22, 1.0);
            if (typeof onEvent === 'function') {
              onEvent({
                type: 'cone',
                intensity,
                x: cone.x,
                y: cone.y + 0.4,
                z: cone.z,
                conesKnocked,
              });
            }
          }
        }
      }
    }

    // 2. Cone-to-cone domino bumps (only iterate active moving cones)
    const minConeDist = CONE_RADIUS * 2.0;
    const minConeDistSq = minConeDist * minConeDist;

    for (let i = 0; i < cones.length; i++) {
      const a = cones[i];
      if (!a.active) continue;
      const speedSqA = a.vx * a.vx + a.vz * a.vz;
      if (speedSqA < 2.25) continue;

      for (let j = 0; j < cones.length; j++) {
        if (i === j) continue;
        const b = cones[j];
        if (Math.abs(a.y - b.y) > 0.85) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minConeDistSq) continue;

        let nx;
        let nz;
        let dist;
        if (distSq > 1e-6) {
          dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
        } else {
          const speedA = Math.sqrt(speedSqA);
          dist = 0;
          nx = a.vx / speedA;
          nz = a.vz / speedA;
        }

        const relVn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (relVn <= 0.1) continue;

        const overlap = minConeDist - dist;
        b.x += nx * overlap * 0.7;
        b.z += nz * overlap * 0.7;
        a.x -= nx * overlap * 0.3;
        a.z -= nz * overlap * 0.3;

        const impulse = Math.max(relVn * 0.82, 4.2);
        b.vx += nx * impulse;
        b.vz += nz * impulse;
        b.vy = Math.max(b.vy, clamp(3.4 + relVn * 0.24, 3.4, 7.6));

        a.vx -= nx * relVn * 0.35;
        a.vz -= nz * relVn * 0.35;

        b.avx += nz * impulse * 1.15;
        b.avz -= nx * impulse * 1.15;
        b.avy += (nx - nz) * 4.5;
        b.active = true;

        if (!b.knocked) {
          b.knocked = true;
          conesKnocked++;
          const intensity = clamp(relVn / 22.0, 0.18, 0.85);
          if (typeof onEvent === 'function') {
            onEvent({
              type: 'cone',
              intensity,
              x: b.x,
              y: b.y + 0.4,
              z: b.z,
              conesKnocked,
            });
          }
        }
      }
    }

    // 3. Integrate physics & bounce for active cones only (sleeping cones cost ~0 CPU)
    const airDamp = Math.exp(-0.28 * stepDt);
    const slideDamp = Math.exp(-5.4 * stepDt);
    const spinDamp = Math.exp(-6.2 * stepDt);

    for (let i = 0; i < cones.length; i++) {
      const cone = cones[i];
      if (!cone.active) continue;

      // Gravity & integration
      cone.vy += CONE_GRAVITY * stepDt;
      cone.x += cone.vx * stepDt;
      cone.y += cone.vy * stepDt;
      cone.z += cone.vz * stepDt;

      cone.rx += cone.avx * stepDt;
      cone.ry += cone.avy * stepDt;
      cone.rz += cone.avz * stepDt;

      cone.vx *= airDamp;
      cone.vz *= airDamp;

      // Ground bounce & resting height (only when descending/resting so upward launch is never clipped)
      const restY = cone.knocked ? CONE_REST_Y_TUMBLED : 0.0;
      let grounded = false;

      if (cone.y <= restY && cone.vy <= 0) {
        cone.y = restY;
        if (cone.vy < -1.1) {
          cone.vy = -cone.vy * CONE_RESTITUTION;
          cone.vx *= 0.78;
          cone.vz *= 0.78;
          cone.avx *= 0.72;
          cone.avy *= 0.75;
          cone.avz *= 0.72;
        } else {
          cone.vy = 0;
          grounded = true;
          cone.vx *= slideDamp;
          cone.vz *= slideDamp;
          cone.avx *= spinDamp;
          cone.avy *= spinDamp;
          cone.avz *= spinDamp;

          // Gently settle knocked cone onto its side (avoid balancing upright/upside-down at y=0.28)
          if (cone.knocked) {
            const upY = Math.cos(cone.rx) * Math.cos(cone.rz);
            if (Math.abs(upY) > 0.22) {
              // Wrap rx to [-PI, PI]
              let wrappedRx = ((cone.rx + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
              const targetRx = wrappedRx >= 0 ? 1.66 : -1.66;
              wrappedRx += (targetRx - wrappedRx) * Math.min(1, 7.5 * stepDt);
              cone.rx = wrappedRx;
            }
          }
        }
      }

      // World boundary bounce
      if (cone.x < -worldLimit) {
        cone.x = -worldLimit;
        cone.vx = Math.abs(cone.vx) * 0.55;
        cone.avz -= cone.vx * 0.4;
      } else if (cone.x > worldLimit) {
        cone.x = worldLimit;
        cone.vx = -Math.abs(cone.vx) * 0.55;
        cone.avz -= cone.vx * 0.4;
      }

      if (cone.z < -worldLimit) {
        cone.z = -worldLimit;
        cone.vz = Math.abs(cone.vz) * 0.55;
        cone.avx += cone.vz * 0.4;
      } else if (cone.z > worldLimit) {
        cone.z = worldLimit;
        cone.vz = -Math.abs(cone.vz) * 0.55;
        cone.avx += cone.vz * 0.4;
      }

      // Building / obstacle AABB bounce
      resolveConeColliderBounce(cone, activeColliders);

      // Sleep check
      if (grounded) {
        const linSpeedSq = cone.vx * cone.vx + cone.vz * cone.vz;
        const angSpeedSq = cone.avx * cone.avx + cone.avy * cone.avy + cone.avz * cone.avz;
        const upY = Math.cos(cone.rx) * Math.cos(cone.rz);
        const settledPosture = !cone.knocked || Math.abs(upY) <= 0.25;

        if (linSpeedSq < 0.015 && angSpeedSq < 0.06 && settledPosture) {
          cone.vx = 0;
          cone.vy = 0;
          cone.vz = 0;
          cone.avx = 0;
          cone.avy = 0;
          cone.avz = 0;
          cone.y = restY;
          cone.active = false;
        }
      }

      cone.mesh.position.set(cone.x, cone.y, cone.z);
      cone.mesh.rotation.set(cone.rx, cone.ry, cone.rz);
    }
  }

  // -------------------- Coin Animation & Pickup --------------------
  function updateCoins(stepDt, time, carState, onEvent) {
    const hasCar = carState && typeof carState.x === 'number' && typeof carState.z === 'number';
    const carX = hasCar ? carState.x : 0;
    const carZ = hasCar ? carState.z : 0;
    const totalCoins = coins.length;

    for (let i = 0; i < totalCoins; i++) {
      const coin = coins[i];
      if (coin.collected) continue;

      coin.ry += COIN_SPIN_SPEED * stepDt;
      const wave = Math.sin(time * COIN_BOB_SPEED + coin.phase);
      coin.y = COIN_BASE_Y + wave * COIN_BOB_AMP;

      coin.mesh.position.y = coin.y;
      coin.mesh.rotation.y = coin.ry;

      const ringScale = 1.0 + wave * 0.08;
      coin.ring.scale.set(ringScale, ringScale, 1.0);

      if (hasCar) {
        const dx = coin.x - carX;
        const dz = coin.z - carZ;
        if (dx * dx + dz * dz < COIN_PICKUP_RADIUS_SQ) {
          coin.collected = true;
          coin.mesh.visible = false;
          coin.ring.visible = false;
          minimapCoins[i].collected = true;
          coinsCollected++;

          if (typeof onEvent === 'function') {
            onEvent({
              type: 'coin',
              x: coin.x,
              y: coin.y,
              z: coin.z,
              coinsCollected,
              totalCoins,
            });
          }
        }
      }
    }
  }

  // -------------------- Public API --------------------
  function update(dt, elapsed, carState, updateColliders, onEvent) {
    const stepDt = clamp(typeof dt === 'number' ? dt : 0, 0, 0.05);
    if (typeof elapsed === 'number') {
      internalElapsed = elapsed;
    } else {
      internalElapsed += stepDt;
    }

    const activeColliders = Array.isArray(updateColliders) ? updateColliders : initialColliders;

    updateCones(stepDt, carState, activeColliders, onEvent);
    updateCoins(stepDt, internalElapsed, carState, onEvent);
  }

  function setNightFactor(t) {
    const nf = clamp(typeof t === 'number' ? t : 0, 0, 1);

    // Boost reflective white stripes & subtle safety-orange readability on cones at night
    coneStripeMat.emissiveIntensity = lerp(0.06, 0.92, nf);
    coneBodyMat.emissiveIntensity = lerp(0.0, 0.14, nf);

    // Boost golden coin emissive gleam & asphalt glow ring at night
    coinBodyMat.emissiveIntensity = lerp(0.38, 1.05, nf);
    coinRimMat.emissiveIntensity = lerp(0.34, 0.95, nf);
    coinEmblemMat.emissiveIntensity = lerp(0.46, 1.18, nf);
    coinRingMat.opacity = lerp(0.44, 0.74, nf);
  }

  function reset() {
    coinsCollected = 0;
    conesKnocked = 0;

    for (let i = 0; i < cones.length; i++) {
      const cone = cones[i];
      cone.x = cone.initX;
      cone.y = 0;
      cone.z = cone.initZ;
      cone.vx = 0;
      cone.vy = 0;
      cone.vz = 0;
      cone.rx = 0;
      cone.ry = cone.initRy;
      cone.rz = 0;
      cone.avx = 0;
      cone.avy = 0;
      cone.avz = 0;
      cone.knocked = false;
      cone.active = false;
      cone.hitCooldown = 0;
      cone.mesh.position.set(cone.initX, 0, cone.initZ);
      cone.mesh.rotation.set(0, cone.initRy, 0);
    }

    for (let i = 0; i < coins.length; i++) {
      const coin = coins[i];
      coin.collected = false;
      coin.y = COIN_BASE_Y;
      coin.ry = coin.initRy;
      coin.mesh.visible = true;
      coin.mesh.position.set(coin.x, COIN_BASE_Y, coin.z);
      coin.mesh.rotation.y = coin.initRy;
      coin.ring.visible = true;
      coin.ring.scale.set(1, 1, 1);
      minimapCoins[i].collected = false;
    }
  }

  function getStats() {
    return {
      coinsCollected,
      totalCoins: coins.length,
      conesKnocked,
      totalCones: cones.length,
    };
  }

  function getMinimapCoins() {
    return minimapCoins;
  }

  return {
    group,
    cones,
    coins,
    update,
    setNightFactor,
    reset,
    getStats,
    getMinimapCoins,
  };
}
