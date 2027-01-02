/**
 * PolyDrive City — Multi-Mode Damped Chase Camera & Trauma Micro-Shake Controller
 *
 * Coordinate Convention (Right-Handed Y-Up):
 *   heading = 0  => facing North (-Z): fwd = (-sin(h), 0, -cos(h)), right = (cos(h), 0, -sin(h))
 *   behind car   => car - fwd * distance  (+Z when heading = 0)
 *   ahead of car => car + fwd * lookAhead (-Z when heading = 0)
 *   left turn    => lateralSpeed > 0, angularVelocity > 0, outside of turn is +right
 *   right turn   => lateralSpeed < 0, angularVelocity < 0, outside of turn is -right
 */

import * as THREE from 'three';
import { CAMERA_MODES, getHeadingVectors, damp, clamp, lerp } from './config.js';

const _CAM_MIN_HEIGHT = 1.2;
const _CAM_MAX_REF_SPEED = 42.0; // Matches CAR_CONFIG.MAX_FORWARD_SPEED
const _CAM_TRAUMA_DECAY = 2.65;  // 1/s linear trauma decay
const _CAM_SHAKE_AMP = 0.45;     // Max positional shake amplitude (meters) at trauma = 1
const _CAM_FOV_STIFFNESS = 6.5;
const _CAM_SWING_STIFFNESS = 5.2;
const _CAM_REVERSE_STIFFNESS = 5.5;

/**
 * Safely extract numeric fields from carState with zero/default fallbacks.
 */
function _camReadState(carState) {
  const s = carState || {};
  const x = Number.isFinite(s.x) ? s.x : 0;
  const z = Number.isFinite(s.z) ? s.z : 0;
  const heading = Number.isFinite(s.heading) ? s.heading : 0;
  const speed = Number.isFinite(s.speed) ? Math.max(0, s.speed) : 0;
  const forwardSpeed = Number.isFinite(s.forwardSpeed) ? s.forwardSpeed : speed;
  const lateralSpeed = Number.isFinite(s.lateralSpeed) ? s.lateralSpeed : 0;
  const angularVelocity = Number.isFinite(s.angularVelocity) ? s.angularVelocity : 0;
  const steerAngle = Number.isFinite(s.steerAngle) ? s.steerAngle : 0;
  const isDrifting = Boolean(s.isDrifting);
  const driftIntensity = Number.isFinite(s.driftIntensity) ? clamp(s.driftIntensity, 0, 1) : 0;
  const isReversing = Boolean(s.isReversing) || forwardSpeed < -0.5;
  return {
    x,
    z,
    heading,
    speed,
    forwardSpeed,
    lateralSpeed,
    angularVelocity,
    steerAngle,
    isDrifting,
    driftIntensity,
    isReversing,
  };
}

/**
 * Compute target lateral drift camera swing (in meters along car's +right axis).
 * Shifts camera toward the outside of the turn during drifts for a heroic angle
 * on the sideways chassis and billowing rear tire smoke.
 */
function _camComputeTargetDriftSwing(mode, st, reverseFactor) {
  if (mode.id === 'top') return 0;

  const speedRatio = clamp(st.speed / _CAM_MAX_REF_SPEED, 0, 1);
  const slipSignal = clamp(st.lateralSpeed / 8.0, -1, 1);
  const turnSignal = clamp(st.angularVelocity / 2.2, -1, 1);
  const steerDir = st.forwardSpeed >= -0.2 ? 1 : -1;
  const steerSignal = clamp(st.steerAngle / 0.56, -1, 1) * steerDir;

  // Outside of a left turn is +right (positive lateralSpeed & positive angularVelocity)
  const outsideDir = clamp(slipSignal * 0.58 + turnSignal * 0.27 + steerSignal * 0.15, -1, 1);

  const isClose = mode.id === 'close';
  const maxDriftSwing = isClose ? 2.15 : 1.45;
  const maxCornerSwing = isClose ? 0.45 : 0.32;

  let swing = outsideDir * maxCornerSwing * speedRatio;
  if (st.isDrifting) {
    const driftStrength = Math.max(0.45, st.driftIntensity);
    const driftSwing = outsideDir * maxDriftSwing * driftStrength;
    swing = Math.abs(driftSwing) > Math.abs(swing) ? driftSwing : swing;
  }

  return swing * (1 - reverseFactor);
}

/**
 * Compute target reversing blend factor in [0..1].
 */
function _camComputeTargetReverse(st) {
  if (!st.isReversing) return 0;
  const revSpeed = Math.max(0, -st.forwardSpeed);
  return clamp(0.28 + revSpeed / 10.0, 0, 1);
}

/**
 * Compute ideal camera position, look-at target, and FOV for the given mode & car state.
 * Writes directly into outPos and outLook to avoid per-frame allocations.
 */
