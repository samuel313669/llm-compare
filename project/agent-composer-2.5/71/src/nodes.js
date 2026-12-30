import { uid, clone } from "./math.js";
import { rectPath, ellipsePath, trimPaths, repeaterPaths, rasterBoolean, morphPaths, clonePaths } from "./geom.js";
import { extrudePaths } from "./mesh.js";
import { textToPaths } from "./text.js";

export const NODE_DEFS = {
  rect: { name: "矩形", ins: [], outs: [{ id: "path", type: "path" }], params: { w: 160, h: 100 } },
  ellipse: { name: "椭圆", ins: [], outs: [{ id: "path", type: "path" }], params: { rx: 80, ry: 50 } },
  text: { name: "文字轮廓", ins: [], outs: [{ id: "path", type: "path" }], params: { content: "锻", size: 180 } },
  layerPath: { name: "图层路径", ins: [], outs: [{ id: "path", type: "path" }], params: { layerId: "" } },
  trim: { name: "修剪路径", ins: [{ id: "path", type: "path" }], outs: [{ id: "path", type: "path" }], params: { start: 0, end: 100, offset: 0 } },
  repeater: { name: "重复器", ins: [{ id: "path", type: "path" }], outs: [{ id: "path", type: "path" }], params: { copies: 4, dx: 40, dy: 0, rot: 8 } },
  boolean: { name: "布尔", ins: [{ id: "a", type: "path" }, { id: "b", type: "path" }], outs: [{ id: "path", type: "path" }], params: { op: "union" } },
  morph: { name: "路径形变", ins: [{ id: "a", type: "path" }, { id: "b", type: "path" }], outs: [{ id: "path", type: "path" }], params: { t: 0 } },
  transform: { name: "变换", ins: [{ id: "path", type: "path" }], outs: [{ id: "path", type: "path" }], params: { x: 0, y: 0, r: 0, s: 100 } },
  extrude: { name: "挤出", ins: [{ id: "path", type: "path" }], outs: [{ id: "mesh", type: "mesh" }], params: { depth: 40, bevel: 4 } },
  display: { name: "显示", ins: [{ id: "geom", type: "any" }], outs: [], params: {} },
  emit: { name: "发射", ins: [{ id: "geom", type: "any" }], outs: [{ id: "geom", type: "any" }], params: {} },
  collide: { name: "碰撞", ins: [{ id: "mesh", type: "mesh" }], outs: [{ id: "mesh", type: "mesh" }], params: {} },
  field: { name: "场", ins: [], outs: [{ id: "field", type: "field" }], params: { kind: "falloff", radius: 240 } },
  group: { name: "节点组", ins: [{ id: "in", type: "any" }], outs: [{ id: "out", type: "any" }], params: {} },
};

export function createNode(type, x = 80, y = 80) {
  const def = NODE_DEFS[type];
  return { id: uid("nd"), type, name: def.name, x, y, params: clone(def.params), groupId: null };
}

export function evaluateGraph(graph, ctx) {
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];
  const memo = new Map();
  const visiting = new Set();
  const results = {};

  const inputOf = (nodeId, port) => {
    const e = edges.find((ed) => ed.to === nodeId && ed.toPort === port);
    if (!e) return null;
    return evalNode(e.from);
  };

  function evalNode(id) {
    if (memo.has(id)) return memo.get(id);
    if (visiting.has(id)) return { type: "error", error: "节点循环" };
    visiting.add(id);
    const node = nodes.find((n) => n.id === id);
    if (!node) { visiting.delete(id); return null; }
    const p = node.params || {};
    let out = null;
    try {
      if (node.type === "rect") out = { type: "path", paths: [rectPath(-p.w / 2, -p.h / 2, p.w, p.h)] };
      else if (node.type === "ellipse") out = { type: "path", paths: [ellipsePath(0, 0, p.rx, p.ry)] };
      else if (node.type === "text") out = { type: "path", paths: textToPaths(p.content, { size: p.size, align: "center" }).paths };
      else if (node.type === "layerPath") out = { type: "path", paths: clonePaths(ctx.layerPaths?.[p.layerId] || []) };
      else if (node.type === "trim") {
        const inn = inputOf(node.id, "path");
        out = { type: "path", paths: trimPaths(inn?.paths || [], p.start, p.end, p.offset) };
      } else if (node.type === "repeater") {
        const inn = inputOf(node.id, "path");
        const reps = repeaterPaths(inn?.paths || [], p.copies, 0, [0, 0], [p.dx, p.dy], p.rot, [100, 100], 100, 100);
        out = { type: "path", paths: reps.flatMap((r) => r.paths) };
      } else if (node.type === "boolean") {
        const a = inputOf(node.id, "a"), b = inputOf(node.id, "b");
        out = { type: "path", paths: rasterBoolean(a?.paths || [], b?.paths || [], p.op || "union") };
      } else if (node.type === "morph") {
        const a = inputOf(node.id, "a"), b = inputOf(node.id, "b");
        out = { type: "path", paths: morphPaths(a?.paths || [], b?.paths || [], p.t) };
      } else if (node.type === "transform") {
        const inn = inputOf(node.id, "path");
        const { translatePaths, rotatePaths, scalePaths } = ctx.geomFns;
        let paths = clonePaths(inn?.paths || []);
        paths = scalePaths(paths, p.s / 100, p.s / 100);
        paths = rotatePaths(paths, p.r);
        paths = translatePaths(paths, p.x, p.y);
        out = { type: "path", paths };
      } else if (node.type === "extrude") {
        const inn = inputOf(node.id, "path");
        out = { type: "mesh", mesh: extrudePaths(inn?.paths || [], p.depth, p.bevel), paths: inn?.paths || [] };
      } else if (node.type === "display" || node.type === "emit" || node.type === "collide") {
        out = inputOf(node.id, node.type === "collide" ? "mesh" : "geom") || inputOf(node.id, "path") || inputOf(node.id, "mesh");
      } else if (node.type === "field") {
        out = { type: "field", field: { kind: p.kind, radius: p.radius } };
      } else if (node.type === "group") {
        out = inputOf(node.id, "in");
      }
    } catch (err) {
      out = { type: "error", error: String(err.message || err) };
    }
    visiting.delete(id);
    memo.set(id, out);
    results[id] = out;
    return out;
  }

  for (const n of nodes) evalNode(n.id);
  const displays = nodes.filter((n) => n.type === "display").map((n) => results[n.id]).filter(Boolean);
  return { results, displays };
}

export function canConnect(fromType, toType) {
  if (toType === "any" || fromType === "any") return true;
  if (fromType === toType) return true;
  if (fromType === "path" && toType === "mesh") return false;
  return false;
}
