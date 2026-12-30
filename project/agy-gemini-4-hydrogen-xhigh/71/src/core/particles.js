/**
 * Deterministic Fixed-Timestep Particle Simulation Engine:
 * - Fixed dt = 1/120s with checkpoint snapshots -> jump, scrub, reverse, motion-blur & fps=3/60 identical!
 * - Multiple emitters: Point, Curve, and Deformed Surface (area-weighted barycentric sampling + motion inheritance)
 * - Forces: Gravity, Directional, Attract/Repel, and Shared Spatial Fields (`evaluateSpatialFields`)
 * - Collisions: Moving Planes AND Deforming 3D Meshes (accelerated by 12x12x12 spatial voxel grid!)
 *   with bounce restitution, friction, collision color/life shift, and secondary burst emission
 * - 3D Trajectory Trails with configurable length, width, color, and fade
 */

import { clamp, hashUint, hexToRgb01, lerp, mulberry32, v3Add, v3Cross, v3Dot, v3Len, v3Norm, v3Scale, v3Sub } from './math.js';
import { evaluateSpatialFields } from './fields.js';
import { buildSurfaceSampler, samplePointOnMeshSurface } from './mesh3d.js';

export const SIM_DT = 1 / 120;
const CHECKPOINT_INTERVAL = 24; // every 0.2s
const MAX_PARTICLES = 1800;

/**
 * Builds a fast 12x12x12 spatial voxel grid over a transformed 3D mesh's triangles
 * so per-particle collision against deforming meshes runs in O(1) expected triangles!
 */
export function buildMeshCollider(mesh, worldMat, prevWorldMat = null, dtInv = 60) {
  const pos = mesh.positions;
  const idx = mesh.indices;
  const nVerts = pos.length / 3;
  const nTris = idx.length / 3;
  if (nVerts === 0 || nTris === 0) return null;

  // Transform vertices to world space once
  const wPos = new Float32Array(pos.length);
  const vVel = new Float32Array(pos.length);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const m = worldMat;
  const pm = prevWorldMat || worldMat;
  for (let i = 0; i < nVerts; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    wPos[i * 3] = wx; wPos[i * 3 + 1] = wy; wPos[i * 3 + 2] = wz;

    const px = pm[0] * x + pm[4] * y + pm[8] * z + pm[12];
    const py = pm[1] * x + pm[5] * y + pm[9] * z + pm[13];
    const pz = pm[2] * x + pm[6] * y + pm[10] * z + pm[14];
    vVel[i * 3] = (wx - px) * dtInv;
    vVel[i * 3 + 1] = (wy - py) * dtInv;
    vVel[i * 3 + 2] = (wz - pz) * dtInv;

    if (wx < minX) minX = wx;
    if (wy < minY) minY = wy;
    if (wz < minZ) minZ = wz;
    if (wx > maxX) maxX = wx;
    if (wy > maxY) maxY = wy;
    if (wz > maxZ) maxZ = wz;
  }

  // Pad AABB slightly
  const pad = 10;
  minX -= pad; minY -= pad; minZ -= pad;
  maxX += pad; maxY += pad; maxZ += pad;
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const spanZ = Math.max(1, maxZ - minZ);
  const G = 12;
  const cells = new Array(G * G * G);

  for (let t = 0; t < nTris; t++) {
    const ia = idx[t * 3] * 3, ib = idx[t * 3 + 1] * 3, ic = idx[t * 3 + 2] * 3;
    const tMinX = Math.min(wPos[ia], wPos[ib], wPos[ic]);
    const tMaxX = Math.max(wPos[ia], wPos[ib], wPos[ic]);
    const tMinY = Math.min(wPos[ia + 1], wPos[ib + 1], wPos[ic + 1]);
    const tMaxY = Math.max(wPos[ia + 1], wPos[ib + 1], wPos[ic + 1]);
    const tMinZ = Math.min(wPos[ia + 2], wPos[ib + 2], wPos[ic + 2]);
    const tMaxZ = Math.max(wPos[ia + 2], wPos[ib + 2], wPos[ic + 2]);

    const x0 = clamp(Math.floor(((tMinX - minX) / spanX) * G), 0, G - 1);
    const x1 = clamp(Math.floor(((tMaxX - minX) / spanX) * G), 0, G - 1);
    const y0 = clamp(Math.floor(((tMinY - minY) / spanY) * G), 0, G - 1);
    const y1 = clamp(Math.floor(((tMaxY - minY) / spanY) * G), 0, G - 1);
    const z0 = clamp(Math.floor(((tMinZ - minZ) / spanZ) * G), 0, G - 1);
    const z1 = clamp(Math.floor(((tMaxZ - minZ) / spanZ) * G), 0, G - 1);

    for (let gz = z0; gz <= z1; gz++) {
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const ci = (gz * G + gy) * G + gx;
          if (!cells[ci]) cells[ci] = [t];
          else cells[ci].push(t);
        }
      }
    }
  }

  return { wPos, vVel, indices: idx, min: [minX, minY, minZ], max: [maxX, maxY, maxZ], span: [spanX, spanY, spanZ], G, cells };
}

