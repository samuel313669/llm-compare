// Procedural Node Graph Engine (Typed Ports: scalar, vector, color, geometry, field)
// Supports multi-consumer branching (1 geometry -> display, deform, emitter, collider),
// live connection/output inspection, node duplication, and Group Node encapsulation/ungrouping.

import { clamp, lerp, vec3Add } from '../math/vecMat.js';
import {
  createRectContour,
  createEllipseContour,
  applyTrimPaths,
  applyRepeater,
  booleanCombineContours,
  polygonSignedArea
} from '../geometry/vector2d.js';
import { layoutTextGlyphs } from '../geometry/glyphs.js';
import {
  buildExtrudedSolidMesh,
  deformMesh3DInPlace,
  buildAnvilMesh,
  buildForgeHammerMesh,
  buildPlaneMesh3D,
  cloneMesh3D
} from '../geometry/extrude3d.js';

export const PORT_TYPES = {
  scalar: { label: '标量', color: '#38bdf8' },
  vector: { label: '向量', color: '#34d399' },
  color: { label: '颜色', color: '#fbbf24' },
  geometry: { label: '几何', color: '#fb7185' },
  field: { label: '空间场', color: '#a78bfa' }
};

let _nodeUid = 100;
export function nextNodeId(prefix = 'node') {
  return `${prefix}_${_nodeUid++}`;
}

