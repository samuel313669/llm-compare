/* ============================================================
   30-editor2d.js · 2D CAD 蓝图渲染与交互
   ============================================================ */

const canvas2d = document.getElementById('canvas2d');
const ctx2d = canvas2d.getContext('2d');
const wrap2d = document.getElementById('wrap2d');

const FONT_UI = '"Inter","PingFang SC","Microsoft YaHei","Noto Sans SC","Segoe UI",system-ui,sans-serif';
const FONT_NUM = '"JetBrains Mono","Cascadia Code","SF Mono","Consolas","Menlo",monospace';
const ROOM_ACCENTS = ['#6fd6ff', '#ffb454', '#c59cff', '#ff8f8f', '#7ddfae', '#ffd166'];
const pressedKeys = new Set();

/* 视图变换：屏幕 CSS 像素 = (ox + x * scale, oy + y * scale) */
const view = { ox: 0, oy: 0, scale: 70 };
let cssW = 0;
let cssH = 0;
let dpr = 1;

const pointer = { x: 0, y: 0, inside: false, rawWorld: { x: 0, y: 0 }, shift: false };
let drag = null;           // 当前指针交互状态
let hoverPlacement = null; // 门窗工具悬停放样预览
let hoverSnap = null;      // 墙体工具起点磁吸提示
let hoverHit = null;       // 悬停命中的元素
let paletteDrag = null;    // 家具库拖拽状态

let drawScheduled = false;

/* ------------------------------------------------------------
   坐标与尺寸
   ------------------------------------------------------------ */
function worldToScreen(x, y) {
  return [view.ox + x * view.scale, view.oy + y * view.scale];
}
function screenToWorld(sx, sy) {
  return { x: (sx - view.ox) / view.scale, y: (sy - view.oy) / view.scale };
}
function clientToCanvas(e) {
  const r = canvas2d.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function clientToWorld(e) {
  const pt = clientToCanvas(e);
  return screenToWorld(pt.x, pt.y);
}
function worldToClient(x, y) {
  const r = canvas2d.getBoundingClientRect();
  return { x: r.left + view.ox + x * view.scale, y: r.top + view.oy + y * view.scale };
}

function resizeCanvas2D() {
  const r = wrap2d.getBoundingClientRect();
  if (r.width < 20 || r.height < 20) return;
  const oldW = cssW;
  const oldH = cssH;
  const center = oldW > 10 && oldH > 10 ? screenToWorld(oldW / 2, oldH / 2) : null;
  cssW = r.width;
  cssH = r.height;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas2d.width = Math.max(1, Math.round(cssW * dpr));
  canvas2d.height = Math.max(1, Math.round(cssH * dpr));
  if (center) {
    view.ox = cssW / 2 - center.x * view.scale;
    view.oy = cssH / 2 - center.y * view.scale;
  }
  requestDraw2D();
}

function updateZoomLabel() {
  const el = document.getElementById('zoomLabel');
  if (el) el.textContent = `${Math.round((view.scale / BASE_SCALE) * 100)}%`;
}

function zoomAt(sx, sy, factor) {
  const ns = clamp(view.scale * factor, MIN_SCALE, MAX_SCALE);
  const k = ns / view.scale;
  view.ox = sx - (sx - view.ox) * k;
  view.oy = sy - (sy - view.oy) * k;
  view.scale = ns;
  updateZoomLabel();
  requestDraw2D();
}

function fitView2D() {
  if (cssW < 20 || cssH < 20) return;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const eat = (x, y, pad = 0) => {
    if (x - pad < minX) minX = x - pad;
    if (y - pad < minY) minY = y - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y + pad > maxY) maxY = y + pad;
  };
  for (const w of state.walls) {
    eat(w.ax, w.ay, 0.25);
    eat(w.bx, w.by, 0.25);
  }
  for (const f of state.furniture) {
    const t = FURNITURE_TYPES[f.type];
    if (t) eat(f.x, f.y, Math.max(t.w, t.d) / 2);
  }
  if (!isFinite(minX)) {
    view.scale = BASE_SCALE;
    view.ox = cssW / 2;
    view.oy = cssH / 2;
    updateZoomLabel();
    requestDraw2D();
    return;
  }
  const padL = 70, padR = 70, padT = 74, padB = 128;
  const availW = Math.max(cssW - padL - padR, 80);
  const availH = Math.max(cssH - padT - padB, 80);
  const bw = Math.max(maxX - minX, 1.5);
  const bh = Math.max(maxY - minY, 1.5);
  view.scale = clamp(Math.min(availW / bw, availH / bh), MIN_SCALE, 170);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  view.ox = padL + availW / 2 - cx * view.scale;
  view.oy = padT + availH / 2 - cy * view.scale;
  updateZoomLabel();
  requestDraw2D();
}

/* ------------------------------------------------------------
   派生数据与刷新调度
   ------------------------------------------------------------ */
function updateStatsHud() {
  const el = document.getElementById('stats2d');
  if (!el) return;
  const total = rooms.reduce((s, r) => s + r.area, 0);
  el.innerHTML = `<b>${total.toFixed(1)} m²</b> 建面<i>·</i>${state.walls.length} 面墙<i>·</i>${state.openings.length} 处洞口<i>·</i>${state.furniture.length} 件家具`;
}

function recomputeDerived() {
  rooms = detectRooms(state.walls, state.roomHints);
  updateStatsHud();
}

function invalidate() {
  recomputeDerived();
  requestDraw2D();
  if (typeof schedule3DRebuild === 'function') schedule3DRebuild();
}

function requestDraw2D() {
  if (drawScheduled) return;
  drawScheduled = true;
  requestAnimationFrame(() => {
    drawScheduled = false;
    draw2D();
  });
}

/* ------------------------------------------------------------
   几何查询与命中测试
   ------------------------------------------------------------ */
function wallSolidIntervals(w) {
  const L = wallLength(w);
  const ops = openingsOfWall(w.id)
    .map((o) => getOpeningRange(o))
    .filter(([a, b]) => b - a > 0.005)
    .sort((p, q) => p[0] - q[0]);
  const res = [];
  let s = 0;
  for (const [a0, b0] of ops) {
    const a = clamp(a0, 0, L);
    const b = clamp(b0, 0, L);
    if (a - s > 0.004) res.push([s, a]);
    if (b > s) s = b;
  }
  if (L - s > 0.004) res.push([s, L]);
  return res;
}

function furnitureLocalPoint(f, p) {
  const a = f.rotation * DEG;
  const dx = p.x - f.x;
  const dy = p.y - f.y;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return { x: dx * ca + dy * sa, y: -dx * sa + dy * ca };
}

function hitTest(p) {
  // 1) 家具（后绘制的在上层）
  const pad = 4 / view.scale;
  for (let i = state.furniture.length - 1; i >= 0; i--) {
    const f = state.furniture[i];
    const t = FURNITURE_TYPES[f.type];
    if (!t) continue;
    const l = furnitureLocalPoint(f, p);
    if (Math.abs(l.x) <= t.w / 2 + pad && Math.abs(l.y) <= t.d / 2 + pad) {
      return { kind: 'furniture', id: f.id, item: f };
    }
  }
  // 2) 门窗洞口
  let bestOp = null;
  let bestD = Infinity;
  for (const op of state.openings) {
    const w = wallById(op.wallId);
    if (!w) continue;
    const fr = wallFrame(w);
    const s = (p.x - w.ax) * fr.ux + (p.y - w.ay) * fr.uy;
    const perp = Math.abs((p.x - w.ax) * fr.nx + (p.y - w.ay) * fr.ny);
    const [a, b] = getOpeningRange(op);
    if (s >= a - 0.03 && s <= b + 0.03 && perp <= w.thickness / 2 + 10 / view.scale) {
      const d = Math.abs(s - op.offset);
      if (d < bestD) {
        bestD = d;
        bestOp = { kind: 'opening', id: op.id, item: op };
      }
    }
  }
  if (bestOp) return bestOp;
  // 3) 墙体
  let bestW = null;
  let bw = Infinity;
  for (const w of state.walls) {
    const d = distPointSegment(p.x, p.y, w.ax, w.ay, w.bx, w.by).d;
    if (d <= w.thickness / 2 + 8 / view.scale && d < bw) {
      bw = d;
      bestW = { kind: 'wall', id: w.id, item: w };
    }
  }
  return bestW;
}

