/**
 * Three structurally distinct network topologies (verified mathematically for connectivity & rerouting invariants):
 *  1. enterprise (分段内网, 14 waves, Boss: 万傀)
 *  2. backbone   (骨干流域, 15 waves, Flood Peak + Boss: 蜃楼)
 *  3. airgap     (气隙深层, 16 waves, Flood Peak + Boss: 蛰影)
 */

function parseGrid(rows, nodeNames, entryNames, exitNames) {
  const height = rows.length;
  const cols0 = rows[0].trim().split(/\s+/);
  const width = cols0.length;
  const tiles = [];
  const entries = {};
  const exits = {};
  const nodes = {};

  for (let z = 0; z < height; z++) {
    const tokens = rows[z].trim().split(/\s+/);
    if (tokens.length !== width) {
      throw new Error(`Ragged map row ${z}: expected ${width}, got ${tokens.length}`);
    }
    const row = [];
    for (let x = 0; x < width; x++) {
      const tok = tokens[x];
      let type = 'obstacle';
      let id = null;
      let label = '';
      if (tok === 'L') {
        type = 'link';
      } else if (tok === 'G') {
        type = 'legacy';
      } else if (tok === 'P') {
        type = 'platform';
      } else if (tok === 'O') {
        type = 'obstacle';
      } else if (tok === 'A' || tok === 'B' || tok === 'C') {
        type = 'entry';
        id = tok;
        label = entryNames[tok] || tok;
        entries[tok] = { id: tok, x, z, label };
      } else if (tok === 'X' || tok === 'Y') {
        type = 'exit';
        id = tok;
        label = exitNames[tok] || tok;
        exits[tok] = { id: tok, x, z, label };
      } else if (tok.startsWith('N')) {
        type = 'node';
        id = tok;
        label = nodeNames[tok] || tok;
        nodes[tok] = { id: tok, x, z, label };
      }
      row.push({ x, z, type, id, label, token: tok });
    }
    tiles.push(row);
  }
  return { width, height, tiles, entries, exits, nodes };
}

function makeWave(num, label, groups, bonusCompute = 30, bonusIntel = 6, flags = {}) {
  return {
    number: num,
    label,
    groups, // [{ entry, type, count, interval, delay }]
    bonusCompute,
    bonusIntel,
    floodPeak: Boolean(flags.floodPeak),
    bossWave: Boolean(flags.bossWave),
    prepTime: flags.prepTime ?? 7.5,
  };
}

