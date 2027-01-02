import { evalProp } from "./expr.js";
import { composeTRS, mat4Mul, mat4Invert, transformPoint, clone } from "./math.js";
import { rectPath, ellipsePath, trimPaths, repeaterPaths, rasterBoolean, morphPaths, clonePaths, pathBounds } from "./geom.js";
import { textToPaths, layoutText, animatorWeight } from "./text.js";
import { extrudePaths, meshFromTriangles2D, applyBendTwist, applyPins, applyFields, transformMesh, cloneMesh } from "./mesh.js";
import { simulateParticles } from "./particles.js";
import { evaluateGraph } from "./nodes.js";
import { translatePaths, rotatePaths, scalePaths } from "./geom.js";
import { activeComp, findComp, findLayer } from "./project.js";

export function createEvalContext(project) {
  return {
    project,
    simCache: { key: "", frames: new Map(), lastT: -1 },
    evalCache: new Map(),
    rev: 0,
    fontReady: true,
    errors: [],
  };
}

export function bumpEval(ectx, content = true) {
  if (!ectx) return;
  ectx.evalCache = new Map();
  if (content) {
    ectx.rev = (ectx.rev || 0) + 1;
    if (ectx.simCache) { ectx.simCache.key = ""; ectx.simCache.frames = new Map(); ectx.simCache.lastT = -1; }
  }
}

