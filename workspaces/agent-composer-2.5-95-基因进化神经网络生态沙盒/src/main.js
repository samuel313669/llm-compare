// ───────────────────────── 初始化、主循环、鼠标/键盘交互与测试 API ─────────────────────────
let lastFrame = 0;
let simAccumulator = 0;
let fpsSmooth = 60;
let paintAcc = 0;

// ───────── 重置生态（种子可复现） ─────────
function resetEcosystem(seedStr) {
  resetSimulation(seedStr);
  rootCache.clear();
  cachedPhylo = null;
  UI.selectedId = null;
  S.selectedDeath = null;
  V.mouse.down = false; V.mouse.dragging = false; V.hoverId = null;
  V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: Math.max(V.vw / S.W, V.vh / S.H) };
  V.freeMode = true;
  snapCameraToWorld();
  simAccumulator = 0;
  $('seed-input').value = S.seed;
  updateMonitorStructure();
  updateUI();
  notify(`生态已重置 · 种子「${S.seed}」 · 初始 ${S.creatures.length} 个个体 / ${S.plants.length} 株植物`);
}

// ───────── 画布交互 ─────────
function spawnFoodAt(wx, wy, big) {
  if (S.plants.length >= CFG.MAX_PLANTS) {
    notifyOnce('植物数量已达上限，等待被啃食或凋零后再播撒', 'warm');
    return 0;
  }
  const n = big ? 8 : 3;
  let spawned = 0;
  for (let i = 0; i < n; i++) {
    let ok = false, x = wx, y = wy;
    for (let t = 0; t < 10 && !ok; t++) {
      const a = S.simRng() * TAU, d = (big ? 12 : 6) + S.simRng() * (big ? 56 : 38);
      x = clamp(wx + Math.cos(a) * d, 20, S.W - 20);
      y = clamp(wy + Math.sin(a) * d, 20, S.H - 20);
      ok = !isWater(x, y);
    }
    if (!ok) continue;
    const p = spawnPlant(x, y, { mature: false, big: S.simRng() < 0.25 });
    if (p) {
      spawned++;
      ringFx(x, y, 12, 'rgba(190,245,130,0.7)', 1.4, 0.4);
      sparkBurst(x, y, 2, 'rgba(210,250,150,0.85)', 26, 1.5);
    }
  }
  if (big && spawned) addFloater(wx, wy - 8, `+${spawned} 食物`, '#bef264');
  return spawned;
}

