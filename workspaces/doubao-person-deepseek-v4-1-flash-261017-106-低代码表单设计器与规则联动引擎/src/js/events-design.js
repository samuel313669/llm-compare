/* ============================================================
   设计态交互：视图切换、模板、组件库添加/拖拽、画布选中/排序/复制/删除、
   属性检查器实时绑定、规则列表启停/删除、撤销重做
   ============================================================ */

function setView(view, force = false) {
  if (!['design', 'preview', 'schema'].includes(view)) return;
  if (!force && state.view === view) return;
  state.templateMenuOpen = false;
  state.view = view;
  document.body.dataset.view = view;
  const previewPane = $('#previewPane');
  const schemaPane = $('#schemaPane');
  const designPane = $('#designPane');
  const palette = $('#palette');
  const inspector = $('#inspector');
  const isDesign = view === 'design';
  if (previewPane) previewPane.setAttribute('aria-hidden', String(view !== 'preview'));
  if (schemaPane) schemaPane.setAttribute('aria-hidden', String(view !== 'schema'));
  if (designPane) designPane.setAttribute('aria-hidden', String(!isDesign));
  if (palette) palette.setAttribute('aria-hidden', String(!isDesign));
  if (inspector) inspector.setAttribute('aria-hidden', String(!isDesign));
  hideDropIndicator();
  if (view === 'preview') {
    ensurePreviewFresh();
    renderPreviewView(true);
  } else if (view === 'schema') {
    ensureSchemaDraft();
    renderSchemaView();
  } else {
    renderDesignPane();
    renderInspector(false);
  }
  renderTopbar();
}

/* ---------------- 模板与清空 ---------------- */

function applyTemplate(tid, isReload = false) {
  const tpl = getTemplateById(tid);
  pushHistory(null);
  state.schema = normalizeSchema(cloneTemplateSchema(tid));
  state.templateId = tid;
  state.selectedId = null;
  state.inspectorTab = 'props';
  state.templateMenuOpen = false;
  state.ruleModal = null;
  state.modal = null;
  afterSchemaMutation();
  clearExprCache();
  renderModal();
  renderTopbar();
  if (state.view === 'preview') {
    ensurePreviewFresh();
    renderPreviewView(true);
  } else if (state.view === 'schema') {
    ensureSchemaDraft();
    renderSchemaView();
  } else {
    renderDesignPane();
    renderInspector(true);
  }
  showToast(isReload ? `已重置为「${tpl.name}」模板初始版本` : `已切换模板：${tpl.name}`, 'success');
}

function doClearBlank() {
  pushHistory(null);
  state.schema = makeBlankSchema();
  state.templateId = '';
  state.selectedId = null;
  state.inspectorTab = 'props';
  state.ruleModal = null;
  afterSchemaMutation();
  clearExprCache();
  renderModal();
  renderTopbar();
  if (state.view !== 'design') setView('design', true);
  else {
    renderDesignPane();
    renderInspector(true);
  }
  showToast('已清空白纸，可开始自由搭建', 'success');
}

/* ---------------- 字段增删改移 ---------------- */

function selectField(id) {
  if (!id || !getFieldById(state.schema, id)) return;
  const changed = state.selectedId !== id;
  state.selectedId = id;
  if (changed) state.inspectorTab = 'props';
  renderCanvas();
  renderInspector(changed);
}

function deselectField() {
  if (!state.selectedId) return;
  state.selectedId = null;
  state.inspectorTab = 'props';
  renderCanvas();
  renderInspector(true);
}