function nearestWallPoint(p, maxDist) {
  let best = null;
  for (const w of state.walls) {
    const fr = wallFrame(w);
    const s0 = (p.x - w.ax) * fr.ux + (p.y - w.ay) * fr.uy;
    const s = clamp(s0, 0, fr.L);
    const cx = w.ax + fr.ux * s;
    const cy = w.ay + fr.uy * s;
    const d = Math.hypot(p.x - cx, p.y - cy);
    const perp = Math.abs((p.x - w.ax) * fr.nx + (p.y - w.ay) * fr.ny);
    if (d <= maxDist && (!best || d < best.d)) {
      best = { wall: w, s, d, perp, fr, cx, cy };
    }
  }
  return best;
}

function nearestEndpoint(p, maxDist) {
  let best = null;
  for (const w of state.walls) {
    for (const [ex, ey, end] of [[w.ax, w.ay, 'a'], [w.bx, w.by, 'b']]) {
      const d = Math.hypot(p.x - ex, p.y - ey);
      if (d <= maxDist && (!best || d < best.d)) {
        best = { x: ex, y: ey, d, wallId: w.id, end };
      }
    }
  }
  return best;
}

/* 在墙长方向寻找能容纳指定宽度的空位（避开已有洞口） */
function findFreeSlot(L, width, desired, occupied, margin = 0.08, pad = 0.12) {
  const minC = margin + width / 2;
  const maxC = L - margin - width / 2;
  if (maxC < minC) return null;
  const blockers = occupied
    .map(([a, b]) => [a - pad, b + pad])
    .sort((p, q) => p[0] - q[0]);
  const free = [];
  let cursor = margin;
  for (const [b0, b1] of blockers) {
    if (b1 <= cursor) continue;
    if (b0 > cursor) free.push([cursor, Math.min(b0, L - margin)]);
    cursor = Math.max(cursor, b1);
    if (cursor >= L - margin) break;
  }
  if (cursor < L - margin) free.push([cursor, L - margin]);
  let best = null;
  for (const [f0, f1] of free) {
    if (f1 - f0 < width - 1e-9) continue;
    const lo = f0 + width / 2;
    const hi = f1 - width / 2;
    const c = clamp(desired, lo, hi);
    const dist = Math.abs(c - desired);
    if (!best || dist < best.dist) {
      best = { offset: clamp(roundTo(c, 0.05), lo, hi), dist };
    }
  }
  return best;
}

function findOpeningPlacement(raw, kind) {
  const def = OPENING_DEFAULTS[kind];
  const width = def.width;
  const maxDist = WALL_T / 2 + Math.max(0.26, 16 / view.scale);
  const wp = nearestWallPoint(raw, maxDist);
  if (!wp) return null;
  const w = wp.wall;
  const fr = wp.fr;
  const L = fr.L;
  if (L < width + 0.2) {
    return { wallId: w.id, wall: w, valid: false, reason: 'too-short', width, offset: L / 2, kind };
  }
  const desired = clamp(roundTo(wp.s, 0.05), width / 2 + 0.08, L - width / 2 - 0.08);
  const occupied = openingsOfWall(w.id).map((o) => getOpeningRange(o));
  const slot = findFreeSlot(L, width, desired, occupied);
  if (!slot) {
    return { wallId: w.id, wall: w, valid: false, reason: 'no-space', width, offset: desired, kind };
  }
  return { wallId: w.id, wall: w, valid: true, width, offset: slot.offset, kind };
}

/* ------------------------------------------------------------
   编辑操作
   ------------------------------------------------------------ */
function addWall(ax, ay, bx, by) {
  const dup = state.walls.some((w) =>
    (Math.hypot(w.ax - ax, w.ay - ay) < 0.06 && Math.hypot(w.bx - bx, w.by - by) < 0.06) ||
    (Math.hypot(w.ax - bx, w.ay - by) < 0.06 && Math.hypot(w.bx - ax, w.by - ay) < 0.06));
  if (dup) return null;
  const w = { id: nextId('w'), ax, ay, bx, by, thickness: WALL_T, height: WALL_H };
  state.walls.push(w);
  invalidate();
  return w;
}

function addOpening(pl, kind) {
  const def = OPENING_DEFAULTS[kind];
  const op = {
    id: nextId('o'),
    wallId: pl.wallId,
    kind,
    offset: pl.offset,
    width: pl.width ?? def.width,
    height: def.height ?? def.height,
    sill: def.sill,
    swing: def.swing ?? 1,
    open: false,
  };
  state.openings.push(op);
  return op;
}

function addFurniture(typeId, x, y, rotation = 0) {
  const t = FURNITURE_TYPES[typeId];
  if (!t) return null;
  const item = { id: nextId('f'), type: typeId, x: roundTo(x, 0.05), y: roundTo(y, 0.05), rotation };
  state.furniture.push(item);
  ui.selected = { kind: 'furniture', id: item.id };
  invalidate();
  return item;
}

function eraseAt(raw) {
  const hit = hitTest(raw);
  if (!hit) return false;
  if (hit.kind === 'furniture') {
    state.furniture = state.furniture.filter((f) => f.id !== hit.id);
  } else if (hit.kind === 'opening') {
    state.openings = state.openings.filter((o) => o.id !== hit.id);
  } else if (hit.kind === 'wall') {
    state.openings = state.openings.filter((o) => o.wallId !== hit.id);
    state.walls = state.walls.filter((w) => w.id !== hit.id);
  }
  if (ui.selected && ui.selected.id === hit.id) ui.selected = null;
  if (ui.selected && ui.selected.kind === 'opening' && !openingById(ui.selected.id)) ui.selected = null;
  invalidate();
  return true;
}

function deleteSelected() {
  if (!ui.selected) return;
  const { kind, id } = ui.selected;
  if (kind === 'furniture') {
    state.furniture = state.furniture.filter((f) => f.id !== id);
  } else if (kind === 'opening') {
    state.openings = state.openings.filter((o) => o.id !== id);
  } else if (kind === 'wall') {
    state.openings = state.openings.filter((o) => o.wallId !== id);
    state.walls = state.walls.filter((w) => w.id !== id);
  }
  ui.selected = null;
  invalidate();
}

function rotateSelected() {
  if (!ui.selected || ui.selected.kind !== 'furniture') return;
  const f = furnitureById(ui.selected.id);
  if (!f) return;
  f.rotation = (f.rotation + 90) % 360;
  invalidate();
}

function setTool(tool) {
  ui.tool = tool;
  if (drag && (drag.type === 'drawWall' || drag.type === 'erase' || drag.type === 'moveWall' || drag.type === 'furniture' || drag.type === 'opening')) {
    drag = null;
  }
  hoverPlacement = null;
  hoverSnap = null;
  hoverHit = null;
  document.querySelectorAll('#toolButtons .tool-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === tool);
  });
  updateHint2D();
  updateCursor();
  requestDraw2D();
}

function updateHint2D() {
  const el = document.getElementById('hint2d');
  if (!el) return;
  const map = {
    select: '拖动家具移动 · R 旋转 · Del 删除 · 空白处拖动平移 · 滚轮缩放',
    wall: '按住拖动画墙 · 自动磁吸端点与正交辅助线 · Shift 自由角度',
    door: '点击墙体开凿 0.90 m 门洞 · 3D 中点击门扇可开关',
    window: '点击墙体开凿 1.50 m 采光窗 · 自动切出窗台与过梁',
    eraser: '点击或按住拖动删除家具 / 门窗洞 / 墙体',
  };
  el.textContent = map[ui.tool] || map.select;
}

