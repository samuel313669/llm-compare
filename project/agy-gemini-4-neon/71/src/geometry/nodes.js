// Procedural Node Graph Evaluator:
// - Typed Ports: 'scalar', 'vector', 'color', 'geometry', 'field'
// - Supports branching (one output -> multiple consumers: Display, Deform, Emitter, Collider),
//   duplication, and Node Group (Subgraph) encapsulation!
// - Evaluates live from actual project layers, shapes, text glyphs, fields, and keyframes.

import { layoutTextGeometry } from '../core/fonts.js';
import { flattenBezierPath, trimContours, repeatContours, computeContoursBounds } from './bezier.js';
import { booleanContours } from './boolean2d.js';
import { extrudeContoursToMesh, buildSubdividedBoxMesh, buildSphereMesh, buildAnvilMesh, buildHammerMesh, createEmptyMesh } from './extrude.js';
import { deformMesh3D, collectEvaluatedFields } from './deform.js';
import { evaluateProperty } from '../core/expressions.js';
import { evalLayerWorldMatrix, nextId } from '../core/project.js';
import { clamp, mulberry32, v3Norm } from '../core/math.js';

export const PORT_TYPES = {
  scalar:   { label: '标量', color: '#4dabf7' },
  vector:   { label: '向量', color: '#cc5de8' },
  color:    { label: '颜色', color: '#ffd43b' },
  geometry: { label: '几何', color: '#ff922b' },
  field:    { label: '空间场', color: '#38d9a9' },
};

