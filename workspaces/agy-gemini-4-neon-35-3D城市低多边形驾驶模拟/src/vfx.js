import * as THREE from 'three';
import { clamp } from './config.js';

/**
 * PolyDrive City — Visual Effects System (Pooled, Zero GC Churn)
 *
 * Includes:
 *  1. Drift tire smoke puffs (billowing low-poly icosahedrons)
 *  2. Persistent fading asphalt skid-mark ribbons (ring-buffered quads)
 *  3. Impact sparks, golden coin burst ring, and traffic-cone dust puffs
 *  4. Day/Night visibility adaptation & full reset support
 */

const _VFX_SMOKE_POOL_SIZE = 160;
const _VFX_SKID_POOL_SIZE = 260;
const _VFX_BURST_POOL_SIZE = 96;

const _VFX_SKID_Y = 0.026;
const _VFX_SKID_BASE_WIDTH = 0.32;
const _VFX_SKID_TARGET_WIDTH = 0.30;
const _VFX_SKID_WIDTH_SCALE = _VFX_SKID_TARGET_WIDTH / _VFX_SKID_BASE_WIDTH;
const _VFX_SKID_MIN_DIST = 0.28;
const _VFX_SKID_MAX_DIST = 4.5;
const _VFX_SKID_OVERLAP = 0.08;
const _VFX_SKID_LIFETIME = 4.8;
const _VFX_SKID_FADE_TAIL = 2.2;

const _VFX_BURST_KIND_SPARK = 0;
const _VFX_BURST_KIND_COIN = 1;
const _VFX_BURST_KIND_CONE = 2;

const _VFX_SPARK_GRAVITY = -18.0;
const _VFX_COIN_GRAVITY = -8.5;
const _VFX_CONE_GRAVITY = -4.5;

const _VFX_COLOR_SMOKE_DAY = 0xdce2ea;
const _VFX_COLOR_SMOKE_NIGHT = 0xb8c4d9;
const _VFX_COLOR_SMOKE_EMISSIVE_NIGHT = 0x4b5f7e;
const _VFX_COLOR_SKID = 0x12151a;

const _VFX_COLOR_SPARK_AMBER = 0xffb703;
const _VFX_COLOR_SPARK_YELLOW = 0xfff3b0;
const _VFX_COLOR_COIN_GOLD = 0xffd166;
const _VFX_COLOR_COIN_GLINT = 0xfff3b0;
const _VFX_COLOR_CONE_ORANGE = 0xff7b39;
const _VFX_COLOR_CONE_WHITE = 0xf8fafc;

function _vfxRandRange(min, max) {
  return min + Math.random() * (max - min);
}

function _vfxReadWheelPos(src, out) {
  if (src && typeof src.x === 'number' && typeof src.z === 'number') {
    out.x = src.x;
    out.y = typeof src.y === 'number' ? src.y : 0.36;
    out.z = src.z;
    out.valid = Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
    return out.valid;
  }
  if (Array.isArray(src) && src.length >= 3) {
    out.x = src[0];
    out.y = src[1];
    out.z = src[2];
    out.valid = Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z);
    return out.valid;
  }
  out.valid = false;
  return false;
}

