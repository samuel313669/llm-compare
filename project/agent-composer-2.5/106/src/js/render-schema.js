/* ============================================================
   JSON Schema 源码态：深色代码编辑器（行号 + 语法着色）、实时校验、
   应用到画布双向同步、格式化 / 重置 / 复制 / 导入导出
   ============================================================ */

function ensureSchemaDraft() {
  if (state.schemaDraft === null || state.schemaDraft === undefined) {
    state.schemaDraft = schemaToJSON(state.schema);
    state.schemaDirty = false;
    state.schemaStatus = 'synced';
    state.schemaErrors = [];
  }
}

/** 分析当前 Schema 文本草稿：返回 { status, errors, raw }；并同步 state 中的草稿状态 */
function analyzeSchemaDraft(text, syncState = true) {
  const draft = String(text ?? '');
  const canonical = schemaToJSON(state.schema);
  const res = { status: 'synced', errors: [], raw: null, dirty: draft !== canonical };
  let raw;
  try {
    raw = JSON.parse(draft);
  } catch (err) {
    let msg = err && err.message ? err.message : '无法解析 JSON';
    res.status = 'syntax';
    res.errors = [`JSON 语法错误：${msg}`];
    res.raw = null;
    if (syncState) {
      state.schemaDirty = true;
      state.schemaStatus = res.status;
      state.schemaErrors = res.errors.slice();
    }
    return res;
  }
  if (raw === null) {
    res.status = 'invalid';
    res.errors = ['Schema 根节点必须是一个 JSON 对象'];
    res.raw = null;
    if (syncState) {
      state.schemaDirty = true;
      state.schemaStatus = res.status;
      state.schemaErrors = res.errors.slice();
    }
    return res;
  }
  let errs = [];
  try {
    errs = validateSchemaRaw(raw);
  } catch (e) {
    errs = [`Schema 解析异常：${e && e.message ? e.message : String(e)}`];
  }
  res.raw = raw;
  res.status = errs.length ? 'invalid' : (res.dirty ? 'pending' : 'synced');
  res.errors = errs;
  if (syncState) {
    state.schemaDirty = res.dirty;
    state.schemaStatus = res.status;
    state.schemaErrors = errs.slice();
  }
  return res;
}

function computeSchemaStats() {
  const draft = state.schemaDraft !== null && state.schemaDraft !== undefined ? state.schemaDraft : schemaToJSON(state.schema);
  let raw = null;
  try { raw = JSON.parse(draft); } catch (e) { raw = null; }
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : state.schema;
  const fields = Array.isArray(base.fields) ? base.fields : [];
  const rules = Array.isArray(base.rules) ? base.rules : [];
  const dataFields = fields.filter((f) => f && f.type !== 'section').length;
  const sections = fields.filter((f) => f && f.type === 'section').length;
  const subtables = fields.filter((f) => f && f.type === 'subtable').length;
  const enabledRules = rules.filter((r) => r && r.enabled !== false).length;
  const lines = draft.split('\n').length;
  return {
    fields: fields.length,
    dataFields,
    sections,
    subtables,
    rules: rules.length,
    enabledRules,
    chars: draft.length,
    lines
  };
}

function schemaStatusMeta(status) {
  if (status === 'pending') return { key: 'pending', icon: 'edit', label: '有未应用的修改', cls: 'is-pending' };
  if (status === 'syntax') return { key: 'syntax', icon: 'alertCircle', label: 'JSON 语法错误', cls: 'is-error' };
  if (status === 'invalid') return { key: 'invalid', icon: 'alertCircle', label: 'Schema 校验未通过', cls: 'is-error' };
  return { key: 'synced', icon: 'checkCircle', label: '已与画布同步', cls: 'is-synced' };
}

