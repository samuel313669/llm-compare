// Deterministic Fixed-Timestep 3D Particle, Force Field, Mesh Collision & Trail Engine
// - Fixed step DT = 1/60s with checkpoint snapshots (invalidated when project revision changes)
// - Random jumps, backward scrubbing, reopening project, and motion blur sub-sampling all yield
//   100% identical particle positions, collision events, secondary bursts, and trails!
// - Supports Point, Curve, and Live Deformed 3D Surface emitters, Gravity, Directional, Attract/Repel,
//   Spatial Fields (shared with geometry deformer), exact Triangle-Mesh & Plane collisions with moving
//   surface velocity, bounce, friction, color/life shift, secondary bursts, and 3D history trail ribbons.

import {
  clamp, lerp, DEG2RAD, hexToRgb01,
  m4TransformPoint, m4TransformDir, m4Invert, v3Norm, v3Dot, v3Cross
} from '../core/math.js';
import { evaluateProperty } from '../core/expressions.js';
import { evalLayerWorldMatrix } from '../core/project.js';
import { collectEvaluatedFields, sampleCombinedFields } from '../geometry/deform.js';
import { buildMeshSurfaceCDF, getMeshCollisionGrid } from '../geometry/extrude.js';

const SIM_DT = 1 / 60;
const CHECKPOINT_STRIDE = 15;
const MAX_PARTICLES = 1800;

// Explicit seedable PRNG whose state (single uint32) can be snapshot & restored!
function stepRng(stateObj) {
  let a = (stateObj.s | 0);
  a = (a + 0x6D2B79F5) | 0;
  stateObj.s = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function cloneParticle(p) {
  return {
    x: p.x, y: p.y, z: p.z,
    vx: p.vx, vy: p.vy, vz: p.vz,
    age: p.age, maxLife: p.maxLife,
    sizeStart: p.sizeStart, sizeEnd: p.sizeEnd,
    c0: p.c0, c1: p.c1, c2: p.c2,
    opStart: p.opStart, opEnd: p.opEnd,
    hit: p.hit,
    secondary: p.secondary,
    trail: p.trail.map(pt => [pt[0], pt[1], pt[2]]),
  };
}

function cloneState(st) {
  return {
    step: st.step,
    rng: { s: st.rng.s },
    emitCarry: st.emitCarry.slice(),
    particles: st.particles.map(cloneParticle),
  };
}

// Fast Möller–Trumbore segment intersection against a triangle (returns t in [0,1] and face normal)
function segTriIntersect(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
  const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-7) return null;
  const invDet = 1 / det;
  const tx = ox - ax, ty = oy - ay, tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) * invDet;
  if (u < -1e-4 || u > 1.0001) return null;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) * invDet;
  if (v < -1e-4 || u + v > 1.0001) return null;
  const hitT = (e2x * qx + e2y * qy + e2z * qz) * invDet;
  if (hitT < -0.02 || hitT > 1.02) return null;
  // Face normal
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  // Ensure normal opposes incoming velocity
  if (nx * dx + ny * dy + nz * dz > 0) { nx = -nx; ny = -ny; nz = -nz; }
  return { t: clamp(hitT, 0, 1), nx, ny, nz };
}

export class ParticleSystemManager {
  constructor() {
    this.caches = new Map(); // key: `${compId}:${layerId}` -> { rev, checkpoints: Map<step, state> }
  }

  invalidateAll() {
    this.caches.clear();
  }