function updateCursor() {
  if (!canvas2d) return;
  if (drag) {
    if (drag.type === 'pan') canvas2d.style.cursor = 'grabbing';
    else if (drag.type === 'drawWall' || drag.type === 'erase') canvas2d.style.cursor = 'crosshair';
    else canvas2d.style.cursor = 'grabbing';
    return;
  }
  if (ui.tool === 'wall' || ui.tool === 'door' || ui.tool === 'window') {
    canvas2d.style.cursor = 'crosshair';
  } else if (ui.tool === 'eraser') {
    canvas2d.style.cursor = 'cell';
  } else {
    const h = hoverHit || hitTest(pointer.rawWorld);
    canvas2d.style.cursor = h ? (h.kind === 'furniture' ? 'grab' : 'pointer') : 'grab';
  }
}

/* ------------------------------------------------------------
   墙体绘制磁吸 / 正交辅助
   ------------------------------------------------------------ */
function computeWallStart(raw) {
  const tol = SNAP_PX / view.scale;
  const ep = nearestEndpoint(raw, tol);
  if (ep) return { x: ep.x, y: ep.y, type: 'endpoint', wallId: ep.wallId };
  const wp = nearestWallPoint(raw, Math.max(tol * 0.9, WALL_T / 2 + 6 / view.scale));
  if (wp) {
    return { x: wp.cx, y: wp.cy, type: 'wall', wallId: wp.wall.id };
  }
  return { x: roundTo(raw.x, 0.05), y: roundTo(raw.y, 0.05), type: 'grid' };
}

function computeWallEnd(start, raw, free) {
  const tol = SNAP_PX / view.scale;
  const ep = nearestEndpoint(raw, tol);
  if (ep && Math.hypot(ep.x - start.x, ep.y - start.y) > 0.08) {
    return { x: ep.x, y: ep.y, ortho: null, snap: 'endpoint', wallId: ep.wallId };
  }
  let ex, ey, ortho = null, snap = 'grid', wallId = null;
  if (!free) {
    const dx = raw.x - start.x;
    const dy = raw.y - start.y;
    if (Math.abs(dx) >= Math.abs(dy)) {
      ortho = 'h';
      ey = start.y;
      ex = roundTo(raw.x, 0.05);
    } else {
      ortho = 'v';
      ex = start.x;
      ey = roundTo(raw.y, 0.05);
    }
  } else {
    ex = roundTo(raw.x, 0.05);
    ey = roundTo(raw.y, 0.05);
  }
  const wp = nearestWallPoint({ x: ex, y: ey }, Math.min(tol, 12 / view.scale));
  if (wp) {
    const px = wp.cx;
    const py = wp.cy;
    if (Math.hypot(px - start.x, py - start.y) > 0.08) {
      ex = px;
      ey = py;
      snap = 'wall';
      wallId = wp.wall.id;
    }
  }
  return { x: ex, y: ey, ortho, snap, wallId };
}

/* ------------------------------------------------------------
   2D 画布绘制
   ------------------------------------------------------------ */
function tracePoly(pts) {
  ctx2d.beginPath();
  ctx2d.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx2d.lineTo(pts[i][0], pts[i][1]);
  ctx2d.closePath();
}

function wallScreenPoly(w, s0, s1, pad = 0) {
  const fr = wallFrame(w);
  const h = w.thickness / 2 + pad;
  const ax = w.ax + fr.ux * s0;
  const ay = w.ay + fr.uy * s0;
  const bx = w.ax + fr.ux * s1;
  const by = w.ay + fr.uy * s1;
  return [
    [ax + fr.nx * h, ay + fr.ny * h],
    [bx + fr.nx * h, by + fr.ny * h],
    [bx - fr.nx * h, by - fr.ny * h],
    [ax - fr.nx * h, ay - fr.ny * h],
  ].map(([x, y]) => worldToScreen(x, y));
}

function drawPill(cx, cy, text, opts = {}) {
  const font = opts.font || `600 11.5px ${FONT_UI}`;
  ctx2d.save();
  ctx2d.font = font;
  const tw = ctx2d.measureText(text).width;
  const padX = opts.padX ?? 9;
  const h = opts.height ?? 22;
  const w = tw + padX * 2;
  const x = cx - w / 2;
  const y = cy - h / 2;
  ctx2d.shadowColor = 'rgba(0,0,0,0.4)';
  ctx2d.shadowBlur = 10;
  rrPath(ctx2d, x, y, w, h, 7);
  ctx2d.fillStyle = opts.bg || 'rgba(8,14,26,0.9)';
  ctx2d.fill();
  ctx2d.shadowBlur = 0;
  ctx2d.strokeStyle = opts.border || 'rgba(140,175,230,0.22)';
  ctx2d.lineWidth = 1;
  ctx2d.stroke();
  ctx2d.fillStyle = opts.color || '#e6f1ff';
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'middle';
  ctx2d.fillText(text, cx, cy + 0.5);
  ctx2d.restore();
}

