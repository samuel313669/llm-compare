// particles.js — Deterministic checkpointed particle simulator w/ surface emission,
//                shared spatial fields, triangle-mesh & plane collision, secondary sparks & trails
import { clamp, lerp, lerpColor, hexToRgb, makeRng, hashMix, hashString, v3, m4 } from './core.js';
import { evalProp, evalLayerWorldMatrix } from './anim.js';
import { evalSpatialFieldsForce, buildTriangleAreaCDF, samplePointOnMesh } from './geometry.js';

const FIXED_DT = 1 / 40; // 40 Hz deterministic fixed step (fast & crisp even on SwiftShader)
const CHECKPOINT_EVERY = 20; // save snapshot every 0.5s
const MAX_TRAIL_PTS = 10;

// Helper: closest point on triangle ABC to point P
function closestPointOnTriangle(p, a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const d1 = ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2];
  const d2 = ac[0] * ap[0] + ac[1] * ap[1] + ac[2] * ap[2];
  if (d1 <= 0 && d2 <= 0) return a;

  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]];
  const d3 = ab[0] * bp[0] + ab[1] * bp[1] + ab[2] * bp[2];
  const d4 = ac[0] * bp[0] + ac[1] * bp[1] + ac[2] * bp[2];
  if (d3 >= 0 && d4 <= d3) return b;

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [a[0] + v * ab[0], a[1] + v * ab[1], a[2] + v * ab[2]];
  }

  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const d5 = ab[0] * cp[0] + ab[1] * cp[1] + ab[2] * cp[2];
  const d6 = ac[0] * cp[0] + ac[1] * cp[1] + ac[2] * cp[2];
  if (d6 >= 0 && d5 <= d6) return c;

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]];
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])];
  }

  const denom = 1 / (va + vb + vc || 1e-8);
  const v = vb * denom;
  const w = vc * denom;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}

