// Deterministic Checkpoint-Cached 3D Particle System
// Supports multiple emitters (point, curve, deformed 3D surface inheriting emitter velocity),
// forces (gravity, directional, attractor/repeller, 2.8 spatial fields),
// collisions against moving planes & actively deforming 3D meshes (bounce, friction, hit color/life change, secondary sparks),
// and 3D world-space trajectory trails with strict timestamp determinism (no repeat advance on motion-blur or scrubbing).

import {
  clamp,
  lerp,
  vec2Dist,
  vec3Add,
  vec3Sub,
  vec3Scale,
  vec3Dot,
  vec3Cross,
  vec3Len,
  vec3Norm,
  vec3Lerp,
  mat4TransformPoint,
  mat4TransformDir,
  mulberry32,
  hashString,
  EPSILON
} from '../math/vecMat.js';
import { flattenContour } from '../geometry/vector2d.js';
import { evaluateFieldListAt } from '../geometry/fields.js';

const SIM_DT = 1 / 90;         // Fixed 90 Hz physics step
const CHECKPOINT_STEPS = 45;   // Snapshot every 0.5 seconds

// Map: layerId -> { signature: string, checkpoints: Map<stepIndex, ParticleStateSnapshot> }
const _particleCaches = new Map();

export function clearAllParticleCaches() {
  _particleCaches.clear();
}

function cloneParticle(p) {
  return {
    id: p.id,
    pos: [p.pos[0], p.pos[1], p.pos[2]],
    prevPos: [p.prevPos[0], p.prevPos[1], p.prevPos[2]],
    vel: [p.vel[0], p.vel[1], p.vel[2]],
    age: p.age,
    life: p.life,
    size: p.size,
    seed01: p.seed01,
    hitCount: p.hitCount,
    hitFlash: p.hitFlash,
    isSecondary: p.isSecondary,
    trail: p.trail.map((pt) => [pt[0], pt[1], pt[2]])
  };
}

function cloneSnapshot(state) {
  return {
    step: state.step,
    nextUid: state.nextUid,
    emitAccum: { ...state.emitAccum },
    particles: state.particles.map(cloneParticle)
  };
}

function evalColorRamp3(c0, c1, c2, u) {
  if (u < 0.5) return vec3Lerp(c0, c1, u * 2);
  return vec3Lerp(c1, c2, (u - 0.5) * 2);
}

function evalScalarRamp3(s0, s1, s2, u) {
  if (u < 0.5) return lerp(s0, s1, u * 2);
  return lerp(s1, s2, (u - 0.5) * 2);
}

