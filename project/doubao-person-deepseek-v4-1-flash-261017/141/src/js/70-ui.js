/* ============================================================================
 * MathAnim Studio · 70-ui
 * 分镜时间轴导演台 / 剧本与参数面板 / 16:9 · 9:16 画幅 / PNG 与真实 .webm 导出
 * 任意时刻画面完全由 (filmId, params, scenes, aspect, t) 决定，拖拽 / 倒放零残影。
 * ========================================================================== */

(function bootstrapStudio() {
  const $ = (id) => document.getElementById(id);
  const pad2 = (n) => String(n).padStart(2, '0');
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function trimNum(v, digits = 2) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0';
    const fixed = Number(n.toFixed(digits));
    return String(fixed).replace('-', '−');
  }

  function fmtClock(t) {
    const v = Math.max(0, Number(t) || 0);
    const tenths = Math.round(v * 10);
    const m = Math.floor(tenths / 600);
    const s = (tenths - m * 600) / 10;
    return `${pad2(m)}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
  }

  function fmtSciHTML(v, digits = 2) {
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) return '0';
    const sign = n < 0 ? '−' : '';
    const abs = Math.abs(n);
    if (abs >= 0.01 && abs < 1000) return sign + String(Number(abs.toPrecision(digits)));
    const exp = Math.floor(Math.log10(abs));
    const mant = abs / Math.pow(10, exp);
    return `${sign}${mant.toFixed(digits - 1)}×10<sup>${exp}</sup>`;
  }

  /* ------------------------------ 全局状态与常量 ----------------------------- */
  const canvas = $('stageCanvas');
  const frame = $('canvasFrame');
  const shell = $('stageShell');
  const filmTabsEl = $('filmTabs');
  const aspectToggleEl = $('aspectToggle');
  const stageSceneLabel = $('stageSceneLabel');
  const stageResLabel = $('stageResLabel');
  const btnPlay = $('btnPlay');
  const btnRestart = $('btnRestart');
  const btnPrevScene = $('btnPrevScene');
  const btnNextScene = $('btnNextScene');
  const btnLoopScene = $('btnLoopScene');
  const btnReverse = $('btnReverse');
  const speedGroupEl = $('speedGroup');
  const timeReadoutEl = $('timeReadout');
  const timelineNowEl = $('timelineNow');
  const timelineClockEl = $('timelineClock');
  const timelineTotalLabelEl = $('timelineTotalLabel');
  const timelineTrackEl = $('timelineTrack');
  const rulerEl = $('timelineRuler');
  const sceneTrackEl = $('sceneTrack');
  const subTrackEl = $('subTrack');
  const playheadEl = $('playhead');
  const sideScrollEl = $('sideScroll');
  const sideFilmTitleEl = $('sideFilmTitle');
  const sideFilmMetaEl = $('sideFilmMeta');
  const factsCardEl = $('factsCard');
  const paramControlsEl = $('paramControls');
  const sceneEditorListEl = $('sceneEditorList');
  const btnResetFilm = $('btnResetFilm');
  const btnPng = $('btnPng');
  const btnWebm = $('btnWebm');
  const toastEl = $('toast');
  const exportOverlayEl = $('exportOverlay');
  const exportTitleEl = $('exportTitle');
  const exportSubEl = $('exportSub');
  const exportProgressWrapEl = $('exportProgressWrap');
  const exportBarEl = $('exportBar');
  const exportPercentEl = $('exportPercent');
  const exportFramesEl = $('exportFrames');
  const exportElapsedEl = $('exportElapsed');
  const exportNoteEl = $('exportNote');
  const exportResultEl = $('exportResult');
  const exportPreviewEl = $('exportPreview');
  const exportMetaEl = $('exportMeta');
  const exportFootEl = $('exportFoot');
  const exportSoundEl = $('exportSound');
  const exportFormatEl = $('exportFormat');
  const btnCancelExport = $('btnCancelExport');
  const btnDownloadExport = $('btnDownloadExport');
  const btnCloseExport = $('btnCloseExport');

  const SCENE_PALETTE = ['#ffd166', '#58c4dd', '#b794f6', '#4ade80', '#ff6b6b', '#7aa2f7', '#f59e0b', '#2dd4bf'];
  const SCENE_MIN = 0.5;
  const SCENE_MAX = 12;
  const TAYLOR_ORDERS = [3, 5, 7, 9, 11];
  const MATRIX_PRESETS = [
    { label: '对称 [2,1;1,2]', a: 2, b: 1, c: 1, d: 2 },
    { label: '旋转 90° [0,-1;1,0]', a: 0, b: -1, c: 1, d: 0 },
    { label: '剪切 [1,1;0,1]', a: 1, b: 1, c: 0, d: 1 },
    { label: '纯量 [2,0;0,2]', a: 2, b: 0, c: 0, d: 2 },
    { label: '负 det [1,2;2,1]', a: 1, b: 2, c: 2, d: 1 }
  ];
  const PYTH_PRESETS = [
    { label: '3 · 4 · 5', a: 3, b: 4 },
    { label: '6 · 8 · 10', a: 6, b: 8 },
    { label: '5 · 12 · 13', a: 5, b: 12 }
  ];
  const SEARCH_PRESETS = [
    { label: '57 · 4 步命中', target: 57 },
    { label: '48 · 首步命中', target: 48 },
    { label: '33 · 未命中', target: 33 },
    { label: '114 · 超出右界', target: 114 },
    { label: '3 · 最左命中', target: 3 }
  ];

  const allFilms = getFilmList();
  const mainFilms = getMainFilms();
  const urlParams = new URLSearchParams(location.search);
  const initialFilm = getFilm(urlParams.get('film')) || allFilms[0];

  const state = {
    filmId: initialFilm.id,
    t: 0,
    aspect: urlParams.get('aspect') === '9:16' ? '9:16' : '16:9',
    params: {},
    scenes: {},
    playing: false,
    speed: 1,
    reverse: false,
    loopScene: false,
    scrubbing: false,
    sound: true
  };

  for (const f of allFilms) {
    const P = { ...f.defaultParams };
    if (f.id === initialFilm.id) {
      for (const k of Object.keys(P)) {
        if (!urlParams.has(k)) continue;
        const raw = urlParams.get(k);
        if (typeof P[k] === 'boolean') P[k] = raw === '1' || raw === 'true';
        else if (typeof P[k] === 'number') {
          const v = Number(raw);
          if (Number.isFinite(v)) P[k] = normalizeParam(f.id, k, v);
        }
      }
    }
    state.params[f.id] = P;
    state.scenes[f.id] = {};
  }
  const parsedT = parseFloat(urlParams.get('t') || '0');
  state.t = Number.isFinite(parsedT) ? Math.max(0, parsedT) : 0;
  state.playing = urlParams.has('t') ? urlParams.get('playing') === '1' : urlParams.get('paused') !== '1';
  state.sound = urlParams.get('sound') !== '0';

  let lastInfo = null;
  let lastActiveKey = '';
  let dirty = true;
  let scrubWasPlaying = false;
  let toastTimer = 0;
  let audioCtx = null;

  const exportState = {
    active: false,
    phase: 'idle',
    frame: 0,
    totalFrames: 0,
    progress: 0,
    cancelled: false,
    error: null,
    blob: null,
    url: null,
    filename: '',
    size: 0,
    width: 0,
    height: 0,
    duration: 0,
    mime: '',
    startedAt: 0,
    finishedAt: 0
  };

  /* ------------------------------ 小工具与规格 ------------------------------ */
  function activeFilm() {
    return getFilm(state.filmId) || allFilms[0];
  }

  function getActiveScenes() {
    const film = activeFilm();
    return resolveScenes(film, state.params[film.id] || film.defaultParams, state.scenes[film.id] || {});
  }

  function sceneColor(film, i) {
    const shift = Math.max(0, (film.index || 1) - 1);
    return SCENE_PALETTE[(i + shift) % SCENE_PALETTE.length];
  }

  function paramSpec(filmId) {
    if (filmId === 'pythagoras') {
      return {
        a: { min: 0.5, max: 12, step: 0.5, def: 3 },
        b: { min: 0.5, max: 12, step: 0.5, def: 4 }
      };
    }
    if (filmId === 'matrix') {
      return {
        a: { min: -6, max: 6, step: 0.5, def: 2 },
        b: { min: -6, max: 6, step: 0.5, def: 1 },
        c: { min: -6, max: 6, step: 0.5, def: 1 },
        d: { min: -6, max: 6, step: 0.5, def: 2 },
        morph: { min: 0, max: 1, step: 0.01, def: 1 }
      };
    }
    if (filmId === 'taylor') {
      return { maxOrder: { options: TAYLOR_ORDERS.slice(), def: 9 } };
    }
    if (filmId === 'search') {
      return { target: { min: -99, max: 999, sliderMin: 0, sliderMax: 120, step: 1, def: 57 } };
    }
    return {};
  }

  function normalizeParam(filmId, key, raw) {
    const spec = paramSpec(filmId)[key];
    if (!spec) return raw;
    if (spec.options) {
      const n = Math.round(Number(raw));
      if (!Number.isFinite(n)) return spec.def;
      let best = spec.options[0];
      for (const o of spec.options) if (Math.abs(o - n) < Math.abs(best - n)) best = o;
      return best;
    }
    let v = Number(raw);
    if (!Number.isFinite(v)) return spec.def;
    v = clamp(v, spec.min, spec.max);
    if (key === 'target') return Math.round(v);
    return Math.round(v * 100) / 100;
  }

  function setAccent() {
    const film = activeFilm();
    const rgb = hexToRgb(film.hue || '#ffd166');
    document.documentElement.style.setProperty('--accent', film.hue || '#ffd166');
    document.documentElement.style.setProperty('--accent-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  }

  function showToast(msg, duration = 2300) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration);
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function paintRange(el) {
    if (!el || el.type !== 'range') return;
    const min = Number(el.min);
    const max = Number(el.max);
    const val = Number(el.value);
    const pct = max === min ? 0 : clamp01((val - min) / (max - min)) * 100;
    el.style.setProperty('--p', `${pct.toFixed(2)}%`);
  }

  function paintAllRanges(root) {
    if (!root) return;
    root.querySelectorAll('input[type="range"]').forEach(paintRange);
  }

  /* ------------------------------ 画布适配与渲染 ----------------------------- */
  function fitCanvas() {
    const aw = Math.max(80, shell.clientWidth - 28);
    const ah = Math.max(80, shell.clientHeight - 16);
    const ratio = state.aspect === '9:16' ? 9 / 16 : 16 / 9;
    let w = aw;
    let h = w / ratio;
    if (h > ah) {
      h = ah;
      w = h * ratio;
    }
    frame.style.width = `${Math.max(40, Math.floor(w))}px`;
    frame.style.height = `${Math.max(40, Math.floor(h))}px`;
  }

  function drawFrame() {
    lastInfo = renderState(canvas, state);
    return lastInfo;
  }

  function updatePlayButton() {
    const playing = !!state.playing && !exportState.active;
    btnPlay.classList.toggle('playing', playing);
    btnPlay.setAttribute('aria-label', playing ? '暂停' : '播放');
  }

  function updateAspectButtons() {
    aspectToggleEl.querySelectorAll('[data-aspect]').forEach((b) => {
      b.classList.toggle('active', b.dataset.aspect === state.aspect);
    });
  }

  function updateTransportToggles() {
    btnLoopScene.classList.toggle('active', state.loopScene);
    btnReverse.classList.toggle('active', state.reverse);
    speedGroupEl.querySelectorAll('[data-speed]').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.speed) - state.speed) < 1e-9);
    });
  }

  function syncTransport() {
    if (!lastInfo) return;
    const film = activeFilm();
    const scenes = lastInfo.scenes || getActiveScenes();
    const total = lastInfo.total;
    const idx = lastInfo.sceneIndex;
    const sc = scenes[idx] || scenes[0];
    const t = lastInfo.t;

    timeReadoutEl.innerHTML = `${fmtClock(t)} <span>/ ${fmtClock(total)}</span>`;
    timelineClockEl.textContent = `${fmtClock(t)} / ${fmtClock(total)}`;
    const scLabel = `SCENE ${pad2(idx + 1)} / ${pad2(scenes.length)} · ${sc.title}`;
    stageSceneLabel.textContent = scLabel;
    timelineNowEl.textContent = `SCENE ${pad2(idx + 1)} · ${sc.title}`;
    stageResLabel.textContent = `${state.aspect} · ${canvas.width}×${canvas.height}`;
    timelineTotalLabelEl.textContent = `${scenes.length} 幕 · ${total.toFixed(1)}s`;
    sideFilmMetaEl.textContent = `${film.code}${film.index ? '' : ''} · ${scenes.length} 幕 · ${total.toFixed(1)}s`;

    const pct = total > 1e-9 ? clamp01(t / total) * 100 : 0;
    playheadEl.style.left = `${pct.toFixed(3)}%`;

    const key = `${film.id}|${idx}|${scenes.length}|${scenes.map((s) => s.id).join(',')}`;
    if (key !== lastActiveKey) {
      lastActiveKey = key;
      sceneTrackEl.querySelectorAll('.scene-block').forEach((el) => {
        el.classList.toggle('active', Number(el.dataset.sceneIndex) === idx);
      });
      subTrackEl.querySelectorAll('.subtitle-block').forEach((el) => {
        el.classList.toggle('active', Number(el.dataset.sceneIndex) === idx);
      });
      sceneEditorListEl.querySelectorAll('.scene-edit').forEach((el) => {
        el.classList.toggle('current', Number(el.dataset.sceneIndex) === idx);
      });
    }
    updatePlayButton();
    updateTransportToggles();
    updateAspectButtons();
  }

  function render() {
    const info = drawFrame();
    syncTransport();
    return info;
  }

  /* ------------------------------ 影片切换与导航 ----------------------------- */
  function buildFilmTabs() {
    filmTabsEl.innerHTML = mainFilms.map((f) => {
      const rgb = hexToRgb(f.hue || '#ffd166');
      return `<button type="button" class="film-tab" data-film="${f.id}" style="--ft-color:${f.hue};--ft-rgb:${rgb.r},${rgb.g},${rgb.b}" title="FILM ${pad2(f.index)} · ${esc(f.title)}">
        <span class="ft-dot"></span>
        <span class="ft-text"><span class="ft-code">FILM ${pad2(f.index)} / 04</span><span class="ft-title">${esc(f.short)}</span></span>
      </button>`;
    }).join('');
  }

  function updateTabsActive() {
    filmTabsEl.querySelectorAll('.film-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.film === state.filmId);
    });
  }

  function selectFilm(id, opts) {
    const film = getFilm(id);
    if (!film || exportState.active) return;
    const autoplay = !opts || opts.autoplay !== false;
    if (film.id === state.filmId) {
      state.t = 0;
      state.playing = autoplay;
      state.reverse = false;
      dirty = true;
      render();
      return;
    }
    state.filmId = film.id;
    state.t = 0;
    state.playing = autoplay;
    state.reverse = false;
    state.scrubbing = false;
    lastActiveKey = '';
    setAccent();
    updateTabsActive();
    rebuildSidePanel();
    rebuildTimeline();
    fitCanvas();
    render();
  }

  function setAspect(aspect) {
    if (exportState.active) return;
    if (aspect !== '16:9' && aspect !== '9:16') return;
    if (state.aspect === aspect) return;
    state.aspect = aspect;
    updateAspectButtons();
    fitCanvas();
    render();
  }

  function seek(t) {
    if (!lastInfo) drawFrame();
    const total = lastInfo ? lastInfo.total : totalDuration(getActiveScenes());
    state.t = clamp(Number(t) || 0, 0, total);
    const info = render();
    return state.t;
  }

  function seekScene(index) {
    const scenes = getActiveScenes();
    if (index < 0 || index >= scenes.length) return;
    state.t = sceneStartTime(scenes, index);
    dirty = true;
    render();
  }

  function stepScene(dir) {
    const scenes = getActiveScenes();
    const total = totalDuration(scenes);
    const loc = locateScene(scenes, state.t);
    if (dir > 0) {
      if (loc.index < scenes.length - 1) {
        state.t = sceneStartTime(scenes, loc.index + 1);
      } else {
        state.t = total;
        state.playing = false;
      }
    } else {
      if (loc.lt > 0.8 || loc.index === 0) state.t = loc.start;
      else state.t = sceneStartTime(scenes, loc.index - 1);
    }
    dirty = true;
    render();
  }

  function togglePlay() {
    if (exportState.active) return;
    if (!lastInfo) drawFrame();
    if (!state.playing) {
      const total = lastInfo.total;
      if (!state.reverse && state.t >= total - 1e-4) state.t = 0;
      if (state.reverse && state.t <= 1e-4) state.t = total;
      state.playing = true;
      dirty = true;
    } else {
      state.playing = false;
    }
    updatePlayButton();
    syncTransport();
  }

  function restart() {
    if (exportState.active) return;
    state.t = 0;
    state.reverse = false;
    state.playing = true;
    dirty = true;
    render();
  }

  function setSpeed(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return;
    state.speed = clamp(n, 0.25, 2);
    updateTransportToggles();
  }

  function setLoopScene(v) {
    state.loopScene = !!v;
    updateTransportToggles();
  }

  function setReverse(v) {
    state.reverse = !!v;
    updateTransportToggles();
  }

  /* ------------------------------ 实时数学事实卡 ----------------------------- */
  function renderFacts() {
    const film = activeFilm();
    const P = state.params[film.id] || film.defaultParams;
    let f;
    try {
      f = film.facts(P);
    } catch (e) {
      f = { text: '' };
    }
    let html = '';
    if (film.id === 'pythagoras') {
      html = `<div class="facts-head"><span class="eyebrow">LIVE MATH · 实时数学事实</span><span class="facts-tag gold">a² + b² = c²</span></div>
        <div class="facts-hero">
          <span class="fh-a fh-num">${trimNum(f.a2)}</span><span class="fh-op">+</span>
          <span class="fh-b fh-num">${trimNum(f.b2)}</span><span class="fh-op">=</span>
          <span class="fh-c fh-num">${trimNum(f.c2)}</span>
        </div>
        <div class="facts-grid">
          <div class="fact"><span class="fact-k">直角边 a</span><span class="fact-v gold">${trimNum(f.a)}</span></div>
          <div class="fact"><span class="fact-k">直角边 b</span><span class="fact-v green">${trimNum(f.b)}</span></div>
          <div class="fact"><span class="fact-k">斜边 c = √(a² + b²)</span><span class="fact-v cyan">${trimNum(f.c, 3)}</span></div>
          <div class="fact"><span class="fact-k">斜边平方 c²</span><span class="fact-v">${trimNum(f.c2)}</span></div>
        </div>`;
    } else if (film.id === 'matrix') {
      const eigs = f.eigenvalues || [];
      let eigText;
      let typeText;
      let tagCls;
      let tagText;
      if (f.complex) {
        const cv = f.complexValue || { alpha: 0, beta: 0 };
        eigText = `${trimNum(cv.alpha, 1)} ± ${trimNum(Math.abs(cv.beta), 1)}i`;
        typeText = '复特征值 · 变换含旋转';
        tagCls = 'coral';
        tagText = 'Δ < 0';
      } else if (f.scalar) {
        eigText = `λ = ${trimNum(eigs[0], 2)}`;
        typeText = '纯量矩阵 · 所有方向均为特征向量';
        tagCls = 'gold';
        tagText = '纯量矩阵';
      } else if (f.repeated) {
        eigText = `λ₁ = λ₂ = ${trimNum(eigs[0], 2)}`;
        typeText = '重根 · 唯一特征方向';
        tagCls = 'gold';
        tagText = '重根';
      } else {
        eigText = `λ = ${eigs.map((v) => trimNum(v, 2)).join(', ')}`;
        typeText = '实互异 · 两个特征方向';
        tagCls = 'cyan';
        tagText = '实特征值';
      }
      html = `<div class="facts-head"><span class="eyebrow">LIVE MATH · 实时数学事实</span><span class="facts-tag ${tagCls}">${tagText}</span></div>
        <div class="matrix-preview"><span>A =</span><div class="matrix-grid"><span>${trimNum(f.a)}</span><span>${trimNum(f.b)}</span><span>${trimNum(f.c)}</span><span>${trimNum(f.d)}</span></div></div>
        <div class="facts-grid">
          <div class="fact"><span class="fact-k">det(A) = ad − bc</span><span class="fact-v gold">${trimNum(f.det, 3)}</span></div>
          <div class="fact"><span class="fact-k">tr(A) = a + d</span><span class="fact-v cyan">${trimNum(f.tr, 3)}</span></div>
          <div class="fact wide"><span class="fact-k">特征值 λ</span><span class="fact-v violet">${eigText}</span></div>
          <div class="fact wide"><span class="fact-k">判定</span><span class="fact-v small">${typeText}</span></div>
        </div>`;
    } else if (film.id === 'taylor') {
      const terms = f.terms ? f.terms.length : 0;
      html = `<div class="facts-head"><span class="eyebrow">LIVE MATH · 实时数学事实</span><span class="facts-tag violet">max n = ${f.maxOrder}</span></div>
        <div class="facts-hero"><span class="fh-c">P<sub>${f.maxOrder}</sub>(x)</span><span class="fh-op">≈</span><span class="fh-a">sin x</span></div>
        <div class="facts-grid">
          <div class="fact"><span class="fact-k">展开项数</span><span class="fact-v">${terms} 项</span></div>
          <div class="fact"><span class="fact-k">贴合半径 |x| ≤</span><span class="fact-v gold">${trimNum(f.fitRadius, 2)}</span></div>
          <div class="fact"><span class="fact-k">|R<sub>${f.maxOrder}</sub>(2)|</span><span class="fact-v coral">${fmtSciHTML(f.errorAt2, 2)}</span></div>
          <div class="fact"><span class="fact-k">|R<sub>${f.maxOrder}</sub>(π)|</span><span class="fact-v coral">${fmtSciHTML(f.errorAtPi, 2)}</span></div>
          <div class="fact wide"><span class="fact-k">余项上界 |R<sub>${f.maxOrder}</sub>(2)| ≤ 2<sup>${f.maxOrder + 1}</sup> / ${f.maxOrder + 1}!</span><span class="fact-v cyan">${fmtSciHTML(f.remainderBound2, 2)}</span></div>
        </div>`;
    } else if (film.id === 'search') {
      const found = !!f.found;
      const tagCls = found ? 'green' : 'coral';
      const tagText = found ? `命中 A[${f.foundIndex}]` : '未命中';
      const hero = found
        ? `<span class="fh-c fh-num">target = ${f.target}</span><span class="fh-op">→</span><span class="fh-b fh-num">A[${f.foundIndex}]</span>`
        : `<span class="fh-c fh-num">target = ${f.target}</span><span class="fh-op">→</span><span class="fh-a fh-num">插入位置 ${f.insertPos}</span>`;
      html = `<div class="facts-head"><span class="eyebrow">LIVE MATH · 实时数学事实</span><span class="facts-tag ${tagCls}">${tagText}</span></div>
        <div class="facts-hero">${hero}</div>
        <div class="facts-grid">
          <div class="fact"><span class="fact-k">二分比较次数</span><span class="fact-v ${found ? 'green' : 'coral'}">${f.comparisons} 次</span></div>
          <div class="fact"><span class="fact-k">轨迹总步数</span><span class="fact-v">${f.stepCount} 步</span></div>
          <div class="fact"><span class="fact-k">快排分区次数</span><span class="fact-v gold">${f.qsPartitions} 次</span></div>
          <div class="fact"><span class="fact-k">首分区 pivot</span><span class="fact-v cyan">${f.firstPivot} → 下标 ${f.firstPivotIndex}</span></div>
        </div>`;
    } else {
      html = `<div class="facts-head"><span class="eyebrow">LIVE MATH · 原语演示片</span><span class="facts-tag cyan">PRIMITIVES</span></div>
        <div class="facts-grid"><div class="fact wide"><span class="fact-k">说明</span><span class="fact-v small">${esc(f.text || '隐藏原语演示片')}</span></div></div>`;
    }
    factsCardEl.innerHTML = html;
  }

  /* ------------------------------ 参数面板构建与同步 ----------------------------- */
  function sliderRowHTML(key, label, value, spec) {
    const rMin = spec.sliderMin !== undefined ? spec.sliderMin : spec.min;
    const rMax = spec.sliderMax !== undefined ? spec.sliderMax : spec.max;
    const numVal = key === 'morph' ? Number(value).toFixed(2) : String(value);
    return `<div class="param-row" data-param-row="${key}">
      <label class="param-label" for="param-range-${key}">${label}</label>
      <input id="param-range-${key}" class="range" type="range" data-param="${key}" data-kind="range" min="${rMin}" max="${rMax}" step="${spec.step}" value="${value}" aria-label="${label} 滑块">
      <input class="param-num" type="number" data-param="${key}" data-kind="num" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${numVal}" aria-label="${label} 数值">
    </div>`;
  }

  function buildParamControls() {
    const film = activeFilm();
    const P = state.params[film.id] || film.defaultParams;
    const spec = paramSpec(film.id);
    let html = '';
    if (film.id === 'pythagoras') {
      html = `${sliderRowHTML('a', 'a', P.a, spec.a)}${sliderRowHTML('b', 'b', P.b, spec.b)}
        <div class="preset-row">${PYTH_PRESETS.map((p, i) => `<button type="button" class="chip-btn" data-pyth-preset="${i}">${p.label}</button>`).join('')}</div>
        <div class="param-note">拖动边长 a、b，三角形、三个正方形与剪切拼接动画都会实时按新的勾股关系重算。</div>`;
    } else if (film.id === 'matrix') {
      html = `${['a', 'b', 'c', 'd'].map((k) => sliderRowHTML(k, k, P[k], spec[k])).join('')}
        <div class="preset-row">${MATRIX_PRESETS.map((p, i) => `<button type="button" class="chip-btn" data-matrix-preset="${i}">${p.label}</button>`).join('')}</div>
        <div class="switch-row"><label class="switch"><input type="checkbox" data-param="manual" ${P.manual ? 'checked' : ''}><span class="switch-ui"></span><span>手动变形 · 锁定 Scene 02 扭曲进度</span></label></div>
        <div class="param-row morph-row${P.manual ? '' : ' disabled'}" data-morph-row>
          <label class="param-label" for="param-range-morph">morph</label>
          <input id="param-range-morph" class="range" type="range" data-param="morph" data-kind="range" min="0" max="1" step="0.01" value="${P.morph}" aria-label="手动变形进度">
          <input class="param-num" type="number" data-param="morph" data-kind="num" min="0" max="1" step="0.01" value="${Number(P.morph).toFixed(2)}" aria-label="手动变形进度数值">
        </div>
        <div class="param-note">A = [a b; c d]。修改任意元素即刻重算特征值、特征向量、单位圆椭圆与 det(A) 面积缩放。</div>`;
    } else if (film.id === 'taylor') {
      html = `<div class="order-grid">${TAYLOR_ORDERS.map((o) => `<button type="button" class="order-btn" data-order="${o}"><b>${o}</b><span>阶</span></button>`).join('')}</div>
        <div class="param-note">最高阶数决定展开项数与分幕：3 / 5 / 7 / 9 / 11 阶对应 4–8 幕，分镜时间轴与总时长会立即重算。</div>`;
    } else if (film.id === 'search') {
      html = `${sliderRowHTML('target', 'target', P.target, spec.target)}
        <div class="preset-row">${SEARCH_PRESETS.map((p) => `<button type="button" class="chip-btn" data-target-preset="${p.target}">${p.label}</button>`).join('')}</div>
        <div class="param-note">输入任意整数 target：二分查找会按真实比较轨迹实时重算命中位置、未命中插入点或空区间。</div>`;
    } else {
      html = `<div class="param-note">隐藏原语演示片无额外参数，可直接播放、拖拽分镜并导出。</div>`;
    }
    paramControlsEl.innerHTML = html;
    paintAllRanges(paramControlsEl);
    syncParamExtras();
  }

  function syncParamExtras() {
    const film = activeFilm();
    const P = state.params[film.id] || film.defaultParams;
    paramControlsEl.querySelectorAll('.order-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.order) === Number(P.maxOrder));
    });
    paramControlsEl.querySelectorAll('[data-matrix-preset]').forEach((b, i) => {
      const pr = MATRIX_PRESETS[i];
      const on = ['a', 'b', 'c', 'd'].every((k) => Math.abs(Number(P[k]) - pr[k]) < 1e-9);
      b.classList.toggle('active', on);
    });
    paramControlsEl.querySelectorAll('[data-pyth-preset]').forEach((b, i) => {
      const pr = PYTH_PRESETS[i];
      b.classList.toggle('active', Math.abs(Number(P.a) - pr.a) < 1e-9 && Math.abs(Number(P.b) - pr.b) < 1e-9);
    });
    paramControlsEl.querySelectorAll('[data-target-preset]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.targetPreset) === Number(P.target));
    });
    const morphRow = paramControlsEl.querySelector('[data-morph-row]');
    if (morphRow) morphRow.classList.toggle('disabled', !P.manual);
    const manualBox = paramControlsEl.querySelector('input[data-param="manual"]');
    if (manualBox) manualBox.checked = !!P.manual;
  }

  function syncParamInputs(key, sourceEl, committed) {
    const film = activeFilm();
    const P = state.params[film.id] || film.defaultParams;
    paramControlsEl.querySelectorAll('[data-param]').forEach((el) => {
      const k = el.dataset.param;
      if (key && k !== key) return;
      if (el.type === 'checkbox') {
        el.checked = !!P[k];
        return;
      }
      const skipSelf = sourceEl && el === sourceEl && sourceEl.type === 'number' && !committed;
      if (!skipSelf) {
        if (k === 'morph' && el.type === 'number') el.value = Number(P[k]).toFixed(2);
        else el.value = P[k];
      }
      if (el.type === 'range') paintRange(el);
    });
    syncParamExtras();
  }

  function handleParamInput(key, raw, sourceEl, committed) {
    const film = activeFilm();
    if (!paramSpec(film.id)[key]) return;
    if (sourceEl && sourceEl.type === 'number') {
      if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
        if (committed) syncParamInputs(key, sourceEl, true);
        return;
      }
      if (!committed && (String(raw).endsWith('.') || String(raw).endsWith('-'))) return;
    }
    const v = normalizeParam(film.id, key, raw);
    if (v === undefined) return;
    const prev = state.params[film.id][key];
    state.params[film.id][key] = v;
    if (film.id === 'taylor' && key === 'maxOrder') {
      if (prev !== v) onStructureChanged();
      return;
    }
    syncParamInputs(key, sourceEl, committed);
    renderFacts();
    dirty = true;
    render();
  }

  function onStructureChanged() {
    const scrollTop = sideScrollEl.scrollTop;
    const total = totalDuration(getActiveScenes());
    if (state.t > total) state.t = total;
    rebuildSidePanel();
    sideScrollEl.scrollTop = scrollTop;
    rebuildTimeline();
    fitCanvas();
    render();
  }

  function applyParamSet(patch) {
    const film = activeFilm();
    for (const k of Object.keys(patch)) {
      const v = normalizeParam(film.id, k, patch[k]);
      if (v !== undefined) state.params[film.id][k] = v;
    }
    syncParamInputs(null);
    renderFacts();
    dirty = true;
    render();
  }

  function setParam(key, value) {
    const film = activeFilm();
    if (key === 'manual') {
      state.params[film.id].manual = !!value;
      syncParamInputs('manual');
      dirty = true;
      render();
      return state.params[film.id].manual;
    }
    if (!paramSpec(film.id)[key]) return undefined;
    const v = normalizeParam(film.id, key, value);
    if (v === undefined) return undefined;
    const prev = state.params[film.id][key];
    state.params[film.id][key] = v;
    if (film.id === 'taylor' && key === 'maxOrder') {
      if (prev !== v) onStructureChanged();
      return v;
    }
    syncParamInputs(key);
    renderFacts();
    dirty = true;
    render();
    return v;
  }

  /* ------------------------------ 逐幕剧本编辑器 ----------------------------- */
  function buildSceneEditor(scenes) {
    const film = activeFilm();
    const activeIdx = lastInfo ? lastInfo.sceneIndex : -1;
    sceneEditorListEl.innerHTML = scenes.map((sc, i) => {
      const col = sceneColor(film, i);
      return `<div class="scene-edit${i === activeIdx ? ' current' : ''}" data-scene-id="${esc(sc.id)}" data-scene-index="${i}" style="--sc:${col}">
        <div class="scene-edit-head">
          <span class="scene-num">${pad2(i + 1)}</span>
          <span class="scene-edit-title" title="${esc(sc.title)}">${esc(sc.title)}</span>
          <span class="scene-dur"><input class="dur-input" type="number" data-scene-dur="${esc(sc.id)}" min="${SCENE_MIN}" max="${SCENE_MAX}" step="0.1" value="${sc.duration.toFixed(1)}" aria-label="第 ${i + 1} 幕时长"><span>s</span></span>
          <button type="button" class="icon-mini" data-scene-reset="${esc(sc.id)}" title="恢复本幕默认字幕与时长" aria-label="恢复第 ${i + 1} 幕默认">↺</button>
        </div>
        <textarea class="sub-input" data-scene-sub="${esc(sc.id)}" rows="2" spellcheck="false" aria-label="第 ${i + 1} 幕字幕">${esc(sc.subtitle)}</textarea>
        <input class="range slim" type="range" data-scene-range="${esc(sc.id)}" min="${SCENE_MIN}" max="${SCENE_MAX}" step="0.1" value="${sc.duration.toFixed(1)}" aria-label="第 ${i + 1} 幕时长滑块">
      </div>`;
    }).join('');
    paintAllRanges(sceneEditorListEl);
  }

  function rebuildSidePanel() {
    const film = activeFilm();
    const scenes = getActiveScenes();
    const total = totalDuration(scenes);
    sideFilmTitleEl.textContent = film.title;
    sideFilmMetaEl.textContent = `${film.code} · ${scenes.length} 幕 · ${total.toFixed(1)}s`;
    renderFacts();
    buildParamControls();
    buildSceneEditor(scenes);
  }

  function updateSubtitleBlock(sceneId, text) {
    const sub = (text || '').trim();
    subTrackEl.querySelectorAll('.subtitle-block').forEach((el) => {
      if (el.dataset.sceneId !== sceneId) return;
      el.classList.toggle('empty', !sub);
      const span = el.querySelector('.sub-text');
      if (span) span.textContent = sub || '（无字幕）';
      el.title = sub || '（无字幕）';
    });
  }

  function applySceneDuration(sceneId, value, sourceEl, committed) {
    const film = activeFilm();
    const edits = state.scenes[film.id];
    edits[sceneId] = edits[sceneId] || {};
    edits[sceneId].duration = value;
    sceneEditorListEl.querySelectorAll('[data-scene-dur], [data-scene-range]').forEach((inp) => {
      const id = inp.dataset.sceneDur || inp.dataset.sceneRange;
      if (id !== sceneId) return;
      if (inp === sourceEl && inp.type === 'number' && !committed) return;
      if (inp.type === 'number') inp.value = value.toFixed(1);
      else {
        inp.value = value;
        paintRange(inp);
      }
    });
    const total = totalDuration(getActiveScenes());
    if (state.t > total) state.t = total;
    rebuildTimeline();
    dirty = true;
    render();
  }

  function resetScene(sceneId) {
    const film = activeFilm();
    const edits = state.scenes[film.id];
    if (!edits || !edits[sceneId]) {
      showToast('本幕已是默认剧本');
      return;
    }
    delete edits[sceneId];
    const total = totalDuration(getActiveScenes());
    if (state.t > total) state.t = total;
    const scrollTop = sideScrollEl.scrollTop;
    rebuildSidePanel();
    sideScrollEl.scrollTop = scrollTop;
    rebuildTimeline();
    render();
    showToast('已恢复本幕默认字幕与时长');
  }

  function resetFilm() {
    if (exportState.active) return;
    const film = activeFilm();
    state.params[film.id] = { ...film.defaultParams };
    state.scenes[film.id] = {};
    state.t = 0;
    state.playing = false;
    state.reverse = false;
    lastActiveKey = '';
    rebuildSidePanel();
    rebuildTimeline();
    render();
    showToast('已恢复本片默认数学参数与剧本');
  }

  function setSceneEdit(sceneId, edit, opts) {
    const film = activeFilm();
    const edits = state.scenes[film.id];
    edits[sceneId] = edits[sceneId] || {};
    let durationChanged = false;
    if (edit && typeof edit.subtitle === 'string') {
      edits[sceneId].subtitle = edit.subtitle;
    }
    if (edit && edit.duration !== undefined) {
      const v = clamp(Number(edit.duration), SCENE_MIN, SCENE_MAX);
      if (Number.isFinite(v)) {
        edits[sceneId].duration = v;
        durationChanged = true;
      }
    }
    const total = totalDuration(getActiveScenes());
    if (state.t > total) state.t = total;
    if (opts && opts.rebuild !== false) {
      const scrollTop = sideScrollEl.scrollTop;
      rebuildSidePanel();
      sideScrollEl.scrollTop = scrollTop;
    }
    rebuildTimeline();
    dirty = true;
    render();
    void durationChanged;
    return getActiveScenes();
  }

  /* ------------------------------ 分镜时间轴构建与同步 ----------------------------- */
  function rebuildTimeline() {
    const film = activeFilm();
    const scenes = getActiveScenes();
    const total = Math.max(0.001, totalDuration(scenes));
    const step = total <= 16 ? 2 : 2;
    let rulerHtml = '';
    for (let v = 0; v <= total + 1e-6; v += step) {
      const pct = clamp01(v / total) * 100;
      const cls = v < 1e-6 ? ' start' : (pct > 96 ? ' end' : '');
      const label = Number.isInteger(v) ? `${v}s` : `${v.toFixed(1)}s`;
      rulerHtml += `<span class="tick major" style="left:${pct.toFixed(3)}%"></span><span class="tick-label${cls}" style="left:${pct.toFixed(3)}%">${label}</span>`;
    }
    for (let v = step / 2; v < total - 1e-6; v += step) {
      const pct = clamp01(v / total) * 100;
      rulerHtml += `<span class="tick" style="left:${pct.toFixed(3)}%"></span>`;
    }
    let sceneHtml = '';
    let subHtml = '';
    scenes.forEach((sc, i) => {
      const start = sceneStartTime(scenes, i);
      const left = (start / total) * 100;
      const width = (sc.duration / total) * 100;
      const col = sceneColor(film, i);
      const sub = (sc.subtitle || '').trim();
      sceneHtml += `<button type="button" class="scene-block" data-scene-index="${i}" data-scene-id="${esc(sc.id)}" style="left:${left.toFixed(3)}%;width:${width.toFixed(3)}%;--sc:${col}" title="Scene ${pad2(i + 1)} · ${esc(sc.title)} · ${sc.duration.toFixed(1)}s">
        <span class="sb-num">${pad2(i + 1)}</span><span class="sb-title">${esc(sc.title)}</span><span class="sb-dur">${sc.duration.toFixed(1)}s</span>
      </button>`;
      subHtml += `<div class="subtitle-block${sub ? '' : ' empty'}" data-scene-index="${i}" data-scene-id="${esc(sc.id)}" style="left:${left.toFixed(3)}%;width:${width.toFixed(3)}%;--sc:${col}" title="${esc(sub || '（无字幕）')}"><span class="sub-text">${esc(sub || '（无字幕）')}</span></div>`;
    });
    rulerEl.innerHTML = rulerHtml;
    sceneTrackEl.innerHTML = sceneHtml;
    subTrackEl.innerHTML = subHtml;
    lastActiveKey = '';
  }

  /* ------------------------------ 时间推进与主循环 ----------------------------- */
  function advanceTime(dt) {
    if (!lastInfo) return;
    const total = lastInfo.total;
    const scenes = lastInfo.scenes;
    const dir = state.reverse ? -1 : 1;
    let nt = state.t + dt * state.speed * dir;
    if (state.loopScene && scenes.length) {
      const loc = locateScene(scenes, clamp(state.t, 0, Math.max(0, total - 1e-6)));
      const s = loc.start;
      const e = loc.end;
      const d = Math.max(0.001, e - s);
      if (dir > 0 && nt >= e) {
        nt = s + (((nt - e) % d) + d) % d;
      } else if (dir < 0 && nt <= s) {
        const wrapped = s - (((s - nt) % d) + d) % d;
        nt = wrapped <= s + 1e-6 ? wrapped + d - 1e-4 : wrapped;
        if (nt > e) nt = e - 1e-4;
      }
      nt = clamp(nt, s, e - 1e-4 < s ? s : Math.max(s, e - 1e-4));
    } else {
      if (nt >= total) {
        nt = total;
        state.playing = false;
      }
      if (nt <= 0) {
        nt = 0;
        state.playing = false;
      }
    }
    state.t = clamp(nt, 0, total);
  }

  let lastNow = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    if (!exportState.active) {
      if (state.playing && !state.scrubbing && lastInfo) {
        advanceTime(dt);
        dirty = true;
      }
      if (dirty) {
        const info = drawFrame();
        syncTransport();
        dirty = false;
        if (info && state.playing && state.scrubbing === false) {
          // 播放到尾端时由 advanceTime 关闭 playing，同步图标
          updatePlayButton();
        }
      }
    }
    requestAnimationFrame(tick);
  }

  /* ------------------------------ 拖拽播放头与分镜跳转 ----------------------------- */
  function seekFromClientX(clientX) {
    const rect = timelineTrackEl.getBoundingClientRect();
    const total = lastInfo ? lastInfo.total : totalDuration(getActiveScenes());
    const ratio = clamp01((clientX - rect.left) / Math.max(1, rect.width));
    state.t = clamp(ratio * total, 0, total);
    lastInfo = drawFrame();
    syncTransport();
  }

  function onScrubMove(e) {
    if (!state.scrubbing) return;
    seekFromClientX(e.clientX);
  }

  function onScrubEnd() {
    if (!state.scrubbing) return;
    state.scrubbing = false;
    window.removeEventListener('pointermove', onScrubMove);
    window.removeEventListener('pointerup', onScrubEnd);
    window.removeEventListener('pointercancel', onScrubEnd);
    if (scrubWasPlaying) {
      const total = lastInfo ? lastInfo.total : 0;
      state.playing = state.reverse ? state.t > 1e-4 : state.t < total - 1e-4;
      if (state.playing && !state.reverse && state.t >= total - 1e-4) state.t = 0;
    }
    dirty = true;
    updatePlayButton();
    syncTransport();
  }

  function initTimelineInteractions() {
    timelineTrackEl.addEventListener('pointerdown', (e) => {
      if (exportState.active) return;
      if (e.button !== undefined && e.button !== 0) return;
      const block = e.target.closest('.scene-block, .subtitle-block');
      if (block) return;
      e.preventDefault();
      if (!lastInfo) drawFrame();
      scrubWasPlaying = state.playing;
      state.playing = false;
      state.scrubbing = true;
      updatePlayButton();
      seekFromClientX(e.clientX);
      window.addEventListener('pointermove', onScrubMove);
      window.addEventListener('pointerup', onScrubEnd);
      window.addEventListener('pointercancel', onScrubEnd);
    });
    sceneTrackEl.addEventListener('click', (e) => {
      const block = e.target.closest('.scene-block');
      if (!block || exportState.active) return;
      seekScene(Number(block.dataset.sceneIndex));
    });
    subTrackEl.addEventListener('click', (e) => {
      const block = e.target.closest('.subtitle-block');
      if (!block || exportState.active) return;
      seekScene(Number(block.dataset.sceneIndex));
    });
  }

  /* ------------------------------ 轻柔 Web Audio 提示音 ----------------------------- */
  function ensureAudio() {
    if (!state.sound) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function playChime() {
    if (!state.sound) return;
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = ac.currentTime + 0.02;
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const t0 = now + i * 0.105;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.055, t0 + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.62);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.66);
      });
    } catch (e) {
      /* 忽略音频不可用 */
    }
  }

  /* ------------------------------ 关键帧 PNG 导出 ----------------------------- */
  function exportPng() {
    if (exportState.active) return;
    const film = activeFilm();
    drawFrame();
    syncTransport();
    const filename = `mathanim_${film.id}_${state.aspect.replace(':', 'x')}_${state.t.toFixed(1)}s.png`;
    const finish = (blob) => {
      if (!blob) {
        showToast('PNG 导出失败');
        return;
      }
      const url = URL.createObjectURL(blob);
      triggerDownload(url, filename);
      setTimeout(() => URL.revokeObjectURL(url), 6000);
      showToast(`已导出高清 PNG · ${canvas.width}×${canvas.height}`);
    };
    try {
      if (canvas.toBlob) {
        canvas.toBlob((blob) => finish(blob), 'image/png');
      } else {
        const dataUrl = canvas.toDataURL('image/png');
        const bin = atob(dataUrl.split(',')[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        finish(new Blob([bytes], { type: 'image/png' }));
      }
    } catch (e) {
      showToast('PNG 导出失败');
    }
  }

  /* ------------------------------ 高清 .webm 视频导出 ----------------------------- */
  function readEbmlId(bytes, pos) {
    if (pos >= bytes.length) return null;
    const b = bytes[pos];
    let len = 1;
    let mask = 0x80;
    while (len <= 4 && (b & mask) === 0) {
      len += 1;
      mask >>= 1;
    }
    if (len > 4 || pos + len > bytes.length) return null;
    let hex = '';
    for (let i = 0; i < len; i++) hex += bytes[pos + i].toString(16).padStart(2, '0');
    return { hex, len };
  }

  function readEbmlSize(bytes, pos) {
    if (pos >= bytes.length) return null;
    const b = bytes[pos];
    let len = 1;
    let mask = 0x80;
    while (len <= 8 && (b & mask) === 0) {
      len += 1;
      mask >>= 1;
    }
    if (len > 8 || pos + len > bytes.length) return null;
    let value = b & (mask - 1);
    let allOnes = value === mask - 1;
    for (let i = 1; i < len; i++) {
      value = value * 256 + bytes[pos + i];
      if (bytes[pos + i] !== 0xff) allOnes = false;
    }
    return { len, value, unknown: allOnes };
  }

  function encodeEbmlSize(value, minLen) {
    let len = Math.max(1, minLen || 1);
    while (len < 8 && value >= Math.pow(2, 7 * len) - 1) len += 1;
    const out = new Uint8Array(len);
    let v = value;
    for (let i = len - 1; i >= 0; i--) {
      out[i] = v % 256;
      v = Math.floor(v / 256);
    }
    out[0] |= 0x80 >> (len - 1);
    return out;
  }

  function patchWebmDuration(bytes, durationSeconds) {
    try {
      if (!bytes || bytes.length < 64) return bytes;
      const ebml = readEbmlId(bytes, 0);
      if (!ebml || ebml.hex !== '1a45dfa3') return bytes;
      const ebmlSize = readEbmlSize(bytes, ebml.len);
      if (!ebmlSize) return bytes;
      let pos = ebml.len + ebmlSize.len + ebmlSize.value;
      const segId = readEbmlId(bytes, pos);
      if (!segId || segId.hex !== '18538067') return bytes;
      const segSize = readEbmlSize(bytes, pos + segId.len);
      if (!segSize) return bytes;
      let p = pos + segId.len + segSize.len;
      let info = null;
      for (let guard = 0; guard < 32 && p < bytes.length; guard++) {
        const cid = readEbmlId(bytes, p);
        const csize = readEbmlSize(bytes, p + (cid ? cid.len : 0));
        if (!cid || !csize || csize.unknown) break;
        const dataStart = p + cid.len + csize.len;
        if (cid.hex === '1549a966') {
          info = { sizePos: p + cid.len, oldSizeLen: csize.len, size: csize.value, dataStart, dataEnd: dataStart + csize.value };
          break;
        }
        if (cid.hex === '1f43b675' || cid.hex === '1c53bb6b') break;
        p = dataStart + csize.value;
      }
      if (!info || info.dataEnd > bytes.length) return bytes;
      let scale = 1000000;
      let ip = info.dataStart;
      while (ip < info.dataEnd) {
        const iid = readEbmlId(bytes, ip);
        const isz = readEbmlSize(bytes, ip + (iid ? iid.len : 0));
        if (!iid || !isz || isz.unknown) break;
        const dStart = ip + iid.len + isz.len;
        const dEnd = dStart + isz.value;
        if (dEnd > info.dataEnd) break;
        if (iid.hex === '2ad7b1') {
          let v = 0;
          for (let i = dStart; i < dEnd; i++) v = v * 256 + bytes[i];
          if (v > 0) scale = v;
        }
        if (iid.hex === '4489' && isz.value === 8) {
          const copy = new Uint8Array(bytes);
          new DataView(copy.buffer).setFloat64(dStart, durationSeconds * 1e9 / scale, false);
          return copy;
        }
        ip = dEnd;
      }
      const durElem = new Uint8Array(11);
      durElem[0] = 0x44;
      durElem[1] = 0x89;
      durElem[2] = 0x88;
      new DataView(durElem.buffer).setFloat64(3, Math.max(0, durationSeconds) * 1e9 / scale, false);
      const newSize = info.size + 11;
      const newSizeBytes = encodeEbmlSize(newSize, info.oldSizeLen);
      const out = new Uint8Array(bytes.length + (newSizeBytes.length - info.oldSizeLen) + 11);
      let o = 0;
      out.set(bytes.subarray(0, info.sizePos), o);
      o += info.sizePos;
      out.set(newSizeBytes, o);
      o += newSizeBytes.length;
      out.set(bytes.subarray(info.dataStart, info.dataEnd), o);
      o += info.dataEnd - info.dataStart;
      out.set(durElem, o);
      o += 11;
      out.set(bytes.subarray(info.dataEnd), o);
      return out;
    } catch (e) {
      return bytes;
    }
  }

  function pickRecorderMime() {
    if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== 'function') return null;
    const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (const m of candidates) {
      if (MediaRecorder.isTypeSupported(m)) return m;
    }
    return '';
  }

  function exportMimeLabel(mime) {
    if (mime && mime.indexOf('vp9') >= 0) return 'WEBM · VP9 · 30 FPS · 8 Mbps';
    if (mime && mime.indexOf('vp8') >= 0) return 'WEBM · VP8 · 30 FPS · 8 Mbps';
    return 'WEBM · 30 FPS · 8 Mbps';
  }

  function openExportOverlay(film, aspect, total, fps, mime) {
    exportOverlayEl.classList.remove('hidden');
    exportOverlayEl.querySelector('.export-card').classList.remove('error');
    exportProgressWrapEl.classList.remove('hidden');
    exportResultEl.classList.add('hidden');
    exportFootEl.classList.remove('hidden');
    btnCancelExport.style.display = '';
    btnCancelExport.textContent = '取消';
    exportTitleEl.textContent = '正在渲染高清科普视频';
    exportSubEl.textContent = `${film.title} · ${aspect} · ${canvas.width}×${canvas.height} · ${total.toFixed(1)}s @ ${fps}fps`;
    exportBarEl.style.width = '0%';
    exportPercentEl.textContent = '0%';
    exportFramesEl.textContent = `1 / ${exportState.totalFrames} 帧`;
    exportElapsedEl.textContent = '00:00.0';
    exportNoteEl.textContent = '画布正按 30 fps 确定性逐帧回放并录制为真实 .webm 文件（EBML 可播放），请保持页面打开。';
    exportFormatEl.textContent = exportMimeLabel(mime);
    exportSoundEl.checked = !!state.sound;
    exportPreviewEl.removeAttribute('src');
    exportPreviewEl.load();
  }

  function closeExportOverlay() {
    if (exportState.active) return;
    exportOverlayEl.classList.add('hidden');
    exportOverlayEl.querySelector('.export-card').classList.remove('error');
    try {
      exportPreviewEl.pause();
    } catch (e) { /* 忽略 */ }
  }

  function failExport(message) {
    exportState.phase = 'error';
    exportState.error = exportState.error || message;
    exportTitleEl.textContent = '视频导出失败';
    exportSubEl.textContent = message || '无法完成录制';
    exportProgressWrapEl.classList.add('hidden');
    exportResultEl.classList.add('hidden');
    exportFootEl.classList.add('hidden');
    exportOverlayEl.querySelector('.export-card').classList.add('error');
    btnCancelExport.style.display = '';
    btnCancelExport.textContent = '关闭';
    btnCancelExport.onclick = null;
  }

  function updateExportUI() {
    const pct = clamp01(exportState.progress) * 100;
    exportBarEl.style.width = `${pct.toFixed(1)}%`;
    exportPercentEl.textContent = `${Math.round(pct)}%`;
    const shown = Math.min(exportState.frame + 1, exportState.totalFrames);
    exportFramesEl.textContent = `${shown} / ${exportState.totalFrames} 帧`;
    const elapsed = Math.max(0, (performance.now() - exportState.startedAt) / 1000);
    exportElapsedEl.textContent = fmtClock(elapsed);
  }

  function setExportDoneUI(film, aspect, total) {
    exportTitleEl.textContent = '视频渲染完成';
    exportSubEl.textContent = `${film.title} · ${aspect} · ${exportState.width}×${exportState.height} · 30 fps`;
    exportBarEl.style.width = '100%';
    exportPercentEl.textContent = '100%';
    exportFramesEl.textContent = `${exportState.totalFrames} / ${exportState.totalFrames} 帧`;
    exportElapsedEl.textContent = `耗时 ${fmtClock(Math.max(0, (exportState.finishedAt - exportState.startedAt) / 1000))}`;
    exportProgressWrapEl.classList.add('hidden');
    exportResultEl.classList.remove('hidden');
    exportFootEl.classList.add('hidden');
    btnCancelExport.style.display = 'none';
    const sizeMb = (exportState.size / 1048576).toFixed(2);
    exportMetaEl.innerHTML = `文件 <b>${esc(exportState.filename)}</b><br>${sizeMb} MB · ${exportState.width}×${exportState.height} · ${total.toFixed(1)}s · ${esc(exportState.mime || 'video/webm')}`;
    try {
      exportPreviewEl.src = exportState.url;
      exportPreviewEl.load();
    } catch (e) { /* 忽略预览失败 */ }
  }

  function cancelExport() {
    if (exportState.active) {
      exportState.cancelled = true;
      return;
    }
    closeExportOverlay();
  }

  function startExport() {
    if (exportState.active) return Promise.resolve(null);
    if (!window.MediaRecorder || typeof canvas.captureStream !== 'function') {
      showToast('当前浏览器不支持 MediaRecorder WebM 导出');
      return Promise.resolve(null);
    }
    const mime0 = pickRecorderMime();
    if (mime0 === null) {
      showToast('当前浏览器不支持 WebM 录制');
      return Promise.resolve(null);
    }
    if (exportState.url) {
      try { URL.revokeObjectURL(exportState.url); } catch (e) { /* 忽略 */ }
      exportState.url = null;
    }
    ensureAudio();
    state.playing = false;
    state.scrubbing = false;
    updatePlayButton();

    const film = activeFilm();
    const aspect = state.aspect;
    const prevT = state.t;
    const initialInfo = drawFrame();
    const total = initialInfo.total;
    const fps = 30;
    const N = Math.max(1, Math.round(total * fps));
    const totalFrames = N + 1;

    Object.assign(exportState, {
      active: true,
      phase: 'recording',
      frame: 0,
      totalFrames,
      progress: 0,
      cancelled: false,
      error: null,
      blob: null,
      size: 0,
      width: canvas.width,
      height: canvas.height,
      duration: total,
      filename: '',
      mime: mime0 || 'video/webm',
      startedAt: performance.now(),
      finishedAt: 0,
      url: null
    });

    openExportOverlay(film, aspect, total, fps, mime0);

    state.t = 0;
    drawFrame();

    let stream = null;
    let recorder = null;
    try {
      stream = canvas.captureStream(fps);
      if (mime0) recorder = new MediaRecorder(stream, { mimeType: mime0, videoBitsPerSecond: 8000000 });
      else recorder = new MediaRecorder(stream, { videoBitsPerSecond: 8000000 });
    } catch (err) {
      try {
        if (!stream) stream = canvas.captureStream(fps);
        recorder = new MediaRecorder(stream);
      } catch (err2) {
        exportState.active = false;
        state.t = clamp(prevT, 0, total);
        render();
        failExport(`无法初始化视频录制：${(err && err.message) || err}`);
        return Promise.resolve(null);
      }
    }
    if (mime0 && !recorder.mimeType) exportState.mime = mime0;

    const chunks = [];
    const filename = `mathanim_${film.id}_${aspect.replace(':', 'x')}_${fps}fps.webm`;
    exportState.filename = filename;

    return new Promise((resolve) => {
      let settled = false;
      const finishResolve = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      recorder.onerror = (e) => {
        exportState.error = (e && e.error && e.error.message) || 'MediaRecorder 录制错误';
      };
      recorder.onstop = () => {
        try {
          if (stream) stream.getTracks().forEach((tr) => tr.stop());
        } catch (e) { /* 忽略 */ }
        state.t = clamp(prevT, 0, total);
        state.playing = false;
        state.scrubbing = false;
        dirty = true;

        if (exportState.cancelled) {
          exportState.active = false;
          exportState.phase = 'cancelled';
          exportState.progress = 0;
          closeExportOverlay();
          render();
          showToast('已取消视频导出');
          finishResolve(null);
          return;
        }
        if (exportState.error || !chunks.length) {
          exportState.active = false;
          render();
          failExport(exportState.error || '未捕获到有效视频帧数据');
          finishResolve(null);
          return;
        }
        const rawBlob = new Blob(chunks, { type: 'video/webm' });
        const finalize = async () => {
          let outBlob = rawBlob;
          try {
            const arr = new Uint8Array(await rawBlob.arrayBuffer());
            const patched = patchWebmDuration(arr, total);
            outBlob = new Blob([patched], { type: 'video/webm' });
          } catch (e) {
            outBlob = rawBlob;
          }
          if (exportState.cancelled) {
            exportState.active = false;
            exportState.phase = 'cancelled';
            closeExportOverlay();
            render();
            finishResolve(null);
            return;
          }
          exportState.blob = outBlob;
          exportState.size = outBlob.size;
          exportState.mime = recorder.mimeType || exportState.mime || 'video/webm';
          exportState.url = URL.createObjectURL(outBlob);
          exportState.active = false;
          exportState.phase = 'done';
          exportState.progress = 1;
          exportState.frame = totalFrames - 1;
          exportState.finishedAt = performance.now();
          setExportDoneUI(film, aspect, total);
          render();
          triggerDownload(exportState.url, filename);
          playChime();
          finishResolve({
            blob: outBlob,
            size: outBlob.size,
            filename,
            duration: total,
            width: exportState.width,
            height: exportState.height,
            mime: exportState.mime
          });
        };
        finalize();
      };

      try {
        recorder.start(250);
      } catch (err) {
        exportState.error = String((err && err.message) || err);
        exportState.active = false;
        state.t = clamp(prevT, 0, total);
        render();
        failExport(`无法开始录制：${exportState.error}`);
        finishResolve(null);
        return;
      }

      const run = async () => {
        const t0 = performance.now();
        exportState.frame = 0;
        exportState.progress = 0;
        updateExportUI();
        await sleep(45);
        try {
          for (let f = 1; f <= N; f++) {
            const targetAt = t0 + f * (1000 / fps);
            const wait = targetAt - performance.now();
            if (wait > 0) await sleep(wait);
            if (exportState.cancelled || exportState.error) break;
            state.t = Math.min(total, f / fps);
            drawFrame();
            exportState.frame = f;
            exportState.progress = Math.min(1, f / N);
            exportState.elapsed = (performance.now() - exportState.startedAt) / 1000;
            updateExportUI();
            if (f % 12 === 0) await sleep(0);
          }
          if (!exportState.cancelled && !exportState.error) {
            exportState.frame = N;
            exportState.progress = 1;
            updateExportUI();
            await sleep(180);
          }
        } catch (err) {
          exportState.error = String((err && err.message) || err);
        }
        try {
          if (recorder.state !== 'inactive') recorder.stop();
          else if (typeof recorder.onstop === 'function') recorder.onstop();
        } catch (err) {
          exportState.error = exportState.error || String((err && err.message) || err);
          if (typeof recorder.onstop === 'function') recorder.onstop();
        }
      };
      run();
    });
  }

  function getExportState() {
    return {
      active: exportState.active,
      phase: exportState.phase,
      frame: exportState.frame,
      totalFrames: exportState.totalFrames,
      progress: exportState.progress,
      cancelled: exportState.cancelled,
      error: exportState.error,
      size: exportState.size,
      filename: exportState.filename,
      mime: exportState.mime,
      duration: exportState.duration,
      width: exportState.width,
      height: exportState.height,
      hasUrl: !!exportState.url
    };
  }

  /* ------------------------------ 事件绑定 ----------------------------- */
  function initEvents() {
    filmTabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-film]');
      if (btn) selectFilm(btn.dataset.film);
    });

    aspectToggleEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-aspect]');
      if (btn) setAspect(btn.dataset.aspect);
    });

    btnPng.addEventListener('click', exportPng);
    btnWebm.addEventListener('click', () => { startExport(); });

    btnPlay.addEventListener('click', togglePlay);
    btnRestart.addEventListener('click', restart);
    btnPrevScene.addEventListener('click', () => stepScene(-1));
    btnNextScene.addEventListener('click', () => stepScene(1));
    btnLoopScene.addEventListener('click', () => setLoopScene(!state.loopScene));
    btnReverse.addEventListener('click', () => setReverse(!state.reverse));
    speedGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speed]');
      if (btn) setSpeed(Number(btn.dataset.speed));
    });

    btnResetFilm.addEventListener('click', resetFilm);

    paramControlsEl.addEventListener('input', (e) => {
      const el = e.target;
      if (!el || !el.dataset || !el.dataset.param) return;
      if (el.type === 'checkbox') return;
      handleParamInput(el.dataset.param, el.value, el, false);
    });
    paramControlsEl.addEventListener('change', (e) => {
      const el = e.target;
      if (!el || !el.dataset || !el.dataset.param) return;
      if (el.type === 'checkbox') {
        const film = activeFilm();
        if (film.id === 'matrix' && el.dataset.param === 'manual') {
          state.params[film.id].manual = el.checked;
          syncParamInputs('manual');
          dirty = true;
          render();
        }
        return;
      }
      handleParamInput(el.dataset.param, el.value, el, true);
    });
    paramControlsEl.addEventListener('click', (e) => {
      const film = activeFilm();
      const orderBtn = e.target.closest('[data-order]');
      if (orderBtn) {
        const v = normalizeParam(film.id, 'maxOrder', Number(orderBtn.dataset.order));
        if (v !== state.params[film.id].maxOrder) {
          state.params[film.id].maxOrder = v;
          onStructureChanged();
          showToast(`已切换为 ${v} 阶泰勒展开 · 共 ${getActiveScenes().length} 幕`);
        }
        return;
      }
      const mp = e.target.closest('[data-matrix-preset]');
      if (mp) {
        const pr = MATRIX_PRESETS[Number(mp.dataset.matrixPreset)];
        if (pr) applyParamSet({ a: pr.a, b: pr.b, c: pr.c, d: pr.d });
        return;
      }
      const sp = e.target.closest('[data-target-preset]');
      if (sp) {
        setParam('target', Number(sp.dataset.targetPreset));
        return;
      }
      const pp = e.target.closest('[data-pyth-preset]');
      if (pp) {
        const pr = PYTH_PRESETS[Number(pp.dataset.pythPreset)];
        if (pr) applyParamSet({ a: pr.a, b: pr.b });
      }
    });

    sceneEditorListEl.addEventListener('input', (e) => {
      const el = e.target;
      if (!el || !el.dataset) return;
      if (el.dataset.sceneSub !== undefined) {
        const id = el.dataset.sceneSub;
        const edits = state.scenes[state.filmId];
        edits[id] = edits[id] || {};
        edits[id].subtitle = el.value;
        updateSubtitleBlock(id, el.value);
        dirty = true;
        render();
        return;
      }
      if (el.dataset.sceneDur !== undefined || el.dataset.sceneRange !== undefined) {
        const id = el.dataset.sceneDur !== undefined ? el.dataset.sceneDur : el.dataset.sceneRange;
        if (el.value === '') return;
        const v = Number(el.value);
        if (!Number.isFinite(v)) return;
        applySceneDuration(id, clamp(v, SCENE_MIN, SCENE_MAX), el, false);
      }
    });
    sceneEditorListEl.addEventListener('change', (e) => {
      const el = e.target;
      if (!el || !el.dataset) return;
      if (el.dataset.sceneDur !== undefined) {
        const id = el.dataset.sceneDur;
        if (el.value === '') {
          const cur = getActiveScenes().find((s) => s.id === id);
          el.value = cur ? cur.duration.toFixed(1) : '3.0';
          return;
        }
        let v = Number(el.value);
        if (!Number.isFinite(v)) v = 3.0;
        applySceneDuration(id, clamp(v, SCENE_MIN, SCENE_MAX), el, true);
      }
    });
    sceneEditorListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-scene-reset]');
      if (btn) resetScene(btn.dataset.sceneReset);
    });

    exportSoundEl.addEventListener('change', () => {
      state.sound = !!exportSoundEl.checked;
      if (state.sound) ensureAudio();
    });
    btnCancelExport.addEventListener('click', cancelExport);
    btnCloseExport.addEventListener('click', closeExportOverlay);
    btnDownloadExport.addEventListener('click', () => {
      if (exportState.url) {
        triggerDownload(exportState.url, exportState.filename);
        showToast('已开始保存 .webm 视频');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') {
        if (e.key === 'Escape' && !exportOverlayEl.classList.contains('hidden') && !exportState.active) {
          closeExportOverlay();
        }
        return;
      }
      const tEl = e.target;
      const tag = tEl && tEl.tagName ? tEl.tagName.toLowerCase() : '';
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (tEl && tEl.isContentEditable);
      if (typing) return;
      e.preventDefault();
      if (exportOverlayEl.classList.contains('hidden')) togglePlay();
    });

    window.addEventListener('resize', () => {
      if (exportState.active) return;
      fitCanvas();
      if (lastInfo) {
        lastInfo = drawFrame();
        syncTransport();
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (exportState.active) return;
        fitCanvas();
        if (lastInfo) {
          lastInfo = drawFrame();
          syncTransport();
        }
      });
      ro.observe(shell);
    }
  }

  /* ------------------------------ 启动 ----------------------------- */
  function boot() {
    setAccent();
    buildFilmTabs();
    updateTabsActive();
    initEvents();
    initTimelineInteractions();
    rebuildSidePanel();
    rebuildTimeline();
    fitCanvas();
    lastInfo = drawFrame();
    if (lastInfo && state.t > lastInfo.total) state.t = lastInfo.total;
    if (lastInfo) {
      lastInfo = drawFrame();
      syncTransport();
    }
    updatePlayButton();
    updateAspectButtons();
    updateTransportToggles();
    dirty = false;
    lastNow = performance.now();

    window.MathAnim = {
      state,
      canvas,
      render,
      getInfo: () => lastInfo,
      getScenes: () => getActiveScenes(),
      getExportState,
      selectFilm,
      setAspect,
      seek,
      seekScene,
      stepScene,
      play: () => { if (!state.playing && !exportState.active) togglePlay(); },
      pause: () => { if (state.playing) togglePlay(); },
      togglePlay,
      restart,
      setSpeed,
      setLoopScene,
      setReverse,
      setParam,
      setSceneEdit,
      resetFilm,
      resetScene,
      exportPng,
      startExport,
      cancelExport,
      closeExportOverlay,
      getExportBlob: () => exportState.blob,
      getExportUrl: () => exportState.url
    };
    requestAnimationFrame(tick);
  }

  boot();
})();