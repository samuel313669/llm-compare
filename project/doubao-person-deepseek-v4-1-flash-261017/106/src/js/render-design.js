/* ============================================================
   中间设计态画布：表单纸张、字段卡片、静态控件预览、拖拽指示线
   ============================================================ */
function renderDesignPane() {
  renderCanvasToolbar();
  renderCanvas();
}

function renderCanvasToolbar() {
  const el = $('#canvasToolbar');
  if (!el) return;
  const schema = state.schema;
  const dataCount = schema.fields.filter((f) => f.type !== 'section').length;
  el.innerHTML = `
    <div class="canvas-tb-left">
      <span class="canvas-tb-badge">${icon('layout', 14)}<span>表单设计画布</span></span>
      <span class="tb-chip">${icon('sections', 13)} 字段 <b>${dataCount}</b></span>
      <span class="tb-chip">${icon('zap', 13)} 规则 <b>${schema.rules.length}</b></span>
      <span class="tb-chip tb-chip-ok">${icon('save', 13)} 草稿自动保存</span>
    </div>
    <div class="canvas-tb-right">
      <span class="tb-hint">${icon('info', 13)} 点击卡片选中 · 按住把手拖拽排序 · 右侧配置属性与联动规则</span>
    </div>
  `;
}

function computedValueText(field, value) {
  if (value === '' || value === null || value === undefined) return '—';
  const unit = field && field.unit ? field.unit : '';
  if (unit.includes('元') || unit.includes('¥') || unit.includes('￥')) return `${formatMoney(value)}${unit && unit !== '元' ? unit : ' 元'}`;
  return `${formatNumber(value)}${unit ? ' ' + unit : ''}`;
}

function renderCanvasEmpty() {
  return `<div class="canvas-empty" id="canvasEmpty">
    <div class="canvas-empty-art">
      <svg width="132" height="108" viewBox="0 0 132 108" fill="none" aria-hidden="true">
        <rect x="18" y="10" width="96" height="88" rx="12" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.6" stroke-dasharray="5 5"/>
        <rect x="32" y="26" width="44" height="8" rx="4" fill="#cbd5e1"/>
        <rect x="32" y="44" width="68" height="14" rx="5" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1.2"/>
        <rect x="32" y="66" width="31" height="14" rx="5" fill="#dbeafe" stroke="#93c5fd" stroke-width="1.2"/>
        <rect x="69" y="66" width="31" height="14" rx="5" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1.2"/>
        <circle cx="103" cy="82" r="15" fill="#2563eb"/>
        <path d="M103 75v14M96 82h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    </div>
    <h3>画布还是空的</h3>
    <p>从左侧组件库点击或拖拽组件到此处，开始搭建你的低代码表单；也可以一键恢复差旅报销示范模板。</p>
    <div class="canvas-empty-actions">
      <button class="btn btn-primary" data-action="empty-add-text">${icon('plus', 15)} 添加单行文本</button>
      <button class="btn btn-outline" data-action="pick-template" data-template="travel">${icon('sparkles', 15)} 恢复差旅示范模板</button>
    </div>
  </div>`;
}

function renderCanvas() {
  renderCanvasToolbar();
  const paper = $('#canvasPaper');
  if (!paper) return;
  const schema = state.schema;
  const insights = buildDesignInsights(schema);
  const fields = schema.fields;
  const dataCount = fields.filter((f) => f.type !== 'section').length;

  const headerHtml = `
    <div class="paper-head design-paper-head">
      <div class="paper-head-main">
        <div class="paper-eyebrow"><span class="eyebrow-dot"></span>FORM CANVAS · 设计态</div>
        <h1 class="paper-title" id="canvasTitle">${esc(schema.name)}</h1>
        <p class="paper-desc">${schema.description ? esc(schema.description) : '<span class="paper-desc-empty">暂无表单说明，点击空白处可在右侧「表单设置」中补充</span>'}</p>
      </div>
      <div class="paper-head-meta">
        <span class="meta-chip">${icon('sections', 13)} ${dataCount} 个数据字段</span>
        <span class="meta-chip">${icon('zap', 13)} ${schema.rules.length} 条联动规则</span>
      </div>
    </div>
  `;
  const gridHtml = fields.length
    ? `<div class="canvas-grid" id="canvasGrid">${fields.map((f, i) => renderDesignCard(f, i, fields.length, insights)).join('')}</div>`
    : renderCanvasEmpty();

  paper.innerHTML = `${headerHtml}${gridHtml}
    <div class="canvas-paper-foot">
      <span>${icon('sparkles', 13)} FormForge Low-Code · 拖拽式表单设计器</span>
      <span>共 ${fields.length} 个组件 · ${schema.rules.length} 条联动规则</span>
    </div>`;

  hideDropIndicator();
}