export function createVfx(scene) {
  const group = new THREE.Group();
  group.name = 'VfxGroup';

  const smokeGroup = new THREE.Group();
  smokeGroup.name = 'VfxSmokeGroup';
  group.add(smokeGroup);

  const skidGroup = new THREE.Group();
  skidGroup.name = 'VfxSkidGroup';
  group.add(skidGroup);

  const burstGroup = new THREE.Group();
  burstGroup.name = 'VfxBurstGroup';
  group.add(burstGroup);

  if (scene) {
    scene.add(group);
  }

  // Reusable scratch objects (zero per-frame allocations)
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _dirVec = new THREE.Vector3();

  const _daySmokeColor = new THREE.Color(_VFX_COLOR_SMOKE_DAY);
  const _nightSmokeColor = new THREE.Color(_VFX_COLOR_SMOKE_NIGHT);
  const _curSmokeColor = new THREE.Color(_VFX_COLOR_SMOKE_DAY);

  const _daySmokeEmissive = new THREE.Color(0x000000);
  const _nightSmokeEmissive = new THREE.Color(_VFX_COLOR_SMOKE_EMISSIVE_NIGHT);
  const _curSmokeEmissive = new THREE.Color(0x000000);

  const _currWheels = [
    { x: 0, y: 0, z: 0, valid: false },
    { x: 0, y: 0, z: 0, valid: false },
  ];
  const _prevWheels = [
    { x: 0, y: 0, z: 0, valid: false },
    { x: 0, y: 0, z: 0, valid: false },
  ];

  // Night lighting factor state
  let nightFactor = 0;
  let smokeEmissiveIntensity = 0;
  let smokeOpacityScale = 1.0;

  // Counters & ring cursors
  let activeSmokeCount = 0;
  let activeSkidCount = 0;
  let activeBurstCount = 0;
  let totalSmokeEmitted = 0;
  let totalSkidsEmitted = 0;

  let smokeCursor = 0;
  let skidCursor = 0;
  let burstCursor = 0;
  let smokeEmitAccum = 0;
  let smokeWheelToggle = 0;
  let wasEmittingSmoke = false;

  // =========================================================================
  // 1. PRE-ALLOCATED DRIFT TIRE SMOKE POOL
  // =========================================================================
  const smokeGeo = new THREE.IcosahedronGeometry(0.42, 0);
  const smokePool = new Array(_VFX_SMOKE_POOL_SIZE);

  for (let i = 0; i < _VFX_SMOKE_POOL_SIZE; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: _VFX_COLOR_SMOKE_DAY,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.94,
      metalness: 0.0,
      flatShading: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(smokeGeo, mat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 2;
    smokeGroup.add(mesh);

    smokePool[i] = {
      mesh,
      mat,
      active: false,
      age: 0,
      life: 0.85,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      rvx: 0,
      rvy: 0,
      rvz: 0,
      startScale: 0.45,
      endScale: 2.2,
      baseOpacity: 0.58,
    };
  }

  // =========================================================================
  // 2. PRE-ALLOCATED PERSISTENT FADING SKID MARK POOL (RING BUFFER)
  // =========================================================================
  const skidGeo = new THREE.PlaneGeometry(_VFX_SKID_BASE_WIDTH, 1.0);
  skidGeo.rotateX(-Math.PI / 2); // Flat on XZ plane, normal pointing +Y, length along local Z
  const skidPool = new Array(_VFX_SKID_POOL_SIZE);

  for (let i = 0; i < _VFX_SKID_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: _VFX_COLOR_SKID,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(skidGeo, mat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    skidGroup.add(mesh);

    skidPool[i] = {
      mesh,
      mat,
      active: false,
      age: 0,
      life: _VFX_SKID_LIFETIME,
      initialOpacity: 0.45,
      yOffset: _VFX_SKID_Y + (i & 3) * 0.0003,
    };
  }

  // =========================================================================
  // 3. PRE-ALLOCATED BURST PARTICLE POOL (SPARKS, COINS, CONE PUFFS)
  // =========================================================================
  const burstGeo = new THREE.OctahedronGeometry(0.14, 0);
  const burstPool = new Array(_VFX_BURST_POOL_SIZE);

  for (let i = 0; i < _VFX_BURST_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: _VFX_COLOR_SPARK_AMBER,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(burstGeo, mat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 3;
    burstGroup.add(mesh);

    burstPool[i] = {
      mesh,
      mat,
      active: false,
      kind: _VFX_BURST_KIND_SPARK,
      age: 0,
      life: 0.5,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      rvx: 0,
      rvy: 0,
      rvz: 0,
      gravity: _VFX_SPARK_GRAVITY,
      drag: 1.1,
      bounces: false,
      startScale: 1.0,
      endScale: 0.1,
      baseOpacity: 1.0,
    };
  }

  // =========================================================================
  // INTERNAL POOL ALLOCATORS & SPAWNERS
  // =========================================================================
  function _acquireSmokeSlot() {
    for (let k = 0; k < _VFX_SMOKE_POOL_SIZE; k++) {
      const idx = (smokeCursor + k) % _VFX_SMOKE_POOL_SIZE;
      const slot = smokePool[idx];
      if (!slot.active) {
        smokeCursor = (idx + 1) % _VFX_SMOKE_POOL_SIZE;
        slot.active = true;
        activeSmokeCount++;
        return slot;
      }
    }
    const slot = smokePool[smokeCursor];
    smokeCursor = (smokeCursor + 1) % _VFX_SMOKE_POOL_SIZE;
    return slot;
  }

  function _acquireBurstSlot() {
    for (let k = 0; k < _VFX_BURST_POOL_SIZE; k++) {
      const idx = (burstCursor + k) % _VFX_BURST_POOL_SIZE;
      const slot = burstPool[idx];
      if (!slot.active) {
        burstCursor = (idx + 1) % _VFX_BURST_POOL_SIZE;
        slot.active = true;
        activeBurstCount++;
        return slot;
      }
    }
    const slot = burstPool[burstCursor];
    burstCursor = (burstCursor + 1) % _VFX_BURST_POOL_SIZE;
    return slot;
  }

  function _spawnSmokePuff(wheelPos, outDirX, outDirZ, carVx, carVz, intensity) {
    const slot = _acquireSmokeSlot();
    const spawnY = Math.max(0.16, wheelPos.y * 0.55) + _vfxRandRange(0.0, 0.12);

    slot.age = 0;
    slot.life = _vfxRandRange(0.65, 1.05);
    slot.x = wheelPos.x + _vfxRandRange(-0.15, 0.15);
    slot.y = spawnY;
    slot.z = wheelPos.z + _vfxRandRange(-0.15, 0.15);

    const outSpeed = _vfxRandRange(0.45, 1.15) * (0.75 + 0.45 * intensity);
    slot.vx = carVx * 0.14 + outDirX * outSpeed + _vfxRandRange(-0.75, 0.75);
    slot.vy = _vfxRandRange(1.1, 2.4);
    slot.vz = carVz * 0.14 + outDirZ * outSpeed + _vfxRandRange(-0.75, 0.75);

    slot.rx = _vfxRandRange(0, Math.PI * 2);
    slot.ry = _vfxRandRange(0, Math.PI * 2);
    slot.rz = _vfxRandRange(0, Math.PI * 2);
    slot.rvx = _vfxRandRange(-1.5, 1.5);
    slot.rvy = _vfxRandRange(-1.5, 1.5);
    slot.rvz = _vfxRandRange(-1.5, 1.5);

    slot.startScale = _vfxRandRange(0.42, 0.52);
    slot.endScale = _vfxRandRange(2.05, 2.35) * (0.88 + 0.18 * intensity);
    slot.baseOpacity = 0.58;

    slot.mat.color.copy(_curSmokeColor);
    slot.mat.emissive.copy(_curSmokeEmissive);
    slot.mat.emissiveIntensity = smokeEmissiveIntensity;
    slot.mat.opacity = slot.baseOpacity * smokeOpacityScale;

    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);
    slot.mesh.scale.setScalar(slot.startScale);
    slot.mesh.visible = true;

    totalSmokeEmitted++;
  }

  function _stampSkidSegment(prevPos, currPos, driftIntensity) {
    const dx = currPos.x - prevPos.x;
    const dz = currPos.z - prevPos.z;
    const distSq = dx * dx + dz * dz;

    if (distSq < _VFX_SKID_MIN_DIST * _VFX_SKID_MIN_DIST) {
      return false; // Wait until tire travels at least 0.28m from anchor
    }

    const dist = Math.sqrt(distSq);
    if (dist > _VFX_SKID_MAX_DIST) {
      // Discontinuity / teleport: re-anchor without stretching a giant ribbon
      prevPos.x = currPos.x;
      prevPos.y = currPos.y;
      prevPos.z = currPos.z;
      return false;
    }

    const slot = skidPool[skidCursor];
    skidCursor = (skidCursor + 1) % _VFX_SKID_POOL_SIZE;
    if (!slot.active) {
      slot.active = true;
      activeSkidCount++;
    }

    const midX = (prevPos.x + currPos.x) * 0.5;
    const midZ = (prevPos.z + currPos.z) * 0.5;
    const yaw = Math.atan2(dx, dz);

    slot.age = 0;
    slot.life = _VFX_SKID_LIFETIME;
    slot.initialOpacity = 0.55 * Math.max(0.55, driftIntensity || 0.7);

    slot.mat.opacity = slot.initialOpacity;
    slot.mesh.position.set(midX, slot.yOffset, midZ);
    slot.mesh.rotation.set(0, yaw, 0);
    slot.mesh.scale.set(_VFX_SKID_WIDTH_SCALE, 1, dist + _VFX_SKID_OVERLAP);
    slot.mesh.visible = true;

    prevPos.x = currPos.x;
    prevPos.y = currPos.y;
    prevPos.z = currPos.z;

    totalSkidsEmitted++;
    return true;
  }

  function _clearPrevWheels() {
    _prevWheels[0].valid = false;
    _prevWheels[1].valid = false;
  }

  // =========================================================================
  // PUBLIC BURST EMITTERS
  // =========================================================================
  function emitCollisionSparks(x, y, z, normalX, normalZ, intensity = 0.85) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;

    const sy = Math.max(0.16, Number.isFinite(y) ? y : 0.55);
    const normIntensity = clamp(Number.isFinite(intensity) ? intensity : 0.85, 0.15, 1.5);
    const count = Math.round(14 + clamp(normIntensity, 0, 1) * 8); // 14..22 sparks

    let nx = Number.isFinite(normalX) ? normalX : 0;
    let nz = Number.isFinite(normalZ) ? normalZ : 0;
    const nLen = Math.hypot(nx, nz);
    const hasNormal = nLen > 1e-4;
    if (hasNormal) {
      nx /= nLen;
      nz /= nLen;
    }
    const tx = -nz;
    const tz = nx;

    const speedBoost = 0.65 + 0.5 * normIntensity;

    for (let i = 0; i < count; i++) {
      const slot = _acquireBurstSlot();
      slot.kind = _VFX_BURST_KIND_SPARK;
      slot.age = 0;
      slot.life = _vfxRandRange(0.36, 0.68);
      slot.gravity = _VFX_SPARK_GRAVITY;
      slot.drag = 1.05;
      slot.bounces = true;

      slot.x = x + _vfxRandRange(-0.18, 0.18);
      slot.y = sy + _vfxRandRange(-0.1, 0.22);
      slot.z = z + _vfxRandRange(-0.18, 0.18);

      if (hasNormal) {
        const outVel = _vfxRandRange(3.4, 10.4) * speedBoost;
        const tanVel = _vfxRandRange(-4.8, 4.8) * speedBoost;
        slot.vx = nx * outVel + tx * tanVel;
        slot.vz = nz * outVel + tz * tanVel;
      } else {
        const ang = Math.random() * Math.PI * 2;
        const spd = _vfxRandRange(3.5, 9.5) * speedBoost;
        slot.vx = Math.cos(ang) * spd;
        slot.vz = Math.sin(ang) * spd;
      }
      slot.vy = _vfxRandRange(2.8, 8.2) * (0.72 + 0.36 * normIntensity);

      slot.startScale = _vfxRandRange(0.75, 1.25);
      slot.endScale = 0.12;
      slot.baseOpacity = 1.0;

      slot.mat.color.setHex(Math.random() < 0.58 ? _VFX_COLOR_SPARK_AMBER : _VFX_COLOR_SPARK_YELLOW);
      slot.mat.opacity = 1.0;

      slot.mesh.position.set(slot.x, slot.y, slot.z);
      _dirVec.set(slot.vx, slot.vy, slot.vz);
      const speed = _dirVec.length();
      if (speed > 1e-4) {
        _dirVec.divideScalar(speed);
        slot.mesh.quaternion.setFromUnitVectors(_upAxis, _dirVec);
      }
      slot.mesh.scale.set(0.45 * slot.startScale, (1.65 + speed * 0.12) * slot.startScale, 0.45 * slot.startScale);
      slot.mesh.visible = true;
    }
  }

  function emitCoinBurst(x, y, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;

    const sy = Math.max(0.35, Number.isFinite(y) ? y : 1.05);
    const count = 16;

    for (let i = 0; i < count; i++) {
      const slot = _acquireBurstSlot();
      slot.kind = _VFX_BURST_KIND_COIN;
      slot.age = 0;
      slot.life = _vfxRandRange(0.5, 0.78);
      slot.gravity = _VFX_COIN_GRAVITY;
      slot.drag = 2.15;
      slot.bounces = false;

      const angle = (i / count) * Math.PI * 2 + _vfxRandRange(-0.14, 0.14);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const ringRadius = 0.24;

      slot.x = x + cosA * ringRadius;
      slot.y = sy + _vfxRandRange(-0.08, 0.16);
      slot.z = z + sinA * ringRadius;

      const radialSpeed = (i % 2 === 0 ? 4.4 : 3.2) + _vfxRandRange(0.0, 1.15);
      slot.vx = cosA * radialSpeed;
      slot.vy = _vfxRandRange(3.6, 6.2);
      slot.vz = sinA * radialSpeed;

      slot.rx = _vfxRandRange(0, Math.PI * 2);
      slot.ry = _vfxRandRange(0, Math.PI * 2);
      slot.rz = _vfxRandRange(0, Math.PI * 2);
      slot.rvx = _vfxRandRange(-8.0, 8.0);
      slot.rvy = _vfxRandRange(-9.0, 9.0);
      slot.rvz = _vfxRandRange(-8.0, 8.0);

      slot.startScale = _vfxRandRange(1.05, 1.48);
      slot.endScale = 0.05;
      slot.baseOpacity = 1.0;

      slot.mat.color.setHex(i % 4 === 0 ? _VFX_COLOR_COIN_GLINT : _VFX_COLOR_COIN_GOLD);
      slot.mat.opacity = 1.0;

      slot.mesh.position.set(slot.x, slot.y, slot.z);
      slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  function emitConePuff(x, y, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;

    const sy = Math.max(0.22, Number.isFinite(y) ? y : 0.45);
    const count = 8;

    for (let i = 0; i < count; i++) {
      const slot = _acquireBurstSlot();
      slot.kind = _VFX_BURST_KIND_CONE;
      slot.age = 0;
      slot.life = _vfxRandRange(0.38, 0.62);
      slot.gravity = _VFX_CONE_GRAVITY;
      slot.drag = 3.2;
      slot.bounces = false;

      const angle = (i / count) * Math.PI * 2 + _vfxRandRange(-0.28, 0.28);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const radialSpeed = _vfxRandRange(1.9, 4.1);

      slot.x = x + cosA * 0.16;
      slot.y = sy + _vfxRandRange(-0.08, 0.18);
      slot.z = z + sinA * 0.16;

      slot.vx = cosA * radialSpeed;
      slot.vy = _vfxRandRange(1.8, 3.8);
      slot.vz = sinA * radialSpeed;

      slot.rx = _vfxRandRange(0, Math.PI * 2);
      slot.ry = _vfxRandRange(0, Math.PI * 2);
      slot.rz = _vfxRandRange(0, Math.PI * 2);
      slot.rvx = _vfxRandRange(-5.5, 5.5);
      slot.rvy = _vfxRandRange(-5.5, 5.5);
      slot.rvz = _vfxRandRange(-5.5, 5.5);

      slot.startScale = _vfxRandRange(1.05, 1.35);
      slot.endScale = _vfxRandRange(2.0, 2.45);
      slot.baseOpacity = 0.88;

      // 6 safety-orange puffs + 2 crisp white reflective-stripe puffs
      slot.mat.color.setHex(i % 4 === 3 ? _VFX_COLOR_CONE_WHITE : _VFX_COLOR_CONE_ORANGE);
      slot.mat.opacity = slot.baseOpacity;

      slot.mesh.position.set(slot.x, slot.y, slot.z);
      slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  // =========================================================================
  // PER-FRAME UPDATE (ZERO ALLOCATIONS)
  // =========================================================================
  function update(dt, carState, rearWheelPositions) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const stepDt = dt > 0.1 ? 0.1 : dt;

    // 1. Parse current rear wheel world positions (if supplied)
    let hasWheels = false;
    if (rearWheelPositions && rearWheelPositions.length >= 2) {
      const ok0 = _vfxReadWheelPos(rearWheelPositions[0], _currWheels[0]);
      const ok1 = _vfxReadWheelPos(rearWheelPositions[1], _currWheels[1]);
      hasWheels = ok0 && ok1;
    }

    // 2. Emit tire smoke & stamp skid marks from both rear wheels
    if (carState && hasWheels) {
      const speed = Number.isFinite(carState.speed) ? carState.speed : 0;
      const isDrifting = Boolean(carState.isDrifting);
      const handbrakeActive = Boolean(carState.handbrakeActive);
      const isBraking = Boolean(carState.isBraking);
      const rawIntensity = Number.isFinite(carState.driftIntensity) ? carState.driftIntensity : 0;

      // --- Drift Tire Smoke Emission ---
      const shouldEmitSmoke = isDrifting || (handbrakeActive && speed > 5);
      if (shouldEmitSmoke) {
        const intensity = clamp(
          rawIntensity > 0 ? rawIntensity : clamp((speed - 5) / 18, 0.35, 1.0),
          0.2,
          1.0
        );
        const emitRate = 25 + 23 * intensity; // 25..48 puffs/sec across both rear tires

        if (!wasEmittingSmoke) {
          // Prime accumulator so drift onset immediately puffs from both tires
          smokeEmitAccum = Math.max(smokeEmitAccum, 1.6);
          wasEmittingSmoke = true;
        }
        smokeEmitAccum += emitRate * stepDt;

        // Compute outward unit vector along the rear axle (left -> right)
        let axleX = _currWheels[1].x - _currWheels[0].x;
        let axleZ = _currWheels[1].z - _currWheels[0].z;
        const axleLen = Math.hypot(axleX, axleZ);
        if (axleLen > 1e-4) {
          axleX /= axleLen;
          axleZ /= axleLen;
        } else {
          axleX = 1;
          axleZ = 0;
        }

        const carVx = Number.isFinite(carState.vx) ? carState.vx : 0;
        const carVz = Number.isFinite(carState.vz) ? carState.vz : 0;

        let spawnedThisFrame = 0;
        while (smokeEmitAccum >= 1.0 && spawnedThisFrame < 6) {
          smokeEmitAccum -= 1.0;
          const wIdx = smokeWheelToggle;
          smokeWheelToggle = 1 - smokeWheelToggle;
          const sideSign = wIdx === 0 ? -1 : 1;
          _spawnSmokePuff(
            _currWheels[wIdx],
            axleX * sideSign,
            axleZ * sideSign,
            carVx,
            carVz,
            intensity
          );
          spawnedThisFrame++;
        }
        if (smokeEmitAccum > 2.0) {
          smokeEmitAccum = 2.0;
        }
      } else {
        smokeEmitAccum = 0;
        wasEmittingSmoke = false;
      }

      // --- Persistent Asphalt Skid Mark Stamping ---
      const shouldLaySkids = isDrifting || (isBraking && speed > 10);
      if (shouldLaySkids) {
        for (let w = 0; w < 2; w++) {
          const curr = _currWheels[w];
          const prev = _prevWheels[w];
          if (!prev.valid) {
            prev.x = curr.x;
            prev.y = curr.y;
            prev.z = curr.z;
            prev.valid = true;
          } else {
            _stampSkidSegment(prev, curr, rawIntensity);
          }
        }
      } else {
        _clearPrevWheels();
      }
    } else {
      smokeEmitAccum = 0;
      wasEmittingSmoke = false;
      _clearPrevWheels();
    }

    // 3. Advance active smoke particles
    if (activeSmokeCount > 0) {
      const horizDamp = Math.exp(-2.35 * stepDt);
      const vertDamp = Math.exp(-0.5 * stepDt);

      for (let i = 0; i < _VFX_SMOKE_POOL_SIZE; i++) {
        const slot = smokePool[i];
        if (!slot.active) continue;

        slot.age += stepDt;
        if (slot.age >= slot.life) {
          slot.active = false;
          slot.mesh.visible = false;
          slot.mat.opacity = 0;
          activeSmokeCount--;
          continue;
        }

        const u = slot.age / slot.life;
        slot.vx *= horizDamp;
        slot.vz *= horizDamp;
        slot.vy *= vertDamp;

        slot.x += slot.vx * stepDt;
        slot.y += slot.vy * stepDt;
        slot.z += slot.vz * stepDt;

        slot.rx += slot.rvx * stepDt;
        slot.ry += slot.rvy * stepDt;
        slot.rz += slot.rvz * stepDt;

        // Smooth ease-out billow expansion from ~0.45 up to ~2.2
        const inv = 1 - u;
        const grow = 1 - inv * Math.sqrt(inv);
        const scale = slot.startScale + (slot.endScale - slot.startScale) * grow;

        // Smooth fade from 0.58 down to 0 over particle lifetime
        const fade = inv * (1 - u * 0.35);
        slot.mat.opacity = slot.baseOpacity * smokeOpacityScale * fade;

        slot.mesh.position.set(slot.x, slot.y, slot.z);
        slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);
        slot.mesh.scale.setScalar(scale);
      }
    }

    // 4. Advance active skid marks (hold full opacity, then smoothly fade over last 2.2s)
    if (activeSkidCount > 0) {
      for (let i = 0; i < _VFX_SKID_POOL_SIZE; i++) {
        const slot = skidPool[i];
        if (!slot.active) continue;

        slot.age += stepDt;
        if (slot.age >= slot.life) {
          slot.active = false;
          slot.mesh.visible = false;
          slot.mat.opacity = 0;
          activeSkidCount--;
          continue;
        }

        const remaining = slot.life - slot.age;
        if (remaining < _VFX_SKID_FADE_TAIL) {
          const fade = clamp(remaining / _VFX_SKID_FADE_TAIL, 0, 1);
          slot.mat.opacity = slot.initialOpacity * fade;
        }
      }
    }

    // 5. Advance active burst particles (sparks, coin sparkles, cone puffs)
    if (activeBurstCount > 0) {
      for (let i = 0; i < _VFX_BURST_POOL_SIZE; i++) {
        const slot = burstPool[i];
        if (!slot.active) continue;

        slot.age += stepDt;
        if (slot.age >= slot.life) {
          slot.active = false;
          slot.mesh.visible = false;
          slot.mat.opacity = 0;
          activeBurstCount--;
          continue;
        }

        const u = slot.age / slot.life;
        const dragFactor = Math.exp(-slot.drag * stepDt);

        slot.vx *= dragFactor;
        slot.vz *= dragFactor;
        slot.vy += slot.gravity * stepDt;

        slot.x += slot.vx * stepDt;
        slot.y += slot.vy * stepDt;
        slot.z += slot.vz * stepDt;

        if (slot.bounces && slot.y < 0.06 && slot.vy < 0) {
          slot.y = 0.06;
          slot.vy = -slot.vy * 0.48;
          slot.vx *= 0.72;
          slot.vz *= 0.72;
        }

        slot.mesh.position.set(slot.x, slot.y, slot.z);

        if (slot.kind === _VFX_BURST_KIND_SPARK) {
          const inv = 1 - u;
          const s = slot.endScale + (slot.startScale - slot.endScale) * inv;
          _dirVec.set(slot.vx, slot.vy, slot.vz);
          const spd = _dirVec.length();
          if (spd > 1e-4) {
            _dirVec.divideScalar(spd);
            slot.mesh.quaternion.setFromUnitVectors(_upAxis, _dirVec);
          }
          const streakLen = (1.35 + spd * 0.14) * s;
          slot.mesh.scale.set(0.45 * s, streakLen, 0.45 * s);
          slot.mat.opacity = u < 0.55 ? slot.baseOpacity : slot.baseOpacity * ((1 - u) / 0.45);
        } else if (slot.kind === _VFX_BURST_KIND_COIN) {
          slot.rx += slot.rvx * stepDt;
          slot.ry += slot.rvy * stepDt;
          slot.rz += slot.rvz * stepDt;
          const inv = 1 - u;
          const twinkle = 0.85 + 0.15 * Math.sin(slot.age * 28);
          const s = (slot.endScale + (slot.startScale - slot.endScale) * Math.sqrt(inv)) * twinkle;
          slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);
          slot.mesh.scale.setScalar(s);
          slot.mat.opacity = slot.baseOpacity * (u < 0.45 ? 1.0 : (1 - u) / 0.55);
        } else {
          // Cone dust/chip puff
          slot.rx += slot.rvx * stepDt;
          slot.ry += slot.rvy * stepDt;
          slot.rz += slot.rvz * stepDt;
          const inv = 1 - u;
          const grow = 1 - inv * inv;
          const s = slot.startScale + (slot.endScale - slot.startScale) * grow;
          slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);
          slot.mesh.scale.setScalar(s);
          slot.mat.opacity = slot.baseOpacity * inv;
        }
      }
    }
  }

  // =========================================================================
  // NIGHT MODE ADAPTATION & RESET
  // =========================================================================
  function setNightFactor(t) {
    const next = clamp(Number.isFinite(t) ? t : 0, 0, 1);
    if (Math.abs(next - nightFactor) < 1e-4) return;
    nightFactor = next;

    _curSmokeColor.copy(_daySmokeColor).lerp(_nightSmokeColor, nightFactor);
    _curSmokeEmissive.copy(_daySmokeEmissive).lerp(_nightSmokeEmissive, nightFactor);
    smokeEmissiveIntensity = 0.32 * nightFactor;
    smokeOpacityScale = 1.0 - 0.1 * nightFactor;

    for (let i = 0; i < _VFX_SMOKE_POOL_SIZE; i++) {
      const slot = smokePool[i];
      const mat = slot.mat;
      mat.color.copy(_curSmokeColor);
      mat.emissive.copy(_curSmokeEmissive);
      mat.emissiveIntensity = smokeEmissiveIntensity;
      if (slot.active) {
        const u = clamp(slot.age / slot.life, 0, 1);
        const inv = 1 - u;
        mat.opacity = slot.baseOpacity * smokeOpacityScale * inv * (1 - u * 0.35);
      }
    }
  }

  function reset() {
    for (let i = 0; i < _VFX_SMOKE_POOL_SIZE; i++) {
      const slot = smokePool[i];
      slot.active = false;
      slot.age = 0;
      slot.mesh.visible = false;
      slot.mat.opacity = 0;
    }

    for (let i = 0; i < _VFX_SKID_POOL_SIZE; i++) {
      const slot = skidPool[i];
      slot.active = false;
      slot.age = 0;
      slot.mesh.visible = false;
      slot.mat.opacity = 0;
    }

    for (let i = 0; i < _VFX_BURST_POOL_SIZE; i++) {
      const slot = burstPool[i];
      slot.active = false;
      slot.age = 0;
      slot.mesh.visible = false;
      slot.mat.opacity = 0;
    }

    _clearPrevWheels();

    activeSmokeCount = 0;
    activeSkidCount = 0;
    activeBurstCount = 0;
    totalSmokeEmitted = 0;
    totalSkidsEmitted = 0;

    smokeCursor = 0;
    skidCursor = 0;
    burstCursor = 0;
    smokeEmitAccum = 0;
    smokeWheelToggle = 0;
    wasEmittingSmoke = false;
  }

  function getStats() {
    return {
      activeSmokeCount,
      activeSkidCount,
      activeBurstCount,
      totalSmokeEmitted,
      totalSkidsEmitted,
    };
  }

  return {
    group,
    update,
    emitCollisionSparks,
    emitCoinBurst,
    emitConePuff,
    setNightFactor,
    reset,
    getStats,
  };
}
