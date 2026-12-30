'use strict';

/* ============================================================
 * TerraGlow · 50 HUD、背包 / 合成面板、帮助 / 死亡弹层、输入与提示
 * ============================================================ */

const ui = {
  acc: 0,
  hotbarBuilt: false,
  questBuilt: false,
  invBuilt: false,
  objectivesInit: false,
  prevObjectiveDone: [false, false, false, false, false],
  hotbarRefs: [],
  invHotbarRefs: [],
  invBackpackRefs: [],
  recipeRefs: [],
  heartRefs: [],
  lastLoc: '',
  lastMobs: '',
  lastClock: '',
  lastPhase: '',
  lastDepth: '',
  lastSelectedInfo: '',
};

const HEART_PATH = 'M2 1 H6 V2 H10 V1 H14 V2 H15 V7 H14 V9 H12 V11 H10 V13 H6 V11 H4 V9 H2 V7 H1 V2 H2 Z';

function el(id) {
  return document.getElementById(id);
}

function fitShell() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  document.documentElement.style.setProperty('--scale', String(scale));
}

function showToast(text, tone) {
  const wrap = el('toasts');
  if (!wrap) return;
  const t = document.createElement('div');
  t.className = 'toast ' + (tone || 'info');
  t.textContent = text;
  wrap.appendChild(t);
  while (wrap.children.length > 3) wrap.removeChild(wrap.firstElementChild);
  window.setTimeout(() => {
    if (t.parentNode) t.parentNode.removeChild(t);
  }, 2350);
}

function hint(key, text, tone) {
  const now = gameTime;
  if (lastHints[key] && now - lastHints[key] < 1.5) return;
  lastHints[key] = now;
  showToast(text, tone || 'info');
}

/* ------------------------- HUD 初始化 ------------------------- */

function buildHearts() {
  const wrap = el('hearts');
  wrap.innerHTML = '';
  ui.heartRefs = [];
  for (let i = 0; i < 10; i++) {
    const span = document.createElement('span');
    span.className = 'heart';
    span.innerHTML = `<svg viewBox="0 0 16 14" aria-hidden="true"><path class="h-base" d="${HEART_PATH}"/><path class="h-fill" d="${HEART_PATH}"/></svg>`;
    wrap.appendChild(span);
    ui.heartRefs.push(span);
  }
}

function buildQuestList() {
  const wrap = el('questList');
  wrap.innerHTML = '';
  const states = objectiveStates();
  states.forEach((st, idx) => {
    const row = document.createElement('div');
    row.className = 'quest-item';
    row.dataset.key = st.key;
    const icon = document.createElement('span');
    icon.className = 'q-icon';
    icon.textContent = '✓';
    const label = document.createElement('span');
    label.className = 'q-label';
    label.textContent = st.label;
    row.appendChild(icon);
    row.appendChild(label);
    wrap.appendChild(row);
  });
  ui.questBuilt = true;
}