export const NODE_DEFS = {
  text_glyph: {
    title: '文字转几何',
    category: '输入源',
    inputs: [
      { id: 'fontSize', label: '字号', type: 'scalar' },
      { id: 'strokePhase', label: '成块过渡', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '轮廓几何', type: 'geometry' },
      { id: 'solidGeo', label: '闭合实体轮廓', type: 'geometry' }
    ],
    defaultParams: {
      sourceLayerId: '',
      text: '锻',
      fontFamily: 'forge-stroke',
      fontSize: 220,
      strokePhase: 1
    }
  },
  shape_source: {
    title: '基础形状源',
    category: '输入源',
    inputs: [
      { id: 'size', label: '尺寸', type: 'vector' },
      { id: 'roundness', label: '圆角', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '几何', type: 'geometry' }
    ],
    defaultParams: {
      shapeKind: 'rect', // 'rect' | 'ellipse' | 'layer'
      sourceLayerId: '',
      width: 180,
      height: 180,
      roundness: 12
    }
  },
  primitive_3d: {
    title: '三维基础网格',
    category: '输入源',
    inputs: [
      { id: 'scale', label: '缩放', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '三维几何', type: 'geometry' }
    ],
    defaultParams: {
      kind: 'anvil', // 'anvil' | 'hammer' | 'plane'
      scale: 1.0
    }
  },
  trim_geo: {
    title: '修剪路径/笔画',
    category: '几何处理',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'start', label: '起点%', type: 'scalar' },
      { id: 'end', label: '终点%', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '修剪几何', type: 'geometry' }
    ],
    defaultParams: {
      start: 0,
      end: 100,
      offset: 0,
      mode: 'individual'
    }
  },
  boolean_geo: {
    title: '几何布尔运算',
    category: '几何处理',
    inputs: [
      { id: 'geoA', label: '主几何 A', type: 'geometry' },
      { id: 'geoB', label: '副几何 B', type: 'geometry' }
    ],
    outputs: [
      { id: 'geo', label: '布尔结果', type: 'geometry' }
    ],
    defaultParams: {
      op: 'union' // 'union' | 'subtract' | 'intersect'
    }
  },
  distribute_geo: {
    title: '几何分布/阵列',
    category: '几何处理',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'copies', label: '数量', type: 'scalar' },
      { id: 'stepPos', label: '步进位移', type: 'vector' }
    ],
    outputs: [
      { id: 'geo', label: '分布几何', type: 'geometry' }
    ],
    defaultParams: {
      copies: 3,
      stepX: 70,
      stepY: 0,
      stepRot: 0,
      stepScale: 100
    }
  },
  transform_geo: {
    title: '几何空间变换',
    category: '几何处理',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'translate', label: '位移', type: 'vector' },
      { id: 'scale', label: '缩放%', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '变换几何', type: 'geometry' }
    ],
    defaultParams: {
      tx: 0,
      ty: 0,
      tz: 0,
      scale: 100
    }
  },
  extrude_3d: {
    title: '三维挤出与倒角',
    category: '三维生成',
    inputs: [
      { id: 'geo', label: '轮廓几何', type: 'geometry' },
      { id: 'depth', label: '挤出深度', type: 'scalar' },
      { id: 'bevel', label: '倒角尺寸', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '三维实体', type: 'geometry' }
    ],
    defaultParams: {
      depth: 54,
      bevel: 5.5,
      bevelSegments: 2
    }
  },
  field_source: {
    title: '空间力场/变形场',
    category: '空间场',
    inputs: [
      { id: 'center', label: '场中心', type: 'vector' },
      { id: 'radius', label: '作用半径', type: 'scalar' },
      { id: 'strength', label: '场强度', type: 'scalar' }
    ],
    outputs: [
      { id: 'field', label: '空间场', type: 'field' }
    ],
    defaultParams: {
      fieldType: 'impact', // 'impact' | 'radial' | 'noise' | 'vortex'
      cx: 0,
      cy: 0,
      cz: -26,
      radius: 115,
      strength: 0,
      frequency: 0.015,
      axisX: 0,
      axisY: 0,
      axisZ: 1,
      sourceLayerId: ''
    }
  },
  field_blend: {
    title: '空间场混合器',
    category: '空间场',
    inputs: [
      { id: 'fieldA', label: '空间场 A', type: 'field' },
      { id: 'fieldB', label: '空间场 B', type: 'field' },
      { id: 'mix', label: 'B 混合权重', type: 'scalar' }
    ],
    outputs: [
      { id: 'field', label: '混合空间场', type: 'field' }
    ],
    defaultParams: {
      blendMode: 'add',
      mix: 1.0
    }
  },
  deform_geo: {
    title: '场与弯曲扭转变形',
    category: '三维生成',
    inputs: [
      { id: 'geo', label: '输入实体', type: 'geometry' },
      { id: 'field', label: '空间变形场', type: 'field' },
      { id: 'bend', label: '弯曲角', type: 'scalar' },
      { id: 'twist', label: '扭转角', type: 'scalar' }
    ],
    outputs: [
      { id: 'geo', label: '变形后几何', type: 'geometry' },
      { id: 'field', label: '透传空间场', type: 'field' }
    ],
    defaultParams: {
      bend: 0,
      twist: 0,
      bendAxis: 'x',
      twistAxis: 'y'
    }
  },
  math_scalar: {
    title: '标量/时间计算',
    category: '数学与参数',
    inputs: [
      { id: 'a', label: '输入 A', type: 'scalar' },
      { id: 'b', label: '输入 B', type: 'scalar' }
    ],
    outputs: [
      { id: 'val', label: '结果', type: 'scalar' }
    ],
    defaultParams: {
      op: 'add', // 'value' | 'time' | 'add' | 'mul' | 'sin'
      a: 1,
      b: 0
    }
  },
  vector_make: {
    title: '三维向量',
    category: '数学与参数',
    inputs: [
      { id: 'x', label: 'X', type: 'scalar' },
      { id: 'y', label: 'Y', type: 'scalar' },
      { id: 'z', label: 'Z', type: 'scalar' }
    ],
    outputs: [
      { id: 'vec', label: '向量', type: 'vector' }
    ],
    defaultParams: { x: 0, y: 0, z: 0 }
  },
  color_make: {
    title: '颜色生成',
    category: '数学与参数',
    inputs: [
      { id: 'intensity', label: '亮度倍增', type: 'scalar' }
    ],
    outputs: [
      { id: 'col', label: '颜色', type: 'color' }
    ],
    defaultParams: { r: 1.0, g: 0.45, b: 0.12, intensity: 1.0 }
  },
  scene_consumer: {
    title: '场景输出绑定',
    category: '输出使用者',
    inputs: [
      { id: 'geo', label: '几何数据', type: 'geometry' },
      { id: 'field', label: '关联空间场', type: 'field' },
      { id: 'color', label: '颜色覆盖', type: 'color' }
    ],
    outputs: [],
    defaultParams: {
      role: 'render', // 'render' | 'emitter' | 'collider'
      targetLayerId: ''
    }
  },
  group: {
    title: '封装节点组',
    category: '节点组',
    inputs: [],
    outputs: [],
    defaultParams: {}
  }
};

export function createNode(type, x = 100, y = 100, paramOverrides = {}, customTitle = null) {
  const def = NODE_DEFS[type];
  if (!def) throw new Error(`未知节点类型: ${type}`);
  return {
    id: paramOverrides.id || nextNodeId(type),
    type,
    title: customTitle || def.title,
    x,
    y,
    params: { ...def.defaultParams, ...paramOverrides },
    subgraph: type === 'group' ? (paramOverrides.subgraph || { nodes: [], links: [], inputs: [], outputs: [] }) : null,
    lastSummary: ''
  };
}

export function getNodePorts(node) {
  if (node.type === 'group' && node.subgraph) {
    return {
      inputs: node.subgraph.inputs || [],
      outputs: node.subgraph.outputs || []
    };
  }
  const def = NODE_DEFS[node.type];
  return {
    inputs: def ? def.inputs : [],
    outputs: def ? def.outputs : []
  };
}

