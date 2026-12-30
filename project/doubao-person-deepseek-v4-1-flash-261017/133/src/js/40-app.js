/* ---------- Application orchestration (phase 1: state, filters, KPI) ---------- */
let PRESETS = null;
let state = null;
const ui = {
  openPopover: null,
  dimField: null,
  dimQuery: '',
  lastRenderMs: 0,
  chartObservers: [],
  activeModal: null,
  csv: { parsed: null, cols: null, filename: '' },
  addCard: { span: 1, h: 1 },
  pivot: { tab: 'pivot', rowDim: null, colDim: null, metric: null },
  presentation: { active: false, index: 0, clone: null, notes: [], noteSeq: 1, noteColors: 0 },
  drag: null
};

function restoreTheme() {
  let saved = 'light';
  try { saved = localStorage.getItem(STORAGE_THEME_KEY) || 'light'; } catch (e) { /* storage unavailable on file:// in some browsers */ }
  applyTheme(saved === 'dark' ? 'dark' : 'light', false);
}
function applyTheme(theme, rerender = true) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  const btn = $('#themeToggle');
  if (btn) {
    btn.setAttribute('aria-label', theme === 'dark' ? '切换到亮色专业版' : '切换到暗色大屏版');
    btn.setAttribute('title', theme === 'dark' ? '切换到亮色专业版' : '切换到暗色大屏版');
  }
  try { localStorage.setItem(STORAGE_THEME_KEY, theme); } catch (e) { /* ignore */ }
  if (rerender) renderAll();
}
function toggleTheme() { applyTheme(state.theme === 'dark' ? 'light' : 'dark'); }

function defaultFilterState(data, preset) {
  const range = computePresetRange(data, preset || 'last12');
  return { preset: preset || 'last12', start: range.start, end: range.end, dims: {}, search: '', cross: null };
}
function activateDataset(data, opts = {}) {
  closePopovers();
  if (ui.presentation.active) exitPresentation();
  ui.presentation.notes = [];
  ui.presentation.index = 0;
  ui.presentation.noteSeq = 1;
  ui.presentation.noteColors = 0;
  ui.drag = null;
  if (ui.activeModal) closeActiveModal();
  document.body.classList.remove('presenting', 'modal-open');
  state.data = data;
  state.themeId = data.id;
  const defaultPreset = opts.preset || (data.source === 'csv' ? 'all' : 'last12');
  state.defaultPreset = defaultPreset;
  state.filters = defaultFilterState(data, defaultPreset);
  state.cards = defaultCards(data);
  state.cardSeq = 6;
  state.editMode = false;
  renderAll();
}
function initState() {
  PRESETS = buildPresetDatasets();
  PRESET_IDS.forEach((id) => finalizeDataset(PRESETS[id]));
  state = {
    theme: 'light',
    themeId: 'ecommerce', data: null, defaultPreset: 'last12',
    filters: defaultFilterState(PRESETS.ecommerce, 'last12'),
    cards: defaultCards(PRESETS.ecommerce), cardSeq: 6, editMode: false,
    lastLatency: null
  };
  restoreTheme();
  activateDataset(PRESETS.ecommerce, { preset: 'last12' });
}

function filterDimFields(data) {
  if (data.filterDims && data.filterDims.length) return data.filterDims.map((k) => getField(data, k));
  return unique([data.insightDim, data.rankDim, data.donutDim]).filter(Boolean).map((k) => getField(data, k));
}
function hasActiveFilters() {
  const f = state.filters;
  return !!(f.cross || normalizeSearch(f.search) || Object.values(f.dims).some((v) => v && v.length) || f.preset !== state.defaultPreset);
}
function setTimePreset(preset) {
  const range = computePresetRange(state.data, preset);
  if (!range) return;
  state.filters.preset = preset;
  state.filters.start = range.start;
  state.filters.end = range.end;
  state.filters.cross = null;
  closePopovers();
  renderAll();
}
function resetFilters(silent = false) {
  state.filters = defaultFilterState(state.data, state.defaultPreset);
  closePopovers();
  renderAll();
  if (!silent) showToast('已恢复默认筛选视图', 'reset');
}