function _camComputeIdealPose(mode, st, driftSwing, reverseBlend, outPos, outLook) {
  const { fwdX, fwdZ, rightX, rightZ } = getHeadingVectors(st.heading);
  const speedRatio = clamp(st.speed / _CAM_MAX_REF_SPEED, 0, 1);
  const isTop = mode.id === 'top';
  const isClose = mode.id === 'close';

  let distance = mode.distance;
  let height = mode.height;
  let lookAhead = mode.lookAhead;
  let lookHeight = mode.lookHeight;
  let lookLateral = 0;

  if (isTop) {
    // Bird's-eye view: slight trailing offset behind heading so road ahead fills upper viewport
    // Keep distance + lookAhead strictly positive even in reverse to avoid overhead gimbal lock
    distance = lerp(mode.distance, mode.distance * 0.65, reverseBlend);
    height = mode.height + speedRatio * 2.2;
    lookAhead = lerp(mode.lookAhead + speedRatio * 2.5, 1.5, reverseBlend);
    lookHeight = mode.lookHeight;
  } else {
    // Chase modes ('close' & 'far'): speed stretch, drift frame room, and gentle reverse pull-forward
    const speedPullBack = (isClose ? 0.45 : 0.7) * speedRatio * (1 - reverseBlend);
    const driftPullBack = st.isDrifting ? (isClose ? 0.55 : 0.45) * st.driftIntensity * (1 - reverseBlend) : 0;
    const revScale = isClose ? 0.88 : 0.9;

    distance = lerp(mode.distance + speedPullBack + driftPullBack, mode.distance * revScale, reverseBlend);
    height = mode.height - (isClose ? 0.16 : 0.12) * speedRatio * (1 - reverseBlend) + 0.65 * reverseBlend;
    lookAhead = lerp(mode.lookAhead, isClose ? 1.2 : 2.0, reverseBlend);
    lookHeight = lerp(mode.lookHeight, mode.lookHeight * 0.82, reverseBlend);

    // Lead look target slightly into the turn apex so the drifting car stays framed near center
    const apexRatio = isClose ? 0.82 : 0.62;
    lookLateral = -driftSwing * (lookAhead / Math.max(distance, 1.0)) * apexRatio;
  }

  const clampedHeight = Math.max(_CAM_MIN_HEIGHT, height);

  outPos.set(
    st.x - fwdX * distance + rightX * driftSwing,
    clampedHeight,
    st.z - fwdZ * distance + rightZ * driftSwing
  );

  outLook.set(
    st.x + fwdX * lookAhead + rightX * lookLateral,
    lookHeight,
    st.z + fwdZ * lookAhead + rightZ * lookLateral
  );

  const idealFov = mode.baseFov + mode.maxFovBoost * speedRatio;
  return idealFov;
}

/**
 * Compute crisp multi-axis high-frequency micro-shake offset from trauma in [0..1].
 * Non-zero phase offsets ensure shake is always active even when elapsed === 0.
 */
function _camComputeShakeOffset(trauma, elapsed, outOffset) {
  if (trauma <= 0) {
    outOffset.set(0, 0, 0);
    return;
  }
  const mag = trauma * trauma * _CAM_SHAKE_AMP;
  const ox = Math.sin(elapsed * 59.0 + 0.65) * 0.65 + Math.cos(elapsed * 97.0 + 1.1) * 0.35;
  const oy = Math.cos(elapsed * 67.0 + 1.3) * 0.65 + Math.sin(elapsed * 103.0 + 2.4) * 0.35;
  const oz = Math.sin(elapsed * 53.0 + 2.1) * 0.65 + Math.cos(elapsed * 89.0 + 0.4) * 0.35;
  outOffset.set(ox * mag, oy * mag * 0.72, oz * mag);
}

/**
 * Create the PolyDrive City multi-mode damped camera controller.
 *
 * @param {THREE.PerspectiveCamera} camera
 * @returns {{
 *   cycleMode: Function,
 *   setMode: Function,
 *   getMode: Function,
 *   getModeIndex: Function,
 *   addShake: Function,
 *   getShake: Function,
 *   snapToCar: Function,
 *   update: Function,
 * }}
 */
