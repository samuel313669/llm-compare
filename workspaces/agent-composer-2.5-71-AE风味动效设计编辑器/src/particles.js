import { mulberry32, add, sub, mul, norm, dist, lerp, clamp } from "./math.js";
import { sampleSurface, collideMesh, fieldInfluence } from "./mesh.js";
import { sampleEmitterCurve } from "./geom.js";

const STEP = 1 / 120;

export function createSimCache() {
  return { key: "", frames: new Map(), lastT: -1 };
}

export function simulateParticles(layer, time, ctx) {
  const cache = ctx.simCache;
  const key = ctx.simKey + ":" + layer.id;
  if (cache.key !== ctx.simKey) { cache.key = ctx.simKey; cache.frames = new Map(); cache.lastT = -1; }
  const t = Math.max(0, time);
  const snapT = Math.round(t / STEP) * STEP;
  if (cache.frames.has(layer.id + "@" + snapT.toFixed(4))) {
    return cache.frames.get(layer.id + "@" + snapT.toFixed(4));
  }
  let state = cache.frames.get(layer.id + "@start");
  let from = 0;
  if (state && cache.lastT >= 0 && snapT >= cache.lastT) {
    from = cache.lastT;
    state = cloneState(cache.frames.get(layer.id + "@" + cache.lastT.toFixed(4)) || state);
  } else {
    state = initState(layer);
    cache.frames.set(layer.id + "@start", cloneState(state));
  }
  for (let s = from; s < snapT - 1e-8; s += STEP) {
    stepSim(state, layer, s, Math.min(STEP, snapT - s), ctx);
    const mark = Math.round((s + STEP) / STEP) * STEP;
    if (Math.abs(mark * 30 - Math.round(mark * 30)) < 1e-6 || Math.abs(mark - snapT) < 1e-6) {
      cache.frames.set(layer.id + "@" + mark.toFixed(4), cloneState(state));
    }
  }
  cache.frames.set(layer.id + "@" + snapT.toFixed(4), cloneState(state));
  cache.lastT = snapT;
  if (cache.frames.size > 800) {
    const keys = [...cache.frames.keys()];
    for (let i = 0; i < keys.length - 400; i++) cache.frames.delete(keys[i]);
  }
  return state;
}

function initState(layer) {
  return {
    particles: [],
    emitAcc: 0,
    seed: layer.particles.seed || 1,
    events: [],
  };
}

function cloneState(s) {
  return {
    particles: s.particles.map((p) => ({ ...p, trail: p.trail.map((q) => q.slice()), color: p.color.slice() })),
    emitAcc: s.emitAcc,
    seed: s.seed,
    events: s.events.slice(),
  };
}

