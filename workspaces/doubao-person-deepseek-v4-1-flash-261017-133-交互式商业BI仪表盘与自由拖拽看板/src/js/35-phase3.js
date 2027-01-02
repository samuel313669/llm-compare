/* ============================================================
   Phase 3 — CSV ingestion, pivot/export, edit canvas, presentation
   ============================================================ */

/* ---------- Modal helpers ---------- */
function modalSelector(name) {
  return name === 'csv' ? '#csvModal' : name === 'add-card' ? '#addCardModal' : name === 'pivot' ? '#pivotModal' : null;
}
function openModalLayer(name) {
  const sel = modalSelector(name);
  const el = sel ? $(sel) : null;
  if (!el) return;
  closePopovers();
  el.hidden = false;
  ui.activeModal = name;
  document.body.classList.add('modal-open');
}
function closeModal(name) {
  const sel = modalSelector(name);
  const el = sel ? $(sel) : null;
  if (el) el.hidden = true;
  if (ui.activeModal === name) ui.activeModal = null;
  if (!ui.activeModal) document.body.classList.remove('modal-open');
}
function closeActiveModal() {
  if (ui.activeModal) closeModal(ui.activeModal);
}

/* ============================================================
   CSV import / paste / drag-drop
   ============================================================ */
function resetCsvUi() {
  ui.csv = { parsed: null, cols: null, filename: '' };
}
function openCsvModal() {
  resetCsvUi();
  const err = $('#csvError');
  err.hidden = true; err.textContent = '';
  $('#csvPreview').hidden = true;
  $('#csvPreviewSummary').innerHTML = '';
  $('#csvFields').innerHTML = '';
  $('#csvPreviewTable').innerHTML = '';
  $('#csvPreviewCount').textContent = '';
  $('#csvText').value = '';
  $('#csvFileInput').value = '';
  $('#csvApplyBtn').disabled = true;
  $('#csvFootNote').textContent = '导入后将替换当前工作区，原始内置主题仍可随时切回。';
  openModalLayer('csv');
  setTimeout(() => { const ta = $('#csvText'); if (ta && ui.activeModal === 'csv') ta.focus(); }, 80);
}
function csvShowError(message) {
  const err = $('#csvError');
  err.textContent = message || 'CSV 解析失败，请检查文本格式。';
  err.hidden = false;
}
function parseCsvFromText(text, filename) {
  const err = $('#csvError');
  const preview = $('#csvPreview');
  try {
    const parsed = parseCSVText(text);
    if (parsed.rows.length > 50000) throw new Error('数据行数超过 50,000 行，请先拆分文件后再导入。');
    ui.csv.parsed = parsed;
    ui.csv.filename = filename || '粘贴数据.csv';
    ui.csv.cols = inferCSVColumns(parsed);
    err.hidden = true;
    renderCsvPreview();
    preview.hidden = false;
    $('#csvApplyBtn').disabled = false;
    $('#csvFootNote').textContent = `将载入 ${parsed.rows.length.toLocaleString('en-US')} 行 × ${parsed.headers.length} 列；原始内置主题仍可随时切回。`;
    return true;
  } catch (e) {
    ui.csv.parsed = null; ui.csv.cols = null;
    preview.hidden = true;
    $('#csvApplyBtn').disabled = true;
    csvShowError(e && e.message ? e.message : String(e));
    return false;
  }
}
function renderCsvPreview() {
  const parsed = ui.csv.parsed, cols = ui.csv.cols;
  if (!parsed || !cols) return;
  const nRows = parsed.rows.length, nCols = parsed.headers.length;
  const nDates = cols.filter((c) => c.type === 'date').length;
  const nNums = cols.filter((c) => c.type === 'number').length;
  const nDims = cols.filter((c) => c.type === 'dimension').length;
  const delimName = parsed.delimiter === '\t' ? 'Tab' : parsed.delimiter === ';' ? '分号' : '逗号';
  const warnPills = [];
  if (!nDates) warnPills.push('<span class="preview-pill warn">无日期列 · 自动生成序号时间</span>');
  if (!nNums) warnPills.push('<span class="preview-pill warn">无数值列 · 按记录数统计</span>');
  if (nCols > 14) warnPills.push('<span class="preview-pill warn">宽表 · 看板优先展示前若干维度</span>');
  $('#csvPreviewSummary').innerHTML = `<strong>${esc(ui.csv.filename)}</strong>
    <span class="preview-pill">${nRows.toLocaleString('en-US')} 行</span>
    <span class="preview-pill">${nCols} 列</span>
    <span class="preview-pill">分隔符 ${delimName}</span>
    <span class="preview-pill">时间 ${nDates} · 维度 ${nDims} · 数值 ${nNums}</span>${warnPills.join('')}`;
  $('#csvPreviewCount').textContent = `显示前 ${Math.min(8, nRows)} / ${nRows.toLocaleString('en-US')} 行`;
  const typeText = { date: '时间列', number: '数值列', dimension: '维度列' };
  $('#csvFields').innerHTML = cols.map((col) => `<div class="csv-field" data-csv-field="${col.index}">
    <div class="csv-field-name"><strong>${esc(col.label)}</strong><small>${typeText[col.type] || col.type} · 样本 ${esc(col.sample)} · ${col.distinct} 个不同值</small></div>
    <select data-csv-col-type="${col.index}" aria-label="修改 ${esc(col.label)} 字段类型">${csvTypeChoices(col)}</select>
  </div>`).join('');
  const headCells = parsed.headers.map((h, i) => {
    const col = cols[i];
    return `<th>${esc(h)}<small style="opacity:.6;font-weight:500;margin-left:5px">${typeText[col.type] || ''}</small></th>`;
  }).join('');
  const bodyRows = parsed.rows.slice(0, 8).map((row) => `<tr>${parsed.headers.map((_, i) => `<td>${esc(row[i] == null ? '' : row[i])}</td>`).join('')}</tr>`).join('');
  $('#csvPreviewTable').innerHTML = `<table class="preview-table"><thead><tr>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}
function handleCsvTypeChange(index, value) {
  if (!ui.csv.cols || !ui.csv.cols[index]) return;
  const cols = ui.csv.cols;
  const col = cols[index];
  if (!['date', 'number', 'dimension'].includes(value)) return;
  if (value === 'date') {
    cols.forEach((c) => { if (c.index !== index && c.type === 'date') c.type = 'dimension'; });
  }
  col.type = value;
  if (value !== 'number') col.isPercent = false;
  renderCsvPreview();
}
function readCsvFile(file) {
  if (!file) return;
  const name = String(file.name || 'uploaded.csv');
  if (!/\.(csv|tsv|txt)$/i.test(name)) {
    csvShowError('请选择 .csv / .tsv / .txt 文本文件。');
    return;
  }
  if (file.size > 3 * 1024 * 1024) {
    csvShowError('文件超过 3MB，请拆分后再导入。');
    return;
  }
  if (typeof file.text === 'function') {
    file.text().then((text) => {
      $('#csvText').value = text;
      parseCsvFromText(text, name);
    }).catch(() => csvShowError('读取文件失败，请重试或直接粘贴 CSV 文本。'));
  } else {
    const reader = new FileReader();
    reader.onload = () => { $('#csvText').value = String(reader.result || ''); parseCsvFromText(String(reader.result || ''), name); };
    reader.onerror = () => csvShowError('读取文件失败，请重试或直接粘贴 CSV 文本。');
    reader.readAsText(file);
  }
}
function applyCsvImport() {
  if (!ui.csv.parsed || !ui.csv.cols) return;
  const btn = $('#csvApplyBtn');
  btn.disabled = true;
  try {
    const result = buildCsvDataset(ui.csv.parsed, ui.csv.cols, ui.csv.filename);
    closeModal('csv');
    resetCsvUi();
    activateDataset(result.data, { preset: 'all' });
    showToast(`已载入 ${result.data.rows.length.toLocaleString('en-US')} 行 CSV 数据`, 'upload');
  } catch (e) {
    btn.disabled = false;
    csvShowError(e && e.message ? e.message : String(e));
  }
}

/* ============================================================
   CSV export helpers
   ============================================================ */
function csvEscapeCell(v) {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function visibleExportFields(data) {
  return data.fields.filter((f) => !f.hidden && !f.synthetic);
}
function rowsToCsvText(rows, data) {
  const fields = visibleExportFields(data);
  const lines = [fields.map((f) => csvEscapeCell(f.label)).join(',')];
  rows.forEach((r) => lines.push(fields.map((f) => csvEscapeCell(r[f.key])).join(',')));
  return lines.join('\r\n');
}
function downloadCsvText(filename, text) {
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1200);
}
function exportFilteredRows(source) {
  const ctx = buildContext();
  const rows = ctx.filteredRows;
  if (!rows.length) {
    showToast('当前筛选范围无数据可导出', 'download');
    return false;
  }
  const data = state.data, f = state.filters;
  const base = data.source === 'csv' ? 'custom-data' : data.id;
  const suffix = source === 'pivot' ? 'pivot-filtered' : 'filtered';
  const filename = `${base}-${f.start}_${f.end}-${suffix}.csv`;
  downloadCsvText(filename, rowsToCsvText(rows, data));
  showToast(`已导出 ${rows.length.toLocaleString('en-US')} 行筛选结果 CSV`, 'download');
  return true;
}

/* ============================================================
   Pivot / records modal
   ============================================================ */
function pivotEmptyHtml(text) {
  return `<div class="pivot-empty"><div class="empty-icon">${icon('table', 20)}</div><b>${esc(text || '当前筛选下暂无明细数据')}</b><span>请放宽顶部筛选条件后再查看透视结果。</span></div>`;
}
function openPivotModal() {
  const data = state.data;
  const dims = dimensionFields(data);
  const metrics = metricFields(data);
  const p = data.pivot || {};
  const dimKeys = dims.map((d) => d.key);
  const metricKeys = metrics.map((m) => m.key);
  const rowDim = dimKeys.includes(p.rowDim) ? p.rowDim : (dimKeys[0] || null);
  let colDim = dimKeys.includes(p.colDim) ? p.colDim : (dimKeys[1] || dimKeys[0] || null);
  const metric = metricKeys.includes(p.metric) ? p.metric : (metricKeys.includes(data.primaryMetric) ? data.primaryMetric : (metricKeys[0] || null));
  ui.pivot = { tab: 'pivot', rowDim, colDim, metric };
  const rowSel = $('#pivotRowDim'), colSel = $('#pivotColDim'), metSel = $('#pivotMetric');
  rowSel.innerHTML = dims.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`).join('');
  colSel.innerHTML = dims.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`).join('');
  metSel.innerHTML = metrics.map((f) => `<option value="${esc(f.key)}">${esc(f.label)}</option>`).join('');
  if (rowDim) rowSel.value = rowDim;
  if (colDim) colSel.value = colDim;
  if (metric) metSel.value = metric;
  renderPivot();
  openModalLayer('pivot');
}
function renderPivot() {
  const ctx = buildContext();
  const data = ctx.data, rows = ctx.filteredRows;
  const p = ui.pivot;
  $('#pivotSubtitle').textContent = `${data.name} · ${state.filters.start} 至 ${state.filters.end} · 当前筛选命中 ${rows.length.toLocaleString('en-US')} 条明细`;
  $('#pivotRecordCount').textContent = rows.length.toLocaleString('en-US');
  $$('[data-pivot-tab]').forEach((tab) => {
    const active = tab.dataset.pivotTab === p.tab;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  const isRecords = p.tab === 'records';
  const controls = $('#pivotControls');
  controls.classList.toggle('is-disabled', isRecords);
  ['#pivotRowDim', '#pivotColDim', '#pivotMetric'].forEach((sel) => { const el = $(sel); if (el) el.disabled = isRecords; });
  if (p.rowDim) $('#pivotRowDim').value = p.rowDim;
  if (p.colDim) $('#pivotColDim').value = p.colDim;
  if (p.metric) $('#pivotMetric').value = p.metric;
  const body = $('#pivotBody');
  if (!rows.length) {
    body.innerHTML = pivotEmptyHtml();
    $('#pivotFootNote').textContent = '当前筛选范围无明细，调整筛选后再导出。';
    return;
  }
  if (isRecords) {
    renderPivotRecords(body, rows, data);
  } else {
    renderPivotAggregate(body, rows, data);
  }
  $('#pivotFootNote').textContent = `导出文件包含当前筛选范围的全部 ${rows.length.toLocaleString('en-US')} 条明细记录，可直接在表格软件中打开。`;
}
function renderPivotAggregate(body, rows, data) {
  const p = ui.pivot;
  const rowField = getField(data, p.rowDim), colField = getField(data, p.colDim), metricField = getField(data, p.metric);
  const fmt = formatMetaForField(metricField);
  const currency = metricField.currency || data.currency || 'USD';
  const rowMap = new Map(), colMap = new Map(), cellMap = new Map();
  rows.forEach((r) => {
    const rv = String(r[p.rowDim] == null || r[p.rowDim] === '' ? '未分类' : r[p.rowDim]);
    const cv = String(r[p.colDim] == null || r[p.colDim] === '' ? '未分类' : r[p.colDim]);
    const val = Number(r[p.metric]) || 0;
    if (!rowMap.has(rv)) rowMap.set(rv, 0);
    if (!colMap.has(cv)) colMap.set(cv, 0);
    rowMap.set(rv, rowMap.get(rv) + val);
    colMap.set(cv, colMap.get(cv) + val);
    const key = `${rv}|||${cv}`;
    cellMap.set(key, (cellMap.get(key) || 0) + val);
  });
  const allRows = Array.from(rowMap.keys()).sort((a, b) => rowMap.get(b) - rowMap.get(a));
  const allCols = Array.from(colMap.keys()).sort((a, b) => colMap.get(b) - colMap.get(a));
  const MAX_COLS = 18, MAX_ROWS = 80;
  const rowNames = allRows.slice(0, MAX_ROWS);
  const colNames = allCols.slice(0, MAX_COLS);
  const truncated = rowNames.length < allRows.length || colNames.length < allCols.length;
  const grandTotal = sum(rows, (r) => Number(r[p.metric]) || 0);
  const cellHtml = (v) => {
    if (!v) return '<td class="zero" data-pivot-cell="0">—</td>';
    return `<td data-pivot-cell="${v}">${esc(fmtValue(v, fmt, { currency }))}</td>`;
  };
  const head = `<tr><th>${esc(rowField.label)} / ${esc(colField.label)}</th>${colNames.map((c) => `<th>${esc(c)}</th>`).join('')}<th class="total-col">合计</th></tr>`;
  const bodyRows = rowNames.map((rn) => `<tr><td>${esc(rn)}</td>${colNames.map((cn) => cellHtml(cellMap.get(`${rn}|||${cn}`) || 0)).join('')}${cellHtml(rowMap.get(rn) || 0)}</tr>`).join('');
  const foot = `<tr class="total-row"><td>合计</td>${colNames.map((cn) => `<td>${esc(fmtValue(colMap.get(cn) || 0, fmt, { currency }))}</td>`).join('')}<td>${esc(fmtValue(grandTotal, fmt, { currency }))}</td></tr>`;
  body.innerHTML = `<div class="pivot-meta">
      <span>行维度 <b>${esc(rowField.label)}</b> · 列维度 <b>${esc(colField.label)}</b> · 统计指标 <b>${esc(metricField.label)}</b></span>
      <span>${rowNames.length} 行 × ${colNames.length} 列${truncated ? `（高基数已截断，原 ${allRows.length} × ${allCols.length}）` : ''} · 合计 ${esc(fmtValue(grandTotal, fmt, { currency }))}</span>
    </div>
    <div class="pivot-scroll"><table class="pivot-table" data-pivot-table="1">
      <thead>${head}</thead><tbody>${bodyRows}</tbody><tfoot>${foot}</tfoot>
    </table></div>`;
}
function renderPivotRecords(body, rows, data) {
  const fields = visibleExportFields(data);
  const MAX_SHOW = 200;
  const shown = rows.slice(0, MAX_SHOW);
  const head = `<tr><th class="idx-col">#</th>${fields.map((f) => `<th>${esc(f.label)}</th>`).join('')}</tr>`;
  const bodyRows = shown.map((r, i) => {
    const cells = fields.map((f) => {
      const raw = r[f.key];
      const isNum = raw != null && (f.type === 'measure' || f.type === 'number') && !f.format?.startsWith('date');
      if (isNum) return `<td class="num">${esc(fmtValue(Number(raw) || 0, formatMetaForField(f), { currency: f.currency || data.currency }))}</td>`;
      return `<td>${esc(raw == null ? '' : raw)}</td>`;
    }).join('');
    return `<tr data-record-row="1"><td class="idx-col">${i + 1}</td>${cells}</tr>`;
  }).join('');
  body.innerHTML = `<div class="pivot-meta">
      <span>明细字段：${fields.map((f) => esc(f.label)).join('、')}</span>
      <span>展示前 ${shown.length} / ${rows.length.toLocaleString('en-US')} 条${rows.length > MAX_SHOW ? '（完整数据请导出 CSV）' : ''}</span>
    </div>
    <div class="pivot-scroll" style="max-height:60vh"><table class="record-table" data-record-table="1"><thead>${head}</thead><tbody>${bodyRows}</tbody></table></div>`;
}