function closestPointOnTri(p, a, b, c) {
  const ab = v3Sub(b, a);
  const ac = v3Sub(c, a);
  const ap = v3Sub(p, a);

  const d1 = v3Dot(ab, ap);
  const d2 = v3Dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;

  const bp = v3Sub(p, b);
  const d3 = v3Dot(ab, bp);
  const d4 = v3Dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return v3Add(a, v3Scale(ab, v));
  }

  const cp = v3Sub(p, c);
  const d5 = v3Dot(ab, cp);
  const d6 = v3Dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return v3Add(a, v3Scale(ac, w));
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return v3Add(b, v3Scale(v3Sub(c, b), w));
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return v3Add(a, v3Add(v3Scale(ab, v), v3Scale(ac, w)));
}

function testMeshCollision(col, pPos, prevPos, radius = 4) {
  const { wPos, vVel, indices, min, max, span, G, cells } = col;
  if (
    pPos[0] + radius < min[0] || pPos[0] - radius > max[0] ||
    pPos[1] + radius < min[1] || pPos[1] - radius > max[1] ||
    pPos[2] + radius < min[2] || pPos[2] - radius > max[2]
  ) {
    return null;
  }

  const x0 = clamp(Math.floor(((Math.min(pPos[0], prevPos[0]) - radius - min[0]) / span[0]) * G), 0, G - 1);
  const x1 = clamp(Math.floor(((Math.max(pPos[0], prevPos[0]) + radius - min[0]) / span[0]) * G), 0, G - 1);
  const y0 = clamp(Math.floor(((Math.min(pPos[1], prevPos[1]) - radius - min[1]) / span[1]) * G), 0, G - 1);
  const y1 = clamp(Math.floor(((Math.max(pPos[1], prevPos[1]) + radius - min[1]) / span[1]) * G), 0, G - 1);
  const z0 = clamp(Math.floor(((Math.min(pPos[2], prevPos[2]) - radius - min[2]) / span[2]) * G), 0, G - 1);
  const z1 = clamp(Math.floor(((Math.max(pPos[2], prevPos[2]) + radius - min[2]) / span[2]) * G), 0, G - 1);

  let bestDist2 = radius * radius;
  let bestHit = null;
  const seen = new Set();

  for (let gz = z0; gz <= z1; gz++) {
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const list = cells[(gz * G + gy) * G + gx];
        if (!list) continue;
        for (const t of list) {
          if (seen.has(t)) continue;
          seen.add(t);
          const ia = indices[t * 3] * 3, ib = indices[t * 3 + 1] * 3, ic = indices[t * 3 + 2] * 3;
          const a = [wPos[ia], wPos[ia + 1], wPos[ia + 2]];
          const b = [wPos[ib], wPos[ib + 1], wPos[ib + 2]];
          const c = [wPos[ic], wPos[ic + 1], wPos[ic + 2]];

          const cp = closestPointOnTri(pPos, a, b, c);
          const diff = v3Sub(pPos, cp);
          const d2 = v3Dot(diff, diff);
          if (d2 < bestDist2) {
            bestDist2 = d2;
            const faceN = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
            const n = d2 > 1e-8 ? v3Norm(diff) : faceN;
            // Ensure normal points toward approaching side
            const finalN = v3Dot(n, faceN) >= 0 ? faceN : [-faceN[0], -faceN[1], -faceN[2]];
            const surfVel = [
              (vVel[ia] + vVel[ib] + vVel[ic]) / 3,
              (vVel[ia + 1] + vVel[ib + 1] + vVel[ic + 1]) / 3,
              (vVel[ia + 2] + vVel[ib + 2] + vVel[ic + 2]) / 3,
            ];
            bestHit = { point: cp, normal: finalN, surfVel };
          }
        }
      }
    }
  }
  return bestHit;
}

