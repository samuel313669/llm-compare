/**
 * PolyDrive City — Arcade Drift Vehicle Physics & Exact 2D OBB-vs-AABB Collision Engine
 *
 * Pure-math ES module (no Three.js dependency).
 *
 * Coordinate Convention (Right-Handed Y-Up):
 *   heading = 0        => facing North (-Z): fwd = (-sin(h), 0, -cos(h)), right = (cos(h), 0, -sin(h))
 *   turning Left (A)   => heading increases (+yaw), steerAngle > 0, chassis roll < 0 (leans Right)
 *   turning Right (D)  => heading decreases (-yaw), steerAngle < 0, chassis roll > 0 (leans Left)
 *   rolling forward    => wheelSpin decreases (-forwardSpeed * dt / WHEEL_RADIUS)
 *   chassis pitch      => +pitch lifts nose UP (accel), -pitch dips nose DOWN (brake)
 */

import {
  CITY_CONFIG,
  CAR_CONFIG,
  SPAWN_CONFIG,
  getHeadingVectors,
  clamp,
  lerp,
  damp,
} from './config.js';

const _PHYS_BROADPHASE_MARGIN = 2.6; // > hypot(HALF_WIDTH, HALF_LENGTH) ≈ 2.42m
const _PHYS_PUSH_EPSILON = 0.005;
const _PHYS_SUSP_STIFFNESS = 78.0;
const _PHYS_SUSP_DAMPING = 11.5;
const _PHYS_DRIFT_GRACE_TIME = 0.75;
const _PHYS_YAW_GAIN = 0.165;
const _PHYS_EMPTY_CONTROLS = Object.freeze({
  forward: false,
  backward: false,
  left: false,
  right: false,
  handbrake: false,
});

/**
 * Exact 2D Separating Axis Theorem (SAT) overlap test between Car OBB and an AABB.
 * Tests all 4 unique face normals: World X, World Z, Car Right (U), Car Forward (V).
 *
 * @returns {null | { overlap: number, nx: number, nz: number, contactX: number, contactZ: number }}
 *   Normal (nx, nz) always points FROM the AABB TOWARD the car center.
 */
function _physTestObbAabb(cx, cz, rightX, rightZ, fwdX, fwdZ, hw, hl, aabb) {
  // Fast broad-phase AABB reject
  if (
    cx < aabb.minX - _PHYS_BROADPHASE_MARGIN ||
    cx > aabb.maxX + _PHYS_BROADPHASE_MARGIN ||
    cz < aabb.minZ - _PHYS_BROADPHASE_MARGIN ||
    cz > aabb.maxZ + _PHYS_BROADPHASE_MARGIN
  ) {
    return null;
  }

  const bx = (aabb.minX + aabb.maxX) * 0.5;
  const bz = (aabb.minZ + aabb.maxZ) * 0.5;
  const ehx = (aabb.maxX - aabb.minX) * 0.5;
  const ehz = (aabb.maxZ - aabb.minZ) * 0.5;

  const dx = cx - bx;
  const dz = cz - bz;

  const absRX = Math.abs(rightX);
  const absRZ = Math.abs(rightZ);
  const absFX = Math.abs(fwdX);
  const absFZ = Math.abs(fwdZ);

  // Axis 1: World X (1, 0)
  const rCarX = hw * absRX + hl * absFX;
  const overlapX = rCarX + ehx - Math.abs(dx);
  if (overlapX <= 0) return null;

  let minOverlap = overlapX;
  let nx = dx >= 0 ? 1 : -1;
  let nz = 0;

  // Axis 2: World Z (0, 1)
  const rCarZ = hw * absRZ + hl * absFZ;
  const overlapZ = rCarZ + ehz - Math.abs(dz);
  if (overlapZ <= 0) return null;

  if (overlapZ < minOverlap) {
    minOverlap = overlapZ;
    nx = 0;
    nz = dz >= 0 ? 1 : -1;
  }

  // Axis 3: Car Right U = (rightX, rightZ)
  const distU = dx * rightX + dz * rightZ;
  const rBoxU = ehx * absRX + ehz * absRZ;
  const overlapU = hw + rBoxU - Math.abs(distU);
  if (overlapU <= 0) return null;

  if (overlapU < minOverlap) {
    minOverlap = overlapU;
    const signU = distU >= 0 ? 1 : -1;
    nx = rightX * signU;
    nz = rightZ * signU;
  }

  // Axis 4: Car Forward V = (fwdX, fwdZ)
  const distV = dx * fwdX + dz * fwdZ;
  const rBoxV = ehx * absFX + ehz * absFZ;
  const overlapV = hl + rBoxV - Math.abs(distV);
  if (overlapV <= 0) return null;

  if (overlapV < minOverlap) {
    minOverlap = overlapV;
    const signV = distV >= 0 ? 1 : -1;
    nx = fwdX * signV;
    nz = fwdZ * signV;
  }

  // Estimate surface contact point on AABB boundary using the resolved car support point
  const dotU = rightX * nx + rightZ * nz;
  const dotV = fwdX * nx + fwdZ * nz;
  const su = Math.abs(dotU) < 1e-4 ? 0 : dotU > 0 ? -1 : 1;
  const sv = Math.abs(dotV) < 1e-4 ? 0 : dotV > 0 ? -1 : 1;
  const supportX = cx + nx * minOverlap + su * hw * rightX + sv * hl * fwdX;
  const supportZ = cz + nz * minOverlap + su * hw * rightZ + sv * hl * fwdZ;
  const contactX = clamp(supportX, aabb.minX, aabb.maxX);
  const contactZ = clamp(supportZ, aabb.minZ, aabb.maxZ);

  return {
    overlap: minOverlap,
    nx,
    nz,
    contactX,
    contactZ,
  };
}

