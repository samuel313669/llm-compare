/* =========================================================================
 * MiniFigma · core — constants, math, document model, history
 * ========================================================================= */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v, d = 2) => { const k = Math.pow(10, d); return Math.round(v * k) / k; };
const deepClone = (o) => JSON.parse(JSON.stringify(o));
const deg2rad = (d) => d * Math.PI / 180;
const rad2deg = (r) => r * 180 / Math.PI;
let _uidSeq = 0;
const uid = (p = 'n') => `${p}_${(++_uidSeq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------- 2D affine matrices: [a, b, c, d, e, f] ---------------- */
const Mat = {
  id: () => [1, 0, 0, 1, 0, 0],
  mul: (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
  ],
  apply: (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] }),
  inv: (m) => {
    const det = m[0] * m[3] - m[1] * m[2] || 1;
    const id = 1 / det;
    return [m[3] * id, -m[1] * id, -m[2] * id, m[0] * id, (m[2] * m[5] - m[3] * m[4]) * id, (m[1] * m[4] - m[0] * m[5]) * id];
  },
  // node's local transform relative to its parent: T(x+w/2, y+h/2) · R(rot) · T(-w/2, -h/2)
  local: (n) => {
    const r = deg2rad(n.rotation || 0), c = Math.cos(r), s = Math.sin(r);
    const w = n.w, h = n.h, cx = n.x + w / 2, cy = n.y + h / 2;
    return [c, s, -s, c, cx - c * w / 2 + s * h / 2, cy - s * w / 2 - c * h / 2];
  },
  // decompose a rigid matrix into {x, y, rotation} for a w×h box
  toPose: (m, w, h) => {
    const sc = Math.hypot(m[0], m[1]) || 1;
    const c = m[0] / sc, s = m[1] / sc;
    return {
      x: m[4] - w / 2 + c * w / 2 - s * h / 2,
      y: m[5] - h / 2 + s * w / 2 + c * h / 2,
      rotation: rad2deg(Math.atan2(s, c))
    };
  },
  // inverse rotation applied to a vector (for converting parent-world deltas to a rotated local frame)
  rotVec: (deg, x, y) => {
    const r = deg2rad(deg), c = Math.cos(r), s = Math.sin(r);
    return { x: c * x + s * y, y: -s * x + c * y };
  },
  matrixCss: (m) => `matrix(${round(m[0], 5)} ${round(m[1], 5)} ${round(m[2], 5)} ${round(m[3], 5)} ${round(m[4], 3)} ${round(m[5], 3)})`
};

/* ---------------- colours & paints ---------------- */
function normHex(c) {
  if (!c) return null;
  c = String(c).trim();
  if (c[0] !== '#') c = '#' + c;
  if (/^#[0-9a-fA-F]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : null;
}
function hexToRgb(hex) {
  const h = normHex(hex) || '#000000';
  return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) };
}
const solid = (color, opacity = 1) => ({ type: 'solid', color, opacity });
const linear = (stops, angle = 90) => ({
  type: 'linear', angle,
  stops: stops.map((s, i) => ({ offset: s.offset !== undefined ? s.offset : (stops.length > 1 ? i / (stops.length - 1) : 0), color: s.color, opacity: s.opacity !== undefined ? s.opacity : 1 }))
});
function paintCss(paint, w = 100, h = 100) {
  if (!paint) return 'transparent';
  if (paint.type === 'solid') return paint.color;
  const ang = ((paint.angle ?? 90) + 90) % 360; // CSS gradient angle: 0deg = to top, 90deg = to right
  const stops = [...paint.stops].sort((a, b) => a.offset - b.offset).map(s => `${s.color} ${round(s.offset * 100, 1)}%`).join(', ');
  return `linear-gradient(${ang}deg, ${stops})`;
}
function gradVector(paint, w, h) {
  const rad = deg2rad(paint.angle ?? 90), dx = Math.cos(rad), dy = Math.sin(rad);
  const len = (Math.abs(w * dx) + Math.abs(h * dy)) / 2 || 1;
  return { x1: w / 2 - dx * len, y1: h / 2 - dy * len, x2: w / 2 + dx * len, y2: h / 2 + dy * len };
}
const PRESET_COLORS = ['#16181d', '#ffffff', '#6c5ce7', '#ff6b9a', '#ffb35c', '#0acf83', '#1abcfe', '#ff6b5e'];

/* ---------------- typography ---------------- */
const FONTS = {
  sans: { label: '现代无衬线', css: '"Inter","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif' },
  serif: { label: '优雅衬线', css: 'Georgia,"Times New Roman","Songti SC","SimSun",serif' },
  mono: { label: '等宽代码', css: '"JetBrains Mono","SF Mono","Cascadia Code",Consolas,"Microsoft YaHei",monospace' },
  display: { label: '粗黑标题', css: '"Arial Black","Arial Heavy","PingFang SC","Microsoft YaHei",sans-serif' }
};
const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');
function fontCss(n) {
  const fam = (FONTS[n.fontFamily] || FONTS.sans).css;
  return `${n.fontWeight || 400} ${n.fontSize || 24}px ${fam}`;
}
function textLayout(n) {
  const size = n.fontSize || 24, lh = (n.lineHeight || 1.2) * size, ls = n.letterSpacing || 0;
  const lines = String(n.text ?? '').split('\n');
  measureCtx.font = fontCss(n);
  const widths = lines.map(l => measureCtx.measureText(l).width + Math.max(0, l.length - 1) * ls);
  const maxW = Math.max(24, ...widths);
  return { lines, widths, w: round(maxW + 2, 2), h: round(Math.max(lh, lines.length * lh), 2), lh, size, ls };
}
function syncTextSize(n) {
  const lay = textLayout(n);
  n.w = lay.w; n.h = lay.h;
}
function makeText(text, x, y, props = {}) {
  const n = baseNode('text', {
    name: uniqueName('文字'), x, y, w: 100, h: 30, text: text ?? '文字',
    fill: solid('#16181d'), fontSize: 24, fontWeight: 500, fontFamily: 'sans',
    lineHeight: 1.2, letterSpacing: 0, align: 'left', ...props
  });
  syncTextSize(n);
  return n;
}

/* ---------------- node factories ---------------- */
function baseNode(type, props = {}) {
  return {
    id: uid(type[0]), type, name: '', x: 0, y: 0, w: 100, h: 100, rotation: 0, opacity: 1,
    visible: true, locked: false, fill: null, stroke: null,
    shadow: { enabled: false, x: 0, y: 8, blur: 18, color: '#000000', opacity: 0.28 },
    ...props
  };
}
function makeFrame(x, y, w, h, props = {}) {
  return baseNode('frame', {
    name: uniqueName('画板'), x, y, w, h, fill: solid('#ffffff'),
    shadow: { enabled: true, x: 0, y: 18, blur: 46, color: '#000000', opacity: 0.42 },
    children: [], ...props
  });
}
function makeRect(x, y, w, h, props = {}) {
  return baseNode('rect', { name: uniqueName('矩形'), x, y, w, h, radius: 0, fill: solid('#4f7cff'), ...props });
}
function makeEllipse(x, y, w, h, props = {}) {
  return baseNode('ellipse', { name: uniqueName('椭圆'), x, y, w, h, fill: solid('#4f7cff'), ...props });
}
function makeStar(x, y, w, h, props = {}) {
  return baseNode('star', { name: uniqueName('星形'), x, y, w, h, points: 5, innerRatio: 0.42, fill: solid('#ffb35c'), ...props });
}
function makeLine(x1, y1, x2, y2, props = {}) {
  const x = Math.min(x1, x2), y = Math.min(y1, y2);
  return baseNode('line', {
    name: uniqueName('直线'), x, y, w: Math.max(1, Math.abs(x2 - x1)), h: Math.max(1, Math.abs(y2 - y1)),
    fill: null, stroke: { color: '#f5f6fa', width: 3, style: 'solid' }, ...props
  });
}
function makeGroup(children, props = {}) {
  return baseNode('group', { name: uniqueName('编组'), children, fill: null, ...props });
}

/* ---------------- path / bezier geometry ---------------- */
function cubicExtremaT(p0, p1, p2, p3) {
  const a = p3 - 3 * p2 + 3 * p1 - p0, b = 2 * (p2 - 2 * p1 + p0), c = p1 - p0;
  const ts = [];
  if (Math.abs(a) < 1e-9) { if (Math.abs(b) > 1e-9) ts.push(-c / b); }
  else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) { const sq = Math.sqrt(disc); ts.push((-b + sq) / (2 * a), (-b - sq) / (2 * a)); }
  }
  return ts.filter(t => t > 1e-6 && t < 1 - 1e-6);
}
function cubicAt(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}
function pathBBox(points, closed) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (x, y) => { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; };
  const n = points.length;
  if (!n) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  points.forEach(p => add(p.x, p.y));
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = points[i], b = points[(i + 1) % n];
    if (Math.abs(a.ox) < 1e-6 && Math.abs(a.oy) < 1e-6 && Math.abs(b.ix) < 1e-6 && Math.abs(b.iy) < 1e-6) continue;
    const x0 = a.x, x1 = a.x + a.ox, x2 = b.x + b.ix, x3 = b.x;
    const y0 = a.y, y1 = a.y + a.oy, y2 = b.y + b.iy, y3 = b.y;
    const ts = [...cubicExtremaT(x0, x1, x2, x3), ...cubicExtremaT(y0, y1, y2, y3)];
    ts.forEach(t => add(cubicAt(x0, x1, x2, x3, t), cubicAt(y0, y1, y2, y3, t)));
  }
  return { minX, minY, maxX, maxY };
}
/**
 * Build a path node from anchors given in parent-local coordinates.
 * Each anchor: {x, y, inX?, inY?, outX?, outY?} where inX/inY & outX/outY are ABSOLUTE local control points.
 * (or ix/iy/ox/oy handle offsets). Points are stored normalised to the node's local 0..w / 0..h box.
 */
function makePathNode(anchors, closed, props = {}) {
  let pts = anchors.map(a => ({
    x: a.x, y: a.y,
    ix: a.inX !== undefined ? a.inX - a.x : (a.ix || 0),
    iy: a.inY !== undefined ? a.inY - a.y : (a.iy || 0),
    ox: a.outX !== undefined ? a.outX - a.x : (a.ox || 0),
    oy: a.outY !== undefined ? a.outY - a.y : (a.oy || 0),
    mirrored: a.mirrored !== false
  }));
  const bb = pathBBox(pts, closed);
  pts.forEach(p => { p.x -= bb.minX; p.y -= bb.minY; });
  const w = Math.max(1, bb.maxX - bb.minX), h = Math.max(1, bb.maxY - bb.minY);
  return baseNode('path', {
    name: uniqueName('路径'), x: round(bb.minX, 2), y: round(bb.minY, 2), w: round(w, 2), h: round(h, 2),
    points: pts, closed, fill: closed ? solid('#4f7cff') : null,
    stroke: { color: '#1f2430', width: 2.5, style: 'solid' }, ...props
  });
}
function normalizePath(node) {
  const bb = pathBBox(node.points, node.closed);
  const w = Math.max(1, bb.maxX - bb.minX), h = Math.max(1, bb.maxY - bb.minY);
  node.points.forEach(p => { p.x -= bb.minX; p.y -= bb.minY; });
  node.x = round(node.x + bb.minX, 2); node.y = round(node.y + bb.minY, 2);
  node.w = round(w, 2); node.h = round(h, 2);
}
function pathToD(pts, closed, tf) {
  if (!pts || !pts.length) return '';
  const F = tf ? (x, y) => { const p = Mat.apply(tf, x, y); return `${round(p.x, 2)} ${round(p.y, 2)}`; } : (x, y) => `${round(x, 2)} ${round(y, 2)}`;
  let d = `M ${F(pts[0].x, pts[0].y)}`;
  const n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const curved = Math.abs(a.ox) > 0.001 || Math.abs(a.oy) > 0.001 || Math.abs(b.ix) > 0.001 || Math.abs(b.iy) > 0.001;
    if (curved) d += ` C ${F(a.x + a.ox, a.y + a.oy)} ${F(b.x + b.ix, b.y + b.iy)} ${F(b.x, b.y)}`;
    else d += ` L ${F(b.x, b.y)}`;
  }
  if (closed) d += ' Z';
  return d;
}
function starPointsD(n) {
  const cx = n.w / 2, cy = n.h / 2, rx = n.w / 2, ry = n.h / 2;
  const pts = Math.max(3, Math.round(n.points || 5));
  const inner = clamp(n.innerRatio ?? 0.42, 0.05, 1);
  const out = [];
  for (let i = 0; i < pts * 2; i++) {
    const ang = -Math.PI / 2 + i * Math.PI / pts;
    const k = i % 2 === 0 ? 1 : inner;
    out.push(`${round(cx + Math.cos(ang) * rx * k, 2)} ${round(cy + Math.sin(ang) * ry * k, 2)}`);
  }
  return 'M ' + out.join(' L ') + ' Z';
}
function strokeDash(stroke) {
  const w = stroke.width || 1;
  if (stroke.style === 'dashed') return `${round(Math.max(4, w * 3), 2)} ${round(Math.max(3, w * 2), 2)}`;
  if (stroke.style === 'dotted') return `${round(Math.max(0.6, w * 0.45), 2)} ${round(Math.max(3, w * 2.2), 2)}`;
  return null;
}

/* ---------------- document & tree index ---------------- */
let doc = { nodes: [] };
let index = new Map();

function reindex() {
  index = new Map();
  const walk = (list, parent) => {
    list.forEach((n, i) => {
      index.set(n.id, { node: n, parent, index: i, siblings: list });
      if (Array.isArray(n.children)) walk(n.children, n);
    });
  };
  walk(doc.nodes, null);
}
function getEntry(id) { return index.get(id) || null; }
function getNode(id) { const e = index.get(id); return e ? e.node : null; }
function getParent(id) { const e = index.get(id); return e ? e.parent : null; }
function worldMatrixOf(id) {
  const e = index.get(id);
  if (!e) return Mat.id();
  let m = Mat.local(e.node), p = e.parent;
  while (p) { m = Mat.mul(Mat.local(p), m); p = getParent(p.id); }
  return m;
}
function worldMatrix(node, parent) {
  let m = Mat.local(node), p = parent;
  while (p) { m = Mat.mul(Mat.local(p), m); p = getParent(p.id); }
  return m;
}
function worldCorners(node) {
  const m = node.id ? worldMatrixOf(node.id) : Mat.local(node);
  return [[0, 0], [node.w, 0], [node.w, node.h], [0, node.h]].map(([x, y]) => Mat.apply(m, x, y));
}
function bboxFromPoints(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
  return { x1: minX, y1: minY, x2: maxX, y2: maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
}
function bboxUnion(boxes) {
  const b = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  boxes.forEach(x => { b.x1 = Math.min(b.x1, x.x1); b.y1 = Math.min(b.y1, x.y1); b.x2 = Math.max(b.x2, x.x2); b.y2 = Math.max(b.y2, x.y2); });
  b.cx = (b.x1 + b.x2) / 2; b.cy = (b.y1 + b.y2) / 2; b.w = b.x2 - b.x1; b.h = b.y2 - b.y1;
  return b;
}
function worldAABB(node) {
  const e = index.get(node.id);
  if (!e) return bboxFromPoints(worldCorners(node));
  return bboxFromPoints(worldCorners(node));
}
function selectionAABB(nodes) {
  return bboxUnion(nodes.map(n => worldAABB(n)));
}
function walkNodes(cb, list = doc.nodes, parent = null) {
  list.forEach((n, i) => { cb(n, parent, i); if (n.children) walkNodes(cb, n.children, n); });
}
function allNodes() { const out = []; walkNodes(n => out.push(n)); return out; }
function countNodes() { let c = 0; walkNodes(() => c++); return c; }
function hasChildren(n) { return Array.isArray(n.children) && n.children.length > 0; }
function isAncestor(ancestorId, id) {
  let cur = getEntry(id);
  while (cur && cur.parent) { if (cur.parent.id === ancestorId) return true; cur = getEntry(cur.parent.id); }
  return false;
}
function ancestorsOf(id) {
  const out = []; let cur = getEntry(id);
  while (cur && cur.parent) { out.push(cur.parent); cur = getEntry(cur.parent.id); }
  return out;
}
function uniqueName(base) {
  let count = 0;
  walkNodes(n => { if (n.name === base || (typeof n.name === 'string' && n.name.startsWith(base + ' '))) count++; });
  return `${base} ${count + 1}`;
}
function removeFromTree(id) {
  const e = getEntry(id);
  if (!e) return null;
  e.siblings.splice(e.index, 1);
  reindex();
  return e;
}
function insertIntoTree(node, parentId, index) {
  reindex();
  const parent = parentId ? getNode(parentId) : null;
  const list = parent && Array.isArray(parent.children) ? parent.children : doc.nodes;
  const at = (index === undefined || index === null || index < 0) ? list.length : clamp(index, 0, list.length);
  list.splice(at, 0, node);
  reindex();
}
/** Move a node in the tree keeping its visual world position. */
function moveNodeInTree(id, newParentId, newIndex) {
  reindex();
  const entry = getEntry(id);
  if (!entry) return false;
  if (newParentId && (newParentId === id || isAncestor(id, newParentId))) return false;
  const node = entry.node;
  const W = worldMatrixOf(id);
  const newParentWM = newParentId ? worldMatrixOf(newParentId) : Mat.id();
  // detach first
  entry.siblings.splice(entry.index, 1);
  // compute pose relative to new parent
  const L = Mat.mul(Mat.inv(newParentWM), W);
  const pose = Mat.toPose(L, node.w, node.h);
  node.x = round(pose.x, 2); node.y = round(pose.y, 2); node.rotation = round(pose.rotation, 2);
  reindex();
  const parent = newParentId ? getNode(newParentId) : null;
  const list = parent && Array.isArray(parent.children) ? parent.children : doc.nodes;
  let at = newIndex === undefined || newIndex === null ? list.length : newIndex;
  at = clamp(at, 0, list.length);
  list.splice(at, 0, node);
  reindex();
  return true;
}
function cloneWithNewIds(node) {
  const c = deepClone(node);
  const refresh = (n) => { n.id = uid(n.type ? n.type[0] : 'n'); if (n.children) n.children.forEach(refresh); };
  refresh(c);
  return c;
}
/** Convert a world-space delta into a node's parent-local delta (accounts for parent rotation). */
function worldDeltaToParent(node, dx, dy) {
  const p = getParent(node.id);
  if (!p) return { x: dx, y: dy };
  const pm = worldMatrixOf(p.id);
  const inv = Mat.inv(pm);
  return { x: inv[0] * dx + inv[2] * dy, y: inv[1] * dx + inv[3] * dy };
}
/** Move a node visually by a world-space delta. */
function moveNodeByWorld(node, dx, dy) {
  const d = worldDeltaToParent(node, dx, dy);
  node.x = round(node.x + d.x, 3); node.y = round(node.y + d.y, 3);
}

/* ---------------- history (multi-step undo / redo) ---------------- */
const history = { undo: [], redo: [], limit: 100 };
let armedSnap = null;
function snapshot() { return JSON.stringify(doc); }
function pushHistory() {
  history.undo.push(snapshot());
  if (history.undo.length > history.limit) history.undo.shift();
  history.redo.length = 0;
  updateHistoryButtons();
}
function armHistory() { if (armedSnap === null) armedSnap = snapshot(); }
function commitArmedHistory() {
  if (armedSnap !== null && armedSnap !== snapshot()) {
    history.undo.push(armedSnap);
    if (history.undo.length > history.limit) history.undo.shift();
    history.redo.length = 0;
  }
  armedSnap = null;
  updateHistoryButtons();
}
function cancelArmedHistory() { armedSnap = null; }
function restoreSnapshot(snap) {
  doc = JSON.parse(snap);
  reindex();
  const prevEd = ui.editing;
  ui.selection = ui.selection.filter(id => index.has(id));
  ui.hoverId = null; ui.drawing = null; ui.interaction = null; ui.guides = []; ui.marquee = null;
  const edNode = prevEd ? getNode(prevEd.nodeId) : null;
  ui.editing = (edNode && edNode.type === 'path') ? { nodeId: edNode.id, anchorIndex: -1 } : null;
  if (ui.textEdit) closeTextEditor(true);
  refreshAll();
}
function undo() {
  commitArmedHistory();
  if (!history.undo.length) return;
  history.redo.push(snapshot());
  restoreSnapshot(history.undo.pop());
  updateHistoryButtons();
  showToast('已撤销');
}
function redo() {
  commitArmedHistory();
  if (!history.redo.length) return;
  history.undo.push(snapshot());
  restoreSnapshot(history.redo.pop());
  updateHistoryButtons();
  showToast('已重做');
}
function updateHistoryButtons() {
  const u = $('#btn-undo'), r = $('#btn-redo');
  if (u) u.disabled = history.undo.length === 0;
  if (r) r.disabled = history.redo.length === 0;
}

/* ---------------- viewport & UI state ---------------- */
const view = { tx: 0, ty: 0, zoom: 1, tzoom: 1, ttx: 0, tty: 0, animating: false };
const ui = {
  tool: 'select', selection: [], hoverId: null,
  editing: null,           // { nodeId, anchorIndex }
  textEdit: null,          // { nodeId, isNew, originalText }
  drawing: null,           // frame/rect/ellipse/star/line/pen draft
  interaction: null,       // active pointer gesture
  guides: [],              // active snap guides (world coords)
  marquee: null,           // { x1, y1, x2, y2 } world
  spaceDown: false,
  cursorWorld: { x: 0, y: 0 },
  cursorScreen: { x: 0, y: 0 },
  collapsed: new Set(),
  clipboard: null, pasteCount: 0,
  layerRenameId: null, layerDrag: null,
  dirty: false, renderQueued: false, lastPointer: null,
  dimLabel: null,          // { text, x, y } world position during resize
  toastTimer: null
};
function screenToWorld(sx, sy) { return { x: (sx - view.tx) / view.zoom, y: (sy - view.ty) / view.zoom }; }
function worldToScreen(wx, wy) { return { x: wx * view.zoom + view.tx, y: wy * view.zoom + view.ty }; }
function stagePoint(e) {
  const r = $('#stage').getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}