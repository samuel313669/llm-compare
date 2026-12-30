import {
  ALGORITHM_IDS,
  ALGORITHM_META,
  isSorted,
} from './sorters.mjs';
import { generateDistribution, DISTRIBUTIONS } from './distributions.mjs';
import { SortRunner } from './engine.mjs';
import { drawBars, drawDisk, drawScatter, stepToHighlights } from './visual.mjs';
import { highlightForStep, PSEUDOCODE } from './pseudocode.mjs';
import { SortAudio } from './audio.mjs';
import { RaceArena } from './race.mjs';

function mountSortArena(root) {
  const state = {
    mode: 'teach',
    visual: 'bars',
    array: [],
    maxVal: 1,
    algo: 'merge',
    dist: 'random',
    n: 60,
    speed: 25,
    sortedSet: new Set(),
    verifyIndex: -1,
    pseudoLine: 0,
    running: false,
  };

  const audio = new SortAudio();
  let teachRunner = new SortRunner({
    onStep: (s) => onTeachStep(s),
    onDone: () => {
      state.running = false;
      syncControls();
    },
    onIdle: () => {
      state.running = false;
      syncControls();
    },
  });

  const race = new RaceArena({
    onLaneStep: (lane, s) => onRaceStep(lane, s),
    onLaneFinish: (lane, rank) => paintRaceBadge(lane, rank),
    onRaceEnd: () => {
      state.running = false;
      syncControls();
    },
  });

  root.innerHTML = buildShellHtml();
  const els = {
    modeTeach: root.querySelector('[data-mode=teach]'),
    modeRace: root.querySelector('[data-mode=race]'),
    teachPanel: root.querySelector('#teach-panel'),
    racePanel: root.querySelector('#race-panel'),
    mainCanvas: root.querySelector('#main-canvas'),
    pseudo: root.querySelector('#pseudo'),
    cmp: root.querySelector('#stat-compares'),
    reads: root.querySelector('#stat-reads'),
    writes: root.querySelector('#stat-writes'),
    badges: root.querySelector('#complexity-badges'),
    algo: root.querySelector('#algo-select'),
    visual: root.querySelector('#visual-select'),
    n: root.querySelector('#size-range'),
    speed: root.querySelector('#speed-range'),
    dist: root.querySelector('#dist-select'),
    btnStart: root.querySelector('#btn-start'),
    btnPause: root.querySelector('#btn-pause'),
    btnReset: root.querySelector('#btn-reset'),
    btnMute: root.querySelector('#btn-mute'),
    raceCanvases: [...root.querySelectorAll('.race-canvas')],
    raceSelects: [...root.querySelectorAll('.race-algo')],
    raceBadges: [...root.querySelectorAll('.race-rank')],
    raceStats: [...root.querySelectorAll('.race-stats')],
  };

  fillAlgoSelect(els.algo);
  els.raceSelects.forEach((sel, i) => fillAlgoSelect(sel, ALGORITHM_IDS[i % ALGORITHM_IDS.length]));
  DISTRIBUTIONS.forEach((d) => {
    const o = document.createElement('option');
    o.value = d.id;
    o.textContent = d.label;
    els.dist.appendChild(o);
  });

  function fillAlgoSelect(sel, selected) {
    sel.innerHTML = '';
    ALGORITHM_IDS.forEach((id) => {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = ALGORITHM_META[id].name;
      if (id === selected) o.selected = true;
      sel.appendChild(o);
    });
  }

  function regen() {
    state.n = Number(els.n.value);
    state.dist = els.dist.value;
    state.array = generateDistribution(state.n, state.dist);
    state.maxVal = Math.max(...state.array, 1);
    state.sortedSet.clear();
    state.verifyIndex = -1;
    paintTeach();
  }

  function paintTeach(step) {
    const canvas = els.mainCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const opts = {
      width: rect.width,
      height: rect.height,
      highlights: stepToHighlights(step),
      sortedSet: state.sortedSet,
      verifyIndex: step?.kind === 'verify' ? step.verifyIndex : -1,
      maxVal: state.maxVal,
    };
    if (state.visual === 'disk') drawDisk(ctx, state.array, opts);
    else if (state.visual === 'scatter') drawScatter(ctx, state.array, opts);
    else drawBars(ctx, state.array, opts);
  }

  function onTeachStep(s) {
    state.array = s.array;
    if (s.kind === 'markSorted') s.indices.forEach((i) => state.sortedSet.add(i));
    if (s.kind === 'verify') state.verifyIndex = s.verifyIndex ?? s.indices[0];
    state.pseudoLine = highlightForStep(state.algo, s, state.pseudoLine);
    renderPseudo();
    els.cmp.textContent = String(s.stats.compares);
    els.reads.textContent = String(s.stats.reads);
    els.writes.textContent = String(s.stats.writes);
    const hi = s.indices?.[0];
    if (hi != null && s.kind !== 'verify') audio.playStep(s.kind, state.array[hi], state.maxVal);
    if (s.kind === 'verify') audio.playVerifyNote(state.verifyIndex, state.array.length);
    paintTeach(s);
  }

  function renderPseudo() {
    const lines = PSEUDOCODE[state.algo] || [];
    els.pseudo.innerHTML = lines
      .map((line, i) => {
        const cls = i === state.pseudoLine ? 'line active' : 'line';
        return `<div class="${cls}">${line.replace(/</g, '&lt;')}</div>`;
      })
      .join('');
  }

  function renderBadges() {
    const m = ALGORITHM_META[state.algo];
    els.badges.innerHTML = `<span class="badge">${m.time}</span><span class="badge">${m.space}</span>`;
  }

  function onRaceStep(lane, s) {
    const canvas = els.raceCanvases[lane];
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const maxVal = Math.max(...s.array, 1);
    drawBars(ctx, s.array, {
      width: rect.width,
      height: rect.height,
      highlights: stepToHighlights(s),
      maxVal,
    });
    els.raceStats[lane].textContent = `比较 ${s.stats.compares} · 读写 ${s.stats.reads}/${s.stats.writes}`;
    const idx = s.indices?.[0];
    if (idx != null) audio.playStep(s.kind, s.array[idx], maxVal);
  }

  function paintRaceBadge(lane, rank) {
    const medals = ['🥇', '🥈', '🥉', '4️⃣'];
    els.raceBadges[lane].textContent = medals[rank - 1] || `#${rank}`;
  }

  function syncControls() {
    els.btnPause.textContent = teachRunner.state === 'paused' ? '继续' : '暂停';
    els.btnStart.disabled = state.running;
  }

  function setMode(mode) {
    state.mode = mode;
    els.modeTeach.classList.toggle('active', mode === 'teach');
    els.modeRace.classList.toggle('active', mode === 'race');
    els.teachPanel.hidden = mode !== 'teach';
    els.racePanel.hidden = mode !== 'race';
  }

  els.modeTeach.addEventListener('click', () => setMode('teach'));
  els.modeRace.addEventListener('click', () => setMode('race'));
  els.visual.addEventListener('change', () => {
    state.visual = els.visual.value;
    paintTeach();
  });
  els.algo.addEventListener('change', () => {
    state.algo = els.algo.value;
    renderBadges();
    renderPseudo();
  });
  els.n.addEventListener('input', () => {
    regen();
  });
  els.dist.addEventListener('change', () => regen());
  els.speed.addEventListener('input', () => {
    state.speed = mapSpeed(Number(els.speed.value));
  });

  els.btnStart.addEventListener('click', async () => {
    audio.ensure();
    state.speed = mapSpeed(Number(els.speed.value));
    state.running = true;
    syncControls();
    if (state.mode === 'teach') {
      state.sortedSet.clear();
      state.verifyIndex = -1;
      state.algo = els.algo.value;
      renderBadges();
      if (!state.array.length) regen();
      teachRunner.setSpeedMs(state.speed);
      await teachRunner.start(state.algo, state.array.slice());
    } else {
      const ids = els.raceSelects.map((s) => s.value);
      race.setAlgorithms(ids);
      regen();
      els.raceBadges.forEach((b) => (b.textContent = ''));
      await race.start(state.array, state.speed);
    }
  });

  els.btnPause.addEventListener('click', () => {
    if (state.mode === 'teach') {
      if (teachRunner.state === 'paused') teachRunner.resume();
      else teachRunner.pause();
    } else if (race._paused) race.resumeAll();
    else race.pauseAll();
    syncControls();
  });

  els.btnReset.addEventListener('click', () => {
    teachRunner.reset();
    race.reset();
    state.sortedSet.clear();
    state.verifyIndex = -1;
    state.running = false;
    regen();
    els.raceBadges.forEach((b) => (b.textContent = ''));
    els.raceStats.forEach((s) => (s.textContent = ''));
    syncControls();
  });

  els.btnMute.addEventListener('click', () => {
    audio.setMuted(!audio.muted);
    els.btnMute.textContent = audio.muted ? '🔇' : '🔊';
  });

  window.addEventListener('resize', () => paintTeach());

  regen();
  renderBadges();
  renderPseudo();
  syncControls();

  return {
    getState: () => ({ ...state, isSorted: isSorted(state.array) }),
    regen,
    paintTeach,
    teachRunner,
    race,
    audio,
  };
}

