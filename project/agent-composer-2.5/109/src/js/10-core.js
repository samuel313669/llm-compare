/* ============================================================
   10-core.js · 常量 / 工具 / 数据模型 / 预设户型 / 房间识别
   ============================================================ */

const DEG = Math.PI / 180;
const WALL_T = 0.2;          // 墙厚（米）
const WALL_H = 2.8;          // 墙高（米）
const GRID_STEP = 0.5;       // 蓝图网格：1 格 = 0.5 米
const SNAP_PX = 14;          // 端点 / 墙体磁吸像素半径
const MIN_SCALE = 16;        // 最小缩放（px / m）
const MAX_SCALE = 280;       // 最大缩放（px / m）
const BASE_SCALE = 70;       // 100% 基准缩放（px / m）

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const roundTo = (v, step = 0.05) => Math.round(v / step) * step;
const fmtM = (v) => `${Number(v).toFixed(2)} m`;
const fmtArea = (v) => `${Number(v).toFixed(1)} m²`;

function dist2(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function wallLength(w) {
  return Math.hypot(w.bx - w.ax, w.by - w.ay);
}

/** 墙体局部坐标系：u 沿 A→B，n 为左侧法线（与 2D 画布 / 3D 局部 +Z 对齐） */
function wallFrame(w) {
  const L = wallLength(w) || 1e-6;
  const ux = (w.bx - w.ax) / L;
  const uy = (w.by - w.ay) / L;
  return { L, ux, uy, nx: -uy, ny: ux };
}

/** 点到线段的最近点距离与参数 t */
function distPointSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const L2 = vx * vx + vy * vy;
  let t = L2 > 1e-12 ? ((px - ax) * vx + (py - ay) * vy) / L2 : 0;
  t = clamp(t, 0, 1);
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return { d: Math.hypot(px - cx, py - cy), t, cx, cy };
}

/* ------------------------------------------------------------
   2D 家具库（9 类必备 + 尺寸定义，2D 符号与 3D 模型共用）
   ------------------------------------------------------------ */
const FURNITURE_TYPES = {
  doubleBed:   { id: 'doubleBed',   name: '双人床',     w: 1.8,  d: 2.0 },
  lSofa:       { id: 'lSofa',       name: 'L 型沙发',   w: 2.6,  d: 1.8 },
  coffeeTable: { id: 'coffeeTable', name: '茶几',       w: 1.2,  d: 0.6 },
  diningSet:   { id: 'diningSet',   name: '餐桌椅组',   w: 1.5,  d: 1.9 },
  deskComputer:{ id: 'deskComputer',name: '书桌电脑',   w: 1.4,  d: 1.2 },
  bathtub:     { id: 'bathtub',     name: '浴缸',       w: 1.7,  d: 0.8 },
  toilet:      { id: 'toilet',      name: '马桶',       w: 0.45, d: 0.7 },
  plant:       { id: 'plant',       name: '绿植盆栽',   w: 0.6,  d: 0.6 },
  floorLamp:   { id: 'floorLamp',   name: '暖光落地灯', w: 0.45, d: 0.45 },
};
const FURNITURE_ORDER = ['doubleBed', 'lSofa', 'coffeeTable', 'diningSet', 'deskComputer', 'bathtub', 'toilet', 'plant', 'floorLamp'];

const OPENING_DEFAULTS = {
  door:   { width: 0.9,  height: 2.1,  sill: 0,   swing: 1 },
  window: { width: 1.5,  height: 1.3,  sill: 0.9, swing: 0 },
};

/* ------------------------------------------------------------
   预设户型（坐标单位：米；y 轴向下）
   ------------------------------------------------------------ */