/**
 * Compute gear display character from velocity and reverse state.
 */
function _physComputeGear(forwardSpeed, speed, speedKmh, isReversing) {
  if (forwardSpeed < -0.5 || (isReversing && forwardSpeed < -0.1)) return 'R';
  if (speed < 0.8) return 'N';
  if (speedKmh < 32) return '1';
  if (speedKmh < 64) return '2';
  if (speedKmh < 96) return '3';
  if (speedKmh < 126) return '4';
  return '5';
}

/**
 * Apply initial zeroed values onto the mutable state object.
 */
function _physInitState(state, x, z, heading, keepScore) {
  const prevTotal = keepScore ? state.totalDriftScore : 0;

  // Pose & Motion
  state.x = x;
  state.z = z;
  state.vx = 0;
  state.vz = 0;
  state.heading = heading;
  state.angularVelocity = 0;
  state.speed = 0;
  state.speedKmh = 0;
  state.forwardSpeed = 0;
  state.lateralSpeed = 0;

  // Steering & Wheels
  state.steerAngle = 0;
  state.wheelSpin = 0;

  // Dynamic Chassis Suspension
  state.pitch = 0;
  state.pitchVel = 0;
  state.roll = 0;
  state.rollVel = 0;
  state.bounce = 0;
  state.bounceVel = 0;

  // Drift & Lighting flags
  state.slipAngle = 0;
  state.isDrifting = false;
  state.driftIntensity = 0;
  state.isBraking = false;
  state.isReversing = false;
  state.handbrakeActive = false;
  state.gear = 'N';

  // Drift Scoring
  state.currentDriftScore = 0;
  state.driftMultiplier = 1;
  state.totalDriftScore = prevTotal;
  state.driftDuration = 0;

  // Collision Telemetry
  state.lastCollisionIntensity = 0;
  state.collisionCount = 0;
  state.timeSinceCollision = 999;
}

/**
 * Create the PolyDrive City car physics simulation controller.
 *
 * @param {Array<{minX:number, maxX:number, minZ:number, maxZ:number, label?:string}>} colliders
 * @returns {{ state: object, step: Function, reset: Function, checkAnyCollision: Function }}
 */
