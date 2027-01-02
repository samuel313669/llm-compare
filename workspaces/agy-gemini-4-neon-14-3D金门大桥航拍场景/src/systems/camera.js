import * as THREE from 'three';
import { BRIDGE_CONFIG, FLYOVER_WAYPOINTS, INITIAL_CAMERA } from '../config.js';

/**
 * Manages free OrbitControls observation and seamless switching into the
 * choreographed closed-loop Cinematic Flyover aerial tour.
 */
export function createCameraController(core, state) {
  const { camera, controls } = core;

  const posCurve = new THREE.CatmullRomCurve3(
    FLYOVER_WAYPOINTS.positions.map((p) => new THREE.Vector3(...p)),
    true,
    'centripetal',
    0.5
  );
  const targetCurve = new THREE.CatmullRomCurve3(
    FLYOVER_WAYPOINTS.targets.map((t) => new THREE.Vector3(...t)),
    true,
    'centripetal',
    0.5
  );

  // Full cinematic helicopter loop duration (~54 seconds for unhurried IMAX majesty)
  const LOOP_DURATION = 54.0;

  let flyoverActive = false;
  let progress = 0; // Normalized [0, 1) along spline
  let blendTimer = 0;
  const BLEND_IN_DURATION = 1.6;

  const blendStartPos = new THREE.Vector3();
  const blendStartTarget = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();
  const smoothedLook = new THREE.Vector3(...INITIAL_CAMERA.target);

  const listeners = new Set();

  function _notify() {
    for (const fn of listeners) {
      fn(flyoverActive);
    }
  }

  function _findNearestProgress(camPos) {
    let bestT = 0;
    let bestDistSq = Infinity;
    const samplePos = new THREE.Vector3();
    const samples = 90;
    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      posCurve.getPointAt(t, samplePos);
      const d2 = samplePos.distanceToSquared(camPos);
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestT = t;
      }
    }
    return bestT;
  }

  function setFlyover(active, options = {}) {
    const next = Boolean(active);
    if (next === flyoverActive) return flyoverActive;

    flyoverActive = next;
    state.flyoverActive = flyoverActive;

    if (flyoverActive) {
      controls.enabled = false;
      blendStartPos.copy(camera.position);
      blendStartTarget.copy(controls.target);
      smoothedLook.copy(controls.target);
      progress = typeof options.startProgress === 'number'
        ? ((options.startProgress % 1) + 1) % 1
        : _findNearestProgress(camera.position);
      blendTimer = options.instant ? BLEND_IN_DURATION : 0;
    } else {
      controls.target.copy(smoothedLook);
      controls.enabled = true;
      controls.update();
    }

    _notify();
    return flyoverActive;
  }

  function toggleFlyover() {
    return setFlyover(!flyoverActive);
  }

  function resetView() {
    if (flyoverActive) {
      setFlyover(false);
    }
    camera.position.set(...INITIAL_CAMERA.position);
    controls.target.set(...INITIAL_CAMERA.target);
    smoothedLook.set(...INITIAL_CAMERA.target);
    controls.update();
  }

  function setFlyoverProgress(t) {
    progress = ((t % 1) + 1) % 1;
    posCurve.getPointAt(progress, desiredPos);
    targetCurve.getPointAt(progress, desiredTarget);
    camera.position.copy(desiredPos);
    smoothedLook.copy(desiredTarget);
    camera.lookAt(smoothedLook);
    controls.target.copy(smoothedLook);
  }

  function update(dt) {
    if (!flyoverActive) {
      smoothedLook.copy(controls.target);
      return;
    }

    progress = (progress + dt / LOOP_DURATION) % 1.0;
    posCurve.getPointAt(progress, desiredPos);
    targetCurve.getPointAt(progress, desiredTarget);

    // Guarantee safe clearance above bay waves
    if (desiredPos.y < BRIDGE_CONFIG.WATER_Y + 8) {
      desiredPos.y = BRIDGE_CONFIG.WATER_Y + 8;
    }

    if (blendTimer < BLEND_IN_DURATION) {
      blendTimer = Math.min(BLEND_IN_DURATION, blendTimer + dt);
      const raw = blendTimer / BLEND_IN_DURATION;
      // Smoothstep cubic easing from manual pose into aerial spline
      const ease = raw * raw * (3 - 2 * raw);
      camera.position.lerpVectors(blendStartPos, desiredPos, ease);
      smoothedLook.lerpVectors(blendStartTarget, desiredTarget, ease);
    } else {
      const followAlpha = 1 - Math.exp(-dt * 4.2);
      camera.position.lerp(desiredPos, followAlpha);
      smoothedLook.lerp(desiredTarget, followAlpha);
    }

    camera.lookAt(smoothedLook);
    controls.target.copy(smoothedLook);
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    setFlyover,
    toggleFlyover,
    resetView,
    setFlyoverProgress,
    isFlyoverActive: () => flyoverActive,
    getProgress: () => progress,
    onChange,
    update,
  };
}