export function evaluateComp(project, comp, time, ectx, opts = {}) {
  const ck = `${ectx.rev || 0}:${comp.id}:${Number(time).toFixed(4)}:${opts.nested ? 1 : 0}`;
  if (ectx.evalCache?.has(ck)) return ectx.evalCache.get(ck);
  const ctx = {
    project, comp, time, ectx,
    errors: [],
    meshes: {},
    paths: {},
    fields: {},
    layerWorld: (id, local) => {
      const L = evaluated.layers.find((x) => x.id === id);
      if (!L) return local;
      return transformPoint(L.world, [local[0], local[1], local[2] || 0]);
    },
  };

  for (const f of project.fields || []) {
    ctx.fields[f.id] = {
      ...f,
      _pos: evalP(f.position, time, { project, comp, layer: dummyLayer(f), prop: f.position, propKey: f.id + ":pos" }),
      _radius: evalP(f.radius, time, dummyCtx(project, comp, f)),
      _strength: evalP(f.strength, time, dummyCtx(project, comp, f)),
      _falloff: evalP(f.falloff, time, dummyCtx(project, comp, f)),
      _frequency: evalP(f.frequency, time, dummyCtx(project, comp, f)),
      _axis: evalP(f.axis, time, dummyCtx(project, comp, f)),
    };
  }

  const evaluated = {
    comp,
    time,
    camera: null,
    lights: [],
    layers: [],
    fields: Object.values(ctx.fields),
    particles: [],
    errors: ctx.errors,
  };

  const worldCache = new Map();
  const worldOf = (layer, stack = []) => {
    if (worldCache.has(layer.id)) return worldCache.get(layer.id);
    if (stack.includes(layer.id)) return composeLayer(layer, time, ctx);
    const local = composeLayer(layer, time, ctx);
    let world = local;
    if (layer.parentId) {
      const parent = findLayer(comp, layer.parentId);
      if (parent) world = mat4Mul(worldOf(parent, stack.concat(layer.id)), local);
    }
    worldCache.set(layer.id, world);
    return world;
  };

  const graphCtx = {
    layerPaths: {},
    geomFns: { translatePaths, rotatePaths, scalePaths },
  };

  for (const layer of comp.layers) {
    const localTime = time - (layer.startTime || 0);
    const visible = layer.visible && time >= layer.inPoint && time < layer.outPoint;
    const ev = {
      id: layer.id,
      layer,
      type: layer.type,
      name: layer.name,
      visible,
      threeD: layer.threeD,
      blendMode: layer.blendMode,
      motionBlur: layer.motionBlur,
      world: worldOf(layer),
      opacity: evalLayer(layer, layer.transform.opacity, time, ctx) / 100,
      transform: readTransform(layer, time, ctx),
      masks: (layer.masks || []).map((m) => ({
        ...m,
        feather: evalLayer(layer, m.feather, time, ctx),
        opacity: evalLayer(layer, m.opacity, time, ctx) / 100,
        path: m.path,
      })),
      effects: (layer.effects || []).map((fx) => evalEffect(layer, fx, time, ctx)),
      trackMatte: layer.trackMatte,
    };

    if (layer.type === "shape") {
      ev.draw = evalShape(layer, time, ctx);
      ctx.paths[layer.id] = ev.draw.paths;
      graphCtx.layerPaths[layer.id] = ev.draw.paths;
    }
    if (layer.type === "text") {
      ev.draw = evalText(layer, time, ctx);
      ctx.paths[layer.id] = ev.draw.paths;
      graphCtx.layerPaths[layer.id] = ev.draw.paths;
    }
    if (layer.type === "mesh") {
      ev.mesh = evalMesh(layer, time, ctx, worldOf(layer));
      ctx.meshes[layer.id] = ev.mesh.worldMesh;
      ctx.paths[layer.id] = ev.mesh.paths;
    }
    if (layer.type === "camera") {
      ev.camera = {
        position: transformPoint(ev.world, [0, 0, 0]),
        target: evalLayer(layer, layer.camera.target, time, ctx),
        fov: evalLayer(layer, layer.camera.fov, time, ctx),
        focus: evalLayer(layer, layer.camera.focus, time, ctx),
        aperture: evalLayer(layer, layer.camera.aperture, time, ctx),
      };
      if (!evaluated.camera) evaluated.camera = ev.camera;
    }
    if (layer.type === "light") {
      ev.light = {
        kind: layer.light.kind,
        color: evalLayer(layer, layer.light.color, time, ctx),
        intensity: evalLayer(layer, layer.light.intensity, time, ctx),
        direction: evalLayer(layer, layer.light.direction, time, ctx),
        position: transformPoint(ev.world, [0, 0, 0]),
        shadows: layer.light.shadows,
      };
      evaluated.lights.push(ev.light);
    }
    if (layer.type === "precomp") {
      const sub = findComp(project, layer.precompId);
      let t = localTime;
      if (layer.timeRemapEnabled) t = evalLayer(layer, layer.timeRemap, time, ctx);
      ev.precomp = sub ? evaluateComp(project, sub, t, ectx, { nested: true }) : null;
    }
    evaluated.layers.push(ev);
  }

  const simKey = `${ectx.rev || 0}:${comp.id}`;
  ctx.simKey = simKey;
  ctx.ectx.simCache = ectx.simCache;
  for (const ev of evaluated.layers) {
    if (ev.layer.type !== "particles" || !ev.visible) continue;
    const P = ev.layer.particles;
    P._rate = evalLayer(ev.layer, P.rate, time, ctx);
    P._speed = evalLayer(ev.layer, P.speed, time, ctx);
    P._life = evalLayer(ev.layer, P.life, time, ctx);
    P._drag = evalLayer(ev.layer, P.drag, time, ctx);
    P._gravity = evalLayer(ev.layer, P.gravity, time, ctx);
    P._wind = evalLayer(ev.layer, P.wind, time, ctx);
    P._attract = evalLayer(ev.layer, P.attract, time, ctx);
    P._attractPoint = evalLayer(ev.layer, P.attractPoint, time, ctx);
    P._size0 = evalLayer(ev.layer, P.size0, time, ctx);
    P._size1 = evalLayer(ev.layer, P.size1, time, ctx);
    P._color0 = evalLayer(ev.layer, P.color0, time, ctx);
    P._color1 = evalLayer(ev.layer, P.color1, time, ctx);
    P._bounce = evalLayer(ev.layer, P.bounce, time, ctx);
    P._friction = evalLayer(ev.layer, P.friction, time, ctx);
    P._trailLen = evalLayer(ev.layer, P.trail.length, time, ctx);
    P._trailW = evalLayer(ev.layer, P.trail.width, time, ctx);
    const state = simulateParticles(ev.layer, time, { ...ctx, simCache: ectx.simCache, simKey });
    ev.particles = state;
    evaluated.particles.push(ev);
  }

  if (project.nodes?.nodes?.length) {
    evaluated.graph = evaluateGraph(project.nodes, graphCtx);
  }

  if (!evaluated.camera) {
    evaluated.camera = {
      position: [comp.width / 2, comp.height / 2, Math.max(comp.width, comp.height) * 1.2],
      target: [comp.width / 2, comp.height / 2, 0],
      fov: 39.6, focus: 1200, aperture: 0,
    };
  }
  evaluated.errors = ctx.errors;
  if (ectx.evalCache) {
    ectx.evalCache.set(ck, evaluated);
    if (ectx.evalCache.size > 240) {
      const first = ectx.evalCache.keys().next().value;
      ectx.evalCache.delete(first);
    }
  }
  return evaluated;
}

function dummyLayer(f) {
  return { id: f.id, name: f.name, transform: { position: f.position }, parentId: null };
}
function dummyCtx(project, comp, f) {
  return { project, comp, layer: dummyLayer(f), prop: f.radius, propKey: f.id };
}