function renderSchemaErrorsHtml(status, errors) {
  const list = Array.isArray(errors) ? errors : [];
  if (status === 'synced') {
    return `<div class="schema-ok-strip">
      <span class="schema-ok-ico">${icon('checkCircle', 16)}</span>
      <div><b>Schema 语法与结构校验通过</b><p>当前源码与设计态画布、填写预览态完全同步。</p></div>
    </div>`;
  }
  if (status === 'pending') {
    return `<div class="schema-pending-strip">
      <span class="schema-ok-ico">${icon('edit', 16)}</span>
      <div><b>Schema 合法，存在尚未应用的修改</b><p>点击右上角「应用到画布」或按 Ctrl + S，即可将源码改动同步到设计态与填写预览态（支持 Ctrl + Z 撤销）。</p></div>
    </div>`;
  }
  return `<div class="schema-err-box" role="alert">
    <div class="schema-err-head">
      <span class="schema-err-ico">${icon('alert', 15)}</span>
      <b>发现 ${list.length} 项问题，暂无法应用到画布</b>
      <span>请按下方提示修正 JSON 源码</span>
    </div>
    <ul class="schema-err-list" id="schemaErrorList">
      ${list.map((msg, i) => `<li class="schema-err-item"><span class="se-idx">${i + 1}</span><span class="se-msg">${esc(msg)}</span></li>`).join('')}
    </ul>
  </div>`;
}

function renderSchemaSideHtml(stats, status) {
  const meta = schemaStatusMeta(status);
  return `
    <div class="schema-card">
      <div class="schema-card-head"><span class="schema-card-ico">${icon('layers', 14)}</span><b>Schema 概览</b></div>
      <div class="schema-stat-grid">
        <div class="ss-cell"><span>组件总数</span><b data-sstat="fields">${stats.fields}</b></div>
        <div class="ss-cell"><span>数据字段</span><b data-sstat="dataFields">${stats.dataFields}</b></div>
        <div class="ss-cell"><span>分组标题</span><b data-sstat="sections">${stats.sections}</b></div>
        <div class="ss-cell"><span>明细子表</span><b data-sstat="subtables">${stats.subtables}</b></div>
        <div class="ss-cell"><span>联动规则</span><b data-sstat="rules">${stats.rules}</b></div>
        <div class="ss-cell"><span>启用规则</span><b data-sstat="enabledRules">${stats.enabledRules}</b></div>
        <div class="ss-cell"><span>源码字符</span><b data-sstat="chars">${stats.chars}</b></div>
        <div class="ss-cell"><span>源码行数</span><b data-sstat="lines">${stats.lines}</b></div>
      </div>
    </div>
    <div class="schema-card">
      <div class="schema-card-head"><span class="schema-card-ico">${icon('target', 14)}</span><b>同步状态</b></div>
      <div class="schema-sync-row">
        <span class="schema-sync-dot ${meta.cls}"></span>
        <div><b class="schema-sync-label">${meta.label}</b><p class="schema-sync-desc">${status === 'synced' ? '画布 ⇄ Schema 双向一致' : status === 'pending' ? '修改尚未写入画布' : '修正错误后可应用到画布'}</p></div>
      </div>
      <div class="schema-sync-steps">
        <div class="ss-step${status === 'synced' ? ' is-ok' : ''}"><i>1</i><span>编辑 JSON 源码（实时语法着色与校验）</span></div>
        <div class="ss-step${status === 'pending' ? ' is-now' : ''}"><i>2</i><span>点击「应用到画布」写入设计态与预览态</span></div>
        <div class="ss-step${status === 'synced' ? ' is-ok' : ''}"><i>3</i><span>可 Ctrl + Z 撤销 / 导出 .json 备份</span></div>
      </div>
    </div>
    <div class="schema-card schema-card-tips">
      <div class="schema-card-head"><span class="schema-card-ico">${icon('info', 14)}</span><b>编辑提示</b></div>
      <ul class="schema-tip-list">
        <li>支持修改 <code>name</code>、<code>fields</code>、<code>rules</code>、<code>submitText</code> 等全部配置。</li>
        <li><kbd>Tab</kbd> 插入 2 个空格，<kbd>Shift</kbd> + <kbd>Tab</kbd> 减少缩进。</li>
        <li><kbd>Ctrl</kbd> + <kbd>S</kbd> 或 <kbd>Ctrl</kbd> + <kbd>Enter</kbd> 快速应用到画布。</li>
        <li>公式仅支持安全表达式（<code>SUM</code> / <code>DIFF_DAYS</code> / 四则运算），不会执行 <code>eval</code>。</li>
        <li>导入 / 导出使用标准 JSON 文件，导入非法文件不会覆盖当前画布。</li>
      </ul>
    </div>
  `;
}

