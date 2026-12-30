/**
 * SkyVoyager — Quaternion Flight Physics, Aerodynamics, Collision & Dual Camera Controller
 *
 * Coordinate convention (Three.js right-handed Y-up, 1 unit = 1 meter):
 *   World:    North = -Z (0°), East = +X (90°), South = +Z (180°), West = -X (270°)
 *   Aircraft: Nose = local -Z, Right Wing = local +X, Up = local +Y
 *
 * Pure quaternion orientation integration (zero Euler conversion in flight physics) ensures
 * smooth, gimbal-lock-free 360° vertical loops, barrel rolls, and inverted maneuvers.
 */

import * as THREE from 'three';
import { WORLD, UNITS, RUNWAY, AIRCRAFT_CONFIG } from './config.js';
import { getTerrainHeight, isOnRunway } from './terrain.js';

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

const LOCAL_FORWARD = new THREE.Vector3(0, 0, -1);
const LOCAL_BACK = new THREE.Vector3(0, 0, 1);
const LOCAL_RIGHT = new THREE.Vector3(1, 0, 0);
const LOCAL_UP = new THREE.Vector3(0, 1, 0);
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_DOWN = new THREE.Vector3(0, -1, 0);

// Collision probe offsets in aircraft local space
const PROBE_NOSE = new THREE.Vector3(0, 0.0, -4.5);
const PROBE_LEFT_WING = new THREE.Vector3(
  -AIRCRAFT_CONFIG.wingTipOffset.x,
  AIRCRAFT_CONFIG.wingTipOffset.y,
  AIRCRAFT_CONFIG.wingTipOffset.z
);
const PROBE_RIGHT_WING = new THREE.Vector3(
  AIRCRAFT_CONFIG.wingTipOffset.x,
  AIRCRAFT_CONFIG.wingTipOffset.y,
  AIRCRAFT_CONFIG.wingTipOffset.z
);
const PROBE_TAIL = new THREE.Vector3(0, 1.5, 4.3);

const COLLISION_PROBES = [
  { local: PROBE_NOSE, clearance: 0.45, isNose: true },
  { local: PROBE_LEFT_WING, clearance: 0.30, isNose: false },
  { local: PROBE_RIGHT_WING, clearance: 0.30, isNose: false },
  { local: PROBE_TAIL, clearance: 0.35, isNose: false },
];

// Camera mount offsets in aircraft local space
const NOSE_CAM_OFFSET = new THREE.Vector3(0, 1.05, -1.65);

// Quadratic drag area scale calibrated against AIRCRAFT_CONFIG.baseDragCoeff & maxSpeed
const PARASITIC_DRAG_SCALE = 82.0; // baseDragCoeff (0.018) * 82 = 1.476 N/(m/s)^2 -> ~93.5 m/s level, ~97.5 m/s dive

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function expAlpha(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}

/**
 * Create the complete SkyVoyager flight physics & dual camera controller instance.
 */