function addFieldToSchema(type, insertIndex = null) {
  if (!FIELD_TYPES.includes(type)) return;
  const schema = state.schema;
  const f = createField(schema, type);
  pushHistory(null);
  if (insertIndex === null || insertIndex === undefined || insertIndex < 0 || insertIndex > schema.fields.length) {
    schema.fields.push(f);
  } else {
    schema.fields.splice(insertIndex, 0, f);
  }
  state.selectedId = f.id;
  state.inspectorTab = 'props';
  afterSchemaMutation();
  if (state.view !== 'design') setView('design', true);
  else {
    renderCanvas();
    renderInspector(true);
  }
  renderTopbar();
  requestAnimationFrame(() => {
    const card = document.querySelector(`.fcard[data-field-id="${f.id}"]`);
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  showToast(`已添加「${FIELD_META[type].name}」组件`, 'success', 1800);
}

function setFieldWidth(width) {
  const field = getSelectedField();
  if (!field || field.type === 'section') return;
  const w = width === 50 ? 50 : 100;
  if (field.width === w) return;
  pushHistory(null);
  field.width = w;
  afterSchemaMutation();
  renderCanvas();
  renderInspector(false);
  showToast(`已切换为${w === 50 ? '半宽 50%' : '整行 100%'}`, 'info', 1500);
}

function moveFieldBy(delta) {
  const field = getSelectedField();
  if (!field) return;
  const fields = state.schema.fields;
  const idx = fields.findIndex((f) => f.id === field.id);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= fields.length) return;
  pushHistory(null);
  const tmp = fields[idx];
  fields[idx] = fields[target];
  fields[target] = tmp;
  afterSchemaMutation();
  renderCanvas();
  requestAnimationFrame(() => {
    const card = document.querySelector(`.fcard[data-field-id="${field.id}"]`);
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}

function duplicateFieldById(fieldId) {
  const fields = state.schema.fields;
  const idx = fields.findIndex((f) => f.id === fieldId);
  if (idx < 0) return;
  const copy = cloneFieldForDuplicate(state.schema, fields[idx]);
  pushHistory(null);
  fields.splice(idx + 1, 0, copy);
  state.selectedId = copy.id;
  state.inspectorTab = 'props';
  afterSchemaMutation();
  renderCanvas();
  renderInspector(true);
  renderTopbar();
  requestAnimationFrame(() => {
    const card = document.querySelector(`.fcard[data-field-id="${copy.id}"]`);
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  showToast(`已复制字段「${fields[idx].label}」`, 'success', 1800);
}

function deleteFieldById(fieldId) {
  const field = getFieldById(state.schema, fieldId);
  if (!field) return;
  const label = field.label;
  pushHistory(null);
  const res = deleteFieldCascade(state.schema, fieldId);
  if (state.selectedId === fieldId) state.selectedId = null;
  afterSchemaMutation();
  renderCanvas();
  renderInspector(true);
  renderTopbar();
  const extra = res.rulesChanged ? `，并清理 ${res.rulesChanged} 条相关联动规则` : '';
  showToast(`已删除「${label}」${extra} · Ctrl+Z 可撤销`, 'info', 2400);
}

function reorderFieldTo(fieldId, dropIndex) {
  const fields = state.schema.fields;
  const from = fields.findIndex((f) => f.id === fieldId);
  if (from < 0) return;
  let target = dropIndex;
  if (target > from) target -= 1;
  if (target === from || target < 0 || target > fields.length - 1) return;
  pushHistory(null);
  const [item] = fields.splice(from, 1);
  fields.splice(target, 0, item);
  afterSchemaMutation();
  renderCanvas();
  renderInspector(false);
}

/* ---------------- 组件库与画布拖拽 ---------------- */

function cleanupDragState() {
  hideDropIndicator();
  $$('.is-dragging', $('#designPane')).forEach((n) => n.classList.remove('is-dragging'));
  $$('.fcard[draggable="true"]', $('#designPane')).forEach((n) => {
    n.removeAttribute('draggable');
    delete n.dataset.armed;
  });
  state.drag = { kind: null, type: null, fieldId: null, dropIndex: -1 };
}

function handlePaletteDragStart(e) {
  const item = e.target.closest ? e.target.closest('.palette-item') : null;
  if (!item) return;
  const type = item.dataset.paletteType;
  state.drag = { kind: 'palette', type, fieldId: null, dropIndex: -1 };
  try {
    e.dataTransfer.setData('text/plain', `ff-type:${type}`);
    e.dataTransfer.effectAllowed = 'copy';
  } catch (err) { /* noop */ }
  item.classList.add('is-dragging');
}

function handlePaletteDragEnd() {
  cleanupDragState();
}

function handleCanvasMouseDown(e) {
  const handle = e.target.closest ? e.target.closest('[data-drag-handle]') : null;
  if (!handle) return;
  const card = handle.closest('.fcard');
  if (!card) return;
  card.setAttribute('draggable', 'true');
  card.dataset.armed = '1';
}

function handleCanvasDragStart(e) {
  const card = e.target.closest ? e.target.closest('.fcard') : null;
  if (!card || card.dataset.armed !== '1') {
    if (card && state.drag.kind !== 'palette') e.preventDefault();
    return;
  }
  const fieldId = card.dataset.fieldId;
  const idx = state.schema.fields.findIndex((f) => f.id === fieldId);
  if (idx < 0) { e.preventDefault(); return; }
  state.drag = { kind: 'reorder', type: null, fieldId, dropIndex: -1 };
  try {
    e.dataTransfer.setData('text/plain', `ff-field:${fieldId}`);
    e.dataTransfer.effectAllowed = 'move';
  } catch (err) { /* noop */ }
  setTimeout(() => card.classList.add('is-dragging'), 0);
}

function handleCanvasDragEnd() {
  cleanupDragState();
}

function handleCanvasDragOver(e) {
  const kind = state.drag.kind;
  if (kind !== 'palette' && kind !== 'reorder') return;
  e.preventDefault();
  try { e.dataTransfer.dropEffect = kind === 'palette' ? 'copy' : 'move'; } catch (err) { /* noop */ }
  const idx = computeDropIndex(e.clientX, e.clientY);
  if (kind === 'reorder') {
    const from = state.schema.fields.findIndex((f) => f.id === state.drag.fieldId);
    if (idx === from || idx === from + 1) {
      state.drag.dropIndex = -1;
      hideDropIndicator();
      return;
    }
  }
  state.drag.dropIndex = idx;
  positionDropIndicator(idx);
  const sc = $('#canvasScroll');
  if (sc) {
    const r = sc.getBoundingClientRect();
    if (e.clientY > r.bottom - 70) sc.scrollTop += 16;
    else if (e.clientY < r.top + 70) sc.scrollTop = Math.max(0, sc.scrollTop - 16);
  }
}

function handleCanvasDrop(e) {
  const kind = state.drag.kind;
  if (kind !== 'palette' && kind !== 'reorder') return;
  e.preventDefault();
  const idx = state.drag.dropIndex >= 0 ? state.drag.dropIndex : computeDropIndex(e.clientX, e.clientY);
  const type = state.drag.type;
  const fieldId = state.drag.fieldId;
  cleanupDragState();
  if (kind === 'palette' && type) {
    addFieldToSchema(type, idx);
  } else if (kind === 'reorder' && fieldId) {
    reorderFieldTo(fieldId, idx);
  }
}

function handleGlobalMouseUp() {
  $$('.fcard[draggable="true"]', $('#designPane')).forEach((n) => {
    n.removeAttribute('draggable');
    delete n.dataset.armed;
  });
}

/* ---------------- 属性检查器：字段属性输入 ---------------- */

function handleInspectorInput(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.formProp) {
    const fp = t.dataset.formProp;
    pushHistory(`form:${fp}`);
    state.schema[fp] = t.value;
    afterSchemaMutation();
    renderDesignPane();
    renderTopbar();
    return;
  }
  const field = getSelectedField();
  if (!field) return;
  const prop = t.dataset.prop;
  if (!prop) return;
  const idx = t.dataset.index !== undefined ? Number(t.dataset.index) : -1;

  if (prop === 'key') {
    const hint = $('#keyHint');
    const err = validateNewFieldKey(state.schema, field.id, t.value);
    if (hint) {
      if (err) { hint.textContent = err; hint.classList.add('error'); }
      else if (t.value.trim() !== field.key) { hint.textContent = `按 Enter 或失焦后生效：${field.key} → ${t.value.trim()}`; hint.classList.remove('error'); }
      else { hint.textContent = '仅允许字母、数字、下划线且不能以数字开头；修改后规则与公式中的引用会自动同步。'; hint.classList.remove('error'); }
    }
    t.classList.toggle('is-invalid', !!err && t.value.trim() !== field.key);
    return;
  }

  if (['label', 'placeholder', 'help', 'description', 'onText', 'offText', 'unit'].includes(prop)) {
    pushHistory(`prop:${field.id}:${prop}`);
    field[prop] = t.value;
    afterSchemaMutation();
    renderDesignPane();
    if (prop === 'label') {
      const h = $('.insp-head-info b', $('#inspector'));
      if (h) h.textContent = t.value || FIELD_META[field.type].name;
      renderTopbar();
    }
    return;
  }
  if (prop === 'patternMessage') {
    pushHistory(`prop:${field.id}:patternMessage`);
    field.patternMessage = t.value;
    afterSchemaMutation();
    return;
  }
  if (prop === 'option-label' || prop === 'option-value') {
    const opt = (field.options || [])[idx];
    if (!opt) return;
    pushHistory(`prop:${field.id}:options`);
    opt[prop === 'option-label' ? 'label' : 'value'] = t.value;
    afterSchemaMutation();
    renderDesignPane();
    return;
  }
  if (prop === 'col-label' || prop === 'col-placeholder') {
    const col = (field.columns || [])[idx];
    if (!col) return;
    pushHistory(`prop:${field.id}:col:${idx}:${prop}`);
    col[prop === 'col-label' ? 'label' : 'placeholder'] = t.value;
    afterSchemaMutation();
    renderDesignPane();
  }
}

function commitFieldKey(field, input) {
  const newKey = input.value.trim();
  const hint = $('#keyHint');
  if (newKey === field.key) {
    input.value = field.key;
    input.classList.remove('is-invalid');
    if (hint) { hint.textContent = '仅允许字母、数字、下划线且不能以数字开头；修改后规则与公式中的引用会自动同步。'; hint.classList.remove('error'); }
    return;
  }
  const err = validateNewFieldKey(state.schema, field.id, newKey);
  if (err) {
    input.classList.add('is-invalid');
    if (hint) { hint.textContent = err; hint.classList.add('error'); }
    showToast(err, 'error');
    return;
  }
  const oldKey = field.key;
  pushHistory(null);
  renameFieldKeyCascade(state.schema, oldKey, newKey);
  afterSchemaMutation();
  renderDesignPane();
  renderInspector(false);
  renderTopbar();
  showToast(`字段键名 ${oldKey} → ${newKey}，规则与公式引用已同步`, 'success');
}

function commitColumnKey(field, ci, input) {
  const col = (field.columns || [])[ci];
  if (!col) return;
  const newKey = input.value.trim();
  if (newKey === col.key) { input.value = col.key; return; }
  if (!isValidKey(newKey)) {
    showToast('列键名仅允许字母、数字、下划线，且不能以数字开头', 'error');
    input.value = col.key;
    return;
  }
  if (field.columns.some((c, i) => i !== ci && c.key === newKey)) {
    showToast(`列键名 “${newKey}” 已被其它列占用`, 'error');
    input.value = col.key;
    return;
  }
  const oldKey = col.key;
  pushHistory(null);
  renameColumnKeyCascade(state.schema, field.key, oldKey, newKey);
  afterSchemaMutation();
  renderDesignPane();
  renderInspector(false);
  renderTopbar();
  showToast(`列键名 ${oldKey} → ${newKey}，相关公式引用已同步`, 'success');
}

function deleteSubtableColumnCascade(schema, subKey, colKey) {
  const sub = getFieldByKey(schema, subKey);
  if (!sub || sub.type !== 'subtable') return { rulesChanged: 0, rulesRemoved: 0 };
  const targetKey = `${subKey}.${colKey}`;
  let rulesChanged = 0;
  let rulesRemoved = 0;
  const nextRules = [];
  for (const rule of schema.rules || []) {
    let changed = false;
    const acts = [];
    for (const a of rule.actions || []) {
      let remove = a.target === targetKey;
      if (!remove && a.type === 'formula') {
        const parsed = parseFormulaTarget(a.target, schema);
        const rowSub = parsed && parsed.kind === 'column' ? parsed.subtable : null;
        const comp = compileExpr(a.expr, buildExprScope(schema, rowSub));
        if (!comp.ok) {
          const re = new RegExp(`(^|[^A-Za-z0-9_])${colKey}([^A-Za-z0-9_]|$)`);
          if (re.test(a.expr)) remove = true;
        } else if (comp.deps.some((d) => d.kind === 'column' && d.subtable === subKey && d.column === colKey)) {
          remove = true;
        }
      }
      if (remove) changed = true; else acts.push(a);
    }
    if (changed) rulesChanged += 1;
    if (acts.length === 0) { if (changed) rulesRemoved += 1; continue; }
    nextRules.push({ ...rule, actions: acts });
  }
  schema.rules = nextRules;
  return { rulesChanged, rulesRemoved };
}

function handleInspectorChange(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  const field = getSelectedField();
  if (!field) return;
  const prop = t.dataset.prop;
  if (!prop) return;
  const idx = t.dataset.index !== undefined ? Number(t.dataset.index) : -1;

  if (prop === 'key') { commitFieldKey(field, t); return; }

  if (prop === 'required') {
    pushHistory(null);
    field.required = t.checked;
    afterSchemaMutation();
    renderDesignPane();
    renderInspector(false);
    return;
  }

  if (prop === 'default' || prop === 'default-check') {
    pushHistory(null);
    if (prop === 'default-check') {
      const vals = $$('input[data-prop="default-check"]', $('#inspector')).filter((c) => c.checked).map((c) => c.dataset.value);
      field.defaultValue = vals;
    } else if (field.type === 'checkbox') {
      field.defaultValue = field.defaultValue || [];
    } else if (field.type === 'switch') {
      field.defaultValue = !!t.checked;
    } else if (field.type === 'number') {
      field.defaultValue = nullableNumber(t.value) === null ? '' : Number(t.value);
    } else if (field.type === 'rate') {
      field.defaultValue = Math.max(0, Math.min(field.maxStars || 5, Math.round(toNum(t.value))));
    } else {
      field.defaultValue = t.value;
    }
    afterSchemaMutation();
    renderDesignPane();
    return;
  }

  if (prop === 'min' || prop === 'max') {
    const val = nullableNumber(t.value);
    const newMin = prop === 'min' ? val : (field.min === undefined ? null : field.min);
    const newMax = prop === 'max' ? val : (field.max === undefined ? null : field.max);
    const errEl = $('#rangeError');
    if (newMin !== null && newMax !== null && newMin > newMax) {
      t.classList.add('is-invalid');
      if (errEl) { errEl.textContent = `最小值 ${newMin} 不能大于最大值 ${newMax}`; errEl.classList.remove('is-hidden'); }
      showToast('最小值不能大于最大值', 'error');
      return;
    }
    t.classList.remove('is-invalid');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('is-hidden'); }
    pushHistory(null);
    field[prop] = val;
    afterSchemaMutation();
    return;
  }

  if (prop === 'patternPreset') {
    const preset = PATTERN_PRESETS.find((p) => p.id === t.value) || PATTERN_PRESETS[0];
    pushHistory(null);
    if (preset.id !== 'custom') {
      field.pattern = preset.pattern;
      field.patternMessage = preset.message;
    }
    afterSchemaMutation();
    renderInspector(false);
    return;
  }

  if (prop === 'pattern') {
    const val = t.value.trim();
    const errEl = $('#patternError');
    if (val !== '') {
      try {
        new RegExp(val);
      } catch (err) {
        t.classList.add('is-invalid');
        if (errEl) { errEl.textContent = `正则表达式不合法：${err.message}`; errEl.classList.remove('is-hidden'); }
        return;
      }
    }
    t.classList.remove('is-invalid');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('is-hidden'); }
    pushHistory(null);
    field.pattern = val;
    afterSchemaMutation();
    return;
  }

  if (prop === 'maxStars') {
    pushHistory(null);
    field.maxStars = clampInt(t.value, 1, 10, 5);
    if (toNum(field.defaultValue) > field.maxStars) field.defaultValue = field.maxStars;
    afterSchemaMutation();
    renderDesignPane();
    renderInspector(false);
    return;
  }

  if (prop === 'col-key') { commitColumnKey(field, idx, t); return; }

  if (prop === 'col-type') {
    const col = (field.columns || [])[idx];
    if (!col) return;
    const type = COLUMN_TYPES.includes(t.value) ? t.value : 'text';
    pushHistory(null);
    col.type = type;
    col.computed = false;
    delete col.options;
    delete col.placeholder;
    delete col.min;
    delete col.max;
    if (type === 'select') col.options = [{ label: '选项一', value: '选项一' }, { label: '选项二', value: '选项二' }];
    if (type === 'number') { col.min = null; col.max = null; }
    if (type === 'text') col.placeholder = '';
    for (const row of field.rows || []) row[col.key] = '';
    afterSchemaMutation();
    renderDesignPane();
    renderInspector(false);
    return;
  }

  if (prop === 'col-width') {
    const col = (field.columns || [])[idx];
    if (!col) return;
    pushHistory(null);
    col.width = clampInt(t.value, 60, 420, 110);
    t.value = col.width;
    afterSchemaMutation();
    renderDesignPane();
    return;
  }

  if (prop === 'col-options') {
    const col = (field.columns || [])[idx];
    if (!col) return;
    const parts = t.value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    pushHistory(null);
    col.options = parts.map((v) => ({ label: v, value: v }));
    afterSchemaMutation();
    renderDesignPane();
    return;
  }

  if (prop === 'col-required' || prop === 'col-computed') {
    const col = (field.columns || [])[idx];
    if (!col) return;
    pushHistory(null);
    if (prop === 'col-required') col.required = t.checked;
    else col.computed = t.checked && col.type === 'number';
    afterSchemaMutation();
    renderDesignPane();
    if (prop === 'col-computed') renderInspector(false);
    return;
  }

  if (prop === 'col-min' || prop === 'col-max') {
    const col = (field.columns || [])[idx];
    if (!col) return;
    const val = nullableNumber(t.value);
    const newMin = prop === 'col-min' ? val : (col.min === undefined ? null : col.min);
    const newMax = prop === 'col-max' ? val : (col.max === undefined ? null : col.max);
    if (newMin !== null && newMax !== null && newMin > newMax) {
      showToast('列的最小值不能大于最大值', 'error');
      t.value = col[prop === 'col-min' ? 'min' : 'max'] === null || col[prop === 'col-min' ? 'min' : 'max'] === undefined ? '' : col[prop === 'col-min' ? 'min' : 'max'];
      return;
    }
    pushHistory(null);
    col[prop] = val;
    afterSchemaMutation();
    return;
  }

  if (prop === 'init-cell') {
    const ri = Number(t.dataset.row);
    const ck = t.dataset.col;
    const row = (field.rows || [])[ri];
    const col = (field.columns || []).find((c) => c.key === ck);
    if (!row || !col) return;
    pushHistory(null);
    if (col.type === 'number') rootValueSet(row, ck, nullableNumber(t.value) === null ? '' : Number(t.value));
    else row[ck] = t.value;
    afterSchemaMutation();
    renderDesignPane();
  }
}

function rootValueSet(obj, key, val) { obj[key] = val; }

/* ---------------- 属性检查器：点击动作 ---------------- */

function addOptionToList() {
  const field = getSelectedField();
  if (!field || !OPTION_TYPES.includes(field.type)) return;
  const opts = field.options || (field.options = []);
  const used = new Set(opts.map((o) => o.value));
  let n = opts.length + 1;
  let val = `新选项${n}`;
  while (used.has(val)) { n += 1; val = `新选项${n}`; }
  pushHistory(null);
  opts.push({ label: val, value: val });
  afterSchemaMutation();
  renderInspector(false);
  renderDesignPane();
  const inp = $(`[data-prop="option-label"][data-index="${opts.length - 1}"]`, $('#inspector'));
  if (inp) { inp.focus(); inp.select(); }
}

function deleteOptionFromList(index) {
  const field = getSelectedField();
  if (!field || !OPTION_TYPES.includes(field.type)) return;
  const opts = field.options || [];
  if (opts.length <= 1) { showToast('至少需要保留 1 个枚举选项', 'warn'); return; }
  if (!opts[index]) return;
  pushHistory(null);
  const removed = opts.splice(index, 1)[0];
  if (field.type === 'checkbox') {
    field.defaultValue = (field.defaultValue || []).filter((v) => v !== removed.value);
  } else if (String(field.defaultValue) === String(removed.value)) {
    field.defaultValue = '';
  }
  afterSchemaMutation();
  renderInspector(false);
  renderDesignPane();
}

function addColumnToSubtable() {
  const field = getSelectedField();
  if (!field || field.type !== 'subtable') return;
  const cols = field.columns || (field.columns = []);
  const used = new Set(cols.map((c) => c.key));
  let n = cols.length + 1;
  let key = `col${n}`;
  while (used.has(key)) { n += 1; key = `col${n}`; }
  let label = `新列${n}`;
  while (cols.some((c) => c.label === label)) { n += 1; label = `新列${n}`; }
  pushHistory(null);
  cols.push({ key, label, type: 'text', width: 110, required: false, computed: false, placeholder: '' });
  for (const row of field.rows || []) row[key] = '';
  afterSchemaMutation();
  renderInspector(false);
  renderDesignPane();
  const inp = $(`[data-prop="col-label"][data-index="${cols.length - 1}"]`, $('#inspector'));
  if (inp) { inp.focus(); inp.select(); }
}

function deleteColumnFromSubtable(index) {
  const field = getSelectedField();
  if (!field || field.type !== 'subtable') return;
  const cols = field.columns || [];
  if (cols.length <= 1) { showToast('明细子表至少需要保留 1 列', 'warn'); return; }
  const col = cols[index];
  if (!col) return;
  pushHistory(null);
  const res = deleteSubtableColumnCascade(state.schema, field.key, col.key);
  cols.splice(index, 1);
  for (const row of field.rows || []) delete row[col.key];
  afterSchemaMutation();
  renderDesignPane();
  renderInspector(false);
  renderTopbar();
  const extra = res.rulesChanged ? `，并清理 ${res.rulesChanged} 处规则引用` : '';
  showToast(`已删除子表列「${col.label}」${extra}`, 'info');
}

function addInitialRow() {
  const field = getSelectedField();
  if (!field || field.type !== 'subtable') return;
  const row = {};
  for (const c of field.columns || []) row[c.key] = '';
  pushHistory(null);
  field.rows = field.rows || [];
  field.rows.push(row);
  afterSchemaMutation();
  renderInspector(false);
  renderDesignPane();
}

function deleteInitialRow(index) {
  const field = getSelectedField();
  if (!field || field.type !== 'subtable') return;
  if (!field.rows || !field.rows[index]) return;
  pushHistory(null);
  field.rows.splice(index, 1);
  afterSchemaMutation();
  renderInspector(false);
  renderDesignPane();
}

/* ---------------- 规则列表动作 ---------------- */

function deleteRuleById(ruleId) {
  const rules = state.schema.rules;
  const idx = rules.findIndex((r) => r.id === ruleId);
  if (idx < 0) return;
  const name = rules[idx].name;
  pushHistory(null);
  rules.splice(idx, 1);
  afterSchemaMutation();
  renderTopbar();
  renderDesignPane();
  renderInspector(false);
  showToast(`已删除联动规则「${name}」· Ctrl+Z 可撤销`, 'info');
}

function toggleRuleById(ruleId) {
  const rule = state.schema.rules.find((r) => r.id === ruleId);
  if (!rule) return;
  pushHistory(null);
  rule.enabled = !rule.enabled;
  afterSchemaMutation();
  renderTopbar();
  renderDesignPane();
  renderInspector(false);
  showToast(rule.enabled ? `规则「${rule.name}」已启用` : `规则「${rule.name}」已停用`, rule.enabled ? 'success' : 'info', 1800);
}

/* ---------------- 全局 data-action 注册 ---------------- */

Object.assign(ACTION_HANDLERS, {
  'toggle-template-menu': () => {
    state.templateMenuOpen = !state.templateMenuOpen;
    renderTopbar();
  },
  'pick-template': (el) => {
    const tid = el.dataset.template;
    applyTemplate(tid, state.templateId === tid);
  },
  'set-view': (el) => setView(el.dataset.view),
  'undo': () => undo(),
  'redo': () => redo(),
  'brand-home': () => {
    state.templateMenuOpen = false;
    if (state.view === 'design') deselectField();
    renderTopbar();
  },
  'palette-clear-search': () => {
    state.paletteQuery = '';
    renderPalette();
    const inp = $('#paletteSearch');
    if (inp) inp.focus();
  },
  'empty-add-text': () => addFieldToSchema('text', null),
  'clear-blank': () => {
    const fCount = state.schema.fields.length;
    const rCount = state.schema.rules.length;
    openConfirmModal({
      title: '清空白纸重建？',
      message: `将清空当前画布中的 ${fCount} 个组件与 ${rCount} 条联动规则，并从空白表单重新开始。清空操作可以通过撤销（Ctrl+Z）恢复。`,
      confirmText: '确认清空',
      tone: 'danger',
      onConfirm: () => doClearBlank()
    });
  },
  'set-width': (el) => setFieldWidth(Number(el.dataset.width)),
  'move-up': (el) => {
    const card = el.closest('.fcard');
    if (card && card.dataset.fieldId) state.selectedId = card.dataset.fieldId;
    moveFieldBy(-1);
  },
  'move-down': (el) => {
    const card = el.closest('.fcard');
    if (card && card.dataset.fieldId) state.selectedId = card.dataset.fieldId;
    moveFieldBy(1);
  },
  'duplicate-field': (el) => {
    const card = el.closest('.fcard');
    const id = card ? card.dataset.fieldId : state.selectedId;
    if (id) duplicateFieldById(id);
  },
  'delete-field': (el) => {
    const card = el.closest('.fcard');
    const id = card ? card.dataset.fieldId : state.selectedId;
    if (id) deleteFieldById(id);
  },
  'deselect-field': () => deselectField(),
  'switch-inspector-tab': (el) => {
    const tab = el.dataset.tab === 'rules' ? 'rules' : 'props';
    if (state.inspectorTab === tab) return;
    state.inspectorTab = tab;
    renderInspector(true);
  },
  'option-add': () => addOptionToList(),
  'option-delete': (el) => deleteOptionFromList(Number(el.dataset.index)),
  'column-add': () => addColumnToSubtable(),
  'column-delete': (el) => deleteColumnFromSubtable(Number(el.dataset.index)),
  'init-row-add': () => addInitialRow(),
  'init-row-delete': (el) => deleteInitialRow(Number(el.dataset.index)),
  'rule-new': () => openRuleModal('new'),
  'rule-edit': (el) => openRuleModal('edit', el.dataset.ruleId),
  'rule-delete': (el) => deleteRuleById(el.dataset.ruleId),
  'rule-toggle': (el) => toggleRuleById(el.dataset.ruleId)
});