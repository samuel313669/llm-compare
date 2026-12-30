/* ============================================================
   40 · 启动 / 帧循环 / 尺寸变化 / 调试接口
   ============================================================ */
let _booted = false;

function onResize() {
  if (!DATA || !state.chapters.length) return;
  measureStage();
  computeStops();
  if (typeof presentOnResize === 'function') presentOnResize();
  state.lastHeaderKey = '';
  state.dirty = true;
  renderStage(performance.now());
}

function frame(now) {
  if (typeof tickStory === 'function') tickStory(now);
  if (state.dirty) {
    state.dirty = false;
    renderStage(now);
  }
  requestAnimationFrame(frame);
}

function boot() {
  if (_booted) return;
  _booted = true;
  DATA = buildBuiltinDataset();
  state.chapters = makeDefaultChapters();
  state.pal = palette();
  state.vh = window.innerHeight;
  state.vw = window.innerWidth;
  state.scrollY = window.scrollY;

  buildCoverStats();
  buildNarrative();
  ensureSvg();
  measureStage(true);
  computeStops();
  initTheme();

  window.addEventListener('scroll', onScroll, { passive: true });
  const themeBtn = $('#themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => setTheme(state.theme === 'paper' ? 'night' : 'paper'));
  }
  window.addEventListener('resize', debounce(onResize, 110));

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(debounce(() => { onResize(); }, 150));
    const wrap = $('#chartWrap');
    if (wrap) ro.observe(wrap);
    const nar = $('#narrative');
    if (nar) ro.observe(nar);
  }

  if (typeof initChartControls === 'function') initChartControls();
  if (typeof initInteractions === 'function') initInteractions();
  if (typeof initEditor === 'function') initEditor();
  if (typeof initPresent === 'function') initPresent();

  renderStage(performance.now());
  requestAnimationFrame(frame);

  window.ScrollyData = {
    state,
    get data() { return DATA; },
    getStops: () => state.stops.slice(),
    getChapterState: (i) => chapterState(state.chapters[i], i),
    scrollToChapter,
    computeStoryPosition,
    scrollToY,
    setTheme,
    invalidate: invalidateChartCache,
    render: () => { state.dirty = true; renderStage(performance.now()); },
    setMode,
    exportStoryJSON,
    importStoryJSON,
    buildStoryPayload,
    applyCSVText,
    exportDataCSV
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}