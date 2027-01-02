/* ============================================================
   10-map.js — 24×24 手写网格地牢地图、实体出生点与寻路辅助
   ============================================================ */

/* 图例：
   # 砖墙(1)  S 石墙(2)  M 苔石墙(3)  I 铁墙(4)  E 出口闸门(5)
   . 地面     P 玩家出生  e 骷髅守卫   x 骷髅队长（精英）
   h 血包     a 弹药箱                                          */
const LEVEL_ROWS = [
  '##########SSSSSSSIIIIIII',  // 0
  '#......###SSSSSSSI....II',  // 1
  '#......###.......I..a.II',  // 2
  '#..P...........e......II',  // 3
  '#....a.###..S.S..I.a..II',  // 4
  '#......###.......I....II',  // 5
  '###.######..S.S..III.III',  // 6
  '#......###.e.....SSS.SSS',  // 7
  '#......###.......SSS.SSS',  // 8
  '#...eh.###SSS.SSSSSS.SSS',  // 9
  '#......###......IIII.III',  // 10
  '#......###......I.....II',  // 11
  '#.............h.......II',  // 12
  '###.######......I.....II',  // 13
  'M........MSSS.SSI.....II',  // 14
  'M....he..MSSS.SSI..I..II',  // 15
  'M..M..M..MS.....I..x..EI',  // 16
  'M.e......MS.a...I.....II',  // 17
  'M............S..I.....II',  // 18
  'M..M..M..MS.....I..I..II',  // 19
  'M.a...e..MS.e.h.I.....II',  // 20
  'M........MS.....I.....II',  // 21
  'M........MS.....I.....II',  // 22
  'MMMMMMMMMMSSSSSSIIIIIIII',  // 23
];

const WALL_CHAR_TO_ID = { '#': 1, 'S': 2, 'M': 3, 'I': 4, 'E': 5 };
const WALL_NAMES = ['', 'brick', 'stone', 'moss', 'iron', 'gate_locked', 'gate_open'];

/* 敌人种类：普通骷髅守卫 / 精英骷髅队长 */
const ENEMY_KINDS = {
  e: { name: '骷髅守卫', hp: 2, score: 100, speed: 1.22, damage: 10, radius: 0.27, attackRange: 0.95, attackCooldown: 1.15, sprite: 'guard' },
  x: { name: '骷髅队长', hp: 3, score: 250, speed: 1.02, damage: 15, radius: 0.3, attackRange: 1.0, attackCooldown: 1.35, sprite: 'elite' },
};
const PICKUP_KINDS = {
  h: { name: '医疗包', heal: 25, sprite: 'medkit' },
  a: { name: '弹药箱', ammo: 8, sprite: 'ammo' },
};