function drawDot(x, y, strong) {
  ctx2d.save();
  if (strong) {
    ctx2d.strokeStyle = '#ffb454';
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.arc(x, y, 9, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.fillStyle = '#ffb454';
  } else {
    ctx2d.fillStyle = '#63d4ff';
  }
  ctx2d.beginPath();
  ctx2d.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx2d.fill();
  ctx2d.restore();
}

function draw2D() {
  if (cssW < 20 || cssH < 20) return;
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx2d.clearRect(0, 0, cssW, cssH);
  drawBackdrop();
  drawGrid();
  drawRoomsFill();
  drawWalls();
  drawOpenings();
  drawFurniture();
  drawRoomLabels();
  drawOverlays();
}

function drawBackdrop() {
  const g = ctx2d.createLinearGradient(0, 0, 0, cssH);
  g.addColorStop(0, '#0d1627');
  g.addColorStop(0.55, '#0b1322');
  g.addColorStop(1, '#0a111e');
  ctx2d.fillStyle = g;
  ctx2d.fillRect(0, 0, cssW, cssH);
  const rg = ctx2d.createRadialGradient(cssW * 0.5, cssH * 0.28, 30, cssW * 0.5, cssH * 0.4, Math.max(cssW, cssH) * 0.78);
  rg.addColorStop(0, 'rgba(70, 128, 210, 0.13)');
  rg.addColorStop(1, 'rgba(70, 128, 210, 0)');
  ctx2d.fillStyle = rg;
  ctx2d.fillRect(0, 0, cssW, cssH);
}

function drawGrid() {
  const s = view.scale;
  const xMin = (0 - view.ox) / s;
  const xMax = (cssW - view.ox) / s;
  const yMin = (0 - view.oy) / s;
  const yMax = (cssH - view.oy) / s;
  const step = GRID_STEP;
  const minorPx = step * s;
  const drawMinor = minorPx >= 7;

  if (drawMinor) {
    ctx2d.strokeStyle = 'rgba(126, 166, 255, 0.07)';
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    const i0 = Math.floor(xMin / step);
    const i1 = Math.ceil(xMax / step);
    for (let i = i0; i <= i1; i++) {
      const sx = Math.round(view.ox + i * step * s) + 0.5;
      ctx2d.moveTo(sx, 0);
      ctx2d.lineTo(sx, cssH);
    }
    const j0 = Math.floor(yMin / step);
    const j1 = Math.ceil(yMax / step);
    for (let j = j0; j <= j1; j++) {
      const sy = Math.round(view.oy + j * step * s) + 0.5;
      ctx2d.moveTo(0, sy);
      ctx2d.lineTo(cssW, sy);
    }
    ctx2d.stroke();
  }

  // 主网格：每 2 m（4 格）
  const major = step * 4;
  ctx2d.strokeStyle = 'rgba(126, 166, 255, 0.17)';
  ctx2d.lineWidth = 1;
  ctx2d.beginPath();
  for (let i = Math.floor(xMin / major); i <= Math.ceil(xMax / major); i++) {
    const sx = Math.round(view.ox + i * major * s) + 0.5;
    ctx2d.moveTo(sx, 0);
    ctx2d.lineTo(sx, cssH);
  }
  for (let j = Math.floor(yMin / major); j <= Math.ceil(yMax / major); j++) {
    const sy = Math.round(view.oy + j * major * s) + 0.5;
    ctx2d.moveTo(0, sy);
    ctx2d.lineTo(cssW, sy);
  }
  ctx2d.stroke();

  // 世界坐标轴
  ctx2d.strokeStyle = 'rgba(99, 212, 255, 0.20)';
  ctx2d.lineWidth = 1;
  ctx2d.beginPath();
  const ox = Math.round(view.ox) + 0.5;
  const oy = Math.round(view.oy) + 0.5;
  if (ox >= 0 && ox <= cssW) { ctx2d.moveTo(ox, 0); ctx2d.lineTo(ox, cssH); }
  if (oy >= 0 && oy <= cssH) { ctx2d.moveTo(0, oy); ctx2d.lineTo(cssW, oy); }
  ctx2d.stroke();
}

function roomAccent(i) {
  return ROOM_ACCENTS[i % ROOM_ACCENTS.length];
}

function drawRoomsFill() {
  for (const room of rooms) {
    const pts = room.polygon.map((p) => worldToScreen(p.x, p.y));
    ctx2d.save();
    tracePoly(pts);
    ctx2d.fillStyle = hexToRgba(roomAccent(room.index), 0.085);
    ctx2d.fill();
    ctx2d.strokeStyle = hexToRgba(roomAccent(room.index), 0.22);
    ctx2d.lineWidth = 1;
    ctx2d.setLineDash([5, 5]);
    ctx2d.stroke();
    ctx2d.restore();
  }
}

function hexToRgba(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawWalls() {
  ctx2d.save();
  ctx2d.lineJoin = 'round';
  // 第一遍：深色外轮廓
  ctx2d.strokeStyle = 'rgba(4, 8, 17, 0.95)';
  ctx2d.lineWidth = 3.4;
  for (const w of state.walls) {
    for (const [s0, s1] of wallSolidIntervals(w)) {
      tracePoly(wallScreenPoly(w, s0, s1));
      ctx2d.stroke();
    }
  }
  // 第二遍：墙体填充
  for (const w of state.walls) {
    const selected = ui.selected && ui.selected.kind === 'wall' && ui.selected.id === w.id;
    const hoveredByTool = (ui.tool === 'door' || ui.tool === 'window') && hoverPlacement && hoverPlacement.wallId === w.id;
    const hoveredByEraser = ui.tool === 'eraser' && hoverHit && hoverHit.kind === 'wall' && hoverHit.id === w.id;
    for (const [s0, s1] of wallSolidIntervals(w)) {
      tracePoly(wallScreenPoly(w, s0, s1));
      ctx2d.fillStyle = selected ? '#ffe4bf' : hoveredByEraser ? '#ffd6d6' : hoveredByTool ? '#e6f4ff' : '#e2eaf6';
      ctx2d.fill();
    }
  }
  // 选中 / 悬停高亮与端点手柄
  for (const w of state.walls) {
    const selected = ui.selected && ui.selected.kind === 'wall' && ui.selected.id === w.id;
    const hoveredByTool = (ui.tool === 'door' || ui.tool === 'window') && hoverPlacement && hoverPlacement.wallId === w.id;
    const hoveredByEraser = ui.tool === 'eraser' && hoverHit && hoverHit.kind === 'wall' && hoverHit.id === w.id;
    if (!selected && !hoveredByTool && !hoveredByEraser) continue;
    const [ax, ay] = worldToScreen(w.ax, w.ay);
    const [bx, by] = worldToScreen(w.bx, w.by);
    ctx2d.save();
    ctx2d.lineCap = 'round';
    if (selected) {
      ctx2d.shadowColor = 'rgba(255, 170, 70, 0.85)';
      ctx2d.shadowBlur = 10;
      ctx2d.strokeStyle = 'rgba(255, 190, 100, 0.95)';
      ctx2d.lineWidth = 3;
    } else if (hoveredByEraser) {
      ctx2d.strokeStyle = 'rgba(255, 100, 100, 0.9)';
      ctx2d.lineWidth = 2.4;
    } else {
      ctx2d.strokeStyle = 'rgba(99, 212, 255, 0.65)';
      ctx2d.lineWidth = 2;
    }
    ctx2d.beginPath();
    ctx2d.moveTo(ax, ay);
    ctx2d.lineTo(bx, by);
    ctx2d.stroke();
    ctx2d.restore();
    if (selected) {
      drawHandle(ax, ay, '#ffb454');
      drawHandle(bx, by, '#ffb454');
    }
  }
  ctx2d.restore();
}

function drawHandle(x, y, color) {
  ctx2d.save();
  rrPath(ctx2d, x - 4.5, y - 4.5, 9, 9, 2);
  ctx2d.fillStyle = color;
  ctx2d.fill();
  ctx2d.strokeStyle = 'rgba(20, 14, 8, 0.7)';
  ctx2d.lineWidth = 1;
  ctx2d.stroke();
  ctx2d.restore();
}

function drawOpenings() {
  for (const w of state.walls) {
    const ops = openingsOfWall(w.id);
    if (!ops.length) continue;
    const [sx, sy] = worldToScreen(w.ax, w.ay);
    ctx2d.save();
    ctx2d.translate(sx, sy);
    ctx2d.rotate(Math.atan2(w.by - w.ay, w.bx - w.ax));
    ctx2d.scale(view.scale, view.scale);
    const PX = 1 / view.scale;
    ctx2d.lineJoin = 'round';
    ctx2d.lineCap = 'round';
    for (const op of ops) {
      const [a, b] = getOpeningRange(op);
      const width = b - a;
      if (width <= 0.01) continue;
      const selected = ui.selected && ui.selected.kind === 'opening' && ui.selected.id === op.id;
      const hovered = ui.tool === 'eraser' && hoverHit && hoverHit.kind === 'opening' && hoverHit.id === op.id;
      if (op.kind === 'door') drawDoorLocal(op, a, b, width, w.thickness, PX, selected, hovered);
      else drawWindowLocal(op, a, b, width, w.thickness, PX, selected, hovered);
    }
    ctx2d.restore();
  }
}

function drawDoorLocal(op, a, b, width, T, PX, selected, hovered) {
  const c = ctx2d;
  // 门槛淡色底
  c.fillStyle = hovered ? 'rgba(255, 100, 100, 0.14)' : 'rgba(255, 190, 110, 0.08)';
  c.fillRect(a, -T / 2, width, T);
  // 门框两侧堵头
  c.fillStyle = hovered ? '#d98a8a' : '#c28c57';
  c.fillRect(a, -T / 2 - 0.012, 0.055, T + 0.024);
  c.fillRect(b - 0.055, -T / 2 - 0.012, 0.055, T + 0.024);
  if (selected || hovered) {
    c.strokeStyle = hovered ? 'rgba(255, 110, 110, 0.95)' : 'rgba(255, 190, 100, 0.95)';
    c.lineWidth = 1.6 * PX;
    c.setLineDash([0.12, 0.08]);
    c.strokeRect(a - 0.035, -T / 2 - 0.055, width + 0.07, T + 0.11);
    c.setLineDash([]);
  }
  const hx = a + 0.055;
  const leafLen = width - 0.11;
  const sw = op.swing >= 0 ? 1 : -1;
  // 开启轨迹弧线
  c.beginPath();
  c.arc(hx, 0, leafLen, 0, sw * Math.PI / 2, sw < 0);
  c.strokeStyle = hovered ? 'rgba(255, 120, 120, 0.62)' : 'rgba(255, 196, 122, 0.55)';
  c.lineWidth = 1.1 * PX;
  c.setLineDash([0.09, 0.065]);
  c.stroke();
  c.setLineDash([]);
  // 关闭位置参考线
  c.beginPath();
  c.moveTo(hx, 0);
  c.lineTo(hx + leafLen, 0);
  c.strokeStyle = 'rgba(255, 200, 130, 0.28)';
  c.lineWidth = 1.0 * PX;
  c.stroke();
  // 打开 90° 的门扇
  c.save();
  c.shadowColor = hovered ? 'rgba(255, 100, 100, 0.6)' : 'rgba(255, 170, 70, 0.6)';
  c.shadowBlur = 6;
  c.beginPath();
  c.moveTo(hx, 0);
  c.lineTo(hx, sw * leafLen);
  c.strokeStyle = hovered ? '#ff8a8a' : '#ffc070';
  c.lineWidth = 2.4 * PX;
  c.lineCap = 'round';
  c.stroke();
  c.restore();
  // 门把手点
  c.beginPath();
  c.arc(hx, sw * (leafLen - 0.09), 0.024, 0, Math.PI * 2);
  c.fillStyle = '#fff0d2';
  c.fill();
}

function drawWindowLocal(op, a, b, width, T, PX, selected, hovered) {
  const c = ctx2d;
  c.fillStyle = hovered ? 'rgba(255, 100, 100, 0.16)' : 'rgba(99, 212, 255, 0.13)';
  c.fillRect(a, -T / 2, width, T);
  // 外墙线 + 玻璃中线
  c.save();
  c.shadowColor = selected ? 'rgba(255, 180, 90, 0.65)' : 'rgba(99, 212, 255, 0.65)';
  c.shadowBlur = 7;
  c.strokeStyle = hovered ? 'rgba(255, 120, 120, 0.9)' : selected ? 'rgba(255, 205, 130, 0.9)' : 'rgba(99, 212, 255, 0.86)';
  c.lineWidth = 1.5 * PX;
  c.beginPath();
  c.moveTo(a, -T / 2);
  c.lineTo(b, -T / 2);
  c.moveTo(a, T / 2);
  c.lineTo(b, T / 2);
  c.stroke();
  c.strokeStyle = hovered ? '#ffc7c7' : selected ? '#ffe3b8' : '#d9f6ff';
  c.lineWidth = 1.7 * PX;
  c.beginPath();
  c.moveTo(a, 0);
  c.lineTo(b, 0);
  c.stroke();
  c.restore();
  // 窗框端头
  c.strokeStyle = hovered ? '#ffc7c7' : '#e6fbff';
  c.lineWidth = 2 * PX;
  c.beginPath();
  c.moveTo(a, -T / 2);
  c.lineTo(a, T / 2);
  c.moveTo(b, -T / 2);
  c.lineTo(b, T / 2);
  c.stroke();
  if (selected || hovered) {
    c.strokeStyle = hovered ? 'rgba(255, 110, 110, 0.95)' : 'rgba(255, 190, 100, 0.95)';
    c.lineWidth = 1.6 * PX;
    c.setLineDash([0.12, 0.08]);
    c.strokeRect(a - 0.035, -T / 2 - 0.055, width + 0.07, T + 0.11);
    c.setLineDash([]);
  }
}

function drawFurniture() {
  for (let i = 0; i < state.furniture.length; i++) {
    const f = state.furniture[i];
    const t = FURNITURE_TYPES[f.type];
    if (!t || !FURNITURE_DRAWERS[f.type]) continue;
    const selected = ui.selected && ui.selected.kind === 'furniture' && ui.selected.id === f.id;
    const hovered = ui.tool === 'eraser' && hoverHit && hoverHit.kind === 'furniture' && hoverHit.id === f.id;
    const [sx, sy] = worldToScreen(f.x, f.y);
    ctx2d.save();
    ctx2d.translate(sx, sy);
    ctx2d.rotate(f.rotation * DEG);
    ctx2d.scale(view.scale, view.scale);
    const PX = 1 / view.scale;
    ctx2d.lineJoin = 'round';
    ctx2d.lineCap = 'round';
    FURNITURE_DRAWERS[f.type](ctx2d, PX);
    if (selected) {
      ctx2d.save();
      ctx2d.strokeStyle = '#ffb454';
      ctx2d.lineWidth = 1.5 * PX;
      ctx2d.setLineDash([0.13, 0.085]);
      rrPath(ctx2d, -t.w / 2 - 0.09, -t.d / 2 - 0.09, t.w + 0.18, t.d + 0.18, 0.08);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
      ctx2d.fillStyle = '#ffb454';
      ctx2d.strokeStyle = 'rgba(24, 16, 8, 0.7)';
      for (const [hx, hy] of [
        [-t.w / 2 - 0.09, -t.d / 2 - 0.09],
        [t.w / 2 + 0.09, -t.d / 2 - 0.09],
        [t.w / 2 + 0.09, t.d / 2 + 0.09],
        [-t.w / 2 - 0.09, t.d / 2 + 0.09],
      ]) {
        rrPath(ctx2d, hx - 0.04, hy - 0.04, 0.08, 0.08, 0.018);
        ctx2d.fill();
        ctx2d.lineWidth = 0.9 * PX;
        ctx2d.stroke();
      }
      ctx2d.restore();
    } else if (hovered) {
      rrPath(ctx2d, -t.w / 2 - 0.07, -t.d / 2 - 0.07, t.w + 0.14, t.d + 0.14, 0.08);
      ctx2d.strokeStyle = '#ff8080';
      ctx2d.lineWidth = 1.6 * PX;
      ctx2d.setLineDash([0.12, 0.08]);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
    }
    ctx2d.restore();
  }
}

function drawRoomLabels() {
  for (const room of rooms) {
    if (room.area < 0.35) continue;
    const [sx, sy] = worldToScreen(room.labelPos.x, room.labelPos.y);
    const nameText = room.name;
    const areaText = fmtArea(room.area);
    ctx2d.save();
    ctx2d.font = `600 12.5px ${FONT_UI}`;
    const wName = ctx2d.measureText(nameText).width;
    ctx2d.font = `500 11.5px ${FONT_NUM}`;
    const wArea = ctx2d.measureText(areaText).width;
    const padL = 20;
    const dotW = 12;
    const padR = 11;
    const h = 25;
    const w = padL + wName + dotW + wArea + padR;
    const x = sx - w / 2;
    const y = sy - h / 2;
    const accent = roomAccent(room.index);
    // 胶囊底
    ctx2d.save();
    ctx2d.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx2d.shadowBlur = 12;
    ctx2d.shadowOffsetY = 3;
    rrPath(ctx2d, x, y, w, h, 8);
    ctx2d.fillStyle = 'rgba(7, 13, 24, 0.88)';
    ctx2d.fill();
    ctx2d.restore();
    rrPath(ctx2d, x, y, w, h, 8);
    ctx2d.strokeStyle = hexToRgba(accent, 0.34);
    ctx2d.lineWidth = 1;
    ctx2d.stroke();
    // 色点
    ctx2d.beginPath();
    ctx2d.arc(x + 11, sy, 3, 0, Math.PI * 2);
    ctx2d.fillStyle = accent;
    ctx2d.fill();
    // 房名
    ctx2d.font = `600 12.5px ${FONT_UI}`;
    ctx2d.fillStyle = '#f2f7ff';
    ctx2d.textAlign = 'left';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(nameText, x + padL, sy + 0.5);
    // 分隔点
    ctx2d.fillStyle = 'rgba(170, 190, 220, 0.55)';
    ctx2d.beginPath();
    ctx2d.arc(x + padL + wName + dotW / 2, sy, 1.4, 0, Math.PI * 2);
    ctx2d.fill();
    // 面积
    ctx2d.font = `500 11.5px ${FONT_NUM}`;
    ctx2d.fillStyle = '#a9d8ff';
    ctx2d.fillText(areaText, x + padL + wName + dotW, sy + 0.5);
    ctx2d.restore();
  }
}

function drawOverlays() {
  // 墙体工具：起点悬停提示 / 绘制预览
  if (ui.tool === 'wall' && !drag && hoverSnap && pointer.inside) {
    const [sx, sy] = worldToScreen(hoverSnap.x, hoverSnap.y);
    ctx2d.save();
    ctx2d.strokeStyle = hoverSnap.type === 'endpoint' ? '#ffb454' : hoverSnap.type === 'wall' ? '#8fe2ff' : 'rgba(160, 190, 235, 0.75)';
    ctx2d.lineWidth = 1.5;
    ctx2d.beginPath();
    ctx2d.arc(sx, sy, hoverSnap.type === 'grid' ? 4 : 8, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.restore();
  }
  if (drag && drag.type === 'drawWall') drawWallPreview(drag);

  // 门窗工具：悬停放样预览
  if ((ui.tool === 'door' || ui.tool === 'window') && !drag && hoverPlacement) {
    drawOpeningGhost(hoverPlacement);
  }
  // 家具库拖入预览
  if (paletteDrag && paletteDrag.world) drawPaletteGhost();

  // 空状态提示
  if (!state.walls.length && !state.furniture.length) {
    ctx2d.save();
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillStyle = 'rgba(214, 229, 250, 0.82)';
    ctx2d.font = `600 19px ${FONT_UI}`;
    ctx2d.fillText('空白蓝图 · 等待落笔', cssW / 2, cssH / 2 - 14);
    ctx2d.fillStyle = 'rgba(140, 166, 205, 0.82)';
    ctx2d.font = `400 12.5px ${FONT_UI}`;
    ctx2d.fillText('选择「绘制墙体」拖拽成墙，或从「预设」加载示范户型', cssW / 2, cssH / 2 + 16);
    ctx2d.restore();
  }
}

function drawWallPreview(d) {
  const s = d.start;
  const e = d.end;
  const [sx, sy] = worldToScreen(s.x, s.y);
  const [ex, ey] = worldToScreen(e.x, e.y);
  // 正交辅助线
  if (e.ortho) {
    ctx2d.save();
    ctx2d.strokeStyle = 'rgba(99, 212, 255, 0.30)';
    ctx2d.lineWidth = 1;
    ctx2d.setLineDash([5, 6]);
    ctx2d.beginPath();
    if (e.ortho === 'h') {
      ctx2d.moveTo(0, Math.round(sy) + 0.5);
      ctx2d.lineTo(cssW, Math.round(sy) + 0.5);
    } else {
      ctx2d.moveTo(Math.round(sx) + 0.5, 0);
      ctx2d.lineTo(Math.round(sx) + 0.5, cssH);
    }
    ctx2d.stroke();
    ctx2d.restore();
  }
  const len = Math.hypot(ex - sx, ey - sy);
  // 预览墙体
  if (len > 1) {
    const th = (WALL_T / 2) * view.scale;
    const nx = -(ey - sy) / len;
    const ny = (ex - sx) / len;
    const pts = [
      [sx + nx * th, sy + ny * th],
      [ex + nx * th, ey + ny * th],
      [ex - nx * th, ey - ny * th],
      [sx - nx * th, sy - ny * th],
    ];
    tracePoly(pts);
    ctx2d.fillStyle = e.snap === 'endpoint' ? 'rgba(255, 190, 105, 0.32)' : 'rgba(255, 190, 105, 0.22)';
    ctx2d.fill();
    ctx2d.strokeStyle = 'rgba(255, 196, 120, 0.88)';
    ctx2d.lineWidth = 1.2;
    ctx2d.stroke();
  }
  // 中心虚线
  ctx2d.save();
  ctx2d.strokeStyle = 'rgba(255, 210, 150, 0.92)';
  ctx2d.lineWidth = 1.5;
  ctx2d.setLineDash([6, 5]);
  ctx2d.beginPath();
  ctx2d.moveTo(sx, sy);
  ctx2d.lineTo(ex, ey);
  ctx2d.stroke();
  ctx2d.restore();
  drawDot(sx, sy, s.type === 'endpoint');
  drawDot(ex, ey, e.snap === 'endpoint');
  const lenM = Math.hypot(e.x - s.x, e.y - s.y);
  if (lenM > 0.05) {
    drawPill((sx + ex) / 2, (sy + ey) / 2 - 20, fmtM(lenM), {
      bg: 'rgba(16, 24, 40, 0.94)',
      border: 'rgba(255, 180, 84, 0.58)',
      color: '#ffe0b0',
      font: `600 12px ${FONT_NUM}`,
    });
  }
  if (e.snap === 'endpoint') {
    ctx2d.save();
    ctx2d.strokeStyle = '#ffb454';
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.arc(ex, ey, 9, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.restore();
    drawPill(ex, ey + 24, '端点磁吸 · 闭合', {
      bg: 'rgba(44, 30, 12, 0.94)',
      border: 'rgba(255, 180, 84, 0.65)',
      color: '#ffd9a4',
    });
  } else if (e.snap === 'wall') {
    drawPill(ex, ey + 24, '吸附墙体', {
      bg: 'rgba(10, 28, 42, 0.94)',
      border: 'rgba(99, 212, 255, 0.55)',
      color: '#bfeeff',
    });
  }
}

function drawOpeningGhost(pl) {
  const w = pl.wall;
  if (!w) return;
  const fr = wallFrame(w);
  const [sx, sy] = worldToScreen(w.ax, w.ay);
  const valid = pl.valid;
  const color = valid ? '#7fe0ff' : '#ff8080';
  ctx2d.save();
  ctx2d.translate(sx, sy);
  ctx2d.rotate(Math.atan2(w.by - w.ay, w.bx - w.ax));
  ctx2d.scale(view.scale, view.scale);
  const PX = 1 / view.scale;
  const { offset, width } = pl;
  const a = offset - width / 2;
  const b = offset + width / 2;
  const T = w.thickness;
  ctx2d.fillStyle = valid ? 'rgba(99, 212, 255, 0.24)' : 'rgba(255, 100, 100, 0.24)';
  ctx2d.fillRect(a, -T / 2 - 0.02, width, T + 0.04);
  ctx2d.setLineDash([0.12, 0.08]);
  ctx2d.strokeStyle = color;
  ctx2d.lineWidth = 1.6 * PX;
  ctx2d.strokeRect(a, -T / 2 - 0.055, width, T + 0.11);
  ctx2d.setLineDash([]);
  if (valid && ui.tool === 'window') {
    ctx2d.strokeStyle = '#d9f7ff';
    ctx2d.lineWidth = 1.4 * PX;
    ctx2d.beginPath();
    ctx2d.moveTo(a, 0);
    ctx2d.lineTo(b, 0);
    ctx2d.stroke();
  }
  if (valid && ui.tool === 'door') {
    ctx2d.strokeStyle = '#ffd08a';
    ctx2d.lineWidth = 2 * PX;
    ctx2d.beginPath();
    ctx2d.moveTo(a + 0.055, 0);
    ctx2d.lineTo(a + 0.055, Math.max(0, width - 0.11));
    ctx2d.stroke();
  }
  ctx2d.restore();
  const cx = w.ax + fr.ux * offset;
  const cy = w.ay + fr.uy * offset;
  const [px, py] = worldToScreen(cx, cy);
  const label = valid
    ? `${ui.tool === 'door' ? '门洞' : '窗洞'} · ${fmtM(width)}`
    : pl.reason === 'too-short' ? '墙体太短，无法开凿' : '空间不足，换个位置';
  drawPill(px, py - 26, label, {
    bg: valid ? 'rgba(9, 21, 36, 0.94)' : 'rgba(42, 16, 18, 0.94)',
    border: valid ? 'rgba(99, 212, 255, 0.52)' : 'rgba(255, 110, 110, 0.58)',
    color: valid ? '#cdefff' : '#ffc7c7',
  });
}

function drawPaletteGhost() {
  const typeId = paletteDrag.typeId;
  const t = FURNITURE_TYPES[typeId];
  if (!t || !FURNITURE_DRAWERS[typeId]) return;
  const [sx, sy] = worldToScreen(paletteDrag.world.x, paletteDrag.world.y);
  ctx2d.save();
  ctx2d.translate(sx, sy);
  ctx2d.scale(view.scale, view.scale);
  const PX = 1 / view.scale;
  ctx2d.globalAlpha = 0.82;
  ctx2d.lineJoin = 'round';
  FURNITURE_DRAWERS[typeId](ctx2d, PX);
  ctx2d.globalAlpha = 1;
  ctx2d.setLineDash([0.14, 0.09]);
  ctx2d.strokeStyle = '#ffb454';
  ctx2d.lineWidth = 1.5 * PX;
  rrPath(ctx2d, -t.w / 2 - 0.06, -t.d / 2 - 0.06, t.w + 0.12, t.d + 0.12, 0.08);
  ctx2d.stroke();
  ctx2d.setLineDash([]);
  ctx2d.restore();
  drawPill(sx, sy - (t.d / 2) * view.scale - 18, `${t.name} · 松开放置`, {
    bg: 'rgba(18, 26, 42, 0.94)',
    border: 'rgba(255, 180, 84, 0.58)',
    color: '#ffe0b0',
  });
}

/* ------------------------------------------------------------
   指针交互
   ------------------------------------------------------------ */
function startPan(e, deselectOnClick) {
  canvas2d.setPointerCapture?.(e.pointerId);
  drag = {
    type: 'pan',
    startX: e.clientX,
    startY: e.clientY,
    ox: view.ox,
    oy: view.oy,
    moved: false,
    deselectOnClick,
  };
  updateCursor();
}

function onCanvasPointerDown(e) {
  if (paletteDrag) return;
  const pt = clientToCanvas(e);
  const raw = screenToWorld(pt.x, pt.y);
  pointer.x = pt.x;
  pointer.y = pt.y;
  pointer.rawWorld = raw;
  pointer.inside = true;

  if (e.button === 1 || e.button === 2 || pressedKeys.has('Space')) {
    e.preventDefault();
    startPan(e, false);
    return;
  }
  if (e.button !== 0) return;

  if (ui.tool === 'select') {
    const hit = hitTest(raw);
    if (!hit) {
      startPan(e, true);
      return;
    }
    canvas2d.setPointerCapture?.(e.pointerId);
    if (hit.kind === 'furniture') {
      const idx = state.furniture.indexOf(hit.item);
      if (idx >= 0 && idx !== state.furniture.length - 1) {
        state.furniture.splice(idx, 1);
        state.furniture.push(hit.item);
      }
      ui.selected = { kind: 'furniture', id: hit.id };
      drag = {
        type: 'furniture',
        id: hit.id,
        offX: hit.item.x - raw.x,
        offY: hit.item.y - raw.y,
        moved: false,
      };
      invalidate();
    } else if (hit.kind === 'opening') {
      const w = wallById(hit.item.wallId);
      const fr = wallFrame(w);
      const s = (raw.x - w.ax) * fr.ux + (raw.y - w.ay) * fr.uy;
      ui.selected = { kind: 'opening', id: hit.id };
      drag = { type: 'opening', id: hit.id, startS: s, origOffset: hit.item.offset, moved: false };
      invalidate();
    } else if (hit.kind === 'wall') {
      ui.selected = { kind: 'wall', id: hit.id };
      drag = {
        type: 'moveWall',
        id: hit.id,
        start: raw,
        orig: { ax: hit.item.ax, ay: hit.item.ay, bx: hit.item.bx, by: hit.item.by },
        moved: false,
      };
      invalidate();
    }
    updateCursor();
    return;
  }

  if (ui.tool === 'wall') {
    canvas2d.setPointerCapture?.(e.pointerId);
    const start = computeWallStart(raw);
    drag = { type: 'drawWall', start, end: { ...start, ortho: null, snap: start.type }, moved: false };
    updateCursor();
    requestDraw2D();
    return;
  }

  if (ui.tool === 'door' || ui.tool === 'window') {
    const kind = ui.tool;
    const pl = findOpeningPlacement(raw, kind);
    if (!pl) {
      showToast(`请点击墙体来开凿${kind === 'door' ? '门洞' : '窗洞'}`, 'warn');
      return;
    }
    if (!pl.valid) {
      showToast(pl.reason === 'too-short' ? '这段墙体太短，无法开凿' : '墙体剩余空间不足，换个位置试试', 'warn');
      return;
    }
    const op = addOpening(pl, kind);
    ui.selected = { kind: 'opening', id: op.id };
    hoverPlacement = findOpeningPlacement(raw, kind);
    invalidate();
    showToast(`${kind === 'door' ? '已开凿门洞' : '已开凿采光窗洞'} · 宽 ${op.width.toFixed(2)} m`, 'info');
    return;
  }

  if (ui.tool === 'eraser') {
    canvas2d.setPointerCapture?.(e.pointerId);
    drag = { type: 'erase' };
    eraseAt(raw);
    updateCursor();
  }
}

function updateHover(raw) {
  hoverPlacement = null;
  hoverSnap = null;
  hoverHit = null;
  if (ui.tool === 'wall') {
    hoverSnap = computeWallStart(raw);
  } else if (ui.tool === 'door' || ui.tool === 'window') {
    hoverPlacement = findOpeningPlacement(raw, ui.tool);
  } else if (ui.tool === 'eraser') {
    hoverHit = hitTest(raw);
  } else if (ui.tool === 'select') {
    hoverHit = hitTest(raw);
  }
}

function onCanvasPointerMove(e) {
  const pt = clientToCanvas(e);
  const raw = screenToWorld(pt.x, pt.y);
  pointer.x = pt.x;
  pointer.y = pt.y;
  pointer.rawWorld = raw;
  pointer.shift = e.shiftKey;
  pointer.inside = pt.x >= 0 && pt.y >= 0 && pt.x <= cssW && pt.y <= cssH;

  if (drag) {
    if (drag.type === 'pan') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      view.ox = drag.ox + dx;
      view.oy = drag.oy + dy;
      requestDraw2D();
      return;
    }
    if (drag.type === 'drawWall') {
      const end = computeWallEnd(drag.start, raw, e.shiftKey);
      drag.end = end;
      drag.moved = Math.hypot(end.x - drag.start.x, end.y - drag.start.y) > 0.02;
      requestDraw2D();
      return;
    }
    if (drag.type === 'furniture') {
      const f = furnitureById(drag.id);
      if (f) {
        f.x = roundTo(raw.x + drag.offX, 0.05);
        f.y = roundTo(raw.y + drag.offY, 0.05);
        drag.moved = true;
        invalidate();
      }
      return;
    }
    if (drag.type === 'opening') {
      const op = openingById(drag.id);
      if (op) {
        const w = wallById(op.wallId);
        if (w) {
          const fr = wallFrame(w);
          const s = (raw.x - w.ax) * fr.ux + (raw.y - w.ay) * fr.uy;
          const desired = roundTo(drag.origOffset + (s - drag.startS), 0.05);
          const others = state.openings
            .filter((o) => o.wallId === w.id && o.id !== op.id)
            .map((o) => getOpeningRange(o));
          const slot = findFreeSlot(fr.L, op.width, desired, others);
          if (slot) {
            op.offset = slot.offset;
            drag.moved = true;
            invalidate();
          }
        }
      }
      return;
    }
    if (drag.type === 'moveWall') {
      const w = wallById(drag.id);
      if (w) {
        const dx = roundTo(raw.x - drag.start.x, 0.05);
        const dy = roundTo(raw.y - drag.start.y, 0.05);
        w.ax = drag.orig.ax + dx;
        w.ay = drag.orig.ay + dy;
        w.bx = drag.orig.bx + dx;
        w.by = drag.orig.by + dy;
        drag.moved = true;
        invalidate();
      }
      return;
    }
    if (drag.type === 'erase') {
      eraseAt(raw);
      return;
    }
  }

  updateHover(raw);
  if (ui.tool === 'select' && hoverHit) {
    canvas2d.style.cursor = hoverHit.kind === 'furniture' ? 'grab' : 'pointer';
  } else {
    updateCursor();
  }
  requestDraw2D();
}

function onCanvasPointerUp(e) {
  if (!drag) return;
  try {
    if (canvas2d.hasPointerCapture?.(e.pointerId)) canvas2d.releasePointerCapture(e.pointerId);
  } catch (_) { /* 忽略释放异常 */ }
  const d = drag;
  drag = null;

  if (d.type === 'pan') {
    if (d.deselectOnClick && !d.moved) {
      if (ui.selected) {
        ui.selected = null;
        invalidate();
      } else {
        requestDraw2D();
      }
    } else {
      requestDraw2D();
    }
    updateCursor();
    return;
  }
  if (d.type === 'drawWall') {
    const len = Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y);
    if (len >= 0.2) {
      const w = addWall(d.start.x, d.start.y, d.end.x, d.end.y);
      if (w) showToast(`墙体已绘制 · ${fmtM(len)}`, 'info');
    }
    updateHover(pointer.rawWorld);
    updateCursor();
    requestDraw2D();
    return;
  }
  if (d.type === 'furniture' || d.type === 'moveWall' || d.type === 'opening') {
    updateCursor();
    requestDraw2D();
    return;
  }
  if (d.type === 'erase') {
    updateHover(pointer.rawWorld);
    updateCursor();
    return;
  }
}

function onCanvasPointerCancel() {
  if (drag) {
    drag = null;
    updateCursor();
    requestDraw2D();
  }
}

function onCanvasPointerLeave() {
  if (drag) return;
  pointer.inside = false;
  hoverPlacement = null;
  hoverSnap = null;
  hoverHit = null;
  canvas2d.style.cursor = ui.tool === 'select' ? 'grab' : ui.tool === 'eraser' ? 'cell' : 'crosshair';
  requestDraw2D();
}

function onCanvasWheel(e) {
  e.preventDefault();
  const pt = clientToCanvas(e);
  const factor = clamp(Math.exp(-e.deltaY * 0.0012), 0.72, 1.38);
  zoomAt(pt.x, pt.y, factor);
}

/* ------------------------------------------------------------
   家具库（拖拽放置 / 点击添加）
   ------------------------------------------------------------ */
function initFurnitureDock() {
  const dockItems = document.getElementById('dockItems');
  if (!dockItems) return;
  dockItems.innerHTML = '';
  for (const typeId of FURNITURE_ORDER) {
    const t = FURNITURE_TYPES[typeId];
    const btn = document.createElement('button');
    btn.className = 'dock-item';
    btn.dataset.type = typeId;
    btn.title = `拖入蓝图放置「${t.name}」`;
    const cv = document.createElement('canvas');
    btn.appendChild(cv);
    const sp = document.createElement('span');
    sp.textContent = t.name;
    btn.appendChild(sp);
    dockItems.appendChild(btn);
    renderPaletteIcon(cv, typeId);
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      startPaletteDrag(e, typeId);
    });
  }
}

