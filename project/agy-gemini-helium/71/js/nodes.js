// nodes.js — Procedural geometry node graph: typed ports, fan-out, cycle detection,
//            live port inspection, group encapsulation & topological evaluation
import { uid, deepClone, lerp, lerpColor, deg2rad, hashString } from './core.js';
import {
  makeRectContours, makeEllipseContours, makeStarContours,
  extractGlyphGroups, groupsToContours, nestRingsToGroups,
  trimContours, repeatContours, booleanContours, morphContours,
  transformContours2D, buildExtrudedMesh, deformMesh,
} from './geometry.js';

export const PORT_TYPES = {
  scalar:   { label: '标量', color: '#94a3b8' },
  vector:   { label: '向量', color: '#4da6ff' },
  color:    { label: '颜色', color: '#f472b6' },
  geometry: { label: '几何', color: '#34d399' },
  field:    { label: '场',   color: '#a78bfa' },
};

export const NODE_DEFS = {
  textGlyph: {
    label: '文字字形',
    category: '输入',
    inputs: [],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaults: { text: '钟', fontFamily: '"Noto Serif CJK SC", "Noto Sans CJK SC", serif', fontWeight: 900, height: 2.6 },
  },
  rect: {
    label: '矩形轮廓',
    category: '输入',
    inputs: [{ id: 'w', label: '宽', type: 'scalar' }, { id: 'h', label: '高', type: 'scalar' }],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaults: { w: 2.0, h: 1.4, r: 0.12 },
  },
  ellipse: {
    label: '椭圆轮廓',
    category: '输入',
    inputs: [{ id: 'rx', label: 'X半径', type: 'scalar' }, { id: 'ry', label: 'Y半径', type: 'scalar' }],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaults: { rx: 1.0, ry: 1.0, segs: 32 },
  },
  star: {
    label: '星形轮廓',
    category: '输入',
    inputs: [],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaults: { outerR: 1.1, innerR: 0.5, points: 5 },
  },
  trim: {
    label: '修剪路径',
    category: '轮廓操作',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'start', label: '起点%', type: 'scalar' },
      { id: 'end', label: '终点%', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '输出几何', type: 'geometry' }],
    defaults: { start: 0, end: 100, offset: 0, mode: 'sequential' },
  },
  repeater: {
    label: '重复器',
    category: '轮廓操作',
    inputs: [{ id: 'geo', label: '输入几何', type: 'geometry' }],
    outputs: [{ id: 'geo', label: '输出几何', type: 'geometry' }],
    defaults: { copies: 3, offsetX: 1.2, offsetY: 0, rotDeg: 0, scaleStep: 0.92 },
  },
  boolean: {
    label: '布尔运算',
    category: '轮廓操作',
    inputs: [
      { id: 'a', label: '几何 A', type: 'geometry' },
      { id: 'b', label: '几何 B', type: 'geometry' },
    ],
    outputs: [{ id: 'geo', label: '结果几何', type: 'geometry' }],
    defaults: { op: 'union' }, // union | subtract | intersect
  },
  morph: {
    label: '路径形变',
    category: '轮廓操作',
    inputs: [
      { id: 'a', label: '起始轮廓', type: 'geometry' },
      { id: 'b', label: '目标轮廓', type: 'geometry' },
      { id: 't', label: '进度', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '插值几何', type: 'geometry' }],
    defaults: { t: 0.5 },
  },
  transform2d: {
    label: '平面变换',
    category: '变换',
    inputs: [{ id: 'geo', label: '输入几何', type: 'geometry' }],
    outputs: [{ id: 'geo', label: '输出几何', type: 'geometry' }],
    defaults: { tx: 0, ty: 0, rotDeg: 0, sx: 1, sy: 1 },
  },
  extrude: {
    label: '三维挤出',
    category: '三维实体',
    inputs: [
      { id: 'geo', label: '轮廓几何', type: 'geometry' },
      { id: 'depth', label: '深度', type: 'scalar' },
    ],
    outputs: [{ id: 'mesh', label: '三维实体', type: 'geometry' }],
    defaults: { depth: 0.85, bevelSize: 0.055, bevelDepth: 0.055, subdivide: 0.30 },
  },
  fieldSource: {
    label: '空间场源',
    category: '场与变形',
    inputs: [{ id: 'strength', label: '强度', type: 'scalar' }],
    outputs: [{ id: 'field', label: '空间场', type: 'field' }],
    defaults: { fieldType: 'falloff', pos: [0.42, 0.45, 0.42], radius: 1.35, strength: 0.25, dir: [0, 0, -1], radial: false, frequency: 1.4 },
  },
  deform: {
    label: '几何变形',
    category: '场与变形',
    inputs: [
      { id: 'mesh', label: '输入实体', type: 'geometry' },
      { id: 'field', label: '空间场', type: 'field' },
    ],
    outputs: [{ id: 'mesh', label: '变形实体', type: 'geometry' }],
    defaults: { bendAngle: 0, twistAngle: 0 },
  },
  math: {
    label: '数学运算',
    category: '工具',
    inputs: [{ id: 'a', label: 'A', type: 'scalar' }, { id: 'b', label: 'B', type: 'scalar' }],
    outputs: [{ id: 'out', label: '结果', type: 'scalar' }],
    defaults: { op: 'add', a: 0, b: 1 },
  },
  colorRamp: {
    label: '颜色渐变',
    category: '工具',
    inputs: [{ id: 't', label: '系数', type: 'scalar' }],
    outputs: [{ id: 'color', label: '颜色', type: 'color' }],
    defaults: { t: 0.5, c0: '#3b4252', c1: '#ff7a2f' },
  },
  outputDisplay: {
    label: '显示输出',
    category: '输出',
    inputs: [{ id: 'geo', label: '几何', type: 'geometry' }],
    outputs: [],
    defaults: { label: '主三维字块' },
  },
  outputEmit: {
    label: '发射源输出',
    category: '输出',
    inputs: [{ id: 'geo', label: '几何', type: 'geometry' }],
    outputs: [],
    defaults: { label: '火星发射表面' },
  },
  outputCollide: {
    label: '碰撞体输出',
    category: '输出',
    inputs: [{ id: 'geo', label: '几何', type: 'geometry' }],
    outputs: [],
    defaults: { label: '字块碰撞表面' },
  },
  group: {
    label: '节点组',
    category: '组',
    inputs: [{ id: 'geo', label: '输入', type: 'geometry' }],
    outputs: [{ id: 'geo', label: '输出', type: 'geometry' }],
    defaults: { name: '封装组', subNodes: [], subEdges: [] },
  },
};

