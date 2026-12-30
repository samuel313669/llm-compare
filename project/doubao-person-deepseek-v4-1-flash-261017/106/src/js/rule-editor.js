/* ============================================================
   可视化跨字段联动规则编辑器（IF → THEN 弹窗）
   ============================================================ */
function defaultCondValue(field) {
  if (!field) return '';
  if (field.type === 'switch') return true;
  if (field.type === 'select' || field.type === 'radio' || field.type === 'checkbox') {
    return field.options && field.options[0] ? field.options[0].value : '';
  }
  if (field.type === 'date') return '';
  return '';
}

function openRuleModal(mode, ruleId) {
  const schema = state.schema;
  if (mode === 'new') {
    const scalars = getScalarFields(schema);
    const targets = getDataFields(schema);
    const firstField = scalars[0] || null;
    const actionTarget = targets.find((f) => !firstField || f.key !== firstField.key) || targets[0] || null;
    const rule = {
      id: uid('r'),
      name: `联动规则 ${schema.rules.length + 1}`,
      enabled: true,
      logic: 'AND',
      conditions: firstField ? [{ field: firstField.key, op: 'eq', value: defaultCondValue(firstField) }] : [],
      actions: actionTarget ? [{ type: 'visibility', target: actionTarget.key }] : []
    };
    state.ruleModal = { mode: 'new', selfIndex: -1, rule, errors: [], focus: '[data-rk="rule-name"]', focusSelect: true };
  } else {
    const idx = schema.rules.findIndex((r) => r.id === ruleId);
    if (idx < 0) return;
    state.ruleModal = { mode: 'edit', selfIndex: idx, rule: clone(schema.rules[idx]), errors: [], focus: null };
  }
  renderModal();
  if (mode === 'new') {
    const input = $('#rmName');
    if (input) { input.focus(); input.select(); }
  }
}

function closeRuleModal() {
  state.ruleModal = null;
  state.modal = null;
  renderModal();
}

function actionTypeDesc(type) {
  if (type === 'visibility') return '显隐联动：条件满足时平滑显示该字段，不满足时立即隐藏';
  if (type === 'required') return '必填联动：条件满足时设为必填（红色 * 并参与提交校验），不满足时恢复为选填';
  if (type === 'disabled') return '禁用联动：条件满足时锁定该字段为只读禁用，不满足时恢复可编辑';
  return '公式计算：条件满足时按安全公式实时计算并写入目标字段（自动只读）';
}

