// 三段实战演示编排（总时长 58 秒 <= 60 秒）
// 直接运行在 GameSimulation 之上，驱动真实操作（虚拟光标移动/拖拽/悬停预览/确认/技能/道具）、镜头追踪与实时字幕。

export const DEMO_CONFIGS = [
  {
    id: 'demo-1',
    title: '分段取舍',
    mapId: 'intranet',
    duration: 18,
    summary: '分段内网第 6 波：拖放网闸隔离西边界节点，预览并确认 A 路折向 DMZ 与 B 汇流。',
  },
  {
    id: 'demo-2',
    title: '旁路直通',
    mapId: 'backbone',
    duration: 20,
    summary: '骨干流域洪峰：洪泛团冲垮汇聚节点网闸恢复直通，同时在 A 路投下协议降级。',
  },
  {
    id: 'demo-3',
    title: '蛰影现身',
    mapId: 'airgap',
    duration: 20,
    summary: '气隙深层第 16 波：蛰影锁死前方运维环触发重新收敛，修复进程释放冗余切换破除加密。',
  },
];

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class DemoDirector {
  constructor() {
    this.active = false;
    this.runId = null;
    this.config = null;
    this.time = 0;
    this.stepIndex = 0;
    this.subtitle = '';
    this.cursor = {
      visible: false,
      normX: 0.5,
      normY: 0.5,
      worldTarget: null, // 若指定 {x,z}，由渲染层投影到真实屏幕坐标
      domTargetId: null, // 若指定 UI 元素 ID，则飞向对应按钮/卡片
      draggingType: null, // 'tower:gatekeeper' | 'item:downgrade' | null
      clicking: false,
      label: '',
    };
    this.cameraCue = null; // { target: [x,y,z], yaw, pitch, dist }
    this.executedSteps = new Set();
  }

  begin(sim, runId) {
    const cfg = DEMO_CONFIGS.find((d) => d.id === runId) || DEMO_CONFIGS[0];
    this.active = true;
    this.runId = cfg.id;
    this.config = cfg;
    this.time = 0;
    this.stepIndex = 0;
    this.executedSteps.clear();
    this.subtitle = '';
    this.cursor = {
      visible: true,
      normX: 0.5,
      normY: 0.5,
      worldTarget: null,
      domTargetId: null,
      draggingType: null,
      clicking: false,
      label: '',
    };

    if (cfg.id === 'demo-1') this.setupDemo1(sim);
    else if (cfg.id === 'demo-2') this.setupDemo2(sim);
    else this.setupDemo3(sim);

    this.update(sim, 0);
    return cfg;
  }

  end(sim) {
    this.active = false;
    this.runId = null;
    this.config = null;
    this.subtitle = '';
    this.cursor.visible = false;
    this.cursor.draggingType = null;
    this.cameraCue = null;
    if (sim) sim.isDemo = false;
  }

  setupDemo1(sim) {
    sim.loadMap('intranet', 0x1072a1);
    sim.isDemo = true;
    sim.waveIndex = 6;
    sim.waveState = 'active';
    sim.compute = 185;
    sim.intel = 75;
    sim.integrity = 18;
    sim.spawnQueue = [];

    // 布置符合第 6 波的中段防线（全部位于合法平台/链路，注意不封死 N1）
    sim.placeTower('interceptor', 5, 3, 'W', true);
    sim.placeTower('sandbox', 6, 3, 'S', true);
    const dmzInt = sim.placeTower('interceptor', 9, 3, 'S', true).tower;
    sim.upgradeTower(dmzInt.id, 'B');
    sim.placeTower('firewall', 8, 6, 'N', true);
    sim.placeTower('repair', 9, 6, 'W', true);
    sim.placeTower('interceptor', 6, 8, 'N', true);

    // 调整资源回落至合理演示状态
    sim.compute = 155;
    sim.intel = 65;

    // 布置已行进至办公网段且即将进入 N1 的 A 路敌军，与 DMZ 侧 B 路敌军
    const preA = [
      { type: 'worm', x: 3.0, z: 3.3, pathIdx: 5 },
      { type: 'trojan', x: 3.0, z: 2.6, pathIdx: 4 },
      { type: 'worm', x: 2.4, z: 2.0, pathIdx: 3 },
      { type: 'packer', x: 1.6, z: 2.0, pathIdx: 2 },
    ];
    for (const p of preA) {
      const e = sim.spawnEnemy(p.type, 'A', { x: p.x, z: p.z });
      e.pathIdx = Math.min(p.pathIdx, e.path.length - 1);
    }
    const preB = [
      { type: 'worm', x: 10.2, z: 2.0, pathIdx: 6 },
      { type: 'ransom', x: 11.4, z: 2.0, pathIdx: 5 },
      { type: 'trojan', x: 12.2, z: 1.4, pathIdx: 3 },
    ];
    for (const p of preB) {
      const e = sim.spawnEnemy(p.type, 'B', { x: p.x, z: p.z });
      e.pathIdx = Math.min(p.pathIdx, e.path.length - 1);
    }

    // 后续增援波次保证战况有来有回
    sim.spawnQueue = [
      { delay: 1.5, entry: 'A', type: 'worm' },
      { delay: 2.6, entry: 'A', type: 'worm' },
      { delay: 3.2, entry: 'B', type: 'flood' },
      { delay: 4.5, entry: 'A', type: 'trojan' },
      { delay: 5.8, entry: 'B', type: 'ransom' },
      { delay: 7.0, entry: 'A', type: 'worm' },
      { delay: 8.5, entry: 'B', type: 'packer' },
      { delay: 10.0, entry: 'A', type: 'ransom' },
    ];
  }

  setupDemo2(sim) {
    sim.loadMap('backbone', 0x2072b2);
    sim.isDemo = true;
    sim.waveIndex = 9;
    sim.waveState = 'active';
    sim.compute = 220;
    sim.intel = 90;
    sim.integrity = 17;
    sim.spawnQueue = [];

    // 东南汇聚节点 N2(13,6) 预先已有受损网闸，因此 B/C 此时正改走中枢隧道！
    const gk = sim.placeTower('gatekeeper', 13, 6, 'S', true).tower;
    gk.hp = 140; // 受损残血，即将被洪泛团冲垮

    // 西侧、中路与 Y 中心前防线（全部落在合法平台或链路）
    sim.placeTower('firewall', 3, 5, 'N', true);
    sim.placeTower('interceptor', 4, 3, 'W', true);
    sim.placeTower('sandbox', 6, 5, 'E', true);
    const cInt = sim.placeTower('interceptor', 9, 5, 'N', true).tower;
    sim.upgradeTower(cInt.id, 'A');
    sim.placeTower('honeypot', 13, 7, 'N', true);
    sim.placeTower('firewall', 14, 8, 'N', true);
    sim.placeTower('interceptor', 11, 6, 'E', true);
    sim.placeTower('repair', 11, 8, 'E', true);

    sim.compute = 165;
    sim.intel = 75;

    // 洪泛团正在旧专线北侧向 N2(13,6) 逼近冲锋
    const flood1 = sim.spawnEnemy('flood', 'C', { x: 13.0, z: 4.5 });
    flood1.bashedNodeKey = '13,6';
    flood1.path = [{ x: 13, z: 4 }, { x: 13, z: 5 }];
    flood1.pathIdx = 1;
    flood1.hp = Math.round(flood1.hp * 0.9);

    const flood2 = sim.spawnEnemy('flood', 'C', { x: 13.0, z: 3.7 });
    flood2.bashedNodeKey = '13,6';
    flood2.path = [{ x: 13, z: 4 }, { x: 13, z: 5 }];
    flood2.pathIdx = 0;

    // B、C 的其他敌军此时正在北干道朝中枢隧道推进（旁路直通后会立刻掉头回到旧专线！）
    const b1 = sim.spawnEnemy('worm', 'B', { x: 10.6, z: 2.0 });
    b1.pathIdx = 5;
    const b2 = sim.spawnEnemy('packer', 'B', { x: 11.8, z: 2.0 });
    b2.pathIdx = 4;
    const c1 = sim.spawnEnemy('trojan', 'C', { x: 12.6, z: 2.0 });
    c1.pathIdx = 4;

    // A 路快速压上西隧道
    const a1 = sim.spawnEnemy('worm', 'A', { x: 3.0, z: 2.3 });
    a1.pathIdx = 3;
    const a2 = sim.spawnEnemy('trojan', 'A', { x: 3.0, z: 1.5 });
    a2.pathIdx = 2;
    const a3 = sim.spawnEnemy('ransom', 'A', { x: 2.1, z: 1.0 });
    a3.pathIdx = 1;

    sim.spawnQueue = [
      { delay: 1.4, entry: 'A', type: 'worm' },
      { delay: 2.2, entry: 'C', type: 'worm' },
      { delay: 3.2, entry: 'B', type: 'flood' },
      { delay: 4.4, entry: 'A', type: 'trojan' },
      { delay: 5.5, entry: 'B', type: 'ransom' },
      { delay: 6.8, entry: 'C', type: 'packer' },
      { delay: 8.0, entry: 'A', type: 'flood' },
      { delay: 9.5, entry: 'B', type: 'worm' },
    ];
  }

  setupDemo3(sim) {
    sim.loadMap('airgap', 0x3072c3);
    sim.isDemo = true;
    sim.waveIndex = 16;
    sim.waveState = 'active';
    sim.compute = 260;
    sim.intel = 95;
    sim.integrity = 16;
    sim.spawnQueue = [];

    // 西环与南交汇防线（全部位于合法平台/链路/节点）
    const fwWest = sim.placeTower('firewall', 3, 8, 'N', true).tower;
    sim.upgradeTower(fwWest.id);
    fwWest.hp = 560;
    fwWest.encryptedTimer = 2.0;

    const sb = sim.placeTower('sandbox', 6, 7, 'W', true).tower;
    sim.upgradeTower(sb.id);

    const iWest = sim.placeTower('interceptor', 5, 3, 'W', true).tower;
    sim.upgradeTower(iWest.id, 'A');

    const iSouth = sim.placeTower('interceptor', 5, 9, 'W', true).tower;
    iSouth.encryptedTimer = 6.5;

    // 修复进程部署于核心外沿平台 (4,7)，覆盖 fwWest(3,8)、iSouth(5,9) 与 sb(6,7)
    sim.placeTower('repair', 4, 7, 'S', true);
    sim.placeTower('gatekeeper', 13, 7, 'N', true);
    sim.placeTower('interceptor', 12, 7, 'E', true);

    sim.compute = 140;
    sim.intel = 55;

    // 蛰影 Boss 在西运维环 (3,4) 刚入提权二阶段末端（血量 ~38%，即将跌破 35% 触发三阶段破坏！）
    const boss = sim.spawnEnemy('boss_lurk', 'A', { x: 3.0, z: 4.1 });
    boss.bossPhase = 2;
    boss.cloaked = false;
    boss.revealed = true;
    boss.armorReduction = 0.25;
    boss.hp = Math.round(boss.maxHp * 0.38);
    boss.pathIdx = 5;

    // 护卫与东线攻势
    const p1 = sim.spawnEnemy('packer', 'A', { x: 3.0, z: 3.2 });
    p1.pathIdx = 4;
    const r1 = sim.spawnEnemy('ransom', 'C', { x: 4.2, z: 2.0 });
    r1.pathIdx = 3;
    const w1 = sim.spawnEnemy('worm', 'C', { x: 5.5, z: 2.0 });
    w1.pathIdx = 2;
    const f1 = sim.spawnEnemy('flood', 'B', { x: 13.0, z: 5.2 });
    f1.pathIdx = 6;
    const r2 = sim.spawnEnemy('ransom', 'B', { x: 13.0, z: 3.4 });
    r2.pathIdx = 4;

    sim.spawnQueue = [
      { delay: 2.0, entry: 'C', type: 'trojan' },
      { delay: 3.4, entry: 'A', type: 'worm' },
      { delay: 4.8, entry: 'B', type: 'ransom' },
      { delay: 6.5, entry: 'C', type: 'packer' },
      { delay: 8.2, entry: 'A', type: 'flood' },
    ];
  }

  update(sim, dt) {
    if (!this.active) return;
    this.time += dt;

    if (this.runId === 'demo-1') this.updateDemo1(sim, this.time);
    else if (this.runId === 'demo-2') this.updateDemo2(sim, this.time);
    else if (this.runId === 'demo-3') this.updateDemo3(sim, this.time);
  }

  updateDemo1(sim, t) {
    // 镜头轨迹：全景 -> 西边界与 DMZ 交汇 -> DMZ 主战场
    if (t < 2.2) {
      this.cameraCue = { target: [8.0, 0, 5.0], yaw: 0.42, pitch: 0.92, dist: 16.5 };
      this.subtitle = '【实战演示 1/3 · 分段取舍】第 6 波：入口 A 蠕虫与木马正经西边界节点 N1 直扑办公网段';
    } else if (t < 5.6) {
      const k = smoothstep((t - 2.2) / 2.2);
      this.cameraCue = {
        target: [lerp(8.0, 5.8, k), 0, lerp(5.0, 4.3, k)],
        yaw: lerp(0.42, 0.30, k),
        pitch: lerp(0.92, 0.85, k),
        dist: lerp(16.5, 11.8, k),
      };
    } else {
      const k = smoothstep((t - 5.6) / 3.0);
      this.cameraCue = {
        target: [lerp(5.8, 7.8, k), 0, lerp(4.3, 4.6, k)],
        yaw: lerp(0.30, 0.48, k),
        pitch: 0.82,
        dist: lerp(11.8, 11.0, k),
      };
    }

    // 虚拟光标与实时交互预览状态
    this.cursor.clicking = false;
    this.cursor.fromSpec = null;
    this.cursor.toSpec = null;
    this.cursor.lerpT = 1;
    this.demoInteraction = { hoverX: null, hoverZ: null, activeTool: null, hoverPreview: null, selectedTowerId: null };

    if (t < 1.8) {
      this.cursor.visible = true;
      this.cursor.domTargetId = null;
      this.cursor.worldTarget = { x: 8, z: 5 };
      this.cursor.draggingType = null;
      this.cursor.label = '';
    } else if (t < 2.9) {
      this.cursor.fromSpec = { world: { x: 8, z: 5 } };
      this.cursor.toSpec = { domId: 'card-tower-gatekeeper' };
      this.cursor.lerpT = (t - 1.8) / 0.9;
      this.cursor.draggingType = null;
      this.cursor.label = '选取「网闸」';
    } else if (t < 5.3) {
      const moveK = Math.min(1, (t - 2.9) / 0.9);
      this.cursor.fromSpec = { domId: 'card-tower-gatekeeper' };
      this.cursor.toSpec = { world: { x: 3, z: 5 } };
      this.cursor.lerpT = moveK;
      this.cursor.draggingType = 'tower:gatekeeper';
      this.cursor.label = '预览改道：A 折向 DMZ';
      if (moveK > 0.7) {
        this.demoInteraction.activeTool = 'tower:gatekeeper';
        this.demoInteraction.hoverX = 3;
        this.demoInteraction.hoverZ = 5;
        this.demoInteraction.hoverPreview = sim.previewTowerPlacement('gatekeeper', 3, 5);
      }
      this.subtitle = '拖曳网闸悬停西边界节点 N1：预览线显示 A 路将改走 DMZ 互联与 B 路汇流';
    } else {
      if (!this.executedSteps.has('d1_place')) {
        this.executedSteps.add('d1_place');
        sim.placeTower('gatekeeper', 3, 5, 'S');
      }
      this.cursor.clicking = t < 5.65;
      this.cursor.fromSpec = { world: { x: 3, z: 5 } };
      this.cursor.toSpec = { world: { x: 7.5, z: 4.5 } };
      this.cursor.lerpT = Math.min(1, (t - 5.3) / 1.5);
      this.cursor.draggingType = null;
      this.cursor.label = '';
      if (t < 9.5) {
        this.subtitle = '节点隔离生效！办公网段已入场敌军就地平滑转向，沿 DMZ 互联重新汇流';
      } else {
        this.subtitle = 'DMZ 沙箱与拦截器集中杀伤汇流敌群，同时守方防线承受加密与耐久消耗';
      }
    }
  }

  updateDemo2(sim, t) {
    if (t < 2.2) {
      this.cameraCue = { target: [8.0, 0, 5.0], yaw: 0.44, pitch: 0.92, dist: 16.5 };
      this.subtitle = '【实战演示 2/3 · 旁路直通】骨干流域洪峰：汇聚节点网闸将 C、B 逼向中路隧道';
    } else if (t < 6.4) {
      const k = smoothstep((t - 2.2) / 1.8);
      this.cameraCue = {
        target: [lerp(8.0, 12.2, k), 0, lerp(5.0, 5.6, k)],
        yaw: lerp(0.44, 0.56, k),
        pitch: lerp(0.92, 0.80, k),
        dist: lerp(16.5, 10.6, k),
      };
    } else if (t < 13.0) {
      const k = smoothstep((t - 6.4) / 2.2);
      this.cameraCue = {
        target: [lerp(12.2, 4.2, k), 0, lerp(5.6, 5.2, k)],
        yaw: lerp(0.56, 0.25, k),
        pitch: 0.82,
        dist: lerp(10.6, 11.0, k),
      };
    } else {
      const k = smoothstep((t - 13.0) / 3.0);
      this.cameraCue = {
        target: [lerp(4.2, 9.5, k), 0, lerp(5.2, 6.2, k)],
        yaw: lerp(0.25, 0.42, k),
        pitch: 0.86,
        dist: lerp(11.0, 13.2, k),
      };
    }

    if (t >= 4.6 && !this.executedSteps.has('d2_ensure_break')) {
      this.executedSteps.add('d2_ensure_break');
      const ns = sim.nodeStates.get('13,6');
      if (ns && ns.isolatedBy === 'tower') {
        const nt = sim.getTowerById(ns.towerId);
        if (nt) sim.damageTower(nt, 999, null, false, 0);
      }
    }

    this.cursor.clicking = false;
    this.cursor.fromSpec = null;
    this.cursor.toSpec = null;
    this.cursor.lerpT = 1;
    this.demoInteraction = { hoverX: null, hoverZ: null, activeTool: null, hoverPreview: null, selectedTowerId: null };

    if (t < 6.0) {
      this.cursor.domTargetId = null;
      this.cursor.worldTarget = { x: 13, z: 6 };
      this.cursor.draggingType = null;
      this.cursor.label = '';
      if (t >= 4.4) {
        this.subtitle = '洪泛团击毁汇聚节点网闸！旁路恢复直通，C 与 B 立即改回旧专线直扑数据中心 Y';
      }
    } else if (t < 7.2) {
      this.cursor.fromSpec = { world: { x: 13, z: 6 } };
      this.cursor.toSpec = { domId: 'card-item-downgrade' };
      this.cursor.lerpT = Math.min(1, (t - 6.0) / 0.9);
      this.cursor.draggingType = null;
      this.cursor.label = '选取「协议降级」';
      this.subtitle = '东线改道同时，A 路快攻部队逼近西侧通道，准备投放「协议降级」';
    } else if (t < 9.3) {
      const moveK = Math.min(1, (t - 7.2) / 0.9);
      this.cursor.fromSpec = { domId: 'card-item-downgrade' };
      this.cursor.toSpec = { world: { x: 3, z: 6 } };
      this.cursor.lerpT = moveK;
      this.cursor.draggingType = 'item:downgrade';
      this.cursor.label = '瞄准 A 路片区';
      if (moveK > 0.7) {
        this.demoInteraction.activeTool = 'item:downgrade';
        this.demoInteraction.hoverX = 3;
        this.demoInteraction.hoverZ = 6;
        this.demoInteraction.hoverPreview = sim.previewItemTarget('downgrade', 3, 6);
      }
      this.subtitle = '预览协议降级作用半径：将令地面单位减速并迫使伪装木马显形';
    } else {
      if (!this.executedSteps.has('d2_downgrade')) {
        this.executedSteps.add('d2_downgrade');
        sim.useItem('downgrade', 3, 6);
      }
      this.cursor.clicking = t < 9.65;
      this.cursor.fromSpec = { world: { x: 3, z: 6 } };
      this.cursor.toSpec = { world: { x: 8, z: 6 } };
      this.cursor.lerpT = Math.min(1, (t - 9.3) / 1.5);
      this.cursor.draggingType = null;
      this.cursor.label = '';
      if (t < 13.5) {
        this.subtitle = '协议降级生效！西路敌军大幅减速且木马显形，拦截器迅速点杀';
      } else {
        this.subtitle = '东西双线同时激战：蜜罐阻挡旧专线来敌，双活中心防线交替承压';
      }
    }
  }

  updateDemo3(sim, t) {
    if (t < 2.4) {
      this.cameraCue = { target: [8.0, 0, 5.0], yaw: 0.42, pitch: 0.92, dist: 16.5 };
      this.subtitle = '【实战演示 3/3 · 蛰影现身】气隙深层第 16 波：核心威胁「蛰影」沿西运维环压境';
    } else if (t < 8.5) {
      const k = smoothstep((t - 2.4) / 2.0);
      this.cameraCue = {
        target: [lerp(8.0, 4.5, k), 0, lerp(5.0, 6.0, k)],
        yaw: lerp(0.42, 0.28, k),
        pitch: lerp(0.92, 0.80, k),
        dist: lerp(16.5, 10.6, k),
      };
    } else {
      const k = smoothstep((t - 8.5) / 2.2);
      this.cameraCue = {
        target: [lerp(4.5, 5.8, k), 0, lerp(6.0, 7.2, k)],
        yaw: lerp(0.28, 0.36, k),
        pitch: 0.80,
        dist: lerp(10.6, 10.2, k),
      };
    }

    if (t >= 2.8 && !this.executedSteps.has('d3_boss_phase3')) {
      this.executedSteps.add('d3_boss_phase3');
      const boss = sim.enemies.find((e) => e.type === 'boss_lurk' && e.alive);
      if (boss && boss.bossPhase < 3) {
        boss.hp = Math.min(boss.hp, Math.round(boss.maxHp * 0.33));
        boss.bossPhase = 3;
        boss.armorReduction = 0.22;
        sim.spawnVfx('boss_phase', boss.x, 0.7, boss.z, 3.0, 0.95, '#ef4444');
        sim.spawnFloatingText(boss.x, 2.2, boss.z, '蛰影三阶段：破坏运维环!', '#ef4444');
        sim.bossWarnings.push({
          id: sim.nextEntityId++,
          kind: 'lockdown',
          x: 3,
          z: 6,
          timer: 2.0,
          maxTimer: 2.0,
          label: '运维环锁死预警',
          ownerId: boss.id,
        });
      }
    }

    if (t >= 6.2 && !this.executedSteps.has('d3_encrypt_check')) {
      this.executedSteps.add('d3_encrypt_check');
      const fw = sim.getTowerAt(3, 8);
      if (fw) fw.encryptedTimer = Math.max(fw.encryptedTimer, 5.5);
      const iS = sim.getTowerAt(5, 9);
      if (iS) iS.encryptedTimer = Math.max(iS.encryptedTimer, 5.5);
      const sb = sim.getTowerAt(6, 7);
      if (sb) sb.encryptedTimer = Math.max(sb.encryptedTimer, 5.5);
    }

    this.cursor.clicking = false;
    this.cursor.fromSpec = null;
    this.cursor.toSpec = null;
    this.cursor.lerpT = 1;
    const rep = sim.getTowerAt(4, 7);
    this.demoInteraction = {
      hoverX: null,
      hoverZ: null,
      activeTool: null,
      hoverPreview: null,
      selectedTowerId: t >= 7.8 && t < 13.0 && rep ? rep.id : null,
    };

    if (t < 6.4) {
      this.cursor.domTargetId = null;
      this.cursor.worldTarget = { x: 3, z: 6 };
      this.cursor.draggingType = null;
      this.cursor.label = '';
      if (t >= 2.8 && t < 4.9) {
        this.subtitle = '蛰影进入「破坏」阶段并预警锁死前方运维环段！';
      } else if (t >= 4.9) {
        this.subtitle = '运维环 (3,6) 被锁死截断！各入口及环上敌军绕过气隙重新收敛至替代通道';
      }
    } else if (t < 8.6) {
      this.cursor.fromSpec = { world: { x: 3, z: 6 } };
      this.cursor.toSpec = { world: { x: 4, z: 7 } };
      this.cursor.lerpT = Math.min(1, (t - 6.4) / 1.1);
      this.cursor.clicking = t >= 7.8 && t < 8.15;
      this.cursor.label = '选中「修复进程」';
      this.subtitle = '前排防火墙与拦截器遭勒索「加密」停机！点击选中平台上的修复进程';
    } else if (t < 10.6) {
      this.cursor.fromSpec = { world: { x: 4, z: 7 } };
      this.cursor.toSpec = { domId: 'btn-tower-skill' };
      this.cursor.lerpT = Math.min(1, (t - 8.6) / 1.0);
      this.cursor.label = '释放「冗余切换」';
      this.subtitle = '点击触发主动技能「冗余切换」：赋予防线护盾并全面解除加密！';
    } else {
      if (!this.executedSteps.has('d3_cast_failover')) {
        this.executedSteps.add('d3_cast_failover');
        if (rep) sim.activateTowerSkill(rep.id);
      }
      this.cursor.clicking = t < 10.95;
      this.cursor.fromSpec = { domId: 'btn-tower-skill' };
      this.cursor.toSpec = { world: { x: 4, z: 7 } };
      this.cursor.lerpT = Math.min(1, (t - 10.6) / 1.5);
      this.cursor.label = '';
      if (t < 15.0) {
        this.subtitle = '冗余切换护盾展开并解除全部加密！拦截器与沙箱火力瞬间全开反制蛰影';
      } else {
        this.subtitle = '护盾成功抵御核心冲锋，双核防线顶住蛰影最终阶段压力！';
      }
    }
  }
}