function startPaletteDrag(e, typeId) {
  const ghost = document.getElementById('dragGhost');
  if (!ghost) return;
  ghost.innerHTML = '';
  const cv = document.createElement('canvas');
  ghost.appendChild(cv);
  renderPaletteIcon(cv, typeId);
  ghost.style.display = 'grid';
  paletteDrag = {
    typeId,
    startX: e.clientX,
    startY: e.clientY,
    x: e.clientX,
    y: e.clientY,
    world: null,
    moved: false,
  };
  positionPaletteGhost();
  window.addEventListener('pointermove', onPalettePointerMove);
  window.addEventListener('pointerup', onPalettePointerUp);
  window.addEventListener('pointercancel', onPalettePointerUp);
}

function positionPaletteGhost() {
  const ghost = document.getElementById('dragGhost');
  if (!ghost || !paletteDrag) return;
  ghost.style.transform = `translate(${paletteDrag.x}px, ${paletteDrag.y}px)`;
}

function onPalettePointerMove(e) {
  if (!paletteDrag) return;
  paletteDrag.x = e.clientX;
  paletteDrag.y = e.clientY;
  if (Math.hypot(e.clientX - paletteDrag.startX, e.clientY - paletteDrag.startY) > 4) {
    paletteDrag.moved = true;
  }
  const r = canvas2d.getBoundingClientRect();
  const inside = r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (inside) {
    const raw = screenToWorld(e.clientX - r.left, e.clientY - r.top);
    paletteDrag.world = { x: roundTo(raw.x, 0.05), y: roundTo(raw.y, 0.05) };
  } else {
    paletteDrag.world = null;
  }
  const ghost = document.getElementById('dragGhost');
  if (ghost) ghost.style.display = paletteDrag.world ? 'none' : 'grid';
  positionPaletteGhost();
  requestDraw2D();
}

