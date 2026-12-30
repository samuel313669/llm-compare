import { TILE } from './defs.js';

const CHAR_TO_TILE = {
  '.': TILE.VOID,
  '#': TILE.OBSTACLE,
  '=': TILE.LINK,
  '~': TILE.OLD_LINK,
  'N': TILE.NODE,
  'P': TILE.PLATFORM,
  'A': TILE.ENTRY,
  'B': TILE.ENTRY,
  'C': TILE.ENTRY,
  'X': TILE.EXIT,
  'Y': TILE.EXIT,
};

function parseMap(config) {
  const rows = config.layout.length;
  const cols = config.layout[0].length;
  const tiles = [];
  const entries = {};
  const exits = {};
  const nodes = [];

  for (let z = 0; z < rows; z++) {
    const rowStr = config.layout[z];
    if (rowStr.length !== cols) {
      throw new Error(`Map ${config.id} row ${z} length mismatch: ${rowStr.length} != ${cols}`);
    }
    const row = [];
    for (let x = 0; x < cols; x++) {
      const ch = rowStr[x];
      const type = CHAR_TO_TILE[ch];
      if (type === undefined) {
        throw new Error(`Unknown tile char '${ch}' in map ${config.id} at (${x},${z})`);
      }
      row.push(type);
      if (ch === 'A' || ch === 'B' || ch === 'C') {
        entries[ch] = { id: ch, x, z, name: config.entryNames[ch] || `入口 ${ch}` };
      } else if (ch === 'X' || ch === 'Y') {
        exits[ch] = { id: ch, x, z, name: config.exitNames[ch] || `核心 ${ch}` };
      } else if (ch === 'N') {
        const meta = config.nodeMeta[`${x},${z}`] || { id: `N${nodes.length + 1}`, name: `交换节点 ${nodes.length + 1}` };
        nodes.push({ ...meta, x, z });
      }
    }
    tiles.push(row);
  }

  return {
    ...config,
    cols,
    rows,
    tiles,
    entries,
    exits,
    nodes,
  };
}

// Helper to build structured wave spawn schedules
function makeWave(waveNum, title, groups, isSurge = false, isBoss = false) {
  return { waveNum, title, groups, isSurge, isBoss };
}

