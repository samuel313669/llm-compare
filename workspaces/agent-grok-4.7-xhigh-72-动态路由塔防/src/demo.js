import { placeTower, startWave, tick, previewIsolate, useItem, castSkill, spawnEnemy, recomputeRoutes } from './game.js';
import { MAPS } from './maps.js';

export const DEMOS = {
  'demo-1': { id: 'demo-1', mapId: 'intranet', title: '分段取舍', duration: 18 },
  'demo-2': { id: 'demo-2', mapId: 'backbone', title: '旁路直通', duration: 20 },
  'demo-3': { id: 'demo-3', mapId: 'airgap', title: '蛰影现身', duration: 20 },
};

export function setupDemo(game, runId) {
  const spec = DEMOS[runId];
  game.demo = true;
  game.compute = 900;
  game.intel = 40;
  if (runId === 'demo-1') {
    placeTower(game, 'firewall', 2, 5);
    placeTower(game, 'interceptor', 4, 2, 0.2);
    placeTower(game, 'sandbox', 4, 6);
    placeTower(game, 'repair', 4, 9);
    placeTower(game, 'honeypot', 6, 9);
    for (let i = 0; i < 5; i++) spawnEnemy(game, 'worm', 'A', { silent: true });
    game.enemies.forEach((e, i) => {
      e.x = 2; e.y = 4 + i * 0.35; e.cx = 2; e.cy = Math.round(e.y);
      e.pi = 3;
    });
    spawnEnemy(game, 'trojan', 'B', { silent: true });
    spawnEnemy(game, 'hotspot', 'B', { silent: true });
  } else if (runId === 'demo-2') {
    const n = MAPS.backbone.floodNode;
    placeTower(game, 'airgap', n.x, n.y);
    placeTower(game, 'firewall', 6, 11);
    placeTower(game, 'interceptor', 8, 11, -0.4);
    placeTower(game, 'sandbox', 12, 11);
    placeTower(game, 'repair', 16, 11);
    placeTower(game, 'honeypot', 10, 11);
    for (let i = 0; i < 4; i++) spawnEnemy(game, 'flood', 'C', { silent: true });
    for (let i = 0; i < 3; i++) spawnEnemy(game, 'flood', 'B', { silent: true });
    spawnEnemy(game, 'worm', 'A', { silent: true });
    spawnEnemy(game, 'ransom', 'A', { silent: true });
    spawnEnemy(game, 'hotspot', 'A', { silent: true });
    game.enemies.forEach((e, i) => {
      if (e.gate === 'C') { e.x = 16 - i * 0.3; e.y = 10; e.cx = Math.round(e.x); e.cy = 10; }
      if (e.gate === 'B') { e.x = 14; e.y = 11 + i * 0.3; e.cx = 14; e.cy = Math.round(e.y); }
    });
  } else if (runId === 'demo-3') {
    placeTower(game, 'firewall', 6, 7);
    placeTower(game, 'airgap', 6, 9);
    placeTower(game, 'interceptor', 5, 5, 1.2);
    placeTower(game, 'sandbox', 7, 10);
    placeTower(game, 'repair', 11, 10);
    placeTower(game, 'honeypot', 12, 8);
    const boss = spawnEnemy(game, 'shade', 'A', { silent: true });
    boss.x = 6; boss.y = 4; boss.cx = 6; boss.cy = 4; boss.hp = boss.maxHp * 0.36; boss.phase = 2; boss.revealed = true;
    spawnEnemy(game, 'trojan', 'B', { silent: true });
    spawnEnemy(game, 'flood', 'C', { silent: true });
    spawnEnemy(game, 'ransom', 'B', { silent: true });
    spawnEnemy(game, 'worm', 'A', { silent: true });
  }
  game.wave = runId === 'demo-1' ? 4 : runId === 'demo-2' ? 10 : 16;
  return spec;
}

