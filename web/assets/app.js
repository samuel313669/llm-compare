/**
 * 大模型“做东西”统一评测展示台 · UI 2.0 (Modern Web Guidance)
 * 零外部依赖原生 ES Module
 */

const QUICK_TAGS = [
  { label: '惊艳', type: 'good' },
  { label: '流畅运行', type: 'good' },
  { label: '审美高级', type: 'good' },
  { label: '物理精准', type: 'good' },
  { label: '轻微穿模', type: 'bad' },
  { label: '逻辑Bug', type: 'bad' },
  { label: '报错/白屏', type: 'bad' },
];

const GOOD_TAG_SET = new Set(QUICK_TAGS.filter(t => t.type === 'good').map(t => t.label));
const BAD_TAG_SET = new Set(QUICK_TAGS.filter(t => t.type === 'bad').map(t => t.label));

const MIN_COMPARE_MODELS = 2;
const MAX_COMPARE_MODELS_LIMIT = 24;
const DEFAULT_MAX_COMPARE_MODELS = 4;
const EFFORT_DISPLAY_ORDER = ['none', 'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const THEME_STORAGE_KEY = 'arena_color_scheme';
const COLLAPSED_CATS_KEY = 'arena_collapsed_cats';
const RUN_BOTTOM_TAB_KEY = 'arena_run_bottom_tab';
const JUDGE_BOTTOM_TAB_KEY = 'arena_judge_bottom_tab';

const ALL_DIALOG_IDS = [
  'pasteModal',
  'sourceModal',
  'runModal',
  'reportModal',
  'judgeModal',
  'zenModal',
];

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function readStrStorage(key, fallback = '') {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

function writeStrStorage(key, val) {
  try { localStorage.setItem(key, String(val)); } catch {}
}

const state = {
  prompts: [],
  categories: [],
  models: [],
  results: {},
  scores: {},
  hasModelsJson: false,
  configuredModels: [],
  cliPresets: [],
  defaultCliInstruction: '',
  staticMode: false,
  assetBase: '/',

  colorScheme: (() => {
    const s = readStrStorage(THEME_STORAGE_KEY, 'system');
    return (s === 'light' || s === 'dark') ? s : 'system';
  })(),

  sidebarFilter: 'all', // 'all' | 'has' | 'unrated'
  sidebarModels: new Set(),
  sidebarModelMode: 'any', // 'any' | 'all' | 'missing'
  sidebarModelCliTab: 'all',
  sidebarModelSearch: '',
  sidebarModelSort: 'count', // 'count' | 'name'
  collapsedCats: new Set(readJsonStorage(COLLAPSED_CATS_KEY, [])),
  openAiDetails: new Set(), // `${pid}::${model}`

  runMode: 'cli', // 'cli' | 'api'
  runState: { running: false, logs: [], pending: [] },
  runSelectedCliModels: new Set(readJsonStorage('arena_run_cli_models', [])),
  runSavedCombos: readJsonStorage('arena_run_saved_combos', []),
  runSelectedApiModels: new Set(),
  runApiSelectionTouched: false,
  runCliTab: readStrStorage('arena_run_cli_tab', 'all') || 'all',
  runStatusFilter: 'all', // 'all' | 'selected' | 'incomplete' | 'unfinished' | 'ready'
  runSearch: '',
  runScope: readStrStorage('arena_run_scope', 'current') || 'current',
  runCustomIds: readStrStorage('arena_run_custom_ids', ''),
  runParallelModels: readStrStorage('arena_run_parallel', '1') !== '0',
  runRetryIncomplete: readStrStorage('arena_run_retry_inc', '1') !== '0',
  runOverwrite: false,
  runConcurrency: Number(readStrStorage('arena_run_conc', '1')) || 1,
  runInstruction: '',
  runLogFilter: 'all', // 'all' | 'err' | 'ok'
  runQueueFilter: 'all',
  runBottomTab: readStrStorage(RUN_BOTTOM_TAB_KEY, 'queue') === 'logs' ? 'logs' : 'queue',
  runExcludedKeys: new Set(),
  runPriorityKeys: [],
  runLastPendingSig: '',

  selectedJudges: readJsonStorage('arena_selected_judges', []),
  judgeSkipSelf: readStrStorage('arena_judge_skip_self', '0') === '1',
  judgeCliTab: 'all', // 'all' | <cli> | 'api'
  judgeSearch: '',
  judgeStatusFilter: 'all', // 'all' | 'selected' | 'ready'
  judgeState: { running: false, logs: [], pending: [] },
  judgeScope: 'current',
  judgeQueueFilter: 'all',
  judgeBottomTab: readStrStorage(JUDGE_BOTTOM_TAB_KEY, 'queue') === 'logs' ? 'logs' : 'queue',
  judgeExcludedKeys: new Set(),
  judgePriorityKeys: [],
  judgeLastPendingSig: '',
  judgePollTimer: null,

  reportScoreMode: 'hybrid', // 'hybrid' | 'human' | 'ai'
  reportSort: { colIdx: 0, dir: 'ascending' },

  rootDir: '',
  resultsDir: '',

  currentPromptId: null,
  selectedModels: [],
  maxCompareModels: (() => {
    const n = parseInt(readStrStorage('arena_max_compare_models', ''), 10);
    return Number.isFinite(n) && n >= MIN_COMPARE_MODELS
      ? Math.min(MAX_COMPARE_MODELS_LIMIT, n)
      : DEFAULT_MAX_COMPARE_MODELS;
  })(),
  pinnedModels: new Set(),
  replaceCursor: 0,
  pickerCliTab: 'all',
  pickerSearch: '',
  pickerSort: 'default', // 'default' | 'score' | 'fast' | 'name'

  hideModelNames: readStrStorage('arena_hide_model_names', '0') === '1',
  hideScores: readStrStorage('arena_hide_scores', '0') === '1',
  hideTimebar: readStrStorage('arena_hide_timebar', '1') !== '0',
  blindOrderByPrompt: {},
  revealedModelsByPrompt: {},
  revealedModelsInReport: new Set(),

  cols: 2,
  frameHeight: 620,
  drawerOpen: true,
  drawerTab: 'models',
  editingSource: null, // { model, id, editable }
  zenTarget: null, // { model, pid, previewUrl }
  pollTimer: null,
};

const $ = (id) => document.getElementById(id);

/* ==================== 1. 统一线性 SVG 图标工厂 & 工具 ==================== */
function ico(name, extra = '') {
  const cls = extra ? `ico ${extra}` : 'ico';
  return `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeDomId(s) {
  return encodeURIComponent(String(s || '')).replace(/[^a-zA-Z0-9_-]/g, '_');
}

function formatMdInline(s) {
  let out = escapeHtml(s);
  out = out.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  out = out.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  return out;
}

function formatBytes(b) {
  if (!b) return '';
  return b < 1024 ? `${b} B` : `${(b / 1024).toFixed(1)} KB`;
}

function formatDuration(sec, estimated = false) {
  if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return '';
  const s = Number(sec);
  const prefix = estimated ? '~' : '';
  const suffix = estimated ? ' 估' : '';
  if (s < 60) return `${prefix}${s.toFixed(1)}s${suffix}`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  if (m < 60) return `${prefix}${m}m ${String(rem).padStart(2, '0')}s${suffix}`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return `${prefix}${h}h ${rm}m${suffix}`;
}

function formatShortTs(ts) {
  if (!ts) return '-';
  const s = String(ts).trim();
  const m = s.match(/^\d{4}-(\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/);
  return m ? m[1] : s;
}

async function copyText(text, successMsg = '已复制') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  }
}

/* ==================== 2. 三态主题管理 (system / dark / light) ==================== */
function normalizeThemeMode(raw) {
  return (raw === 'light' || raw === 'dark') ? raw : 'system';
}

function applyThemeMode(mode, { persist = true, silent = false } = {}) {
  const m = normalizeThemeMode(mode);
  state.colorScheme = m;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = m === 'dark' ? 'dark' : (m === 'light' ? 'light' : 'light dark');
  }
  if (persist) {
    writeStrStorage(THEME_STORAGE_KEY, m);
  }
  syncThemeButtonsUi();
  if (!silent) {
    showToast(m === 'system' ? '外观已设为跟随系统' : (m === 'dark' ? '已切换至 Obsidian 暗色' : '已切换至 Alabaster 亮色'));
  }
}

function syncThemeButtonsUi() {
  const pop = $('viewOptionsPopover');
  if (!pop) return;
  pop.querySelectorAll('[data-theme-mode]').forEach(btn => {
    const active = btn.dataset.themeMode === state.colorScheme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

/* ==================== 3. 原生 <dialog closedby="any"> 统一管理 ==================== */
function isDialogOpen(id) {
  const el = $(id);
  return !!(el && el.open);
}

function openDialog(id) {
  const el = $(id);
  if (!el) return;
  if (!el.open) {
    if (typeof el.showModal === 'function') {
      el.showModal();
    } else {
      el.setAttribute('open', '');
    }
  }
}

function closeDialog(id) {
  const el = $(id);
  if (!el || !el.open) return;
  if (typeof el.close === 'function') {
    el.close();
  } else {
    el.removeAttribute('open');
  }
}

function setupDialogs() {
  const supportsClosedBy = typeof HTMLDialogElement !== 'undefined' && ('closedBy' in HTMLDialogElement.prototype);
  const outsideDialog = (e, d) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  ALL_DIALOG_IDS.forEach(id => {
    const dlg = $(id);
    if (!dlg) return;
    dlg.addEventListener('close', () => {
      dlg.returnValue = '';
      if (id === 'zenModal') {
        const zf = $('zenFrame');
        if (zf) zf.src = 'about:blank';
        state.zenTarget = null;
      }
    });
    if (!supportsClosedBy) {
      let pressedOutside = false;
      dlg.addEventListener('pointerdown', (e) => {
        pressedOutside = dlg.open && outsideDialog(e, dlg);
      });
      dlg.addEventListener('pointerup', (e) => {
        if (pressedOutside && dlg.open && outsideDialog(e, dlg)) {
          dlg.close();
        }
        pressedOutside = false;
      });
    }
  });

  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-dialog]');
    if (closeBtn) {
      closeDialog(closeBtn.dataset.closeDialog);
    }
  });
}

/* ==================== 4. 评分、数据访问与盲测工具 ==================== */
function getEffectiveRating(sc, mode = 'hybrid') {
  const human = sc && sc.rating > 0 ? Number(sc.rating) : 0;
  const ai = sc && sc.ai_score && sc.ai_score.rating > 0 ? Number(sc.ai_score.rating) : 0;
  if (mode === 'human') return human;
  if (mode === 'ai') return ai;
  return human || ai;
}

function getPrompt(pid) {
  return state.prompts.find(p => p.id === pid) || state.prompts[0] || null;
}

function getPromptResults(pid) {
  return state.results[pid] || {};
}

function getScore(pid, model) {
  return (state.scores[pid] && state.scores[pid][model]) || { rating: 0, tags: [], comment: '' };
}

function isPromptUnrated(pid) {
  const resModels = Object.keys(state.results[pid] || {});
  if (!resModels.length) return false;
  return resModels.some(m => getEffectiveRating(getScore(pid, m), 'hybrid') <= 0);
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function ensureBlindOrder(pid, rawModels) {
  const cur = state.blindOrderByPrompt[pid];
  const sameSet = cur && cur.length === rawModels.length && rawModels.every(m => cur.includes(m));
  if (!sameSet) {
    state.blindOrderByPrompt[pid] = shuffleArray(rawModels);
  }
  return state.blindOrderByPrompt[pid];
}

function getOrderedModelsForPrompt(pid, rawModels) {
  if (!state.hideModelNames) return rawModels;
  return ensureBlindOrder(pid, rawModels);
}

function isModelRevealed(pid, model) {
  if (!state.hideModelNames) return true;
  const set = state.revealedModelsByPrompt[pid];
  return !!(set && set.has(model));
}

function getBlindAlias(pid, model) {
  const rawModels = Object.keys(getPromptResults(pid));
  const order = ensureBlindOrder(pid, rawModels.includes(model) ? rawModels : [...rawModels, model]);
  const idx = order.indexOf(model);
  if (idx === -1) return '匿名模型';
  const letter = idx < 26 ? String.fromCharCode(65 + idx) : String(idx + 1);
  return `模型 ${letter}`;
}

function getDisplayModelName(pid, model) {
  if (!state.hideModelNames) return model;
  const alias = getBlindAlias(pid, model);
  return isModelRevealed(pid, model) ? `${alias} · ${model}` : alias;
}

function toggleRevealModel(pid, model) {
  if (!state.hideModelNames || !pid || !model) return;
  if (!state.revealedModelsByPrompt[pid]) {
    state.revealedModelsByPrompt[pid] = new Set();
  }
  const set = state.revealedModelsByPrompt[pid];
  const willReveal = !set.has(model);
  if (willReveal) set.add(model);
  else set.delete(model);

  const domId = safeDomId(model);
  const titleEl = $('card-model-' + domId);
  if (titleEl) {
    titleEl.textContent = getDisplayModelName(pid, model);
    titleEl.classList.toggle('revealed', willReveal);
  }
  const btnEl = $('btn-reveal-' + domId);
  if (btnEl) {
    btnEl.innerHTML = ico(willReveal ? 'eye-off' : 'eye', 'ico-12') + (willReveal ? '隐藏' : '揭晓');
    btnEl.title = willReveal ? '重新隐藏该模型真实名称' : '单独显示该模型真实名称';
    btnEl.classList.toggle('active-btn', willReveal);
  }
  renderModelPills();
  if (isModelsDrawerActive()) renderDrawer(true);
  const alias = getBlindAlias(pid, model);
  showToast(willReveal ? `已显示 ${alias}：${model}` : `已重新隐藏 ${alias} 的真实名称`);
}

function toggleRevealReportModel(model) {
  if (!state.hideModelNames || !model) return;
  if (state.revealedModelsInReport.has(model)) state.revealedModelsInReport.delete(model);
  else state.revealedModelsInReport.add(model);
  renderReportModalBody();
}

function updateBlindToggleUi() {
  const btn = $('btnToggleHideNames');
  const shuf = $('btnShuffleBlind');
  if (btn) {
    btn.innerHTML = ico('eye-off') + '<span class="btn-label">盲测</span>';
    btn.classList.toggle('active-btn', state.hideModelNames);
    btn.setAttribute('aria-pressed', state.hideModelNames ? 'true' : 'false');
  }
  if (shuf) {
    shuf.hidden = !state.hideModelNames;
  }

  const chkScores = $('chkHideScores');
  if (chkScores) chkScores.checked = state.hideScores;
  const chkTimebar = $('chkShowTimebar');
  if (chkTimebar) chkTimebar.checked = !state.hideTimebar;
  const hSlider = $('heightSlider');
  if (hSlider) hSlider.value = String(state.frameHeight);
  const hVal = $('heightVal');
  if (hVal) hVal.textContent = `${state.frameHeight}px`;

  const appEl = $('app');
  if (appEl) {
    appEl.classList.toggle('hide-scores', state.hideScores);
    appEl.classList.toggle('hide-timebar', state.hideTimebar);
  }
  syncThemeButtonsUi();
}

function toggleHideTimebar(forceShow) {
  state.hideTimebar = typeof forceShow === 'boolean' ? !forceShow : !state.hideTimebar;
  writeStrStorage('arena_hide_timebar', state.hideTimebar ? '1' : '0');
  updateBlindToggleUi();
  showToast(state.hideTimebar ? '已隐藏起止时间条' : '已显示起止时间条');
}

function toggleHideScores(forceHide) {
  state.hideScores = typeof forceHide === 'boolean' ? forceHide : !state.hideScores;
  writeStrStorage('arena_hide_scores', state.hideScores ? '1' : '0');
  updateBlindToggleUi();
  showToast(state.hideScores ? '已隐藏打分结果（纯净预览模式）' : '已显示打分结果');
}

function toggleHideModelNames() {
  state.hideModelNames = !state.hideModelNames;
  writeStrStorage('arena_hide_model_names', state.hideModelNames ? '1' : '0');
  state.revealedModelsByPrompt = {};
  state.revealedModelsInReport.clear();
  if (state.hideModelNames) {
    state.blindOrderByPrompt = {};
    closeSidebarModelPopover();
  }
  updateBlindToggleUi();
  renderAll();
  if (isDialogOpen('reportModal')) renderReportModalBody();
  showToast(state.hideModelNames ? '已开启盲测模式（可点击单个模型单独揭晓/隐藏）' : '已显示真实模型名称');
}

function reshuffleBlindCurrent() {
  if (!state.hideModelNames || !state.currentPromptId) return;
  const rawModels = Object.keys(getPromptResults(state.currentPromptId));
  state.blindOrderByPrompt[state.currentPromptId] = shuffleArray(rawModels);
  state.revealedModelsByPrompt[state.currentPromptId] = new Set();
  renderModelPills();
  renderArena();
  if (isModelsDrawerActive()) renderDrawer(true);
  showToast('已重新随机打乱当前题盲测顺序并重置揭晓状态');
}

/* ==================== 5. 数据拉取 ==================== */
function resolveAssetUrl(url) {
  if (!url || state.assetBase === '/') return url;
  if (url.startsWith('/svg-viewer.html?')) {
    const qIdx = url.indexOf('?');
    const params = new URLSearchParams(url.slice(qIdx + 1));
    const innerSrc = params.get('src') || '';
    if (innerSrc.startsWith('/')) params.set('src', './' + innerSrc.slice(1));
    return './svg-viewer.html?' + params.toString();
  }
  if (url.startsWith('/')) return './' + url.slice(1);
  return url;
}

function applyStaticModeUi() {
  const isStatic = !!state.staticMode;
  document.documentElement.classList.toggle('static-mode', isStatic);
  for (const id of ['btnOpenPaste', 'btnOpenJudge', 'btnOpenRun', 'btnRefresh', 'runLiveBadge', 'judgeLiveBadge']) {
    const el = $(id);
    if (el) el.hidden = isStatic;
  }
  const vp = document.querySelector('.version-pill');
  if (vp) vp.textContent = isStatic ? 'v2.0 · 静态只读' : 'v2.0';
}

async function fetchData(keepSelection = true) {
  let res = await fetch('/api/data');
  let assetBase = '/';
  if (!res.ok) {
    res = await fetch('./data/meta.json');
    assetBase = './';
  }
  if (!res.ok) throw new Error(`加载数据失败: HTTP ${res.status}`);
  const data = await res.json();
  state.assetBase = assetBase;
  state.staticMode = !!data.static_mode;

  if (data.chunks && typeof data.chunks === 'object') {
    const chunkUrl = (p) => (!p ? '' : (p.startsWith('/') ? (assetBase === '/' ? p : './' + p.slice(1)) : assetBase + p.replace(/^\.\//, '')));
    const [promptsRes, scoresRes] = await Promise.all([
      data.chunks.prompts ? fetch(chunkUrl(data.chunks.prompts)) : Promise.resolve(null),
      data.chunks.scores ? fetch(chunkUrl(data.chunks.scores)) : Promise.resolve(null),
    ]);
    if (promptsRes) {
      if (!promptsRes.ok) throw new Error(`加载题库失败: HTTP ${promptsRes.status}`);
      data.prompts = await promptsRes.json();
    }
    if (scoresRes) {
      if (!scoresRes.ok) throw new Error(`加载评分失败: HTTP ${scoresRes.status}`);
      data.scores = await scoresRes.json();
    }
  }

  state.prompts = data.prompts || [];
  state.categories = data.categories || [];
  state.models = data.models || [];
  state.results = data.results || {};
  state.scores = data.scores || {};
  if (state.assetBase !== '/') {
    for (const mdict of Object.values(state.results)) {
      if (!mdict || typeof mdict !== 'object') continue;
      for (const item of Object.values(mdict)) {
        if (!item || typeof item !== 'object') continue;
        item.preview_url = resolveAssetUrl(item.preview_url);
        item.raw_url = resolveAssetUrl(item.raw_url);
        if (Array.isArray(item.alt_files)) {
          item.alt_files = item.alt_files.map(af => ({
            ...af,
            preview_url: resolveAssetUrl(af.preview_url),
            raw_url: resolveAssetUrl(af.raw_url),
          }));
        }
      }
    }
  }
  state.hasModelsJson = !!data.has_models_json;
  state.configuredModels = data.configured_models || [];
  state.cliPresets = data.cli_presets || [];
  state.defaultCliInstruction = data.default_cli_instruction || '';
  state.runState = data.run_state || { running: false, logs: [], pending: [] };
  state.judgeState = data.judge_state || { running: false, logs: [], pending: [] };
  applyStaticModeUi();

  if (!keepSelection) {
    if (state.runState.running && (state.runState.mode === 'cli' || state.runState.mode === 'api')) {
      state.runMode = state.runState.mode;
    } else if (!state.cliPresets.length && state.hasModelsJson) {
      state.runMode = 'api';
    }
  } else if (!state.cliPresets.length && state.hasModelsJson) {
    state.runMode = 'api';
  }

  const validCliSet = new Set(state.cliPresets.map(p => p.name));
  const validApiSet = new Set(state.configuredModels.map(m => m.name));
  const validResultModels = new Set(state.models);
  state.sidebarModels = new Set([...state.sidebarModels].filter(m => validResultModels.has(m)));
  state.runSelectedCliModels = new Set([...state.runSelectedCliModels].filter(n => validCliSet.has(n)));
  state.selectedJudges = (state.selectedJudges || []).filter(j =>
    (j.mode === 'cli' && validCliSet.has(j.model)) || (j.mode === 'api' && validApiSet.has(j.model))
  );
  if (!state.selectedJudges.length) {
    if (state.cliPresets.length) state.selectedJudges = [{ mode: 'cli', model: state.cliPresets[0].name }];
    else if (state.configuredModels.length) state.selectedJudges = [{ mode: 'api', model: state.configuredModels[0].name }];
  }

  state.rootDir = data.root_dir || '';
  state.resultsDir = data.results_dir || '';

  const catSelect = $('catSelect');
  const prevCat = catSelect ? (catSelect.value || 'all') : 'all';
  if (catSelect) {
    catSelect.innerHTML = `<option value="all">全部分类 (${state.prompts.length})</option>` +
      state.categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if ([...catSelect.options].some(o => o.value === prevCat)) catSelect.value = prevCat;
  }

  const dl = $('knownModelsDatalist');
  if (dl) {
    const allKnown = [
      ...new Set([
        ...state.models,
        ...state.cliPresets.map(m => m.name),
        ...state.configuredModels.map(m => m.name),
      ]),
    ].filter(Boolean);
    dl.innerHTML = allKnown.map(m => `<option value="${escapeHtml(m)}">`).join('');
  }

  if (!keepSelection || !state.currentPromptId || !state.prompts.some(p => p.id === state.currentPromptId)) {
    const firstWithRes = state.prompts.find(p => Object.keys(state.results[p.id] || {}).length > 0);
    state.currentPromptId = (firstWithRes || state.prompts[0] || {}).id || null;
  }

  syncSelectedModelsForCurrentPrompt();
  renderAll();
  updateRunBadge();
  updateJudgeBadge();
  if (!state.staticMode) {
    if (state.runState.running) startRunPolling();
    if (state.judgeState.running) startJudgePolling();
  }
}

/* ==================== 6. 同屏上限、Pin 固定与槽位管理 ==================== */
function getMaxCompareModels() {
  const n = parseInt(state.maxCompareModels, 10);
  if (!Number.isFinite(n) || n < MIN_COMPARE_MODELS) return MIN_COMPARE_MODELS;
  return Math.min(MAX_COMPARE_MODELS_LIMIT, n);
}

function updateMaxCompareUi() {
  const n = getMaxCompareModels();
  const inp = $('maxModelsInput');
  if (inp) inp.value = String(n);
  const dec = $('btnMaxModelsDec');
  if (dec) dec.disabled = n <= MIN_COMPARE_MODELS;
  const inc = $('btnMaxModelsInc');
  if (inc) inc.disabled = n >= MAX_COMPARE_MODELS_LIMIT;
}

function setMaxCompareModels(rawVal, { silent = false } = {}) {
  const prev = getMaxCompareModels();
  let n = parseInt(rawVal, 10);
  let clampedLow = false;
  if (!Number.isFinite(n) || n < MIN_COMPARE_MODELS) {
    n = MIN_COMPARE_MODELS;
    clampedLow = true;
  } else if (n > MAX_COMPARE_MODELS_LIMIT) {
    n = MAX_COMPARE_MODELS_LIMIT;
  }
  state.maxCompareModels = n;
  writeStrStorage('arena_max_compare_models', String(n));
  updateMaxCompareUi();

  let trimmed = false;
  if (state.selectedModels.length > n) {
    const pinnedSlots = state.selectedModels.filter(m => state.pinnedModels.has(m));
    const unpinnedSlots = state.selectedModels.filter(m => !state.pinnedModels.has(m));
    const keptSet = new Set([
      ...pinnedSlots.slice(0, n),
      ...unpinnedSlots.slice(0, Math.max(0, n - pinnedSlots.length)),
    ]);
    for (const m of state.selectedModels) {
      if (!keptSet.has(m)) state.pinnedModels.delete(m);
    }
    state.selectedModels = state.selectedModels.filter(m => keptSet.has(m));
    state.replaceCursor = state.selectedModels.length ? state.replaceCursor % state.selectedModels.length : 0;
    trimmed = true;
  }

  renderModelPills();
  if (trimmed) renderArena();
  if (isModelsDrawerActive()) renderDrawer(true);

  if (!silent) {
    if (clampedLow) showToast(`同屏显示上限须大于 1（已设为 ${n}）`);
    else if (n !== prev) {
      showToast(trimmed ? `同屏上限已调整为 ${n} 个（已自动收缩多余卡片）` : `同屏上限已调整为 ${n} 个模型`);
    }
  }
}

function syncSelectedModelsForCurrentPrompt() {
  const maxN = getMaxCompareModels();
  const available = Object.keys(getPromptResults(state.currentPromptId));
  const availSet = new Set(available);
  const activeFilter = getActiveSidebarModels();

  if (activeFilter.length > 0 && state.sidebarModelMode !== 'missing') {
    const next = [];
    const pushIfAvail = (m) => {
      if (availSet.has(m) && !next.includes(m) && next.length < maxN) next.push(m);
    };
    for (const pm of state.pinnedModels) pushIfAvail(pm);
    for (const fm of activeFilter) pushIfAvail(fm);
    for (const km of state.selectedModels) pushIfAvail(km);
    state.selectedModels = next.length > 0 ? next.slice(0, maxN) : available.slice(0, maxN);
    state.replaceCursor = state.selectedModels.length ? state.replaceCursor % state.selectedModels.length : 0;
    return;
  }

  const kept = state.selectedModels.filter(m => availSet.has(m));
  for (const pm of state.pinnedModels) {
    if (availSet.has(pm) && !kept.includes(pm)) {
      if (kept.length < maxN) {
        kept.push(pm);
      } else {
        const repIdx = kept.findIndex(x => !state.pinnedModels.has(x));
        if (repIdx !== -1) kept[repIdx] = pm;
      }
    }
  }
  state.selectedModels = kept.length > 0 ? kept.slice(0, maxN) : available.slice(0, maxN);
  state.replaceCursor = state.selectedModels.length ? state.replaceCursor % state.selectedModels.length : 0;
}

function isModelsDrawerActive() {
  return state.drawerOpen && state.drawerTab === 'models';
}

function isModelPinned(model) {
  return state.pinnedModels.has(model) && state.selectedModels.includes(model);
}

function getPinnedActiveModels() {
  return state.selectedModels.filter(m => state.pinnedModels.has(m));
}

function removeModelFromSlots(model) {
  const idx = state.selectedModels.indexOf(model);
  if (idx !== -1) {
    state.selectedModels.splice(idx, 1);
    if (idx < state.replaceCursor) state.replaceCursor--;
    state.replaceCursor = state.selectedModels.length
      ? Math.max(0, Math.min(state.replaceCursor, state.selectedModels.length - 1))
      : 0;
  }
  state.pinnedModels.delete(model);
}

function addOrReplaceCompareModel(model, { silent = false } = {}) {
  const maxN = getMaxCompareModels();
  if (state.selectedModels.includes(model)) {
    return { changed: false, action: 'exists' };
  }
  if (state.selectedModels.length < maxN) {
    state.selectedModels.push(model);
    return { changed: true, action: 'added', index: state.selectedModels.length - 1 };
  }
  const len = state.selectedModels.length;
  let targetIdx = -1;
  for (let step = 0; step < len; step++) {
    const idx = (state.replaceCursor + step) % len;
    if (!state.pinnedModels.has(state.selectedModels[idx])) {
      targetIdx = idx;
      break;
    }
  }
  if (targetIdx === -1) {
    if (!silent) {
      showToast(`当前 ${maxN} 个对比位已全部固定（Pin），请先取消某个固定后再切换`);
    }
    return { changed: false, action: 'all_pinned' };
  }
  const replaced = state.selectedModels[targetIdx];
  state.selectedModels[targetIdx] = model;
  state.replaceCursor = (targetIdx + 1) % len;
  if (!silent) {
    showToast(`已替换 ${getDisplayModelName(state.currentPromptId, replaced)} → ${getDisplayModelName(state.currentPromptId, model)}`);
  }
  return { changed: true, action: 'replaced', index: targetIdx, replaced };
}

function togglePinModel(model) {
  if (!model) return;
  const maxN = getMaxCompareModels();
  const disp = getDisplayModelName(state.currentPromptId, model);
  if (!state.selectedModels.includes(model)) {
    const res = addOrReplaceCompareModel(model, { silent: true });
    if (!res.changed && res.action === 'all_pinned') {
      showToast(`当前 ${maxN} 个对比位已全部固定（Pin），请先取消某个固定后再切换`);
      return;
    }
    state.pinnedModels.add(model);
    renderModelPills();
    renderArena();
    if (isModelsDrawerActive()) renderDrawer(true);
    showToast(`已加入对比并固定 ${disp}`);
    return;
  }
  const willPin = !state.pinnedModels.has(model);
  if (willPin) state.pinnedModels.add(model);
  else state.pinnedModels.delete(model);

  // 原地局部更新，绝不重载 iframe
  const domId = safeDomId(model);
  const card = $('card-' + domId);
  if (card) card.classList.toggle('pinned', willPin);
  const btn = $('btn-pin-' + domId);
  if (btn) {
    btn.classList.toggle('pinned', willPin);
    btn.setAttribute('aria-pressed', willPin ? 'true' : 'false');
    btn.title = willPin ? '已固定（切换模型时不替换），点击取消固定' : '固定此模型（切换模型时不替换）';
  }
  renderModelPills();
  if (isModelsDrawerActive()) renderDrawer(true);
  showToast(willPin ? `已固定 ${disp}（切换时不替换）` : `已取消固定 ${disp}`);
}

function unpinAllModels() {
  state.pinnedModels.clear();
  document.querySelectorAll('.arena-card.pinned').forEach(c => c.classList.remove('pinned'));
  document.querySelectorAll('.btn-pin.pinned').forEach(b => {
    b.classList.remove('pinned');
    b.setAttribute('aria-pressed', 'false');
    b.title = '固定此模型（切换模型时不替换）';
  });
  renderModelPills();
  if (isModelsDrawerActive()) renderDrawer(true);
  showToast('已取消全部模型固定');
}

/* ==================== 7. 左侧全题库 & 覆盖率进度条 ==================== */
function renderAll() {
  updateBlindToggleUi();
  renderSidebar();
  renderHeader();
  renderModelPills();
  renderArena();
  renderDrawer();
}

function saveCollapsedCats() {
  try { localStorage.setItem(COLLAPSED_CATS_KEY, JSON.stringify([...state.collapsedCats])); } catch {}
}

function isPopoverOpen(el) {
  if (!el) return false;
  try {
    return el.matches(':popover-open');
  } catch {
    return el.classList.contains(':popover-open');
  }
}

function openSidebarModelPopover() {
  const pop = $('sbModelPopover');
  if (!pop || state.hideModelNames) return;
  if (typeof pop.showPopover === 'function') {
    if (!isPopoverOpen(pop)) pop.showPopover();
  } else {
    pop.classList.add(':popover-open');
    const inp = $('sbModelSearch');
    if (inp) inp.value = state.sidebarModelSearch || '';
    renderSidebarModelPopover();
    setTimeout(() => inp?.focus(), 0);
  }
}

function closeSidebarModelPopover() {
  const pop = $('sbModelPopover');
  if (!pop) return;
  if (typeof pop.hidePopover === 'function') {
    if (isPopoverOpen(pop)) pop.hidePopover();
  } else {
    pop.classList.remove(':popover-open');
  }
}

function getActiveSidebarModels() {
  if (state.hideModelNames) return [];
  const valid = new Set(state.models);
  return [...state.sidebarModels].filter(m => valid.has(m));
}

function getModelPromptCountMap() {
  const map = new Map();
  state.models.forEach(m => map.set(m, 0));
  state.prompts.forEach(p => {
    const resMap = state.results[p.id] || {};
    Object.keys(resMap).forEach(m => {
      map.set(m, (map.get(m) || 0) + 1);
    });
  });
  return map;
}

function promptMatchesSidebarModels(pid, activeModels, mode = state.sidebarModelMode) {
  if (!activeModels.length) return true;
  const resMap = state.results[pid] || {};
  if (mode === 'all') return activeModels.every(m => Boolean(resMap[m]));
  if (mode === 'missing') return activeModels.some(m => !resMap[m]);
  return activeModels.some(m => Boolean(resMap[m]));
}

function isPromptUnratedForModels(pid, activeModels) {
  if (!activeModels.length) return isPromptUnrated(pid);
  const resMap = state.results[pid] || {};
  const present = activeModels.filter(m => Boolean(resMap[m]));
  if (!present.length) return false;
  return present.some(m => getEffectiveRating(getScore(pid, m), 'hybrid') <= 0);
}

function getFilteredSidebarPrompts() {
  const searchEl = $('searchInput');
  const q = (searchEl ? searchEl.value : '').trim().toLowerCase();
  const catEl = $('catSelect');
  const cat = catEl ? catEl.value : 'all';
  const activeModels = getActiveSidebarModels();

  return state.prompts.filter(p => {
    if (cat !== 'all' && p.category !== cat) return false;
    if (activeModels.length > 0 && !promptMatchesSidebarModels(p.id, activeModels, state.sidebarModelMode)) return false;
    const count = activeModels.length > 0
      ? activeModels.filter(m => Boolean((state.results[p.id] || {})[m])).length
      : Object.keys(state.results[p.id] || {}).length;
    if (state.sidebarFilter === 'has' && count === 0) return false;
    if (state.sidebarFilter === 'unrated' && !isPromptUnratedForModels(p.id, activeModels)) return false;
    if (q) {
      const hay = `${p.id} ${p.display_name} ${p.short_title} ${p.core} ${p.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function getSidebarModelModeLabel(mode = state.sidebarModelMode) {
  if (mode === 'all') return '同时含';
  if (mode === 'missing') return '缺结果';
  return '含任一';
}

function renderSidebarModelTrigger() {
  const btn = $('btnSbModelFilter');
  const txt = $('sbModelTriggerText');
  const cnt = $('sbModelTriggerCnt');
  const clearBtn = $('btnClearSbModels');
  const strip = $('sbModelActiveStrip');
  if (!btn || !txt || !cnt) return;

  if (state.hideModelNames) {
    btn.disabled = true;
    btn.classList.remove('is-active');
    btn.title = '盲测模式下已禁用按模型筛选，关闭盲测后恢复';
    txt.textContent = '模型筛选（盲测中已禁用）';
    cnt.hidden = true;
    cnt.textContent = '';
    if (clearBtn) clearBtn.hidden = true;
    if (strip) {
      strip.hidden = true;
      strip.innerHTML = '';
    }
    return;
  }

  btn.disabled = false;
  const activeModels = getActiveSidebarModels();
  if (!activeModels.length) {
    btn.classList.remove('is-active');
    btn.title = `按模型筛选题目（当前共 ${state.models.length} 个模型）`;
    txt.textContent = '全部模型';
    cnt.hidden = false;
    cnt.textContent = String(state.models.length);
    if (clearBtn) clearBtn.hidden = true;
    if (strip) {
      strip.hidden = true;
      strip.innerHTML = '';
    }
    return;
  }

  const mode = state.sidebarModelMode;
  const hitCount = state.prompts.filter(p => promptMatchesSidebarModels(p.id, activeModels, mode)).length;
  btn.classList.add('is-active');
  if (clearBtn) clearBtn.hidden = false;
  cnt.hidden = false;

  if (activeModels.length === 1) {
    const onlyModel = activeModels[0];
    txt.textContent = onlyModel;
    cnt.textContent = mode === 'missing' ? `缺${hitCount}` : String(hitCount);
    btn.title = `当前筛选：${onlyModel}（${getSidebarModelModeLabel(mode)} · 命中 ${hitCount} 题）`;
    if (strip) {
      if (mode === 'missing') {
        strip.hidden = false;
        strip.innerHTML = `
          <span class="sb-model-chip is-missing" title="${escapeHtml(onlyModel)}">
            <span class="sb-model-chip-name">仅看缺失：${escapeHtml(onlyModel)}</span>
            <button type="button" class="sb-model-chip-rm" data-sbm-remove="${escapeHtml(onlyModel)}" aria-label="移除 ${escapeHtml(onlyModel)}">${ico('x', 'ico-12')}</button>
          </span>`;
      } else {
        strip.hidden = true;
        strip.innerHTML = '';
      }
    }
    return;
  }

  const modeText = getSidebarModelModeLabel(mode);
  txt.textContent = `已选 ${activeModels.length} 个模型 · ${modeText}`;
  cnt.textContent = String(hitCount);
  btn.title = `已选 ${activeModels.length} 个模型（${modeText} · 命中 ${hitCount} 题）：${activeModels.join(', ')}`;
  if (strip) {
    strip.hidden = false;
    strip.innerHTML = activeModels.map(m => `
      <span class="sb-model-chip ${mode === 'missing' ? 'is-missing' : ''}" title="${escapeHtml(m)}">
        <span class="sb-model-chip-name">${escapeHtml(m)}</span>
        <button type="button" class="sb-model-chip-rm" data-sbm-remove="${escapeHtml(m)}" aria-label="移除 ${escapeHtml(m)}">${ico('x', 'ico-12')}</button>
      </span>`).join('');
  }
}

function getSidebarModelMetaList() {
  const counts = getModelPromptCountMap();
  return state.models.map(m => ({
    ...parseResultModelMeta(m),
    promptCount: counts.get(m) || 0,
  }));
}

function syncSidebarModelPopoverMeta() {
  const clearAll = $('btnSbmClearAll');
  const footInfo = $('sbModelFootInfo');
  const useCur = $('btnSbmUseCurrent');
  const activeModels = getActiveSidebarModels();

  if (clearAll) clearAll.hidden = activeModels.length === 0;
  if (useCur) {
    const canUse = !state.hideModelNames && state.selectedModels.some(m => state.models.includes(m));
    useCur.hidden = !canUse;
  }

  $('sbModelSortSeg')?.querySelectorAll('[data-sbm-sort]').forEach(b => {
    const on = b.dataset.sbmSort === state.sidebarModelSort;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  $('sbModelModeSeg')?.querySelectorAll('[data-sbm-mode]').forEach(b => {
    const on = b.dataset.sbmMode === state.sidebarModelMode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  if (footInfo) {
    if (!activeModels.length) {
      footInfo.textContent = `未筛选 · 共 ${state.models.length} 个模型`;
    } else {
      const hitCount = state.prompts.filter(p => promptMatchesSidebarModels(p.id, activeModels, state.sidebarModelMode)).length;
      footInfo.textContent = `已选 ${activeModels.length} · 命中 ${hitCount} / ${state.prompts.length} 题`;
    }
  }

  const tabsEl = $('sbModelCliTabs');
  if (tabsEl) {
    const metas = getSidebarModelMetaList();
    const cliCounts = new Map();
    const cliSelCounts = new Map();
    metas.forEach(mt => {
      cliCounts.set(mt.cli, (cliCounts.get(mt.cli) || 0) + 1);
      if (state.sidebarModels.has(mt.name)) {
        cliSelCounts.set(mt.cli, (cliSelCounts.get(mt.cli) || 0) + 1);
      }
    });
    if (state.sidebarModelCliTab !== 'all' && !cliCounts.has(state.sidebarModelCliTab)) {
      state.sidebarModelCliTab = 'all';
    }
    const selTotal = activeModels.length;
    tabsEl.innerHTML = ['all', ...cliCounts.keys()].map(c => {
      const lbl = getCliLabel(c);
      const cnt = c === 'all' ? metas.length : cliCounts.get(c);
      const sc = c === 'all' ? selTotal : (cliSelCounts.get(c) || 0);
      return `<button type="button" class="cli-ftab ${state.sidebarModelCliTab === c ? 'active' : ''}" data-sbm-cli="${escapeHtml(c)}">${escapeHtml(lbl)} <span class="ftab-cnt">(${cnt})</span>${sc ? `<span class="ftab-sel">${sc}</span>` : ''}</button>`;
    }).join('');
  }
}

function renderSidebarModelPopover({ preserveScroll = false, listOnly = false } = {}) {
  const listEl = $('sbModelList');
  if (!listEl) return;
  const prevScroll = preserveScroll ? listEl.scrollTop : 0;

  if (!listOnly) {
    const inp = $('sbModelSearch');
    if (inp && inp.value !== (state.sidebarModelSearch || '')) {
      inp.value = state.sidebarModelSearch || '';
    }
  }

  syncSidebarModelPopoverMeta();

  const metas = getSidebarModelMetaList();
  const q = (state.sidebarModelSearch || '').trim().toLowerCase();
  const filtered = metas.filter(mt => {
    if (state.sidebarModelCliTab !== 'all' && mt.cli !== state.sidebarModelCliTab) return false;
    if (q) {
      const hay = `${mt.name} ${mt.cli} ${getCliLabel(mt.cli)} ${mt.baseModel} ${mt.effort}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.sidebarModelSort === 'name') {
    filtered.sort((a, b) => collator.compare(a.name, b.name));
  } else {
    filtered.sort((a, b) => (b.promptCount !== a.promptCount ? b.promptCount - a.promptCount : collator.compare(a.name, b.name)));
  }

  if (!filtered.length) {
    listEl.innerHTML = `<div class="pending-empty">没有匹配的模型</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(mt => {
    const checked = state.sidebarModels.has(mt.name);
    const badgeLabel = mt.cli === 'other' ? '自定义' : getCliLabel(mt.cli);
    return `
      <div class="sbm-item ${checked ? 'selected' : ''}" data-sbm-row="${escapeHtml(mt.name)}">
        <label class="sbm-item-main" title="${escapeHtml(mt.name)}（${mt.promptCount} 题）">
          <input type="checkbox" class="sbm-chk" value="${escapeHtml(mt.name)}" ${checked ? 'checked' : ''}>
          <span class="cli-badge cli-${escapeHtml(mt.cli)}">${escapeHtml(badgeLabel)}</span>
          <span class="sbm-name">${escapeHtml(mt.name)}</span>
        </label>
        <span class="sbm-cnt mono">${mt.promptCount}</span>
        <button type="button" class="sbm-only-btn" data-sbm-only="${escapeHtml(mt.name)}" title="仅看 ${escapeHtml(mt.name)} 的题目">仅看</button>
      </div>`;
  }).join('');

  if (preserveScroll) listEl.scrollTop = prevScroll;
}

function applySidebarModelFilterOnly(model) {
  if (!model || !state.models.includes(model)) return;
  state.sidebarModels = new Set([model]);
  state.sidebarModelMode = 'any';
  closeSidebarModelPopover();
  renderSidebar();

  const curResMap = getPromptResults(state.currentPromptId);
  if (curResMap[model] && !state.selectedModels.includes(model)) {
    const prevSig = state.selectedModels.join('\u0000');
    syncSelectedModelsForCurrentPrompt();
    if (state.selectedModels.join('\u0000') !== prevSig) {
      renderModelPills();
      renderArena();
      if (isModelsDrawerActive()) renderDrawer(true);
    }
  }
}

function renderSidebar() {
  renderSidebarModelTrigger();

  const searchEl = $('searchInput');
  const q = (searchEl ? searchEl.value : '').trim().toLowerCase();
  const activeModels = getActiveSidebarModels();
  const isModelFiltered = activeModels.length > 0;
  const totalPrompts = state.prompts.length;

  let totalResults = 0;
  let hasCount = 0;
  let unratedCount = 0;
  let statText = '';
  let pct = 0;

  if (isModelFiltered) {
    let matchedCount = 0;
    state.prompts.forEach(p => {
      const resMap = state.results[p.id] || {};
      const presentCount = activeModels.filter(m => Boolean(resMap[m])).length;
      if (promptMatchesSidebarModels(p.id, activeModels, state.sidebarModelMode)) {
        matchedCount++;
      }
      if (presentCount > 0) {
        hasCount++;
        if (isPromptUnratedForModels(p.id, activeModels)) unratedCount++;
      }
    });
    pct = totalPrompts > 0 ? Math.round((matchedCount / totalPrompts) * 100) : 0;
    statText = `命中 ${matchedCount} / ${totalPrompts} 题 · ${getSidebarModelModeLabel(state.sidebarModelMode)}`;
  } else {
    state.prompts.forEach(p => {
      const cnt = Object.keys(state.results[p.id] || {}).length;
      totalResults += cnt;
      if (cnt > 0) {
        hasCount++;
        if (isPromptUnrated(p.id)) unratedCount++;
      }
    });
    pct = totalPrompts > 0 ? Math.round((hasCount / totalPrompts) * 100) : 0;
    statText = `${totalPrompts} 题 · ${totalResults} 份结果`;
  }

  if ($('globalStat')) $('globalStat').textContent = statText;
  if ($('globalCoveragePct')) $('globalCoveragePct').textContent = `${pct}%`;
  if ($('globalCoverageBar')) $('globalCoverageBar').style.width = `${pct}%`;
  if ($('modelCountHint')) {
    $('modelCountHint').textContent = isModelFiltered
      ? `已选 ${activeModels.length} / ${state.models.length} 个模型`
      : `${state.models.length} 个模型`;
  }

  const filterGroup = $('sbFilterGroup');
  if (filterGroup) {
    filterGroup.querySelectorAll('[data-sb-filter]').forEach(btn => {
      const f = btn.dataset.sbFilter;
      const active = f === state.sidebarFilter;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (f === 'all') btn.textContent = `全部 ${totalPrompts}`;
      else if (f === 'has') btn.textContent = `有结果 ${hasCount}`;
      else if (f === 'unrated') btn.textContent = `未评分 ${unratedCount}`;
    });
  }

  const filtered = getFilteredSidebarPrompts();

  const groups = new Map();
  filtered.forEach(p => {
    if (!groups.has(p.category)) groups.set(p.category, []);
    groups.get(p.category).push(p);
  });

  const listEl = $('promptList');
  if (!listEl) return;

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="pending-empty sb-empty">
        <span>没有匹配的题目</span>
        <button type="button" class="btn btn-sm" data-sb-reset-filters="1">重置全部筛选</button>
      </div>`;
    return;
  }

  const forceOpen = Boolean(q) || isModelFiltered;
  let html = '';
  for (const [gName, list] of groups.entries()) {
    const isOpen = forceOpen || !state.collapsedCats.has(gName);
    const itemsHtml = list.map(p => {
      const resMap = state.results[p.id] || {};
      const resModels = Object.keys(resMap);
      const active = p.id === state.currentPromptId ? 'active' : '';
      let badgeCls = 'p-badge';
      let badgeText = String(resModels.length);
      let tip = '';

      if (activeModels.length === 1) {
        const m = activeModels[0];
        if (resMap[m]) {
          const sc = getScore(p.id, m);
          const humanR = sc && sc.rating > 0 ? Number(sc.rating) : 0;
          const aiR = sc && sc.ai_score && sc.ai_score.rating > 0 ? Number(sc.ai_score.rating) : 0;
          if (humanR > 0) {
            badgeCls = 'p-badge has';
            badgeText = `★${Number.isInteger(humanR) ? humanR : humanR.toFixed(1)}`;
            tip = `${m} · 人工评分 ${badgeText}`;
          } else if (aiR > 0) {
            badgeCls = 'p-badge has is-ai';
            badgeText = `AI ${Number.isInteger(aiR) ? aiR : aiR.toFixed(1)}`;
            tip = `${m} · AI 评分 ${Number.isInteger(aiR) ? aiR : aiR.toFixed(1)}`;
          } else {
            badgeCls = 'p-badge unrated';
            badgeText = '未评';
            tip = `${m} · 已有结果，尚未评分`;
          }
        } else {
          badgeCls = 'p-badge';
          badgeText = String(resModels.length);
          tip = `缺少 ${m} · 其他已有 ${resModels.length} 个模型`;
        }
      } else if (activeModels.length > 1) {
        const matchedModels = activeModels.filter(m => Boolean(resMap[m]));
        const missingModels = activeModels.filter(m => !resMap[m]);
        const hitN = matchedModels.length;
        badgeText = `${hitN}/${activeModels.length}`;
        if (hitN === activeModels.length) {
          badgeCls = isPromptUnratedForModels(p.id, activeModels) ? 'p-badge has unrated' : 'p-badge has';
        } else if (hitN > 0) {
          badgeCls = 'p-badge partial';
        } else {
          badgeCls = 'p-badge';
        }
        const tipParts = [];
        if (matchedModels.length) tipParts.push(`已有: ${matchedModels.join(', ')}`);
        if (missingModels.length) tipParts.push(`缺少: ${missingModels.join(', ')}`);
        tip = tipParts.join(' | ');
      } else {
        const hasRes = resModels.length > 0;
        const unrated = hasRes && isPromptUnrated(p.id);
        badgeCls = hasRes ? (unrated ? 'p-badge has unrated' : 'p-badge has') : 'p-badge';
        tip = hasRes
          ? (state.hideModelNames ? `已有 ${resModels.length} 个模型结果（盲测隐藏中）` : `已有模型: ${resModels.join(', ')}`)
          : '暂无结果';
      }

      return `
        <button type="button" class="prompt-item ${active}" data-pid="${escapeHtml(p.id)}" title="${escapeHtml(tip)}">
          <span class="p-num mono">${escapeHtml(p.id)}</span>
          <span class="p-name">${escapeHtml(p.short_title)}</span>
          <span class="${badgeCls}">${escapeHtml(badgeText)}</span>
        </button>`;
    }).join('');

    html += `
      <details class="cat-group" data-cat="${escapeHtml(gName)}" ${isOpen ? 'open' : ''}>
        <summary>
          <span class="cat-summary-title">${escapeHtml(gName)}</span>
          <span class="cat-summary-cnt mono">${list.length}</span>
        </summary>
        <div class="cat-items">${itemsHtml}</div>
      </details>`;
  }

  listEl._suppressToggle = true;
  listEl.innerHTML = html;
  requestAnimationFrame(() => { listEl._suppressToggle = false; });
}

function selectPrompt(pid) {
  state.currentPromptId = pid;
  syncSelectedModelsForCurrentPrompt();
  renderAll();
  const activeEl = $('promptList')?.querySelector(`.prompt-item[data-pid="${CSS.escape(pid)}"]`);
  if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
}

function renderHeader() {
  const p = getPrompt(state.currentPromptId);
  if (!p) return;
  if ($('curNum')) $('curNum').textContent = `#${p.id}`;
  if ($('curTitle')) $('curTitle').textContent = p.full_title || p.display_name || p.short_title;
  if ($('curDiff')) $('curDiff').textContent = p.difficulty || p.category;
  if ($('curSub')) $('curSub').textContent = p.core || p.output_type || p.filename || '';
}

/* ==================== 8. 模型元解析、控制坞胶囊 & 右侧抽屉 ==================== */
function getCliGroupModelName(pr) {
  const m = String(pr.model || pr.name || '').trim();
  const eff = String(pr.effort || '').trim();
  if (eff && m.toLowerCase().endsWith('-' + eff.toLowerCase()) && m.length > eff.length + 1) {
    return m.slice(0, -(eff.length + 1));
  }
  return m;
}

function getCliLabel(cli) {
  if (cli === 'all') return '全部';
  if (cli === 'other') return '其他';
  if (cli === 'astraflow') return 'AstraFlow';
  return cli;
}

function parseResultModelMeta(modelName) {
  const pr = state.cliPresets.find(p => p.name === modelName);
  if (pr) {
    return {
      cli: pr.cliname,
      baseModel: getCliGroupModelName(pr),
      effort: (pr.effort || '').toLowerCase(),
      name: modelName,
    };
  }
  const knownClis = ['agy', 'agent', 'doubao', 'codex', 'copilot', 'dsh', 'astraflow'];
  let cli = 'other';
  let rest = modelName;
  for (const c of knownClis) {
    if (modelName.toLowerCase().startsWith(c + '-')) {
      cli = c;
      rest = modelName.slice(c.length + 1);
      break;
    }
  }
  let effort = '';
  for (const eff of [...EFFORT_DISPLAY_ORDER].reverse()) {
    if (rest.toLowerCase().endsWith('-' + eff) && rest.length > eff.length + 1) {
      effort = eff;
      rest = rest.slice(0, -(eff.length + 1));
      break;
    }
  }
  return { cli, baseModel: rest, effort, name: modelName };
}

function updateDrawerModelsBadge() {
  const el = $('drawerModelsCount');
  if (!el) return;
  const total = Object.keys(getPromptResults(state.currentPromptId)).length;
  if (!total) {
    el.textContent = '';
    el.title = '';
    el.hidden = true;
  } else {
    const maxN = getMaxCompareModels();
    const cap = Math.min(maxN, total);
    el.textContent = `${state.selectedModels.length}/${cap}`;
    el.title = `当前同屏 ${state.selectedModels.length} 个（最多 ${maxN} 个），本题共 ${total} 个模型结果`;
    el.hidden = false;
  }
}

function toggleComparePicker(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !isModelsDrawerActive();
  if (next) {
    state.drawerOpen = true;
    state.drawerTab = 'models';
    renderDrawer(false);
    renderModelPills();
    setTimeout(() => {
      const inp = $('mpSearchInput');
      if (inp && !state.hideModelNames) inp.focus();
    }, 20);
  } else if (isModelsDrawerActive()) {
    state.drawerOpen = false;
    renderDrawer(false);
    renderModelPills();
  }
}

function applyCompareSelection(nextModels, toastMsg = '') {
  const resMap = getPromptResults(state.currentPromptId);
  const avail = new Set(Object.keys(resMap));
  const clean = [...new Set(nextModels)].filter(m => avail.has(m));
  if (!clean.length) return;

  const maxN = getMaxCompareModels();
  const pinnedActive = state.selectedModels.filter(m => avail.has(m) && state.pinnedModels.has(m)).slice(0, maxN);
  if (pinnedActive.length >= maxN) {
    showToast(`当前 ${maxN} 个对比位已全部固定（Pin），请先取消某个固定后再切换`);
    return;
  }
  const pinnedSet = new Set(pinnedActive);
  const targetTotal = Math.min(maxN, Math.max(pinnedActive.length, clean.length));
  const needNonPinned = targetTotal - pinnedActive.length;
  const pool = clean.filter(m => !pinnedSet.has(m));

  const result = [];
  let placedNonPinned = 0;
  for (const cur of state.selectedModels) {
    if (!avail.has(cur)) continue;
    if (pinnedSet.has(cur)) {
      result.push(cur);
    } else if (placedNonPinned < needNonPinned && pool.length > 0) {
      result.push(pool.shift());
      placedNonPinned++;
    }
  }
  while (result.length < targetTotal && pool.length > 0) {
    result.push(pool.shift());
  }
  state.selectedModels = result.slice(0, maxN);
  state.replaceCursor = 0;
  if (state.selectedModels.length >= 2 && state.cols === 1) {
    setCols(Math.min(state.selectedModels.length, 3));
  }
  renderModelPills();
  renderArena();
  if (isModelsDrawerActive()) renderDrawer(true);
  if (toastMsg) showToast(toastMsg);
}

function renderSlotOverviewHtml(pid, maxN) {
  const slotsHtml = [];
  for (let i = 0; i < maxN; i++) {
    const model = state.selectedModels[i];
    if (model) {
      const pinned = isModelPinned(model);
      const disp = getDisplayModelName(pid, model);
      slotsHtml.push(`
        <div class="slot-chip ${pinned ? 'is-pinned' : 'is-filled'}" data-slot-jump="${escapeHtml(model)}" title="${escapeHtml(disp)}${pinned ? '（已固定）' : ''}">
          <span class="slot-idx mono">${i + 1}</span>
          <span class="slot-name">${escapeHtml(disp)}</span>
          <button type="button" class="slot-state chip-pin ${pinned ? 'on' : ''}" data-mp-pin="${escapeHtml(model)}" title="${pinned ? '取消固定' : '固定此槽位'}">${ico('pin', 'ico-12')}</button>
        </div>`);
    } else {
      slotsHtml.push(`
        <div class="slot-chip is-empty">
          <span class="slot-idx mono">${i + 1}</span>
          <span class="slot-name">空槽位</span>
        </div>`);
    }
  }
  return `
    <div class="slot-overview">
      <div class="slot-overview-head">
        <b>同屏槽位概览 (${state.selectedModels.length}/${maxN})</b>
        <span>点击下方替换未固定槽位</span>
      </div>
      <div class="slot-grid">${slotsHtml.join('')}</div>
    </div>`;
}

function renderDrawerModelsTab(container, preserveScroll = false) {
  const pid = state.currentPromptId;
  const resMap = getPromptResults(pid);
  const rawModels = Object.keys(resMap);
  const models = getOrderedModelsForPrompt(pid, rawModels);
  if (!models.length) {
    container.innerHTML = `<div class="mp-body"><div class="pending-empty">当前题目尚无模型结果</div></div>`;
    return;
  }

  const prevBody = container.querySelector('.mp-body');
  const prevScroll = preserveScroll && prevBody ? prevBody.scrollTop : 0;
  const pinnedCount = getPinnedActiveModels().length;
  const unpinBtnHtml = pinnedCount > 0
    ? `<button type="button" class="qeff-btn" data-mp-act="unpinAll" title="取消全部模型的固定状态">${ico('pin', 'ico-12')} 取消固定(${pinnedCount})</button>`
    : '';
  const maxN = getMaxCompareModels();
  const cap = Math.min(maxN, models.length);
  const slotOverviewHtml = renderSlotOverviewHtml(pid, maxN);

  if (state.hideModelNames) {
    const cardsHtml = models.map(m => {
      const sel = state.selectedModels.includes(m);
      const pinned = isModelPinned(m);
      const dispName = getDisplayModelName(pid, m);
      const rev = isModelRevealed(pid, m);
      const sc = getScore(pid, m);
      const effR = getEffectiveRating(sc, 'hybrid');
      const scoreHtml = effR
        ? `<span class="mp-score-tag ${sc.rating ? 'is-human' : 'is-ai'}">${sc.rating ? '★' : ico('bot', 'ico-12')}${Number.isInteger(effR) ? effR : effR.toFixed(1)}</span>`
        : '';
      const rItem = resMap[m];
      const tHtml = rItem && rItem.elapsed != null
        ? `<span class="ts-mini">${formatDuration(rItem.elapsed, rItem.elapsed_estimated)}</span>`
        : '';
      const pinBtn = sel
        ? `<button type="button" class="chip-pin ${pinned ? 'on' : ''}" data-mp-pin="${escapeHtml(m)}" title="${pinned ? '已固定，点击取消' : '固定此模型'}">${ico('pin', 'ico-12')}</button>`
        : '';
      return `
        <div class="mp-rank-card ${sel ? 'selected' : ''} ${pinned ? 'pinned' : ''}" data-mp-model="${escapeHtml(m)}">
          <div class="mp-card-left">
            <input type="checkbox" ${sel ? 'checked' : ''} tabindex="-1" aria-hidden="true">
            <span class="mp-card-name">${escapeHtml(dispName)}</span>
            <button type="button" class="pill-eye ${rev ? 'on' : ''}" data-mp-eye="${escapeHtml(m)}" title="${rev ? '隐藏真实名称' : '单独揭晓'}">${ico(rev ? 'eye-off' : 'eye', 'ico-12')}</button>
            ${pinBtn}
          </div>
          <div class="mp-card-right">${tHtml}${scoreHtml}</div>
        </div>`;
    }).join('');

    container.innerHTML = `
      ${slotOverviewHtml}
      <div class="mp-head">
        <div class="mp-head-top">
          <span class="mp-blind-title">${ico('eye-off', 'ico-12')} 盲测模型选择（${state.selectedModels.length}/${cap} · 共 ${models.length}）</span>
        </div>
        <div class="run-quick-group">
          <button type="button" class="qeff-btn" data-mp-act="rand2">${ico('shuffle', 'ico-12')} 随机2个</button>
          ${maxN !== 2 ? `<button type="button" class="qeff-btn" data-mp-act="randN">${ico('shuffle', 'ico-12')} 随机${maxN}个</button>` : ''}
          <button type="button" class="qeff-btn" data-mp-act="firstN">前${maxN}个</button>
          <button type="button" class="qeff-btn" data-mp-act="first">仅留1个</button>
          ${unpinBtnHtml}
        </div>
      </div>
      <div class="mp-body s-scroll"><div class="mp-ranked-grid">${cardsHtml}</div></div>
      <div class="mp-foot"><span>最多同屏 ${maxN} 个 · 切换依次替换未固定槽位</span></div>`;
    const nb = container.querySelector('.mp-body');
    if (nb && prevScroll) nb.scrollTop = prevScroll;
    container._filteredMetas = [];
    container._allModels = models;
    return;
  }

  const metas = models.map(m => ({ ...parseResultModelMeta(m), item: resMap[m], score: getScore(pid, m) }));
  const cliCounts = new Map();
  const cliSelCounts = new Map();
  metas.forEach(mt => {
    cliCounts.set(mt.cli, (cliCounts.get(mt.cli) || 0) + 1);
    if (state.selectedModels.includes(mt.name)) {
      cliSelCounts.set(mt.cli, (cliSelCounts.get(mt.cli) || 0) + 1);
    }
  });
  if (state.pickerCliTab !== 'all' && !cliCounts.has(state.pickerCliTab)) state.pickerCliTab = 'all';

  const cliTabsHtml = ['all', ...cliCounts.keys()].map(c => {
    const lbl = getCliLabel(c);
    const cnt = c === 'all' ? metas.length : cliCounts.get(c);
    const sc = c === 'all' ? state.selectedModels.length : (cliSelCounts.get(c) || 0);
    return `<button type="button" class="cli-ftab ${state.pickerCliTab === c ? 'active' : ''}" data-mp-cli="${escapeHtml(c)}">${escapeHtml(lbl)} <span class="ftab-cnt">(${cnt})</span>${sc ? `<span class="ftab-sel">${sc}</span>` : ''}</button>`;
  }).join('');

  const q = (state.pickerSearch || '').trim().toLowerCase();
  const filtered = metas.filter(mt => {
    if (state.pickerCliTab !== 'all' && mt.cli !== state.pickerCliTab) return false;
    if (q) {
      const hay = `${mt.name} ${mt.cli} ${mt.baseModel} ${mt.effort}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortMode = state.pickerSort || 'default';
  let bodyHtml = '';
  if (!filtered.length) {
    bodyHtml = `<div class="pending-empty">没有匹配的结果模型</div>`;
  } else if (sortMode === 'score' || sortMode === 'fast') {
    const sorted = [...filtered].sort((a, b) => {
      if (sortMode === 'score') {
        const ra = getEffectiveRating(a.score, 'hybrid');
        const rb = getEffectiveRating(b.score, 'hybrid');
        return rb !== ra ? rb - ra : collator.compare(a.name, b.name);
      }
      const ta = a.item && a.item.elapsed != null ? Number(a.item.elapsed) : 1e9;
      const tb = b.item && b.item.elapsed != null ? Number(b.item.elapsed) : 1e9;
      return ta !== tb ? ta - tb : collator.compare(a.name, b.name);
    });
    bodyHtml = `<div class="mp-ranked-grid">${sorted.map((mt, idx) => {
      const sel = state.selectedModels.includes(mt.name);
      const pinned = isModelPinned(mt.name);
      const effR = getEffectiveRating(mt.score, 'hybrid');
      const scoreTag = effR
        ? `<span class="mp-score-tag ${mt.score.rating ? 'is-human' : 'is-ai'}">${mt.score.rating ? '★' : ico('bot', 'ico-12')}${Number.isInteger(effR) ? effR : effR.toFixed(1)}</span>`
        : '';
      const tTag = mt.item && mt.item.elapsed != null
        ? `<span class="ts-mini">${formatDuration(mt.item.elapsed, mt.item.elapsed_estimated)}</span>`
        : '';
      const pinBtn = sel
        ? `<button type="button" class="chip-pin ${pinned ? 'on' : ''}" data-mp-pin="${escapeHtml(mt.name)}" title="${pinned ? '取消固定' : '固定此模型'}">${ico('pin', 'ico-12')}</button>`
        : '';
      return `
        <div class="mp-rank-card ${sel ? 'selected' : ''} ${pinned ? 'pinned' : ''}" data-mp-model="${escapeHtml(mt.name)}" title="${escapeHtml(mt.name)}">
          <div class="mp-card-left">
            <span class="ts-mini mono">#${idx + 1}</span>
            <span class="cli-badge cli-${escapeHtml(mt.cli)}">${escapeHtml(mt.cli === 'other' ? '自定义' : mt.cli)}</span>
            <span class="mp-card-name">${escapeHtml(mt.baseModel)}${mt.effort ? ` · ${escapeHtml(mt.effort)}` : ''}</span>
            ${pinBtn}
          </div>
          <div class="mp-card-right">${tTag}${scoreTag}</div>
        </div>`;
    }).join('')}</div>`;
  } else {
    const listToGroup = sortMode === 'name'
      ? [...filtered].sort((a, b) => collator.compare(a.name, b.name))
      : filtered;
    const gMap = new Map();
    listToGroup.forEach(mt => {
      const gk = `${mt.cli}::${mt.baseModel.toLowerCase()}`;
      if (!gMap.has(gk)) gMap.set(gk, { key: gk, cli: mt.cli, baseModel: mt.baseModel, items: [] });
      gMap.get(gk).items.push(mt);
    });
    const effRank = e => {
      const idx = EFFORT_DISPLAY_ORDER.indexOf((e || '').toLowerCase());
      return idx === -1 ? 50 : idx;
    };
    bodyHtml = [...gMap.values()].map(g => {
      g.items.sort((a, b) => effRank(a.effort) - effRank(b.effort));
      const selN = g.items.filter(it => state.selectedModels.includes(it.name)).length;
      const allSel = selN === g.items.length;
      const partSel = selN > 0 && selN < g.items.length;
      const chips = g.items.map(it => {
        const sel = state.selectedModels.includes(it.name);
        const pinned = isModelPinned(it.name);
        const effR = getEffectiveRating(it.score, 'hybrid');
        const sHtml = effR
          ? `<span class="mp-score-tag ${it.score.rating ? 'is-human' : 'is-ai'}">${it.score.rating ? '★' : ico('bot', 'ico-12')}${Number.isInteger(effR) ? effR : effR.toFixed(1)}</span>`
          : '';
        const tHtml = it.item && it.item.elapsed != null
          ? `<span class="ec-prog">${formatDuration(it.item.elapsed, it.item.elapsed_estimated)}</span>`
          : '';
        const pinBtn = sel
          ? `<button type="button" class="chip-pin ${pinned ? 'on' : ''}" data-mp-pin="${escapeHtml(it.name)}" title="${pinned ? '取消固定' : '固定此模型'}">${ico('pin', 'ico-12')}</button>`
          : '';
        return `
          <div role="button" tabindex="0" class="effort-chip ${sel ? 'selected' : ''} ${pinned ? 'pinned' : ''}" data-mp-model="${escapeHtml(it.name)}" title="${escapeHtml(it.name)}">
            <span>${escapeHtml(it.effort || '默认')}</span>
            ${tHtml}
            ${sHtml}
            ${pinBtn}
          </div>`;
      }).join('');
      return `
        <div class="matrix-row ${selN > 0 ? 'has-sel' : ''}">
          <div class="matrix-row-head">
            <div class="matrix-row-left">
              <input type="checkbox" class="mp-group-chk" data-mp-gkey="${escapeHtml(g.key)}" ${allSel ? 'checked' : ''} data-indet="${partSel ? '1' : '0'}" aria-label="全选 ${escapeHtml(g.baseModel)}">
              <span class="cli-badge cli-${escapeHtml(g.cli)}">${escapeHtml(g.cli === 'other' ? '自定义' : g.cli)}</span>
              <span class="matrix-model-name" data-mp-gtoggle="${escapeHtml(g.key)}">${escapeHtml(g.baseModel)}</span>
            </div>
            <span class="ts-mini mono">${selN}/${g.items.length} 已选</span>
          </div>
          <div class="effort-chips">${chips}</div>
        </div>`;
    }).join('');
  }

  container.innerHTML = `
    ${slotOverviewHtml}
    <div class="mp-head">
      <div class="mp-head-top">
        <div class="cli-family-tabs">${cliTabsHtml}</div>
      </div>
      <div class="run-search-row">
        <input class="input" id="mpSearchInput" type="search" value="${escapeHtml(state.pickerSearch || '')}" placeholder="搜索当前题已有结果的模型名 / 档位...">
        <select class="select" id="mpSortSelect" aria-label="模型排序方式">
          <option value="default" ${sortMode === 'default' ? 'selected' : ''}>按矩阵分组</option>
          <option value="score" ${sortMode === 'score' ? 'selected' : ''}>评分从高到低</option>
          <option value="fast" ${sortMode === 'fast' ? 'selected' : ''}>耗时从快到慢</option>
          <option value="name" ${sortMode === 'name' ? 'selected' : ''}>名称 A-Z</option>
        </select>
      </div>
      <div class="run-quick-group">
        <button type="button" class="qeff-btn" data-mp-act="topN" title="选中评分最高的 ${maxN} 个结果">${ico('star', 'ico-12')} 高分前${maxN}</button>
        <button type="button" class="qeff-btn" data-mp-act="fastN" title="选中耗时最快的 ${maxN} 个结果">${ico('zap', 'ico-12')} 最快前${maxN}</button>
        <button type="button" class="qeff-btn" data-mp-act="topEffort" title="每个模型系列选最高推理档位">${ico('trophy', 'ico-12')} 最高档前${maxN}</button>
        <button type="button" class="qeff-btn" data-mp-act="topVisN">前${maxN}个</button>
        <button type="button" class="qeff-btn" data-mp-act="first">仅留1个</button>
        ${unpinBtnHtml}
      </div>
    </div>
    <div class="mp-body s-scroll">${bodyHtml}</div>
    <div class="mp-foot"><span>共 ${models.length} 个结果 · 最多同屏 ${maxN} 个 · 切换依次替换未固定槽位</span></div>`;

  container.querySelectorAll('.mp-group-chk[data-indet="1"]').forEach(el => { el.indeterminate = true; });
  const nb = container.querySelector('.mp-body');
  if (nb && prevScroll) nb.scrollTop = prevScroll;
  container._filteredMetas = filtered;
  container._allModels = models;
}

function togglePickerGroup(gKey, filteredMetas) {
  const members = filteredMetas.filter(mt => `${mt.cli}::${mt.baseModel.toLowerCase()}` === gKey).map(mt => mt.name);
  if (!members.length) return;
  const allSel = members.every(m => state.selectedModels.includes(m));
  if (allSel) {
    const removable = members.filter(m => state.selectedModels.includes(m) && !state.pinnedModels.has(m));
    if (!removable.length) {
      showToast('该系列模型均已固定（Pin），请先取消固定');
      return;
    }
    let removedCount = 0;
    for (const m of removable) {
      if (state.selectedModels.length <= 1) {
        showToast('至少保留 1 个对比模型');
        break;
      }
      removeModelFromSlots(m);
      removedCount++;
    }
    if (!removedCount) return;
  } else {
    const maxN = getMaxCompareModels();
    const replaceableSlots = maxN - getPinnedActiveModels().length;
    if (replaceableSlots <= 0) {
      showToast(`当前 ${maxN} 个对比位已全部固定（Pin），请先取消某个固定后再切换`);
      return;
    }
    const candidates = members.filter(m => !state.selectedModels.includes(m));
    const toAdd = candidates.slice(0, replaceableSlots);
    let added = 0, replaced = 0;
    for (const m of toAdd) {
      const res = addOrReplaceCompareModel(m, { silent: true });
      if (res.action === 'added') added++;
      else if (res.action === 'replaced') replaced++;
    }
    if (candidates.length > toAdd.length || replaced > 0) {
      showToast(`已切换 ${added + replaced} 个模型（同屏最多 ${maxN} 个，已保留固定项）`);
    }
  }
  renderModelPills();
  renderArena();
  renderDrawer(true);
}

function renderModelPills() {
  updateDrawerModelsBadge();
  const box = $('modelPills');
  if (!box) return;
  const resMap = getPromptResults(state.currentPromptId);
  const rawModels = Object.keys(resMap);
  const models = getOrderedModelsForPrompt(state.currentPromptId, rawModels);
  if (!models.length) {
    box.classList.remove('compact-scroll');
    box.innerHTML = `<span class="empty-pills-hint">当前题目尚无模型结果 — 可点击右上角“导入”或“批跑运行”添加</span>`;
    return;
  }

  const maxN = getMaxCompareModels();
  box.classList.add('compact-scroll');
  const pillModels = state.selectedModels.filter(m => !!resMap[m]).slice(0, maxN);
  const cap = Math.min(maxN, models.length);

  let html = `
    <button type="button" class="btn btn-sm ${isModelsDrawerActive() ? 'active-btn' : ''}" id="btnOpenModelPicker"
      title="在右侧抽屉打开/收起模型选择（共 ${models.length} 个，最多同屏 ${maxN} 个，快捷键 Alt+M）">
      ${ico('sliders')} 模型选择 <span class="dtab-cnt mono">${pillModels.length}/${cap}</span>
    </button>`;

  pillModels.forEach(m => {
    const dispName = getDisplayModelName(state.currentPromptId, m);
    const sc = getScore(state.currentPromptId, m);
    const aiR = sc.ai_score && sc.ai_score.rating ? Number(sc.ai_score.rating) : 0;
    const aiTxt = aiR ? (Number.isInteger(aiR) ? aiR : aiR.toFixed(1)) : '';
    const starTxt = sc.rating
      ? `<span class="star-mini mono">★${sc.rating}</span>`
      : (aiR ? `<span class="ai-mini mono" title="AI 评分 (${sc.ai_score.judge_count || 1}位裁判)">${ico('bot', 'ico-12')}${aiTxt}</span>` : '');
    const rItem = resMap[m];
    const tTxt = rItem && rItem.elapsed != null
      ? `<span class="pill-time mono">${formatDuration(rItem.elapsed, rItem.elapsed_estimated)}</span>`
      : '';
    const rev = isModelRevealed(state.currentPromptId, m);
    const pinned = isModelPinned(m);
    const eyeBtn = state.hideModelNames
      ? `<button type="button" class="pill-eye ${rev ? 'on' : ''}" data-reveal-model="${escapeHtml(m)}" title="${rev ? '重新隐藏真实名称' : '单独揭晓真实名称'}">${ico(rev ? 'eye-off' : 'eye', 'ico-12')}</button>`
      : '';
    const pinBtn = `<button type="button" class="pill-pin ${pinned ? 'on' : ''}" data-pin-model="${escapeHtml(m)}" title="${pinned ? '已固定，点击取消' : '固定此模型'}">${ico('pin', 'ico-12')}</button>`;
    const rmBtn = pillModels.length > 1
      ? `<button type="button" class="pill-rm" data-rm-model="${escapeHtml(m)}" title="移出当前对比">${ico('x', 'ico-12')}</button>`
      : '';
    html += `
      <div class="model-pill selected ${pinned ? 'pinned' : ''}" data-pill-model="${escapeHtml(m)}" title="${escapeHtml(dispName)}（点击定位到卡片）">
        <span class="dot" aria-hidden="true"></span>
        <span>${escapeHtml(dispName)}</span>
        ${eyeBtn}
        ${pinBtn}
        ${tTxt}
        ${starTxt}
        ${rmBtn}
      </div>`;
  });

  if (models.length > pillModels.length) {
    html += `<button type="button" class="btn btn-sm" id="btnMoreModelsHint" title="打开右侧模型选择面板">+${models.length - pillModels.length} 更多</button>`;
  }
  box.innerHTML = html;
}

function setCols(n) {
  state.cols = n;
  const colsSeg = $('colsSeg');
  if (colsSeg) {
    colsSeg.querySelectorAll('button').forEach(b => {
      const active = Number(b.dataset.cols) === n;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }
  const grid = document.querySelector('.arena-grid');
  if (grid) {
    const effective = Math.min(state.cols, Math.max(1, state.selectedModels.length));
    grid.style.setProperty('--cols', effective);
  }
}

/* ==================== 9. 预览卡片舞台 & 折叠式 AI 评审团 ==================== */
function renderArena() {
  const p = getPrompt(state.currentPromptId);
  const resMap = getPromptResults(state.currentPromptId);
  const container = $('arenaContainer');
  if (!container) return;
  if (!p) {
    container.innerHTML = '';
    return;
  }

  const activeModels = state.selectedModels.filter(m => !!resMap[m]).slice(0, getMaxCompareModels());
  if (!activeModels.length) {
    if (state.staticMode) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>#${escapeHtml(p.id)} ${escapeHtml(p.short_title)} — 还没有模型运行结果</h3>
          <p>当前为静态只读展示台，可复制完整提示词并在左侧切换其他已有模型结果的题目。</p>
          <div class="empty-actions">
            <button type="button" class="btn" data-empty-act="copy">${ico('copy')} 复制完整提示词</button>
          </div>
        </div>`;
      return;
    }
    container.innerHTML = `
      <div class="empty-state">
        <h3>#${escapeHtml(p.id)} ${escapeHtml(p.short_title)} — 还没有模型运行结果</h3>
        <p>你可以复制完整提示词发给任意大模型并把回复粘贴进来实时预览，也可以配置 <code class="mono">models.json</code> 一键并发批跑多个模型同屏对比。</p>
        <div class="empty-actions">
          <button type="button" class="btn" data-empty-act="copy">${ico('copy')} 复制完整提示词</button>
          <button type="button" class="btn" data-empty-act="paste">${ico('plus')} 导入代码预览 &amp; 保存</button>
          <button type="button" class="btn btn-primary" data-empty-act="run">${ico('zap')} 用本机 CLI / API 跑本题</button>
        </div>
        <div class="path-hint">
          <b>也可以直接放入以下任意一种目录布局，点击右上角刷新自动扫描识别：</b><br>
          1) 单文件模式：${escapeHtml(state.resultsDir)}\\<b>&lt;模型名&gt;</b>\\${escapeHtml(p.id)}.html &nbsp;(或 .svg)<br>
          2) 项目目录模式：${escapeHtml(state.rootDir)}\\<b>&lt;模型名&gt;</b>-${escapeHtml(p.id)}-${escapeHtml(p.short_title)}\\index.html
        </div>
      </div>`;
    return;
  }

  const effectiveCols = Math.min(state.cols, activeModels.length);
  const bust = Date.now();
  const gridHtml = activeModels.map(model => {
    const item = resMap[model];
    const sc = getScore(p.id, model);
    const metaParts = [];
    if (item.usage && item.usage.total_tokens) metaParts.push(`${(item.usage.total_tokens / 1000).toFixed(1)}k tok`);
    if (item.bytes) metaParts.push(formatBytes(item.bytes));

    const timeTip = (item.started_at || item.finished_at)
      ? `${item.elapsed_estimated ? '基于文件时间戳估算' : '实测耗时'}\n开始: ${item.started_at || '-'}\n完成: ${item.finished_at || '-'}`
      : '生成耗时';
    const timeChipHtml = item.elapsed != null
      ? `<span class="time-chip ${item.elapsed_estimated ? 'est' : ''}" title="${escapeHtml(timeTip)}">${ico('clock', 'ico-12')}${formatDuration(item.elapsed, item.elapsed_estimated)}</span>`
      : '';

    const starsHtml = [1, 2, 3, 4, 5].map(v =>
      `<button type="button" class="star-btn ${sc.rating >= v ? 'on' : ''}" data-star-model="${escapeHtml(model)}" data-star-val="${v}" title="${v} 分" aria-label="${v} 星"${state.staticMode ? ' disabled' : ''}>★</button>`
    ).join('');

    const tagsHtml = state.staticMode
      ? (sc.tags || []).map(lbl => {
          const cls = GOOD_TAG_SET.has(lbl) ? 'on-good' : (BAD_TAG_SET.has(lbl) ? 'on-bad' : 'on-good');
          return `<button type="button" class="qtag ${cls}" disabled>${escapeHtml(lbl)}</button>`;
        }).join('')
      : QUICK_TAGS.map(t => {
          const on = (sc.tags || []).includes(t.label);
          const cls = on ? (t.type === 'good' ? 'on-good' : 'on-bad') : '';
          return `<button type="button" class="qtag ${cls}" data-qtag-model="${escapeHtml(model)}" data-qtag="${escapeHtml(t.label)}">${escapeHtml(t.label)}</button>`;
        }).join('');

    const ai = sc.ai_score;
    const aiMap = (sc.ai_scores && Object.keys(sc.ai_scores).length)
      ? sc.ai_scores
      : (ai ? { [ai.judge_model || 'AI']: ai } : {});
    const aiEntries = Object.entries(aiMap);
    let aiBoxHtml = '';
    if (ai && aiEntries.length) {
      const d = ai.dimensions || {};
      const fmtDim = v => (v == null ? '-' : (Number.isInteger(Number(v)) ? v : Number(v).toFixed(1)));
      const dimLine = `完${fmtDim(d.completeness)} 功${fmtDim(d.functionality)} 美${fmtDim(d.aesthetics)} 码${fmtDim(d.code_quality)}`;
      const rVal = Number(ai.rating || 0);
      const rDisp = Number.isInteger(rVal) ? rVal : rVal.toFixed(1);
      const isMulti = aiEntries.length > 1;
      const spreadHtml = (isMulti && Number(ai.spread || 0) >= 2)
        ? `<span class="spread-warn" title="不同裁判打分差距较大，建议人工复核">${ico('alert-triangle', 'ico-12')}分歧 ±${ai.spread}</span>`
        : '';

      const aiKey = `${p.id}::${model}`;
      const isOpen = state.openAiDetails.has(aiKey);

      let detailBodyHtml = '';
      if (!isMulti) {
        const [jName, one] = aiEntries[0];
        const dispJn = state.hideModelNames ? 'AI裁判' : jName;
        const jMetaParts = [];
        if (one.judged_at) jMetaParts.push(formatShortTs(one.judged_at));
        if (one.judge_elapsed) jMetaParts.push(`${one.judge_elapsed}s`);
        const hiHtml = (one.highlights || []).map(x => `<li class="hi-item">+ ${escapeHtml(x)}</li>`).join('');
        const isHtml = (one.issues || []).map(x => `<li class="is-item">- ${escapeHtml(x)}</li>`).join('');
        detailBodyHtml = `
          <div class="judge-row">
            <div class="judge-row-head">
              <div class="judge-row-meta">
                <b>${escapeHtml(dispJn)}</b>
                <span class="judge-score mono">★${one.rating}</span>
                <span class="ai-dims mono">${dimLine}</span>
              </div>
              <div class="judge-row-actions">
                <span class="ts-mini mono">${escapeHtml(jMetaParts.join(' · '))}</span>
                ${state.staticMode ? '' : `<button type="button" class="pending-btn danger" data-card-act="del-ai" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" data-judge="${escapeHtml(jName)}" title="移除该裁判评分">${ico('x', 'ico-12')}</button>`}
              </div>
            </div>
            <div class="judge-comment">${escapeHtml(one.comment || '')}</div>
            ${(hiHtml || isHtml) ? `<ul class="ai-bullets">${hiHtml}${isHtml}</ul>` : ''}
          </div>`;
      } else {
        const rowsHtml = aiEntries.map(([jName, one], jIdx) => {
          const od = one.dimensions || {};
          const odStr = `完${od.completeness ?? '-'} 功${od.functionality ?? '-'} 美${od.aesthetics ?? '-'} 码${od.code_quality ?? '-'}`;
          const hiHtml = (one.highlights || []).map(x => `<li class="hi-item">+ ${escapeHtml(x)}</li>`).join('');
          const isHtml = (one.issues || []).map(x => `<li class="is-item">- ${escapeHtml(x)}</li>`).join('');
          const jMetaParts = [];
          if (one.judged_at) jMetaParts.push(formatShortTs(one.judged_at));
          if (one.judge_elapsed) jMetaParts.push(`${one.judge_elapsed}s`);
          const dispJudge = state.hideModelNames ? `裁判 ${jIdx + 1}` : jName;
          return `
            <div class="judge-row">
              <div class="judge-row-head">
                <div class="judge-row-meta">
                  <b>${escapeHtml(dispJudge)}</b>
                  <span class="judge-score mono">★${one.rating}</span>
                  <span class="ai-dims mono">${odStr}</span>
                </div>
                <div class="judge-row-actions">
                  <span class="ts-mini mono" title="AI 评审时间: ${escapeHtml(one.judged_at || '-')}">${escapeHtml(jMetaParts.join(' · '))}</span>
                  ${state.staticMode ? '' : `<button type="button" class="pending-btn danger" data-card-act="del-ai" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" data-judge="${escapeHtml(jName)}" title="移除该裁判的评分">${ico('x', 'ico-12')}</button>`}
                </div>
              </div>
              <div class="judge-comment">${escapeHtml(one.comment || '')}</div>
              ${(hiHtml || isHtml) ? `<ul class="ai-bullets">${hiHtml}${isHtml}</ul>` : ''}
            </div>`;
        }).join('');
        detailBodyHtml = `<div class="judge-list">${rowsHtml}</div>`;
      }

      aiBoxHtml = `
        <details class="ai-details" data-ai-key="${escapeHtml(aiKey)}" ${isOpen ? 'open' : ''}>
          <summary>
            <div class="ai-summary-main">
              <span class="ai-summary-title">${ico('bot', 'ico-12')} ${isMulti ? `AI 评审团 (${aiEntries.length})` : 'AI 评分'} · ★${rDisp}</span>
              <span class="ai-dims-inline mono">${dimLine}</span>
              ${spreadHtml}
            </div>
            ${state.staticMode ? '' : `<div class="ai-summary-action">
              <button type="button" class="pending-btn" data-card-act="adopt-ai" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" title="将 AI ${isMulti ? '评审团均分' : '评分'}采纳至人工栏">${ico('check', 'ico-12')}采纳</button>
              <button type="button" class="pending-btn danger" data-card-act="clear-ai" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" title="清空本题该模型全部 AI 评分">清空</button>
            </div>`}
          </summary>
          <div class="ai-details-body">${detailBodyHtml}</div>
        </details>`;
    }

    const domId = safeDomId(model);
    const frameSrc = item.preview_url + (item.preview_url.includes('?') ? '&' : '?') + '_t=' + bust;
    const altSelectHtml = (item.alt_files && item.alt_files.length > 1)
      ? `<select class="select alt-file-select" data-alt-model="${escapeHtml(model)}" title="切换该项目内其他可预览文件">
           ${item.alt_files.map(af => `<option value="${escapeHtml(af.preview_url)}" data-file="${escapeHtml(af.file)}">${escapeHtml(af.file)}</option>`).join('')}
         </select>`
      : '';
    const delBtnHtml = (!state.staticMode && item.deletable !== false)
      ? `<button type="button" class="btn btn-sm btn-ghost btn-icon btn-del" data-card-act="delete" data-model="${escapeHtml(model)}" data-pid="${escapeHtml(p.id)}" title="删除该结果" aria-label="删除该结果">${ico('trash')}</button>`
      : '';
    const canRemoveCompare = activeModels.length > 1;
    const removeCompareBtnHtml = `<button type="button" class="btn btn-sm btn-ghost btn-icon" data-card-act="remove-compare" data-model="${escapeHtml(model)}" title="${canRemoveCompare ? '从同屏对比移出（不删本地文件）' : '至少保留 1 个对比模型'}" aria-label="移出对比" ${canRemoveCompare ? '' : 'disabled'}>${ico('x')}</button>`;

    const startDisp = item.started_at ? formatShortTs(item.started_at) : '-';
    const finishDisp = (item.finished_at || item.updated_at) ? formatShortTs(item.finished_at || item.updated_at) : '-';
    const estBadge = item.elapsed_estimated ? ' <span class="est-note">(时间戳估算)</span>' : '';
    const timebarHtml = (item.started_at || item.finished_at || item.updated_at)
      ? `<div class="card-timebar">
           <span title="开始: ${escapeHtml(item.started_at || '-')}&#10;完成: ${escapeHtml(item.finished_at || item.updated_at || '-')}">开始 <b>${escapeHtml(startDisp)}</b> → 完成 <b>${escapeHtml(finishDisp)}</b>${estBadge}</span>
           <span>${escapeHtml(item.file || '')}</span>
         </div>`
      : '';
    const humanTsHtml = sc.updated_at
      ? `<span class="ts-mini mono" id="humants-${domId}" title="人工打分时间: ${escapeHtml(sc.updated_at)}">评于 ${escapeHtml(formatShortTs(sc.updated_at))}</span>`
      : `<span class="ts-mini mono" id="humants-${domId}"></span>`;

    const dispModel = getDisplayModelName(p.id, model);
    const rev = isModelRevealed(p.id, model);
    const pinned = isModelPinned(model);
    const pinBtnHtml = `<button type="button" class="btn btn-sm btn-ghost btn-icon btn-pin ${pinned ? 'pinned' : ''}" id="btn-pin-${domId}" data-card-act="pin" data-model="${escapeHtml(model)}" aria-pressed="${pinned ? 'true' : 'false'}" title="${pinned ? '已固定（切换模型时不替换），点击取消' : '固定此模型（切换模型时不替换）'}" aria-label="固定或取消固定">${ico('pin')}</button>`;
    const cardModelTitleHtml = state.hideModelNames
      ? `<span class="card-model blind-clickable ${rev ? 'revealed' : ''}" id="card-model-${domId}" data-card-act="reveal" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" title="点击单独显示/隐藏真实名称">${escapeHtml(dispModel)}</span>
         <button type="button" class="btn btn-sm btn-reveal-one ${rev ? 'active-btn' : ''}" id="btn-reveal-${domId}" data-card-act="reveal" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" title="${rev ? '重新隐藏真实名称' : '单独揭晓真实名称'}">${ico(rev ? 'eye-off' : 'eye', 'ico-12')}${rev ? '隐藏' : '揭晓'}</button>`
      : `<span class="card-model" id="card-model-${domId}">${escapeHtml(dispModel)}</span>`;

    return `
      <article class="arena-card ${pinned ? 'pinned' : ''}" id="card-${domId}" data-card-model="${escapeHtml(model)}">
        <div class="card-head">
          <div class="card-title-group">
            ${cardModelTitleHtml}
            <span class="tag-chip ${escapeHtml(item.ext)}">${escapeHtml((item.ext || '').toUpperCase())}</span>
            ${timeChipHtml}
            ${altSelectHtml}
            <span class="card-meta card-size-meta mono">${escapeHtml(metaParts.join(' · '))}</span>
          </div>
          <div class="card-tools">
            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-card-act="reload" data-model="${escapeHtml(model)}" title="重载当前画布" aria-label="重载画布">${ico('rotate-cw')}</button>
            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-card-act="zen" data-model="${escapeHtml(model)}" data-pid="${escapeHtml(p.id)}" title="单卡全屏专注预览" aria-label="单卡全屏专注预览">${ico('maximize')}</button>
            <button type="button" class="btn btn-sm btn-ghost btn-icon" data-card-act="source" data-model="${escapeHtml(model)}" data-pid="${escapeHtml(p.id)}" title="${state.staticMode ? '查看源码（只读）' : '查看或编辑源码'}" aria-label="查看源码">${ico('code')}</button>
            <a class="btn btn-sm btn-ghost btn-icon" id="extlink-${domId}" href="${escapeHtml(item.preview_url)}" target="_blank" rel="noopener noreferrer" title="新标签页打开" aria-label="新标签页打开">${ico('external')}</a>
            ${pinBtnHtml}
            ${removeCompareBtnHtml}
            ${delBtnHtml}
          </div>
        </div>
        ${timebarHtml}
        <div class="iframe-box" style="--frame-h:${state.frameHeight}px">
          <iframe id="frame-${domId}" src="${escapeHtml(frameSrc)}" title="${escapeHtml(dispModel)} 预览画布"
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-modals allow-forms allow-downloads"></iframe>
        </div>
        <div class="card-foot">
          <div class="rate-row">
            <div class="stars-wrap">
              <div class="stars" role="group" aria-label="人工星级评分">${starsHtml}</div>
              ${humanTsHtml}
            </div>
            <div class="quick-tags">${tagsHtml}</div>
          </div>
          ${state.staticMode
            ? (sc.comment ? `<div class="comment-row"><input class="comment-input" readonly value="${escapeHtml(sc.comment)}" aria-label="人工简评"></div>` : '')
            : `<div class="comment-row">
            <input class="comment-input" data-comment-model="${escapeHtml(model)}" aria-label="人工简评"
              value="${escapeHtml(sc.comment || '')}" placeholder="写一句人工简评（失焦或回车自动保存）...">
            <button type="button" class="btn btn-sm btn-violet" data-card-act="quick-judge" data-pid="${escapeHtml(p.id)}" data-model="${escapeHtml(model)}" title="使用当前选定裁判团为本作品打分">${ico('bot')}AI 打分</button>
            <span class="save-hint" id="saved-${domId}">已保存</span>
          </div>`}
          ${aiBoxHtml}
        </div>
      </article>`;
  }).join('');

  container.innerHTML = `<div class="arena-grid" style="--cols:${effectiveCols}">${gridHtml}</div>`;
}

async function persistScore(pid, model, payload, silentRender = false) {
  if (state.staticMode) return;
  if (!state.scores[pid]) state.scores[pid] = {};
  state.scores[pid][model] = { ...(state.scores[pid][model] || {}), ...payload };
  try {
    const res = await fetch('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt_id: pid, model, ...payload }),
    });
    const resData = await res.json();
    if (resData && resData.record) {
      state.scores[pid][model] = resData.record;
    }
    const domId = safeDomId(model);
    const tsEl = $('humants-' + domId);
    const updAt = state.scores[pid][model].updated_at;
    if (tsEl && updAt) {
      tsEl.textContent = '评于 ' + formatShortTs(updAt);
      tsEl.title = '人工打分时间: ' + updAt;
    }
    const hint = $('saved-' + domId);
    if (hint) {
      hint.classList.add('show');
      setTimeout(() => hint.classList.remove('show'), 1400);
    }
    renderModelPills();
    renderSidebar();
    if (isModelsDrawerActive()) renderDrawer(true);
    if (!silentRender) {
      const card = $('card-' + domId);
      if (card) {
        card.querySelectorAll('.star-btn').forEach(b => {
          b.classList.toggle('on', Number(b.dataset.starVal) <= (payload.rating || 0));
        });
        card.querySelectorAll('.qtag').forEach(b => {
          const on = (payload.tags || []).includes(b.dataset.qtag);
          b.classList.remove('on-good', 'on-bad');
          if (on) b.classList.add(GOOD_TAG_SET.has(b.dataset.qtag) ? 'on-good' : 'on-bad');
        });
      }
    }
  } catch (e) {
    showToast('保存评分失败: ' + e.message);
  }
}

function reloadOne(model) {
  const f = $('frame-' + safeDomId(model));
  if (!f) return;
  const u = new URL(f.src, location.origin);
  u.searchParams.set('_t', Date.now());
  f.src = u.toString();
}

function removeFromCompare(model) {
  if (state.selectedModels.length <= 1) {
    showToast('至少保留 1 个对比模型');
    return;
  }
  if (!state.selectedModels.includes(model)) return;
  removeModelFromSlots(model);
  renderModelPills();
  renderArena();
  if (isModelsDrawerActive()) renderDrawer(true);
  showToast(`已从对比中移除 ${getDisplayModelName(state.currentPromptId, model)}`);
}

function switchAltFile(model, previewUrl) {
  const domId = safeDomId(model);
  const f = $('frame-' + domId);
  if (f) {
    const sep = previewUrl.includes('?') ? '&' : '?';
    f.src = previewUrl + sep + '_t=' + Date.now();
  }
  const a = $('extlink-' + domId);
  if (a) a.href = previewUrl;
}

function openZenModal(pid, model) {
  const item = (state.results[pid] || {})[model];
  if (!item) return;
  const domId = safeDomId(model);
  const extLink = $('extlink-' + domId);
  const previewUrl = (extLink && extLink.getAttribute('href')) || item.preview_url;
  const disp = getDisplayModelName(pid, model);
  const metaParts = [`#${pid}`, (item.ext || '').toUpperCase()];
  if (item.elapsed != null) metaParts.push(formatDuration(item.elapsed, item.elapsed_estimated));
  if (item.bytes) metaParts.push(formatBytes(item.bytes));

  state.zenTarget = { pid, model, previewUrl };
  if ($('zenModalTitle')) $('zenModalTitle').textContent = `专注预览 · ${disp}`;
  if ($('zenModalMeta')) $('zenModalMeta').textContent = metaParts.join(' · ');
  if ($('zenOpenExt')) $('zenOpenExt').href = previewUrl;
  const zf = $('zenFrame');
  if (zf) {
    const sep = previewUrl.includes('?') ? '&' : '?';
    zf.src = previewUrl + sep + '_t=' + Date.now();
  }
  openDialog('zenModal');
}

/* ==================== 10. 右侧抽屉（规范 Tablist） ==================== */
function renderDrawer(preserveScroll = false) {
  updateDrawerModelsBadge();
  const drawer = $('rightDrawer');
  if (!drawer) return;
  drawer.classList.toggle('hidden', !state.drawerOpen);
  if ($('btnToggleDrawer')) {
    $('btnToggleDrawer').classList.toggle('active-btn', state.drawerOpen);
    $('btnToggleDrawer').setAttribute('aria-pressed', state.drawerOpen ? 'true' : 'false');
  }
  if (!state.drawerOpen) return;

  const activeTabId = `dtab-${state.drawerTab}`;
  drawer.querySelectorAll('[role="tab"]').forEach(t => {
    const on = t.dataset.tab === state.drawerTab;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  const body = $('drawerBody');
  if (!body) return;
  body.setAttribute('aria-labelledby', activeTabId);
  body.classList.toggle('drawer-models-mode', state.drawerTab === 'models');

  if (state.drawerTab === 'models') {
    renderDrawerModelsTab(body, preserveScroll);
    return;
  }

  const p = getPrompt(state.currentPromptId);
  if (!p) {
    body.innerHTML = '';
    return;
  }

  if (state.drawerTab === 'prompt') {
    body.innerHTML = `
      <div class="sec-title">
        <span>完整版提示词（${escapeHtml(p.filename)}）</span>
        <button type="button" class="btn btn-sm btn-primary" data-drawer-act="copy-prompt">${ico('copy')}复制全文</button>
      </div>
      <pre class="prompt-pre">${escapeHtml(p.prompt)}</pre>
      ${p.original_short ? `
        <div class="sec-title"><span>经典原版短句（参考）</span></div>
        <pre class="prompt-pre">${escapeHtml(p.original_short)}</pre>` : ''}
      ${p.usage_notes ? `
        <div class="sec-title"><span>使用说明</span></div>
        <div class="meta-box">${formatMdInline(p.usage_notes).replace(/\n/g, '<br>')}</div>` : ''}
    `;
  } else {
    const goodHtml = (p.good_points || []).map(x => `<li>${formatMdInline(x)}</li>`).join('') || '<li>暂无条目</li>';
    const failHtml = (p.fail_points || []).map(x => `<li>${formatMdInline(x)}</li>`).join('') || '<li>暂无条目</li>';
    body.innerHTML = `
      <div class="meta-box">
        <div><b>分类：</b>${escapeHtml(p.category)}</div>
        ${p.origin ? `<div><b>出处：</b>${formatMdInline(p.origin)}</div>` : ''}
        ${p.output_type ? `<div><b>输出形态：</b>${formatMdInline(p.output_type)}</div>` : ''}
        ${p.core ? `<div><b>核心考察：</b>${formatMdInline(p.core)}</div>` : ''}
      </div>
      <div class="rubric-card rubric-good-card">
        <div class="rubric-card-title">${ico('check', 'ico-12')}<span>高分表现看点</span></div>
        <ul class="rubric-list rubric-good">${goodHtml}</ul>
      </div>
      <div class="rubric-card rubric-bad-card">
        <div class="rubric-card-title">${ico('alert-triangle', 'ico-12')}<span>常见翻车点</span></div>
        <ul class="rubric-list rubric-bad">${failHtml}</ul>
      </div>
      ${p.background ? `
        <div class="sec-title"><span>背景简介</span></div>
        <div class="meta-box">${formatMdInline(p.background).replace(/\n\n/g, '<br><br>').replace(/\n/g, '<br>')}</div>` : ''}
      ${p.extensions ? `
        <div class="sec-title"><span>延伸变体</span></div>
        <div class="meta-box">${formatMdInline(p.extensions).replace(/\n/g, '<br>')}</div>` : ''}
    `;
  }
}

function copyCurrentPrompt() {
  const p = getPrompt(state.currentPromptId);
  if (!p) return;
  copyText(p.prompt, `已复制 #${p.id} 完整提示词`);
}

/* ==================== 11. 粘贴导入弹窗 ==================== */
function wrapSvgClient(svg) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:100%;height:100%;background:#0f172a;display:flex;align-items:center;justify-content:center;overflow:hidden}
    svg{max-width:94%;max-height:94%;width:auto;height:auto}
  </style></head><body>${svg}</body></html>`;
}

function extractPreviewCodeClient(raw) {
  const text = (raw || '').replace(/\r\n/g, '\n').trim();
  if (!text) return { type: 'empty', html: '' };

  const blocks = [...text.matchAll(/```([a-zA-Z0-9_-]*)\s*\n([\s\S]*?)```/g)];
  if (blocks.length) {
    let bestHtml = '', bestSvg = '', bestOther = '';
    for (const [, langRaw, codeRaw] of blocks) {
      const lang = (langRaw || '').toLowerCase();
      const code = (codeRaw || '').trim();
      if (lang === 'html' || lang === 'htm' || /<!doctype\s+html|<html[\s>]/i.test(code)) {
        if (code.length > bestHtml.length) bestHtml = code;
      } else if ((lang === 'svg' || lang === 'xml' || /<svg[\s>]/i.test(code)) && /<\/svg>/i.test(code)) {
        if (code.length > bestSvg.length) bestSvg = code;
      } else if (/<canvas|<script|<style|<div|<body/i.test(code)) {
        if (code.length > bestOther.length) bestOther = code;
      }
    }
    if (bestHtml) return { type: 'HTML 代码块', html: bestHtml };
    if (bestSvg) return { type: 'SVG 代码块', html: wrapSvgClient(bestSvg) };
    if (bestOther) return { type: 'HTML 片段', html: bestOther };
  }
  const mHtml = text.match(/(<!doctype\s+html[\s\S]*?<\/html>|<html[\s\S]*?<\/html>)/i);
  if (mHtml) return { type: '完整 HTML', html: mHtml[1] };
  const mSvg = text.match(/(<svg[\s\S]*?<\/svg>)/i);
  if (mSvg && !/<body/i.test(text)) return { type: '纯 SVG', html: wrapSvgClient(mSvg[1]) };
  return { type: '原始内容', html: text };
}

function openPasteModal() {
  if (state.staticMode) return;
  const sel = $('pastePromptSelect');
  if (sel) {
    sel.innerHTML = state.prompts.map(p =>
      `<option value="${escapeHtml(p.id)}" ${p.id === state.currentPromptId ? 'selected' : ''}>#${escapeHtml(p.id)} ${escapeHtml(p.short_title)}</option>`
    ).join('');
  }
  const mInp = $('pasteModelInput');
  if (mInp && !mInp.value && state.models.length) {
    mInp.value = state.models[0];
  }
  openDialog('pasteModal');
}

function runPastePreview() {
  const { type, html } = extractPreviewCodeClient($('pasteCodeArea')?.value || '');
  if ($('pasteDetectHint')) $('pasteDetectHint').textContent = html ? `识别格式: ${type}` : '';
  const frame = $('pastePreviewFrame');
  if (frame) {
    frame.srcdoc = html || '<body style="background:#0b0f19;color:#94a3b8;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">粘贴代码后点击“立即预览”</body>';
  }
}

async function savePastedResult() {
  if (state.staticMode) return;
  const model = ($('pasteModelInput')?.value || '').trim();
  const pid = $('pastePromptSelect')?.value;
  const code = ($('pasteCodeArea')?.value || '').trim();
  if (!model) { showToast('请先填写模型名称'); $('pasteModelInput')?.focus(); return; }
  if (!code) { showToast('请先粘贴代码内容'); $('pasteCodeArea')?.focus(); return; }

  const btn = $('btnPasteSave');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt_id: pid, code, source: 'manual' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '保存失败');
    showToast(`已保存至 results/${data.meta.model}/${data.meta.file}`);
    closeDialog('pasteModal');
    state.currentPromptId = pid;
    addOrReplaceCompareModel(data.meta.model, { silent: true });
    await fetchData(true);
  } catch (e) {
    showToast('保存失败: ' + e.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ==================== 12. 源码查看 / 编辑 & 删除结果 ==================== */
async function openSourceModal(model, pid) {
  try {
    let data;
    if (state.staticMode) {
      const item = (state.results[pid] || {})[model];
      if (!item) { showToast('未找到对应结果文件'); return; }
      let rawUrl = item.raw_url;
      let fileName = item.file || '';
      const altSel = document.querySelector(`.alt-file-select[data-alt-model="${CSS.escape(model)}"]`);
      if (altSel && Array.isArray(item.alt_files)) {
        const opt = altSel.selectedOptions && altSel.selectedOptions[0];
        const pickedFile = opt ? opt.dataset.file : '';
        const matched = item.alt_files.find(af => af.file === pickedFile || af.preview_url === altSel.value);
        if (matched && matched.raw_url) {
          rawUrl = matched.raw_url;
          fileName = matched.file || fileName;
        }
      }
      const res = await fetch(rawUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const code = await res.text();
      data = { file: fileName, editable: false, code };
    } else {
      const res = await fetch(`/api/result-source?model=${encodeURIComponent(model)}&id=${encodeURIComponent(pid)}`);
      data = await res.json();
      if (!res.ok) throw new Error(data.error || '读取失败');
    }
    state.editingSource = { model, id: pid, editable: !!data.editable };
    const dispM = getDisplayModelName(pid, model);
    if ($('sourceModalTitle')) {
      $('sourceModalTitle').textContent = `${data.editable ? '源码查看 / 编辑' : (state.staticMode ? '源码只读查看' : '项目源码只读查看')} — ${dispM} / ${data.file}`;
    }
    const ed = $('sourceEditor');
    if (ed) {
      ed.value = data.code || '';
      ed.readOnly = !data.editable;
    }
    const saveBtn = $('btnSaveEditedSource');
    if (saveBtn) saveBtn.hidden = !data.editable;
    openDialog('sourceModal');
  } catch (e) {
    showToast(e.message);
  }
}

async function saveEditedSource() {
  if (state.staticMode) return;
  if (!state.editingSource) return;
  const { model, id } = state.editingSource;
  try {
    const res = await fetch('/api/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt_id: id, code: $('sourceEditor')?.value || '', source: 'edited' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '保存失败');
    showToast('源码已更新并重新加载');
    closeDialog('sourceModal');
    await fetchData(true);
  } catch (e) {
    showToast(e.message);
  }
}

async function deleteResult(model, pid) {
  if (state.staticMode) return;
  const dispM = getDisplayModelName(pid, model);
  if (!confirm(`确定删除 ${dispM} 的 #${pid} 结果文件吗？`)) return;
  try {
    const res = await fetch(`/api/result?model=${encodeURIComponent(model)}&id=${encodeURIComponent(pid)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('删除失败');
    showToast(`已删除 ${dispM} #${pid}`);
    await fetchData(true);
  } catch (e) {
    showToast(e.message);
  }
}

/* ==================== 13. 批量运行控制台（双栏矩阵 + Tab 化队列/日志） ==================== */
function saveRunPrefs() {
  try {
    localStorage.setItem('arena_run_cli_models', JSON.stringify([...state.runSelectedCliModels]));
    localStorage.setItem('arena_run_cli_tab', state.runCliTab || 'all');
    localStorage.setItem('arena_run_scope', state.runScope || 'current');
    localStorage.setItem('arena_run_custom_ids', state.runCustomIds || '');
    localStorage.setItem('arena_run_parallel', state.runParallelModels ? '1' : '0');
    localStorage.setItem('arena_run_retry_inc', state.runRetryIncomplete ? '1' : '0');
    localStorage.setItem('arena_run_conc', String(state.runConcurrency || 1));
    localStorage.setItem(RUN_BOTTOM_TAB_KEY, state.runBottomTab);
  } catch {}
}

function saveRunCombos() {
  try { localStorage.setItem('arena_run_saved_combos', JSON.stringify(state.runSavedCombos || [])); } catch {}
}

function getRunSelectedModelsOrdered() {
  if (state.runMode === 'cli') {
    return state.cliPresets.filter(pr => state.runSelectedCliModels.has(pr.name)).map(pr => pr.name);
  }
  if (!state.runApiSelectionTouched) {
    return state.configuredModels.filter(m => m.enabled && m.has_key).map(m => m.name);
  }
  return state.configuredModels.filter(m => state.runSelectedApiModels.has(m.name)).map(m => m.name);
}

function getFilteredCliPresets() {
  const tab = state.runCliTab || 'all';
  const stFilter = state.runStatusFilter || 'all';
  const q = (state.runSearch || '').trim().toLowerCase();
  return state.cliPresets.filter(pr => {
    if (tab !== 'all' && pr.cliname !== tab) return false;
    if (stFilter === 'selected' && !state.runSelectedCliModels.has(pr.name)) return false;
    if (stFilter === 'incomplete' && !(pr.incomplete_count > 0)) return false;
    if (stFilter === 'unfinished' && pr.done_count >= pr.total_prompts) return false;
    if (stFilter === 'ready' && !pr.available) return false;
    if (q) {
      const hay = `${pr.name} ${pr.cliname} ${pr.model} ${pr.effort || ''} ${pr.source || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function buildCliModelGroups(presetsList) {
  const map = new Map();
  presetsList.forEach(pr => {
    const baseModel = getCliGroupModelName(pr);
    const gKey = `${pr.cliname}::${baseModel.toLowerCase()}`;
    if (!map.has(gKey)) {
      map.set(gKey, { key: gKey, cliname: pr.cliname, model: baseModel, presets: [] });
    }
    map.get(gKey).presets.push(pr);
  });
  return [...map.values()];
}

function parseCustomIds(expr) {
  const all = state.prompts.map(p => p.id);
  const out = new Set();
  for (const part of (expr || '').split(',')) {
    const s = part.trim();
    if (!s) continue;
    if (s.includes('-')) {
      const [a, b] = s.split('-').map(Number);
      all.forEach(id => { if (Number(id) >= a && Number(id) <= b) out.add(id); });
    } else {
      const n = Number(s);
      all.forEach(id => { if (Number(id) === n) out.add(id); });
    }
  }
  return all.filter(id => out.has(id));
}

function getSelectedRunPromptIds() {
  const scope = state.runScope || 'current';
  const curP = getPrompt(state.currentPromptId);
  if (scope === 'current' && curP) return [curP.id];
  if (scope === 'quick5') return ['01', '05', '10', '12', '18'].filter(id => state.prompts.some(p => p.id === id));
  if (scope === 'new6') return ['47', '51', '57', '62', '64', '69'].filter(id => state.prompts.some(p => p.id === id));
  if (scope === 'newall') return state.prompts.filter(p => Number(p.id) >= 47 && Number(p.id) <= 70).map(p => p.id);
  if (scope === 'allround10') return state.prompts.filter(p => Number(p.id) >= 71 && Number(p.id) <= 80).map(p => p.id);
  if (scope === 'boss15') return state.prompts.filter(p => Number(p.id) >= 81 && Number(p.id) <= 95).map(p => p.id);
  if (scope === 'workflow5') return state.prompts.filter(p => Number(p.id) >= 96 && Number(p.id) <= 100).map(p => p.id);
  if (scope === 'pro21') return state.prompts.filter(p => Number(p.id) >= 101 && Number(p.id) <= 121).map(p => p.id);
  if (scope === 'twin10') return state.prompts.filter(p => Number(p.id) >= 122 && Number(p.id) <= 131).map(p => p.id);
  if (scope === 'media10') return state.prompts.filter(p => Number(p.id) >= 132 && Number(p.id) <= 141).map(p => p.id);
  if (scope === 'diverse15') return state.prompts.filter(p => Number(p.id) >= 142 && Number(p.id) <= 156).map(p => p.id);
  if (scope === 'frontier15') return state.prompts.filter(p => Number(p.id) >= 157 && Number(p.id) <= 171).map(p => p.id);
  if (scope === 'horizon15') return state.prompts.filter(p => Number(p.id) >= 172 && Number(p.id) <= 186).map(p => p.id);
  if (scope === 'showcase14') return state.prompts.filter(p => Number(p.id) >= 187 && Number(p.id) <= 200).map(p => p.id);
  if (scope === 'community20') return state.prompts.filter(p => Number(p.id) >= 201 && Number(p.id) <= 220).map(p => p.id);
  if (scope === 'variety20') return state.prompts.filter(p => Number(p.id) >= 221 && Number(p.id) <= 240).map(p => p.id);
  if (scope === 'mech20') return state.prompts.filter(p => Number(p.id) >= 241 && Number(p.id) <= 260).map(p => p.id);
  if (scope === 'civic20') return state.prompts.filter(p => Number(p.id) >= 261 && Number(p.id) <= 280).map(p => p.id);
  if (scope === 'arena20') return state.prompts.filter(p => Number(p.id) >= 281 && Number(p.id) <= 300).map(p => p.id);
  if (scope === 'aiweb20') return state.prompts.filter(p => Number(p.id) >= 301 && Number(p.id) <= 320).map(p => p.id);
  if (scope === 'life20') return state.prompts.filter(p => Number(p.id) >= 321 && Number(p.id) <= 340).map(p => p.id);
  if (scope === 'expand100') return state.prompts.filter(p => Number(p.id) >= 241 && Number(p.id) <= 340).map(p => p.id);
  if (scope === 'phys20') return state.prompts.filter(p => Number(p.id) >= 341 && Number(p.id) <= 360).map(p => p.id);
  if (scope === 'ind20') return state.prompts.filter(p => Number(p.id) >= 361 && Number(p.id) <= 380).map(p => p.id);
  if (scope === 'game20') return state.prompts.filter(p => Number(p.id) >= 381 && Number(p.id) <= 400).map(p => p.id);
  if (scope === 'defi20') return state.prompts.filter(p => Number(p.id) >= 401 && Number(p.id) <= 420).map(p => p.id);
  if (scope === 'eng20') return state.prompts.filter(p => Number(p.id) >= 421 && Number(p.id) <= 440).map(p => p.id);
  if (scope === 'eco20') return state.prompts.filter(p => Number(p.id) >= 441 && Number(p.id) <= 460).map(p => p.id);
  if (scope === 'toy20') return state.prompts.filter(p => Number(p.id) >= 461 && Number(p.id) <= 480).map(p => p.id);
  if (scope === 'peak20') return state.prompts.filter(p => Number(p.id) >= 481 && Number(p.id) <= 500).map(p => p.id);
  if (scope === 'expand160') return state.prompts.filter(p => Number(p.id) >= 341 && Number(p.id) <= 500).map(p => p.id);
  if (scope === 'cat' && curP) return state.prompts.filter(p => p.category === curP.category).map(p => p.id);
  if (scope === 'all') return state.prompts.map(p => p.id);
  if (scope === 'custom') return parseCustomIds(state.runCustomIds || '');
  return [];
}

function buildGeneratedCliCommand() {
  const models = getRunSelectedModelsOrdered();
  const pids = getSelectedRunPromptIds();
  const parts = ['python', 'src/run_benchmark.py'];
  if (state.runMode === 'cli') parts.push('--cli');
  if (models.length) parts.push('--models', models.join(','));
  if (pids.length && pids.length === state.prompts.length) {
    parts.push('--prompts', 'all');
  } else if (pids.length) {
    parts.push('--prompts', pids.join(','));
  }
  if (state.runOverwrite) parts.push('--overwrite');
  if (state.runMode === 'cli' && state.runRetryIncomplete) parts.push('--retry-incomplete');
  if (!state.runParallelModels) parts.push('--sequential-models');
  const conc = Number(state.runConcurrency || (state.runMode === 'cli' ? 1 : 2));
  if (conc > 1) parts.push('--concurrency', String(conc));
  return parts.join(' ');
}

function openRunModal() {
  if (state.staticMode) return;
  if (!state.runApiSelectionTouched && state.configuredModels.length) {
    state.runSelectedApiModels = new Set(state.configuredModels.filter(m => m.enabled && m.has_key).map(m => m.name));
  }
  state.runLastPendingSig = '';
  renderRunModalBody();
  openDialog('runModal');
}

function switchRunMode(mode) {
  state.runMode = mode;
  state.runQueueFilter = 'all';
  state.runLastPendingSig = '';
  renderRunModalBody();
}

function syncRunDraftFromDom() {
  if ($('runCustomIds')) state.runCustomIds = $('runCustomIds').value;
  if ($('runOverwrite')) state.runOverwrite = $('runOverwrite').checked;
  if ($('runRetryIncomplete')) state.runRetryIncomplete = $('runRetryIncomplete').checked;
  if ($('runParallelModels')) state.runParallelModels = $('runParallelModels').checked;
  if ($('runConcurrency')) state.runConcurrency = Number($('runConcurrency').value || 1) || 1;
  if ($('runCliInstruction')) state.runInstruction = $('runCliInstruction').value;
  saveRunPrefs();
}

function computeRunPendingPreview() {
  const models = getRunSelectedModelsOrdered();
  const pids = getSelectedRunPromptIds();
  const pidSet = new Set(pids);
  const selectedPrompts = state.prompts.filter(p => pidSet.has(p.id));
  const overwrite = !!state.runOverwrite;
  const retryIncomplete = !!state.runRetryIncomplete;
  const mode = state.runMode;

  const presetMap = new Map(state.cliPresets.map(pr => [pr.name, pr]));
  const prioMap = new Map(state.runPriorityKeys.map((k, i) => [k, i]));
  const items = [];
  const laneCounts = new Map();
  let autoSkipped = 0;
  let manualExcluded = 0;

  models.forEach(mName => {
    const pr = presetMap.get(mName);
    const doneSet = new Set((pr && pr.done_ids) || []);
    const incSet = new Set((pr && pr.incomplete_ids) || []);
    const laneItems = [];

    selectedPrompts.forEach((p, idx) => {
      let st = 'missing';
      if (mode === 'cli') {
        if (doneSet.has(p.id)) st = 'done';
        else if (incSet.has(p.id)) st = 'incomplete';
        if (!overwrite && (st === 'done' || (st === 'incomplete' && !retryIncomplete))) {
          autoSkipped++;
          return;
        }
      } else {
        const existing = state.results[p.id] && state.results[p.id][mName];
        const existsApi = !!(existing && !existing.project_dir);
        st = existsApi ? 'done' : 'missing';
        if (!overwrite && existsApi) {
          autoSkipped++;
          return;
        }
      }
      const key = `${mName}::${p.id}`;
      if (state.runExcludedKeys.has(key)) {
        manualExcluded++;
        return;
      }
      const reason = st === 'done' ? 'overwrite' : (st === 'incomplete' ? 'incomplete' : 'missing');
      laneItems.push({
        key,
        lane: mName,
        prompt_id: p.id,
        title: p.short_title,
        label: `#${p.id} ${p.short_title}`,
        reason,
        _orig: idx,
      });
    });

    if (prioMap.size && laneItems.length > 1) {
      laneItems.sort((a, b) => {
        const ra = prioMap.has(a.key) ? prioMap.get(a.key) : 1e9;
        const rb = prioMap.has(b.key) ? prioMap.get(b.key) : 1e9;
        return ra !== rb ? ra - rb : a._orig - b._orig;
      });
    }
    laneItems.forEach((it, i) => {
      it.lane_index = i + 1;
      items.push(it);
    });
    if (laneItems.length) laneCounts.set(mName, laneItems.length);
  });

  return { models, pids, items, laneCounts, autoSkipped, manualExcluded };
}

function renderPendingQueueBox(opts) {
  const box = $(opts.boxId);
  if (!box) return;
  const {
    isLive,
    items,
    filterLane,
    autoSkipped = 0,
    manualExcluded = 0,
    emptyHint = '当前无待执行项',
    reasonLabels = { missing: '未运行', incomplete: '残缺补跑', overwrite: '覆盖重跑' },
    lastSigKey,
    onAction,
  } = opts;

  const laneCounts = new Map();
  items.forEach(it => laneCounts.set(it.lane, (laneCounts.get(it.lane) || 0) + 1));
  const activeFilter = (filterLane !== 'all' && laneCounts.has(filterLane)) ? filterLane : 'all';
  const visible = activeFilter === 'all' ? items : items.filter(it => it.lane === activeFilter);

  const sig = `${isLive ? 'L' : 'P'}|${activeFilter}|${autoSkipped}|${manualExcluded}|${visible.length}|` +
    items.map(x => `${x.key}:${x.lane_index}:${x.reason}`).join(',');
  if (lastSigKey && state[lastSigKey] === sig && box.firstElementChild) {
    return;
  }
  if (lastSigKey) state[lastSigKey] = sig;

  const prevList = box.querySelector('.pending-list');
  const prevScrollTop = prevList ? prevList.scrollTop : 0;

  const badgeText = isLive ? `运行中队列 · 剩余 ${items.length} 项` : `启动前预览 · 待执行 ${items.length} 项`;
  const subParts = [];
  if (!isLive && autoSkipped > 0) subParts.push(`自动跳过 ${autoSkipped} 项`);
  if (!isLive && manualExcluded > 0) subParts.push(`手动移出 ${manualExcluded} 项`);
  const subHtml = subParts.length ? `<span class="pending-sub">（${subParts.join(' · ')}）</span>` : '';

  const headRightBtns = [];
  if (!isLive && manualExcluded > 0) {
    headRightBtns.push(`<button type="button" class="pending-btn" data-qact="restore">恢复移出 (${manualExcluded})</button>`);
  }
  if (isLive && items.length > 0) {
    const clearLabel = activeFilter === 'all' ? '清空待执行' : `清空该泳道 (${visible.length})`;
    headRightBtns.push(`<button type="button" class="pending-btn danger" data-qact="clear" data-lane="${escapeHtml(activeFilter === 'all' ? '' : activeFilter)}">${ico('trash', 'ico-12')}${escapeHtml(clearLabel)}</button>`);
  }

  let filtersHtml = '';
  if (laneCounts.size > 1) {
    const chips = [
      `<button type="button" class="pending-chip ${activeFilter === 'all' ? 'active' : ''}" data-qact="filter" data-lane="all">全部 (${items.length})</button>`,
      ...[...laneCounts.entries()].map(([ln, cnt]) =>
        `<button type="button" class="pending-chip ${activeFilter === ln ? 'active' : ''}" data-qact="filter" data-lane="${escapeHtml(ln)}" title="${escapeHtml(ln)}">${escapeHtml(ln)} (${cnt})</button>`
      ),
    ];
    filtersHtml = `<div class="pending-filters">${chips.join('')}</div>`;
  }

  const listHtml = visible.length
    ? `<div class="pending-list s-scroll">${visible.map(it => {
        const rText = reasonLabels[it.reason] || it.reason || '';
        const lanePill = activeFilter === 'all'
          ? `<span class="pending-lane" title="${escapeHtml(it.lane)}">${escapeHtml(it.lane)}</span>`
          : '';
        const subTitle = it.target_model && it.title
          ? `${escapeHtml(it.label)} <span class="pending-sub">· ${escapeHtml(it.title)}</span>`
          : escapeHtml(it.label);
        return `
          <div class="pending-row">
            <div class="pending-left">
              <span class="pending-idx mono">#${it.lane_index}</span>
              ${lanePill}
              <span class="pending-title" title="${escapeHtml(it.lane + ' · ' + it.label + (it.title ? ' ' + it.title : ''))}">${subTitle}</span>
              ${rText ? `<span class="pending-reason ${escapeHtml(it.reason || '')}">${escapeHtml(rText)}</span>` : ''}
            </div>
            <div class="pending-actions">
              <button type="button" class="pending-btn" data-qact="prioritize" data-key="${escapeHtml(it.key)}" ${it.lane_index <= 1 ? 'disabled' : ''} title="调至该泳道下一项优先执行" aria-label="置顶优先">${ico('arrow-up', 'ico-12')}</button>
              <button type="button" class="pending-btn danger" data-qact="remove" data-key="${escapeHtml(it.key)}" title="从待执行列表移出" aria-label="移出">${ico('x', 'ico-12')}</button>
            </div>
          </div>`;
      }).join('')}</div>`
    : `<div class="pending-empty">${escapeHtml(emptyHint)}</div>`;

  box.innerHTML = `
    <div class="pending-panel">
      <div class="pending-head">
        <div class="pending-head-left">
          <span class="pending-badge ${isLive ? 'live' : ''}">${badgeText}</span>
          ${subHtml}
        </div>
        <div class="pending-head-right">${headRightBtns.join('')}</div>
      </div>
      ${filtersHtml}
      ${listHtml}
    </div>`;

  const nextList = box.querySelector('.pending-list');
  if (nextList && prevScrollTop > 0) nextList.scrollTop = prevScrollTop;
  box._queueActionHandler = onAction;
}

async function handleRunQueueAction(act, key, lane) {
  const rs = state.runState;
  if (act === 'filter') {
    state.runQueueFilter = lane || 'all';
    state.runLastPendingSig = '';
    updateRunProgressDom();
    return;
  }
  if (!rs.running) {
    if (act === 'remove' && key) {
      state.runExcludedKeys.add(key);
      state.runPriorityKeys = state.runPriorityKeys.filter(k => k !== key);
    } else if (act === 'prioritize' && key) {
      state.runPriorityKeys = [key, ...state.runPriorityKeys.filter(k => k !== key)];
    } else if (act === 'restore') {
      state.runExcludedKeys.clear();
    }
    state.runLastPendingSig = '';
    updateRunPendingDom();
    return;
  }
  try {
    if (act === 'clear') {
      const tip = lane ? `清空泳道「${lane}」的所有待执行项？（正在运行的任务会继续完成）` : '清空全部待执行项？（当前正在运行的任务会继续完成）';
      if (!confirm(tip)) return;
      const res = await fetch('/api/run-queue/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lane }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || '清空失败');
      state.runState = data.run_state;
      state.runLastPendingSig = '';
      showToast(data.message);
      updateRunBadge();
      updateRunProgressDom();
      return;
    }
    const endpoint = act === 'prioritize' ? '/api/run-queue/prioritize' : '/api/run-queue/remove';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '操作失败');
    state.runState = data.run_state;
    state.runLastPendingSig = '';
    showToast(data.message);
    updateRunBadge();
    updateRunProgressDom();
  } catch (e) {
    showToast(e.message);
  }
}

function getRunAppendablePreview() {
  const preview = computeRunPendingPreview();
  const rs = state.runState;
  if (!rs.running) {
    return { ...preview, appendableItems: preview.items, duplicateCount: 0 };
  }
  const inQueueKeys = new Set([
    ...(rs.active_keys || []),
    ...((rs.pending || []).map(it => it.key)),
  ]);
  const appendableItems = preview.items.filter(it => !inQueueKeys.has(it.key));
  return { ...preview, appendableItems, duplicateCount: preview.items.length - appendableItems.length };
}

async function stopRunLane(lane) {
  if (!lane) return;
  try {
    const res = await fetch('/api/run-queue/stop-lane', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lane }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '停止泳道失败');
    state.runState = data.run_state;
    state.runLastPendingSig = '';
    showToast(data.message);
    updateRunBadge();
    updateRunProgressDom();
  } catch (e) {
    showToast(e.message);
  }
}

function syncBottomTabs(prefix, activeTab) {
  const tabQ = $(`${prefix}TabQueue`);
  const tabL = $(`${prefix}TabLogs`);
  const panelQ = $(`${prefix}PanelQueue`);
  const panelL = $(`${prefix}PanelLogs`);
  const isQueue = activeTab !== 'logs';
  if (tabQ) tabQ.setAttribute('aria-selected', isQueue ? 'true' : 'false');
  if (tabL) tabL.setAttribute('aria-selected', isQueue ? 'false' : 'true');
  if (panelQ) panelQ.hidden = !isQueue;
  if (panelL) panelL.hidden = isQueue;
}

function updateRunPendingDom() {
  const rs = state.runState;
  if ($('runCmdPreviewBox')) $('runCmdPreviewBox').textContent = buildGeneratedCliCommand();

  const preview = getRunAppendablePreview();
  const scopeCntEl = $('runScopeCountBadge');
  if (scopeCntEl) {
    scopeCntEl.textContent = preview.pids.length ? `已匹配 ${preview.pids.length} 题` : '未匹配题号';
    scopeCntEl.classList.toggle('is-err', preview.pids.length === 0);
  }

  const pendN = rs.running ? (rs.pending_count ?? (rs.pending ? rs.pending.length : 0)) : preview.items.length;
  if ($('runTabQueueCnt')) $('runTabQueueCnt').textContent = String(pendN);
  if ($('runTabLogsCnt')) $('runTabLogsCnt').textContent = String((rs.logs || []).length);

  if (rs.running) {
    renderPendingQueueBox({
      boxId: 'runPendingBox',
      isLive: true,
      items: rs.pending || [],
      filterLane: state.runQueueFilter,
      emptyHint: '剩余待执行项已全部进入执行或清空，可继续勾选模型/题目动态追加...',
      lastSigKey: 'runLastPendingSig',
      onAction: handleRunQueueAction,
    });
    const addN = preview.appendableItems.length;
    const dupStr = preview.duplicateCount > 0 ? `，已去重 ${preview.duplicateCount}` : '';
    if ($('runFootSummary')) {
      $('runFootSummary').textContent = `运行中 ${rs.done}/${rs.total}（待执行 ${pendN}） · 当前勾选可追加 ${addN} 项${dupStr}`;
    }
    const startBtn = $('btnStartRun');
    if (startBtn) {
      startBtn.innerHTML = ico('plus') + (addN > 0 ? `<span>追加到队列 (${addN})</span>` : '<span>追加到队列</span>');
      startBtn.disabled = addN === 0 || !!rs.cancel_requested;
    }
    return;
  }

  const emptyHint = !preview.models.length
    ? '请在左侧勾选至少 1 个模型或档位，此处将实时预览待执行队列'
    : (!preview.pids.length
      ? '当前范围未匹配到有效题号'
      : '所选模型与题目均已有结果或已移出（如需重跑可勾选“强制覆盖”）');
  renderPendingQueueBox({
    boxId: 'runPendingBox',
    isLive: false,
    items: preview.items,
    filterLane: state.runQueueFilter,
    autoSkipped: preview.autoSkipped,
    manualExcluded: preview.manualExcluded,
    emptyHint,
    lastSigKey: 'runLastPendingSig',
    onAction: handleRunQueueAction,
  });
  if ($('runFootSummary')) {
    const skipStr = preview.autoSkipped ? `（自动跳过 ${preview.autoSkipped}）` : '';
    $('runFootSummary').textContent = preview.models.length
      ? `已选 ${preview.models.length} 个模型 × ${preview.pids.length} 题 → 待执行 ${preview.items.length} 项${skipStr}`
      : '请在左侧模型矩阵中点击档位胶囊或勾选模型';
  }
  const startBtn = $('btnStartRun');
  if (startBtn) {
    startBtn.innerHTML = ico('play') + (preview.items.length ? `<span>开始运行 (${preview.items.length})</span>` : '<span>开始运行</span>');
    startBtn.disabled = preview.items.length === 0;
  }
}

function renderCliFamilyTabs() {
  const box = $('runCliTabsBox');
  if (!box) return;
  const counts = new Map();
  const selCounts = new Map();
  state.cliPresets.forEach(pr => {
    counts.set(pr.cliname, (counts.get(pr.cliname) || 0) + 1);
    if (state.runSelectedCliModels.has(pr.name)) {
      selCounts.set(pr.cliname, (selCounts.get(pr.cliname) || 0) + 1);
    }
  });
  const totalSel = state.runSelectedCliModels.size;
  const cliList = ['all', ...counts.keys()];
  if (state.runCliTab !== 'all' && !counts.has(state.runCliTab)) state.runCliTab = 'all';

  box.innerHTML = cliList.map(c => {
    const active = state.runCliTab === c ? 'active' : '';
    const cnt = c === 'all' ? state.cliPresets.length : counts.get(c);
    const sc = c === 'all' ? totalSel : (selCounts.get(c) || 0);
    const label = c === 'all' ? '全部' : c;
    const selBadge = sc > 0 ? `<span class="ftab-sel mono">${sc}</span>` : '';
    return `<button type="button" class="cli-ftab ${active}" data-clitab="${escapeHtml(c)}">${escapeHtml(label)} <span class="ftab-cnt mono">(${cnt})</span>${selBadge}</button>`;
  }).join('');
}

function renderRunQuickBar() {
  const box = $('runQuickBar');
  if (!box) return;
  const filtered = getFilteredCliPresets();
  const availEfforts = EFFORT_DISPLAY_ORDER.filter(eff => filtered.some(pr => (pr.effort || '').toLowerCase() === eff));
  const effBtns = availEfforts.map(eff => {
    const group = filtered.filter(pr => (pr.effort || '').toLowerCase() === eff);
    const selN = group.filter(pr => state.runSelectedCliModels.has(pr.name)).length;
    const cls = selN === group.length ? 'all-on' : (selN > 0 ? 'part-on' : '');
    return `<button type="button" class="qeff-btn ${cls}" data-qeff="${escapeHtml(eff)}" title="一键勾选/取消全部 ${escapeHtml(eff)} 档 (${selN}/${group.length})">${escapeHtml(eff)}${selN ? `·${selN}` : ''}</button>`;
  }).join('');

  const incCnt = filtered.filter(pr => pr.incomplete_count > 0).length;
  const gCnt = buildCliModelGroups(filtered).length;
  box.innerHTML = `
    <div class="run-quick-group">
      <span>按档位快选:</span>
      ${effBtns || '<span class="pending-sub">无分档</span>'}
    </div>
    <div class="run-quick-group">
      <button type="button" class="qeff-btn" data-qbatch="topEffort" ${!gCnt ? 'disabled' : ''}>${ico('trophy', 'ico-12')} 最高档(${gCnt})</button>
      <button type="button" class="qeff-btn" data-qbatch="minEffort" ${!gCnt ? 'disabled' : ''}>最低档</button>
      <button type="button" class="qeff-btn" data-qbatch="all" ${!filtered.length ? 'disabled' : ''}>全选(${filtered.length})</button>
      ${incCnt ? `<button type="button" class="qeff-btn qeff-warn" data-qbatch="inc">选残缺(${incCnt})</button>` : ''}
      <button type="button" class="qeff-btn" data-qbatch="clear" ${!state.runSelectedCliModels.size ? 'disabled' : ''}>清空已选</button>
    </div>`;
}

function renderRunCliMatrix(preserveScroll = true) {
  const listEl = $('runMatrixList');
  if (!listEl) return;
  const prevScroll = preserveScroll ? listEl.scrollTop : 0;
  const filtered = getFilteredCliPresets();
  const groups = buildCliModelGroups(filtered);

  if (!groups.length) {
    listEl.innerHTML = `<div class="pending-empty">当前筛选条件下没有匹配的模型预设（可清空搜索词或切回「全部」）</div>`;
  } else {
    listEl.innerHTML = groups.map(g => {
      const selN = g.presets.filter(pr => state.runSelectedCliModels.has(pr.name)).length;
      const allSel = selN === g.presets.length;
      const partSel = selN > 0 && selN < g.presets.length;
      const sumDone = g.presets.reduce((acc, pr) => acc + (pr.done_count || 0), 0);
      const sumTot = g.presets.reduce((acc, pr) => acc + (pr.total_prompts || 0), 0);
      const sumInc = g.presets.reduce((acc, pr) => acc + (pr.incomplete_count || 0), 0);
      const anyAvail = g.presets.some(pr => pr.available);
      const availDot = `<span class="avail-dot ${anyAvail ? 'ok' : 'warn'}" title="${anyAvail ? 'CLI 已在 PATH 中就绪' : '未在当前 PATH 检测到 ' + escapeHtml(g.cliname)}">●</span>`;

      const effCount = new Map();
      g.presets.forEach(pr => {
        const e = (pr.effort || '').toLowerCase();
        effCount.set(e, (effCount.get(e) || 0) + 1);
      });

      const chipsHtml = g.presets.map(pr => {
        const isSel = state.runSelectedCliModels.has(pr.name);
        const effRaw = (pr.effort || '').trim();
        let label = effRaw || '默认';
        if (effRaw && (effCount.get(effRaw.toLowerCase()) || 0) > 1 && !pr.name.toLowerCase().endsWith('-' + effRaw.toLowerCase())) {
          label = `${effRaw}(原)`;
        }
        const allDone = pr.total_prompts > 0 && pr.done_count >= pr.total_prompts;
        const incBadge = pr.incomplete_count > 0 ? `<span class="ec-inc" title="残缺 ${pr.incomplete_count} 题">!${pr.incomplete_count}</span>` : '';
        const tip = `${pr.name}\n来源: ${pr.source}\n已完成: ${pr.done_count}/${pr.total_prompts}${pr.incomplete_count ? ' · 残缺 ' + pr.incomplete_count : ''}\n命令: ${pr.command_preview}`;
        return `
          <button type="button" class="effort-chip ${isSel ? 'selected' : ''} ${allDone ? 'all-done' : ''}"
            data-preset="${escapeHtml(pr.name)}" title="${escapeHtml(tip)}">
            <span>${escapeHtml(label)}</span>
            <span class="ec-prog mono">${pr.done_count}/${pr.total_prompts}</span>
            ${incBadge}
          </button>`;
      }).join('');

      const incMeta = sumInc > 0 ? `<span class="meta-inc">残缺${sumInc}</span>` : '';
      return `
        <div class="matrix-row ${selN > 0 ? 'has-sel' : ''}" data-gkey="${escapeHtml(g.key)}">
          <div class="matrix-row-head">
            <div class="matrix-row-left">
              <input type="checkbox" class="matrix-row-chk" data-gkey="${escapeHtml(g.key)}"
                ${allSel ? 'checked' : ''} data-indet="${partSel ? '1' : '0'}" aria-label="全选 ${escapeHtml(g.model)}">
              <span class="cli-badge cli-${escapeHtml(g.cliname.toLowerCase())}">${escapeHtml(g.cliname)}</span>
              <span class="matrix-model-name" data-toggle-gkey="${escapeHtml(g.key)}" title="点击全选/取消「${escapeHtml(g.model)}」全部 ${g.presets.length} 个档位">${escapeHtml(g.model)}</span>
            </div>
            <div class="matrix-row-meta mono">
              ${incMeta}
              <span>${sumDone}/${sumTot}</span>
              ${availDot}
            </div>
          </div>
          <div class="effort-chips">${chipsHtml}</div>
        </div>`;
    }).join('');

    listEl.querySelectorAll('.matrix-row-chk[data-indet="1"]').forEach(el => { el.indeterminate = true; });
  }
  if (preserveScroll && prevScroll > 0) listEl.scrollTop = prevScroll;
}

function renderRunSelectedStrip() {
  const box = $('runSelectedStrip');
  if (!box) return;
  const selected = getRunSelectedModelsOrdered();
  const combos = state.runMode === 'cli' ? (state.runSavedCombos || []) : [];
  const comboBarHtml = (state.runMode === 'cli' && combos.length)
    ? `<div class="combo-bar">
         <span class="combo-label">${ico('star', 'ico-12')} 收藏组合:</span>
         ${combos.map((c, idx) => `
           <span class="sel-mini-chip combo-chip" data-load-combo="${idx}" title="加载「${escapeHtml(c.name)}」(${(c.models || []).length} 个模型)">
             <span>${escapeHtml(c.name)} (${(c.models || []).length})</span>
             <button type="button" data-del-combo="${idx}" title="删除该组合" aria-label="删除组合">×</button>
           </span>`).join('')}
       </div>`
    : '';

  if (!selected.length) {
    box.innerHTML = `
      <div class="sel-strip-head"><span class="pending-sub">已选模型 (0) — 点击左侧档位胶囊快速勾选</span></div>
      ${comboBarHtml}`;
    return;
  }
  const chips = selected.map(name => `
    <span class="sel-mini-chip" title="${escapeHtml(name)}">
      <span>${escapeHtml(name)}</span>
      <button type="button" data-unselect="${escapeHtml(name)}" title="移除该模型" aria-label="移除">×</button>
    </span>`).join('');
  box.innerHTML = `
    <div class="sel-strip-head">
      <span>已选模型 (${selected.length})</span>
      <div class="sel-strip-actions">
        ${state.runMode === 'cli' ? `<button type="button" class="pending-btn" id="btnSaveRunCombo">${ico('star', 'ico-12')}存为组合</button>` : ''}
        <button type="button" class="pending-btn danger" id="btnClearSelStrip">清空全部</button>
      </div>
    </div>
    <div class="sel-strip-chips s-scroll">${chips}</div>
    ${comboBarHtml}`;
}

function refreshRunSelectionViews(preserveScroll = true) {
  saveRunPrefs();
  if (state.runMode === 'cli') {
    renderCliFamilyTabs();
    renderRunQuickBar();
    renderRunCliMatrix(preserveScroll);
  }
  renderRunSelectedStrip();
  state.runLastPendingSig = '';
  updateRunPendingDom();
}

function toggleCliPresetSelection(name) {
  if (!name) return;
  if (state.runSelectedCliModels.has(name)) state.runSelectedCliModels.delete(name);
  else state.runSelectedCliModels.add(name);
  refreshRunSelectionViews(true);
}

function toggleCliGroupSelection(gKey) {
  if (!gKey) return;
  const groups = buildCliModelGroups(getFilteredCliPresets());
  const g = groups.find(x => x.key === gKey);
  if (!g) return;
  const allSel = g.presets.every(pr => state.runSelectedCliModels.has(pr.name));
  g.presets.forEach(pr => {
    if (allSel) state.runSelectedCliModels.delete(pr.name);
    else state.runSelectedCliModels.add(pr.name);
  });
  refreshRunSelectionViews(true);
}

function renderRunModalBody() {
  const body = $('runModalBody');
  if (!body) return;
  const rs = state.runState;
  const curP = getPrompt(state.currentPromptId);
  const mode = state.runMode;

  if ($('runHeadMeta')) {
    $('runHeadMeta').textContent = `共 ${state.cliPresets.length} 个本机 CLI 预设 · ${state.prompts.length} 道题`;
  }

  const modeBarHtml = `
    <div class="run-console-bar">
      <div class="run-tabs">
        <button type="button" class="run-tab ${mode === 'cli' ? 'active' : ''}" data-run-mode="cli">
          ${ico('monitor', 'ico-12')} 本机 CLI（${state.cliPresets.length} 个预设）
        </button>
        <button type="button" class="run-tab ${mode === 'api' ? 'active' : ''}" data-run-mode="api">
          ${ico('zap', 'ico-12')} 云端 API（${state.configuredModels.length} 个配置）
        </button>
      </div>
      <div class="run-bar-hint">按 <code class="mono">/</code> 快捷搜索 · 跨 CLI 切换标签保留已选</div>
    </div>`;

  let leftPaneHtml = '';
  let canStart = true;

  if (mode === 'cli') {
    if (!state.cliPresets.length) {
      canStart = false;
      leftPaneHtml = `
        <div class="meta-box">
          <div class="warn-title">未检测到本机 CLI 预设</div>
          <div>请将现有的 <code class="mono">*.bat</code> 批跑脚本放在 <code class="mono">presets/</code> 目录，或在 <code class="mono">config/models.json</code> 中添加 <code class="mono">"provider": "cli"</code> 项后点击右上角刷新扫描。</div>
        </div>`;
    } else {
      const sf = state.runStatusFilter || 'all';
      const sfOpts = [
        ['all', '全部'],
        ['selected', '仅已选'],
        ['incomplete', '有残缺'],
        ['unfinished', '未跑完'],
        ['ready', 'PATH就绪'],
      ];
      leftPaneHtml = `
        <div class="cli-family-tabs" id="runCliTabsBox"></div>
        <div class="run-search-row">
          <input class="input" id="runModelSearch" type="search" value="${escapeHtml(state.runSearch || '')}"
            placeholder="搜索模型 / CLI / 档位（如 astra、5.5、high）...">
          <div class="run-filter-chips" id="runStatusFilterBox">
            ${sfOpts.map(([k, lbl]) => `<button type="button" class="pending-chip ${sf === k ? 'active' : ''}" data-sfilter="${k}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="run-quick-bar" id="runQuickBar"></div>
        <div class="matrix-scroll s-scroll" id="runMatrixList"></div>`;
    }
  } else {
    if (!state.hasModelsJson || !state.configuredModels.length) {
      canStart = false;
      leftPaneHtml = `
        <div class="meta-box">
          <div class="warn-title">尚未检测到 models.json 云端 API 配置</div>
          <div>1. 复制 <code class="mono">config/models.example.json</code> 为 <code class="mono">config/models.json</code>。</div>
          <div>2. 填入各平台 API Key 并设 <code class="mono">"enabled": true</code> 后刷新扫描。</div>
        </div>`;
    } else {
      const modelsHtml = state.configuredModels.map(m => {
        const checked = state.runApiSelectionTouched
          ? state.runSelectedApiModels.has(m.name)
          : (m.enabled && m.has_key);
        const keyTag = m.has_key
          ? `<span class="tag-chip tag-ok">Key 就绪</span>`
          : `<span class="tag-chip tag-err">未设 Key</span>`;
        return `
          <label class="cli-card">
            <div class="cli-card-left">
              <input type="checkbox" class="run-api-chk" value="${escapeHtml(m.name)}" ${checked ? 'checked' : ''}>
              <div class="cli-card-text">
                <div class="cli-card-name">${escapeHtml(m.name)}</div>
                <div class="cli-card-sub mono">${escapeHtml(m.model)}</div>
              </div>
            </div>
            <div class="cli-card-right">${keyTag}</div>
          </label>`;
      }).join('');
      leftPaneHtml = `
        <div class="sec-title">选择云端 API 模型（来自 models.json）</div>
        <div class="matrix-scroll s-scroll">${modelsHtml}</div>`;
    }
  }

  const savedScope = state.runScope || 'current';
  const scopeItems = [
    ['current', `当前题 #${curP ? curP.id : ''}`],
    ['quick5', '经典 5 题'],
    ['new6', '新增 6 题'],
    ['newall', '新增 24 题 (47-70)'],
    ['allround10', 'AI全能 10 题 (71-80)'],
    ['boss15', '地狱单文件 15 题 (81-95)'],
    ['workflow5', '工作流 5 题 (96-100)'],
    ['pro21', '跨领域高阶 21 题 (101-121)'],
    ['twin10', '孪生仿真 10 题 (122-131)'],
    ['media10', '数据与视频 10 题 (132-141)'],
    ['diverse15', '多领域拓展 15 题 (142-156)'],
    ['frontier15', '前沿跨学科 15 题 (157-171)'],
    ['horizon15', '高维跨界 15 题 (172-186)'],
    ['showcase14', '模型秀场精选 14 题 (187-200)'],
    ['community20', '全网媒体精选 20 题 (201-220)'],
    ['variety20', '多元跨界新题 20 题 (221-240)'],
    ['mech20', '工程与底层 20 题 (241-260)'],
    ['civic20', '生命基建工艺声学 20 题 (261-280)'],
    ['arena20', '盲画光影竞技解谜 20 题 (281-300)'],
    ['aiweb20', '前沿AI金融官网工具 20 题 (301-320)'],
    ['life20', '生活地学数学叙事 20 题 (321-340)'],
    ['expand100', '全新百题扩展包 100 题 (241-340)'],
    ['phys20', '物理与系统深潜 20 题 (341-360)'],
    ['ind20', '重工医疗编码 20 题 (361-380)'],
    ['game20', '桌游动作解谜盲画 20 题 (381-400)'],
    ['defi20', '光影金融艺术官网 20 题 (401-420)'],
    ['eng20', '工程AI声学利器 20 题 (421-440)'],
    ['eco20', '体育生态数论考古 20 题 (441-460)'],
    ['toy20', '创意设计社会经营 20 题 (461-480)'],
    ['peak20', '特种前沿五百殿堂 20 题 (481-500)'],
    ['expand160', '五百题大扩充 160 题 (341-500)'],
    ['cat', '当前分类'],
    ['all', `全部 (${state.prompts.length})`],
    ['custom', '自定义'],
  ];
  const concVal = Number(state.runConcurrency || (mode === 'cli' ? 1 : 2));
  const instVal = state.runInstruction || state.defaultCliInstruction;
  const isQueueTab = state.runBottomTab !== 'logs';

  const rightPaneHtml = `
    <div class="sel-strip" id="runSelectedStrip"></div>
    ${canStart ? `
      <div class="run-card-box">
        <div class="sec-title">
          <span>题目范围</span>
          <span class="ts-mini mono" id="runScopeCountBadge"></span>
        </div>
        <div class="scope-pills" id="runScopePills">
          ${scopeItems.map(([k, lbl]) => `<button type="button" class="scope-pill ${savedScope === k ? 'active' : ''}" data-scope="${k}">${escapeHtml(lbl)}</button>`).join('')}
        </div>
        <input class="input" id="runCustomIds" value="${escapeHtml(state.runCustomIds || '')}"
          placeholder="输入题号与区间，例如: 01,05,10-15" ${savedScope === 'custom' ? '' : 'hidden'}>
        <div class="run-opts-inline">
          <label class="check-label"><input type="checkbox" id="runParallelModels" ${state.runParallelModels ? 'checked' : ''}> 多模型并发</label>
          ${mode === 'cli' ? `<label class="check-label"><input type="checkbox" id="runRetryIncomplete" ${state.runRetryIncomplete ? 'checked' : ''}> 补跑残缺</label>` : ''}
          <label class="check-label"><input type="checkbox" id="runOverwrite" ${state.runOverwrite ? 'checked' : ''}> 强制覆盖</label>
          <label class="conc-label">
            <span>单模型并发</span>
            <select class="select conc-select" id="runConcurrency">
              <option value="1" ${concVal === 1 ? 'selected' : ''}>1</option>
              <option value="2" ${concVal === 2 ? 'selected' : ''}>2</option>
              <option value="3" ${concVal === 3 ? 'selected' : ''}>3</option>
              <option value="4" ${concVal === 4 ? 'selected' : ''}>4</option>
            </select>
          </label>
        </div>
      </div>
      <details class="run-adv-details">
        <summary><span>${ico('settings', 'ico-12')} 高级：自定义 CLI 指令 &amp; 等效终端命令</span><span class="ts-mini">展开</span></summary>
        ${mode === 'cli' ? `
          <div class="adv-field">
            <label for="runCliInstruction">发给 Agent CLI 的执行指令</label>
            <input class="input" id="runCliInstruction" value="${escapeHtml(instVal)}">
          </div>` : ''}
        <div class="adv-label">等效终端命令</div>
        <div class="cmd-preview-box mono" id="runCmdPreviewBox"></div>
      </details>` : ''}
    <div class="run-progress-block">
      <div class="sec-title">
        <span id="runActiveLabel">实时进度</span>
        <span id="runProgressText" class="mono"></span>
      </div>
      <div class="prog-track"><div class="prog-bar" id="runProgBar"></div></div>
      <div class="lanes-grid" id="runLanesBox"></div>
    </div>
    <div class="console-tabs-card">
      <div class="console-tabs-head">
        <div class="mwg-tablist" role="tablist" aria-label="批跑队列与日志">
          <button type="button" class="mwg-tab" role="tab" id="runTabQueue" aria-selected="${isQueueTab ? 'true' : 'false'}" aria-controls="runPanelQueue" data-run-btab="queue">
            待执行队列 <span class="dtab-cnt mono" id="runTabQueueCnt">0</span>
          </button>
          <button type="button" class="mwg-tab" role="tab" id="runTabLogs" aria-selected="${isQueueTab ? 'false' : 'true'}" aria-controls="runPanelLogs" data-run-btab="logs">
            实时日志 <span class="dtab-cnt mono" id="runTabLogsCnt">0</span>
          </button>
        </div>
      </div>
      <div class="console-tabs-panel" role="tabpanel" id="runPanelQueue" aria-labelledby="runTabQueue" ${isQueueTab ? '' : 'hidden'}>
        <div id="runPendingBox"></div>
      </div>
      <div class="console-tabs-panel logs-panel" role="tabpanel" id="runPanelLogs" aria-labelledby="runTabLogs" ${isQueueTab ? 'hidden' : ''}>
        <div class="log-toolbar">
          <div class="log-filter-chips" id="runLogFilterBox">
            <button type="button" class="pending-chip ${state.runLogFilter === 'all' ? 'active' : ''}" data-logf="all">全部</button>
            <button type="button" class="pending-chip ${state.runLogFilter === 'err' ? 'active' : ''}" data-logf="err">仅错误</button>
            <button type="button" class="pending-chip ${state.runLogFilter === 'ok' ? 'active' : ''}" data-logf="ok">仅成功</button>
          </div>
          <button type="button" class="pending-btn" id="btnCopyRunLogs">${ico('copy', 'ico-12')}复制日志</button>
        </div>
        <div class="log-box s-scroll" id="runLogBox"></div>
      </div>
    </div>`;

  body.innerHTML = `
    ${modeBarHtml}
    <div class="run-workbench">
      <div class="run-pane-left">${leftPaneHtml}</div>
      <div class="run-pane-right s-scroll">${rightPaneHtml}</div>
    </div>`;

  if (mode === 'cli' && state.cliPresets.length) {
    renderCliFamilyTabs();
    renderRunQuickBar();
    renderRunCliMatrix(false);
  }
  renderRunSelectedStrip();
  if ($('btnCancelRun')) $('btnCancelRun').hidden = !rs.running;
  state.runLastPendingSig = '';
  updateRunProgressDom();
}

function renderRunLogsDom() {
  const lb = $('runLogBox');
  if (!lb) return;
  const logs = state.runState.logs || [];
  const f = state.runLogFilter || 'all';
  const filtered = f === 'err' ? logs.filter(l => l.level === 'err')
    : (f === 'ok' ? logs.filter(l => l.level === 'ok') : logs);
  lb.innerHTML = filtered.map(l =>
    `<div class="log-${escapeHtml(l.level)}">[${escapeHtml(l.time)}] ${escapeHtml(l.message)}</div>`
  ).join('') || `<div class="log-dim">${logs.length ? '当前筛选下无日志' : '尚无运行日志'}</div>`;
  lb.scrollTop = lb.scrollHeight;
}

function renderLanesInto(elId, lanes, barStyleClass, activeLane = '') {
  const box = $(elId);
  if (!box) return;
  if (!lanes || !lanes.length) {
    box.innerHTML = '';
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML = lanes.map(l => {
    const p = l.total > 0 ? Math.round((l.done / l.total) * 100) : 0;
    const hasCur = l.current && l.current.length > 0;
    const isActiveLane = hasCur || l.pending_count > 0;
    const curText = hasCur
      ? `执行中: ${l.current.join(', ')}`
      : (l.done >= l.total ? `完成 (成功${l.ok}/失败${l.fail})` : '排队等待中...');
    const curCls = hasCur ? 'is-running' : (l.done >= l.total ? 'is-done' : 'is-wait');
    const nextHtml = (l.pending_count > 0)
      ? `<div class="lane-next mono" title="待执行 ${l.pending_count} 项${l.next_label ? ' · 下一项: ' + escapeHtml(l.next_label) : ''}">待执行 ${l.pending_count} 项${l.next_label ? ' · 下一项: ' + escapeHtml(l.next_label) : ''}</div>`
      : '';
    const activeCls = (activeLane && activeLane === l.name) ? 'lane-active' : '';
    const stopBtnHtml = isActiveLane
      ? `<button type="button" class="pending-btn danger" data-stop-lane="${escapeHtml(l.name)}" ${l.stopping ? 'disabled' : ''} title="停止该泳道并清空其待执行队列">${l.stopping ? '停止中' : '停'}</button>`
      : '';
    return `
      <div class="lane-item clickable ${activeCls}" data-lane-name="${escapeHtml(l.name)}" title="点击筛选该泳道的待执行队列">
        <div class="lane-top">
          <span class="lane-name" title="${escapeHtml(l.name)}">${escapeHtml(l.name)}</span>
          <div class="lane-top-right">
            <span class="ts-mini mono">${l.done}/${l.total}</span>
            ${stopBtnHtml}
          </div>
        </div>
        <div class="prog-track prog-track-sm"><div class="prog-bar ${barStyleClass}" style="width:${p}%"></div></div>
        <div class="lane-cur mono ${curCls}" title="${escapeHtml(curText)}">${escapeHtml(curText)}</div>
        ${nextHtml}
      </div>`;
  }).join('');
}

function updateRunProgressDom() {
  const rs = state.runState;
  const pct = rs.total > 0 ? Math.round((rs.done / rs.total) * 100) : 0;
  if ($('runProgBar')) $('runProgBar').style.width = `${pct}%`;

  if ($('runActiveLabel')) {
    $('runActiveLabel').textContent = (rs.running && rs.active_jobs && rs.active_jobs.length)
      ? `正在并发运行 (${rs.active_jobs.length} 路): ${rs.active_jobs.slice(0, 3).join(' · ')}${rs.active_jobs.length > 3 ? ' ...' : ''}`
      : '实时进度与队列';
  }
  if ($('runProgressText')) {
    const pendN = rs.pending_count ?? (rs.pending ? rs.pending.length : 0);
    $('runProgressText').textContent = rs.running
      ? `进行中 ${rs.done}/${rs.total} (成功 ${rs.ok} / 失败 ${rs.fail} / 待执行 ${pendN})`
      : (rs.total ? `已完成 ${rs.done}/${rs.total} (成功 ${rs.ok} / 失败 ${rs.fail} / 跳过 ${rs.skipped})` : '待启动');
  }
  renderLanesInto('runLanesBox', rs.lanes || [], 'prog-bar-run', state.runQueueFilter);
  updateRunPendingDom();
  renderRunLogsDom();
  syncBottomTabs('run', state.runBottomTab);
  const cancelBtn = $('btnCancelRun');
  if (cancelBtn) {
    cancelBtn.hidden = !rs.running;
    cancelBtn.innerHTML = (rs.running && rs.cancel_requested) ? '<span>正在停止…</span>' : `${ico('square')}<span>停止全部</span>`;
  }
}

async function startBatchRun() {
  syncRunDraftFromDom();
  const wasRunning = !!state.runState.running;
  const preview = getRunAppendablePreview();
  const models = preview.models;
  if (!models.length) { showToast('请至少勾选 1 个模型'); return; }
  const pids = preview.pids;
  if (!pids.length) { showToast('未匹配到任何有效题号'); return; }
  const targetItems = wasRunning ? preview.appendableItems : preview.items;
  if (!targetItems.length) {
    showToast(wasRunning ? '当前勾选的任务均已在队列中或已完成' : '待执行列表为空（均已有结果或已移出）');
    return;
  }

  try {
    const res = await fetch('/api/run-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: state.runMode,
        models,
        prompt_ids: pids,
        overwrite: !!state.runOverwrite,
        retry_incomplete: !!state.runRetryIncomplete,
        parallel_models: !!state.runParallelModels,
        per_model_concurrency: Number(state.runConcurrency || (state.runMode === 'cli' ? 1 : 2)),
        instruction: (state.runInstruction || state.defaultCliInstruction || '').trim(),
        exclude_keys: [...state.runExcludedKeys],
        ordered_keys: targetItems.map(it => it.key),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || '启动失败');
    state.runState = data.run_state;
    state.runExcludedKeys.clear();
    state.runPriorityKeys = [];
    if (!wasRunning) state.runQueueFilter = 'all';
    state.runLastPendingSig = '';
    showToast(data.message);
    updateRunBadge();
    if (wasRunning) {
      updateRunProgressDom();
      if (state.runMode === 'cli') renderRunCliMatrix(true);
      renderRunSelectedStrip();
    } else {
      renderRunModalBody();
    }
    startRunPolling();
  } catch (e) {
    showToast(e.message);
  }
}

function updateRunBadge() {
  const rs = state.runState;
  const badge = $('runLiveBadge');
  if (!badge) return;
  badge.hidden = !rs.running;
  badge.classList.toggle('active', !!rs.running);
  if (rs.running && $('runLiveText')) {
    const tag = rs.mode === 'mixed' ? '混合批跑' : (rs.mode === 'cli' ? 'CLI 批跑' : 'API 批跑');
    $('runLiveText').textContent = `${tag} ${rs.done}/${rs.total}`;
  }
}

function startRunPolling() {
  if (state.pollTimer) return;
  let lastDone = state.runState.done || 0;
  state.pollTimer = setInterval(async () => {
    try {
      const res = await fetch('/api/run-status');
      const rs = await res.json();
      state.runState = rs;
      updateRunBadge();
      if (isDialogOpen('runModal')) updateRunProgressDom();
      if (rs.done !== lastDone) {
        lastDone = rs.done;
        await fetchData(true);
        if (isDialogOpen('runModal') && state.runMode === 'cli') renderRunCliMatrix(true);
      }
      if (!rs.running) {
        clearInterval(state.pollTimer);
        state.pollTimer = null;
        await fetchData(true);
        if (isDialogOpen('runModal')) renderRunModalBody();
        showToast(`批跑结束：成功 ${rs.ok}，失败 ${rs.fail}`);
      }
    } catch {}
  }, 1500);
}

/* ==================== 14. AI 多裁判打分控制台（Tab 化队列/日志） ==================== */
function isJudgeSelected(mode, model) {
  return (state.selectedJudges || []).some(j => j.mode === mode && j.model === model);
}

function toggleJudgeSelection(mode, model) {
  if (!model) return;
  const idx = (state.selectedJudges || []).findIndex(j => j.mode === mode && j.model === model);
  if (idx >= 0) state.selectedJudges.splice(idx, 1);
  else state.selectedJudges.push({ mode, model });
  saveJudgePrefsFromDom();
  refreshJudgeSelectionViews(true);
}

function saveJudgePrefsFromDom() {
  try {
    localStorage.setItem('arena_selected_judges', JSON.stringify(state.selectedJudges || []));
    localStorage.setItem(JUDGE_BOTTOM_TAB_KEY, state.judgeBottomTab);
  } catch {}
  const skipEl = $('judgeSkipSelf');
  if (skipEl) {
    state.judgeSkipSelf = skipEl.checked;
    writeStrStorage('arena_judge_skip_self', skipEl.checked ? '1' : '0');
  }
  const cntEl = $('judgeSelectedCount');
  if (cntEl) cntEl.textContent = `已选 ${state.selectedJudges.length} 位裁判`;
}

function openJudgeModal() {
  if (state.staticMode) return;
  state.judgeLastPendingSig = '';
  renderJudgeModalBody();
  openDialog('judgeModal');
}

function getSelectedJudgeTargets() {
  const sel = $('judgeScopeSelect');
  const scope = sel ? sel.value : (state.judgeScope || 'current');
  const targets = [];
  if (scope === 'current') {
    Object.keys(getPromptResults(state.currentPromptId)).forEach(m =>
      targets.push({ prompt_id: state.currentPromptId, model: m })
    );
  } else {
    state.prompts.forEach(p => {
      Object.keys(getPromptResults(p.id)).forEach(m =>
        targets.push({ prompt_id: p.id, model: m })
      );
    });
  }
  return targets;
}

function computeJudgePendingPreview() {
  const judges = state.selectedJudges || [];
  const targets = getSelectedJudgeTargets();
  const overwrite = $('judgeOverwrite') ? $('judgeOverwrite').checked : false;
  const skipSelf = $('judgeSkipSelf') ? $('judgeSkipSelf').checked : state.judgeSkipSelf;

  const promptTitleMap = new Map(state.prompts.map(p => [p.id, p.short_title]));
  const prioMap = new Map(state.judgePriorityKeys.map((k, i) => [k, i]));
  const grouped = new Map();
  let autoSkipped = 0;
  let manualExcluded = 0;
  let seq = 0;

  targets.forEach(t => {
    const pid = t.prompt_id;
    const mName = t.model;
    const rec = (state.scores[pid] && state.scores[pid][mName]) || {};
    const existingJudges = new Set();
    if (rec.ai_scores && typeof rec.ai_scores === 'object') {
      Object.keys(rec.ai_scores).forEach(k => existingJudges.add(k));
    } else if (rec.ai_score && rec.ai_score.rating) {
      existingJudges.add(rec.ai_score.judge_model || 'AI');
    }
    const pTitle = promptTitleMap.get(pid) || pid;

    judges.forEach(j => {
      const jName = j.model;
      if (skipSelf && jName.toLowerCase() === mName.toLowerCase()) {
        autoSkipped++;
        return;
      }
      const already = existingJudges.has(jName);
      if (already && !overwrite) {
        autoSkipped++;
        return;
      }
      const key = `${jName}::${pid}::${mName}`;
      if (state.judgeExcludedKeys.has(key)) {
        manualExcluded++;
        return;
      }
      seq++;
      if (!grouped.has(jName)) grouped.set(jName, []);
      grouped.get(jName).push({
        key,
        lane: jName,
        prompt_id: pid,
        target_model: mName,
        title: pTitle,
        label: `#${pid} ${mName}`,
        reason: already ? 'overwrite' : 'missing',
        _orig: seq,
      });
    });
  });

  const items = [];
  grouped.forEach(list => {
    if (prioMap.size && list.length > 1) {
      list.sort((a, b) => {
        const ra = prioMap.has(a.key) ? prioMap.get(a.key) : 1e9;
        const rb = prioMap.has(b.key) ? prioMap.get(b.key) : 1e9;
        return ra !== rb ? ra - rb : a._orig - b._orig;
      });
    }
    list.forEach((it, i) => {
      it.lane_index = i + 1;
      items.push(it);
    });
  });

  return { judges, targets, items, autoSkipped, manualExcluded };
}

async function handleJudgeQueueAction(act, key, lane) {
  const js = state.judgeState;
  if (act === 'filter') {
    state.judgeQueueFilter = lane || 'all';
    state.judgeLastPendingSig = '';
    updateJudgeProgressDom();
    return;
  }
  if (!js.running) {
    if (act === 'remove' && key) {
      state.judgeExcludedKeys.add(key);
      state.judgePriorityKeys = state.judgePriorityKeys.filter(k => k !== key);
    } else if (act === 'prioritize' && key) {
      state.judgePriorityKeys = [key, ...state.judgePriorityKeys.filter(k => k !== key)];
    } else if (act === 'restore') {
      state.judgeExcludedKeys.clear();
    }
    state.judgeLastPendingSig = '';
    updateJudgePendingDom();
    return;
  }
  try {
    if (act === 'clear') {
      const tip = lane ? `清空裁判「${lane}」的所有待评审项？（当前评审中的任务会继续完成）` : '清空全部待评审项？（当前评审中的任务会继续完成）';
      if (!confirm(tip)) return;
      const res = await fetch('/api/judge-queue/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lane }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || '清空失败');
      state.judgeState = data.judge_state;
      state.judgeLastPendingSig = '';
      showToast(data.message);
      updateJudgeBadge();
      updateJudgeProgressDom();
      return;
    }
    const endpoint = act === 'prioritize' ? '/api/judge-queue/prioritize' : '/api/judge-queue/remove';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '操作失败');
    state.judgeState = data.judge_state;
    state.judgeLastPendingSig = '';
    showToast(data.message);
    updateJudgeBadge();
    updateJudgeProgressDom();
  } catch (e) {
    showToast(e.message);
  }
}

function getJudgeAppendablePreview() {
  const preview = computeJudgePendingPreview();
  const js = state.judgeState;
  if (!js.running) {
    return { ...preview, appendableItems: preview.items, duplicateCount: 0 };
  }
  const inQueueKeys = new Set([
    ...(js.active_keys || []),
    ...((js.pending || []).map(it => it.key)),
  ]);
  const appendableItems = preview.items.filter(it => !inQueueKeys.has(it.key));
  return { ...preview, appendableItems, duplicateCount: preview.items.length - appendableItems.length };
}

async function stopJudgeLane(lane) {
  if (!lane) return;
  try {
    const res = await fetch('/api/judge-queue/stop-lane', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lane }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || '停止裁判泳道失败');
    state.judgeState = data.judge_state;
    state.judgeLastPendingSig = '';
    showToast(data.message);
    updateJudgeBadge();
    updateJudgeProgressDom();
  } catch (e) {
    showToast(e.message);
  }
}

function updateJudgePendingDom() {
  const js = state.judgeState;
  const rLabels = { missing: '待评', overwrite: '覆盖重评' };
  const preview = getJudgeAppendablePreview();
  const pendN = js.running ? (js.pending_count ?? (js.pending ? js.pending.length : 0)) : preview.items.length;
  if ($('judgeTabQueueCnt')) $('judgeTabQueueCnt').textContent = String(pendN);
  if ($('judgeTabLogsCnt')) $('judgeTabLogsCnt').textContent = String((js.logs || []).length);

  if (js.running) {
    renderPendingQueueBox({
      boxId: 'judgePendingBox',
      isLive: true,
      items: js.pending || [],
      filterLane: state.judgeQueueFilter,
      reasonLabels: rLabels,
      emptyHint: '剩余待评审项已全部进入评审或清空，可继续勾选裁判/目标动态追加...',
      lastSigKey: 'judgeLastPendingSig',
      onAction: handleJudgeQueueAction,
    });
    const addN = preview.appendableItems.length;
    const startBtn = $('btnStartJudge');
    if (startBtn) {
      startBtn.innerHTML = ico('plus') + (addN > 0 ? `<span>追加评审 (${addN})</span>` : '<span>追加评审</span>');
      startBtn.disabled = addN === 0 || !!js.cancel_requested;
    }
    return;
  }

  const emptyHint = !preview.judges.length
    ? '请先勾选左侧至少 1 位裁判，此处将实时显示待评审列表'
    : (!preview.targets.length
      ? '当前范围没有任何可评审的作品'
      : '选中目标均已评审、被避嫌跳过或已移出（如需重评可勾选“覆盖已有评分”）');
  renderPendingQueueBox({
    boxId: 'judgePendingBox',
    isLive: false,
    items: preview.items,
    filterLane: state.judgeQueueFilter,
    autoSkipped: preview.autoSkipped,
    manualExcluded: preview.manualExcluded,
    reasonLabels: rLabels,
    emptyHint,
    lastSigKey: 'judgeLastPendingSig',
    onAction: handleJudgeQueueAction,
  });
  const startBtn = $('btnStartJudge');
  if (startBtn) {
    startBtn.innerHTML = ico('bot') + (preview.items.length ? `<span>启动评审团打分 (${preview.items.length})</span>` : '<span>启动评审团打分</span>');
    startBtn.disabled = preview.items.length === 0;
  }
}

function getFilteredJudgeCliPresets() {
  const tab = state.judgeCliTab || 'all';
  if (tab === 'api') return [];
  const sf = state.judgeStatusFilter || 'all';
  const q = (state.judgeSearch || '').trim().toLowerCase();
  return state.cliPresets.filter(pr => {
    if (tab !== 'all' && pr.cliname !== tab) return false;
    if (sf === 'selected' && !isJudgeSelected('cli', pr.name)) return false;
    if (sf === 'ready' && !pr.available) return false;
    if (q) {
      const hay = `${pr.name} ${pr.cliname} ${pr.model} ${pr.effort || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderJudgeTabsAndMatrix(preserveScroll = true) {
  const tabsBox = $('judgeCliTabsBox');
  const quickBox = $('judgeQuickBar');
  const listEl = $('judgeMatrixList');
  if (!tabsBox || !listEl) return;
  const prevScroll = preserveScroll ? listEl.scrollTop : 0;

  const cliCounts = new Map();
  const cliSelCounts = new Map();
  state.cliPresets.forEach(pr => {
    cliCounts.set(pr.cliname, (cliCounts.get(pr.cliname) || 0) + 1);
    if (isJudgeSelected('cli', pr.name)) {
      cliSelCounts.set(pr.cliname, (cliSelCounts.get(pr.cliname) || 0) + 1);
    }
  });
  const apiSelCount = state.configuredModels.filter(m => isJudgeSelected('api', m.name)).length;
  const totalSel = (state.selectedJudges || []).length;
  const tabKeys = ['all', ...cliCounts.keys(), ...(state.configuredModels.length ? ['api'] : [])];
  if (!tabKeys.includes(state.judgeCliTab)) state.judgeCliTab = 'all';

  tabsBox.innerHTML = tabKeys.map(k => {
    const lbl = k === 'all' ? '全部' : (k === 'api' ? '云端 API' : k);
    const cnt = k === 'all' ? (state.cliPresets.length + state.configuredModels.length)
      : (k === 'api' ? state.configuredModels.length : cliCounts.get(k));
    const sc = k === 'all' ? totalSel : (k === 'api' ? apiSelCount : (cliSelCounts.get(k) || 0));
    return `<button type="button" class="cli-ftab ${state.judgeCliTab === k ? 'active' : ''}" data-jtab="${escapeHtml(k)}">${escapeHtml(lbl)} <span class="ftab-cnt mono">(${cnt})</span>${sc ? `<span class="ftab-sel mono">${sc}</span>` : ''}</button>`;
  }).join('');

  const filteredCli = getFilteredJudgeCliPresets();
  if (quickBox) {
    const availEffs = EFFORT_DISPLAY_ORDER.filter(eff => filteredCli.some(pr => (pr.effort || '').toLowerCase() === eff));
    const effBtns = availEffs.map(eff => {
      const grp = filteredCli.filter(pr => (pr.effort || '').toLowerCase() === eff);
      const selN = grp.filter(pr => isJudgeSelected('cli', pr.name)).length;
      const cls = selN === grp.length ? 'all-on' : (selN > 0 ? 'part-on' : '');
      return `<button type="button" class="qeff-btn ${cls}" data-jqeff="${escapeHtml(eff)}">${escapeHtml(eff)}${selN ? `·${selN}` : ''}</button>`;
    }).join('');
    quickBox.innerHTML = `
      <div class="run-quick-group">
        <span>按档位选裁判:</span>
        ${effBtns || '<span class="pending-sub">无分档</span>'}
      </div>
      <div class="run-quick-group">
        <button type="button" class="qeff-btn" data-jqact="topEffort" ${!filteredCli.length ? 'disabled' : ''}>${ico('trophy', 'ico-12')} 最高档</button>
        <button type="button" class="qeff-btn" data-jqact="clear" ${!totalSel ? 'disabled' : ''}>清空裁判</button>
      </div>`;
  }

  let html = '';
  const groups = buildCliModelGroups(filteredCli);
  if (groups.length) {
    html += groups.map(g => {
      const selN = g.presets.filter(pr => isJudgeSelected('cli', pr.name)).length;
      const allSel = selN === g.presets.length;
      const partSel = selN > 0 && selN < g.presets.length;
      const anyAvail = g.presets.some(pr => pr.available);
      const effCount = new Map();
      g.presets.forEach(pr => {
        const e = (pr.effort || '').toLowerCase();
        effCount.set(e, (effCount.get(e) || 0) + 1);
      });
      const chipsHtml = g.presets.map(pr => {
        const sel = isJudgeSelected('cli', pr.name);
        const effRaw = (pr.effort || '').trim();
        let label = effRaw || '默认';
        if (effRaw && (effCount.get(effRaw.toLowerCase()) || 0) > 1 && !pr.name.toLowerCase().endsWith('-' + effRaw.toLowerCase())) {
          label = `${effRaw}(原)`;
        }
        return `<button type="button" class="effort-chip ${sel ? 'selected' : ''}" data-jmode="cli" data-jmodel="${escapeHtml(pr.name)}" title="${escapeHtml(pr.name + '\n' + pr.command_preview)}">${escapeHtml(label)}</button>`;
      }).join('');
      return `
        <div class="matrix-row ${selN > 0 ? 'has-sel' : ''}">
          <div class="matrix-row-head">
            <div class="matrix-row-left">
              <input type="checkbox" class="judge-group-chk" data-jgkey="${escapeHtml(g.key)}" ${allSel ? 'checked' : ''} data-indet="${partSel ? '1' : '0'}" aria-label="全选 ${escapeHtml(g.model)}">
              <span class="cli-badge cli-${escapeHtml(g.cliname.toLowerCase())}">${escapeHtml(g.cliname)}</span>
              <span class="matrix-model-name" data-jgtoggle="${escapeHtml(g.key)}">${escapeHtml(g.model)}</span>
            </div>
            <div class="matrix-row-meta">
              <span class="avail-dot ${anyAvail ? 'ok' : 'warn'}" title="${anyAvail ? 'CLI 就绪' : '未在当前 PATH'}">●</span>
            </div>
          </div>
          <div class="effort-chips">${chipsHtml}</div>
        </div>`;
    }).join('');
  }

  const showApi = (state.judgeCliTab === 'all' || state.judgeCliTab === 'api') && state.configuredModels.length > 0;
  if (showApi) {
    const q = (state.judgeSearch || '').trim().toLowerCase();
    const sf = state.judgeStatusFilter || 'all';
    const apiList = state.configuredModels.filter(m => {
      if (sf === 'selected' && !isJudgeSelected('api', m.name)) return false;
      if (sf === 'ready' && !m.has_key) return false;
      if (q && !`${m.name} ${m.model} api`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (apiList.length) {
      html += `<div class="sec-title">云端 API 裁判</div>`;
      html += apiList.map(m => {
        const sel = isJudgeSelected('api', m.name);
        const kt = m.has_key
          ? `<span class="tag-chip tag-ok">Key 就绪</span>`
          : `<span class="tag-chip tag-err">未设 Key</span>`;
        return `
          <div class="matrix-row ${sel ? 'has-sel' : ''} matrix-row-clickable" data-jmode="api" data-jmodel="${escapeHtml(m.name)}">
            <div class="matrix-row-head">
              <div class="matrix-row-left">
                <input type="checkbox" ${sel ? 'checked' : ''} tabindex="-1" aria-hidden="true">
                <span class="cli-badge">API</span>
                <span class="matrix-model-name">${escapeHtml(m.name)}</span>
                <span class="ts-mini mono">(${escapeHtml(m.model)})</span>
              </div>
              <div>${kt}</div>
            </div>
          </div>`;
      }).join('');
    }
  }

  listEl.innerHTML = html || `<div class="pending-empty">当前筛选下无匹配裁判模型</div>`;
  listEl.querySelectorAll('.judge-group-chk[data-indet="1"]').forEach(el => { el.indeterminate = true; });
  if (preserveScroll && prevScroll > 0) listEl.scrollTop = prevScroll;
}

function renderJudgeSelectedStrip() {
  const box = $('judgeSelectedStrip');
  if (!box) return;
  const list = state.selectedJudges || [];
  if (!list.length) {
    box.innerHTML = `<div class="sel-strip-head"><span id="judgeSelectedCount" class="pending-sub">已选 0 位裁判 — 请在左侧点选模型档位</span></div>`;
    return;
  }
  const chips = list.map(j => `
    <span class="sel-mini-chip judge-chip" title="${escapeHtml(j.mode.toUpperCase() + ': ' + j.model)}">
      <span>${j.mode === 'api' ? 'API · ' : ''}${escapeHtml(j.model)}</span>
      <button type="button" data-junselect-mode="${escapeHtml(j.mode)}" data-junselect-model="${escapeHtml(j.model)}" title="移除裁判" aria-label="移除裁判">×</button>
    </span>`).join('');
  box.innerHTML = `
    <div class="sel-strip-head">
      <span id="judgeSelectedCount" class="judge-sel-title">已选 ${list.length} 位裁判</span>
      <button type="button" class="pending-btn danger" id="btnClearJudgeSel">清空全部</button>
    </div>
    <div class="sel-strip-chips s-scroll">${chips}</div>`;
}

function refreshJudgeSelectionViews(preserveScroll = true) {
  renderJudgeTabsAndMatrix(preserveScroll);
  renderJudgeSelectedStrip();
  state.judgeLastPendingSig = '';
  updateJudgePendingDom();
}

function renderJudgeModalBody() {
  const body = $('judgeModalBody');
  if (!body) return;
  const js = state.judgeState;
  const curP = getPrompt(state.currentPromptId);
  const totalResults = Object.values(state.results).reduce((acc, m) => acc + Object.keys(m).length, 0);
  const curCount = Object.keys(getPromptResults(state.currentPromptId)).length;
  const hasAnyJudge = state.cliPresets.length > 0 || state.configuredModels.length > 0;

  if ($('judgeHeadMeta')) {
    $('judgeHeadMeta').textContent = `${state.cliPresets.length} 个本机 CLI + ${state.configuredModels.length} 个云端 API · 支持混搭多裁判评审团`;
  }
  if ($('btnStartJudge')) $('btnStartJudge').disabled = !hasAnyJudge;
  if ($('btnCancelJudge')) $('btnCancelJudge').hidden = !js.running;

  const savedJScope = state.judgeScope || 'current';
  const jsf = state.judgeStatusFilter || 'all';
  const isQueueTab = state.judgeBottomTab !== 'logs';

  body.innerHTML = `
    <div class="run-workbench">
      <div class="run-pane-left">
        <div class="cli-family-tabs" id="judgeCliTabsBox"></div>
        <div class="run-search-row">
          <input class="input" id="judgeModelSearch" type="search" value="${escapeHtml(state.judgeSearch || '')}" placeholder="搜索裁判模型 / CLI / 档位...">
          <div class="run-filter-chips" id="judgeStatusFilterBox">
            <button type="button" class="pending-chip ${jsf === 'all' ? 'active' : ''}" data-jsfilter="all">全部</button>
            <button type="button" class="pending-chip ${jsf === 'selected' ? 'active' : ''}" data-jsfilter="selected">仅已选</button>
            <button type="button" class="pending-chip ${jsf === 'ready' ? 'active' : ''}" data-jsfilter="ready">就绪</button>
          </div>
        </div>
        <div class="run-quick-bar" id="judgeQuickBar"></div>
        <div class="matrix-scroll s-scroll" id="judgeMatrixList"></div>
      </div>

      <div class="run-pane-right s-scroll">
        <div class="sel-strip" id="judgeSelectedStrip"></div>
        <div class="run-card-box">
          <div class="sec-title">打分目标与评审团选项</div>
          <select class="select" id="judgeScopeSelect" aria-label="打分目标范围">
            <option value="current" ${savedJScope === 'current' ? 'selected' : ''}>仅当前题全部模型 (#${curP ? escapeHtml(curP.id) : ''} · ${curCount} 份结果)</option>
            <option value="all" ${savedJScope === 'all' ? 'selected' : ''}>全部已有结果（共 ${totalResults} 份）</option>
          </select>
          <div class="run-opts-inline">
            <label class="check-label"><input type="checkbox" id="judgeParallel" checked> 多裁判并发</label>
            <label class="check-label"><input type="checkbox" id="judgeSkipSelf" ${state.judgeSkipSelf ? 'checked' : ''}> 避嫌模式</label>
            <label class="check-label"><input type="checkbox" id="judgeOverwrite"> 覆盖已有评分</label>
            <label class="conc-label">
              <span>单裁判并发</span>
              <select class="select conc-select" id="judgeConcurrency">
                <option value="1" selected>1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
              </select>
            </label>
          </div>
        </div>
        <div class="run-progress-block">
          <div class="sec-title">
            <span id="judgeActiveLabel">评审进度与日志</span>
            <span id="judgeProgressText" class="mono"></span>
          </div>
          <div class="prog-track"><div class="prog-bar prog-bar-judge" id="judgeProgBar"></div></div>
          <div class="lanes-grid" id="judgeLanesBox"></div>
        </div>
        <div class="console-tabs-card">
          <div class="console-tabs-head">
            <div class="mwg-tablist" role="tablist" aria-label="评审队列与日志">
              <button type="button" class="mwg-tab" role="tab" id="judgeTabQueue" aria-selected="${isQueueTab ? 'true' : 'false'}" aria-controls="judgePanelQueue" data-judge-btab="queue">
                待评审队列 <span class="dtab-cnt mono" id="judgeTabQueueCnt">0</span>
              </button>
              <button type="button" class="mwg-tab" role="tab" id="judgeTabLogs" aria-selected="${isQueueTab ? 'false' : 'true'}" aria-controls="judgePanelLogs" data-judge-btab="logs">
                实时日志 <span class="dtab-cnt mono" id="judgeTabLogsCnt">0</span>
              </button>
            </div>
          </div>
          <div class="console-tabs-panel" role="tabpanel" id="judgePanelQueue" aria-labelledby="judgeTabQueue" ${isQueueTab ? '' : 'hidden'}>
            <div id="judgePendingBox"></div>
          </div>
          <div class="console-tabs-panel logs-panel" role="tabpanel" id="judgePanelLogs" aria-labelledby="judgeTabLogs" ${isQueueTab ? 'hidden' : ''}>
            <div class="log-box s-scroll" id="judgeLogBox"></div>
          </div>
        </div>
      </div>
    </div>`;

  renderJudgeTabsAndMatrix(false);
  renderJudgeSelectedStrip();
  state.judgeLastPendingSig = '';
  updateJudgeProgressDom();
}

function toggleJudgeCliGroup(gKey) {
  const groups = buildCliModelGroups(getFilteredJudgeCliPresets());
  const g = groups.find(x => x.key === gKey);
  if (!g) return;
  const allSel = g.presets.every(pr => isJudgeSelected('cli', pr.name));
  g.presets.forEach(pr => {
    const idx = state.selectedJudges.findIndex(j => j.mode === 'cli' && j.model === pr.name);
    if (allSel && idx >= 0) state.selectedJudges.splice(idx, 1);
    else if (!allSel && idx === -1) state.selectedJudges.push({ mode: 'cli', model: pr.name });
  });
  saveJudgePrefsFromDom();
  refreshJudgeSelectionViews(true);
}

function updateJudgeProgressDom() {
  const js = state.judgeState;
  const pct = js.total > 0 ? Math.round((js.done / js.total) * 100) : 0;
  if ($('judgeProgBar')) $('judgeProgBar').style.width = `${pct}%`;
  if ($('judgeActiveLabel')) {
    $('judgeActiveLabel').textContent = (js.running && js.active_jobs && js.active_jobs.length)
      ? `正在并发评审 (${js.active_jobs.length} 路): ${js.active_jobs.slice(0, 2).join(' · ')}${js.active_jobs.length > 2 ? ' ...' : ''}`
      : '评审进度与日志';
  }
  if ($('judgeProgressText')) {
    const pendN = js.pending_count ?? (js.pending ? js.pending.length : 0);
    $('judgeProgressText').textContent = js.running
      ? `进行中 ${js.done}/${js.total} (成功 ${js.ok} / 失败 ${js.fail} / 待执行 ${pendN})`
      : (js.total ? `已完成 ${js.done}/${js.total} (成功 ${js.ok} / 失败 ${js.fail} / 跳过 ${js.skipped})` : '待启动');
  }
  renderLanesInto('judgeLanesBox', js.lanes || [], 'prog-bar-judge', state.judgeQueueFilter);
  updateJudgePendingDom();
  const lb = $('judgeLogBox');
  if (lb) {
    lb.innerHTML = (js.logs || []).map(l =>
      `<div class="log-${escapeHtml(l.level)}">[${escapeHtml(l.time)}] ${escapeHtml(l.message)}</div>`
    ).join('') || '<div class="log-dim">尚无评审日志</div>';
    lb.scrollTop = lb.scrollHeight;
  }
  syncBottomTabs('judge', state.judgeBottomTab);
  const cancelBtn = $('btnCancelJudge');
  if (cancelBtn) {
    cancelBtn.hidden = !js.running;
    cancelBtn.innerHTML = (js.running && js.cancel_requested) ? '<span>正在停止…</span>' : `${ico('square')}<span>停止全部</span>`;
  }
}

async function triggerAiJudge(targets, overwrite = false, concurrency = null, skipSelf = state.judgeSkipSelf, parallelJudges = true, extraOpts = {}) {
  const judges = state.selectedJudges || [];
  if (!judges.length) {
    openJudgeModal();
    showToast('请至少勾选 1 个裁判模型');
    return;
  }
  const wasRunning = !!state.judgeState.running;

  try {
    const res = await fetch('/api/ai-judge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        judges,
        targets,
        overwrite,
        skip_self: !!skipSelf,
        parallel_judges: !!parallelJudges,
        per_judge_concurrency: concurrency || 1,
        exclude_keys: extraOpts.exclude_keys || [],
        ordered_keys: extraOpts.ordered_keys || [],
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || '启动 AI 打分失败');
    state.judgeState = data.judge_state;
    if (extraOpts.clearDraft) {
      state.judgeExcludedKeys.clear();
      state.judgePriorityKeys = [];
      if (!wasRunning) state.judgeQueueFilter = 'all';
      state.judgeLastPendingSig = '';
    }
    showToast(data.message);
    updateJudgeBadge();
    if (isDialogOpen('judgeModal')) {
      if (wasRunning) {
        updateJudgeProgressDom();
        renderJudgeTabsAndMatrix(true);
        renderJudgeSelectedStrip();
      } else {
        renderJudgeModalBody();
      }
    }
    startJudgePolling();
  } catch (e) {
    showToast(e.message);
  }
}

function quickAiJudgeOne(pid, model) {
  if (state.staticMode) return;
  if (!state.selectedJudges || !state.selectedJudges.length) {
    openJudgeModal();
    return;
  }
  triggerAiJudge([{ prompt_id: pid, model }], true, null, state.judgeSkipSelf);
}

function startBatchJudgeFromModal() {
  saveJudgePrefsFromDom();
  if (!state.selectedJudges.length) { showToast('请至少勾选 1 个裁判模型'); return; }
  const wasRunning = !!state.judgeState.running;
  state.judgeScope = $('judgeScopeSelect')?.value || 'current';
  const overwrite = $('judgeOverwrite')?.checked || false;
  const skipSelf = $('judgeSkipSelf')?.checked || false;
  const parallelJudges = $('judgeParallel') ? $('judgeParallel').checked : true;
  const conc = Number($('judgeConcurrency')?.value || 1);

  const preview = getJudgeAppendablePreview();
  if (!preview.targets.length) { showToast('当前范围没有任何可评审的作品'); return; }
  const targetItems = wasRunning ? preview.appendableItems : preview.items;
  if (!targetItems.length) {
    showToast(wasRunning ? '当前勾选的评审项均已在队列中或已完成' : '待评审列表为空（均已评审、避嫌跳过或已移出）');
    return;
  }
  triggerAiJudge(preview.targets, overwrite, conc, skipSelf, parallelJudges, {
    exclude_keys: [...state.judgeExcludedKeys],
    ordered_keys: targetItems.map(it => it.key),
    clearDraft: true,
  });
}

async function deleteOneAiScore(pid, model, judgeName) {
  if (state.staticMode) return;
  const dispM = getDisplayModelName(pid, model);
  const dispJ = state.hideModelNames ? '该裁判' : judgeName;
  const tip = judgeName ? `移除裁判 ${dispJ} 对 ${dispM} #${pid} 的评分？` : `清空 ${dispM} #${pid} 的全部 AI 评分？`;
  if (!confirm(tip)) return;
  try {
    const url = `/api/ai-score?id=${encodeURIComponent(pid)}&model=${encodeURIComponent(model)}&judge=${encodeURIComponent(judgeName || '')}`;
    const res = await fetch(url, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '删除失败');
    if (!state.scores[pid]) state.scores[pid] = {};
    if (data.record) state.scores[pid][model] = data.record;
    renderModelPills();
    renderSidebar();
    renderArena();
    if (isModelsDrawerActive()) renderDrawer(true);
    showToast(judgeName ? `已移除 ${dispJ} 的评分` : '已清空 AI 评分');
  } catch (e) {
    showToast(e.message);
  }
}

async function adoptAiScore(pid, model) {
  if (state.staticMode) return;
  try {
    const res = await fetch('/api/adopt-ai-score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt_id: pid, model }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '采纳失败');
    if (!state.scores[pid]) state.scores[pid] = {};
    state.scores[pid][model] = data.record;
    renderModelPills();
    renderSidebar();
    renderArena();
    if (isModelsDrawerActive()) renderDrawer(true);
    showToast(`已将 ${getDisplayModelName(pid, model)} 的 AI 评分采纳为正式评分`);
  } catch (e) {
    showToast(e.message);
  }
}

function updateJudgeBadge() {
  const js = state.judgeState;
  const badge = $('judgeLiveBadge');
  if (!badge) return;
  badge.hidden = !js.running;
  badge.classList.toggle('active', !!js.running);
  if (js.running && $('judgeLiveText')) {
    $('judgeLiveText').textContent = `AI评审 ${js.done}/${js.total}`;
  }
}

function startJudgePolling() {
  if (state.judgePollTimer) return;
  let lastDone = state.judgeState.done || 0;
  state.judgePollTimer = setInterval(async () => {
    try {
      const res = await fetch('/api/judge-status');
      const js = await res.json();
      state.judgeState = js;
      updateJudgeBadge();
      if (isDialogOpen('judgeModal')) updateJudgeProgressDom();
      if (js.done !== lastDone) {
        lastDone = js.done;
        await fetchData(true);
      }
      if (!js.running) {
        clearInterval(state.judgePollTimer);
        state.judgePollTimer = null;
        await fetchData(true);
        if (isDialogOpen('judgeModal')) renderJudgeModalBody();
        showToast(`AI 打分完成：成功 ${js.ok}，失败 ${js.fail}`);
      }
    } catch {}
  }, 1500);
}

/* ==================== 15. 排行榜（4 KPI + 原地排序 + 赛道热力图） ==================== */
function computeReportStats(scoreMode = state.reportScoreMode) {
  const allModels = [...new Set([
    ...state.models,
    ...Object.values(state.scores).flatMap(obj => Object.keys(obj || {})),
  ])].sort((a, b) => collator.compare(a, b));

  const summary = allModels.map(model => {
    let resultCount = 0, ratedCount = 0, sumRating = 0, fiveStar = 0;
    let humanSum = 0, humanCnt = 0, aiSum = 0, aiCnt = 0;
    let timeSum = 0, timeCnt = 0, hasEstTime = false;
    const catStats = {};
    const tagCounts = {};

    state.prompts.forEach(p => {
      const rItem = state.results[p.id] && state.results[p.id][model];
      if (rItem) {
        resultCount++;
        if (rItem.elapsed != null && rItem.elapsed > 0) {
          timeSum += Number(rItem.elapsed);
          timeCnt++;
          if (rItem.elapsed_estimated) hasEstTime = true;
        }
      }
      const sc = getScore(p.id, model);
      if (sc.rating > 0) { humanSum += sc.rating; humanCnt++; }
      if (sc.ai_score && sc.ai_score.rating > 0) { aiSum += sc.ai_score.rating; aiCnt++; }

      const eff = getEffectiveRating(sc, scoreMode);
      if (eff > 0) {
        ratedCount++;
        sumRating += eff;
        if (eff === 5) fiveStar++;
        if (!catStats[p.category]) catStats[p.category] = { sum: 0, cnt: 0 };
        catStats[p.category].sum += eff;
        catStats[p.category].cnt += 1;
      }
      const activeTags = (sc.tags && sc.tags.length) ? sc.tags : ((sc.ai_score && sc.ai_score.tags) || []);
      activeTags.forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; });
    });

    const avg = ratedCount ? (sumRating / ratedCount) : 0;
    const humanAvg = humanCnt ? (humanSum / humanCnt) : 0;
    const aiAvg = aiCnt ? (aiSum / aiCnt) : 0;
    const avgTime = timeCnt ? (timeSum / timeCnt) : null;
    return {
      model, resultCount, ratedCount, avg, fiveStar,
      humanAvg, humanCnt, aiAvg, aiCnt,
      avgTime, totalTime: timeCnt ? timeSum : null, timeCnt, hasEstTime,
      catStats, tagCounts,
    };
  });

  summary.sort((a, b) => b.avg - a.avg || b.resultCount - a.resultCount);
  return { allModels, summary };
}

function getHeatmapClass(avg) {
  if (avg == null || Number.isNaN(avg)) return 'hm-empty';
  if (avg >= 4.5) return 'hm-excellent';
  if (avg >= 3.8) return 'hm-good';
  if (avg >= 3.0) return 'hm-mid';
  return 'hm-weak';
}

function openReportModal() {
  renderReportModalBody();
  openDialog('reportModal');
}

function applyLeaderboardSort(table, colIdx, dir, { announce = false } = {}) {
  if (!table || !table.tHead || !table.tBodies[0]) return;
  const headerCells = table.tHead.rows[0].cells;
  const th = headerCells[colIdx];
  if (!th) return;
  for (const h of headerCells) h.removeAttribute('aria-sort');
  th.setAttribute('aria-sort', dir);

  const tbody = table.tBodies[0];
  const type = th.dataset.type || 'text';
  const factor = dir === 'ascending' ? 1 : -1;
  const getVal = (row) => row.cells[colIdx]?.dataset.value ?? row.cells[colIdx]?.textContent.trim() ?? '';

  const rows = [...tbody.rows].sort((a, b) => {
    const va = getVal(a);
    const vb = getVal(b);
    if (type === 'number') {
      const na = va === '' ? NaN : Number(va);
      const nb = vb === '' ? NaN : Number(vb);
      const aMiss = Number.isNaN(na);
      const bMiss = Number.isNaN(nb);
      if (aMiss && bMiss) return 0;
      if (aMiss) return 1;
      if (bMiss) return -1;
      return factor * (na - nb);
    }
    return factor * collator.compare(va, vb);
  });

  for (const row of rows) {
    if (typeof tbody.moveBefore === 'function') tbody.moveBefore(row, null);
    else tbody.appendChild(row);
  }

  state.reportSort = { colIdx, dir };
  if (announce && $('reportSortStatus')) {
    const label = th.querySelector('.sort-btn')?.textContent.trim() || th.textContent.trim();
    $('reportSortStatus').textContent = `已按 ${label} ${dir === 'ascending' ? '升序' : '降序'} 排列，共 ${rows.length} 行`;
  }
}

function renderReportModalBody() {
  const modeSeg = $('reportModeSeg');
  if (modeSeg) {
    modeSeg.querySelectorAll('button').forEach(b => {
      const active = b.dataset.rmode === state.reportScoreMode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  const body = $('reportBody');
  if (!body) return;
  const { summary } = computeReportStats(state.reportScoreMode);
  if (!summary.length) {
    body.innerHTML = `<div class="pending-empty">目前还没有任何模型结果或评分记录，请先添加结果并打分。</div>`;
    return;
  }

  const totalResults = Object.values(state.results).reduce((acc, m) => acc + Object.keys(m).length, 0);
  const coveredPrompts = state.prompts.filter(p => Object.keys(state.results[p.id] || {}).length > 0).length;
  const covPct = state.prompts.length ? Math.round((coveredPrompts / state.prompts.length) * 100) : 0;

  const getReportDispText = (m, idx) => {
    if (!state.hideModelNames) return m;
    const rev = state.revealedModelsInReport.has(m);
    return rev ? `匿名模型 #${idx + 1} · ${m}` : `匿名模型 #${idx + 1}`;
  };

  const top1 = summary[0];
  const top1HasScore = top1 && top1.ratedCount > 0;
  const top1Name = top1 ? getReportDispText(top1.model, 0) : '-';
  const fastestCandidates = summary.filter(s => s.avgTime != null);
  const fastest = fastestCandidates.length
    ? fastestCandidates.reduce((best, cur) => (cur.avgTime < best.avgTime ? cur : best))
    : null;
  const fastestIdx = fastest ? summary.indexOf(fastest) : -1;
  const fastestName = fastest ? getReportDispText(fastest.model, fastestIdx) : '-';

  const kpiHtml = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">参评模型总数</div>
        <div class="kpi-value mono">${summary.length}</div>
        <div class="kpi-sub">${state.cliPresets.length} 个 CLI 预设 · ${state.configuredModels.length} 个 API</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">累计已评估样本</div>
        <div class="kpi-value mono">${totalResults}</div>
        <div class="kpi-sub emerald">覆盖率 ${covPct}% · ${state.prompts.length} 题</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">综合排名 #1</div>
        <div class="kpi-value kpi-name" title="${escapeHtml(top1Name)}">${escapeHtml(top1Name)}</div>
        <div class="kpi-sub amber mono">${top1HasScore ? `均分 ★${top1.avg.toFixed(2)} / 5.0` : '尚无评分'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">平均响应最快</div>
        <div class="kpi-value kpi-name" title="${escapeHtml(fastestName)}">${escapeHtml(fastestName)}</div>
        <div class="kpi-sub violet mono">${fastest ? `平均 ${formatDuration(fastest.avgTime, fastest.hasEstTime)} / 题` : '暂无耗时数据'}</div>
      </div>
    </div>`;

  const blindBanner = state.hideModelNames
    ? `<div class="meta-box blind-banner">
         <span>${ico('eye-off', 'ico-12')} 当前处于盲测隐藏模式，榜单中模型名称已匿名显示，可点击每行揭晓按钮单独显示/隐藏（导出文件保留真实名称）。</span>
         <button type="button" class="btn btn-sm btn-primary" data-report-act="reveal-all">${ico('eye')}全部揭晓</button>
       </div>`
    : '';

  const reportDispCell = (m, idx) => {
    if (!state.hideModelNames) return escapeHtml(m);
    const rev = state.revealedModelsInReport.has(m);
    const label = getReportDispText(m, idx);
    return `<div class="report-model-cell">
      <span class="${rev ? 'is-revealed' : ''}">${escapeHtml(label)}</span>
      <button type="button" class="pill-eye ${rev ? 'on' : ''}" data-report-reveal="${escapeHtml(m)}" title="${rev ? '重新隐藏名称' : '单独揭晓真实名称'}">${ico(rev ? 'eye-off' : 'eye', 'ico-12')}</button>
    </div>`;
  };

  const rowsHtml = summary.map((s, idx) => {
    const topTags = Object.entries(s.tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([k, v]) => `<span class="tag-pill ${BAD_TAG_SET.has(k) ? 'bad' : 'good'}">${escapeHtml(k)} ×${v}</span>`).join(' ');
    const pct = Math.round((s.avg / 5) * 100);
    const avgTimeStr = s.avgTime != null ? formatDuration(s.avgTime, s.hasEstTime) : '-';
    const totTimeStr = s.totalTime != null ? formatDuration(s.totalTime, s.hasEstTime) : '-';
    const rankCls = idx < 3 ? `top${idx + 1}` : '';
    const dispVal = state.hideModelNames ? `匿名模型 #${idx + 1}` : s.model;
    return `
      <tr>
        <td data-value="${idx + 1}"><span class="rank-badge ${rankCls}">${idx + 1}</span></td>
        <th scope="row" class="col-model" data-value="${escapeHtml(dispVal)}">${reportDispCell(s.model, idx)}</th>
        <td data-value="${s.resultCount}" class="mono">${s.resultCount} / ${state.prompts.length}</td>
        <td data-value="${s.ratedCount ? s.avg.toFixed(4) : ''}">
          <div class="bar-wrap">
            <b class="mono">${s.ratedCount ? s.avg.toFixed(2) : '-'}</b>
            <span class="ts-mini mono">(${s.ratedCount}题)</span>
            <span class="bar-bg"><span class="bar-fill" style="width:${pct}%"></span></span>
          </div>
        </td>
        <td data-value="${s.humanCnt ? s.humanAvg.toFixed(4) : ''}" class="mono">${s.humanCnt ? s.humanAvg.toFixed(2) : '-'}</td>
        <td data-value="${s.aiCnt ? s.aiAvg.toFixed(4) : ''}" class="mono ai-col-val">${s.aiCnt ? s.aiAvg.toFixed(2) : '-'}</td>
        <td data-value="${s.avgTime != null ? s.avgTime.toFixed(4) : ''}" class="mono">${avgTimeStr}</td>
        <td data-value="${s.totalTime != null ? s.totalTime.toFixed(4) : ''}" class="mono">${totTimeStr}</td>
        <td class="col-tags">${topTags || '<span class="pending-sub">-</span>'}</td>
      </tr>`;
  }).join('');

  const catHeaders = state.categories.map(c =>
    `<th>${escapeHtml(c.replace(/^[零一二三四五六七八九十百千万]+、/, '').slice(0, 8))}</th>`
  ).join('');
  const catRows = summary.map((s, idx) => {
    const cells = state.categories.map(c => {
      const st = s.catStats[c];
      const val = st ? (st.sum / st.cnt) : null;
      const cls = getHeatmapClass(val);
      return `<td><div class="heatmap-cell mono ${cls}">${val != null ? val.toFixed(2) : '-'}</div></td>`;
    }).join('');
    return `<tr><th scope="row">${reportDispCell(s.model, idx)}</th>${cells}</tr>`;
  }).join('');

  body.innerHTML = `
    ${blindBanner}
    ${kpiHtml}
    <div tabindex="0" role="region" aria-labelledby="lbCaption" class="table-wrapper s-scroll">
      <table class="lb-table" id="leaderboardTable">
        <caption id="lbCaption">模型综合得分与耗时总榜（点击表头可原地排序，保留焦点与行状态）</caption>
        <thead>
          <tr>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">排名 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="text"><button type="button" class="sort-btn">模型 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">已有结果 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">综合均分 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">人工均分 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">AI 均分 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">平均耗时 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col" data-type="number"><button type="button" class="sort-btn">总耗时 <span class="sort-indicator" aria-hidden="true"></span></button></th>
            <th scope="col">高频标签</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>

    <div class="heatmap-wrap s-scroll">
      <div class="heatmap-head">
        <span class="heatmap-title">赛道能力分项热力图矩阵</span>
        <div class="heatmap-legend">
          <span class="hm-swatch hm-excellent">≥ 4.5 优</span>
          <span class="hm-swatch hm-good">3.8–4.4 良</span>
          <span class="hm-swatch hm-mid">3.0–3.7 中</span>
          <span class="hm-swatch hm-weak">&lt; 3.0 弱</span>
        </div>
      </div>
      <table class="heatmap-table">
        <thead><tr><th>模型</th>${catHeaders}</tr></thead>
        <tbody>${catRows}</tbody>
      </table>
    </div>
  `;

  const tbl = $('leaderboardTable');
  if (tbl && state.reportSort) {
    applyLeaderboardSort(tbl, state.reportSort.colIdx, state.reportSort.dir, { announce: false });
  }
}

function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function exportMarkdownReport() {
  const { allModels, summary } = computeReportStats(state.reportScoreMode);
  const now = new Date().toLocaleString('zh-CN');
  const lines = [
    '# 大模型“做东西”横评对比报告',
    '',
    `- 生成时间：${now}`,
    `- 题库规模：${state.prompts.length} 题`,
    `- 参评模型：${allModels.join('、') || '无'}`,
    '',
    '## 一、综合排行榜与耗时统计',
    '',
    '| 排名 | 模型 | 已有结果 | 综合均分 | 人工均分 | AI 均分 | 平均耗时 | 总耗时 | 高频标签 |',
    '| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |',
  ];
  summary.forEach((s, i) => {
    const tags = Object.entries(s.tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}(${v})`).join('、') || '-';
    lines.push(
      `| ${i + 1} | **${s.model}** | ${s.resultCount}/${state.prompts.length} | ${s.ratedCount ? s.avg.toFixed(2) : '-'} | ` +
      `${s.humanCnt ? s.humanAvg.toFixed(2) : '-'} | ${s.aiCnt ? s.aiAvg.toFixed(2) : '-'} | ` +
      `${s.avgTime != null ? formatDuration(s.avgTime, s.hasEstTime) : '-'} | ` +
      `${s.totalTime != null ? formatDuration(s.totalTime, s.hasEstTime) : '-'} | ${tags} |`
    );
  });

  lines.push('', '## 二、逐题起止时间、耗时、人工与 AI 评分明细', '');
  state.prompts.forEach(p => {
    const hasAny = allModels.some(m => (state.results[p.id] && state.results[p.id][m]) || getEffectiveRating(getScore(p.id, m), 'hybrid') > 0);
    if (!hasAny) return;
    lines.push(`### #${p.id} ${p.short_title}（${p.category}）`, '');
    lines.push('| 模型 | 产物 | 开始时间 | 完成时间 | 耗时 | 人工评分 | 人工评分时间 | AI 评分 (完/功/美/码) | AI 评分时间 | 简评 |');
    lines.push('| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |');
    allModels.forEach(m => {
      const r = state.results[p.id] && state.results[p.id][m];
      const sc = getScore(p.id, m);
      const ai = sc.ai_score;
      if (!r && !sc.rating && !sc.comment && !ai) return;
      const startStr = (r && r.started_at) ? r.started_at : '-';
      const endStr = (r && (r.finished_at || r.updated_at)) ? (r.finished_at || r.updated_at) : '-';
      const tStr = r && r.elapsed != null ? formatDuration(r.elapsed, r.elapsed_estimated) : '-';
      const hStar = sc.rating ? `★${sc.rating}` : '-';
      const hTs = (sc.rating || sc.comment) && sc.updated_at ? sc.updated_at : '-';
      const jCnt = ai ? (ai.judge_count || 1) : 0;
      const aiStr = ai
        ? `★${ai.rating}${jCnt > 1 ? ` (${jCnt}评${ai.spread ? ',分歧±' + ai.spread : ''})` : ''} [${(ai.dimensions || {}).completeness || '-'}/${(ai.dimensions || {}).functionality || '-'}/${(ai.dimensions || {}).aesthetics || '-'}/${(ai.dimensions || {}).code_quality || '-'}]`
        : '-';
      const aiTs = ai && ai.judged_at ? ai.judged_at : '-';
      const comment = (sc.comment || (ai && ai.comment) || '-').replace(/\|/g, '\\|').replace(/\n/g, ' ');
      lines.push(`| ${m} | ${r ? r.file : '-'} | ${startStr} | ${endStr} | ${tStr} | ${hStar} | ${hTs} | ${aiStr} | ${aiTs} | ${comment} |`);
    });
    lines.push('');
  });

  downloadTextFile(`llm-benchmark-report-${Date.now()}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
  showToast('已导出 Markdown 对比报告');
}

function exportCsvReport() {
  const { allModels } = computeReportStats(state.reportScoreMode);
  const rows = [['题号', '题目', '分类', '模型', '产物', '开始时间', '完成时间', '耗时(s)', '耗时类型', '人工评分', '人工评分时间', 'AI均分', 'AI最新评分时间', '裁判数', '分歧度', 'AI完成度', 'AI功能性', 'AI审美', 'AI代码质量', '各裁判打分与时间明细', '标签', '简评']];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  state.prompts.forEach(p => {
    allModels.forEach(m => {
      const r = state.results[p.id] && state.results[p.id][m];
      const sc = getScore(p.id, m);
      const ai = sc.ai_score || {};
      const aiMap = sc.ai_scores || (sc.ai_score ? { [ai.judge_model || 'AI']: ai } : {});
      const dims = ai.dimensions || {};
      if (!r && !sc.rating && !sc.comment && !sc.ai_score) return;
      const tags = (sc.tags && sc.tags.length) ? sc.tags : (ai.tags || []);
      const perJudge = Object.entries(aiMap)
        .map(([jn, o]) => `${jn}:${o.rating}分(${o.judged_at || '-'}${o.judge_elapsed ? ',' + o.judge_elapsed + 's' : ''})`)
        .join('; ');
      rows.push([
        p.id, p.short_title, p.category, m,
        r ? r.file : '',
        r && r.started_at ? r.started_at : '',
        r && (r.finished_at || r.updated_at) ? (r.finished_at || r.updated_at) : '',
        r && r.elapsed != null ? r.elapsed : '',
        r && r.elapsed != null ? (r.elapsed_estimated ? '估算' : '实测') : '',
        sc.rating || '',
        (sc.rating || sc.comment) && sc.updated_at ? sc.updated_at : '',
        ai.rating || '',
        ai.judged_at || '',
        ai.judge_count || (sc.ai_score ? 1 : ''),
        ai.spread ?? '',
        dims.completeness || '', dims.functionality || '', dims.aesthetics || '', dims.code_quality || '',
        perJudge,
        tags.join(';'),
        sc.comment || ai.comment || '',
      ]);
    });
  });
  const csv = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\n');
  downloadTextFile(`llm-benchmark-report-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('已导出 CSV 报表');
}

function exportJsonReport() {
  const payload = {
    exported_at: new Date().toISOString(),
    models: state.models,
    results: state.results,
    scores: state.scores,
  };
  downloadTextFile(`llm-benchmark-report-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  showToast('已导出 JSON 数据');
}

/* ==================== 16. 统一模块化事件绑定（零内联 onclick） ==================== */
function bindEvents() {
  setupDialogs();

  // 跨标签主题同步
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyThemeMode(e.newValue, { persist: false, silent: true });
    }
  });

  // 左侧栏
  $('searchInput')?.addEventListener('input', renderSidebar);
  $('catSelect')?.addEventListener('change', renderSidebar);
  $('btnClearSbModels')?.addEventListener('click', () => {
    state.sidebarModels.clear();
    state.sidebarModelMode = 'any';
    renderSidebar();
    if (isPopoverOpen($('sbModelPopover'))) renderSidebarModelPopover({ preserveScroll: true });
  });
  $('sbModelActiveStrip')?.addEventListener('click', (e) => {
    const rmBtn = e.target.closest('[data-sbm-remove]');
    if (!rmBtn) return;
    state.sidebarModels.delete(rmBtn.dataset.sbmRemove);
    if (!state.sidebarModels.size) state.sidebarModelMode = 'any';
    renderSidebar();
    if (isPopoverOpen($('sbModelPopover'))) renderSidebarModelPopover({ preserveScroll: true });
  });

  const sbPop = $('sbModelPopover');
  if (sbPop) {
    sbPop.addEventListener('toggle', (e) => {
      if (e.newState === 'open') {
        if (state.hideModelNames) {
          closeSidebarModelPopover();
          return;
        }
        renderSidebarModelPopover();
        setTimeout(() => $('sbModelSearch')?.focus(), 0);
      }
    });
    sbPop.addEventListener('input', (e) => {
      if (e.target.id === 'sbModelSearch') {
        state.sidebarModelSearch = e.target.value;
        renderSidebarModelPopover({ listOnly: true });
      }
    });
    sbPop.addEventListener('change', (e) => {
      const chk = e.target.closest('.sbm-chk');
      if (!chk) return;
      const model = chk.value;
      if (chk.checked) state.sidebarModels.add(model);
      else state.sidebarModels.delete(model);
      const row = chk.closest('.sbm-item');
      if (row) row.classList.toggle('selected', chk.checked);
      syncSidebarModelPopoverMeta();
      renderSidebar();
    });
    sbPop.addEventListener('click', (e) => {
      const sortBtn = e.target.closest('[data-sbm-sort]');
      if (sortBtn) {
        state.sidebarModelSort = sortBtn.dataset.sbmSort === 'name' ? 'name' : 'count';
        renderSidebarModelPopover({ preserveScroll: false });
        return;
      }
      const modeBtn = e.target.closest('[data-sbm-mode]');
      if (modeBtn) {
        const m = modeBtn.dataset.sbmMode;
        state.sidebarModelMode = (m === 'all' || m === 'missing') ? m : 'any';
        syncSidebarModelPopoverMeta();
        renderSidebar();
        return;
      }
      const cliBtn = e.target.closest('[data-sbm-cli]');
      if (cliBtn) {
        state.sidebarModelCliTab = cliBtn.dataset.sbmCli;
        renderSidebarModelPopover({ preserveScroll: false });
        return;
      }
      const onlyBtn = e.target.closest('[data-sbm-only]');
      if (onlyBtn) {
        applySidebarModelFilterOnly(onlyBtn.dataset.sbmOnly);
        return;
      }
      if (e.target.closest('#btnSbmClearAll')) {
        state.sidebarModels.clear();
        state.sidebarModelMode = 'any';
        renderSidebar();
        renderSidebarModelPopover({ preserveScroll: true });
        return;
      }
      if (e.target.closest('#btnSbmUseCurrent')) {
        const valid = new Set(state.models);
        const picked = state.selectedModels.filter(m => valid.has(m));
        if (!picked.length) return;
        state.sidebarModels = new Set(picked);
        state.sidebarModelMode = picked.length > 1 ? 'all' : 'any';
        renderSidebar();
        renderSidebarModelPopover({ preserveScroll: true });
        showToast(`已带入当前对比的 ${picked.length} 个模型`);
      }
    });

    // 不支持原生 Popover API 时的轻量降级
    if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
      $('btnSbModelFilter')?.addEventListener('click', (e) => {
        e.preventDefault();
        if (state.hideModelNames) return;
        if (isPopoverOpen(sbPop)) closeSidebarModelPopover();
        else openSidebarModelPopover();
      });
      $('btnSbmClose')?.addEventListener('click', (e) => { e.preventDefault(); closeSidebarModelPopover(); });
      $('btnSbmDone')?.addEventListener('click', (e) => { e.preventDefault(); closeSidebarModelPopover(); });
      document.addEventListener('click', (e) => {
        if (!isPopoverOpen(sbPop)) return;
        if (sbPop.contains(e.target) || $('btnSbModelFilter')?.contains(e.target)) return;
        closeSidebarModelPopover();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && isPopoverOpen(sbPop)) closeSidebarModelPopover();
      });
    }
  }

  $('sbFilterGroup')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sb-filter]');
    if (!btn) return;
    state.sidebarFilter = btn.dataset.sbFilter;
    renderSidebar();
  });
  $('promptList')?.addEventListener('click', (e) => {
    if (e.target.closest('[data-sb-reset-filters]')) {
      if ($('searchInput')) $('searchInput').value = '';
      if ($('catSelect')) $('catSelect').value = 'all';
      state.sidebarFilter = 'all';
      state.sidebarModels.clear();
      state.sidebarModelMode = 'any';
      state.sidebarModelSearch = '';
      state.sidebarModelCliTab = 'all';
      if ($('sbModelSearch')) $('sbModelSearch').value = '';
      renderSidebar();
      if (isPopoverOpen($('sbModelPopover'))) renderSidebarModelPopover();
      return;
    }
    const item = e.target.closest('.prompt-item');
    if (item && item.dataset.pid) selectPrompt(item.dataset.pid);
  });
  $('promptList')?.addEventListener('toggle', (e) => {
    const listEl = $('promptList');
    if (!listEl || listEl._suppressToggle) return;
    const det = e.target;
    if (!det || det.tagName !== 'DETAILS' || !det.dataset.cat) return;
    if ($('searchInput')?.value.trim() || getActiveSidebarModels().length > 0) return;
    if (det.open) state.collapsedCats.delete(det.dataset.cat);
    else state.collapsedCats.add(det.dataset.cat);
    saveCollapsedCats();
  }, true);

  // 顶部栏
  $('btnToggleSidebar')?.addEventListener('click', () => {
    const sb = $('sidebar');
    if (!sb) return;
    const collapsed = sb.classList.toggle('collapsed');
    if (collapsed) closeSidebarModelPopover();
  });
  $('runLiveBadge')?.addEventListener('click', openRunModal);
  $('judgeLiveBadge')?.addEventListener('click', openJudgeModal);
  $('btnCopyPrompt')?.addEventListener('click', copyCurrentPrompt);
  $('btnOpenPaste')?.addEventListener('click', openPasteModal);
  $('btnOpenJudge')?.addEventListener('click', openJudgeModal);
  $('btnOpenReport')?.addEventListener('click', openReportModal);
  $('btnOpenRun')?.addEventListener('click', openRunModal);
  $('btnRefresh')?.addEventListener('click', async () => { await fetchData(true); showToast('已重新扫描本地目录'); });
  $('btnToggleDrawer')?.addEventListener('click', () => {
    state.drawerOpen = !state.drawerOpen;
    renderDrawer();
    renderModelPills();
  });

  // 次级控制坞 & Popover
  $('btnToggleHideNames')?.addEventListener('click', toggleHideModelNames);
  $('btnShuffleBlind')?.addEventListener('click', reshuffleBlindCurrent);
  $('btnMaxModelsDec')?.addEventListener('click', () => setMaxCompareModels(getMaxCompareModels() - 1));
  $('btnMaxModelsInc')?.addEventListener('click', () => setMaxCompareModels(getMaxCompareModels() + 1));
  $('maxModelsInput')?.addEventListener('change', (e) => setMaxCompareModels(e.target.value));
  $('maxModelsInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      setMaxCompareModels(e.target.value);
      e.target.blur();
    }
  });
  $('colsSeg')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cols]');
    if (btn) setCols(Number(btn.dataset.cols));
  });

  // Popover 内部设置
  $('viewOptionsPopover')?.addEventListener('click', (e) => {
    const tBtn = e.target.closest('[data-theme-mode]');
    if (tBtn) {
      applyThemeMode(tBtn.dataset.themeMode);
    }
  });
  $('chkHideScores')?.addEventListener('change', (e) => toggleHideScores(e.target.checked));
  $('chkShowTimebar')?.addEventListener('change', (e) => toggleHideTimebar(e.target.checked));
  $('heightSlider')?.addEventListener('input', (e) => {
    state.frameHeight = Number(e.target.value);
    if ($('heightVal')) $('heightVal').textContent = `${state.frameHeight}px`;
    document.querySelectorAll('.iframe-box').forEach(b => b.style.setProperty('--frame-h', `${state.frameHeight}px`));
  });
  $('btnReloadAll')?.addEventListener('click', () => {
    state.selectedModels.forEach(reloadOne);
    showToast('已同步重载所有预览窗口');
  });

  // 模型胶囊条事件委托
  $('modelPills')?.addEventListener('click', (e) => {
    if (e.target.closest('#btnOpenModelPicker')) { toggleComparePicker(); return; }
    if (e.target.closest('#btnMoreModelsHint')) { toggleComparePicker(true); return; }
    const eyeBtn = e.target.closest('.pill-eye');
    if (eyeBtn) { e.stopPropagation(); toggleRevealModel(state.currentPromptId, eyeBtn.dataset.revealModel); return; }
    const pinBtn = e.target.closest('.pill-pin');
    if (pinBtn) { e.stopPropagation(); togglePinModel(pinBtn.dataset.pinModel); return; }
    const rmBtn = e.target.closest('.pill-rm');
    if (rmBtn) {
      e.stopPropagation();
      if (state.selectedModels.length > 1) {
        removeModelFromSlots(rmBtn.dataset.rmModel);
        renderModelPills();
        renderArena();
        if (isModelsDrawerActive()) renderDrawer(true);
      }
      return;
    }
    const pill = e.target.closest('.model-pill');
    if (pill && pill.dataset.pillModel) {
      const card = $('card-' + safeDomId(pill.dataset.pillModel));
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  // 主舞台卡片事件委托（绝不重载 iframe 的原地交互）
  const arena = $('arenaContainer');
  if (arena) {
    arena.addEventListener('click', (e) => {
      const emptyBtn = e.target.closest('[data-empty-act]');
      if (emptyBtn) {
        const a = emptyBtn.dataset.emptyAct;
        if (a === 'copy') copyCurrentPrompt();
        else if (a === 'paste') openPasteModal();
        else if (a === 'run') openRunModal();
        return;
      }

      const cardAct = e.target.closest('[data-card-act]');
      if (cardAct) {
        const act = cardAct.dataset.cardAct;
        const m = cardAct.dataset.model;
        const pid = cardAct.dataset.pid || state.currentPromptId;
        if (act === 'adopt-ai' || act === 'clear-ai') {
          // 阻止 <summary> 内部按钮点击意外折叠 <details>
          e.preventDefault();
          e.stopPropagation();
        }
        if (act === 'reload') reloadOne(m);
        else if (act === 'zen') openZenModal(pid, m);
        else if (act === 'source') openSourceModal(m, pid);
        else if (act === 'pin') togglePinModel(m);
        else if (act === 'remove-compare') removeFromCompare(m);
        else if (act === 'delete') deleteResult(m, pid);
        else if (act === 'reveal') toggleRevealModel(pid, m);
        else if (act === 'quick-judge') quickAiJudgeOne(pid, m);
        else if (act === 'adopt-ai') adoptAiScore(pid, m);
        else if (act === 'clear-ai') deleteOneAiScore(pid, m, '');
        else if (act === 'del-ai') deleteOneAiScore(pid, m, cardAct.dataset.judge || '');
        return;
      }

      const starBtn = e.target.closest('.star-btn');
      if (starBtn) {
        if (state.staticMode) return;
        const m = starBtn.dataset.starModel;
        const v = Number(starBtn.dataset.starVal);
        const cur = getScore(state.currentPromptId, m);
        persistScore(state.currentPromptId, m, { ...cur, rating: cur.rating === v ? 0 : v });
        return;
      }

      const qtagBtn = e.target.closest('.qtag');
      if (qtagBtn) {
        if (state.staticMode) return;
        const m = qtagBtn.dataset.qtagModel;
        const tag = qtagBtn.dataset.qtag;
        const cur = getScore(state.currentPromptId, m);
        const tags = new Set(cur.tags || []);
        if (tags.has(tag)) tags.delete(tag);
        else tags.add(tag);
        persistScore(state.currentPromptId, m, { ...cur, tags: [...tags] });
      }
    });

    arena.addEventListener('change', (e) => {
      const altSel = e.target.closest('.alt-file-select');
      if (altSel) switchAltFile(altSel.dataset.altModel, altSel.value);
    });

    arena.addEventListener('focusout', (e) => {
      if (state.staticMode) return;
      const inp = e.target.closest('.comment-input');
      if (!inp) return;
      const m = inp.dataset.commentModel;
      const cur = getScore(state.currentPromptId, m);
      if ((cur.comment || '') !== inp.value.trim()) {
        persistScore(state.currentPromptId, m, { ...cur, comment: inp.value.trim() }, true);
      }
    });

    arena.addEventListener('keydown', (e) => {
      const inp = e.target.closest('.comment-input');
      if (inp && e.key === 'Enter') {
        inp.blur();
      }
    });

    arena.addEventListener('toggle', (e) => {
      const det = e.target;
      if (!det || !det.classList || !det.classList.contains('ai-details')) return;
      const key = det.dataset.aiKey;
      if (!key) return;
      if (det.open) state.openAiDetails.add(key);
      else state.openAiDetails.delete(key);
    }, true);
  }

  // 右侧抽屉 & 模型选择委托
  $('btnCloseDrawer')?.addEventListener('click', () => {
    state.drawerOpen = false;
    renderDrawer();
    renderModelPills();
  });
  $('drawerTablist')?.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (!tab || !tab.dataset.tab) return;
    state.drawerTab = tab.dataset.tab;
    renderDrawer();
    renderModelPills();
  });
  const drawerBody = $('drawerBody');
  if (drawerBody) {
    drawerBody.addEventListener('click', (e) => {
      const actDrawer = e.target.closest('[data-drawer-act]');
      if (actDrawer && actDrawer.dataset.drawerAct === 'copy-prompt') {
        copyCurrentPrompt();
        return;
      }
      const pinBtn = e.target.closest('[data-mp-pin]');
      if (pinBtn) {
        e.stopPropagation();
        togglePinModel(pinBtn.dataset.mpPin);
        return;
      }
      const jumpSlot = e.target.closest('[data-slot-jump]');
      if (jumpSlot) {
        const card = $('card-' + safeDomId(jumpSlot.dataset.slotJump));
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
      const eye = e.target.closest('[data-mp-eye]');
      if (eye) {
        e.stopPropagation();
        toggleRevealModel(state.currentPromptId, eye.dataset.mpEye);
        return;
      }
      const cliBtn = e.target.closest('[data-mp-cli]');
      if (cliBtn) {
        state.pickerCliTab = cliBtn.dataset.mpCli;
        renderDrawer(false);
        return;
      }
      const actBtn = e.target.closest('[data-mp-act]');
      if (actBtn) {
        const act = actBtn.dataset.mpAct;
        const maxN = getMaxCompareModels();
        const pid = state.currentPromptId;
        const allModels = drawerBody._allModels || Object.keys(getPromptResults(pid));
        const filteredMetas = drawerBody._filteredMetas || [];
        const pool = filteredMetas.length ? filteredMetas : allModels.map(m => ({ ...parseResultModelMeta(m), item: getPromptResults(pid)[m], score: getScore(pid, m) }));
        if (act === 'unpinAll') unpinAllModels();
        else if (act === 'firstN' || act === 'topVisN') {
          const names = (act === 'firstN' ? allModels : pool.map(x => x.name)).slice(0, maxN);
          applyCompareSelection(names, `已切换至前 ${names.length} 个模型`);
        } else if (act === 'first') {
          const pinnedActive = getPinnedActiveModels();
          if (pinnedActive.length > 0) applyCompareSelection(pinnedActive, `已保留固定模型（共 ${pinnedActive.length} 个）`);
          else applyCompareSelection([state.selectedModels[0] || allModels[0]], '已仅保留 1 个模型');
        } else if (act === 'rand2' || act === 'randN') {
          const k = act === 'rand2' ? 2 : maxN;
          const picked = shuffleArray(allModels).slice(0, Math.min(k, allModels.length));
          applyCompareSelection(picked, `已随机抽取 ${picked.length} 个匿名模型`);
        } else if (act === 'topN') {
          const picked = [...pool]
            .sort((a, b) => getEffectiveRating(b.score, 'hybrid') - getEffectiveRating(a.score, 'hybrid'))
            .slice(0, maxN).map(x => x.name);
          applyCompareSelection(picked, `已选中评分最高前 ${picked.length} 个模型`);
        } else if (act === 'fastN') {
          const picked = [...pool]
            .sort((a, b) => (a.item && a.item.elapsed != null ? Number(a.item.elapsed) : 1e9) - (b.item && b.item.elapsed != null ? Number(b.item.elapsed) : 1e9))
            .slice(0, maxN).map(x => x.name);
          applyCompareSelection(picked, `已选中速度最快前 ${picked.length} 个模型`);
        } else if (act === 'topEffort') {
          const effRank = ef => {
            const idx = EFFORT_DISPLAY_ORDER.indexOf((ef || '').toLowerCase());
            return idx === -1 ? -1 : idx;
          };
          const bestByFamily = new Map();
          pool.forEach(mt => {
            const gk = `${mt.cli}::${mt.baseModel.toLowerCase()}`;
            const cur = bestByFamily.get(gk);
            if (!cur || effRank(mt.effort) >= effRank(cur.effort)) bestByFamily.set(gk, mt);
          });
          const picked = [...bestByFamily.values()].map(x => x.name).slice(0, maxN);
          applyCompareSelection(picked, `已选中每模型最高档（最多 ${maxN} 个）`);
        }
        return;
      }
      const gToggle = e.target.closest('[data-mp-gtoggle]');
      if (gToggle) {
        togglePickerGroup(gToggle.dataset.mpGtoggle, drawerBody._filteredMetas || []);
        return;
      }
      const mEl = e.target.closest('[data-mp-model]');
      if (mEl) {
        const m = mEl.dataset.mpModel;
        if (state.selectedModels.includes(m)) {
          if (state.pinnedModels.has(m)) {
            const card = $('card-' + safeDomId(m));
            if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            showToast('该模型已固定（Pin），请先取消固定');
            return;
          }
          if (state.selectedModels.length > 1) removeModelFromSlots(m);
          else { showToast('至少保留 1 个对比模型'); return; }
        } else {
          const res = addOrReplaceCompareModel(m);
          if (!res.changed) return;
        }
        renderModelPills();
        renderArena();
        renderDrawer(true);
      }
    });
    drawerBody.addEventListener('change', (e) => {
      if (e.target.id === 'mpSortSelect') {
        state.pickerSort = e.target.value;
        renderDrawer(false);
        return;
      }
      const gChk = e.target.closest('.mp-group-chk');
      if (gChk) togglePickerGroup(gChk.dataset.mpGkey, drawerBody._filteredMetas || []);
    });
    drawerBody.addEventListener('input', (e) => {
      if (e.target.id === 'mpSearchInput') {
        state.pickerSearch = e.target.value;
        const pos = e.target.selectionStart;
        renderDrawer(false);
        const nextInp = $('mpSearchInput');
        if (nextInp) {
          nextInp.focus();
          if (pos != null) nextInp.setSelectionRange(pos, pos);
        }
      }
    });
    drawerBody.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.effort-chip[data-mp-model]')) {
        e.preventDefault();
        e.target.click();
      }
    });
  }

  // 粘贴弹窗
  $('btnPastePreview')?.addEventListener('click', runPastePreview);
  $('btnClearPaste')?.addEventListener('click', () => {
    if ($('pasteCodeArea')) $('pasteCodeArea').value = '';
    runPastePreview();
  });
  $('btnPasteSave')?.addEventListener('click', savePastedResult);
  $('pasteCodeArea')?.addEventListener('paste', () => setTimeout(runPastePreview, 50));

  // 源码弹窗
  $('btnCopySource')?.addEventListener('click', () => copyText($('sourceEditor')?.value || '', '源码已复制'));
  $('btnSaveEditedSource')?.addEventListener('click', saveEditedSource);

  // 单卡全屏专注弹窗
  $('zenReload')?.addEventListener('click', () => {
    const zf = $('zenFrame');
    if (!zf || !state.zenTarget) return;
    const url = state.zenTarget.previewUrl;
    const sep = url.includes('?') ? '&' : '?';
    zf.src = url + sep + '_t=' + Date.now();
    showToast('已重载全屏预览');
  });

  // 批跑弹窗固定按钮
  $('btnStartRun')?.addEventListener('click', startBatchRun);
  $('btnRefreshInRun')?.addEventListener('click', async () => {
    await fetchData(true);
    if (isDialogOpen('runModal')) renderRunModalBody();
    showToast(`已刷新（共 ${state.cliPresets.length} 个 CLI 预设）`);
  });
  $('btnCopyRunCli')?.addEventListener('click', () => copyText(buildGeneratedCliCommand(), '已复制终端批跑命令'));
  $('btnCancelRun')?.addEventListener('click', async () => {
    await fetch('/api/run-cancel', { method: 'POST' });
    showToast('已请求停止队列');
  });

  // 批跑弹窗动态内容委托
  const runBody = $('runModalBody');
  if (runBody) {
    runBody.addEventListener('click', (e) => {
      const modeBtn = e.target.closest('[data-run-mode]');
      if (modeBtn) { switchRunMode(modeBtn.dataset.runMode); return; }

      const btab = e.target.closest('[data-run-btab]');
      if (btab) {
        state.runBottomTab = btab.dataset.runBtab === 'logs' ? 'logs' : 'queue';
        saveRunPrefs();
        syncBottomTabs('run', state.runBottomTab);
        return;
      }

      const qBtn = e.target.closest('#runPendingBox [data-qact]');
      if (qBtn && !qBtn.disabled) {
        handleRunQueueAction(qBtn.dataset.qact, qBtn.dataset.key || '', qBtn.dataset.lane || '');
        return;
      }

      const cliTab = e.target.closest('[data-clitab]');
      if (cliTab) {
        state.runCliTab = cliTab.dataset.clitab;
        saveRunPrefs();
        renderCliFamilyTabs();
        renderRunQuickBar();
        renderRunCliMatrix(false);
        return;
      }

      const sfBtn = e.target.closest('[data-sfilter]');
      if (sfBtn) {
        state.runStatusFilter = sfBtn.dataset.sfilter;
        $('runStatusFilterBox')?.querySelectorAll('[data-sfilter]').forEach(b => b.classList.toggle('active', b === sfBtn));
        renderRunQuickBar();
        renderRunCliMatrix(false);
        return;
      }

      const effBtn = e.target.closest('[data-qeff]');
      if (effBtn) {
        const eff = effBtn.dataset.qeff;
        const group = getFilteredCliPresets().filter(pr => (pr.effort || '').toLowerCase() === eff);
        const allSel = group.length > 0 && group.every(pr => state.runSelectedCliModels.has(pr.name));
        group.forEach(pr => {
          if (allSel) state.runSelectedCliModels.delete(pr.name);
          else state.runSelectedCliModels.add(pr.name);
        });
        refreshRunSelectionViews(true);
        return;
      }

      const batchBtn = e.target.closest('[data-qbatch]');
      if (batchBtn && !batchBtn.disabled) {
        const act = batchBtn.dataset.qbatch;
        const filtered = getFilteredCliPresets();
        if (act === 'topEffort' || act === 'minEffort') {
          const targets = buildCliModelGroups(filtered).map(g =>
            act === 'topEffort' ? g.presets[g.presets.length - 1] : g.presets[0]
          ).filter(Boolean);
          const allSel = targets.length > 0 && targets.every(pr => state.runSelectedCliModels.has(pr.name));
          targets.forEach(pr => {
            if (allSel) state.runSelectedCliModels.delete(pr.name);
            else state.runSelectedCliModels.add(pr.name);
          });
        } else if (act === 'all') {
          const allSel = filtered.length > 0 && filtered.every(pr => state.runSelectedCliModels.has(pr.name));
          filtered.forEach(pr => {
            if (allSel) state.runSelectedCliModels.delete(pr.name);
            else state.runSelectedCliModels.add(pr.name);
          });
        } else if (act === 'inc') {
          filtered.filter(pr => pr.incomplete_count > 0).forEach(pr => state.runSelectedCliModels.add(pr.name));
        } else if (act === 'clear') {
          state.runSelectedCliModels.clear();
        }
        refreshRunSelectionViews(true);
        return;
      }

      const presetChip = e.target.closest('#runMatrixList [data-preset]');
      if (presetChip) { toggleCliPresetSelection(presetChip.dataset.preset); return; }

      const toggleG = e.target.closest('#runMatrixList [data-toggle-gkey]');
      if (toggleG) { toggleCliGroupSelection(toggleG.dataset.toggleGkey); return; }

      if (e.target.id === 'btnClearSelStrip') {
        if (state.runMode === 'cli') state.runSelectedCliModels.clear();
        else { state.runSelectedApiModels.clear(); state.runApiSelectionTouched = true; }
        refreshRunSelectionViews(true);
        return;
      }

      if (e.target.closest('#btnSaveRunCombo')) {
        const models = getRunSelectedModelsOrdered();
        if (!models.length) return;
        const defaultName = `${state.runCliTab === 'all' ? '常用' : state.runCliTab}组合(${models.length})`;
        const name = (prompt('为当前勾选的模型组合命名：', defaultName) || '').trim();
        if (!name) return;
        const existing = state.runSavedCombos.findIndex(c => c.name === name);
        if (existing >= 0) state.runSavedCombos[existing] = { name, models };
        else state.runSavedCombos.push({ name, models });
        saveRunCombos();
        renderRunSelectedStrip();
        showToast(`已收藏组合「${name}」`);
        return;
      }

      const delCombo = e.target.closest('[data-del-combo]');
      if (delCombo) {
        e.stopPropagation();
        const removed = state.runSavedCombos.splice(Number(delCombo.dataset.delCombo), 1)[0];
        saveRunCombos();
        renderRunSelectedStrip();
        if (removed) showToast(`已删除组合「${removed.name}」`);
        return;
      }

      const loadCombo = e.target.closest('[data-load-combo]');
      if (loadCombo) {
        const c = state.runSavedCombos[Number(loadCombo.dataset.loadCombo)];
        if (!c) return;
        const valid = new Set(state.cliPresets.map(p => p.name));
        state.runSelectedCliModels = new Set((c.models || []).filter(m => valid.has(m)));
        refreshRunSelectionViews(true);
        showToast(`已加载组合「${c.name}」(${state.runSelectedCliModels.size} 个模型)`);
        return;
      }

      const rmChip = e.target.closest('[data-unselect]');
      if (rmChip) {
        if (state.runMode === 'cli') state.runSelectedCliModels.delete(rmChip.dataset.unselect);
        else { state.runSelectedApiModels.delete(rmChip.dataset.unselect); state.runApiSelectionTouched = true; }
        refreshRunSelectionViews(true);
        return;
      }

      const scopeBtn = e.target.closest('#runScopePills [data-scope]');
      if (scopeBtn && !scopeBtn.disabled) {
        state.runScope = scopeBtn.dataset.scope;
        $('runScopePills')?.querySelectorAll('[data-scope]').forEach(b => b.classList.toggle('active', b === scopeBtn));
        const cEl = $('runCustomIds');
        if (cEl) {
          cEl.hidden = state.runScope !== 'custom';
          if (state.runScope === 'custom') cEl.focus();
        }
        saveRunPrefs();
        state.runLastPendingSig = '';
        updateRunPendingDom();
        return;
      }

      const stopLane = e.target.closest('#runLanesBox [data-stop-lane]');
      if (stopLane) {
        e.stopPropagation();
        if (!stopLane.disabled) stopRunLane(stopLane.dataset.stopLane);
        return;
      }

      const laneCard = e.target.closest('#runLanesBox [data-lane-name]');
      if (laneCard) {
        const ln = laneCard.dataset.laneName;
        state.runQueueFilter = (state.runQueueFilter === ln) ? 'all' : ln;
        state.runLastPendingSig = '';
        updateRunProgressDom();
        return;
      }

      const logF = e.target.closest('#runLogFilterBox [data-logf]');
      if (logF) {
        state.runLogFilter = logF.dataset.logf;
        $('runLogFilterBox')?.querySelectorAll('[data-logf]').forEach(b => b.classList.toggle('active', b === logF));
        renderRunLogsDom();
        return;
      }

      if (e.target.closest('#btnCopyRunLogs')) {
        const text = (state.runState.logs || []).map(l => `[${l.time}] ${l.message}`).join('\n');
        if (!text) showToast('当前尚无运行日志');
        else copyText(text, '运行日志已复制');
      }
    });

    runBody.addEventListener('input', (e) => {
      if (e.target.id === 'runModelSearch') {
        state.runSearch = e.target.value;
        renderRunQuickBar();
        renderRunCliMatrix(false);
        return;
      }
      if (e.target.id === 'runCustomIds' || e.target.id === 'runCliInstruction') {
        syncRunDraftFromDom();
        state.runLastPendingSig = '';
        updateRunPendingDom();
      }
    });

    runBody.addEventListener('change', (e) => {
      const grpChk = e.target.closest('.matrix-row-chk');
      if (grpChk) { toggleCliGroupSelection(grpChk.dataset.gkey); return; }

      const apiChk = e.target.closest('.run-api-chk');
      if (apiChk) {
        state.runApiSelectionTouched = true;
        if (apiChk.checked) state.runSelectedApiModels.add(apiChk.value);
        else state.runSelectedApiModels.delete(apiChk.value);
        refreshRunSelectionViews(true);
        return;
      }

      if (['runOverwrite', 'runRetryIncomplete', 'runParallelModels', 'runConcurrency'].includes(e.target.id)) {
        syncRunDraftFromDom();
        state.runLastPendingSig = '';
        updateRunPendingDom();
      }
    });
  }

  // AI 评审弹窗固定按钮
  $('btnStartJudge')?.addEventListener('click', startBatchJudgeFromModal);
  $('btnCancelJudge')?.addEventListener('click', async () => {
    await fetch('/api/judge-cancel', { method: 'POST' });
    showToast('已请求停止 AI 打分');
  });

  // AI 评审弹窗动态内容委托
  const judgeBody = $('judgeModalBody');
  if (judgeBody) {
    judgeBody.addEventListener('click', (e) => {
      const btab = e.target.closest('[data-judge-btab]');
      if (btab) {
        state.judgeBottomTab = btab.dataset.judgeBtab === 'logs' ? 'logs' : 'queue';
        saveJudgePrefsFromDom();
        syncBottomTabs('judge', state.judgeBottomTab);
        return;
      }

      const qBtn = e.target.closest('#judgePendingBox [data-qact]');
      if (qBtn && !qBtn.disabled) {
        handleJudgeQueueAction(qBtn.dataset.qact, qBtn.dataset.key || '', qBtn.dataset.lane || '');
        return;
      }

      const jtab = e.target.closest('[data-jtab]');
      if (jtab) {
        state.judgeCliTab = jtab.dataset.jtab;
        renderJudgeTabsAndMatrix(false);
        return;
      }

      const jsf = e.target.closest('[data-jsfilter]');
      if (jsf) {
        state.judgeStatusFilter = jsf.dataset.jsfilter;
        $('judgeStatusFilterBox')?.querySelectorAll('[data-jsfilter]').forEach(b => b.classList.toggle('active', b === jsf));
        renderJudgeTabsAndMatrix(false);
        return;
      }

      const effBtn = e.target.closest('[data-jqeff]');
      if (effBtn) {
        const eff = effBtn.dataset.jqeff;
        const grp = getFilteredJudgeCliPresets().filter(pr => (pr.effort || '').toLowerCase() === eff);
        const allSel = grp.length > 0 && grp.every(pr => isJudgeSelected('cli', pr.name));
        grp.forEach(pr => {
          const idx = state.selectedJudges.findIndex(j => j.mode === 'cli' && j.model === pr.name);
          if (allSel && idx >= 0) state.selectedJudges.splice(idx, 1);
          else if (!allSel && idx === -1) state.selectedJudges.push({ mode: 'cli', model: pr.name });
        });
        saveJudgePrefsFromDom();
        refreshJudgeSelectionViews(true);
        return;
      }

      const actBtn = e.target.closest('[data-jqact]');
      if (actBtn && !actBtn.disabled) {
        const act = actBtn.dataset.jqact;
        if (act === 'clear') state.selectedJudges = [];
        else if (act === 'topEffort') {
          buildCliModelGroups(getFilteredJudgeCliPresets()).forEach(g => {
            const top = g.presets[g.presets.length - 1];
            if (top && !isJudgeSelected('cli', top.name)) state.selectedJudges.push({ mode: 'cli', model: top.name });
          });
        }
        saveJudgePrefsFromDom();
        refreshJudgeSelectionViews(true);
        return;
      }

      const jItem = e.target.closest('#judgeMatrixList [data-jmodel]');
      if (jItem) {
        toggleJudgeSelection(jItem.dataset.jmode, jItem.dataset.jmodel);
        return;
      }

      const gTog = e.target.closest('#judgeMatrixList [data-jgtoggle]');
      if (gTog) { toggleJudgeCliGroup(gTog.dataset.jgtoggle); return; }

      if (e.target.id === 'btnClearJudgeSel') {
        state.selectedJudges = [];
        saveJudgePrefsFromDom();
        refreshJudgeSelectionViews(true);
        return;
      }

      const rmJ = e.target.closest('[data-junselect-model]');
      if (rmJ) { toggleJudgeSelection(rmJ.dataset.junselectMode, rmJ.dataset.junselectModel); return; }

      const stopLane = e.target.closest('#judgeLanesBox [data-stop-lane]');
      if (stopLane) {
        e.stopPropagation();
        if (!stopLane.disabled) stopJudgeLane(stopLane.dataset.stopLane);
        return;
      }

      const laneCard = e.target.closest('#judgeLanesBox [data-lane-name]');
      if (laneCard) {
        const ln = laneCard.dataset.laneName;
        state.judgeQueueFilter = (state.judgeQueueFilter === ln) ? 'all' : ln;
        state.judgeLastPendingSig = '';
        updateJudgeProgressDom();
      }
    });

    judgeBody.addEventListener('input', (e) => {
      if (e.target.id === 'judgeModelSearch') {
        state.judgeSearch = e.target.value;
        renderJudgeTabsAndMatrix(false);
      }
    });

    judgeBody.addEventListener('change', (e) => {
      const grpChk = e.target.closest('.judge-group-chk');
      if (grpChk) { toggleJudgeCliGroup(grpChk.dataset.jgkey); return; }

      if (['judgeSkipSelf', 'judgeScopeSelect', 'judgeOverwrite'].includes(e.target.id)) {
        saveJudgePrefsFromDom();
        if ($('judgeScopeSelect')) state.judgeScope = $('judgeScopeSelect').value;
        state.judgeLastPendingSig = '';
        updateJudgePendingDom();
      }
    });
  }

  // 排行榜弹窗
  $('reportModeSeg')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rmode]');
    if (!btn) return;
    state.reportScoreMode = btn.dataset.rmode;
    renderReportModalBody();
  });
  $('btnExportMd')?.addEventListener('click', exportMarkdownReport);
  $('btnExportCsv')?.addEventListener('click', exportCsvReport);
  $('btnExportJson')?.addEventListener('click', exportJsonReport);

  $('reportBody')?.addEventListener('click', (e) => {
    const revealAllBtn = e.target.closest('[data-report-act="reveal-all"]');
    if (revealAllBtn) { toggleHideModelNames(); return; }

    const revealOne = e.target.closest('[data-report-reveal]');
    if (revealOne) { toggleRevealReportModel(revealOne.dataset.reportReveal); return; }

    const sortBtn = e.target.closest('#leaderboardTable button.sort-btn');
    if (sortBtn) {
      const th = sortBtn.closest('th');
      const table = $('leaderboardTable');
      if (!th || !table) return;
      const dir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
      applyLeaderboardSort(table, th.cellIndex, dir, { announce: true });
    }
  });

  // 全局快捷键（Esc 交给原生 <dialog> 与 [popover] 处理）
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.metaKey
      && !['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement || {}).tagName)) {
      const searchEl = isPopoverOpen($('sbModelPopover'))
        ? $('sbModelSearch')
        : (isDialogOpen('runModal')
          ? $('runModelSearch')
          : (isDialogOpen('judgeModal') ? $('judgeModelSearch') : (isModelsDrawerActive() ? $('mpSearchInput') : $('searchInput'))));
      if (searchEl) {
        e.preventDefault();
        searchEl.focus();
        if (typeof searchEl.select === 'function') searchEl.select();
      }
    } else if (e.altKey && (e.key === 'm' || e.key === 'M')) {
      e.preventDefault();
      toggleComparePicker();
    } else if (e.altKey && (e.key === 'b' || e.key === 'B')) {
      e.preventDefault();
      toggleHideModelNames();
    } else if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      toggleHideScores();
    } else if (e.altKey && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      toggleHideTimebar();
    } else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const filteredNav = getFilteredSidebarPrompts();
      const navList = filteredNav.length ? filteredNav : state.prompts;
      if (!navList.length) return;
      const idx = navList.findIndex(p => p.id === state.currentPromptId);
      const next = idx === -1
        ? 0
        : (e.key === 'ArrowDown' ? Math.min(navList.length - 1, idx + 1) : Math.max(0, idx - 1));
      selectPrompt(navList[next].id);
    }
  });
}

/* ==================== 17. 初始化 ==================== */
bindEvents();
applyThemeMode(state.colorScheme, { persist: false, silent: true });
updateBlindToggleUi();
updateMaxCompareUi();
setCols(state.cols);
fetchData(false);
