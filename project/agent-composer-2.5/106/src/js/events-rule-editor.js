/* ============================================================
   联动规则弹窗事件：条件 / 动作编辑、公式快捷插入、校验与保存
   ============================================================ */
function parseRkIndex(rk, prefix) {
  return Number(rk.slice(prefix.length));
}

function handleRuleModalInput(e) {
  const m = state.ruleModal;
  if (!m) return;
  const t = e.target;
  if (!t || !t.dataset || !t.dataset.rk) return;
  const rk = t.dataset.rk;
  const rule = m.rule;
  if (rk === 'rule-name') {
    rule.name = t.value;
    refreshRuleModalLive();
    return;
  }
  if (rk.startsWith('act-expr-')) {
    const ai = parseRkIndex(rk, 'act-expr-');
    if (rule.actions[ai]) {
      rule.actions[ai].expr = t.value;
      refreshRuleModalLive();
    }
    return;
  }
  if (rk.startsWith('cond-value-') && t.tagName !== 'SELECT') {
    const ci = parseRkIndex(rk, 'cond-value-');
    const c = rule.conditions[ci];
    if (!c) return;
    c.value = t.value;
    refreshRuleModalLive();
  }
}

function handleRuleModalChange(e) {
  const m = state.ruleModal;
  if (!m) return;
  const t = e.target;
  if (!t || !t.dataset || !t.dataset.rk) return;
  const rk = t.dataset.rk;
  const rule = m.rule;
  const schema = state.schema;

  if (rk.startsWith('cond-field-')) {
    const ci = parseRkIndex(rk, 'cond-field-');
    const c = rule.conditions[ci];
    if (!c) return;
    c.field = t.value;
    c.op = 'eq';
    c.value = defaultCondValue(getFieldByKey(schema, c.field));
    m.errors = [];
    m.focus = `[data-rk="cond-op-${ci}"]`;
    renderModal();
    return;
  }
  if (rk.startsWith('cond-op-')) {
    const ci = parseRkIndex(rk, 'cond-op-');
    const c = rule.conditions[ci];
    if (!c) return;
    c.op = t.value;
    const f = getFieldByKey(schema, c.field);
    if (NO_VALUE_OPS.includes(c.op)) c.value = '';
    else if (c.value === '' || c.value === null || c.value === undefined) c.value = defaultCondValue(f);
    m.errors = [];
    m.focus = `[data-rk="cond-value-${ci}"]`;
    renderModal();
    return;
  }
  if (rk.startsWith('cond-value-')) {
    const ci = parseRkIndex(rk, 'cond-value-');
    const c = rule.conditions[ci];
    if (!c) return;
    const f = getFieldByKey(schema, c.field);
    if (f && f.type === 'switch') c.value = t.value === 'true';
    else c.value = t.value;
    refreshRuleModalLive();
    return;
  }
  if (rk.startsWith('act-type-')) {
    const ai = parseRkIndex(rk, 'act-type-');
    const a = rule.actions[ai];
    if (!a) return;
    a.type = t.value;
    if (a.type === 'formula') {
      a.expr = a.expr || '';
      if (!a.target || !parseFormulaTarget(a.target, schema)) {
        const opts = getFormulaTargetOptions(schema);
        a.target = opts.length ? opts[0].value : '';
      }
    } else {
      delete a.expr;
      const opts = getActionTargetOptions(schema, a.type);
      if (!opts.some((o) => o.value === a.target)) a.target = opts.length ? opts[0].value : '';
    }
    m.errors = [];
    m.focus = `[data-rk="act-target-${ai}"]`;
    renderModal();
    return;
  }
  if (rk.startsWith('act-target-')) {
    const ai = parseRkIndex(rk, 'act-target-');
    const a = rule.actions[ai];
    if (!a) return;
    a.target = t.value;
    m.errors = [];
    if (a.type === 'formula') {
      m.focus = `[data-rk="act-target-${ai}"]`;
      renderModal();
    } else {
      refreshRuleModalLive();
    }
  }
}

Object.assign(ACTION_HANDLERS, {
  'rule-backdrop': (el, e) => {
    if (e.target === el) closeRuleModal();
  },
  'rule-cancel': () => closeRuleModal(),
  'rule-save': () => saveRuleFromModal(),
  'rule-add-cond': () => {
    const m = state.ruleModal;
    if (!m) return;
    const scalars = getScalarFields(state.schema);
    if (!scalars.length) { showToast('当前表单还没有可用于条件判断的字段，请先添加字段', 'warn'); return; }
    const f = scalars[0];
    m.rule.conditions.push({ field: f.key, op: 'eq', value: defaultCondValue(f) });
    const idx = m.rule.conditions.length - 1;
    m.errors = [];
    m.focus = `[data-rk="cond-field-${idx}"]`;
    renderModal();
  },
  'rule-del-cond': (el) => {
    const m = state.ruleModal;
    if (!m) return;
    const idx = Number(el.dataset.index);
    m.rule.conditions.splice(idx, 1);
    m.errors = [];
    renderModal();
  },
  'rule-add-action': () => {
    const m = state.ruleModal;
    if (!m) return;
    const targets = getDataFields(state.schema);
    if (!targets.length) { showToast('当前表单还没有可用作联动目标的字段，请先添加字段', 'warn'); return; }
    const t = targets[0];
    m.rule.actions.push({ type: 'visibility', target: t.key });
    const idx = m.rule.actions.length - 1;
    m.errors = [];
    m.focus = `[data-rk="act-type-${idx}"]`;
    renderModal();
  },
  'rule-del-action': (el) => {
    const m = state.ruleModal;
    if (!m) return;
    const idx = Number(el.dataset.index);
    m.rule.actions.splice(idx, 1);
    m.errors = [];
    renderModal();
  },
  'rule-set-logic': (el) => {
    const m = state.ruleModal;
    if (!m) return;
    const logic = el.dataset.logic === 'OR' ? 'OR' : 'AND';
    m.rule.logic = logic;
    m.errors = [];
    renderModal();
  },
  'rule-insert-expr': (el) => {
    const m = state.ruleModal;
    if (!m) return;
    const ai = Number(el.dataset.ai);
    const input = $(`[data-rk="act-expr-${ai}"]`, $('#modalRoot'));
    if (!input) return;
    insertTextAtCursor(input, el.dataset.text || '');
  }
});