export const MAPS = [
  // =========================================================================
  // MAP 1: 分段内网 (Enterprise Segmented Intranet, 14 Waves, Boss: 万傀)
  // =========================================================================
  parseMap({
    id: 'intranet',
    index: 0,
    name: '分段内网',
    subtitle: '企业 DMZ 与核心数据库防线',
    code: 'NET-01 // CORP-DMZ',
    difficulty: '标准',
    bossId: 'boss_wankui',
    theme: {
      id: 'intranet',
      bgHex: 0x06101d,
      fogHex: 0x071424,
      fogDensity: 0.017,
      gridPrimary: 0x1e40af,
      gridSecondary: 0x0ea5e9,
      accentHex: 0x38bdf8,
      linkColor: 0x162b44,
      linkTrim: 0x38bdf8,
      oldLinkColor: 0x3b2a16,
      oldLinkTrim: 0xf59e0b,
      platformColor: 0x1e3a52,
      platformTrim: 0x2dd4bf,
      obstacleType: 'server_rack',
      sunColor: 0xcce8ff,
      rimColor: 0x38bdf8,
      fillColor: 0x1d4ed8,
    },
    startCompute: 280,
    startIntel: 55,
    maxCoreHp: 20,
    defaultCamera: { target: [7.0, 0, 5.85], azimuth: 0.0, polar: 0.72, distance: 18.4 },
    description:
      '入口 A“门户网站”与 B“邮件网关”接入 DMZ，办公网段与业务网段经 DMZ 互联和旧协议桥接，南端通向核心数据库。隔离西边界节点可将 A 折入 DMZ 与 B 汇流；隔离核心前置节点则将双路流量分流至东西外环。',
    entryNames: { A: '门户网站', B: '邮件网关' },
    exitNames: { X: '核心数据库' },
    nodeMeta: {
      '4,4': { id: 'N1', name: '西边界节点', zone: '办公网段' },
      '10,4': { id: 'N2', name: '东业务节点', zone: '业务网段' },
      '6,7': { id: 'N4', name: '办公汇交节点', zone: '内网汇聚' },
      '7,8': { id: 'N3', name: '核心前置节点', zone: '数据库闸口' },
    },
    layout: [
      '....A.....B....',
      '...P=P...P=P...',
      '...P=======P...',
      '..PP=P#P#P=PP..',
      '..P.NP.#.PN.P..',
      '.PP.=~~~~~=.PP.',
      '..===P.#.P===..',
      '..~P==N====P=..',
      '..~PP.PNP.PP=..',
      '..=P.PP=PP.P=..',
      '..=====X=====..',
    ],
    waves: [
      makeWave(1, '外网探测扫描', [
        { entry: 'A', type: 'worm', count: 5, interval: 1.5, delay: 0.5 },
        { entry: 'B', type: 'worm', count: 4, interval: 1.7, delay: 2.5 },
      ]),
      makeWave(2, '办公网横向蠕虫', [
        { entry: 'A', type: 'worm', count: 7, interval: 1.25, delay: 0.5 },
        { entry: 'B', type: 'worm', count: 6, interval: 1.35, delay: 1.5 },
      ]),
      makeWave(3, '伪装载荷初现', [
        { entry: 'A', type: 'trojan', count: 4, interval: 2.0, delay: 0.5 },
        { entry: 'B', type: 'worm', count: 7, interval: 1.2, delay: 1.5 },
      ]),
      makeWave(4, '边界节点试探', [
        { entry: 'A', type: 'flood', count: 2, interval: 3.4, delay: 0.5 },
        { entry: 'A', type: 'worm', count: 6, interval: 1.2, delay: 1.2 },
        { entry: 'B', type: 'trojan', count: 4, interval: 1.9, delay: 2.0 },
      ]),
      makeWave(5, '邮件网关勒索渗透', [
        { entry: 'B', type: 'ransom', count: 3, interval: 2.8, delay: 0.6 },
        { entry: 'A', type: 'worm', count: 8, interval: 1.05, delay: 0.8 },
        { entry: 'B', type: 'trojan', count: 4, interval: 1.8, delay: 3.0 },
      ]),
      makeWave(6, '无线侧旁路突防', [
        { entry: 'A', type: 'rogueap', count: 4, interval: 2.2, delay: 0.6 },
        { entry: 'B', type: 'rogueap', count: 3, interval: 2.4, delay: 2.2 },
        { entry: 'A', type: 'flood', count: 3, interval: 2.8, delay: 1.0 },
        { entry: 'B', type: 'worm', count: 7, interval: 1.1, delay: 1.5 },
      ]),
      makeWave(7, '加壳集群压进', [
        { entry: 'A', type: 'packer', count: 2, interval: 3.5, delay: 0.5 },
        { entry: 'A', type: 'worm', count: 8, interval: 0.95, delay: 0.9 },
        { entry: 'B', type: 'packer', count: 2, interval: 3.5, delay: 1.8 },
        { entry: 'B', type: 'trojan', count: 5, interval: 1.5, delay: 2.0 },
      ]),
      makeWave(8, 'DMZ 双向夹击', [
        { entry: 'A', type: 'flood', count: 3, interval: 2.5, delay: 0.4 },
        { entry: 'A', type: 'ransom', count: 3, interval: 2.6, delay: 1.5 },
        { entry: 'B', type: 'flood', count: 3, interval: 2.5, delay: 1.0 },
        { entry: 'B', type: 'rogueap', count: 4, interval: 1.9, delay: 3.0 },
      ]),
      makeWave(9, '加密木马混编', [
        { entry: 'A', type: 'trojan', count: 6, interval: 1.35, delay: 0.4 },
        { entry: 'A', type: 'packer', count: 3, interval: 3.0, delay: 0.8 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.2, delay: 1.0 },
        { entry: 'B', type: 'worm', count: 9, interval: 0.85, delay: 1.5 },
      ]),
      makeWave(10, '节点爆破突击', [
        { entry: 'A', type: 'flood', count: 4, interval: 2.1, delay: 0.4 },
        { entry: 'B', type: 'flood', count: 4, interval: 2.1, delay: 1.2 },
        { entry: 'A', type: 'ransom', count: 3, interval: 2.3, delay: 2.0 },
        { entry: 'B', type: 'rogueap', count: 5, interval: 1.7, delay: 2.8 },
      ]),
      makeWave(11, '空地协同渗透', [
        { entry: 'A', type: 'rogueap', count: 6, interval: 1.5, delay: 0.4 },
        { entry: 'B', type: 'rogueap', count: 5, interval: 1.6, delay: 1.4 },
        { entry: 'A', type: 'packer', count: 3, interval: 2.8, delay: 0.8 },
        { entry: 'A', type: 'trojan', count: 6, interval: 1.3, delay: 1.2 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.2, delay: 2.0 },
      ]),
      makeWave(12, '高危协议淹没', [
        { entry: 'A', type: 'flood', count: 4, interval: 2.0, delay: 0.4 },
        { entry: 'A', type: 'packer', count: 3, interval: 2.6, delay: 0.9 },
        { entry: 'A', type: 'worm', count: 10, interval: 0.75, delay: 1.4 },
        { entry: 'B', type: 'ransom', count: 5, interval: 2.0, delay: 0.8 },
        { entry: 'B', type: 'trojan', count: 6, interval: 1.3, delay: 1.8 },
      ]),
      makeWave(13, '万傀先遣集群', [
        { entry: 'A', type: 'flood', count: 5, interval: 1.9, delay: 0.4 },
        { entry: 'A', type: 'ransom', count: 4, interval: 2.1, delay: 1.2 },
        { entry: 'B', type: 'packer', count: 4, interval: 2.4, delay: 0.6 },
        { entry: 'B', type: 'trojan', count: 7, interval: 1.2, delay: 1.2 },
        { entry: 'A', type: 'rogueap', count: 5, interval: 1.5, delay: 3.0 },
      ]),
      makeWave(14, '终局告警：万傀入侵', [
        { entry: 'A', type: 'boss_wankui', count: 1, interval: 1.0, delay: 0.6 },
        { entry: 'A', type: 'packer', count: 3, interval: 3.2, delay: 2.0 },
        { entry: 'B', type: 'flood', count: 4, interval: 2.4, delay: 1.5 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.5, delay: 3.0 },
        { entry: 'A', type: 'trojan', count: 6, interval: 1.6, delay: 4.5 },
        { entry: 'B', type: 'rogueap', count: 5, interval: 2.0, delay: 5.5 },
      ], false, true),
    ],
  }),

  // =========================================================================
  // MAP 2: 骨干流域 (Cross-Network Backbone & Dual-Active DCs, 15 Waves, Boss: 蜃楼)
  // =========================================================================
  parseMap({
    id: 'backbone',
    index: 1,
    name: '骨干流域',
    subtitle: '跨网专线隧道与双活数据中心',
    code: 'NET-02 // BGP-RIVER',
    difficulty: '进阶',
    bossId: 'boss_mirage',
    theme: {
      id: 'backbone',
      bgHex: 0x070a1b,
      fogHex: 0x090e24,
      fogDensity: 0.0155,
      gridPrimary: 0x4f46e5,
      gridSecondary: 0x06b6d4,
      accentHex: 0x22d3ee,
      linkColor: 0x172544,
      linkTrim: 0x22d3ee,
      oldLinkColor: 0x3d2817,
      oldLinkTrim: 0xf59e0b,
      platformColor: 0x1d2d4e,
      platformTrim: 0x34d399,
      obstacleType: 'public_stream',
      sunColor: 0xdbeafe,
      rimColor: 0x818cf8,
      fillColor: 0x0891b2,
    },
    startCompute: 310,
    startIntel: 65,
    maxCoreHp: 22,
    defaultCamera: { target: [7.5, 0, 5.85], azimuth: 0.0, polar: 0.73, distance: 19.2 },
    description:
      '三条骨干入口跨越横贯战场的公网洪流，指向互为备份的数据中心 X 与 Y。正常情况下 C、B 经旧专线汇聚流向 Y；隔离汇聚节点可将二者折向数据中心 X，与 A 形成全新的火力交织。',
    entryNames: { A: '互联网', C: '分支专线', B: '云端互联' },
    exitNames: { X: '数据中心 X', Y: '数据中心 Y' },
    nodeMeta: {
      '1,4': { id: 'N1', name: '西隧道口节点', zone: '西专线桥' },
      '9,3': { id: 'N2', name: '旧专线汇聚节点', zone: '中路汇聚' },
      '2,9': { id: 'N3', name: 'X中心闸口节点', zone: '数据中心X' },
      '11,9': { id: 'N4', name: 'Y中心闸口节点', zone: '数据中心Y' },
    },
    layout: [
      '.A......C..B....',
      'P=P....P=PP=P...',
      'P===============',
      'P=PP=PPP.NP.PP.=',
      '.NP.=PPP.=P..P.=',
      '#=##=####~#####~',
      '.=P.=PPP.~P..P.~',
      'P=PP=PPP.=P.PP.=',
      '.===============',
      '.PNPP..PP..NP...',
      '..X........Y....',
    ],
    waves: [
      makeWave(1, '跨网探针回波', [
        { entry: 'A', type: 'worm', count: 5, interval: 1.4, delay: 0.5 },
        { entry: 'C', type: 'worm', count: 5, interval: 1.5, delay: 1.5 },
      ]),
      makeWave(2, '三口常规试探', [
        { entry: 'A', type: 'worm', count: 6, interval: 1.2, delay: 0.4 },
        { entry: 'C', type: 'trojan', count: 3, interval: 2.0, delay: 1.2 },
        { entry: 'B', type: 'worm', count: 6, interval: 1.2, delay: 2.0 },
      ]),
      makeWave(3, '旧专线伪装渗透', [
        { entry: 'C', type: 'trojan', count: 5, interval: 1.7, delay: 0.5 },
        { entry: 'B', type: 'trojan', count: 4, interval: 1.8, delay: 1.2 },
        { entry: 'A', type: 'worm', count: 6, interval: 1.1, delay: 1.5 },
      ]),
      makeWave(4, '隧道重型冲撞', [
        { entry: 'C', type: 'flood', count: 3, interval: 2.8, delay: 0.4 },
        { entry: 'B', type: 'flood', count: 2, interval: 3.0, delay: 1.2 },
        { entry: 'A', type: 'trojan', count: 5, interval: 1.6, delay: 1.0 },
      ]),
      makeWave(5, '无线跨河袭扰', [
        { entry: 'A', type: 'rogueap', count: 4, interval: 1.9, delay: 0.4 },
        { entry: 'B', type: 'rogueap', count: 4, interval: 1.9, delay: 1.4 },
        { entry: 'C', type: 'ransom', count: 3, interval: 2.6, delay: 1.0 },
        { entry: 'A', type: 'worm', count: 7, interval: 1.0, delay: 1.8 },
      ]),
      makeWave(6, '加壳专线强攻', [
        { entry: 'A', type: 'packer', count: 2, interval: 3.0, delay: 0.5 },
        { entry: 'A', type: 'flood', count: 3, interval: 2.5, delay: 1.0 },
        { entry: 'C', type: 'packer', count: 2, interval: 3.0, delay: 1.2 },
        { entry: 'B', type: 'ransom', count: 3, interval: 2.4, delay: 1.8 },
      ]),
      makeWave(7, '双活链路压制', [
        { entry: 'A', type: 'ransom', count: 4, interval: 2.2, delay: 0.5 },
        { entry: 'C', type: 'trojan', count: 6, interval: 1.4, delay: 0.8 },
        { entry: 'B', type: 'flood', count: 3, interval: 2.4, delay: 1.2 },
        { entry: 'C', type: 'rogueap', count: 4, interval: 1.8, delay: 2.5 },
      ]),
      makeWave(8, '【洪峰告警】三线总攻', [
        { entry: 'A', type: 'worm', count: 10, interval: 0.65, delay: 0.3 },
        { entry: 'A', type: 'trojan', count: 5, interval: 1.3, delay: 1.5 },
        { entry: 'C', type: 'flood', count: 5, interval: 1.6, delay: 0.4 },
        { entry: 'C', type: 'packer', count: 3, interval: 2.4, delay: 1.0 },
        { entry: 'B', type: 'flood', count: 4, interval: 1.8, delay: 0.6 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.1, delay: 1.8 },
        { entry: 'B', type: 'rogueap', count: 5, interval: 1.5, delay: 2.5 },
      ], true, false),
      makeWave(9, '加密勒索潮', [
        { entry: 'A', type: 'ransom', count: 4, interval: 2.1, delay: 0.5 },
        { entry: 'C', type: 'ransom', count: 4, interval: 2.1, delay: 1.2 },
        { entry: 'B', type: 'packer', count: 3, interval: 2.6, delay: 1.0 },
        { entry: 'B', type: 'worm', count: 10, interval: 0.8, delay: 1.5 },
      ]),
      makeWave(10, '低空无人机群', [
        { entry: 'A', type: 'rogueap', count: 6, interval: 1.35, delay: 0.4 },
        { entry: 'C', type: 'rogueap', count: 5, interval: 1.45, delay: 1.0 },
        { entry: 'B', type: 'rogueap', count: 6, interval: 1.35, delay: 1.6 },
        { entry: 'C', type: 'flood', count: 4, interval: 2.1, delay: 1.2 },
      ]),
      makeWave(11, '旧专线破闸突击', [
        { entry: 'C', type: 'flood', count: 5, interval: 1.9, delay: 0.4 },
        { entry: 'B', type: 'flood', count: 4, interval: 2.0, delay: 0.9 },
        { entry: 'A', type: 'packer', count: 3, interval: 2.5, delay: 0.6 },
        { entry: 'A', type: 'trojan', count: 7, interval: 1.2, delay: 1.2 },
      ]),
      makeWave(12, '骨干双核合围', [
        { entry: 'A', type: 'ransom', count: 4, interval: 2.0, delay: 0.4 },
        { entry: 'A', type: 'flood', count: 4, interval: 2.1, delay: 1.0 },
        { entry: 'C', type: 'packer', count: 3, interval: 2.4, delay: 0.6 },
        { entry: 'C', type: 'trojan', count: 6, interval: 1.3, delay: 1.4 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.0, delay: 1.0 },
        { entry: 'B', type: 'rogueap', count: 5, interval: 1.6, delay: 2.2 },
      ]),
      makeWave(13, '重装护盾集群', [
        { entry: 'A', type: 'packer', count: 4, interval: 2.3, delay: 0.4 },
        { entry: 'A', type: 'worm', count: 12, interval: 0.65, delay: 0.8 },
        { entry: 'C', type: 'flood', count: 5, interval: 1.8, delay: 0.6 },
        { entry: 'B', type: 'packer', count: 4, interval: 2.3, delay: 1.0 },
        { entry: 'B', type: 'trojan', count: 7, interval: 1.2, delay: 1.5 },
      ]),
      makeWave(14, '路由劫持前奏', [
        { entry: 'A', type: 'flood', count: 5, interval: 1.8, delay: 0.4 },
        { entry: 'A', type: 'rogueap', count: 6, interval: 1.4, delay: 1.5 },
        { entry: 'C', type: 'ransom', count: 5, interval: 1.9, delay: 0.6 },
        { entry: 'B', type: 'flood', count: 5, interval: 1.8, delay: 1.0 },
        { entry: 'B', type: 'packer', count: 3, interval: 2.4, delay: 2.0 },
      ]),
      makeWave(15, '终局告警：蜃楼伪路由', [
        { entry: 'C', type: 'boss_mirage', count: 1, interval: 1.0, delay: 0.6 },
        { entry: 'A', type: 'flood', count: 4, interval: 2.2, delay: 1.2 },
        { entry: 'A', type: 'ransom', count: 4, interval: 2.2, delay: 2.5 },
        { entry: 'B', type: 'packer', count: 4, interval: 2.5, delay: 1.5 },
        { entry: 'B', type: 'trojan', count: 7, interval: 1.4, delay: 2.2 },
        { entry: 'C', type: 'rogueap', count: 6, interval: 1.7, delay: 4.0 },
      ], false, true),
    ],
  }),

  // =========================================================================
  // MAP 3: 气隙深层 (Industrial Control SCADA / Air-Gap, 16 Waves, Boss: 蛰影)
  // =========================================================================
  parseMap({
    id: 'airgap',
    index: 2,
    name: '气隙深层',
    subtitle: '中央物理气隙与工控运维环',
    code: 'NET-03 // ICS-AIRGAP',
    difficulty: '高危',
    bossId: 'boss_shadow',
    theme: {
      id: 'airgap',
      bgHex: 0x0d090a,
      fogHex: 0x130c0e,
      fogDensity: 0.016,
      gridPrimary: 0x991b1b,
      gridSecondary: 0xf59e0b,
      accentHex: 0xf97316,
      linkColor: 0x262124,
      linkTrim: 0xf97316,
      oldLinkColor: 0x3b2c12,
      oldLinkTrim: 0xeab308,
      platformColor: 0x2c2930,
      platformTrim: 0xfbbf24,
      obstacleType: 'air_gap',
      sunColor: 0xffedd5,
      rimColor: 0xf97316,
      fillColor: 0xbe123c,
    },
    startCompute: 330,
    startIntel: 75,
    maxCoreHp: 24,
    defaultCamera: { target: [7.0, 0, 5.85], azimuth: 0.0, polar: 0.72, distance: 18.6 },
    description:
      '三处高危入口环绕中央物理气隙接入，运维环沿东西窄道连通南北的过程控制核心 X 与安全联锁核心 Y，外侧为缓慢的老工控总线。隔离环上节点会剧烈切换双核压力，且必须提防蛰影锁死运维环。',
    entryNames: { A: '运维跳板机', B: '办公网下行', C: '供应商远程维护' },
    exitNames: { X: '过程控制核心', Y: '安全联锁核心' },
    nodeMeta: {
      '3,5': { id: 'N1', name: '西运维环节点', zone: '西窄道' },
      '11,5': { id: 'N2', name: '东运维环节点', zone: '东窄道' },
      '5,2': { id: 'N3', name: '北环西联节点', zone: '北运维环' },
      '3,9': { id: 'N4', name: '过程控制闸口', zone: '控制核心X' },
      '11,9': { id: 'N5', name: '安全联锁闸口', zone: '联锁核心Y' },
    },
    layout: [
      '...A..B....C...',
      '..P=PP=PP.P=P..',
      '.====N========.',
      '.~P=P#####P=P~.',
      '.~P=P#####P=P~.',
      '.~PNP#####PNP~.',
      '.~P=P#####P=P~.',
      '.~P=P#####P=P~.',
      '.=============.',
      '..PNPP...PPNP..',
      '...X.......Y...',
    ],
    waves: [
      makeWave(1, '工控探针嗅探', [
        { entry: 'A', type: 'worm', count: 6, interval: 1.35, delay: 0.4 },
        { entry: 'C', type: 'worm', count: 5, interval: 1.45, delay: 1.2 },
      ]),
      makeWave(2, '跳板机恶意载荷', [
        { entry: 'A', type: 'trojan', count: 4, interval: 1.8, delay: 0.5 },
        { entry: 'B', type: 'worm', count: 7, interval: 1.15, delay: 1.0 },
        { entry: 'C', type: 'trojan', count: 3, interval: 1.9, delay: 1.8 },
      ]),
      makeWave(3, '运维环重装试探', [
        { entry: 'A', type: 'flood', count: 3, interval: 2.6, delay: 0.4 },
        { entry: 'B', type: 'trojan', count: 5, interval: 1.6, delay: 1.2 },
        { entry: 'C', type: 'worm', count: 7, interval: 1.0, delay: 1.5 },
      ]),
      makeWave(4, '气隙越界飞行', [
        { entry: 'B', type: 'rogueap', count: 5, interval: 1.7, delay: 0.5 },
        { entry: 'A', type: 'ransom', count: 3, interval: 2.5, delay: 1.0 },
        { entry: 'C', type: 'flood', count: 3, interval: 2.5, delay: 1.4 },
      ]),
      makeWave(5, '加密控制总线', [
        { entry: 'A', type: 'ransom', count: 4, interval: 2.2, delay: 0.5 },
        { entry: 'B', type: 'packer', count: 2, interval: 3.0, delay: 0.8 },
        { entry: 'B', type: 'worm', count: 8, interval: 0.9, delay: 1.2 },
        { entry: 'C', type: 'ransom', count: 3, interval: 2.4, delay: 1.5 },
      ]),
      makeWave(6, '东西窄道拉锯', [
        { entry: 'A', type: 'flood', count: 4, interval: 2.2, delay: 0.4 },
        { entry: 'C', type: 'flood', count: 4, interval: 2.2, delay: 0.8 },
        { entry: 'B', type: 'trojan', count: 6, interval: 1.35, delay: 1.2 },
        { entry: 'C', type: 'rogueap', count: 4, interval: 1.8, delay: 2.5 },
      ]),
      makeWave(7, '加壳木马渗入', [
        { entry: 'A', type: 'packer', count: 3, interval: 2.6, delay: 0.4 },
        { entry: 'A', type: 'trojan', count: 6, interval: 1.3, delay: 0.9 },
        { entry: 'C', type: 'packer', count: 3, interval: 2.6, delay: 1.0 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.1, delay: 1.5 },
      ]),
      makeWave(8, '供应商供应链突袭', [
        { entry: 'C', type: 'flood', count: 5, interval: 1.9, delay: 0.4 },
        { entry: 'C', type: 'ransom', count: 4, interval: 2.1, delay: 1.0 },
        { entry: 'B', type: 'rogueap', count: 6, interval: 1.4, delay: 0.8 },
        { entry: 'A', type: 'worm', count: 10, interval: 0.75, delay: 1.2 },
      ]),
      makeWave(9, '【洪峰告警】全环过载冲击', [
        { entry: 'A', type: 'flood', count: 5, interval: 1.65, delay: 0.3 },
        { entry: 'A', type: 'worm', count: 10, interval: 0.65, delay: 0.8 },
        { entry: 'B', type: 'packer', count: 4, interval: 2.1, delay: 0.4 },
        { entry: 'B', type: 'trojan', count: 7, interval: 1.15, delay: 1.0 },
        { entry: 'C', type: 'flood', count: 5, interval: 1.65, delay: 0.5 },
        { entry: 'C', type: 'ransom', count: 4, interval: 1.95, delay: 1.2 },
        { entry: 'B', type: 'rogueap', count: 6, interval: 1.35, delay: 2.2 },
      ], true, false),
      makeWave(10, '越权勒索风暴', [
        { entry: 'A', type: 'ransom', count: 5, interval: 1.9, delay: 0.4 },
        { entry: 'B', type: 'ransom', count: 4, interval: 2.0, delay: 1.0 },
        { entry: 'C', type: 'ransom', count: 5, interval: 1.9, delay: 1.4 },
        { entry: 'A', type: 'packer', count: 3, interval: 2.5, delay: 1.6 },
      ]),
      makeWave(11, '气隙空域渗透', [
        { entry: 'A', type: 'rogueap', count: 6, interval: 1.3, delay: 0.4 },
        { entry: 'B', type: 'rogueap', count: 6, interval: 1.3, delay: 1.0 },
        { entry: 'C', type: 'rogueap', count: 6, interval: 1.3, delay: 1.5 },
        { entry: 'A', type: 'flood', count: 4, interval: 2.0, delay: 0.8 },
        { entry: 'C', type: 'trojan', count: 6, interval: 1.25, delay: 1.4 },
      ]),
      makeWave(12, '工业总线合围', [
        { entry: 'A', type: 'packer', count: 4, interval: 2.2, delay: 0.4 },
        { entry: 'A', type: 'flood', count: 4, interval: 1.9, delay: 0.9 },
        { entry: 'B', type: 'trojan', count: 8, interval: 1.1, delay: 0.6 },
        { entry: 'C', type: 'packer', count: 4, interval: 2.2, delay: 1.0 },
        { entry: 'C', type: 'ransom', count: 4, interval: 2.0, delay: 1.6 },
      ]),
      makeWave(13, '双核心交叉施压', [
        { entry: 'A', type: 'flood', count: 5, interval: 1.8, delay: 0.4 },
        { entry: 'A', type: 'ransom', count: 4, interval: 2.0, delay: 1.2 },
        { entry: 'B', type: 'flood', count: 4, interval: 1.9, delay: 0.8 },
        { entry: 'C', type: 'trojan', count: 8, interval: 1.1, delay: 0.8 },
        { entry: 'C', type: 'rogueap', count: 5, interval: 1.5, delay: 2.2 },
      ]),
      makeWave(14, '高危暗流突袭', [
        { entry: 'A', type: 'trojan', count: 8, interval: 1.05, delay: 0.4 },
        { entry: 'B', type: 'packer', count: 4, interval: 2.2, delay: 0.6 },
        { entry: 'B', type: 'ransom', count: 5, interval: 1.85, delay: 1.2 },
        { entry: 'C', type: 'flood', count: 5, interval: 1.8, delay: 0.8 },
        { entry: 'A', type: 'rogueap', count: 6, interval: 1.35, delay: 2.0 },
      ]),
      makeWave(15, '蛰影先遣亲卫', [
        { entry: 'A', type: 'flood', count: 5, interval: 1.7, delay: 0.4 },
        { entry: 'A', type: 'packer', count: 4, interval: 2.2, delay: 0.8 },
        { entry: 'B', type: 'ransom', count: 5, interval: 1.8, delay: 0.6 },
        { entry: 'C', type: 'trojan', count: 8, interval: 1.05, delay: 0.8 },
        { entry: 'C', type: 'flood', count: 4, interval: 1.9, delay: 1.6 },
        { entry: 'B', type: 'rogueap', count: 6, interval: 1.4, delay: 2.5 },
      ]),
      makeWave(16, '终局告警：蛰影现身', [
        { entry: 'C', type: 'boss_shadow', count: 1, interval: 1.0, delay: 0.6 },
        { entry: 'A', type: 'flood', count: 4, interval: 2.1, delay: 1.2 },
        { entry: 'A', type: 'ransom', count: 4, interval: 2.1, delay: 2.2 },
        { entry: 'B', type: 'packer', count: 4, interval: 2.4, delay: 1.4 },
        { entry: 'B', type: 'trojan', count: 7, interval: 1.3, delay: 2.0 },
        { entry: 'C', type: 'rogueap', count: 6, interval: 1.6, delay: 3.5 },
      ], false, true),
    ],
  }),
];

export function getMapById(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}
