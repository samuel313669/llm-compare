'use strict';

const constants = typeof require === 'function' ? require('./constants.js') : window.GargantuaConstants;

function length3(v) {
  return Math.hypot(v.x, v.y, v.z);
}

function addScaled(a, b, s) {
  return { x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s };
}

function scale(v, s) {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function accel(p, h2, rs) {
  const r2 = p.x * p.x + p.y * p.y + p.z * p.z;
  const r = Math.sqrt(r2);
  const factor = (-1.5 * rs * h2) / Math.max(r2 * r2 * r, 1e-8);
  return scale(p, factor);
}

function traceRay(origin, direction, mass, options) {
  const opts = options || {};
  const rs = constants.schwarzschildRadius(mass);
  const maxSteps = opts.maxSteps || 160;
  let p = { x: origin.x, y: origin.y, z: origin.z };
  let v = { x: direction.x, y: direction.y, z: direction.z };
  const vLen = length3(v) || 1;
  v = scale(v, 1 / vLen);
  const hv = cross(p, v);
  const h2 = hv.x * hv.x + hv.y * hv.y + hv.z * hv.z;
  let minR = length3(p);
  let captured = false;
  let escaped = false;

  for (let i = 0; i < maxSteps; i++) {
    const r = length3(p);
    minR = Math.min(minR, r);
    if (r < rs * 1.01) {
      captured = true;
      break;
    }
    if (r > 36 && p.x * v.x + p.y * v.y + p.z * v.z > 0) {
      escaped = true;
      break;
    }
    let dt = constants.clamp(0.075 * (r - 0.75 * rs), 0.028, 0.48);
    if (r < 2.2 * rs) dt = Math.min(dt, 0.035 + 0.04 * Math.max(r - rs, 0));
    const a = accel(p, h2, rs);
    const pNew = {
      x: p.x + v.x * dt + 0.5 * a.x * dt * dt,
      y: p.y + v.y * dt + 0.5 * a.y * dt * dt,
      z: p.z + v.z * dt + 0.5 * a.z * dt * dt
    };
    const an = accel(pNew, h2, rs);
    v = {
      x: v.x + 0.5 * (a.x + an.x) * dt,
      y: v.y + 0.5 * (a.y + an.y) * dt,
      z: v.z + 0.5 * (a.z + an.z) * dt
    };
    p = pNew;
  }

  const outLen = length3(v) || 1;
  return {
    captured,
    escaped,
    minR,
    position: p,
    direction: scale(v, 1 / outLen),
    impact: Math.sqrt(h2),
    rs
  };
}

const api = { traceRay, accel };

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}

if (typeof window !== 'undefined') {
  window.GargantuaGeodesic = api;
}