// Build area-weighted triangle table in world space for surface emission & collision
export function buildWorldMeshTriangles(mesh, worldMat, prevMesh, prevWorldMat, dt) {
  if (!mesh || !mesh.positions?.length || !mesh.indices?.length) return null;
  const pos = mesh.positions;
  const idx = mesh.indices;
  const hasPrev = prevMesh && prevMesh.positions?.length === pos.length;
  const pPos = hasPrev ? prevMesh.positions : pos;
  const pMat = prevWorldMat || worldMat;

  const vCount = pos.length / 3;
  const wVerts = new Array(vCount);
  const wVels = new Array(vCount);
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const invDt = dt > 1e-5 ? 1 / dt : 0;
  for (let v = 0; v < vCount; v++) {
    const o = v * 3;
    const wp = mat4TransformPoint(worldMat, [pos[o], pos[o + 1], pos[o + 2]]);
    const pp = mat4TransformPoint(pMat, [pPos[o], pPos[o + 1], pPos[o + 2]]);
    wVerts[v] = wp;
    wVels[v] = [(wp[0] - pp[0]) * invDt, (wp[1] - pp[1]) * invDt, (wp[2] - pp[2]) * invDt];
    if (wp[0] < minX) minX = wp[0];
    if (wp[1] < minY) minY = wp[1];
    if (wp[2] < minZ) minZ = wp[2];
    if (wp[0] > maxX) maxX = wp[0];
    if (wp[1] > maxY) maxY = wp[1];
    if (wp[2] > maxZ) maxZ = wp[2];
  }

  const tCount = idx.length / 3;
  // Subsample dense collider triangles gracefully if huge, keeping full surface coverage
  const stride = tCount > 1400 ? Math.ceil(tCount / 1400) : 1;
  const tris = [];
  const cumAreas = [];
  let totalArea = 0;

  for (let t = 0; t < tCount; t += stride) {
    const i0 = idx[t * 3];
    const i1 = idx[t * 3 + 1];
    const i2 = idx[t * 3 + 2];
    const a = wVerts[i0], b = wVerts[i1], c = wVerts[i2];
    const ab = vec3Sub(b, a);
    const ac = vec3Sub(c, a);
    const cr = vec3Cross(ab, ac);
    const area2 = vec3Len(cr);
    if (area2 < 1e-4) continue;
    const normal = vec3Scale(cr, 1 / area2);
    const area = area2 * 0.5;
    // Boost emission weight if vertices are moving rapidly (e.g. active hammer deformation site!)
    const vAvg = [
      (wVels[i0][0] + wVels[i1][0] + wVels[i2][0]) / 3,
      (wVels[i0][1] + wVels[i1][1] + wVels[i2][1]) / 3,
      (wVels[i0][2] + wVels[i1][2] + wVels[i2][2]) / 3
    ];
    const motionBoost = 1 + Math.min(8.0, vec3Len(vAvg) * 0.025);
    totalArea += area * motionBoost;
    cumAreas.push(totalArea);

    tris.push({
      a, b, c,
      normal,
      vel: vAvg,
      minX: Math.min(a[0], b[0], c[0]),
      minY: Math.min(a[1], b[1], c[1]),
      minZ: Math.min(a[2], b[2], c[2]),
      maxX: Math.max(a[0], b[0], c[0]),
      maxY: Math.max(a[1], b[1], c[1]),
      maxZ: Math.max(a[2], b[2], c[2])
    });
  }

  return {
    tris,
    cumAreas,
    totalArea,
    bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] }
  };
}

// Closest point on 3D triangle (a, b, c) to point p
function closestPointOnTriangle3D(p, a, b, c) {
  const ab = vec3Sub(b, a);
  const ac = vec3Sub(c, a);
  const ap = vec3Sub(p, a);
  const d1 = vec3Dot(ab, ap);
  const d2 = vec3Dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;

  const bp = vec3Sub(p, b);
  const d3 = vec3Dot(ab, bp);
  const d4 = vec3Dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return vec3Add(a, vec3Scale(ab, v));
  }

  const cp = vec3Sub(p, c);
  const d5 = vec3Dot(ab, cp);
  const d6 = vec3Dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return vec3Add(a, vec3Scale(ac, w));
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return vec3Add(b, vec3Scale(vec3Sub(c, b), w));
  }

  const denom = 1.0 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return vec3Add(a, vec3Add(vec3Scale(ab, v), vec3Scale(ac, w)));
}

function samplePointOnCurveContours(contours, worldMat, rng) {
  if (!contours || !contours.length) {
    return { pos: mat4TransformPoint(worldMat, [0, 0, 0]), dir: [0, -1, 0] };
  }
  // Prefer tip of last active trimmed stroke or random arc point along curves
  const chosen = contours[Math.min(contours.length - 1, Math.floor(rng() * contours.length))];
  const flat = flattenContour(chosen, 6);
  if (!flat.points.length) {
    return { pos: mat4TransformPoint(worldMat, [0, 0, 0]), dir: [0, -1, 0] };
  }
  // Bias 55% toward writing tip of last contour for vivid stroke-writing sparks, 45% along stroke body
  const pickTip = chosen === contours[contours.length - 1] && rng() < 0.55;
  let ptLocal, tanLocal = [0, -1];
  if (pickTip && chosen.strokeCenterline && chosen.strokeCenterline.length >= 2) {
    const cl = chosen.strokeCenterline;
    ptLocal = cl[cl.length - 1];
    const prev = cl[cl.length - 2];
    const d = vec2Dist(ptLocal, prev);
    if (d > 1e-4) tanLocal = [(ptLocal[0] - prev[0]) / d, (ptLocal[1] - prev[1]) / d];
  } else {
    const idx = Math.floor(rng() * flat.points.length);
    const nxt = (idx + 1) % flat.points.length;
    ptLocal = flat.points[idx];
    const d = vec2Dist(flat.points[nxt], ptLocal);
    if (d > 1e-4) tanLocal = [(flat.points[nxt][0] - ptLocal[0]) / d, (flat.points[nxt][1] - ptLocal[1]) / d];
  }
  return {
    pos: mat4TransformPoint(worldMat, [ptLocal[0], ptLocal[1], 0]),
    dir: vec3Norm(mat4TransformDir(worldMat, [tanLocal[0], tanLocal[1], -0.4]))
  };
}