// ---------- Map 1: 分段内网 (14 waves) ----------
const ENTERPRISE_WAVES = [
  makeWave(1, '探测包渗透', [
    { entry: 'A', type: 'worm', count: 5, interval: 1.5, delay: 0.4 },
    { entry: 'B', type: 'worm', count: 3, interval: 1.8, delay: 2.0 },
  ], 35, 6, { prepTime: 8.5 }),
  makeWave(2, '双向蠕虫扩散', [
    { entry: 'A', type: 'worm', count: 6, interval: 1.25, delay: 0.3 },
    { entry: 'B', type: 'worm', count: 6, interval: 1.35, delay: 0.8 },
  ], 36, 6),
  makeWave(3, '边界洪泛测试', [
    { entry: 'A', type: 'worm', count: 5, interval: 1.2, delay: 0.3 },
    { entry: 'A', type: 'flood', count: 2, interval: 3.4, delay: 2.0 },
    { entry: 'B', type: 'worm', count: 4, interval: 1.4, delay: 0.8 },
  ], 40, 7),
  makeWave(4, '伪装封装混入', [
    { entry: 'A', type: 'trojan', count: 3, interval: 2.1, delay: 0.6 },
    { entry: 'B', type: 'worm', count: 6, interval: 1.15, delay: 0.2 },
    { entry: 'B', type: 'trojan', count: 2, interval: 2.4, delay: 2.6 },
  ], 42, 7),
  makeWave(5, '无线层旁路扫描', [
    { entry: 'A', type: 'hotspot', count: 3, interval: 2.2, delay: 0.6 },
    { entry: 'A', type: 'worm', count: 6, interval: 1.15, delay: 0.2 },
    { entry: 'B', type: 'flood', count: 2, interval: 3.2, delay: 1.2 },
  ], 44, 8),
  makeWave(6, '勒索载荷试探', [
    { entry: 'A', type: 'ransom', count: 2, interval: 3.0, delay: 1.0 },
    { entry: 'A', type: 'worm', count: 6, interval: 1.1, delay: 0.2 },
    { entry: 'B', type: 'trojan', count: 3, interval: 2.0, delay: 0.6 },
  ], 46, 8),
  makeWave(7, '加壳集群逼近', [
    { entry: 'A', type: 'packer', count: 2, interval: 3.6, delay: 0.8 },
    { entry: 'A', type: 'worm', count: 7, interval: 1.0, delay: 0.2 },
    { entry: 'B', type: 'flood', count: 3, interval: 2.7, delay: 0.9 },
  ], 48, 8),
  makeWave(8, 'DMZ 多线挤压', [
    { entry: 'A', type: 'trojan', count: 4, interval: 1.7, delay: 0.4 },
    { entry: 'A', type: 'ransom', count: 2, interval: 2.8, delay: 1.6 },
    { entry: 'B', type: 'hotspot', count: 4, interval: 1.8, delay: 0.6 },
    { entry: 'B', type: 'worm', count: 6, interval: 1.0, delay: 0.2 },
  ], 52, 9),
  makeWave(9, '节点破防压迫', [
    { entry: 'A', type: 'flood', count: 4, interval: 2.3, delay: 0.5 },
    { entry: 'B', type: 'flood', count: 3, interval: 2.4, delay: 0.8 },
    { entry: 'B', type: 'packer', count: 2, interval: 3.2, delay: 1.0 },
  ], 54, 9),
  makeWave(10, '混合加密渗透', [
    { entry: 'A', type: 'ransom', count: 3, interval: 2.4, delay: 0.5 },
    { entry: 'A', type: 'packer', count: 2, interval: 3.2, delay: 1.2 },
    { entry: 'B', type: 'trojan', count: 4, interval: 1.6, delay: 0.3 },
    { entry: 'A', type: 'hotspot', count: 3, interval: 1.9, delay: 2.4 },
  ], 56, 10),
  makeWave(11, '旧协议绕行潮', [
    { entry: 'A', type: 'worm', count: 9, interval: 0.85, delay: 0.2 },
    { entry: 'B', type: 'worm', count: 8, interval: 0.9, delay: 0.3 },
    { entry: 'A', type: 'flood', count: 3, interval: 2.2, delay: 1.5 },
    { entry: 'B', type: 'ransom', count: 3, interval: 2.3, delay: 1.0 },
  ], 58, 10),
  makeWave(12, '核心前夕饱和', [
    { entry: 'A', type: 'packer', count: 3, interval: 2.6, delay: 0.5 },
    { entry: 'A', type: 'trojan', count: 4, interval: 1.5, delay: 0.8 },
    { entry: 'B', type: 'hotspot', count: 5, interval: 1.5, delay: 0.4 },
    { entry: 'B', type: 'flood', count: 4, interval: 2.1, delay: 1.2 },
  ], 62, 11),
  makeWave(13, '傀儡前锋总攻', [
    { entry: 'A', type: 'flood', count: 4, interval: 2.0, delay: 0.3 },
    { entry: 'A', type: 'ransom', count: 3, interval: 2.1, delay: 1.0 },
    { entry: 'B', type: 'packer', count: 3, interval: 2.5, delay: 0.5 },
    { entry: 'B', type: 'trojan', count: 5, interval: 1.4, delay: 0.7 },
    { entry: 'A', type: 'hotspot', count: 4, interval: 1.6, delay: 2.0 },
  ], 75, 14),
  makeWave(14, '终局：万傀降临', [
    { entry: 'A', type: 'boss-wankui', count: 1, interval: 1.0, delay: 0.8 },
    { entry: 'A', type: 'worm', count: 6, interval: 1.3, delay: 1.2 },
    { entry: 'B', type: 'flood', count: 3, interval: 2.8, delay: 2.0 },
    { entry: 'B', type: 'ransom', count: 2, interval: 3.0, delay: 3.6 },
    { entry: 'A', type: 'hotspot', count: 4, interval: 2.1, delay: 4.5 },
  ], 120, 20, { bossWave: true, prepTime: 9.0 }),
];

