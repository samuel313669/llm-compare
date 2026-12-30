/**
 * Procedural Node Graph Engine:
 * - Typed ports: scalar, vec3, color, geometry, field
 * - Supports create, connect, disconnect, branch, duplicate, and Group Node encapsulation
 * - Evaluates 2D contours, 3D extruded solids, field deformations, and point scatters
 */

import { clamp, lerp } from './math.js';
import {
  applyBoolean2D,
  applyRepeater,
  applyTrimPaths,
  computePolysBBox,
  flattenShapeData,
  parametricEllipseToShapeData,
  parametricRectToShapeData,
  parametricStarToShapeData,
  triangulatePolygons,
} from './geometry2d.js';
import { buildExtrudedMesh, buildSurfaceSampler, deformMesh3D, samplePointOnMeshSurface } from './mesh3d.js';
import { hashUint, mulberry32 } from './math.js';

export const PORT_TYPES = {
  scalar: { label: '标量', color: '#4da6ff' },
  vec3: { label: '向量', color: '#52d681' },
  color: { label: '颜色', color: '#f472b6' },
  geometry: { label: '几何', color: '#f59e0b' },
  field: { label: '空间场', color: '#a855f7' },
};

export const NODE_DEFS = {
  sourceText: {
    title: '文字字形源',
    category: '输入源',
    inputs: [],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaults: { layerId: '', fallbackText: '锻', fontId: 'serif-cjk', fontSize: 340 },
  },
  sourceShape: {
    title: '几何形状源',
    category: '输入源',
    inputs: [],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaults: { layerId: '', primitive: 'rect', width: 240, height: 240, roundness: 16, points: 5 },
  },
  paramValue: {
    title: '动画参数 / 时间',
    category: '输入源',
    inputs: [],
    outputs: [
      { id: 'val', label: '标量值', type: 'scalar' },
      { id: 'time', label: '当前时间', type: 'scalar' },
    ],
    defaults: { base: 1, amp: 0, freq: 1, phase: 0 },
  },
  fieldSource: {
    title: '空间场节点',
    category: '空间场',
    inputs: [{ id: 'strength', label: '强度', type: 'scalar' }],
    outputs: [{ id: 'field', label: '空间场', type: 'field' }],
    defaults: { layerId: '', fieldType: 'noise', strength: 18, radius: 240, frequency: 0.015, speed: 1.4, position: [0, 0, 0] },
  },
  trimGeo: {
    title: '修剪路径',
    category: '二维操作',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'start', label: '起点 %', type: 'scalar' },
      { id: 'end', label: '终点 %', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '输出几何', type: 'geometry' }],
    defaults: { start: 0, end: 100, offset: 0, mode: 'sequential' },
  },
  repeaterGeo: {
    title: '重复器阵列',
    category: '二维操作',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'copies', label: '副本数', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '输出几何', type: 'geometry' }],
    defaults: { copies: 3, offset: 0, posX: 48, posY: 0, rotation: 0, scale: 95 },
  },
  booleanGeo: {
    title: '二维布尔运算',
    category: '二维操作',
    inputs: [
      { id: 'geoA', label: '几何 A', type: 'geometry' },
      { id: 'geoB', label: '几何 B', type: 'geometry' },
    ],
    outputs: [{ id: 'geo', label: '结果几何', type: 'geometry' }],
    defaults: { op: 'subtract' },
  },
  transformGeo: {
    title: '几何变换',
    category: '几何处理',
    inputs: [{ id: 'geo', label: '输入几何', type: 'geometry' }],
    outputs: [{ id: 'geo', label: '输出几何', type: 'geometry' }],
    defaults: { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, scale: 100 },
  },
  extrude3D: {
    title: '三维实体挤出',
    category: '三维生成',
    inputs: [
      { id: 'geo', label: '轮廓几何', type: 'geometry' },
      { id: 'depth', label: '挤出深度', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '三维实体', type: 'geometry' }],
    defaults: { depth: 72, bevelWidth: 3.5, bevelDepth: 4.5, maxEdgeLen: 26, sideSegments: 4 },
  },
  deformGeo: {
    title: '空间场与弯曲变形',
    category: '三维变形',
    inputs: [
      { id: 'geo', label: '三维实体', type: 'geometry' },
      { id: 'field', label: '空间场', type: 'field' },
      { id: 'bend', label: '弯曲角', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '变形实体', type: 'geometry' }],
    defaults: { bendAngle: 0, twistAngle: 0, fieldStrength: 1.0 },
  },
  scatterPoints: {
    title: '表面点散射',
    category: '几何采样',
    inputs: [
      { id: 'geo', label: '目标几何', type: 'geometry' },
      { id: 'count', label: '点数', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '点云几何', type: 'geometry' }],
    defaults: { count: 48, seed: 7 },
  },
  outputGeo: {
    title: '输出到图层',
    category: '输出',
    inputs: [{ id: 'geo', label: '最终几何', type: 'geometry' }],
    outputs: [],
    defaults: { outputId: 'node_out_1', label: '主几何输出' },
  },
  group: {
    title: '封装节点组',
    category: '节点组',
    inputs: [{ id: 'in0', label: '几何输入', type: 'geometry' }],
    outputs: [{ id: 'out0', label: '几何输出', type: 'geometry' }],
    defaults: { label: '自定义节点组', subgraph: null },
  },
};