export function connectNodes(graph, fromNodeId, fromPort, toNodeId, toPort) {
  if (fromNodeId === toNodeId) return { ok: false, reason: '不能连接同一节点自身' };
  const fromNode = graph.nodes.find((n) => n.id === fromNodeId);
  const toNode = graph.nodes.find((n) => n.id === toNodeId);
  if (!fromNode || !toNode) return { ok: false, reason: '节点不存在' };

  const outDef = getNodePorts(fromNode).outputs.find((p) => p.id === fromPort);
  const inDef = getNodePorts(toNode).inputs.find((p) => p.id === toPort);
  if (!outDef || !inDef) return { ok: false, reason: '端口不存在' };

  // Enforce port type compatibility (scalar -> vector broadcast allowed; otherwise strict match)
  const compatible = outDef.type === inDef.type || (outDef.type === 'scalar' && inDef.type === 'vector');
  if (!compatible) {
    return {
      ok: false,
      reason: `端口类型不兼容: ${PORT_TYPES[outDef.type]?.label} 不能连接到 ${PORT_TYPES[inDef.type]?.label}`
    };
  }

  // Prevent DAG cycle
  if (wouldCreateCycle(graph, fromNodeId, toNodeId)) {
    return { ok: false, reason: '连接将产生循环回路' };
  }

  // Single incoming wire per input port (replace existing wire on toNodeId.toPort; outputs can branch freely!)
  graph.links = graph.links.filter((l) => !(l.toNode === toNodeId && l.toPort === toPort));
  const link = {
    id: `lnk_${_nodeUid++}`,
    fromNode: fromNodeId,
    fromPort,
    toNode: toNodeId,
    toPort,
    type: outDef.type
  };
  graph.links.push(link);
  return { ok: true, link };
}

export function disconnectLink(graph, linkId) {
  graph.links = graph.links.filter((l) => l.id !== linkId);
}

function wouldCreateCycle(graph, fromId, toId) {
  // Adding edge fromId -> toId creates a cycle iff fromId is reachable from toId
  const visited = new Set();
  const stack = [toId];
  while (stack.length) {
    const cur = stack.pop();
    if (cur === fromId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const l of graph.links) {
      if (l.fromNode === cur) stack.push(l.toNode);
    }
  }
  return false;
}

export function duplicateNodes(graph, selectedIds) {
  const idMap = new Map();
  const newNodes = [];
  for (const id of selectedIds) {
    const orig = graph.nodes.find((n) => n.id === id);
    if (!orig) continue;
    const copy = JSON.parse(JSON.stringify(orig));
    copy.id = nextNodeId(orig.type);
    copy.x += 36;
    copy.y += 36;
    idMap.set(orig.id, copy.id);
    graph.nodes.push(copy);
    newNodes.push(copy);
  }
  for (const l of graph.links.slice()) {
    if (idMap.has(l.fromNode) && idMap.has(l.toNode)) {
      graph.links.push({
        id: `lnk_${_nodeUid++}`,
        fromNode: idMap.get(l.fromNode),
        fromPort: l.fromPort,
        toNode: idMap.get(l.toNode),
        toPort: l.toPort,
        type: l.type
      });
    }
  }
  return newNodes;
}

// Encapsulate selected nodes into a single Group Node while preserving all external incoming/outgoing wires!
export function encapsulateNodesIntoGroup(graph, selectedIds, groupTitle = '自定义几何节点组') {
  const selSet = new Set(selectedIds);
  const innerNodes = graph.nodes.filter((n) => selSet.has(n.id));
  if (innerNodes.length < 2) return null;

  let avgX = 0, avgY = 0;
  for (const n of innerNodes) { avgX += n.x; avgY += n.y; }
  avgX /= innerNodes.length;
  avgY /= innerNodes.length;

  const internalLinks = [];
  const incomingExt = [];
  const outgoingExt = [];
  const remainingLinks = [];

  for (const l of graph.links) {
    const fromIn = selSet.has(l.fromNode);
    const toIn = selSet.has(l.toNode);
    if (fromIn && toIn) internalLinks.push(l);
    else if (!fromIn && toIn) incomingExt.push(l);
    else if (fromIn && !toIn) outgoingExt.push(l);
    else remainingLinks.push(l);
  }

  const groupInputs = [];
  const groupOutputs = [];
  const groupNode = createNode('group', avgX, avgY, {}, groupTitle);

  incomingExt.forEach((l, idx) => {
    const targetNode = innerNodes.find((n) => n.id === l.toNode);
    const targetPortDef = getNodePorts(targetNode).inputs.find((p) => p.id === l.toPort);
    const gPortId = `gin_${idx}`;
    groupInputs.push({
      id: gPortId,
      label: targetPortDef?.label || l.toPort,
      type: targetPortDef?.type || l.type || 'geometry',
      innerNode: l.toNode,
      innerPort: l.toPort
    });
    remainingLinks.push({
      id: `lnk_${_nodeUid++}`,
      fromNode: l.fromNode,
      fromPort: l.fromPort,
      toNode: groupNode.id,
      toPort: gPortId,
      type: targetPortDef?.type || l.type
    });
  });

  // Deduplicate exposed output ports when 1 internal output branches to multiple external consumers!
  const outKeyMap = new Map();
  outgoingExt.forEach((l, idx) => {
    const key = `${l.fromNode}:${l.fromPort}`;
    let gPortId = outKeyMap.get(key);
    if (!gPortId) {
      const srcNode = innerNodes.find((n) => n.id === l.fromNode);
      const srcPortDef = getNodePorts(srcNode).outputs.find((p) => p.id === l.fromPort);
      gPortId = `gout_${idx}`;
      outKeyMap.set(key, gPortId);
      groupOutputs.push({
        id: gPortId,
        label: srcPortDef?.label || l.fromPort,
        type: srcPortDef?.type || l.type || 'geometry',
        innerNode: l.fromNode,
        innerPort: l.fromPort
      });
    }
    remainingLinks.push({
      id: `lnk_${_nodeUid++}`,
      fromNode: groupNode.id,
      fromPort: gPortId,
      toNode: l.toNode,
      toPort: l.toPort,
      type: l.type
    });
  });

  groupNode.subgraph = {
    nodes: innerNodes,
    links: internalLinks,
    inputs: groupInputs,
    outputs: groupOutputs
  };

  graph.nodes = [...graph.nodes.filter((n) => !selSet.has(n.id)), groupNode];
  graph.links = remainingLinks;
  return groupNode;
}