// ---------- Map 2: 骨干流域 (15 waves, Flood Peak at wave 10) ----------
const BACKBONE_WAVES = [
  makeWave(1, '专线试探流量', [
    { entry: 'A', type: 'worm', count: 5, interval: 1.4, delay: 0.3 },
    { entry: 'B', type: 'worm', count: 4, interval: 1.5, delay: 1.4 },
  ], 36, 6, { prepTime: 8.5 }),
  makeWave(2, '三线初汇', [
    { entry: 'C', type: 'worm', count: 5, interval: 1.3, delay: 0.4 },
    { entry: 'A', type: 'worm', count: 5, interval: 1.35, delay: 0.9 },
    { entry: 'B', type: 'worm', count: 4, interval: 1.45, delay: 1.6 },
  ], 38, 6),
  makeWave(3, '跨河洪泛', [
    { entry: 'A', type: 'flood', count: 2, interval: 3.0, delay: 0.6 },
    { entry: 'C', type: 'worm', count: 6, interval: 1.1, delay: 0.4 },
    { entry: 'B', type: 'flood', count: 2, interval: 3.1, delay: 1.5 },
  ], 42, 7),
  makeWave(4, '云端伪热点', [
    { entry: 'B', type: 'hotspot', count: 4, interval: 1.9, delay: 0.4 },
    { entry: 'A', type: 'trojan', count: 3, interval: 2.0, delay: 0.8 },
    { entry: 'C', type: 'worm', count: 6, interval: 1.1, delay: 0.3 },
  ], 44, 7),
  makeWave(5, '旧专线伪装潮', [
    { entry: 'C', type: 'trojan', count: 4, interval: 1.8, delay: 0.4 },
    { entry: 'A', type: 'worm', count: 6, interval: 1.05, delay: 0.5 },
    { entry: 'B', type: 'ransom', count: 2, interval: 2.8, delay: 1.2 },
  ], 46, 8),
  makeWave(6, '双活加壳推演', [
    { entry: 'A', type: 'packer', count: 2, interval: 3.1, delay: 0.6 },
    { entry: 'A', type: 'flood', count: 2, interval: 2.8, delay: 1.2 },
    { entry: 'B', type: 'packer', count: 2, interval: 3.2, delay: 1.0 },
    { entry: 'C', type: 'worm', count: 6, interval: 1.0, delay: 0.5 },
  ], 48, 8),
  makeWave(7, '加密干扰波', [
    { entry: 'A', type: 'ransom', count: 3, interval: 2.5, delay: 0.5 },
    { entry: 'C', type: 'ransom', count: 2, interval: 2.8, delay: 1.0 },
    { entry: 'B', type: 'hotspot', count: 4, interval: 1.7, delay: 0.6 },
  ], 50, 9),
  makeWave(8, '汇聚点拉锯', [
    { entry: 'C', type: 'flood', count: 4, interval: 2.2, delay: 0.3 },
    { entry: 'A', type: 'trojan', count: 4, interval: 1.6, delay: 0.6 },
    { entry: 'B', type: 'flood', count: 3, interval: 2.3, delay: 0.9 },
  ], 54, 9),
  makeWave(9, '跨网协同突防', [
    { entry: 'A', type: 'hotspot', count: 4, interval: 1.5, delay: 0.4 },
    { entry: 'C', type: 'packer', count: 2, interval: 2.8, delay: 0.5 },
    { entry: 'C', type: 'trojan', count: 4, interval: 1.5, delay: 1.0 },
    { entry: 'B', type: 'ransom', count: 3, interval: 2.3, delay: 0.8 },
  ], 58, 10),
  makeWave(10, '告警：三入口洪峰！', [
    { entry: 'A', type: 'flood', count: 4, interval: 1.9, delay: 0.2 },
    { entry: 'A', type: 'worm', count: 8, interval: 0.78, delay: 0.5 },
    { entry: 'C', type: 'flood', count: 4, interval: 1.9, delay: 0.2 },
    { entry: 'C', type: 'trojan', count: 4, interval: 1.4, delay: 0.9 },
    { entry: 'B', type: 'flood', count: 4, interval: 1.9, delay: 0.2 },
    { entry: 'B', type: 'hotspot', count: 5, interval: 1.4, delay: 0.6 },
  ], 72, 13, { floodPeak: true, prepTime: 8.5 }),
  makeWave(11, '余震与勒索渗透', [
    { entry: 'A', type: 'ransom', count: 4, interval: 2.1, delay: 0.4 },
    { entry: 'B', type: 'packer', count: 3, interval: 2.6, delay: 0.5 },
    { entry: 'C', type: 'worm', count: 9, interval: 0.85, delay: 0.3 },
  ], 60, 10),
  makeWave(12, '双中心夹击', [
    { entry: 'A', type: 'packer', count: 3, interval: 2.5, delay: 0.4 },
    { entry: 'A', type: 'hotspot', count: 4, interval: 1.5, delay: 1.0 },
    { entry: 'B', type: 'flood', count: 4, interval: 2.0, delay: 0.5 },
    { entry: 'C', type: 'trojan', count: 5, interval: 1.4, delay: 0.7 },
  ], 64, 11),
  makeWave(13, '镜像伪装前奏', [
    { entry: 'A', type: 'trojan', count: 5, interval: 1.4, delay: 0.3 },
    { entry: 'B', type: 'ransom', count: 4, interval: 2.0, delay: 0.6 },
    { entry: 'C', type: 'flood', count: 4, interval: 1.9, delay: 0.4 },
    { entry: 'C', type: 'hotspot', count: 4, interval: 1.5, delay: 1.2 },
  ], 68, 12),
  makeWave(14, '骨干高压满载', [
    { entry: 'A', type: 'flood', count: 4, interval: 1.9, delay: 0.3 },
    { entry: 'B', type: 'packer', count: 3, interval: 2.4, delay: 0.5 },
    { entry: 'C', type: 'ransom', count: 3, interval: 2.2, delay: 0.6 },
    { entry: 'A', type: 'hotspot', count: 5, interval: 1.4, delay: 1.0 },
    { entry: 'B', type: 'trojan', count: 4, interval: 1.5, delay: 1.5 },
  ], 80, 15),
  makeWave(15, '终局：蜃楼欺诈', [
    { entry: 'A', type: 'boss-shenlou', count: 1, interval: 1.0, delay: 0.8 },
    { entry: 'C', type: 'flood', count: 3, interval: 2.5, delay: 1.5 },
    { entry: 'B', type: 'packer', count: 2, interval: 3.1, delay: 1.8 },
    { entry: 'B', type: 'hotspot', count: 5, interval: 1.8, delay: 2.6 },
    { entry: 'C', type: 'ransom', count: 3, interval: 2.8, delay: 3.8 },
  ], 140, 24, { bossWave: true, prepTime: 9.0 }),
];