function renderCondValueControl(cond, ci, scalars) {
  const f = getFieldByKey(state.schema, cond.field);
  if (!f) return `<input class="inp inp-sm" type="text" value="" placeholder="先选择字段" disabled>`;
  if (NO_VALUE_OPS.includes(cond.op)) return `<input class="inp inp-sm" type="text" value="无需比较值" disabled>`;
  if (f.type === 'switch') {
    const val = exprBool(cond.value);
    return `<select class="inp inp-sm" data-rk="cond-value-${ci}" aria-label="条件比较值">
      <option value="true"${val ? ' selected' : ''}>是（true）</option>
      <option value="false"${!val ? ' selected' : ''}>否（false）</option>
    </select>`;
  }
  if (f.type === 'select' || f.type === 'radio' || f.type === 'checkbox') {
    const opts = f.options || [];
    const cur = String(cond.value ?? '');
    const hasCur = opts.some((o) => o.value === cur);
    return `<select class="inp inp-sm" data-rk="cond-value-${ci}" aria-label="条件比较值">
      ${!hasCur && cur !== '' ? `<option value="${esc(cur)}" selected>${esc(cur)}（自定义值）</option>` : ''}
      ${f.type === 'checkbox' || (cond.op === 'neq' || cond.op === 'not_contains') ? '' : ''}
      ${opts.map((o) => `<option value="${esc(o.value)}"${o.value === cur ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
    </select>`;
  }
  if (f.type === 'number' || f.type === 'rate') {
    return `<input class="inp inp-sm" type="number" step="any" data-rk="cond-value-${ci}" value="${esc(cond.value ?? '')}" placeholder="输入数值" aria-label="条件比较值">`;
  }
  if (f.type === 'date') {
    return `<input class="inp inp-sm" type="date" data-rk="cond-value-${ci}" value="${esc(cond.value ?? '')}" aria-label="条件比较日期">`;
  }
  return `<input class="inp inp-sm" type="text" data-rk="cond-value-${ci}" value="${esc(cond.value ?? '')}" placeholder="输入比较值" aria-label="条件比较值" autocomplete="off">`;
}

function formulaFieldChips(action, schema) {
  const chips = [];
  const parsed = parseFormulaTarget(action.target, schema);
  const subKey = parsed && parsed.kind === 'column' ? parsed.subtable : null;
  if (subKey) {
    const sub = getFieldByKey(schema, subKey);
    for (const c of sub.columns || []) {
      if (`${subKey}.${c.key}` === parsed.key) continue;
      chips.push({ label: c.label, insert: c.key, title: `当前行字段 ${subKey}.${c.key}` });
    }
  }
  for (const f of getScalarFields(schema)) {
    if (f.key === (parsed ? parsed.key : '')) continue;
    if (subKey && (sub.columns || []).some((c) => c.key === f.key)) continue;
    chips.push({ label: f.label, insert: f.key, title: `全局字段 ${f.key}` });
  }
  for (const f of schema.fields || []) {
    if (f.type !== 'subtable') continue;
    if (subKey === f.key) continue;
    for (const c of f.columns || []) {
      if (c.type !== 'number') continue;
      chips.push({ label: `SUM(${f.key}.${c.key})`, insert: `SUM(${f.key}.${c.key})`, title: `${f.label} · ${c.label} 列求和`, mono: true });
    }
  }
  return chips;
}

function formulaStatusHtml(action, schema) {
  const parsed = parseFormulaTarget(action.target, schema);
  if (!parsed) return `<span class="status-err">${icon('alertCircle', 13)} 请选择公式目标字段</span>`;
  const targetLabel = parsed.kind === 'column' ? `${parsed.field.label}.${parsed.columnDef.label}` : parsed.field.label;
  if (parsed.kind === 'field' && parsed.field.type !== 'number') {
    return `<span class="status-err">${icon('alertCircle', 13)} 目标「${esc(targetLabel)}」不是数字字段，无法写入公式结果</span>`;
  }
  if (parsed.kind === 'column' && parsed.columnDef.type !== 'number') {
    return `<span class="status-err">${icon('alertCircle', 13)} 目标列「${esc(targetLabel)}」不是数字列，无法写入公式结果</span>`;
  }
  const expr = str(action.expr);
  if (!expr.trim()) return `<span class="status-warn">${icon('info', 13)} 请输入计算公式，例如 <code>${parsed.kind === 'column' ? 'qty * price' : 'SUM(expenses.subtotal)'}</code></span>`;
  const rowSub = parsed.kind === 'column' ? parsed.subtable : null;
  const comp = compileExpr(expr, buildExprScope(schema, rowSub));
  if (!comp.ok) return `<span class="status-err">${icon('alertCircle', 13)} ${esc(comp.error)}</span>`;
  const selfDep = comp.deps.some((d) => (d.kind === 'column' ? `${d.subtable}.${d.column}` : d.key) === parsed.key);
  if (selfDep) return `<span class="status-err">${icon('alertCircle', 13)} 公式不能直接引用目标字段自身（${esc(parsed.key)}）</span>`;
  const depText = comp.deps.length ? `依赖字段：${comp.deps.map(describeDep).join('、')}` : '不依赖其它字段';
  return `<span class="status-ok">${icon('checkCircle', 13)} 公式有效 · ${esc(depText)}</span>`;
}

function renderFormulaEditor(action, ai, schema) {
  const chips = formulaFieldChips(action, schema);
  const funcs = FORMULA_FUNCS.map((fn) => `<button type="button" class="fx-chip" data-action="rule-insert-expr" data-ai="${ai}" data-text="${esc(fn.name + '(')}" title="${esc(fn.desc)} · ${esc(fn.syntax)}">${fn.name}</button>`).join('');
  const fieldChips = chips.map((ch) => `<button type="button" class="fx-chip fx-chip-field${ch.mono ? ' is-mono' : ''}" data-action="rule-insert-expr" data-ai="${ai}" data-text="${esc(ch.insert)}" title="${esc(ch.title)}">${esc(ch.label)}</button>`).join('');
  return `<div class="rm-formula">
    <div class="rm-formula-input">
      <span class="fx-prefix">ƒx</span>
      <input class="inp inp-mono" type="text" data-rk="act-expr-${ai}" value="${esc(action.expr || '')}" placeholder="如：qty * price 或 SUM(expenses.subtotal)" spellcheck="false" autocomplete="off" aria-label="计算公式">
    </div>
    <div class="rm-formula-status" id="formulaStatus-${ai}">${formulaStatusHtml(action, schema)}</div>
    <div class="rm-formula-chips">
      <div class="rm-chip-row"><span class="rm-chip-label">函数</span><div class="rm-chip-wrap">${funcs}</div></div>
      <div class="rm-chip-row"><span class="rm-chip-label">可用字段</span><div class="rm-chip-wrap">${fieldChips || '<span class="rm-chip-none">暂无可引用字段</span>'}</div></div>
    </div>
    <div class="rm-formula-tip">${icon('info', 12)}<span>点击函数或字段可插入到光标处；子表列聚合用 <code>SUM(子表.列名)</code>，行公式直接写列名 <code>qty * price</code>。严禁 eval，全程由内置安全解析器求值。</span></div>
  </div>`;
}

function renderRuleModalHtml() {
  const m = state.ruleModal;
  if (!m) return '';
  const rule = m.rule;
  const schema = state.schema;
  const scalars = getScalarFields(schema);
  const conds = rule.conditions || [];
  const actions = rule.actions || [];

  const condsHtml = conds.length
    ? conds.map((c, ci) => `<div class="rm-cond-row" data-cond-index="${ci}">
        <span class="rm-row-idx">${ci + 1}</span>
        <select class="inp inp-sm rm-field" data-rk="cond-field-${ci}" aria-label="条件字段">
          <option value="">选择字段…</option>
          ${scalars.map((f) => `<option value="${esc(f.key)}"${c.field === f.key ? ' selected' : ''}>${esc(f.label)}（${esc(f.key)}）</option>`).join('')}
        </select>
        <select class="inp inp-sm rm-op" data-rk="cond-op-${ci}" aria-label="条件运算符">
          ${RULE_OPS.map((o) => `<option value="${o.id}"${c.op === o.id ? ' selected' : ''}>${o.label}</option>`).join('')}
        </select>
        <div class="rm-val">${renderCondValueControl(c, ci, scalars)}</div>
        <button class="icon-btn sm danger" data-action="rule-del-cond" data-index="${ci}" title="删除条件">${icon('x', 13)}</button>
      </div>`).join('')
    : `<div class="rm-empty-block">${icon('zap', 15)}<span>当前没有 IF 条件，规则将<strong>始终执行</strong>（适合无条件公式计算）。</span></div>`;

  const actsHtml = actions.map((a, ai) => `<div class="rm-act-row" data-act-index="${ai}">
      <div class="rm-act-top">
        <span class="rm-row-idx">${ai + 1}</span>
        <select class="inp inp-sm rm-act-type" data-rk="act-type-${ai}" aria-label="动作类型">
          ${ACTION_TYPES.map((t) => `<option value="${t.id}"${a.type === t.id ? ' selected' : ''}>${t.label}</option>`).join('')}
        </select>
        <select class="inp inp-sm rm-act-target" data-rk="act-target-${ai}" aria-label="目标字段">
          <option value="">选择目标字段…</option>
          ${getActionTargetOptions(schema, a.type).map((o) => `<option value="${esc(o.value)}"${a.target === o.value ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
        <button class="icon-btn sm danger" data-action="rule-del-action" data-index="${ai}" title="删除动作">${icon('x', 13)}</button>
      </div>
      <div class="rm-act-hint">${esc(actionTypeDesc(a.type))}</div>
      ${a.type === 'formula' ? renderFormulaEditor(a, ai, schema) : ''}
    </div>`).join('');

  const errorsHtml = m.errors && m.errors.length
    ? `<div class="rm-errors" id="ruleErrors" role="alert">
        <div class="rm-errors-head">${icon('alertCircle', 15)} 请修正以下 ${m.errors.length} 个问题</div>
        <ul>${m.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
      </div>`
    : `<div class="rm-errors is-hidden" id="ruleErrors" role="alert"></div>`;

  return `<div class="modal-backdrop" data-action="rule-backdrop">
    <div class="modal rule-modal" role="dialog" aria-modal="true" aria-labelledby="ruleModalTitle">
      <div class="rule-modal-head">
        <span class="rule-modal-ico">${icon('zap', 20)}</span>
        <div class="rule-modal-title"><b id="ruleModalTitle">${m.mode === 'new' ? '新建联动规则' : '编辑联动规则'}</b><span>IF → THEN · 保存后立即在填写预览态生效</span></div>
        <button class="icon-btn" data-action="rule-cancel" title="关闭">${icon('x', 16)}</button>
      </div>
      <div class="rule-modal-body" id="ruleModalBody">
        <div class="prop-row rm-name-row">
          <label class="prop-label" for="rmName">规则名称</label>
          <input id="rmName" class="inp" type="text" data-rk="rule-name" value="${esc(rule.name)}" maxlength="40" placeholder="给规则起一个易懂的名字" autocomplete="off">
        </div>

        <div class="rm-block">
          <div class="rm-block-head">
            <span class="rule-kw kw-if">IF</span>
            <b>条件判断</b>
            <span class="rm-block-desc">满足以下条件时触发动作</span>
            <span class="rm-block-sp"></span>
            <div class="rm-logic" role="group" aria-label="条件组合方式">
              <button type="button" class="rm-logic-btn${rule.logic !== 'OR' ? ' is-on' : ''}" data-action="rule-set-logic" data-logic="AND"${conds.length < 2 ? ' disabled title="添加多条条件后可切换组合方式"' : ''}>全部满足 <small>AND</small></button>
              <button type="button" class="rm-logic-btn${rule.logic === 'OR' ? ' is-on' : ''}" data-action="rule-set-logic" data-logic="OR"${conds.length < 2 ? ' disabled title="添加多条条件后可切换组合方式"' : ''}>任一满足 <small>OR</small></button>
            </div>
          </div>
          <div class="rm-conds" id="rmConds">${condsHtml}</div>
          <button type="button" class="btn btn-dashed btn-block btn-sm" data-action="rule-add-cond">${icon('plus', 13)} 添加条件</button>
        </div>

        <div class="rm-block">
          <div class="rm-block-head">
            <span class="rule-kw kw-then">THEN</span>
            <b>执行动作</b>
            <span class="rm-block-desc">条件满足时依次执行，可配置多条动作</span>
          </div>
          <div class="rm-acts" id="rmActs">${actsHtml || `<div class="rm-empty-block">${icon('info', 15)}<span>还没有 THEN 动作，请点击下方按钮添加。</span></div>`}</div>
          <button type="button" class="btn btn-dashed btn-block btn-sm" data-action="rule-add-action">${icon('plus', 13)} 添加动作</button>
        </div>

        <div class="rm-summary">
          ${icon('sparkles', 15)}
          <div><small>规则摘要</small><p id="ruleSummaryText">${esc(getRuleSummaryText(rule, schema))}</p></div>
        </div>
        ${errorsHtml}
      </div>
      <div class="rule-modal-foot">
        <span class="rm-foot-hint">${icon('info', 13)} 支持显隐 / 必填 / 禁用 / 公式四类动作，可与子表列聚合联动。</span>
        <button type="button" class="btn btn-ghost" data-action="rule-cancel">取消</button>
        <button type="button" class="btn btn-primary" data-action="rule-save">${icon('check', 15)} ${m.mode === 'new' ? '创建规则' : '保存修改'}</button>
      </div>
    </div>
  </div>`;
}

function refreshRuleModalLive() {
  const m = state.ruleModal;
  if (!m) return;
  const schema = state.schema;
  const summaryEl = $('#ruleSummaryText');
  if (summaryEl) summaryEl.textContent = getRuleSummaryText(m.rule, schema);
  (m.rule.actions || []).forEach((a, ai) => {
    if (a.type !== 'formula') return;
    const el = $(`#formulaStatus-${ai}`);
    if (el) el.innerHTML = formulaStatusHtml(a, schema);
  });
  if (m.errors && m.errors.length) {
    m.errors = [];
    const errEl = $('#ruleErrors');
    if (errEl) { errEl.classList.add('is-hidden'); errEl.innerHTML = ''; }
  }
}

function saveRuleFromModal() {
  const m = state.ruleModal;
  if (!m) return;
  const schema = state.schema;
  // 提交前做类型归一：switch -> boolean，number/rate -> number
  m.rule.conditions.forEach((c) => {
    const f = getFieldByKey(schema, c.field);
    if (!f || NO_VALUE_OPS.includes(c.op)) return;
    if (f.type === 'switch') c.value = exprBool(c.value);
    else if (f.type === 'number' || f.type === 'rate') {
      if (c.value !== '' && c.value !== null && c.value !== undefined && Number.isFinite(Number(c.value))) c.value = Number(c.value);
    } else if (f.type === 'date' || f.type === 'text' || f.type === 'textarea' || OPTION_TYPES.includes(f.type)) {
      c.value = String(c.value ?? '');
    }
  });
  const errs = validateRuleDraft(m.rule, schema, { selfIndex: m.selfIndex >= 0 ? m.selfIndex : undefined });
  if (errs.length) {
    m.errors = errs;
    renderModal();
    const box = $('#ruleErrors');
    if (box) {
      box.classList.remove('is-hidden');
      if (typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    if (state.ruleModal) state.ruleModal.focus = null;
    showToast(`规则校验未通过（${errs.length} 项问题）`, 'error');
    return;
  }
  pushHistory(null);
  const saved = normalizeRule(m.rule);
  if (m.mode === 'new' || m.selfIndex < 0) schema.rules.push(saved);
  else schema.rules[m.selfIndex] = saved;
  const wasNew = m.mode === 'new';
  state.ruleModal = null;
  state.inspectorTab = 'rules';
  afterSchemaMutation();
  renderModal();
  renderTopbar();
  renderDesignPane();
  renderInspector(false);
  showToast(wasNew ? `联动规则「${saved.name}」已创建并生效` : `联动规则「${saved.name}」已保存并生效`, 'success');
}