function evalP(prop, time, ctx) {
  const r = evalProp(prop, time, ctx);
  if (r.error) ctx.errors?.push?.(r.error);
  return r.value;
}

function evalLayer(layer, prop, time, ctx) {
  if (!prop) return 0;
  const r = evalProp(prop, time, {
    project: ctx.project, comp: ctx.comp, layer, prop, time,
    propKey: layer.id + ":" + (prop._path || ""),
    errors: ctx.errors,
  });
  if (r.error) ctx.errors.push(`${layer.name}: ${r.error}`);
  return r.value;
}

function readTransform(layer, time, ctx) {
  const t = layer.transform;
  return {
    anchor: evalLayer(layer, t.anchor, time, ctx),
    position: evalLayer(layer, t.position, time, ctx),
    scale: evalLayer(layer, t.scale, time, ctx),
    rotation: evalLayer(layer, t.rotation, time, ctx),
    rotationX: evalLayer(layer, t.rotationX, time, ctx),
    rotationY: evalLayer(layer, t.rotationY, time, ctx),
    opacity: evalLayer(layer, t.opacity, time, ctx),
  };
}

function composeLayer(layer, time, ctx) {
  const tr = readTransform(layer, time, ctx);
  const pos = tr.position.length === 2 ? [tr.position[0], tr.position[1], 0] : tr.position;
  const anc = tr.anchor.length === 2 ? [tr.anchor[0], tr.anchor[1], 0] : tr.anchor;
  const sc = tr.scale.length === 2 ? [tr.scale[0], tr.scale[1], 100] : tr.scale;
  return composeTRS(pos, tr.rotation, sc, anc, [tr.rotationX, tr.rotationY, 0]);
}

function shapeItemPath(layer, item, time, ctx) {
  if (item.kind === "rect") {
    const x = evalLayer(layer, item.x, time, ctx), y = evalLayer(layer, item.y, time, ctx);
    const w = evalLayer(layer, item.w, time, ctx), h = evalLayer(layer, item.h, time, ctx);
    return rectPath(x, y, w, h);
  }
  if (item.kind === "ellipse") {
    return ellipsePath(evalLayer(layer, item.x, time, ctx), evalLayer(layer, item.y, time, ctx), evalLayer(layer, item.rx, time, ctx), evalLayer(layer, item.ry, time, ctx));
  }
  if (item.morph?.enabled && item.morph.pathsB) {
    const t = evalLayer(layer, item.morph.amount, time, ctx);
    return morphPaths([item.path], [item.morph.pathsB], t)[0] || item.path;
  }
  return item.path;
}

function evalShape(layer, time, ctx) {
  let paths = (layer.shapes || []).map((it) => shapeItemPath(layer, it, time, ctx)).filter(Boolean);
  let fill = [0.9, 0.8, 0.5, 1], stroke = [1, 1, 1, 1], sw = 0;
  const extras = [];
  for (const op of layer.operators || []) {
    if (op.enabled === false) continue;
    if (op.kind === "trim") {
      paths = trimPaths(paths, evalLayer(layer, op.start, time, ctx), evalLayer(layer, op.end, time, ctx), evalLayer(layer, op.offset, time, ctx), op.mode);
    } else if (op.kind === "repeater") {
      const copies = Math.max(1, Math.round(evalLayer(layer, op.copies, time, ctx)));
      const reps = repeaterPaths(
        paths, copies, evalLayer(layer, op.offset, time, ctx),
        evalLayer(layer, op.anchor, time, ctx), evalLayer(layer, op.position, time, ctx),
        evalLayer(layer, op.rotation, time, ctx), evalLayer(layer, op.scale, time, ctx),
        evalLayer(layer, op.startOpacity, time, ctx), evalLayer(layer, op.endOpacity, time, ctx),
      );
      extras.push(...reps);
      paths = reps.flatMap((r) => r.paths);
    } else if (op.kind === "boolean") {
      if (paths.length >= 2) {
        const a = [paths[0]], b = paths.slice(1);
        paths = rasterBoolean(a, b, op.op || "union");
      }
    } else if (op.kind === "fill") fill = evalLayer(layer, op.color, time, ctx);
    else if (op.kind === "stroke") { stroke = evalLayer(layer, op.color, time, ctx); sw = evalLayer(layer, op.width, time, ctx); }
  }
  return { paths, fill, stroke, strokeWidth: sw, extras, bounds: pathBounds(paths) };
}