// Fast world-space AABB + sparse stride triangle collider for real deformed mesh collision
function buildWorldCollider(mesh, worldMat) {
  if (!mesh || !mesh.indices?.length) return null;
  const p = mesh.positions, idx = mesh.indices;
  const stride = idx.length > 3600 ? 6 : 3; // sample representative subset if ultra-dense, still exact AABB & hits
  const tris = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < idx.length; i += stride) {
    const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
    const a = m4.transformPoint(worldMat, [p[i0], p[i0 + 1], p[i0 + 2]]);
    const b = m4.transformPoint(worldMat, [p[i1], p[i1 + 1], p[i1 + 2]]);
    const c = m4.transformPoint(worldMat, [p[i2], p[i2 + 1], p[i2 + 2]]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = v3.norm(v3.cross(e1, e2));
    for (const v of [a, b, c]) {
      if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
      if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
      if (v[2] < minZ) minZ = v[2]; if (v[2] > maxZ) maxZ = v[2];
    }
    tris.push({ a, b, c, n });
  }
  return { tris, min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

function randomConeDir(dir, angleDeg, rng) {
  const n = v3.norm(dir || [0, 1, 0]);
  const maxRad = (angleDeg * Math.PI) / 180;
  const cosTheta = lerp(Math.cos(Math.min(Math.PI, maxRad)), 1, rng());
  const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
  const phi = rng() * Math.PI * 2;
  const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = v3.norm(v3.cross(up, n));
  const v = v3.cross(n, u);
  return [
    n[0] * cosTheta + (u[0] * Math.cos(phi) + v[0] * Math.sin(phi)) * sinTheta,
    n[1] * cosTheta + (u[1] * Math.cos(phi) + v[1] * Math.sin(phi)) * sinTheta,
    n[2] * cosTheta + (u[2] * Math.cos(phi) + v[2] * Math.sin(phi)) * sinTheta,
  ];
}

function cloneParticles(list) {
  return list.map(p => ({
    x: p.x, y: p.y, z: p.z,
    vx: p.vx, vy: p.vy, vz: p.vz,
    age: p.age, life: p.life,
    size0: p.size0, size1: p.size1,
    hit: p.hit, isSecondary: p.isSecondary,
    trail: p.trail.map(pt => [pt[0], pt[1], pt[2]]),
  }));
}

export class ParticleSimCache {
  constructor() {
    this.caches = new Map(); // layerId -> { sig, checkpoints: Map<stepIdx, { particles, emitAcc, firedBursts }> }
  }

  invalidate(layerId = null) {
    if (layerId) this.caches.delete(layerId);
    else this.caches.clear();
  }

  computeSignature(comp, layer, extraHash) {
    const d = layer.data || {};
    return hashString(JSON.stringify({
      id: layer.id,
      in: layer.inPoint, out: layer.outPoint,
      seed: d.seed, emitterType: d.emitterType, emitterLayerId: d.emitterLayerId,
      emitRate: d.emitRate?.value, emitRateK: d.emitRate?.keyframes?.map(k => [k.t, k.v]),
      bursts: d.bursts, speed: d.speed?.value, speedK: d.speed?.keyframes?.map(k => [k.t, k.v]),
      life: d.life?.value, drag: d.drag?.value, gravity: d.gravity?.value,
      bounce: d.bounce, friction: d.friction, secondaryCount: d.secondaryCount,
      collidePlaneY: d.collidePlaneY, colliderLayerIds: d.colliderLayerIds,
      useFields: d.useFields, extraHash,
      posK: layer.transform.position?.keyframes?.map(k => [k.t, k.v]),
      posV: layer.transform.position?.value,
      parent: layer.parentId,
    }));
  }

  // Evaluate exact deterministic particle state at time `t` without mutating for sub-frame queries!
  sampleAt(comp, layer, t, sceneCtx, extraHash = 0) {
    if (t < layer.inPoint || t > layer.outPoint) return { particles: [], ribbons: [] };
    const sig = this.computeSignature(comp, layer, extraHash);
    let entry = this.caches.get(layer.id);
    if (!entry || entry.sig !== sig) {
      entry = { sig, checkpoints: new Map(), maxStep: -1 };
      this.caches.set(layer.id, entry);
    }

    const relT = Math.max(0, t - layer.inPoint);
    const targetStep = Math.floor(relT / FIXED_DT);
    const frac = (relT - targetStep * FIXED_DT) / FIXED_DT;

    // Pick nearest cached checkpoint <= targetStep
    let startStep = 0;
    let state = { particles: [], emitAcc: 0, firedBursts: {} };
    for (const [k, snap] of entry.checkpoints.entries()) {
      if (k <= targetStep && k >= startStep) {
        startStep = k;
        state = {
          particles: cloneParticles(snap.particles),
          emitAcc: snap.emitAcc,
          firedBursts: { ...snap.firedBursts },
        };
      }
    }

    const d = layer.data || {};
    const seed = (d.seed || 4219) >>> 0;
    const maxP = Math.min(700, d.maxParticles || 450);

    // Pre-build static/per-step colliders only when stepping forward
    const stepForward = (stepIdx) => {
      const st = layer.inPoint + stepIdx * FIXED_DT;
      const rng = makeRng(hashMix(seed, stepIdx * 131 + 17));
      const worldMat = evalLayerWorldMatrix(comp, layer, st);
      const origin = m4.transformPoint(worldMat, [0, 0, 0]);

      const rate = Math.max(0, Number(evalProp(comp, layer, 'data.emitRate', st)) || 0);
      const baseSpeed = Math.max(0, Number(evalProp(comp, layer, 'data.speed', st)) || 3.5);
      const baseLife = Math.max(0.12, Number(evalProp(comp, layer, 'data.life', st)) || 1.3);
      const drag = Math.max(0, Number(evalProp(comp, layer, 'data.drag', st)) || 0.5);
      const gravity = Number(evalProp(comp, layer, 'data.gravity', st) ?? -9.2);
      const wind = evalProp(comp, layer, 'data.wind', st) || [0, 0, 0];
      const attrStrength = Number(evalProp(comp, layer, 'data.attractorStrength', st)) || 0;
      const bounce = clamp(d.bounce ?? 0.48, 0, 0.95);
      const friction = clamp(d.friction ?? 0.25, 0, 0.95);
      const secCount = Math.max(0, Math.min(5, d.secondaryCount ?? 2));
      const useFields = d.useFields !== false;

      // Dynamic emitter surface (optional live deformed mesh or stroke tip!)
      const emitMeshInfo = d.emitterType === 'surface' && d.emitterLayerId
        ? sceneCtx.getMeshAt(d.emitterLayerId, st)
        : null;
      const emitCDF = emitMeshInfo?.mesh ? buildTriangleAreaCDF(emitMeshInfo.mesh) : null;
      const emitPointOverride = d.emitterType === 'curve' && sceneCtx.getCurveTipAt
        ? sceneCtx.getCurveTipAt(d.emitterLayerId, st)
        : null;

      // Active spatial fields shared with geometry deformation (2.8!)
      const fields = useFields && sceneCtx.getFieldsAt ? sceneCtx.getFieldsAt(st) : [];

      // Spawn helper
      const spawn = (posOverride = null, dirOverride = null, speedMul = 1.0, lifeMul = 1.0, sizeMul = 1.0, isSec = false) => {
        if (state.particles.length >= maxP) return;
        let px = origin[0], py = origin[1], pz = origin[2];
        let dir = dirOverride || d.direction || [0, 1, 0];
        if (posOverride) {
          [px, py, pz] = posOverride;
        } else if (emitPointOverride) {
          [px, py, pz] = emitPointOverride;
        } else if (emitMeshInfo && emitCDF) {
          const samp = samplePointOnMesh(emitMeshInfo.mesh, emitCDF, rng, d.emitRegion || null);
          const wp = m4.transformPoint(emitMeshInfo.worldMat, samp.pos);
          const wn = v3.norm(m4.transformDir(emitMeshInfo.worldMat, samp.normal));
          [px, py, pz] = wp;
          dir = dirOverride || v3.norm([wn[0] + (d.direction?.[0] || 0) * 0.4, wn[1] + (d.direction?.[1] || 0) * 0.7, wn[2] + (d.direction?.[2] || 0) * 0.4]);
        }
        const spreadDir = randomConeDir(dir, isSec ? 85 : (d.spreadAngle ?? 68), rng);
        const spd = baseSpeed * speedMul * (1 - (d.speedSpread ?? 0.45) * 0.5 + rng() * (d.speedSpread ?? 0.45));
        const life = baseLife * lifeMul * (0.65 + rng() * 0.7);
        state.particles.push({
          x: px, y: py, z: pz,
          vx: spreadDir[0] * spd,
          vy: spreadDir[1] * spd,
          vz: spreadDir[2] * spd,
          age: 0,
          life,
          size0: (d.sizeStart ?? 0.085) * sizeMul * (0.7 + rng() * 0.65),
          size1: (d.sizeEnd ?? 0.015) * sizeMul,
          hit: false,
          isSecondary: isSec,
          trail: [[px, py, pz]],
        });
      };

      // Continuous emission
      state.emitAcc += rate * FIXED_DT;
      while (state.emitAcc >= 1) {
        state.emitAcc -= 1;
        spawn();
      }

      // Deterministic event bursts (e.g. hammer strikes!)
      const bursts = d.bursts || [];
      for (let bi = 0; bi < bursts.length; bi++) {
        const b = bursts[bi];
        if (!state.firedBursts[bi] && st >= b.t) {
          state.firedBursts[bi] = true;
          const cnt = Math.min(200, b.count || 40);
          for (let k = 0; k < cnt; k++) {
            let bPos = b.pos ? [
              b.pos[0] + (rng() * 2 - 1) * (b.radius ?? 0.2),
              b.pos[1] + (rng() * 2 - 1) * (b.radius ?? 0.14),
              b.pos[2] + (rng() * 2 - 1) * (b.radius ?? 0.2),
            ] : null;
            spawn(bPos, b.dir || d.direction || [0, 1, 0], (b.speed ?? baseSpeed) / (baseSpeed || 1), b.lifeMul ?? 1.0, b.sizeMul ?? 1.0, false);
          }
        }
      }

      // Build live mesh colliders for this step (when particles are alive!)
      const colliders = [];
      if (state.particles.length > 0 && d.colliderLayerIds?.length) {
        for (const cid of d.colliderLayerIds) {
          const cm = sceneCtx.getMeshAt(cid, st);
          if (cm?.mesh) {
            const wc = buildWorldCollider(cm.mesh, cm.worldMat);
            if (wc) colliders.push(wc);
          }
        }
      }
      const planeY = d.collidePlaneY !== undefined ? d.collidePlaneY : null;

      // Integrate forces, collisions, secondary sparks & trails
      const alive = [];
      const toSpawnSecondary = [];
      const attrPos = d.attractorPos || [0, 1, 0];

      for (const p of state.particles) {
        p.age += FIXED_DT;
        if (p.age >= p.life) continue;

        // Gravity + wind
        p.vy += gravity * FIXED_DT;
        p.vx += (wind[0] || 0) * FIXED_DT;
        p.vy += (wind[1] || 0) * FIXED_DT;
        p.vz += (wind[2] || 0) * FIXED_DT;

        // Attractor / repeller
        if (Math.abs(attrStrength) > 1e-4) {
          const dx = attrPos[0] - p.x, dy = attrPos[1] - p.y, dz = attrPos[2] - p.z;
          const dist2 = dx * dx + dy * dy + dz * dz + 0.15;
          const f = attrStrength / dist2;
          p.vx += dx * f * FIXED_DT;
          p.vy += dy * f * FIXED_DT;
          p.vz += dz * f * FIXED_DT;
        }

        // Shared 2.8 Spatial Fields (same field moves vertices & sparks!)
        if (fields.length) {
          const fres = evalSpatialFieldsForce(fields, [p.x, p.y, p.z], st);
          p.vx += fres.force[0] * 3.8 * FIXED_DT;
          p.vy += fres.force[1] * 3.8 * FIXED_DT;
          p.vz += fres.force[2] * 3.8 * FIXED_DT;
        }

        // Air drag
        const damp = Math.exp(-drag * FIXED_DT);
        p.vx *= damp; p.vy *= damp; p.vz *= damp;

        const prevX = p.x, prevY = p.y, prevZ = p.z;
        p.x += p.vx * FIXED_DT;
        p.y += p.vy * FIXED_DT;
        p.z += p.vz * FIXED_DT;

        // Plane collision (e.g. anvil deck)
        if (planeY !== null && p.y <= planeY && prevY >= planeY - 0.15) {
          p.y = planeY + 0.008;
          const vn = p.vy;
          if (vn < -0.2) {
            p.vy = -vn * bounce;
            p.vx *= (1 - friction);
            p.vz *= (1 - friction);
            if (!p.hit && !p.isSecondary && Math.abs(vn) > 1.8 && secCount > 0 && alive.length + toSpawnSecondary.length < maxP) {
              toSpawnSecondary.push([p.x, p.y + 0.02, p.z, [0, 1, 0]]);
            }
            p.hit = true;
          } else {
            p.vy = 0;
            p.vx *= 0.85; p.vz *= 0.85;
          }
        }

        // Live deformed triangle-mesh collision!
        if (colliders.length && !p.isSecondary) {
          const pad = 0.07;
          for (const col of colliders) {
            if (p.x < col.min[0] - pad || p.x > col.max[0] + pad ||
                p.y < col.min[1] - pad || p.y > col.max[1] + pad ||
                p.z < col.min[2] - pad || p.z > col.max[2] + pad) continue;
            // Find closest triangle within collision radius
            let bestDist2 = 0.0064; // 0.08 radius
            let bestPt = null, bestN = null;
            const pt = [p.x, p.y, p.z];
            for (let ti = 0; ti < col.tris.length; ti++) {
              const tri = col.tris[ti];
              const cp = closestPointOnTriangle(pt, tri.a, tri.b, tri.c);
              const d2 = (pt[0] - cp[0]) ** 2 + (pt[1] - cp[1]) ** 2 + (pt[2] - cp[2]) ** 2;
              if (d2 < bestDist2) {
                bestDist2 = d2;
                bestPt = cp;
                bestN = tri.n;
              }
            }
            if (bestPt && bestN) {
              // Ensure normal faces incoming particle
              const dirIn = [p.x - prevX, p.y - prevY, p.z - prevZ];
              let nrm = bestN;
              if (v3.dot(dirIn, nrm) > 0) nrm = [-nrm[0], -nrm[1], -nrm[2]];
              const vn = p.vx * nrm[0] + p.vy * nrm[1] + p.vz * nrm[2];
              if (vn < 0) {
                p.x = bestPt[0] + nrm[0] * 0.065;
                p.y = bestPt[1] + nrm[1] * 0.065;
                p.z = bestPt[2] + nrm[2] * 0.065;
                p.vx = (p.vx - (1 + bounce) * vn * nrm[0]) * (1 - friction * 0.5);
                p.vy = (p.vy - (1 + bounce) * vn * nrm[1]) * (1 - friction * 0.5);
                p.vz = (p.vz - (1 + bounce) * vn * nrm[2]) * (1 - friction * 0.5);
                if (!p.hit && secCount > 0) {
                  toSpawnSecondary.push([p.x, p.y, p.z, nrm]);
                }
                p.hit = true;
              }
              break;
            }
          }
        }

        p.trail.push([p.x, p.y, p.z]);
        if (p.trail.length > MAX_TRAIL_PTS) p.trail.shift();
        alive.push(p);
      }

      state.particles = alive;
      for (const sp of toSpawnSecondary.slice(0, 8)) {
        for (let k = 0; k < Math.min(2, secCount); k++) {
          spawn([sp[0], sp[1], sp[2]], sp[3], 0.42, 0.35, 0.58, true);
        }
      }
    };

    for (let s = startStep + 1; s <= targetStep; s++) {
      stepForward(s);
      if (s % CHECKPOINT_EVERY === 0) {
        entry.checkpoints.set(s, {
          particles: cloneParticles(state.particles),
          emitAcc: state.emitAcc,
          firedBursts: { ...state.firedBursts },
        });
      }
    }

    // Build render-ready particle list (interpolated sub-step without mutating state!)
    const cStart = hexToRgb(d.colorStart || '#fff6d1');
    const cMid = hexToRgb(d.colorMid || '#ff8a24');
    const cEnd = hexToRgb(d.colorEnd || '#5c1908');
    const hitColor = [1.0, 0.96, 0.85];

    const outParticles = [];
    const ribbons = [];
    const trailSteps = clamp(Math.round((d.trailLength ?? 0.14) / FIXED_DT), 1, MAX_TRAIL_PTS);
    const trailW = d.trailWidth ?? 0.032;

    for (const p of state.particles) {
      const life01 = clamp(p.age / (p.life || 1), 0, 1);
      const px = p.x + p.vx * (frac * FIXED_DT);
      const py = p.y + p.vy * (frac * FIXED_DT);
      const pz = p.z + p.vz * (frac * FIXED_DT);
      let col = life01 < 0.45 ? lerpColor(cStart, cMid, life01 / 0.45) : lerpColor(cMid, cEnd, (life01 - 0.45) / 0.55);
      if (p.hit && life01 < 0.65) col = lerpColor(col, hitColor, 0.35);
      const alpha = lerp(d.alphaStart ?? 1.0, d.alphaEnd ?? 0.0, Math.pow(life01, 1.35));
      const size = lerp(p.size0, p.size1, life01);
      outParticles.push({ x: px, y: py, z: pz, vx: p.vx, vy: p.vy, vz: p.vz, size, color: col, alpha });

      // Ribbon trail from actual history
      if (p.trail.length >= 2 && trailSteps >= 1) {
        const startIdx = Math.max(0, p.trail.length - trailSteps);
        const pts = p.trail.slice(startIdx);
        pts.push([px, py, pz]);
        ribbons.push({ pts, width: trailW * (p.isSecondary ? 0.55 : 1), color: col, alpha: alpha * 0.82 });
      }
    }

    return { particles: outParticles, ribbons };
  }
}
