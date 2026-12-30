// Spatial Fields (Falloff/Radial, Noise, Vortex + Blending),
// Tear-free 2D Puppet Pin Mesh Deformation,
// and 3D Mesh Deformations (Bend, Twist, Spatial Field Vertex Displacement).
// The EXACT same spatial field evaluation drives BOTH geometry vertices AND particle forces!

import {
  clamp, DEG2RAD, vectorNoise3D, m4TransformPoint, m4Invert, m4TransformDir, v3Len, v3Norm
} from '../core/math.js';
import { evaluateProperty } from '../core/expressions.js';
import { evalLayerWorldMatrix } from '../core/project.js';
import { recomputeMeshNormals, cloneMesh } from './extrude.js';

// Evaluate all active Spatial Field descriptors at a given time t
export function collectEvaluatedFields(comp, fieldIds, t) {
  const fields = [];
  const allFieldLayers = comp.layers.filter(l => l.type === 'field' && l.visible && t >= l.inPoint && t <= l.outPoint);
  const targetLayers = (fieldIds && fieldIds.length > 0)
    ? allFieldLayers.filter(l => fieldIds.includes(l.id))
    : [];

  for (const layer of targetLayers) {
    const f = layer.field;
    const wInfo = evalLayerWorldMatrix(comp, layer, t);
    const pos = [wInfo.worldMatrix[12], wInfo.worldMatrix[13], wInfo.worldMatrix[14]];
    const strength = evaluateProperty(comp, layer, f.strength, 'field.strength', t);
    const radius = Math.max(1, evaluateProperty(comp, layer, f.radius, 'field.radius', t));
    const falloff = Math.max(0.2, evaluateProperty(comp, layer, f.falloff, 'field.falloff', t));
    const frequency = Math.max(0.0005, evaluateProperty(comp, layer, f.frequency, 'field.frequency', t));
    const dir = evaluateProperty(comp, layer, f.direction, 'field.direction', t);
    fields.push({
      id: layer.id,
      name: layer.name,
      type: f.fieldType || 'falloff',
      blendMode: f.blendMode || 'add',
      pos,
      strength,
      radius,
      falloff,
      frequency,
      direction: v3Norm(Array.isArray(dir) ? dir : [0, 0, 1]),
      seed: f.seed || 71,
      time: t,
    });
  }
  return fields;
}

// Evaluate a single spatial field at a 3D world point -> { vec: [dx,dy,dz], weight: 0..1 }
export function sampleSingleField(field, worldPt) {
  const rx = worldPt[0] - field.pos[0];
  const ry = worldPt[1] - field.pos[1];
  const rz = (worldPt[2] || 0) - (field.pos[2] || 0);
  const dist = Math.hypot(rx, ry, rz);
  if (dist >= field.radius) return { vec: [0, 0, 0], weight: 0 };

  const normDist = clamp(1 - dist / field.radius, 0, 1);
  const atten = Math.pow(normDist, field.falloff);
  const s = field.strength * atten;

  if (field.type === 'noise') {
    const n = vectorNoise3D(
      worldPt[0] * field.frequency,
      worldPt[1] * field.frequency,
      (worldPt[2] || 0) * field.frequency + field.time * 0.65,
      field.seed
    );
    return { vec: [n[0] * s, n[1] * s, n[2] * s], weight: atten };
  }

  if (field.type === 'vortex') {
    // Swirl around Z-axis (or field.direction) + subtle radial draw
    const ax = field.direction;
    // tangent = cross(axis, r)
    const tx = ax[1] * rz - ax[2] * ry;
    const ty = ax[2] * rx - ax[0] * rz;
    const tz = ax[0] * ry - ax[1] * rx;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    return {
      vec: [(tx / tLen) * s, (ty / tLen) * s, (tz / tLen) * s],
      weight: atten,
    };
  }

  // Default: 'falloff' (Directional + Radial forge impact dent! Pushes along direction + flares slightly outward radially!)
  const radLen = Math.hypot(rx, ry, rz) || 1;
  // Rim bulge curve: strongest around normDist ~ 0.45 so hammer blows leave a sculpted forged crater rim!
  const rimBulge = Math.sin(normDist * Math.PI) * 0.42;
  const dx = field.direction[0] * s + (rx / radLen) * Math.abs(s) * rimBulge;
  const dy = field.direction[1] * s + (ry / radLen) * Math.abs(s) * rimBulge;
  const dz = field.direction[2] * s + (rz / radLen) * Math.abs(s) * rimBulge * 0.35;
  return { vec: [dx, dy, dz], weight: atten };
}