export function createNode(type, x = 100, y = 100, overrides = {}) {
  const def = NODE_DEFS[type];
  if (!def) throw new Error(`Unknown node type: ${type}`);
  return {
    id: overrides.id || `nd_${Math.random().toString(36).slice(2, 9)}`,
    type,
    x,
    y,
    title: overrides.title || def.title,
    params: { ...structuredClone(def.defaults), ...(overrides.params || {}) },
    inputs: structuredClone(overrides.inputs || def.inputs),
    outputs: structuredClone(overrides.outputs || def.outputs),
  };
}

function transformPolys2D(polys, tx, ty, rzDeg, scalePct) {
  const s = (scalePct ?? 100) / 100;
  const r = (rzDeg || 0) * (Math.PI / 180);
  const c = Math.cos(r), sn = Math.sin(r);
  return polys.map((p) => ({
    ...p,
    pts: p.pts.map(([x, y]) => {
      const xs = x * s, ys = y * s;
      return [xs * c - ys * sn + tx, xs * sn + ys * c + ty];
    }),
  }));
}

function cloneMesh(m) {
  return {
    positions: new Float32Array(m.positions),
    restPositions: new Float32Array(m.restPositions),
    normals: new Float32Array(m.normals),
    uvs: new Float32Array(m.uvs),
    indices: new Uint32Array(m.indices),
    creaseGroup: new Uint8Array(m.creaseGroup),
    bbox: { min: [...m.bbox.min], max: [...m.bbox.max] },
    restBBox: { min: [...m.restBBox.min], max: [...m.restBBox.max] },
  };
}

function describeValueSummary(type, val) {
  if (val === undefined || val === null) return '未连接 / 空';
  if (type === 'scalar') return typeof val === 'number' ? val.toFixed(2) : String(val);
  if (type === 'field') {
    const arr = Array.isArray(val) ? val : [val];
    return `${arr.length} 个场 (${arr.map((f) => `${f.type}:${Math.round(f.strength || 0)}`).join(', ')})`;
  }
  if (type === 'geometry') {
    if (val.kind === '3d' && val.mesh) {
      return `3D网格 · ${val.mesh.positions.length / 3} 顶点 / ${val.mesh.indices.length / 3} 三角面`;
    }
    if (val.kind === 'points') {
      return `点云 · ${(val.points || []).length} 点`;
    }
    const polys = val.polys || [];
    const pts = polys.reduce((s, p) => s + p.pts.length, 0);
    return `2D轮廓 · ${polys.length} 环 / ${pts} 顶点`;
  }
  return String(val);
}

/**
 * Evaluates a Procedural Node Graph at time `t` using live comp context (`getLayerData(layerId)`).
 * Returns { outputsById, nodeResults, evalOrder, error }.
 */
