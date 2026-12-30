/* ============================================================
   全局状态 / 历史栈（Undo-Redo）/ 本地草稿 / Toast 提示
   ============================================================ */
const STORAGE_KEY = 'formforge_lowcode_v1';
const HISTORY_LIMIT = 60;
const COALESCE_MS = 900;
/** 全局 data-action 点击处理器注册表，由各事件模块分阶段注册 */
const ACTION_HANDLERS = {};

const state = {
  view: 'design',
  schema: null,
  templateId: 'travel',
  selectedId: null,
  inspectorTab: 'props',
  undoStack: [],
  redoStack: [],
  lastCoalesce: { key: null, time: 0 },
  paletteQuery: '',
  templateMenuOpen: false,
  drag: { kind: null, fieldId: null, dropIndex: -1 },
  ruleModal: null,
  modal: null,
  schemaDraft: null,
  schemaDirty: false,
  schemaStatus: null,
  schemaErrors: [],
  schemaRev: 0,
  savedAt: null,
  preview: {
    values: null,
    evalResult: null,
    errors: [],
    showErrors: false,
    rev: -1,
    prevVisible: {}
  }
};

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.schema) return null;
    let errs = [];
    try { errs = validateSchemaRaw(parsed.schema); } catch (e) { errs = ['invalid']; }
    if (errs.length) return null;
    return {
      schema: normalizeSchema(parsed.schema),
      templateId: typeof parsed.templateId === 'string' ? parsed.templateId : '',
      savedAt: parsed.savedAt || null
    };
  } catch (e) {
    return null;
  }
}

function initState() {
  const saved = loadSavedState();
  if (saved) {
    state.schema = saved.schema;
    state.templateId = saved.templateId;
    state.savedAt = saved.savedAt;
  } else {
    state.templateId = 'travel';
    state.schema = normalizeSchema(cloneTemplateSchema('travel'));
  }
  state.view = 'design';
  state.selectedId = null;
  state.inspectorTab = 'props';
}

function persistLocalNow() {
  try {
    state.savedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: state.schema, templateId: state.templateId, savedAt: state.savedAt }));
  } catch (e) { /* 隐私模式等场景忽略 */ }
}

const persistLocal = debounce(persistLocalNow, 220);

function captureSnapshot() {
  return JSON.stringify({ schema: state.schema, templateId: state.templateId, selectedId: state.selectedId });
}

function pushHistory(coalesceKey = null) {
  const now = Date.now();
  if (coalesceKey && state.lastCoalesce.key === coalesceKey && now - state.lastCoalesce.time < COALESCE_MS) {
    state.lastCoalesce.time = now;
    state.redoStack = [];
    return;
  }
  state.undoStack.push(captureSnapshot());
  if (state.undoStack.length > HISTORY_LIMIT) state.undoStack.shift();
  state.redoStack = [];
  state.lastCoalesce = { key: coalesceKey, time: now };
}

function restoreSnapshot(snapshotStr) {
  let data;
  try { data = JSON.parse(snapshotStr); } catch (e) { return; }
  if (!data || !data.schema) return;
  state.schema = data.schema;
  state.templateId = data.templateId || '';
  state.selectedId = data.selectedId && getFieldById(state.schema, data.selectedId) ? data.selectedId : null;
  state.lastCoalesce = { key: null, time: 0 };
  state.ruleModal = null;
  state.schemaDraft = null;
  state.schemaDirty = false;
  state.schemaErrors = [];
  state.schemaStatus = null;
  clearExprCache();
  state.schemaRev += 1;
  state.preview.rev = -1;
  persistLocal();
}

function undo() {
  if (!state.undoStack.length) {
    showToast('没有可以撤销的操作', 'info');
    return;
  }
  state.redoStack.push(captureSnapshot());
  const prev = state.undoStack.pop();
  restoreSnapshot(prev);
  state.modal = null;
  renderModal();
  renderTopbar();
  renderActiveView(true);
  showToast('已撤销上一步操作', 'info');
}

function redo() {
  if (!state.redoStack.length) {
    showToast('没有可以重做的操作', 'info');
    return;
  }
  state.undoStack.push(captureSnapshot());
  const next = state.redoStack.pop();
  restoreSnapshot(next);
  state.modal = null;
  renderModal();
  renderTopbar();
  renderActiveView(true);
  showToast('已重做操作', 'info');
}

/** Schema 被直接修改后的统一收尾（清缓存、使预览/Schema 草稿失效、持久化） */
function afterSchemaMutation() {
  clearExprCache();
  state.schemaRev += 1;
  state.preview.rev = -1;
  state.schemaDraft = null;
  state.schemaDirty = false;
  state.schemaErrors = [];
  state.schemaStatus = null;
  if (state.selectedId && !getFieldById(state.schema, state.selectedId)) state.selectedId = null;
  persistLocal();
}

function getSelectedField() {
  if (!state.selectedId) return null;
  return getFieldById(state.schema, state.selectedId);
}

function renderActiveView(resetInspectorScroll = false) {
  if (state.view === 'design') {
    renderDesignPane();
    renderInspector(resetInspectorScroll);
  } else if (state.view === 'preview') {
    renderPreviewView(true);
  } else if (state.view === 'schema') {
    renderSchemaView();
  }
}

/* ---------------- Toast ---------------- */

function showToast(message, type = 'info', duration = 2800) {
  const root = $('#toastRoot');
  if (!root) return;
  const ico = type === 'success' ? 'checkCircle' : type === 'error' ? 'alertCircle' : type === 'warn' ? 'alert' : 'info';
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-ico">${icon(ico, 16)}</span><span class="toast-msg">${esc(message)}</span>`;
  root.appendChild(el);
  while (root.children.length > 3) root.removeChild(root.firstElementChild);
  requestAnimationFrame(() => el.classList.add('is-in'));
  setTimeout(() => {
    el.classList.remove('is-in');
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 240);
  }, duration);
}

function openConfirmModal(config) {
  state.modal = { type: 'confirm', ...config };
  renderModal();
}

function closeModal() {
  state.modal = null;
  renderModal();
}