// ---------- Map 3: 气隙深层 (16 waves, Flood Peak at wave 11) ----------
const AIRGAP_WAVES = [
  makeWave(1, '运维跳板异常', [
    { entry: 'A', type: 'worm', count: 5, interval: 1.35, delay: 0.3 },
    { entry: 'B', type: 'worm', count: 4, interval: 1.5, delay: 1.2 },
  ], 38, 6, { prepTime: 8.5 }),
  makeWave(2, '双侧探测回环', [
    { entry: 'A', type: 'worm', count: 6, interval: 1.2, delay: 0.3 },
    { entry: 'C', type: 'worm', count: 6, interval: 1.25, delay: 0.6 },
  ], 40, 6),
  makeWave(3, '供应商暗道', [
    { entry: 'C', type: 'trojan', count: 3, interval: 2.0, delay: 0.5 },
    { entry: 'B', type: 'worm', count: 6, interval: 1.15, delay: 0.3 },
    { entry: 'A', type: 'flood', count: 2, interval: 3.0, delay: 1.2 },
  ], 44, 7),
  makeWave(4, '无线越界窥探', [
    { entry: 'B', type: 'hotspot', count: 4, interval: 1.85, delay: 0.4 },
    { entry: 'A', type: 'worm', count: 7, interval: 1.05, delay: 0.3 },
    { entry: 'C', type: 'flood', count: 2, interval: 2.9, delay: 1.0 },
  ], 46, 8),
  makeWave(5, '环路勒索入侵', [
    { entry: 'A', type: 'ransom', count: 2, interval: 2.7, delay: 0.6 },
    { entry: 'C', type: 'ransom', count: 2, interval: 2.7, delay: 1.2 },
    { entry: 'B', type: 'trojan', count: 3, interval: 1.9, delay: 0.5 },
  ], 48, 8),
  makeWave(6, '总线加壳推进', [
    { entry: 'A', type: 'packer', count: 2, interval: 3.0, delay: 0.5 },
    { entry: 'B', type: 'flood', count: 3, interval: 2.5, delay: 0.6 },
    { entry: 'C', type: 'worm', count: 7, interval: 0.95, delay: 0.3 },
  ], 50, 8),
  makeWave(7, '北环破障', [
    { entry: 'A', type: 'flood', count: 4, interval: 2.2, delay: 0.3 },
    { entry: 'B', type: 'ransom', count: 3, interval: 2.4, delay: 0.8 },
    { entry: 'C', type: 'hotspot', count: 4, interval: 1.7, delay: 0.5 },
  ], 52, 9),
  makeWave(8, '南环伪装群', [
    { entry: 'C', type: 'trojan', count: 5, interval: 1.5, delay: 0.3 },
    { entry: 'C', type: 'packer', count: 2, interval: 2.9, delay: 0.8 },
    { entry: 'A', type: 'hotspot', count: 4, interval: 1.6, delay: 0.6 },
    { entry: 'B', type: 'worm', count: 7, interval: 0.95, delay: 0.2 },
  ], 56, 9),
  makeWave(9, '联锁加密战', [
    { entry: 'A', type: 'ransom', count: 3, interval: 2.2, delay: 0.4 },
    { entry: 'B', type: 'packer', count: 3, interval: 2.6, delay: 0.6 },
    { entry: 'C', type: 'ransom', count: 3, interval: 2.2, delay: 0.9 },
  ], 60, 10),
  makeWave(10, '气隙两侧牵制', [
    { entry: 'A', type: 'flood', count: 4, interval: 2.0, delay: 0.3 },
    { entry: 'A', type: 'trojan', count: 4, interval: 1.6, delay: 1.0 },
    { entry: 'C', type: 'flood', count: 4, interval: 2.0, delay: 0.3 },
    { entry: 'B', type: 'hotspot', count: 5, interval: 1.5, delay: 0.8 },
  ], 64, 11),
  makeWave(11, '告警：三入口洪峰！', [
    { entry: 'A', type: 'flood', count: 4, interval: 1.85, delay: 0.2 },
    { entry: 'A', type: 'worm', count: 8, interval: 0.78, delay: 0.5 },
    { entry: 'B', type: 'flood', count: 4, interval: 1.85, delay: 0.2 },
    { entry: 'B', type: 'trojan', count: 5, interval: 1.4, delay: 0.7 },
    { entry: 'C', type: 'flood', count: 4, interval: 1.85, delay: 0.2 },
    { entry: 'C', type: 'hotspot', count: 5, interval: 1.35, delay: 0.5 },
  ], 78, 14, { floodPeak: true, prepTime: 8.5 }),
  makeWave(12, '提权前兆', [
    { entry: 'A', type: 'packer', count: 3, interval: 2.4, delay: 0.4 },
    { entry: 'B', type: 'ransom', count: 4, interval: 2.0, delay: 0.5 },
    { entry: 'C', type: 'trojan', count: 5, interval: 1.4, delay: 0.6 },
  ], 66, 11),
  makeWave(13, '双核高危警报', [
    { entry: 'A', type: 'hotspot', count: 5, interval: 1.4, delay: 0.3 },
    { entry: 'B', type: 'packer', count: 3, interval: 2.3, delay: 0.4 },
    { entry: 'C', type: 'flood', count: 5, interval: 1.8, delay: 0.5 },
    { entry: 'A', type: 'ransom', count: 3, interval: 2.1, delay: 1.2 },
  ], 70, 12),
  makeWave(14, '深层饱和突破', [
    { entry: 'A', type: 'flood', count: 5, interval: 1.8, delay: 0.2 },
    { entry: 'B', type: 'trojan', count: 6, interval: 1.3, delay: 0.4 },
    { entry: 'C', type: 'packer', count: 3, interval: 2.4, delay: 0.6 },
    { entry: 'C', type: 'hotspot', count: 5, interval: 1.4, delay: 1.0 },
  ], 74, 13),
  makeWave(15, '暗影前驱矩阵', [
    { entry: 'A', type: 'ransom', count: 4, interval: 1.9, delay: 0.3 },
    { entry: 'B', type: 'flood', count: 4, interval: 1.8, delay: 0.5 },
    { entry: 'C', type: 'ransom', count: 3, interval: 2.1, delay: 0.7 },
    { entry: 'A', type: 'packer', count: 3, interval: 2.4, delay: 1.1 },
    { entry: 'B', type: 'hotspot', count: 5, interval: 1.4, delay: 1.4 },
  ], 86, 16),
  makeWave(16, '终局：蛰影现身', [
    { entry: 'A', type: 'boss-zheying', count: 1, interval: 1.0, delay: 0.8 },
    { entry: 'B', type: 'trojan', count: 4, interval: 1.9, delay: 1.5 },
    { entry: 'C', type: 'flood', count: 3, interval: 2.6, delay: 2.0 },
    { entry: 'A', type: 'ransom', count: 2, interval: 2.9, delay: 3.0 },
    { entry: 'C', type: 'hotspot', count: 5, interval: 1.7, delay: 4.0 },
  ], 180, 30, { bossWave: true, prepTime: 9.0 }),
];

