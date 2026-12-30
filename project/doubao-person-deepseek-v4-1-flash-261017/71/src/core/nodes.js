// 程序节点：可视化节点图求值（类型化端口、扇出、节点组封装）

import { makeContour, polylineLength, flattenContour } from './bezier.js';
import { rectContour, ellipseContour, transformContours, cloneContours, booleanContours, morphContours, boundsOfContours } from './geometry.js';
import { extrudeContours, transformMesh, mergeMeshes, deformMesh, flatMeshFromContours, boxMesh, cylinderMesh, computeBounds } from './mesh.js';
import { layoutText, glyphContours } from './text.js';
import { sampleResolvedField } from './fields.js';
import { TAU, deepClone, DEG } from './util.js';

export const PORT_COLORS = { scalar: '#f2b84b', vector: '#7cb7ff', color: '#ff8a7a', geometry: '#66d9a6', field: '#c792ea' };
export const PORT_TYPE_NAMES = { scalar: '标量', vector: '向量', color: '颜色', geometry: '几何', field: '场' };

// 端口说明用于节点编辑器显示
export const NODE_DEFS = {
  path: {
    title: '路径', category: '输入', color: '#3b6ea8',
    inputs: [], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    params: [
      { key: 'kind', label: '形状', type: 'enum', options: ['rect', 'ellipse', 'star'], def: 'rect' },
      { key: 'width', label: '宽', type: 'number', def: 240, min: 1 },
      { key: 'height', label: '高', type: 'number', def: 160, min: 1 },
      { key: 'roundness', label: '圆角', type: 'number', def: 0, min: 0 },
      { key: 'points', label: '星角数', type: 'number', def: 5, min: 3, max: 24 },
      { key: 'innerRatio', label: '内外比', type: 'number', def: 0.5, min: 0.05, max: 1 }
    ]
  },
  text: {
    title: '文字', category: '输入', color: '#3b6ea8',
    inputs: [], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    params: [
      { key: 'content', label: '内容', type: 'string', def: '锻' },
      { key: 'fontSize', label: '字号', type: 'number', def: 220, min: 4 },
      { key: 'tracking', label: '字距', type: 'number', def: 0 },
      { key: 'lineHeight', label: '行距', type: 'number', def: 1.15, min: 0.3 }
    ]
  },
  layer: {
    title: '图层几何', category: '输入', color: '#3b6ea8',
    inputs: [], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    params: [{ key: 'layerId', label: '来源图层', type: 'layer', def: '' }]
  },
  box: {
    title: '立方体', category: '输入', color: '#3b6ea8',
    inputs: [], outputs: [{ key: 'out', label: '实体', type: 'geometry' }],
    params: [{ key: 'size', label: '尺寸', type: 'vec3', def: [120, 120, 120] }]
  },
  cylinder: {
    title: '圆柱', category: '输入', color: '#3b6ea8',
    inputs: [], outputs: [{ key: 'out', label: '实体', type: 'geometry' }],
    params: [
      { key: 'radius', label: '半径', type: 'number', def: 50, min: 1 },
      { key: 'height', label: '高度', type: 'number', def: 160, min: 1 },
      { key: 'segments', label: '分段', type: 'number', def: 24, min: 6, max: 96 },
      { key: 'axis', label: '轴向', type: 'enum', options: ['y', 'z'], def: 'y' }
    ]
  },
  transform: {
    title: '变换', category: '处理', color: '#7a5aa8',
    inputs: [{ key: 'in', label: '几何', type: 'geometry' }], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { in: '输入的轮廓或实体几何；平移/旋转/缩放后输出' },
    params: [
      { key: 'translate', label: '平移', type: 'vec3', def: [0, 0, 0] },
      { key: 'rotate', label: '旋转°', type: 'vec3', def: [0, 0, 0] },
      { key: 'scale', label: '等比缩放%', type: 'number', def: 100, min: 1 }
    ]
  },
  extrude: {
    title: '挤出', category: '生成', color: '#3f8f6b',
    inputs: [{ key: 'in', label: '轮廓', type: 'geometry' }], outputs: [{ key: 'out', label: '实体', type: 'geometry' }],
    portDocs: { in: '闭合轮廓或文字字形；沿 Z 轴挤出为带倒角的实体' },
    params: [
      { key: 'depth', label: '深度', type: 'number', def: 60, min: 0.5 },
      { key: 'bevel', label: '倒角厚度', type: 'number', def: 6, min: 0 },
      { key: 'bevelSize', label: '倒角尺寸', type: 'number', def: 4, min: 0 }
    ]
  },
  array: {
    title: '线性阵列', category: '分布', color: '#b07a2b',
    inputs: [{ key: 'in', label: '几何', type: 'geometry' }], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { in: '被复制的几何；按步长逐份累加平移/旋转/缩放' },
    params: [
      { key: 'count', label: '数量', type: 'number', def: 3, min: 1, max: 64 },
      { key: 'step', label: '每份平移', type: 'vec3', def: [140, 0, 0] },
      { key: 'rotateStep', label: '每份旋转°', type: 'vec3', def: [0, 0, 0] },
      { key: 'scaleStep', label: '每份缩放%', type: 'number', def: 100, min: 10, max: 400 }
    ]
  },
  radial: {
    title: '环形分布', category: '分布', color: '#b07a2b',
    inputs: [{ key: 'in', label: '几何', type: 'geometry' }], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { in: '被分布的几何；绕 Z 轴均匀摆放到圆周上' },
    params: [
      { key: 'count', label: '数量', type: 'number', def: 8, min: 1, max: 96 },
      { key: 'radius', label: '圆半径', type: 'number', def: 220, min: 0 },
      { key: 'phase', label: '起始角°', type: 'number', def: 0 },
      { key: 'faceCenter', label: '朝向圆心', type: 'enum', options: ['yes', 'no'], def: 'yes' }
    ]
  },
  deform: {
    title: '顶点变形', category: '处理', color: '#7a5aa8',
    inputs: [{ key: 'in', label: '实体', type: 'geometry' }], outputs: [{ key: 'out', label: '变形几何', type: 'geometry' }],
    portDocs: { in: '顶点网格；应用弯曲、扭转与场驱动变形并重算法线' },
    params: [
      { key: 'bend', label: '弯曲°', type: 'number', def: 0 },
      { key: 'twist', label: '扭转°', type: 'number', def: 0 },
      { key: 'fieldId', label: '场图层', type: 'field', def: '' },
      { key: 'fieldStrength', label: '场强度%', type: 'number', def: 100 }
    ]
  },
  boolean: {
    title: '布尔运算', category: '处理', color: '#7a5aa8',
    inputs: [{ key: 'a', label: 'A', type: 'geometry' }, { key: 'b', label: 'B', type: 'geometry' }],
    outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { a: '轮廓 A（作为被运算主体）', b: '轮廓 B（并集/差集/交集的操作数）' },
    params: [{ key: 'op', label: '运算', type: 'enum', options: ['union', 'subtract', 'intersect'], def: 'union' }]
  },
  morph: {
    title: '路径形变', category: '处理', color: '#7a5aa8',
    inputs: [{ key: 'a', label: 'A', type: 'geometry' }, { key: 'b', label: 'B', type: 'geometry' }],
    outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { a: '起始轮廓（可含孔洞）', b: '目标轮廓（孔洞逐一对应）' },
    params: [{ key: 't', label: '形变 0-1', type: 'number', def: 0.5, min: 0, max: 1 }]
  },
  merge: {
    title: '合并', category: '处理', color: '#7a5aa8',
    inputs: [{ key: 'a', label: 'A', type: 'geometry' }, { key: 'b', label: 'B', type: 'geometry' }],
    outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { a: '几何 A', b: '几何 B' },
    params: []
  },
  group: {
    title: '节点组', category: '封装', color: '#5b6b7a',
    inputs: [], outputs: [], params: []
  },
  outDisplay: {
    title: '显示输出', category: '输出', color: '#a83b4a',
    inputs: [{ key: 'in', label: '几何', type: 'geometry' }], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { in: '送往三维几何图层显示、并按材质 / 灯光渲染' },
    params: [{ key: 'label', label: '备注', type: 'string', def: '显示' }]
  },
  outEmitter: {
    title: '发射输出', category: '输出', color: '#a83b4a',
    inputs: [{ key: 'in', label: '几何', type: 'geometry' }], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { in: '作为粒子发射器的几何表面来源' },
    params: [{ key: 'particleLayerId', label: '粒子图层', type: 'layer', def: '' }, { key: 'emitterIndex', label: '发射器序号', type: 'number', def: 0 }]
  },
  outCollider: {
    title: '碰撞输出', category: '输出', color: '#a83b4a',
    inputs: [{ key: 'in', label: '几何', type: 'geometry' }], outputs: [{ key: 'out', label: '几何', type: 'geometry' }],
    portDocs: { in: '作为粒子碰撞体的几何表面来源' },
    params: [{ key: 'particleLayerId', label: '粒子图层', type: 'layer', def: '' }]
  }
};

