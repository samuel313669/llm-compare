/**
 * Unified 3D Spatial Fields engine (Falloff, Noise, Vortex) with blending.
 * Shared identically by 3D/2D mesh vertex deformation AND particle force simulation!
 */

import { clamp, curlNoise3D, noise3D, smoothstep, v3Add, v3Cross, v3Len, v3Norm, v3Scale, v3Sub } from './math.js';

/**
 * Evaluates a single spatial field at `worldPos` and `time`, returning a 3D displacement/force vector [dx, dy, dz]
 * and normalized weight [0..1].
 */
export function evaluateSingleField(field, worldPos, time) {
  const pos = field.position || [0, 0, 0];
  const radius = Math.max(1, field.radius ?? 220);
  const strength = field.strength ?? 0;
  const rel = v3Sub(worldPos, pos);
  const dist = v3Len(rel);

  // Smooth spherical falloff envelope
  const inner = radius * clamp(field.innerRatio ?? 0.15, 0, 0.95);
  const falloff = 1 - smoothstep(inner, radius, dist);
  if (falloff <= 1e-5 && field.type === 'falloff') {
    return { vec: [0, 0, 0], weight: 0 };
  }

  if (field.type === 'falloff') {
    // Directional or radial push/pull with falloff
    const dirMode = field.directionMode || 'radial';
    let dir;
    if (dirMode === 'custom' && field.direction) {
      dir = v3Norm(field.direction);
    } else if (dirMode === 'dent') {
      // Push inward along -Z / radial hammer indent profile
      const radial = dist > 1e-4 ? [rel[0] / dist, rel[1] / dist, 0] : [0, 0, 0];
      const pushZ = -1.0;
      dir = v3Norm([radial[0] * 0.42, radial[1] * 0.42, pushZ]);
    } else {
      dir = dist > 1e-4 ? v3Scale(rel, 1 / dist) : [0, 0, 1];
    }
    const mag = strength * falloff;
    return { vec: v3Scale(dir, mag), weight: falloff };
  }

  if (field.type === 'noise') {
    const freq = (field.frequency ?? 0.012);
    const speed = field.speed ?? 1.2;
    const seed = field.seed ?? 42;
    const env = field.bounded ? falloff : 1.0;
    const sx = rel[0] * freq;
    const sy = rel[1] * freq;
    const sz = rel[2] * freq + time * speed * 0.65;
    const c = curlNoise3D(sx, sy, sz, seed);
    const n2 = noise3D(sx * 1.7, sy * 1.7, sz * 1.3, seed + 99);
    const vec = [
      (c[0] * 0.8 + n2 * 0.2) * strength * env,
      (c[1] * 0.8 + n2 * 0.2) * strength * env,
      c[2] * 0.7 * strength * env,
    ];
    return { vec, weight: env };
  }

  if (field.type === 'vortex') {
    const axis = v3Norm(field.axis || [0, 0, 1]);
    const env = falloff;
    if (env <= 1e-5) return { vec: [0, 0, 0], weight: 0 };
    const swirl = v3Cross(axis, rel);
    const swirlLen = v3Len(swirl);
    const tangent = swirlLen > 1e-5 ? v3Scale(swirl, 1 / swirlLen) : [1, 0, 0];
    const radialProj = v3Sub(rel, v3Scale(axis, rel[0] * axis[0] + rel[1] * axis[1] + rel[2] * axis[2]));
    const radDir = v3Len(radialProj) > 1e-5 ? v3Norm(radialProj) : [0, 0, 0];
    const pull = field.inwardPull ?? -0.25;
    const mag = strength * env;
    const vec = v3Add(v3Scale(tangent, mag), v3Scale(radDir, mag * pull));
    return { vec, weight: env };
  }

  return { vec: [0, 0, 0], weight: 0 };
}

/**
 * Combines multiple spatial fields at `worldPos` & `time` using each field's blendMode (`add` | `max` | `multiply`).
 */
export function evaluateSpatialFields(fields, worldPos, time) {
  if (!fields || fields.length === 0) return [0, 0, 0];
  let acc = [0, 0, 0];
  for (const f of fields) {
    if (!f || f.enabled === false) continue;
    const { vec, weight } = evaluateSingleField(f, worldPos, time);
    const mode = f.blendMode || 'add';
    if (mode === 'multiply') {
      const m = lerp(1, clamp(1 + (f.strength ?? 0) * 0.01 * weight, 0, 4), weight);
      acc = [acc[0] * m, acc[1] * m, acc[2] * m];
    } else if (mode === 'max') {
      if (v3Len(vec) > v3Len(acc)) acc = vec;
    } else {
      acc[0] += vec[0];
      acc[1] += vec[1];
      acc[2] += vec[2];
    }
  }
  return acc;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}
