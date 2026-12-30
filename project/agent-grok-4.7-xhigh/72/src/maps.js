/** Grid maps for 汐域. Characters:
 *  . void   # obstacle   = link   ~ old link   N switch
 *  P platform   A/B/C entrance   X/Y exit   G air-gap   W public flow
 */

export const CELL = {
  VOID: '.',
  BLOCK: '#',
  LINK: '=',
  OLD: '~',
  NODE: 'N',
  PAD: 'P',
  IN_A: 'A',
  IN_B: 'B',
  IN_C: 'C',
  OUT_X: 'X',
  OUT_Y: 'Y',
  AIRGAP: 'G',
  PUBLIC: 'W',
};

function blank(w, h) {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
}

function put(g, x, y, ch) {
  g[y][x] = ch;
}

function paint(g, x, y, ch) {
  const cur = g[y][x];
  if ('ABCXY'.includes(cur)) return;
  if (cur === 'N' && ch !== 'N') return;
  if ((cur === '=' || cur === '~') && ch === 'P') return;
  g[y][x] = ch;
}

function hline(g, x0, x1, y, ch = '=') {
  const a = Math.min(x0, x1);
  const b = Math.max(x0, x1);
  for (let x = a; x <= b; x++) paint(g, x, y, ch);
}

function vline(g, x, y0, y1, ch = '=') {
  const a = Math.min(y0, y1);
  const b = Math.max(y0, y1);
  for (let y = a; y <= b; y++) paint(g, x, y, ch);
}

function rectFill(g, x0, y0, x1, y1, ch) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(g, x, y, ch);
}

function rowsOf(g) {
  return g.map((r) => r.join(''));
}

function stampPads(g, pads) {
  for (const [x, y] of pads) if (g[y][x] === '.') put(g, x, y, 'P');
}

function stampNodes(g, nodes) {
  for (const [x, y] of nodes) put(g, x, y, 'N');
}

function buildIntranet() {
  const w = 19;
  const h = 16;
  const g = blank(w, h);

  // DMZ + default flank corridors (fast). Outer rings are old/slow.
  hline(g, 2, 16, 1);
  vline(g, 2, 1, 12);
  vline(g, 6, 1, 12);
  vline(g, 12, 1, 12);
  vline(g, 16, 1, 12);
  vline(g, 1, 3, 12, '~');
  vline(g, 17, 3, 12, '~');
  hline(g, 1, 2, 3, '~');
  hline(g, 16, 17, 3, '~');
  hline(g, 1, 2, 12, '~');
  hline(g, 16, 17, 12, '~');

  vline(g, 9, 1, 13, '~');
  put(g, 9, 1, '=');
  put(g, 9, 13, '=');
  hline(g, 6, 12, 5, '~');
  hline(g, 2, 16, 8);
  hline(g, 2, 16, 12);
  vline(g, 9, 12, 14);
  vline(g, 2, 12, 14, '~');
  vline(g, 16, 12, 14, '~');
  hline(g, 2, 9, 14, '~');
  hline(g, 9, 16, 14, '~');
  hline(g, 6, 12, 10);

  stampNodes(g, [
    [2, 3], // 西边界
    [16, 3],
    [2, 8],
    [6, 8],
    [12, 8],
    [16, 8],
    [6, 12],
    [9, 12], // 核心前置：A/B 汇入核心前必经
    [12, 12],
  ]);

  put(g, 2, 1, 'A');
  put(g, 16, 1, 'B');
  put(g, 9, 14, 'X');

  stampPads(g, [
    [4, 2], [4, 6], [4, 9], [4, 11],
    [8, 4], [10, 4], [8, 7], [10, 7], [8, 11], [10, 11],
    [14, 2], [14, 6], [14, 9], [14, 11],
    [7, 9], [11, 9], [8, 13], [10, 13],
  ]);

  put(g, 4, 4, '#');
  put(g, 14, 4, '#');
  put(g, 7, 6, '#');
  put(g, 11, 6, '#');
  put(g, 7, 11, '#');
  put(g, 11, 11, '#');
  return rowsOf(g);
}

