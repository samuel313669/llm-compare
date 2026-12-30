/* ============================================================
   应用启动与全局事件接线
   ============================================================ */

function isEditableTarget(t) {
  if (!t || !(t instanceof Element)) return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function handleDocumentClick(e) {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;

  // 点击模板切换区域以外的地方时关闭模板下拉
  if (state.templateMenuOpen && !target.closest('.template-switch')) {
    closeTemplateMenu();
    // 重新获取目标（顶栏重渲染不影响本次点击的其余逻辑）
  }

  const actionEl = target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    const handler = ACTION_HANDLERS[action];
    if (typeof handler === 'function') {
      if (actionEl.tagName === 'A' || actionEl.tagName === 'BUTTON') e.preventDefault();
      handler(actionEl, e);
      return;
    }
  }

  // 组件库：点击添加
  const pItem = target.closest('.palette-item');
  if (pItem && pItem.closest('#palette')) {
    addFieldToSchema(pItem.dataset.paletteType, null);
    return;
  }

  if (state.ruleModal || state.modal) return;

  // 设计态：点击字段卡片选中；点击纸张空白处取消选中
  if (state.view === 'design') {
    const card = target.closest('.fcard');
    if (card && card.closest('#canvasGrid')) {
      selectField(card.dataset.fieldId);
      return;
    }
    if (target.closest('#canvasPaper')) {
      deselectField();
    }
  }
}

function handleDocumentInput(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.rk) {
    if (state.ruleModal) handleRuleModalInput(e);
    return;
  }
  if (t.closest && t.closest('#inspector')) {
    handleInspectorInput(e);
    return;
  }
  if (t.closest && t.closest('#previewPane')) {
    if (typeof handlePreviewInput === 'function') handlePreviewInput(e);
    return;
  }
  if (t.id === 'schemaEditor') {
    if (typeof handleSchemaEditorInput === 'function') handleSchemaEditorInput(e);
  }
}

function handleDocumentChange(e) {
  const t = e.target;
  if (!t || !t.dataset) return;
  if (t.dataset.rk) {
    if (state.ruleModal) handleRuleModalChange(e);
    return;
  }
  if (t.closest && t.closest('#inspector')) {
    handleInspectorChange(e);
    return;
  }
  if (t.closest && t.closest('#previewPane')) {
    if (typeof handlePreviewChange === 'function') handlePreviewChange(e);
    return;
  }
  if (t.id === 'schemaEditor') {
    if (typeof handleSchemaEditorInput === 'function') handleSchemaEditorInput(e);
    return;
  }
  if (t.id === 'importFile') {
    if (typeof handleImportFileChange === 'function') handleImportFileChange(e);
  }
}

function handleDocumentKeyDown(e) {
  const t = e.target;
  const editable = isEditableTarget(t);
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key;

  if (key === 'Escape') {
    if (state.ruleModal) { closeRuleModal(); e.preventDefault(); return; }
    if (state.modal) { state.modal = null; renderModal(); e.preventDefault(); return; }
    if (state.templateMenuOpen) { closeTemplateMenu(); e.preventDefault(); return; }
    if (state.view === 'design' && state.selectedId && !editable) { deselectField(); e.preventDefault(); }
    return;
  }

  if (mod && !e.altKey && (key === 'z' || key === 'Z')) {
    if (editable || state.ruleModal) return;
    e.preventDefault();
    if (e.shiftKey) redo(); else undo();
    return;
  }

  if (mod && !e.altKey && (key === 'y' || key === 'Y')) {
    if (editable || state.ruleModal) return;
    e.preventDefault();
    redo();
    return;
  }

  if (mod && !e.altKey && (key === 's' || key === 'S')) {
    e.preventDefault();
    if (state.view === 'schema' && typeof applySchemaDraft === 'function' && !editable) {
      applySchemaDraft();
      return;
    }
    persistLocalNow();
    showToast('草稿已保存到浏览器本地存储', 'success', 1800);
    return;
  }

  if (key === 'Delete' && !editable && state.view === 'design' && state.selectedId && !state.ruleModal && !state.modal) {
    e.preventDefault();
    deleteFieldById(state.selectedId);
    return;
  }

  if (key === 'Enter' && t && t.dataset) {
    if (t.dataset.prop === 'key') {
      e.preventDefault();
      t.blur();
      return;
    }
    if (t.id === 'paletteSearch') {
      const first = $$('.palette-item', $('#palette')).find((it) => it.style.display !== 'none');
      if (first) { e.preventDefault(); addFieldToSchema(first.dataset.paletteType, null); }
    }
  }
}

function handlePaletteKeyDown(e) {
  const item = e.target.closest ? e.target.closest('.palette-item') : null;
  if (!item) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    addFieldToSchema(item.dataset.paletteType, null);
  }
}

function bindGlobalEvents() {
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('input', handleDocumentInput);
  document.addEventListener('change', handleDocumentChange);
  document.addEventListener('keydown', handleDocumentKeyDown);
  document.addEventListener('mouseup', handleGlobalMouseUp);
  document.addEventListener('submit', handleDocumentSubmit);

  const palette = $('#palette');
  if (palette) {
    palette.addEventListener('dragstart', handlePaletteDragStart);
    palette.addEventListener('dragend', handlePaletteDragEnd);
    palette.addEventListener('keydown', handlePaletteKeyDown);
  }
  const designPane = $('#designPane');
  if (designPane) {
    designPane.addEventListener('mousedown', handleCanvasMouseDown);
    designPane.addEventListener('dragstart', handleCanvasDragStart);
    designPane.addEventListener('dragend', handleCanvasDragEnd);
    designPane.addEventListener('dragover', handleCanvasDragOver);
    designPane.addEventListener('drop', handleCanvasDrop);
  }
  window.addEventListener('beforeunload', () => {
    try { persistLocalNow(); } catch (err) { /* noop */ }
  });
}

function initApp() {
  initState();
  document.body.dataset.view = state.view;
  bindGlobalEvents();
  renderTopbar();
  renderPalette();
  renderDesignPane();
  renderInspector(true);
  renderModal();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}