  // Evaluate deterministic particle frame at time t (in seconds).
  // `sceneResolver(comp, layerId, t)` returns `{ mesh, contours, worldMatrix, prevWorldMatrix }` for emitters & colliders!
  evaluateLayer(comp, layer, t, revision, sceneResolver) {
    if (!layer.visible || t < layer.inPoint || t > layer.outPoint) {
      return { particles: [], trails: [] };
    }
    const localTime = Math.max(0, t - layer.inPoint);
    const targetStep = Math.floor(localTime / SIM_DT);
    const frac = clamp((localTime / SIM_DT) - targetStep, 0, 1);

    const cacheKey = `${comp.id}:${layer.id}`;
    let entry = this.caches.get(cacheKey);
    if (!entry || entry.rev !== revision) {
      entry = { rev: revision, checkpoints: new Map() };
      this.caches.set(cacheKey, entry);
    }

    // Find highest checkpoint <= targetStep
    let bestStep = -1;
    for (const k of entry.checkpoints.keys()) {
      if (k <= targetStep && k > bestStep) bestStep = k;
    }

    let state;
    if (bestStep >= 0) {
      state = cloneState(entry.checkpoints.get(bestStep));
    } else {
      const seed = (layer.particle?.seed ?? 7101) >>> 0 || 1;
      state = {
        step: 0,
        rng: { s: seed },
        emitCarry: (layer.particle?.emitters || []).map(() => 0),
        particles: [],
      };
      entry.checkpoints.set(0, cloneState(state));
    }

    // Step deterministically from state.step to targetStep
    while (state.step < targetStep) {
      this._stepOne(comp, layer, state, layer.inPoint + state.step * SIM_DT, sceneResolver);
      state.step++;
      if (state.step % CHECKPOINT_STRIDE === 0 && !entry.checkpoints.has(state.step)) {
        entry.checkpoints.set(state.step, cloneState(state));
      }
    }

    // Build non-mutating sub-frame interpolated render output (safe for motion blur multi-sampling!)
    const pCfg = layer.particle;
    const trailEnabled = pCfg.trailEnabled !== false;
    const trailWidth = Math.max(0.4, evaluateProperty(comp, layer, pCfg.trailWidth, 'particle.trailWidth', t));
    const trailColor = hexToRgb01(pCfg.trailColor || '#ff9b2e');
    const trailFade = clamp(evaluateProperty(comp, layer, pCfg.trailFade, 'particle.trailFade', t), 0.1, 1);

    const renderParticles = [];
    const renderTrails = [];

    for (const p of state.particles) {
      const age = p.age + frac * SIM_DT;
      if (age >= p.maxLife) continue;
      const u = clamp(age / Math.max(0.01, p.maxLife), 0, 1);
      const px = p.x + p.vx * frac * SIM_DT;
      const py = p.y + p.vy * frac * SIM_DT;
      const pz = p.z + p.vz * frac * SIM_DT;

      const size = lerp(p.sizeStart, p.sizeEnd, u);
      const alpha = lerp(p.opStart, p.opEnd, u * u);
      // 3-stop thermal color ramp over lifetime: white-hot -> amber -> deep ember
      let r, g, b;
      if (u < 0.38) {
        const f = u / 0.38;
        r = lerp(p.c0[0], p.c1[0], f);
        g = lerp(p.c0[1], p.c1[1], f);
        b = lerp(p.c0[2], p.c1[2], f);
      } else {
        const f = (u - 0.38) / 0.62;
        r = lerp(p.c1[0], p.c2[0], f);
        g = lerp(p.c1[1], p.c2[1], f);
        b = lerp(p.c1[2], p.c2[2], f);
      }

      renderParticles.push({ x: px, y: py, z: pz, size, r, g, b, alpha });

      if (trailEnabled && p.trail.length >= 2) {
        const pts = [[px, py, pz], ...p.trail];
        renderTrails.push({
          points: pts,
          width: trailWidth * clamp(size / Math.max(1, p.sizeStart), 0.35, 1.3),
          r: lerp(r, trailColor[0], 0.35),
          g: lerp(g, trailColor[1], 0.35),
          b: lerp(b, trailColor[2], 0.35),
          alpha: alpha * trailFade,
        });
      }
    }

    return { particles: renderParticles, trails: renderTrails };
  }