function renderAll() {
  if (!state || !state.data) return;
  hideTooltip();
  document.body.classList.toggle('editing', !!state.editMode);
  const t0 = performance.now();
  const ctx = buildContext();
  renderHeader();
  renderFilterBar(ctx);
  renderHero(ctx);
  renderKpiGrid(ctx);
  renderBoard(ctx);
  ui.lastRenderMs = performance.now() - t0;
  state.lastLatency = ui.lastRenderMs;
  const lat = $('#latencyText');
  if (lat) lat.textContent = `${state.filters.cross ? '钻取联动' : '实时联动'} ${ui.lastRenderMs.toFixed(1)} ms`;
}

/* ---------- Header / filter bar / hero ---------- */
function renderHeader() {
  $$('.dataset-tab').forEach((tab) => {
    const active = state.data.source !== 'csv' && tab.dataset.dataset === state.themeId;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  const editBtn = $('#editToggleBtn');
  if (editBtn) {
    editBtn.classList.toggle('is-active', state.editMode);
    editBtn.setAttribute('aria-pressed', state.editMode ? 'true' : 'false');
    const span = editBtn.querySelector('span');
    if (span) span.textContent = state.editMode ? '完成编辑' : '编辑看板';
  }
  const presentBtn = $('#presentBtn');
  if (presentBtn) presentBtn.disabled = !state.cards.length || state.editMode;
  document.title = `${state.data.name} · DataDeck BI`;
}

function renderFilterBar(ctx) {
  const data = state.data, f = state.filters;
  const timeLabel = f.preset === 'custom'
    ? `${f.start.slice(5)} 至 ${f.end.slice(5)}`
    : presetLabel(f.preset);
  const timeBtn = $('#timeBtn');
  $('#timeBtnLabel').textContent = timeLabel;
  timeBtn.title = `${dateLongCN(f.start)} 至 ${dateLongCN(f.end)}`;
  timeBtn.classList.toggle('has-value', f.preset !== state.defaultPreset);
  timeBtn.setAttribute('aria-expanded', ui.openPopover === 'time' ? 'true' : 'false');

  const dimsEl = $('#dimFilterPills');
  dimsEl.innerHTML = filterDimFields(data).map((field) => {
    const vals = f.dims[field.key] || [];
    const active = vals.length > 0;
    const valueText = active ? (vals.length === 1 ? vals[0] : `已选 ${vals.length} 项`) : '全部';
    return `<button class="filter-pill${active ? ' has-value' : ''}" type="button" data-dim-pill="${esc(field.key)}" aria-haspopup="dialog" aria-expanded="${ui.openPopover === 'dim' && ui.dimField === field.key ? 'true' : 'false'}" title="多选筛选：${esc(field.label)}">
      <span class="pill-label">${esc(field.label)}</span><strong>${esc(valueText)}</strong>
      <svg class="ico pill-caret" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>`;
  }).join('');

  const searchInput = $('#searchInput');
  if (searchInput.value !== f.search) searchInput.value = f.search;
  const dimHints = filterDimFields(data).slice(0, 3).map((d) => d.label).join('、');
  searchInput.placeholder = `搜索${dimHints}…`;
  $('#searchClearBtn').hidden = !f.search;
  $('#clearFiltersBtn').hidden = !hasActiveFilters();

  renderChipRail();
}

function renderChipRail() {
  const data = state.data, f = state.filters;
  const entries = [];
  if (f.cross) entries.push({ kind: 'cross', key: 'cross', label: `钻取 · ${f.cross.label}` });
  Object.entries(f.dims || {}).forEach(([field, vals]) => {
    if (!vals || !vals.length) return;
    const label = dimLabelOf(data, field);
    const text = vals.length <= 2 ? vals.join('、') : `${vals[0]} 等 ${vals.length} 项`;
    entries.push({ kind: 'dim', key: `dim:${field}`, field, label: `${label}：${text}` });
  });
  if (normalizeSearch(f.search)) entries.push({ kind: 'search', key: 'search', label: `关键词：“${f.search.trim()}”` });
  if (f.preset !== state.defaultPreset) {
    const tl = f.preset === 'custom' ? `${f.start} 至 ${f.end}` : presetLabel(f.preset);
    entries.push({ kind: 'time', key: 'time', label: `时间：${tl}` });
  }
  const rail = $('#chipRail');
  if (!entries.length) { rail.innerHTML = ''; return; }
  rail.innerHTML = `<span class="chip-label">当前筛选</span>` + entries.map((e) => `
    <span class="filter-chip ${e.kind === 'cross' ? 'cross' : ''}" data-chip-kind="${e.kind}" data-chip-key="${esc(e.key)}">
      ${e.kind === 'cross' ? '<i class="chip-dot"></i>' : ''}
      <span class="chip-text">${esc(e.label)}</span>
      <button class="chip-x" type="button" data-chip-remove="${esc(e.key)}" aria-label="移除筛选：${esc(e.label)}">
        <svg class="ico" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </span>`).join('');
}

function renderHero(ctx) {
  const data = state.data, f = state.filters;
  $('#heroEyebrow').textContent = data.eyebrow || 'CUSTOM DATASET · LIVE';
  $('#heroTitle').textContent = data.name;
  $('#heroDesc').textContent = data.description || '';
  const dims = dimensionFields(data).length;
  const metrics = (data.metricCatalog || []).length;
  const freqLabel = data.frequency === 'day' ? '日粒度' : data.frequency === 'month' ? '月度粒度' : '季度粒度';
  $('#heroMeta').innerHTML = `
    <span class="meta-item"><b>${data.rows.length.toLocaleString('en-US')}</b> 条明细</span><i class="meta-sep"></i>
    <span class="meta-item"><b>${dims}</b> 个维度 · <b>${metrics}</b> 个可聚合指标</span><i class="meta-sep"></i>
    <span class="meta-item">${freqLabel}</span><i class="meta-sep"></i>
    <span class="meta-item">数据截至 <b>${dateLongCN(data.maxDate)}</b></span>`;
  const fmtD = (d) => `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}`;
  $('#scopeRange').textContent = f.start === f.end ? dateLongCN(f.start) : `${fmtD(f.start)} — ${fmtD(f.end)}`;
  $('#scopeRows').textContent = ctx.filteredRows.length.toLocaleString('en-US');
  $('#scopeTotal').textContent = data.rows.length.toLocaleString('en-US');
  $('#footnoteMeta').textContent = `${data.source === 'csv' ? 'CSV 实时接入' : '确定性种子数据'} · ${data.sampleLabel || freqLabel}`;
}

/* ---------- KPI cards ---------- */
function sparklineSvg(values, format, currency) {
  const W = 106, H = 38, padX = 3, padTop = 5, padBottom = 4;
  if (!values || !values.length) return '';
  let min = Math.min(...values), max = Math.max(...values);
  if (min === max) { min -= 1; max += 1; }
  const n = values.length;
  const pts = values.map((v, i) => ({
    x: padX + (n === 1 ? (W - padX * 2) / 2 : (i / (n - 1)) * (W - padX * 2)),
    y: padTop + (1 - (v - min) / (max - min)) * (H - padTop - padBottom)
  }));
  const line = smoothPath(pts, 0.85);
  const area = `${line} L${pts[pts.length - 1].x.toFixed(2)},${H - 1} L${pts[0].x.toFixed(2)},${H - 1} Z`;
  const last = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path d="${area}" fill="var(--kpi-accent)" opacity=".12"></path>
    <path d="${line}" fill="none" stroke="var(--kpi-accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>
    <circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="2.6" fill="var(--kpi-accent)" stroke="var(--surface)" stroke-width="1.5"></circle>
  </svg>`;
}
function renderKpiGrid(ctx) {
  const cards = computeKpiCards(ctx);
  const grid = $('#kpiGrid');
  grid.innerHTML = cards.map((c, i) => {
    const def = c.def;
    const accent = `var(--series-${(i % 7) + 1})`;
    let deltaHtml = '<span class="kpi-delta flat" title="上一周期无同口径数据">—</span>';
    if (c.delta) {
      const dir = c.delta.direction;
      const arrow = dir === 'down'
        ? '<svg class="ico" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6.5 13.5 12 19l5.5-5.5"/></svg>'
        : dir === 'up'
          ? '<svg class="ico" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/></svg>'
          : '';
      const priorDisplay = fmtValue(c.priorValue, c.meta, { compact: true, currency: def.currency || state.data.currency });
      deltaHtml = `<span class="kpi-delta ${dir}" data-delta-dir="${dir}" title="上期值 ${esc(priorDisplay)}">${arrow}<span>${esc(c.delta.text)}</span></span>`;
    }
    return `<article class="kpi-card${ctx.filteredRows.length ? '' : ' is-empty'}" data-kpi-id="${esc(def.id)}" style="--kpi-accent:${accent}">
      <div class="kpi-top">
        <div class="kpi-label"><span class="kpi-icon">${icon(def.icon || 'layers', 15)}</span>${esc(def.label)}</div>
        <span class="kpi-badge">${def.compare === 'yoy' ? '同比' : '环比'}</span>
      </div>
      <div class="kpi-main">
        <div class="kpi-value" data-testid="kpi-${esc(def.id)}">${esc(c.display)}</div>
        <div class="kpi-spark">${sparklineSvg(c.spark, c.meta.format, c.meta.currency)}</div>
      </div>
      <div class="kpi-foot">
        ${deltaHtml}
        <span class="kpi-compare">${c.compareWord} ${c.compareSub}</span>
        <span class="kpi-hint" title="${esc(def.hint)}">${esc(def.hint)}</span>
      </div>
    </article>`;
  }).join('');
}

/* Board rendering lives in 30-charts.js (renderBoard / renderAllCanvases). */

/* ---------- Shared chart tooltip ---------- */
let activeTipEl = null;
function showTooltipHtml(html, x, y) {
  const tt = $('#chartTooltip');
  if (!tt) return;
  if (tt.dataset.html !== html) {
    tt.innerHTML = html;
    tt.dataset.html = html;
  }
  tt.classList.add('show');
  positionTooltip(x, y);
}
function positionTooltip(x, y) {
  const tt = $('#chartTooltip');
  if (!tt || !tt.classList.contains('show')) return;
  const tw = tt.offsetWidth || 180, th = tt.offsetHeight || 80;
  let left = x + 15, top = y + 15;
  if (left + tw > window.innerWidth - 8) left = x - tw - 13;
  if (top + th > window.innerHeight - 8) top = y - th - 12;
  left = clamp(left, 8, Math.max(8, window.innerWidth - tw - 8));
  top = clamp(top, 8, Math.max(8, window.innerHeight - th - 8));
  tt.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
}
function hideTooltip() {
  activeTipEl = null;
  const tt = $('#chartTooltip');
  if (tt) {
    tt.classList.remove('show');
    tt.dataset.html = '';
  }
}
function attachTooltipEvents() {
  document.addEventListener('pointerover', (e) => {
    const el = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
    if (!el) return;
    if (activeTipEl === el) return;
    activeTipEl = el;
    showTooltipHtml(el.getAttribute('data-tip') || '', e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', (e) => {
    const tt = $('#chartTooltip');
    if (tt && tt.classList.contains('show')) positionTooltip(e.clientX, e.clientY);
  });
  document.addEventListener('pointerout', (e) => {
    if (!activeTipEl) return;
    const from = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
    if (!from || from !== activeTipEl) return;
    const to = e.relatedTarget;
    if (to && from.contains(to)) return;
    hideTooltip();
  });
}

/* ---------- Popovers ---------- */
function closePopovers() {
  ui.openPopover = null;
  ui.dimField = null;
  const tp = $('#timePopover'), dp = $('#dimPopover');
  if (tp) tp.hidden = true;
  if (dp) dp.hidden = true;
  const tb = $('#timeBtn');
  if (tb) tb.setAttribute('aria-expanded', 'false');
  $$('[data-dim-pill]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}
function positionPopover(el, anchor) {
  const rect = anchor.getBoundingClientRect();
  const w = el.offsetWidth || 344;
  const h = el.offsetHeight || 300;
  let left = clamp(rect.left, 10, window.innerWidth - w - 10);
  let top = rect.bottom + 8;
  if (top + h > window.innerHeight - 10) top = Math.max(10, rect.top - h - 8);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}
function openTimePopover() {
  if (ui.openPopover === 'time') { closePopovers(); return; }
  closePopovers();
  const el = $('#timePopover');
  renderTimePopover();
  el.hidden = false;
  ui.openPopover = 'time';
  positionPopover(el, $('#timeBtn'));
  $('#timeBtn').setAttribute('aria-expanded', 'true');
}
function renderTimePopover() {
  const data = state.data, f = state.filters;
  const list = $('#timePresetList');
  list.innerHTML = TIME_PRESETS.map((p) => {
    const r = computePresetRange(data, p.id);
    const hint = p.id === 'all' ? `${r.start.slice(0, 7)} 起` : `${r.start.slice(2, 7).replace('-', '.')}–${r.end.slice(2, 7).replace('-', '.')}`;
    return `<button class="preset-btn${f.preset === p.id ? ' active' : ''}" type="button" data-preset="${p.id}">
      <span>${esc(p.label)}</span><small>${esc(hint)}</small>
    </button>`;
  }).join('');
  const cs = $('#customStart'), ce = $('#customEnd');
  cs.min = data.minDate; cs.max = data.maxDate; ce.min = data.minDate; ce.max = data.maxDate;
  cs.value = f.start; ce.value = f.end;
  $('#timeError').hidden = true;
  $('#timeRangeHint').textContent = `数据范围 ${data.minDate} 至 ${data.maxDate}`;
}
function applyCustomRange() {
  const data = state.data;
  const s = $('#customStart').value, e = $('#customEnd').value;
  const err = $('#timeError');
  if (!s || !e) { err.textContent = '请选择完整的开始和结束日期。'; err.hidden = false; return; }
  if (s > e) { err.textContent = '开始日期不能晚于结束日期。'; err.hidden = false; return; }
  if (s < data.minDate || e > data.maxDate) {
    err.textContent = `日期需位于数据集范围 ${data.minDate} 至 ${data.maxDate} 内。`; err.hidden = false; return;
  }
  err.hidden = true;
  state.filters.preset = 'custom';
  state.filters.start = s;
  state.filters.end = e;
  state.filters.cross = null;
  closePopovers();
  renderAll();
  showToast(`已应用时间区间 ${s} 至 ${e}`, 'calendar');
}

function dimValuesWithCounts(data, fieldKey) {
  const map = new Map();
  data.rows.forEach((r) => {
    const v = String(r[fieldKey] == null || r[fieldKey] === '' ? '未分类' : r[fieldKey]);
    map.set(v, (map.get(v) || 0) + 1);
  });
  return Array.from(map.entries()).map(([value, count]) => ({ value, count }));
}
function openDimPopover(fieldKey, anchor) {
  if (ui.openPopover === 'dim' && ui.dimField === fieldKey) { closePopovers(); return; }
  closePopovers();
  ui.openPopover = 'dim';
  ui.dimField = fieldKey;
  ui.dimQuery = '';
  const el = $('#dimPopover');
  renderDimPopover();
  el.hidden = false;
  positionPopover(el, anchor || $(`[data-dim-pill="${fieldKey}"]`));
  $$('[data-dim-pill]').forEach((b) => b.setAttribute('aria-expanded', b.dataset.dimPill === fieldKey ? 'true' : 'false'));
}
function renderDimPopover() {
  const data = state.data, fieldKey = ui.dimField;
  if (!fieldKey) return;
  const field = getField(data, fieldKey);
  const values = dimValuesWithCounts(data, fieldKey);
  const selected = state.filters.dims[fieldKey] || [];
  $('#dimPopoverTitle').textContent = `${field.label}筛选`;
  $('#dimPopoverSub').textContent = selected.length ? `已选择 ${selected.length} 项 · 未选项同步隐藏` : '未选择时展示全部 · 支持多选';
  const searchWrap = $('#dimSearchWrap');
  searchWrap.hidden = values.length <= 8;
  if (!searchWrap.hidden) $('#dimSearchInput').value = ui.dimQuery;
  const list = $('#dimOptions');
  const q = normalizeSearch(ui.dimQuery);
  const filtered = q ? values.filter((v) => v.value.toLowerCase().includes(q)) : values;
  $('#dimSelectVisible').textContent = q ? '全选当前结果' : '全选（清除限制）';
  if (!filtered.length) {
    list.innerHTML = '<div class="empty-options">没有匹配的选项</div>';
    return;
  }
  list.innerHTML = filtered.map((v) => {
    const checked = selected.includes(v.value);
    return `<label class="dim-option">
      <input type="checkbox" data-dim-option="${esc(v.value)}" ${checked ? 'checked' : ''}>
      <span class="dim-check">${icon('check', 11)}</span>
      <span class="dim-name">${esc(v.value)}</span>
      <span class="dim-count">${v.count.toLocaleString('en-US')}</span>
    </label>`;
  }).join('');
}
function toggleDimOption(value, checked) {
  const fieldKey = ui.dimField;
  if (!fieldKey) return;
  const current = (state.filters.dims[fieldKey] || []).slice();
  let next;
  if (checked) next = unique(current.concat(value));
  else next = current.filter((v) => v !== value);
  if (next.length) state.filters.dims[fieldKey] = next;
  else delete state.filters.dims[fieldKey];
  state.filters.cross = null;
  const scrollEl = $('#dimOptions');
  const scrollTop = scrollEl ? scrollEl.scrollTop : 0;
  renderAll();
  if (scrollEl) scrollEl.scrollTop = scrollTop;
  renderDimPopover();
}
function clearDimField(fieldKey) {
  delete state.filters.dims[fieldKey];
  state.filters.cross = null;
  renderAll();
  if (ui.openPopover === 'dim') renderDimPopover();
}
function selectAllDimVisible() {
  const fieldKey = ui.dimField;
  if (!fieldKey) return;
  delete state.filters.dims[fieldKey];
  state.filters.cross = null;
  renderAll();
  renderDimPopover();
}

/* ---------- Toast ---------- */
function showToast(message, iconName = 'check') {
  const region = $('#toastRegion');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${icon(iconName, 14)}<span>${esc(message)}</span>`;
  region.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 230);
  }, 2200);
}