export function createNode(type, x = 80, y = 80, params = {}, id = null) {
  const def = NODE_DEFS[type] || NODE_DEFS.rect;
  return {
    id: id || uid('nd'),
    type,
    label: params.label || def.label,
    x,
    y,
    params: { ...deepClone(def.defaults), ...deepClone(params) },
  };
}

export function connectNodes(graph, fromNode, fromPort, toNode, toPort) {
  if (!graph || fromNode === toNode) return null;
  // Remove existing wire on the exact input port (single upstream input per port)
  graph.edges = graph.edges.filter(e => !(e.toNode === toNode && e.toPort === toPort));
  const edge = { id: uid('ed'), fromNode, fromPort, toNode, toPort };
  graph.edges.push(edge);
  return edge;
}

export function disconnectInput(graph, toNode, toPort) {
  graph.edges = graph.edges.filter(e => !(e.toNode === toNode && e.toPort === toPort));
}

export function duplicateNode(graph, nodeId) {
  const src = graph.nodes.find(n => n.id === nodeId);
  if (!src) return null;
  const copy = {
    id: uid('nd'),
    type: src.type,
    label: `${src.label} 副本`,
    x: src.x + 36,
    y: src.y + 36,
    params: deepClone(src.params),
  };
  graph.nodes.push(copy);
  return copy;
}