// --- Particle State Snapshot Cache ---

const simCache = new Map();

export function invalidateParticleCaches() {
  simCache.clear();
}

function cloneSimState(st) {
  return {
    step: st.step,
    nextId: st.nextId,
    emitterAccums: { ...st.emitterAccums },
    particles: st.particles.map((p) => ({
      ...p,
      pos: [...p.pos],
      vel: [...p.vel],
      colorStart: [...p.colorStart],
      colorEnd: [...p.colorEnd],
      trail: p.trail.map((tp) => [...tp]),
    })),
  };
}

function sampleEmitterPoint(em, emWorldMat, emPrevMat, geo2d, mesh3d, sampler, rng) {
  const srcType = em.sourceType || 'point';
  let localPos = [0, 0, 0];
  let localNormal = [0, 1, 0];
  const spreadPos = em.spreadRadius || 0;

  if (srcType === 'surface' && mesh3d && sampler && sampler.totalArea > 1e-5) {
    const s = samplePointOnMeshSurface(mesh3d, sampler, rng(), rng(), rng(), null);
    localPos = s.pos;
    localNormal = s.normal;
  } else if (srcType === 'curve' && geo2d && geo2d.length > 0) {
    const poly = geo2d[Math.floor(rng() * geo2d.length)];
    if (poly.pts.length >= 2) {
      const i = Math.floor(rng() * (poly.closed ? poly.pts.length : poly.pts.length - 1));
      const a = poly.pts[i], b = poly.pts[(i + 1) % poly.pts.length];
      const f = rng();
      localPos = [lerp(a[0], b[0], f), -lerp(a[1], b[1], f), (rng() - 0.5) * 18];
      const dx = b[0] - a[0], dy = -(b[1] - a[1]);
      localNormal = v3Norm([-dy, dx, (rng() - 0.5) * 0.4]);
    }
  } else {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const r = Math.cbrt(rng()) * spreadPos;
    localPos = [
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.sin(phi) * Math.sin(theta),
      r * Math.cos(phi),
    ];
    localNormal = v3Norm([Math.sin(phi) * Math.cos(theta), Math.abs(Math.sin(phi) * Math.sin(theta)) + 0.35, Math.cos(phi)]);
  }

  // Transform by emitter world matrix + compute emitter surface velocity
  const m = emWorldMat;
  const pm = emPrevMat || emWorldMat;
  const wx = m[0] * localPos[0] + m[4] * localPos[1] + m[8] * localPos[2] + m[12];
  const wy = m[1] * localPos[0] + m[5] * localPos[1] + m[9] * localPos[2] + m[13];
  const wz = m[2] * localPos[0] + m[6] * localPos[1] + m[10] * localPos[2] + m[14];

  const px = pm[0] * localPos[0] + pm[4] * localPos[1] + pm[8] * localPos[2] + pm[12];
  const py = pm[1] * localPos[0] + pm[5] * localPos[1] + pm[9] * localPos[2] + pm[13];
  const pz = pm[2] * localPos[0] + pm[6] * localPos[1] + pm[10] * localPos[2] + pm[14];

  const wnx = m[0] * localNormal[0] + m[4] * localNormal[1] + m[8] * localNormal[2];
  const wny = m[1] * localNormal[0] + m[5] * localNormal[1] + m[9] * localNormal[2];
  const wnz = m[2] * localNormal[0] + m[6] * localNormal[1] + m[10] * localNormal[2];

  const emVel = [(wx - px) / SIM_DT, (wy - py) / SIM_DT, (wz - pz) / SIM_DT];
  return { pos: [wx, wy, wz], normal: v3Norm([wnx, wny, wnz]), emVel };
}

