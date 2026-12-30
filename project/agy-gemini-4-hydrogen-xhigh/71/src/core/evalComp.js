/**
 * Unified Composition Evaluator at time `t`:
 * - Evaluates parent-child transform hierarchy (Position, Rotation, Scale inherited; Opacity NOT inherited)
 * - Evaluates Text + Text Animator + Bundled Glyph Outlines
 * - Evaluates Shape paths + Ordered Shape Operators (Trim, Repeater, Boolean)
 * - Evaluates Procedural Node Graph
 * - Evaluates 3D Extruded Solids + PBR Materials + Bend/Twist/Puppet Pins/Spatial Fields
 * - Evaluates Cameras, Lights, Masks, Adjustment Layers, Effects & Particles
 */

import {
  clamp,
  DEG2RAD,
  hexToRgb01,
  lerp,
  mat4ComposeTRS,
  mat4Identity,
  mat4Invert,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
  mat4TransformPoint,
  projectWorldToComp,
  smoothstep,
} from './math.js';
import { evaluateProperty } from './expressions.js';
import { buildTextGlyphUnits } from './fontLoader.js';
import {
  applyBoolean2D,
  applyRepeater,
  applyTrimPaths,
  computePolysBBox,
  flattenFontCommands,
  flattenShapeData,
  triangulatePolygons,
} from './geometry2d.js';
import { buildExtrudedMesh, buildSurfaceSampler, deformMesh3D } from './mesh3d.js';
import { evaluateNodeGraph } from './nodes.js';
import { buildMeshCollider, simulateParticlesAt } from './particles.js';

// Global mesh extrusion & sub-scene collider caches
const extrudedMeshCache = new Map();
const globalSubSceneCache = { structSig: '', ticks: new Map() };

export function clearMeshCache() {
  extrudedMeshCache.clear();
  globalSubSceneCache.structSig = '';
  globalSubSceneCache.ticks.clear();
}

function getCachedExtrudedMesh(key) {
  return extrudedMeshCache.get(key);
}

function setCachedExtrudedMesh(key, mesh) {
  if (extrudedMeshCache.size > 160) {
    const firstKey = extrudedMeshCache.keys().next().value;
    extrudedMeshCache.delete(firstKey);
  }
  extrudedMeshCache.set(key, mesh);
}

/**
 * Converts Comp-space coordinates (origin top-left, +X right, +Y down, +Z into screen)
 * to 3D GL World coordinates (origin comp-center, +X right, +Y up, +Z toward camera).
 */
export function compPointToWorld(pt, comp) {
  return [
    (pt[0] ?? 0) - comp.width * 0.5,
    comp.height * 0.5 - (pt[1] ?? 0),
    -(pt[2] ?? 0),
  ];
}

export function worldPointToComp(pt, comp) {
  return [
    (pt[0] ?? 0) + comp.width * 0.5,
    comp.height * 0.5 - (pt[1] ?? 0),
    -(pt[2] ?? 0),
  ];
}

// Matrix converting Comp Space -> GL World Space: W = M_compToWorld * P_comp
export function makeCompToWorldMatrix(comp) {
  const m = new Float64Array(16);
  m[0] = 1; m[5] = -1; m[10] = -1; m[15] = 1;
  m[12] = -comp.width * 0.5;
  m[13] = comp.height * 0.5;
  m[14] = 0;
  return m;
}

// Matrix converting Mesh Y-up (+Z front) local coords -> Comp Y-down (+Z into screen) coords
const M_MESH_TO_COMP = new Float64Array([
  1, 0, 0, 0,
  0, -1, 0, 0,
  0, 0, -1, 0,
  0, 0, 0, 1,
]);

function getLayerLocalTransformValues(comp, layer, t) {
  const tr = layer.transform || {};
  const anchor = evaluateProperty(comp, layer, 'transform.anchor', tr.anchor, t) || [0, 0, 0];
  const position = evaluateProperty(comp, layer, 'transform.position', tr.position, t, { isSpatial: true }) || [comp.width * 0.5, comp.height * 0.5, 0];
  const scale = evaluateProperty(comp, layer, 'transform.scale', tr.scale, t) || [100, 100, 100];
  const rotation = evaluateProperty(comp, layer, 'transform.rotation', tr.rotation, t) || [0, 0, 0];
  const opacity = clamp(Number(evaluateProperty(comp, layer, 'transform.opacity', tr.opacity, t)) ?? 100, 0, 100);
  return { anchor, position, scale, rotation, opacity };
}

/**
 * Computes Comp-space local and world TRS matrices for all layers in `comp` at time `t`,
 * faithfully handling multi-level nesting (inheriting Position, Rotation, Scale, NOT Opacity).
 */
