import { MAPS } from './maps.js';
import { TOWERS, ENEMIES, ITEMS, STATUS_HELP, TERRAIN_HELP, WAVES } from './config.js';
import {
  createGame, tick, placeTower, sellTower, upgradeTower, castSkill,
  canPlace, previewIsolate, startWave, armItem, useItem, recomputeRoutes, forecast,
} from './game.js';
import { createScene } from './scene.js';
import { createAudio } from './audio.js';
import { DEMOS, setupDemo, demoScript, applyDemoEvent } from './demo.js';
import { cellAt } from './path.js';

const canvas = document.getElementById('view');
const scene = createScene(canvas);
const audio = createAudio();

const ui = {
  menu: document.getElementById('menu'),
  select: document.getElementById('select'),
  hud: document.getElementById('hud'),
  overlay: document.getElementById('overlay-panel'),
  toast: document.getElementById('toast'),
  subtitle: document.getElementById('subtitle'),
  cursor: document.getElementById('cursor-demo'),
  ghost: document.getElementById('drag-ghost'),
};

let game = null;
window.__td = () => game;
let mode = 'menu';
let last = performance.now();
let exportMode = false;
let demoRun = null;
let demoTime = 0;
let demoEvents = [];
let demoFired = new Set();
let dragging = null;
let facingPick = null;
let mid = { on: false, x: 0, y: 0, shift: false };

function show(el, on) { el.classList.toggle('hidden', !on); }

function fillMaps() {
  const box = document.getElementById('map-list');
  box.innerHTML = '';
  for (const m of Object.values(MAPS)) {
    const d = document.createElement('div');
    d.className = 'map-card';
    d.innerHTML = `<h3>${m.name}</h3><p>${m.subtitle}<br>${m.waves} 波<br>${m.blurb}</p>`;
    d.onclick = () => startMatch(m.id);
    box.appendChild(d);
  }
}

function fillDocks() {
  const td = document.getElementById('tower-dock');
  td.innerHTML = '';
  for (const t of Object.values(TOWERS)) {
    const c = document.createElement('div');
    c.className = 'card';
    c.draggable = false;
    c.innerHTML = `<div class="nm">${t.name}</div><div class="meta">${t.role}<br>算力 ${t.cost}</div>`;
    c.onmousedown = (e) => {
      e.preventDefault();
      dragging = { type: t.id, facing: 0 };
      ui.ghost.classList.remove('hidden');
      ui.ghost.innerHTML = c.innerHTML;
      audio.sfx('ui');
    };
    td.appendChild(c);
  }
  const it = document.getElementById('item-dock');
  it.innerHTML = '';
  for (const t of Object.values(ITEMS)) {
    const c = document.createElement('div');
    c.className = 'card item';
    c.innerHTML = `<div class="nm">${t.name}</div><div class="meta">${t.res === 'intel' ? '情报' : '算力'} ${t.cost}<br>冷却 ${t.cd}s<br>${t.desc}</div>`;
    c.onclick = () => { if (!game) return; armItem(game, t.id); audio.sfx('ui'); };
    it.appendChild(c);
  }
}

function startMatch(mapId, demoId = null) {
  audio.unlock();
  game = createGame(mapId, { demo: !!demoId, seed: demoId ? 7 : undefined });
  scene.buildMap(game);
  audio.playMusic(game.def.theme);
  show(ui.menu, false); show(ui.select, false); show(ui.hud, true);
  mode = demoId ? 'demo' : 'play';
  demoRun = demoId;
  demoTime = 0;
  demoFired = new Set();
  if (demoId) {
    setupDemo(game, demoId);
    demoEvents = demoScript(demoId);
    ui.cursor.style.display = 'block';
    scene.resetCam();
  } else {
    ui.cursor.style.display = 'none';
    ui.subtitle.classList.add('hidden');
  }
  facingPick = null;
}

function backMenu() {
  mode = 'menu';
  game = null;
  demoRun = null;
  show(ui.menu, true); show(ui.select, false); show(ui.hud, false);
  ui.overlay.classList.add('hidden');
  ui.cursor.style.display = 'none';
  ui.subtitle.classList.add('hidden');
}