export function createNode(project, type, opts = {}) {
  const def = NODE_DEFS[type];
  if (!def) throw new Error('未知节点类型 ' + type);
  const params = {};
  for (const p of def.params || []) params[p.key] = opts.params?.[p.key] !== undefined ? deepClone(opts.params[p.key]) : deepClone(p.def);
  const node = {
    id: opts.id || ('n' + (project.nextId++)),
    type, name: opts.name || def.title,
    x: opts.x ?? 100, y: opts.y ?? 100,
    params
  };
  if (type === 'group') { node.inner = { nodes: [], links: [] }; node.inputs = []; node.outputs = []; }
  return node;
}

export function ensureNodeGraph(comp) {
  if (!comp.nodeGraph) comp.nodeGraph = { nodes: [], links: [] };
  return comp.nodeGraph;
}

export function addNode(project, comp, type, opts = {}) {
  const g = ensureNodeGraph(comp);
  const node = createNode(project, type, opts);
  g.nodes.push(node);
  return node;
}

export function removeNode(comp, nodeId) {
  const g = comp.nodeGraph;
  if (!g) return;
  g.nodes = g.nodes.filter(n => n.id !== nodeId);
  g.links = g.links.filter(l => l.fromNode !== nodeId && l.toNode !== nodeId);
}