function evalText(layer, time, ctx) {
  const t = layer.text;
  const size = evalLayer(layer, t.size, time, ctx);
  const leading = evalLayer(layer, t.leading, time, ctx);
  const tracking = evalLayer(layer, t.tracking, time, ctx);
  const fill = evalLayer(layer, t.fill, time, ctx);
  let { paths, layout } = textToPaths(t.content, { font: t.font, size, leading, tracking, align: t.align });
  if (t.trim) {
    const start = evalLayer(layer, t.trim.start, time, ctx);
    const end = evalLayer(layer, t.trim.end, time, ctx);
    const u = Math.max(0, Math.min(1, (end - start) / 100));
    const n = paths.length;
    const shown = u * n;
    const full = Math.floor(shown + 1e-6);
    const frac = shown - full;
    const kept = paths.slice(0, full);
    if (frac > 0.02 && paths[full]) kept.push(paths[full]);
    paths = kept.length ? kept : (u > 0 ? paths.slice(0, 1) : []);
  }
  const anim = t.animator;
  const glyphs = layout.glyphs.map((g) => {
    let w = 0;
    if (anim?.enabled) {
      w = animatorWeight(anim, g, layout.glyphs.length, {
        start: evalLayer(layer, anim.start, time, ctx),
        end: evalLayer(layer, anim.end, time, ctx),
        offset: evalLayer(layer, anim.offset, time, ctx),
        softness: evalLayer(layer, anim.softness, time, ctx),
      });
    }
    return {
      ...g,
      weight: w,
      apos: anim?.enabled ? evalLayer(layer, anim.position, time, ctx) : [0, 0],
      arot: anim?.enabled ? evalLayer(layer, anim.rotation, time, ctx) : 0,
      ascale: anim?.enabled ? evalLayer(layer, anim.scale, time, ctx) : [100, 100],
      aop: anim?.enabled ? evalLayer(layer, anim.opacity, time, ctx) : 100,
    };
  });
  return { paths, glyphs, fill, size, bounds: pathBounds(paths) };
}

function evalMesh(layer, time, ctx, world) {
  let paths = layer.mesh.paths || [];
  if (layer.mesh.source === "text" && layer.mesh.textLayerId) {
    const src = findLayer(ctx.comp, layer.mesh.textLayerId);
    if (src?.type === "text") {
      const saved = src.text.trim;
      src.text.trim = null;
      paths = evalText(src, time, ctx).paths;
      src.text.trim = saved;
    }
    else if (src?.type === "shape") paths = evalShape(src, time, ctx).paths;
  } else if (layer.mesh.source === "shape" && layer.mesh.shapeLayerId) {
    const src = findLayer(ctx.comp, layer.mesh.shapeLayerId);
    if (src) paths = evalShape(src, time, ctx).paths;
  }
  const depth = evalLayer(layer, layer.mesh.depth, time, ctx);
  const bevel = evalLayer(layer, layer.mesh.bevel, time, ctx);
  let mesh = depth > 0.2 ? extrudePaths(paths, depth, bevel) : meshFromTriangles2D(paths);
  const bend = evalLayer(layer, layer.mesh.bend, time, ctx);
  const twist = evalLayer(layer, layer.mesh.twist, time, ctx);
  applyBendTwist(mesh, bend, twist);
  const pins = (layer.mesh.pins || []).map((pin) => ({
    ...pin,
    _evalPos: evalLayer(layer, pin.position, time, ctx),
    _evalRot: evalLayer(layer, pin.rotation, time, ctx),
    _evalScale: evalLayer(layer, pin.scale, time, ctx),
  }));
  applyPins(mesh, pins);
  const fields = (layer.mesh.fieldIds || []).map((id) => ctx.fields[id]).filter(Boolean);
  applyFields(mesh, fields, time);
  const worldMesh = transformMesh(mesh, world);
  const mat = layer.material;
  return {
    paths,
    local: mesh,
    worldMesh,
    pins,
    material: {
      color: evalLayer(layer, mat.color, time, ctx),
      metalness: evalLayer(layer, mat.metalness, time, ctx),
      roughness: evalLayer(layer, mat.roughness, time, ctx),
      emission: evalLayer(layer, mat.emission, time, ctx),
      opacity: evalLayer(layer, mat.opacity, time, ctx),
    },
  };
}

function evalEffect(layer, fx, time, ctx) {
  const o = { ...fx };
  for (const k of Object.keys(fx)) {
    if (fx[k] && fx[k].v !== undefined && fx[k].k) o[k] = evalLayer(layer, fx[k], time, ctx);
  }
  return o;
}

function hashProject(project) {
  try {
    const s = JSON.stringify(project.comps) + JSON.stringify(project.fields) + JSON.stringify(project.nodes);
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 17) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16) + ":" + s.length;
  } catch { return String(Date.now()); }
}

export function evaluateActive(project, ectx, time = project.time) {
  return evaluateComp(project, activeComp(project), time, ectx);
}

export { cloneMesh, clone };