function bindCanvasInput() {
  const cvs = V.canvas;

  const updMouse = (e) => {
    const rect = cvs.getBoundingClientRect();
    V.mouse.sx = e.clientX - rect.left;
    V.mouse.sy = e.clientY - rect.top;
    const w = screenToWorld(V.mouse.sx, V.mouse.sy);
    V.mouse.wx = w.x; V.mouse.wy = w.y;
    V.mouse.inside = true;
  };

  cvs.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    updMouse(e);
    const m = V.mouse;
    m.down = true; m.moved = false; m.dragging = false;
    m.downSX = m.sx; m.downSY = m.sy;
    m.downCam = { x: V.camTarget.x, y: V.camTarget.y };
    m.hitOnDown = null;
    m.paintLast = 0;
    if (e.button === 2) { // 右键：始终用于平移视角
      m.hitOnDown = 'pan';
      cvs.setPointerCapture && cvs.setPointerCapture(e.pointerId);
      return;
    }
    const tool = UI.tool;
    if (tool === 'select') {
      const hit = creatureAtScreen(m.sx, m.sy);
      if (hit) {
        m.hitOnDown = hit.id;
        selectCreature(hit);
      } else {
        cvs.setPointerCapture && cvs.setPointerCapture(e.pointerId);
      }
    } else if (tool === 'food') {
      spawnFoodAt(m.wx, m.wy, true);
      m.paintLast = performance.now();
    } else if (tool === 'rock') {
      const res = placeRock(m.wx, m.wy);
      if (!res.ok) {
        const reasons = { water: '这里是水域，岩石无法放置', max: `岩石数量已达上限（${CFG.MAX_ROCKS} 块）`, overlap: '与已有岩石距离过近', bounds: '超出可放置区域' };
        notify('无法放置岩石：' + (reasons[res.reason] || res.reason), 'warn');
      }
    } else if (tool === 'cold') {
      addColdZone(m.wx, m.wy, 150, 2.8);
      m.paintLast = performance.now();
    }
    if (!m.hitOnDown && tool !== 'select') cvs.setPointerCapture && cvs.setPointerCapture(e.pointerId);
  });

  cvs.addEventListener('pointermove', (e) => {
    updMouse(e);
    const m = V.mouse;
    const now = performance.now();
    if (UI.tool === 'select') {
      const hit = creatureAtScreen(m.sx, m.sy);
      V.hoverId = hit ? hit.id : null;
      cvs.style.cursor = hit ? 'pointer' : '';
    } else {
      V.hoverId = null;
      cvs.style.cursor = '';
    }
    if (!m.down) return;
    const dx = m.sx - m.downSX, dy = m.sy - m.downSY;
    if (Math.hypot(dx, dy) > 5) m.moved = true;

    if (UI.tool === 'select') {
      const panning = m.hitOnDown === 'pan' || m.hitOnDown == null;
      if (panning && m.moved) {
        if (getSelected()) clearSelection(true);
        m.dragging = true;
        cvs.classList.add('dragging');
        const zoom = V.cam.zoom;
        V.camTarget.x = m.downCam.x - dx / zoom;
        V.camTarget.y = m.downCam.y - dy / zoom;
        V.camTarget.zoom = V.cam.zoom;
        clampCameraTarget(V.camTarget);
        V.cam.x = V.camTarget.x; V.cam.y = V.camTarget.y;
      }
    } else if (UI.tool === 'food') {
      if (now - m.paintLast > 55) {
        spawnFoodAt(m.wx, m.wy, false);
        m.paintLast = now;
      }
    } else if (UI.tool === 'cold') {
      if (now - m.paintLast > 420) {
        addColdZone(m.wx, m.wy, 145, 2.4);
        m.paintLast = now;
      }
    }
  });

  const endPointer = (e) => {
    const m = V.mouse;
    if (!m.down) return;
    const wasDragging = m.dragging;
    const hit = m.hitOnDown;
    const moved = m.moved;
    m.down = false; m.dragging = false; m.hitOnDown = null;
    cvs.classList.remove('dragging');
    if (UI.tool === 'select' && !wasDragging && !moved) {
      if (hit == null) {
        // 点击空白：退出跟踪 / 全景
        if (getSelected() || V.cam.zoom > V.baseZoom * 1.02) clearSelection(false);
      }
    }
  };
  cvs.addEventListener('pointerup', endPointer);
  cvs.addEventListener('pointercancel', endPointer);
  cvs.addEventListener('pointerleave', () => { V.mouse.inside = false; V.hoverId = null; });
  cvs.addEventListener('pointerenter', updMouse);

  cvs.addEventListener('wheel', (e) => {
    e.preventDefault();
    updMouse(e);
    const factor = e.deltaY < 0 ? 1.13 : 1 / 1.13;
    if (getSelected()) {
      UI.followZoomMul = clamp(UI.followZoomMul * factor, 1.15, 3.8);
    } else {
      const before = screenToWorld(V.mouse.sx, V.mouse.sy);
      const nz = clamp(V.camTarget.zoom * factor, V.baseZoom, V.baseZoom * 4);
      V.camTarget.zoom = nz;
      V.camTarget.x = before.x - (V.mouse.sx - V.vw / 2) / nz;
      V.camTarget.y = before.y - (V.mouse.sy - V.vh / 2) / nz;
      clampCameraTarget(V.camTarget);
      V.cam.x = V.camTarget.x; V.cam.y = V.camTarget.y; V.cam.zoom = nz;
      V.freeMode = true;
    }
  }, { passive: false });

  cvs.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      setPaused(!UI.paused);
    } else if (e.key === '1') setSpeed(1);
    else if (e.key === '2') setSpeed(3);
    else if (e.key === '3') setSpeed(10);
    else if (e.key === 'Escape') {
      if (getSelected()) clearSelection(false);
      else {
        V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
        V.freeMode = true;
      }
    }
  });
}