function openHelp() {
  ui.overlay.classList.remove('hidden');
  const towers = Object.values(TOWERS).map((t) => `<article><b>${t.name}</b> · ${t.role}<br>${t.desc}<br>位置：${t.where}<br>${t.lv2 || ''}${t.branches ? '<br>' + Object.values(t.branches).map((b) => b.name + '：' + b.desc).join('<br>') : ''}</article>`).join('');
  const enemies = Object.values(ENEMIES).map((e) => `<article><b>${e.name}</b><br>${e.desc}</article>`).join('');
  const items = Object.values(ITEMS).map((e) => `<article><b>${e.name}</b><br>${e.desc}</article>`).join('');
  const st = STATUS_HELP.map((e) => `<article><b>${e.name}</b><br>${e.text}</article>`).join('');
  const tr = TERRAIN_HELP.map((e) => `<article><b>${e.name}</b><br>${e.text}</article>`).join('');
  ui.overlay.innerHTML = `<h2>设备手册 / 威胁档案</h2>
    <p>守护进程操作系统说明。升级与分支会改变实际用法。</p>
    <h3>设备手册</h3><div class="help-grid">${towers}</div>
    <h3>威胁档案</h3><div class="help-grid">${enemies}</div>
    <h3>道具</h3><div class="help-grid">${items}</div>
    <h3>状态</h3><div class="help-grid">${st}</div>
    <h3>地形</h3><div class="help-grid">${tr}</div>
    <button class="btn" id="close-help">关闭</button>`;
  document.getElementById('close-help').onclick = () => ui.overlay.classList.add('hidden');
}

function openReport() {
  if (!game) return;
  ui.overlay.classList.remove('hidden');
  const win = game.over === 'win';
  ui.overlay.innerHTML = `<h2>事件报告</h2>
    <div class="report">
      域：${game.def.name}<br>
      结论：${win ? '中枢保持在线，入侵被遏制。' : '中枢完整度失守。'}<br>
      波次：${game.wave}/${WAVES[game.mapId].length}<br>
      消灭威胁：${game.stats.killed}<br>
      泄漏：${game.stats.leaked}<br>
      部署次数：${game.stats.built}<br>
      路由收敛：${game.stats.reroutes}<br>
      设备承伤：${game.stats.dmgTaken | 0}<br>
      剩余完整度：${game.integrity}
    </div>
    <div class="menu-row" style="margin-top:16px">
      <button class="btn primary" id="rp-retry">重开本图</button>
      <button class="btn" id="rp-select">返回关卡选择</button>
    </div>`;
  document.getElementById('rp-retry').onclick = () => { ui.overlay.classList.add('hidden'); startMatch(game.mapId); };
  document.getElementById('rp-select').onclick = () => { ui.overlay.classList.add('hidden'); show(ui.select, true); show(ui.hud, false); mode = 'select'; };
  audio.sfx(win ? 'win' : 'lose');
}

