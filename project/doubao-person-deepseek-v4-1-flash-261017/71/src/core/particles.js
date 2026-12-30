// 确定性粒子模拟：多发射器、力场、场驱动、碰撞反弹/摩擦、碰撞事件、次级发射、拖尾
// 同一时刻结果只取决于工程数据；固定步长 1/120s，带检查点缓存，可任意跳转/倒放

import { makeProp } from './property.js';
import { clamp, lerp, makeRng, hash1, hash2, DEG, transformPoint, mat4Invert, sub3, add3, scale3, dot3, normalize3, cross3 } from './util.js';

export const SIM_DT = 1 / 120;
const CHECKPOINT_INTERVAL = 60; // 每 0.5 秒
const MAX_STEPS_HARD = 120 * 120; // 120 秒上限

export function createColliderTarget(project) {
  return {
    id: 'ct' + (project.nextId++),
    type: 'plane', // plane | layer | node
    layerId: null, nodeId: null,
    center: makeProp('vec3', [0, 0, 0], { key: 'colCenter', label: '平面中心' }),
    normal: makeProp('vec3', [0, 0, 1], { key: 'colNormal', label: '平面法线' }),
    halfSize: makeProp('vec2', [600, 600], { key: 'colHalfSize', label: '平面半尺寸(0=无限)' }),
    friction: makeProp('number', 0.25, { key: 'colFriction', label: '摩擦', min: 0, max: 1 }),
    restitution: makeProp('number', 0.45, { key: 'colRestitution', label: '反弹', min: 0, max: 1.5 })
  };
}

const simCaches = new WeakMap();

function cloneParticle(p) {
  return {
    idx: p.idx, gen: p.gen, birth: p.birth, life: p.life,
    pos: [p.pos[0], p.pos[1], p.pos[2]], vel: [p.vel[0], p.vel[1], p.vel[2]],
    size0: p.size0, size1: p.size1, c0: p.c0.slice(), c1: p.c1.slice(), op0: p.op0, op1: p.op1,
    emitIdx: p.emitIdx, rnd: p.rnd, radius: p.radius,
    trail: p.trail ? p.trail.map(t => [t[0], t[1], t[2]]) : null,
    colorOverride: p.colorOverride ? p.colorOverride.slice() : null,
    lastCollide: p.lastCollide ?? -999, bounced: p.bounced || 0
  };
}

function cloneState(st) {
  return {
    step: st.step,
    particles: st.particles.map(cloneParticle),
    emitAccum: st.emitAccum.slice(),
    burstDone: st.burstDone.slice(),
    nextIdx: st.nextIdx
  };
}

function rotateDirByMatrix(m, d) {
  const x = m[0] * d[0] + m[4] * d[1] + m[8] * d[2];
  const y = m[1] * d[0] + m[5] * d[1] + m[9] * d[2];
  const z = m[2] * d[0] + m[6] * d[1] + m[10] * d[2];
  return normalize3([x, y, z]);
}

function coneDir(dir, spreadDeg, rng) {
  dir = normalize3(dir);
  if (spreadDeg <= 1e-4) return dir;
  let up = Math.abs(dir[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
  const t1 = normalize3(cross3(dir, up));
  const t2 = cross3(dir, t1);
  const polar = spreadDeg * DEG * Math.sqrt(rng());
  const az = rng() * Math.PI * 2;
  const sp = Math.sin(polar), cp = Math.cos(polar);
  const ca = Math.cos(az), sa = Math.sin(az);
  return normalize3([
    dir[0] * cp + (t1[0] * ca + t2[0] * sa) * sp,
    dir[1] * cp + (t1[1] * ca + t2[1] * sa) * sp,
    dir[2] * cp + (t1[2] * ca + t2[2] * sa) * sp
  ]);
}

// 最近点（三角形）—— Ericson 算法
function closestPointTriangle(p, a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const d1 = ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2];
  const d2 = ac[0] * ap[0] + ac[1] * ap[1] + ac[2] * ap[2];
  if (d1 <= 0 && d2 <= 0) return [a[0], a[1], a[2]];
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]];
  const d3 = ab[0] * bp[0] + ab[1] * bp[1] + ab[2] * bp[2];
  const d4 = ac[0] * bp[0] + ac[1] * bp[1] + ac[2] * bp[2];
  if (d3 >= 0 && d4 <= d3) return [b[0], b[1], b[2]];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v];
  }
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const d5 = ab[0] * cp[0] + ab[1] * cp[1] + ab[2] * cp[2];
  const d6 = ac[0] * cp[0] + ac[1] * cp[1] + ac[2] * cp[2];
  if (d6 >= 0 && d5 <= d6) return [c[0], c[1], c[2]];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w];
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, w = vc * denom;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}

