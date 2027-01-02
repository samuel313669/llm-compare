'use strict';

const constants = typeof require === 'function' ? require('./constants.js') : window.GargantuaConstants;

function createCamera(overrides) {
  const opts = overrides || {};
  const state = {
    yaw: opts.yaw == null ? constants.CONSTANTS.DEFAULT_YAW : opts.yaw,
    pitch: opts.pitch == null ? constants.CONSTANTS.DEFAULT_PITCH : opts.pitch,
    distance: opts.distance == null ? constants.CONSTANTS.DEFAULT_DISTANCE : opts.distance,
    targetYaw: 0,
    targetPitch: 0,
    targetDistance: 0,
    autoOrbit: Boolean(opts.autoOrbit),
    dragging: false
  };
  state.targetYaw = state.yaw;
  state.targetPitch = state.pitch;
  state.targetDistance = state.distance;
  return state;
}

function clampPitch(pitch) {
  const limit = constants.CONSTANTS.PITCH_LIMIT;
  return constants.clamp(pitch, -limit, limit);
}

function clampDistance(distance) {
  return constants.clamp(distance, constants.CONSTANTS.MIN_DISTANCE, constants.CONSTANTS.MAX_DISTANCE);
}

function orbitBy(camera, deltaYaw, deltaPitch) {
  camera.targetYaw += deltaYaw;
  camera.targetPitch = clampPitch(camera.targetPitch + deltaPitch);
  return camera;
}

function zoomBy(camera, delta) {
  const next = camera.targetDistance * Math.exp(delta);
  camera.targetDistance = clampDistance(next);
  return camera;
}

function setAutoOrbit(camera, enabled) {
  camera.autoOrbit = Boolean(enabled);
  return camera;
}

function updateCamera(camera, dt) {
  const t = Math.max(0, dt || 0);
  if (camera.autoOrbit && !camera.dragging) {
    camera.targetYaw += t * 0.085;
  }
  const follow = 1 - Math.exp(-t * 10);
  camera.yaw += (camera.targetYaw - camera.yaw) * follow;
  camera.pitch += (camera.targetPitch - camera.pitch) * follow;
  camera.distance += (camera.targetDistance - camera.distance) * follow;
  camera.pitch = clampPitch(camera.pitch);
  camera.distance = clampDistance(camera.distance);
  return camera;
}

function cameraPosition(camera) {
  const cp = Math.cos(camera.pitch);
  return {
    x: Math.sin(camera.yaw) * cp * camera.distance,
    y: Math.sin(camera.pitch) * camera.distance,
    z: Math.cos(camera.yaw) * cp * camera.distance
  };
}

function normalize(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function cameraBasis(camera) {
  const pos = cameraPosition(camera);
  const forward = normalize({ x: -pos.x, y: -pos.y, z: -pos.z });
  const worldUp = Math.abs(forward.y) > 0.98 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
  const right = normalize(cross(forward, worldUp));
  const up = normalize(cross(right, forward));
  return { position: pos, right, up, forward };
}

const api = {
  createCamera,
  clampPitch,
  clampDistance,
  orbitBy,
  zoomBy,
  setAutoOrbit,
  updateCamera,
  cameraPosition,
  cameraBasis
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}

if (typeof window !== 'undefined') {
  window.GargantuaCamera = api;
}