export function createCameraController(camera) {
  let modeIndex = 0;
  let trauma = 0;
  let initialized = false;

  let driftSwing = 0;
  let reverseBlend = 0;
  let currentFov = CAMERA_MODES[0].baseFov;

  // Clean damped base pose (never corrupted by shake)
  const basePos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  // Reusable scratch vectors (zero per-frame GC allocation)
  const idealPos = new THREE.Vector3();
  const idealLook = new THREE.Vector3();
  const shakeOffset = new THREE.Vector3();
  const renderLook = new THREE.Vector3();

  function applyFov(nextFov) {
    currentFov = nextFov;
    if (camera && Number.isFinite(camera.fov) && Math.abs(camera.fov - nextFov) > 1e-4) {
      camera.fov = nextFov;
      if (typeof camera.updateProjectionMatrix === 'function') {
        camera.updateProjectionMatrix();
      }
    }
  }

  function applyToCamera(elapsed) {
    if (!camera) return;

    const mode = CAMERA_MODES[modeIndex];
    _camComputeShakeOffset(trauma, elapsed, shakeOffset);

    const finalX = basePos.x + shakeOffset.x;
    const finalY = Math.max(_CAM_MIN_HEIGHT, basePos.y + shakeOffset.y);
    const finalZ = basePos.z + shakeOffset.z;
    camera.position.set(finalX, finalY, finalZ);

    // Subtle complementary target shift keeps shake feeling punchy in both chase and top views
    const lookShakeScale = mode.id === 'top' ? 0.6 : 0.18;
    renderLook.set(
      lookTarget.x + shakeOffset.x * lookShakeScale,
      lookTarget.y + shakeOffset.y * lookShakeScale * 0.5,
      lookTarget.z + shakeOffset.z * lookShakeScale
    );
    camera.lookAt(renderLook);
  }

  function snapPoseInternal(carState) {
    const mode = CAMERA_MODES[modeIndex];
    const st = _camReadState(carState);

    reverseBlend = _camComputeTargetReverse(st);
    driftSwing = _camComputeTargetDriftSwing(mode, st, reverseBlend);

    const idealFov = _camComputeIdealPose(mode, st, driftSwing, reverseBlend, idealPos, idealLook);
    basePos.copy(idealPos);
    lookTarget.copy(idealLook);
    applyFov(idealFov);
    initialized = true;
  }

  function cycleMode() {
    modeIndex = (modeIndex + 1) % CAMERA_MODES.length;
    return CAMERA_MODES[modeIndex];
  }

  function setMode(indexOrId) {
    if (typeof indexOrId === 'number' && Number.isFinite(indexOrId)) {
      modeIndex = clamp(Math.floor(indexOrId), 0, CAMERA_MODES.length - 1);
    } else if (typeof indexOrId === 'string') {
      for (let i = 0; i < CAMERA_MODES.length; i++) {
        if (CAMERA_MODES[i].id === indexOrId) {
          modeIndex = i;
          break;
        }
      }
    }
    return CAMERA_MODES[modeIndex];
  }

  function getMode() {
    return CAMERA_MODES[modeIndex];
  }

  function getModeIndex() {
    return modeIndex;
  }

  function addShake(intensity) {
    if (Number.isFinite(intensity) && intensity > 0) {
      trauma = clamp(trauma + intensity, 0, 1);
    }
    return trauma;
  }

  function getShake() {
    return trauma;
  }

  function snapToCar(carState) {
    trauma = 0;
    snapPoseInternal(carState);
    applyToCamera(0);
  }

  function update(dt, elapsed, carState) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 1 / 60;
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;

    if (!initialized) {
      snapPoseInternal(carState);
    } else {
      const mode = CAMERA_MODES[modeIndex];
      const st = _camReadState(carState);

      const targetReverse = _camComputeTargetReverse(st);
      reverseBlend = damp(reverseBlend, targetReverse, _CAM_REVERSE_STIFFNESS, safeDt);

      const targetSwing = _camComputeTargetDriftSwing(mode, st, reverseBlend);
      driftSwing = damp(driftSwing, targetSwing, _CAM_SWING_STIFFNESS, safeDt);

      const idealFov = _camComputeIdealPose(mode, st, driftSwing, reverseBlend, idealPos, idealLook);

      basePos.x = damp(basePos.x, idealPos.x, mode.posStiffness, safeDt);
      basePos.y = Math.max(_CAM_MIN_HEIGHT, damp(basePos.y, idealPos.y, mode.posStiffness, safeDt));
      basePos.z = damp(basePos.z, idealPos.z, mode.posStiffness, safeDt);

      lookTarget.x = damp(lookTarget.x, idealLook.x, mode.lookStiffness, safeDt);
      lookTarget.y = damp(lookTarget.y, idealLook.y, mode.lookStiffness, safeDt);
      lookTarget.z = damp(lookTarget.z, idealLook.z, mode.lookStiffness, safeDt);

      const nextFov = damp(currentFov, idealFov, _CAM_FOV_STIFFNESS, safeDt);
      applyFov(nextFov);
    }

    trauma = Math.max(0, trauma - safeDt * _CAM_TRAUMA_DECAY);
    applyToCamera(safeElapsed);
  }

  return {
    cycleMode,
    setMode,
    getMode,
    getModeIndex,
    addShake,
    getShake,
    snapToCar,
    update,
  };
}