export const NODE_CATALOG = {
  TextSource: {
    title: '文字几何源',
    category: '输入',
    color: '#e03131',
    inputs: [],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaultParams: { layerId: '', fallbackText: '锻', font: 'serif', fontSize: 320 },
  },
  ShapeSource: {
    title: '形状几何源',
    category: '输入',
    color: '#1971c2',
    inputs: [],
    outputs: [{ id: 'geo', label: '轮廓几何', type: 'geometry' }],
    defaultParams: { layerId: '', kind: 'rect', width: 220, height: 140 },
  },
  ScalarValue: {
    title: '标量参数',
    category: '参数',
    color: '#1c7ed6',
    inputs: [],
    outputs: [{ id: 'val', label: '数值', type: 'scalar' }],
    defaultParams: { value: 76, min: 0, max: 300 },
  },
  TrimGeo: {
    title: '修剪路径',
    category: '轮廓处理',
    color: '#f08c00',
    inputs: [
      { id: 'geo', label: '输入轮廓', type: 'geometry' },
      { id: 'end', label: '终点 %', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '修剪结果', type: 'geometry' }],
    defaultParams: { start: 0, end: 100, offset: 0, driveLayerId: '' },
  },
  RepeaterGeo: {
    title: '几何重复器',
    category: '轮廓处理',
    color: '#e8590c',
    inputs: [
      { id: 'geo', label: '输入轮廓', type: 'geometry' },
      { id: 'copies', label: '副本数', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '阵列轮廓', type: 'geometry' }],
    defaultParams: { copies: 3, offsetX: 80, offsetY: 0, rotation: 0, scale: 100 },
  },
  BooleanGeo: {
    title: '布尔运算',
    category: '轮廓处理',
    color: '#d9480f',
    inputs: [
      { id: 'geoA', label: '几何 A', type: 'geometry' },
      { id: 'geoB', label: '几何 B', type: 'geometry' },
    ],
    outputs: [{ id: 'geo', label: '布尔结果', type: 'geometry' }],
    defaultParams: { mode: 'union' }, // 'union' | 'subtract' | 'intersect'
  },
  TransformGeo: {
    title: '几何变换',
    category: '变换',
    color: '#9c36b5',
    inputs: [
      { id: 'geo', label: '输入几何', type: 'geometry' },
      { id: 'offset', label: '偏移向量', type: 'vector' },
    ],
    outputs: [{ id: 'geo', label: '变换结果', type: 'geometry' }],
    defaultParams: { tx: 0, ty: 0, tz: 0, rotZ: 0, scale: 100 },
  },
  FieldNode: {
    title: '空间场源',
    category: '空间场',
    color: '#099268',
    inputs: [
      { id: 'strength', label: '强度', type: 'scalar' },
    ],
    outputs: [{ id: 'field', label: '场数据', type: 'field' }],
    defaultParams: { layerId: '', fieldType: 'falloff', strength: 45, radius: 240, falloff: 2.0 },
  },
  FieldBlend: {
    title: '空间场混合',
    category: '空间场',
    color: '#0ca678',
    inputs: [
      { id: 'fieldA', label: '场 A', type: 'field' },
      { id: 'fieldB', label: '场 B', type: 'field' },
    ],
    outputs: [{ id: 'field', label: '混合场', type: 'field' }],
    defaultParams: { mode: 'add' },
  },
  Extrude3D: {
    title: '三维挤出实体',
    category: '三维生成',
    color: '#e67700',
    inputs: [
      { id: 'geo', label: '输入轮廓', type: 'geometry' },
      { id: 'depth', label: '挤出深度', type: 'scalar' },
      { id: 'bevel', label: '倒角尺寸', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '三维实体', type: 'geometry' }],
    defaultParams: { depth: 82, bevel: 8, bevelSegments: 3, subdivideStep: 28, driveLayerId: '' },
  },
  Deform3D: {
    title: '三维变形器',
    category: '变形',
    color: '#2b8a3e',
    inputs: [
      { id: 'geo', label: '三维实体', type: 'geometry' },
      { id: 'field', label: '驱动空间场', type: 'field' },
      { id: 'bend', label: '弯曲角度', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '变形后实体', type: 'geometry' }],
    defaultParams: { bend: 0, twist: 0, driveLayerId: '' },
  },
  ScatterPoints: {
    title: '表面点分布',
    category: '粒子/分布',
    color: '#f59f00',
    inputs: [
      { id: 'geo', label: '源几何', type: 'geometry' },
      { id: 'count', label: '点数', type: 'scalar' },
    ],
    outputs: [{ id: 'geo', label: '点集几何', type: 'geometry' }],
    defaultParams: { count: 48, seed: 71 },
  },
  GeoOutput: {
    title: '输出接口',
    category: '输出',
    color: '#495057',
    inputs: [
      { id: 'geo', label: '最终几何', type: 'geometry' },
      { id: 'color', label: '附加色', type: 'color' },
    ],
    outputs: [{ id: 'geo', label: '透传输出', type: 'geometry' }],
    defaultParams: { tag: '主字块输出' },
  },
  GroupNode: {
    title: '封装节点组',
    category: '封装',
    color: '#5f3dc4',
    inputs: [{ id: 'inGeo', label: '组输入', type: 'geometry' }, { id: 'inField', label: '组空间场', type: 'field' }],
    outputs: [{ id: 'outGeo', label: '组输出', type: 'geometry' }],
    defaultParams: { groupName: '自定义节点组', subgraph: { nodes: [], edges: [] } },
  },
};

export function createNode(type, x = 80, y = 80, paramsOverride = {}, customId = null) {
  const def = NODE_CATALOG[type] || NODE_CATALOG.GeoOutput;
  return {
    id: customId || nextId('nd'),
    type,
    title: paramsOverride.title || def.title,
    x,
    y,
    params: { ...JSON.parse(JSON.stringify(def.defaultParams)), ...paramsOverride },
  };
}