function buildBackbone() {
  const w = 21;
  const h = 17;
  const g = blank(w, h);

  hline(g, 2, 18, 1);
  vline(g, 2, 1, 6);
  vline(g, 18, 1, 6);
  vline(g, 10, 1, 6);
  hline(g, 2, 18, 3);
  hline(g, 2, 18, 6);

  // public flow fully blocks the waist except two crossings
  rectFill(g, 1, 7, 19, 8, 'W');
  vline(g, 14, 6, 10, '~'); // 旧专线（B/C）
  vline(g, 10, 6, 10); // 专线隧道（A）
  hline(g, 10, 14, 6);
  hline(g, 10, 14, 10);

  hline(g, 2, 18, 10);
  hline(g, 6, 18, 12);
  hline(g, 6, 18, 14);
  vline(g, 6, 10, 15);
  vline(g, 10, 10, 15);
  vline(g, 14, 10, 15);

  put(g, 19, 10, 'C');
  hline(g, 14, 19, 10);

  put(g, 2, 1, 'A');
  put(g, 18, 1, 'B');
  put(g, 6, 15, 'X');
  put(g, 18, 15, 'Y');
  hline(g, 6, 18, 15);

  stampNodes(g, [
    [10, 3], // A 汇入隧道
    [10, 6], // 隧道北
    [14, 6], // 旧专线北 / 汇聚：B、C
    [10, 10], // 隧道南
    [6, 12],
    [14, 12],
    [14, 14],
  ]);

  stampPads(g, [
    [4, 2], [8, 2], [12, 2], [16, 2],
    [4, 5], [8, 5], [12, 5], [16, 5],
    [4, 11], [8, 11], [12, 11], [16, 11],
    [4, 13], [8, 13], [12, 13], [16, 13],
    [8, 8], [12, 8], [10, 4],
  ]);
  return rowsOf(g);
}

function buildAirgap() {
  const w = 19;
  const h = 16;
  const g = blank(w, h);

  hline(g, 2, 16, 1);
  vline(g, 6, 1, 3);
  vline(g, 9, 1, 3);
  vline(g, 12, 1, 3);
  hline(g, 2, 16, 3);

  rectFill(g, 8, 4, 10, 8, 'G');

  // ops ring (fast)
  vline(g, 6, 3, 9);
  vline(g, 12, 3, 9);
  hline(g, 6, 12, 9);
  vline(g, 6, 9, 12);
  vline(g, 12, 9, 12);

  // narrow side channels stay usable but slower than the ops ring
  vline(g, 4, 7, 12, '~');
  vline(g, 14, 7, 12, '~');
  hline(g, 4, 6, 9, '~');
  hline(g, 12, 14, 9, '~');
  hline(g, 2, 6, 3);
  hline(g, 12, 16, 3);
  hline(g, 2, 6, 9);
  hline(g, 12, 16, 9);
  hline(g, 4, 14, 12);
  hline(g, 12, 16, 12);

  // outer columns + ICS bus are old/slow so traffic prefers ring/channels
  vline(g, 2, 1, 13, '~');
  vline(g, 16, 1, 13, '~');
  vline(g, 1, 4, 12, '~');
  vline(g, 17, 4, 12, '~');
  hline(g, 1, 2, 4, '~');
  hline(g, 16, 17, 4, '~');
  hline(g, 1, 2, 12, '~');
  hline(g, 16, 17, 12, '~');
  hline(g, 4, 14, 11, '~');

  hline(g, 2, 16, 13);
  vline(g, 2, 13, 14);
  vline(g, 16, 13, 14);
  hline(g, 2, 16, 14);

  put(g, 13, 6, 'C');
  hline(g, 12, 14, 6);
  vline(g, 14, 6, 12, '~');

  put(g, 2, 1, 'A');
  put(g, 16, 1, 'B');
  put(g, 2, 14, 'X');
  put(g, 16, 14, 'Y');

  stampNodes(g, [
    [6, 3],
    [12, 3],
    [6, 6],
    [12, 6],
    [6, 9],
    [12, 9],
    [6, 12],
  ]);

  stampPads(g, [
    [5, 2], [7, 2], [11, 2], [13, 2],
    [5, 5], [13, 5], [5, 7], [13, 7],
    [3, 8], [15, 8], [7, 10], [11, 10],
    [8, 12], [10, 12], [9, 5],
  ]);
  return rowsOf(g);
}