function onPalettePointerUp() {
  window.removeEventListener('pointermove', onPalettePointerMove);
  window.removeEventListener('pointerup', onPalettePointerUp);
  window.removeEventListener('pointercancel', onPalettePointerUp);
  const pd = paletteDrag;
  paletteDrag = null;
  const ghost = document.getElementById('dragGhost');
  if (ghost) ghost.style.display = 'none';
  if (!pd) {
    requestDraw2D();
    return;
  }
  const t = FURNITURE_TYPES[pd.typeId];
  if (!pd.moved) {
    // 点击家具卡片：放到当前视图中心
    if (cssW > 20 && cssH > 20) {
      const c = screenToWorld(cssW / 2, cssH / 2 - 30);
      const item = addFurniture(pd.typeId, c.x, c.y, 0);
      if (item && t) showToast(`已添加「${t.name}」· 按 R 键可 90° 旋转`, 'info');
    }
  } else if (pd.world && t) {
    const item = addFurniture(pd.typeId, pd.world.x, pd.world.y, 0);
    if (item) showToast(`已放置「${t.name}」· 按 R 键旋转`, 'info');
  }
  requestDraw2D();
}

/* ------------------------------------------------------------
   预设加载 / 清空（依赖 3D 重置与视图适配）
   ------------------------------------------------------------ */
