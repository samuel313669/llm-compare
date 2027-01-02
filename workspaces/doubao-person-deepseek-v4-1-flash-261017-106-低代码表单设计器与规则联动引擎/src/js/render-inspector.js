/* ============================================================
   右侧属性检查器：字段属性 / 表单设置 / 联动规则列表
   ============================================================ */
const COLUMN_TYPE_LABELS = { text: '文本', number: '数字', select: '下拉', date: '日期' };

function renderInspector(resetScroll = false) {
  const el = $('#inspector');
  if (!el) return;
  const prevBody = $('#inspectorBody');
  const prevScroll = prevBody ? prevBody.scrollTop : 0;
  const field = getSelectedField();
  const tab = state.inspectorTab;
  const rulesCount = state.schema.rules.length;
  const bodyHtml = tab === 'rules'
    ? renderRulesTabHtml()
    : (field ? renderFieldPropsHtml(field) : renderFormSettingsHtml());

  el.innerHTML = `
    <div class="insp-tabs" role="tablist" aria-label="属性检查器">
      <button class="insp-tab${tab === 'props' ? ' is-active' : ''}" role="tab" aria-selected="${tab === 'props'}" data-action="switch-inspector-tab" data-tab="props">
        ${icon('sliders', 14)}<span>${field ? '字段属性' : '表单设置'}</span>
      </button>
      <button class="insp-tab${tab === 'rules' ? ' is-active' : ''}" role="tab" aria-selected="${tab === 'rules'}" data-action="switch-inspector-tab" data-tab="rules">
        ${icon('zap', 14)}<span>联动规则</span><em class="tab-count">${rulesCount}</em>
      </button>
    </div>
    <div class="insp-body" id="inspectorBody">${bodyHtml}</div>
  `;
  const newBody = $('#inspectorBody');
  if (newBody) newBody.scrollTop = resetScroll ? 0 : prevScroll;
}

function toggleRowHtml(prop, checked, title, hint = '') {
  return `<label class="toggle-row">
    <span class="toggle-text"><b>${title}</b>${hint ? `<small>${hint}</small>` : ''}</span>
    <span class="switch-ui"><input type="checkbox" data-prop="${prop}"${checked ? ' checked' : ''}><i></i></span>
  </label>`;
}

function renderFormSettingsHtml() {
  const s = state.schema;
  const dataCount = getDataFields(s).length;
  const enabledRules = s.rules.filter((r) => r.enabled !== false).length;
  const subCount = s.fields.filter((f) => f.type === 'subtable').length;
  return `
    <div class="insp-head form-head">
      <span class="insp-type-icon tone-royal">${icon('formInput', 19)}</span>
      <div class="insp-head-info"><b>表单设置</b><span>未选中字段 · 点击画布卡片可编辑字段属性</span></div>
    </div>
    <div class="insp-section">
      <div class="insp-sec-title"><span>表单信息</span><small>同步到画布与 Schema</small></div>
      <div class="prop-row">
        <label class="prop-label" for="formName">表单标题</label>
        <input id="formName" class="inp" type="text" data-form-prop="name" value="${esc(s.name)}" placeholder="请输入表单标题" maxlength="60" autocomplete="off">
      </div>
      <div class="prop-row">
        <label class="prop-label" for="formDesc">表单说明</label>
        <textarea id="formDesc" class="inp inp-area" rows="3" data-form-prop="description" placeholder="说明表单用途与填写要求">${esc(s.description)}</textarea>
      </div>
      <div class="prop-row">
        <label class="prop-label" for="formSubmit">提交按钮文案</label>
        <input id="formSubmit" class="inp" type="text" data-form-prop="submitText" value="${esc(s.submitText)}" placeholder="提交" maxlength="20" autocomplete="off">
      </div>
    </div>
    <div class="insp-section">
      <div class="insp-sec-title"><span>画布概览</span><small>实时统计</small></div>
      <div class="stat-grid">
        <div class="stat-cell"><b>${dataCount}</b><span>数据字段</span></div>
        <div class="stat-cell"><b>${s.rules.length}</b><span>联动规则</span></div>
        <div class="stat-cell"><b>${enabledRules}</b><span>启用规则</span></div>
        <div class="stat-cell"><b>${subCount}</b><span>明细子表</span></div>
      </div>
      <div class="insp-tip">${icon('info', 14)}<span>选中画布中的任意字段卡片，可在此配置字段键名、标签、默认值、校验规则与子表列定义。</span></div>
    </div>
    <div class="insp-section">
      <div class="insp-sec-title"><span>快捷入口</span></div>
      <button class="btn btn-soft btn-block" data-action="switch-inspector-tab" data-tab="rules">${icon('zap', 14)} 管理跨字段联动规则（${s.rules.length}）</button>
    </div>
  `;
}