function handleResize() {
  if (!V.canvas) return;
  const oldBase = V.baseZoom;
  resizeView(true);
  if (!S.world) return;
  V.baseZoom = Math.max(V.vw / S.W, V.vh / S.H);
  if (!getSelected()) {
    if (Math.abs(V.camTarget.zoom - oldBase) < 0.002) {
      V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
      V.cam = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
    } else {
      V.camTarget.zoom = clamp(V.camTarget.zoom, V.baseZoom, V.baseZoom * 4);
      clampCameraTarget(V.camTarget);
    }
  }
}

// ───────── 主循环 ─────────
function frame(now) {
  requestAnimationFrame(frame);
  let dtReal = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!(dtReal > 0)) dtReal = 1 / 60;
  if (dtReal > 0.06) dtReal = 0.06;
  if (!S.ready) return;
  fpsSmooth = fpsSmooth * 0.92 + (1 / Math.max(dtReal, 0.001)) * 0.08;

  if (!UI.paused) {
    simAccumulator += dtReal * UI.speed;
    const step = CFG.STEP_DT;
    let steps = 0;
    while (simAccumulator >= step && steps < 18) {
      stepSimulation(step);
      simAccumulator -= step;
      steps++;
    }
    if (simAccumulator > step * 6) simAccumulator = step * 6;
  }
  updateCamera(dtReal);
  renderFrame(dtReal);
  uiAcc += dtReal;
  if (uiAcc >= 0.12) { uiAcc = 0; updateUI(); }
  drawDashboard(V.realTime, dtReal);
}

// ───────── 测试 / 调试 API ─────────
function selectedSummary() {
  const c = getSelected();
  if (!c) return null;
  return {
    id: c.id, species: c.species.key, gen: c.gen, familyId: c.familyId, parentId: c.parentId,
    x: c.x, y: c.y, r: c.r, angle: c.angle, energy: c.energy, capacity: c.capacity, threshold: c.threshold,
    age: c.age, offspring: c.offspring, kills: c.kills, meals: c.meals, state: c.state,
    genes: { ...c.genes }, brainDims: [c.brain.nInputs, c.brain.nHidden, 2], weights: c.brain.weightCount,
    senseRange: c.senseRange, rayCount: c.species.rays,
    target: c.senseTarget ? { kind: c.senseTarget.kind, id: c.senseTarget.id, prox: c.senseTarget.prox } : null
  };
}

function ancestorChainOf(id) {
  const out = [];
  let node = S.lineage.byId.get(id);
  let guard = 0;
  while (node && guard++ < 5000) {
    out.push({ id: node.id, familyId: node.familyId, gen: node.gen, species: node.species, parentId: node.parentId, alive: node.alive, birthT: node.birthT, deathT: node.deathT });
    if (node.parentId == null) break;
    node = S.lineage.byId.get(node.parentId);
  }
  out.reverse();
  return out;
}