function computeParticleSignature(project, comp, layer) {
  // Hash structural & parameter config so edits immediately invalidate cached simulation snapshots
  const pData = layer.particleData || {};
  const payload = JSON.stringify({
    in: layer.inPoint,
    out: layer.outPoint,
    tr: layer.transform,
    pd: pData,
    // Include upstream node graph & referenced text/collider parameters so changing character invalidates cache!
    nodes: comp.nodeGraph ? comp.nodeGraph.nodes.map((n) => [n.id, n.type, n.params]) : null,
    links: comp.nodeGraph ? comp.nodeGraph.links.map((l) => [l.fromNode, l.fromPort, l.toNode, l.toPort]) : null,
    texts: comp.layers.filter((l) => l.type === 'text').map((l) => [l.id, l.textData?.text, l.textData?.fontFamily, l.textData?.fontSize])
  });
  return String(hashString(payload));
}

function stepParticleSimulation(state, stepIdx, env) {
  const t = stepIdx * SIM_DT;
  const pData = env.particleData;
  const baseSeed = (Number(pData.seed) || 1337) >>> 0;
  const rng = mulberry32((baseSeed ^ Math.imul(stepIdx + 1, 2654435761)) >>> 0);

  const maxParticles = pData.maxParticles || 1200;
  const drag = clamp(env.evalScalar(pData.drag, t, 0.8), 0, 15);
  const gravity = env.evalVec3(pData.gravity, t, [0, 520, 0]); // +Y is downward in AE 3D space!
  const dirForce = env.evalVec3(pData.directionalForce, t, [0, 0, 0]);
  const trailMaxPts = clamp(Math.round(env.evalScalar(pData.trailLength, t, 8)), 0, 24);

  // 1. Emit new particles from all configured emitters
  const emitters = pData.emitters || [];
  for (let eIdx = 0; eIdx < emitters.length; eIdx++) {
    const em = emitters[eIdx];
    if (!em || em.enabled === false) continue;
    const rate = Math.max(0, env.evalScalar(em.rate, t, 0));
    const speed = env.evalScalar(em.initialSpeed, t, 220);
    const spread = clamp(env.evalScalar(em.spread, t, 0.65), 0, 2.0);
    const lifeMean = Math.max(0.08, env.evalScalar(em.lifetime, t, 1.1));
    const baseSize = Math.max(0.5, env.evalScalar(em.size, t, 4.5));
    const inheritVel = em.inheritVelocity ?? 0.65;

    const accKey = em.id || `em_${eIdx}`;
    let acc = (state.emitAccum[accKey] || 0) + rate * SIM_DT;
    let toSpawn = Math.floor(acc);
    state.emitAccum[accKey] = acc - toSpawn;
    if (state.particles.length + toSpawn > maxParticles) {
      toSpawn = Math.max(0, maxParticles - state.particles.length);
    }

    if (toSpawn <= 0) continue;

    const srcInfo = env.getEmitterSourceAt(em, t, SIM_DT);

    for (let k = 0; k < toSpawn; k++) {
      let spawnPos = [srcInfo.origin[0], srcInfo.origin[1], srcInfo.origin[2]];
      let spawnDir = [0, -1, -0.35];
      let surfVel = srcInfo.originVel || [0, 0, 0];

      if (em.sourceType === 'surface' && srcInfo.triTable && srcInfo.triTable.tris.length > 0) {
        const tbl = srcInfo.triTable;
        const targetA = rng() * tbl.totalArea;
        let lo = 0, hi = tbl.cumAreas.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (tbl.cumAreas[mid] < targetA) lo = mid + 1;
          else hi = mid;
        }
        const tri = tbl.tris[lo];
        let u = rng(), v = rng();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const w = 1 - u - v;
        spawnPos = [
          tri.a[0] * w + tri.b[0] * u + tri.c[0] * v + tri.normal[0] * 1.5,
          tri.a[1] * w + tri.b[1] * u + tri.c[1] * v + tri.normal[1] * 1.5,
          tri.a[2] * w + tri.b[2] * u + tri.c[2] * v + tri.normal[2] * 1.5
        ];
        spawnDir = tri.normal;
        surfVel = tri.vel;
      } else if (em.sourceType === 'curve' && srcInfo.contours && srcInfo.contours.length > 0) {
        const cSample = samplePointOnCurveContours(srcInfo.contours, srcInfo.worldMat, rng);
        spawnPos = cSample.pos;
        spawnDir = cSample.dir;
      } else {
        // Point emitter with optional jitter radius
        const jr = em.jitterRadius || 4;
        spawnPos = [
          spawnPos[0] + (rng() * 2 - 1) * jr,
          spawnPos[1] + (rng() * 2 - 1) * jr,
          spawnPos[2] + (rng() * 2 - 1) * jr
        ];
        spawnDir = vec3Norm(em.direction || [0, -1, -0.3]);
      }

      // Apply cone spread around spawnDir
      const randVec = [rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1];
      const launchDir = vec3Norm(vec3Add(spawnDir, vec3Scale(randVec, spread)));
      const spd = speed * (0.55 + rng() * 0.85);
      const vel = [
        launchDir[0] * spd + surfVel[0] * inheritVel,
        launchDir[1] * spd + surfVel[1] * inheritVel,
        launchDir[2] * spd + surfVel[2] * inheritVel
      ];

      state.particles.push({
        id: state.nextUid++,
        pos: spawnPos,
        prevPos: [...spawnPos],
        vel,
        age: 0,
        life: lifeMean * (0.65 + rng() * 0.7),
        size: baseSize * (0.6 + rng() * 0.8),
        seed01: rng(),
        hitCount: 0,
        hitFlash: 0,
        isSecondary: false,
        trail: trailMaxPts > 0 ? [[...spawnPos]] : []
      });
    }
  }

  if (state.particles.length === 0) {
    state.step = stepIdx + 1;
    return;
  }

  // Gather active forces, spatial fields & colliders at time t
  const spatialFields = env.getSpatialFieldsAt(t);
  const colliders = env.getCollidersAt(t, SIM_DT);
  const attractor = pData.attractor;
  const bounce = clamp(pData.restitution ?? 0.48, 0, 1);
  const friction = clamp(pData.friction ?? 0.25, 0, 1);
  const secondaryOnHit = clamp(Math.round(pData.secondaryCount ?? 2), 0, 4);
  const hitLifeMult = clamp(pData.hitLifeMultiplier ?? 0.82, 0.1, 1.5);

  const survivors = [];
  const newlySpawnedSecondary = [];

  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    p.age += SIM_DT;
    if (p.age >= p.life) continue;

    p.prevPos = [p.pos[0], p.pos[1], p.pos[2]];
    p.hitFlash = Math.max(0, p.hitFlash - SIM_DT * 4.5);

    // Accumulate acceleration: gravity + directional + attractor/repeller + 2.8 spatial fields
    let ax = gravity[0] + dirForce[0];
    let ay = gravity[1] + dirForce[1];
    let az = gravity[2] + dirForce[2];

    if (attractor && attractor.enabled) {
      const aPos = env.evalVec3(attractor.position, t, [640, 360, 0]);
      const aStr = env.evalScalar(attractor.strength, t, 0);
      const aRad = Math.max(10, env.evalScalar(attractor.radius, t, 320));
      const toA = vec3Sub(aPos, p.pos);
      const dist = vec3Len(toA);
      if (dist > 2 && dist < aRad && Math.abs(aStr) > 1e-3) {
        const fall = 1 - dist / aRad;
        const f = aStr * fall;
        ax += (toA[0] / dist) * f;
        ay += (toA[1] / dist) * f;
        az += (toA[2] / dist) * f;
      }
    }

    if (spatialFields.length > 0) {
      const fRes = evaluateFieldListAt(spatialFields, p.pos, t);
      // Spatial fields drive particle acceleration proportionally!
      const fieldGain = pData.fieldForceScale ?? 14.0;
      ax += fRes.vector[0] * fieldGain;
      ay += fRes.vector[1] * fieldGain;
      az += fRes.vector[2] * fieldGain;
    }

    // Semi-implicit Euler with drag
    const damp = Math.exp(-drag * SIM_DT);
    p.vel[0] = (p.vel[0] + ax * SIM_DT) * damp;
    p.vel[1] = (p.vel[1] + ay * SIM_DT) * damp;
    p.vel[2] = (p.vel[2] + az * SIM_DT) * damp;

    const nextPos = [
      p.pos[0] + p.vel[0] * SIM_DT,
      p.pos[1] + p.vel[1] * SIM_DT,
      p.pos[2] + p.vel[2] * SIM_DT
    ];

    // 2. Check Collisions against Planes & Deforming 3D Meshes!
    let collided = false;
    let hitNormal = null;
    let hitSurfVel = [0, 0, 0];
    let hitPoint = nextPos;

    for (const col of colliders) {
      if (col.kind === 'plane') {
        // Plane defined by point col.point and unit normal col.normal
        const d0 = vec3Dot(vec3Sub(p.pos, col.point), col.normal);
        const d1 = vec3Dot(vec3Sub(nextPos, col.point), col.normal);
        const rad = p.size * 0.45;
        // Check within bounded plane extent if finite
        if (d0 >= rad * 0.25 && d1 < rad) {
          const relX = nextPos[0] - col.point[0];
          const relZ = nextPos[2] - col.point[2];
          if (!col.halfExtents || (Math.abs(relX) <= col.halfExtents[0] && Math.abs(relZ) <= col.halfExtents[1])) {
            collided = true;
            hitNormal = col.normal;
            hitSurfVel = col.vel || [0, 0, 0];
            hitPoint = vec3Add(nextPos, vec3Scale(col.normal, rad - d1 + 0.4));
            break;
          }
        }
      } else if (col.kind === 'mesh' && col.triTable) {
        const b = col.triTable.bounds;
        const pad = p.size + 12;
        if (
          nextPos[0] < b.min[0] - pad || nextPos[0] > b.max[0] + pad ||
          nextPos[1] < b.min[1] - pad || nextPos[1] > b.max[1] + pad ||
          nextPos[2] < b.min[2] - pad || nextPos[2] > b.max[2] + pad
        ) {
          continue;
        }
        const hitR = Math.max(3.5, p.size * 0.85);
        const tris = col.triTable.tris;
        for (let ti = 0; ti < tris.length; ti++) {
          const tri = tris[ti];
          if (
            nextPos[0] < tri.minX - hitR || nextPos[0] > tri.maxX + hitR ||
            nextPos[1] < tri.minY - hitR || nextPos[1] > tri.maxY + hitR ||
            nextPos[2] < tri.minZ - hitR || nextPos[2] > tri.maxZ + hitR
          ) {
            continue;
          }
          const cp = closestPointOnTriangle3D(nextPos, tri.a, tri.b, tri.c);
          const diff = vec3Sub(nextPos, cp);
          const dist = vec3Len(diff);
          const relVel = vec3Sub(p.vel, tri.vel);
          // Collide if particle penetrates within hitR and is moving into the triangle normal
          if (dist < hitR && vec3Dot(relVel, tri.normal) < 0) {
            collided = true;
            hitNormal = tri.normal;
            hitSurfVel = tri.vel;
            hitPoint = vec3Add(cp, vec3Scale(tri.normal, hitR + 0.35));
            break;
          }
        }
        if (collided) break;
      }
    }

    if (collided && hitNormal) {
      p.pos = hitPoint;
      const relV = vec3Sub(p.vel, hitSurfVel);
      const vn = vec3Dot(relV, hitNormal);
      if (vn < 0) {
        const normalComp = vec3Scale(hitNormal, vn);
        const tangentComp = vec3Sub(relV, normalComp);
        const bouncedRel = vec3Add(
          vec3Scale(normalComp, -bounce),
          vec3Scale(tangentComp, 1 - friction)
        );
        p.vel = vec3Add(bouncedRel, hitSurfVel);
      }
      p.hitCount++;
      p.hitFlash = 1.0;
      p.life = Math.max(p.age + 0.06, p.life * hitLifeMult);

      // Secondary spark emission on strong first collision!
      const impactSpeed = Math.abs(vn);
      if (
        !p.isSecondary &&
        p.hitCount === 1 &&
        secondaryOnHit > 0 &&
        impactSpeed > 75 &&
        state.particles.length + newlySpawnedSecondary.length < maxParticles
      ) {
        for (let s = 0; s < secondaryOnHit; s++) {
          const jitter = [rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1];
          const sDir = vec3Norm(vec3Add(hitNormal, vec3Scale(jitter, 0.85)));
          const sSpd = impactSpeed * (0.35 + rng() * 0.45);
          newlySpawnedSecondary.push({
            id: state.nextUid++,
            pos: [...hitPoint],
            prevPos: [...hitPoint],
            vel: vec3Add(vec3Scale(sDir, sSpd), hitSurfVel),
            age: 0,
            life: Math.max(0.18, (p.life - p.age) * (0.45 + rng() * 0.35)),
            size: Math.max(1.2, p.size * 0.52),
            seed01: rng(),
            hitCount: 1,
            hitFlash: 1.0,
            isSecondary: true,
            trail: trailMaxPts > 0 ? [[...hitPoint]] : []
          });
        }
      }
    } else {
      p.pos = nextPos;
    }

    if (trailMaxPts > 0) {
      p.trail.push([p.pos[0], p.pos[1], p.pos[2]]);
      while (p.trail.length > trailMaxPts) {
        p.trail.shift();
      }
    } else if (p.trail.length > 0) {
      p.trail.length = 0;
    }

    survivors.push(p);
  }

  if (newlySpawnedSecondary.length > 0) {
    survivors.push(...newlySpawnedSecondary);
  }

  state.particles = survivors;
  state.step = stepIdx + 1;
}