export function evaluateLayerHierarchy(comp, t) {
  const layerMap = new Map((comp.layers || []).map((l) => [l.id, l]));
  const compToWorld = makeCompToWorldMatrix(comp);
  const results = new Map();

  const resolve = (layer, stack = new Set()) => {
    if (results.has(layer.id)) return results.get(layer.id);
    const vals = getLayerLocalTransformValues(comp, layer, t);
    const is3D = Boolean(layer.is3D || layer.type === 'mesh3d' || layer.type === 'camera' || layer.type === 'light' || layer.type === 'particle' || layer.type === 'field');
    const localCompMat = mat4ComposeTRS(vals.position, vals.anchor, vals.scale, vals.rotation, is3D);

    let compWorldMat = localCompMat;
    if (layer.parentId && layerMap.has(layer.parentId) && !stack.has(layer.parentId)) {
      const nextStack = new Set(stack);
      nextStack.add(layer.id);
      const pRes = resolve(layerMap.get(layer.parentId), nextStack);
      compWorldMat = mat4Multiply(pRes.compWorldMat, localCompMat);
    }

    // World matrix for 2D/Comp-local coords (x right, y down, z into screen) -> GL World
    const worldMat = mat4Multiply(compToWorld, compWorldMat);
    // World matrix specifically for mesh3d vertices (which are built Y-up, +Z front)
    const meshWorldMat = mat4Multiply(worldMat, M_MESH_TO_COMP);
    const invWorldMat = mat4Invert(worldMat);
    const invMeshWorldMat = mat4Invert(meshWorldMat);

    const entry = {
      layer,
      vals,
      is3D,
      localCompMat,
      compWorldMat,
      worldMat,
      meshWorldMat,
      invWorldMat,
      invMeshWorldMat,
      worldOrigin: mat4TransformPoint(worldMat, [0, 0, 0]),
      compOrigin: mat4TransformPoint(compWorldMat, [0, 0, 0]),
    };
    results.set(layer.id, entry);
    return entry;
  };

  for (const l of comp.layers || []) {
    resolve(l);
  }
  return results;
}

// --- Text Animator & Text Geometry Evaluation ---

function evalTextLayerGeometry(comp, layer, t) {
  const txt = layer.text || {};
  const content = txt.content ?? '锻';
  const fontId = txt.fontId || 'serif-cjk';
  const fontSize = Number(evaluateProperty(comp, layer, 'text.fontSize', txt.fontSize, t)) || 320;
  const lineHeight = Number(txt.lineHeight) || 1.25;
  const tracking = Number(evaluateProperty(comp, layer, 'text.tracking', txt.tracking, t)) || 0;
  const align = txt.align || 'center';

  const anim = txt.animator || {};
  const animEnabled = Boolean(anim.enabled);
  let animatorEval = null;

  if (animEnabled) {
    const startPct = Number(evaluateProperty(comp, layer, 'text.animator.start', anim.start, t)) ?? 0;
    const endPct = Number(evaluateProperty(comp, layer, 'text.animator.end', anim.end, t)) ?? 100;
    const offsetPct = Number(evaluateProperty(comp, layer, 'text.animator.offset', anim.offset, t)) ?? 0;
    const softness = clamp(Number(anim.softness ?? 15), 0.1, 100);
    const unitMode = anim.unit || 'char';
    const posOff = evaluateProperty(comp, layer, 'text.animator.position', anim.position, t) || [0, 0];
    const rotDeg = Number(evaluateProperty(comp, layer, 'text.animator.rotation', anim.rotation, t)) || 0;
    const scalePct = evaluateProperty(comp, layer, 'text.animator.scale', anim.scale, t) || [100, 100];
    const opPct = Number(evaluateProperty(comp, layer, 'text.animator.opacity', anim.opacity, t)) ?? 100;

    animatorEval = (u, totals) => {
      let idx = u.charIndex, total = totals.totalChars;
      if (unitMode === 'word') { idx = Math.max(0, u.wordIndex); total = totals.totalWords; }
      else if (unitMode === 'line') { idx = u.lineIndex; total = totals.totalLines; }

      const pctPos = total > 0 ? ((idx + 0.5) / total) * 100 : 0;
      const s = startPct + offsetPct;
      const e = endPct + offsetPct;
      const lo = Math.min(s, e);
      const hi = Math.max(s, e);
      const soft = softness * 0.5;
      const w = smoothstep(lo - soft, lo + soft, pctPos) * (1 - smoothstep(hi - soft, hi + soft, pctPos));
      return {
        pos: [posOff[0] * w, posOff[1] * w],
        rotDeg: rotDeg * w,
        scale: [lerp(1, (scalePct[0] ?? 100) / 100, w), lerp(1, (scalePct[1] ?? 100) / 100, w)],
        opacity: lerp(1, clamp(opPct / 100, 0, 1), w),
        weight: w,
      };
    };
  }

  const layout = buildTextGlyphUnits({ text: content, fontId, fontSize, lineHeight, tracking, align }, animatorEval);
  const polys = [];
  const unitPolys = [];

  for (const u of layout.units) {
    const cx = u.center[0], cy = u.center[1];
    const ang = (u.anim.rotDeg || 0) * DEG2RAD;
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const sx = u.anim.scale[0] ?? 1, sy = u.anim.scale[1] ?? 1;
    const dx = u.anim.pos[0] || 0, dy = u.anim.pos[1] || 0;
    const op = u.anim.opacity ?? 1;

    const uPolys = [];
    for (const cmds of u.rawContours) {
      const flat = flattenFontCommands(cmds, u.baseX, u.lineY, u.scale, 0.9);
      if (flat.length < 3) continue;
      // Apply per-character animator transform around character's own center!
      const transformed = flat.map(([x, y]) => {
        const lx = (x - cx) * sx;
        const ly = (y - cy) * sy;
        return [cx + lx * cos - ly * sin + dx, cy + lx * sin + ly * cos + dy];
      });
      const poly = { closed: true, pts: transformed, opacity: op };
      polys.push(poly);
      uPolys.push(poly);
    }
    unitPolys.push({ unit: u, polys: uPolys, opacity: op });
  }

  const hash = `txt:${content}:${fontId}:${fontSize.toFixed(1)}:${tracking.toFixed(1)}:${align}:${animEnabled ? t.toFixed(3) : '0'}`;
  return {
    polys,
    unitPolys,
    bbox: layout.bbox,
    unsupported: layout.unsupported,
    fillColor: txt.fillColor || '#ffffff',
    strokeColor: txt.strokeColor || '#000000',
    strokeWidth: Number(txt.strokeWidth) || 0,
    hash,
  };
}

