// 3D Spatial Fields (Radial/Impact Falloff, 3D Curl/FBM Noise, Vortex Swirl) & Field Blending
// Shared identically between 3D Geometry Vertex Deformation and 3D Particle Physics!

import {
  clamp,
  smoothstep,
  vec3Add,
  vec3Sub,
  vec3Scale,
  vec3Dot,
  vec3Cross,
  vec3Len,
  vec3Norm,
  fbm3D,
  curlNoise3D,
  EPSILON
} from '../math/vecMat.js';

export function computeFieldFalloff(dist, radius, falloffPower = 2.0) {
  if (radius <= EPSILON) return 1.0;
  if (dist >= radius) return 0.0;
  const u = 1.0 - dist / radius;
  const s = smoothstep(0, 1, u);
  return Math.pow(s, Math.max(0.2, falloffPower));
}

// Evaluate a single spatial field at world/local position p = [x, y, z]
// Returns displacement / acceleration vector [dx, dy, dz] and scalar weight w in [0, 1]
export function evaluateSingleFieldAt(field, p, time = 0) {
  if (!field || field.enabled === false) {
    return { vector: [0, 0, 0], weight: 0 };
  }

  const center = field.center || [0, 0, 0];
  const radius = Math.max(1, field.radius ?? 180);
  const strength = field.strength ?? 40;
  const falloff = field.falloff ?? 1.6;
  const rel = vec3Sub(p, center);
  const dist = vec3Len(rel);
  const w = field.infinite ? 1.0 : computeFieldFalloff(dist, radius, falloff);
  if (w <= 1e-6 || Math.abs(strength) <= 1e-6) {
    return { vector: [0, 0, 0], weight: 0 };
  }

  const type = field.fieldType || 'radial'; // 'radial' | 'impact' | 'noise' | 'vortex'

  if (type === 'radial') {
    const dir = dist > EPSILON ? vec3Scale(rel, 1 / dist) : [0, -1, 0];
    return {
      vector: vec3Scale(dir, strength * w),
      weight: w
    };
  }

  if (type === 'impact') {
    // Blacksmith hammer impact field: compresses inward along strikeAxis near center
    // AND bulges/splashes radially perpendicular to strikeAxis near the rim!
    const axis = vec3Norm(field.axis || [0, 0, 1]);
    const axialComp = vec3Dot(rel, axis);
    const radialVec = vec3Sub(rel, vec3Scale(axis, axialComp));
    const radialDist = vec3Len(radialVec);
    const radialDir = radialDist > EPSILON ? vec3Scale(radialVec, 1 / radialDist) : [1, 0, 0];

    // Core dent profile (Gaussian-like crater) + conserved volume rim bulge
    const rNorm = clamp(dist / radius, 0, 1);
    const crater = Math.exp(-rNorm * rNorm * 5.5);
    const rimBulge = Math.sin(rNorm * Math.PI) * (1 - rNorm * 0.4) * 0.58;

    const dentDisp = vec3Scale(axis, strength * crater);
    const bulgeDisp = vec3Scale(radialDir, Math.abs(strength) * rimBulge);
    return {
      vector: vec3Add(dentDisp, bulgeDisp),
      weight: w
    };
  }

  if (type === 'noise') {
    const freq = Math.max(0.0005, field.frequency ?? 0.012);
    const speed = field.evolutionSpeed ?? 0.8;
    const seed = field.seed ?? 42;
    const nx = p[0] * freq;
    const ny = p[1] * freq;
    const nz = (p[2] || 0) * freq + time * speed;

    if (field.curl !== false) {
      const c = curlNoise3D(nx, ny, nz, seed);
      return {
        vector: vec3Scale(c, strength * w),
        weight: w
      };
    }
    const dx = fbm3D(nx, ny, nz, 3, seed);
    const dy = fbm3D(nx + 19.1, ny + 7.3, nz, 3, seed + 11);
    const dz = fbm3D(nx, ny + 31.7, nz + 13.9, 3, seed + 29);
    return {
      vector: [dx * strength * w, dy * strength * w, dz * strength * w],
      weight: w
    };
  }

  if (type === 'vortex') {
    const axis = vec3Norm(field.axis || [0, -1, 0]);
    const axial = vec3Scale(axis, vec3Dot(rel, axis));
    const radial = vec3Sub(rel, axial);
    const rLen = vec3Len(radial);
    const tangent = rLen > EPSILON ? vec3Norm(vec3Cross(axis, radial)) : [1, 0, 0];
    const pull = field.pull ?? -0.25; // negative pulls inward
    const lift = field.lift ?? 0.2;
    const radialUnit = rLen > EPSILON ? vec3Scale(radial, 1 / rLen) : [0, 0, 0];

    const swirlVec = vec3Add(
      vec3Add(vec3Scale(tangent, strength), vec3Scale(radialUnit, strength * pull)),
      vec3Scale(axis, strength * lift)
    );
    return {
      vector: vec3Scale(swirlVec, w),
      weight: w
    };
  }

  return { vector: [0, 0, 0], weight: 0 };
}

// Blend multiple spatial fields ('add' | 'average' | 'multiply' | 'max')
export function evaluateFieldListAt(fields, p, time = 0) {
  if (!fields || !fields.length) return { vector: [0, 0, 0], weight: 0 };
  let acc = [0, 0, 0];
  let maxW = 0;

  for (const f of fields) {
    if (!f || f.enabled === false) continue;
    const res = evaluateSingleFieldAt(f, p, time);
    if (res.weight <= 0) continue;
    const blend = f.blendMode || 'add';
    const mix = clamp(f.mix ?? 1.0, 0, 2);
    const v = vec3Scale(res.vector, mix);

    if (blend === 'multiply') {
      acc = [acc[0] * (1 + v[0] * 0.02), acc[1] * (1 + v[1] * 0.02), acc[2] * (1 + v[2] * 0.02)];
    } else if (blend === 'max') {
      if (vec3Len(v) > vec3Len(acc)) acc = v;
    } else {
      acc = vec3Add(acc, v);
    }
    if (res.weight > maxW) maxW = res.weight;
  }

  return { vector: acc, weight: maxW };
}