// Encapsulate a subset of selected nodes into a reusable GroupNode preserving external connections!
export function encapsulateNodesIntoGroup(graph, nodeIds, groupName = '锻造节点组') {
  const idSet = new Set(nodeIds);
  const subNodes = graph.nodes.filter(n => idSet.has(n.id));
  if (subNodes.length === 0) return null;

  const cx = subNodes.reduce((s, n) => s + n.x, 0) / subNodes.length;
  const cy = subNodes.reduce((s, n) => s + n.y, 0) / subNodes.length;

  const internalEdges = [];
  const incomingEdges = [];
  const outgoingEdges = [];
  const remainingEdges = [];

  for (const e of graph.edges) {
    const fromIn = idSet.has(e.fromNode);
    const toIn = idSet.has(e.toNode);
    if (fromIn && toIn) internalEdges.push({ ...e });
    else if (!fromIn && toIn) incomingEdges.push({ ...e });
    else if (fromIn && !toIn) outgoingEdges.push({ ...e });
    else remainingEdges.push({ ...e });
  }

  const groupNode = createNode('GroupNode', cx, cy, {
    title: groupName,
    groupName,
    subgraph: {
      nodes: JSON.parse(JSON.stringify(subNodes)),
      edges: internalEdges,
      entryLinks: incomingEdges.map(e => ({ toNode: e.toNode, toPort: e.toPort })),
      exitLinks: outgoingEdges.map(e => ({ fromNode: e.fromNode, fromPort: e.fromPort })),
    },
  });

  graph.nodes = graph.nodes.filter(n => !idSet.has(n.id));
  graph.nodes.push(groupNode);
  graph.edges = remainingEdges;

  // Reconnect external wires to the group node
  for (const ie of incomingEdges) {
    const targetPort = (NODE_CATALOG[subNodes.find(n => n.id === ie.toNode)?.type]?.inputs?.find(p => p.id === ie.toPort)?.type === 'field')
      ? 'inField' : 'inGeo';
    graph.edges.push({ id: nextId('ed'), fromNode: ie.fromNode, fromPort: ie.fromPort, toNode: groupNode.id, toPort: targetPort });
  }
  for (const oe of outgoingEdges) {
    graph.edges.push({ id: nextId('ed'), fromNode: groupNode.id, fromPort: 'outGeo', toNode: oe.toNode, toPort: oe.toPort });
  }
  return groupNode;
}

// Helper: extract 2D contours from a project layer (shape or text) at time t
export function extractLayerContours2D(comp, layer, t, nodeResults = null) {
  if (!layer) return [];
  if (layer.type === 'text') {
    const tx = layer.text;
    const fontSize = evaluateProperty(comp, layer, tx.fontSize, 'text.fontSize', t);
    const letterSpacing = evaluateProperty(comp, layer, tx.letterSpacing, 'text.letterSpacing', t);
    const anim = tx.animator;
    const animState = anim && anim.enabled ? {
      enabled: true,
      basedOn: anim.basedOn || 'character',
      start: evaluateProperty(comp, layer, anim.start, 'text.animator.start', t),
      end: evaluateProperty(comp, layer, anim.end, 'text.animator.end', t),
      offset: evaluateProperty(comp, layer, anim.offset, 'text.animator.offset', t),
      softness: evaluateProperty(comp, layer, anim.softness, 'text.animator.softness', t),
      position: evaluateProperty(comp, layer, anim.position, 'text.animator.position', t),
      rotation: evaluateProperty(comp, layer, anim.rotation, 'text.animator.rotation', t),
      scale: evaluateProperty(comp, layer, anim.scale, 'text.animator.scale', t),
      opacity: evaluateProperty(comp, layer, anim.opacity, 'text.animator.opacity', t),
    } : null;
    const layout = layoutTextGeometry({
      content: tx.content,
      font: tx.font,
      fontSize,
      lineHeight: tx.lineHeight,
      letterSpacing,
      align: tx.align,
    }, animState);
    return layout.contours;
  }

  if (layer.type === 'shape') {
    const sh = layer.shape;
    let contours = [];
    if (sh.sourceNodeId && nodeResults && nodeResults.has(sh.sourceNodeId)) {
      const nr = nodeResults.get(sh.sourceNodeId);
      if (nr?.geo?.contours) contours = nr.geo.contours.map(c => ({ ...c, points: c.points.map(p => [p[0], p[1]]) }));
    } else if (sh.sourceLayerId) {
      const srcL = comp.layers.find(l => l.id === sh.sourceLayerId);
      if (srcL && srcL.id !== layer.id) contours = extractLayerContours2D(comp, srcL, t, nodeResults);
    } else {
      // Flatten shape items (supporting animated path morphing!)
      for (const item of (sh.items || [])) {
        const pathVal = evaluateShapePathProp(comp, layer, item.path, `shape.${item.id}.path`, t);
        const flat = flattenBezierPath(pathVal, 14);
        if (flat.points.length >= 2) {
          contours.push({ points: flat.points, closed: flat.closed, opacity: 1, itemId: item.id });
        }
      }
    }

    // Apply shape operators in their exact user-configured order!
    for (const op of (sh.ops || [])) {
      if (!op.enabled) continue;
      if (op.type === 'trimPaths') {
        const st = evaluateProperty(comp, layer, op.params.start, `shapeOp.${op.id}.start`, t);
        const en = evaluateProperty(comp, layer, op.params.end, `shapeOp.${op.id}.end`, t);
        const off = evaluateProperty(comp, layer, op.params.offset, `shapeOp.${op.id}.offset`, t);
        contours = trimContours(contours, st, en, off);
      } else if (op.type === 'repeater') {
        const copies = evaluateProperty(comp, layer, op.params.copies, `shapeOp.${op.id}.copies`, t);
        const ox = evaluateProperty(comp, layer, op.params.offsetX, `shapeOp.${op.id}.offsetX`, t);
        const oy = evaluateProperty(comp, layer, op.params.offsetY, `shapeOp.${op.id}.offsetY`, t);
        const rot = evaluateProperty(comp, layer, op.params.rotation, `shapeOp.${op.id}.rotation`, t);
        const scl = evaluateProperty(comp, layer, op.params.scale, `shapeOp.${op.id}.scale`, t);
        contours = repeatContours(contours, copies, ox, oy, rot, scl);
      } else if (op.type === 'boolean') {
        // Combine first group vs remaining contours using exact 2D polygon boolean!
        if (contours.length >= 2) {
          let acc = [contours[0]];
          for (let i = 1; i < contours.length; i++) {
            acc = booleanContours(acc, [contours[i]], op.mode || 'union');
          }
          contours = acc;
        }
      }
    }
    return contours;
  }

  return [];
}