function inspect() {
  const box = document.getElementById('inspect');
  const act = document.getElementById('sel-actions');
  act.innerHTML = '';
  if (!game || !game.selected) { box.textContent = '点选塔、敌人或地块查看说明。'; return; }
  const s = game.selected;
  if (s.kind === 'tower') {
    const t = game.towers.find((x) => x.id === s.id);
    if (!t) { box.textContent = '目标已离线'; return; }
    const spec = TOWERS[t.type];
    box.innerHTML = `<b>${spec.name}</b> Lv${t.lv}${t.branch ? ' · ' + spec.branches[t.branch].name : ''}<br>
      生命 ${t.hp | 0}/${t.maxHp} ${t.encrypt > 0 ? '· 加密' : ''} ${t.shield ? '· 护盾' : ''}<br>
      ${spec.desc}<br>${t.lv >= 2 ? (t.branch ? spec.branches[t.branch].desc : spec.lv2) : '可升级至 2 级。'}`;
    if (t.lv < 2) {
      if (spec.branches) {
        for (const [k, b] of Object.entries(spec.branches)) {
          const btn = document.createElement('button');
          btn.className = 'btn'; btn.textContent = '升级 · ' + b.name;
          btn.onclick = () => upgradeTower(game, t.id, k);
          act.appendChild(btn);
        }
      } else {
        const btn = document.createElement('button');
        btn.className = 'btn'; btn.textContent = '升级';
        btn.onclick = () => upgradeTower(game, t.id);
        act.appendChild(btn);
      }
    }
    if (t.type === 'honeypot' || t.type === 'repair') {
      const btn = document.createElement('button');
      btn.className = 'btn'; btn.textContent = t.type === 'honeypot' ? '诱捕' : '冗余切换';
      btn.onclick = () => castSkill(game, t.id);
      act.appendChild(btn);
    }
    const sell = document.createElement('button');
    sell.className = 'btn'; sell.textContent = '撤下';
    sell.onclick = () => sellTower(game, t.id);
    act.appendChild(sell);
  } else if (s.kind === 'enemy') {
    const e = game.enemies.find((x) => x.id === s.id);
    if (!e) { box.textContent = '目标已清除'; return; }
    const spec = ENEMIES[e.type];
    box.innerHTML = `<b>${spec.name}</b><br>生命 ${e.hp | 0}/${e.maxHp} ${e.revealed ? '' : '· 伪装'} ${e.shield ? '· 护盾' : ''}<br>${spec.desc}`;
  } else if (s.kind === 'cell') {
    const c = cellAt(game.map, s.x, s.y);
    const names = { '=': '链路', '~': '旧链路', N: '交换节点', P: '设备平台', '#': '障碍', G: '气隙', W: '公网流', A: '入口', B: '入口', C: '入口', X: '出口', Y: '出口' };
    box.innerHTML = `<b>${names[c.ch] || c.ch}</b> (${s.x},${s.y})<br>${c.node ? (game.isolated.has(s.x + ',' + s.y) ? '当前隔离' : '当前直通') : ''}`;
  }
}

function refreshHud() {
  if (!game) return;
  document.getElementById('st-compute').textContent = game.compute | 0;
  document.getElementById('st-intel').textContent = game.intel | 0;
  document.getElementById('st-core').textContent = game.integrity;
  document.getElementById('st-wave').textContent = `${game.wave}/${WAVES[game.mapId].length}`;
  document.getElementById('st-speed').textContent = game.speed + 'x';
  document.getElementById('btn-pause').textContent = game.paused ? '继续' : '暂停';
  const fc = forecast(game);
  document.getElementById('forecast').innerHTML = game.map.entrances.map((e) => `<div><b>${e.id} ${e.name}</b>：${(fc[e.id] || ['暂无']).join('，')}</div>`).join('');
  document.getElementById('log').innerHTML = game.log.slice(0, 8).map((l) => `<div>${l.text}</div>`).join('');
  if (game.toast && game.time < game.toast.until) {
    ui.toast.classList.remove('hidden');
    ui.toast.textContent = game.toast.text;
  } else ui.toast.classList.add('hidden');
  inspect();
}

function cellFromEvent(e) {
  return scene.pickCell(e.clientX, e.clientY);
}