export function ungroupNode(graph, groupId) {
  const gNode = graph.nodes.find((n) => n.id === groupId && n.type === 'group');
  if (!gNode || !gNode.subgraph) return false;
  const sub = gNode.subgraph;

  const restoredLinks = [...sub.links];
  for (const l of graph.links) {
    if (l.toNode === groupId) {
      const gin = sub.inputs.find((p) => p.id === l.toPort);
      if (gin) {
        restoredLinks.push({
          id: `lnk_${_nodeUid++}`,
          fromNode: l.fromNode,
          fromPort: l.fromPort,
          toNode: gin.innerNode,
          toPort: gin.innerPort,
          type: l.type
        });
      }
    } else if (l.fromNode === groupId) {
      const gout = sub.outputs.find((p) => p.id === l.fromPort);
      if (gout) {
        restoredLinks.push({
          id: `lnk_${_nodeUid++}`,
          fromNode: gout.innerNode,
          fromPort: gout.innerPort,
          toNode: l.toNode,
          toPort: l.toPort,
          type: l.type
        });
      }
    } else {
      restoredLinks.push(l);
    }
  }

  graph.nodes = [...graph.nodes.filter((n) => n.id !== groupId), ...sub.nodes];
  graph.links = restoredLinks;
  return true;
}

const _boolGeoCache = new Map();
const _extrudeGeoCache = new Map();

function hashContours2D(contours) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < contours.length; i++) {
    const c = contours[i];
    const verts = c.vertices || [];
    h = Math.imul(h ^ verts.length, 16777619) >>> 0;
    const step = Math.max(1, Math.floor(verts.length / 8));
    for (let k = 0; k < verts.length; k += step) {
      const vx = Math.round((verts[k][0] || 0) * 20) | 0;
      const vy = Math.round((verts[k][1] || 0) * 20) | 0;
      h = Math.imul(h ^ vx, 16777619) >>> 0;
      h = Math.imul(h ^ vy, 16777619) >>> 0;
    }
    if (verts.length > 0) {
      const last = verts[verts.length - 1];
      h = Math.imul(h ^ (Math.round((last[0] || 0) * 20) | 0), 16777619) >>> 0;
      h = Math.imul(h ^ (Math.round((last[1] || 0) * 20) | 0), 16777619) >>> 0;
    }
  }
  return `${contours.length}:${h >>> 0}`;
}

function normalizeContourWindingForUnion(c) {
  if (!c || !c.closed || !c.vertices || c.vertices.length < 3) return c;
  const area = polygonSignedArea(c.vertices);
  const wantNeg = !!c.isHole;
  if ((wantNeg && area > 0) || (!wantNeg && area < 0)) {
    const revV = c.vertices.slice().reverse();
    const revIn = (c.outTangents || c.vertices.map(() => [0, 0])).slice().reverse();
    const revOut = (c.inTangents || c.vertices.map(() => [0, 0])).slice().reverse();
    return { ...c, vertices: revV, inTangents: revIn, outTangents: revOut };
  }
  return c;
}

function summarizeGeometry(geo) {
  if (!geo) return '空几何';
  const cCount = geo.contours2D?.length || 0;
  const holeCount = (geo.contours2D || []).filter((c) => c.isHole).length;
  const vCount = geo.mesh3D ? geo.mesh3D.positions.length / 3 : 0;
  const tCount = geo.mesh3D ? geo.mesh3D.indices.length / 3 : 0;
  if (vCount > 0) {
    return `3D网格: ${vCount}顶点 / ${tCount}三角面` + (cCount ? ` (源轮廓:${cCount})` : '');
  }
  return `2D轮廓: ${cCount}条` + (holeCount > 0 ? ` (含${holeCount}孔洞)` : '');
}