/* ============================================================
   Edit mode — card edit strip, add-card modal, drag reorder
   ============================================================ */
function chartTypeLabel(id) {
  const t = CHART_TYPES.find((x) => x.id === id);
  return t ? t.label : id;
}
function renderCardEditStrip(card, ctx) {
  const data = ctx.data;
  const dims = dimensionFields(data);
  const metrics = metricFields(data);
  const dimEnabled = ['bar', 'donut', 'table'].includes(card.type);
  const metricEnabled = !['funnel', 'bubble'].includes(card.type);
  const typeOpts = CHART_TYPES.map((t) => `<option value="${t.id}"${card.type === t.id ? ' selected' : ''}>${t.label}</option>`).join('');
  const dimOpts = dimEnabled
    ? dims.map((f) => `<option value="${esc(f.key)}"${card.dimension === f.key ? ' selected' : ''}>${esc(f.label)}</option>`).join('')
    : '<option value="">数据集预设维度</option>';
  const metricOpts = metricEnabled
    ? metrics.map((f) => `<option value="${esc(f.key)}"${card.metric === f.key ? ' selected' : ''}>${esc(f.label)}</option>`).join('')
    : `<option value="${esc(card.metric)}">${esc(metricLabelOf(data, card.metric))}（预设）</option>`;
  return `<div class="card-edit-strip" data-edit-strip="${esc(card.id)}">
    <span class="edit-group"><span class="edit-label">类型</span><select class="card-select" data-card-edit="type" aria-label="切换图表类型">${typeOpts}</select></span>
    <span class="edit-group"><span class="edit-label">指标</span><select class="card-select" data-card-edit="metric" aria-label="切换统计指标" ${metricEnabled ? '' : 'disabled title="该图表使用数据集预设指标口径"'}>${metricOpts}</select></span>
    <span class="edit-group"><span class="edit-label">维度</span><select class="card-select" data-card-edit="dim" aria-label="切换分析维度" ${dimEnabled ? '' : 'disabled title="该图表使用数据集预设维度"'}>${dimOpts}</select></span>
    <span class="edit-group"><span class="edit-label">宽</span><span class="edit-sizer" role="group" aria-label="宽度跨度">${[1, 2].map((s) => `<button type="button" data-card-edit="span" data-value="${s}" class="${card.span === s ? 'active' : ''}" aria-pressed="${card.span === s ? 'true' : 'false'}">${s} 列</button>`).join('')}</span></span>
    <span class="edit-group"><span class="edit-label">高</span><span class="edit-sizer" role="group" aria-label="高度跨度">${[1, 2].map((h) => `<button type="button" data-card-edit="h" data-value="${h}" class="${card.h === h ? 'active' : ''}" aria-pressed="${card.h === h ? 'true' : 'false'}">${h}x</button>`).join('')}</span></span>
    <button class="icon-mini danger" type="button" data-card-edit="delete" title="移除该卡片" aria-label="移除该卡片">${icon('trash', 14)}</button>
  </div>`;
}
function applyCardTypeChange(card, newType) {
  if (card.type === newType) return;
  const data = state.data;
  const dims = dimensionFields(data);
  const metrics = metricFields(data);
  const dimKeys = dims.map((d) => d.key);
  const metricKeys = metrics.map((m) => m.key);
  const preferDim = (...keys) => keys.find((k) => k && dimKeys.includes(k)) || dimKeys[0] || null;
  if (newType === 'funnel') {
    card.metric = (data.funnelBase && metricKeys.includes(data.funnelBase)) ? data.funnelBase : (data.primaryMetric || metricKeys[0]);
    card.dimension = preferDim(data.rankDim, data.insightDim);
  } else if (newType === 'bubble') {
    const b = data.bubble || {};
    card.metric = (b.metric && metricKeys.includes(b.metric)) ? b.metric : (data.primaryMetric || metricKeys[0]);
    card.dimension = preferDim(data.rankDim, data.insightDim);
  } else {
    if (!metricKeys.includes(card.metric)) card.metric = (data.primaryMetric && metricKeys.includes(data.primaryMetric)) ? data.primaryMetric : metricKeys[0];
    if (newType === 'donut') card.dimension = preferDim(data.donutDim, data.groupDim, data.rankDim);
    else if (newType === 'bar' || newType === 'table') card.dimension = preferDim(data.rankDim, data.insightDim, data.donutDim);
    else card.dimension = preferDim(data.rankDim, data.insightDim, data.donutDim);
  }
  if (newType === 'trend') {
    const opts = validGranOptions(data);
    if (!opts.includes(card.granularity)) card.granularity = data.defaultGranularity;
  }
  if (newType === 'bar') {
    card.barSort = card.barSort || 'desc';
    card.topN = card.topN || 99;
  }
  card.type = newType;
  if (state.filters.cross && state.filters.cross.sourceId === card.id) state.filters.cross = null;
}
function handleCardEditChange(el) {
  const cardEl = el.closest('[data-card-id]');
  if (!cardEl) return;
  const card = state.cards.find((c) => c.id === cardEl.dataset.cardId);
  if (!card) return;
  const action = el.dataset.cardEdit;
  const value = el.value;
  if (action === 'type') {
    if (card.type === value) return;
    applyCardTypeChange(card, value);
    renderAll();
    showToast(`已切换为「${chartTypeLabel(value)}」`, 'sliders');
  } else if (action === 'metric') {
    const valid = metricFields(state.data).some((m) => m.key === value);
    if (!valid || card.metric === value) return;
    card.metric = value;
    renderAll();
  } else if (action === 'dim') {
    const valid = dimensionFields(state.data).some((d) => d.key === value);
    if (!valid || card.dimension === value) return;
    card.dimension = value;
    if (state.filters.cross && state.filters.cross.sourceId === card.id && state.filters.cross.kind === 'value' && state.filters.cross.field !== value) state.filters.cross = null;
    renderAll();
  }
}
function handleCardEditClick(btn) {
  const cardEl = btn.closest('[data-card-id]');
  if (!cardEl) return;
  const card = state.cards.find((c) => c.id === cardEl.dataset.cardId);
  if (!card) return;
  const action = btn.dataset.cardEdit;
  if (action === 'span' || action === 'h') {
    const val = +btn.dataset.value === 2 ? 2 : 1;
    if (card[action] === val) return;
    card[action] = val;
    renderAll();
  } else if (action === 'delete') {
    const idx = state.cards.findIndex((c) => c.id === card.id);
    if (idx < 0) return;
    state.cards.splice(idx, 1);
    if (state.filters.cross && state.filters.cross.sourceId === card.id) state.filters.cross = null;
    renderAll();
    showToast(`已移除卡片「${chartTitle(card, state.data)}」`, 'trash');
  }
}
function setEditMode(on) {
  if (state.editMode === !!on) return;
  state.editMode = !!on;
  closePopovers();
  hideTooltip();
  renderAll();
  showToast(state.editMode ? '已进入编辑模式：拖拽手柄重排卡片，或调整宽高与图表类型' : '已退出编辑模式', 'edit');
}
function handleBoardAction(el) {
  if (el.dataset.boardAction === 'add-card') openAddCardModal();
}

