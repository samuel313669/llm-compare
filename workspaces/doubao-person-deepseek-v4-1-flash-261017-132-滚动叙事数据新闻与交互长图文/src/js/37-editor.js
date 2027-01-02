/* ============================================================
   37 · 编导故事编辑器 / 模式切换 / CSV 与 JSON 故事工程
   ============================================================ */
const EDITOR_HINTS = {
  bubble: '悬停气泡 · 查看 35 年走势',
  facets: '同一批气泡 · 滑入五条大洲泳道',
  trajectory: '轨迹自动从 1990 演进到 2025 · 可重播',
  composition: '同一条路径从气泡拉长成流向条带',
  outliers: '镜头拉近 · 引线标注离群点',
  explore: '解锁年份滑块 · 轴切换 · 大洲筛选'
};
const editorOrig = { methodP: null };
let editorSeq = 0;

function defaultHintFor(chart) {
  return EDITOR_HINTS[chart] || '悬停气泡 · 查看走势';
}
function selectedChapterObj() {
  const id = state.editor && state.editor.selectedId;
  for (let i = 0; i < state.chapters.length; i++) {
    if (state.chapters[i].id === id) return state.chapters[i];
  }
  return null;
}
function editorSelectedIndex() {
  const ch = selectedChapterObj();
  return ch ? state.chapters.indexOf(ch) : -1;
}
function chapterIndexById(id) {
  for (let i = 0; i < state.chapters.length; i++) if (state.chapters[i].id === id) return i;
  return -1;
}
function ensureEditorSelection() {
  if (selectedChapterObj()) return;
  const ch = state.chapters[clamp(state.activeIndex || 0, 0, state.chapters.length - 1)] || state.chapters[0];
  state.editor.selectedId = ch ? ch.id : null;
}
function countryOptionLabel(c) {
  return /^C\d+$/.test(c.id) ? c.name : c.name + ' · ' + c.id;
}

/* ---------- 编辑器静态选项 ---------- */
function buildChartYearOptions(force) {
  const fChart = $('#fChart');
  if (fChart && (force || !fChart.options.length)) {
    fChart.innerHTML = CHART_TYPES.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.label) + '</option>').join('');
  }
  const fYear = $('#fYear');
  if (fYear && DATA && DATA.years && DATA.years.length) {
    const key = DATA.years[0] + ':' + DATA.years[DATA.years.length - 1] + ':' + DATA.years.length;
    if (force || fYear._yKey !== key) {
      fYear._yKey = key;
      fYear.innerHTML = DATA.years.slice().reverse().map((y) => '<option value="' + y + '">' + y + '</option>').join('');
    }
  }
}

function updateDataMeta() {
  const el = $('#edDataMeta');
  if (!el || !DATA) return;
  el.textContent = (DATA.name || '数据集') + ' · ' + DATA.countries.length + ' 国 · ' +
    DATA.years[0] + '—' + DATA.years[DATA.years.length - 1] + ' · ' + DATA.metrics.length + ' 指标';
}

/* ---------- 编辑器：章节列表 ---------- */
function renderEditorList() {
  const list = $('#edList');
  const cnt = $('#edCount');
  if (!list) return;
  const n = state.chapters.length;
  if (cnt) cnt.textContent = n + ' 章';
  list.innerHTML = state.chapters.map((ch, i) => {
    const sel = ch.id === state.editor.selectedId ? ' is-sel' : '';
    const label = CHART_LABELS[ch.chart] || ch.chart || '气泡散点';
    const dur = clamp(Math.round(Number(ch.duration) || 7), 4, 12);
    return '<li class="ed-item' + sel + '" data-id="' + esc(ch.id) + '" data-index="' + i + '">' +
      '<span class="num">' + chapterNum(i) + '</span>' +
      '<button type="button" class="ttl" title="编辑：' + esc(ch.title || '未命名章节') + '">' +
        '<b>' + esc(ch.title || '未命名章节') + '</b>' +
        '<small>' + esc(label) + ' · ' + esc(String(ch.focusYear)) + ' · ' + dur + 's</small>' +
      '</button>' +
      '<span class="ops">' +
        '<button type="button" class="ed-op op-up" data-act="up" aria-label="上移" title="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="ed-op op-down" data-act="down" aria-label="下移" title="下移"' + (i === n - 1 ? ' disabled' : '') + '>↓</button>' +
        '<button type="button" class="ed-op is-del op-del" data-act="del" aria-label="删除章节" title="删除"' + (n <= 1 ? ' disabled' : '') + '>✕</button>' +
      '</span>' +
    '</li>';
  }).join('');
}