function parseLevel(rows) {
  const height = rows.length;
  const width = rows[0].length;
  const grid = new Uint8Array(width * height);
  const enemySpawns = [];
  const pickupSpawns = [];
  const issues = [];
  let startCell = null;
  let exit = null;

  for (let r = 0; r < height; r++) {
    const row = rows[r];
    if (row.length !== width) issues.push('row ' + r + ' length ' + row.length + ' != ' + width);
    for (let c = 0; c < width; c++) {
      const ch = row[c];
      const idx = r * width + c;
      if (WALL_CHAR_TO_ID[ch] !== undefined) {
        grid[idx] = WALL_CHAR_TO_ID[ch];
        if (ch === 'E') exit = { c, r, x: c + 0.5, y: r + 0.5 };
      } else if (ch === '.') {
        grid[idx] = 0;
      } else if (ch === 'P') {
        grid[idx] = 0;
        startCell = { c, r };
      } else if (ch === 'e' || ch === 'x') {
        grid[idx] = 0;
        enemySpawns.push({ c, r, kind: ch });
      } else if (ch === 'h' || ch === 'a') {
        grid[idx] = 0;
        pickupSpawns.push({ c, r, kind: ch });
      } else {
        issues.push('unknown char "' + ch + '" at ' + r + ',' + c);
      }
    }
  }
  if (!startCell) issues.push('missing player start P');
  if (!exit) issues.push('missing exit gate E');

  const map = {
    rows: rows.slice(),
    width,
    height,
    grid,
    issues,
    startCell: startCell || { c: 1, r: 1 },
    start: { x: (startCell ? startCell.c : 1) + 0.5, y: (startCell ? startCell.r : 1) + 0.5 },
    startAngle: 0,
    enemySpawns,
    pickupSpawns,
    exit: exit || { c: width - 2, r: height - 2, x: width - 1.5, y: height - 1.5 },
    totalEnemies: enemySpawns.length,
  };

  /* 连通性校验（BFS） */
  if (startCell) {
    const seen = new Uint8Array(width * height);
    const q = new Int32Array(width * height);
    let qh = 0, qt = 0;
    const sIdx = startCell.r * width + startCell.c;
    seen[sIdx] = 1; q[qt++] = sIdx;
    while (qh < qt) {
      const cur = q[qh++];
      const cx = cur % width, cy = (cur / width) | 0;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let k = 0; k < 4; k++) {
        const nx = cx + dirs[k][0], ny = cy + dirs[k][1];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const ni = ny * width + nx;
        if (seen[ni] || grid[ni] !== 0) continue;
        seen[ni] = 1; q[qt++] = ni;
      }
    }
    map.reachable = seen;
    for (const e of enemySpawns) {
      if (!seen[e.r * width + e.c]) issues.push('unreachable enemy at ' + e.r + ',' + e.c);
    }
    for (const p of pickupSpawns) {
      if (!seen[p.r * width + p.c]) issues.push('unreachable pickup at ' + p.r + ',' + p.c);
    }
    const ex = map.exit;
    let exitReachable = false;
    for (let k = 0; k < 4; k++) {
      const nx = ex.c + [1, -1, 0, 0][k], ny = ex.r + [0, 0, 1, -1][k];
      if (nx >= 0 && ny >= 0 && nx < width && ny < height && seen[ny * width + nx]) exitReachable = true;
    }
    if (!exitReachable) issues.push('exit gate is not adjacent to any reachable floor cell');
  }
  return map;
}

const MAP = parseLevel(LEVEL_ROWS);

/* 世界坐标 → 是否实心（含越界） */
function isSolidCell(map, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= map.width || cy >= map.height) return true;
  return map.grid[cy * map.width + cx] !== 0;
}
function isSolidAt(map, x, y) {
  return isSolidCell(map, Math.floor(x), Math.floor(y));
}
function cellAt(map, x, y) {
  const cx = Math.floor(x), cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= map.width || cy >= map.height) return 2;
  return map.grid[cy * map.width + cx];
}

/* 从目标格出发的 BFS 距离场（4 邻域）：敌人沿距离递减的方向绕墙追踪玩家 */
function computeFlowField(map, targetX, targetY, out) {
  const w = map.width, h = map.height, grid = map.grid;
  const dist = out || new Int16Array(w * h);
  dist.fill(-1);
  const tx = Math.floor(targetX), ty = Math.floor(targetY);
  if (tx < 0 || ty < 0 || tx >= w || ty >= h || grid[ty * w + tx] !== 0) return dist;
  const queue = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const start = ty * w + tx;
  dist[start] = 0; queue[qt++] = start;
  while (qh < qt) {
    const cur = queue[qh++];
    const cx = cur % w, cy = (cur / w) | 0;
    const nd = dist[cur] + 1;
    if (cy > 0) { const ni = cur - w; if (dist[ni] < 0 && grid[ni] === 0) { dist[ni] = nd; queue[qt++] = ni; } }
    if (cy < h - 1) { const ni = cur + w; if (dist[ni] < 0 && grid[ni] === 0) { dist[ni] = nd; queue[qt++] = ni; } }
    if (cx > 0) { const ni = cur - 1; if (dist[ni] < 0 && grid[ni] === 0) { dist[ni] = nd; queue[qt++] = ni; } }
    if (cx < w - 1) { const ni = cur + 1; if (dist[ni] < 0 && grid[ni] === 0) { dist[ni] = nd; queue[qt++] = ni; } }
  }
  return dist;
}

/* 两点之间是否有无遮挡视线（网格步进） */
function hasLineOfSight(map, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return true;
  const steps = Math.ceil(dist / 0.04);
  const stepX = dx / steps, stepY = dy / steps;
  let x = x0, y = y0;
  for (let i = 0; i < steps; i++) {
    x += stepX; y += stepY;
    if (isSolidAt(map, x, y)) return false;
  }
  return true;
}