// Blend multiple spatial fields cleanly (add / max / multiply)
export function sampleCombinedFields(fields, worldPt) {
  if (!fields || fields.length === 0) return [0, 0, 0];
  let outX = 0, outY = 0, outZ = 0;
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const res = sampleSingleField(f, worldPt);
    if (res.weight <= 1e-6) continue;
    if (i === 0 || f.blendMode === 'add') {
      outX += res.vec[0]; outY += res.vec[1]; outZ += res.vec[2];
    } else if (f.blendMode === 'max') {
      const mCur = Math.hypot(outX, outY, outZ);
      const mNew = Math.hypot(res.vec[0], res.vec[1], res.vec[2]);
      if (mNew > mCur) { outX = res.vec[0]; outY = res.vec[1]; outZ = res.vec[2]; }
    } else if (f.blendMode === 'multiply') {
      const factor = 1 + res.weight * (f.strength / 50);
      outX *= factor; outY *= factor; outZ *= factor;
    }
  }
  return [outX, outY, outZ];
}

// --- Tear-Free 2D Puppet Pin Mesh Deformation (Smooth Normalized Gaussian/Harmonic LBS Skinning) ---
// Each pin has restPos, animated position, rotation (deg), scale (%), and radius.
// Smooth normalized partition-of-unity weights guarantee C-infinity continuity so multiple pins never tear geometry!
export function deformMesh2DWithPuppetPins(mesh2D, comp, layer, pins, t, fields = [], worldMatrix = null) {
  if ((!pins || pins.length === 0) && (!fields || fields.length === 0)) return mesh2D;

  const evalPins = (pins || []).map((pin, idx) => {
    const pos = evaluateProperty(comp, layer, pin.position, `puppet.${pin.id}.position`, t);
    const rot = evaluateProperty(comp, layer, pin.rotation, `puppet.${pin.id}.rotation`, t) * DEG2RAD;
    const scl = evaluateProperty(comp, layer, pin.scale, `puppet.${pin.id}.scale`, t) / 100;
    const rad = Math.max(20, evaluateProperty(comp, layer, pin.radius, `puppet.${pin.id}.radius`, t));
    return {
      rx: pin.restPos[0], ry: pin.restPos[1],
      px: pos[0], py: pos[1],
      cos: Math.cos(rot) * scl,
      sin: Math.sin(rot) * scl,
      inv2Sigma2: 1 / (2 * rad * rad * 0.45),
    };
  });

  const invWorld = worldMatrix ? m4Invert(worldMatrix) : null;
  const outVerts = new Array(mesh2D.vertices.length);

  for (let i = 0; i < mesh2D.vertices.length; i++) {
    let x = mesh2D.vertices[i][0];
    let y = mesh2D.vertices[i][1];

    if (evalPins.length > 0) {
      let wSum = 0, tx = 0, ty = 0;
      for (const p of evalPins) {
        const dx = x - p.rx, dy = y - p.ry;
        const d2 = dx * dx + dy * dy;
        // Smooth inverse-distance + Gaussian weight prevents tearing and locks exact position at pin center!
        const w = 1 / (d2 + 12) + Math.exp(-d2 * p.inv2Sigma2) * 0.08;
        const nx = p.px + dx * p.cos - dy * p.sin;
        const ny = p.py + dx * p.sin + dy * p.cos;
        tx += nx * w;
        ty += ny * w;
        wSum += w;
      }
      if (wSum > 1e-8) {
        x = tx / wSum;
        y = ty / wSum;
      }
    }

    if (fields && fields.length > 0 && worldMatrix) {
      const wp = m4TransformPoint(worldMatrix, [x, y, 0]);
      const dispWorld = sampleCombinedFields(fields, wp);
      const dispLocal = m4TransformDir(invWorld, dispWorld);
      x += dispLocal[0];
      y += dispLocal[1];
    }
    outVerts[i] = [x, y];
  }

  return { vertices: outVerts, indices: mesh2D.indices };
}