// Evaluate an entire Procedural Node Graph at timestamp `time`
// Returns { nodeOutputs: Map(nodeId -> portObj), consumerBindings: Map(layerId -> { renderGeo, emitterGeo, colliderGeo, fields, color }) }
export function evaluateNodeGraph(graph, context = {}) {
  const nodeOutputs = new Map();
  const consumerBindings = new Map();
  if (!graph || !graph.nodes || !graph.nodes.length) {
    return { nodeOutputs, consumerBindings };
  }

  const time = context.time ?? 0;
  const comp = context.comp || null;
  const evalLayerProp = context.evalLayerProp || ((p) => p?.value);
  const externalInputOverrides = context.externalInputs || new Map();

  // Topological sort
  const visited = new Set();
  const order = [];
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));

  function visit(id) {
    if (visited.has(id)) return;
    visited.add(id);
    for (const l of graph.links) {
      if (l.toNode === id && nodeMap.has(l.fromNode)) {
        visit(l.fromNode);
      }
    }
    if (nodeMap.has(id)) order.push(nodeMap.get(id));
  }
  for (const n of graph.nodes) visit(n.id);

  const readInput = (nodeId, portId, fallback) => {
    const extKey = `${nodeId}:${portId}`;
    if (externalInputOverrides.has(extKey)) {
      return externalInputOverrides.get(extKey);
    }
    const link = graph.links.find((l) => l.toNode === nodeId && l.toPort === portId);
    if (!link) return fallback;
    const upstream = nodeOutputs.get(link.fromNode);
    const val = upstream ? upstream[link.fromPort] : undefined;
    if (val === undefined) return fallback;
    // Update link live preview string
    link.lastValueSummary = formatPortValueSummary(val);
    return val;
  };

  for (const node of order) {
    const p = node.params || {};
    let out = {};

    if (node.type === 'group' && node.subgraph) {
      const subOverrides = new Map();
      for (const gin of node.subgraph.inputs) {
        const val = readInput(node.id, gin.id, undefined);
        if (val !== undefined) {
          subOverrides.set(`${gin.innerNode}:${gin.innerPort}`, val);
        }
      }
      const subRes = evaluateNodeGraph(node.subgraph, {
        ...context,
        externalInputs: subOverrides
      });
      for (const gout of node.subgraph.outputs) {
        const innerOut = subRes.nodeOutputs.get(gout.innerNode);
        out[gout.id] = innerOut ? innerOut[gout.innerPort] : null;
      }
      node.lastSummary = `节点组 (${node.subgraph.nodes.length} 内部节点)`;
    } else if (node.type === 'math_scalar') {
      const a = Number(readInput(node.id, 'a', p.a ?? 0));
      const b = Number(readInput(node.id, 'b', p.b ?? 0));
      let val = a;
      if (p.op === 'time') val = time * (a || 1) + b;
      else if (p.op === 'add') val = a + b;
      else if (p.op === 'mul') val = a * b;
      else if (p.op === 'sin') val = Math.sin(time * (a || 1) + b);
      out.val = val;
      node.lastSummary = `标量 = ${val.toFixed(2)}`;
    } else if (node.type === 'vector_make') {
      const x = Number(readInput(node.id, 'x', p.x ?? 0));
      const y = Number(readInput(node.id, 'y', p.y ?? 0));
      const z = Number(readInput(node.id, 'z', p.z ?? 0));
      out.vec = [x, y, z];
      node.lastSummary = `[${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}]`;
    } else if (node.type === 'color_make') {
      const mult = Number(readInput(node.id, 'intensity', p.intensity ?? 1));
      out.col = [(p.r ?? 1) * mult, (p.g ?? 0.5) * mult, (p.b ?? 0.1) * mult];
      node.lastSummary = `RGB(${out.col.map((c) => c.toFixed(2)).join(',')})`;
    } else if (node.type === 'text_glyph') {
      let textStr = p.text || '锻';
      let fontFamily = p.fontFamily || 'forge-stroke';
      let fontSize = Number(readInput(node.id, 'fontSize', p.fontSize ?? 220));
      let lineHeight = 1.25;
      let letterSpacing = 0;
      let align = 'center';
      let animators = [];

      if (p.sourceLayerId && comp) {
        const srcLayer = comp.layers.find((l) => l.id === p.sourceLayerId);
        if (srcLayer && srcLayer.textData) {
          textStr = srcLayer.textData.text ?? textStr;
          fontFamily = srcLayer.textData.fontFamily || fontFamily;
          fontSize = evalLayerProp(srcLayer.textData.fontSize, time, srcLayer, 'textData.fontSize') || fontSize;
          lineHeight = evalLayerProp(srcLayer.textData.lineHeight, time, srcLayer, 'textData.lineHeight') || 1.25;
          letterSpacing = evalLayerProp(srcLayer.textData.letterSpacing, time, srcLayer, 'textData.letterSpacing') || 0;
          align = srcLayer.textData.align || 'center';
          animators = (srcLayer.textData.animators || []).map((a) => ({
            enabled: a.enabled !== false,
            unit: a.unit || 'char',
            start: evalLayerProp(a.start, time, srcLayer, 'anim.start'),
            end: evalLayerProp(a.end, time, srcLayer, 'anim.end'),
            offset: evalLayerProp(a.offset, time, srcLayer, 'anim.offset'),
            smoothness: evalLayerProp(a.smoothness, time, srcLayer, 'anim.smoothness'),
            position: evalLayerProp(a.position, time, srcLayer, 'anim.position'),
            rotation: evalLayerProp(a.rotation, time, srcLayer, 'anim.rotation'),
            scale: evalLayerProp(a.scale, time, srcLayer, 'anim.scale'),
            opacity: evalLayerProp(a.opacity, time, srcLayer, 'anim.opacity')
          }));
        }
      }

      const strokeLayout = layoutTextGlyphs(
        { text: textStr, fontFamily, fontSize, lineHeight, letterSpacing, align },
        animators,
        'strokes'
      );
      const solidLayout = layoutTextGlyphs(
        { text: textStr, fontFamily, fontSize, lineHeight, letterSpacing, align },
        animators,
        'solid'
      );

      out.geo = { contours2D: strokeLayout.contours, mesh3D: null, text: textStr };
      out.solidGeo = { contours2D: solidLayout.contours, mesh3D: null, text: textStr };
      node.lastSummary = `"${textStr.slice(0, 6)}" · ${solidLayout.contours.length}轮廓`;
    } else if (node.type === 'shape_source') {
      const sz = readInput(node.id, 'size', [p.width ?? 180, p.height ?? 180]);
      const w = Array.isArray(sz) ? sz[0] : Number(sz) || 180;
      const h = Array.isArray(sz) ? (sz[1] ?? sz[0]) : Number(sz) || 180;
      const round = Number(readInput(node.id, 'roundness', p.roundness ?? 0));
      let contours = [];
      if (p.shapeKind === 'layer' && p.sourceLayerId && comp && context.evalShapeLayerContours) {
        const l = comp.layers.find((it) => it.id === p.sourceLayerId);
        if (l) contours = context.evalShapeLayerContours(l, time);
      } else if (p.shapeKind === 'ellipse') {
        contours = [createEllipseContour(0, 0, w * 0.5, h * 0.5)];
      } else {
        contours = [createRectContour(0, 0, w, h, round)];
      }
      out.geo = { contours2D: contours, mesh3D: null };
      node.lastSummary = summarizeGeometry(out.geo);
    } else if (node.type === 'primitive_3d') {
      const sc = Math.max(0.05, Number(readInput(node.id, 'scale', p.scale ?? 1.0)));
      let mesh;
      if (p.kind === 'hammer') mesh = buildForgeHammerMesh(sc);
      else if (p.kind === 'plane') mesh = buildPlaneMesh3D(600 * sc, 600 * sc, 8, 'xz');
      else mesh = buildAnvilMesh(sc);
      out.geo = { contours2D: [], mesh3D: mesh };
      node.lastSummary = summarizeGeometry(out.geo);
    } else if (node.type === 'trim_geo') {
      const inGeo = readInput(node.id, 'geo', null);
      let start = Number(readInput(node.id, 'start', p.start ?? 0));
      let end = Number(readInput(node.id, 'end', p.end ?? 100));
      if (p.animEndProp) end = evalLayerProp(p.animEndProp, time, null, `${node.id}.end`);
      if (p.animStartProp) start = evalLayerProp(p.animStartProp, time, null, `${node.id}.start`);
      const trimmed = inGeo?.contours2D
        ? applyTrimPaths(inGeo.contours2D, start, end, p.offset || 0, p.mode || 'individual')
        : [];
      out.geo = { contours2D: trimmed, mesh3D: null };
      node.lastSummary = `修剪 [${start.toFixed(0)}%-${end.toFixed(0)}%] · ${trimmed.length}段`;
    } else if (node.type === 'boolean_geo') {
      const gA = readInput(node.id, 'geoA', null);
      const gB = readInput(node.id, 'geoB', null);
      const cA = gA?.contours2D || [];
      const cB = gB?.contours2D || [];
      const op = p.op || 'union';
      let combined = [];
      if (cA.length && cB.length) {
        const sig = `${op}|${hashContours2D(cA)}|${hashContours2D(cB)}`;
        combined = _boolGeoCache.get(sig);
        if (!combined) {
          combined = booleanCombineContours(cA, cB, op);
          if (_boolGeoCache.size > 96) _boolGeoCache.clear();
          _boolGeoCache.set(sig, combined);
        }
      } else if (cA.length > 1 && op === 'union') {
        const sig = `self_union|${hashContours2D(cA)}`;
        combined = _boolGeoCache.get(sig);
        if (!combined) {
          // Normalize non-hole contours to uniform winding sign so single-pass winding union never cancels overlapping strokes
          const normList = cA.map((c) => normalizeContourWindingForUnion(c));
          combined = booleanCombineContours(normList.slice(0, -1), [normList[normList.length - 1]], 'union');
          if (_boolGeoCache.size > 96) _boolGeoCache.clear();
          _boolGeoCache.set(sig, combined);
        }
      } else {
        combined = cA.length ? cA : cB;
      }
      out.geo = { contours2D: combined, mesh3D: null };
      node.lastSummary = `${op} · ${summarizeGeometry(out.geo)}`;
    } else if (node.type === 'distribute_geo') {
      const inGeo = readInput(node.id, 'geo', null);
      const copies = clamp(Math.round(Number(readInput(node.id, 'copies', p.copies ?? 3))), 1, 32);
      const stepVec = readInput(node.id, 'stepPos', [p.stepX ?? 70, p.stepY ?? 0, 0]);
      if (inGeo?.contours2D?.length) {
        const rep = applyRepeater(inGeo.contours2D, {
          copies,
          offset: 0,
          anchor: [0, 0],
          position: [stepVec[0] || 0, stepVec[1] || 0],
          scale: [p.stepScale ?? 100, p.stepScale ?? 100],
          rotation: p.stepRot ?? 0
        });
        out.geo = { contours2D: rep, mesh3D: null };
      } else {
        out.geo = inGeo || { contours2D: [], mesh3D: null };
      }
      node.lastSummary = `${copies}份分布 · ${summarizeGeometry(out.geo)}`;
    } else if (node.type === 'transform_geo') {
      const inGeo = readInput(node.id, 'geo', null);
      const tr = readInput(node.id, 'translate', [p.tx ?? 0, p.ty ?? 0, p.tz ?? 0]);
      const sc = Number(readInput(node.id, 'scale', p.scale ?? 100)) / 100;
      const tx = tr[0] || 0, ty = tr[1] || 0, tz = tr[2] || 0;
      if (inGeo?.mesh3D) {
        const m = cloneMesh3D(inGeo.mesh3D);
        for (let i = 0; i < m.positions.length; i += 3) {
          m.positions[i] = m.positions[i] * sc + tx;
          m.positions[i + 1] = m.positions[i + 1] * sc + ty;
          m.positions[i + 2] = m.positions[i + 2] * sc + tz;
        }
        out.geo = { contours2D: inGeo.contours2D || [], mesh3D: m };
      } else if (inGeo?.contours2D) {
        const cs = inGeo.contours2D.map((c) => ({
          ...c,
          vertices: c.vertices.map((v) => [v[0] * sc + tx, v[1] * sc + ty])
        }));
        out.geo = { contours2D: cs, mesh3D: null };
      } else {
        out.geo = { contours2D: [], mesh3D: null };
      }
      node.lastSummary = summarizeGeometry(out.geo);
    } else if (node.type === 'extrude_3d') {
      const inGeo = readInput(node.id, 'geo', null);
      let depth = Number(readInput(node.id, 'depth', p.depth ?? 54));
      let bevel = Number(readInput(node.id, 'bevel', p.bevel ?? 5));
      if (p.animDepthProp) depth = evalLayerProp(p.animDepthProp, time, null, `${node.id}.depth`);
      if (p.animBevelProp) bevel = evalLayerProp(p.animBevelProp, time, null, `${node.id}.bevel`);
      const contours = inGeo?.contours2D || [];
      let mesh = null;
      if (contours.length > 0 && depth > 0.25) {
        const bSegs = p.bevelSegments ?? 2;
        const sig = `${hashContours2D(contours)}|${depth.toFixed(2)}|${bevel.toFixed(2)}|${bSegs}`;
        mesh = _extrudeGeoCache.get(sig);
        if (!mesh) {
          mesh = buildExtrudedSolidMesh(contours, {
            depth,
            bevelSize: bevel,
            bevelSegments: bSegs
          });
          if (_extrudeGeoCache.size > 64) _extrudeGeoCache.clear();
          _extrudeGeoCache.set(sig, mesh);
        }
      }
      out.geo = { contours2D: contours, mesh3D: mesh };
      node.lastSummary = `深度 ${depth.toFixed(1)} · ${summarizeGeometry(out.geo)}`;
    } else if (node.type === 'field_source') {
      let center = readInput(node.id, 'center', [p.cx ?? 0, p.cy ?? 0, p.cz ?? -26]);
      if (!Array.isArray(center)) center = [Number(center) || 0, Number(center) || 0, 0];
      let radius = Number(readInput(node.id, 'radius', p.radius ?? 115));
      let strength = Number(readInput(node.id, 'strength', p.strength ?? 0));

      if (p.animCenterProp) center = evalLayerProp(p.animCenterProp, time, null, `${node.id}.center`);
      if (p.animRadiusProp) radius = evalLayerProp(p.animRadiusProp, time, null, `${node.id}.radius`);
      if (p.animStrengthProp) strength = evalLayerProp(p.animStrengthProp, time, null, `${node.id}.strength`);

      // Can also read from a dedicated spatial field helper/null layer in comp!
      if (p.sourceLayerId && comp) {
        const fl = comp.layers.find((l) => l.id === p.sourceLayerId);
        if (fl) {
          if (fl.fieldData) {
            center = evalLayerProp(fl.transform.position, time, fl, 'transform.position');
            // Convert comp-centered world pos relative to character origin if needed, or store worldFlag
            radius = evalLayerProp(fl.fieldData.radius, time, fl, 'fieldData.radius');
            strength = evalLayerProp(fl.fieldData.strength, time, fl, 'fieldData.strength');
          }
        }
      }

      const fieldObj = {
        id: node.id,
        name: node.title,
        enabled: true,
        fieldType: p.fieldType || 'impact',
        center,
        radius,
        strength,
        frequency: p.frequency ?? 0.015,
        axis: [p.axisX ?? 0, p.axisY ?? 0, p.axisZ ?? 1],
        isLocalSpace: !p.sourceLayerId
      };
      out.field = [fieldObj];
      node.lastSummary = `${fieldObj.fieldType} · 强度 ${strength.toFixed(1)} / R=${radius.toFixed(0)}`;
    } else if (node.type === 'field_blend') {
      const fA = readInput(node.id, 'fieldA', []) || [];
      const fB = readInput(node.id, 'fieldB', []) || [];
      const mix = Number(readInput(node.id, 'mix', p.mix ?? 1.0));
      const mode = p.blendMode || 'add';
      const scaledB = fB.map((f) => ({ ...f, mix: (f.mix ?? 1) * mix, blendMode: mode }));
      out.field = [...fA, ...scaledB];
      node.lastSummary = `混合 ${out.field.length} 个空间场 (${mode})`;
    } else if (node.type === 'deform_geo') {
      const inGeo = readInput(node.id, 'geo', null);
      const fields = readInput(node.id, 'field', []) || [];
      let bend = Number(readInput(node.id, 'bend', p.bend ?? 0));
      let twist = Number(readInput(node.id, 'twist', p.twist ?? 0));
      if (p.animBendProp) bend = evalLayerProp(p.animBendProp, time, null, `${node.id}.bend`);
      if (p.animTwistProp) twist = evalLayerProp(p.animTwistProp, time, null, `${node.id}.twist`);

      let mesh = inGeo?.mesh3D ? cloneMesh3D(inGeo.mesh3D) : null;
      if (mesh) {
        deformMesh3DInPlace(
          mesh,
          { bendAngle: bend, bendAxis: p.bendAxis || 'x', twistAngle: twist, twistAxis: p.twistAxis || 'y' },
          fields,
          time
        );
      }
      out.geo = { contours2D: inGeo?.contours2D || [], mesh3D: mesh };
      out.field = fields;
      node.lastSummary = `变形场:${fields.length} · 弯${bend.toFixed(0)}°/扭${twist.toFixed(0)}°`;
    } else if (node.type === 'scene_consumer') {
      const geo = readInput(node.id, 'geo', null);
      const fields = readInput(node.id, 'field', null);
      const color = readInput(node.id, 'color', null);
      const role = p.role || 'render';
      const targetId = p.targetLayerId || '';
      if (targetId) {
        const prev = consumerBindings.get(targetId) || {};
        if (role === 'render') prev.renderGeo = geo;
        else if (role === 'emitter') prev.emitterGeo = geo;
        else if (role === 'collider') prev.colliderGeo = geo;
        if (fields && fields.length) prev.fields = [...(prev.fields || []), ...fields];
        if (color) prev.color = color;
        consumerBindings.set(targetId, prev);
      }
      const roleLabel = role === 'emitter' ? '粒子发射源' : role === 'collider' ? '碰撞表面' : '三维显示';
      node.lastSummary = `${roleLabel} ← ${summarizeGeometry(geo)}`;
    }

    nodeOutputs.set(node.id, out);
  }

  void lerp;
  void vec3Add;
  return { nodeOutputs, consumerBindings };
}

export function formatPortValueSummary(val) {
  if (val === null || val === undefined) return '无数据';
  if (typeof val === 'number') return `标量: ${val.toFixed(2)}`;
  if (Array.isArray(val)) {
    if (val.length > 0 && typeof val[0] === 'object' && val[0]?.fieldType) {
      return `空间场 (${val.length}个)`;
    }
    return `向量: [${val.map((x) => (typeof x === 'number' ? x.toFixed(1) : x)).join(', ')}]`;
  }
  if (typeof val === 'object' && ('contours2D' in val || 'mesh3D' in val)) {
    return summarizeGeometry(val);
  }
  return String(val);
}