function renderSchemaView() {
  const el = $('#schemaPane');
  if (!el) return;
  ensureSchemaDraft();
  const draft = state.schemaDraft;
  const status = state.schemaStatus || 'synced';
  const errors = state.schemaErrors || [];
  const meta = schemaStatusMeta(status);
  const stats = computeSchemaStats();
  const lines = Math.max(1, draft.split('\n').length);
  let gutterHtml = '';
  for (let i = 1; i <= lines; i++) gutterHtml += `<div class="sg-line">${i}</div>`;
  const canApply = status === 'pending';
  const canReset = state.schemaDirty || status !== 'synced';

  el.dataset.schemaStatus = status;
  el.innerHTML = `
    <div class="schema-toolbar">
      <div class="schema-tb-left">
        <span class="schema-tb-badge">${icon('fileJson', 15)}<span>JSON Schema 源码态</span></span>
        <span class="schema-status-chip ${meta.cls}" id="schemaStatusChip" data-status="${status}">${icon(meta.icon, 13)}<span>${esc(meta.label)}</span></span>
        <span class="schema-tb-meta">
          <span class="tb-chip">${icon('code', 13)} <b data-sstat="chars">${stats.chars}</b> 字符</span>
          <span class="tb-chip">${icon('sections', 13)} <b data-sstat="lines">${stats.lines}</b> 行</span>
        </span>
      </div>
      <div class="schema-tb-right">
        <button type="button" class="btn btn-ghost btn-sm" data-action="format-schema" title="使用 2 空格缩进重新排版 JSON">${icon('sliders', 14)} 格式化</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="reset-schema" id="resetSchemaBtn"${canReset ? '' : ' disabled'} title="放弃草稿修改，恢复为当前画布的 Schema">${icon('reset', 14)} 重置</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="copy-schema" title="复制当前 Schema 文本">${icon('copy', 14)} 复制</button>
        <button type="button" class="btn btn-outline btn-sm" data-action="import-json" title="从本地 .json 文件导入 Schema">${icon('upload', 14)} 导入 JSON</button>
        <button type="button" class="btn btn-outline btn-sm" data-action="export-json" title="导出当前画布为 .json 文件">${icon('download', 14)} 导出 .json</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="apply-schema" id="applySchemaBtn"${canApply ? '' : ' disabled'} title="将源码应用到画布（Ctrl+S）">${icon('checkCircle', 14)} 应用到画布</button>
      </div>
    </div>
    <div class="schema-body">
      <div class="schema-main">
        <div class="schema-editor-shell" id="schemaEditorShell">
          <div class="schema-gutter" id="schemaGutter" aria-hidden="true">${gutterHtml}</div>
          <div class="schema-code-area">
            <pre class="schema-highlight" id="schemaHighlight" aria-hidden="true"><code id="schemaHighlightCode">${highlightJSON(draft)}</code></pre>
            <textarea id="schemaEditor" class="schema-textarea" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="JSON Schema 源码编辑器">${esc(draft)}</textarea>
          </div>
        </div>
        <div class="schema-errors" id="schemaErrors">${renderSchemaErrorsHtml(status, errors)}</div>
      </div>
      <aside class="schema-side" id="schemaSide">${renderSchemaSideHtml(stats, status)}</aside>
    </div>
  `;

  const ed = $('#schemaEditor');
  if (ed) {
    ed.addEventListener('keydown', handleSchemaEditorKeyDown);
    ed.addEventListener('scroll', syncSchemaEditorScroll);
    syncSchemaEditorScroll();
  }
}