export const MAPS = {
  enterprise: {
    id: 'enterprise',
    name: '分段内网',
    subtitle: '企业网 · DMZ 与灾备环',
    badge: '14 波 · Boss 万傀',
    theme: 'enterprise',
    difficulty: '标准',
    description: '门户网站（A）与邮件网关（B）经 DMZ 汇往核心数据库（X）。隔离西边界节点将 A 折向 DMZ 旧链路与 B 汇流；隔离核心前节点则逼迫流量分散至外围灾备环。',
    startingCompute: 240,
    startingIntel: 40,
    maxCoreHp: 20,
    bossId: 'wankui',
    themePalette: {
      skyTop: [0.05, 0.09, 0.16],
      skyBottom: [0.09, 0.16, 0.25],
      fogColor: [0.07, 0.12, 0.20],
      fogDensity: 0.017,
      gridAccent: [0.18, 0.78, 0.84],
      protoColor: [0.16, 0.48, 0.68],
      ambientSky: [0.46, 0.58, 0.74],
      ambientGround: [0.16, 0.20, 0.28],
      sunColor: [1.0, 0.96, 0.90],
      sunDir: [-0.55, 0.88, -0.42],
      rimColor: [0.24, 0.86, 0.92],
      obstacleStyle: 'rack',
    },
    ...parseGrid(
      [
        'O O L L L L L L L L L L O',
        'A L L P P P P O P P P L O',
        'O P L L N1 L L L P P P L O',
        'O P L P P P P L P P P L O',
        'O P L G G L L N3 L N4 L L X',
        'O P L P P P P L P P P L O',
        'O P L L N2 L L L P P P L O',
        'B L L P P P P O P P P L O',
        'O O L L L L L L L L L L O',
      ],
      {
        N1: '西边界交换机',
        N2: '南边界交换机',
        N3: 'DMZ 汇接节点',
        N4: '核心前置网关',
      },
      { A: '门户网站', B: '邮件网关' },
      { X: '核心数据库' },
    ),
    waves: ENTERPRISE_WAVES,
  },
  backbone: {
    id: 'backbone',
    name: '骨干流域',
    subtitle: '跨网专线 · 双活数据中心',
    badge: '15 波 · 洪峰 · Boss 蜃楼',
    theme: 'backbone',
    difficulty: '进阶',
    description: '公网洪流横贯战场，互联网（A）、分支专线（C）、云端互联（B）经专线隧道与旧专线跨河通向双活中心 X / Y。隔离汇聚节点可翻转入口去向，重塑两岸交战密度。',
    startingCompute: 270,
    startingIntel: 44,
    maxCoreHp: 22,
    bossId: 'shenlou',
    themePalette: {
      skyTop: [0.04, 0.06, 0.16],
      skyBottom: [0.08, 0.13, 0.28],
      fogColor: [0.06, 0.10, 0.22],
      fogDensity: 0.016,
      gridAccent: [0.28, 0.72, 1.0],
      protoColor: [0.22, 0.56, 0.92],
      ambientSky: [0.42, 0.52, 0.80],
      ambientGround: [0.14, 0.16, 0.26],
      sunColor: [0.95, 0.92, 1.0],
      sunDir: [0.42, 0.90, -0.45],
      rimColor: [0.96, 0.66, 0.24],
      obstacleStyle: 'river',
    },
    ...parseGrid(
      [
        'O O P L L L L L L L P P O',
        'A L L L L N1 L L L N4 L L X',
        'O O O G O O G O O L O O O',
        'O P P G P P L P P L P P O',
        'C L L L G L N2 L L L P P O',
        'O O O G O O L O O L O O O',
        'O P P G P P L P P L P P O',
        'B L L L L L N3 L L N5 L L Y',
        'O O P L L L L L L L P P O',
      ],
      {
        N1: '北岸分流节点',
        N2: '专线汇接节点',
        N3: '南岸分流节点',
        N4: '北中心汇聚节点',
        N5: '南中心汇聚节点',
      },
      { A: '互联网', B: '云端互联', C: '分支专线' },
      { X: '数据中心-X', Y: '数据中心-Y' },
    ),
    waves: BACKBONE_WAVES,
  },
  airgap: {
    id: 'airgap',
    name: '气隙深层',
    subtitle: '工控网 · 物理气隙与双核',
    badge: '16 波 · 洪峰 · Boss 蛰影',
    theme: 'airgap',
    difficulty: '高危',
    description: '运维跳板机（A）、办公网下行（B）与供应商维护（C）环绕中央物理气隙，直逼过程控制核心（X）与安全联锁核心（Y）。隔离运维环节点使威胁在两侧狭道与老工控总线间大幅转移。',
    startingCompute: 290,
    startingIntel: 48,
    maxCoreHp: 24,
    bossId: 'zheying',
    themePalette: {
      skyTop: [0.07, 0.08, 0.09],
      skyBottom: [0.13, 0.14, 0.13],
      fogColor: [0.09, 0.10, 0.10],
      fogDensity: 0.0175,
      gridAccent: [0.95, 0.68, 0.24],
      protoColor: [0.22, 0.66, 0.60],
      ambientSky: [0.50, 0.52, 0.48],
      ambientGround: [0.20, 0.16, 0.12],
      sunColor: [1.0, 0.88, 0.72],
      sunDir: [-0.45, 0.85, 0.40],
      rimColor: [0.20, 0.88, 0.80],
      obstacleStyle: 'airgap',
    },
    ...parseGrid(
      [
        'O O P L G G G G G L P O O',
        'A L L L P P O P P L L L X',
        'O P P L L N1 L L L N4 P O O',
        'O P P N2 P O O O P L P O O',
        'B L L L P O O O P L P O O',
        'O P P G P O O O P L P O O',
        'O P P L L N3 L L L N5 P O O',
        'C L L L P P O P P L L L Y',
        'O O P L G G G G G L P O O',
      ],
      {
        N1: '北运维环节点',
        N2: '西环切分阀',
        N3: '南运维环节点',
        N4: '北联锁闸口',
        N5: '南联锁闸口',
      },
      { A: '运维跳板机', B: '办公网下行', C: '供应商维护' },
      { X: '过程控制核心', Y: '安全联锁核心' },
    ),
    waves: AIRGAP_WAVES,
  },
};

export const MAP_ORDER = ['enterprise', 'backbone', 'airgap'];