function buildHotbarUI() {
  const wrap = el('hotbar');
  wrap.innerHTML = '';
  ui.hotbarRefs = [];
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hotbar-slot empty';
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="slot-key">${i + 1}</span><canvas class="slot-icon" width="48" height="48"></canvas><span class="slot-count"></span>`;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectSlot(i);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    });
    wrap.appendChild(btn);
    ui.hotbarRefs.push({
      btn,
      canvas: btn.querySelector('canvas'),
      count: btn.querySelector('.slot-count'),
    });
  }
  ui.hotbarBuilt = true;
}

function buildInventoryUI() {
  const hWrap = el('invHotbar');
  const bWrap = el('invBackpack');
  hWrap.innerHTML = '';
  bWrap.innerHTML = '';
  ui.invHotbarRefs = [];
  ui.invBackpackRefs = [];

  const makeSlot = (arr, kind, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inv-slot';
    btn.innerHTML = `<canvas class="inv-icon" width="48" height="48"></canvas><span class="inv-key"></span><span class="inv-count"></span>`;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      Sound.uiClick();
      if (kind === 'hot') {
        selectedSlot = idx;
      } else {
        const cur = hotbar[selectedSlot];
        const other = backpack[idx];
        if (!cur && !other) return;
        hotbar[selectedSlot] = other;
        backpack[idx] = cur;
      }
      refreshHotbarUI();
      refreshInventoryUI();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    });
    arr.push({
      btn,
      canvas: btn.querySelector('.inv-icon'),
      key: btn.querySelector('.inv-key'),
      count: btn.querySelector('.inv-count'),
      kind,
      idx,
    });
    return btn;
  };

  for (let i = 0; i < HOTBAR_SIZE; i++) hWrap.appendChild(makeSlot(ui.invHotbarRefs, 'hot', i));
  for (let i = 0; i < BACKPACK_SIZE; i++) bWrap.appendChild(makeSlot(ui.invBackpackRefs, 'bag', i));

  // 合成配方列表
  const list = el('recipeList');
  list.innerHTML = '';
  ui.recipeRefs = [];
  for (const r of RECIPES) {
    const row = document.createElement('div');
    row.className = 'recipe locked';
    row.dataset.recipe = r.id;
    const iconWrap = document.createElement('div');
    iconWrap.className = 'r-icon';
    const icon = document.createElement('canvas');
    icon.width = 48;
    icon.height = 48;
    iconWrap.appendChild(icon);
    const main = document.createElement('div');
    main.className = 'r-main';
    const name = document.createElement('div');
    name.className = 'r-name';
    name.textContent = ITEMS[r.out].name;
    const out = document.createElement('span');
    out.className = 'r-out';
    out.textContent = ' ×' + r.count;
    name.appendChild(out);
    const ingWrap = document.createElement('div');
    ingWrap.className = 'r-ing';
    const ingRefs = [];
    for (const id of Object.keys(r.needs)) {
      const chip = document.createElement('span');
      chip.className = 'ing';
      ingWrap.appendChild(chip);
      ingRefs.push({ id, chip, need: r.needs[id] });
    }
    main.appendChild(name);
    main.appendChild(ingWrap);
    const side = document.createElement('div');
    side.className = 'r-side';
    const pill = document.createElement('span');
    pill.className = 'station-pill';
    pill.textContent = r.station ? STATION_LABEL[r.station] : '徒手';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'craft-btn';
    btn.textContent = '合成';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (craftRecipe(r.id)) {
        row.classList.remove('flash');
        void row.offsetWidth;
        row.classList.add('flash');
      }
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    });
    side.appendChild(pill);
    side.appendChild(btn);
    row.appendChild(iconWrap);
    row.appendChild(main);
    row.appendChild(side);
    list.appendChild(row);
    drawDomItemIcon(icon, r.out, 30);
    ui.recipeRefs.push({ recipe: r, row, icon, ingRefs, pill, btn });
  }
  ui.invBuilt = true;
}

function initUI() {
  buildHearts();
  buildQuestList();
  buildHotbarUI();
  buildInventoryUI();
  ui.objectivesInit = false;

  // 按钮事件
  el('soundBtn').addEventListener('click', () => {
    Sound.setEnabled(!Sound.enabled);
    updateSoundUI();
    if (Sound.enabled) Sound.uiClick();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  el('bagBtn').addEventListener('click', () => {
    if (pausedByOverlay === 'inventory') closeInventory();
    else openInventory();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  el('helpBtn').addEventListener('click', () => {
    if (pausedByOverlay === 'help') closeHelp();
    else openHelp();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });
  el('invClose').addEventListener('click', () => closeInventory());
  el('helpClose').addEventListener('click', () => closeHelp());
  el('inventoryOverlay').addEventListener('pointerdown', (e) => {
    if (e.target === el('inventoryOverlay')) closeInventory();
  });
  el('helpOverlay').addEventListener('pointerdown', (e) => {
    if (e.target === el('helpOverlay')) closeHelp();
  });
  el('respawnBtn').addEventListener('click', () => {
    respawnPlayer();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  });

  // Canvas 指针事件
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearInputs);
  window.addEventListener('resize', fitShell);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInputs();
  });

  fitShell();
  updateSoundUI();
  refreshAllUI();
}

function updateSoundUI() {
  const led = el('soundLed');
  const label = el('soundLabel');
  if (led) led.classList.toggle('off', !Sound.enabled);
  if (label) label.textContent = Sound.enabled ? '音效 开' : '音效 关';
  const btn = el('soundBtn');
  if (btn) btn.setAttribute('aria-label', Sound.enabled ? '关闭音效' : '开启音效');
}

/* ------------------------- HUD 刷新 ------------------------- */

function refreshVitalsUI() {
  if (!player) return;
  const hp = Math.ceil(player.hp);
  for (let i = 0; i < ui.heartRefs.length; i++) {
    const h = ui.heartRefs[i];
    const full = hp >= (i + 1) * 10;
    const half = !full && hp > i * 10;
    h.classList.toggle('full', full);
    h.classList.toggle('half', half);
    h.classList.toggle('empty', !full && !half);
  }
  const txt = el('hpText');
  if (txt) txt.textContent = `${hp} / ${player.maxHp}`;
  const vit = document.querySelector('.vitals');
  if (vit) vit.classList.toggle('low', hp <= 30);
}

function getPhaseInfo(t, st) {
  const tt = mod(t, 1);
  if (tt < 0.22 || tt >= 0.88) return { name: '繁星子夜', temp: Math.round(7 + st.daylight * 4) };
  if (tt < 0.3) return { name: '黎明微曦', temp: Math.round(11 + st.daylight * 7) };
  if (tt < 0.44) return { name: '清晨', temp: Math.round(12 + st.daylight * 9) };
  if (tt < 0.64) return { name: '晴朗白昼', temp: Math.round(10 + st.daylight * 14) };
  if (tt < 0.78) return { name: '橘金黄昏', temp: Math.round(11 + st.daylight * 10) };
  return { name: '暮色四合', temp: 12 };
}

function formatClock(t) {
  const hr = mod(t * 24, 24);
  const hh = Math.floor(hr);
  const mm = Math.floor((hr - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function refreshSkyHud() {
  if (!player) return;
  const st = getSkyState(tod);
  const clock = formatClock(tod);
  if (clock !== ui.lastClock) {
    ui.lastClock = clock;
    el('clockText').textContent = clock;
  }
  const ph = getPhaseInfo(tod, st);
  const phaseLine = `${ph.name} · 第 ${dayCount} 天`;
  if (phaseLine !== ui.lastPhase) {
    ui.lastPhase = phaseLine;
    el('phaseText').textContent = phaseLine;
    el('skyTemp').textContent = `${ph.temp}°`;
  }
  const orb = el('skyOrb');
  if (orb) {
    orb.classList.toggle('day', st.sunAlt > 0.22);
    orb.classList.toggle('dusk', st.sunAlt <= 0.22 && st.sunAlt >= -0.12);
    orb.classList.toggle('night', st.sunAlt < -0.12);
  }
  const pct = clamp(tod, 0, 1) * 100;
  const fill = el('dayFill');
  const marker = el('dayMarker');
  if (fill) fill.style.width = pct.toFixed(2) + '%';
  if (marker) marker.style.left = pct.toFixed(2) + '%';
}

function refreshDepthAndMobs() {
  if (!player) return;
  const info = currentDepthInfo();
  const loc = info.depth <= 1 ? '地表 · 营地' : info.label;
  if (loc !== ui.lastLoc) {
    ui.lastLoc = loc;
    const locEl = el('locText');
    locEl.textContent = loc;
    locEl.classList.toggle('deep', info.depth > 8);
    el('mapDepth').textContent = info.depth <= 1 ? '地表' : `-${info.depth * 2}m`;
  }
  const alive = mobs.filter((m) => !m.gone).length;
  const mt = `夜行生物 ${alive}`;
  if (mt !== ui.lastMobs) {
    ui.lastMobs = mt;
    const me = el('mobText');
    me.textContent = mt;
    me.classList.toggle('danger', alive > 0);
  }
}

function refreshObjectivesUI() {
  if (!ui.questBuilt) return;
  const states = objectiveStates();
  let doneCount = 0;
  const wrap = el('questList');
  for (let i = 0; i < states.length; i++) {
    const row = wrap.children[i];
    if (!row) continue;
    row.classList.toggle('done', states[i].done);
    if (states[i].done) doneCount++;
    if (ui.objectivesInit && states[i].done && !ui.prevObjectiveDone[i]) {
      showToast('手记完成：' + states[i].label, 'good');
      Sound.objective();
      row.classList.remove('just-done');
      void row.offsetWidth;
      row.classList.add('just-done');
    }
    ui.prevObjectiveDone[i] = states[i].done;
  }
  el('questProgress').textContent = `${doneCount} / ${states.length}`;
  const card = document.querySelector('.quest-card');
  if (card) card.classList.toggle('all-done', doneCount === states.length);
  ui.objectivesInit = true;
}

function refreshHotbarUI() {
  if (!ui.hotbarBuilt) return;
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const ref = ui.hotbarRefs[i];
    const st = hotbar[i];
    const isSel = i === selectedSlot;
    ref.btn.classList.toggle('selected', isSel);
    ref.btn.classList.toggle('empty', !st);
    if (st) {
      const def = ITEMS[st.id];
      if (ref.canvas.dataset.item !== st.id) {
        drawDomItemIcon(ref.canvas, st.id, 38);
        ref.canvas.dataset.item = st.id;
      }
      ref.canvas.style.visibility = 'visible';
      ref.count.textContent = def.stack > 1 ? String(st.count) : '';
      ref.btn.title = `${def.name} ×${st.count} — ${def.desc}`;
      ref.btn.setAttribute('aria-label', `快捷栏 ${i + 1}：${def.name}，数量 ${st.count}`);
    } else {
      if (ref.canvas.dataset.item !== '') {
        const g = ref.canvas.getContext('2d');
        g.clearRect(0, 0, ref.canvas.width, ref.canvas.height);
        ref.canvas.dataset.item = '';
      }
      ref.canvas.style.visibility = 'hidden';
      ref.count.textContent = '';
      ref.btn.title = `快捷栏 ${i + 1}：空`;
      ref.btn.setAttribute('aria-label', `快捷栏 ${i + 1}：空`);
    }
  }
  // 当前手持提示
  const chip = el('selectedChip');
  const st = selectedStack();
  if (!st) {
    chip.innerHTML = '<b>空手</b><span>左键长按可徒手采集泥土与树木 · 按 Tab 打开合成</span>';
    return;
  }
  const def = ITEMS[st.id];
  let action = '合成材料';
  if (def.tool === 'sword') action = `左键挥砍 · 伤害 ${def.dmg}`;
  else if (def.tool === 'pick') action = `左键长按挖掘 · 速度 ×${def.speed}`;
  else if (def.use === 'heal') action = `右键饮用 · 恢复 ${def.heal / 10} 颗红心`;
  else if (st.id === 'torch') action = '右键放置 · 照亮洞穴';
  else if (def.place) action = '右键放置';
  chip.innerHTML = '';
  const nm = document.createElement('b');
  nm.textContent = `${def.name} ×${st.count}`;
  const ac = document.createElement('span');
  ac.textContent = action;
  chip.appendChild(nm);
  chip.appendChild(ac);
}

function refreshInventoryUI() {
  if (!ui.invBuilt) return;
  const station = getNearbyStations();

  const paintSlot = (ref, stack, selected) => {
    ref.btn.classList.toggle('selected', !!selected);
    ref.btn.classList.toggle('empty', !stack);
    if (stack) {
      const def = ITEMS[stack.id];
      if (ref.canvas.dataset.item !== stack.id) {
        drawDomItemIcon(ref.canvas, stack.id, 28);
        ref.canvas.dataset.item = stack.id;
      }
      ref.canvas.style.visibility = 'visible';
      ref.count.textContent = def.stack > 1 ? String(stack.count) : '';
      ref.btn.title = `${def.name} ×${stack.count} — ${def.desc}`;
    } else {
      if (ref.canvas.dataset.item !== '') {
        const g = ref.canvas.getContext('2d');
        g.clearRect(0, 0, ref.canvas.width, ref.canvas.height);
        ref.canvas.dataset.item = '';
      }
      ref.canvas.style.visibility = 'hidden';
      ref.count.textContent = '';
      ref.btn.title = ref.kind === 'hot' ? `快捷栏 ${ref.idx + 1}：空` : `背包 ${ref.idx + 1}：空`;
    }
  };

  for (let i = 0; i < HOTBAR_SIZE; i++) {
    paintSlot(ui.invHotbarRefs[i], hotbar[i], i === selectedSlot);
    ui.invHotbarRefs[i].key.textContent = String(i + 1);
  }
  for (let i = 0; i < BACKPACK_SIZE; i++) paintSlot(ui.invBackpackRefs[i], backpack[i], false);

  // 当前手持说明
  const st = selectedStack();
  const info = el('selectedInfo');
  info.innerHTML = '';
  const siTitle = document.createElement('div');
  siTitle.className = 'si-title';
  const siDesc = document.createElement('div');
  siDesc.className = 'si-desc';
  if (st) {
    const def = ITEMS[st.id];
    siTitle.textContent = `当前手持：${def.name} ×${st.count}`;
    siDesc.textContent = def.desc;
  } else {
    siTitle.textContent = '当前手持：空手';
    siDesc.textContent = '左键长按可以徒手砍树、挖泥土。合成木镐后才能开采岩石与矿脉。';
  }
  info.appendChild(siTitle);
  info.appendChild(siDesc);

  // 附近设施
  const stRow = el('stationRow');
  stRow.innerHTML = '';
  const chip1 = document.createElement('span');
  chip1.className = 'station-chip ' + (station.workbench ? 'ok' : 'off');
  chip1.innerHTML = `<i></i>工作台：${station.workbench ? '附近可用' : '未靠近'}`;
  const chip2 = document.createElement('span');
  chip2.className = 'station-chip ' + (station.furnace ? 'ok' : 'off');
  chip2.innerHTML = `<i></i>熔炉：${station.furnace ? '附近可用' : '未靠近'}`;
  const tip = document.createElement('span');
  tip.className = 'station-tip';
  tip.textContent = '靠近 5 格内自动生效';
  stRow.appendChild(chip1);
  stRow.appendChild(chip2);
  stRow.appendChild(tip);

  // 配方动态高亮
  for (const ref of ui.recipeRefs) {
    const r = ref.recipe;
    const chk = canCraft(r);
    ref.row.classList.toggle('can', chk.ok);
    ref.row.classList.toggle('locked', !chk.ok);
    for (const ing of ref.ingRefs) {
      const have = countItem(ing.id);
      const ok = have >= ing.need;
      ing.chip.textContent = `${ITEMS[ing.id].name} ${Math.min(have, 999)}/${ing.need}`;
      ing.chip.classList.toggle('ok', ok);
    }
    const stationOk = !r.station || station[r.station];
    ref.pill.classList.toggle('ok', stationOk);
    ref.btn.disabled = !chk.ok;
    if (chk.ok) ref.btn.textContent = '合成';
    else if (chk.reason === 'station') ref.btn.textContent = `需${STATION_LABEL[r.station]}`;
    else if (chk.reason === 'mats') ref.btn.textContent = '材料不足';
    else ref.btn.textContent = '背包已满';
    ref.row.title = chk.ok ? '点击合成' : chk.reason === 'station' ? `把${STATION_LABEL[r.station]}放在身边 5 格内` : chk.reason === 'mats' ? '材料不足' : '背包空间不足';
  }
}

function refreshAllUI() {
  refreshVitalsUI();
  refreshSkyHud();
  refreshDepthAndMobs();
  refreshObjectivesUI();
  refreshHotbarUI();
  if (ui.invBuilt) refreshInventoryUI();
}

/* ------------------------- 弹层控制 ------------------------- */

function clearInputs() {
  for (const k of Object.keys(keys)) delete keys[k];
  mouse.leftDown = false;
  mouse.rightDown = false;
  mouse.inside = false;
  mining.active = false;
}

function openInventory() {
  if (!player || player.dead) return;
  if (pausedByOverlay === 'help') closeHelp();
  pausedByOverlay = 'inventory';
  clearInputs();
  refreshInventoryUI();
  el('inventoryOverlay').classList.remove('hidden');
  Sound.uiClick();
}

function closeInventory() {
  if (pausedByOverlay !== 'inventory') return;
  pausedByOverlay = null;
  el('inventoryOverlay').classList.add('hidden');
  clearInputs();
  refreshAllUI();
  Sound.uiClick();
}

function openHelp() {
  if (!player || player.dead) return;
  if (pausedByOverlay === 'inventory') closeInventory();
  pausedByOverlay = 'help';
  clearInputs();
  el('helpOverlay').classList.remove('hidden');
  Sound.uiClick();
}

function closeHelp() {
  if (pausedByOverlay !== 'help') return;
  pausedByOverlay = null;
  el('helpOverlay').classList.add('hidden');
  clearInputs();
  Sound.uiClick();
}

function showDeathOverlay() {
  if (pausedByOverlay === 'inventory') closeInventory();
  if (pausedByOverlay === 'help') closeHelp();
  pausedByOverlay = null;
  clearInputs();
  const info = currentDepthInfo();
  const desc = el('deathDesc');
  if (desc) {
    const where = info.depth <= 1 ? '营地附近的地表' : `${info.label.split(' · ')[0]} ${info.text}`;
    desc.textContent = `你倒在了${where}。黑暗吞没了火光，但背包里的物品完好无损。`;
  }
  el('deathOverlay').classList.remove('hidden');
}

function hideDeathOverlay() {
  el('deathOverlay').classList.add('hidden');
}

/* ------------------------- 输入事件 ------------------------- */

function updateMouseFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return;
  mouse.x = clamp(((e.clientX - r.left) / r.width) * VIEW_W, 0, VIEW_W);
  mouse.y = clamp(((e.clientY - r.top) / r.height) * VIEW_H, 0, VIEW_H);
}

function onPointerMove(e) {
  mouse.inside = true;
  updateMouseFromEvent(e);
}

function onPointerLeave() {
  mouse.inside = false;
  mouse.leftDown = false;
  mouse.rightDown = false;
}

function onPointerDown(e) {
  if (!player || player.dead || pausedByOverlay) return;
  e.preventDefault();
  Sound.resume();
  mouse.inside = true;
  updateMouseFromEvent(e);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) { /* 指针捕获失败时仍可依靠 window 上的 pointerup */ }
  if (e.button === 0) {
    mouse.leftDown = true;
    const def = selectedDef();
    if (def && def.tool === 'sword') trySwordAttack();
  } else if (e.button === 2) {
    mouse.rightDown = true;
    tryRightAction();
  }
}

function onPointerUp(e) {
  if (e.button === 0) mouse.leftDown = false;
  if (e.button === 2) mouse.rightDown = false;
}

function onWheel(e) {
  if (!player || player.dead || pausedByOverlay) return;
  e.preventDefault();
  const dir = e.deltaY > 0 ? 1 : -1;
  selectSlot((selectedSlot + dir + HOTBAR_SIZE) % HOTBAR_SIZE);
}

function selectSlot(i) {
  selectedSlot = clamp(i, 0, HOTBAR_SIZE - 1);
  refreshHotbarUI();
  if (pausedByOverlay === 'inventory') refreshInventoryUI();
}

function onKeyDown(e) {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (!player) return;

  if (e.code === 'Tab' || e.code === 'KeyE') {
    e.preventDefault();
    if (e.repeat || player.dead) return;
    Sound.resume();
    if (pausedByOverlay === 'inventory') closeInventory();
    else {
      if (pausedByOverlay === 'help') closeHelp();
      openInventory();
    }
    return;
  }
  if (e.code === 'Escape') {
    if (pausedByOverlay === 'inventory') closeInventory();
    else if (pausedByOverlay === 'help') closeHelp();
    return;
  }
  if (e.code === 'Space' && player.dead) {
    e.preventDefault();
    if (!e.repeat) respawnPlayer();
    return;
  }
  if (pausedByOverlay) return;
  if (player.dead) return;

  if (e.code.indexOf('Digit') === 0) {
    const n = Number(e.code.slice(5));
    if (n >= 1 && n <= 9) {
      e.preventDefault();
      if (!e.repeat) {
        selectSlot(n - 1);
        Sound.resume();
      }
    }
    return;
  }
  if (e.code === 'KeyA' || e.code === 'KeyD' || e.code === 'KeyW' || e.code === 'KeyS' ||
      e.code === 'Space' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
    e.preventDefault();
    Sound.resume();
    if ((e.code === 'KeyW' || e.code === 'Space' || e.code === 'ArrowUp') && !keys[e.code]) {
      player.jumpBuffer = 0.13;
    }
    keys[e.code] = true;
    if (e.code === 'KeyS') keys.KeyS = true;
  }
}

function onKeyUp(e) {
  keys[e.code] = false;
}

/* ------------------------- 周期 UI 更新 ------------------------- */

function updateUiTick(dt) {
  ui.acc += dt;
  if (ui.acc < 0.1) return;
  ui.acc = 0;
  refreshSkyHud();
  refreshDepthAndMobs();
  drawMinimap();
}