// --- Shape Layer Evaluation (with Order-Sensitive Operators!) ---

function evalShapeLayerGeometry(comp, layer, t, resolveLayerGeo2D) {
  const sh = layer.shape || {};
  const pathVal = evaluateProperty(comp, layer, 'shape.path', sh.path, t, { isShapePath: true });
  let polys = flattenShapeData(pathVal, 0.7);
  let hash = `shp:${layer.id}:${JSON.stringify(polys.map((p) => p.pts.length))}:${t.toFixed(3)}`;

  const ops = sh.operators || [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.enabled === false) continue;
    if (op.type === 'trim') {
      const start = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.start`, op.start, t)) ?? 0;
      const end = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.end`, op.end, t)) ?? 100;
      const offset = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.offset`, op.offset, t)) ?? 0;
      polys = applyTrimPaths(polys, { start, end, offset, mode: op.mode || 'simultaneous' });
      hash += `:trim(${start.toFixed(1)},${end.toFixed(1)},${offset.toFixed(1)})`;
    } else if (op.type === 'repeater') {
      const copies = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.copies`, op.copies, t)) ?? 3;
      const offset = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.offset`, op.offset, t)) ?? 0;
      const pos = evaluateProperty(comp, layer, `shape.op.${op.id}.position`, op.position, t) || [40, 0];
      const rot = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.rotation`, op.rotation, t)) ?? 0;
      const scale = evaluateProperty(comp, layer, `shape.op.${op.id}.scale`, op.scale, t) || [100, 100];
      polys = applyRepeater(polys, {
        copies,
        offset,
        position: pos,
        rotation: rot,
        scale,
        startOpacity: op.startOpacity ?? 100,
        endOpacity: op.endOpacity ?? 100,
      });
      hash += `:rep(${copies.toFixed(1)},${pos[0].toFixed(1)},${rot.toFixed(1)})`;
    } else if (op.type === 'boolean') {
      const targetId = op.targetLayerId;
      const targetGeo = targetId && targetId !== layer.id ? resolveLayerGeo2D(targetId) : null;
      if (targetGeo) {
        polys = applyBoolean2D(polys, targetGeo.polys || [], op.mode || 'union');
        hash += `:bool(${op.mode},${targetGeo.hash})`;
      }
    }
  }

  // Optional source override from procedural node output
  const fillEnabled = sh.fillEnabled !== false;
  const fillColor = evaluateProperty(comp, layer, 'shape.fillColor', sh.fillColor, t) || '#ffffff';
  const strokeEnabled = Boolean(sh.strokeEnabled);
  const strokeColor = evaluateProperty(comp, layer, 'shape.strokeColor', sh.strokeColor, t) || '#ffffff';
  const strokeWidth = Number(evaluateProperty(comp, layer, 'shape.strokeWidth', sh.strokeWidth, t)) || 2;

  return {
    polys,
    bbox: computePolysBBox(polys),
    fillEnabled,
    fillColor,
    strokeEnabled,
    strokeColor,
    strokeWidth,
    hash,
  };
}

function evalLayerMasks(comp, layer, t) {
  const masks = layer.masks || [];
  const out = [];
  for (const m of masks) {
    if (m.enabled === false) continue;
    const pathVal = evaluateProperty(comp, layer, `mask.${m.id}.path`, m.path, t, { isShapePath: true });
    const feather = Number(evaluateProperty(comp, layer, `mask.${m.id}.feather`, m.feather, t)) || 0;
    const opacity = clamp(Number(evaluateProperty(comp, layer, `mask.${m.id}.opacity`, m.opacity, t)) ?? 100, 0, 100) / 100;
    const polys = flattenShapeData(pathVal, 0.8);
    if (polys.length > 0) {
      out.push({
        id: m.id,
        inverted: Boolean(m.inverted),
        feather,
        opacity,
        polys,
      });
    }
  }
  return out;
}

function evalLayerEffects(comp, layer, t) {
  const effects = layer.effects || [];
  const out = [];
  for (const eff of effects) {
    if (eff.enabled === false) continue;
    const params = {};
    for (const [k, pObj] of Object.entries(eff.params || {})) {
      params[k] = evaluateProperty(comp, layer, `effect.${eff.id}.${k}`, pObj, t);
    }
    out.push({ id: eff.id, type: eff.type, name: eff.name, params });
  }
  return out;
}