/**
 * Deterministically evaluates a particle layer at time `t`, returning live particle instances
 * and trail ribbon segments ready for WebGL 2 depth-tested rendering!
 */
export function simulateParticlesAt(layer, comp, simEnv, t, versionKey) {
  const cacheKey = `${comp.id}:${layer.id}`;
  let entry = simCache.get(cacheKey);
  if (!entry || entry.versionKey !== versionKey) {
    entry = {
      versionKey,
      checkpoints: new Map(),
      lastQueryStep: -1,
    };
    entry.checkpoints.set(0, {
      step: 0,
      nextId: 1,
      emitterAccums: {},
      particles: [],
    });
    simCache.set(cacheKey, entry);
  }

  const inPoint = layer.inPoint ?? 0;
  const outPoint = layer.outPoint ?? comp.duration ?? 15;
  if (t < inPoint || t > outPoint) {
    return { particles: [], trailConfig: layer.particles?.trail || {} };
  }

  const simT = Math.max(0, t - inPoint);
  const targetStep = Math.floor(simT / SIM_DT + 1e-6);

  // Find latest checkpoint <= targetStep
  let bestCkStep = 0;
  for (const k of entry.checkpoints.keys()) {
    if (k <= targetStep && k > bestCkStep) bestCkStep = k;
  }

  const state = cloneSimState(entry.checkpoints.get(bestCkStep));
  const pCfg = layer.particles || {};
  const emitters = pCfg.emitters || [];
  const forces = pCfg.forces || {};
  const colliders = pCfg.colliders || [];
  const trailCfg = pCfg.trail || { enabled: true, length: 12, width: 3.5, fade: 0.85, color: '#ffae42' };
  const baseSeed = Number(pCfg.seed) || 2026;

  // Step forward deterministically from bestCkStep to targetStep
  // Cache scene env (meshes/fields/colliders) per 60Hz tick (`step >> 1`) so 120Hz stepping stays super fast!
  let lastEnvTick = -1;
  let stepScene = null;

  for (let s = bestCkStep; s < targetStep; s++) {
    const stepTime = inPoint + s * SIM_DT;
    const envTick = s >> 1;
    if (envTick !== lastEnvTick) {
      lastEnvTick = envTick;
      stepScene = simEnv(stepTime, stepTime - SIM_DT * 2);
    }

    const rng = mulberry32(hashUint(baseSeed ^ Math.imul(s + 1, 2654435761)));

    // 1. Emit new particles from each emitter
    for (const em of emitters) {
      if (em.enabled === false) continue;
      const rate = Math.max(0, stepScene.evalEmitterRate ? stepScene.evalEmitterRate(em, stepTime) : (em.rate ?? 0));
      if (rate <= 0) continue;
      const acc = (state.emitterAccums[em.id] || 0) + rate * SIM_DT;
      const toSpawn = Math.floor(acc);
      state.emitterAccums[em.id] = acc - toSpawn;

      const srcInfo = stepScene.getEmitterSource(em, stepTime);
      for (let k = 0; k < toSpawn; k++) {
        if (state.particles.length >= MAX_PARTICLES) break;
        const sampled = sampleEmitterPoint(
          em,
          srcInfo.worldMat,
          srcInfo.prevWorldMat,
          srcInfo.polys,
          srcInfo.mesh,
          srcInfo.sampler,
          rng
        );
        const speed = (em.speed ?? 180) * (0.7 + rng() * 0.6);
        const baseDir = em.direction || [0, 1, 0];
        const dirMix = em.normalWeight ?? 0.65;
        const randJit = [(rng() - 0.5) * 2, (rng() - 0.5) * 2, (rng() - 0.5) * 2];
        const spreadAngle = em.spread ?? 0.6;
        const launchDir = v3Norm([
          lerp(baseDir[0], sampled.normal[0], dirMix) + randJit[0] * spreadAngle,
          lerp(baseDir[1], sampled.normal[1], dirMix) + randJit[1] * spreadAngle,
          lerp(baseDir[2], sampled.normal[2], dirMix) + randJit[2] * spreadAngle,
        ]);
        const inherit = em.inheritVelocity ?? 0.35;
        const vel = v3Add(v3Scale(launchDir, speed), v3Scale(sampled.emVel, inherit));
        const life = Math.max(0.08, (em.life ?? 1.4) * (0.75 + rng() * 0.5));
        const cStart = hexToRgb01(em.colorStart || '#fff5c0');
        const cEnd = hexToRgb01(em.colorEnd || '#ff4800');

        state.particles.push({
          id: state.nextId++,
          pos: sampled.pos,
          vel,
          age: 0,
          life,
          size: (em.size ?? 6) * (0.75 + rng() * 0.5),
          drag: em.drag ?? 0.8,
          colorStart: cStart,
          colorEnd: cEnd,
          opacity: em.opacity ?? 1,
          bounces: 0,
          isSecondary: false,
          trail: trailCfg.enabled ? [[sampled.pos[0], sampled.pos[1], sampled.pos[2]]] : [],
        });
      }
    }

    // 2. Integrate forces, spatial fields, drag, and collisions
    const gravity = forces.gravity || [0, -480, 0];
    const wind = forces.wind || [0, 0, 0];
    const attractPos = forces.attractPos || [0, 0, 0];
    const attractStrength = forces.attractStrength || 0;
    const fieldWeight = forces.fieldStrength ?? 1.0;
    const activeFields = stepScene.fields || [];
    const activeMeshColliders = stepScene.colliders || [];

    const nextParticles = [];
    const secondaryQueue = [];

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.age += SIM_DT;
      if (p.age >= p.life) continue;

      const prevPos = [p.pos[0], p.pos[1], p.pos[2]];

      // Forces
      let ax = (gravity[0] || 0) + (wind[0] || 0);
      let ay = (gravity[1] || 0) + (wind[1] || 0);
      let az = (gravity[2] || 0) + (wind[2] || 0);

      if (Math.abs(attractStrength) > 1e-4) {
        const dVec = v3Sub(attractPos, p.pos);
        const dist = Math.max(25, v3Len(dVec));
        const f = attractStrength / (1 + (dist / 160) * (dist / 160));
        const dir = v3Scale(dVec, 1 / dist);
        ax += dir[0] * f;
        ay += dir[1] * f;
        az += dir[2] * f;
      }

      if (activeFields.length > 0 && Math.abs(fieldWeight) > 1e-4) {
        const fv = evaluateSpatialFields(activeFields, p.pos, stepTime);
        ax += fv[0] * 14 * fieldWeight;
        ay += fv[1] * 14 * fieldWeight;
        az += fv[2] * 14 * fieldWeight;
      }

      p.vel[0] += ax * SIM_DT;
      p.vel[1] += ay * SIM_DT;
      p.vel[2] += az * SIM_DT;

      const damp = Math.exp(-(p.drag ?? 0.6) * SIM_DT);
      p.vel[0] *= damp;
      p.vel[1] *= damp;
      p.vel[2] *= damp;

      p.pos[0] += p.vel[0] * SIM_DT;
      p.pos[1] += p.vel[1] * SIM_DT;
      p.pos[2] += p.vel[2] * SIM_DT;

      // Colliders (Planes + Deforming 3D Meshes)
      for (const col of colliders) {
        if (col.enabled === false) continue;
        const bounce = clamp(col.bounce ?? 0.55, 0, 1.2);
        const friction = clamp(col.friction ?? 0.25, 0, 1);

        if (col.type === 'plane') {
          const planeY = col.y ?? -180;
          const planeNormal = col.normal || [0, 1, 0];
          const planeOrigin = [0, planeY, 0];
          const signedDist = v3Dot(v3Sub(p.pos, planeOrigin), planeNormal);
          const radius = Math.max(2, p.size * 0.45);
          if (signedDist < radius && v3Dot(p.vel, planeNormal) < 0) {
            // Check optional horizontal bounds for anvil top
            if (!col.bounds || (Math.abs(p.pos[0]) <= col.bounds[0] && Math.abs(p.pos[2]) <= col.bounds[1])) {
              p.pos = v3Add(p.pos, v3Scale(planeNormal, radius - signedDist));
              const vn = v3Dot(p.vel, planeNormal);
              const vNorm = v3Scale(planeNormal, vn);
              const vTan = v3Sub(p.vel, vNorm);
              p.vel = v3Add(v3Scale(vTan, 1 - friction), v3Scale(vNorm, -bounce));
              onCollisionImpact(p, col, p.pos, planeNormal, rng, secondaryQueue);
            }
          }
        } else if (col.type === 'mesh' && col.layerId) {
          const mCol = activeMeshColliders.find((mc) => mc.layerId === col.layerId);
          if (mCol?.grid) {
            const hit = testMeshCollision(mCol.grid, p.pos, prevPos, Math.max(3, p.size * 0.5));
            if (hit) {
              const relVel = v3Sub(p.vel, hit.surfVel);
              const vn = v3Dot(relVel, hit.normal);
              if (vn < 0) {
                p.pos = v3Add(hit.point, v3Scale(hit.normal, Math.max(3.5, p.size * 0.55)));
                const vNorm = v3Scale(hit.normal, vn);
                const vTan = v3Sub(relVel, vNorm);
                const newRel = v3Add(v3Scale(vTan, 1 - friction), v3Scale(vNorm, -bounce));
                p.vel = v3Add(newRel, hit.surfVel);
                onCollisionImpact(p, col, hit.point, hit.normal, rng, secondaryQueue);
              }
            }
          }
        }
      }

      if (trailCfg.enabled && (s % 2 === 0)) {
        p.trail.push([p.pos[0], p.pos[1], p.pos[2]]);
        const maxTrail = Math.max(2, Math.round(trailCfg.length ?? 12));
        if (p.trail.length > maxTrail) p.trail.shift();
      }

      nextParticles.push(p);
    }

    for (const sp of secondaryQueue) {
      if (nextParticles.length < MAX_PARTICLES) nextParticles.push(sp);
    }
    state.particles = nextParticles;
    state.step = s + 1;

    if ((s + 1) % CHECKPOINT_INTERVAL === 0 && !entry.checkpoints.has(s + 1)) {
      entry.checkpoints.set(s + 1, cloneSimState(state));
    }
  }

  return {
    particles: state.particles,
    trailConfig: trailCfg,
    step: targetStep,
  };
}