export function connectNodes(comp, fromNode, fromPort, toNode, toPort) {
  const g = ensureNodeGraph(comp);
  // 一个输入端口只接一根线；同一输出端口可扇出多根
  g.links = g.links.filter(l => !(l.toNode === toNode && l.toPort === toPort));
  const link = { id: 'k' + Math.floor(Math.random() * 1e9), fromNode, fromPort, toNode, toPort };
  g.links.push(link);
  return link;
}

export function disconnectLink(comp, linkId) {
  const g = comp.nodeGraph;
  if (!g) return;
  g.links = g.links.filter(l => l.id !== linkId);
}

export function getNodeInputLinks(comp, nodeId, port) {
  return (comp.nodeGraph?.links || []).filter(l => l.toNode === nodeId && (!port || l.toPort === port));
}

export function getNodeOutputLinks(comp, nodeId, port) {
  return (comp.nodeGraph?.links || []).filter(l => l.fromNode === nodeId && (!port || l.fromPort === port));
}

// 封装节点组：把 selectedIds 包进一个 group 节点，跨边界连线转为组端口
export function encapsulateNodes(project, comp, selectedIds, name = '节点组') {
  const g = ensureNodeGraph(comp);
  const sel = new Set(selectedIds);
  if (sel.size < 1) return null;
  const innerNodes = g.nodes.filter(n => sel.has(n.id));
  const outerNodes = g.nodes.filter(n => !sel.has(n.id));
  const innerSet = new Set(innerNodes.map(n => n.id));
  const innerLinks = [];
  const group = createNode(project, 'group', { name, x: Math.min(...innerNodes.map(n => n.x)) - 20, y: Math.min(...innerNodes.map(n => n.y)) - 20 });
  let inIdx = 0, outIdx = 0;
  const newLinks = [];
  for (const l of g.links) {
    const fromIn = innerSet.has(l.fromNode), toIn = innerSet.has(l.toNode);
    if (fromIn && toIn) { innerLinks.push(l); continue; }
    if (!fromIn && toIn) {
      // 外部 -> 内部：建立组输入端口
      const key = 'in' + (inIdx++);
      group.inputs.push({ key, label: `${l.toPort} ←`, type: 'geometry', innerNode: l.toNode, innerPort: l.toPort });
      newLinks.push({ ...l, toNode: group.id, toPort: key });
      continue;
    }
    if (fromIn && !toIn) {
      const key = 'out' + (outIdx++);
      group.outputs.push({ key, label: `→ ${l.toPort}`, type: 'geometry', innerNode: l.fromNode, innerPort: l.fromPort });
      newLinks.push({ ...l, fromNode: group.id, fromPort: key });
      continue;
    }
    newLinks.push(l);
  }
  // 没有任何下游的输出 -> 暴露为组输出
  const usedInnerOutputs = new Set(innerLinks.map(l => `${l.fromNode}:${l.fromPort}`));
  const consumed = new Set(group.outputs.map(o => `${o.innerNode}:${o.innerPort}`));
  for (const n of innerNodes) {
    const def = NODE_DEFS[n.type];
    const outs = n.type === 'group' ? n.outputs : (def?.outputs || []);
    for (const o of outs) {
      const k = `${n.id}:${o.key}`;
      if (!usedInnerOutputs.has(k) && !consumed.has(k) && n.type !== 'outDisplay' && n.type !== 'outEmitter' && n.type !== 'outCollider') {
        const key = 'out' + (outIdx++);
        group.outputs.push({ key, label: `${n.name}.${o.label}`, type: o.type, innerNode: n.id, innerPort: o.key });
        consumed.add(k);
      }
    }
  }
  group.inner = { nodes: innerNodes, links: innerLinks };
  group.innerOffset = { x: group.x + 260, y: group.y };
  g.nodes = [...outerNodes, group];
  g.links = newLinks;
  return group;
}