/* ---------- 编辑器：章节表单 ---------- */
function renderEditorForm() {
  const ch = selectedChapterObj();
  const cur = $('#edCur');
  if (!ch) {
    if (cur) cur.textContent = '';
    return;
  }
  const idx = state.chapters.indexOf(ch);
  if (cur) cur.textContent = chapterNum(idx) + ' · ' + (CHART_LABELS[ch.chart] || ch.chart || '');
  buildChartYearOptions();
  const setVal = (sel, v) => { const el = $(sel); if (el != null) el.value = v; };
  setVal('#fTitle', ch.title || '');
  setVal('#fKicker', ch.kicker || '');
  setVal('#fBody', ch.body || '');
  setVal('#fChart', ch.chart || 'bubble');
  setVal('#fYear', String(ch.focusYear));
  setVal('#fDuration', String(clamp(Math.round(Number(ch.duration) || 7), 4, 12)));

  const contBox = $('#fContinents');
  if (contBox) {
    const onSet = ch.continents || [];
    contBox.innerHTML = DATA.continents.map((c) => {
      const on = onSet.indexOf(c.id) >= 0;
      return '<button type="button" class="ed-chip' + (on ? ' is-on' : '') + '" data-cont="' + esc(c.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(c.name) + '">' +
        '<span class="dot ' + contDotClass(c.id) + '"></span>' + esc(c.name) + '</button>';
    }).join('');
  }

  const cSel = $('#fCountries');
  if (cSel) {
    const pick = {};
    (ch.countries || []).forEach((id) => { pick[id] = true; });
    cSel.innerHTML = DATA.countries.map((c) =>
      '<option value="' + esc(c.id) + '">' + esc(countryOptionLabel(c)) + '</option>'
    ).join('');
    Array.prototype.forEach.call(cSel.options, (o) => { o.selected = !!pick[o.value]; });
  }
}

function paintEditor() {
  if (!state.chapters.length) return;
  ensureEditorSelection();
  buildChartYearOptions();
  renderEditorList();
  renderEditorForm();
  updateDataMeta();
}

/* ---------- 叙事卡片即时同步 ---------- */
function updateNarrativeCard(idx) {
  const ch = state.chapters[idx];
  const step = state.steps && state.steps[idx];
  if (!ch || !step) return;
  const t = step.querySelector('.card-title');
  if (t) t.textContent = ch.title || '未命名章节';
  const k = step.querySelector('.card-kicker');
  if (k) k.textContent = '第 ' + (idx + 1) + ' 章 · ' + (ch.kicker || '');
  const b = step.querySelector('.card-body');
  if (b) b.innerHTML = richText(ch.body || '');
  const tag = step.querySelector('.card-tag');
  if (tag) tag.textContent = 'FIG. ' + chapterNum(idx) + ' · ' + (CHART_LABELS[ch.chart] || ch.chart || '');
  const hint = step.querySelector('.card-hint');
  if (hint) hint.textContent = ch.hint || '';
}

function refreshStageForEdit() {
  invalidateChartCache();
  state._tipKey = '';
  if (typeof hideTooltip === 'function') hideTooltip();
  state.dirty = true;
  measureStage();
  renderStage(performance.now());
}

const scheduleEditorReflow = debounce(function () {
  if (!DATA || !state.chapters.length) return;
  computeStops();
  if (state.mode === 'editor' && state._navTarget && performance.now() - state._navTarget.t > 1400) state._navTarget = null;
  state.dirty = true;
}, 160);

/* ---------- 列表 / 表单事件 ---------- */
function onEditorListClick(ev) {
  const target = ev.target;
  const li = target.closest ? target.closest('.ed-item') : null;
  if (!li) return;
  const id = li.getAttribute('data-id');
  const idx = chapterIndexById(id);
  if (idx < 0) return;
  const op = target.closest ? target.closest('.ed-op') : null;
  if (op) {
    if (op.disabled) return;
    const act = op.getAttribute('data-act');
    if (act === 'up') moveEditorChapter(idx, -1);
    else if (act === 'down') moveEditorChapter(idx, 1);
    else if (act === 'del') deleteEditorChapter(idx);
    return;
  }
  selectEditorChapter(id, true);
}

function selectEditorChapter(id, jump) {
  if (chapterIndexById(id) < 0) return;
  state.editor.selectedId = id;
  renderEditorList();
  renderEditorForm();
  if (jump && state.mode === 'editor') {
    const idx = chapterIndexById(id);
    computeStops();
    scrollToChapter(idx, false);
    state.dirty = true;
  }
}

function nextEditorChapterId() {
  let id = '';
  do {
    editorSeq++;
    id = 'ch-custom-' + editorSeq;
  } while (chapterIndexById(id) >= 0);
  return id;
}

function addEditorChapter() {
  const yMax = DATA.years[DATA.years.length - 1];
  const ch = {
    id: nextEditorChapterId(),
    kicker: '新增章节',
    title: '新章节：待续写',
    chart: 'bubble',
    focusYear: yMax,
    continents: [],
    countries: [],
    duration: 7,
    hint: defaultHintFor('bubble'),
    body: '在这里写下这一章的叙事文案：同一批经济体将从上一种图表形态平滑变形到这里。'
  };
  state.chapters.push(ch);
  state.editor.selectedId = ch.id;
  invalidateChartCache();
  buildNarrative();
  computeStops();
  scrollToChapter(state.chapters.length - 1, false);
  paintEditor();
  state.dirty = true;
  renderStage(performance.now());
  toast('已新增第 ' + state.chapters.length + ' 章', 2200);
}

function deleteEditorChapter(idx) {
  if (state.chapters.length <= 1) {
    toast('至少保留一章', 2000);
    return;
  }
  const removed = state.chapters.splice(idx, 1)[0];
  if (removed && state.tl) delete state.tl[removed.id];
  const next = clamp(idx, 0, state.chapters.length - 1);
  state.editor.selectedId = state.chapters[next].id;
  state.tl = {};
  state.explore = null;
  state.hoverId = null;
  state.pinnedId = null;
  if (typeof hideTooltip === 'function') hideTooltip();
  invalidateChartCache();
  buildNarrative();
  computeStops();
  scrollToChapter(next, false);
  paintEditor();
  state.dirty = true;
  renderStage(performance.now());
  toast('已删除：' + ((removed && removed.title) || '未命名章节'), 2200);
}

function moveEditorChapter(idx, dir) {
  const j = idx + dir;
  if (j < 0 || j >= state.chapters.length) return;
  const tmp = state.chapters[idx];
  state.chapters[idx] = state.chapters[j];
  state.chapters[j] = tmp;
  state.tl = {};
  invalidateChartCache();
  buildNarrative();
  computeStops();
  scrollToChapter(j, false);
  paintEditor();
  state.dirty = true;
  renderStage(performance.now());
  toast((dir < 0 ? '已上移：' : '已下移：') + (tmp.title || '未命名章节'), 2200);
}

function previewSelectedChapter() {
  const idx = editorSelectedIndex();
  if (idx < 0) return;
  const wasEditor = state.mode === 'editor';
  syncModeChrome('reader');
  if (wasEditor) reflowKeepChapter(idx, 460);
  computeStops();
  scrollToChapter(idx, false);
  state.dirty = true;
  renderStage(performance.now());
  toast('已定位到第 ' + (idx + 1) + ' 章：' + (state.chapters[idx].title || '未命名章节'), 2400);
}

/* ---------- 表单输入 ---------- */
function onEditorTextInput(field) {
  const ch = selectedChapterObj();
  if (!ch) return;
  const el = $(field === 'title' ? '#fTitle' : field === 'kicker' ? '#fKicker' : '#fBody');
  if (!el) return;
  ch[field] = el.value;
  const idx = state.chapters.indexOf(ch);
  updateNarrativeCard(idx);
  if (field === 'title') {
    renderEditorList();
    updateTopbarChapter(state.activeIndex);
  }
  scheduleEditorReflow();
  state.dirty = true;
}

function onEditorChartChange() {
  const ch = selectedChapterObj();
  const sel = $('#fChart');
  if (!ch || !sel) return;
  const next = sel.value;
  if (!CHART_LABELS[next] || next === ch.chart) return;
  const old = ch.chart;
  ch.chart = next;
  ch.hint = defaultHintFor(next);
  delete state.tl[ch.id];
  if (next === 'explore' || old === 'explore') {
    state.explore = null;
    state.hoverId = null;
    state.pinnedId = null;
    if (typeof hideTooltip === 'function') hideTooltip();
  }
  const idx = state.chapters.indexOf(ch);
  updateNarrativeCard(idx);
  renderEditorList();
  renderEditorForm();
  refreshStageForEdit();
  toast('第 ' + (idx + 1) + ' 章形态 → ' + CHART_LABELS[next], 2000);
}

function onEditorYearChange() {
  const ch = selectedChapterObj();
  const sel = $('#fYear');
  if (!ch || !sel) return;
  const y = clamp(Math.round(Number(sel.value)), DATA.years[0], DATA.years[DATA.years.length - 1]);
  ch.focusYear = y;
  renderEditorList();
  refreshStageForEdit();
}

function onEditorContinentsClick(ev) {
  const btn = ev.target.closest ? ev.target.closest('.ed-chip') : null;
  if (!btn) return;
  const ch = selectedChapterObj();
  if (!ch) return;
  const id = btn.getAttribute('data-cont');
  const arr = (ch.continents || []).slice();
  const at = arr.indexOf(id);
  if (at >= 0) arr.splice(at, 1); else arr.push(id);
  ch.continents = arr;
  const on = at < 0;
  btn.classList.toggle('is-on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  renderEditorList();
  refreshStageForEdit();
}

function onEditorCountriesChange() {
  const ch = selectedChapterObj();
  const sel = $('#fCountries');
  if (!ch || !sel) return;
  const picked = [];
  Array.prototype.forEach.call(sel.options, (o) => { if (o.selected) picked.push(o.value); });
  ch.countries = picked;
  renderEditorList();
  refreshStageForEdit();
}

function onEditorDurationInput() {
  const ch = selectedChapterObj();
  const el = $('#fDuration');
  if (!ch || !el) return;
  const n = Number(el.value);
  ch.duration = clamp(Math.round(isFinite(n) && n > 0 ? n : 7), 4, 12);
  renderEditorList();
  if (typeof syncPresentDuration === 'function') syncPresentDuration();
}

/* ---------- 模式切换 ---------- */
function syncModeChrome(mode) {
  state.mode = mode;
  document.documentElement.setAttribute('data-mode', mode);
  document.body.setAttribute('data-mode', mode);
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    const on = btn.getAttribute('data-mode') === mode;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const drawer = $('#editorDrawer');
  if (mode === 'editor') {
    state.editor.open = true;
    document.body.classList.add('editor-open');
    if (drawer) drawer.setAttribute('aria-hidden', 'false');
  } else {
    state.editor.open = false;
    document.body.classList.remove('editor-open');
    if (drawer) drawer.setAttribute('aria-hidden', 'true');
  }
}

function reflowKeepChapter(idx, delay) {
  setTimeout(() => {
    if (!DATA || !state.chapters.length) return;
    measureStage();
    computeStops();
    const target = clamp(idx, 0, state.stops.length - 1);
    if (state.mode !== 'present' && state.stops.length) {
      state._navTarget = { idx: target, t: performance.now() };
      window.scrollTo(0, state.stops[target]);
      state.scrollY = state.stops[target];
    }
    state.dirty = true;
    renderStage(performance.now());
  }, delay == null ? 460 : delay);
}

function setMode(mode) {
  if (mode === 'present') {
    if (typeof enterPresent === 'function') {
      enterPresent();
      return;
    }
    toast('演讲模式将在下一阶段开放', 2200);
    return;
  }
  if (mode !== 'editor') mode = 'reader';
  const prev = state.mode;
  if (prev === 'present' && typeof exitPresent === 'function') exitPresent(false);
  if (mode === 'editor') {
    /* 从阅读模式进入编导时，默认选中当前正在阅读的章节 */
    if (prev !== 'editor') {
      const curCh = state.chapters[clamp(state.activeIndex || 0, 0, state.chapters.length - 1)];
      if (curCh) state.editor.selectedId = curCh.id;
    }
    ensureEditorSelection();
    paintEditor();
  }
  syncModeChrome(mode);
  if (mode === 'editor') {
    reflowKeepChapter(state.activeIndex, 460);
  } else if (prev === 'editor') {
    reflowKeepChapter(state.activeIndex, 460);
  }
  state.dirty = true;
  renderStage(performance.now());
}

/* ---------- 封面 / 方法论文案随数据更新 ---------- */
function updateCoverCopy() {
  if (!DATA) return;
  const N = DATA.countries.length;
  const y0 = DATA.years[0];
  const y1 = DATA.years[DATA.years.length - 1];
  const M = DATA.metrics.length;
  const kicker = $('#cover .cover-kicker');
  if (kicker) kicker.innerHTML = '<span class="rule"></span>特别报道 · ' + Math.max(1, y1 - y0) + ' 年 · ' + N + ' 个经济体';
  const cols = $$('.cover-byline > div');
  const last = cols[cols.length - 1];
  if (last) last.innerHTML = '<span>数据</span>' + N + ' 经济体 · ' + y0 + '—' + y1 + ' · ' + M + ' 项指标';
  const cc = $('.cc-head span');
  if (cc) cc.textContent = y0 + ' → ' + y1;
}
function updateMethodNote() {
  const p = $('#methodology .method-col:first-child p');
  if (!p || !DATA) return;
  if (DATA.builtin) {
    if (editorOrig.methodP != null) p.innerHTML = editorOrig.methodP;
    return;
  }
  const y0 = DATA.years[0];
  const y1 = DATA.years[DATA.years.length - 1];
  p.innerHTML = '当前载入的是<b>自定义 CSV 数据集</b>（' + esc(DATA.name || '自定义数据') + '）：覆盖 <b>' +
    DATA.countries.length + ' 个经济体、' + y0 + '—' + y1 + ' 年</b>，共 <b>' + fmtInt(DATA.obsCount) +
    '</b> 个「经济体 × 年度 × 指标」观测，包含指标：' + DATA.metrics.map((m) => esc(m.label)).join('、') +
    '。<b>数据完全来自你的导入</b>，图表、刻度与筛选选项已按新数据重算。';
}

/* ---------- 数据集切换 / CSV ---------- */
function setCsvStatus(kind, msg) {
  const el = $('#csvStatus');
  if (!el) return;
  el.classList.remove('is-ok', 'is-err');
  if (kind === 'ok') el.classList.add('is-ok');
  else if (kind === 'err') el.classList.add('is-err');
  el.textContent = msg || '';
}

function resetRuntimeForDataChange() {
  state.stageReady = false;
  state.markPool = [];
  state._markMap = {};
  state.tl = {};
  state.explore = null;
  state.exploreTween = null;
  state.hoverId = null;
  state.pinnedId = null;
  state._tipKey = '';
  state.lastPanelKey = '';
  state._exStructKey = '';
  state.lastExploreKey = '';
  if (typeof hideTooltip === 'function') hideTooltip();
}

function applyDataset(ds, opts) {
  opts = opts || {};
  DATA = ds;
  resetRuntimeForDataChange();
  invalidateChartCache();
  ensureSvg(true);
  const y0 = DATA.years[0];
  const y1 = DATA.years[DATA.years.length - 1];
  state.chapters.forEach((ch) => {
    ch.focusYear = clamp(Math.round(Number(ch.focusYear) || y1), y0, y1);
  });
  buildCoverStats();
  updateCoverCopy();
  updateMethodNote();
  buildChartYearOptions();
  paintEditor();
  computeStops();
  const act = state.chapters[state.activeIndex];
  if (act && act.chart === 'explore' && typeof syncExploreControls === 'function') {
    state.lastExploreKey = '';
    syncExploreControls();
  }
  state.dirty = true;
  renderStage(performance.now());
}

function applyCSVText(text, fileName) {
  const raw = String(text == null ? '' : text);
  if (!raw.trim()) {
    setCsvStatus('err', '请先粘贴 CSV 内容，或点击「示例 CSV」填入示例。');
    toast('CSV 内容为空', 2200);
    return false;
  }
  let ds;
  try {
    ds = importCSVToDataset(raw);
  } catch (e) {
    const msg = '导入失败：' + (e && e.message ? e.message : String(e));
    setCsvStatus('err', msg);
    toast(msg, 3800);
    return false;
  }
  if (fileName) ds.name = String(fileName).replace(/\.[^.]+$/, '') || ds.name;
  applyDataset(ds);
  const rep = ds.report || {};
  const y0 = ds.years[0];
  const y1 = ds.years[ds.years.length - 1];
  let msg = '已导入：' + ds.countries.length + ' 个经济体 · ' + y0 + '—' + y1 + '（' + ds.years.length + ' 个年份）· ' + ds.metrics.length + ' 项指标';
  if (rep.numericCols && rep.numericCols.length) msg += '（数值列：' + rep.numericCols.join('、') + '）';
  if (rep.ignoredCols && rep.ignoredCols.length) msg += '\n已忽略类别列：' + rep.ignoredCols.join('、');
  setCsvStatus('ok', msg);
  toast('CSV 已导入：' + ds.countries.length + ' 个经济体 / ' + ds.metrics.length + ' 项指标，图表已重绘', 3200);
  return true;
}

function exportDataCSV() {
  const csv = datasetToCSV(DATA);
  downloadText('scrollydata-data.csv', csv, 'text/csv');
  toast('已导出数据 CSV：' + DATA.countries.length + ' 经济体 × ' + DATA.years.length + ' 年份', 2600);
  return csv;
}

function readFileAsText(file, done) {
  if (!file) return done(new Error('未选择文件'));
  try {
    const fr = new FileReader();
    fr.onload = () => done(null, String(fr.result == null ? '' : fr.result));
    fr.onerror = () => done(new Error('文件读取失败'));
    fr.readAsText(file, 'utf-8');
  } catch (e) {
    done(e);
  }
}

/* ---------- JSON 故事工程 ---------- */
function buildStoryPayload() {
  return {
    format: 'scrollydata-story',
    version: 1,
    exportedAt: new Date().toISOString(),
    theme: state.theme,
    chapters: state.chapters.map((ch) => ({
      id: ch.id,
      kicker: ch.kicker || '',
      title: ch.title || '',
      chart: ch.chart || 'bubble',
      focusYear: ch.focusYear,
      continents: (ch.continents || []).slice(),
      countries: (ch.countries || []).slice(),
      duration: clamp(Math.round(Number(ch.duration) || 7), 4, 12),
      hint: ch.hint || '',
      body: ch.body || ''
    })),
    dataset: DATA.builtin ? { builtin: true } : {
      builtin: false,
      name: DATA.name || '自定义 CSV',
      csv: datasetToCSV(DATA)
    }
  };
}

function exportStoryJSON() {
  const text = JSON.stringify(buildStoryPayload(), null, 2);
  downloadText('scrollydata-story.json', text, 'application/json');
  toast('已导出故事工程 JSON：' + state.chapters.length + ' 章', 2600);
  return text;
}

function normalizeStoryChapter(raw, i, used) {
  raw = raw && typeof raw === 'object' ? raw : {};
  let id = String(raw.id == null ? '' : raw.id).trim() || ('ch-import-' + (i + 1));
  let k = 1;
  while (used[id]) { k++; id = (String(raw.id == null ? '' : raw.id).trim() || ('ch-import-' + (i + 1))) + '-' + k; }
  used[id] = true;
  const y0 = DATA.years[0];
  const y1 = DATA.years[DATA.years.length - 1];
  const chart = CHART_LABELS[raw.chart] ? raw.chart : 'bubble';
  const continents = Array.isArray(raw.continents)
    ? raw.continents.map(String).filter((c, j, a) => CONT_NAMES[c] && a.indexOf(c) === j) : [];
  const countries = Array.isArray(raw.countries)
    ? raw.countries.map(String).filter((c, j, a) => DATA.byId[c] && a.indexOf(c) === j) : [];
  const durRaw = Number(raw.duration);
  const duration = clamp(Math.round(isFinite(durRaw) ? durRaw : 7), 4, 12);
  const fy = Number(raw.focusYear);
  const focusYear = clamp(isFinite(fy) ? Math.round(fy) : y1, y0, y1);
  return {
    id,
    kicker: raw.kicker != null ? String(raw.kicker) : '导入章节',
    title: raw.title != null ? String(raw.title) : ('第 ' + (i + 1) + ' 章'),
    chart,
    focusYear,
    continents,
    countries,
    duration,
    hint: raw.hint != null ? String(raw.hint) : defaultHintFor(chart),
    body: raw.body != null ? String(raw.body) : ''
  };
}

function importStoryJSON(text) {
  let obj;
  try {
    obj = JSON.parse(String(text == null ? '' : text));
  } catch (e) {
    throw new Error('JSON 解析失败：' + (e && e.message ? e.message : String(e)));
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('JSON 内容不是有效的故事工程');
  if (!Array.isArray(obj.chapters) || !obj.chapters.length) throw new Error('故事工程缺少非空的 chapters 章节数组');

  let dsChanged = false;
  if (obj.dataset && obj.dataset.builtin === false && typeof obj.dataset.csv === 'string' && obj.dataset.csv.trim()) {
    let ds;
    try {
      ds = importCSVToDataset(obj.dataset.csv);
    } catch (e) {
      throw new Error('工程内嵌数据集解析失败：' + (e && e.message ? e.message : String(e)));
    }
    if (obj.dataset.name) ds.name = String(obj.dataset.name);
    DATA = ds;
    dsChanged = true;
  } else if (obj.dataset && obj.dataset.builtin === true && !DATA.builtin) {
    DATA = buildBuiltinDataset();
    dsChanged = true;
  }

  const used = {};
  const chapters = obj.chapters.slice(0, 40).map((raw, i) => normalizeStoryChapter(raw, i, used));
  state.chapters = chapters;
  state.activeIndex = 0;
  state.P = 0;
  state.editor.selectedId = chapters[0].id;
  resetRuntimeForDataChange();
  invalidateChartCache();
  ensureSvg(true);

  if (obj.theme === 'night' || obj.theme === 'paper') {
    if (obj.theme !== state.theme) setTheme(obj.theme);
  }
  if (dsChanged) {
    buildCoverStats();
    updateCoverCopy();
    updateMethodNote();
  }
  buildChartYearOptions();
  buildNarrative();
  measureStage(true);
  computeStops();
  scrollToChapter(0, false);
  paintEditor();
  state.dirty = true;
  renderStage(performance.now());
  toast('已导入故事工程：' + chapters.length + ' 章' + (dsChanged ? '（含数据集）' : ''), 2800);
  return true;
}

/* ---------- 初始化 ---------- */
function initEditor() {
  document.body.setAttribute('data-mode', state.mode || 'reader');
  const mp = $('#methodology .method-col:first-child p');
  editorOrig.methodP = mp ? mp.innerHTML : null;
  buildChartYearOptions(true);
  paintEditor();

  const list = $('#edList');
  if (list) list.addEventListener('click', onEditorListClick);
  const add = $('#edAdd');
  if (add) add.addEventListener('click', addEditorChapter);
  const preview = $('#edPreview');
  if (preview) preview.addEventListener('click', previewSelectedChapter);
  const close = $('#editorClose');
  if (close) close.addEventListener('click', () => { if (state.mode === 'editor') setMode('reader'); });
  const backdrop = $('#drawerBackdrop');
  if (backdrop) backdrop.addEventListener('click', () => { if (state.mode === 'editor') setMode('reader'); });

  const ft = $('#fTitle');
  if (ft) ft.addEventListener('input', () => onEditorTextInput('title'));
  const fk = $('#fKicker');
  if (fk) fk.addEventListener('input', () => onEditorTextInput('kicker'));
  const fb = $('#fBody');
  if (fb) fb.addEventListener('input', () => onEditorTextInput('body'));
  const fc = $('#fChart');
  if (fc) fc.addEventListener('change', onEditorChartChange);
  const fy = $('#fYear');
  if (fy) fy.addEventListener('change', onEditorYearChange);
  const fcon = $('#fContinents');
  if (fcon) fcon.addEventListener('click', onEditorContinentsClick);
  const fco = $('#fCountries');
  if (fco) fco.addEventListener('change', onEditorCountriesChange);
  const fd = $('#fDuration');
  if (fd) {
    fd.addEventListener('input', onEditorDurationInput);
    fd.addEventListener('blur', () => {
      const ch = selectedChapterObj();
      if (ch) fd.value = String(clamp(Math.round(Number(ch.duration) || 7), 4, 12));
    });
  }

  /* CSV */
  const sample = $('#csvSample');
  if (sample) sample.addEventListener('click', () => {
    const ta = $('#csvText');
    if (ta) ta.value = SAMPLE_CSV;
    setCsvStatus('', '已填入示例 CSV（3 个经济体 · 5 项指标含额外数值列与类别列）· 点击「识别并导入」');
  });
  const imp = $('#csvImport');
  if (imp) imp.addEventListener('click', () => {
    const ta = $('#csvText');
    applyCSVText(ta ? ta.value : '');
  });
  const fileBtn = $('#csvFileBtn');
  if (fileBtn) fileBtn.addEventListener('click', () => {
    const inp = $('#csvFile');
    if (inp) { inp.value = ''; inp.click(); }
  });
  const csvFile = $('#csvFile');
  if (csvFile) csvFile.addEventListener('change', (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    readFileAsText(f, (err, txt) => {
      if (err) { setCsvStatus('err', '文件读取失败：' + err.message); return; }
      const ta = $('#csvText');
      if (ta) ta.value = txt;
      applyCSVText(txt, f.name);
    });
  });
  const csvExp = $('#csvExport');
  if (csvExp) csvExp.addEventListener('click', exportDataCSV);
  const dataExp2 = $('#dataExport2');
  if (dataExp2) dataExp2.addEventListener('click', exportDataCSV);

  /* JSON 故事工程 */
  const jsonExp = $('#jsonExport');
  if (jsonExp) jsonExp.addEventListener('click', exportStoryJSON);
  const jsonBtn = $('#jsonImportBtn');
  if (jsonBtn) jsonBtn.addEventListener('click', () => {
    const inp = $('#jsonFile');
    if (inp) { inp.value = ''; inp.click(); }
  });
  const jsonFile = $('#jsonFile');
  if (jsonFile) jsonFile.addEventListener('change', (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    readFileAsText(f, (err, txt) => {
      if (err) { toast('导入失败：' + err.message, 3200); return; }
      try {
        importStoryJSON(txt);
      } catch (e) {
        toast('导入失败：' + (e && e.message ? e.message : String(e)), 4200);
        setCsvStatus('err', 'JSON 导入失败：' + (e && e.message ? e.message : String(e)));
      }
    });
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && state.mode === 'editor') {
      ev.preventDefault();
      setMode('reader');
    }
  });
}