function buildMeshGrid(mesh, cellSize = 48) {
  const grid = new Map();
  const pos = mesh.positions, idx = mesh.indices;
  const addTri = (key, tri) => {
    let arr = grid.get(key);
    if (!arr) { arr = []; grid.set(key, arr); }
    arr.push(tri);
  };
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const x0 = Math.floor(Math.min(pos[a], pos[b], pos[c]) / cellSize), x1 = Math.floor(Math.max(pos[a], pos[b], pos[c]) / cellSize);
    const y0 = Math.floor(Math.min(pos[a + 1], pos[b + 1], pos[c + 1]) / cellSize), y1 = Math.floor(Math.max(pos[a + 1], pos[b + 1], pos[c + 1]) / cellSize);
    const z0 = Math.floor(Math.min(pos[a + 2], pos[b + 2], pos[c + 2]) / cellSize), z1 = Math.floor(Math.max(pos[a + 2], pos[b + 2], pos[c + 2]) / cellSize);
    // 防止异常大三角形撑爆网格
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 2000) {
      addTri('*', t); continue;
    }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) addTri(x + ',' + y + ',' + z, t);
  }
  return { grid, cellSize, bounds: mesh.bounds };
}

function queryMeshGrid(collider, p, radius) {
  const cs = collider.cellSize;
  const x0 = Math.floor((p[0] - radius) / cs), x1 = Math.floor((p[0] + radius) / cs);
  const y0 = Math.floor((p[1] - radius) / cs), y1 = Math.floor((p[1] + radius) / cs);
  const z0 = Math.floor((p[2] - radius) / cs), z1 = Math.floor((p[2] + radius) / cs);
  const set = new Set();
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    const arr = collider.grid.get(x + ',' + y + ',' + z);
    if (arr) for (const t of arr) set.add(t);
  }
  const all = collider.grid.get('*');
  if (all) for (const t of all) set.add(t);
  return set;
}