export function ungroupNode(project, comp, groupId) {
  const g = ensureNodeGraph(comp);
  const idx = g.nodes.findIndex(n => n.id === groupId);
  if (idx < 0) return false;
  const group = g.nodes[idx];
  if (group.type !== 'group') return false;
  const ox = group.x + 280, oy = group.y;
  for (const n of group.inner.nodes) { n.x += ox; n.y += oy; }
  const inLinks = g.links.filter(l => l.toNode === groupId);
  const outLinks = g.links.filter(l => l.fromNode === groupId);
  const other = g.links.filter(l => l.toNode !== groupId && l.fromNode !== groupId);
  const newLinks = [...other, ...group.inner.links];
  for (const l of inLinks) {
    const port = group.inputs.find(p => p.key === l.toPort);
    if (port) newLinks.push({ ...l, toNode: port.innerNode, toPort: port.innerPort });
  }
  for (const l of outLinks) {
    const port = group.outputs.find(p => p.key === l.fromPort);
    if (port) newLinks.push({ ...l, fromNode: port.innerNode, fromPort: port.innerPort });
  }
  g.nodes.splice(idx, 1, ...group.inner.nodes);
  g.links = newLinks;
  return true;
}

// ---------------- 求值 ----------------

function geoFromContours(contours) {
  const c = cloneContours(contours || []);
  return { contours: c, mesh: flatMeshFromContours(c), bounds: boundsOfContours(c) };
}
function geoFromMesh(mesh, contours = null) {
  return { contours, mesh, bounds: mesh.bounds || computeBounds(mesh.positions) };
}

function starContour(points, w, h, innerRatio) {
  const n = Math.max(3, Math.round(points)) * 2;
  const verts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2;
    const r = i % 2 === 0 ? 1 : innerRatio;
    verts.push([Math.cos(a) * w / 2 * r, Math.sin(a) * h / 2 * r]);
  }
  return makeContour(verts, true);
}