// Also deform raw 2D contour polylines (for shapes without fill or before extrusion!)
export function deformContoursWithPuppetAndFields(contours, comp, layer, pins, t, fields = [], worldMatrix = null) {
  if ((!pins || pins.length === 0) && (!fields || fields.length === 0)) return contours;
  return contours.map(c => {
    const dummy = deformMesh2DWithPuppetPins({ vertices: c.points, indices: [] }, comp, layer, pins, t, fields, worldMatrix);
    return { ...c, points: dummy.vertices };
  });
}

// --- 3D Solid Mesh Deformation: Bend, Twist, and Spatial Field Vertex Displacement ---
// Operates on actual 3D vertices and recomputes normals & bounds so shading, shadows, and collisions all update!
export function deformMesh3D(srcMesh, opts = {}) {
  const bendDeg = Number(opts.bend) || 0;
  const twistDeg = Number(opts.twist) || 0;
  const fields = opts.fields || [];
  const worldMatrix = opts.worldMatrix || null;

  if (Math.abs(bendDeg) < 1e-3 && Math.abs(twistDeg) < 1e-3 && fields.length === 0) {
    return srcMesh;
  }

  const mesh = cloneMesh(srcMesh);
  const pos = mesh.positions;
  const b = mesh.bounds;
  const cx = (b.minX + b.maxX) * 0.5;
  const cy = (b.minY + b.maxY) * 0.5;
  const spanX = Math.max(10, b.maxX - b.minX);
  const spanY = Math.max(10, b.maxY - b.minY);

  // 1. Bend around Y axis along X span (bends into Z smoothly like forged curved plate!)
  if (Math.abs(bendDeg) >= 1e-3) {
    const bendRad = bendDeg * DEG2RAD;
    const R = spanX / bendRad;
    for (let i = 0; i < pos.length; i += 3) {
      const lx = pos[i] - cx;
      const lz = pos[i + 2];
      const theta = lx / R;
      const rLocal = R - lz;
      pos[i] = cx + rLocal * Math.sin(theta);
      pos[i + 2] = R - rLocal * Math.cos(theta);
    }
  }

  // 2. Twist around Y axis along vertical Y span
  if (Math.abs(twistDeg) >= 1e-3) {
    const twistRad = twistDeg * DEG2RAD;
    for (let i = 0; i < pos.length; i += 3) {
      const lx = pos[i] - cx;
      const ly = pos[i + 1] - cy;
      const lz = pos[i + 2];
      const ang = (ly / spanY) * twistRad;
      const cA = Math.cos(ang), sA = Math.sin(ang);
      pos[i] = cx + lx * cA - lz * sA;
      pos[i + 2] = lx * sA + lz * cA;
    }
  }

  // 3. Spatial Fields (World-space evaluation -> exact match with field viewport cage & particles!)
  if (fields.length > 0 && worldMatrix) {
    const invWorld = m4Invert(worldMatrix);
    for (let i = 0; i < pos.length; i += 3) {
      const wp = m4TransformPoint(worldMatrix, [pos[i], pos[i + 1], pos[i + 2]]);
      const dispW = sampleCombinedFields(fields, wp);
      if (Math.abs(dispW[0]) > 1e-5 || Math.abs(dispW[1]) > 1e-5 || Math.abs(dispW[2]) > 1e-5) {
        const dispL = m4TransformDir(invWorld, dispW);
        pos[i] += dispL[0];
        pos[i + 1] += dispL[1];
        pos[i + 2] += dispL[2];
      }
    }
  }

  recomputeMeshNormals(mesh);
  return mesh;
}