function renderDesignCard(f, index, total, insights) {
  const meta = FIELD_META[f.type];
  const selected = state.selectedId === f.id;
  const width = f.type === 'section' ? 100 : (f.width === 50 ? 50 : 100);
  const st = f.type !== 'section' ? insights.evalResult.states[f.key] : null;
  const hiddenByRule = !!(st && !st.visible);

  const badges = [];
  if (f.type !== 'section') {
    const formula = insights.formulaTargets[f.key];
    if (formula) badges.push(`<span class="fcard-badge badge-formula" title="公式：${esc(formula.expr)}">${icon('zap', 11)} 自动计算</span>`);
    if (f.type === 'subtable') {
      const colFormula = (f.columns || []).find((c) => insights.formulaTargets[`${f.key}.${c.key}`]);
      if (colFormula) badges.push(`<span class="fcard-badge badge-formula" title="公式：${esc(insights.formulaTargets[`${f.key}.${colFormula.key}`].expr)}">${icon('zap', 11)} 列自动计算</span>`);
    }
  }
  const ctrls = f.type !== 'section' ? (insights.controlled[f.key] || []).filter((c) => c.enabled) : [];
  if (ctrls.some((c) => c.type === 'visibility')) badges.push(`<span class="fcard-badge badge-cond">${icon('eye', 11)} 条件显隐</span>`);
  if (ctrls.some((c) => c.type === 'required')) badges.push(`<span class="fcard-badge badge-req">${icon('checkCircle', 11)} 条件必填</span>`);
  if (ctrls.some((c) => c.type === 'disabled')) badges.push(`<span class="fcard-badge badge-dis">${icon('power', 11)} 条件禁用</span>`);
  if (hiddenByRule) badges.push(`<span class="fcard-badge badge-hidden-rule" title="在当前默认值下被联动规则隐藏，填写预览态可触发显示">${icon('eyeOff', 11)} 默认隐藏</span>`);

  const widthControl = f.type === 'section'
    ? `<span class="fw-fixed">分组标题 · 整行</span>`
    : `<div class="float-width" role="group" aria-label="栅格宽度">
        <button class="fw-btn${width === 50 ? ' is-on' : ''}" data-action="set-width" data-width="50" title="切换为半宽 50%">50%</button>
        <button class="fw-btn${width === 100 ? ' is-on' : ''}" data-action="set-width" data-width="100" title="切换为整行 100%">100%</button>
      </div>`;

  const floatBar = `<div class="fcard-float" role="toolbar" aria-label="字段快捷操作">
    ${widthControl}
    <span class="float-sep"></span>
    <button class="float-btn" data-action="move-up" title="上移"${index === 0 ? ' disabled' : ''}>${icon('arrowUp', 13)}<span>上移</span></button>
    <button class="float-btn" data-action="move-down" title="下移"${index === total - 1 ? ' disabled' : ''}>${icon('arrowDown', 13)}<span>下移</span></button>
    <button class="float-btn" data-action="duplicate-field" title="复制字段">${icon('copy', 13)}<span>复制</span></button>
    <button class="float-btn danger" data-action="delete-field" title="删除字段">${icon('trash', 13)}<span>删除</span></button>
  </div>`;

  if (f.type === 'section') {
    return `<div class="fcard fcard-section${selected ? ' is-selected' : ''}" data-field-id="${f.id}" data-field-type="section" data-width="100">
      ${floatBar}
      <div class="fcard-head fcard-head-section">
        <span class="fcard-grip" data-drag-handle title="按住拖拽调整顺序">${icon('grip', 15)}</span>
        <span class="fcard-type tone-slate">${icon('section', 14)}</span>
        <span class="fcard-label">${esc(f.label)}</span>
        <span class="fcard-badges"><span class="fcard-badge badge-neutral">${icon('layout', 11)} 分组标题</span></span>
        <span class="fcard-width-tag">100%</span>
      </div>
      <div class="fcard-section-desc">${esc(f.description || '分组说明（选填）')}</div>
    </div>`;
  }

  return `<div class="fcard${selected ? ' is-selected' : ''}${width === 100 ? ' w-full' : ' w-half'}${hiddenByRule ? ' is-rule-hidden' : ''}" data-field-id="${f.id}" data-field-type="${f.type}" data-width="${width}">
    ${floatBar}
    <div class="fcard-head">
      <span class="fcard-grip" data-drag-handle title="按住拖拽调整顺序">${icon('grip', 15)}</span>
      <span class="fcard-type tone-${meta.tone}">${icon(meta.icon, 14)}</span>
      <span class="fcard-label">${esc(f.label)}${f.required ? '<em class="fcard-req" title="必填字段">*</em>' : ''}</span>
      <code class="fcard-key" title="字段键名 key">${esc(f.key)}</code>
      <span class="fcard-badges">${badges.join('')}</span>
      <span class="fcard-width-tag">${width}%</span>
    </div>
    <div class="fcard-mock">${renderMockControl(f, insights)}</div>
  </div>`;
}

