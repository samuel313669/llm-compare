// Choreographed live combat demos (§2.13) & videoExport runs (§2.15).
// Total duration across all 3 runs: 19s + 20s + 20s = 59.0s (strictly <= 60s).

export const DEMO_CONFIGS = [
  {
    id: 'demo-1',
    title: '分段取舍',
    mapId: 'intranet',
    duration: 19.0,
    seed: 720101,
    description: '分段内网：将网闸拖至西边界节点，预览并确认入口 A 折向 DMZ 互联汇流，办公网段敌军就地掉头。',
    setup(sim) {
      sim.waveIndex = 8;
      sim.waveActive = true;
      sim.compute = 210;
      sim.intel = 75;
      sim.coreHp = 18;

      // Allied defenses concentrated on Business Subnet & DMZ east, thin defense on West Office
      const fwEast = sim.deployTower('firewall', 10, 5, 2, true);
      sim.upgradeTower(fwEast.id, 'lv2', true);
      fwEast.hp = Math.round(fwEast.maxHp * 0.78);

      const hpEast = sim.deployTower('honeypot', 10, 3, 2, true);
      hpEast.hp = Math.round(hpEast.maxHp * 0.85);

      const ic1 = sim.deployTower('interceptor', 9, 3, 1, true); // East
      sim.upgradeTower(ic1.id, 'A', true);

      const ic2 = sim.deployTower('interceptor', 11, 3, 2, true); // South
      sim.upgradeTower(ic2.id, 'B', true);

      const sb = sim.deployTower('sandbox', 9, 6, 2, true);
      sim.upgradeTower(sb.id, 'lv2', true);

      sim.deployTower('repair', 11, 7, 2, true);

      // Thin West Office firewall already bruised
      const fwWest = sim.deployTower('firewall', 4, 6, 2, true);
      fwWest.hp = Math.round(fwWest.maxHp * 0.56);

      const icWest = sim.deployTower('interceptor', 5, 3, 3, true); // West
      icWest.hp = Math.round(icWest.maxHp * 0.75);

      // Initial active enemies across Office Subnet (about to U-turn!) and Business Subnet
      sim.spawnEnemy('worm', 'A', { x: 4, z: 3.1 });
      sim.spawnEnemy('worm', 'A', { x: 4, z: 2.4 });
      sim.spawnEnemy('trojan', 'A', { x: 4, z: 1.6 });
      sim.spawnEnemy('ransom', 'A', { x: 4, z: 0.7 });

      sim.spawnEnemy('worm', 'B', { x: 10, z: 4.4 });
      sim.spawnEnemy('trojan', 'B', { x: 10, z: 3.6 });
      sim.spawnEnemy('packer', 'B', { x: 10, z: 2.3 });
      sim.spawnEnemy('ransom', 'B', { x: 10, z: 1.4 });
      sim.spawnEnemy('flood', 'B', { x: 10, z: 0.6 });

      // Ongoing balanced spawn waves during the 19s demo
      const schedule = [
        { time: 1.4, entry: 'A', type: 'worm' },
        { time: 2.4, entry: 'A', type: 'trojan' },
        { time: 3.3, entry: 'A', type: 'worm' },
        { time: 4.5, entry: 'B', type: 'worm' },
        { time: 5.4, entry: 'A', type: 'flood' },
        { time: 6.2, entry: 'B', type: 'ransom' },
        { time: 7.4, entry: 'A', type: 'trojan' },
        { time: 8.6, entry: 'B', type: 'packer' },
        { time: 9.8, entry: 'A', type: 'worm' },
        { time: 10.8, entry: 'A', type: 'ransom' },
        { time: 11.8, entry: 'B', type: 'flood' },
        { time: 12.8, entry: 'A', type: 'trojan' },
        { time: 14.0, entry: 'B', type: 'rogueap' },
        { time: 15.0, entry: 'A', type: 'worm' },
      ];
      sim.spawnQueue = schedule.sort((a, b) => a.time - b.time);
    },
    cameraTrack: [
      { t: 0.0, target: [7.0, 0, 5.85], azimuth: 0.0, polar: 0.72, distance: 18.4 },
      { t: 2.4, target: [7.0, 0, 5.3], azimuth: 0.06, polar: 0.70, distance: 16.8 },
      { t: 5.5, target: [5.4, 0, 3.6], azimuth: -0.18, polar: 0.64, distance: 11.4 },
      { t: 9.2, target: [5.6, 0, 3.3], azimuth: -0.14, polar: 0.63, distance: 11.2 },
      { t: 13.0, target: [8.8, 0, 4.2], azimuth: 0.14, polar: 0.65, distance: 11.6 },
      { t: 19.0, target: [8.4, 0, 4.8], azimuth: 0.22, polar: 0.68, distance: 13.0 },
    ],
    subtitles: [
      { start: 0.2, end: 4.3, text: '【分段内网 · 分段取舍】双入口并发入侵，办公网段防线单薄，拟隔离西边界节点重构流量。' },
      { start: 4.4, end: 8.4, text: '拖动网闸至西边界节点 N1 —— 金色路由预览显示入口 A 将折向 DMZ 互联与 B 汇流。' },
      { start: 8.5, end: 13.4, text: '隔离确认！办公网段敌军就地掉头，经 DMZ 互联涌入东侧主力交叉火力网。' },
      { start: 13.5, end: 18.8, text: '沙箱揭露伪装木马、蜜罐分担勒索火力，东侧前排与节点网闸在拉锯中稳住局势。' },
    ],
    actions: [
      { t: 2.3, kind: 'cursor_move_ui', selector: '[data-tower-card="airgap"]', dur: 1.5 },
      { t: 3.9, kind: 'drag_tower_start', towerType: 'airgap' },
      { t: 4.0, kind: 'cursor_move_tile', x: 4, z: 4, dur: 1.7 },
      { t: 5.7, kind: 'hover_preview_tile', x: 4, z: 4 },
      // Hold preview ~2.8s so viewer clearly reads the golden DMZ reroute!
      { t: 8.5, kind: 'drop_tower_confirm', towerType: 'airgap', x: 4, z: 4 },
      { t: 9.4, kind: 'cursor_park', nx: 0.68, ny: 0.42, dur: 1.2 },
    ],
  },

  {
    id: 'demo-2',
    title: '旁路直通',
    mapId: 'backbone',
    duration: 20.0,
    seed: 720202,
    description: '骨干流域洪峰：洪泛团冲垮汇聚节点网闸，C、B 路线改回数据中心 Y，同时在入口 A 链路投下协议降级。',
    setup(sim) {
      sim.waveIndex = 7; // Wave 8 Surge!
      sim.waveActive = true;
      sim.compute = 240;
      sim.intel = 85;
      sim.coreHp = 20;

      // Crucial: Air-Gap on N2 (9,3) already battle-damaged so Flood Swarms visibly hammer it and breach on cue at t=5.0s!
      const ag = sim.deployTower('airgap', 9, 3, 2, true);
      ag.hp = 430;

      // West & Mid-West defenses guarding Data Center X
      const fwMid = sim.deployTower('firewall', 4, 6, 2, true);
      sim.upgradeTower(fwMid.id, 'lv2', true);
      fwMid.hp = Math.round(fwMid.maxHp * 0.72);

      const hpWest = sim.deployTower('honeypot', 1, 6, 2, true);
      hpWest.hp = Math.round(hpWest.maxHp * 0.8);

      const icWest = sim.deployTower('interceptor', 2, 6, 3, true); // West covering A's West Tunnel
      sim.upgradeTower(icWest.id, 'B', true);

      const icMid = sim.deployTower('interceptor', 5, 6, 3, true); // West covering Mid-West Tunnel
      sim.upgradeTower(icMid.id, 'A', true);

      sim.deployTower('sandbox', 3, 7, 2, true);

      // South Central Legacy Line defense guarding Data Center Y
      const fwEast = sim.deployTower('firewall', 9, 7, 2, true);
      fwEast.hp = Math.round(fwEast.maxHp * 0.82);

      const icEast = sim.deployTower('interceptor', 10, 6, 3, true); // West covering Legacy Line
      sim.upgradeTower(icEast.id, 'A', true);

      sim.deployTower('repair', 7, 7, 2, true);

      // Flood Swarms actively battering N2 (9,3) from (9,2) & (8,2)
      const f1 = sim.spawnEnemy('flood', 'C', { x: 9, z: 2.0 });
      f1.ramTarget = { x: 9, z: 3 };
      f1.attackCooldown = 0.6;
      const f2 = sim.spawnEnemy('flood', 'B', { x: 9.7, z: 2.0 });
      f2.ramTarget = { x: 9, z: 3 };
      f2.attackCooldown = 1.2;

      // Surge wave across all 3 entries!
      sim.spawnEnemy('trojan', 'A', { x: 1, z: 2.4 });
      sim.spawnEnemy('worm', 'A', { x: 1, z: 3.5 });
      sim.spawnEnemy('ransom', 'A', { x: 1, z: 1.2 });

      sim.spawnEnemy('packer', 'C', { x: 6.5, z: 2.0 });
      sim.spawnEnemy('worm', 'C', { x: 5.2, z: 2.0 });
      sim.spawnEnemy('trojan', 'C', { x: 8.0, z: 1.2 });

      sim.spawnEnemy('ransom', 'B', { x: 10.6, z: 2.0 });
      sim.spawnEnemy('worm', 'B', { x: 11.0, z: 1.0 });
      sim.spawnEnemy('rogueap', 'B', { x: 11.0, z: 1.4 });

      sim.spawnQueue = [
        { time: 1.6, entry: 'A', type: 'trojan' },
        { time: 2.6, entry: 'C', type: 'worm' },
        { time: 3.2, entry: 'B', type: 'packer' },
        { time: 4.5, entry: 'A', type: 'worm' },
        { time: 5.4, entry: 'A', type: 'trojan' },
        { time: 6.2, entry: 'C', type: 'flood' },
        { time: 7.0, entry: 'B', type: 'trojan' },
        { time: 8.2, entry: 'A', type: 'ransom' },
        { time: 9.2, entry: 'A', type: 'trojan' },
        { time: 10.4, entry: 'C', type: 'ransom' },
        { time: 11.4, entry: 'B', type: 'worm' },
        { time: 12.2, entry: 'A', type: 'flood' },
        { time: 13.4, entry: 'C', type: 'rogueap' },
        { time: 14.5, entry: 'B', type: 'packer' },
      ].sort((a, b) => a.time - b.time);
    },
    cameraTrack: [
      { t: 0.0, target: [7.5, 0, 5.85], azimuth: 0.0, polar: 0.73, distance: 19.2 },
      { t: 2.2, target: [7.6, 0, 4.6], azimuth: 0.08, polar: 0.68, distance: 15.2 },
      { t: 4.6, target: [8.8, 0, 3.6], azimuth: 0.16, polar: 0.62, distance: 10.8 },
      { t: 7.6, target: [8.2, 0, 4.8], azimuth: 0.08, polar: 0.65, distance: 12.2 },
      { t: 10.8, target: [2.6, 0, 4.8], azimuth: -0.22, polar: 0.63, distance: 11.0 },
      { t: 15.0, target: [3.2, 0, 5.2], azimuth: -0.15, polar: 0.66, distance: 12.5 },
      { t: 20.0, target: [6.4, 0, 5.4], azimuth: 0.04, polar: 0.70, distance: 15.5 },
    ],
    subtitles: [
      { start: 0.2, end: 4.6, text: '【骨干流域 · 旁路直通】三线洪峰冲击公网洪流，汇聚节点 N2 隔离网闸正遭洪泛团猛烈撞击。' },
      { start: 4.7, end: 9.0, text: 'N2 网闸被冲垮！节点恢复旁路直通，C、B 路由瞬间切回旧专线并直扑数据中心 Y。' },
      { start: 9.1, end: 13.4, text: '入口 A 同步向西专线增压 —— 选取「协议降级」预览西隧道降级区，截断木马伪装。' },
      { start: 13.5, end: 19.8, text: '协议降级生效：西路木马显形减速遭拦截器点杀，东西双核在跨河混战中形成拉锯态势。' },
    ],
    actions: [
      // Guarantee clean dramatic breach of N2 Air-Gap at t=5.0s by the Flood Swarm
      { t: 5.0, kind: 'force_breach_node', x: 9, z: 3 },
      { t: 8.6, kind: 'cursor_move_ui', selector: '[data-item-card="downgrade"]', dur: 1.4 },
      { t: 10.1, kind: 'select_item', itemId: 'downgrade' },
      { t: 10.3, kind: 'cursor_move_tile', x: 1, z: 5, dur: 1.5 },
      { t: 11.8, kind: 'hover_item_tile', itemId: 'downgrade', x: 1, z: 5 },
      { t: 13.3, kind: 'use_item_confirm', itemId: 'downgrade', x: 1, z: 5 },
      { t: 14.2, kind: 'cursor_park', nx: 0.36, ny: 0.42, dur: 1.2 },
    ],
  },

  {
    id: 'demo-3',
    title: '蛰影现身',
    mapId: 'airgap',
    duration: 20.0,
    seed: 720303,
    description: '气隙深层第 16 波：蛰影锁死前方运维环触发全局路由重收敛，玩家选中修复进程释放「冗余切换」化解加密危机。',
    setup(sim) {
      sim.waveIndex = 15; // Wave 16 Boss!
      sim.waveActive = true;
      sim.compute = 260;
      sim.intel = 90;
      sim.coreHp = 19;

      // East Operations Ring Hub (Main Hero Focus)
      const fwEast = sim.deployTower('firewall', 11, 7, 2, true);
      sim.upgradeTower(fwEast.id, 'lv2', true);
      fwEast.hp = Math.round(fwEast.maxHp * 0.56);

      const hpEast = sim.deployTower('honeypot', 11, 6, 2, true);
      sim.upgradeTower(hpEast.id, 'A', true);
      hpEast.hp = Math.round(hpEast.maxHp * 0.65);

      const icEast = sim.deployTower('interceptor', 10, 6, 1, true); // East
      sim.upgradeTower(icEast.id, 'A', true);
      icEast.hp = Math.round(icEast.maxHp * 0.68);

      const sbEast = sim.deployTower('sandbox', 12, 4, 2, true);
      sim.upgradeTower(sbEast.id, 'lv2', true);

      const rpEast = sim.deployTower('repair', 10, 7, 2, true);
      sim.upgradeTower(rpEast.id, 'lv2', true);

      // West Operations Ring Hub
      const fwWest = sim.deployTower('firewall', 3, 6, 2, true);
      sim.upgradeTower(fwWest.id, 'lv2', true);
      fwWest.hp = Math.round(fwWest.maxHp * 0.72);

      const icWest = sim.deployTower('interceptor', 4, 6, 3, true); // West
      sim.upgradeTower(icWest.id, 'B', true);

      sim.deployTower('sandbox', 2, 4, 2, true);

      // Boss 蛰影 entering East Operations Ring in Phase 2 (just above Phase 3 threshold!)
      const shadow = sim.spawnEnemy('boss_shadow', 'C', { x: 11, z: 2.3 }, {
        phase: 2,
        revealed: true,
        currentHp: Math.round(3750 * 0.44),
        abilityCooldown: 99, // Triggered cleanly by demo event at t=4.8s
        secondaryCooldown: 4.5,
      });
      shadow.armor = 26;

      // Escorts across East & West corridors
      sim.spawnEnemy('ransom', 'C', { x: 11, z: 3.5 });
      sim.spawnEnemy('packer', 'C', { x: 11, z: 1.5 });
      sim.spawnEnemy('trojan', 'C', { x: 11, z: 4.3 });
      sim.spawnEnemy('rogueap', 'C', { x: 11, z: 0.8 });

      sim.spawnEnemy('flood', 'A', { x: 3, z: 3.2 });
      sim.spawnEnemy('worm', 'A', { x: 3, z: 4.2 });
      sim.spawnEnemy('ransom', 'B', { x: 6, z: 2.0 });
      sim.spawnEnemy('trojan', 'B', { x: 4.4, z: 2.0 });

      sim.spawnQueue = [
        { time: 1.8, entry: 'C', type: 'trojan' },
        { time: 2.8, entry: 'A', type: 'worm' },
        { time: 3.6, entry: 'B', type: 'packer' },
        { time: 5.5, entry: 'C', type: 'ransom' },
        { time: 6.5, entry: 'A', type: 'trojan' },
        { time: 7.5, entry: 'C', type: 'worm' },
        { time: 8.8, entry: 'B', type: 'rogueap' },
        { time: 10.0, entry: 'A', type: 'flood' },
        { time: 11.4, entry: 'C', type: 'packer' },
        { time: 12.8, entry: 'B', type: 'worm' },
        { time: 14.2, entry: 'C', type: 'trojan' },
      ].sort((a, b) => a.time - b.time);
    },
    cameraTrack: [
      { t: 0.0, target: [7.0, 0, 5.85], azimuth: 0.0, polar: 0.72, distance: 18.6 },
      { t: 2.2, target: [8.4, 0, 4.6], azimuth: 0.14, polar: 0.66, distance: 14.2 },
      { t: 4.8, target: [10.8, 0, 4.5], azimuth: 0.25, polar: 0.60, distance: 10.6 },
      { t: 8.2, target: [10.5, 0, 5.6], azimuth: 0.20, polar: 0.62, distance: 11.2 },
      { t: 11.5, target: [10.4, 0, 6.4], azimuth: 0.16, polar: 0.61, distance: 10.2 },
      { t: 15.2, target: [9.8, 0, 5.8], azimuth: 0.12, polar: 0.65, distance: 11.8 },
      { t: 20.0, target: [7.4, 0, 5.2], azimuth: -0.04, polar: 0.70, distance: 15.4 },
    ],
    subtitles: [
      { start: 0.2, end: 4.6, text: '【气隙深层 · 第 16 波】主脑“蛰影”逼近东运维环，两侧核心防线陷入高压交火。' },
      { start: 4.7, end: 8.8, text: '高危预警：蛰影转入破坏阶段并锁死前方运维环！全局路由收敛，流向切入西通道与老工控总线。' },
      { start: 8.9, end: 13.6, text: '勒索者加密东侧拦截器、前排防火墙濒危 —— 选中修复进程准备触发「冗余切换」。' },
      { start: 13.7, end: 19.8, text: '冗余切换展开！加密瞬间清除、全阵护盾覆能，双活核心稳住反攻节奏。' },
    ],
    actions: [
      // Trigger Boss Shadow Phase 3 & East Operations Ring lockdown cleanly at t=4.8s
      { t: 4.8, kind: 'trigger_shadow_lock', tiles: [{ x: 11, z: 4 }, { x: 11, z: 5 }] },
      // Ensure visible dramatic encryption on East Interceptor at t=8.8s if Ransomware hasn't locked it yet
      { t: 8.8, kind: 'ensure_demo3_crisis', towerX: 10, towerZ: 6, fwX: 11, fwZ: 7 },
      // Human-speed cursor selects Repair Daemon at (10,7)
      { t: 10.3, kind: 'cursor_move_tile', x: 10, z: 7, dur: 1.5 },
      { t: 11.9, kind: 'select_tower_tile', x: 10, z: 7 },
      // Cursor glides to the Failover Skill button in the Inspector Drawer and triggers it!
      { t: 12.2, kind: 'cursor_move_ui', selector: '[data-skill-btn="failover"]', dur: 1.4 },
      { t: 13.7, kind: 'click_skill_btn' },
      { t: 14.6, kind: 'cursor_park', nx: 0.56, ny: 0.48, dur: 1.2 },
    ],
  },
];

export function getDemoConfig(runId) {
  return DEMO_CONFIGS.find((d) => d.id === runId) || DEMO_CONFIGS[0];
}