const PRESETS = {
  /* 精致一室一厅北欧示范户型：客厅 + 卧室 + 卫生间，开放 LDK */
  nordic: {
    id: 'nordic',
    name: '北欧一室一厅',
    title: '精致一室一厅北欧示范户型',
    walls: [
      [0, 0, 7.2, 0],          // 0 北外墙
      [7.2, 0, 7.2, 6.0],      // 1 东外墙
      [7.2, 6.0, 0, 6.0],      // 2 南外墙
      [0, 6.0, 0, 0],          // 3 西外墙
      [4.2, 0, 4.2, 6.0],      // 4 内隔墙 x = 4.2
      [4.2, 3.3, 7.2, 3.3],    // 5 卧室 / 卫生间 隔墙
    ],
    openings: [
      { wall: 0, kind: 'window', offset: 2.1, width: 1.5,  height: 1.3,  sill: 0.95 }, // 客厅北窗
      { wall: 0, kind: 'window', offset: 5.8, width: 1.6,  height: 1.35, sill: 0.85 }, // 卧室北窗
      { wall: 2, kind: 'window', offset: 4.3, width: 2.2,  height: 1.4,  sill: 0.75 }, // 客厅南向大窗
      { wall: 2, kind: 'window', offset: 1.2, width: 0.9,  height: 1.0,  sill: 1.35 }, // 卫生间南窗
      { wall: 2, kind: 'door',   offset: 6.4, width: 1.05, height: 2.15, swing: 1 },  // 入户门
      { wall: 4, kind: 'door',   offset: 2.65, width: 0.9, height: 2.1,  swing: -1 }, // 卧室门
      { wall: 4, kind: 'door',   offset: 4.55, width: 0.85, height: 2.1, swing: -1 }, // 卫生间门
    ],
    furniture: [
      ['doubleBed',   5.7,  1.1,  0],
      ['lSofa',       1.02, 2.0,  90],
      ['coffeeTable', 2.55, 2.15, 90],
      ['diningSet',   2.35, 4.55, 0],
      ['deskComputer',3.3,  0.72, 0],
      ['bathtub',     6.05, 5.45, 0],
      ['toilet',      6.74, 3.95, 270],
      ['plant',       3.78, 5.5,  0],
      ['plant',       6.78, 2.88, 0],
      ['floorLamp',   0.45, 0.38, 0],
      ['floorLamp',   4.55, 0.45, 0],
    ],
    hints: [ [1.8, 3.4, '客厅'], [5.7, 1.8, '卧室'], [5.7, 4.6, '卫生间'] ],
  },

  /* 温馨两室一厅：客厅 + 主卧 + 次卧 + 卫生间 */
  family: {
    id: 'family',
    name: '温馨两室一厅',
    title: '温馨两室一厅',
    walls: [
      [0, 0, 9.0, 0],          // 0 北外墙
      [9.0, 0, 9.0, 7.0],      // 1 东外墙
      [9.0, 7.0, 0, 7.0],      // 2 南外墙
      [0, 7.0, 0, 0],          // 3 西外墙
      [4.6, 0, 4.6, 7.0],      // 4 纵向隔墙
      [4.6, 2.6, 9.0, 2.6],    // 5 主卧 / 次卧 隔墙
      [4.6, 5.0, 9.0, 5.0],    // 6 次卧 / 卫生间 隔墙
    ],
    openings: [
      { wall: 0, kind: 'window', offset: 2.2, width: 1.6,  height: 1.35, sill: 0.85 }, // 客厅北窗
      { wall: 0, kind: 'window', offset: 6.8, width: 1.4,  height: 1.35, sill: 0.85 }, // 主卧北窗
      { wall: 1, kind: 'window', offset: 3.8, width: 1.2,  height: 1.35, sill: 0.9 },  // 次卧东窗
      { wall: 2, kind: 'window', offset: 7.5, width: 1.5,  height: 1.35, sill: 0.85 }, // 客厅南窗
      { wall: 2, kind: 'window', offset: 2.2, width: 1.0,  height: 0.9,  sill: 1.45 }, // 卫生间南窗
      { wall: 2, kind: 'door',   offset: 4.9, width: 1.0,  height: 2.15, swing: 1 },  // 入户门
      { wall: 3, kind: 'window', offset: 3.5, width: 1.8,  height: 1.35, sill: 0.85 }, // 客厅西窗
      { wall: 4, kind: 'door',   offset: 1.3, width: 0.9,  height: 2.1,  swing: -1 }, // 主卧门
      { wall: 4, kind: 'door',   offset: 3.75, width: 0.9, height: 2.1,  swing: -1 }, // 次卧门
      { wall: 4, kind: 'door',   offset: 6.0, width: 0.85, height: 2.1,  swing: -1 }, // 卫生间门
    ],
    furniture: [
      ['doubleBed',   6.8,  1.1,  0],
      ['doubleBed',   6.6,  3.7,  0],
      ['lSofa',       1.02, 2.0,  90],
      ['coffeeTable', 2.55, 2.15, 90],
      ['diningSet',   2.35, 4.4,  0],
      ['deskComputer',3.5,  0.72, 0],
      ['deskComputer',8.25, 3.7,  90],
      ['bathtub',     7.75, 6.42, 0],
      ['toilet',      8.5,  5.5,  270],
      ['plant',       4.15, 5.6,  0],
      ['plant',       8.55, 2.15, 0],
      ['floorLamp',   0.45, 0.38, 0],
      ['floorLamp',   8.5,  0.5,  0],
    ],
    hints: [ [2.0, 3.2, '客厅'], [6.8, 1.3, '主卧'], [6.4, 3.7, '次卧'], [5.7, 6.2, '卫生间'] ],
  },

  /* 自在 LOFT 开间：L 型起居室 + 独立卫生间 */
  loft: {
    id: 'loft',
    name: '自在 LOFT 开间',
    title: '自在 LOFT 开间',
    walls: [
      [0, 0, 6.8, 0],          // 0 北外墙
      [6.8, 0, 6.8, 5.2],      // 1 东外墙
      [6.8, 5.2, 0, 5.2],      // 2 南外墙
      [0, 5.2, 0, 0],          // 3 西外墙
      [4.6, 2.6, 4.6, 5.2],    // 4 卫生间西墙
      [4.6, 2.6, 6.8, 2.6],    // 5 卫生间北墙
    ],
    openings: [
      { wall: 0, kind: 'window', offset: 1.0, width: 1.3,  height: 1.3,  sill: 0.85 }, // 起居室北窗
      { wall: 0, kind: 'window', offset: 5.4, width: 1.4,  height: 1.35, sill: 0.85 }, // 床区北窗
      { wall: 2, kind: 'window', offset: 1.2, width: 1.0,  height: 1.0,  sill: 1.4 },  // 卫生间南窗
      { wall: 2, kind: 'door',   offset: 3.4, width: 1.0,  height: 2.15, swing: 1 },  // 入户门
      { wall: 3, kind: 'window', offset: 1.5, width: 1.4,  height: 1.35, sill: 0.9 },  // 西向窗
      { wall: 5, kind: 'door',   offset: 0.65, width: 0.85, height: 2.1, swing: 1 },  // 卫生间门
    ],
    furniture: [
      ['doubleBed',   5.4,  1.3,  0],
      ['lSofa',       1.02, 1.55, 90],
      ['coffeeTable', 2.55, 1.65, 90],
      ['deskComputer',3.4,  0.75, 0],
      ['floorLamp',   4.05, 2.05, 0],
      ['diningSet',   1.3,  4.05, 0],
      ['plant',       4.12, 4.62, 0],
      ['bathtub',     5.5,  4.0,  90],
      ['toilet',      6.33, 3.0,  270],
    ],
    hints: [ [2.4, 3.5, '起居室'], [6.2, 3.6, '卫生间'] ],
  },
};