canvas.addEventListener('mousedown', (e) => {
  audio.unlock();
  if (e.button === 1) {
    mid = { on: true, x: e.clientX, y: e.clientY, shift: e.shiftKey };
    e.preventDefault();
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 1) mid.on = false;
  if (dragging && game && mode === 'play') {
    const cell = cellFromEvent(e);
    ui.ghost.classList.add('hidden');
    if (cell) {
      if (dragging.type === 'interceptor') {
        const chk = canPlace(game, 'interceptor', cell.x, cell.y);
        if (chk.ok) facingPick = { x: cell.x, y: cell.y, facing: 0 };
        else { game.toast = { text: chk.reason, until: game.time + 2 }; audio.sfx('deny'); }
      } else {
        const t = placeTower(game, dragging.type, cell.x, cell.y, 0);
        audio.sfx(t ? 'place' : 'deny');
      }
    }
    dragging = null;
    game.preview = null;
  }
});
window.addEventListener('mousemove', (e) => {
  if (mid.on) {
    const dx = e.clientX - mid.x;
    const dy = e.clientY - mid.y;
    mid.x = e.clientX; mid.y = e.clientY;
    if (mid.shift || e.shiftKey) scene.pan(dx, dy);
    else scene.orbit(dx, dy);
  }
  if (dragging) {
    ui.ghost.style.left = e.clientX + 12 + 'px';
    ui.ghost.style.top = e.clientY + 12 + 'px';
    if (game) {
      const cell = cellFromEvent(e);
      game.preview = null;
      game.previewReject = null;
      if (cell) {
        const chk = canPlace(game, dragging.type, cell.x, cell.y);
        if (!chk.ok) game.previewReject = chk.seal || null;
        if ((dragging.type === 'airgap' || dragging.type === 'firewall') && cell) {
          const c = cellAt(game.map, cell.x, cell.y);
          if (c && c.node) {
            const pv = previewIsolate(game, cell.x, cell.y);
            if (pv.ok) game.preview = pv.routes;
          }
        }
      }
    }
  }
  if (facingPick && game) {
    const cell = cellFromEvent(e);
    if (cell) facingPick.facing = Math.atan2(cell.y - facingPick.y, cell.x - facingPick.x);
  }
  if (!ui.ghost.classList.contains('hidden')) {
    ui.ghost.style.left = e.clientX + 12 + 'px';
    ui.ghost.style.top = e.clientY + 12 + 'px';
  }
});
canvas.addEventListener('wheel', (e) => { scene.zoom(e.deltaY); e.preventDefault(); }, { passive: false });
canvas.addEventListener('click', (e) => {
  if (!game || mode === 'demo') return;
  if (facingPick) {
    placeTower(game, 'interceptor', facingPick.x, facingPick.y, facingPick.facing);
    facingPick = null;
    audio.sfx('place');
    return;
  }
  const cell = cellFromEvent(e);
  if (!cell) return;
  if (game.itemArm) {
    const ok = useItem(game, cell.x, cell.y);
    audio.sfx(ok ? 'iso' : 'deny');
    return;
  }
  const tw = game.towers.find((t) => t.alive && t.x === cell.x && t.y === cell.y);
  if (tw) { game.selected = { kind: 'tower', id: tw.id }; return; }
  const en = game.enemies.find((t) => t.alive && Math.round(t.x) === cell.x && Math.round(t.y) === cell.y);
  if (en) { game.selected = { kind: 'enemy', id: en.id }; return; }
  game.selected = { kind: 'cell', x: cell.x, y: cell.y };
  if (game.itemArm !== 'isolator') {
    const c = cellAt(game.map, cell.x, cell.y);
    if (c && c.node) {
      const pv = previewIsolate(game, cell.x, cell.y);
      game.preview = pv.ok ? pv.routes : null;
      game.previewReject = pv.ok ? null : (pv.seal || cell);
    }
  }
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  dragging = null; facingPick = null;
  if (game) { game.placing = null; game.itemArm = null; game.preview = null; }
  ui.ghost.classList.add('hidden');
});
window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.key === 'Escape') {
    if (demoRun) { backMenu(); return; }
    facingPick = null; dragging = null;
    if (game) { game.itemArm = null; game.preview = null; }
  }
  if (e.key === ' ' && game) { game.paused = !game.paused; e.preventDefault(); }
});