export function encapsulateGroup(graph, nodeIds, groupName = '封装节点组') {
  const idSet = new Set(nodeIds);
  const members = graph.nodes.filter(n => idSet.has(n.id) && !n.type.startsWith('output'));
  if (members.length < 2) return null;
  const cx = members.reduce((s, n) => s + n.x, 0) / members.length;
  const cy = members.reduce((s, n) => s + n.y, 0) / members.length;

  const subEdges = graph.edges.filter(e => idSet.has(e.fromNode) && idSet.has(e.toNode));
  const inEdges = graph.edges.filter(e => !idSet.has(e.fromNode) && idSet.has(e.toNode));
  const outEdges = graph.edges.filter(e => idSet.has(e.fromNode) && !idSet.has(e.toNode));

  const groupNode = createNode('group', cx, cy, {
    label: groupName,
    name: groupName,
    subNodes: deepClone(members),
    subEdges: deepClone(subEdges),
    entryNodeId: inEdges[0]?.toNode || members[0].id,
    entryPort: inEdges[0]?.toPort || 'geo',
    exitNodeId: outEdges[0]?.fromNode || members[members.length - 1].id,
    exitPort: outEdges[0]?.fromPort || (NODE_DEFS[members[members.length - 1].type]?.outputs[0]?.id || 'geo'),
  });

  graph.nodes = graph.nodes.filter(n => !idSet.has(n.id));
  graph.nodes.push(groupNode);
  graph.edges = graph.edges.filter(e => !idSet.has(e.fromNode) && !idSet.has(e.toNode));
  for (const e of inEdges) {
    graph.edges.push({ id: uid('ed'), fromNode: e.fromNode, fromPort: e.fromPort, toNode: groupNode.id, toPort: 'geo' });
  }
  for (const e of outEdges) {
    graph.edges.push({ id: uid('ed'), fromNode: groupNode.id, fromPort: 'geo', toNode: e.toNode, toPort: e.toPort });
  }
  return groupNode;
}

// Convert geo payload ({kind:'2d', groups, contours} | {kind:'3d', mesh}) helpers
function toContours(val) {
  if (!val) return [];
  if (val.kind === '2d') return val.contours || groupsToContours(val.groups || []);
  return [];
}
function toGroups(val) {
  if (!val) return [];
  if (val.kind === '2d') {
    if (val.groups) return val.groups;
    return nestRingsToGroups((val.contours || []).filter(c => c.closed !== false).map(c => c.pts));
  }
  return [];
}

function summarizeVal(v) {
  if (v == null) return '空';
  if (typeof v === 'number') return v.toFixed(2);
  if (typeof v === 'string') return v;
  if (v.kind === '2d') {
    const gc = v.groups?.length || 0;
    const hc = (v.groups || []).reduce((s, g) => s + (g.holes?.length || 0), 0);
    return `2D 轮廓 (${gc}组 / ${hc}孔)`;
  }
  if (v.kind === '3d' && v.mesh) {
    const tris = Math.round(v.mesh.indices.length / 3);
    return `3D 网格 (${tris} 面)`;
  }
  if (v.kind === 'field') return `空间场 (${v.field?.type || '?'})`;
  return '对象';
}