/* ------------------------------------------------------------
   运行时状态
   ------------------------------------------------------------ */
const state = {
  walls: [],
  openings: [],
  furniture: [],
  roomHints: [],
};

const settings = {
  floorMat: 'oak',    // oak | marble | herringbone
  wallMat: 'cream',   // cream | microcement | sage
  lighting: 'day',    // day | night
};

const ui = {
  tool: 'select',
  selected: null,     // { kind:'furniture'|'wall'|'opening', id }
  viewMode: 'split',  // split | 2d | 3d
  cameraMode: 'orbit',// orbit | fps
  presetId: 'nordic',
};

let rooms = [];
let idCounters = { w: 0, o: 0, f: 0 };

function nextId(prefix) {
  idCounters[prefix] = (idCounters[prefix] || 0) + 1;
  return `${prefix}${idCounters[prefix]}`;
}
function resetIds() {
  idCounters = { w: 0, o: 0, f: 0 };
}
const wallById = (id) => state.walls.find((w) => w.id === id) || null;
const openingById = (id) => state.openings.find((o) => o.id === id) || null;
const furnitureById = (id) => state.furniture.find((f) => f.id === id) || null;
const openingsOfWall = (wallId) => state.openings.filter((o) => o.wallId === wallId);

/** 洞口在墙长方向上的区间 [a, b]（米，已夹紧到墙体范围内） */
function getOpeningRange(op) {
  const w = wallById(op.wallId);
  if (!w) return [0, 0];
  const L = wallLength(w);
  return [clamp(op.offset - op.width / 2, 0, L), clamp(op.offset + op.width / 2, 0, L)];
}