export function createCarPhysics(colliders = []) {
  const colliderList = Array.isArray(colliders) ? colliders : [];
  const hw = CAR_CONFIG.HALF_WIDTH;
  const hl = CAR_CONFIG.HALF_LENGTH;
  const worldBound = CITY_CONFIG.WORLD_BOUND;

  const state = {};
  let driftGraceTimer = 0;

  _physInitState(state, SPAWN_CONFIG.x, SPAWN_CONFIG.z, SPAWN_CONFIG.heading, false);

  /**
   * Returns true iff the car's current OBB overlaps any building/fountain collider.
   */
  function checkAnyCollision() {
    const vec = getHeadingVectors(state.heading);
    for (let i = 0; i < colliderList.length; i++) {
      if (
        _physTestObbAabb(
          state.x,
          state.z,
          vec.rightX,
          vec.rightZ,
          vec.fwdX,
          vec.fwdZ,
          hw,
          hl,
          colliderList[i]
        ) !== null
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Apply collision impulse response (bounce, tangential scrub, suspension jolt,
   * yaw deflection, drift score cancellation) and return event payload if significant.
   */
  function applyCollisionImpact(nx, nz, contactX, contactZ, label, vec, reportedEvents) {
    const vn = state.vx * nx + state.vz * nz;
    if (vn >= 0) return;

    const impact = -vn;
    const tx = -nz;
    const tz = nx;
    const vt = state.vx * tx + state.vz * tz;

    // Reflect normal velocity and scrub tangential velocity smoothly based on impact severity
    const newVn = impact * CAR_CONFIG.COLLISION_RESTITUTION;
    const impactRatio = clamp(impact / 18.0, 0, 1);
    const tangKeep = lerp(0.9, CAR_CONFIG.COLLISION_SPEED_KEEP, impactRatio);

    state.vx = nx * newVn + tx * (vt * tangKeep);
    state.vz = nz * newVn + tz * (vt * tangKeep);

    const intensity = clamp(impact / 22.0, 0.15, 1.0);

    // Suspension jolts: front hit (frontDot < 0) dips nose (-pitch), rear hit lifts nose (+pitch)
    const frontDot = nx * vec.fwdX + nz * vec.fwdZ;
    const sideDot = nx * vec.rightX + nz * vec.rightZ;
    state.pitchVel = clamp(state.pitchVel + frontDot * intensity * 1.45, -3.5, 3.5);
    state.rollVel = clamp(state.rollVel + sideDot * intensity * 1.55, -3.5, 3.5);
    state.bounceVel = clamp(state.bounceVel + intensity * 1.35, -3.0, 3.5);

    // Subtle yaw deflection from off-center contact lever arm: (r x F)_y = rz * fx - rx * fz
    const rx = contactX - state.x;
    const rz = contactZ - state.z;
    const torque = rz * nx - rx * nz;
    state.angularVelocity = clamp(state.angularVelocity + torque * intensity * 0.55, -3.5, 3.5);

    // Cancel unbanked drift combo on hard crash
    if (impact > 5.0 && state.currentDriftScore > 0) {
      state.currentDriftScore = 0;
      state.driftDuration = 0;
      state.driftMultiplier = 1;
      driftGraceTimer = 0;
    }

    // Track strongest impact for this step's telemetry/event reporting
    if (impact >= 0.4) {
      reportedEvents.push({
        type: 'collision',
        intensity,
        impactSpeed: impact,
        normalX: nx,
        normalZ: nz,
        x: contactX,
        z: contactZ,
        label: label || 'Building',
      });
    }
  }

  /**
   * Resolve OBB collisions against all building/fountain AABBs and world perimeter bounds.
   * Runs up to 3 iterative resolution passes so corners resolve cleanly with zero overlap.
   */
  function resolveCollisions(reportedEvents) {
    const vec = getHeadingVectors(state.heading);

    for (let iter = 0; iter < 3; iter++) {
      let hadOverlap = false;

      // 1. Resolve all building & fountain AABB colliders
      for (let i = 0; i < colliderList.length; i++) {
        const col = colliderList[i];
        const hit = _physTestObbAabb(
          state.x,
          state.z,
          vec.rightX,
          vec.rightZ,
          vec.fwdX,
          vec.fwdZ,
          hw,
          hl,
          col
        );
        if (hit !== null) {
          hadOverlap = true;
          state.x += hit.nx * (hit.overlap + _PHYS_PUSH_EPSILON);
          state.z += hit.nz * (hit.overlap + _PHYS_PUSH_EPSILON);
          applyCollisionImpact(
            hit.nx,
            hit.nz,
            hit.contactX,
            hit.contactZ,
            col.label,
            vec,
            reportedEvents
          );
        }
      }

      // 2. Clamp cleanly against outer city perimeter ±WORLD_BOUND using exact OBB extents
      const extentX = hw * Math.abs(vec.rightX) + hl * Math.abs(vec.fwdX);
      const extentZ = hw * Math.abs(vec.rightZ) + hl * Math.abs(vec.fwdZ);
      const maxX = worldBound - extentX;
      const maxZ = worldBound - extentZ;

      if (state.x > maxX) {
        hadOverlap = true;
        state.x = maxX - _PHYS_PUSH_EPSILON;
        applyCollisionImpact(-1, 0, worldBound, state.z, 'City Perimeter', vec, reportedEvents);
      } else if (state.x < -maxX) {
        hadOverlap = true;
        state.x = -maxX + _PHYS_PUSH_EPSILON;
        applyCollisionImpact(1, 0, -worldBound, state.z, 'City Perimeter', vec, reportedEvents);
      }

      if (state.z > maxZ) {
        hadOverlap = true;
        state.z = maxZ - _PHYS_PUSH_EPSILON;
        applyCollisionImpact(0, -1, state.x, worldBound, 'City Perimeter', vec, reportedEvents);
      } else if (state.z < -maxZ) {
        hadOverlap = true;
        state.z = -maxZ + _PHYS_PUSH_EPSILON;
        applyCollisionImpact(0, 1, state.x, -worldBound, 'City Perimeter', vec, reportedEvents);
      }

      if (!hadOverlap) break;
    }
  }

  /**
   * Advance the vehicle simulation by dt seconds.
   *
   * @param {number} dt Delta time in seconds
   * @param {{ forward?:boolean, backward?:boolean, left?:boolean, right?:boolean, handbrake?:boolean }} controls
   * @param {Function} [onEvent] Optional callback receiving collision / drift_banked events
   */
  function step(dt, controls, onEvent) {
    const stepDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.0001, 0.05);
    const ctrl = controls || _PHYS_EMPTY_CONTROLS;
    const forward = Boolean(ctrl.forward);
    const backward = Boolean(ctrl.backward);
    const left = Boolean(ctrl.left);
    const right = Boolean(ctrl.right);
    const handbrake = Boolean(ctrl.handbrake);

    state.timeSinceCollision = Math.min(999, state.timeSinceCollision + stepDt);

    // Save pre-step pose for narrow-alley wedge fallback guarantee
    const preX = state.x;
    const preZ = state.z;
    const preHeading = state.heading;
    const preWasClear = !checkAnyCollision();

    // 1. Decompose world velocity into current car local frame
    const vec0 = getHeadingVectors(state.heading);
    const prevVFwd = state.vx * vec0.fwdX + state.vz * vec0.fwdZ;
    const prevVRight = state.vx * vec0.rightX + state.vz * vec0.rightZ;
    const prevSpeed = Math.hypot(prevVFwd, prevVRight);

    let vFwd = prevVFwd;
    let vRight = prevVRight;
    let isBraking = false;
    let isReversing = false;

    // 2. Longitudinal acceleration, braking, reversing & coasting
    if (forward && !backward) {
      if (vFwd < -0.5) {
        vFwd = Math.min(0, vFwd + CAR_CONFIG.BRAKE_DECEL * stepDt);
        isBraking = true;
      } else {
        const speedRatio = clamp(Math.max(0, vFwd) / CAR_CONFIG.MAX_FORWARD_SPEED, 0, 1);
        const torqueCurve = 1.22 - 0.35 * speedRatio;
        vFwd += CAR_CONFIG.ACCEL_RATE * torqueCurve * stepDt;
        vFwd -= CAR_CONFIG.AIR_DRAG * vFwd * Math.abs(vFwd) * stepDt;
        if (vFwd > CAR_CONFIG.MAX_FORWARD_SPEED) {
          vFwd = CAR_CONFIG.MAX_FORWARD_SPEED;
        }
      }
    } else if (backward && !forward) {
      if (vFwd > 0.6) {
        vFwd = Math.max(0, vFwd - CAR_CONFIG.BRAKE_DECEL * stepDt);
        isBraking = true;
      } else {
        isReversing = true;
        vFwd -= CAR_CONFIG.REVERSE_ACCEL * stepDt;
        vFwd -= CAR_CONFIG.AIR_DRAG * vFwd * Math.abs(vFwd) * stepDt;
        if (vFwd < -CAR_CONFIG.MAX_REVERSE_SPEED) {
          vFwd = -CAR_CONFIG.MAX_REVERSE_SPEED;
        }
      }
    } else if (forward && backward) {
      if (Math.abs(vFwd) > 0.1) {
        const decel = CAR_CONFIG.BRAKE_DECEL * 0.75 * stepDt;
        vFwd = vFwd > 0 ? Math.max(0, vFwd - decel) : Math.min(0, vFwd + decel);
        isBraking = true;
      } else {
        vFwd = 0;
      }
    } else {
      vFwd *= Math.exp(-CAR_CONFIG.COAST_DRAG * stepDt);
      vFwd -= CAR_CONFIG.AIR_DRAG * vFwd * Math.abs(vFwd) * stepDt;
      if (Math.abs(vFwd) < 0.04) {
        vFwd = 0;
      }
    }

    // Handbrake mild speed drag (keeps momentum during sweeping drifts!)
    if (handbrake) {
      if (prevSpeed > 0.4 || Math.abs(vFwd) > 0.4) {
        isBraking = true;
      }
      const hbDrag = CAR_CONFIG.DRIFT_SPEED_DRAG * 6.5 * stepDt;
      if (Math.abs(vFwd) > hbDrag) {
        vFwd -= Math.sign(vFwd) * hbDrag;
      } else {
        vFwd = 0;
      }
    }

    // Track pure driving longitudinal acceleration for responsive nose pitch
    const longAccel = (vFwd - prevVFwd) / stepDt;

    // 3. Steering & Handbrake Drift Yaw Authority
    const steerInput = (left ? 1 : 0) - (right ? 1 : 0); // +1 left, -1 right
    const driftMode = handbrake && prevSpeed > 4.0;
    const speedRatio = clamp(prevSpeed / CAR_CONFIG.MAX_FORWARD_SPEED, 0, 1);

    // Slightly tighter max steer at top highway speed; full lock available during drift
    const maxSteer = driftMode
      ? CAR_CONFIG.MAX_STEER_ANGLE
      : CAR_CONFIG.MAX_STEER_ANGLE * (1.0 - 0.3 * speedRatio * speedRatio);
    const targetSteer = steerInput * maxSteer;
    const steerRate = steerInput === 0 ? CAR_CONFIG.STEER_RATE * 1.35 : CAR_CONFIG.STEER_RATE;
    const maxDeltaSteer = steerRate * stepDt;
    const steerDiff = targetSteer - state.steerAngle;
    if (Math.abs(steerDiff) <= maxDeltaSteer) {
      state.steerAngle = targetSteer;
    } else {
      state.steerAngle += Math.sign(steerDiff) * maxDeltaSteer;
    }

    // Subtle forward drift-kick assist when holding W + Space + A/D so powerslides stay fast
    if (driftMode && forward && !backward && steerInput !== 0 && vFwd > 2.0) {
      const kickAssist = Math.min(18.0, 5.5 + Math.abs(vRight) * 0.72);
      vFwd = Math.min(CAR_CONFIG.MAX_FORWARD_SPEED * 0.94, vFwd + kickAssist * stepDt);
    }

    // Bicycle-inspired arcade yaw rate
    const yawSpeedTerm = Math.min(Math.abs(vFwd), 22.0);
    const yawDir = vFwd >= -0.2 ? 1 : -1;
    const yawBoost = driftMode ? CAR_CONFIG.DRIFT_YAW_BOOST : 1.0;
    const targetYawRate = state.steerAngle * yawSpeedTerm * _PHYS_YAW_GAIN * yawBoost * yawDir;
    const yawDampLambda = driftMode ? 8.5 : 14.0;
    state.angularVelocity = damp(state.angularVelocity, targetYawRate, yawDampLambda, stepDt);
    if (Math.abs(vFwd) < 0.05 && Math.abs(vRight) < 0.05 && Math.abs(state.angularVelocity) < 0.01) {
      state.angularVelocity = 0;
    }

    // Reconstruct pre-rotation world velocity, then rotate car and project into new basis
    const vxPre = vFwd * vec0.fwdX + vRight * vec0.rightX;
    const vzPre = vFwd * vec0.fwdZ + vRight * vec0.rightZ;

    state.heading += state.angularVelocity * stepDt;
    const vec1 = getHeadingVectors(state.heading);

    vFwd = vxPre * vec1.fwdX + vzPre * vec1.fwdZ;
    vRight = vxPre * vec1.rightX + vzPre * vec1.rightZ;

    // Lateral tire grip damping (low grip in handbrake drift -> juicy sideways slide)
    const lateralGrip = driftMode ? CAR_CONFIG.DRIFT_LATERAL_GRIP : CAR_CONFIG.NORMAL_LATERAL_GRIP;
    vRight *= Math.exp(-lateralGrip * stepDt);
    if (Math.abs(vRight) < 0.02) {
      vRight = 0;
    }

    // Cap total speed to MAX_FORWARD_SPEED
    const preColSpeed = Math.hypot(vFwd, vRight);
    if (preColSpeed > CAR_CONFIG.MAX_FORWARD_SPEED) {
      const scale = CAR_CONFIG.MAX_FORWARD_SPEED / preColSpeed;
      vFwd *= scale;
      vRight *= scale;
    }

    state.vx = vFwd * vec1.fwdX + vRight * vec1.rightX;
    state.vz = vFwd * vec1.fwdZ + vRight * vec1.rightZ;

    // 4. Sub-stepped position integration + exact 2D SAT collision resolution
    const reportedEvents = [];
    const travelDist = Math.hypot(state.vx, state.vz) * stepDt;
    const subSteps = travelDist > 0.45 ? Math.min(6, Math.ceil(travelDist / 0.45)) : 1;
    const subDt = stepDt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      state.x += state.vx * subDt;
      state.z += state.vz * subDt;
      resolveCollisions(reportedEvents);
    }

    // Strict zero-overlap safety guarantee for impossible narrow-alley wedge cases
    if (preWasClear && checkAnyCollision()) {
      // First try reverting heading rotation while preserving sliding translation
      state.heading = preHeading;
      state.angularVelocity = 0;
      resolveCollisions(reportedEvents);
      if (checkAnyCollision()) {
        // Fallback: revert to last guaranteed non-overlapping pose & damp velocity
        state.x = preX;
        state.z = preZ;
        state.heading = preHeading;
        state.vx *= -CAR_CONFIG.COLLISION_RESTITUTION * 0.5;
        state.vz *= -CAR_CONFIG.COLLISION_RESTITUTION * 0.5;
      }
    }

    // Report strongest collision event from this step (with gentle anti-spam for micro-bumps)
    if (reportedEvents.length > 0) {
      let bestEv = reportedEvents[0];
      for (let i = 1; i < reportedEvents.length; i++) {
        if (reportedEvents[i].impactSpeed > bestEv.impactSpeed) {
          bestEv = reportedEvents[i];
        }
      }
      const shouldReport =
        bestEv.impactSpeed >= 1.2 || state.timeSinceCollision >= 0.25;
      if (shouldReport) {
        state.lastCollisionIntensity = bestEv.intensity;
        state.collisionCount += 1;
        state.timeSinceCollision = 0;
        if (typeof onEvent === 'function') {
          onEvent(bestEv);
        }
      }
    }

    // 5. Post-collision velocity decomposition & derived telemetry
    const vecPost = getHeadingVectors(state.heading);
    const postVFwd = state.vx * vecPost.fwdX + state.vz * vecPost.fwdZ;
    const postVRight = state.vx * vecPost.rightX + state.vz * vecPost.rightZ;
    const postSpeed = Math.hypot(state.vx, state.vz);

    state.forwardSpeed = postVFwd;
    state.lateralSpeed = postVRight;
    state.speed = postSpeed;
    state.speedKmh = postSpeed * 3.6;

    // Wheel spin (rolling forward => wheelSpin DECREASES)
    state.wheelSpin -= state.forwardSpeed * stepDt / CAR_CONFIG.WHEEL_RADIUS;

    // Lighting & gear flags
    state.isBraking = isBraking;
    state.isReversing = isReversing || (!forward && state.forwardSpeed < -0.5);
    state.handbrakeActive = handbrake;
    state.gear = _physComputeGear(state.forwardSpeed, state.speed, state.speedKmh, state.isReversing);

    // 6. Drift state & combo scoring
    const slipAngle = Math.atan2(Math.abs(postVRight), Math.abs(postVFwd) + 0.8);
    state.slipAngle = slipAngle;

    const isDrifting =
      postSpeed >= CAR_CONFIG.DRIFT_MIN_SPEED &&
      ((handbrake && (Math.abs(postVRight) > 1.2 || Math.abs(steerInput) > 0.01)) ||
        slipAngle > CAR_CONFIG.DRIFT_SLIP_THRESHOLD + 0.08);
    state.isDrifting = isDrifting;

    const driftIntensity = isDrifting
      ? clamp(Math.abs(postVRight) / 10.0 + (handbrake ? 0.38 : 0.0), 0.2, 1.0)
      : 0;
    state.driftIntensity = driftIntensity;

    if (isDrifting) {
      state.driftDuration += stepDt;
      state.driftMultiplier = Math.min(5, 1 + Math.floor(state.driftDuration / 1.5));
      state.currentDriftScore +=
        postSpeed * (0.65 + driftIntensity) * state.driftMultiplier * 3.8 * stepDt;
      driftGraceTimer = _PHYS_DRIFT_GRACE_TIME;
    } else if (state.currentDriftScore > 0) {
      driftGraceTimer -= stepDt;
      if (driftGraceTimer <= 0) {
        const points = Math.round(state.currentDriftScore);
        state.totalDriftScore += points;
        state.currentDriftScore = 0;
        state.driftDuration = 0;
        state.driftMultiplier = 1;
        driftGraceTimer = 0;
        if (points > 0 && typeof onEvent === 'function') {
          onEvent({
            type: 'drift_banked',
            points,
            totalDriftScore: state.totalDriftScore,
          });
        }
      }
    }

    // 7. Dynamic Chassis Suspension (damped harmonic spring for pitch, roll, bounce)
    const targetPitch = clamp(longAccel * 0.0036, -0.095, 0.085);
    const latFeel =
      steerInput * Math.min(postSpeed, 32.0) * (isDrifting ? 1.38 : 1.0) + postVRight * 1.4;
    const targetRoll = clamp(-latFeel * 0.0036, -0.145, 0.145);

    const pitchAcc =
      (targetPitch - state.pitch) * _PHYS_SUSP_STIFFNESS - state.pitchVel * _PHYS_SUSP_DAMPING;
    state.pitchVel += pitchAcc * stepDt;
    state.pitch = clamp(state.pitch + state.pitchVel * stepDt, -0.18, 0.16);

    const rollAcc =
      (targetRoll - state.roll) * _PHYS_SUSP_STIFFNESS - state.rollVel * _PHYS_SUSP_DAMPING;
    state.rollVel += rollAcc * stepDt;
    state.roll = clamp(state.roll + state.rollVel * stepDt, -0.22, 0.22);

    const bounceAcc =
      (0 - state.bounce) * _PHYS_SUSP_STIFFNESS - state.bounceVel * _PHYS_SUSP_DAMPING;
    state.bounceVel += bounceAcc * stepDt;
    state.bounce = clamp(state.bounce + state.bounceVel * stepDt, -0.18, 0.25);

    return state;
  }

  /**
   * Reset vehicle physics to spawn (or custom pose `{ x, z, heading, keepScore }`).
   */
  function reset(pose = null) {
    const x = pose && Number.isFinite(pose.x) ? pose.x : SPAWN_CONFIG.x;
    const z = pose && Number.isFinite(pose.z) ? pose.z : SPAWN_CONFIG.z;
    const heading = pose && Number.isFinite(pose.heading) ? pose.heading : SPAWN_CONFIG.heading;
    const keepScore = Boolean(pose && pose.keepScore);
    driftGraceTimer = 0;
    _physInitState(state, x, z, heading, keepScore);
    return state;
  }

  return { state, step, reset, checkAnyCollision };
}