function stepSim(state, layer, time, dt, ctx) {
  const P = layer.particles;
  const rand = mulberry32((state.seed + Math.floor(time * 10000) + state.particles.length * 13) >>> 0);
  const rate = P._rate ?? 40;
  state.emitAcc += rate * dt;
  if (state.particles.length > 900) state.emitAcc = 0;
  const colliders = (P.collideLayerIds || []).map((id) => ctx.meshes[id]).filter(Boolean);
  const fields = (P.fieldIds || []).map((id) => ctx.fields[id]).filter(Boolean);
  while (state.emitAcc >= 1) {
    state.emitAcc -= 1;
    spawn(state, layer, time, ctx, rand);
  }
  const g = P._gravity || [0, 420, 0];
  const wind = P._wind || [0, 0, 0];
  const drag = P._drag ?? 0.4;
  const attract = P._attract ?? 0;
  const ap = P._attractPoint || [0, 0, 0];
  const bounce = P._bounce ?? 0.35;
  const friction = P._friction ?? 0.2;
  const next = [];
  for (const p of state.particles) {
    p.age += dt;
    if (p.age >= p.life) continue;
    let acc = [g[0] + wind[0], g[1] + wind[1], g[2] + wind[2]];
    if (attract) {
      const d = sub(ap, p.p);
      const L = Math.hypot(d[0], d[1], d[2]) + 8;
      acc = add(acc, mul(d, attract * 80 / L));
    }
    for (const f of fields) {
      const inf = fieldInfluence(f, p.p, time);
      acc = add(acc, inf.vec);
    }
    p.v = add(p.v, mul(acc, dt));
    p.v = mul(p.v, Math.exp(-drag * dt));
    const prev = p.p.slice();
    let np = add(p.p, mul(p.v, dt));
    if (P.collide && colliders.length) {
      for (const mesh of colliders) {
        const hit = collideMesh(mesh, prev, np, p.size * 0.5);
        if (hit) {
          const n = hit.n;
          const vn = p.v[0] * n[0] + p.v[1] * n[1] + p.v[2] * n[2];
          if (vn < 0) {
            const vN = mul(n, vn);
            const vT = sub(p.v, vN);
            p.v = add(mul(vT, 1 - friction), mul(vN, -bounce));
            np = add(hit.point, mul(n, 0.6));
            p.color = [1, 0.9, 0.4, 1];
            state.events.push({ t: time, type: "collide", p: np.slice() });
            if (P.secondary?.enabled && !p.secondary) {
              p.life = Math.min(p.life, p.age + 0.05);
              for (let i = 0; i < (P.secondary.count || 4); i++) {
                const rr = mulberry32((state.seed + i * 91 + Math.floor(time * 999)) >>> 0);
                next.push(makeParticle(hit.point, mul(norm([rr() - 0.5, rr() - 0.8, rr() - 0.5]), P.secondary.speed || 80), 0.35, p.size * 0.5, true, P));
              }
            }
          }
        }
      }
    }
    p.p = np;
    p.trail.push(p.p.slice());
    const maxTrail = Math.max(2, Math.round(P._trailLen ?? 10));
    if (p.trail.length > maxTrail) p.trail.shift();
    const u = p.age / p.life;
    p.size = lerp(P._size0 ?? 6, P._size1 ?? 1, u);
    const c0 = P._color0 || [1, 0.7, 0.2, 1], c1 = P._color1 || [0.3, 0.05, 0.02, 0];
    p.color = c0.map((c, i) => lerp(c, c1[i], u));
    next.push(p);
  }
  state.particles = next;
}

function spawn(state, layer, time, ctx, rand) {
  const P = layer.particles;
  const emitters = P.emitters || [];
  if (!emitters.length) return;
  const em = emitters[Math.floor(rand() * emitters.length) % emitters.length];
  if (!em.enabled) return;
  let pos = (em.position || [0, 0, 0]).slice();
  let n = [0, -1, 0];
  const speed = (P._speed ?? 180) * (0.65 + rand() * 0.7);
  if (em.kind === "curve" && em.layerId && ctx.paths[em.layerId]) {
    const samples = sampleEmitterCurve(ctx.paths[em.layerId], 1, rand);
    if (samples[0]) {
      const wp = ctx.worldPoints?.[em.layerId];
      pos = wp ? wp(samples[0].p) : [samples[0].p[0], samples[0].p[1], 0];
      n = samples[0].n;
    }
  } else if (em.kind === "surface" && em.layerId && ctx.meshes[em.layerId]) {
    const samples = sampleSurface(ctx.meshes[em.layerId], 1, rand);
    if (samples[0]) { pos = samples[0].p; n = samples[0].n; }
  } else if (em.layerId && ctx.layerWorld) {
    pos = ctx.layerWorld(em.layerId, pos);
  }
  const dir = norm([
    n[0] + (rand() - 0.5) * 0.8,
    n[1] + (rand() - 0.5) * 0.8,
    n[2] + (rand() - 0.5) * 0.8,
  ]);
  const life = (P._life ?? 1.2) * (0.7 + rand() * 0.6);
  state.particles.push(makeParticle(pos, mul(dir, speed), life, P._size0 ?? 6, false, P));
}

function makeParticle(p, v, life, size, secondary, P) {
  return {
    p: p.slice(),
    v: v.slice(),
    age: 0,
    life,
    size,
    color: (P._color0 || [1, 0.7, 0.2, 1]).slice(),
    trail: [p.slice()],
    secondary,
  };
}

export function particleStateAt(layer, time, ctx) {
  return simulateParticles(layer, time, ctx);
}
