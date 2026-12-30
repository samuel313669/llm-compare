// Three distinct 3D Cyber-Defense Maps & Multi-Entrance Wave Schedules:
// 1. intranet  — 分段内网 (企业网, 14 波, Boss: 万傀)
// 2. backbone  — 骨干流域 (跨网专线与双活数据中心, 15 波, 含洪峰波, Boss: 蜃楼)
// 3. airgap    — 气隙深层 (工控网, 16 波, 含洪峰波, Boss: 蛰影)

export const MAPS = {
  intranet: {
    id: 'intranet',
    index: 1,
    name: '分段内网',
    subtitle: '企业网边界 · DMZ 与双网段纵深',
    waveCount: 14,
    bossId: 'wankui',
    initialCompute: 185,
    initialIntel: 26,
    initialIntegrity: 20,
    theme: {
      bgTop: [0.03, 0.07, 0.14],
      bgBottom: [0.01, 0.03, 0.07],
      fogColor: [0.03, 0.08, 0.16],
      protocolColor: [0.11, 0.52, 0.88],
      clusterColor: [0.18, 0.68, 1.0],
      ambientStyle: 'enterprise'
    },
    briefing:
      '入口 A“门户网站”与 B“邮件网关”接入北侧 DMZ，南端为“核心数据库”。办公网段与业务网段经 DMZ 互联与内网旧链路相通，两侧外围仍有旧系统网段与灾备外环绕向核心。隔离西边界节点可令 A 折向 DMZ 互联与 B 汇流；隔离核心前置节点则将流量分流至东西外环。',
    cols: 15,
    rows: 11,
    // Legend: .=void, #=obstacle, P=platform, L=link, O=legacy link, N=exchange node, A/B=entrances, X=core
    grid: [
      '....A..#..B....',
      '..#PLP.#.PLP#..',
      '.LLLLLLLLLL.#..',
      '.LP#LP#P#PN#P..',
      '.OP#LOOOOOLLLL.',
      '.O#PLP.#.PLP#L.',
      '.OP#NP#P#PN#PL.',
      '.LLLLLLLLLL.LL.',
      '.LP#PPPNPPP#PL.',
      '.LLLLLLLLLLLLL.',
      '..#..#PXP#..#..'
    ],
    entrances: [
      { id: 'A', col: 4, row: 0, name: '门户网站', code: 'INGRESS-A', color: '#28e0ff', rgb: [0.16, 0.88, 1.0] },
      { id: 'B', col: 10, row: 0, name: '邮件网关', code: 'INGRESS-B', color: '#5dff8a', rgb: [0.36, 1.0, 0.54] }
    ],
    exits: [
      { id: 'X', col: 7, row: 10, name: '核心数据库', code: 'CORE-DB', color: '#ffd166', rgb: [1.0, 0.82, 0.4] }
    ],
    nodes: [
      { id: 'N1', col: 4, row: 6, name: '西边界节点', desc: '办公网段南端出境关口；隔离后入口 A 改走 DMZ 互联与 B 汇流，且办公网段内敌人将掉头北返。' },
      { id: 'N2', col: 10, row: 3, name: '东DMZ节点', desc: '邮件网关入业务网段北关口；隔离后入口 B 经 DMZ 互联西移汇入办公网段。' },
      { id: 'N3', col: 10, row: 6, name: '东业务节点', desc: '业务网段南端出境关口；隔离后业务网段流量改走东侧灾备外环绕向核心。' },
      { id: 'N4', col: 7, row: 8, name: '核心前置节点', desc: '核心数据库正北总汇；隔离后双入口流量同步分流至东西两侧外环。' }
    ],
    zones: [
      { label: 'DMZ 互联区', col: 7, row: 2 },
      { label: '办公网段', col: 4.5, row: 4.5 },
      { label: '业务网段', col: 9.5, row: 4.5 },
      { label: '旧系统外环', col: 1, row: 5 },
      { label: '灾备外环', col: 12, row: 5 }
    ],
    waves: [
      { wave: 1, title: '端口探测蠕虫', prepTime: 7, intelBonus: 5, groups: [{ entrance: 'A', type: 'worm', count: 5, interval: 1.35, delay: 0 }] },
      { wave: 2, title: '双口邮件蠕虫潮', prepTime: 7, intelBonus: 5, groups: [
        { entrance: 'A', type: 'worm', count: 5, interval: 1.25, delay: 0 },
        { entrance: 'B', type: 'worm', count: 5, interval: 1.25, delay: 1.2 }
      ] },
      { wave: 3, title: '封装伪装投递', prepTime: 8, intelBonus: 6, note: '新威胁：木马（伪装数据包，需沙箱/旧链路/阻挡显形）', groups: [
        { entrance: 'B', type: 'trojan', count: 4, interval: 1.8, delay: 0 },
        { entrance: 'A', type: 'worm', count: 6, interval: 1.15, delay: 0.8 }
      ] },
      { wave: 4, title: '节点洪泛试探', prepTime: 8, intelBonus: 6, note: '新威胁：洪泛团（主动脱离路线重击被隔离节点）', groups: [
        { entrance: 'A', type: 'flood', count: 2, interval: 3.2, delay: 0 },
        { entrance: 'B', type: 'worm', count: 7, interval: 1.05, delay: 0.5 },
        { entrance: 'B', type: 'trojan', count: 3, interval: 1.8, delay: 2.5 }
      ] },
      { wave: 5, title: '密钥勒索渗透', prepTime: 8, intelBonus: 7, note: '新威胁：勒索者（远程攻击守塔并施加加密，优先锁定蜜罐）', groups: [
        { entrance: 'A', type: 'ransom', count: 2, interval: 3.4, delay: 0.6 },
        { entrance: 'A', type: 'worm', count: 6, interval: 1.05, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 4, interval: 1.6, delay: 1.0 }
      ] },
      { wave: 6, title: '无线伪热点越界', prepTime: 8, intelBonus: 7, note: '新威胁：伪热点（沿无线层直飞中枢，需拦截器防空）', groups: [
        { entrance: 'A', type: 'hotspot', count: 4, interval: 2.0, delay: 0.5 },
        { entrance: 'B', type: 'flood', count: 2, interval: 3.0, delay: 0 },
        { entrance: 'B', type: 'worm', count: 6, interval: 1.0, delay: 1.5 }
      ] },
      { wave: 7, title: '加壳护盾编队', prepTime: 8, intelBonus: 8, note: '新威胁：加壳器（为周围同伴周期性投射能量护盾）', groups: [
        { entrance: 'A', type: 'packer', count: 2, interval: 3.8, delay: 0.5 },
        { entrance: 'A', type: 'worm', count: 8, interval: 0.9, delay: 0 },
        { entrance: 'B', type: 'ransom', count: 2, interval: 3.0, delay: 1.8 }
      ] },
      { wave: 8, title: 'DMZ 双向夹击', prepTime: 8, intelBonus: 8, groups: [
        { entrance: 'A', type: 'flood', count: 3, interval: 2.6, delay: 0 },
        { entrance: 'A', type: 'trojan', count: 5, interval: 1.45, delay: 1.0 },
        { entrance: 'B', type: 'hotspot', count: 4, interval: 1.8, delay: 0.6 },
        { entrance: 'B', type: 'ransom', count: 2, interval: 2.8, delay: 2.0 }
      ] },
      { wave: 9, title: '混淆木马混流', prepTime: 8, intelBonus: 8, groups: [
        { entrance: 'B', type: 'packer', count: 2, interval: 3.6, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 6, interval: 1.25, delay: 0.4 },
        { entrance: 'A', type: 'worm', count: 9, interval: 0.85, delay: 0.5 },
        { entrance: 'A', type: 'ransom', count: 2, interval: 3.2, delay: 2.2 }
      ] },
      { wave: 10, title: '无线与洪泛协同', prepTime: 9, intelBonus: 9, groups: [
        { entrance: 'A', type: 'hotspot', count: 5, interval: 1.6, delay: 0 },
        { entrance: 'B', type: 'hotspot', count: 4, interval: 1.8, delay: 1.2 },
        { entrance: 'A', type: 'flood', count: 3, interval: 2.5, delay: 0.5 },
        { entrance: 'B', type: 'packer', count: 2, interval: 3.5, delay: 1.0 }
      ] },
      { wave: 11, title: '勒索锁链压制', prepTime: 9, intelBonus: 9, groups: [
        { entrance: 'A', type: 'ransom', count: 4, interval: 2.2, delay: 0 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.4, delay: 1.0 },
        { entrance: 'A', type: 'worm', count: 10, interval: 0.78, delay: 0.5 },
        { entrance: 'B', type: 'flood', count: 3, interval: 2.5, delay: 1.5 }
      ] },
      { wave: 12, title: '内网饱和渗透', prepTime: 9, intelBonus: 10, groups: [
        { entrance: 'A', type: 'packer', count: 3, interval: 2.8, delay: 0 },
        { entrance: 'A', type: 'trojan', count: 7, interval: 1.15, delay: 0.3 },
        { entrance: 'B', type: 'flood', count: 4, interval: 2.2, delay: 0.5 },
        { entrance: 'B', type: 'hotspot', count: 5, interval: 1.5, delay: 1.8 }
      ] },
      { wave: 13, title: '万傀前锋破障潮', prepTime: 9, intelBonus: 12, groups: [
        { entrance: 'A', type: 'flood', count: 4, interval: 2.0, delay: 0 },
        { entrance: 'B', type: 'flood', count: 4, interval: 2.0, delay: 0.6 },
        { entrance: 'A', type: 'ransom', count: 3, interval: 2.4, delay: 1.5 },
        { entrance: 'B', type: 'packer', count: 3, interval: 2.6, delay: 1.2 },
        { entrance: 'A', type: 'hotspot', count: 5, interval: 1.4, delay: 2.5 }
      ] },
      { wave: 14, title: 'BOSS · 僵尸主宰【万傀】', prepTime: 10, intelBonus: 20, isBossWave: true, note: '高危告警：统领【万傀】降临，警惕“洪峰”节点冲击与蠕虫裂变！', groups: [
        { entrance: 'A', type: 'wankui', isBoss: true, count: 1, interval: 1.0, delay: 1.2 },
        { entrance: 'A', type: 'packer', count: 2, interval: 3.5, delay: 0 },
        { entrance: 'B', type: 'flood', count: 3, interval: 2.6, delay: 0.8 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.8, delay: 2.4 },
        { entrance: 'A', type: 'worm', count: 8, interval: 0.95, delay: 3.0 }
      ] }
    ]
  },

  backbone: {
    id: 'backbone',
    index: 2,
    name: '骨干流域',
    subtitle: '跨网公网干流 · 专线隧道与双活数据中心',
    waveCount: 15,
    bossId: 'shenlou',
    initialCompute: 210,
    initialIntel: 30,
    initialIntegrity: 22,
    theme: {
      bgTop: [0.05, 0.04, 0.16],
      bgBottom: [0.01, 0.02, 0.08],
      fogColor: [0.06, 0.05, 0.18],
      protocolColor: [0.38, 0.34, 0.96],
      clusterColor: [0.42, 0.85, 1.0],
      ambientStyle: 'backbone'
    },
    briefing:
      '入口 A“互联网”、C“分支专线”、B“云端互联”跨越横贯战场的公网干流，通向互为备份的双活数据中心 X 与 Y。C、B 默认经东侧旧专线汇流奔向数据中心 Y；隔离汇聚节点可将 C、B 整体导向中央隧道改奔数据中心 X，彻底改变与入口 A 的交战分布。',
    cols: 15,
    rows: 11,
    // Row 5 is Public Internet Stream (~), crossed at Col 3 (N1), Col 6 (Central Tunnel L), Col 10 (Old Leased Line L)
    // Row 1 cols 8..12 includes high-cost backup legacy line so isolating both N2 & N3 never completely traps B
    grid: [
      '..A.....C...B..',
      '.#LP#.#PLOOOL#.',
      '.#LLLLLLL#.#L#.',
      '.P#LP#LPNLLLLP.',
      '.#PLP#LP#POP#P.',
      '~~~N~~L~~~L~~~~',
      '.#PLP#LP#PNP#P.',
      '.P#LLLLLLLLLP#.',
      '.#PNP#P#P#LLP#.',
      '..#LP#..#PPL#..',
      '..#X#....#PY#..'
    ],
    entrances: [
      { id: 'A', col: 2, row: 0, name: '互联网接入', code: 'WAN-A', color: '#28e0ff', rgb: [0.16, 0.88, 1.0] },
      { id: 'C', col: 8, row: 0, name: '分支专线', code: 'MPLS-C', color: '#ffb830', rgb: [1.0, 0.72, 0.19] },
      { id: 'B', col: 12, row: 0, name: '云端互联', code: 'CLOUD-B', color: '#5dff8a', rgb: [0.36, 1.0, 0.54] }
    ],
    exits: [
      { id: 'X', col: 3, row: 10, name: '数据中心 X', code: 'DC-X', color: '#4de8ff', rgb: [0.3, 0.91, 1.0] },
      { id: 'Y', col: 11, row: 10, name: '数据中心 Y', code: 'DC-Y', color: '#ffd166', rgb: [1.0, 0.82, 0.4] }
    ],
    nodes: [
      { id: 'N1', col: 3, row: 5, name: '西隧道节点', desc: '互联网直穿公网流的西专线桥；隔离后入口 A 东移改走中央专线隧道。' },
      { id: 'N2', col: 8, row: 3, name: '分支接入节点', desc: '分支专线汇入旧专线的跳板；隔离后入口 C 单独转向中央隧道奔赴数据中心 X。' },
      { id: 'N3', col: 10, row: 6, name: '旧专线汇聚节点', desc: 'C、B 跨过旧专线后的总汇聚点；隔离后 C、B 双路同步改道中央隧道转向数据中心 X。' },
      { id: 'N4', col: 3, row: 8, name: 'X中心网关节点', desc: '数据中心 X 北门户；隔离后西侧流量沿南向双活互联总线整体切换至数据中心 Y。' }
    ],
    zones: [
      { label: '西专线隧道', col: 3, row: 4 },
      { label: '中央专线隧道', col: 6, row: 5 },
      { label: '旧专线跨越桥', col: 10, row: 4.5 },
      { label: '公网干流', col: 7.5, row: 5 },
      { label: '双活互联总线', col: 7, row: 7 }
    ],
    waves: [
      { wave: 1, title: '公网边缘扫描', prepTime: 7, intelBonus: 5, groups: [
        { entrance: 'A', type: 'worm', count: 6, interval: 1.25, delay: 0 },
        { entrance: 'B', type: 'worm', count: 4, interval: 1.35, delay: 1.5 }
      ] },
      { wave: 2, title: '专线伪装渗透', prepTime: 7, intelBonus: 6, groups: [
        { entrance: 'C', type: 'trojan', count: 4, interval: 1.6, delay: 0 },
        { entrance: 'B', type: 'worm', count: 6, interval: 1.15, delay: 0.6 }
      ] },
      { wave: 3, title: '三口并发试探', prepTime: 8, intelBonus: 6, groups: [
        { entrance: 'A', type: 'worm', count: 6, interval: 1.1, delay: 0 },
        { entrance: 'C', type: 'trojan', count: 4, interval: 1.5, delay: 0.8 },
        { entrance: 'B', type: 'flood', count: 2, interval: 3.0, delay: 1.2 }
      ] },
      { wave: 4, title: '跨域勒索信标', prepTime: 8, intelBonus: 7, groups: [
        { entrance: 'A', type: 'ransom', count: 2, interval: 3.0, delay: 0.4 },
        { entrance: 'C', type: 'worm', count: 7, interval: 1.0, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 4, interval: 1.5, delay: 1.5 }
      ] },
      { wave: 5, title: '干流上空伪热点', prepTime: 8, intelBonus: 7, groups: [
        { entrance: 'A', type: 'hotspot', count: 4, interval: 1.8, delay: 0 },
        { entrance: 'B', type: 'hotspot', count: 4, interval: 1.8, delay: 0.9 },
        { entrance: 'C', type: 'flood', count: 2, interval: 2.8, delay: 0.5 }
      ] },
      { wave: 6, title: '加壳专线护航', prepTime: 8, intelBonus: 8, groups: [
        { entrance: 'B', type: 'packer', count: 2, interval: 3.5, delay: 0 },
        { entrance: 'C', type: 'trojan', count: 6, interval: 1.3, delay: 0.4 },
        { entrance: 'A', type: 'flood', count: 2, interval: 2.8, delay: 1.0 }
      ] },
      { wave: 7, title: '隧道冲击攻势', prepTime: 8, intelBonus: 8, groups: [
        { entrance: 'A', type: 'flood', count: 3, interval: 2.4, delay: 0 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.6, delay: 0.6 },
        { entrance: 'C', type: 'worm', count: 8, interval: 0.9, delay: 0.2 }
      ] },
      { wave: 8, title: '双活切换压力测试', prepTime: 8, intelBonus: 9, groups: [
        { entrance: 'C', type: 'packer', count: 2, interval: 3.2, delay: 0 },
        { entrance: 'B', type: 'flood', count: 3, interval: 2.4, delay: 0.4 },
        { entrance: 'A', type: 'trojan', count: 6, interval: 1.2, delay: 0.8 },
        { entrance: 'C', type: 'hotspot', count: 4, interval: 1.7, delay: 1.5 }
      ] },
      { wave: 9, title: '加密锁链合围', prepTime: 8, intelBonus: 9, groups: [
        { entrance: 'A', type: 'ransom', count: 3, interval: 2.3, delay: 0 },
        { entrance: 'C', type: 'ransom', count: 3, interval: 2.3, delay: 0.8 },
        { entrance: 'B', type: 'worm', count: 10, interval: 0.8, delay: 0.3 }
      ] },
      { wave: 10, title: '【洪峰】三口全线洪泛！', prepTime: 10, intelBonus: 14, isSurgeWave: true, note: '洪峰警报：互联网、分支专线与云端互联三入口同时涌入大规模混合集群！', groups: [
        { entrance: 'A', type: 'worm', count: 9, interval: 0.72, delay: 0 },
        { entrance: 'A', type: 'trojan', count: 5, interval: 1.15, delay: 0.4 },
        { entrance: 'C', type: 'flood', count: 4, interval: 1.9, delay: 0 },
        { entrance: 'C', type: 'packer', count: 2, interval: 3.0, delay: 0.6 },
        { entrance: 'B', type: 'worm', count: 9, interval: 0.72, delay: 0.2 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.2, delay: 0.8 },
        { entrance: 'A', type: 'hotspot', count: 4, interval: 1.6, delay: 1.8 }
      ] },
      { wave: 11, title: '无线蜂群突袭', prepTime: 8, intelBonus: 9, groups: [
        { entrance: 'A', type: 'hotspot', count: 5, interval: 1.4, delay: 0 },
        { entrance: 'C', type: 'hotspot', count: 5, interval: 1.4, delay: 0.5 },
        { entrance: 'B', type: 'flood', count: 3, interval: 2.2, delay: 0.3 },
        { entrance: 'A', type: 'packer', count: 2, interval: 3.0, delay: 1.0 }
      ] },
      { wave: 12, title: '高密伪装载荷流', prepTime: 9, intelBonus: 10, groups: [
        { entrance: 'A', type: 'trojan', count: 7, interval: 1.05, delay: 0 },
        { entrance: 'C', type: 'trojan', count: 6, interval: 1.1, delay: 0.5 },
        { entrance: 'B', type: 'packer', count: 3, interval: 2.6, delay: 0.2 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.3, delay: 1.2 }
      ] },
      { wave: 13, title: '汇聚点重锤攻坚', prepTime: 9, intelBonus: 10, groups: [
        { entrance: 'B', type: 'flood', count: 4, interval: 1.9, delay: 0 },
        { entrance: 'C', type: 'flood', count: 4, interval: 1.9, delay: 0.5 },
        { entrance: 'A', type: 'ransom', count: 4, interval: 2.0, delay: 0.8 },
        { entrance: 'A', type: 'worm', count: 10, interval: 0.75, delay: 0.2 }
      ] },
      { wave: 14, title: '蜃楼前哨欺骗流', prepTime: 9, intelBonus: 12, groups: [
        { entrance: 'A', type: 'packer', count: 3, interval: 2.5, delay: 0 },
        { entrance: 'C', type: 'ransom', count: 4, interval: 2.1, delay: 0.4 },
        { entrance: 'B', type: 'trojan', count: 7, interval: 1.0, delay: 0.2 },
        { entrance: 'B', type: 'hotspot', count: 6, interval: 1.3, delay: 1.2 }
      ] },
      { wave: 15, title: 'BOSS · 路由欺骗巨兽【蜃楼】', prepTime: 10, intelBonus: 25, isBossWave: true, note: '高危告警：【蜃楼】入侵骨干流域，注意“伪路由”黑洞预警与“路由风暴”破盾！', groups: [
        { entrance: 'C', type: 'shenlou', isBoss: true, count: 1, interval: 1.0, delay: 1.0 },
        { entrance: 'A', type: 'flood', count: 3, interval: 2.5, delay: 0.4 },
        { entrance: 'B', type: 'packer', count: 3, interval: 2.8, delay: 0.2 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.5, delay: 1.8 },
        { entrance: 'A', type: 'hotspot', count: 5, interval: 1.5, delay: 2.2 }
      ] }
    ]
  },

  airgap: {
    id: 'airgap',
    index: 3,
    name: '气隙深层',
    subtitle: '工控物理气隙 · 运维环与老工控总线',
    waveCount: 16,
    bossId: 'zheying',
    initialCompute: 225,
    initialIntel: 34,
    initialIntegrity: 22,
    theme: {
      bgTop: [0.04, 0.08, 0.09],
      bgBottom: [0.01, 0.03, 0.04],
      fogColor: [0.03, 0.09, 0.09],
      protocolColor: [0.16, 0.78, 0.66],
      clusterColor: [1.0, 0.64, 0.22],
      ambientStyle: 'industrial'
    },
    briefing:
      '中央为绝对断连的物理气隙禁区。入口 A“运维跳板机”、B“办公网下行”、C“供应商远程维护”围绕气隙接入，南端守护“过程控制核心 X”与“安全联锁核心 Y”。运维环贴气隙连通南北，两侧老工控总线构成较慢的旧协议支路；隔离运维环节点将令流量在东西狭窄通道间剧烈转移。',
    cols: 15,
    rows: 11,
    // Central Air-Gap (=) occupies cols 5..9, rows 3..6.
    // West Old Fieldbus at col 2 (O on rows 4..6), East Old Fieldbus at col 13 (O on rows 4..6).
    grid: [
      '....A.B.....C..',
      '.#P#L#L.#P#.L#.',
      '..LLLNLLLLLLLL.',
      '.PLPL=====LPPLP',
      '.POPL=====LPPOP',
      '.POPN=====NPPOP',
      '.POPL=====LPPOP',
      '.PLPLLLLLLLPPLP',
      '.PLPN#P#P#LPPLP',
      '..LLL#...#LLLL.',
      '...#X#...#Y#...'
    ],
    entrances: [
      { id: 'A', col: 4, row: 0, name: '运维跳板机', code: 'JUMP-A', color: '#28e0ff', rgb: [0.16, 0.88, 1.0] },
      { id: 'B', col: 6, row: 0, name: '办公网下行', code: 'IT-DOWN-B', color: '#5dff8a', rgb: [0.36, 1.0, 0.54] },
      { id: 'C', col: 12, row: 0, name: '供应商远程维护', code: 'VENDOR-C', color: '#ffb830', rgb: [1.0, 0.72, 0.19] }
    ],
    exits: [
      { id: 'X', col: 4, row: 10, name: '过程控制核心 X', code: 'PLC-CORE-X', color: '#38f5c8', rgb: [0.22, 0.96, 0.78] },
      { id: 'Y', col: 10, row: 10, name: '安全联锁核心 Y', code: 'SIS-CORE-Y', color: '#ffd166', rgb: [1.0, 0.82, 0.4] }
    ],
    nodes: [
      { id: 'N1', col: 5, row: 2, name: '北运维环节点', desc: '办公网下行左转切入西通道的枢纽；隔离后入口 B 整体东移改走东侧运维通道奔向核心 Y。' },
      { id: 'N2', col: 4, row: 5, name: '西运维环节点', desc: '西侧狭窄运维走廊中枢；隔离后 A 折入西侧老工控总线减速显形，B 同步转移至东侧运维环！' },
      { id: 'N3', col: 10, row: 5, name: '东运维环节点', desc: '东侧运维走廊中枢；隔离后供应商入口 C 流量被迫改走东侧老工控总线（减速并破除木马伪装）。' },
      { id: 'N4', col: 4, row: 8, name: '过程核心前端节点', desc: '过程控制核心 X 正北联锁点；隔离后西运维环流量沿南环横向转移至安全联锁核心 Y。' }
    ],
    zones: [
      { label: '中央物理气隙', col: 7, row: 4.5 },
      { label: '西运维窄道', col: 4, row: 4 },
      { label: '东运维窄道', col: 10, row: 4 },
      { label: '西老工控总线', col: 2, row: 5 },
      { label: '东老工控总线', col: 13, row: 5 }
    ],
    waves: [
      { wave: 1, title: '跳板蠕虫试探', prepTime: 7, intelBonus: 5, groups: [
        { entrance: 'A', type: 'worm', count: 6, interval: 1.2, delay: 0 },
        { entrance: 'C', type: 'worm', count: 5, interval: 1.25, delay: 1.0 }
      ] },
      { wave: 2, title: '远维伪装固件包', prepTime: 7, intelBonus: 6, groups: [
        { entrance: 'C', type: 'trojan', count: 5, interval: 1.5, delay: 0 },
        { entrance: 'B', type: 'worm', count: 6, interval: 1.15, delay: 0.6 }
      ] },
      { wave: 3, title: '双通道蠕虫裂变', prepTime: 8, intelBonus: 6, groups: [
        { entrance: 'A', type: 'worm', count: 7, interval: 1.05, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 4, interval: 1.5, delay: 0.5 },
        { entrance: 'C', type: 'flood', count: 2, interval: 2.8, delay: 1.2 }
      ] },
      { wave: 4, title: '工控勒索锁死', prepTime: 8, intelBonus: 7, groups: [
        { entrance: 'A', type: 'ransom', count: 2, interval: 2.8, delay: 0.4 },
        { entrance: 'B', type: 'flood', count: 2, interval: 3.0, delay: 0 },
        { entrance: 'C', type: 'trojan', count: 5, interval: 1.4, delay: 0.8 }
      ] },
      { wave: 5, title: '跨气隙无线伪热点', prepTime: 8, intelBonus: 7, groups: [
        { entrance: 'A', type: 'hotspot', count: 4, interval: 1.7, delay: 0 },
        { entrance: 'C', type: 'hotspot', count: 4, interval: 1.7, delay: 0.8 },
        { entrance: 'B', type: 'worm', count: 8, interval: 0.95, delay: 0.3 }
      ] },
      { wave: 6, title: '加壳工控载荷', prepTime: 8, intelBonus: 8, groups: [
        { entrance: 'B', type: 'packer', count: 2, interval: 3.2, delay: 0 },
        { entrance: 'A', type: 'trojan', count: 6, interval: 1.25, delay: 0.4 },
        { entrance: 'C', type: 'ransom', count: 2, interval: 2.8, delay: 1.0 }
      ] },
      { wave: 7, title: '运维环破障冲击', prepTime: 8, intelBonus: 8, groups: [
        { entrance: 'A', type: 'flood', count: 3, interval: 2.3, delay: 0 },
        { entrance: 'C', type: 'flood', count: 3, interval: 2.3, delay: 0.6 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.5, delay: 0.8 }
      ] },
      { wave: 8, title: '潜伏木马暗流', prepTime: 8, intelBonus: 9, groups: [
        { entrance: 'A', type: 'packer', count: 2, interval: 3.0, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 7, interval: 1.15, delay: 0.3 },
        { entrance: 'C', type: 'trojan', count: 6, interval: 1.2, delay: 0.6 },
        { entrance: 'B', type: 'hotspot', count: 4, interval: 1.6, delay: 1.5 }
      ] },
      { wave: 9, title: '双核牵制攻势', prepTime: 8, intelBonus: 9, groups: [
        { entrance: 'A', type: 'ransom', count: 3, interval: 2.2, delay: 0 },
        { entrance: 'C', type: 'packer', count: 3, interval: 2.8, delay: 0.4 },
        { entrance: 'C', type: 'worm', count: 10, interval: 0.8, delay: 0.2 },
        { entrance: 'B', type: 'flood', count: 3, interval: 2.3, delay: 1.0 }
      ] },
      { wave: 10, title: '无线电磁干扰群', prepTime: 8, intelBonus: 9, groups: [
        { entrance: 'A', type: 'hotspot', count: 5, interval: 1.35, delay: 0 },
        { entrance: 'B', type: 'hotspot', count: 5, interval: 1.35, delay: 0.5 },
        { entrance: 'C', type: 'hotspot', count: 5, interval: 1.35, delay: 1.0 },
        { entrance: 'B', type: 'flood', count: 3, interval: 2.2, delay: 0.4 }
      ] },
      { wave: 11, title: '【洪峰】三路环气隙洪峰！', prepTime: 10, intelBonus: 15, isSurgeWave: true, note: '洪峰警报：跳板机、办公下行与远程维护三口同时爆发高密度总攻！', groups: [
        { entrance: 'A', type: 'flood', count: 4, interval: 1.9, delay: 0 },
        { entrance: 'A', type: 'worm', count: 9, interval: 0.72, delay: 0.3 },
        { entrance: 'B', type: 'packer', count: 3, interval: 2.6, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 7, interval: 1.0, delay: 0.4 },
        { entrance: 'C', type: 'ransom', count: 4, interval: 2.0, delay: 0.2 },
        { entrance: 'C', type: 'worm', count: 9, interval: 0.72, delay: 0.5 }
      ] },
      { wave: 12, title: '总线下行加密潮', prepTime: 9, intelBonus: 10, groups: [
        { entrance: 'A', type: 'ransom', count: 4, interval: 2.0, delay: 0 },
        { entrance: 'B', type: 'ransom', count: 3, interval: 2.2, delay: 0.6 },
        { entrance: 'C', type: 'flood', count: 4, interval: 2.0, delay: 0.3 },
        { entrance: 'A', type: 'trojan', count: 6, interval: 1.1, delay: 1.0 }
      ] },
      { wave: 13, title: '重盾护航冲卡', prepTime: 9, intelBonus: 10, groups: [
        { entrance: 'A', type: 'packer', count: 3, interval: 2.4, delay: 0 },
        { entrance: 'C', type: 'packer', count: 3, interval: 2.4, delay: 0.5 },
        { entrance: 'B', type: 'flood', count: 4, interval: 1.9, delay: 0.2 },
        { entrance: 'A', type: 'worm', count: 12, interval: 0.7, delay: 0.4 }
      ] },
      { wave: 14, title: '零日木马集群', prepTime: 9, intelBonus: 11, groups: [
        { entrance: 'A', type: 'trojan', count: 8, interval: 0.95, delay: 0 },
        { entrance: 'B', type: 'trojan', count: 8, interval: 0.95, delay: 0.4 },
        { entrance: 'C', type: 'ransom', count: 4, interval: 2.0, delay: 0.2 },
        { entrance: 'C', type: 'hotspot', count: 6, interval: 1.25, delay: 1.0 }
      ] },
      { wave: 15, title: '蛰影亲卫破袭战', prepTime: 9, intelBonus: 12, groups: [
        { entrance: 'A', type: 'flood', count: 4, interval: 1.85, delay: 0 },
        { entrance: 'B', type: 'ransom', count: 4, interval: 2.0, delay: 0.4 },
        { entrance: 'C', type: 'flood', count: 4, interval: 1.85, delay: 0.3 },
        { entrance: 'B', type: 'packer', count: 3, interval: 2.5, delay: 0.8 },
        { entrance: 'A', type: 'hotspot', count: 6, interval: 1.2, delay: 1.5 }
      ] },
      { wave: 16, title: 'BOSS · 核心威胁【蛰影】', prepTime: 10, intelBonus: 30, isBossWave: true, note: '最高告警：【蛰影】现身！经历“潜伏—提权—破坏”三阶段，破坏阶段将锁死运维环！', groups: [
        { entrance: 'B', type: 'zheying', isBoss: true, count: 1, interval: 1.0, delay: 1.0 },
        { entrance: 'A', type: 'packer', count: 3, interval: 2.8, delay: 0.2 },
        { entrance: 'C', type: 'ransom', count: 4, interval: 2.3, delay: 0.6 },
        { entrance: 'A', type: 'trojan', count: 6, interval: 1.2, delay: 1.8 },
        { entrance: 'C', type: 'flood', count: 3, interval: 2.5, delay: 2.4 }
      ] }
    ]
  }
};

export const MAP_ORDER = ['intranet', 'backbone', 'airgap'];