// 主入口：返回 { particles: [...], time }
export function simulateParticles(layer, localTime, host) {
  const cfgLayer = layer.particles;
  const cfgSig = `${cfgLayer.seed | 0}:${(cfgLayer.emitters || []).length}:${cfgLayer.maxParticles | 0}`;
  const sig = (host.getSignature ? host.getSignature(layer) : 'static') + '|' + cfgSig;
  let cache = simCaches.get(layer);
  if (!cache || cache.sig !== sig) {
    cache = {
      sig, state: { step: -1, particles: [], emitAccum: cfgLayer.emitters.map(() => 0), burstDone: cfgLayer.emitters.map(() => false), nextIdx: 1 },
      checkpoints: new Map()
    };
    simCaches.set(layer, cache);
    cache.checkpoints.set(-1, cloneState(cache.state));
  }
  const targetStep = Math.max(0, Math.min(MAX_STEPS_HARD, Math.floor(localTime / SIM_DT + 1e-6)));
  const startTime = layer.startTime || 0;
  const ev = (prop, ts) => host.ev(prop, ts);
  const worldM = host.getWorldMatrix(layer, localTime); // 粒子层世界矩阵（发射器坐标 → 世界）
  const emitters = cfgLayer.emitters || [];

  // 回退或前进
  if (targetStep < cache.state.step) {
    let bestStep = -1, best = cache.checkpoints.get(-1);
    for (const [st, snap] of cache.checkpoints) if (st <= targetStep && st > bestStep) { bestStep = st; best = snap; }
    cache.state = cloneState(best);
  }

  // 每步力配置在 step 内解析一次
  const evalKinematics = (ts) => {
    const ct = ts + startTime;
    const gravity = ev(cfgLayer.forces.gravity, ts);
    const wind = ev(cfgLayer.forces.wind, ts);
    const drag = ev(cfgLayer.forces.drag, ts);
    const attr = cfgLayer.forces.attractor;
    const attrOn = attr.enabled && Math.abs(ev(attr.strength, ts)) > 1e-6;
    const attrPos = attrOn ? ev(attr.position, ts) : null;
    const attrStrength = attrOn ? ev(attr.strength, ts) : 0;
    // 场列表
    const fieldList = (cfgLayer.fields || []).map(f => ({ id: f.fieldLayerId, strength: ev(f.strength, ts) }));
    return { ts, ct, gravity, wind, drag, attrOn, attrPos, attrStrength, fieldList };
  };

  const sampleFieldForce = (kin, p) => {
    let fx = 0, fy = 0;
    if (kin.fieldList.length > 0) {
      for (const f of kin.fieldList) {
        if (!f.id || Math.abs(f.strength) < 1e-6) continue;
        const v = host.sampleFieldLayer ? host.sampleFieldLayer(f.id, kin.ct, [p[0], p[1]]) : [0, 0];
        fx += v[0] * f.strength / 100; fy += v[1] * f.strength / 100;
      }
    } else if (host.sampleFieldsAll) {
      const v = host.sampleFieldsAll(kin.ct, [p[0], p[1]]);
      fx += v[0]; fy += v[1];
    }
    return [fx, fy];
  };

  const spawnParticle = (emIdx, kin, rng, over = {}) => {
    const em = emitters[emIdx];
    const ts = kin.ts, ct = kin.ct;
    // 发射器所在图层的世界矩阵按粒子出生时刻取值，保证直接跳转与逐步推进结果一致
    const wmAt = (t) => (host.getWorldMatrix ? host.getWorldMatrix(layer, t) : worldM);
    let pos, dirBase, emitterVel = [0, 0, 0];
    if (em.sourceType === 'geometry') {
      let mesh = null;
      if (em.nodeId) mesh = host.getNodeMeshWorld ? host.getNodeMeshWorld(em.nodeId, ct) : null;
      else if (em.layerId) mesh = host.getMeshWorld ? host.getMeshWorld(em.layerId, ct) : null;
      if (mesh && mesh.indices.length) {
        // 注意：mesh 已在世界空间，位置直接取三角面上采样点
        const triCount = mesh.indices.length / 3;
        const tri = Math.min(triCount - 1, Math.floor(rng() * triCount));
        const ia = mesh.indices[tri * 3] * 3, ib = mesh.indices[tri * 3 + 1] * 3, ic = mesh.indices[tri * 3 + 2] * 3;
        let r1 = rng(), r2 = rng();
        if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        const P = mesh.positions;
        const a = [P[ia], P[ia + 1], P[ia + 2]], b = [P[ib], P[ib + 1], P[ib + 2]], c = [P[ic], P[ic + 1], P[ic + 2]];
        pos = [a[0] + (b[0] - a[0]) * r1 + (c[0] - a[0]) * r2, a[1] + (b[1] - a[1]) * r1 + (c[1] - a[1]) * r2, a[2] + (b[2] - a[2]) * r1 + (c[2] - a[2]) * r2];
        const fn = cross3(sub3(b, a), sub3(c, a));
        dirBase = normalize3(fn);
        if (em.layerId && host.getWorldMatrix) {
          const m0 = host.getWorldMatrix(em.layerId, ct), mPrev = host.getWorldMatrix(em.layerId, ct - 1 / 60);
          const o0 = [m0[12], m0[13], m0[14]], oP = [mPrev[12], mPrev[13], mPrev[14]];
          emitterVel = [(o0[0] - oP[0]) * 60, (o0[1] - oP[1]) * 60, (o0[2] - oP[2]) * 60];
        }
      } else {
        const wm = wmAt(ts);
        pos = transformPoint(wm, ev(em.position, ts));
        dirBase = rotateDirByMatrix(wm, normalize3(ev(em.direction, ts)));
      }
    } else if (em.sourceType === 'curve') {
      const path = ev(em.curve, ts);
      const vs = path?.vertices || [];
      if (vs.length >= 2) {
        // 沿曲线折线按长度采样
        const segs = [];
        let total = 0;
        for (let i = 0; i < vs.length - 1; i++) {
          const a = vs[i].v, b = vs[i + 1].v;
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          segs.push({ a, b, l }); total += l;
        }
        let pick = rng() * (total || 1);
        let seg = segs[0];
        for (const s of segs) { if (pick <= s.l) { seg = s; break; } pick -= s.l; }
        const f = seg.l > 1e-9 ? clamp(pick / seg.l, 0, 1) : 0;
        const lp = [lerp(seg.a[0], seg.b[0], f), lerp(seg.a[1], seg.b[1], f), 0];
        const wm = wmAt(ts);
        pos = transformPoint(wm, lp);
        const tx = (seg.b[0] - seg.a[0]) / (seg.l || 1), ty = (seg.b[1] - seg.a[1]) / (seg.l || 1);
        dirBase = rotateDirByMatrix(wm, normalize3([-ty, tx, 0]));
      } else {
        const wm = wmAt(ts);
        pos = transformPoint(wm, [0, 0, 0]);
        dirBase = rotateDirByMatrix(wm, normalize3(ev(em.direction, ts)));
      }
    } else {
      const lp = ev(em.position, ts);
      const wm = wmAt(ts);
      pos = transformPoint(wm, lp);
      dirBase = rotateDirByMatrix(wm, normalize3(ev(em.direction, ts)));
      if (host.getWorldMatrix) {
        const lpPrev = ev(em.position, ts - 1 / 60);
        const posPrev = transformPoint(wmAt(ts - 1 / 60), lpPrev);
        emitterVel = [(pos[0] - posPrev[0]) * 60, (pos[1] - posPrev[1]) * 60, (pos[2] - posPrev[2]) * 60];
      }
    }
    if (!pos) { pos = [0, 0, 0]; dirBase = [0, -1, 0]; }
    const spread = ev(em.spread, ts);
    const speed = ev(em.speed, ts) * (1 + (rng() * 2 - 1) * ev(em.speedVar, ts));
    const inherit = ev(em.inheritVelocity, ts) / 100;
    if (over.dirOverride) dirBase = over.dirOverride;
    const dir = coneDir(dirBase, spread, rng);
    const vel = [dir[0] * speed + emitterVel[0] * inherit, dir[1] * speed + emitterVel[1] * inherit, dir[2] * speed + emitterVel[2] * inherit];
    const lifeBase = over.lifeBase ?? ev(em.lifetime, ts);
    const lifeVar = over.lifeVar ?? ev(em.lifetimeVar, ts);
    const life = Math.max(0.04, lifeBase * (1 + (rng() * 2 - 1) * lifeVar * 0.5));
    const size0 = over.size0 ?? ev(em.size, ts);
    const size1 = over.size1 ?? ev(em.sizeEnd, ts);
    const p = {
      idx: cache.state.nextIdx++, gen: over.gen || 0, birth: ts, life,
      pos, vel, size0, size1,
      c0: (over.c0 || ev(em.colorStart, ts)).slice(), c1: (over.c1 || ev(em.colorEnd, ts)).slice(),
      op0: over.op0 ?? ev(em.opacityStart, ts), op1: over.op1 ?? ev(em.opacityEnd, ts),
      emitIdx: emIdx, rnd: rng(), radius: Math.max(0.5, size0 * 0.5),
      trail: cfgLayer.trails?.enabled ? [[pos[0], pos[1], pos[2]]] : null,
      colorOverride: over.colorOverride ? over.colorOverride.slice() : null,
      lastCollide: -999, bounced: 0
    };
    return p;
  };

  // 准备碰撞目标解析函数
  const prepColliders = (kin, ts) => {
    const col = cfgLayer.collide;
    if (!col || !col.enabled) return [];
    const out = [];
    for (const target of col.targets || []) {
      const ct = ts + startTime;
      const friction = ev(target.friction, ts), restitution = ev(target.restitution, ts);
      if (target.type === 'plane') {
        let center, normal, halfSize = [0, 0], layerM = null, layerInv = null;
        if (target.layerId && host.getWorldMatrix) {
          layerM = host.getWorldMatrix(target.layerId, ct);
          const mPrev = host.getWorldMatrix(target.layerId, ct - 1 / 60);
          layerInv = mat4Invert(layerM);
          center = [layerM[12], layerM[13], layerM[14]];
          normal = normalize3([layerM[8], layerM[9], layerM[10]]);
          halfSize = ev(target.halfSize, ts);
          out.push({ kind: 'planeLayer', layerId: target.layerId, layerM, layerInv, prevM: mPrev, center, normal, halfSize, friction, restitution });
          continue;
        }
        center = ev(target.center, ts); normal = normalize3(ev(target.normal, ts)); halfSize = ev(target.halfSize, ts);
        out.push({ kind: 'plane', center, normal, halfSize, friction, restitution });
      } else {
        let mesh = null;
        if (target.type === 'node' && target.nodeId) mesh = host.getNodeMeshWorld ? host.getNodeMeshWorld(target.nodeId, ct) : null;
        else if (target.layerId && host.getMeshWorld) mesh = host.getMeshWorld(target.layerId, ct);
        if (mesh && mesh.indices.length) {
          const grid = buildMeshGrid(mesh, Math.max(16, (mesh.cellSize || 48)));
          let layerM = null, prevM = null;
          if (target.layerId && host.getWorldMatrix) { layerM = host.getWorldMatrix(target.layerId, ct); prevM = host.getWorldMatrix(target.layerId, ct - 1 / 60); }
          out.push({ kind: 'mesh', mesh, collider: grid, layerId: target.layerId, layerM, prevM, friction, restitution });
        }
      }
    }
    return out;
  };

  const collide = (kin, colliders, p, newParticles) => {
    const radius = Math.max(0.5, p.radius * (p.radiusScale ?? 1));
    for (const c of colliders) {
      let hit = null;
      if (c.kind === 'plane' || c.kind === 'planeLayer') {
        let center = c.center, normal = c.normal;
        if (c.kind === 'planeLayer') {
          // 转到目标层局部判断半尺寸
          const local = transformPoint(c.layerInv, p.pos);
          const hx = c.halfSize[0], hy = c.halfSize[1];
          // 局部 z 为平面法向
          const sd0 = local[2];
          if (Math.abs(sd0) >= radius) continue;
          if (hx > 0 && Math.abs(local[0]) > hx) continue;
          if (hy > 0 && Math.abs(local[1]) > hy) continue;
          // 世界法向（已算）
          const sd = dot3(sub3(p.pos, center), normal);
          let vTarget = [0, 0, 0];
          if (c.prevM) {
            const back = transformPoint(mat4Invert(c.layerM), p.pos);
            const prevW = transformPoint(c.prevM, back);
            vTarget = [(p.pos[0] - prevW[0]) * 60, (p.pos[1] - prevW[1]) * 60, (p.pos[2] - prevW[2]) * 60];
          }
          const va = dot3(p.vel, normal);
          const side = Math.abs(va) > 1e-4 ? (va < 0 ? 1 : -1) : (sd >= 0 ? 1 : -1);
          hit = { n: side > 0 ? normal : [-normal[0], -normal[1], -normal[2]], penetration: radius - Math.abs(sd), vTarget, target: c };
        } else {
          const sd = dot3(sub3(p.pos, center), normal);
          if (Math.abs(sd) >= radius) continue;
          // 有限平面：以法线构造切向基
          const hx = c.halfSize[0], hy = c.halfSize[1];
          if (hx > 0 || hy > 0) {
            const t1 = normalize3(cross3(normal, Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
            const t2 = cross3(normal, t1);
            const d = sub3(p.pos, center);
            if (hx > 0 && Math.abs(dot3(d, t1)) > hx) continue;
            if (hy > 0 && Math.abs(dot3(d, t2)) > hy) continue;
          }
          const va = dot3(p.vel, normal);
          const side = Math.abs(va) > 1e-4 ? (va < 0 ? 1 : -1) : (sd >= 0 ? 1 : -1);
          hit = { n: side > 0 ? normal : [-normal[0], -normal[1], -normal[2]], penetration: radius - Math.abs(sd), vTarget: [0, 0, 0], target: c };
        }
      } else if (c.kind === 'mesh') {
        const cand = queryMeshGrid(c.collider, p.pos, radius);
        if (!cand.size) continue;
        const pos = c.mesh.positions, idx = c.mesh.indices;
        let bestDist = Infinity, bestClosest = null, bestNormal = null;
        for (const t of cand) {
          const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3;
          const pa = [pos[a], pos[a + 1], pos[a + 2]], pb = [pos[b], pos[b + 1], pos[b + 2]], pc = [pos[d], pos[d + 1], pos[d + 2]];
          const cp = closestPointTriangle(p.pos, pa, pb, pc);
          const dist = Math.hypot(p.pos[0] - cp[0], p.pos[1] - cp[1], p.pos[2] - cp[2]);
          if (dist < bestDist) { bestDist = dist; bestClosest = cp; }
        }
        if (bestDist < radius) {
          let n;
          if (bestDist > 1e-6) n = [(p.pos[0] - bestClosest[0]) / bestDist, (p.pos[1] - bestClosest[1]) / bestDist, (p.pos[2] - bestClosest[2]) / bestDist];
          else n = [-p.vel[0], -p.vel[1], -p.vel[2]].map(x => x || 0);
          if (!n[0] && !n[1] && !n[2]) n = [0, -1, 0];
          n = normalize3(n);
          let vTarget = [0, 0, 0];
          if (c.layerM && c.prevM) {
            const back = transformPoint(mat4Invert(c.layerM), bestClosest);
            const prevW = transformPoint(c.prevM, back);
            vTarget = [(bestClosest[0] - prevW[0]) * 60, (bestClosest[1] - prevW[1]) * 60, (bestClosest[2] - prevW[2]) * 60];
          }
          hit = { n, penetration: radius - bestDist, vTarget, target: c, point: bestClosest };
        }
      }
      if (!hit) continue;
      const vrel = [p.vel[0] - hit.vTarget[0], p.vel[1] - hit.vTarget[1], p.vel[2] - hit.vTarget[2]];
      const vn = dot3(vrel, hit.n);
      // 只有朝向表面运动（或已经嵌入）才处理
      if (vn > 0 && hit.penetration < radius * 0.5) {
        // 正在离开表面：仅修正嵌入
        p.pos[0] += hit.n[0] * hit.penetration; p.pos[1] += hit.n[1] * hit.penetration; p.pos[2] += hit.n[2] * hit.penetration;
        continue;
      }
      // 推出表面
      p.pos[0] += hit.n[0] * hit.penetration; p.pos[1] += hit.n[1] * hit.penetration; p.pos[2] += hit.n[2] * hit.penetration;
      const vnClamped = Math.min(0, vn);
      const vnVec = [hit.n[0] * vnClamped, hit.n[1] * vnClamped, hit.n[2] * vnClamped];
      const vt = [vrel[0] - vnVec[0], vrel[1] - vnVec[1], vrel[2] - vnVec[2]];
      const fr = clamp(hit.target.friction, 0, 1), rest = Math.max(0, hit.target.restitution);
      const fricFactor = Math.pow(1 - fr, SIM_DT * 18); // 每步摩擦衰减
      p.vel[0] = vt[0] * fricFactor + vnVec[0] * -rest + hit.vTarget[0];
      p.vel[1] = vt[1] * fricFactor + vnVec[1] * -rest + hit.vTarget[1];
      p.vel[2] = vt[2] * fricFactor + vnVec[2] * -rest + hit.vTarget[2];
      p.bounced++;
      // 碰撞事件（带冷却，防止同一碰撞反复触发）
      if (kin.ts - p.lastCollide > 0.06) {
        p.lastCollide = kin.ts;
        const col = cfgLayer.collide;
        if (col.events) {
          if (col.events.recolor) p.colorOverride = ev(col.events.collideColor, kin.ts).slice();
          const lifeDelta = ev(col.events.lifeDelta, kin.ts);
          if (Math.abs(lifeDelta) > 1e-6) {
            const age = kin.ts - p.birth;
            p.life = Math.max(age + 0.05, Math.min(age + 4, p.life + lifeDelta));
          }
          const sec = col.events.secondary;
          if (sec && sec.enabled && p.gen === 0 && p.emitIdx >= 0 && emitters[p.emitIdx]) {
            const count = Math.max(0, Math.round(ev(sec.count, kin.ts)));
            for (let k = 0; k < count; k++) {
              const rng = makeRng((p.idx * 7919 + k * 104729 + 13) | 0);
              const dir = coneDir(hit.n, 70, rng);
              const sp = ev(sec.speed, kin.ts) * (0.4 + rng() * 0.9);
              const np = {
                idx: cache.state.nextIdx++, gen: 1, birth: kin.ts,
                life: Math.max(0.03, ev(sec.lifetime, kin.ts) * (0.6 + rng() * 0.8)),
                pos: [p.pos[0], p.pos[1], p.pos[2]],
                vel: [dir[0] * sp + hit.vTarget[0], dir[1] * sp + hit.vTarget[1], dir[2] * sp + hit.vTarget[2]],
                size0: p.size0 * 0.5, size1: p.size1 * 0.4,
                c0: (p.colorOverride || p.c0).slice(), c1: p.c1.slice(),
                op0: 1, op1: 0, emitIdx: p.emitIdx, rnd: rng(), radius: Math.max(0.4, p.size0 * 0.25),
                trail: cfgLayer.trails?.enabled ? [[p.pos[0], p.pos[1], p.pos[2]]] : null,
                colorOverride: null, lastCollide: -999, bounced: 0
              };
              newParticles.push(np);
            }
          }
        }
      }
      break; // 每步只处理第一个碰撞
    }
  };

  const state = cache.state;
  while (state.step < targetStep) {
    const next = state.step + 1;
    const ts = next * SIM_DT;
    const prevT = next === 0 ? -1 : (next - 1) * SIM_DT;
    const kin = evalKinematics(ts);
    const newParticles = [];

    // 1) 发射
    for (let ei = 0; ei < emitters.length; ei++) {
      const em = emitters[ei];
      if (!em || em.enabled === false) continue;
      const emitStart = ev(em.emitStart, ts), emitEnd = ev(em.emitEnd, ts);
      const rate = Math.max(0, ev(em.rate, ts));
      const burst = Math.max(0, Math.round(ev(em.burst, ts)));
      // 瞬时爆发
      if (burst > 0 && !state.burstDone[ei] && prevT < emitStart && ts >= emitStart) {
        state.burstDone[ei] = true;
        for (let k = 0; k < burst; k++) {
          const rng = makeRng((hash2((cfgLayer.seed | 0) + ei * 131, 900000 + k) * 4294967296) | 0);
          newParticles.push(spawnParticle(ei, kin, rng, {}));
        }
      }
      if (rate > 0 && ts >= emitStart - 1e-9 && ts <= emitEnd + 1e-9) {
        state.emitAccum[ei] += rate * SIM_DT;
        let guard = 0;
        while (state.emitAccum[ei] >= 1 && guard++ < 200) {
          state.emitAccum[ei] -= 1;
          const k = state.nextIdx;
          const rng = makeRng((hash2((cfgLayer.seed | 0) * 31 + ei * 977, k * 17 + Math.round(ts * 1000)) * 4294967296) | 0);
          newParticles.push(spawnParticle(ei, kin, rng, {}));
        }
      }
    }

    // 2) 更新存活粒子
    const colliders = prepColliders(kin, ts);
    const trailCfg = cfgLayer.trails;
    const trailLen = trailCfg && trailCfg.enabled ? Math.max(1, Math.min(80, Math.round(ev(trailCfg.length, ts)))) : 0;
    const alive = [];
    for (const p of state.particles) {
      const age = ts - p.birth;
      if (age > p.life) continue;
      // 力
      let ax = kin.gravity[0] + kin.wind[0], ay = kin.gravity[1] + kin.wind[1], az = kin.gravity[2] + kin.wind[2];
      if (kin.attrOn) {
        const dx = p.pos[0] - kin.attrPos[0], dy = p.pos[1] - kin.attrPos[1], dz = p.pos[2] - kin.attrPos[2];
        const dist = Math.max(40, Math.hypot(dx, dy, dz));
        const f = -kin.attrStrength * 200 / (dist * dist) * (dist / Math.max(dist, 1)); // 吸引(正) / 排斥(负)
        ax += dx / dist * f; ay += dy / dist * f; az += dz / dist * f;
      }
      if (host.sampleFieldsAll || kin.fieldList.length) {
        const f = sampleFieldForce(kin, p.pos);
        ax += f[0]; ay += f[1];
      }
      ax -= p.vel[0] * kin.drag; ay -= p.vel[1] * kin.drag; az -= p.vel[2] * kin.drag;
      p.vel[0] += ax * SIM_DT; p.vel[1] += ay * SIM_DT; p.vel[2] += az * SIM_DT;
      p.pos[0] += p.vel[0] * SIM_DT; p.pos[1] += p.vel[1] * SIM_DT; p.pos[2] += p.vel[2] * SIM_DT;
      const ageN = clamp(age / p.life, 0, 1);
      p.radius = Math.max(0.4, lerp(p.size0, p.size1, ageN) * 0.5);
      if (colliders.length) collide(kin, colliders, p, newParticles);
      if (p.trail) {
        p.trail.push([p.pos[0], p.pos[1], p.pos[2]]);
        while (p.trail.length > trailLen + 1) p.trail.shift();
      }
      alive.push(p);
    }
    // 3) 新粒子加入并按当前时刻检查一次碰撞（刚从表面旁边出生的除外；仅检查已有速度的次级粒子）
    for (const p of newParticles) {
      if (p.gen > 0) {
        if (colliders.length) collide(kin, colliders, p, []);
      }
      alive.push(p);
    }
    state.particles = alive;
    state.step = next;
    if (next % CHECKPOINT_INTERVAL === 0) cache.checkpoints.set(next, cloneState(state));
    // 限制检查点数量
    if (cache.checkpoints.size > 300) {
      const firstKey = cache.checkpoints.keys().next().value;
      if (firstKey !== next) cache.checkpoints.delete(firstKey);
    }
  }
  // 返回快照副本，避免后续模拟步骤修改调用方持有的状态
  return { particles: state.particles.map(cloneParticle), time: state.step * SIM_DT, step: state.step };
}

export function particleAgeNorm(p, ts) { return clamp((ts - p.birth) / Math.max(p.life, 1e-6), 0, 1); }

export function clearParticleCache(layer) { simCaches.delete(layer); }
export function clearAllParticleCaches() { /* WeakMap 不支持 clear；签名变化会自动重建 */ }