/** 把预设数据写入运行态（视图与 3D 由调用方重置） */
function loadPresetData(id) {
  const p = PRESETS[id];
  if (!p) return false;
  resetIds();
  state.walls = p.walls.map(([ax, ay, bx, by]) => ({
    id: nextId('w'), ax, ay, bx, by, thickness: WALL_T, height: WALL_H,
  }));
  state.openings = p.openings.map((o) => {
    const def = OPENING_DEFAULTS[o.kind];
    return {
      id: nextId('o'),
      wallId: state.walls[o.wall].id,
      kind: o.kind,
      offset: o.offset,
      width: o.width ?? def.width,
      height: o.height ?? def.height,
      sill: o.sill ?? def.sill,
      swing: o.swing ?? def.swing ?? 1,
      open: false,
    };
  });
  state.furniture = p.furniture.map(([type, x, y, rot]) => ({
    id: nextId('f'),
    type,
    x,
    y,
    rotation: (((rot || 0) % 360) + 360) % 360,
  }));
  state.roomHints = (p.hints || []).map(([x, y, name]) => ({ x, y, name }));
  ui.presetId = id;
  return true;
}

function clearStateData() {
  resetIds();
  state.walls = [];
  state.openings = [];
  state.furniture = [];
  state.roomHints = [];
  ui.presetId = 'custom';
  ui.selected = null;
}

/* ------------------------------------------------------------
   房间自动识别（平面图半边面遍历）与建筑标注
   ------------------------------------------------------------ */
function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = ((yi > y) !== (yj > y)) &&
      (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonCentroid(poly) {
  let a2 = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cross = p.x * q.y - q.x * p.y;
    a2 += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a2) < 1e-9) {
    const n = poly.length || 1;
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }
  return { x: cx / (3 * a2), y: cy / (3 * a2) };
}

function polygonBoundaryDistance(x, y, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const d = distPointSegment(x, y, p.x, p.y, q.x, q.y).d;
    if (d < best) best = d;
  }
  return best;
}