/* ---------- Static event wiring ---------- */
function attachBaseEvents() {
  $$('.dataset-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.dataset;
      if (id === state.themeId && state.data.source !== 'csv') return;
      activateDataset(PRESETS[id], { preset: 'last12' });
    });
  });
  $('#themeToggle').addEventListener('click', toggleTheme);
  $('#brandHome').addEventListener('click', () => {
    resetFilters(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('已返回默认分析视图', 'layers');
  });
  $('#timeBtn').addEventListener('click', (e) => { e.stopPropagation(); openTimePopover(); });
  $('#timePresetList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (btn) setTimePreset(btn.dataset.preset);
  });
  $('#applyCustomRange').addEventListener('click', applyCustomRange);
  $('#customStart').addEventListener('keydown', (e) => { if (e.key === 'Enter') applyCustomRange(); });
  $('#dimFilterPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-dim-pill]');
    if (btn) { e.stopPropagation(); openDimPopover(btn.dataset.dimPill, btn); }
  });
  $('#dimOptions').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-dim-option]');
    if (cb) toggleDimOption(cb.dataset.dimOption, cb.checked);
  });
  $('#dimSelectVisible').addEventListener('click', selectAllDimVisible);
  $('#dimClearOne').addEventListener('click', () => { if (ui.dimField) clearDimField(ui.dimField); });
  $('#dimApply').addEventListener('click', closePopovers);
  $('#dimSearchInput').addEventListener('input', (e) => {
    ui.dimQuery = e.target.value;
    renderDimPopover();
  });
  $('#searchInput').addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    state.filters.cross = null;
    renderAll();
  });
  $('#searchClearBtn').addEventListener('click', () => {
    state.filters.search = '';
    state.filters.cross = null;
    $('#searchInput').value = '';
    renderAll();
    $('#searchInput').focus();
  });
  $('#clearFiltersBtn').addEventListener('click', () => resetFilters());
  $('#chartGrid').addEventListener('click', (e) => {
    const tool = e.target.closest('[data-card-action]');
    if (tool) { handleCardToolAction(tool); return; }
    const boardAction = e.target.closest('[data-board-action]');
    if (boardAction && typeof handleBoardAction === 'function') handleBoardAction(boardAction);
  });
  attachTooltipEvents();
  $('#chipRail').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-chip-remove]');
    if (!btn) return;
    const key = btn.dataset.chipRemove;
    if (key === 'cross') state.filters.cross = null;
    else if (key === 'search') state.filters.search = '';
    else if (key === 'time') {
      const r = computePresetRange(state.data, state.defaultPreset);
      state.filters.preset = state.defaultPreset;
      state.filters.start = r.start; state.filters.end = r.end;
    } else if (key.startsWith('dim:')) {
      delete state.filters.dims[key.slice(4)];
    }
    state.filters.cross = state.filters.cross && key === 'cross' ? state.filters.cross : state.filters.cross;
    if (key !== 'cross') state.filters.cross = null;
    renderAll();
  });
  $$('[data-close-popover]').forEach((b) => b.addEventListener('click', closePopovers));
  document.addEventListener('click', (e) => {
    if (!ui.openPopover) return;
    if (e.target.closest('#timePopover') || e.target.closest('#dimPopover') ||
        e.target.closest('#timeBtn') || e.target.closest('[data-dim-pill]') ||
        e.target.closest('#dimOptions')) return;
    closePopovers();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.openPopover) closePopovers();
  });
  if (typeof attachPhase3Events === 'function') attachPhase3Events();
}