export function demoScript(runId) {
  if (runId === 'demo-1') {
    return [
      { t: 0.0, cam: 'overview', sub: '分段内网：办公网段流量正沿西边界南下。' },
      { t: 2.2, cursor: [0.18, 0.78], sub: '守护进程准备将网闸拖到西边界节点。' },
      { t: 3.4, drag: { type: 'airgap', x: 2, y: 3 }, sub: '预览：入口 A 折向 DMZ 互联，将与 B 汇流。' },
      { t: 7.2, place: { type: 'airgap', x: 2, y: 3 }, sub: '确认隔离。办公网段敌人掉头改道。' },
      { t: 9.0, cam: 'focusA', sub: '改道后火力覆盖 DMZ 互联，西侧压力下降。' },
      { t: 13.5, cam: 'overview', sub: '取舍成立：西侧通路切断，汇流点需要补防。' },
      { t: 17.2, sub: '分段取舍演示结束。' },
    ];
  }
  if (runId === 'demo-2') {
    return [
      { t: 0.0, cam: 'overview', sub: '骨干流域洪峰：C、B 被网闸导向另一座数据中心。' },
      { t: 3.0, cam: 'focusFlood', smash: true, sub: '洪泛团冲垮节点上的网闸，旁路直通。' },
      { t: 6.0, sub: 'C、B 的路线改回原来的数据中心。' },
      { t: 8.0, cursor: [0.55, 0.82], item: 'downgrade', sub: '同时在 A 的路线上投下协议降级。' },
      { t: 11.0, dropItem: { x: 10, y: 8 }, sub: '旧协议生效，A 的推进被减速并重新收敛。' },
      { t: 15.0, cam: 'overview', sub: '旁路打开后局部突破，道具为 A 线争取时间。' },
      { t: 19.2, sub: '旁路直通演示结束。' },
    ];
  }
  return [
    { t: 0.0, cam: 'overview', sub: '气隙深层：蛰影进入破坏阶段。' },
    { t: 2.5, lock: true, sub: '预警后锁死前方一段运维环，各入口路线重新收敛。' },
    { t: 6.5, cam: 'focusRepair', sub: '西侧通道承压，修复进程成为关键节点。' },
    { t: 8.5, selectRepair: true, sub: '选中修复进程，准备冗余切换。' },
    { t: 11.0, skill: true, sub: '冗余切换展开护盾并解除加密。' },
    { t: 15.0, cam: 'overview', sub: '锁死改变道路后，防线靠治疗与护盾维持。' },
    { t: 19.2, sub: '蛰影现身演示结束。' },
  ];
}

export function applyDemoEvent(game, scene, ev, ui) {
  if (ev.sub) ui.subtitle(ev.sub);
  if (ev.cam === 'overview') scene.resetCam();
  if (ev.cam === 'focusA') scene.focus(6, 4, 22);
  if (ev.cam === 'focusFlood') scene.focus(14, 12, 20);
  if (ev.cam === 'focusRepair') scene.focus(11, 10, 18);
  if (ev.cursor) ui.cursor(ev.cursor[0], ev.cursor[1], true);
  if (ev.drag) {
    game.placing = { type: ev.drag.type, facing: 0 };
    const pv = previewIsolate(game, ev.drag.x, ev.drag.y);
    if (pv.ok) game.preview = pv.routes;
    ui.cursor(0.42, 0.42, true);
  }
  if (ev.place) {
    placeTower(game, ev.place.type, ev.place.x, ev.place.y);
    ui.cursor(0.42, 0.42, true);
  }
  if (ev.smash) {
    const tw = game.towers.find((t) => t.alive && t.type === 'airgap');
    if (tw) { tw.hp = 0; tw.alive = false; }
    game.isolators.forEach((i) => { i.alive = false; });
    recomputeRoutes(game, true);
  }
  if (ev.item) game.itemArm = ev.item;
  if (ev.dropItem) {
    game.itemArm = 'downgrade';
    useItem(game, ev.dropItem.x, ev.dropItem.y);
  }
  if (ev.lock) {
    const boss = game.enemies.find((e) => e.type === 'shade');
    if (boss) { boss.phase = 3; boss.pendingLock = (game.def.opsLock || []).map((c) => `${c.x},${c.y}`); boss.bossCd = -1; }
  }
  if (ev.selectRepair) {
    const t = game.towers.find((x) => x.type === 'repair' && x.alive);
    if (t) game.selected = { kind: 'tower', id: t.id };
  }
  if (ev.skill) {
    const t = game.towers.find((x) => x.type === 'repair' && x.alive);
    if (t) castSkill(game, t.id);
  }
}

export function stepDemo(game, dt) {
  tick(game, dt);
}