  _stepOne(comp, layer, state, t, sceneResolver) {
    const pCfg = layer.particle;
    const emitters = pCfg.emitters || [];
    while (state.emitCarry.length < emitters.length) state.emitCarry.push(0);

    const drag = Math.max(0, evaluateProperty(comp, layer, pCfg.drag, 'particle.drag', t));
    const gravity = evaluateProperty(comp, layer, pCfg.gravity, 'particle.gravity', t) || [0, 620, 0];
    const dirForce = evaluateProperty(comp, layer, pCfg.directionalForce, 'particle.directionalForce', t) || [0, 0, 0];
    const attPos = evaluateProperty(comp, layer, pCfg.attractorPos, 'particle.attractorPos', t) || [640, 360, 0];
    const attStr = evaluateProperty(comp, layer, pCfg.attractorStrength, 'particle.attractorStrength', t) || 0;
    const restitution = clamp(evaluateProperty(comp, layer, pCfg.restitution, 'particle.restitution', t), 0, 1);
    const friction = clamp(evaluateProperty(comp, layer, pCfg.friction, 'particle.friction', t), 0, 1);
    const trailLen = clamp(Math.round(evaluateProperty(comp, layer, pCfg.trailLength, 'particle.trailLength', t)), 0, 24);
    const colShiftRgb = hexToRgb01(pCfg.collisionColorShift || '#ffcf66');
    const colLifeMult = clamp(pCfg.collisionLifeMult ?? 0.72, 0.1, 1.5);
    const secBurstCount = clamp(Math.round(pCfg.secondaryBurstCount ?? 3), 0, 8);

    // Collect shared spatial fields (2.8)
    const fields = collectEvaluatedFields(comp, pCfg.fieldIds || [], t);

    // Resolve colliders at current & previous step (for exact moving surface velocity!)
    const colliders = [];
    for (const cid of (pCfg.colliderLayerIds || [])) {
      const cInfo = sceneResolver(comp, cid, t, t - SIM_DT);
      if (cInfo && cInfo.mesh && cInfo.mesh.triangleCount > 0) {
        colliders.push({
          mesh: cInfo.mesh,
          worldMatrix: cInfo.worldMatrix,
          invWorld: m4Invert(cInfo.worldMatrix),
          prevWorld: cInfo.prevWorldMatrix || cInfo.worldMatrix,
        });
      }
    }

    // 1. Emit new particles from each configured emitter
    const layerWorld = evalLayerWorldMatrix(comp, layer, t).worldMatrix;
    const layerWorldPrev = evalLayerWorldMatrix(comp, layer, Math.max(0, t - SIM_DT)).worldMatrix;

    for (let ei = 0; ei < emitters.length; ei++) {
      const em = emitters[ei];
      if (!em.enabled) continue;
      const rate = Math.max(0, evaluateProperty(comp, layer, em.rate, `particle.emitter.${em.id}.rate`, t));
      if (rate <= 1e-4) continue;
      state.emitCarry[ei] += rate * SIM_DT;
      const count = Math.floor(state.emitCarry[ei]);
      if (count <= 0) continue;
      state.emitCarry[ei] -= count;

      const speed = Math.max(0, evaluateProperty(comp, layer, em.speed, `particle.emitter.${em.id}.speed`, t));
      const spreadRad = clamp(evaluateProperty(comp, layer, em.spread, `particle.emitter.${em.id}.spread`, t), 0, 180) * DEG2RAD;
      const life = Math.max(0.08, evaluateProperty(comp, layer, em.life, `particle.emitter.${em.id}.life`, t));
      const sizeStart = Math.max(0.5, evaluateProperty(comp, layer, em.sizeStart, `particle.emitter.${em.id}.sizeStart`, t));
      const sizeEnd = Math.max(0.2, evaluateProperty(comp, layer, em.sizeEnd, `particle.emitter.${em.id}.sizeEnd`, t));
      const c0 = hexToRgb01(em.colorStart || '#fff8d6');
      const c1 = hexToRgb01(em.colorMid || '#ff8b1f');
      const c2 = hexToRgb01(em.colorEnd || '#b8250a');
      const opStart = em.opacityStart ?? 1;
      const opEnd = em.opacityEnd ?? 0;

      // Resolve emitter source geometry (surface or curve) if configured
      let srcInfo = null;
      let cdfInfo = null;
      if (em.sourceType !== 'point') {
        srcInfo = sceneResolver(comp, em.sourceLayerId, t, t - SIM_DT, em.sourceNodeId);
        if (em.sourceType === 'surface' && srcInfo?.mesh && srcInfo.mesh.triangleCount > 0) {
          cdfInfo = buildMeshSurfaceCDF(srcInfo.mesh);
        }
      }

      for (let k = 0; k < count; k++) {
        if (state.particles.length >= MAX_PARTICLES) break;

        let pos = [layerWorld[12], layerWorld[13], layerWorld[14]];
        let surfVel = [
          (layerWorld[12] - layerWorldPrev[12]) / SIM_DT,
          (layerWorld[13] - layerWorldPrev[13]) / SIM_DT,
          (layerWorld[14] - layerWorldPrev[14]) / SIM_DT,
        ];
        let baseDir = [0, -1, -0.35]; // upward-forward default in AE (-Y is up)

        if (em.sourceType === 'surface' && srcInfo?.mesh && cdfInfo && cdfInfo.totalArea > 1e-4) {
          const m = srcInfo.mesh;
          // Optionally bias samples near focal impact region (if emitRegionRadius > 0)
          let chosenPos = null, chosenNorm = null;
          const tries = (em.emitRegionCenter && em.emitRegionRadius > 1) ? 8 : 1;
          let bestDist = Infinity;

          for (let tr = 0; tr < tries; tr++) {
            const targetA = stepRng(state.rng) * cdfInfo.totalArea;
            let lo = 0, hi = cdfInfo.triCount - 1;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              if (cdfInfo.cdf[mid] < targetA) lo = mid + 1; else hi = mid;
            }
            const i0 = m.indices[lo * 3] * 3, i1 = m.indices[lo * 3 + 1] * 3, i2 = m.indices[lo * 3 + 2] * 3;
            let r1 = stepRng(state.rng), r2 = stepRng(state.rng);
            if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
            const r0 = 1 - r1 - r2;
            const lx = m.positions[i0] * r0 + m.positions[i1] * r1 + m.positions[i2] * r2;
            const ly = m.positions[i0 + 1] * r0 + m.positions[i1 + 1] * r1 + m.positions[i2 + 1] * r2;
            const lz = m.positions[i0 + 2] * r0 + m.positions[i1 + 2] * r1 + m.positions[i2 + 2] * r2;
            const lnx = m.normals[i0] * r0 + m.normals[i1] * r1 + m.normals[i2] * r2;
            const lny = m.normals[i0 + 1] * r0 + m.normals[i1 + 1] * r1 + m.normals[i2 + 1] * r2;
            const lnz = m.normals[i0 + 2] * r0 + m.normals[i1 + 2] * r1 + m.normals[i2 + 2] * r2;

            const wp = m4TransformPoint(srcInfo.worldMatrix, [lx, ly, lz]);
            const wn = v3Norm(m4TransformDir(srcInfo.worldMatrix, [lnx, lny, lnz]));
            if (tries === 1) {
              chosenPos = wp; chosenNorm = wn;
              const prevWp = m4TransformPoint(srcInfo.prevWorldMatrix || srcInfo.worldMatrix, [lx, ly, lz]);
              surfVel = [(wp[0] - prevWp[0]) / SIM_DT, (wp[1] - prevWp[1]) / SIM_DT, (wp[2] - prevWp[2]) / SIM_DT];
              break;
            }
            const rc = em.emitRegionCenter;
            const d = Math.hypot(wp[0] - rc[0], wp[1] - rc[1], wp[2] - rc[2]);
            if (d < bestDist) {
              bestDist = d;
              chosenPos = wp; chosenNorm = wn;
              const prevWp = m4TransformPoint(srcInfo.prevWorldMatrix || srcInfo.worldMatrix, [lx, ly, lz]);
              surfVel = [(wp[0] - prevWp[0]) / SIM_DT, (wp[1] - prevWp[1]) / SIM_DT, (wp[2] - prevWp[2]) / SIM_DT];
              if (d <= em.emitRegionRadius) break;
            }
          }
          if (chosenPos) {
            pos = [chosenPos[0] + chosenNorm[0] * 3, chosenPos[1] + chosenNorm[1] * 3, chosenPos[2] + chosenNorm[2] * 3];
            if (em.emitRegionCenter && em.emitRegionRadius > 1) {
              const rx = chosenPos[0] - em.emitRegionCenter[0];
              const ry = chosenPos[1] - em.emitRegionCenter[1];
              const rz = chosenPos[2] - em.emitRegionCenter[2];
              const rl = Math.hypot(rx, ry, rz) || 1;
              baseDir = v3Norm([
                chosenNorm[0] * 0.45 + (rx / rl) * 0.85,
                chosenNorm[1] * 0.35 + (ry / rl) * 0.45 - 0.68,
                chosenNorm[2] * 0.35 - 0.45,
              ]);
            } else {
              baseDir = v3Norm([chosenNorm[0], chosenNorm[1] - 0.55, chosenNorm[2] - 0.25]);
            }
          }
        } else if (em.sourceType === 'curve' && srcInfo?.contours && srcInfo.contours.length > 0) {
          // Pick tip of active contour if tipOnly, else random point along curve
          let contour;
          let pt;
          if (em.emitAtCurveTip) {
            contour = srcInfo.contours[srcInfo.contours.length - 1];
            pt = contour.points[contour.points.length - 1] || [0, 0];
          } else {
            contour = srcInfo.contours[Math.floor(stepRng(state.rng) * srcInfo.contours.length)];
            pt = contour.points[Math.floor(stepRng(state.rng) * contour.points.length)] || [0, 0];
          }
          const wp = m4TransformPoint(srcInfo.worldMatrix, [pt[0], pt[1], 0]);
          const prevWp = m4TransformPoint(srcInfo.prevWorldMatrix || srcInfo.worldMatrix, [pt[0], pt[1], 0]);
          pos = wp;
          surfVel = [(wp[0] - prevWp[0]) / SIM_DT, (wp[1] - prevWp[1]) / SIM_DT, (wp[2] - prevWp[2]) / SIM_DT];
          baseDir = v3Norm([0, -0.7, -0.7]);
        }

        // Random cone perturbation around baseDir
        const phi = stepRng(state.rng) * Math.PI * 2;
        const cosMax = Math.cos(spreadRad);
        const cosTheta = lerp(cosMax, 1, stepRng(state.rng));
        const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
        const up = Math.abs(baseDir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const tanU = v3Norm(v3Cross(up, baseDir));
        const tanV = v3Cross(baseDir, tanU);
        const dx = baseDir[0] * cosTheta + (tanU[0] * Math.cos(phi) + tanV[0] * Math.sin(phi)) * sinTheta;
        const dy = baseDir[1] * cosTheta + (tanU[1] * Math.cos(phi) + tanV[1] * Math.sin(phi)) * sinTheta;
        const dz = baseDir[2] * cosTheta + (tanU[2] * Math.cos(phi) + tanV[2] * Math.sin(phi)) * sinTheta;

        const spd = speed * (0.55 + 0.9 * stepRng(state.rng));
        const pLife = life * (0.65 + 0.7 * stepRng(state.rng));
        state.particles.push({
          x: pos[0], y: pos[1], z: pos[2],
          vx: dx * spd + surfVel[0] * 0.35,
          vy: dy * spd + surfVel[1] * 0.35,
          vz: dz * spd + surfVel[2] * 0.35,
          age: 0,
          maxLife: pLife,
          sizeStart, sizeEnd,
          c0, c1, c2,
          opStart, opEnd,
          hit: false,
          secondary: false,
          trail: [[pos[0], pos[1], pos[2]]],
        });
      }
    }

    // 2. Integrate Forces, Spatial Fields & Exact Collisions
    const spawnedSecondary = [];
    const alive = [];
    const dragFactor = Math.exp(-drag * SIM_DT);

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.age += SIM_DT;
      if (p.age >= p.maxLife) continue;

      // Record trail history
      if (trailLen > 0) {
        p.trail.unshift([p.x, p.y, p.z]);
        if (p.trail.length > trailLen) p.trail.length = trailLen;
      } else if (p.trail.length > 0) {
        p.trail.length = 0;
      }

      // Accumulate accelerations: gravity + directional force + attractor + shared 2.8 Spatial Fields!
      let ax = gravity[0] + dirForce[0];
      let ay = gravity[1] + dirForce[1];
      let az = gravity[2] + dirForce[2];

      if (Math.abs(attStr) > 1e-3) {
        const rx = attPos[0] - p.x, ry = attPos[1] - p.y, rz = (attPos[2] || 0) - p.z;
        const d2 = rx * rx + ry * ry + rz * rz + 900;
        const d = Math.sqrt(d2);
        const f = (attStr * 600) / d2;
        ax += (rx / d) * f;
        ay += (ry / d) * f;
        az += (rz / d) * f;
      }

      if (fields.length > 0) {
        const fVec = sampleCombinedFields(fields, [p.x, p.y, p.z]);
        // Scale field displacement units into lively physical acceleration
        ax += fVec[0] * 14;
        ay += fVec[1] * 14;
        az += fVec[2] * 14;
      }

      p.vx = (p.vx + ax * SIM_DT) * dragFactor;
      p.vy = (p.vy + ay * SIM_DT) * dragFactor;
      p.vz = (p.vz + az * SIM_DT) * dragFactor;

      const ox = p.x, oy = p.y, oz = p.z;
      let nxPos = ox + p.vx * SIM_DT;
      let nyPos = oy + p.vy * SIM_DT;
      let nzPos = oz + p.vz * SIM_DT;

      // Exact Collision against collider 3D meshes using 3D Spatial Grid acceleration!
      let collided = null;
      for (const col of colliders) {
        const lp0 = m4TransformPoint(col.invWorld, [ox, oy, oz]);
        const lp1 = m4TransformPoint(col.invWorld, [nxPos, nyPos, nzPos]);
        const b = col.mesh.bounds;
        const pad = 4;
        const xMin = Math.min(lp0[0], lp1[0]), xMax = Math.max(lp0[0], lp1[0]);
        const yMin = Math.min(lp0[1], lp1[1]), yMax = Math.max(lp0[1], lp1[1]);
        const zMin = Math.min(lp0[2], lp1[2]), zMax = Math.max(lp0[2], lp1[2]);
        if (xMax < b.minX - pad || xMin > b.maxX + pad) continue;
        if (yMax < b.minY - pad || yMin > b.maxY + pad) continue;
        if (zMax < b.minZ - pad || zMin > b.maxZ + pad) continue;

        const grid = getMeshCollisionGrid(col.mesh);
        const ix0 = clamp(Math.floor(((xMin - grid.minX) / grid.sx) * grid.nx), 0, grid.nx - 1);
        const ix1 = clamp(Math.floor(((xMax - grid.minX) / grid.sx) * grid.nx), 0, grid.nx - 1);
        const iy0 = clamp(Math.floor(((yMin - grid.minY) / grid.sy) * grid.ny), 0, grid.ny - 1);
        const iy1 = clamp(Math.floor(((yMax - grid.minY) / grid.sy) * grid.ny), 0, grid.ny - 1);
        const iz0 = clamp(Math.floor(((zMin - grid.minZ) / grid.sz) * grid.nz), 0, grid.nz - 1);
        const iz1 = clamp(Math.floor(((zMax - grid.minZ) / grid.sz) * grid.nz), 0, grid.nz - 1);

        const ldx = lp1[0] - lp0[0], ldy = lp1[1] - lp0[1], ldz = lp1[2] - lp0[2];
        const posArr = col.mesh.positions;
        const idxArr = col.mesh.indices;
        let bestHit = null;
        for (let iz = iz0; iz <= iz1; iz++) {
          for (let iy = iy0; iy <= iy1; iy++) {
            for (let ix = ix0; ix <= ix1; ix++) {
              const bucket = grid.cells[(iz * grid.ny + iy) * grid.nx + ix];
              for (let bi = 0; bi < bucket.length; bi++) {
                const ti = bucket[bi];
                const a = idxArr[ti] * 3, bb = idxArr[ti + 1] * 3, c = idxArr[ti + 2] * 3;
                const hit = segTriIntersect(
                  lp0[0], lp0[1], lp0[2], ldx, ldy, ldz,
                  posArr[a], posArr[a + 1], posArr[a + 2],
                  posArr[bb], posArr[bb + 1], posArr[bb + 2],
                  posArr[c], posArr[c + 1], posArr[c + 2]
                );
                if (hit && (!bestHit || hit.t < bestHit.t)) bestHit = hit;
              }
            }
          }
        }
        if (bestHit && (!collided || bestHit.t < collided.t)) {
          const hitLocal = [
            lp0[0] + ldx * bestHit.t,
            lp0[1] + ldy * bestHit.t,
            lp0[2] + ldz * bestHit.t,
          ];
          const hitWorld = m4TransformPoint(col.worldMatrix, hitLocal);
          const prevHitWorld = m4TransformPoint(col.prevWorld, hitLocal);
          const wNorm = v3Norm(m4TransformDir(col.worldMatrix, [bestHit.nx, bestHit.ny, bestHit.nz]));
          collided = {
            t: bestHit.t,
            hitWorld,
            surfVel: [
              (hitWorld[0] - prevHitWorld[0]) / SIM_DT,
              (hitWorld[1] - prevHitWorld[1]) / SIM_DT,
              (hitWorld[2] - prevHitWorld[2]) / SIM_DT,
            ],
            wn: wNorm,
          };
        }
      }

      if (collided) {
        const [wnx, wny, wnz] = collided.wn;
        // Relative velocity against moving surface
        const rvx = p.vx - collided.surfVel[0];
        const rvy = p.vy - collided.surfVel[1];
        const rvz = p.vz - collided.surfVel[2];
        const vn = rvx * wnx + rvy * wny + rvz * wnz;
        if (vn < 0) {
          const vnx = vn * wnx, vny = vn * wny, vnz = vn * wnz;
          const vtx = rvx - vnx, vty = rvy - vny, vtz = rvz - vnz;
          const fric = 1 - friction;
          p.vx = collided.surfVel[0] + vtx * fric - vnx * restitution;
          p.vy = collided.surfVel[1] + vty * fric - vny * restitution;
          p.vz = collided.surfVel[2] + vtz * fric - vnz * restitution;
        }
        // Push slightly outside surface along normal
        nxPos = collided.hitWorld[0] + wnx * 2.2;
        nyPos = collided.hitWorld[1] + wny * 2.2;
        nzPos = collided.hitWorld[2] + wnz * 2.2;

        // Collision response: color shift, life modulation & secondary spark burst!
        if (!p.hit) {
          p.hit = true;
          p.c0 = colShiftRgb;
          p.c1 = colShiftRgb;
          p.maxLife = p.age + Math.max(0.08, (p.maxLife - p.age) * colLifeMult);

          const impactSpeed = Math.hypot(rvx, rvy, rvz);
          if (!p.secondary && secBurstCount > 0 && impactSpeed > 90 && (state.particles.length + spawnedSecondary.length) < MAX_PARTICLES) {
            for (let sb = 0; sb < secBurstCount; sb++) {
              const ang = stepRng(state.rng) * Math.PI * 2;
              const elev = 0.25 + stepRng(state.rng) * 0.75;
              const bSpd = impactSpeed * (0.28 + stepRng(state.rng) * 0.42);
              const up = Math.abs(wny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
              const tu = v3Norm(v3Cross(up, collided.wn));
              const tv = v3Cross(collided.wn, tu);
              const sdx = wnx * elev + (tu[0] * Math.cos(ang) + tv[0] * Math.sin(ang)) * (1 - elev * 0.4);
              const sdy = wny * elev + (tu[1] * Math.cos(ang) + tv[1] * Math.sin(ang)) * (1 - elev * 0.4);
              const sdz = wnz * elev + (tu[2] * Math.cos(ang) + tv[2] * Math.sin(ang)) * (1 - elev * 0.4);
              const sn = v3Norm([sdx, sdy, sdz]);
              spawnedSecondary.push({
                x: nxPos, y: nyPos, z: nzPos,
                vx: sn[0] * bSpd, vy: sn[1] * bSpd, vz: sn[2] * bSpd,
                age: 0,
                maxLife: 0.22 + stepRng(state.rng) * 0.35,
                sizeStart: p.sizeStart * 0.52,
                sizeEnd: 0.6,
                c0: [1, 0.96, 0.78],
                c1: colShiftRgb,
                c2: [0.85, 0.22, 0.05],
                opStart: 1, opEnd: 0,
                hit: true,
                secondary: true,
                trail: [[nxPos, nyPos, nzPos]],
              });
            }
          }
        }
      }

      p.x = nxPos; p.y = nyPos; p.z = nzPos;
      alive.push(p);
    }

    state.particles = alive.concat(spawnedSecondary);
  }
}