export function createFlightPhysics() {
  const state = {
    position: new THREE.Vector3(),
    prevPosition: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    angularVelocity: new THREE.Vector3(), // local (pitchX, yawY, rollZ) rad/s
    throttle: AIRCRAFT_CONFIG.initialThrottle,
    enginePower: AIRCRAFT_CONFIG.initialThrottle,
    airspeed: 0,
    verticalSpeed: 0,
    gLoad: 1.0,
    turnRate: 0, // rad/s (+ right, - left)
    aoaRad: 0,
    isGrounded: true,
    onRunway: true,
    isStalling: false,
    stallFactor: 0,
    crashed: false,
    crashType: null, // null | 'terrain' | 'water'
    terrainWarning: false,
    cameraMode: 'chase', // 'chase' | 'nose'
    controlSurface: {
      elevator: 0,
      aileron: 0,
      rudder: 0,
    },
    simTime: 0,
  };

  // Internal smoothed inputs & timers
  let smoothPitch = 0;
  let smoothRoll = 0;
  let smoothYaw = 0;
  let liftoffGraceTimer = 0;
  let lastHeadingRad = 0;
  let lastRollRad = 0;

  // Chase camera elastic state
  const camPos = new THREE.Vector3();
  const camLookAt = new THREE.Vector3();
  const camUp = new THREE.Vector3(0, 1, 0);
  let snapCamera = true;

  // Reusable scratch objects (zero per-frame allocations)
  const _forward = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _vecA = new THREE.Vector3();
  const _vecB = new THREE.Vector3();
  const _accel = new THREE.Vector3();
  const _nonGravAccel = new THREE.Vector3();
  const _probeWorld = new THREE.Vector3();
  const _midPos = new THREE.Vector3();
  const _desiredCamPos = new THREE.Vector3();
  const _desiredLook = new THREE.Vector3();
  const _desiredUp = new THREE.Vector3();
  const _deltaQ = new THREE.Quaternion();
  const _qYaw = new THREE.Quaternion();
  const _qPitch = new THREE.Quaternion();
  const _qRoll = new THREE.Quaternion();

  function updateBasisVectors() {
    _forward.copy(LOCAL_FORWARD).applyQuaternion(state.quaternion).normalize();
    _right.copy(LOCAL_RIGHT).applyQuaternion(state.quaternion).normalize();
    _up.copy(LOCAL_UP).applyQuaternion(state.quaternion).normalize();
  }

  /**
   * Derive singularity-free pitch (rad), roll (rad), and heading (rad in [0, 2π))
   * directly from quaternion basis vectors.
   */
  function computeAttitudeRadians() {
    updateBasisVectors();

    // Pitch: +π/2 straight up, -π/2 straight down
    const pitchRad = Math.asin(clamp(_forward.y, -1, 1));

    // Roll: positive = right bank (right wing down), negative = left bank, ±π = inverted
    const rollHoriz = Math.hypot(_right.y, _up.y);
    let rollRad;
    if (rollHoriz > 1e-3) {
      rollRad = Math.atan2(-_right.y, _up.y);
      lastRollRad = rollRad;
    } else {
      rollRad = lastRollRad;
    }

    // Heading: 0 = North (-Z), π/2 = East (+X), π = South (+Z), 3π/2 = West (-X)
    const fwdHoriz = Math.hypot(_forward.x, _forward.z);
    let headingRad;
    if (fwdHoriz > 1e-3) {
      headingRad = Math.atan2(_forward.x, -_forward.z);
      lastHeadingRad = headingRad;
    } else {
      // Near vertical: fall back to ventral/dorsal horizontal axis for smooth continuity
      const refX = _forward.y >= 0 ? -_up.x : _up.x;
      const refZ = _forward.y >= 0 ? -_up.z : _up.z;
      if (Math.hypot(refX, refZ) > 1e-3) {
        headingRad = Math.atan2(refX, -refZ);
        lastHeadingRad = headingRad;
      } else {
        headingRad = lastHeadingRad;
      }
    }

    return { pitchRad, rollRad, headingRad };
  }

  function resetCommonState() {
    smoothPitch = 0;
    smoothRoll = 0;
    smoothYaw = 0;
    liftoffGraceTimer = 0;
    lastHeadingRad = 0;
    lastRollRad = 0;
    state.angularVelocity.set(0, 0, 0);
    state.verticalSpeed = 0;
    state.gLoad = 1.0;
    state.turnRate = 0;
    state.aoaRad = 0;
    state.isStalling = false;
    state.stallFactor = 0;
    state.crashed = false;
    state.crashType = null;
    state.terrainWarning = false;
    state.controlSurface.elevator = 0;
    state.controlSurface.aileron = 0;
    state.controlSurface.rudder = 0;
    snapCamera = true;
  }

  function resetToRunway() {
    resetCommonState();
    state.position.set(
      RUNWAY.spawnX,
      RUNWAY.elevation + AIRCRAFT_CONFIG.gearHeight,
      RUNWAY.spawnZ
    );
    state.prevPosition.copy(state.position);
    state.velocity.set(0, 0, 0);
    state.quaternion.identity();
    state.throttle = AIRCRAFT_CONFIG.initialThrottle;
    state.enginePower = AIRCRAFT_CONFIG.initialThrottle;
    state.airspeed = 0;
    state.isGrounded = true;
    state.onRunway = true;
  }

  function resetToAir() {
    resetCommonState();
    state.position.set(RUNWAY.airSpawnX, RUNWAY.airSpawnY, RUNWAY.airSpawnZ);
    state.prevPosition.copy(state.position);
    state.velocity.set(0, 0, -RUNWAY.airSpawnSpeed);
    state.quaternion.identity();
    state.throttle = 0.65;
    state.enginePower = 0.65;
    state.airspeed = RUNWAY.airSpawnSpeed;
    state.isGrounded = false;
    state.onRunway = false;
  }

  function setCameraMode(mode) {
    if (mode === 'chase' || mode === 'nose') {
      if (state.cameraMode !== mode) {
        state.cameraMode = mode;
        snapCamera = true;
      }
    }
    return state.cameraMode;
  }

  function toggleCameraMode() {
    state.cameraMode = state.cameraMode === 'chase' ? 'nose' : 'chase';
    snapCamera = true;
    return state.cameraMode;
  }

  /**
   * Trigger a crash cleanly, snapping position to surface without burying underground.
   */
  function triggerCrash(type, surfaceY) {
    state.crashed = true;
    state.crashType = type;
    state.isGrounded = false;
    state.isStalling = false;
    state.stallFactor = 0;
    state.terrainWarning = false;
    state.velocity.set(0, 0, 0);
    state.angularVelocity.set(0, 0, 0);
    state.airspeed = 0;
    state.verticalSpeed = 0;
    state.turnRate = 0;
    state.gLoad = 1.0;

    const minY = surfaceY + (type === 'water' ? 0.35 : AIRCRAFT_CONFIG.gearHeight * 0.65);
    if (state.position.y < minY) {
      state.position.y = minY;
    }

    return {
      position: state.position.clone(),
      type: state.crashType,
    };
  }

  /**
   * Check an arbitrary world-space point against terrain heightfield and sea level.
   * Returns null if clear, or { type: 'water' | 'terrain', surfaceY } on impact.
   */
  function checkPointImpact(px, py, pz, clearance = 0) {
    const terrainY = getTerrainHeight(px, pz);
    const isWater = terrainY < WORLD.SEA_LEVEL;
    const surfaceY = isWater ? WORLD.SEA_LEVEL : terrainY;
    if (py - clearance <= surfaceY) {
      return {
        type: isWater ? 'water' : 'terrain',
        surfaceY,
      };
    }
    return null;
  }

  /**
   * Evaluate aerodynamic lift acceleration along aircraft +up.
   */
  function computeLiftAccel(forwardAirspeed, aoaRad, upY, stallBlend) {
    const g = AIRCRAFT_CONFIG.gravity;
    const posSpeed = Math.max(0, forwardAirspeed);
    const rawLift = AIRCRAFT_CONFIG.liftSlope * posSpeed * posSpeed;

    // Smooth camber trim curve: builds naturally with v² up to flying speed,
    // then settles comfortably near ~1.0g across 42–65 m/s cruise.
    const baseCamber = (g * 1.08) * (rawLift / (rawLift + g * 0.22));
    // Semi-symmetric wing behavior when inverted so barrel rolls & inverted flight feel crisp
    const uprightMix = smoothstep(-0.35, 0.35, upY);
    const camberLift = baseCamber * (0.20 + 0.80 * uprightMix);

    // Angle-of-attack lift: peaks smoothly and falls off past critical stall AoA
    const clampedAoa = clamp(aoaRad, -0.52, 0.52);
    const aoaLift = rawLift * Math.sin(clampedAoa) * 2.25;

    // Stall collapse: dramatically degrades lift during stall
    const speedRatio = clamp(posSpeed / AIRCRAFT_CONFIG.minFlySpeed, 0, 1);
    const nonStallFactor = 0.65 + 0.35 * smoothstep(AIRCRAFT_CONFIG.stallSpeed, AIRCRAFT_CONFIG.minFlySpeed, posSpeed);
    const stalledFactor = 0.22 * speedRatio * speedRatio;
    const liftEfficiency = nonStallFactor * (1 - stallBlend) + stalledFactor * stallBlend;

    // Subtle high-altitude air density thinning near MAX_ALTITUDE
    const altDensity = smoothstep(WORLD.MAX_ALTITUDE + 60, WORLD.MAX_ALTITUDE - 120, state.position.y);

    const totalLift = (camberLift + aoaLift) * liftEfficiency * (0.35 + 0.65 * altDensity);
    return clamp(totalLift, -3.8 * g, 6.5 * g);
  }

  /**
   * Update while rolling on wheels (runway / apron / terrain).
   */
  function stepGrounded(dt, throttleDelta) {
    const g = AIRCRAFT_CONFIG.gravity;
    const mass = AIRCRAFT_CONFIG.mass;
    const { pitchRad, rollRad, headingRad } = computeAttitudeRadians();

    const prevGroundY = getTerrainHeight(state.position.x, state.position.z);
    state.onRunway = isOnRunway(state.position.x, state.position.z);

    // Horizontal heading forward vector
    const fwdX = Math.sin(headingRad);
    const fwdZ = -Math.cos(headingRad);
    let groundSpeed = Math.max(0, state.velocity.x * fwdX + state.velocity.z * fwdZ);

    // Ground steering via yaw (Q/E) or gentle roll (A/D)
    const steerInput = clamp(smoothYaw + smoothRoll * 0.55, -1, 1);
    const steerAuthority = smoothstep(0.25, 9.0, groundSpeed) * (1 - 0.35 * smoothstep(26, 52, groundSpeed));
    const groundTurnRate = steerInput * 0.85 * steerAuthority; // + right, - left
    const nextHeadingRad = headingRad + groundTurnRate * dt;
    state.turnRate += (groundTurnRate - state.turnRate) * expAlpha(10, dt);

    // Nose rotation on runway: stays level until >= 24 m/s and S pulled (up to ~12°)
    let targetPitchRad = 0;
    if (groundSpeed >= 24 && smoothPitch > 0.04) {
      const rotateAuthority = smoothstep(24, 31, groundSpeed);
      targetPitchRad = smoothPitch * (12 * DEG_TO_RAD) * rotateAuthority;
    }
    const nextPitchRad = pitchRad + (targetPitchRad - pitchRad) * expAlpha(6.5, dt);
    // Smoothly level any slight touchdown bank angle on the wheels
    const nextRollRad = rollRad * Math.exp(-9.0 * dt);

    // Compose grounded quaternion cleanly from axis-angle quaternions
    _qYaw.setFromAxisAngle(WORLD_UP, -nextHeadingRad);
    _qPitch.setFromAxisAngle(LOCAL_RIGHT, nextPitchRad);
    _qRoll.setFromAxisAngle(LOCAL_BACK, -nextRollRad);
    state.quaternion.copy(_qYaw).multiply(_qPitch).multiply(_qRoll).normalize();
    state.angularVelocity.set(
      (nextPitchRad - pitchRad) / dt,
      -groundTurnRate,
      -(nextRollRad - rollRad) / dt
    );

    const newFwdX = Math.sin(nextHeadingRad);
    const newFwdZ = -Math.cos(nextHeadingRad);

    // Compute wing lift building up during takeoff roll
    const liftAccel = computeLiftAccel(groundSpeed, nextPitchRad, 1.0, 0);
    const verticalLiftAccel = liftAccel * Math.cos(nextPitchRad);

    // Parked idle detent so aircraft stays cleanly parked on runway until throttle increases
    const parkedAtIdle =
      state.throttle <= AIRCRAFT_CONFIG.initialThrottle + 0.015 &&
      throttleDelta <= 0 &&
      groundSpeed < 0.75;

    if (parkedAtIdle) {
      groundSpeed = 0;
      state.velocity.set(0, 0, 0);
    } else {
      const thrust =
        AIRCRAFT_CONFIG.idleThrust +
        state.enginePower * (AIRCRAFT_CONFIG.maxThrust - AIRCRAFT_CONFIG.idleThrust);
      const kDrag = AIRCRAFT_CONFIG.baseDragCoeff * PARASITIC_DRAG_SCALE;
      const aeroDrag = kDrag * groundSpeed * groundSpeed;

      const frictionCoeff = state.onRunway
        ? AIRCRAFT_CONFIG.groundFriction
        : AIRCRAFT_CONFIG.offRunwayFriction;

      // Gentle automatic wheel braking when throttle is pulled to near-zero while rolling
      const brakeCoeff =
        state.throttle < 0.14 && groundSpeed > 0.25
          ? (1 - state.throttle / 0.14) * 0.30
          : 0;

      const normalForce = Math.max(0, mass * (g - verticalLiftAccel));
      const rollingDrag = (frictionCoeff + brakeCoeff) * normalForce;

      const netAccel = (thrust - aeroDrag - rollingDrag) / mass;
      groundSpeed = Math.max(0, Math.min(AIRCRAFT_CONFIG.maxSpeed, groundSpeed + netAccel * dt));
      state.velocity.set(newFwdX * groundSpeed, 0, newFwdZ * groundSpeed);
    }

    // Advance horizontal position
    state.position.x += state.velocity.x * dt;
    state.position.z += state.velocity.z * dt;

    const newGroundY = getTerrainHeight(state.position.x, state.position.z);
    state.onRunway = isOnRunway(state.position.x, state.position.z);

    // Check rolling into ocean water
    if (newGroundY < WORLD.SEA_LEVEL && state.position.y - AIRCRAFT_CONFIG.gearHeight <= WORLD.SEA_LEVEL + 0.15) {
      return triggerCrash('water', WORLD.SEA_LEVEL);
    }

    // Check crashing off-runway into a steep hillside at speed
    const groundSlopeRise = newGroundY - prevGroundY;
    const stepDist = Math.max(0.01, groundSpeed * dt);
    if (!state.onRunway && groundSpeed > 22 && groundSlopeRise / stepDist > 0.58) {
      return triggerCrash('terrain', newGroundY);
    }

    // Check effortless liftoff once vertical lift exceeds gravity!
    // Require either active rotation pull (S) or high-speed takeoff roll so landing flares never bounce.
    const takeoffIntent = smoothPitch > 0.05 || (state.throttle > 0.45 && groundSpeed >= 46);
    const canLiftoff =
      takeoffIntent &&
      groundSpeed >= 25.5 &&
      verticalLiftAccel > g + 0.15;

    // Also check rolling off the runway cliff / edge into open air
    const groundDrop = prevGroundY - newGroundY;
    const droppedOffCliff =
      groundSpeed > 18 &&
      groundDrop > 0.5 * g * dt * dt + 0.45 &&
      newGroundY < prevGroundY - 0.5;

    if (canLiftoff || droppedOffCliff) {
      state.isGrounded = false;
      liftoffGraceTimer = 0.35;
      const climbVy = canLiftoff
        ? Math.max(2.0, (verticalLiftAccel - g) * 0.5 + groundSpeed * Math.sin(nextPitchRad) * 0.6)
        : Math.max(-0.5, state.velocity.y);
      state.velocity.y = climbVy;
      state.position.y = Math.max(
        prevGroundY + AIRCRAFT_CONFIG.gearHeight + Math.max(0, climbVy * dt),
        newGroundY + AIRCRAFT_CONFIG.gearHeight + 0.08
      );
    } else {
      state.position.y = newGroundY + AIRCRAFT_CONFIG.gearHeight;
      state.velocity.y = (newGroundY - prevGroundY) / dt;
    }

    state.airspeed = state.velocity.length();
    state.verticalSpeed = state.velocity.y;
    state.aoaRad = nextPitchRad;
    state.isStalling = false;
    state.stallFactor = 0;
    state.terrainWarning = false;
    state.gLoad += (1.0 - state.gLoad) * expAlpha(10, dt);

    return null;
  }

  /**
   * Update while airborne (pure quaternion orientation + full 3D aerodynamics + exact collision).
   */
  function stepAirborne(dt) {
    const g = AIRCRAFT_CONFIG.gravity;
    const mass = AIRCRAFT_CONFIG.mass;

    updateBasisVectors();

    const speed = state.velocity.length();
    const forwardSpeed = state.velocity.dot(_forward);
    const upSpeed = state.velocity.dot(_up);

    // Angle of attack (guarded at near-zero speed)
    const aoaRad =
      speed > 1.5
        ? Math.atan2(-upSpeed, Math.max(1.0, Math.abs(forwardSpeed)))
        : 0;
    state.aoaRad = aoaRad;

    const pitchRadNow = Math.asin(clamp(_forward.y, -1, 1));
    const pitchDegNow = pitchRadNow * RAD_TO_DEG;

    // --- 1. Stall detection with clean hysteresis ---
    if (!state.isStalling) {
      const lowSpeedStall = speed < AIRCRAFT_CONFIG.stallSpeed;
      const highPitchStall = speed < AIRCRAFT_CONFIG.minFlySpeed + 2.0 && pitchDegNow > 28;
      if (lowSpeedStall || highPitchStall) {
        state.isStalling = true;
      }
    } else {
      const safeSpeed = speed > AIRCRAFT_CONFIG.stallSpeed + 3.5;
      const safeAttitude = pitchDegNow < 24 || speed > AIRCRAFT_CONFIG.minFlySpeed + 5.0;
      if (safeSpeed && safeAttitude) {
        state.isStalling = false;
      }
    }

    const stallTarget = state.isStalling ? 1 : 0;
    state.stallFactor += (stallTarget - state.stallFactor) * expAlpha(state.isStalling ? 5.5 : 3.2, dt);

    // --- 2. Pure Quaternion Orientation Integration (Zero Gimbal Lock) ---
    // Control authority scales smoothly with airspeed (slight softening near stall, crisp in cruise)
    const airControlAuth = clamp(0.34 + 0.66 * smoothstep(10, 42, speed), 0.34, 1.0);
    // Reduce nose-up pull authority slightly while stalling so recovery feels authentic
    const pitchInputEff =
      state.isStalling && smoothPitch > 0
        ? smoothPitch * (1 - 0.65 * state.stallFactor)
        : smoothPitch;

    let localPitchRate = pitchInputEff * AIRCRAFT_CONFIG.pitchRate * airControlAuth; // +X: >0 nose UP, <0 nose DOWN
    let localRollRate = -smoothRoll * AIRCRAFT_CONFIG.rollRate * airControlAuth;     // +Z: A(<0) => +rot (left), D(>0) => -rot (right)
    let localYawRate = -smoothYaw * AIRCRAFT_CONFIG.yawRate * airControlAuth;        // +Y: Q(<0) => +rot (left), E(>0) => -rot (right)

    // Subtle deterministic aerodynamic wing buffet while stalling
    if (state.stallFactor > 0.01) {
      const t = state.simTime;
      const buffetRoll =
        (Math.sin(t * 19.3) * 0.6 + Math.sin(t * 31.7) * 0.4) * 0.22 * state.stallFactor;
      const buffetPitch =
        (Math.cos(t * 14.7) * 0.6 + Math.sin(t * 27.1) * 0.4) * 0.10 * state.stallFactor;
      localRollRate += buffetRoll;
      localPitchRate += buffetPitch;
    }

    state.angularVelocity.set(localPitchRate, localYawRate, localRollRate);

    // Apply local axis-angle incremental quaternions: q = q * dQ_pitch * dQ_roll * dQ_yaw
    if (Math.abs(localPitchRate) > 1e-6) {
      _deltaQ.setFromAxisAngle(LOCAL_RIGHT, localPitchRate * dt);
      state.quaternion.multiply(_deltaQ);
    }
    if (Math.abs(localRollRate) > 1e-6) {
      _deltaQ.setFromAxisAngle(LOCAL_BACK, localRollRate * dt);
      state.quaternion.multiply(_deltaQ);
    }
    if (Math.abs(localYawRate) > 1e-6) {
      _deltaQ.setFromAxisAngle(LOCAL_UP, localYawRate * dt);
      state.quaternion.multiply(_deltaQ);
    }

    // Recompute basis after local control input
    state.quaternion.normalize();
    updateBasisVectors();

    // --- 3. Natural Coordinated Turn around World-Up (bank tilts lift + proportional heading turn) ---
    // -_right.y === cos(pitch) * sin(roll): positive when right wing is down, zero in vertical loops!
    const bankSin = -_right.y;
    const coordAuth = smoothstep(12, 36, speed) * (1 - 0.7 * state.stallFactor);
    const coordTurnRightRadS = AIRCRAFT_CONFIG.coordinatedTurnFactor * bankSin * coordAuth;
    if (Math.abs(coordTurnRightRadS) > 1e-6) {
      // Positive right turn = negative angle around WORLD_UP (+Y)
      _deltaQ.setFromAxisAngle(WORLD_UP, -coordTurnRightRadS * dt);
      state.quaternion.premultiply(_deltaQ);
    }

    // --- 4. Stall Automatic Gentle Nose-Down Recovery Torque ---
    if (state.stallFactor > 0.02 && _forward.y > -0.48) {
      updateBasisVectors();
      _vecA.crossVectors(_forward, WORLD_DOWN); // Axis rotating nose smoothly toward world -Y
      const axisLen = _vecA.length();
      if (axisLen > 1e-4) {
        _vecA.divideScalar(axisLen);
        const dropRate = 0.56 * smoothstep(-0.48, 0.35, _forward.y) * state.stallFactor;
        _deltaQ.setFromAxisAngle(_vecA, dropRate * dt);
        state.quaternion.premultiply(_deltaQ);
      }
    }

    // --- 5. Soft World Boundary Inward Steering ---
    const horizDist = Math.hypot(state.position.x, state.position.z);
    let boundaryTurnRight = 0;
    if (horizDist > WORLD.WORLD_BOUNDARY) {
      updateBasisVectors();
      const excessT = clamp((horizDist - WORLD.WORLD_BOUNDARY) / 260, 0, 1);
      const inX = -state.position.x / horizDist;
      const inZ = -state.position.z / horizDist;
      const fwdHorizLen = Math.hypot(_forward.x, _forward.z);
      if (fwdHorizLen > 0.1) {
        const fx = _forward.x / fwdHorizLen;
        const fz = _forward.z / fwdHorizLen;
        // Cross product Y of (fwd × inward): >0 means turn left (+Y), <0 means turn right (-Y)
        let crossY = fz * inX - fx * inZ;
        const dotIn = fx * inX + fz * inZ;
        if (dotIn < -0.92 && Math.abs(crossY) < 0.25) {
          crossY = 1.0; // Pick smooth left U-turn if heading straight out
        }
        const steerAngle = clamp(crossY * 1.4, -1.0, 1.0) * (0.55 + 0.85 * excessT);
        _deltaQ.setFromAxisAngle(WORLD_UP, steerAngle * dt);
        state.quaternion.premultiply(_deltaQ);
        boundaryTurnRight = -steerAngle;
      }
    }

    state.quaternion.normalize();
    updateBasisVectors();

    // Update smoothed turn rate (rad/s, + right, - left)
    const rawTurnRate = coordTurnRightRadS + (-localYawRate * _up.y) + boundaryTurnRight;
    state.turnRate += (clamp(rawTurnRate, -3.5, 3.5) - state.turnRate) * expAlpha(8, dt);

    // --- 6. Aerodynamic Forces: Thrust, Lift, Gravity, Parasitic + Induced Drag ---
    const altDensity = smoothstep(WORLD.MAX_ALTITUDE + 60, WORLD.MAX_ALTITUDE - 120, state.position.y);
    const thrustMag =
      (AIRCRAFT_CONFIG.idleThrust +
        state.enginePower * (AIRCRAFT_CONFIG.maxThrust - AIRCRAFT_CONFIG.idleThrust)) *
      (0.35 + 0.65 * altDensity);
    const thrustAccel = thrustMag / mass;

    // Wing lift along aircraft +up
    const liftAccel = computeLiftAccel(Math.max(0, forwardSpeed), aoaRad, _up.y, state.stallFactor);

    // Drag opposing velocity (parasitic v² + induced AoA drag + Vne soft cap near maxSpeed)
    const kDrag = AIRCRAFT_CONFIG.baseDragCoeff * PARASITIC_DRAG_SCALE;
    const inducedMultiplier = 1 + AIRCRAFT_CONFIG.inducedDragFactor * (45.0 * aoaRad * aoaRad);
    const vneExcess = Math.max(0, speed - AIRCRAFT_CONFIG.maxSpeed * 0.94);
    const vneDrag = vneExcess * vneExcess * 0.35;
    const dragForce = kDrag * inducedMultiplier * speed * speed + vneDrag * mass;
    const dragAccel = dragForce / mass;

    // Accumulate non-gravitational accelerations (for G-load readout too!)
    _nonGravAccel.set(0, 0, 0);
    _nonGravAccel.addScaledVector(_forward, thrustAccel);
    _nonGravAccel.addScaledVector(_up, liftAccel);
    if (speed > 1e-4) {
      _nonGravAccel.addScaledVector(state.velocity, -dragAccel / speed);
    }

    // Soft world boundary inward push force if far beyond WORLD_BOUNDARY
    if (horizDist > WORLD.WORLD_BOUNDARY) {
      const excess = horizDist - WORLD.WORLD_BOUNDARY;
      const pushAccel = clamp(excess * 0.045, 0, 14.0);
      _nonGravAccel.x += (-state.position.x / horizDist) * pushAccel;
      _nonGravAccel.z += (-state.position.z / horizDist) * pushAccel;
    }

    // Total acceleration = non-gravitational + gravity
    _accel.copy(_nonGravAccel);
    _accel.y -= g;

    // Integrate velocity
    state.velocity.addScaledVector(_accel, dt);

    // --- 7. Aerodynamic Weathervane Alignment ---
    // Aligns velocity crisply toward nose (strong lateral fin damping, gentle pitch carving),
    // fading pitch alignment out completely during stall so stall drop & dive physics stay authentic.
    const speedAfterForce = state.velocity.length();
    if (speedAfterForce > 6.0) {
      const vFwd = state.velocity.dot(_forward);
      let vRight = state.velocity.dot(_right);
      let vUp = state.velocity.dot(_up);

      const sideAuth = smoothstep(8, 30, speedAfterForce);
      const pitchAlignAuth =
        smoothstep(AIRCRAFT_CONFIG.stallSpeed, AIRCRAFT_CONFIG.stallSpeed + 18, speedAfterForce) *
        (1 - state.stallFactor);

      vRight *= Math.exp(-4.5 * sideAuth * dt);
      vUp *= Math.exp(-1.9 * pitchAlignAuth * dt);

      state.velocity
        .copy(_forward)
        .multiplyScalar(vFwd)
        .addScaledVector(_right, vRight)
        .addScaledVector(_up, vUp);

      // Conserve 95% of redirected kinetic energy (never creates energy)
      const speedAligned = state.velocity.length();
      if (vFwd > 0 && speedAligned > 1e-4 && speedAfterForce > speedAligned) {
        const conservedSpeed = speedAligned + (speedAfterForce - speedAligned) * 0.95;
        state.velocity.multiplyScalar(conservedSpeed / speedAligned);
      }
    }

    // Soft terminal ceiling clamp at maxSpeed + small margin
    const finalSpeed = state.velocity.length();
    const hardCap = AIRCRAFT_CONFIG.maxSpeed + 4;
    if (finalSpeed > hardCap) {
      state.velocity.multiplyScalar(hardCap / finalSpeed);
    }

    // Advance position
    state.position.addScaledVector(state.velocity, dt);

    // Absolute safety boundary clamp so aircraft can never leave archipelago
    const postDist = Math.hypot(state.position.x, state.position.z);
    const maxAllowedDist = WORLD.WORLD_BOUNDARY + 420;
    if (postDist > maxAllowedDist) {
      const scale = maxAllowedDist / postDist;
      state.position.x *= scale;
      state.position.z *= scale;
    }

    state.airspeed = state.velocity.length();
    state.verticalSpeed = state.velocity.y;
    state.onRunway = isOnRunway(state.position.x, state.position.z);

    // G-load = normal non-gravitational acceleration along aircraft +up divided by g
    const rawGLoad = _nonGravAccel.dot(_up) / g;
    state.gLoad += (clamp(rawGLoad, -4.0, 7.5) - state.gLoad) * expAlpha(10, dt);

    // --- 8. Exact Collision Detection & Safe Runway Touchdown ---
    const { pitchRad, rollRad } = computeAttitudeRadians();
    const pitchDeg = pitchRad * RAD_TO_DEG;
    const rollDeg = rollRad * RAD_TO_DEG;

    const onPavedRunway = isOnRunway(state.position.x, state.position.z);
    const safeTouchdownAttitude =
      state.velocity.y >= AIRCRAFT_CONFIG.safeTouchdownVy &&
      Math.abs(rollDeg) <= AIRCRAFT_CONFIG.safeTouchdownRollDeg &&
      Math.abs(pitchDeg) <= AIRCRAFT_CONFIG.safeTouchdownPitchDeg &&
      _up.y > 0.5;

    // Check midpoint against terrain/sea first to prevent high-speed ridge tunneling
    _midPos.addVectors(state.prevPosition, state.position).multiplyScalar(0.5);
    const midImpact = checkPointImpact(_midPos.x, _midPos.y - AIRCRAFT_CONFIG.gearHeight * 0.6, _midPos.z, 0);
    if (midImpact && !(isOnRunway(_midPos.x, _midPos.z) && safeTouchdownAttitude)) {
      state.position.copy(_midPos);
      return triggerCrash(midImpact.type, midImpact.surfaceY);
    }

    // Check aircraft center bottom (wheels/belly)
    const centerTerrainY = getTerrainHeight(state.position.x, state.position.z);
    const centerIsWater = centerTerrainY < WORLD.SEA_LEVEL;
    const centerSurfaceY = centerIsWater ? WORLD.SEA_LEVEL : centerTerrainY;
    const centerBottomY = state.position.y - AIRCRAFT_CONFIG.gearHeight;

    if (centerBottomY <= centerSurfaceY + 0.04) {
      // Allow clean runway touchdown!
      if (onPavedRunway && !centerIsWater && safeTouchdownAttitude && !(liftoffGraceTimer > 0 && state.velocity.y > 0)) {
        state.isGrounded = true;
        state.isStalling = false;
        state.stallFactor = 0;
        state.terrainWarning = false;
        state.position.y = centerTerrainY + AIRCRAFT_CONFIG.gearHeight;
        state.velocity.y = 0;
        state.verticalSpeed = 0;
        return null;
      }

      // If lifting off gracefully during grace timer, don't false-crash on tarmac
      if (!(onPavedRunway && liftoffGraceTimer > 0 && state.velocity.y > 0)) {
        return triggerCrash(centerIsWater ? 'water' : 'terrain', centerSurfaceY);
      }
    }

    // Check nose, left wingtip, right wingtip, and tail probes against terrain & ocean
    for (let i = 0; i < COLLISION_PROBES.length; i++) {
      const probe = COLLISION_PROBES[i];
      _probeWorld.copy(probe.local).applyQuaternion(state.quaternion).add(state.position);
      const hit = checkPointImpact(_probeWorld.x, _probeWorld.y, _probeWorld.z, probe.clearance);
      if (hit) {
        // Forgive slight wingtip/tail proximity only when safely landing on runway within safe roll/pitch limits
        if (onPavedRunway && hit.type !== 'water' && safeTouchdownAttitude && !probe.isNose) {
          continue;
        }
        return triggerCrash(hit.type, hit.surfaceY);
      }
    }

    // --- 9. Terrain Proximity Warning ---
    const aglMeters = Math.max(0, centerBottomY - centerSurfaceY);
    const inRunwayApproachCorridor =
      Math.abs(state.position.x - RUNWAY.centerX) <= 44 &&
      state.position.z >= RUNWAY.centerZ - RUNWAY.length * 0.5 - 240 &&
      state.position.z <= RUNWAY.centerZ + RUNWAY.length * 0.5 + 240;
    const gentlyAlignedOnRunway = inRunwayApproachCorridor && safeTouchdownAttitude;

    state.terrainWarning =
      !state.isGrounded &&
      !state.crashed &&
      aglMeters < 22 &&
      state.velocity.y < -4 &&
      !gentlyAlignedOnRunway;

    return null;
  }

  /**
   * Main fixed/variable-dt physics step.
   * Returns `{ position: THREE.Vector3, type: 'terrain' | 'water' }` on the exact frame a crash occurs, otherwise `null`.
   */
  function update(dt, input = {}) {
    if (!Number.isFinite(dt) || dt <= 0) {
      return null;
    }

    const stepDt = Math.min(dt, 0.05);
    state.simTime += stepDt;
    state.prevPosition.copy(state.position);

    if (state.crashed) {
      return null;
    }

    if (liftoffGraceTimer > 0) {
      liftoffGraceTimer = Math.max(0, liftoffGraceTimer - stepDt);
    }

    // Clamp & gently smooth player inputs
    const pitchIn = clamp(input?.pitch ?? 0, -1, 1);
    const rollIn = clamp(input?.roll ?? 0, -1, 1);
    const yawIn = clamp(input?.yaw ?? 0, -1, 1);
    const throttleDelta = clamp(input?.throttleDelta ?? 0, -1, 1);

    const inputAlpha = expAlpha(13.0, stepDt);
    smoothPitch += (pitchIn - smoothPitch) * inputAlpha;
    smoothRoll += (rollIn - smoothRoll) * inputAlpha;
    smoothYaw += (yawIn - smoothYaw) * inputAlpha;

    state.controlSurface.elevator = smoothPitch;
    state.controlSurface.aileron = smoothRoll;
    state.controlSurface.rudder = smoothYaw;

    // Smooth throttle adjustment & subtle engine spool response
    if (throttleDelta !== 0) {
      state.throttle = clamp(
        state.throttle + throttleDelta * AIRCRAFT_CONFIG.throttleRate * stepDt,
        0,
        1
      );
    }
    state.enginePower += (state.throttle - state.enginePower) * expAlpha(4.2, stepDt);

    if (state.isGrounded) {
      return stepGrounded(stepDt, throttleDelta);
    }
    return stepAirborne(stepDt);
  }

  /**
   * Dual Camera Controller:
   *   'chase' — Elastic spring-damped chase camera with smooth aerobatic horizon follow,
   *             dynamic speed FOV (60° -> 74°), and strict terrain/ocean surface clearance.
   *   'nose'  — Tight cockpit/nose first-person viewpoint aligned with aircraft frame (FOV 68°).
   */
  function updateCamera(camera, dt) {
    if (!camera) return;

    const camDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0.016;
    updateBasisVectors();

    if (state.cameraMode === 'nose') {
      // First-person nose mount
      _desiredCamPos
        .copy(NOSE_CAM_OFFSET)
        .applyQuaternion(state.quaternion)
        .add(state.position);

      if (state.crashed) {
        const surfY = Math.max(getTerrainHeight(_desiredCamPos.x, _desiredCamPos.z), WORLD.SEA_LEVEL);
        _desiredCamPos.y = Math.max(_desiredCamPos.y, surfY + 1.2);
      }

      camera.position.copy(_desiredCamPos);
      camera.quaternion.copy(state.quaternion);
      camera.up.copy(_up);

      const targetFov = 68;
      if (snapCamera) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
        snapCamera = false;
      } else if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov += (targetFov - camera.fov) * expAlpha(10, camDt);
        camera.updateProjectionMatrix();
      }
      return;
    }

    // --- Elastic Chase Camera ('chase') ---
    // Blend camera up smoothly between world-up (shows crisp wing banking against horizon)
    // and aircraft-up (prevents any flip singularity during 360° loops & inverted rolls).
    const verticality = smoothstep(0.52, 0.88, Math.abs(_forward.y));
    const invertedness = smoothstep(0.35, -0.18, _up.y);
    const planeUpWeight = Math.max(0.28, Math.max(verticality, invertedness));

    _desiredUp
      .copy(WORLD_UP)
      .multiplyScalar(1 - planeUpWeight)
      .addScaledVector(_up, planeUpWeight);
    if (_desiredUp.lengthSq() < 1e-4) {
      _desiredUp.copy(_up);
    } else {
      _desiredUp.normalize();
    }

    const speedT = clamp((state.airspeed - 18) / (AIRCRAFT_CONFIG.maxSpeed - 18), 0, 1);

    // Slight dynamic pull-back at high speed & subtle elastic lag during banks/pull-ups
    const trailDist = 15.5 + speedT * 1.4;
    const heightOffset = 4.6;
    const bankLagX = clamp(-smoothRoll * 1.15, -1.3, 1.3);
    const pitchLagY = clamp(-smoothPitch * 0.85, -1.0, 1.0);

    if (state.crashed) {
      // Keep clear elevated perspective on crash site
      _desiredCamPos
        .copy(state.position)
        .addScaledVector(_forward, -16.5)
        .addScaledVector(WORLD_UP, 6.2);
      _desiredLook.copy(state.position).addScaledVector(WORLD_UP, 1.2);
      _desiredUp.copy(WORLD_UP);
    } else {
      _desiredCamPos
        .copy(state.position)
        .addScaledVector(_forward, -trailDist)
        .addScaledVector(_desiredUp, heightOffset + pitchLagY)
        .addScaledVector(_right, bankLagX);

      // Look slightly ahead of the aircraft nose for natural anticipation
      _desiredLook
        .copy(state.position)
        .addScaledVector(_forward, 11.0)
        .addScaledVector(_desiredUp, 1.15);
    }

    // Clamp desired position above terrain and ocean before and after damping
    const desiredMinY =
      Math.max(getTerrainHeight(_desiredCamPos.x, _desiredCamPos.z), WORLD.SEA_LEVEL) + 2.5;
    if (_desiredCamPos.y < desiredMinY) {
      _desiredCamPos.y = desiredMinY;
    }

    const targetFov = 60 + speedT * 14; // 60° -> 74°

    if (snapCamera) {
      camPos.copy(_desiredCamPos);
      camLookAt.copy(_desiredLook);
      camUp.copy(_desiredUp);
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
      snapCamera = false;
    } else {
      camPos.lerp(_desiredCamPos, expAlpha(7.2, camDt));
      camLookAt.lerp(_desiredLook, expAlpha(11.5, camDt));
      camUp.lerp(_desiredUp, expAlpha(6.5, camDt));
      if (camUp.lengthSq() < 1e-4) {
        camUp.copy(_up);
      } else {
        camUp.normalize();
      }

      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov += (targetFov - camera.fov) * expAlpha(5.5, camDt);
        camera.updateProjectionMatrix();
      }
    }

    // Strict post-damping surface clamp: NEVER clip underground or underwater
    const actualMinY =
      Math.max(getTerrainHeight(camPos.x, camPos.z), WORLD.SEA_LEVEL) + 2.5;
    if (camPos.y < actualMinY) {
      camPos.y = actualMinY;
    }

    // Ensure camUp is never collinear with look direction
    _vecB.subVectors(camLookAt, camPos);
    if (_vecB.lengthSq() > 1e-5) {
      _vecB.normalize();
      if (Math.abs(_vecB.dot(camUp)) > 0.995) {
        camUp.copy(_up);
      }
    }

    camera.position.copy(camPos);
    camera.up.copy(camUp);
    camera.lookAt(camLookAt);
  }

  /**
   * Singularity-free flight telemetry snapshot for HUD, instruments, rings, and audio.
   */
  function getTelemetry() {
    const { pitchRad, rollRad, headingRad } = computeAttitudeRadians();

    const pitchDeg = pitchRad * RAD_TO_DEG;
    const rollDeg = rollRad * RAD_TO_DEG;
    let headingDeg = ((headingRad * RAD_TO_DEG) % 360 + 360) % 360;
    if (headingDeg >= 360 || !Number.isFinite(headingDeg)) {
      headingDeg = 0;
    }

    const groundY = getTerrainHeight(state.position.x, state.position.z);
    const surfaceY = Math.max(WORLD.SEA_LEVEL, groundY);
    const altitudeMeters = Math.max(0, state.position.y - AIRCRAFT_CONFIG.gearHeight - WORLD.SEA_LEVEL);
    const aglMeters = Math.max(0, state.position.y - AIRCRAFT_CONFIG.gearHeight - surfaceY);
    const airspeedMps = state.airspeed;

    return {
      pitchDeg,
      rollDeg,
      headingDeg,
      airspeedMps,
      airspeedKnots: airspeedMps * UNITS.MPS_TO_KNOTS,
      altitudeMeters,
      altitudeFeet: altitudeMeters * UNITS.METERS_TO_FEET,
      aglMeters,
      throttle: state.throttle,
      isStalling: state.isStalling,
      isGrounded: state.isGrounded,
      onRunway: state.onRunway,
      gLoad: state.gLoad,
      turnRate: state.turnRate,
      crashed: state.crashed,
      crashType: state.crashType,
      cameraMode: state.cameraMode,
      terrainWarning: state.terrainWarning,
      position: state.position,
      prevPosition: state.prevPosition,
      velocity: state.velocity,
      quaternion: state.quaternion,
    };
  }

  // Initialize cleanly parked on runway
  resetToRunway();

  return {
    state,
    resetToRunway,
    resetToAir,
    toggleCameraMode,
    setCameraMode,
    update,
    updateCamera,
    getTelemetry,
  };
}