function loadPreset(id, opts = {}) {
  if (!loadPresetData(id)) return false;
  ui.selected = null;
  ui.tool = 'select';
  if (drag) drag = null;
  document.querySelectorAll('#toolButtons .tool-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === 'select');
  });
  updateHint2D();
  recomputeDerived();
  requestDraw2D();
  fitView2D();
  if (typeof reset3DForPreset === 'function') reset3DForPreset();
  invalidate();
  if (!opts.silent) showToast(`已加载预设 · ${PRESETS[id].title}`, 'info');
  return true;
}

function clearAllBlueprint(opts = {}) {
  clearStateData();
  if (drag) drag = null;
  hoverPlacement = null;
  hoverSnap = null;
  hoverHit = null;
  invalidate();
  if (typeof reset3DForPreset === 'function') reset3DForPreset(true);
  if (!opts.silent) showToast('蓝图已清空 · 可重新开始绘制或加载预设', 'info');
}

function initEditor2D() {
  canvas2d.addEventListener('pointerdown', onCanvasPointerDown);
  canvas2d.addEventListener('pointermove', onCanvasPointerMove);
  canvas2d.addEventListener('pointerup', onCanvasPointerUp);
  canvas2d.addEventListener('pointercancel', onCanvasPointerCancel);
  canvas2d.addEventListener('pointerleave', onCanvasPointerLeave);
  canvas2d.addEventListener('wheel', onCanvasWheel, { passive: false });
  canvas2d.addEventListener('contextmenu', (e) => e.preventDefault());
  initFurnitureDock();
  updateHint2D();
  const ro = new ResizeObserver(() => resizeCanvas2D());
  ro.observe(wrap2d);
  resizeCanvas2D();
}