document.getElementById('btn-start').onclick = () => { audio.unlock(); show(ui.menu, false); show(ui.select, true); mode = 'select'; };
document.getElementById('btn-help').onclick = () => { audio.unlock(); openHelp(); };
document.getElementById('btn-back-menu').onclick = () => backMenu();
document.getElementById('btn-pause').onclick = () => { if (game) game.paused = !game.paused; };
document.getElementById('btn-speed').onclick = () => { if (game) game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 3 : 1; };
document.getElementById('btn-wave').onclick = () => { if (game) { startWave(game); audio.sfx('wave'); } };
document.getElementById('btn-home').onclick = () => scene.resetCam();
document.getElementById('btn-mute').onclick = () => { const m = audio.toggleMute(); document.getElementById('btn-mute').textContent = m ? '取消静音' : '静音'; };
document.getElementById('btn-menu').onclick = () => {
  if (!game) return;
  ui.overlay.classList.remove('hidden');
  ui.overlay.innerHTML = `<h2>会话菜单</h2>
    <div class="menu-row">
      <button class="btn" id="m-resume">继续</button>
      <button class="btn" id="m-retry">重开本图</button>
      <button class="btn" id="m-select">返回关卡选择</button>
      <button class="btn" id="m-help">手册</button>
    </div>
    <p>音量 <input id="vol" type="range" min="0" max="1" step="0.05" value="0.7"></p>`;
  document.getElementById('m-resume').onclick = () => ui.overlay.classList.add('hidden');
  document.getElementById('m-retry').onclick = () => { ui.overlay.classList.add('hidden'); startMatch(game.mapId, demoRun); };
  document.getElementById('m-select').onclick = () => { ui.overlay.classList.add('hidden'); show(ui.hud, false); show(ui.select, true); mode = 'select'; };
  document.getElementById('m-help').onclick = openHelp;
  document.getElementById('vol').oninput = (ev) => audio.setVolume(+ev.target.value);
};
document.querySelectorAll('[data-demo]').forEach((b) => {
  b.onclick = () => startMatch(DEMOS[b.dataset.demo].mapId, b.dataset.demo);
});

fillMaps();
fillDocks();

function demoUi() {
  return {
    subtitle(text) { ui.subtitle.classList.remove('hidden'); ui.subtitle.textContent = text; },
    cursor(nx, ny, on) {
      ui.cursor.style.display = on ? 'block' : 'none';
      ui.cursor.style.left = nx * window.innerWidth + 'px';
      ui.cursor.style.top = ny * window.innerHeight + 'px';
    },
    gameApi: { recomputeRoutes },
  };
}

function advanceDemo(dt) {
  demoTime += dt;
  for (let i = 0; i < demoEvents.length; i++) {
    const ev = demoEvents[i];
    if (demoTime >= ev.t && !demoFired.has(i)) {
      demoFired.add(i);
      applyDemoEvent(game, scene, ev, demoUi());
    }
  }
  tick(game, dt);
  if (demoTime >= DEMOS[demoRun].duration) {
    ui.subtitle.textContent = '演示结束，按 Esc 返回。';
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!exportMode && game && (mode === 'play' || mode === 'demo') && !game.paused) {
    if (mode === 'demo') advanceDemo(dt);
    else tick(game, dt);
    if (game.over && mode === 'play') openReport();
  }
  if (game) {
    scene.sync(game, game.time);
    refreshHud();
  }
  scene.render();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => scene.resize());
requestAnimationFrame(frame);

window.videoExport = {
  runs: ['demo-1', 'demo-2', 'demo-3'],
  async begin(runId, { fps }) {
    exportMode = true;
    startMatch(DEMOS[runId].mapId, runId);
    game.paused = false;
    const frames = Math.round(DEMOS[runId].duration * fps);
    scene.sync(game, 0);
    scene.render();
    return { frames };
  },
  async frame(i) {
    const fps = 30;
    const target = i / (window.videoExport._fps || fps);
    const step = 1 / (window.videoExport._fps || fps);
    while (demoTime + 1e-6 < target) advanceDemo(step);
    scene.sync(game, game.time);
    refreshHud();
    scene.render();
    await new Promise((r) => requestAnimationFrame(() => r()));
  },
  end() {
    exportMode = false;
    backMenu();
  },
};

// stash fps from begin
const _begin = window.videoExport.begin.bind(window.videoExport);
window.videoExport.begin = async (runId, opt = {}) => {
  window.videoExport._fps = opt.fps || 30;
  return _begin(runId, { fps: window.videoExport._fps });
};