// Deterministically sample particles & 3D trails at arbitrary continuous timestamp `time`
// Never mutates state across repeated/motion-blur calls at same or earlier timestamps!
export function evaluateParticleLayerAtTime(project, comp, layer, time, envCallbacks) {
  if (!layer || !layer.particleData) return { particles: [], trailMeta: null };
  const startT = Math.max(0, layer.startTime || 0);
  if (time < (layer.inPoint ?? 0) || time > (layer.outPoint ?? comp.duration) || time < startT) {
    return { particles: [], trailMeta: null };
  }

  const sig = computeParticleSignature(project, comp, layer);
  let cacheEntry = _particleCaches.get(layer.id);
  if (!cacheEntry || cacheEntry.signature !== sig) {
    cacheEntry = {
      signature: sig,
      checkpoints: new Map()
    };
    const initSnap = {
      step: Math.floor(startT / SIM_DT),
      nextUid: 1,
      emitAccum: {},
      particles: []
    };
    cacheEntry.checkpoints.set(initSnap.step, cloneSnapshot(initSnap));
    _particleCaches.set(layer.id, cacheEntry);
  }

  const targetFloatStep = time / SIM_DT;
  const targetStep = Math.max(0, Math.floor(targetFloatStep));
  const subFrac = clamp(targetFloatStep - targetStep, 0, 1);

  // Find highest cached checkpoint <= targetStep
  let bestStep = -1;
  for (const ckStep of cacheEntry.checkpoints.keys()) {
    if (ckStep <= targetStep && ckStep > bestStep) {
      bestStep = ckStep;
    }
  }

  let simState;
  if (bestStep < 0) {
    simState = {
      step: 0,
      nextUid: 1,
      emitAccum: {},
      particles: []
    };
    cacheEntry.checkpoints.set(0, cloneSnapshot(simState));
  } else {
    simState = cloneSnapshot(cacheEntry.checkpoints.get(bestStep));
  }

  // Advance deterministically up to targetStep + 1 so we can sub-frame interpolate [targetStep, targetStep+1]
  // Cache checkpoints along the way!
  const stepLimit = targetStep + (subFrac > 1e-4 ? 1 : 0);
  let snapAtTarget = simState.step === targetStep ? cloneSnapshot(simState) : null;

  while (simState.step < stepLimit) {
    stepParticleSimulation(simState, simState.step, envCallbacks);
    if (simState.step % CHECKPOINT_STEPS === 0 && !cacheEntry.checkpoints.has(simState.step)) {
      cacheEntry.checkpoints.set(simState.step, cloneSnapshot(simState));
    }
    if (simState.step === targetStep) {
      snapAtTarget = cloneSnapshot(simState);
    }
  }
  if (!snapAtTarget) snapAtTarget = simState;

  // Map particle visual attributes (sizeOverLife, colorOverLife, opacityOverLife, hit color shift & trails)
  const pData = layer.particleData;
  const cStart = pData.colorStart || [1.0, 0.96, 0.78];
  const cMid = pData.colorMid || [1.0, 0.48, 0.08];
  const cEnd = pData.colorEnd || [0.42, 0.06, 0.02];
  const cHit = pData.hitColor || [1.0, 0.98, 0.9];
  const sCurve = pData.sizeCurve || [1.0, 0.85, 0.15];
  const opCurve = pData.opacityCurve || [1.0, 0.9, 0.0];

  const nextMap = subFrac > 1e-4 ? new Map(simState.particles.map((p) => [p.id, p])) : null;
  const outParticles = [];

  for (const p of snapAtTarget.particles) {
    const pNext = nextMap ? nextMap.get(p.id) : null;
    const renderPos = pNext ? vec3Lerp(p.pos, pNext.pos, subFrac) : p.pos;
    const age = p.age + subFrac * SIM_DT;
    const u = clamp(age / Math.max(EPSILON, p.life), 0, 1);

    let col = evalColorRamp3(cStart, cMid, cEnd, u);
    if (p.hitFlash > 0.01) {
      col = vec3Lerp(col, cHit, clamp(p.hitFlash, 0, 1) * 0.75);
    }
    const size = p.size * evalScalarRamp3(sCurve[0], sCurve[1], sCurve[2], u);
    const alpha = clamp(evalScalarRamp3(opCurve[0], opCurve[1], opCurve[2], u), 0, 1);
    if (alpha <= 0.005 || size <= 0.05) continue;

    outParticles.push({
      id: p.id,
      pos: renderPos,
      vel: p.vel,
      size,
      color: col,
      alpha,
      trail: p.trail.length > 1 ? [...p.trail.slice(0, -1), renderPos] : []
    });
  }

  return {
    particles: outParticles,
    trailMeta: {
      width: envCallbacks.evalScalar(pData.trailWidth, time, 2.4),
      color: pData.trailColor || cMid,
      fade: clamp(pData.trailFade ?? 0.88, 0.1, 1.0)
    }
  };
}