function renderFieldPropsHtml(f) {
  const meta = FIELD_META[f.type];
  const sections = [];

  // ---- 基础设置 ----
  const baseRows = [];
  if (f.type !== 'section') {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propKey">字段键名 <code>key</code></label>
      <div class="key-wrap">
        <span class="key-prefix">{{</span>
        <input id="propKey" class="inp inp-mono key-inp" type="text" data-prop="key" value="${esc(f.key)}" spellcheck="false" autocomplete="off" aria-label="字段键名">
        <span class="key-suffix">}}</span>
      </div>
      <div class="field-hint" id="keyHint">仅允许字母、数字、下划线且不能以数字开头；修改后规则与公式中的引用会自动同步。</div>
    </div>`);
  }
  baseRows.push(`<div class="prop-row">
    <label class="prop-label" for="propLabel">中文标签</label>
    <input id="propLabel" class="inp" type="text" data-prop="label" value="${esc(f.label)}" placeholder="请输入字段标签" maxlength="30" autocomplete="off">
  </div>`);
  if (['text', 'textarea', 'number', 'select', 'date'].includes(f.type)) {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propPlaceholder">占位提示</label>
      <input id="propPlaceholder" class="inp" type="text" data-prop="placeholder" value="${esc(f.placeholder || '')}" placeholder="输入框为空时的提示文字" maxlength="60" autocomplete="off">
    </div>`);
  }
  if (f.type === 'section') {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propSecDesc">分组说明</label>
      <textarea id="propSecDesc" class="inp inp-area" rows="2" data-prop="description" placeholder="分组标题下方的说明文字">${esc(f.description || '')}</textarea>
    </div>`);
  } else if (f.type === 'subtable') {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propSubDesc">字段说明</label>
      <textarea id="propSubDesc" class="inp inp-area" rows="2" data-prop="description" placeholder="显示在子表标题下方的说明">${esc(f.description || '')}</textarea>
    </div>`);
  } else {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propHelp">字段说明 <small>选填</small></label>
      <input id="propHelp" class="inp" type="text" data-prop="help" value="${esc(f.help || '')}" placeholder="显示在控件下方的辅助说明" maxlength="60" autocomplete="off">
    </div>`);
  }
  if (f.type === 'number') {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propUnit">单位 <small>选填，如 元 / 天 / 人</small></label>
      <input id="propUnit" class="inp" type="text" data-prop="unit" value="${esc(f.unit || '')}" placeholder="如：元" maxlength="8" autocomplete="off">
    </div>`);
  }
  if (f.type === 'switch') {
    baseRows.push(`<div class="prop-row">
      <div class="grid-2">
        <div><label class="prop-label" for="propOnText">开启文案</label><input id="propOnText" class="inp" type="text" data-prop="onText" value="${esc(f.onText || '开启')}" placeholder="开启" maxlength="10" autocomplete="off"></div>
        <div><label class="prop-label" for="propOffText">关闭文案</label><input id="propOffText" class="inp" type="text" data-prop="offText" value="${esc(f.offText || '关闭')}" placeholder="关闭" maxlength="10" autocomplete="off"></div>
      </div>
    </div>`);
  }
  if (f.type === 'rate') {
    baseRows.push(`<div class="prop-row">
      <label class="prop-label" for="propMaxStars">星级数量</label>
      <select id="propMaxStars" class="inp" data-prop="maxStars">
        ${[3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<option value="${n}"${(f.maxStars || 5) === n ? ' selected' : ''}>${n} 星</option>`).join('')}
      </select>
    </div>`);
  }
  if (f.type !== 'section') {
    const width = f.width === 50 ? 50 : 100;
    baseRows.push(`<div class="prop-row">
      <label class="prop-label">栅格宽度</label>
      <div class="seg-control" role="group" aria-label="栅格宽度">
        <button class="seg-btn${width === 50 ? ' is-on' : ''}" data-action="set-width" data-width="50">${icon('layout', 13)} 半宽 50%</button>
        <button class="seg-btn${width === 100 ? ' is-on' : ''}" data-action="set-width" data-width="100">${icon('layout', 13)} 整行 100%</button>
      </div>
    </div>`);
  } else {
    baseRows.push(`<div class="insp-tip compact">${icon('info', 13)}<span>分组标题固定占整行 100%，用于将表单划分为清晰的业务区块。</span></div>`);
  }
  sections.push(`<div class="insp-section">
    <div class="insp-sec-title"><span>基础设置</span><small>${meta.name}</small></div>
    ${baseRows.join('')}
  </div>`);

  // ---- 默认值 ----
  if (!['section', 'subtable'].includes(f.type)) {
    sections.push(renderDefaultValueSection(f));
  }

  // ---- 枚举选项 ----
  if (OPTION_TYPES.includes(f.type)) {
    const options = f.options || [];
    sections.push(`<div class="insp-section">
      <div class="insp-sec-title"><span>枚举选项</span><small>${options.length} 项 · 可增删</small></div>
      <div class="opt-head"><span>显示文本</span><span>存储值</span></div>
      <div class="opt-list">
        ${options.map((o, i) => `<div class="opt-row">
          <span class="opt-idx">${i + 1}</span>
          <input class="inp inp-sm" type="text" data-prop="option-label" data-index="${i}" value="${esc(o.label)}" placeholder="显示文本" aria-label="选项 ${i + 1} 显示文本" autocomplete="off">
          <input class="inp inp-sm inp-mono" type="text" data-prop="option-value" data-index="${i}" value="${esc(o.value)}" placeholder="存储值" aria-label="选项 ${i + 1} 存储值" autocomplete="off">
          <button class="icon-btn sm danger" data-action="option-delete" data-index="${i}" title="删除选项"${options.length <= 1 ? ' disabled' : ''}>${icon('trash', 13)}</button>
        </div>`).join('')}
      </div>
      <button class="btn btn-dashed btn-block btn-sm" data-action="option-add">${icon('plus', 13)} 添加选项</button>
    </div>`);
  }

  // ---- 校验规则 ----
  if (f.type === 'subtable') {
    sections.push(`<div class="insp-section">
      <div class="insp-sec-title"><span>校验规则</span><small>子表整体校验</small></div>
      ${toggleRowHtml('required', !!f.required, '必填（至少保留一行明细）', '关闭后允许提交空明细表')}
    </div>`);
    sections.push(renderSubtableColumnsHtml(f));
    sections.push(renderSubtableRowsHtml(f));
  } else if (f.type !== 'section') {
    const valRows = [];
    valRows.push(toggleRowHtml('required', !!f.required, '必填字段', f.type === 'switch' ? '开启后必须打开此开关才能通过校验' : '提交校验时不允许为空'));
    if (f.type === 'number') {
      valRows.push(`<div class="prop-row">
        <label class="prop-label">数值范围 <small>选填，留空表示不限制</small></label>
        <div class="input-range-grid">
          <div class="range-cell"><span>最小</span><input class="inp inp-sm" type="number" data-prop="min" value="${f.min === null || f.min === undefined ? '' : f.min}" placeholder="不限" step="any" aria-label="最小值"></div>
          <div class="range-cell"><span>最大</span><input class="inp inp-sm" type="number" data-prop="max" value="${f.max === null || f.max === undefined ? '' : f.max}" placeholder="不限" step="any" aria-label="最大值"></div>
        </div>
        <div class="field-hint error is-hidden" id="rangeError"></div>
      </div>`);
    }
    if (f.type === 'text' || f.type === 'textarea') {
      const presetId = getPatternPresetId(f);
      const showCustom = presetId === 'custom';
      valRows.push(`<div class="prop-row">
        <label class="prop-label" for="propPatternPreset">正则格式校验</label>
        <select id="propPatternPreset" class="inp" data-prop="patternPreset">
          ${PATTERN_PRESETS.map((p) => `<option value="${p.id}"${p.id === presetId ? ' selected' : ''}>${p.label}</option>`).join('')}
        </select>
      </div>`);
      valRows.push(`<div id="customPatternBox" class="${showCustom ? '' : 'is-hidden'}">
        <div class="prop-row">
          <label class="prop-label" for="propPattern">正则表达式</label>
          <input id="propPattern" class="inp inp-mono" type="text" data-prop="pattern" value="${esc(f.pattern || '')}" placeholder="如：^1[3-9]\\d{9}$" spellcheck="false" autocomplete="off">
        </div>
        <div class="prop-row">
          <label class="prop-label" for="propPatternMsg">校验失败提示</label>
          <input id="propPatternMsg" class="inp" type="text" data-prop="patternMessage" value="${esc(f.patternMessage || '')}" placeholder="格式不正确时的提示文案" maxlength="50" autocomplete="off">
        </div>
        <div class="field-hint error is-hidden" id="patternError"></div>
      </div>`);
    }
    sections.push(`<div class="insp-section">
      <div class="insp-sec-title"><span>校验规则</span><small>${f.required ? '含必填约束' : '选填字段'}</small></div>
      ${valRows.join('')}
    </div>`);
  }

  return `
    <div class="insp-head">
      <span class="insp-type-icon tone-${meta.tone}">${icon(meta.icon, 19)}</span>
      <div class="insp-head-info"><b>${esc(f.label || meta.name)}</b><span>${meta.name}${f.type !== 'section' ? ` · <code>${esc(f.key)}</code>` : ' · 布局组件'}</span></div>
      <button class="icon-btn" data-action="deselect-field" title="取消选中字段">${icon('x', 15)}</button>
    </div>
    ${sections.join('')}
  `;
}

function renderDefaultValueSection(f) {
  let control = '';
  let hint = '预览态初始填充值，可在 Schema 中同步修改。';
  if (f.type === 'checkbox') {
    const defs = Array.isArray(f.defaultValue) ? f.defaultValue.map(String) : [];
    const opts = f.options || [];
    control = opts.length
      ? `<div class="def-check-list">${opts.map((o) => `<label class="def-check"><input type="checkbox" data-prop="default-check" data-value="${esc(o.value)}"${defs.includes(o.value) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}</div>`
      : `<div class="field-hint">请先添加枚举选项</div>`;
    hint = '勾选的选项将作为预览态的初始值。';
  } else if (f.type === 'select' || f.type === 'radio') {
    control = `<select class="inp" data-prop="default" aria-label="默认值">
      <option value=""${f.defaultValue === '' ? ' selected' : ''}>（不设置默认值）</option>
      ${(f.options || []).map((o) => `<option value="${esc(o.value)}"${String(f.defaultValue) === o.value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
    </select>`;
  } else if (f.type === 'switch') {
    control = toggleRowHtml('default', !!f.defaultValue, '默认开启', `关闭时预览态初始为「${esc(f.offText || '关闭')}」`);
    hint = '';
  } else if (f.type === 'rate') {
    const max = f.maxStars || 5;
    control = `<select class="inp" data-prop="default" aria-label="默认星级">
      ${[0].concat(Array.from({ length: max }, (_, i) => i + 1)).map((n) => `<option value="${n}"${toNum(f.defaultValue) === n ? ' selected' : ''}>${n === 0 ? '未评分（0 星）' : n + ' 星'}</option>`).join('')}
    </select>`;
  } else if (f.type === 'number') {
    control = `<div class="input-affix"><input class="inp" type="number" step="any" data-prop="default" value="${f.defaultValue === '' || f.defaultValue === null || f.defaultValue === undefined ? '' : f.defaultValue}" placeholder="留空表示不设默认值"><span class="input-affix-unit">${esc(f.unit || '')}</span></div>`;
  } else if (f.type === 'date') {
    control = `<input class="inp" type="date" data-prop="default" value="${esc(f.defaultValue || '')}">`;
  } else if (f.type === 'textarea') {
    control = `<textarea class="inp inp-area" rows="2" data-prop="default" placeholder="留空表示不设默认值">${esc(f.defaultValue || '')}</textarea>`;
  } else {
    control = `<input class="inp" type="text" data-prop="default" value="${esc(f.defaultValue || '')}" placeholder="留空表示不设默认值" autocomplete="off">`;
  }
  return `<div class="insp-section">
    <div class="insp-sec-title"><span>默认值</span><small>预览初始值</small></div>
    <div class="prop-row">${control}</div>
    ${hint ? `<div class="insp-tip compact">${icon('info', 13)}<span>${hint}</span></div>` : ''}
  </div>`;
}

function renderSubtableColumnsHtml(f) {
  const cols = f.columns || [];
  return `<div class="insp-section">
    <div class="insp-sec-title"><span>子表列定义</span><small>${cols.length} 列 · 可增删改</small></div>
    <div class="col-list">
      ${cols.map((c, ci) => `<div class="col-card" data-col-index="${ci}">
        <div class="col-card-head">
          <span class="col-idx">${ci + 1}</span>
          <span class="col-type-name">${COLUMN_TYPE_LABELS[c.type] || c.type}列</span>
          ${c.computed ? `<span class="col-computed-tag">${icon('zap', 10)} 公式列</span>` : ''}
          <span class="col-card-sp"></span>
          <button class="icon-btn sm danger" data-action="column-delete" data-index="${ci}" title="删除此列"${cols.length <= 1 ? ' disabled' : ''}>${icon('trash', 12)}</button>
        </div>
        <div class="grid-2">
          <div class="prop-row"><label class="prop-label">列名称</label><input class="inp inp-sm" type="text" data-prop="col-label" data-index="${ci}" value="${esc(c.label)}" aria-label="列名称" autocomplete="off"></div>
          <div class="prop-row"><label class="prop-label">列键名 <code>key</code></label><input class="inp inp-sm inp-mono" type="text" data-prop="col-key" data-index="${ci}" value="${esc(c.key)}" spellcheck="false" aria-label="列键名" autocomplete="off"></div>
        </div>
        <div class="col-type-grid">
          <div class="prop-row"><label class="prop-label">类型</label>
            <select class="inp inp-sm" data-prop="col-type" data-index="${ci}" aria-label="列类型">
              ${COLUMN_TYPES.map((t) => `<option value="${t}"${c.type === t ? ' selected' : ''}>${COLUMN_TYPE_LABELS[t]}</option>`).join('')}
            </select>
          </div>
          <div class="prop-row"><label class="prop-label">宽度(px)</label><input class="inp inp-sm" type="number" data-prop="col-width" data-index="${ci}" value="${c.width || 100}" min="60" max="420" step="10" aria-label="列宽度"></div>
          <div class="prop-row"><label class="prop-label">约束</label>
            <div class="inline-checks">
              <label class="inline-check"><input type="checkbox" data-prop="col-required" data-index="${ci}"${c.required ? ' checked' : ''}><span>必填</span></label>
              ${c.type === 'number' ? `<label class="inline-check"><input type="checkbox" data-prop="col-computed" data-index="${ci}"${c.computed ? ' checked' : ''}><span>公式列</span></label>` : ''}
            </div>
          </div>
        </div>
        ${c.type === 'select' ? `<div class="prop-row"><label class="prop-label">下拉选项 <small>英文逗号分隔，如：交通费, 住宿费</small></label><input class="inp inp-sm" type="text" data-prop="col-options" data-index="${ci}" value="${esc((c.options || []).map((o) => o.value).join(', '))}" aria-label="下拉选项" autocomplete="off"></div>` : ''}
        ${c.type === 'number' && !c.computed ? `<div class="grid-2">
          <div class="prop-row"><label class="prop-label">最小值</label><input class="inp inp-sm" type="number" data-prop="col-min" data-index="${ci}" value="${c.min === null || c.min === undefined ? '' : c.min}" placeholder="不限" step="any" aria-label="列最小值"></div>
          <div class="prop-row"><label class="prop-label">最大值</label><input class="inp inp-sm" type="number" data-prop="col-max" data-index="${ci}" value="${c.max === null || c.max === undefined ? '' : c.max}" placeholder="不限" step="any" aria-label="列最大值"></div>
        </div>` : ''}
        ${c.type === 'text' ? `<div class="prop-row"><label class="prop-label">占位提示</label><input class="inp inp-sm" type="text" data-prop="col-placeholder" data-index="${ci}" value="${esc(c.placeholder || '')}" placeholder="单元格占位提示" aria-label="列占位提示" autocomplete="off"></div>` : ''}
      </div>`).join('')}
    </div>
    <button class="btn btn-dashed btn-block btn-sm" data-action="column-add">${icon('plus', 13)} 添加一列</button>
  </div>`;
}

function renderSubtableRowsHtml(f) {
  const cols = f.columns || [];
  const rows = f.rows || [];
  const rowsHtml = rows.length
    ? `<div class="init-rows">${rows.map((row, ri) => `<div class="init-row">
        <div class="init-row-head"><span>第 ${ri + 1} 行</span><button class="icon-btn sm danger" data-action="init-row-delete" data-index="${ri}" title="删除示例行">${icon('x', 12)}</button></div>
        <div class="init-row-grid">${cols.map((c) => {
          const val = row[c.key];
          if (c.type === 'number') return `<label class="mini-field"><span>${esc(c.label)}</span><input class="inp inp-sm" type="number" step="any" data-prop="init-cell" data-row="${ri}" data-col="${esc(c.key)}" value="${val === '' || val === null || val === undefined ? '' : val}"${c.computed ? ' disabled title="公式列由规则自动计算"' : ''}></label>`;
          if (c.type === 'select') return `<label class="mini-field"><span>${esc(c.label)}</span><select class="inp inp-sm" data-prop="init-cell" data-row="${ri}" data-col="${esc(c.key)}"><option value="">请选择</option>${(c.options || []).map((o) => `<option value="${esc(o.value)}"${String(val) === o.value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
          if (c.type === 'date') return `<label class="mini-field"><span>${esc(c.label)}</span><input class="inp inp-sm" type="date" data-prop="init-cell" data-row="${ri}" data-col="${esc(c.key)}" value="${esc(val || '')}"></label>`;
          return `<label class="mini-field"><span>${esc(c.label)}</span><input class="inp inp-sm" type="text" data-prop="init-cell" data-row="${ri}" data-col="${esc(c.key)}" value="${esc(val || '')}" autocomplete="off"></label>`;
        }).join('')}</div>
      </div>`).join('')}</div>`
    : `<div class="rows-empty">${icon('table', 16)}<span>暂无初始示例行，预览态将从空明细开始</span></div>`;
  return `<div class="insp-section">
    <div class="insp-sec-title"><span>初始示例行</span><small>预览态默认填充 · ${rows.length} 行</small></div>
    ${rowsHtml}
    <button class="btn btn-dashed btn-block btn-sm" data-action="init-row-add">${icon('plus', 13)} 添加示例行</button>
    <div class="insp-tip">${icon('info', 14)}<span>小计 / 合计等公式列请在「联动规则」中配置公式，填写预览态会自动计算并锁定为只读。</span></div>
  </div>`;
}

/* ---------------- 联动规则列表 ---------------- */

function ruleConditionValueLabel(f, value) {
  if (!f) return String(value ?? '');
  if (f.type === 'switch') return exprBool(value) ? '是（true）' : '否（false）';
  if (OPTION_TYPES.includes(f.type)) {
    const opt = (f.options || []).find((o) => o.value === String(value));
    if (opt) return opt.label;
  }
  if (value === '' || value === null || value === undefined) return '（空）';
  return String(value);
}

function renderRuleCard(rule, schema) {
  const conds = rule.conditions || [];
  const condHtml = conds.length
    ? conds.map((c, i) => {
      const f = getFieldByKey(schema, c.field);
      const opDef = RULE_OPS.find((o) => o.id === c.op);
      const noVal = NO_VALUE_OPS.includes(c.op);
      return `${i > 0 ? `<span class="cond-logic">${rule.logic === 'OR' ? '或' : '且'}</span>` : ''}<span class="cond-chip"><small>${esc(f ? f.label : (c.field || '未知字段'))}</small><em>${esc(opDef ? opDef.label : c.op)}</em>${noVal ? '' : `<b>${esc(ruleConditionValueLabel(f, c.value))}</b>`}</span>`;
    }).join('')
    : `<span class="cond-always">${icon('zap', 12)} 始终执行（无条件）</span>`;

  const actsHtml = (rule.actions || []).map((a) => {
    const def = ACTION_TYPES.find((t) => t.id === a.type) || { icon: 'zap', short: a.type };
    if (a.type === 'formula') {
      const parsed = parseFormulaTarget(a.target, schema);
      const tLabel = parsed
        ? (parsed.kind === 'column' ? `${parsed.field.label}.${parsed.columnDef.label}` : parsed.field.label)
        : (a.target || '未选择目标');
      return `<div class="act-row"><span class="act-tag tag-formula">${icon(def.icon, 11)} ${def.short || def.label}</span>
        <div class="act-main"><span class="act-target">${esc(tLabel)}</span><span class="act-eq">=</span><code class="act-expr">${esc(a.expr || '（未填写）')}</code></div></div>`;
    }
    const f = getFieldByKey(schema, a.target);
    const tLabel = f ? f.label : (a.target || '未选择目标');
    const desc = def.desc ? def.desc.replace('条件满足时', '').replace('，否则', ' / 否则') : '';
    return `<div class="act-row"><span class="act-tag tag-${a.type}">${icon(def.icon, 11)} ${def.short || def.label}</span>
      <div class="act-main"><span class="act-target">${esc(tLabel)}</span><span class="act-desc">${a.type === 'visibility' ? '满足显示 / 否则隐藏' : a.type === 'required' ? '满足必填 / 否则选填' : '满足禁用 / 否则启用'}</span></div></div>`;
  }).join('');

  return `<div class="rule-card${rule.enabled === false ? ' is-disabled' : ''}" data-rule-id="${esc(rule.id)}">
    <div class="rule-card-head">
      <button class="mini-switch${rule.enabled === false ? '' : ' is-on'}" data-action="rule-toggle" data-rule-id="${esc(rule.id)}" role="switch" aria-checked="${rule.enabled !== false}" title="${rule.enabled === false ? '点击启用规则' : '点击停用规则'}"><i></i></button>
      <span class="rule-card-title" title="${esc(rule.name)}">${esc(rule.name)}</span>
      <span class="rule-state">${rule.enabled === false ? '已停用' : '启用中'}</span>
      <span class="rule-card-sp"></span>
      <button class="icon-btn sm" data-action="rule-edit" data-rule-id="${esc(rule.id)}" title="编辑规则">${icon('edit', 13)}</button>
      <button class="icon-btn sm danger" data-action="rule-delete" data-rule-id="${esc(rule.id)}" title="删除规则">${icon('trash', 13)}</button>
    </div>
    <div class="rule-card-body">
      <div class="rule-block"><span class="rule-kw kw-if">IF</span><div class="rule-conds">${condHtml}</div></div>
      <div class="rule-flow">${icon('chevronDown', 14)}</div>
      <div class="rule-block"><span class="rule-kw kw-then">THEN</span><div class="rule-acts">${actsHtml || '<span class="rule-empty-act">未配置动作</span>'}</div></div>
    </div>
  </div>`;
}

function renderRulesTabHtml() {
  const s = state.schema;
  const rules = s.rules || [];
  const enabledCount = rules.filter((r) => r.enabled !== false).length;
  const formulaCount = rules.reduce((acc, r) => acc + (r.actions || []).filter((a) => a.type === 'formula').length, 0);
  const listHtml = rules.length
    ? rules.map((r) => renderRuleCard(r, s)).join('')
    : `<div class="rules-empty">
        <div class="rules-empty-ico">${icon('zap', 26)}</div>
        <b>还没有联动规则</b>
        <p>新建一条 IF → THEN 规则，即可实现字段显隐、必填、禁用切换与跨字段公式计算。</p>
        <button class="btn btn-primary btn-sm" data-action="rule-new">${icon('plus', 14)} 新建第一条规则</button>
      </div>`;
  return `<div class="rules-panel">
    <div class="rules-hero">
      <div class="rules-hero-ico">${icon('zap', 19)}</div>
      <div class="rules-hero-text">
        <b>跨字段联动规则引擎</b>
        <p>IF 条件满足时执行 THEN 动作；公式由内置安全解析器求值，全程不使用 eval。</p>
      </div>
    </div>
    <div class="rules-stats">
      <div class="rs-cell"><b>${rules.length}</b><span>规则总数</span></div>
      <div class="rs-cell"><b>${enabledCount}</b><span>启用中</span></div>
      <div class="rs-cell"><b>${formulaCount}</b><span>公式动作</span></div>
    </div>
    <button class="btn btn-primary btn-block" data-action="rule-new">${icon('plus', 15)} 新建联动规则</button>
    <div class="rule-list">${listHtml}</div>
  </div>`;
}