/* Add-card modal */
function setAddCardSeg(groupId, value) {
  const wrap = $(groupId);
  if (!wrap) return;
  wrap.querySelectorAll('button').forEach((b) => {
    const active = Number(b.dataset[groupId === '#addCardSpan' ? 'span' : 'h']) === value;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}
function updateAddCardForm(typeChanged = false) {
  const data = state.data;
  const type = $('#addCardType').value;
  const dimSel = $('#addCardDim'), metSel = $('#addCardMetric');
  const dims = dimensionFields(data), metrics = metricFields(data);
  const dimKeys = dims.map((d) => d.key), metricKeys = metrics.map((m) => m.key);
  const preferDim = (...keys) => keys.find((k) => k && dimKeys.includes(k)) || dimKeys[0] || null;
  const preferMetric = (...keys) => keys.find((k) => k && metricKeys.includes(k)) || metricKeys[0] || null;
  const dimUsed = ['bar', 'donut', 'table'].includes(type);
  const metricUsed = !['funnel', 'bubble'].includes(type);
  if (typeChanged) {
    if (type === 'donut') {
      if (preferDim(data.donutDim, data.groupDim, data.rankDim)) dimSel.value = preferDim(data.donutDim, data.groupDim, data.rankDim);
      if (preferMetric(data.primaryMetric)) metSel.value = preferMetric(data.primaryMetric);
    } else if (type === 'bar' || type === 'table') {
      if (preferDim(data.rankDim, data.insightDim, data.donutDim)) dimSel.value = preferDim(data.rankDim, data.insightDim, data.donutDim);
      if (!metricKeys.includes(metSel.value) || !metSel.value) metSel.value = preferMetric(data.primaryMetric);
    } else if (type === 'trend' || type === 'heatmap') {
      if (preferMetric(data.primaryMetric)) metSel.value = preferMetric(data.primaryMetric);
      if (preferDim(data.rankDim, data.insightDim)) dimSel.value = preferDim(data.rankDim, data.insightDim);
    } else if (type === 'funnel') {
      if (preferMetric(data.funnelBase, data.primaryMetric)) metSel.value = preferMetric(data.funnelBase, data.primaryMetric);
      if (preferDim(data.rankDim, data.insightDim)) dimSel.value = preferDim(data.rankDim, data.insightDim);
    } else if (type === 'bubble') {
      const b = data.bubble || {};
      if (preferMetric(b.metric, data.primaryMetric)) metSel.value = preferMetric(b.metric, data.primaryMetric);
      if (preferDim(data.rankDim, data.insightDim)) dimSel.value = preferDim(data.rankDim, data.insightDim);
    }
  }
  dimSel.disabled = !dimUsed;
  metSel.disabled = !metricUsed;
  const dimField = $('#addCardDimField'), metField = $('#addCardMetricField');
  dimField.classList.toggle('is-disabled', !dimUsed);
  metField.classList.toggle('is-disabled', !metricUsed);
  const hints = {
    trend: '面积趋势图：按时间聚合当前指标，支持日/周/月粒度切换、悬停读数与点击时间点交叉下钻。',
    bar: '水平柱状图：按所选维度聚合指标排行，支持升/降序、Top-N 切换与点击条形交叉筛选。',
    donut: '环形占比图：按所选维度展示指标构成，点击扇区或图例即可联动全局筛选。',
    funnel: '转化漏斗图：使用数据集内置全链路转化阶段口径，展示相邻转化率与流失占比，可点击阶段下钻。',
    bubble: '气泡散点图：使用数据集内置双维度口径（X 规模 × Y 效率），气泡面积映射规模指标，支持单点与框选。',
    heatmap: '热力图：使用数据集预设热力口径（日历或矩阵），点击日期/单元格下钻，揭示周期性与大促高峰。',
    table: '数据表格：按所选维度聚合指标并展示占比贡献条，适合放到汇报看板作为明细视图。'
  };
  $('#addCardHint').textContent = (hints[type] || '创建后将加入当前看板，参与拖拽编排与交叉筛选联动。') + ` 当前数据集：${data.shortName || data.name}，支持 ${dims.length} 个维度 × ${metrics.length} 个指标。`;
}
function openAddCardModal() {
  const data = state.data;
  const dims = dimensionFields(data), metrics = metricFields(data);
  if (!dims.length || !metrics.length) {
    showToast('当前数据集缺少可用维度或指标', 'info');
    return;
  }
  $('#addCardTitleInput').value = '';
  $('#addCardType').innerHTML = CHART_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('');
  $('#addCardMetric').innerHTML = metrics.map((m) => `<option value="${esc(m.key)}">${esc(m.label)}</option>`).join('');
  $('#addCardDim').innerHTML = dims.map((d) => `<option value="${esc(d.key)}">${esc(d.label)}</option>`).join('');
  $('#addCardType').value = 'bar';
  const metricKeys = metrics.map((m) => m.key), dimKeys = dims.map((d) => d.key);
  $('#addCardMetric').value = metricKeys.includes(data.primaryMetric) ? data.primaryMetric : metricKeys[0];
  $('#addCardDim').value = dimKeys.includes(data.rankDim) ? data.rankDim : dimKeys[0];
  ui.addCard = { span: 1, h: 1 };
  setAddCardSeg('#addCardSpan', 1);
  setAddCardSeg('#addCardH', 1);
  updateAddCardForm(false);
  openModalLayer('add-card');
  setTimeout(() => { const t = $('#addCardTitleInput'); if (t && ui.activeModal === 'add-card') t.focus(); }, 80);
}
function confirmAddCard() {
  const data = state.data;
  const type = $('#addCardType').value;
  let metric = $('#addCardMetric').value;
  let dim = $('#addCardDim').value || null;
  const title = $('#addCardTitleInput').value.trim();
  const metricKeys = metricFields(data).map((m) => m.key);
  const dimKeys = dimensionFields(data).map((d) => d.key);
  if (!metricKeys.includes(metric)) metric = metricKeys.includes(data.primaryMetric) ? data.primaryMetric : metricKeys[0];
  if (!dimKeys.includes(dim)) dim = dimKeys.includes(data.rankDim) ? data.rankDim : dimKeys[0];
  if (['funnel', 'bubble', 'trend', 'heatmap'].includes(type)) dim = data.rankDim || dim;
  state.cardSeq += 1;
  const card = {
    id: `c${state.cardSeq}`,
    type, metric, dimension: dim,
    span: ui.addCard.span === 2 ? 2 : 1,
    h: ui.addCard.h === 2 ? 2 : 1,
    granularity: validGranOptions(data).includes(data.defaultGranularity) ? data.defaultGranularity : validGranOptions(data)[0],
    barSort: 'desc', topN: 99, customTitle: title || null
  };
  state.cards.push(card);
  closeModal('add-card');
  renderAll();
  showToast(`已新增卡片「${chartTitle(card, state.data)}」`, 'plus');
  setTimeout(() => {
    const el = document.querySelector(`[data-card-id="${card.id}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 80);
}

/* Drag reorder */
function startCardDrag(e, cardEl) {
  if (!state.editMode) return;
  if (e.button != null && e.button !== 0) return;
  const id = cardEl.dataset.cardId;
  const card = state.cards.find((c) => c.id === id);
  if (!card) return;
  e.preventDefault();
  hideTooltip();
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.innerHTML = `${icon('grip', 15)}<b>${esc(chartTitle(card, state.data))}</b><span>${esc(chartTypeLabel(card.type))}</span>`;
  document.body.appendChild(ghost);
  cardEl.classList.add('dragging');
  const drag = { id, targetId: null, targetEl: null, ghost };
  ui.drag = drag;
  const moveGhost = (x, y) => { ghost.style.transform = `translate3d(${Math.round(x + 16)}px, ${Math.round(y + 14)}px, 0)`; };
  moveGhost(e.clientX, e.clientY);
  const onMove = (ev) => {
    moveGhost(ev.clientX, ev.clientY);
    let found = null;
    const stack = document.elementsFromPoint(ev.clientX, ev.clientY);
    for (let i = 0; i < stack.length; i++) {
      const el = stack[i].closest ? stack[i].closest('#chartGrid .chart-card') : null;
      if (el && el.dataset.cardId !== id) { found = el; break; }
    }
    if (found !== drag.targetEl) {
      if (drag.targetEl) drag.targetEl.classList.remove('drag-target');
      drag.targetEl = found;
      drag.targetId = found ? found.dataset.cardId : null;
      if (found) found.classList.add('drag-target');
    }
  };
  const finish = (cancelled) => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    if (drag.targetEl) drag.targetEl.classList.remove('drag-target');
    cardEl.classList.remove('dragging');
    ghost.remove();
    ui.drag = null;
    if (cancelled) return;
    if (drag.targetId && drag.targetId !== id) {
      const from = state.cards.findIndex((c) => c.id === id);
      const to = state.cards.findIndex((c) => c.id === drag.targetId);
      if (from >= 0 && to >= 0 && from !== to) {
        const [moved] = state.cards.splice(from, 1);
        state.cards.splice(to, 0, moved);
        renderAll();
        showToast('已调整卡片顺序', 'grip');
      }
    }
  };
  const onUp = () => finish(false);
  const onCancel = () => finish(true);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
}

/* ============================================================
   Executive spotlight presentation mode
   ============================================================ */
function fmtShortDate(iso) { return iso ? `${iso.slice(0, 4)}.${iso.slice(5, 7)}.${iso.slice(8, 10)}` : '—'; }
function presentationTopMeta(ctx) {
  const f = state.filters, data = state.data;
  return `<span>${esc(data.shortName || data.name)}</span><i></i><span>口径 ${fmtShortDate(f.start)} — ${fmtShortDate(f.end)}</span><i></i><span>命中 <b>${ctx.filteredRows.length.toLocaleString('en-US')}</b> / ${data.rows.length.toLocaleString('en-US')} 条</span>`;
}
function presentationScopeChips(ctx) {
  const data = ctx.data, f = state.filters;
  const chips = [];
  chips.push({ cls: '', text: `时间 ${fmtShortDate(f.start)}–${fmtShortDate(f.end)}` });
  if (f.preset !== state.defaultPreset) chips.push({ cls: '', text: f.preset === 'custom' ? '自定义区间' : presetLabel(f.preset) });
  Object.entries(f.dims || {}).forEach(([k, vals]) => {
    if (vals && vals.length) chips.push({ cls: '', text: `${dimLabelOf(data, k)}：${vals.length <= 2 ? vals.join('、') : vals[0] + ' 等 ' + vals.length + ' 项'}` });
  });
  if (normalizeSearch(f.search)) chips.push({ cls: '', text: `关键词：${f.search.trim()}` });
  if (f.cross) chips.push({ cls: 'cross', text: `钻取：${f.cross.label}` });
  return chips.map((c) => `<span class="present-scope-chip ${c.cls}">${esc(c.text)}</span>`).join('');
}
function buildPresentationShell() {
  const root = $('#presentationRoot');
  root.innerHTML = `<div class="presentation-root" data-theme="dark" id="presentationSurface" tabindex="-1" role="dialog" aria-modal="true" aria-label="高管聚光灯汇报模式">
    <div class="presentation-backdrop" aria-hidden="true"></div>
    <div class="presentation-aurora" aria-hidden="true"></div>
    <header class="presentation-top">
      <div class="presentation-brand">
        <span class="present-brand-mark">${icon('logo', 22)}</span>
        <div><b>DataDeck BI</b><small>EXECUTIVE SPOTLIGHT BRIEF</small></div>
      </div>
      <div class="presentation-top-meta" id="presentTopMeta"></div>
      <button class="presentation-exit" id="presentExitBtn" type="button">${icon('close', 14)}<span>退出汇报</span><kbd>Esc</kbd></button>
    </header>
    <main class="presentation-stage">
      <section class="presentation-spot-wrap" aria-label="聚光灯图表">
        <div class="presentation-spotlight" id="presentSpotlight"></div>
      </section>
      <aside class="presentation-insight" id="presentInsight" aria-label="核心洞察与汇报批注"></aside>
    </main>
    <footer class="presentation-footer">
      <button class="present-nav-btn" id="presentPrevBtn" type="button">${icon('chevronLeft', 15)}<span>上一张</span></button>
      <div class="present-dots" id="presentDots" role="tablist" aria-label="汇报卡片顺序"></div>
      <div class="present-count" id="presentCount">01 / 06</div>
      <button class="present-nav-btn" id="presentNextBtn" type="button"><span>下一张</span>${icon('chevronRight', 15)}</button>
      <div class="present-hint">使用 ← / → 切换卡片 · 聚光灯自动聚焦当前图表 · 便签可拖动编辑</div>
    </footer>
    <div class="presentation-notes-layer" id="presentNotesLayer"></div>
  </div>`;
}
function currentSlideNotes() {
  const p = ui.presentation;
  const card = state.cards[p.index];
  if (!card) return [];
  return p.notes.filter((n) => n.cardId === card.id);
}
function renderPresentationNotes() {
  const layer = $('#presentNotesLayer');
  if (!layer) return;
  const notes = currentSlideNotes();
  layer.innerHTML = notes.map((n) => `<div class="sticky-note note-c${((n.color - 1) % 3) + 1}" data-note-id="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px">
      <div class="sticky-head" data-note-drag="1">${icon('grip', 12)}<span>汇报便签</span>
        <button type="button" data-note-color="${esc(n.id)}" title="切换便签颜色" aria-label="切换便签颜色"><i></i></button>
        <button type="button" data-note-delete="${esc(n.id)}" title="删除便签" aria-label="删除便签">${icon('close', 11)}</button>
      </div>
      <textarea class="sticky-text" data-note-text="${esc(n.id)}" placeholder="点击输入汇报批注，例如：强调 618 大促峰值与 Q4 冲量节奏…" spellcheck="false">${esc(n.text)}</textarea>
    </div>`).join('');
  layer.querySelectorAll('.sticky-note').forEach((el) => {
    const head = el.querySelector('.sticky-head');
    if (head) head.addEventListener('pointerdown', (e) => startNoteDrag(e, el));
  });
}
function startNoteDrag(e, noteEl) {
  if (e.button != null && e.button !== 0) return;
  if (e.target.closest('button')) return;
  const id = noteEl.dataset.noteId;
  const note = ui.presentation.notes.find((n) => n.id === id);
  if (!note) return;
  e.preventDefault();
  e.stopPropagation();
  hideTooltip();
  const active = document.activeElement;
  if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) active.blur();
  const rect = noteEl.getBoundingClientRect();
  const dx = e.clientX - rect.left, dy = e.clientY - rect.top;
  noteEl.classList.add('dragging');
  const onMove = (ev) => {
    const w = noteEl.offsetWidth || 216, h = noteEl.offsetHeight || 150;
    const x = clamp(Math.round(ev.clientX - dx), 4, Math.max(4, window.innerWidth - w - 4));
    const y = clamp(Math.round(ev.clientY - dy), 4, Math.max(4, window.innerHeight - h - 4));
    note.x = x; note.y = y;
    noteEl.style.left = `${x}px`;
    noteEl.style.top = `${y}px`;
  };
  const onUp = () => {
    noteEl.classList.remove('dragging');
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
}
function addPresentationNote() {
  const p = ui.presentation;
  const card = state.cards[p.index];
  if (!card) return;
  const count = currentSlideNotes().length;
  const note = {
    id: `note-${p.noteSeq++}`, cardId: card.id, text: '',
    color: (p.noteColors++ % 3) + 1, x: 0, y: 0
  };
  note.x = clamp(Math.round(window.innerWidth * 0.58 + (count % 4) * 18), 16, Math.max(16, window.innerWidth - 232));
  note.y = clamp(Math.round(window.innerHeight * 0.57 + (count % 4) * 16), 88, Math.max(88, window.innerHeight - 190));
  p.notes.push(note);
  renderPresentationNotes();
  const ta = document.querySelector(`[data-note-id="${note.id}"] .sticky-text`);
  if (ta) ta.focus();
}
function renderPresentationSlide(animate = false, dir = 'next') {
  const p = ui.presentation;
  if (!p.active) return;
  const data = state.data;
  const cards = state.cards;
  if (!cards.length) { exitPresentation(); return; }
  p.index = clamp(p.index, 0, cards.length - 1);
  const card = cards[p.index];
  const ctx = buildContext();
  const globalInsight = computeGlobalInsight(ctx);
  const slideInsight = computeSlideInsight(card, ctx);
  const surface = $('#presentationSurface');
  if (!surface) return;
  surface.dataset.slideIndex = String(p.index);
  surface.dataset.cardId = card.id;
  const topMeta = $('#presentTopMeta');
  if (topMeta) topMeta.innerHTML = presentationTopMeta(ctx);

  const host = $('#presentSpotlight');
  host.classList.remove('anim-next', 'anim-prev');
  if (animate) {
    void host.offsetWidth;
    host.classList.add(dir === 'prev' ? 'anim-prev' : 'anim-next');
  }
  host.innerHTML = `<article class="present-card" data-present-card-id="${esc(card.id)}" data-present-type="${esc(card.type)}">
      <header class="present-card-head">
        <div class="present-card-heading">
          <span class="present-kicker">${String(p.index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')} · ${esc(chartTypeLabel(card.type))}</span>
          <h3 class="present-title">${esc(chartTitle(card, data))}</h3>
          <p class="present-sub">${esc(chartSubtitle(card, data))}</p>
        </div>
        <div class="present-live-tag"><span class="present-live-dot"></span>LIVE DATA</div>
      </header>
      <div class="present-canvas-wrap"><div class="present-canvas" data-present-canvas="${esc(card.id)}"></div></div>
    </article>`;
  const canvas = host.querySelector('.present-canvas');
  const W = Math.max(320, canvas.clientWidth || 840);
  const H = Math.max(220, canvas.clientHeight || 430);
  ctx.presentation = true;
  ctx.renderSuffix = 'p';
  canvas.innerHTML = renderChart(card, ctx, W, H);

  const aside = $('#presentInsight');
  aside.innerHTML = `<div class="present-insight-top"><span class="present-insight-kicker">CORE INSIGHT · 一句话摘要</span><span class="present-insight-live"><i></i>LIVE</span></div>
    <p class="present-insight-sentence" id="presentGlobalInsight">${esc(globalInsight.sentence || '')}</p>
    <div class="present-insight-divider"></div>
    <div class="present-slide-head"><h4>本页图表解读</h4><span>${String(p.index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}</span></div>
    <p class="present-slide-insight" id="presentSlideInsight">${esc(slideInsight || '')}</p>
    <div class="present-scope-chips">${presentationScopeChips(ctx)}</div>
    <div class="present-notes-head"><span>${icon('note', 14)} 汇报批注便签</span><button type="button" id="presentAddNoteBtn">${icon('plus', 12)} 添加便签</button></div>
    <p class="present-notes-tip">拖动便签顶部可随意摆放，点击便签文字即可编辑；每张卡片各自保留批注。</p>`;

  const dots = $('#presentDots');
  dots.innerHTML = cards.map((c, i) => `<button type="button" class="present-dot${i === p.index ? ' active' : ''}${i < p.index ? ' visited' : ''}" data-present-go="${i}" role="tab" aria-selected="${i === p.index ? 'true' : 'false'}" aria-label="第 ${i + 1} 张：${esc(chartTitle(c, data))}"></button>`).join('');
  $('#presentCount').textContent = `${String(p.index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
  $('#presentPrevBtn').disabled = p.index <= 0;
  $('#presentNextBtn').disabled = p.index >= cards.length - 1;
  renderPresentationNotes();
}
function gotoPresentationSlide(index, dir) {
  const p = ui.presentation;
  if (!p.active) return;
  const n = state.cards.length;
  const next = clamp(index, 0, Math.max(0, n - 1));
  if (next === p.index && dir) return;
  const prevIndex = p.index;
  p.index = next;
  hideTooltip();
  renderPresentationSlide(true, dir || (next < prevIndex ? 'prev' : 'next'));
}
function startPresentation() {
  if (!state.cards.length || state.editMode) return;
  const p = ui.presentation;
  if (p.active) return;
  closePopovers();
  hideTooltip();
  p.active = true;
  p.index = clamp(p.index || 0, 0, state.cards.length - 1);
  p.usedFullscreen = false;
  p.notes = p.notes.filter((n) => state.cards.some((c) => c.id === n.cardId));
  buildPresentationShell();
  document.body.classList.add('presenting');
  renderPresentationSlide(false);
  const surface = $('#presentationSurface');
  if (surface) surface.focus({ preventScroll: true });
  try {
    const rootEl = document.documentElement;
    if (rootEl.requestFullscreen) {
      const res = rootEl.requestFullscreen({ navigationUI: 'hide' });
      if (res && typeof res.then === 'function') {
        res.then(() => {
          if (ui.presentation.active) ui.presentation.usedFullscreen = true;
          else { try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* ignore */ } }
        }).catch(() => {});
      }
    }
  } catch (e) { /* fullscreen unavailable — fixed dark overlay still covers the viewport */ }
}
function exitPresentation() {
  const p = ui.presentation;
  if (!p.active) return;
  p.active = false;
  const wasFull = p.usedFullscreen;
  p.usedFullscreen = false;
  if (wasFull || document.fullscreenElement) {
    try { if (document.fullscreenElement) { const r = document.exitFullscreen(); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* ignore */ }
  }
  const root = $('#presentationRoot');
  if (root) root.innerHTML = '';
  document.body.classList.remove('presenting');
  hideTooltip();
  const btn = $('#presentBtn');
  if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
}
function handlePresentationKeydown(e) {
  const p = ui.presentation;
  if (!p.active) return false;
  const t = e.target;
  const editing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable);
  if (editing) {
    if (e.key === 'Escape') { e.preventDefault(); t.blur(); }
    return true;
  }
  if (e.key === 'ArrowRight') { e.preventDefault(); gotoPresentationSlide(p.index + 1, 'next'); return true; }
  if (e.key === 'ArrowLeft') { e.preventDefault(); gotoPresentationSlide(p.index - 1, 'prev'); return true; }
  if (e.key === 'Escape') { e.preventDefault(); exitPresentation(); return true; }
  if (e.key === 'Home') { e.preventDefault(); gotoPresentationSlide(0, 'prev'); return true; }
  if (e.key === 'End') { e.preventDefault(); gotoPresentationSlide(state.cards.length - 1, 'next'); return true; }
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); addPresentationNote(); return true; }
  return true;
}

/* ============================================================
   Phase 3 event wiring
   ============================================================ */
let presentationResizeTimer = null;
function attachPhase3Events() {
  // CSV modal
  $('#importCsvBtn').addEventListener('click', openCsvModal);
  $('#csvDropZone').addEventListener('click', () => $('#csvFileInput').click());
  $('#csvDropZone').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#csvFileInput').click(); }
  });
  $('#csvFileInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) readCsvFile(file);
  });
  const dropZone = $('#csvDropZone');
  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', (e) => { if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-over'); });
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) readCsvFile(file);
  });
  document.addEventListener('dragover', (e) => { if (ui.activeModal === 'csv') e.preventDefault(); });
  document.addEventListener('drop', (e) => { if (ui.activeModal === 'csv') e.preventDefault(); });
  // Dropping anywhere on the open CSV dialog also accepts the file (not only the dashed zone)
  const csvDialog = $('#csvModal .modal');
  csvDialog.addEventListener('dragover', (e) => { if (ui.activeModal !== 'csv') return; e.preventDefault(); dropZone.classList.add('drag-over'); });
  csvDialog.addEventListener('dragleave', (e) => { if (ui.activeModal !== 'csv') return; if (!csvDialog.contains(e.relatedTarget)) dropZone.classList.remove('drag-over'); });
  csvDialog.addEventListener('drop', (e) => {
    if (ui.activeModal !== 'csv') return;
    e.preventDefault(); e.stopPropagation();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) readCsvFile(file);
  });
  $('#csvSampleBtn').addEventListener('click', () => {
    $('#csvText').value = SAMPLE_CSV;
    parseCsvFromText(SAMPLE_CSV, '示例订单数据.csv');
  });
  $('#csvParseBtn').addEventListener('click', () => {
    parseCsvFromText($('#csvText').value, ui.csv.filename || '粘贴数据.csv');
  });
  $('#csvFields').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-csv-col-type]');
    if (sel) handleCsvTypeChange(Number(sel.dataset.csvColType), sel.value);
  });
  $('#csvApplyBtn').addEventListener('click', applyCsvImport);

  // Export
  $('#exportCsvBtn').addEventListener('click', () => exportFilteredRows('top'));

  // Pivot modal
  $('#pivotBtn').addEventListener('click', openPivotModal);
  $('#pivotModal').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-pivot-tab]');
    if (tab) { ui.pivot.tab = tab.dataset.pivotTab; renderPivot(); }
  });
  $('#pivotRowDim').addEventListener('change', (e) => { ui.pivot.rowDim = e.target.value; renderPivot(); });
  $('#pivotColDim').addEventListener('change', (e) => { ui.pivot.colDim = e.target.value; renderPivot(); });
  $('#pivotMetric').addEventListener('change', (e) => { ui.pivot.metric = e.target.value; renderPivot(); });
  $('#pivotExportBtn').addEventListener('click', () => exportFilteredRows('pivot'));

  // Edit mode + card editor
  $('#editToggleBtn').addEventListener('click', () => setEditMode(!state.editMode));
  $('#finishEditBtn').addEventListener('click', () => setEditMode(false));
  $('#addCardBtn').addEventListener('click', openAddCardModal);
  $('#chartGrid').addEventListener('change', (e) => {
    const el = e.target.closest('[data-card-edit]');
    if (el && el.tagName === 'SELECT') handleCardEditChange(el);
  });
  $('#chartGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-card-edit]');
    if (btn) handleCardEditClick(btn);
  });
  $('#chartGrid').addEventListener('pointerdown', (e) => {
    if (!state.editMode) return;
    const handle = e.target.closest('[data-drag-handle]');
    const titleArea = e.target.closest('.card-title-wrap');
    if (!handle && !titleArea) return;
    const cardEl = e.target.closest('#chartGrid .chart-card');
    if (cardEl) startCardDrag(e, cardEl);
  });

  // Add-card modal controls
  $('#addCardType').addEventListener('change', () => updateAddCardForm(true));
  $('#addCardMetric').addEventListener('change', () => updateAddCardForm(false));
  $('#addCardDim').addEventListener('change', () => updateAddCardForm(false));
  $('#addCardSpan').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-span]');
    if (!b) return;
    ui.addCard.span = Number(b.dataset.span) === 2 ? 2 : 1;
    setAddCardSeg('#addCardSpan', ui.addCard.span);
  });
  $('#addCardH').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-h]');
    if (!b) return;
    ui.addCard.h = Number(b.dataset.h) === 2 ? 2 : 1;
    setAddCardSeg('#addCardH', ui.addCard.h);
  });
  $('#addCardConfirm').addEventListener('click', confirmAddCard);
  $('#addCardTitleInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); confirmAddCard(); } });

  // Shared modal close controls
  $$('[data-close-modal]').forEach((el) => el.addEventListener('click', () => closeModal(el.dataset.closeModal)));

  // Presentation controls
  $('#presentBtn').addEventListener('click', startPresentation);
  const presRoot = $('#presentationRoot');
  presRoot.addEventListener('click', (e) => {
    if (!ui.presentation.active) return;
    if (e.target.closest('#presentExitBtn')) { exitPresentation(); return; }
    if (e.target.closest('#presentPrevBtn')) { gotoPresentationSlide(ui.presentation.index - 1, 'prev'); return; }
    if (e.target.closest('#presentNextBtn')) { gotoPresentationSlide(ui.presentation.index + 1, 'next'); return; }
    const dot = e.target.closest('[data-present-go]');
    if (dot) { gotoPresentationSlide(Number(dot.dataset.presentGo)); return; }
    if (e.target.closest('#presentAddNoteBtn')) { addPresentationNote(); return; }
    const del = e.target.closest('[data-note-delete]');
    if (del) {
      const id = del.dataset.noteDelete;
      ui.presentation.notes = ui.presentation.notes.filter((n) => n.id !== id);
      renderPresentationNotes();
      return;
    }
    const col = e.target.closest('[data-note-color]');
    if (col) {
      const note = ui.presentation.notes.find((n) => n.id === col.dataset.noteColor);
      if (note) { note.color = (note.color % 3) + 1; renderPresentationNotes(); }
    }
  });
  presRoot.addEventListener('input', (e) => {
    const ta = e.target.closest('[data-note-text]');
    if (!ta) return;
    const note = ui.presentation.notes.find((n) => n.id === ta.dataset.noteText);
    if (note) note.text = ta.value;
  });
  document.addEventListener('keydown', (e) => {
    if (handlePresentationKeydown(e)) return;
    if (e.key === 'Escape' && ui.activeModal) { e.preventDefault(); closeActiveModal(); }
  });
  document.addEventListener('fullscreenchange', () => {
    const p = ui.presentation;
    if (!p.active) return;
    if (p.usedFullscreen && !document.fullscreenElement) {
      p.usedFullscreen = false;
      exitPresentation();
    }
  });
  window.addEventListener('resize', () => {
    if (!ui.presentation.active) return;
    clearTimeout(presentationResizeTimer);
    presentationResizeTimer = setTimeout(() => { if (ui.presentation.active) renderPresentationSlide(false); }, 140);
  });
}