function mockTextOrPlaceholder(f, insights) {
  const meta = FIELD_META[f.type];
  if (insights.formulaTargets[f.key] && f.type === 'number') {
    const val = insights.evalResult.values[f.key];
    return { text: computedValueText(f, val), cls: 'mock-computed' };
  }
  const dv = f.defaultValue;
  if (f.type === 'number') {
    if (dv !== '' && dv !== null && dv !== undefined) return { text: formatNumber(dv), cls: 'mock-val' };
    return { text: f.placeholder || '请输入数字', cls: 'mock-ph' };
  }
  if (dv !== '' && dv !== null && dv !== undefined && !(Array.isArray(dv) && !dv.length)) {
    return { text: String(dv), cls: 'mock-val' };
  }
  return { text: f.placeholder || (meta.name === '日期选择器' ? '请选择日期' : '请输入内容'), cls: 'mock-ph' };
}

function renderMockControl(f, insights) {
  const meta = FIELD_META[f.type];
  if (f.type === 'text') {
    const d = mockTextOrPlaceholder(f, insights);
    return `<div class="mock-input"><span class="${d.cls}">${esc(d.text)}</span></div>`;
  }
  if (f.type === 'textarea') {
    const d = mockTextOrPlaceholder(f, insights);
    return `<div class="mock-input mock-textarea"><span class="${d.cls}">${esc(d.text)}</span></div>`;
  }
  if (f.type === 'number') {
    const d = mockTextOrPlaceholder(f, insights);
    const formula = insights.formulaTargets[f.key];
    return `<div class="mock-input mock-affix${formula ? ' is-computed' : ''}">
      <span class="${d.cls}">${esc(d.text)}</span>
      ${formula ? `<span class="mock-fx" title="公式：${esc(formula.expr)}">${icon('zap', 12)} 自动计算</span>` : ''}
      ${f.unit ? `<span class="mock-unit">${esc(f.unit)}</span>` : ''}
    </div>`;
  }
  if (f.type === 'select') {
    const opt = (f.options || []).find((o) => o.value === String(f.defaultValue));
    return `<div class="mock-input mock-select">
      <span class="${opt ? 'mock-val' : 'mock-ph'}">${esc(opt ? opt.label : (f.placeholder || '请选择'))}</span>
      ${icon('chevronDown', 15)}
    </div>`;
  }
  if (f.type === 'radio') {
    return `<div class="mock-pills">${(f.options || []).map((o) => {
      const on = String(f.defaultValue) === o.value;
      return `<span class="mock-pill mock-radio-pill${on ? ' is-on' : ''}"><i class="mock-radio-dot"></i>${esc(o.label)}</span>`;
    }).join('')}</div>`;
  }
  if (f.type === 'checkbox') {
    const defs = Array.isArray(f.defaultValue) ? f.defaultValue.map(String) : [];
    return `<div class="mock-pills">${(f.options || []).map((o) => {
      const on = defs.includes(o.value);
      return `<span class="mock-pill mock-check-pill${on ? ' is-on' : ''}"><i class="mock-check-box">${on ? icon('check', 10) : ''}</i>${esc(o.label)}</span>`;
    }).join('')}</div>`;
  }
  if (f.type === 'date') {
    const has = !!f.defaultValue;
    return `<div class="mock-input mock-date">
      <span class="${has ? 'mock-val' : 'mock-ph'}">${esc(has ? f.defaultValue : (f.placeholder || '请选择日期'))}</span>
      ${icon('calendar', 15)}
    </div>`;
  }
  if (f.type === 'rate') {
    const max = f.maxStars || 5;
    const val = Math.max(0, Math.min(max, toNum(f.defaultValue)));
    const stars = [];
    for (let i = 1; i <= max; i++) stars.push(`<span class="mock-star${i <= val ? ' is-on' : ''}">${icon(i <= val ? 'starFill' : 'star', 17)}</span>`);
    return `<div class="mock-rate">${stars.join('')}<span class="mock-rate-val">${val ? `${val} / ${max}` : '未评分'}</span></div>`;
  }
  if (f.type === 'switch') {
    const on = !!f.defaultValue;
    return `<div class="mock-switch-wrap"><span class="mock-switch${on ? ' is-on' : ''}"><i></i></span><span class="mock-switch-text">${esc(on ? (f.onText || '开启') : (f.offText || '关闭'))}</span></div>`;
  }
  if (f.type === 'subtable') {
    return renderSubtableMock(f, insights);
  }
  return '';
}