export const MAPS = {
  intranet: {
    id: 'intranet',
    name: '分段内网',
    subtitle: '企业网 · DMZ 分段',
    waves: 14,
    theme: 'intranet',
    coreName: '核心数据库',
    blurb: '门户与邮件双入口接入 DMZ。办公网段、业务网段、旧系统与灾备环都能绕到南端核心。隔离西边界节点会迫使门户改走 DMZ 互联。',
    entrances: {
      A: { name: '门户网站', color: 0x3ee0ff },
      B: { name: '邮件网关', color: 0xffc857 },
    },
    exits: {
      X: { name: '核心数据库', color: 0x7dffb3 },
    },
    westNode: { x: 2, y: 3 },
    coreFront: { x: 9, y: 12 },
    grid: buildIntranet(),
  },

  backbone: {
    id: 'backbone',
    name: '骨干流域',
    subtitle: '跨网专线 · 双活数据中心',
    waves: 15,
    theme: 'backbone',
    coreName: '双活数据中心',
    blurb: '互联网、分支专线与云端互联分别接入。公网流横贯战场，专线隧道与旧专线是不同跨越点。C、B 平时经旧专线汇流。',
    entrances: {
      A: { name: '互联网', color: 0x3ee0ff },
      C: { name: '分支专线', color: 0xff8a4c },
      B: { name: '云端互联', color: 0xffc857 },
    },
    exits: {
      X: { name: '数据中心 X', color: 0x7dffb3 },
      Y: { name: '数据中心 Y', color: 0x9ad0ff },
    },
    aggNode: { x: 14, y: 6 },
    floodNode: { x: 14, y: 12 },
    grid: buildBackbone(),
  },

  airgap: {
    id: 'airgap',
    name: '气隙深层',
    subtitle: '工控网 · 中央气隙',
    waves: 16,
    theme: 'airgap',
    coreName: '过程控制 / 安全联锁',
    blurb: '运维跳板、办公下行与供应商远程维护围绕中央气隙接入。运维环绕过气隙连通南北，老工控总线是较慢支路。两个核心互相牵制。',
    entrances: {
      A: { name: '运维跳板机', color: 0x3ee0ff },
      B: { name: '办公网下行', color: 0xffc857 },
      C: { name: '供应商远程维护', color: 0xff8a4c },
    },
    exits: {
      X: { name: '过程控制核心', color: 0x7dffb3 },
      Y: { name: '安全联锁核心', color: 0x9ad0ff },
    },
    opsLock: [
      { x: 6, y: 6 },
      { x: 6, y: 7 },
      { x: 6, y: 8 },
    ],
    grid: buildAirgap(),
  },
};

export function parseMap(def) {
  const rows = def.grid.map((r) => r);
  const h = rows.length;
  const w = rows[0].length;
  for (const r of rows) {
    if (r.length !== w) throw new Error(`${def.id} ragged row: ${r}`);
  }
  const cells = [];
  const nodes = [];
  const pads = [];
  const links = [];
  const entrances = [];
  const exits = [];
  for (let y = 0; y < h; y++) {
    cells[y] = [];
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x];
      const cell = { x, y, ch, walk: false, old: false, node: false, pad: false, block: false };
      if (ch === '=' || ch === '~' || ch === 'N' || 'ABCXY'.includes(ch)) cell.walk = true;
      if (ch === '~') cell.old = true;
      if (ch === 'N') {
        cell.node = true;
        nodes.push(cell);
      }
      if (ch === 'P') {
        cell.pad = true;
        pads.push(cell);
      }
      if (ch === '#' || ch === 'G' || ch === 'W') cell.block = true;
      if (ch === '=' || ch === '~') links.push(cell);
      if ('ABC'.includes(ch)) entrances.push({ ...cell, id: ch, name: def.entrances[ch].name, color: def.entrances[ch].color });
      if ('XY'.includes(ch)) exits.push({ ...cell, id: ch, name: def.exits[ch].name, color: def.exits[ch].color });
      cells[y][x] = cell;
    }
  }
  return { def, w, h, cells, nodes, pads, links, entrances, exits, rows };
}

export function keyOf(x, y) {
  return `${x},${y}`;
}
