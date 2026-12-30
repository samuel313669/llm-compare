/* ============================================================
   顶部导航栏：品牌 / 模板切换 / 三视图标签 / 撤销重做 / 导入导出 / 清空白纸
   ============================================================ */
function renderTopbar() {
  const el = $('#topbar');
  if (!el || !state.schema) return;
  const view = state.view;
  const canUndo = state.undoStack.length > 0;
  const canRedo = state.redoStack.length > 0;
  const activeTpl = state.templateId ? TEMPLATE_DEFS.find((t) => t.id === state.templateId) : null;
  const tplName = activeTpl ? activeTpl.name : (state.schema.name || '未命名表单');
  const tplIcon = activeTpl ? activeTpl.icon : 'formInput';
  const tplTone = activeTpl ? activeTpl.accent : 'slate';

  const menuHtml = state.templateMenuOpen ? `
    <div class="template-menu" role="menu" aria-label="预置模板">
      <div class="template-menu-head">
        <span>预置模板</span>
        <small>点击即可切换 · 支持撤销</small>
      </div>
      ${TEMPLATE_DEFS.map((t) => {
        const active = state.templateId === t.id;
        return `<button class="tpl-item${active ? ' is-active' : ''}" role="menuitem" data-action="pick-template" data-template="${t.id}">
          <span class="tpl-item-ico tone-${t.accent}">${icon(t.icon, 18)}</span>
          <span class="tpl-item-main">
            <span class="tpl-item-name">${esc(t.name)}${active ? '<em class="tpl-cur">当前</em>' : ''}</span>
            <span class="tpl-item-desc">${esc(t.desc)}</span>
            <span class="tpl-item-meta">${t.schema.fields.length} 个字段 · ${t.schema.rules.length} 条联动规则</span>
          </span>
          ${active ? `<span class="tpl-check">${icon('check', 15)}</span>` : `<span class="tpl-go">${icon('chevronRight', 15)}</span>`}
        </button>`;
      }).join('')}
    </div>` : '';

  el.innerHTML = `
    <div class="top-left">
      <div class="brand" data-action="brand-home" title="FormForge Low-Code · 低代码表单设计器">
        <span class="brand-mark">${brandMarkSvg()}</span>
        <span class="brand-text"><b>FormForge</b><small>Low-Code Studio</small></span>
      </div>
      <span class="top-divider"></span>
      <div class="template-switch">
        <button class="template-btn" data-action="toggle-template-menu" aria-haspopup="menu" aria-expanded="${state.templateMenuOpen}">
          <span class="tpl-ico tone-${tplTone}">${icon(tplIcon, 17)}</span>
          <span class="tpl-info"><small>当前模板</small><b>${esc(tplName)}</b></span>
          <span class="tpl-chevron${state.templateMenuOpen ? ' is-open' : ''}">${icon('chevronDown', 15)}</span>
        </button>
        ${menuHtml}
      </div>
    </div>

    <nav class="mode-tabs" role="tablist" aria-label="视图模式">
      <button class="mode-tab${view === 'design' ? ' is-active' : ''}" role="tab" aria-selected="${view === 'design'}" data-action="set-view" data-view="design">
        ${icon('layout', 15)}<span>设计态</span><em>Design</em>
      </button>
      <button class="mode-tab${view === 'preview' ? ' is-active' : ''}" role="tab" aria-selected="${view === 'preview'}" data-action="set-view" data-view="preview">
        ${icon('eye', 15)}<span>填写预览</span><em>Preview</em>
      </button>
      <button class="mode-tab${view === 'schema' ? ' is-active' : ''}" role="tab" aria-selected="${view === 'schema'}" data-action="set-view" data-view="schema">
        ${icon('code', 15)}<span>Schema 源码</span><em>JSON</em>
      </button>
    </nav>

    <div class="top-actions">
      <button class="top-btn" data-action="undo" title="撤销 (Ctrl+Z)"${canUndo ? '' : ' disabled'}>${icon('undo', 15)}<span>撤销</span></button>
      <button class="top-btn" data-action="redo" title="重做 (Ctrl+Y)"${canRedo ? '' : ' disabled'}>${icon('redo', 15)}<span>重做</span></button>
      <span class="top-divider"></span>
      <button class="top-btn" data-action="import-json" title="导入 JSON Schema 文件">${icon('upload', 15)}<span>导入</span></button>
      <button class="top-btn" data-action="export-json" title="导出当前表单为 .json 文件">${icon('download', 15)}<span>导出</span></button>
      <button class="top-btn top-btn-danger" data-action="clear-blank" title="清空当前画布，从白纸重建">${icon('trash', 15)}<span>清空白纸</span></button>
    </div>
  `;
}

function closeTemplateMenu() {
  if (!state.templateMenuOpen) return;
  state.templateMenuOpen = false;
  renderTopbar();
}