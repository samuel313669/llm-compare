/**
 * Three choreographed live combat demonstrations running on the REAL GameEngine!
 * Total duration at 1x speed: 19s + 19s + 20s = 58s (<= 60s budget).
 * Fully deterministic for window.videoExport.
 */
import { projectPoint } from './gl/math.js';

export const DEMO_ORDER = ['demo-1', 'demo-2', 'demo-3'];

export const DEMO_DEFS = {
  'demo-1': {
    id: 'demo-1',
    title: '分段取舍',
    mapId: 'enterprise',
    duration: 19.0,
    seed: 0x101a202b,
    subtitle: '拖入网闸隔离西边界节点，预览并确认 A 折向 DMZ 汇流',
  },
  'demo-2': {
    id: 'demo-2',
    title: '旁路直通',
    mapId: 'backbone',
    duration: 19.0,
    seed: 0x202b303c,
    subtitle: '洪泛团冲垮汇聚网闸迫使 C/B 改回 Y，同步投放协议降级拖缓 A',
  },
  'demo-3': {
    id: 'demo-3',
    title: '蛰影现身',
    mapId: 'airgap',
    duration: 20.0,
    seed: 0x303c404d,
    subtitle: '蛰影锁死运维环段改道，修复进程释放「冗余切换」护盾解密',
  },
};

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function smooth(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function lerpCam(a, b, t) {
  const k = smooth(t);
  return {
    yaw: lerp(a.yaw, b.yaw, k),
    pitch: lerp(a.pitch, b.pitch, k),
    dist: lerp(a.dist, b.dist, k),
    target: [
      lerp(a.target[0], b.target[0], k),
      lerp(a.target[1], b.target[1], k),
      lerp(a.target[2], b.target[2], k),
    ],
  };
}

function projNorm(renderer, wx, wy, wz) {
  const p = projectPoint(wx, wy, wz, renderer.viewProj, renderer.width, renderer.height);
  if (!p) return { x: 0.5, y: 0.5 };
  return { x: p.x / Math.max(1, renderer.width), y: p.y / Math.max(1, renderer.height) };
}

function getCardNorm(selector, fallback) {
  const el = document.querySelector(selector);
  if (!el) return fallback;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return fallback;
  return {
    x: (r.left + r.width * 0.5) / Math.max(1, window.innerWidth),
    y: (r.top + r.height * 0.5) / Math.max(1, window.innerHeight),
  };
}

export class DemoController {
  constructor() {
    this.activeId = null;
    this.elapsed = 0;
    this.flags = new Set();
    this.subtitle = '';
    this.cursor = { visible: false, x: 0.5, y: 0.5, down: false, label: '' };
  }

  start(demoId, engine, renderer, hud) {
    const def = DEMO_DEFS[demoId];
    if (!def) throw new Error(`Unknown demo: ${demoId}`);
    this.activeId = demoId;
    this.elapsed = 0;
    this.flags.clear();
    this.subtitle = '';
    this.cursor = { visible: false, x: 0.5, y: 0.5, down: false, label: '' };

    engine.loadMap(def.mapId, def.seed);
    engine.waveIndex = def.mapId === 'airgap' ? 15 : (def.mapId === 'backbone' ? 9 : 6);
    engine.waveState = 'clearing';
    engine.waveTimer = 99;
    engine.paused = false;
    engine.speed = 1;

    renderer.resetCamera(engine.map);
    hud.clearSelection();

    if (demoId === 'demo-1') this.setupDemo1(engine);
    else if (demoId === 'demo-2') this.setupDemo2(engine);
    else if (demoId === 'demo-3') this.setupDemo3(engine);

    engine.rebuildRouting(false);
    this.updateFrame(0, engine, renderer, hud);
  }

  stop(renderer) {
    this.activeId = null;
    this.elapsed = 0;
    this.flags.clear();
    this.subtitle = '';
    this.cursor.visible = false;
    renderer.camOverride = null;
  }

  setupDemo1(engine) {
    // 分段内网: Balanced DMZ skirmish + enemies approaching N1(4,2)
    engine.compute = 140;
    engine.intel = 36;
    const fw1 = engine.placeTower('firewall', 5, 4, 0, { free: true, silent: true });
    if (fw1) fw1.hp = 330;
    const fw2 = engine.placeTower('firewall', 8, 4, 2, { free: true, silent: true });
    if (fw2) fw2.hp = 310;
    const int1 = engine.placeTower('interceptor', 5, 3, 1, { free: true, silent: true });
    if (int1) { int1.level = 2; int1.branch = 'suppress'; int1.maxHp = 310; int1.hp = 270; }
    engine.placeTower('sandbox', 6, 5, 0, { free: true, silent: true });
    engine.placeTower('repair', 6, 3, 0, { free: true, silent: true });
    const int2 = engine.placeTower('interceptor', 9, 3, 1, { free: true, silent: true });
    if (int2) int2.hp = 195;

    // A-lane approaching N1(4,2) -> will visibly turn around down to DMZ interconnect!
    engine.spawnEnemy('worm', 'A', { x: 2.3, z: 2.0, silentIntro: true });
    engine.spawnEnemy('worm', 'A', { x: 1.5, z: 1.4, silentIntro: true });
    engine.spawnEnemy('trojan', 'A', { x: 3.1, z: 2.0, silentIntro: true });
    engine.spawnEnemy('flood', 'A', { x: 2.0, z: 1.0, silentIntro: true });
    // B-lane pushing DMZ / center node
    engine.spawnEnemy('worm', 'B', { x: 4.5, z: 6.0, silentIntro: true });
    engine.spawnEnemy('flood', 'B', { x: 6.4, z: 6.0, silentIntro: true });
    engine.spawnEnemy('ransom', 'B', { x: 5.5, z: 6.0, silentIntro: true });
    engine.spawnEnemy('worm', 'B', { x: 3.2, z: 6.0, silentIntro: true });
    engine.spawnEnemy('packer', 'B', { x: 2.2, z: 6.6, silentIntro: true });
    engine.spawnEnemy('hotspot', 'A', { x: 3.4, z: 1.8, silentIntro: true });
    engine.stats.towersBuilt = 6;
    engine.toasts = [];
  }

  setupDemo2(engine) {
    // 骨干流域洪峰: Gate at N5(9,7) forces C & B toward Data Center X! Floods shatter it mid-demo.
    engine.compute = 160;
    engine.intel = 42;
    const gate = engine.placeTower('gate', 9, 7, 0, { free: true, silent: true });
    if (gate) gate.hp = 230; // heavily battered by Flood Peak!
    const fwN = engine.placeTower('firewall', 10, 1, 2, { free: true, silent: true });
    if (fwN) fwN.hp = 300;
    const fwS = engine.placeTower('firewall', 8, 7, 2, { free: true, silent: true });
    if (fwS) fwS.hp = 285;
    engine.placeTower('sandbox', 5, 3, 0, { free: true, silent: true });
    const intA = engine.placeTower('interceptor', 7, 3, 3, { free: true, silent: true });
    if (intA) { intA.level = 2; intA.branch = 'pierce'; intA.maxHp = 310; intA.hp = 260; }
    engine.placeTower('interceptor', 10, 6, 1, { free: true, silent: true });
    engine.placeTower('repair', 8, 3, 0, { free: true, silent: true });

    // Flood pack assaulting N5(9,7)
    engine.spawnEnemy('flood', 'B', { x: 8.1, z: 7.0, silentIntro: true });
    engine.spawnEnemy('flood', 'B', { x: 7.4, z: 7.0, silentIntro: true });
    engine.spawnEnemy('worm', 'B', { x: 5.5, z: 7.0, silentIntro: true });
    engine.spawnEnemy('ransom', 'C', { x: 6.2, z: 4.0, silentIntro: true });
    engine.spawnEnemy('packer', 'C', { x: 5.2, z: 4.0, silentIntro: true });
    engine.spawnEnemy('flood', 'C', { x: 4.0, z: 4.0, silentIntro: true });
    // A-lane Trojans & Worms heading east (player will Protocol Downgrade tile (5,1)!)
    engine.spawnEnemy('trojan', 'A', { x: 2.8, z: 1.0, silentIntro: true });
    engine.spawnEnemy('trojan', 'A', { x: 1.8, z: 1.0, silentIntro: true });
    engine.spawnEnemy('worm', 'A', { x: 3.8, z: 1.0, silentIntro: true });
    engine.spawnEnemy('hotspot', 'B', { x: 4.5, z: 6.5, silentIntro: true });
    engine.stats.towersBuilt = 7;
    engine.toasts = [];
  }

  setupDemo3(engine) {
    // 气隙深层 Wave 16: Boss 蛰影 pushing North Ops Ring, Interceptor encrypted, Repair ready to cast 冗余切换!
    engine.compute = 175;
    engine.intel = 48;
    const fwN = engine.placeTower('firewall', 4, 2, 2, { free: true, silent: true });
    if (fwN) fwN.hp = 265;
    const fwE = engine.placeTower('firewall', 9, 3, 3, { free: true, silent: true });
    if (fwE) fwE.hp = 290;
    const intN = engine.placeTower('interceptor', 8, 1, 2, { free: true, silent: true });
    if (intN) {
      intN.level = 2; intN.branch = 'pierce'; intN.maxHp = 310; intN.hp = 205;
      intN.encryptedTimer = 8.5; // encrypted by Ransom!
    }
    const rep = engine.placeTower('repair', 7, 1, 0, { free: true, silent: true });
    if (rep) { rep.level = 2; rep.maxHp = 350; rep.hp = 295; rep.investedCompute = 130; }
    const sbx = engine.placeTower('sandbox', 5, 1, 0, { free: true, silent: true });
    if (sbx) { sbx.hp = 215; sbx.encryptedTimer = 6.2; sbx.investedCompute = 75; }
    const hp = engine.placeTower('honeypot', 4, 6, 2, { free: true, silent: true });
    if (hp) hp.hp = 190;
    const intS = engine.placeTower('interceptor', 8, 7, 2, { free: true, silent: true });
    if (intS) intS.hp = 180;

    // Boss 蛰影 near North Ops Ring, ~38% HP so phase shift is imminent!
    const boss = engine.spawnEnemy('boss-zheying', 'A', { x: 4.6, z: 2.0, hp: 2350, silentIntro: true });
    boss.revealed = true;
    boss.bossPhase = 2;
    boss.phase2Triggered = true;

    engine.spawnEnemy('ransom', 'A', { x: 2.5, z: 1.0, silentIntro: true });
    engine.spawnEnemy('trojan', 'B', { x: 2.2, z: 4.0, silentIntro: true });
    engine.spawnEnemy('flood', 'B', { x: 3.1, z: 4.0, silentIntro: true });
    engine.spawnEnemy('worm', 'C', { x: 3.2, z: 7.0, silentIntro: true });
    engine.spawnEnemy('flood', 'C', { x: 4.9, z: 6.0, silentIntro: true });
    engine.spawnEnemy('hotspot', 'B', { x: 4.0, z: 4.2, silentIntro: true });
    engine.stats.towersBuilt = 7;
    engine.toasts = [];
  }

  /**
   * Called every sim step (deterministic t = elapsed).
   */
  updateFrame(t, engine, renderer, hud) {
    this.elapsed = t;
    let preview = null;
    this.cursor.visible = false;
    this.cursor.down = false;
    this.cursor.label = '';

    if (this.activeId === 'demo-1') {
      const overview = { yaw: -0.06, pitch: 0.90, dist: 16.2, target: [6.0, 0.1, 4.1] };
      const focusWest = { yaw: -0.18, pitch: 0.80, dist: 10.6, target: [4.6, 0.15, 3.3] };
      const focusDMZ = { yaw: 0.08, pitch: 0.78, dist: 11.4, target: [6.0, 0.15, 4.3] };

      if (t < 3.0) {
        renderer.camOverride = lerpCam(overview, focusWest, t / 3.0);
        this.subtitle = '【分段取舍】门户 A 与邮件 B 正双向压向 DMZ 与核心数据库';
      } else if (t < 4.5) {
        renderer.camOverride = focusWest;
        const from = { x: 0.5, y: 0.5 };
        const to = getCardNorm('[data-tower="gate"]', { x: 0.36, y: 0.91 });
        const k = smooth((t - 3.0) / 1.5);
        this.cursor = { visible: true, x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), down: false, label: '选择网闸' };
        this.subtitle = '准备从设备栏拖出【网闸】隔离西边界节点 N1';
      } else if (t < 7.6) {
        renderer.camOverride = focusWest;
        const from = getCardNorm('[data-tower="gate"]', { x: 0.36, y: 0.91 });
        const to = projNorm(renderer, 4, 0.2, 2);
        const dragK = smooth(Math.min(1, (t - 4.5) / 1.2));
        this.cursor = {
          visible: true,
          x: lerp(from.x, to.x, dragK),
          y: lerp(from.y, to.y, dragK),
          down: true,
          label: dragK >= 0.9 ? '松开部署（预览改道）' : '拖拽网闸至 N1',
        };
        if (dragK >= 0.75) {
          preview = engine.previewPlacement('gate', 4, 2, 0);
        }
        this.subtitle = '预览显示：隔离 N1 后入口 A 折向 DMZ 旧协议链路与 B 汇流！';
      } else if (t < 13.5) {
        if (!this.flags.has('d1-placed')) {
          this.flags.add('d1-placed');
          engine.placeTower('gate', 4, 2, 0, { silent: true });
        }
        renderer.camOverride = lerpCam(focusWest, focusDMZ, (t - 7.6) / 2.2);
        this.cursor.visible = t < 8.4;
        this.cursor.x = projNorm(renderer, 4, 0.2, 2).x;
        this.cursor.y = projNorm(renderer, 4, 0.2, 2).y;
        this.subtitle = '确认隔离！办公网段的敌人立刻掉头，沿旧链路驶入沙箱与拦截器交叉火力区';
      } else {
        renderer.camOverride = lerpCam(focusDMZ, overview, (t - 13.5) / 5.5);
        this.subtitle = '两侧交火胶着：修复进程维持前线，改道成功拖慢了 A 入口攻势';
      }
      // Mid-demo reinforcements to keep action vibrant & evenly matched
      if (t >= 9.0 && !this.flags.has('d1-reinf')) {
        this.flags.add('d1-reinf');
        engine.spawnEnemy('worm', 'A', { x: 1.0, z: 1.0, silentIntro: true });
        engine.spawnEnemy('flood', 'B', { x: 2.2, z: 7.0, silentIntro: true });
      }
    } else if (this.activeId === 'demo-2') {
      const overview = { yaw: 0.04, pitch: 0.88, dist: 16.4, target: [6.0, 0.1, 4.1] };
      const focusNode = { yaw: 0.22, pitch: 0.78, dist: 10.2, target: [8.4, 0.15, 6.2] };
      const focusNorth = { yaw: -0.14, pitch: 0.80, dist: 10.6, target: [5.4, 0.15, 1.8] };

      if (t < 3.5) {
        renderer.camOverride = lerpCam(overview, focusNode, t / 3.5);
        this.subtitle = '【旁路直通】洪峰波次：网闸隔离 N5，迫使 C/B 绕行支援北中心 X';
      } else if (t < 6.8) {
        renderer.camOverride = focusNode;
        if (t >= 4.8 && !this.flags.has('d2-shatter')) {
          this.flags.add('d2-shatter');
          engine.shatterNode(9, 7, '洪泛团冲垮汇聚网闸');
          engine.spawnEnemy('flood', 'C', { x: 6.0, z: 4.0, silentIntro: true });
          engine.spawnEnemy('worm', 'B', { x: 5.0, z: 7.0, silentIntro: true });
        }
        this.subtitle = t < 4.8
          ? '洪泛团集群正在重击 N5 节点上的受损网闸…'
          : '网闸被冲垮！N5 旁路直通，C 与 B 路线立即折回数据中心 Y！';
      } else if (t < 10.6) {
        renderer.camOverride = lerpCam(focusNode, focusNorth, (t - 6.8) / 1.8);
        const from = getCardNorm('[data-item="downgrade"]', { x: 0.74, y: 0.91 });
        const to = projNorm(renderer, 5, 0.15, 1);
        const dragK = smooth(Math.min(1, Math.max(0, (t - 7.8) / 1.3)));
        this.cursor = {
          visible: true,
          x: lerp(from.x, to.x, dragK),
          y: lerp(from.y, to.y, dragK),
          down: t > 7.8,
          label: dragK >= 0.85 ? '投放协议降级' : '选择协议降级',
        };
        if (dragK >= 0.6) {
          preview = engine.previewItem('downgrade', 5, 1);
        }
        this.subtitle = '为缓解双线压力，玩家向北岸 A 路线投放【协议降级】减速并显形木马';
      } else if (t < 15.0) {
        if (!this.flags.has('d2-item')) {
          this.flags.add('d2-item');
          engine.useItem('downgrade', 5, 1, { silent: true });
          engine.spawnEnemy('trojan', 'A', { x: 1.5, z: 1.0, silentIntro: true });
        }
        renderer.camOverride = focusNorth;
        this.subtitle = '协议降级生效！伪装木马暴露并减速，北岸火力得以稳住战线';
      } else {
        renderer.camOverride = lerpCam(focusNorth, overview, (t - 15.0) / 4.0);
        this.subtitle = '双活数据中心重新分工承压——动态改道与道具协同扭转局部危机';
      }
    } else if (this.activeId === 'demo-3') {
      const overview = { yaw: -0.05, pitch: 0.90, dist: 16.4, target: [6.0, 0.1, 4.1] };
      const focusRing = { yaw: -0.10, pitch: 0.78, dist: 10.6, target: [6.2, 0.25, 2.2] };
      const focusFight = { yaw: 0.12, pitch: 0.78, dist: 11.2, target: [6.4, 0.2, 3.0] };

      if (t < 3.4) {
        renderer.camOverride = lerpCam(overview, focusRing, t / 3.4);
        this.subtitle = '【蛰影现身】气隙深层第 16 波：Boss 蛰影逼近北环，友塔遭勒索加密';
      } else if (t < 7.4) {
        renderer.camOverride = focusRing;
        if (t >= 3.8 && !this.flags.has('d3-lock')) {
          this.flags.add('d3-lock');
          engine.triggerBossLockdown([{ x: 6, z: 2 }], 1.4, 14.0);
        }
        const activeLd = engine.lockdowns[0];
        const ldCoord = activeLd ? `(${activeLd.x},${activeLd.z})` : '北运维环';
        this.subtitle = t < 5.2
          ? `⚠ 蛰影发动「破坏」预警：运维环段 ${ldCoord} 即将被强行锁死！`
          : `运维环段 ${ldCoord} 已锁死！入口流量瞬间收敛，沿气隙两侧外环大幅转移！`;
      } else if (t < 11.6) {
        renderer.camOverride = focusRing;
        const rep = engine.towers.find((tw) => tw.type === 'repair' && !tw.dead);
        const repPos = rep ? projNorm(renderer, rep.x, 1.0, rep.z) : { x: 0.55, y: 0.35 };
        if (t < 9.4) {
          const k = smooth((t - 7.4) / 1.4);
          this.cursor = { visible: true, x: lerp(0.5, repPos.x, k), y: lerp(0.65, repPos.y, k), down: t > 8.9, label: '选中修复进程' };
          if (t >= 9.0 && rep && !this.flags.has('d3-sel')) {
            this.flags.add('d3-sel');
            hud.selectTower(rep.id);
          }
          this.subtitle = '玩家选中平台上的【修复进程】，准备解除关键拦截器加密';
        } else {
          const btnPos = getCardNorm('#btn-tower-skill', { x: 0.88, y: 0.56 });
          const k = smooth((t - 9.4) / 1.3);
          this.cursor = { visible: true, x: lerp(repPos.x, btnPos.x, k), y: lerp(repPos.y, btnPos.y, k), down: t > 11.0, label: '释放冗余切换' };
          if (t >= 11.1 && rep && !this.flags.has('d3-skill')) {
            this.flags.add('d3-skill');
            engine.triggerTowerSkill(rep.id);
            engine.spawnEnemy('worm', 'A', { x: 1.6, z: 1.0, silentIntro: true });
          }
          this.subtitle = '触发主动技能【冗余切换】——全范围施加护盾并清除加密！';
        }
      } else {
        renderer.camOverride = lerpCam(focusFight, overview, (t - 11.6) / 8.4);
        this.subtitle = '拦截器与沙箱全面恢复开火，双方围绕气隙环展开终局拉锯战';
      }
    }

    hud.setDemoState(this.activeId, this.subtitle, t, DEMO_DEFS[this.activeId].duration);
    return {
      preview,
      demoCursor: this.cursor,
    };
  }
}