// Evaluate node graph deterministically given live scene overrides (e.g. text from layer, depth/fields from keyframes)
export function evaluateNodeGraph(graph, time = 0, overrides = {}) {
  if (!graph || !graph.nodes?.length) return { values: {}, summaries: {}, outputs: {}, errors: {} };
  const nodeMap = new Map(graph.nodes.map(n => [n.id, n]));
  const inEdges = new Map();
  for (const e of graph.edges || []) {
    if (!inEdges.has(e.toNode)) inEdges.set(e.toNode, []);
    inEdges.get(e.toNode).push(e);
  }

  const values = {};
  const summaries = {};
  const outputs = { display: null, emit: null, collide: null };
  const errors = {};
  const visiting = new Set();

  function evalNode(nodeId) {
    if (nodeId in values) return values[nodeId];
    if (visiting.has(nodeId)) {
      errors[nodeId] = '检测到循环连接';
      return {};
    }
    const node = nodeMap.get(nodeId);
    if (!node) return {};
    visiting.add(nodeId);

    const p = { ...node.params, ...(overrides[node.id] || {}) };
    const getInput = (portId, fallback = null) => {
      const edge = (inEdges.get(nodeId) || []).find(e => e.toPort === portId);
      if (!edge) return fallback;
      const src = evalNode(edge.fromNode);
      return src?.[edge.fromPort] !== undefined ? src[edge.fromPort] : fallback;
    };

    let res = {};
    try {
      switch (node.type) {
        case 'textGlyph': {
          const text = overrides.heroText ?? p.text ?? '钟';
          const groups = extractGlyphGroups(text, p.fontFamily, p.fontWeight || 900, Number(p.height) || 2.6);
          res = { geo: { kind: '2d', groups, contours: groupsToContours(groups), text } };
          break;
        }
        case 'rect': {
          const w = Number(getInput('w', p.w)) || 1.6;
          const h = Number(getInput('h', p.h)) || 1.2;
          const contours = makeRectContours(w, h, Number(p.r) || 0);
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.map(c => c.pts)), contours } };
          break;
        }
        case 'ellipse': {
          const rx = Number(getInput('rx', p.rx)) || 1;
          const ry = Number(getInput('ry', p.ry)) || 1;
          const contours = makeEllipseContours(rx, ry, Number(p.segs) || 32);
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.map(c => c.pts)), contours } };
          break;
        }
        case 'star': {
          const contours = makeStarContours(Number(p.outerR) || 1.1, Number(p.innerR) || 0.5, Number(p.points) || 5);
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.map(c => c.pts)), contours } };
          break;
        }
        case 'trim': {
          const geo = getInput('geo');
          const start = Number(getInput('start', p.start)) || 0;
          const end = Number(getInput('end', p.end)) || 100;
          const contours = trimContours(toContours(geo), start, end, Number(p.offset) || 0, p.mode || 'sequential');
          res = { geo: { kind: '2d', groups: [], contours } };
          break;
        }
        case 'repeater': {
          const geo = getInput('geo');
          const contours = repeatContours(toContours(geo), Number(p.copies) || 3, Number(p.offsetX) || 1, Number(p.offsetY) || 0, Number(p.rotDeg) || 0, Number(p.scaleStep) || 1);
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.filter(c => c.closed !== false).map(c => c.pts)), contours } };
          break;
        }
        case 'boolean': {
          const a = toContours(getInput('a'));
          const b = toContours(getInput('b'));
          const contours = booleanContours(a, b, p.op || 'union');
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.filter(c => c.closed !== false).map(c => c.pts)), contours } };
          break;
        }
        case 'morph': {
          const a = toContours(getInput('a'));
          const b = toContours(getInput('b'));
          const t = Number(getInput('t', p.t));
          const contours = morphContours(a, b, Number.isNaN(t) ? 0.5 : t);
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.filter(c => c.closed !== false).map(c => c.pts)), contours } };
          break;
        }
        case 'transform2d': {
          const geo = getInput('geo');
          const contours = transformContours2D(toContours(geo), Number(p.tx) || 0, Number(p.ty) || 0, Number(p.rotDeg) || 0, Number(p.sx) || 1, Number(p.sy) || 1);
          res = { geo: { kind: '2d', groups: nestRingsToGroups(contours.filter(c => c.closed !== false).map(c => c.pts)), contours } };
          break;
        }
        case 'extrude': {
          const geo = getInput('geo');
          const depth = Math.max(0.02, Number(getInput('depth', overrides.heroDepth ?? p.depth)) || 0.85);
          const groups = toGroups(geo);
          if (!groups.length) throw new Error('挤出缺少闭合轮廓');
          const bSize = Number(overrides.heroBevel ?? p.bevelSize ?? 0.055);
          const mesh = buildExtrudedMesh(groups, depth, bSize, bSize, Number(p.subdivide) || 0.30);
          res = { mesh: { kind: '3d', mesh, groups } };
          break;
        }
        case 'fieldSource': {
          const strength = Number(getInput('strength', overrides.fieldStrength ?? p.strength)) || 0;
          const field = {
            type: p.fieldType || 'falloff',
            _pos: p.pos || [0.42, 0.45, 0.42],
            _radius: Number(p.radius) || 1.35,
            _strength: strength,
            dir: p.dir || [0, 0, -1],
            radial: !!p.radial,
            frequency: Number(p.frequency) || 1.4,
            enabled: true,
          };
          res = { field: { kind: 'field', field } };
          break;
        }
        case 'deform': {
          const inMesh = getInput('mesh');
          if (!inMesh || inMesh.kind !== '3d' || !inMesh.mesh) throw new Error('变形需要三维实体输入');
          const fieldIn = getInput('field');
          const fields = [];
          if (fieldIn?.field) fields.push(fieldIn.field);
          if (Array.isArray(overrides.extraFields)) fields.push(...overrides.extraFields);
          const deformed = deformMesh(inMesh.mesh, {
            bendAngle: Number(overrides.heroBend ?? p.bendAngle) || 0,
            twistAngle: Number(overrides.heroTwist ?? p.twistAngle) || 0,
            fields,
            pins: overrides.heroPins || [],
            time,
          });
          res = { mesh: { kind: '3d', mesh: deformed, groups: inMesh.groups } };
          break;
        }
        case 'math': {
          const a = Number(getInput('a', p.a)) || 0;
          const b = Number(getInput('b', p.b)) || 0;
          let out = a + b;
          if (p.op === 'sub') out = a - b;
          else if (p.op === 'mul') out = a * b;
          else if (p.op === 'div') out = b !== 0 ? a / b : 0;
          else if (p.op === 'sin') out = Math.sin(a * b);
          res = { out };
          break;
        }
        case 'colorRamp': {
          const t = Number(getInput('t', p.t)) || 0;
          const c = lerpColor(p.c0 || '#3b4252', p.c1 || '#ff7a2f', Math.max(0, Math.min(1, t)));
          res = { color: c };
          break;
        }
        case 'outputDisplay': {
          const g = getInput('geo');
          outputs.display = g;
          res = { geo: g };
          break;
        }
        case 'outputEmit': {
          const g = getInput('geo');
          outputs.emit = g;
          res = { geo: g };
          break;
        }
        case 'outputCollide': {
          const g = getInput('geo');
          outputs.collide = g;
          res = { geo: g };
          break;
        }
        case 'group': {
          const gIn = getInput('geo');
          const sub = evaluateNodeGraph({ nodes: p.subNodes || [], edges: p.subEdges || [] }, time, overrides);
          const outVal = sub.outputs.display || Object.values(sub.values).pop()?.geo || gIn;
          res = { geo: outVal || gIn };
          break;
        }
      }
    } catch (err) {
      errors[nodeId] = err?.message || '节点错误';
    }

    visiting.delete(nodeId);
    values[nodeId] = res;
    const firstKey = Object.keys(res)[0];
    summaries[nodeId] = errors[nodeId] ? `⚠ ${errors[nodeId]}` : summarizeVal(res[firstKey]);
    return res;
  }

  for (const n of graph.nodes) evalNode(n.id);
  const hash = hashString(JSON.stringify(graph.edges.map(e => e.fromNode + e.toNode)) + (overrides.heroText || ''));
  return { values, summaries, outputs, errors, hash };
}