export function graphEvaluator(comp, ctx, graph = null) {
  const g = graph || comp.nodeGraph || { nodes: [], links: [] };
  const cache = new Map();
  const errors = new Map();
  const stack = [];
  const overrides = ctx.overrides || null;
  const findNode = (id) => g.nodes.find(n => n.id === id) || null;

  function evalInput(nodeId, port, defVal = null) {
    if (overrides && overrides.has(nodeId + ':' + port)) return overrides.get(nodeId + ':' + port);
    const link = g.links.find(l => l.toNode === nodeId && l.toPort === port);
    if (!link) return defVal;
    return evalOutput(link.fromNode, link.fromPort);
  }

  function evalOutput(nodeId, port = 'out') {
    const node = findNode(nodeId);
    if (!node) throw new Error('找不到节点 ' + nodeId);
    const isGroup = node.type === 'group';
    const key = isGroup ? 'G:' + nodeId : nodeId + ':' + port;
    if (cache.has(key)) {
      const v = cache.get(key);
      return isGroup ? (v[port] ?? null) : v;
    }
    if (stack.includes(nodeId)) throw new Error('节点图存在循环: ' + stack.map(id => findNode(id)?.name || id).join(' → '));
    stack.push(nodeId);
    try {
      const res = computeNode(node);
      cache.set(key, res);
      return isGroup ? (res[port] ?? null) : res;
    } catch (e) {
      errors.set(nodeId, e.message || String(e));
      throw e;
    } finally {
      stack.pop();
    }
  }

  function computeNode(node) {
    const P = node.params || {};
    switch (node.type) {
      case 'path': {
        if (P.kind === 'ellipse') return geoFromContours([ellipseContour(P.width, P.height)]);
        if (P.kind === 'star') return geoFromContours([starContour(P.points, P.width, P.height, P.innerRatio)]);
        return geoFromContours([rectContour(P.width, P.height, P.roundness || 0)]);
      }
      case 'text': {
        const font = ctx.getFont ? ctx.getFont() : null;
        if (!font) throw new Error('字体未加载');
        const layout = layoutText(font, P.content, { fontSize: P.fontSize, tracking: P.tracking, lineHeight: P.lineHeight, align: 'center' });
        return geoFromContours(layout.glyphs.flatMap(g => g.contours));
      }
      case 'layer': {
        if (!P.layerId) throw new Error('未选择来源图层');
        const geo = ctx.getLayerGeo ? ctx.getLayerGeo(P.layerId) : null;
        if (!geo) throw new Error('来源图层没有可用几何');
        return geo;
      }
      case 'box': return geoFromMesh(boxMesh(P.size[0], P.size[1], P.size[2]));
      case 'cylinder': return geoFromMesh(cylinderMesh(P.radius, P.height, P.segments, P.axis));
      case 'transform': {
        const geo = evalInput(node.id, 'in');
        if (!geo) return null;
        const s = (P.scale ?? 100) / 100;
        const mesh = transformMesh(geo.mesh, { translate: P.translate, rotate: P.rotate, scale: [s, s, s] });
        let contours = null;
        if (geo.contours && Math.abs(P.rotate[0] || 0) < 1e-6 && Math.abs(P.rotate[1] || 0) < 1e-6) {
          const a = (P.rotate[2] || 0) * DEG, co = Math.cos(a), si = Math.sin(a);
          contours = transformContours(geo.contours, (p) => [p[0] * s * co - p[1] * s * si + P.translate[0], p[0] * s * si + p[1] * s * co + P.translate[1]]);
        }
        return geoFromMesh(mesh, contours);
      }
      case 'extrude': {
        const geo = evalInput(node.id, 'in');
        if (!geo) return null;
        const contours = geo.contours || [];
        if (!contours.length) throw new Error('挤出需要轮廓几何输入');
        const mesh = extrudeContours(contours, P.depth, P.bevel, P.bevelSize);
        return geoFromMesh(mesh, contours);
      }
      case 'array': {
        const geo = evalInput(node.id, 'in');
        if (!geo) return null;
        const count = Math.max(1, Math.round(P.count));
        const meshes = [];
        const allContours = [];
        let cur = geo.mesh;
        let curContours = geo.contours;
        const sc = (P.scaleStep ?? 100) / 100;
        for (let k = 0; k < count; k++) {
          meshes.push(cur);
          if (curContours) allContours.push(...curContours);
          if (k === count - 1) break;
          // 累乘变换：平移 step*k、旋转 rotateStep*k、缩放 sc^k（近似按累计参数生成下一份）
          const s = Math.pow(sc, k + 1);
          const t = geo.mesh;
          cur = transformMesh(geo.mesh, {
            translate: [P.step[0] * (k + 1), P.step[1] * (k + 1), P.step[2] * (k + 1)],
            rotate: [P.rotateStep[0] * (k + 1), P.rotateStep[1] * (k + 1), P.rotateStep[2] * (k + 1)],
            scale: [s, s, s]
          });
          if (geo.contours && Math.abs(P.rotateStep[0]) < 1e-6 && Math.abs(P.rotateStep[1]) < 1e-6) {
            const a = (P.rotateStep[2] * (k + 1)) * DEG, co = Math.cos(a) * s, si = Math.sin(a) * s;
            curContours = transformContours(geo.contours, (p) => [p[0] * co - p[1] * si + P.step[0] * (k + 1), p[0] * si + p[1] * co + P.step[1] * (k + 1)]);
          } else curContours = null;
          void t;
        }
        const mesh = mergeMeshes(meshes);
        return geoFromMesh(mesh, allContours.length ? allContours : null);
      }
      case 'radial': {
        const geo = evalInput(node.id, 'in');
        if (!geo) return null;
        const count = Math.max(1, Math.round(P.count));
        const meshes = [];
        const allContours = [];
        for (let k = 0; k < count; k++) {
          const angDeg = (P.phase || 0) + k / count * 360;
          const ang = angDeg * DEG;
          const tx = Math.cos(ang) * P.radius, ty = Math.sin(ang) * P.radius;
          const zRot = P.faceCenter === 'yes' ? angDeg + 90 : (P.phase || 0);
          // 位置在圆周上，朝向圆心：几何自身 +x 对准径向
          const rotZ = P.faceCenter === 'yes' ? angDeg + 180 : angDeg;
          meshes.push(transformMesh(geo.mesh, { translate: [tx, ty, 0], rotate: [0, 0, rotZ], scale: [1, 1, 1] }));
          if (geo.contours) {
            const a = rotZ * DEG, co = Math.cos(a), si = Math.sin(a);
            allContours.push(...transformContours(geo.contours, (p) => [p[0] * co - p[1] * si + tx, p[0] * si + p[1] * co + ty]));
          }
          void zRot;
        }
        return geoFromMesh(mergeMeshes(meshes), geo.contours ? allContours : null);
      }
      case 'deform': {
        const geo = evalInput(node.id, 'in');
        if (!geo) return null;
        let field = null, strength = 0;
        if (P.fieldId && ctx.resolveField) {
          field = ctx.resolveField(P.fieldId);
          strength = P.fieldStrength ?? 100;
        }
        const mesh = deformMesh(geo.mesh, {
          bendDeg: P.bend || 0, twistDeg: P.twist || 0,
          fieldFn: field ? (p) => { const f = sampleResolvedField(field, p); return [f[0] * strength / 100, f[1] * strength / 100, 0]; } : null
        });
        return geoFromMesh(mesh, null);
      }
      case 'boolean': {
        const a = evalInput(node.id, 'a'), b = evalInput(node.id, 'b');
        if (!a || !b) return a || b || null;
        if (!a.contours || !b.contours) throw new Error('布尔运算需要轮廓几何');
        return geoFromContours(booleanContours(a.contours, b.contours, P.op || 'union'));
      }
      case 'morph': {
        const a = evalInput(node.id, 'a'), b = evalInput(node.id, 'b');
        if (!a || !b) return a || b || null;
        if (!a.contours || !b.contours) throw new Error('路径形变需要轮廓几何');
        return geoFromContours(morphContours(a.contours, b.contours, Math.max(0, Math.min(1, P.t ?? 0.5))));
      }
      case 'merge': {
        const a = evalInput(node.id, 'a'), b = evalInput(node.id, 'b');
        if (!a) return b || null; if (!b) return a || null;
        const mesh = mergeMeshes([a.mesh, b.mesh]);
        const contours = a.contours && b.contours ? [...a.contours, ...b.contours] : null;
        return geoFromMesh(mesh, contours);
      }
      case 'group': {
        // 组输入端口 <- 外部连线值
        const ov = new Map();
        for (const inp of node.inputs || []) {
          let v = null;
          try { v = evalInput(node.id, inp.key); } catch (e) { errors.set(node.id, e.message); }
          if (v !== null && v !== undefined) ov.set(inp.innerNode + ':' + inp.innerPort, v);
        }
        const innerEv = graphEvaluator(comp, { ...ctx, overrides: ov }, node.inner);
        const results = {};
        for (const out of node.outputs || []) {
          try { results[out.key] = innerEv.evalOutput(out.innerNode, out.innerPort); }
          catch (e) { errors.set(node.id, e.message); results[out.key] = null; }
        }
        return results;
      }
      case 'outDisplay': case 'outEmitter': case 'outCollider':
        return evalInput(node.id, 'in');
      default:
        throw new Error('未知节点类型 ' + node.type);
    }
  }

  function evalPort(nodeId, port = 'out') {
    return evalOutput(nodeId, port);
  }

  return { evalOutput: evalPort, evalNode: evalPort, errors, cache };
}

// 查找连接到某消费者节点的几何（输出节点会透传输入）
export function evalNodeGeo(comp, nodeId, ctx) {
  if (!nodeId || !comp.nodeGraph) return null;
  const exists = findNodeRecursive(comp.nodeGraph, nodeId);
  if (!exists) return null;
  try {
    const ev = graphEvaluator(comp, ctx);
    return ev.evalNode(nodeId, exists.port || 'out');
  } catch (e) {
    return null;
  }
}

function findNodeRecursive(graph, nodeId, port = null) {
  for (const n of graph.nodes || []) {
    if (n.id === nodeId) return { node: n, port };
    if (n.type === 'group') {
      // 组端口映射
      for (const o of n.outputs || []) if (o.innerNode === nodeId) return { node: n, port: o.key };
    }
  }
  return null;
}