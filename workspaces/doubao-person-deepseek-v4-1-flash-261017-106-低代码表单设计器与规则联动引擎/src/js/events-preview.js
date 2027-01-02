/* ============================================================
   填写预览态事件：输入绑定、子表增删行、评分、重置、提交
   ============================================================ */

function readPreviewTarget(t) {
  if (!t || !t.dataset || !t.dataset.pkey) return null;
  const form = t.closest ? t.closest('#previewForm') : null;
  if (!form) return null;
  const field = getFieldByKey(state.schema, t.dataset.pkey);
  if (!field) return null;
  return { field, key: field.key };
}

function handlePreviewInput(e) {
  const t = e.target;
  const info = readPreviewTarget(t);
  if (!info) return;
  if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'radio' || t.type === 'date') return;
  if (!state.preview.values) ensurePreviewFresh();
  const { field, key } = info;
  if (field.type === 'subtable') {
    const ri = Number(t.dataset.row);
    const colKey = t.dataset.col;
    const col = (field.columns || []).find((c) => c.key === colKey);
    if (!col || col.computed) return;
    const rows = state.preview.values[key] || (state.preview.values[key] = []);
    if (!rows[ri]) return;
    let val = t.value;
    if (col.type === 'number') val = val === '' ? '' : (Number.isFinite(Number(val)) ? Number(val) : val);
    rows[ri][colKey] = val;
    syncPreviewDom();
    return;
  }
  let val = t.value;
  if (field.type === 'number') val = val === '' ? '' : (Number.isFinite(Number(val)) ? Number(val) : val);
  state.preview.values[key] = val;
  syncPreviewDom();
}

function handlePreviewChange(e) {
  const t = e.target;
  const info = readPreviewTarget(t);
  if (!info) return;
  const { field, key } = info;
  if (!state.preview.values) ensurePreviewFresh();

  if (field.type === 'subtable') {
    if (t.tagName !== 'SELECT' && t.type !== 'date') return;
    const ri = Number(t.dataset.row);
    const colKey = t.dataset.col;
    const col = (field.columns || []).find((c) => c.key === colKey);
    if (!col || col.computed) return;
    const rows = state.preview.values[key] || [];
    if (!rows[ri]) return;
    rows[ri][colKey] = t.value;
    syncPreviewDom();
    return;
  }

  if (field.type === 'checkbox') {
    const checked = $$(`#previewForm [data-pkey="${key}"]`).filter((el) => el.type === 'checkbox' && el.checked).map((el) => el.dataset.pvalue);
    state.preview.values[key] = checked;
    syncPreviewDom();
    return;
  }
  if (field.type === 'radio') {
    if (!t.checked) return;
    state.preview.values[key] = t.value;
    syncPreviewDom();
    return;
  }
  if (field.type === 'switch') {
    state.preview.values[key] = !!t.checked;
    syncPreviewDom();
    return;
  }
  if (field.type === 'select' || field.type === 'date') {
    state.preview.values[key] = t.value;
    syncPreviewDom();
    return;
  }
  // 文本 / 数字 / 多行文本已在 input 事件中实时同步，此处无需重复处理
}

function handleDocumentSubmit(e) {
  const form = e.target;
  if (form && form.id === 'previewForm') {
    e.preventDefault();
    submitPreviewForm();
  }
}

Object.assign(ACTION_HANDLERS, {
  'preview-add-row': (el) => {
    if (!state.preview.values) ensurePreviewFresh();
    addPreviewRow(el.dataset.key);
  },
  'preview-del-row': (el) => {
    if (!state.preview.values) ensurePreviewFresh();
    deletePreviewRow(el.dataset.key, Number(el.dataset.row));
  },
  'preview-set-rate': (el) => {
    if (!state.preview.values) ensurePreviewFresh();
    const key = el.dataset.key;
    const field = getFieldByKey(state.schema, key);
    if (!field || field.type !== 'rate') return;
    const er = state.preview.evalResult;
    const st = er && er.states[key];
    if (st && st.disabled) return;
    const max = field.maxStars || 5;
    const clickVal = Math.max(1, Math.min(max, Number(el.dataset.value) || 1));
    const cur = toNum(state.preview.values[key]);
    state.preview.values[key] = cur === clickVal ? 0 : clickVal;
    syncPreviewDom();
  },
  'preview-reset': () => {
    if (!state.preview.values) ensurePreviewFresh();
    openConfirmModal({
      title: '重置填写内容？',
      message: '将清除当前填写的所有内容，并恢复为表单设计态配置的默认值。',
      confirmText: '确认重置',
      cancelText: '继续填写',
      tone: 'primary',
      onConfirm: () => resetPreviewValues()
    });
  }
});