/** 编辑中的定点刷新：不重建 textarea，保持输入焦点与光标位置 */
function refreshSchemaChrome() {
  const pane = $('#schemaPane');
  if (!pane) return;
  const draft = state.schemaDraft !== null && state.schemaDraft !== undefined ? state.schemaDraft : '';
  const status = state.schemaStatus || 'synced';
  const errors = state.schemaErrors || [];
  const meta = schemaStatusMeta(status);
  const stats = computeSchemaStats();
  pane.dataset.schemaStatus = status;

  const codeEl = $('#schemaHighlightCode');
  if (codeEl) codeEl.innerHTML = highlightJSON(draft);
  const gutter = $('#schemaGutter');
  if (gutter) {
    let html = '';
    const lines = Math.max(1, draft.split('\n').length);
    for (let i = 1; i <= lines; i++) html += `<div class="sg-line">${i}</div>`;
    gutter.innerHTML = html;
  }
  const chip = $('#schemaStatusChip');
  if (chip) {
    chip.className = `schema-status-chip ${meta.cls}`;
    chip.dataset.status = status;
    chip.innerHTML = `${icon(meta.icon, 13)}<span>${esc(meta.label)}</span>`;
  }
  $$('[data-sstat]', pane).forEach((el) => {
    const k = el.dataset.sstat;
    if (stats[k] !== undefined) el.textContent = String(stats[k]);
  });
  const errBox = $('#schemaErrors');
  if (errBox) errBox.innerHTML = renderSchemaErrorsHtml(status, errors);
  const applyBtn = $('#applySchemaBtn');
  if (applyBtn) applyBtn.disabled = status !== 'pending';
  const resetBtn = $('#resetSchemaBtn');
  if (resetBtn) resetBtn.disabled = !(state.schemaDirty || status !== 'synced');

  const syncLabel = $('.schema-sync-label', pane);
  if (syncLabel) syncLabel.textContent = meta.label;
  const syncDesc = $('.schema-sync-desc', pane);
  if (syncDesc) syncDesc.textContent = status === 'synced' ? '画布 ⇄ Schema 双向一致' : status === 'pending' ? '修改尚未写入画布' : '修正错误后可应用到画布';
  const dot = $('.schema-sync-dot', pane);
  if (dot) dot.className = `schema-sync-dot ${meta.cls}`;
  const steps = $$('.ss-step', pane);
  if (steps.length >= 3) {
    steps[0].classList.toggle('is-ok', status === 'synced');
    steps[1].classList.toggle('is-now', status === 'pending');
    steps[2].classList.toggle('is-ok', status === 'synced');
  }
  syncSchemaEditorScroll();
}

function syncSchemaEditorScroll() {
  const ed = $('#schemaEditor');
  if (!ed) return;
  const pre = $('#schemaHighlight');
  if (pre) {
    pre.scrollTop = ed.scrollTop;
    pre.scrollLeft = ed.scrollLeft;
  }
  const gutter = $('#schemaGutter');
  if (gutter) gutter.scrollTop = ed.scrollTop;
}

/* ---------------- 草稿操作 ---------------- */

function formatSchemaDraft() {
  if (state.schemaDraft === null || state.schemaDraft === undefined) ensureSchemaDraft();
  let raw;
  try {
    raw = JSON.parse(state.schemaDraft);
  } catch (err) {
    analyzeSchemaDraft(state.schemaDraft, true);
    refreshSchemaChrome();
    showToast('JSON 语法错误，无法格式化，请先修正红色错误', 'error', 3000);
    return;
  }
  state.schemaDraft = JSON.stringify(raw, null, 2);
  const ed = $('#schemaEditor');
  if (ed) ed.value = state.schemaDraft;
  analyzeSchemaDraft(state.schemaDraft, true);
  refreshSchemaChrome();
  showToast('已格式化 JSON（2 空格缩进）', 'info', 1800);
}

function resetSchemaDraft() {
  state.schemaDraft = schemaToJSON(state.schema);
  state.schemaDirty = false;
  state.schemaStatus = 'synced';
  state.schemaErrors = [];
  renderSchemaView();
  showToast('已重置为当前画布的 Schema', 'info', 2000);
}