function renderSubtableMock(f, insights) {
  const cols = f.columns || [];
  const rows = (f.rows || []).slice(0, 2);
  const liveRows = (insights.evalResult.values[f.key] || []).slice(0, 2);
  const headHtml = cols.map((c) => `<th style="min-width:${Math.max(56, Math.round((c.width || 100) * 0.72))}px">${esc(c.label)}${c.computed ? '<em class="col-fx">ƒx</em>' : ''}</th>`).join('');
  let bodyHtml = '';
  if (!rows.length) {
    bodyHtml = `<tr><td class="mock-sub-empty" colspan="${Math.max(1, cols.length)}">${icon('table', 15)} 暂无明细行 · 填写预览态可点击「+ 添加一行」动态新增</td></tr>`;
  } else {
    bodyHtml = rows.map((r, ri) => `<tr>${cols.map((c) => {
      const src = liveRows[ri] || r;
      let val = c.computed ? (src ? src[c.key] : '') : (r ? r[c.key] : '');
      let text = '';
      if (c.type === 'select') {
        const opt = (c.options || []).find((o) => o.value === String(val));
        text = opt ? opt.label : (val === '' || val === null || val === undefined ? '—' : String(val));
      } else if (c.type === 'number') {
        text = val === '' || val === null || val === undefined ? '—' : formatNumber(val);
      } else {
        text = val ? String(val) : '—';
      }
      return `<td class="${c.computed ? 'mock-sub-computed' : ''}">${esc(text)}</td>`;
    }).join('')}</tr>`).join('');
  }
  // 汇总已配置公式的计算列
  let totalText = '';
  const computedCols = cols.filter((c) => insights.formulaTargets[`${f.key}.${c.key}`]);
  if (computedCols.length && liveRows.length) {
    const sums = computedCols.map((c) => {
      const s = liveRows.reduce((acc, r) => acc + toNum(r[c.key]), 0);
      return `${esc(c.label)}合计 <b>${formatMoney(s)}</b>`;
    });
    totalText = sums.join(' · ');
  } else {
    totalText = `共 ${cols.length} 列 · 已预置 ${(f.rows || []).length} 行示例数据`;
  }
  return `<div class="mock-subtable">
    <div class="mock-sub-scroll">
      <table class="mock-sub-table">
        <thead><tr>${headHtml}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    <div class="mock-sub-foot">
      <span class="mock-sub-foot-left">${icon('table', 13)} 动态行子表 · ${(f.rows || []).length} 行示例</span>
      <span class="mock-sub-foot-right">${totalText}</span>
    </div>
  </div>`;
}

/* ---------------- 拖拽插入指示线 ---------------- */

function computeDropIndex(clientX, clientY) {
  const grid = $('#canvasGrid');
  const cards = grid ? $$('.fcard', grid) : [];
  const total = state.schema.fields.length;
  if (!cards.length) return 0;
  for (let i = 0; i < cards.length; i++) {
    const r = cards[i].getBoundingClientRect();
    if (clientY < r.top) return i;
    if (clientY <= r.bottom && clientY >= r.top) {
      if (clientX < r.left + r.width / 2) return i;
      if (clientX <= r.right) return i + 1;
    }
  }
  return total;
}

function positionDropIndicator(index) {
  const ind = $('#dropIndicator');
  const grid = $('#canvasGrid');
  const pane = $('#designPane');
  if (!ind || !pane) return;
  if (!grid) { ind.style.display = 'none'; return; }
  const cards = $$('.fcard', grid);
  if (!cards.length) { ind.style.display = 'none'; return; }
  const gridRect = grid.getBoundingClientRect();
  const paneRect = pane.getBoundingClientRect();
  let top;
  if (index >= cards.length) {
    top = cards[cards.length - 1].getBoundingClientRect().bottom + 7;
  } else {
    top = cards[index].getBoundingClientRect().top - 9;
  }
  ind.style.display = 'block';
  ind.style.left = `${gridRect.left - paneRect.left}px`;
  ind.style.top = `${top - paneRect.top}px`;
  ind.style.width = `${gridRect.width}px`;
}

function hideDropIndicator() {
  const ind = $('#dropIndicator');
  if (ind) ind.style.display = 'none';
}