/**
 * Full evaluation of `comp` at time `t` within `project`.
 * Note: `options.skipParticles` can be passed when stepping particle sub-scenes to avoid recursion!
 */
export function evaluateCompAt(project, comp, t, options = {}) {
  const hierarchy = evaluateLayerHierarchy(comp, t);
  const compToWorld = makeCompToWorldMatrix(comp);

  // 1. Evaluate Spatial Fields
  const fieldsByLayerId = new Map();
  const activeFields = [];
  for (const layer of comp.layers || []) {
    if (layer.type !== 'field' || layer.visible === false) continue;
    const inP = layer.inPoint ?? 0, outP = layer.outPoint ?? comp.duration;
    if (t < inP || t > outP) continue;
    const h = hierarchy.get(layer.id);
    const f = layer.field || {};
    const evalField = {
      id: layer.id,
      name: layer.name,
      enabled: true,
      type: f.fieldType || 'falloff',
      directionMode: f.directionMode || 'radial',
      direction: f.direction || [0, 0, -1],
      blendMode: f.blendMode || 'add',
      strength: Number(evaluateProperty(comp, layer, 'field.strength', f.strength, t)) || 0,
      radius: Number(evaluateProperty(comp, layer, 'field.radius', f.radius, t)) || 200,
      frequency: Number(evaluateProperty(comp, layer, 'field.frequency', f.frequency, t)) || 0.015,
      speed: Number(f.speed) || 1.2,
      seed: Number(f.seed) || 42,
      axis: f.axis || [0, 0, 1],
      inwardPull: f.inwardPull ?? -0.25,
      bounded: f.bounded !== false,
      position: h.worldOrigin,
      compPos: h.compOrigin,
    };
    fieldsByLayerId.set(layer.id, evalField);
    activeFields.push(evalField);
  }

  // 2. Evaluate Text & Shape 2D Geometry (memoized with cycle protection)
  const geo2dCache = new Map();
  const geoResolving = new Set();

  const resolveLayerGeo2D = (layerId) => {
    if (geo2dCache.has(layerId)) return geo2dCache.get(layerId);
    if (geoResolving.has(layerId)) return { polys: [], hash: 'cycle' };
    const layer = (comp.layers || []).find((l) => l.id === layerId);
    if (!layer) return null;
    geoResolving.add(layerId);
    let res = null;
    if (layer.type === 'text') {
      res = evalTextLayerGeometry(comp, layer, t);
    } else if (layer.type === 'shape') {
      res = evalShapeLayerGeometry(comp, layer, t, resolveLayerGeo2D);
    }
    geoResolving.delete(layerId);
    if (res) geo2dCache.set(layerId, res);
    return res;
  };

  for (const layer of comp.layers || []) {
    if (layer.type === 'text' || layer.type === 'shape') {
      resolveLayerGeo2D(layer.id);
    }
  }

  // 3. Evaluate Procedural Node Graph
  const nodeContext = {
    getLayerGeo2D: resolveLayerGeo2D,
    getFieldByLayerId: (id) => fieldsByLayerId.get(id) || null,
    getCachedMesh: getCachedExtrudedMesh,
    setCachedMesh: setCachedExtrudedMesh,
    evalProp: (node, pObj) => evaluateProperty(comp, { id: node.id, name: node.title }, `node.${node.id}.val`, pObj, t),
    buildFallbackTextPolys: (txtStr, fontId, fontSize) => {
      const layout = buildTextGlyphUnits({ text: txtStr, fontId, fontSize, align: 'center' });
      const out = [];
      for (const u of layout.units) {
        for (const cmds of u.rawContours) {
          const pts = flattenFontCommands(cmds, u.baseX, u.lineY, u.scale, 0.9);
          if (pts.length >= 3) out.push({ closed: true, pts, opacity: 1 });
        }
      }
      return out;
    },
  };
  const nodeEval = evaluateNodeGraph(comp.nodeGraph || { nodes: [], edges: [] }, nodeContext, t);

  // If a shape layer binds to a node output, update its polys AND run its shape operators on top
  for (const layer of comp.layers || []) {
    if (layer.type === 'shape' && layer.shape?.sourceNodeOutputId) {
      const nodeGeo = nodeEval.outputsById.get(layer.shape.sourceNodeOutputId);
      if (nodeGeo?.polys) {
        let polys = nodeGeo.polys;
        let hash = nodeGeo.hash || 'node';
        for (const op of layer.shape.operators || []) {
          if (op.enabled === false) continue;
          if (op.type === 'trim') {
            const start = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.start`, op.start, t)) ?? 0;
            const end = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.end`, op.end, t)) ?? 100;
            const offset = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.offset`, op.offset, t)) ?? 0;
            polys = applyTrimPaths(polys, { start, end, offset, mode: op.mode || 'sequential' });
            hash += `:trim(${start.toFixed(1)},${end.toFixed(1)},${offset.toFixed(1)})`;
          } else if (op.type === 'repeater') {
            const copies = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.copies`, op.copies, t)) ?? 3;
            const offset = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.offset`, op.offset, t)) ?? 0;
            const pos = evaluateProperty(comp, layer, `shape.op.${op.id}.position`, op.position, t) || [40, 0];
            const rot = Number(evaluateProperty(comp, layer, `shape.op.${op.id}.rotation`, op.rotation, t)) ?? 0;
            const scale = evaluateProperty(comp, layer, `shape.op.${op.id}.scale`, op.scale, t) || [100, 100];
            polys = applyRepeater(polys, {
              copies,
              offset,
              position: pos,
              rotation: rot,
              scale,
              startOpacity: op.startOpacity ?? 100,
              endOpacity: op.endOpacity ?? 100,
            });
            hash += `:rep(${copies.toFixed(1)})`;
          } else if (op.type === 'boolean') {
            const targetGeo = op.targetLayerId && op.targetLayerId !== layer.id ? resolveLayerGeo2D(op.targetLayerId) : null;
            if (targetGeo) {
              polys = applyBoolean2D(polys, targetGeo.polys || [], op.mode || 'union');
              hash += `:bool(${op.mode})`;
            }
          }
        }
        const prev = geo2dCache.get(layer.id) || {};
        geo2dCache.set(layer.id, {
          ...prev,
          polys,
          bbox: computePolysBBox(polys),
          hash,
        });
      }
    }
  }

  // 4. Evaluate 3D Meshes (`mesh3d`)
  const mesh3dMap = new Map();
  for (const layer of comp.layers || []) {
    if (layer.type !== 'mesh3d') continue;
    const mCfg = layer.mesh3d || {};
    const h = hierarchy.get(layer.id);

    const depth = Math.max(0.5, Number(evaluateProperty(comp, layer, 'extrude.depth', mCfg.extrude?.depth, t)) ?? 60);
    const bevelWidth = Math.max(0, Number(evaluateProperty(comp, layer, 'extrude.bevelWidth', mCfg.extrude?.bevelWidth, t)) ?? 3);
    const bevelDepth = Math.max(0, Number(evaluateProperty(comp, layer, 'extrude.bevelDepth', mCfg.extrude?.bevelDepth, t)) ?? 4);
    const bendAngle = Number(evaluateProperty(comp, layer, 'extrude.bendAngle', mCfg.extrude?.bendAngle, t)) ?? 0;
    const twistAngle = Number(evaluateProperty(comp, layer, 'extrude.twistAngle', mCfg.extrude?.twistAngle, t)) ?? 0;

    let baseMesh = null;
    let sourcePolys = [];
    let sourceHash = 'empty';

    if (mCfg.sourceType === 'node' && mCfg.sourceNodeOutputId) {
      const nGeo = nodeEval.outputsById.get(mCfg.sourceNodeOutputId);
      if (nGeo?.kind === '3d' && nGeo.mesh) {
        baseMesh = {
          ...nGeo.mesh,
          positions: new Float32Array(nGeo.mesh.positions),
          restPositions: new Float32Array(nGeo.mesh.restPositions),
          normals: new Float32Array(nGeo.mesh.normals),
          bbox: { min: [...nGeo.mesh.bbox.min], max: [...nGeo.mesh.bbox.max] },
          restBBox: { min: [...nGeo.mesh.restBBox.min], max: [...nGeo.mesh.restBBox.max] },
        };
        sourcePolys = nGeo.polys || [];
        sourceHash = nGeo.hash || 'node3d';
      } else if (nGeo?.polys) {
        sourcePolys = nGeo.polys;
        sourceHash = nGeo.hash || 'node2d';
      }
    } else if ((mCfg.sourceType === 'layer' || mCfg.sourceLayerId) && mCfg.sourceLayerId) {
      const lGeo = resolveLayerGeo2D(mCfg.sourceLayerId);
      if (lGeo) {
        sourcePolys = lGeo.polys || [];
        sourceHash = lGeo.hash || mCfg.sourceLayerId;
      }
    } else if (mCfg.inlineShape) {
      sourcePolys = flattenShapeData(mCfg.inlineShape, 0.7);
      sourceHash = `inline:${layer.id}:${mCfg.inlineShapeHash || ''}`;
    }

    if (!baseMesh && sourcePolys.length > 0) {
      const mKey = `${sourceHash}:d=${depth.toFixed(2)}:bw=${bevelWidth.toFixed(2)}:bd=${bevelDepth.toFixed(2)}`;
      let cached = getCachedExtrudedMesh(mKey);
      if (!cached) {
        const tri2d = triangulatePolygons(sourcePolys, { maxEdgeLen: mCfg.maxEdgeLen ?? 28, refinePasses: 3 });
        cached = buildExtrudedMesh(tri2d, { depth, bevelWidth, bevelDepth, sideSegments: mCfg.sideSegments ?? 5 });
        setCachedExtrudedMesh(mKey, cached);
      }
      baseMesh = {
        ...cached,
        positions: new Float32Array(cached.positions),
        restPositions: new Float32Array(cached.restPositions),
        normals: new Float32Array(cached.normals),
        bbox: { min: [...cached.bbox.min], max: [...cached.bbox.max] },
        restBBox: { min: [...cached.restBBox.min], max: [...cached.restBBox.max] },
      };
    }

    // Evaluate Puppet Pins & Linked Spatial Fields
    const evalPins = (mCfg.pins || []).map((pin) => ({
      id: pin.id,
      name: pin.name,
      enabled: pin.enabled !== false,
      restPos: pin.restPos || [0, 0, 0],
      pos: evaluateProperty(comp, layer, `pin.${pin.id}.pos`, pin.pos, t) || pin.restPos || [0, 0, 0],
      rotation: Number(evaluateProperty(comp, layer, `pin.${pin.id}.rotation`, pin.rotation, t)) || 0,
      scale: Number(evaluateProperty(comp, layer, `pin.${pin.id}.scale`, pin.scale, t)) ?? 100,
      radius: Number(pin.radius) || 140,
    }));

    const linkedFieldIds = mCfg.fieldIds;
    const meshFields = [];
    for (const f of activeFields) {
      if (!linkedFieldIds || linkedFieldIds.includes(f.id)) {
        // Express field position in mesh local Y-up coords so deformMesh3D operates seamlessly in local space
        const localPos = mat4TransformPoint(h.invMeshWorldMat, f.position);
        meshFields.push({ ...f, position: localPos });
      }
    }

    if (baseMesh) {
      deformMesh3D(baseMesh, {
        bendAngle,
        bendAxis: mCfg.bendAxis || 'y',
        twistAngle,
        twistAxis: mCfg.twistAxis || 'y',
        pins: evalPins,
        fields: mCfg.receiveFields === false ? [] : meshFields,
        fieldStrength: Number(mCfg.fieldStrength ?? 1),
        time: t,
      });
    }

    const matCfg = mCfg.material || {};
    const material = {
      baseColor: hexToRgb01(evaluateProperty(comp, layer, 'material.baseColor', matCfg.baseColor, t) || '#8b95a5'),
      metallic: clamp(Number(evaluateProperty(comp, layer, 'material.metallic', matCfg.metallic, t)) ?? 0.85, 0, 1),
      roughness: clamp(Number(evaluateProperty(comp, layer, 'material.roughness', matCfg.roughness, t)) ?? 0.3, 0.04, 1),
      emissiveColor: hexToRgb01(evaluateProperty(comp, layer, 'material.emissiveColor', matCfg.emissiveColor, t) || '#ff5511'),
      emissiveIntensity: Math.max(0, Number(evaluateProperty(comp, layer, 'material.emissiveIntensity', matCfg.emissiveIntensity, t)) ?? 0),
      opacity: clamp(Number(evaluateProperty(comp, layer, 'material.opacity', matCfg.opacity, t)) ?? 1, 0, 1),
    };

    mesh3dMap.set(layer.id, {
      mesh: baseMesh,
      material,
      castShadows: mCfg.castShadows !== false,
      receiveShadows: mCfg.receiveShadows !== false,
      pins: evalPins,
      sourcePolys,
      hash: `${sourceHash}:${depth.toFixed(1)}:${bendAngle.toFixed(1)}:${twistAngle.toFixed(1)}`,
    });
  }

  // 5. Evaluate Active Camera & Lights
  let activeCam = null;
  const cameras = [];
  for (const layer of comp.layers || []) {
    if (layer.type !== 'camera') continue;
    const inP = layer.inPoint ?? 0, outP = layer.outPoint ?? comp.duration;
    const h = hierarchy.get(layer.id);
    const camCfg = layer.camera || {};
    const rawPos = evaluateProperty(comp, layer, 'camera.position', camCfg.position, t) || [comp.width * 0.5, comp.height * 0.5, -1380];
    const rawTarget = evaluateProperty(comp, layer, 'camera.target', camCfg.target, t) || [comp.width * 0.5, comp.height * 0.5, 0];
    const fov = clamp(Number(evaluateProperty(comp, layer, 'camera.fov', camCfg.fov, t)) || 42, 10, 120);
    const focusDistance = Math.max(50, Number(evaluateProperty(comp, layer, 'camera.focusDistance', camCfg.focusDistance, t)) || 1380);
    const aperture = clamp(Number(evaluateProperty(comp, layer, 'camera.aperture', camCfg.aperture, t)) || 0, 0, 40);

    // Apply parent transform if camera is parented!
    let worldPos = compPointToWorld(rawPos, comp);
    let worldTarget = compPointToWorld(rawTarget, comp);
    if (layer.parentId && hierarchy.has(layer.parentId)) {
      const pMat = hierarchy.get(layer.parentId).worldMat;
      worldPos = mat4TransformPoint(pMat, [rawPos[0], rawPos[1], rawPos[2] || 0]);
      worldTarget = mat4TransformPoint(pMat, [rawTarget[0], rawTarget[1], rawTarget[2] || 0]);
    }

    const viewMat = mat4LookAt(worldPos, worldTarget, [0, 1, 0]);
    const aspect = comp.width / Math.max(1, comp.height);
    const projMat = mat4Perspective(fov * DEG2RAD, aspect, 40, 12000);
    const vpMat = mat4Multiply(projMat, viewMat);
    const invVP = mat4Invert(vpMat);

    const camObj = {
      layer,
      pos: worldPos,
      target: worldTarget,
      fov,
      focusDistance,
      aperture,
      viewMat,
      projMat,
      vpMat,
      invVP,
    };
    cameras.push(camObj);
    if (layer.visible !== false && t >= inP && t <= outP && !activeCam) {
      activeCam = camObj;
    }
  }

  if (!activeCam) {
    // Default orthographic-like perspective camera matching exact 1px = 1 unit at Z=0
    const fov = 40;
    const dist = (comp.height * 0.5) / Math.tan((fov * DEG2RAD) * 0.5);
    const pos = [0, 0, dist];
    const target = [0, 0, 0];
    const viewMat = mat4LookAt(pos, target, [0, 1, 0]);
    const projMat = mat4Perspective(fov * DEG2RAD, comp.width / comp.height, 40, 12000);
    const vpMat = mat4Multiply(projMat, viewMat);
    activeCam = { layer: null, pos, target, fov, focusDistance: dist, aperture: 0, viewMat, projMat, vpMat, invVP: mat4Invert(vpMat) };
  }

  // Allow Viewport Orbit Preview Camera override
  if (options.orbitCameraOverride) {
    const ov = options.orbitCameraOverride;
    const viewMat = mat4LookAt(ov.pos, ov.target, [0, 1, 0]);
    const projMat = mat4Perspective((ov.fov ?? activeCam.fov) * DEG2RAD, comp.width / comp.height, 40, 15000);
    const vpMat = mat4Multiply(projMat, viewMat);
    activeCam = {
      ...activeCam,
      pos: ov.pos,
      target: ov.target,
      fov: ov.fov ?? activeCam.fov,
      viewMat,
      projMat,
      vpMat,
      invVP: mat4Invert(vpMat),
    };
  }

  // Lights
  const lights = [];
  for (const layer of comp.layers || []) {
    if (layer.type !== 'light' || layer.visible === false) continue;
    const inP = layer.inPoint ?? 0, outP = layer.outPoint ?? comp.duration;
    if (t < inP || t > outP) continue;
    const h = hierarchy.get(layer.id);
    const lCfg = layer.light || {};
    const color = hexToRgb01(evaluateProperty(comp, layer, 'light.color', lCfg.color, t) || '#ffffff');
    const intensity = Math.max(0, Number(evaluateProperty(comp, layer, 'light.intensity', lCfg.intensity, t)) ?? 1.5);
    const rawPos = evaluateProperty(comp, layer, 'light.position', lCfg.position, t) || [comp.width * 0.5, 200, -700];
    const rawTarget = evaluateProperty(comp, layer, 'light.target', lCfg.target, t) || [comp.width * 0.5, comp.height * 0.5, 0];

    let worldPos = compPointToWorld(rawPos, comp);
    let worldTarget = compPointToWorld(rawTarget, comp);
    if (layer.parentId && hierarchy.has(layer.parentId)) {
      const pMat = hierarchy.get(layer.parentId).worldMat;
      worldPos = mat4TransformPoint(pMat, [rawPos[0], rawPos[1], rawPos[2] || 0]);
      worldTarget = mat4TransformPoint(pMat, [rawTarget[0], rawTarget[1], rawTarget[2] || 0]);
    }
    lights.push({
      layer,
      lightType: lCfg.lightType || 'point',
      color,
      intensity,
      pos: worldPos,
      target: worldTarget,
      castShadows: lCfg.castShadows !== false,
    });
  }

  // 6. Evaluate Particles (skipped inside recursive sub-scene sampling!)
  const particleResults = new Map();
  if (!options.skipParticles) {
    const particleLayers = (comp.layers || []).filter((l) => l.type === 'particle' && l.visible !== false);
    if (particleLayers.length > 0) {
      // Structural signature (MUST NOT depend on current time `t` so checkpoints remain valid across frames & motion blur!)
      const structSig = JSON.stringify({
        layers: (comp.layers || [])
          .filter((l) => ['text', 'shape', 'mesh3d', 'field'].includes(l.type))
          .map((l) => ({
            id: l.id,
            vis: l.visible,
            inP: l.inPoint,
            outP: l.outPoint,
            pid: l.parentId,
            tr: l.transform,
            txt: l.text,
            shp: l.shape,
            m3d: l.mesh3d,
            fld: l.field,
          })),
        graph: comp.nodeGraph,
      });

      if (globalSubSceneCache.structSig !== structSig) {
        globalSubSceneCache.structSig = structSig;
        globalSubSceneCache.ticks.clear();
      }

      const getSubEval = (st) => {
        const key = Math.round(st * 60);
        if (globalSubSceneCache.ticks.has(key)) return globalSubSceneCache.ticks.get(key);
        const sub = evaluateCompAt(project, comp, key / 60, { skipParticles: true });
        const prevSub = key > 0
          ? (globalSubSceneCache.ticks.get(key - 1)?.ev || evaluateCompAt(project, comp, (key - 1) / 60, { skipParticles: true }))
          : sub;
        // Precompute colliders & surface samplers once per 60Hz tick!
        const colliders = [];
        for (const [lid, mInfo] of sub.mesh3dMap.entries()) {
          if (!mInfo.mesh) continue;
          const curMat = sub.hierarchy.get(lid)?.meshWorldMat;
          const prevMat = prevSub.hierarchy.get(lid)?.meshWorldMat;
          const grid = buildMeshCollider(mInfo.mesh, curMat, prevMat, 60);
          if (grid) colliders.push({ layerId: lid, grid });
        }
        const entry = { ev: sub, colliders, samplers: new Map() };
        if (globalSubSceneCache.ticks.size > 1200) {
          globalSubSceneCache.ticks.clear();
        }
        globalSubSceneCache.ticks.set(key, entry);
        return entry;
      };

      const simEnv = (stepTime, prevTime) => {
        const curPack = getSubEval(stepTime);
        const prevPack = getSubEval(Math.max(0, prevTime));
        const curEv = curPack.ev;
        const prevEv = prevPack.ev;
        return {
          fields: curEv.activeFields,
          colliders: curPack.colliders,
          evalEmitterRate: (em, st) => {
            const pLayer = (comp.layers || []).find((l) => l.id === em.layerSelfId || l.particles?.emitters?.some((x) => x.id === em.id));
            if (em.rateProp) {
              return Number(evaluateProperty(comp, pLayer, `emitter.${em.id}.rate`, em.rateProp, st)) || 0;
            }
            return em.rate ?? 0;
          },
          getEmitterSource: (em, st) => {
            const pack = getSubEval(st);
            const prevPack2 = getSubEval(Math.max(0, st - 1 / 60));
            const ev = pack.ev;
            const pev = prevPack2.ev;
            let worldMat = ev.compToWorld;
            let prevWorldMat = pev.compToWorld;
            let polys = [];
            let mesh = null;
            let sampler = null;

            if (em.sourceLayerId) {
              const lh = ev.hierarchy.get(em.sourceLayerId);
              const plh = pev.hierarchy.get(em.sourceLayerId);
              if (em.sourceType === 'surface' && ev.mesh3dMap.has(em.sourceLayerId)) {
                mesh = ev.mesh3dMap.get(em.sourceLayerId).mesh;
                worldMat = lh?.meshWorldMat || worldMat;
                prevWorldMat = plh?.meshWorldMat || prevWorldMat;
                if (mesh) {
                  sampler = pack.samplers.get(em.sourceLayerId);
                  if (!sampler) {
                    sampler = buildSurfaceSampler(mesh);
                    pack.samplers.set(em.sourceLayerId, sampler);
                  }
                }
              } else {
                worldMat = lh?.worldMat || worldMat;
                prevWorldMat = plh?.worldMat || prevWorldMat;
                polys = ev.geo2dCache.get(em.sourceLayerId)?.polys || [];
              }
            } else if (em.sourceNodeOutputId && ev.nodeEval.outputsById.has(em.sourceNodeOutputId)) {
              const ng = ev.nodeEval.outputsById.get(em.sourceNodeOutputId);
              if (ng.mesh) {
                mesh = ng.mesh;
                sampler = pack.samplers.get(em.sourceNodeOutputId);
                if (!sampler) {
                  sampler = buildSurfaceSampler(mesh);
                  pack.samplers.set(em.sourceNodeOutputId, sampler);
                }
              }
              polys = ng.polys || [];
            } else if (em.layerSelfId && ev.hierarchy.has(em.layerSelfId)) {
              worldMat = ev.hierarchy.get(em.layerSelfId).worldMat;
              prevWorldMat = pev.hierarchy.get(em.layerSelfId)?.worldMat || worldMat;
            }
            return { worldMat, prevWorldMat, polys, mesh, sampler };
          },
        };
      };

      for (const pl of particleLayers) {
        const emSelf = (pl.particles?.emitters || []).map((e) => ({ ...e, layerSelfId: pl.id }));
        const patchedLayer = { ...pl, particles: { ...pl.particles, emitters: emSelf } };
        const pSig = JSON.stringify({
          p: pl.particles,
          inP: pl.inPoint,
          outP: pl.outPoint,
          posKeys: pl.transform?.position?.keyframes?.length || 0,
          structSig,
        });
        particleResults.set(pl.id, simulateParticlesAt(patchedLayer, comp, simEnv, t, pSig));
      }
    }
  }

  // 7. Collect Masks, Effects, and Precomp times
  const layerExtras = new Map();
  for (const layer of comp.layers || []) {
    const masks = evalLayerMasks(comp, layer, t);
    const effects = evalLayerEffects(comp, layer, t);
    let precompTime = null;
    if (layer.type === 'precomp') {
      const startTime = layer.precomp?.startTime ?? 0;
      if (layer.precomp?.timeRemap?.animated || layer.precomp?.timeRemap?.expression?.enabled) {
        precompTime = Number(evaluateProperty(comp, layer, 'precomp.timeRemap', layer.precomp.timeRemap, t)) ?? 0;
      } else {
        precompTime = t - (layer.inPoint ?? 0) + startTime;
      }
    }
    layerExtras.set(layer.id, { masks, effects, precompTime });
  }

  return {
    comp,
    time: t,
    compToWorld,
    hierarchy,
    activeFields,
    fieldsByLayerId,
    geo2dCache,
    nodeEval,
    mesh3dMap,
    activeCam,
    cameras,
    lights,
    particleResults,
    layerExtras,
    projectPoint: (worldPt) => projectWorldToComp(activeCam.vpMat, worldPt, comp.width, comp.height),
  };
}