// Helper for animated Bezier path morphing!
import { evalPropKeyframes } from '../core/animation.js';
import { morphBezierPaths } from './bezier.js';

export function evaluateShapePathProp(comp, layer, prop, propPath, t) {
  if (!prop) return { closed: true, vertices: [] };
  if (!prop.animated || !prop.keyframes || prop.keyframes.length <= 1) {
    return prop.keyframes?.length === 1 ? prop.keyframes[0].value : prop.value;
  }
  return evalPropKeyframes(prop, t, (a, b, progress) => morphBezierPaths(a, b, progress));
}

// Evaluate an entire composition's Node Graph at time t!
// Returns Map<nodeId, { geo, field, scalar, vector, color, summary, error }>
export function evaluateNodeGraph(comp, t, graphOverride = null, externalInputs = null) {
  const graph = graphOverride || comp.nodeGraph;
  const results = new Map();
  if (!graph || !graph.nodes || graph.nodes.length === 0) return results;

  const nodeById = new Map(graph.nodes.map(n => [n.id, n]));
  const visiting = new Set();

  const getInputEdge = (nodeId, portId) => graph.edges.find(e => e.toNode === nodeId && e.toPort === portId);

  const evalNode = (nodeId) => {
    if (results.has(nodeId)) return results.get(nodeId);
    const node = nodeById.get(nodeId);
    if (!node) return {};
    if (visiting.has(nodeId)) {
      const errOut = { error: '检测到节点循环连线', summary: '循环错误' };
      results.set(nodeId, errOut);
      return errOut;
    }
    visiting.add(nodeId);

    const readInput = (portId) => {
      const edge = getInputEdge(nodeId, portId);
      if (!edge) return undefined;
      const srcRes = evalNode(edge.fromNode);
      return srcRes?.[edge.fromPort] ?? srcRes?.geo ?? srcRes?.field ?? srcRes?.val;
    };

    const p = node.params || {};
    let out = {};

    try {
      if (node.type === 'TextSource') {
        const layer = comp.layers.find(l => l.id === p.layerId || l.name === p.layerId);
        const contours = layer
          ? extractLayerContours2D(comp, layer, t)
          : layoutTextGeometry({ content: p.fallbackText || '锻', font: p.font || 'serif', fontSize: p.fontSize || 320 }).contours;
        out = {
          geo: { kind: 'contours', contours, bounds: computeContoursBounds(contours) },
          summary: `${layer ? layer.text?.content : (p.fallbackText || '锻')} · ${contours.length} 轮廓`,
        };
      } else if (node.type === 'ShapeSource') {
        const layer = comp.layers.find(l => l.id === p.layerId || l.name === p.layerId);
        let contours;
        if (layer) {
          contours = extractLayerContours2D(comp, layer, t);
        } else {
          const hw = (p.width || 220) * 0.5, hh = (p.height || 140) * 0.5;
          contours = [{ points: [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]], closed: true, opacity: 1 }];
        }
        out = {
          geo: { kind: 'contours', contours, bounds: computeContoursBounds(contours) },
          summary: `形状 · ${contours.length} 轮廓`,
        };
      } else if (node.type === 'ScalarValue') {
        const v = Number(p.value) || 0;
        out = { val: v, summary: `${v.toFixed(1)}` };
      } else if (node.type === 'TrimGeo') {
        const inGeo = readInput('geo');
        let endPct = readInput('end');
        let startPct = p.start ?? 0;
        let offsetDeg = p.offset ?? 0;
        if (p.driveLayerId) {
          const dl = comp.layers.find(l => l.id === p.driveLayerId || l.name === p.driveLayerId);
          const trimOp = dl?.shape?.ops?.find(o => o.type === 'trimPaths');
          if (trimOp) {
            startPct = evaluateProperty(comp, dl, trimOp.params.start, `shapeOp.${trimOp.id}.start`, t);
            endPct = evaluateProperty(comp, dl, trimOp.params.end, `shapeOp.${trimOp.id}.end`, t);
            offsetDeg = evaluateProperty(comp, dl, trimOp.params.offset, `shapeOp.${trimOp.id}.offset`, t);
          }
        }
        if (endPct === undefined) endPct = p.end ?? 100;
        const contours = inGeo?.contours ? trimContours(inGeo.contours, startPct, endPct, offsetDeg) : [];
        out = {
          geo: { kind: 'contours', contours, bounds: computeContoursBounds(contours) },
          summary: `修剪 ${startPct.toFixed(0)}%→${Number(endPct).toFixed(0)}% (${contours.length} 段)`,
        };
      } else if (node.type === 'RepeaterGeo') {
        const inGeo = readInput('geo');
        const copies = readInput('copies') ?? p.copies ?? 3;
        const contours = inGeo?.contours ? repeatContours(inGeo.contours, copies, p.offsetX || 0, p.offsetY || 0, p.rotation || 0, p.scale ?? 100) : [];
        out = {
          geo: { kind: 'contours', contours, bounds: computeContoursBounds(contours) },
          summary: `重复 ×${Math.round(copies)} (${contours.length} 轮廓)`,
        };
      } else if (node.type === 'BooleanGeo') {
        const a = readInput('geoA');
        const b = readInput('geoB');
        const contours = booleanContours(a?.contours || [], b?.contours || [], p.mode || 'union');
        out = {
          geo: { kind: 'contours', contours, bounds: computeContoursBounds(contours) },
          summary: `${p.mode || 'union'} · ${contours.length} 轮廓`,
        };
      } else if (node.type === 'TransformGeo') {
        const inGeo = readInput('geo');
        const offVec = readInput('offset');
        const tx = (offVec?.[0] ?? p.tx ?? 0), ty = (offVec?.[1] ?? p.ty ?? 0), tz = (offVec?.[2] ?? p.tz ?? 0);
        const rad = (p.rotZ || 0) * Math.PI / 180;
        const sc = (p.scale ?? 100) / 100;
        const cR = Math.cos(rad), sR = Math.sin(rad);
        if (inGeo?.kind === 'mesh3d' && inGeo.mesh) {
          const m = {
            ...inGeo.mesh,
            positions: new Float32Array(inGeo.mesh.positions),
            normals: new Float32Array(inGeo.mesh.normals),
          };
          for (let i = 0; i < m.positions.length; i += 3) {
            const x = m.positions[i] * sc, y = m.positions[i + 1] * sc, z = m.positions[i + 2] * sc;
            m.positions[i] = x * cR - y * sR + tx;
            m.positions[i + 1] = x * sR + y * cR + ty;
            m.positions[i + 2] = z + tz;
          }
          out = { geo: { kind: 'mesh3d', mesh: m }, summary: `3D 变换 (${m.triangleCount} 面)` };
        } else if (inGeo?.contours) {
          const contours = inGeo.contours.map(c => ({
            ...c,
            points: c.points.map(([x, y]) => [x * sc * cR - y * sc * sR + tx, x * sc * sR + y * sc * cR + ty]),
          }));
          out = { geo: { kind: 'contours', contours, bounds: computeContoursBounds(contours) }, summary: `2D 变换 (${contours.length} 轮廓)` };
        }
      } else if (node.type === 'FieldNode') {
        const strIn = readInput('strength');
        let fieldList = [];
        if (p.layerId) {
          fieldList = collectEvaluatedFields(comp, [p.layerId], t);
          if (strIn !== undefined && fieldList[0]) fieldList[0].strength = strIn;
        } else {
          fieldList = [{
            id: node.id, name: node.title, type: p.fieldType || 'falloff', blendMode: 'add',
            pos: [comp.width * 0.5, comp.height * 0.5, 0],
            strength: strIn ?? (p.strength ?? 45),
            radius: p.radius ?? 240,
            falloff: p.falloff ?? 2.0,
            frequency: 0.015,
            direction: [0, 0, 1],
            seed: 71,
            time: t,
          }];
        }
        out = {
          field: fieldList,
          summary: `${fieldList[0]?.type || p.fieldType} · 强度 ${(fieldList[0]?.strength ?? 0).toFixed(1)}`,
        };
      } else if (node.type === 'FieldBlend') {
        const fA = readInput('fieldA') || [];
        const fB = readInput('fieldB') || [];
        const mode = p.mode || 'add';
        const merged = [
          ...fA.map(f => ({ ...f })),
          ...fB.map(f => ({ ...f, blendMode: mode })),
        ];
        out = { field: merged, summary: `混合 (${mode}) · ${merged.length} 场` };
      } else if (node.type === 'Extrude3D') {
        const inGeo = readInput('geo');
        let depth = readInput('depth');
        let bevel = readInput('bevel');
        if (p.driveLayerId) {
          const dl = comp.layers.find(l => l.id === p.driveLayerId || l.name === p.driveLayerId);
          if (dl?.geo3d) {
            if (depth === undefined) depth = evaluateProperty(comp, dl, dl.geo3d.extrudeDepth, 'geo3d.extrudeDepth', t);
            if (bevel === undefined) bevel = evaluateProperty(comp, dl, dl.geo3d.bevelSize, 'geo3d.bevelSize', t);
          }
        }
        depth = depth ?? p.depth ?? 76;
        bevel = bevel ?? p.bevel ?? 8;
        const mesh = inGeo?.contours
          ? extrudeContoursToMesh(inGeo.contours, { depth, bevelSize: bevel, bevelSegments: p.bevelSegments ?? 3, subdivideStep: p.subdivideStep ?? 28 })
          : createEmptyMesh();
        out = {
          geo: { kind: 'mesh3d', mesh, sourceContours: inGeo?.contours || [] },
          summary: `挤出 ${Number(depth).toFixed(0)}px · ${mesh.vertexCount} 点 / ${mesh.triangleCount} 面`,
        };
      } else if (node.type === 'Deform3D') {
        const inGeo = readInput('geo');
        const inFields = readInput('field') || [];
        let bend = readInput('bend');
        let twist = p.twist ?? 0;
        let worldMatrix = null;
        if (p.driveLayerId) {
          const dl = comp.layers.find(l => l.id === p.driveLayerId || l.name === p.driveLayerId);
          if (dl?.geo3d) {
            if (bend === undefined) bend = evaluateProperty(comp, dl, dl.geo3d.bend, 'geo3d.bend', t);
            twist = evaluateProperty(comp, dl, dl.geo3d.twist, 'geo3d.twist', t);
            worldMatrix = evalLayerWorldMatrix(comp, dl, t).worldMatrix;
          }
        }
        if (bend === undefined) bend = p.bend ?? 0;
        let mesh = inGeo?.mesh || createEmptyMesh();
        if (mesh.vertexCount > 0) {
          mesh = deformMesh3D(mesh, { bend, twist, fields: inFields, worldMatrix });
        }
        out = {
          geo: { kind: 'mesh3d', mesh },
          summary: `变形 (${inFields.length} 场 · 弯${Number(bend).toFixed(0)}°) · ${mesh.triangleCount} 面`,
        };
      } else if (node.type === 'ScatterPoints') {
        const inGeo = readInput('geo');
        const count = clamp(Math.round(readInput('count') ?? p.count ?? 48), 1, 500);
        const rng = mulberry32(p.seed || 71);
        const points = [];
        if (inGeo?.mesh && inGeo.mesh.vertexCount > 0) {
          const pos = inGeo.mesh.positions;
          for (let i = 0; i < count; i++) {
            const vi = Math.floor(rng() * inGeo.mesh.vertexCount) * 3;
            points.push([pos[vi], pos[vi + 1], pos[vi + 2]]);
          }
        } else if (inGeo?.contours?.length) {
          for (let i = 0; i < count; i++) {
            const c = inGeo.contours[Math.floor(rng() * inGeo.contours.length)];
            if (c.points.length) {
              const pt = c.points[Math.floor(rng() * c.points.length)];
              points.push([pt[0], pt[1], 0]);
            }
          }
        }
        out = { geo: { kind: 'points', points }, summary: `散布 ${points.length} 点` };
      } else if (node.type === 'GeoOutput') {
        const inGeo = readInput('geo');
        const stat = inGeo?.mesh ? `${inGeo.mesh.triangleCount} 面` : inGeo?.contours ? `${inGeo.contours.length} 轮廓` : '空';
        out = { geo: inGeo || null, summary: `${p.tag || '输出'} · ${stat}` };
      } else if (node.type === 'GroupNode') {
        const sub = p.subgraph;
        if (sub && sub.nodes && sub.nodes.length > 0) {
          const inGeo = readInput('inGeo');
          const inField = readInput('inField');
          // Clone subgraph and inject virtual input nodes if needed
          const tempNodes = sub.nodes.map(n => ({ ...n }));
          const tempEdges = sub.edges.map(e => ({ ...e }));
          if (inGeo && sub.entryLinks) {
            tempNodes.push({ id: '__grp_in_geo', type: '__Inject', params: { val: { geo: inGeo } } });
            for (const el of sub.entryLinks) {
              tempEdges.push({ id: '__e_g', fromNode: '__grp_in_geo', fromPort: 'geo', toNode: el.toNode, toPort: el.toPort });
            }
          }
          if (inField && sub.entryLinks) {
            tempNodes.push({ id: '__grp_in_fld', type: '__Inject', params: { val: { field: inField } } });
            for (const el of sub.entryLinks) {
              if (el.toPort === 'field' || el.toPort === 'fieldA' || el.toPort === 'fieldB') {
                tempEdges.push({ id: '__e_f', fromNode: '__grp_in_fld', fromPort: 'field', toNode: el.toNode, toPort: el.toPort });
              }
            }
          }
          const subRes = evaluateNodeGraph(comp, t, { nodes: tempNodes, edges: tempEdges });
          const exitLink = sub.exitLinks?.[0];
          const lastId = exitLink ? exitLink.fromNode : sub.nodes[sub.nodes.length - 1].id;
          const finalOut = subRes.get(lastId) || {};
          out = { outGeo: finalOut.geo, geo: finalOut.geo, summary: `组(${sub.nodes.length}节点) · ${finalOut.summary || ''}` };
        } else {
          out = { outGeo: readInput('inGeo'), geo: readInput('inGeo'), summary: '空节点组' };
        }
      } else if (node.type === '__Inject') {
        out = p.val || {};
      }
    } catch (err) {
      out = { error: err?.message || String(err), summary: '求值错误' };
    }

    visiting.delete(nodeId);
    results.set(nodeId, out);
    return out;
  };

  for (const n of graph.nodes) {
    evalNode(n.id);
  }
  return results;
}