export function evaluateNodeGraph(graph, context, time) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // Build adjacency & check cycles via Kahn's topological sort
  const inDegree = new Map();
  const adj = new Map();
  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (nodeMap.has(e.fromNode) && nodeMap.has(e.toNode)) {
      adj.get(e.fromNode).push(e);
      inDegree.set(e.toNode, (inDegree.get(e.toNode) || 0) + 1);
    }
  }

  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const order = [];
  while (queue.length > 0) {
    const id = queue.shift();
    order.push(id);
    for (const e of adj.get(id)) {
      const next = inDegree.get(e.toNode) - 1;
      inDegree.set(e.toNode, next);
      if (next === 0) queue.push(e.toNode);
    }
  }

  const hasCycle = order.length < nodes.length;
  const nodeResults = new Map();
  const outputsById = new Map();

  // Incoming lookup helper
  const getInput = (nodeId, portId) => {
    const edge = edges.find((e) => e.toNode === nodeId && e.toPort === portId);
    if (!edge) return undefined;
    const src = nodeResults.get(edge.fromNode);
    return src?.outputs?.[edge.fromPort];
  };

  for (const id of order) {
    const node = nodeMap.get(id);
    const out = {};
    const p = node.params || {};

    try {
      if (node.type === 'sourceText') {
        const layerData = p.layerId ? context.getLayerGeo2D(p.layerId) : null;
        if (layerData) {
          out.geo = { kind: '2d', polys: layerData.polys || [], hash: layerData.hash };
        } else {
          const fallback = context.buildFallbackTextPolys(p.fallbackText || '锻', p.fontId || 'serif-cjk', p.fontSize || 320);
          out.geo = { kind: '2d', polys: fallback, hash: `fb:${p.fallbackText}:${p.fontId}:${p.fontSize}` };
        }
      } else if (node.type === 'sourceShape') {
        const layerData = p.layerId ? context.getLayerGeo2D(p.layerId) : null;
        if (layerData) {
          out.geo = { kind: '2d', polys: layerData.polys || [], hash: layerData.hash };
        } else {
          let shapeData;
          if (p.primitive === 'ellipse') shapeData = parametricEllipseToShapeData({ rx: (p.width || 200) * 0.5, ry: (p.height || 200) * 0.5 });
          else if (p.primitive === 'star') shapeData = parametricStarToShapeData({ points: p.points || 5, outerR: (p.width || 240) * 0.5, innerR: (p.width || 240) * 0.24 });
          else shapeData = parametricRectToShapeData({ width: p.width || 240, height: p.height || 240, roundness: p.roundness || 12 });
          out.geo = { kind: '2d', polys: flattenShapeData(shapeData), hash: JSON.stringify(p) };
        }
      } else if (node.type === 'paramValue') {
        if (p.valueProp && context.evalProp) {
          out.val = Number(context.evalProp(node, p.valueProp)) || 0;
        } else {
          const base = Number(p.base) || 0;
          const amp = Number(p.amp) || 0;
          const freq = Number(p.freq) || 1;
          const phase = Number(p.phase) || 0;
          out.val = base + amp * Math.sin(time * freq * Math.PI * 2 + phase);
        }
        out.time = time;
      } else if (node.type === 'fieldSource') {
        if (p.layerId) {
          const lf = context.getFieldByLayerId(p.layerId);
          out.field = lf ? [lf] : [];
        } else {
          const stIn = getInput(id, 'strength');
          out.field = [{
            enabled: true,
            type: p.fieldType || 'noise',
            strength: stIn !== undefined ? Number(stIn) : (p.strength ?? 15),
            radius: p.radius ?? 240,
            frequency: p.frequency ?? 0.015,
            speed: p.speed ?? 1.2,
            position: p.position || [0, 0, 0],
            blendMode: 'add',
          }];
        }
      } else if (node.type === 'trimGeo') {
        const geo = getInput(id, 'geo');
        const st = getInput(id, 'start');
        const en = getInput(id, 'end');
        const polys = geo?.polys || [];
        const trimmed = applyTrimPaths(polys, {
          start: st !== undefined ? Number(st) : (p.start ?? 0),
          end: en !== undefined ? Number(en) : (p.end ?? 100),
          offset: p.offset ?? 0,
          mode: p.mode || 'sequential',
        });
        out.geo = { kind: '2d', polys: trimmed, hash: `${geo?.hash || ''}:trim:${st}:${en}:${p.start}:${p.end}:${p.offset}` };
      } else if (node.type === 'repeaterGeo') {
        const geo = getInput(id, 'geo');
        const cp = getInput(id, 'copies');
        const copies = cp !== undefined ? Number(cp) : (p.copies ?? 3);
        const polys = applyRepeater(geo?.polys || [], {
          copies,
          offset: p.offset ?? 0,
          position: [p.posX ?? 48, p.posY ?? 0],
          rotation: p.rotation ?? 0,
          scale: [p.scale ?? 95, p.scale ?? 95],
        });
        out.geo = { kind: '2d', polys, hash: `${geo?.hash || ''}:rep:${copies}:${p.posX}:${p.rotation}` };
      } else if (node.type === 'booleanGeo') {
        const geoA = getInput(id, 'geoA');
        const geoB = getInput(id, 'geoB');
        const polys = applyBoolean2D(geoA?.polys || [], geoB?.polys || [], p.op || 'subtract');
        out.geo = { kind: '2d', polys, hash: `${geoA?.hash || ''}:${p.op}:${geoB?.hash || ''}` };
      } else if (node.type === 'transformGeo') {
        const geo = getInput(id, 'geo');
        if (geo?.kind === '3d' && geo.mesh) {
          const m = cloneMesh(geo.mesh);
          const s = (p.scale ?? 100) / 100;
          const pos = m.positions;
          for (let i = 0; i < pos.length; i += 3) {
            pos[i] = pos[i] * s + (p.tx || 0);
            pos[i + 1] = pos[i + 1] * s - (p.ty || 0);
            pos[i + 2] = pos[i + 2] * s + (p.tz || 0);
          }
          out.geo = { kind: '3d', mesh: m, polys: geo.polys, hash: `${geo.hash}:xf3:${p.tx}:${p.ty}:${p.scale}` };
        } else {
          const polys = transformPolys2D(geo?.polys || [], p.tx || 0, p.ty || 0, p.rz || 0, p.scale ?? 100);
          out.geo = { kind: '2d', polys, hash: `${geo?.hash || ''}:xf2:${p.tx}:${p.ty}:${p.rz}:${p.scale}` };
        }
      } else if (node.type === 'extrude3D') {
        const geo = getInput(id, 'geo');
        const dIn = getInput(id, 'depth');
        const depth = Math.max(0.5, dIn !== undefined ? Number(dIn) : (p.depth ?? 70));
        const polys = geo?.polys || [];
        const bevelW = p.bevelWidth ?? 3.5;
        const bevelD = p.bevelDepth ?? 4.5;
        const cacheKey = `${geo?.hash || 'empty'}:ext:${depth.toFixed(2)}:${bevelW}:${bevelD}:${p.maxEdgeLen || 26}`;
        let mesh = context.getCachedMesh(cacheKey);
        if (!mesh) {
          const tri2d = triangulatePolygons(polys, { maxEdgeLen: p.maxEdgeLen ?? 26, refinePasses: 3 });
          mesh = buildExtrudedMesh(tri2d, {
            depth,
            bevelWidth: bevelW,
            bevelDepth: bevelD,
            sideSegments: p.sideSegments ?? 4,
          });
          context.setCachedMesh(cacheKey, mesh);
        }
        out.geo = { kind: '3d', mesh: cloneMesh(mesh), polys, hash: cacheKey };
      } else if (node.type === 'deformGeo') {
        const geo = getInput(id, 'geo');
        const fld = getInput(id, 'field');
        const bIn = getInput(id, 'bend');
        if (geo?.kind === '3d' && geo.mesh) {
          const m = cloneMesh(geo.mesh);
          deformMesh3D(m, {
            bendAngle: bIn !== undefined ? Number(bIn) : (p.bendAngle || 0),
            twistAngle: p.twistAngle || 0,
            fields: Array.isArray(fld) ? fld : (fld ? [fld] : []),
            fieldStrength: p.fieldStrength ?? 1.0,
            time,
          });
          out.geo = { kind: '3d', mesh: m, polys: geo.polys, hash: `${geo.hash}:def:${time.toFixed(3)}` };
        } else {
          out.geo = geo || { kind: '2d', polys: [] };
        }
      } else if (node.type === 'scatterPoints') {
        const geo = getInput(id, 'geo');
        const cIn = getInput(id, 'count');
        const count = clamp(Math.round(cIn !== undefined ? Number(cIn) : (p.count ?? 48)), 1, 2000);
        const rng = mulberry32(hashUint(p.seed ?? 7));
        const points = [];
        if (geo?.kind === '3d' && geo.mesh && geo.mesh.indices.length > 0) {
          const sampler = buildSurfaceSampler(geo.mesh);
          for (let i = 0; i < count; i++) {
            points.push(samplePointOnMeshSurface(geo.mesh, sampler, rng(), rng(), rng()));
          }
        } else {
          const polys = geo?.polys || [];
          const flat = polys.flatMap((pl) => pl.pts);
          for (let i = 0; i < count && flat.length > 0; i++) {
            const pt = flat[Math.floor(rng() * flat.length)];
            points.push({ pos: [pt[0], -pt[1], 0], normal: [0, 0, 1] });
          }
        }
        out.geo = { kind: 'points', points, polys: geo?.polys || [], hash: `${geo?.hash || ''}:sc:${count}` };
      } else if (node.type === 'group') {
        if (p.subgraph) {
          const subRes = evaluateNodeGraph(p.subgraph, {
            ...context,
            groupInputs: { in0: getInput(id, 'in0') },
          }, time);
          const firstOut = subRes.outputsById.values().next().value;
          out.out0 = firstOut || getInput(id, 'in0') || { kind: '2d', polys: [] };
        } else {
          out.out0 = getInput(id, 'in0') || { kind: '2d', polys: [] };
        }
      } else if (node.type === 'outputGeo') {
        const geo = getInput(id, 'geo') || context.groupInputs?.in0 || { kind: '2d', polys: [] };
        out.geo = geo;
        if (p.outputId) outputsById.set(p.outputId, geo);
      }
    } catch (err) {
      nodeResults.set(id, { outputs: out, error: err.message, summary: `错误: ${err.message}` });
      continue;
    }

    const summaries = {};
    for (const oDef of node.outputs || []) {
      summaries[oDef.id] = describeValueSummary(oDef.type, out[oDef.id]);
    }
    if (node.type === 'outputGeo') {
      summaries.in = describeValueSummary('geometry', out.geo);
    }
    nodeResults.set(id, { outputs: out, error: null, summaries });
  }

  return {
    outputsById,
    nodeResults,
    evalOrder: order,
    error: hasCycle ? '节点图中存在循环连线，已跳过环路节点' : null,
  };
}