/* ---------- Debug / verification bridge ---------- */
function buildDebugBridge() {
  window.DataDeck = {
    version: '1.0',
    getState() { return deepClone({ theme: state.theme, themeId: state.themeId, defaultPreset: state.defaultPreset, filters: state.filters, cards: state.cards, editMode: state.editMode, lastLatency: state.lastLatency }); },
    getSummary() {
      const ctx = buildContext();
      return { id: state.data.id, name: state.data.name, totalRows: state.data.rows.length, filteredRows: ctx.filteredRows.length, baseRows: ctx.baseRows.length, minDate: state.data.minDate, maxDate: state.data.maxDate, frequency: state.data.frequency };
    },
    getPreset(id) { return PRESETS[id]; },
    getFilteredRows() { return buildContext().filteredRows.map((r) => Object.assign({}, r)); },
    getKpiCards() { return computeKpiCards(buildContext()).map((c) => ({ id: c.def.id, label: c.def.label, value: c.value, display: c.display, delta: c.delta, priorValue: c.priorValue })); },
    getInsights() { const ctx = buildContext(); return { global: computeGlobalInsight(ctx), slides: state.cards.map((c) => ({ id: c.id, title: chartTitle(c, state.data), insight: computeSlideInsight(c, ctx) })) }; },
    getCsvTextForFilteredRows() { return rowsToCsvText(buildContext().filteredRows, state.data); },
    getPresentationState() {
      const p = ui.presentation;
      return { active: p.active, index: p.index, cardId: state.cards[p.index] ? state.cards[p.index].id : null, notes: deepClone(p.notes) };
    },
    getPivotState() {
      return { tab: ui.pivot.tab, rowDim: ui.pivot.rowDim, colDim: ui.pivot.colDim, metric: ui.pivot.metric, activeModal: ui.activeModal };
    },
    parseCSVText, inferCSVColumns, buildCsvDataset
  };
}

let gridResizeObserver = null;
let lastGridWidth = 0;
let resizeRerenderTimer = null;
function setupResizeObserver() {
  if (!('ResizeObserver' in window)) return;
  const grid = $('#chartGrid');
  if (!grid) return;
  gridResizeObserver = new ResizeObserver(() => {
    const w = grid.clientWidth;
    if (!w || Math.abs(w - lastGridWidth) < 1) return;
    lastGridWidth = w;
    clearTimeout(resizeRerenderTimer);
    resizeRerenderTimer = setTimeout(() => {
      if (!state || !state.data || ui.drag || ui.presentation.active) return;
      const ctx = buildContext();
      ctx.renderSuffix = 'g';
      renderAllCanvases(ctx);
    }, 70);
  });
  gridResizeObserver.observe(grid);
}

document.addEventListener('DOMContentLoaded', () => {
  attachBaseEvents();
  setupResizeObserver();
  initState();
  buildDebugBridge();
});