function onCollisionImpact(p, col, hitPoint, normal, rng, secondaryQueue) {
  p.bounces++;
  if (col.colorOnHit) {
    p.colorStart = hexToRgb01(col.colorOnHit);
  }
  if (col.lifeScaleOnHit && p.bounces === 1) {
    p.life = Math.max(p.age + 0.08, p.age + (p.life - p.age) * col.lifeScaleOnHit);
  }
  if (col.secondaryBurst && !p.isSecondary && p.bounces === 1 && v3Len(p.vel) > 90) {
    const cnt = Math.min(4, Math.round(col.secondaryBurst));
    for (let j = 0; j < cnt; j++) {
      const jit = [(rng() - 0.5) * 1.4, rng() * 0.9 + 0.2, (rng() - 0.5) * 1.4];
      const d = v3Norm(v3Add(normal, jit));
      const spd = v3Len(p.vel) * (0.45 + rng() * 0.45);
      secondaryQueue.push({
        id: p.id * 100 + j + 1,
        pos: [...hitPoint],
        vel: v3Scale(d, spd),
        age: 0,
        life: 0.22 + rng() * 0.28,
        size: p.size * 0.58,
        drag: p.drag * 1.2,
        colorStart: [1, 0.92, 0.65],
        colorEnd: [1, 0.22, 0.02],
        opacity: 0.9,
        bounces: 1,
        isSecondary: true,
        trail: [[...hitPoint]],
      });
    }
  }
}