function mapSpeed(slider) {
  if (slider >= 95) return 0;
  if (slider <= 5) return 400;
  return Math.round(400 - (slider / 100) * 380);
}

function buildShellHtml() {
  return `
<div class="top">
  <h1>SortArena Studio</h1>
  <div class="mode-toggle">
    <button type="button" data-mode="teach" class="active">单屏教学</button>
    <button type="button" data-mode="race">4 宫格竞技</button>
  </div>
  <button type="button" id="btn-mute" class="icon">🔊</button>
</div>
<div class="controls">
  <label>算法 <select id="algo-select"></select></label>
  <label>视觉 <select id="visual-select">
    <option value="bars">经典条形柱</option>
    <option value="disk">彩虹圆盘</option>
    <option value="scatter">散点图</option>
  </select></label>
  <label>规模 <input id="size-range" type="range" min="15" max="200" value="60"/></label>
  <label>速度 <input id="speed-range" type="range" min="0" max="100" value="55"/></label>
  <label>数据 <select id="dist-select"></select></label>
  <button type="button" id="btn-start">开始</button>
  <button type="button" id="btn-pause">暂停</button>
  <button type="button" id="btn-reset">重置</button>
</div>
<section id="teach-panel" class="teach">
  <div class="canvas-wrap"><canvas id="main-canvas"></canvas></div>
  <aside class="side">
    <div id="complexity-badges" class="badges"></div>
    <p class="stats">比较 <strong id="stat-compares">0</strong></p>
    <p class="stats">访问 <strong id="stat-reads">0</strong> · 写入 <strong id="stat-writes">0</strong></p>
    <pre id="pseudo" class="pseudo"></pre>
  </aside>
</section>
<section id="race-panel" class="race" hidden>
  ${[0, 1, 2, 3]
    .map(
      (i) => `
  <article class="lane">
    <header><select class="race-algo"></select><span class="race-rank"></span></header>
    <canvas class="race-canvas"></canvas>
    <footer class="race-stats"></footer>
  </article>`
    )
    .join('')}
</section>`;
}

export { mountSortArena };