const EvoAPI = {
  get ready() { return S.ready; },
  get state() { return S; },
  get view() { return V; },
  snapshot() {
    const cs = countSpecies();
    const si = seasonInfo(S.simTime, S.iceStrength);
    return {
      seed: S.seed, simTime: S.simTime, paused: UI.paused, speed: UI.speed, tool: UI.tool,
      counts: cs, season: { name: si.name, short: si.short, idx: si.idx, frac: si.frac, year: si.year, tempC: si.tempC, tempBase: si.tempBase, growth: si.growth },
      selectedId: UI.selectedId, selected: selectedSummary(),
      camera: { ...V.cam }, camTarget: { ...V.camTarget }, baseZoom: V.baseZoom, followZoomMul: UI.followZoomMul,
      params: { ...S.params }, events: { foodRain: { ...S.events.foodRain }, iceAge: { ...S.events.iceAge } },
      iceStrength: S.iceStrength, rocks: S.rocks.length, plants: S.plants.length, creatures: S.creatures.length,
      coldZones: S.coldZones.length, particles: S.particles.length, stats: { ...S.stats },
      lineageNodes: S.lineage.nodes.length, dockTab: UI.dockTab, dockCollapsed: UI.dockCollapsed,
      world: { w: S.W, h: S.H, lakes: S.world.lakes.length, waterCells: S.world.water.reduce((a, b) => a + b, 0), cols: S.world.cols, rows: S.world.rows },
      fps: fpsSmooth
    };
  },
  creaturesList() {
    return S.creatures.map((c) => ({
      id: c.id, species: c.species.key, x: c.x, y: c.y, angle: c.angle, gen: c.gen, familyId: c.familyId, parentId: c.parentId,
      energy: c.energy, capacity: c.capacity, threshold: c.threshold, hp: c.hp, age: c.age, offspring: c.offspring, kills: c.kills, meals: c.meals,
      genes: { ...c.genes }, state: c.state, alive: c.alive, r: c.r, maxSpeed: c.maxSpeed, senseRange: c.senseRange,
      rayCount: c.species.rays, brainDims: [c.brain.nInputs, c.brain.nHidden, 2], weights: c.brain.weightCount,
      brainHash: (() => { let h = 0; for (let i = 0; i < c.brain.w1.length; i += 7) h = (h * 31 + Math.round(c.brain.w1[i] * 1000)) | 0; return h; })()
    }));
  },
  screenPosOf(id) {
    const c = S.creatures.find((o) => o.id === id && o.alive);
    if (!c) return null;
    return worldToScreen(c.x, c.y);
  },
  plantsInfo() {
    let sum = 0;
    for (const p of S.plants) sum += p.grow;
    return { count: S.plants.length, avgGrow: S.plants.length ? sum / S.plants.length : 0, waterPlants: S.plants.filter((p) => isWater(p.x, p.y)).length };
  },
  brainSnapshot() {
    const c = getSelected();
    if (!c) return null;
    return {
      id: c.id, dims: [c.brain.nInputs, c.brain.nHidden, 2], rays: c.species.rays, input: Array.from(c.brain.input),
      hidden: Array.from(c.brain.hidden), output: Array.from(c.brain.output), weights: c.brain.weightCount,
      target: c.senseTarget ? { kind: c.senseTarget.kind, id: c.senseTarget.id, prox: c.senseTarget.prox } : null,
      raysInfo: c.rays.map((r) => ({ dist: r.dist, hitType: r.hitType })), state: c.state
    };
  },
  series() { return { t: S.series.t.slice(), plant: S.series.plant.slice(), herb: S.series.herb.slice(), carn: S.series.carn.slice() }; },
  phylogeny() {
    const d = computePhylogeny();
    return { rootsCount: d.rootsCount, livingTotal: d.livingTotal, maxGen: d.maxGen, shownNodes: d.shownNodes, shownRoots: d.shownRoots, maxDepth: d.maxDepth, totalNodes: d.totalNodes, dominant: computeDominantFamilies(8).list };
  },
  lineOf(id) { const c = S.creatures.find((o) => o.id === id); return c ? c.lineageNode : null; },
  lineageOf(id) { return ancestorChainOf(id); },
  lineageNode(id) { const n = S.lineage.byId.get(id); return n ? { ...n } : null; },
  lineageAll() { return S.lineage.nodes.map((n) => ({ id: n.id, parentId: n.parentId, species: n.species, familyId: n.familyId, gen: n.gen, hue: n.hue, alive: n.alive, birthT: n.birthT, deathT: n.deathT, cause: n.cause })); },
  // 控制
  setPaused(p) { setPaused(p); return UI.paused; },
  setSpeed(n) { setSpeed(n); return UI.speed; },
  setTool(t) { setTool(t); return UI.tool; },
  setParam(key, v) {
    const map = { mutation: ['rng-mutation', 'val-mutation'], growth: ['rng-growth', 'val-growth'], metabolism: ['rng-metabolism', 'val-metabolism'] };
    if (!map[key]) return null;
    const el = $(map[key][0]);
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return S.params[key];
  },
  selectCreature(id) { const c = S.creatures.find((o) => o.id === id && o.alive); return c ? selectCreature(c) : false; },
  deselect() { clearSelection(true); },
  selectAtScreen(sx, sy) { const c = creatureAtScreen(sx, sy); if (c) { selectCreature(c); return c.id; } return null; },
  triggerEvent(name) {
    if (name === 'foodRain') triggerFoodRain(false);
    else if (name === 'iceAge') triggerIceAge(false);
    else if (name === 'addHerb') return addSupplement('herb', 12);
    else if (name === 'addCarn') return addSupplement('carn', 6);
  },
  placeRock(x, y, r) { return placeRock(x, y, r); },
  addColdZone(x, y, r, dur) { return !!addColdZone(x, y, r, dur); },
  spawnFoodAt(x, y, big) { return spawnFoodAt(x, y, big !== false); },
  advance(sec) { const t = advanceSimulation(sec); updateUI(); return t; },
  reset(seed) { resetEcosystem(seed || S.seed); return S.seed; },
  randomSeedStr, exportSeedData,
  setDockTab(tab) { setDockTab(tab); },
  toggleDockCollapse(force) { toggleDockCollapse(force); },
  toggleLeftCollapse(force) { toggleLeftCollapse(force); },
  setSeasonProgress(fracInSeason) {
    // 便于测试：直接跳到指定季节进度（不改变年份逻辑）
    const targetSp = clamp(fracInSeason, 0, 3.999);
    const cur = ((S.simTime / CFG.SEASON_LEN + CFG.START_SEASON_POS) % 4 + 4) % 4;
    S.simTime += (targetSp - cur) * CFG.SEASON_LEN;
    return seasonInfo(S.simTime, S.iceStrength).name;
  },
  canvasStats(canvasId) {
    const cvs = $(canvasId);
    if (!cvs) return null;
    const g = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    if (!w || !h) return null;
    const d = g.getImageData(0, 0, w, h).data;
    let nonBlank = 0, sum = 0, lumaVar = 0, n = 0;
    const step = Math.max(4, Math.floor(d.length / 40000 / 4) * 4);
    for (let i = 0; i < d.length; i += step) {
      const a = d[i + 3];
      if (a > 8) nonBlank++;
      const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * (a / 255);
      sum += l; n++;
    }
    const mean = sum / Math.max(1, n);
    for (let i = 0; i < d.length; i += step * 3) {
      const a = d[i + 3];
      const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * (a / 255);
      lumaVar += (l - mean) * (l - mean);
    }
    return { width: w, height: h, nonBlankRatio: nonBlank / Math.max(1, n), meanLuma: mean, lumaStd: Math.sqrt(lumaVar / Math.max(1, n / 3)), sampleCount: n };
  }
};
window.EvoSphere = EvoAPI;

// ───────── 启动 ─────────
function init() {
  V.canvas = $('world');
  V.ctx = V.canvas.getContext('2d');
  buildSprites();
  buildFlakes();
  resizeView(false);
  const urlSeed = new URLSearchParams(location.search).get('seed');
  S.seed = urlSeed ? urlSeed.trim().slice(0, 24) : 'evo-2026';
  resetSimulation(S.seed);
  snapCameraToWorld();
  initMonitorDom();
  initControls();
  setTool('select');
  updatePlayUI();
  bindCanvasInput();
  window.addEventListener('resize', handleResize);
  updateMonitorStructure();
  updateUI();
  UI.paused = true;
  updatePlayUI();
  S.ready = true;
  lastFrame = performance.now();
  requestAnimationFrame((t) => { lastFrame = t; frame(t); });
  setTimeout(() => notify('欢迎来到 EvoSphere：青绿食草者与赤红捕食者已在四季草甸中就位。点击任意生物透视它的大脑。'), 350);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();