/**
 * Encapsulates a selected set of nodes into a single Group Node inside `graph`,
 * preserving external incoming/outgoing connections cleanly!
 */
export function encapsulateNodesIntoGroup(graph, selectedNodeIds, title = '封装节点组') {
  const selSet = new Set(selectedNodeIds);
  if (selSet.size < 2) return null;

  const innerNodes = graph.nodes.filter((n) => selSet.has(n.id)).map((n) => structuredClone(n));
  const outerNodes = graph.nodes.filter((n) => !selSet.has(n.id));
  const innerEdges = [];
  const nextEdges = [];

  const avgX = innerNodes.reduce((s, n) => s + n.x, 0) / innerNodes.length;
  const avgY = innerNodes.reduce((s, n) => s + n.y, 0) / innerNodes.length;
  const groupNode = createNode('group', avgX, avgY, { title });

  const inBridge = createNode('outputGeo', avgX - 200, avgY, { title: '组输入代理', params: { outputId: '__group_in__' } });
  const outBridge = createNode('outputGeo', avgX + 200, avgY, { title: '组输出代理', params: { outputId: 'out0' } });

  let firstInTarget = null;
  let lastOutSource = null;

  for (const e of graph.edges) {
    const fIn = selSet.has(e.fromNode);
    const tIn = selSet.has(e.toNode);
    if (fIn && tIn) {
      innerEdges.push(structuredClone(e));
    } else if (!fIn && tIn) {
      if (!firstInTarget) {
        firstInTarget = e;
        nextEdges.push({ id: e.id, fromNode: e.fromNode, fromPort: e.fromPort, toNode: groupNode.id, toPort: 'in0' });
      }
    } else if (fIn && !tIn) {
      lastOutSource = e;
      nextEdges.push({ id: e.id, fromNode: groupNode.id, fromPort: 'out0', toNode: e.toNode, toPort: e.toPort });
    } else {
      nextEdges.push(e);
    }
  }

  // Connect sub-output inside group
  const tailNode = lastOutSource
    ? innerNodes.find((n) => n.id === lastOutSource.fromNode)
    : innerNodes[innerNodes.length - 1];
  if (tailNode && tailNode.outputs?.length) {
    innerEdges.push({
      id: `ed_${Math.random().toString(36).slice(2, 8)}`,
      fromNode: tailNode.id,
      fromPort: lastOutSource ? lastOutSource.fromPort : tailNode.outputs[0].id,
      toNode: outBridge.id,
      toPort: 'geo',
    });
  }

  groupNode.params.subgraph = {
    nodes: [...innerNodes, outBridge],
    edges: innerEdges,
  };

  graph.nodes = [...outerNodes, groupNode];
  graph.edges = nextEdges;
  return groupNode;
}