/** 为面积标注选取多边形内部最佳位置（凹多边形也能居中） */
function bestLabelPoint(poly) {
  const c = polygonCentroid(poly);
  if (pointInPolygon(c.x, c.y, poly) && polygonBoundaryDistance(c.x, c.y, poly) >= 0.3) {
    return { x: c.x, y: c.y };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of poly) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const span = Math.max(maxX - minX, maxY - minY, 0.5);
  const step = clamp(span / 42, 0.08, 0.25);
  let best = null;
  let bestScore = -Infinity;
  for (let y = minY + step / 2; y <= maxY; y += step) {
    for (let x = minX + step / 2; x <= maxX; x += step) {
      if (!pointInPolygon(x, y, poly)) continue;
      const clearance = polygonBoundaryDistance(x, y, poly);
      const score = clearance - 0.02 * Math.hypot(x - c.x, y - c.y);
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best || c;
}

const AUTO_ROOM_NAMES = ['客厅', '卧室', '厨房', '卫生间', '书房', '餐厅', '阳台', '储物间', '过道', '玄关'];

/**
 * 由墙段中心线图自动检测所有闭合房间：
 * - 节点按容差合并，半边走最小面环；
 * - 仅保留正向闭合面（内部房间），面积取鞋带公式；
 * - 名称优先匹配 roomHints 锚点，其次按面积从大到小自动命名。
 */
function detectRooms(walls, hints = []) {
  const NODE_TOL = 0.06;
  const validWalls = walls.filter((w) => wallLength(w) >= 0.08);
  // 先在交叉点 / T 形连接处把墙段切成平面图边，保证丁字墙也能围合出独立房间
  const splits = validWalls.map(() => []);
  const addSplit = (wi, s) => {
    const L = wallLength(validWalls[wi]);
    if (s > 0.04 && s < L - 0.04) splits[wi].push(s);
  };
  for (let wi = 0; wi < validWalls.length; wi++) {
    const w = validWalls[wi];
    const fr = wallFrame(w);
    for (let wj = 0; wj < validWalls.length; wj++) {
      if (wi === wj) continue;
      const o = validWalls[wj];
      for (const [px, py] of [[o.ax, o.ay], [o.bx, o.by]]) {
        const s = (px - w.ax) * fr.ux + (py - w.ay) * fr.uy;
        const perp = Math.abs((px - w.ax) * fr.nx + (py - w.ay) * fr.ny);
        if (perp <= 0.035) addSplit(wi, s);
      }
    }
  }
  for (let i = 0; i < validWalls.length; i++) {
    for (let j = i + 1; j < validWalls.length; j++) {
      const w1 = validWalls[i];
      const w2 = validWalls[j];
      const rx = w1.bx - w1.ax, ry = w1.by - w1.ay;
      const sx = w2.bx - w2.ax, sy = w2.by - w2.ay;
      const L1 = Math.hypot(rx, ry), L2 = Math.hypot(sx, sy);
      const den = rx * sy - ry * sx;
      const qx = w2.ax - w1.ax, qy = w2.ay - w1.ay;
      if (Math.abs(den) > 1e-9) {
        const t = (qx * sy - qy * sx) / den;
        const u = (qx * ry - qy * rx) / den;
        const eps1 = 0.035 / L1, eps2 = 0.035 / L2;
        if (t >= -eps1 && t <= 1 + eps1 && u >= -eps2 && u <= 1 + eps2) {
          addSplit(i, clamp(t, 0, 1) * L1);
          addSplit(j, clamp(u, 0, 1) * L2);
        }
      }
    }
  }

  const nodes = [];
  const nodeAt = (x, y) => {
    for (let i = 0; i < nodes.length; i++) {
      if (Math.hypot(nodes[i].x - x, nodes[i].y - y) <= NODE_TOL) return i;
    }
    nodes.push({ x, y });
    return nodes.length - 1;
  };
  const segs = [];
  for (let wi = 0; wi < validWalls.length; wi++) {
    const w = validWalls[wi];
    const fr = wallFrame(w);
    const ds = splits[wi].sort((a, b) => a - b);
    const cuts = [0];
    for (const s of ds) {
      if (s - cuts[cuts.length - 1] > 0.035 && fr.L - s > 0.035) cuts.push(s);
    }
    cuts.push(fr.L);
    for (let k = 0; k < cuts.length - 1; k++) {
      const s0 = cuts[k], s1 = cuts[k + 1];
      const ax = w.ax + fr.ux * s0, ay = w.ay + fr.uy * s0;
      const bx = w.ax + fr.ux * s1, by = w.ay + fr.uy * s1;
      const a = nodeAt(ax, ay);
      const b = nodeAt(bx, by);
      if (a === b) continue;
      if (segs.some((sg) => (sg.a === a && sg.b === b) || (sg.a === b && sg.b === a))) continue;
      segs.push({ a, b });
    }
  }
  if (segs.length < 2) return [];

  const half = [];
  for (const s of segs) {
    const na = nodes[s.a];
    const nb = nodes[s.b];
    const i0 = half.length;
    half.push({ from: s.a, to: s.b, ang: Math.atan2(nb.y - na.y, nb.x - na.x), twin: i0 + 1, used: false });
    half.push({ from: s.b, to: s.a, ang: Math.atan2(na.y - nb.y, na.x - nb.x), twin: i0, used: false });
  }
  const outgoing = nodes.map(() => []);
  half.forEach((h, i) => outgoing[h.from].push(i));
  for (const arr of outgoing) arr.sort((i, j) => half[i].ang - half[j].ang);

  const next = new Array(half.length).fill(-1);
  for (let i = 0; i < half.length; i++) {
    const h = half[i];
    const arr = outgoing[h.to];
    if (!arr.length) continue;
    let idx = arr.indexOf(h.twin);
    if (idx < 0) {
      const target = half[h.twin].ang;
      let bd = Infinity;
      arr.forEach((ei, k) => {
        const d = Math.abs(Math.atan2(Math.sin(half[ei].ang - target), Math.cos(half[ei].ang - target)));
        if (d < bd) { bd = d; idx = k; }
      });
    }
    // 在目标节点处，取 incoming 反方向边顺时针方向的下一条边，使内部面保持正向闭合
    next[i] = arr[(idx - 1 + arr.length) % arr.length];
  }

  const faces = [];
  for (let i = 0; i < half.length; i++) {
    if (half[i].used) continue;
    const loop = [];
    let cur = i;
    let guard = 0;
    while (cur >= 0 && !half[cur].used && guard++ <= half.length + 1) {
      half[cur].used = true;
      loop.push(cur);
      cur = next[cur];
    }
    if (loop.length < 2) continue;
    const poly = loop.map((ei) => ({ x: nodes[half[ei].from].x, y: nodes[half[ei].from].y }));
    let area2 = 0;
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k];
      const q = poly[(k + 1) % poly.length];
      area2 += p.x * q.y - q.x * p.y;
    }
    const signed = area2 / 2;
    if (signed > 0.06) faces.push({ poly, area: signed });
  }
  if (!faces.length) return [];

  faces.sort((a, b) => b.area - a.area);
  const usedNames = new Set();
  const named = faces.map((f) => {
    let hintName = null;
    for (const h of hints || []) {
      if (pointInPolygon(h.x, h.y, f.poly)) { hintName = h.name; break; }
    }
    if (hintName) usedNames.add(hintName);
    return { ...f, hintName };
  });
  let autoIdx = 0;
  return named.map((f, idx) => {
    let name = f.hintName;
    if (!name) {
      while (autoIdx < AUTO_ROOM_NAMES.length && usedNames.has(AUTO_ROOM_NAMES[autoIdx])) autoIdx++;
      name = autoIdx < AUTO_ROOM_NAMES.length ? AUTO_ROOM_NAMES[autoIdx++] : `房间 ${idx + 1}`;
      usedNames.add(name);
    }
    const labelPos = bestLabelPoint(f.poly);
    const centroid = polygonCentroid(f.poly);
    return {
      id: `r${idx + 1}`,
      index: idx,
      name,
      area: f.area,
      polygon: f.poly,
      labelPos,
      centroid,
    };
  });
}

/** 单段墙体长度格式化（2D 标注用） */
function wallLabelText(w) {
  return fmtM(wallLength(w));
}

/** 安全序列化运行态（调试 / 测试用） */
function snapshotState() {
  return JSON.parse(JSON.stringify({
    walls: state.walls,
    openings: state.openings,
    furniture: state.furniture,
    roomHints: state.roomHints,
    rooms,
    settings,
    ui,
  }));
}