function copySchemaDraft() {
  if (state.schemaDraft === null || state.schemaDraft === undefined) ensureSchemaDraft();
  const text = state.schemaDraft;
  try {
    Promise.resolve(copyToClipboard(text)).then(() => {
      showToast('Schema JSON 已复制到剪贴板', 'success', 1800);
    }).catch(() => {
      showToast('复制失败，请手动选择文本复制', 'error', 2200);
    });
  } catch (e) {
    showToast('复制失败，请手动选择文本复制', 'error', 2200);
  }
}

function detectTemplateId(schema) {
  const target = JSON.stringify(schema);
  for (const t of TEMPLATE_DEFS) {
    try {
      const norm = normalizeSchema(cloneTemplateSchema(t.id));
      if (JSON.stringify(norm) === target) return t.id;
    } catch (e) { /* noop */ }
  }
  return '';
}

function applySchemaDraft() {
  if (state.schemaDraft === null || state.schemaDraft === undefined) ensureSchemaDraft();
  const res = analyzeSchemaDraft(state.schemaDraft, true);
  if (res.errors.length) {
    refreshSchemaChrome();
    const box = $('#schemaErrors');
    if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    showToast(`Schema 校验未通过（${res.errors.length} 项问题），请修正后再应用`, 'error', 3200);
    return;
  }
  if (res.status === 'synced') {
    refreshSchemaChrome();
    showToast('当前源码与画布完全一致，无需应用', 'info', 2000);
    return;
  }
  const nextSchema = normalizeSchema(res.raw);
  pushHistory(null);
  state.schema = nextSchema;
  state.templateId = detectTemplateId(nextSchema);
  state.ruleModal = null;
  state.modal = null;
  afterSchemaMutation();
  // afterSchemaMutation 会清空草稿，这里基于归一化后的 Schema 重建规范文本
  state.schemaDraft = schemaToJSON(state.schema);
  state.schemaDirty = false;
  state.schemaStatus = 'synced';
  state.schemaErrors = [];
  renderModal();
  renderTopbar();
  if (state.view === 'schema') {
    ensureSchemaDraft();
    renderSchemaView();
  } else if (state.view === 'preview') {
    ensurePreviewFresh();
    renderPreviewView(true);
  } else {
    renderDesignPane();
    renderInspector(true);
  }
  const ruleCount = state.schema.rules.length;
  showToast(`已应用到画布：${state.schema.fields.length} 个组件 · ${ruleCount} 条联动规则，设计态与预览态已同步`, 'success', 2600);
}

/* ---------------- 导入 / 导出 ---------------- */

function exportSchemaJson() {
  const json = schemaToJSON(state.schema);
  const filename = `${safeFilename(state.schema.name)}.json`;
  downloadText(filename, json + '\n');
  showToast(`已导出 ${filename}`, 'success', 2200);
}

function importSchemaText(text, sourceName = '') {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    showToast(`导入失败：JSON 语法错误 —— ${err && err.message ? err.message : '无法解析'}`, 'error', 3600);
    return false;
  }
  let errs = [];
  try { errs = validateSchemaRaw(raw); } catch (e) { errs = [`Schema 解析异常：${e && e.message ? e.message : String(e)}`]; }
  if (errs.length) {
    showToast(`导入失败：${errs[0]}${errs.length > 1 ? `（共 ${errs.length} 项问题）` : ''}`, 'error', 3800);
    return false;
  }
  const nextSchema = normalizeSchema(raw);
  pushHistory(null);
  state.schema = nextSchema;
  state.templateId = detectTemplateId(nextSchema);
  state.selectedId = null;
  state.inspectorTab = 'props';
  state.ruleModal = null;
  state.modal = null;
  afterSchemaMutation();
  renderModal();
  renderTopbar();
  if (state.view !== 'design') {
    setView('design', true);
  } else {
    renderDesignPane();
    renderInspector(true);
  }
  const src = sourceName ? `（${sourceName}）` : '';
  showToast(`导入成功${src}：${state.schema.name} · ${state.schema.fields.length} 个组件 · ${state.schema.rules.length} 条规则`, 'success', 2800);
  return true;
}